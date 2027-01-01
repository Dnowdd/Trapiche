"use server";

import { revalidate } from "../revalidate";
import { expireBooks, expireReview } from "../cache-tags";
import { db } from "../db";
import { isGoogleBook } from "../book-source";
import { ensureBook } from "../books";
import { isManualId } from "../manual-books";
import { editionIds } from "../works";
import {
  addDays,
  fmtPartial,
  periodEnd,
  spanDays,
  today,
  type PartialDate,
} from "../dates";
import { editionsOf } from "../queries/book";
import { getShelfPage } from "../queries/profile";
import { isAdmin } from "../queries/reports";
import { fail, throttle, withUser } from "./result";
import {
  dropBareRating,
  parseReview,
  upsertReview,
  type ReviewInput,
} from "../reviews";
import {
  fractionOf,
  pageFromFraction,
  pagesOf,
  parseDuration,
  roundPercent,
  type ReadingFormat,
} from "../progress";
import { sortSessions } from "../reading-sessions";
import {
  activeReading,
  lockUser,
  NO_PROGRESS,
  parseOptionalText,
  parsePage,
  parsePageCount,
  parsePartial,
  progressFrom,
  sessionSlot,
  setOwnPages,
  shelfEntry,
  withPages,
  type Tx,
} from "../shelf";
import type {
  ActivityKind,
  Prisma,
  UserBook,
} from "../generated/prisma/client";

export type SimpleStatus = "WANT" | "READING" | "REREADING";

const MAX_FAVORITES = 5;

const SHELF_KINDS: ActivityKind[] = [
  "ADDED_TO_SHELF",
  "STARTED",
  "FINISHED",
  "ABANDONED",
];
const UNDO_WINDOW_MS = 30 * 60_000;
const REPEAT_WINDOW_MS = 60_000;

const undoWindow = () => ({ gte: new Date(Date.now() - UNDO_WINDOW_MS) });

const changedWithin = (entry: UserBook, ms: number) =>
  entry.statusChangedAt != null &&
  Date.now() - entry.statusChangedAt.getTime() < ms;

async function logShelfActivity(
  tx: Tx,
  data: Prisma.ActivityUncheckedCreateInput & { bookId: string },
) {
  await tx.activity.deleteMany({
    where: {
      userId: data.userId,
      bookId: data.bookId,
      kind: { in: SHELF_KINDS },
      createdAt: undoWindow(),
      NOT: { kind: "FINISHED", reading: { status: "FINISHED" } },
    },
  });
  await tx.activity.create({ data });
}

function finishedLongAgo(reading: {
  endedAt: Date | null;
  endPrecision: PartialDate["precision"];
}) {
  return (
    reading.endedAt != null &&
    periodEnd({ date: reading.endedAt, precision: reading.endPrecision }) <
      addDays(today(), -1)
  );
}

async function undoRecentFinish(
  tx: Tx,
  entry: UserBook,
  book: { pageCount: number | null },
) {
  if (entry.status !== "READ" || !changedWithin(entry, UNDO_WINDOW_MS))
    return entry;
  const { userId, bookId } = entry;
  const finish = await tx.activity.findFirst({
    where: {
      userId,
      bookId,
      kind: "FINISHED",
      createdAt: undoWindow(),
      reading: { status: "FINISHED" },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      reading: { include: { sessions: { select: sessionSlot } } },
    },
  });
  if (!finish?.reading || finishedLongAgo(finish.reading)) return entry;
  await tx.reading.update({
    where: { id: finish.reading.id },
    data: { status: "ACTIVE", endedAt: null, endPrecision: "DAY" },
  });
  await tx.activity.delete({ where: { id: finish.id } });
  const last = sortSessions(finish.reading.sessions).at(-1) ?? null;
  return tx.userBook.update({
    where: { id: entry.id },
    data: progressFrom(last, entry, pagesOf(entry, book)),
  });
}

