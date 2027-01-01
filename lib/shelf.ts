import { fail } from "./actions/result";
import {
  MIN_READING_YEAR,
  parsePartialISO,
  today,
  type PartialDate,
} from "./dates";
import type { Prisma, UserBook } from "./generated/prisma/client";
import {
  fractionOf,
  pageFromFraction,
  pagesOf,
  type ProgressState,
} from "./progress";
import { rescalePages } from "./reading-sessions";

export type Tx = Prisma.TransactionClient;

export const sessionSlot = {
  id: true,
  date: true,
  datePrecision: true,
  createdAt: true,
  pages: true,
  pageEnd: true,
  progressEnd: true,
  format: true,
} as const;

export type SessionRow = Prisma.ReadingSessionGetPayload<{
  select: typeof sessionSlot;
}>;

export const NO_PROGRESS = {
  currentPage: 0,
  progressPercent: null,
  audioPosition: null,
} as const;

export function progressFrom(
  session: Pick<SessionRow, "pageEnd" | "progressEnd"> | null,
  entry: Pick<ProgressState, "format" | "audioLength">,
  pageCount: number | null,
) {
  if (!session) return NO_PROGRESS;
  const fraction =
    session.progressEnd ?? (pageCount ? session.pageEnd / pageCount : null);
  return {
    currentPage:
      session.progressEnd != null && pageCount
        ? pageFromFraction(session.progressEnd, pageCount)
        : session.pageEnd,
    progressPercent:
      entry.format === "EBOOK" && fraction != null
        ? Math.round(fraction * 1000) / 10
        : null,
    audioPosition:
      entry.format === "AUDIO" && fraction != null && entry.audioLength
        ? Math.round(fraction * entry.audioLength)
        : null,
  };
}

export async function lockUser(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
}

export async function shelfEntry(tx: Tx, userId: string, bookId: string) {
  return tx.userBook.upsert({
    where: { userId_bookId: { userId, bookId } },
    create: { userId, bookId },
    // A non-empty update takes the row lock that serializes shelf changes.
    update: { userId },
  });
}

export async function activeReading(tx: Tx, userId: string, bookId: string) {
  return tx.reading.findFirst({
    where: { userId, bookId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
}

export function parsePartial(
  value: unknown,
  label: string,
): PartialDate | null {
  if (value == null || value === "") return null;
  const parsed = typeof value === "string" ? parsePartialISO(value) : null;
  if (!parsed) fail(`Confira ${label}.`);
  const subject = `${label[0].toUpperCase()}${label.slice(1)}`;
  if (parsed.date > today()) fail(`${subject} não pode ser no futuro.`);
  if (parsed.date.getUTCFullYear() < MIN_READING_YEAR)
    fail(`${subject} não pode ser antes de ${MIN_READING_YEAR}.`);
  return parsed;
}

export function parseOptionalText(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v) return null;
  if (v.length > max) fail(`O texto pode ter no máximo ${max} caracteres.`);
  return v;
}

export function parsePageCount(value: unknown) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 10000)
    fail("Informe o total de páginas (de 1 a 10.000).");
  return n;
}

type Paged = { id: string; pageCount: number | null };

async function rescaleSessions(
  tx: Tx,
  { userId, bookId }: UserBook,
  from: number | null,
  to: number | null,
) {
  if (!from || !to || from === to) return;
  const sessions = await tx.readingSession.findMany({
    where: { userId, bookId },
    select: { ...sessionSlot, readingId: true },
  });
  for (const mine of Map.groupBy(sessions, (s) => s.readingId).values()) {
    const scaled = rescalePages(mine, from, to);
    for (const s of mine) {
      const is = scaled.get(s.id)!;
      if (is.pageEnd !== s.pageEnd || is.pages !== s.pages)
        await tx.readingSession.update({ where: { id: s.id }, data: is });
    }
  }
}

export async function setOwnPages(
  tx: Tx,
  entry: UserBook,
  book: Paged,
  own: number | null,
  was = pagesOf(entry, book),
) {
  const pageCount = own === book.pageCount ? null : own;
  const total = pageCount ?? book.pageCount;
  if (pageCount === entry.pageCount && total === was) return entry;
  const fraction = entry.format === "PRINT" ? null : fractionOf(entry, total);
  await rescaleSessions(tx, entry, was, total);
  return tx.userBook.update({
    where: { id: entry.id },
    data: {
      pageCount,
      ...(total && entry.status === "READ"
        ? { currentPage: total }
        : total && fraction != null
          ? { currentPage: pageFromFraction(fraction, total) }
          : {}),
    },
  });
}

export async function withPages(
  tx: Tx,
  entry: UserBook,
  book: Paged,
  value: unknown,
) {
  const known = pagesOf(entry, book);
  const typed = known && Number(value) === 0 ? null : parsePageCount(value);
  if (!typed) return { entry, total: known };
  if (book.pageCount || entry.pageCount)
    return { entry: await setOwnPages(tx, entry, book, typed), total: typed };
  await tx.book.updateMany({
    where: { id: book.id, OR: [{ pageCount: null }, { pageCount: 0 }] },
    data: { pageCount: typed },
  });
  return { entry, total: typed };
}

export function parsePage(value: unknown, pageCount: number | null) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) fail("Informe uma página válida.");
  if (pageCount && n > pageCount) fail(`Esse livro tem ${pageCount} páginas.`);
  return n;
}
