import { createHash, randomUUID } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import OpenAI from "openai";
import type {
  Response as OpenAIResponse,
  ResponseCreateParamsStreaming,
  ResponseFunctionToolCall,
  ResponseInputItem,
  ResponseStreamEvent,
} from "openai/resources/responses/responses";
import { UnavailableError } from "../action-error";
import { db } from "../db";
import { Prisma } from "../generated/prisma/client";
import { loadBook, toCover } from "../books";
import { today } from "../dates";
import {
  ASSISTANT_NAME,
  DAILY_MESSAGE_LIMIT,
  HISTORY_MESSAGES,
  NEW_ACCOUNT_TOKENS,
  IDLE_TIMEOUT_MS,
  MAX_CALLS_PER_ROUND,
  MAX_MESSAGE_TOKENS,
  MAX_OUTPUT_TOKENS,
  MAX_TOOL_ROUNDS,
  RUN_TIMEOUT_MS,
  assistantModel,
  dailyMessagesFor,
  dailyReaderTokens,
  dailyTokenBudget,
  isNewAccount,
  reasoningEffort,
} from "./config";
import { buildInstructions } from "./prompt";
import { TOOL_STATUS, toolsFor } from "./tool-defs";
import { fitOutput, inOrder } from "./limits";
import { runTool, type ToolContext } from "./tools";
import type { ActionKind, Block, StreamEvent } from "./types";

export interface ResponsesClient {
  responses: {
    create(
      body: ResponseCreateParamsStreaming,
      options?: { signal?: AbortSignal },
    ): Promise<AsyncIterable<ResponseStreamEvent>>;
  };
}

let shared: ResponsesClient | null = null;

export function openaiClient(): ResponsesClient {
  if (shared) return shared;
  const client = new OpenAI({ timeout: 30_000, maxRetries: 1 });
  shared = {
    responses: {
      create: (body, options) => client.responses.create(body, options),
    },
  };
  return shared;
}

export const safetyId = (userId: string) =>
  createHash("sha256").update(userId).digest("hex").slice(0, 32);

export interface RunInput {
  userId: string;
  shareData: boolean;
  name: string;
  handle: string;
  threadId: string | null;
  message: string;
  bookId: string | null;
  signal: AbortSignal;
  send: (event: StreamEvent) => void;
  retry?: boolean;
  stillShared?: () => Promise<boolean>;
  client?: ResponsesClient;
  timeouts?: { total: number; idle: number };
}

export class AssistantRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function assertGlobalBudget() {
  const budget = dailyTokenBudget();
  if (!budget) return;
  const spent = await db.assistantUsage.aggregate({
    where: { day: today() },
    _sum: { inputTokens: true, outputTokens: true },
  });
  const used = (spent._sum.inputTokens ?? 0) + (spent._sum.outputTokens ?? 0);
  if (used >= budget)
    throw new AssistantRequestError(
      `O ${ASSISTANT_NAME} atendeu muita gente hoje e precisa descansar. Amanhã ele volta.`,
      503,
    );
}

export async function consumeDailyMessage(userId: string) {
  const usage = await db.assistantUsage.upsert({
    where: { userId_day: { userId, day: today() } },
    create: { userId, day: today(), messages: 1 },
    update: { messages: { increment: 1 } },
    select: {
      messages: true,
      inputTokens: true,
      outputTokens: true,
      user: { select: { createdAt: true } },
    },
  });
  const isNew = isNewAccount(usage.user.createdAt);
  const limit = dailyMessagesFor(usage.user.createdAt);
  const tokens = isNew
    ? Math.min(NEW_ACCOUNT_TOKENS, dailyReaderTokens())
    : dailyReaderTokens();
  if (usage.inputTokens + usage.outputTokens >= tokens)
    throw new AssistantRequestError(
      `Você conversou bastante com o ${ASSISTANT_NAME} hoje. Amanhã tem mais.`,
      429,
    );
  if (usage.messages > limit)
    throw new AssistantRequestError(
      isNew
        ? `No primeiro dia da conta são ${limit} mensagens com o ${ASSISTANT_NAME}. Amanhã o limite sobe para ${DAILY_MESSAGE_LIMIT}.`
        : `Você usou as ${limit} mensagens de hoje com o ${ASSISTANT_NAME}. Amanhã tem mais.`,
      429,
    );
  return limit - usage.messages;
}

export async function refundDailyMessage(userId: string) {
  await db.assistantUsage.updateMany({
    where: { userId, day: today(), messages: { gt: 0 } },
    data: { messages: { decrement: 1 } },
  });
}

function titleFrom(message: string) {
  const clean = message.replace(/\s+/g, " ").trim();
  return clean.length > 64 ? `${clean.slice(0, 63).trimEnd()}…` : clean;
}

