import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseCreateParamsStreaming } from "openai/resources/responses/responses";
import { testDb, viewer } from "./setup";
import { addDays, today, toISODay } from "@/lib/dates";
import type { ActionCard, StreamEvent } from "@/lib/assistant/types";

type Body = ResponseCreateParamsStreaming;
type Events = AsyncIterable<unknown> | unknown[];

const openai = vi.hoisted(() => ({
  rounds: [] as ((body: Body, signal?: AbortSignal) => Events)[],
  bodies: [] as Body[],
}));

const catalog = vi.hoisted(() => ({
  volumes: [] as {
    id: string;
    volumeInfo: { title: string; authors: string[]; pageCount?: number };
  }[],
  searches: 0,
}));

vi.mock("openai", () => {
  class APIError extends Error {
    constructor(
      readonly status: number,
      message: string,
    ) {
      super(message);
    }
  }
  class OpenAI {
    static APIError = APIError;
    responses = {
      create: async (body: Body, options?: { signal?: AbortSignal }) => {
        openai.bodies.push(structuredClone(body));
        const round = openai.rounds[openai.bodies.length - 1];
        if (!round) throw new APIError(500, "no round");
        const events = round(body, options?.signal);
        return Array.isArray(events)
          ? (async function* () {
              yield* events;
            })()
          : events;
      },
    };
  }
  return { default: OpenAI, APIError };
});

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: () => {},
}));

vi.mock("@/lib/google-books", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/google-books")>()),
  getVolume: async () => null,
  smartSearch: async () => {
    catalog.searches++;
    return {
      works: catalog.volumes.map((v) => ({ main: v, editions: [v] })),
      authors: [],
      google: [],
      degraded: false,
    };
  },
}));

const { runAssistant, consumeDailyMessage } =
  await import("@/lib/assistant/runner");
const { runTool } = await import("@/lib/assistant/tools");
const { MAX_TOOL_OUTPUT_CHARS, dailyReaderTokens, dailyTokenBudget } =
  await import("@/lib/assistant/config");
const {
  confirmAssistantAction,
  deleteAllAssistantThreads,
  dismissAssistantAction,
  loadAssistantThread,
} = await import("@/lib/actions/assistant");
const { POST } = await import("@/app/api/assistant/route");

const USER = "user-test";

const completed = (
  output: unknown[],
  usage = { input_tokens: 100, output_tokens: 20 },
  status = "completed",
) => ({
  type: status === "completed" ? "response.completed" : "response.incomplete",
  response: { status, output, usage },
});

const delta = (text: string) => ({
  type: "response.output_text.delta",
  delta: text,
});

const say =
  (text: string, status = "completed") =>
  () => [
    delta(text),
    completed(
      [
        {
          type: "message",
          id: "msg",
          role: "assistant",
          status,
          content: [{ type: "output_text", text, annotations: [] }],
        },
      ],
      undefined,
      status,
    ),
  ];

let callSeq = 0;
const call =
  (...calls: [string, Record<string, unknown>][]) =>
  () => [
    completed(
      calls.map(([name, args]) => ({
        type: "function_call",
        id: `fc_${++callSeq}`,
        call_id: `call_${callSeq}`,
        name,
        arguments: JSON.stringify(args),
        status: "completed",
      })),
    ),
  ];

const stalls = (text: string) => (_: Body, signal?: AbortSignal) =>
  (async function* () {
    if (text) yield delta(text);
    await new Promise<void>((resolve) => {
      if (signal?.aborted) resolve();
      signal?.addEventListener("abort", () => resolve(), { once: true });
    });
  })();

async function run(
  message: string,
  options: Partial<Parameters<typeof runAssistant>[0]> = {},
) {
  const events: StreamEvent[] = [];
  const result = await runAssistant({
    userId: USER,
    shareData: true,
    name: "Leitora Teste",
    handle: "teste",
    threadId: null,
    message,
    bookId: null,
    signal: new AbortController().signal,
    ...options,
    send: (e) => {
      events.push(e);
      options.send?.(e);
    },
  });
  return { events, result };
}

function cards(events: StreamEvent[]) {
  return events.flatMap((e) =>
    e.type === "block" && e.block.type === "action" ? [e.block.action] : [],
  );
}

function outputs(body: Body) {
  return (body.input as { type?: string; output?: string }[])
    .filter((i) => i.type === "function_call_output")
    .map((i) => JSON.parse(i.output!));
}

