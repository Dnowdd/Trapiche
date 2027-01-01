import { UnavailableError } from "./action-error";
import { openDataRow, refreshBook } from "./books";
import { expireBooks } from "./cache-tags";
import { db } from "./db";
import type { Prisma } from "./generated/prisma/client";
import { ISBNDB_COVERS_HOST, isbndbRetiredAt } from "./isbndb";
import { SEARCH_MISS_DAYS } from "./search-misses";

const DAY = 86_400_000;
const DELETE_BATCH = 1000;
const DELETE_BUDGET_MS = 10_000;
const REFRESH_LIMIT = 100;
const REFRESH_AT_ONCE = 5;
const REFRESH_BUDGET_MS = 60_000;
const REPLACE_LIMIT = 500;

async function deleteInBatches(
  find: () => Promise<{ id: string }[]>,
  remove: (ids: string[]) => Promise<{ count: number }>,
  batch = DELETE_BATCH,
) {
  const deadline = Date.now() + DELETE_BUDGET_MS;
  let deleted = 0;
  for (;;) {
    const rows = await find();
    if (rows.length) deleted += (await remove(rows.map((r) => r.id))).count;
    if (rows.length < batch || Date.now() >= deadline) return { deleted };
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

const IMPORT_DAYS = 90;
const UNCONFIRMED_DAYS = 30;

export function deleteOldImports(now = new Date()) {
  const where = {
    status: { not: "RUNNING" },
    createdAt: { lt: new Date(now.getTime() - IMPORT_DAYS * DAY) },
  } satisfies Prisma.ImportJobWhereInput;
  return deleteInBatches(
    () => db.importJob.findMany({ where, select: { id: true }, take: 100 }),
    (ids) => db.importJob.deleteMany({ where: { ...where, id: { in: ids } } }),
    100,
  );
}

/** Nobody has ever been able to enter these accounts, and they hold an e-mail and an @ hostage. */
export function deleteUnconfirmedAccounts(now = new Date()) {
  const where = {
    emailVerified: false,
    isAdmin: false,
    suspendedAt: null,
    createdAt: { lt: new Date(now.getTime() - UNCONFIRMED_DAYS * DAY) },
    sessions: { none: {} },
    accounts: { none: { providerId: { not: "credential" } } },
    shelf: { none: {} },
    reviews: { none: {} },
    quotes: { none: {} },
    ownedLists: { none: {} },
  } satisfies Prisma.UserWhereInput;
  return deleteInBatches(
    () => db.user.findMany({ where, select: { id: true }, take: DELETE_BATCH }),
    (ids) => db.user.deleteMany({ where: { ...where, id: { in: ids } } }),
  );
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

const NO_OPEN_DATA = {
  subtitle: null,
  publisher: null,
  publishedDate: null,
  pageCount: null,
  language: null,
  categories: [],
  description: null,
  coverUrl: null,
  dimensions: null,
};

async function replaceIsbndbBook(book: { id: string; curatedAt: Date | null }) {
  const row = await openDataRow(book.id);
  const { description = null, coverUrl = null } = row ?? {};
  await db.book.update({
    where: { id: book.id },
    data: {
      ...(book.curatedAt ? { description, coverUrl } : (row ?? NO_OPEN_DATA)),
      syncedAt: new Date(),
    },
  });
  return row != null;
}

const borrowedCovers = {
  coverUrl: { startsWith: `https://${ISBNDB_COVERS_HOST}/` },
  NOT: { id: { startsWith: "IDB" } },
};

async function returnBorrowedCovers() {
  const books = await db.book.findMany({
    where: borrowedCovers,
    take: REPLACE_LIMIT,
    select: { id: true },
  });
  const ids = books.map((b) => b.id);
  if (!ids.length) return 0;
  await db.book.updateMany({
    where: { id: { in: ids } },
    data: { coverUrl: null },
  });
  await expireBooks(ids);
  return ids.length;
}

export async function replaceIsbndbData(budgetMs = REFRESH_BUDGET_MS) {
  const retiredAt = isbndbRetiredAt();
  if (!retiredAt) return { active: false };
  const covers = await returnBorrowedCovers();
  const deadline = Date.now() + budgetMs;
  const where = { id: { startsWith: "IDB" }, syncedAt: { lt: retiredAt } };
  const books = await db.book.findMany({
    where,
    orderBy: { syncedAt: "asc" },
    take: REPLACE_LIMIT,
    select: { id: true, curatedAt: true },
  });
  const result = {
    active: true,
    covers,
    replaced: 0,
    emptied: 0,
    failed: 0,
  };
  for (let i = 0; i < books.length; i += REFRESH_AT_ONCE) {
    if (Date.now() >= deadline) break;
    const batch = books.slice(i, i + REFRESH_AT_ONCE);
    const outcomes = await Promise.allSettled(batch.map(replaceIsbndbBook));
    for (const o of outcomes) {
      if (o.status === "rejected") result.failed++;
      else if (o.value) result.replaced++;
      else result.emptied++;
    }
    await expireBooks(batch.map((b) => b.id));
  }
  const left = await db.book.count({ where: { OR: [where, borrowedCovers] } });
  return { ...result, left };
}
