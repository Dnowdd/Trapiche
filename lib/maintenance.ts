import { UnavailableError } from "./action-error";
import { refreshBook } from "./books";
import { db } from "./db";
import { SEARCH_MISS_DAYS } from "./search-misses";

const DAY = 86_400_000;
const DELETE_BATCH = 1000;
const DELETE_BUDGET_MS = 10_000;
const REFRESH_LIMIT = 100;
const REFRESH_AT_ONCE = 5;
const REFRESH_BUDGET_MS = 60_000;

async function deleteInBatches(
  find: () => Promise<{ id: string }[]>,
  remove: (ids: string[]) => Promise<{ count: number }>,
) {
  const deadline = Date.now() + DELETE_BUDGET_MS;
  let deleted = 0;
  for (;;) {
    const rows = await find();
    if (rows.length) deleted += (await remove(rows.map((r) => r.id))).count;
    if (rows.length < DELETE_BATCH || Date.now() >= deadline)
      return { deleted };
  }
}

export function deleteExpiredSessions(now = new Date()) {
  const where = { expiresAt: { lt: now } };
  return deleteInBatches(
    () =>
      db.session.findMany({ where, select: { id: true }, take: DELETE_BATCH }),
    (ids) => db.session.deleteMany({ where: { ...where, id: { in: ids } } }),
  );
}

export function deleteExpiredVerifications(now = new Date()) {
  const where = { expiresAt: { lt: now } };
  return deleteInBatches(
    () =>
      db.verification.findMany({
        where,
        select: { id: true },
        take: DELETE_BATCH,
      }),
    (ids) =>
      db.verification.deleteMany({ where: { ...where, id: { in: ids } } }),
  );
}

export async function deleteOldSearchMisses(now = new Date()) {
  const { count } = await db.searchMiss.deleteMany({
    where: { lastAt: { lt: new Date(now.getTime() - SEARCH_MISS_DAYS * DAY) } },
  });
  return { deleted: count };
}

export async function cancelStaleImports(now = new Date()) {
  const { count } = await db.importJob.updateMany({
    where: {
      status: "RUNNING",
      createdAt: { lt: new Date(now.getTime() - 7 * DAY) },
    },
    data: { status: "CANCELED", finishedAt: now },
  });
  return { canceled: count };
}

function staleGoogleBooks(before: Date) {
  return db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Book"
    WHERE length("id") = 12
      AND "id" !~ '^OL[0-9]+M$'
      AND "curatedAt" IS NULL
      AND "syncedAt" < ${before.toISOString()}::timestamp
    ORDER BY "syncedAt", "id"
    LIMIT ${REFRESH_LIMIT}`;
}

export async function refreshGoogleBooks(budgetMs = REFRESH_BUDGET_MS) {
  if (!process.env.GOOGLE_BOOKS_API_KEY)
    throw new Error("GOOGLE_BOOKS_API_KEY not set");
  const deadline = Date.now() + budgetMs;
  const dayAgo = new Date(Date.now() - DAY);
  const ids = (await staleGoogleBooks(dayAgo)).map((b) => b.id);
  const result = {
    stale: ids.length,
    refreshed: 0,
    failed: 0,
    stopped: null as string | null,
  };
  for (let i = 0; i < ids.length && !result.stopped; i += REFRESH_AT_ONCE) {
    if (Date.now() >= deadline) return { ...result, stopped: "time" };
    const batch = ids.slice(i, i + REFRESH_AT_ONCE);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), deadline - Date.now());
    });
    const outcomes = await Promise.race([
      Promise.allSettled(batch.map(refreshBook)),
      late,
    ]);
    clearTimeout(timer);
    for (const o of outcomes ?? []) {
      if (o.status === "fulfilled") {
        result.refreshed++;
        continue;
      }
      result.failed++;
      if (o.reason instanceof UnavailableError) result.stopped = "unavailable";
      else console.error("[cron] book refresh failed", o.reason);
    }
    if (!outcomes) result.stopped = "time";
    // A failed book also goes to the end of the queue, or the oldest ones would block every run.
    await db.book.updateMany({
      where: { id: { in: batch }, syncedAt: { lt: dayAgo } },
      data: { syncedAt: new Date() },
    });
  }
  return result;
}