async function propose(
  name: string,
  args: Record<string, unknown>,
  shareData = true,
) {
  const emitted: ActionCard[] = [];
  const output = (await runTool(name, args, {
    userId: USER,
    shareData,
    emit: (b) => b.type === "action" && emitted.push(b.action),
  })) as { error?: string; summary?: string };
  return { output, card: emitted[0] };
}

const usage = () =>
  testDb.assistantUsage.findUnique({
    where: { userId_day: { userId: USER, day: today() } },
  });

beforeEach(() => {
  openai.rounds = [];
  openai.bodies = [];
  catalog.volumes = [];
  catalog.searches = 0;
  process.env.OPENAI_API_KEY = "test";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("reviews behind cards", () => {
  const review = () =>
    testDb.review.findFirstOrThrow({ where: { userId: USER } });

  beforeEach(async () => {
    await testDb.review.create({
      data: {
        userId: USER,
        bookId: "book-1",
        rating: 4,
        text: "Minha resenha longa e querida",
        spoiler: true,
      },
    });
  });

  it.each([
    ["propose_review", { book_id: "book-1", rating: 5, text: null }],
    [
      "propose_finish_book",
      { book_id: "book-1", rating: 5, review: null, finished_on: null },
    ],
  ])("changes only the rating through %s", async (name, args) => {
    openai.rounds = [call([name, args]), say("Pronto.")];
    const { events, result } = await run("muda minha nota para 5");
    const [card] = cards(events);
    expect(card.notice).toContain("continua como está");
    const done = await confirmAssistantAction(result.messageId, card.id);
    expect(done).toMatchObject({ ok: true, data: { status: "done" } });
    expect(await review()).toMatchObject({
      rating: 5,
      text: "Minha resenha longa e querida",
      spoiler: true,
    });
  });

  it("warns when a new text replaces the review and shows all of it", async () => {
    const text = "Texto novo. ".repeat(200).trim();
    for (const [name, args] of [
      ["propose_review", { book_id: "book-1", rating: 5, text }],
      [
        "propose_finish_book",
        { book_id: "book-1", rating: 5, review: text, finished_on: null },
      ],
    ] as const) {
      const { card } = await propose(name, args);
      expect(card).toMatchObject({ text, isPublic: true });
      expect(card.notice).toContain("substitui a resenha");
    }
  });
});

describe("what a card shows", () => {
  it("shows the whole quote, the list books and who will see them", async () => {
    await testDb.book.create({
      data: { id: "book-2", title: "Véspera", authors: ["Carla Madeira"] },
    });
    const text = "palavra ".repeat(140).trim();
    const quote = await propose("propose_quote", {
      book_id: "book-1",
      text,
      page: 3,
    });
    expect(quote.card).toMatchObject({ text, isPublic: true });
    const list = {
      title: "Carla",
      note: "Tudo dela",
      book_ids: ["book-1", "book-2"],
    };
    expect(
      (await propose("propose_create_list", { ...list, visibility: "PUBLIC" }))
        .card,
    ).toMatchObject({
      text: "Tudo dela",
      items: ["Tudo é rio", "Véspera"],
      isPublic: true,
    });
    expect(
      (await propose("propose_create_list", { ...list, visibility: "PRIVATE" }))
        .card.isPublic,
    ).toBe(false);
  });

  it("refuses proposals that the site would refuse later", async () => {
    const year = today().getUTCFullYear();
    const challenge = {
      title: "Desafio",
      kind: "ANY",
      value: null,
      target: 5,
      starts_on: `${year}-01-01`,
      ends_on: `${year}-12-31`,
    };
    const bad: [string, Record<string, unknown>][] = [
      ["propose_goal", { year: 1990, target: 10 }],
      ["propose_challenge", { ...challenge, title: " " }],
      ["propose_challenge", { ...challenge, kind: "AUTHOR" }],
      ["propose_challenge", { ...challenge, kind: "LANGUAGE", value: "xx" }],
      ["propose_challenge", { ...challenge, target: 0 }],
      ["propose_challenge", { ...challenge, ends_on: `${year - 1}-01-01` }],
      ["propose_challenge", { ...challenge, ends_on: `${year + 9}-01-01` }],
    ];
    for (const [name, args] of bad) {
      const { output, card } = await propose(name, args);
      expect(output.error, JSON.stringify(args)).toBeTruthy();
      expect(card).toBeUndefined();
    }
    expect((await propose("propose_challenge", challenge)).card).toBeTruthy();
  });

  it("says which books did not enter the list", async () => {
    openai.rounds = [
      call([
        "propose_create_list",
        {
          title: "Rios",
          note: null,
          visibility: "PRIVATE",
          book_ids: ["book-1", "book-2"],
        },
      ]),
      say("Pronto."),
    ];
    await testDb.book.create({
      data: { id: "book-2", title: "Véspera", authors: ["Carla Madeira"] },
    });
    const { events, result } = await run("cria a lista");
    await testDb.book.delete({ where: { id: "book-2" } });
    const done = await confirmAssistantAction(
      result.messageId,
      cards(events)[0].id,
    );
    expect(done).toMatchObject({
      ok: true,
      data: {
        status: "done",
        result: "Lista criada com 1 de 2 livros. Não entrou: Véspera.",
      },
    });
  });

  it("keeps the state of the other card of the same message", async () => {
    openai.rounds = [
      call(
        ["propose_goal", { year: today().getUTCFullYear(), target: 30 }],
        [
          "propose_quote",
          { book_id: "book-1", text: "Um trecho.", page: null },
        ],
      ),
      say("Pronto."),
    ];
    const { events, result } = await run("meta e citação");
    const [goal, quote] = cards(events);
    const [a, b] = await Promise.all([
      confirmAssistantAction(result.messageId, goal.id),
      dismissAssistantAction(result.messageId, quote.id),
    ]);
    expect([a.ok, b.ok]).toEqual([true, true]);
    const thread = await loadAssistantThread(result.threadId);
    const saved = thread.ok ? thread.data!.messages[1].blocks : [];
    expect(saved.map((x) => x.type === "action" && x.action.status)).toEqual([
      "done",
      "dismissed",
    ]);
  });
});

describe("without consent", () => {
  it("sends nothing from the account, not even in old messages", async () => {
    await testDb.userBook.create({
      data: { userId: USER, bookId: "book-1", status: "READ" },
    });
    await testDb.loan.create({
      data: {
        userId: USER,
        bookId: "book-1",
        person: "Fulano Segredo",
        lentAt: today(),
      },
    });
    openai.rounds = [
      call(["get_goals_challenges_loans", {}]),
      say("Tudo é rio está com Fulano Segredo."),
    ];
    const first = await run("com quem estão meus livros?");
    const threadId = first.result.threadId;

    openai.bodies = [];
    openai.rounds = [
      call(
        ["propose_loan", { book_id: "book-1", person: "Ana", due_on: null }],
        ["propose_shelf_status", { book_id: "book-1", status: "WANT" }],
      ),
      say("Deixei um cartão."),
    ];
    const second = await run("quero reler", { threadId, shareData: false });
    const [card] = cards(second.events);
    expect(card.detail).toContain("Lido");
    await confirmAssistantAction(second.result.messageId, card.id);

    openai.rounds.push(say("Claro."));
    await run("e agora?", { threadId, shareData: false });

    const sent = JSON.stringify(openai.bodies);
    expect(openai.bodies).toHaveLength(3);
    for (const secret of [
      "Fulano",
      "com quem estão",
      "Leitora Teste",
      "emprestado para",
      "“Lido”",
      "confirmado pelo leitor",
      "Está na sua pilha",
    ])
      expect(sent, secret).not.toContain(secret);
    expect(sent).toContain("quero reler");
    expect(sent).toContain("⟦cartão mostrado: colocar na estante");

    const flags = await testDb.assistantMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: "asc" },
      select: { withAccountData: true },
    });
    expect(flags.map((f) => f.withAccountData)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);

    openai.bodies = [];
    openai.rounds = [say("Oi")];
    await run("voltei", { threadId });
    expect(JSON.stringify(openai.bodies)).toContain("Fulano Segredo");
  });

  it("answers account checks with the same generic error", async () => {
    await testDb.userBook.create({
      data: { userId: USER, bookId: "book-1", status: "WANT", format: "EBOOK" },
    });
    const session = {
      book_id: "book-1",
      minutes: 30,
      page_end: 10,
      percent_end: null,
      audio_position_minutes: null,
      date: null,
    };
    const want = { book_id: "book-1", status: "WANT" };
    const errors = [
      (await propose("propose_shelf_status", want, false)).output.error,
      (await propose("propose_log_session", session, false)).output.error,
    ];
    await testDb.userBook.updateMany({ data: { status: "READING" } });
    errors.push(
      (await propose("propose_log_session", session, false)).output.error,
    );
    expect(errors[0]).toBeTruthy();
    expect(new Set(errors).size).toBe(1);
  });

  it("stops between rounds when the reader turns sharing off", async () => {
    openai.rounds = [
      call(["get_my_shelf", { status: null, query: null, limit: 5 }]),
      say("Nunca enviado"),
    ];
    const { events } = await run("minha estante", {
      stillShared: async () => false,
    });
    expect(openai.bodies).toHaveLength(1);
    expect(events.at(-1)).toMatchObject({ type: "error" });
  });
});