async function alreadyFinished(
  tx: Tx,
  entry: UserBook,
  dates: ReturnType<typeof parseDates>,
) {
  if (entry.status !== "READ" || !changedWithin(entry, REPEAT_WINDOW_MS))
    return false;
  const { userId, bookId } = entry;
  const same = await tx.reading.count({
    where: { userId, bookId, status: "FINISHED", ...dates },
  });
  return same > 0;
}

async function finishedCount(tx: Tx, userId: string, bookId: string) {
  return tx.reading.count({ where: { userId, bookId, status: "FINISHED" } });
}

async function closeActive(
  tx: Tx,
  userId: string,
  bookId: string,
  currentPage: number,
) {
  const active = await activeReading(tx, userId, bookId);
  if (!active) return;
  const sessions = await tx.readingSession.count({
    where: { readingId: active.id },
  });
  if (sessions === 0) {
    await tx.reading.delete({ where: { id: active.id } });
    await dropUnlinkedActivity(tx, userId, bookId, "STARTED");
    return;
  }
  await tx.reading.update({
    where: { id: active.id },
    data: { status: "ABANDONED", endedAt: today(), endPage: currentPage },
  });
}

export async function setShelfStatus(
  bookId: string,
  status: SimpleStatus | null,
  input: { startedAt?: string | null } = {},
) {
  return withUser(async (userId) => {
    // Leaving the shelf must work even for a hidden book.
    if (
      status === null &&
      !(await db.userBook.count({ where: { userId, bookId } }))
    )
      return;
    const book =
      status === null ? { pageCount: null } : await ensureBook(bookId);
    const start = parsePartial(input.startedAt, "a data de início");
    const ids = status === null ? await editionIds(bookId) : [];
    const dropped = await db.$transaction(async (tx) => {
      if (status === null) await lockUser(tx, userId);
      let entry = await shelfEntry(tx, userId, bookId);
      if (entry.status === status) return [];

      if (status === null) {
        await tx.reading.deleteMany({ where: { userId, bookId } });
        await tx.activity.deleteMany({
          where: { userId, bookId, kind: { in: SHELF_KINDS } },
        });
        await tx.userBook.update({
          where: { id: entry.id },
          data: {
            ...NO_PROGRESS,
            status: null,
            statusChangedAt: new Date(),
            abandonReason: null,
            wantsToReturn: true,
          },
        });
        return dropBareRating(tx, userId, ids);
      }

      if (status !== "REREADING")
        entry = await undoRecentFinish(tx, entry, book);

      if (status === "WANT") {
        await closeActive(tx, userId, bookId, entry.currentPage);
        await tx.userBook.update({
          where: { id: entry.id },
          data: { ...NO_PROGRESS, status, statusChangedAt: new Date() },
        });
        await logShelfActivity(tx, {
          userId,
          bookId,
          kind: "ADDED_TO_SHELF",
          text: "Quero ler",
        });
        return [];
      }

      const active = await activeReading(tx, userId, bookId);
      if (!active) {
        const done = await finishedCount(tx, userId, bookId);
        if (status === "REREADING" && done === 0)
          fail("Você ainda não terminou esse livro. Marque como “Lendo”.");
        const reading = await tx.reading.create({
          data: {
            userId,
            bookId,
            number: done + 1,
            startedAt: start?.date ?? null,
            startPrecision: start?.precision ?? "DAY",
          },
        });
        await logShelfActivity(tx, {
          userId,
          bookId,
          kind: "STARTED",
          readingId: reading.id,
        });
      }
      await tx.userBook.update({
        where: { id: entry.id },
        data: {
          ...(active ? {} : NO_PROGRESS),
          status,
          statusChangedAt: new Date(),
          abandonReason: null,
        },
      });
      return [];
    });
    dropped.forEach(expireReview);
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function finishBook(
  bookId: string,
  input: { startedAt?: string; finishedAt?: string; review?: ReviewInput },
) {
  return withUser(async (userId) => {
    const book = await ensureBook(bookId);
    const dates = parseDates(input);
    const review = input.review ? parseReview(input.review) : null;
    const ids = review ? await editionIds(bookId) : [];
    const days = spanDays(dates);
    const reviewId = await db.$transaction(async (tx) => {
      if (review) await lockUser(tx, userId);
      const entry = await shelfEntry(tx, userId, bookId);
      const active = await activeReading(tx, userId, bookId);

      if (active || !(await alreadyFinished(tx, entry, dates))) {
        const reading = active
          ? await tx.reading.update({
              where: { id: active.id },
              data: { status: "FINISHED", ...dates },
            })
          : await tx.reading.create({
              data: {
                userId,
                bookId,
                number: (await finishedCount(tx, userId, bookId)) + 1,
                status: "FINISHED",
                ...dates,
              },
            });
        await tx.userBook.update({
          where: { id: entry.id },
          data: {
            status: "READ",
            statusChangedAt: new Date(),
            currentPage: pagesOf(entry, book) ?? entry.currentPage,
            progressPercent:
              entry.format === "EBOOK" ? 100 : entry.progressPercent,
            audioPosition:
              entry.format === "AUDIO"
                ? (entry.audioLength ?? entry.audioPosition)
                : entry.audioPosition,
            abandonReason: null,
          },
        });
        await renumber(tx, userId, bookId);
        await logShelfActivity(tx, {
          userId,
          bookId,
          kind: "FINISHED",
          days,
          readingId: reading.id,
        });
      }
      return review ? upsertReview(tx, userId, bookId, ids, review) : null;
    });
    if (reviewId) expireReview(reviewId);
    await expireBooks([bookId]);
    revalidate();
    return { days };
  });
}

export async function abandonBook(
  bookId: string,
  input: { page: number | string; reason?: string; wantsToReturn: boolean },
) {
  return withUser(async (userId) => {
    const book = await ensureBook(bookId);
    const reason = parseOptionalText(input.reason, 500);
    await db.$transaction(async (tx) => {
      const entry = await shelfEntry(tx, userId, bookId);
      const page = parsePage(input.page, pagesOf(entry, book));
      const again = entry.status === "ABANDONED";
      await tx.userBook.update({
        where: { id: entry.id },
        data: {
          ...(again
            ? {}
            : { status: "ABANDONED", statusChangedAt: new Date() }),
          currentPage: page,
          abandonReason: reason,
          wantsToReturn: Boolean(input.wantsToReturn),
        },
      });
      const last = again
        ? await tx.reading.findFirst({
            where: { userId, bookId, status: "ABANDONED" },
            orderBy: { createdAt: "desc" },
            select: { id: true },
          })
        : null;
      if (last) {
        await tx.reading.update({
          where: { id: last.id },
          data: { endPage: page },
        });
        await tx.activity.updateMany({
          where: { readingId: last.id, kind: "ABANDONED" },
          data: { text: reason },
        });
        return;
      }
      const active = await activeReading(tx, userId, bookId);
      const reading = active
        ? await tx.reading.update({
            where: { id: active.id },
            data: { status: "ABANDONED", endedAt: today(), endPage: page },
          })
        : await tx.reading.create({
            data: {
              userId,
              bookId,
              number: (await finishedCount(tx, userId, bookId)) + 1,
              status: "ABANDONED",
              endedAt: today(),
              endPage: page,
            },
          });
      await logShelfActivity(tx, {
        userId,
        bookId,
        kind: "ABANDONED",
        text: reason,
        readingId: reading.id,
      });
    });
    await expireBooks([bookId]);
    revalidate();
  });
}

function parseProgress(
  input: {
    currentPage?: number | string;
    percent?: number | string;
    audioPosition?: number | string;
    audioLength?: number | string | null;
  },
  { format, audioLength }: UserBook,
  pageCount: number | null,
): Prisma.UserBookUpdateInput {
  if (format === "EBOOK") {
    const percent = Number(input.percent);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100)
      fail("Informe a porcentagem do e-book (de 0 a 100).");
    return {
      progressPercent: roundPercent(percent),
      ...(pageCount
        ? { currentPage: pageFromFraction(percent / 100, pageCount) }
        : {}),
    };
  }
  if (format === "AUDIO") {
    const position = parseDuration(input.audioPosition ?? null);
    if (position == null || Number.isNaN(position) || position < 0)
      fail("Informe até onde você ouviu (ex.: 2h15 ou 135).");
    const length =
      input.audioLength === undefined
        ? audioLength
        : parseAudioLength(input.audioLength);
    if (length && position > length)
      fail("A posição passou da duração do audiolivro.");
    return {
      audioPosition: position,
      audioLength: length,
      ...(length && pageCount
        ? { currentPage: pageFromFraction(position / length, pageCount) }
        : {}),
    };
  }
  return { currentPage: parsePage(input.currentPage, pageCount) };
}

function parseAudioLength(value: number | string | null) {
  const length = parseDuration(value);
  if (length !== null && (Number.isNaN(length) || length < 1 || length > 6000))
    fail("Informe a duração do audiolivro (ex.: 9h30).");
  return length;
}

export async function updateProgress(
  bookId: string,
  input: {
    currentPage?: number | string;
    percent?: number | string;
    audioPosition?: number | string;
    audioLength?: number | string | null;
    startedAt?: string | null;
    pageCount?: number | string | null;
  },
) {
  return withUser(async (userId) => {
    const book = await ensureBook(bookId);
    const start = parsePartial(input.startedAt, "a data de início");
    await db.$transaction(async (tx) => {
      const shelved = await shelfEntry(tx, userId, bookId);
      const active = await activeReading(tx, userId, bookId);
      if (!active) fail("Esse livro não está em leitura.");
      const { entry, total } = await withPages(
        tx,
        shelved,
        book,
        input.pageCount,
      );
      const progress = parseProgress(input, entry, total);
      if (input.startedAt !== undefined) {
        const [first] = start
          ? sortSessions(
              await tx.readingSession.findMany({
                where: { readingId: active.id },
                select: sessionSlot,
              }),
            )
          : [];
        if (
          start &&
          first &&
          start.date >
            periodEnd({ date: first.date, precision: first.datePrecision })
        )
          fail(
            `Você já registrou leitura em ${fmtPartial(first.date, first.datePrecision)}. O início precisa ser antes disso.`,
          );
        await tx.reading.update({
          where: { id: active.id },
          data: {
            startedAt: start?.date ?? null,
            startPrecision: start?.precision ?? "DAY",
          },
        });
      }
      await tx.userBook.update({
        where: { id: entry.id },
        data: progress,
      });
    });
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function setPageCount(
  bookId: string,
  input: { pageCount: number | string | null; everyone?: boolean },
) {
  return withUser(async (userId) => {
    const typed = parsePageCount(input.pageCount);
    const everyone = input.everyone === true;
    if (everyone) {
      if (!(await isAdmin(userId))) fail("Sem permissão.", "forbidden");
      if (isGoogleBook(bookId))
        fail(
          "Os dados do Google Books não podem ser mudados para todo mundo. Mude só para você.",
        );
      if (!typed) fail("Informe o total de páginas (de 1 a 10.000).");
    }
    const book = await ensureBook(bookId);
    await db.$transaction(async (tx) => {
      const mine = await tx.userBook.findUnique({
        where: { userId_bookId: { userId, bookId } },
        select: { status: true },
      });
      if (!everyone && !mine?.status)
        fail(
          "Coloque o livro na sua estante antes de mudar o total de páginas.",
        );
      if (everyone)
        await tx.book.update({
          where: { id: bookId },
          data: {
            pageCount: typed,
            ...(isManualId(bookId)
              ? {}
              : { curatedAt: new Date(), curatedById: userId }),
          },
        });
      if (!mine) return;
      const entry = await shelfEntry(tx, userId, bookId);
      const total = typed ?? book.pageCount;
      const reading =
        entry.status === "READING" || entry.status === "REREADING";
      if (
        reading &&
        entry.format === "PRINT" &&
        total &&
        entry.currentPage > total
      )
        fail(
          `Você já está na página ${entry.currentPage}. O total não pode ser menor que isso.`,
        );
      if (everyone)
        await setOwnPages(
          tx,
          entry,
          { ...book, pageCount: typed },
          null,
          pagesOf(entry, book),
        );
      else if (typed) await withPages(tx, entry, book, typed);
      else await setOwnPages(tx, entry, book, null);
    });
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function setReadingFormat(
  bookId: string,
  format: ReadingFormat,
  input: { audioLength?: number | string | null } = {},
) {
  return withUser(async (userId) => {
    if (!["PRINT", "EBOOK", "AUDIO"].includes(format))
      fail("Formato inválido.");
    const book = await ensureBook(bookId);
    const audioLength =
      input.audioLength === undefined
        ? undefined
        : parseAudioLength(input.audioLength);
    await db.$transaction(async (tx) => {
      const entry = await shelfEntry(tx, userId, bookId);
      if (entry.format === format && audioLength === undefined) return;
      const fraction = fractionOf(entry, pagesOf(entry, book));
      const length =
        audioLength !== undefined ? audioLength : entry.audioLength;
      await tx.userBook.update({
        where: { id: entry.id },
        data: {
          format,
          audioLength: length,
          ...(format === "EBOOK" && fraction != null
            ? { progressPercent: Math.round(fraction * 1000) / 10 }
            : {}),
          ...(format === "AUDIO" && fraction != null && length
            ? { audioPosition: Math.round(fraction * length) }
            : {}),
        },
      });
    });
    revalidate();
  });
}

export async function toggleBookLike(bookId: string) {
  return withUser(async (userId) => {
    await ensureBook(bookId);
    const liked = await db.$transaction(async (tx) => {
      const entry = await shelfEntry(tx, userId, bookId);
      await tx.userBook.update({
        where: { id: entry.id },
        data: entry.liked
          ? { liked: false, likedAt: null }
          : { liked: true, likedAt: new Date() },
      });
      return !entry.liked;
    });
    revalidate();
    return { liked };
  });
}

export async function toggleFavorite(bookId: string) {
  return withUser(async (userId) => {
    await ensureBook(bookId);
    await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const entry = await shelfEntry(tx, userId, bookId);
      if (entry.favoritePosition != null) {
        await tx.userBook.update({
          where: { id: entry.id },
          data: { favoritePosition: null },
        });
        await tx.userBook.updateMany({
          where: { userId, favoritePosition: { gt: entry.favoritePosition } },
          data: { favoritePosition: { decrement: 1 } },
        });
        return;
      }
      const count = await tx.userBook.count({
        where: { userId, favoritePosition: { not: null } },
      });
      if (count >= MAX_FAVORITES)
        fail(
          "Você já tem 5 favoritos. Tire um deles no seu perfil para abrir espaço.",
        );
      await tx.userBook.update({
        where: { id: entry.id },
        data: { favoritePosition: count + 1 },
      });
    });
    revalidate();
  });
}

export async function saveFavorites(bookIds: string[]) {
  return withUser(async (userId) => {
    if (!Array.isArray(bookIds) || bookIds.length > MAX_FAVORITES)
      fail("Escolha até 5 favoritos.");
    const ids = [...new Set(bookIds.map(String))];
    await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const current = await tx.userBook.findMany({
        where: { userId, bookId: { in: ids } },
        select: { bookId: true },
      });
      if (current.length !== ids.length)
        fail("Escolha livros que estão na sua estante.");
      await tx.userBook.updateMany({
        where: { userId, favoritePosition: { not: null } },
        data: { favoritePosition: null },
      });
      for (const [i, bookId] of ids.entries()) {
        await tx.userBook.update({
          where: { userId_bookId: { userId, bookId } },
          data: { favoritePosition: i + 1 },
        });
      }
    });
    revalidate();
  });
}

export async function searchMyShelf(search: string) {
  return withUser(async (userId) => {
    const { items } = await getShelfPage(userId, true, {
      search: String(search).slice(0, 80),
    });
    return items.slice(0, 12).map((i) => i.book);
  });
}

export async function returnToPile(bookId: string) {
  return setShelfStatus(bookId, "WANT");
}

function parseDates(input: { startedAt?: string; finishedAt?: string }) {
  const start = parsePartial(input.startedAt, "a data de início");
  const end = parsePartial(input.finishedAt, "a data de término");
  if (start && end && start.date > periodEnd(end))
    fail("O início não pode ser depois do término.");
  return {
    startedAt: start?.date ?? null,
    startPrecision: start?.precision ?? "DAY",
    endedAt: end?.date ?? null,
    endPrecision: end?.precision ?? "DAY",
  } as const;
}

async function renumber(tx: Tx, userId: string, bookId: string) {
  const all = await tx.reading.findMany({ where: { userId, bookId } });
  const when = (r: (typeof all)[number]) =>
    (r.endedAt ?? r.startedAt ?? r.createdAt).getTime();
  const sorted = all.sort((a, b) => {
    if ((a.status === "ACTIVE") !== (b.status === "ACTIVE"))
      return a.status === "ACTIVE" ? 1 : -1;
    return when(a) - when(b);
  });
  for (const [i, r] of sorted.entries())
    if (r.number !== i + 1)
      await tx.reading.update({ where: { id: r.id }, data: { number: i + 1 } });
}

async function dropUnlinkedActivity(
  tx: Tx,
  userId: string,
  bookId: string,
  kind: "FINISHED" | "ABANDONED" | "STARTED",
) {
  const status = kind === "STARTED" ? undefined : kind;
  const [remaining, unlinked] = await Promise.all([
    tx.reading.count({ where: { userId, bookId, status } }),
    tx.activity.findMany({
      where: { userId, bookId, kind, readingId: null },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    }),
  ]);
  const linked = await tx.activity.count({
    where: { userId, bookId, kind, readingId: { not: null } },
  });
  const extra = linked + unlinked.length - remaining;
  if (extra > 0)
    await tx.activity.deleteMany({
      where: { id: { in: unlinked.slice(0, extra).map((a) => a.id) } },
    });
}

async function ownReading(tx: Tx, userId: string, readingId: string) {
  const reading = await tx.reading.findUnique({ where: { id: readingId } });
  if (!reading || reading.userId !== userId) fail("Leitura não encontrada.");
  if (reading.status === "ACTIVE")
    fail("Essa leitura ainda está em andamento.");
  return reading;
}

export async function addPastReading(
  bookId: string,
  input: { startedAt?: string; finishedAt?: string },
) {
  return withUser(async (userId) => {
    const book = await ensureBook(bookId);
    const dates = parseDates(input);
    await db.$transaction(async (tx) => {
      const entry = await shelfEntry(tx, userId, bookId);
      await tx.reading.create({
        data: {
          userId,
          bookId,
          number: 0,
          status: "FINISHED",
          ...dates,
        },
      });
      await renumber(tx, userId, bookId);
      const status =
        entry.status === null || entry.status === "WANT"
          ? "READ"
          : entry.status === "READING"
            ? "REREADING"
            : entry.status;
      if (status !== entry.status)
        await tx.userBook.update({
          where: { id: entry.id },
          data: {
            status,
            statusChangedAt: new Date(),
            ...(status === "READ"
              ? { currentPage: pagesOf(entry, book) ?? entry.currentPage }
              : {}),
          },
        });
    });
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function updateReading(
  readingId: string,
  input: { startedAt?: string; finishedAt?: string },
) {
  return withUser(async (userId) => {
    const dates = parseDates(input);
    const bookId = await db.$transaction(async (tx) => {
      const reading = await ownReading(tx, userId, readingId);
      await shelfEntry(tx, userId, reading.bookId);
      await tx.reading.update({
        where: { id: reading.id },
        data:
          reading.status === "ABANDONED"
            ? {
                startedAt: dates.startedAt,
                startPrecision: dates.startPrecision,
              }
            : dates,
      });
      await renumber(tx, userId, reading.bookId);
      return reading.bookId;
    });
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function deleteReading(readingId: string) {
  return withUser(async (userId) => {
    const target = await db.reading.findUnique({
      where: { id: readingId },
      select: { bookId: true },
    });
    const ids = target ? await editionIds(target.bookId) : [];
    const { bookId, dropped } = await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const reading = await ownReading(tx, userId, readingId);
      const { bookId } = reading;
      const entry = await shelfEntry(tx, userId, bookId);
      await tx.reading.delete({ where: { id: reading.id } });
      if (reading.status !== "ACTIVE")
        await dropUnlinkedActivity(tx, userId, bookId, reading.status);
      await dropUnlinkedActivity(tx, userId, bookId, "STARTED");
      await renumber(tx, userId, bookId);
      const done = await finishedCount(tx, userId, bookId);
      if (done > 0) return { bookId, dropped: [] };
      if (entry.status === "READ") {
        await tx.userBook.update({
          where: { id: entry.id },
          data: { status: null, statusChangedAt: new Date(), currentPage: 0 },
        });
        return { bookId, dropped: await dropBareRating(tx, userId, ids) };
      }
      if (entry.status === "REREADING")
        await tx.userBook.update({
          where: { id: entry.id },
          data: { status: "READING" },
        });
      return { bookId, dropped: [] };
    });
    dropped.forEach(expireReview);
    await expireBooks([bookId]);
    revalidate();
  });
}

function pageInEdition(
  entry: UserBook,
  fromPages: number | null,
  toPages: number | null,
) {
  if (!toPages) return entry.currentPage;
  if (entry.status === "READ") return toPages;
  const fraction = fractionOf(entry, fromPages);
  return fraction == null
    ? Math.min(entry.currentPage, toPages)
    : pageFromFraction(fraction, toPages);
}

type ShelfCopy = Prisma.UserBookGetPayload<{
  include: { book: { select: { pageCount: true } } };
}>;
type OtherCopy = Prisma.UserBookGetPayload<{
  include: { tags: { select: { tagId: true } } };
}>;

async function moveEntry(
  tx: Tx,
  from: ShelfCopy,
  to: OtherCopy | null,
  target: { id: string; pageCount: number | null },
  page: number | null,
) {
  const pageCount = to?.pageCount ?? null;
  if (to) await tx.userBook.delete({ where: { id: to.id } });
  if (to?.tags.length)
    await tx.userBookTag.createMany({
      data: to.tags.map(({ tagId }) => ({ userBookId: from.id, tagId })),
      skipDuplicates: true,
    });
  await tx.userBook.update({
    where: { id: from.id },
    data: {
      bookId: target.id,
      pageCount,
      currentPage:
        page ??
        pageInEdition(
          from,
          pagesOf(from, from.book),
          pageCount ?? target.pageCount,
        ),
      liked: from.liked || Boolean(to?.liked),
      likedAt: from.likedAt ?? to?.likedAt ?? null,
      favoritePosition: from.favoritePosition ?? to?.favoritePosition ?? null,
    },
  });
  if (from.favoritePosition != null && to?.favoritePosition != null)
    await tx.userBook.updateMany({
      where: {
        userId: from.userId,
        favoritePosition: { gt: to.favoritePosition },
      },
      data: { favoritePosition: { decrement: 1 } },
    });
}

export async function loadEditions(bookId: string) {
  return withUser(async (userId) => {
    await throttle(userId, "editions", 60, 3_600_000);
    const { editions, partial } = await editionsOf(await ensureBook(bookId));
    const shelved = await db.userBook.findMany({
      where: {
        userId,
        bookId: { in: editions.map((e) => e.cover.id) },
        status: { not: null },
      },
      select: { bookId: true },
    });
    const onShelf = new Set(shelved.map((s) => s.bookId));
    return {
      partial,
      editions: editions.map((e) => ({
        ...e,
        onShelf: onShelf.has(e.cover.id),
      })),
    };
  });
}

async function isListedEdition(fromBookId: string, toBookId: string) {
  const from = await db.book.findUnique({ where: { id: fromBookId } });
  if (!from) return false;
  const { editions } = await editionsOf(from);
  return editions.some((e) => e.cover.id === toBookId);
}

export async function switchEdition(
  fromBookId: string,
  toBookId: string,
  input: { currentPage?: number | string } = {},
) {
  return withUser(async (userId) => {
    if (fromBookId === toBookId) return;
    const target = await ensureBook(toBookId);
    const ids = await editionIds(toBookId);
    if (
      !ids.includes(fromBookId) &&
      !(await isListedEdition(fromBookId, toBookId))
    )
      fail("Essas edições não são do mesmo livro.");
    const copy = await db.userBook.findUnique({
      where: { userId_bookId: { userId, bookId: toBookId } },
      select: { pageCount: true },
    });
    const page =
      input.currentPage === undefined
        ? null
        : parsePage(input.currentPage, pagesOf(copy, target));
    await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const from = await tx.userBook.findUnique({
        where: { userId_bookId: { userId, bookId: fromBookId } },
        include: { book: { select: { pageCount: true } } },
      });
      const mine = { userId, bookId: fromBookId };
      if (
        !from &&
        !(await tx.review.count({ where: mine })) &&
        !(await tx.quote.count({ where: mine }))
      )
        fail("Essa edição não está na sua estante.");
      const to = await tx.userBook.findUnique({
        where: { userId_bookId: { userId, bookId: toBookId } },
        include: { tags: { select: { tagId: true } } },
      });
      if (from?.status && to?.status)
        fail("Esta edição já está na sua estante.");
      if (from) await moveEntry(tx, from, to, target, page);
      await tx.loan.updateMany({
        where: { userId, bookId: fromBookId },
        data: { bookId: toBookId },
      });
      await tx.reading.updateMany({
        where: { userId, bookId: fromBookId },
        data: { bookId: toBookId },
      });
      await tx.readingSession.updateMany({
        where: { userId, bookId: fromBookId },
        data: { bookId: toBookId },
      });
      const hasReview = await tx.review.count({
        where: { userId, bookId: toBookId },
      });
      if (!hasReview)
        await tx.review.updateMany({
          where: { userId, bookId: fromBookId },
          data: { bookId: toBookId },
        });
      await tx.quote.updateMany({ where: mine, data: { bookId: toBookId } });
      await tx.activity.updateMany({
        where: { userId, bookId: fromBookId },
        data: { bookId: toBookId },
      });
      const items = await tx.listItem.findMany({
        where: {
          bookId: fromBookId,
          list: { members: { some: { userId } } },
        },
        select: { id: true, listId: true },
      });
      for (const item of items) {
        const clash = await tx.listItem.count({
          where: { listId: item.listId, bookId: toBookId },
        });
        if (clash) await tx.listItem.delete({ where: { id: item.id } });
        else
          await tx.listItem.update({
            where: { id: item.id },
            data: { bookId: toBookId },
          });
      }
    });
    await expireBooks([fromBookId, toBookId]);
    revalidate();
  });
}