const KIND_LABEL: Record<ActionKind, string> = {
  shelf_status: "colocar na estante",
  finish_book: "marcar como lido",
  log_session: "registrar leitura",
  review: "avaliar",
  quote: "guardar citação",
  create_list: "criar lista",
  add_to_list: "adicionar à lista",
  goal: "definir meta",
  challenge: "criar desafio",
  loan: "anotar empréstimo",
};

function blockNote(blocks: Block[], shareData: boolean) {
  const notes = blocks.map((b) => {
    if (b.type === "books")
      return `⟦capas mostradas: ${b.books.map((x) => `“${x.title}” (id ${x.id})`).join(", ")}⟧`;
    const a = b.action;
    if (!shareData)
      return `⟦cartão mostrado: ${KIND_LABEL[a.kind]}${a.book ? ` — ${a.book.title}` : ""}⟧`;
    const state = {
      pending: "aguardando confirmação",
      done: "confirmado pelo leitor",
      dismissed: "cancelado pelo leitor",
      failed: `não deu certo${a.result ? `: ${a.result}` : ""}`,
    }[a.status];
    return `⟦cartão: ${a.title} — ${a.detail} (${state})⟧`;
  });
  return notes.join("\n");
}

async function history(
  threadId: string,
  shareData: boolean,
): Promise<ResponseInputItem[]> {
  const rows = await db.assistantMessage.findMany({
    where: { threadId, ...(shareData ? {} : { withAccountData: false }) },
    orderBy: { createdAt: "desc" },
    take: HISTORY_MESSAGES,
    select: { role: true, content: true, blocks: true },
  });
  return rows.reverse().map((m) => {
    if (m.role === "USER") return { role: "user" as const, content: m.content };
    const blocks = (m.blocks as Block[] | null) ?? [];
    const note = blocks.length ? blockNote(blocks, shareData) : "";
    const content =
      m.content.length > HISTORY_CHARS
        ? `${m.content.slice(0, HISTORY_CHARS)}…`
        : m.content;
    return {
      role: "assistant" as const,
      content: [content, note].filter(Boolean).join("\n\n") || "…",
    };
  });
}

async function bookContext(bookId: string | null) {
  if (!bookId) return null;
  const book = await loadBook(bookId).catch(() => null);
  if (!book) return null;
  return { id: bookId, title: book.title, author: toCover(book).author };
}

async function reusableQuestion(threadId: string, message: string) {
  const [last, previous] = await db.assistantMessage.findMany({
    where: { threadId },
    orderBy: { createdAt: "desc" },
    take: 2,
    select: { id: true, role: true, content: true, blocks: true },
  });
  const question = last?.role === "USER" ? last : previous;
  if (question?.role !== "USER" || question.content !== message) return null;
  if (last.role === "USER") return question.id;
  const used = ((last.blocks as Block[] | null) ?? []).some(
    (b) => b.type === "action" && b.action.status !== "pending",
  );
  if (used) return null;
  await db.assistantMessage.deleteMany({ where: { id: last.id } });
  return question.id;
}

async function saveQuestion(
  threadId: string,
  { message, shareData, retry }: RunInput,
) {
  const reuse = retry ? await reusableQuestion(threadId, message) : null;
  if (reuse)
    await db.assistantMessage.update({
      where: { id: reuse },
      data: { withAccountData: shareData },
    });
  else
    await db.assistantMessage.create({
      data: {
        threadId,
        role: "USER",
        content: message,
        withAccountData: shareData,
      },
    });
}

export async function recordUsage(
  userId: string,
  inputTokens: number,
  outputTokens: number,
) {
  if (!inputTokens && !outputTokens) return;
  await db.assistantUsage
    .upsert({
      where: { userId_day: { userId, day: today() } },
      create: { userId, day: today(), inputTokens, outputTokens },
      update: {
        inputTokens: { increment: inputTokens },
        outputTokens: { increment: outputTokens },
      },
    })
    .catch((err) => console.error("[assistant] usage", err));
}

const GONE = new Set(["P2003", "P2025"]);

function threadGone(err: unknown) {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && GONE.has(err.code)
  );
}

export const tokensIn = (chars: number) => Math.ceil(chars / 4);

const DOWN = new Set<number | undefined>([401, 403, 404]);

/** The account or the model is refused, so nobody gets an answer until someone acts. */
const needsTheTeam = (err: InstanceType<typeof OpenAI.APIError>) =>
  DOWN.has(err.status) || err.code === "insufficient_quota";