describe("limits", () => {
  it("runs at most eight calls a round and never repeats one", async () => {
    const search = (query: string): [string, { query: string }] => [
      "search_books",
      { query },
    ];
    openai.rounds = [
      call(
        ...["um", "dois", "tres", "quatro", "cinco", "um"].map(search),
        ...["seis", "sete", "oito", "nove"].map(search),
      ),
      call(search("um")),
      say("Pronto."),
    ];
    await run("busca");
    expect(catalog.searches).toBe(7);
    const first = outputs(openai.bodies[1]);
    expect(first).toHaveLength(10);
    expect(first[5].note).toContain("idêntica");
    expect(first[8].error).toContain("Limite de 8");
    expect(outputs(openai.bodies[2])[10].note).toContain("idêntica");
  });

  it("does not show the same card twice", async () => {
    const goal: [string, Record<string, unknown>] = [
      "propose_goal",
      { year: today().getUTCFullYear(), target: 12 },
    ];
    openai.rounds = [call(goal, goal), say("Pronto.")];
    const { events } = await run("meta de 12");
    expect(cards(events)).toHaveLength(1);
  });

  it("caps each output and tells the real totals", async () => {
    await testDb.book.createMany({
      data: Array.from({ length: 45 }, (_, i) => ({
        id: `many-${i}`,
        title: `Livro ${i}`,
        authors: ["Autora"],
      })),
    });
    await testDb.review.createMany({
      data: Array.from({ length: 45 }, (_, i) => ({
        userId: USER,
        bookId: `many-${i}`,
        rating: 4,
        text: i < 44 ? "x".repeat(600) : null,
      })),
    });
    await testDb.quote.createMany({
      data: Array.from({ length: 50 }, () => ({
        userId: USER,
        bookId: "many-1",
        text: "y".repeat(500),
      })),
    });
    openai.rounds = [
      call(["get_my_reviews_and_quotes", { book_id: null }]),
      say("Você tem 45."),
    ];
    await run("quantas resenhas eu tenho?");
    const item = (openai.bodies[1].input as { output?: string }[]).at(-1)!;
    expect(item.output!.length).toBeLessThanOrEqual(MAX_TOOL_OUTPUT_CHARS);
    const output = JSON.parse(item.output!);
    expect(output).toMatchObject({
      total_ratings: 45,
      total_with_text: 44,
      total_quotes: 50,
      truncated: true,
    });
    expect(output.reviews.length).toBeGreaterThan(0);
  });

  it("answers without tools once the message is expensive", async () => {
    openai.rounds = [
      () => [
        completed(
          [
            {
              type: "function_call",
              id: "fc_big",
              call_id: "call_big",
              name: "get_reading_now",
              arguments: "{}",
              status: "completed",
            },
          ],
          { input_tokens: 45_000, output_tokens: 10 },
        ),
      ],
      say("Resumo."),
    ];
    await run("tudo");
    expect(openai.bodies.map((b) => b.tool_choice)).toEqual(["auto", "none"]);
    expect(openai.bodies[0].max_output_tokens).toBe(8000);
  });

  it("stops one reader before the site budget is gone", async () => {
    expect(dailyReaderTokens()).toBeLessThan(dailyTokenBudget() / 4);
    expect(dailyReaderTokens()).toBeGreaterThanOrEqual(40 * 15_000);
    await testDb.assistantUsage.create({
      data: {
        userId: USER,
        day: today(),
        messages: 3,
        inputTokens: dailyReaderTokens() - 1,
      },
    });
    await expect(consumeDailyMessage(USER)).resolves.toBe(36);
    await testDb.assistantUsage.updateMany({
      data: { inputTokens: { increment: 1 } },
    });
    await expect(consumeDailyMessage(USER)).rejects.toMatchObject({
      status: 429,
    });
  });

  it("keeps the order of cards while tools run together", async () => {
    await testDb.book.create({
      data: { id: "book-2", title: "Véspera", authors: ["Carla Madeira"] },
    });
    openai.rounds = [
      call(
        [
          "propose_create_list",
          {
            title: "Lenta",
            note: null,
            visibility: "PRIVATE",
            book_ids: ["book-1", "book-2"],
          },
        ],
        ["propose_goal", { year: today().getUTCFullYear(), target: 9 }],
      ),
      say("Pronto."),
    ];
    const { events } = await run("lista e meta");
    expect(cards(events).map((c) => c.kind)).toEqual(["create_list", "goal"]);
  });
});

