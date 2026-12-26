import { db } from "@/lib/db";
import { act, ApiError, apiRoute } from "@/lib/api/http";
import { apiSession, apiSessionSelect } from "@/lib/api/sessions";
import { num, str } from "@/lib/api/write";
import {
  deleteReadingSession,
  updateReadingSession,
} from "@/lib/actions/sessions";
import { editableSession } from "@/lib/reading-sessions";

type P = { id: string };

async function ownSession(userId: string, id: string) {
  const row = await db.readingSession.findFirst({
    where: { id, userId },
    select: apiSessionSelect,
  });
  if (!row)
    throw new ApiError(404, "not_found", "Registro de leitura não encontrado.");
  return row;
}

export const PATCH = apiRoute<P>(
  async ({ userId, body }, { id }) => {
    const b = await body();
    const current = editableSession(await ownSession(userId, id), null);
    await act(userId, () =>
      updateReadingSession(id, {
        date: str(b, "date") ?? current.date,
        pageEnd: num(b, "pageEnd") ?? current.pageEnd,
        percentEnd: num(b, "percentEnd") ?? current.percent ?? undefined,
        audioPosition: num(b, "audioPosition"),
        minutes: num(b, "minutes") ?? current.minutes,
        note:
          b.note === null ? "" : (str(b, "note") ?? current.note ?? undefined),
      }),
    );
    return { data: apiSession(await ownSession(userId, id)) };
  },
  { write: true },
);

export const DELETE = apiRoute<P>(
  async ({ userId }, { id }) => {
    await ownSession(userId, id);
    await act(userId, () => deleteReadingSession(id));
    return { ok: true };
  },
  { write: true },
);