function friendlyError(err: unknown) {
  if (err instanceof OpenAI.APIError) {
    if (needsTheTeam(err)) {
      Sentry.captureException(err);
      return `O ${ASSISTANT_NAME} está fora do ar no momento. Já estamos vendo isso.`;
    }
    if (err.status === 429)
      return `O ${ASSISTANT_NAME} está muito requisitado agora. Tente de novo em um minuto.`;
    if (err.status === 400 && /context|too long|maximum/i.test(err.message))
      return "A conversa ficou longa demais. Comece uma nova conversa.";
  }
  return `O ${ASSISTANT_NAME} se perdeu no caminho. Tente de novo.`;
}

const HISTORY_CHARS = 4000;
const TOOL_CONCURRENCY = 4;

const PERSISTABLE = new Set(["message", "function_call", "reasoning"]);

export async function runAssistant(input: RunInput) {
  const { userId, send } = input;
  const client = input.client ?? openaiClient();
  const model = assistantModel();
  const effort = reasoningEffort();

  let threadId = input.threadId;
  let title: string;
  if (threadId) {
    const thread = await db.assistantThread.findFirst({
      where: { id: threadId, userId },
      select: { title: true },
    });
    if (!thread)
      throw new AssistantRequestError("Essa conversa não existe mais.", 404);
    title = thread.title;
  } else {
    title = titleFrom(input.message);
    const thread = await db.assistantThread.create({
      data: { userId, title },
      select: { id: true },
    });
    threadId = thread.id;
  }

  const messageId = randomUUID();
  send({ type: "thread", threadId, title, messageId });

  await saveQuestion(threadId, input);

  const [items, book] = await Promise.all([
    history(threadId, input.shareData),
    bookContext(input.bookId),
  ]);
  const instructions = buildInstructions({
    shareData: input.shareData,
    name: input.name,
    handle: input.handle,
    book,
  });

  const tools = toolsFor(input.shareData);
  const fixedChars = instructions.length + JSON.stringify(tools).length;

  const blocks: Block[] = [];
  const answered = new Set<string>();
  let text = "";
  let inputTokens = 0;
  let outputTokens = 0;
  let nextInput = 0;
  let truncated = false;
  let failed: string | null = null;

  const { total, idle } = input.timeouts ?? {
    total: RUN_TIMEOUT_MS,
    idle: IDLE_TIMEOUT_MS,
  };
  const stalled = new AbortController();
  const signal = AbortSignal.any([
    input.signal,
    stalled.signal,
    AbortSignal.timeout(total),
  ]);
  const aborted = new Promise<never>((_, reject) => {
    const stop = () => reject(new Error("aborted"));
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });
  aborted.catch(() => {});

  const memo: ToolContext["memo"] = {};

  const callTool = async (call: ResponseFunctionToolCall, index: number) => {
    const shown: Block[] = [];
    if (index >= MAX_CALLS_PER_ROUND)
      return {
        shown,
        output: `{"error":"Limite de ${MAX_CALLS_PER_ROUND} ferramentas por vez. Use o que já tem ou peça na próxima rodada."}`,
      };
    let key = "";
    try {
      const args = JSON.parse(call.arguments || "{}");
      key = `${call.name}:${JSON.stringify(args)}`;
      if (answered.has(key))
        return {
          shown,
          output:
            '{"note":"Chamada idêntica a uma anterior desta resposta. O resultado é o mesmo que você já recebeu: use aquele."}',
        };
      answered.add(key);
      const result = await runTool(call.name, args, {
        userId,
        shareData: input.shareData,
        memo,
        emit: (block) => shown.push(block),
      });
      if (result && typeof result === "object" && "error" in result)
        answered.delete(key);
      return { shown, output: fitOutput(result) };
    } catch (err) {
      answered.delete(key);
      if (err instanceof UnavailableError)
        return {
          shown,
          output:
            '{"error":"O catálogo de livros está fora do ar agora. Avise o leitor e sugira tentar mais tarde."}',
        };
      console.error("[assistant] tool failed", call.name, err);
      return {
        shown,
        output: '{"error":"A ferramenta falhou. Tente outro caminho."}',
      };
    }
  };

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      if (
        round > 0 &&
        input.shareData &&
        input.stillShared &&
        !(await input.stillShared())
      ) {
        failed =
          "Você desligou o uso dos dados da conta, então parei a resposta. Pergunte de novo.";
        break;
      }
      const last =
        round === MAX_TOOL_ROUNDS - 1 ||
        inputTokens + outputTokens + nextInput > MAX_MESSAGE_TOKENS;

      let received = 0;
      let final: OpenAIResponse | null = null;
      let opened = false;
      try {
        const stream = await client.responses.create(
          {
            model,
            instructions,
            input: items,
            tools,
            tool_choice: last ? "none" : "auto",
            parallel_tool_calls: true,
            stream: true,
            store: false,
            max_output_tokens: MAX_OUTPUT_TOKENS,
            prompt_cache_key: "trapiche-assistant-v1",
            safety_identifier: safetyId(userId),
            ...(effort
              ? {
                  reasoning: {
                    effort: effort as NonNullable<
                      ResponseCreateParamsStreaming["reasoning"]
                    >["effort"],
                  },
                  include: ["reasoning.encrypted_content" as const],
                }
              : {}),
          },
          { signal },
        );
        opened = true;

        let broke = false;
        const quiet = setTimeout(() => stalled.abort(), idle);
        try {
          for await (const event of stream) {
            quiet.refresh();
            if (
              event.type === "response.output_text.delta" ||
              event.type === "response.refusal.delta"
            ) {
              if (!broke && text && !text.endsWith("\n\n")) {
                text += "\n\n";
                send({ type: "delta", text: "\n\n" });
              }
              broke = true;
              text += event.delta;
              received += event.delta.length;
              send({ type: "delta", text: event.delta });
            } else if (
              event.type === "response.function_call_arguments.delta"
            ) {
              received += event.delta.length;
            } else if (
              event.type === "response.output_item.added" &&
              event.item.type === "function_call"
            ) {
              send({
                type: "status",
                label:
                  TOOL_STATUS[event.item.name] ??
                  (event.item.name.startsWith("propose_")
                    ? "Preparando o cartão…"
                    : "Pensando…"),
              });
            } else if (
              event.type === "response.completed" ||
              event.type === "response.incomplete"
            ) {
              final = event.response;
            } else if (event.type === "response.failed") {
              throw new Error(
                event.response.error?.message ?? "response.failed",
              );
            } else if (event.type === "error") {
              throw new Error(event.message);
            }
          }
        } finally {
          clearTimeout(quiet);
        }
        if (!final) throw new Error("stream ended without a response");
      } finally {
        const usage = final?.usage;
        if (usage) {
          inputTokens += usage.input_tokens;
          outputTokens += usage.output_tokens;
        } else if (opened || signal.aborted) {
          inputTokens += tokensIn(fixedChars + JSON.stringify(items).length);
          outputTokens += tokensIn(received);
        }
      }

      const calls = final.output.filter(
        (o): o is ResponseFunctionToolCall => o.type === "function_call",
      );
      items.push(
        ...(final.output.filter((o) =>
          PERSISTABLE.has(o.type),
        ) as ResponseInputItem[]),
      );
      if (final.status === "incomplete") {
        truncated = true;
        break;
      }
      if (!calls.length) break;

      const results = await Promise.race([
        inOrder(calls, TOOL_CONCURRENCY, callTool),
        aborted,
      ]);
      let outputChars = 0;
      results.forEach(({ output, shown }, i) => {
        for (const block of shown) {
          const placed = { ...block, at: text.length };
          blocks.push(placed);
          send({ type: "block", block: placed });
        }
        outputChars += output.length;
        items.push({
          type: "function_call_output",
          call_id: calls[i].call_id,
          output,
        });
      });
      nextInput =
        (final.usage?.input_tokens ?? 0) +
        (final.usage?.output_tokens ?? 0) +
        tokensIn(outputChars);
      send({ type: "status", label: "Escrevendo…" });
    }
  } catch (err) {
    if (!input.signal.aborted) {
      console.error("[assistant]", err);
      failed = signal.aborted
        ? `O ${ASSISTANT_NAME} demorou demais para responder. Tente de novo.`
        : friendlyError(err);
    }
  }

  await recordUsage(userId, inputTokens, outputTokens);

  const content = text.trim();
  const answeredSomething = Boolean(content || blocks.length);
  let saved = false;
  try {
    if (answeredSomething) {
      await db.assistantMessage.create({
        data: {
          id: messageId,
          threadId,
          role: "ASSISTANT",
          content,
          blocks: blocks as object[],
          withAccountData: input.shareData,
          model,
          inputTokens,
          outputTokens,
        },
      });
      saved = true;
    }
    await db.assistantThread.update({
      where: { id: threadId },
      data: { updatedAt: new Date() },
    });
  } catch (err) {
    if (!threadGone(err)) throw err;
  }

  if (failed) send({ type: "error", message: failed });
  else if (!answeredSomething && !input.signal.aborted)
    send({
      type: "error",
      message: `O ${ASSISTANT_NAME} ficou sem palavras. Tente perguntar de outro jeito.`,
    });
  return {
    threadId,
    messageId,
    saved,
    truncated,
    failed: Boolean(failed),
    refundable: Boolean(failed) && !answeredSomething,
  };
}