describe("interrupted answers", () => {
  it("counts tokens and keeps the text when the reader stops", async () => {
    const abort = new AbortController();
    openai.rounds = [stalls("Metade da resposta")];
    const { events, result } = await run("conta tudo", {
      signal: abort.signal,
      send: (e) => e.type === "delta" && abort.abort(),
    });
    expect(result).toMatchObject({ saved: true, failed: false });
    expect(events.some((e) => e.type === "error")).toBe(false);
    const row = await usage();
    expect(row!.inputTokens).toBeGreaterThan(1000);
    expect(row!.outputTokens).toBeGreaterThan(0);
  });

  it.each([
    ["silence", { total: 5000, idle: 40 }],
    ["the total time", { total: 40, idle: 5000 }],
  ])("gives up after %s", async (_, timeouts) => {
    openai.rounds = [stalls("Começo")];
    const { events, result } = await run("oi", { timeouts });
    expect(events.at(-1)).toMatchObject({
      type: "error",
      message: expect.stringContaining("demorou demais"),
    });
    expect(result.saved).toBe(true);
    expect((await usage())!.inputTokens).toBeGreaterThan(0);
  });

  it("ends quietly but counts tokens when the conversation is deleted", async () => {
    openai.rounds = [
      () =>
        (async function* () {
          yield delta("Oi");
          await deleteAllAssistantThreads();
          yield completed([]);
        })(),
    ];
    const { events, result } = await run("oi");
    expect(result.saved).toBe(false);
    expect(events.some((e) => e.type === "error")).toBe(false);
    expect(await usage()).toMatchObject({ inputTokens: 100 });
    expect(await testDb.assistantMessage.count()).toBe(0);
  });

  it("reuses the question on retry instead of duplicating it", async () => {
    openai.rounds = [];
    const first = await run("me indica um livro");
    expect(first.result.refundable).toBe(true);
    const { threadId } = first.result;

    openai.bodies = [];
    openai.rounds = [stalls("Pela metade")];
    await run("me indica um livro", {
      threadId,
      retry: true,
      timeouts: { total: 40, idle: 40 },
    });
    openai.bodies = [];
    openai.rounds = [say("Torto Arado.")];
    await run("me indica um livro", { threadId, retry: true });

    expect(openai.bodies[0].input).toEqual([
      { role: "user", content: "me indica um livro" },
    ]);
    const saved = await testDb.assistantMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: "asc" },
      select: { role: true, content: true },
    });
    expect(saved).toEqual([
      { role: "USER", content: "me indica um livro" },
      { role: "ASSISTANT", content: "Torto Arado." },
    ]);
  });
});

