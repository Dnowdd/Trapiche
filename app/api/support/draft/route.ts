import { after, NextResponse } from "next/server";
import { assistantEnabled } from "@/lib/assistant/config";
import {
  assertGlobalBudget,
  AssistantRequestError,
} from "@/lib/assistant/runner";
import {
  draftSupportReply,
  parseDraftRequest,
} from "@/lib/assistant/support-reply";
import { db } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { sameOrigin } from "@/lib/same-origin";
import { getViewerId } from "@/lib/session";
import type { DraftEvent } from "@/lib/support-draft";

export const maxDuration = 90;

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const userId = await getViewerId();
  if (!userId) return fail("Entre na sua conta.", 401);
  if (!sameOrigin(request)) return fail("Origem não permitida.", 403);
  const viewer = await db.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, suspendedAt: true },
  });
  if (!viewer?.isAdmin || viewer.suspendedAt)
    return fail("Só admins podem fazer isso.", 403);
  if (!assistantEnabled())
    return fail("A IA não está configurada neste ambiente.", 503);

  const draft = parseDraftRequest(await request.json().catch(() => null));
  if (typeof draft === "string") return fail(draft, 400);
  if (!(await db.supportTicket.count({ where: { id: draft.ticketId } })))
    return fail("Ticket não encontrado.", 404);
  if ((await consumeRateLimit(`support-draft:${userId}`, 15, 60_000)).limited)
    return fail("Muitos rascunhos seguidos. Espere um minuto.", 429);
  try {
    await assertGlobalBudget();
  } catch (err) {
    if (!(err instanceof AssistantRequestError)) throw err;
    return fail("O limite de uso da IA de hoje acabou. Amanhã ela volta.", 503);
  }

  const closed = new AbortController();
  const signal = AbortSignal.any([request.signal, closed.signal]);
  const encoder = new TextEncoder();
  let work = Promise.resolve();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: DraftEvent) => {
        if (signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed.abort();
        }
      };
      work = draftSupportReply({ userId, request: draft, send, signal })
        .catch((err) => {
          console.error("[support-reply] route", err);
          send({ type: "error", message: "Algo deu errado. Tente de novo." });
        })
        .finally(() => {
          try {
            controller.close();
          } catch {
            closed.abort();
          }
        });
    },
    cancel() {
      closed.abort();
    },
  });
  after(() => work);

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