describe("shelf knowledge", () => {
  const search = async () =>
    (
      (await runTool(
        "search_books",
        { query: "duna" },
        { userId: USER, shareData: true, emit: () => {} },
      )) as {
        results: { id: string; my_status: string | null; pages: number }[];
      }
    ).results;

  it("does not take a sequel for the book already read", async () => {
    const work = await testDb.work.create({
      data: { key: "duna|herbert", title: "Duna", author: "Frank Herbert" },
    });
    await testDb.book.create({
      data: {
        id: "duna-br",
        title: "Duna",
        authors: ["Frank Herbert"],
        workId: work.id,
        pageCount: 680,
      },
    });
    await testDb.userBook.create({
      data: { userId: USER, bookId: "duna-br", status: "READ" },
    });
    catalog.volumes = [
      {
        id: "sequel",
        volumeInfo: { title: "Filhos de Duna", authors: ["Frank Herbert"] },
      },
      {
        id: "other-edition",
        volumeInfo: { title: "Duna", authors: ["Herbert, Frank"] },
      },
      {
        id: "namesake",
        volumeInfo: { title: "Duna", authors: ["Outra Pessoa"] },
      },
    ];
    expect(await search()).toMatchObject([
      { id: "sequel", my_status: null, pages: null },
      { id: "other-edition", my_status: "READ", pages: 680 },
      { id: "namesake", my_status: null, pages: null },
    ]);
  });

  it("finds subjects beyond the most read books", async () => {
    await testDb.book.createMany({
      data: Array.from({ length: 70 }, (_, i) => ({
        id: `z${i}`,
        title: `Comum ${i}`,
        authors: ["Autora"],
        categories: ["Romance"],
      })),
    });
    await testDb.userBook.createMany({
      data: Array.from({ length: 70 }, (_, i) => ({
        userId: USER,
        bookId: `z${i}`,
        status: "READ" as const,
      })),
    });
    await testDb.book.create({
      data: {
        id: "rare",
        title: "Raro",
        authors: ["Autora"],
        categories: ["Náutica 100%"],
      },
    });
    const discover = async (subject: string) =>
      (
        (await runTool(
          "discover_books",
          { max_pages: null, min_pages: null, language: null, subject },
          { userId: USER, shareData: false, emit: () => {} },
        )) as { books: { id: string }[] }
      ).books.map((b) => b.id);
    expect(await discover("náutica")).toEqual(["rare"]);
    expect(await discover("100%")).toEqual(["rare"]);
    expect(await discover("1%0")).toEqual([]);
  });
});

describe("long conversations", () => {
  it("opens with the newest messages", async () => {
    const thread = await testDb.assistantThread.create({
      data: { userId: USER, title: "Longa" },
    });
    const start = Date.now() - 1_000_000;
    await testDb.assistantMessage.createMany({
      data: Array.from({ length: 304 }, (_, i) => ({
        threadId: thread.id,
        role: i % 2 ? ("ASSISTANT" as const) : ("USER" as const),
        content: `m${i}`,
        createdAt: new Date(start + i * 1000),
      })),
    });
    const loaded = await loadAssistantThread(thread.id);
    const messages = loaded.ok ? loaded.data!.messages : [];
    expect(messages).toHaveLength(300);
    expect(messages[0].content).toBe("m4");
    expect(messages.at(-1)!.content).toBe("m303");
    expect(await loadAssistantThread("nope")).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });
});

describe("assistant route guards", () => {
  const post = (body: unknown, headers: Record<string, string>) =>
    POST(
      new Request("http://localhost/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
    );
  const same = { "Sec-Fetch-Site": "same-origin" };

  it("needs a same-origin signal when Origin is missing", async () => {
    openai.rounds = [say("Oi"), say("Oi")];
    expect((await post({ message: "oi" }, {})).status).toBe(403);
    expect(
      (await post({ message: "oi" }, { "Sec-Fetch-Site": "cross-site" }))
        .status,
    ).toBe(403);
    for (const headers of [same, { origin: "http://localhost" }]) {
      const res = await post({ message: "oi" }, headers);
      expect(res.status).toBe(200);
      await res.text();
    }
  });

  it("gives the message back when OpenAI fails and flags cut answers", async () => {
    const failed = await (await post({ message: "oi" }, same)).text();
    expect(failed).toContain('"type":"error"');
    expect(failed).not.toContain('"type":"done"');
    expect((await usage())!.messages).toBe(0);

    openai.bodies = [];
    openai.rounds = [say("Resposta cortada", "incomplete")];
    const cut = await (await post({ message: "oi" }, same)).text();
    expect(JSON.parse(cut.trim().split("\n").at(-1)!)).toMatchObject({
      type: "done",
      truncated: true,
      remaining: 39,
    });
    expect((await usage())!.messages).toBe(1);
  });

  it("never shares more than the screen says", async () => {
    await testDb.user.update({
      where: { id: USER },
      data: { assistantShareData: true },
    });
    openai.rounds = [say("Oi"), say("Oi"), say("Oi")];
    for (const shareData of [false, true, undefined])
      await (await post({ message: "oi", shareData }, same)).text();
    expect(
      openai.bodies.map((b) => b.instructions!.includes("Leitora Teste")),
    ).toEqual([false, true, true]);
  });

  it("never confirms a card of someone else", async () => {
    openai.rounds = [
      call(["propose_goal", { year: today().getUTCFullYear(), target: 3 }]),
      say("Pronto."),
    ];
    const { events, result } = await run("meta");
    viewer.id = "someone-else";
    expect(
      (await confirmAssistantAction(result.messageId, cards(events)[0].id)).ok,
    ).toBe(false);
    expect(await testDb.readingGoal.count()).toBe(0);
  });

  it("refuses a loan that ends in the past", async () => {
    const { output } = await propose("propose_loan", {
      book_id: "book-1",
      person: "Ana",
      due_on: toISODay(addDays(today(), -1)),
    });
    expect(output.error).toBeTruthy();
  });
});
