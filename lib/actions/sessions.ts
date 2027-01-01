"use server";

import { ensureBook } from "../books";
import { periodEnd, todayISO, type PartialDate } from "../dates";
import { db } from "../db";
import {
  pageFromFraction,
  parseDuration,
  roundPercent,
  type ReadingFormat,
} from "../progress";
import { recountPages, sortSessions, startPageOf } from "../reading-sessions";
import { revalidate } from "../revalidate";
import {
  activeReading,
  parseOptionalText,
  parsePage,
  parsePartial,
  progressFrom,
  sessionSlot,
  shelfEntry,
  withPages,
  type SessionRow,
  type Tx,
} from "../shelf";
import { getReadingOptions } from "../queries/profile";
import { fail, withUser } from "./result";

export interface ReadingSessionInput {
  date: string;
  pageEnd?: number | string;
  percentEnd?: number | string;
  audioPosition?: number | string;
  minutes: number | string;
  note?: string;
  pageCount?: number | string | null;
}

interface Reached {
  pageEnd: number;
  progressEnd: number | null;
  progress: {
    currentPage?: number;
    progressPercent?: number;
    audioPosition?: number;
  };
}

function parseReached(
  input: ReadingSessionInput,
  format: ReadingFormat,
  pageCount: number | null,
  audioLength: number | null,
): Reached {
  if (format === "EBOOK") {
    const percent = Number(input.percentEnd);
    if (
      input.percentEnd === "" ||
      !Number.isFinite(percent) ||
      percent < 0 ||
      percent > 100
    )
      fail("Informe a porcentagem do e-book (de 0 a 100).");
    const pageEnd = pageFromFraction(percent / 100, pageCount);
    return {
      pageEnd,
      progressEnd: percent / 100,
      progress: {
        progressPercent: roundPercent(percent),
        ...(pageCount ? { currentPage: pageEnd } : {}),
      },
    };
  }
  if (format === "AUDIO") {
    const position = parseDuration(input.audioPosition ?? null);
    if (position == null || Number.isNaN(position) || position < 0)
      fail("Informe até onde você ouviu (ex.: 2h15 ou 135).");
    if (audioLength && position > audioLength)
      fail("A posição passou da duração do audiolivro.");
    const fraction = audioLength ? position / audioLength : null;
    const pageEnd =
      fraction != null ? pageFromFraction(fraction, pageCount) : 0;
    return {
      pageEnd,
      progressEnd: fraction,
      progress: {
        audioPosition: position,
        ...(fraction != null && pageCount ? { currentPage: pageEnd } : {}),
      },
    };
  }
  const pageEnd = parsePage(input.pageEnd, pageCount);
  return { pageEnd, progressEnd: null, progress: { currentPage: pageEnd } };
}

function parseDetails(input: ReadingSessionInput) {
  const when = parsePartial(input.date, "a data");
  if (!when) fail("Informe quando você leu.");
  const minutes = Number(input.minutes);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    fail("Informe quantos minutos você leu (de 1 a 1440).");
  return { when, minutes, note: parseOptionalText(input.note, 500) };
}

async function saveCounts(
  tx: Tx,
  sessions: SessionRow[],
  counts: Map<string, number>,
) {
  for (const s of sessions) {
    const pages = counts.get(s.id);
    if (pages != null && pages !== s.pages)
      await tx.readingSession.update({ where: { id: s.id }, data: { pages } });
  }
}

async function includeInReading(
  tx: Tx,
  reading: { id: string; startedAt: Date | null },
  when: PartialDate,
) {
  if (reading.startedAt && periodEnd(when) >= reading.startedAt) return;
  await tx.reading.update({
    where: { id: reading.id },
    data: { startedAt: when.date, startPrecision: when.precision },
  });
}

export async function logReadingSession(
  bookId: string,
  input: ReadingSessionInput,
) {
  return withUser(async (userId) => {
    const book = await ensureBook(bookId);
    const { when, minutes, note } = parseDetails(input);

    const reachedEnd = await db.$transaction(async (tx) => {
      const shelved = await shelfEntry(tx, userId, bookId);
      const active = await activeReading(tx, userId, bookId);
      if (
        !active ||
        (shelved.status !== "READING" && shelved.status !== "REREADING")
      )
        fail("Marque o livro como “Lendo” antes de registrar uma leitura.");
      const { entry, total: pageCount } = await withPages(
        tx,
        shelved,
        book,
        input.pageCount,
      );
      const { format } = entry;
      const reached = parseReached(input, format, pageCount, entry.audioLength);

      const before = await tx.readingSession.findMany({
        where: { readingId: active.id },
        select: sessionSlot,
      });
      const draft = {
        id: "new",
        date: when.date,
        datePrecision: when.precision,
        createdAt: new Date(),
        pageEnd: reached.pageEnd,
      };
      const chain = sortSessions([...before, draft]);
      const latest = chain.at(-1)!.id === draft.id;
      const counts = recountPages(before, [
        ...before,
        latest
          ? {
              ...draft,
              startPage: startPageOf(
                draft.pageEnd,
                chain.at(-2)?.pageEnd ?? 0,
                entry.currentPage,
              ),
            }
          : draft,
      ]);
      await saveCounts(tx, before, counts);
      await tx.readingSession.create({
        data: {
          userId,
          bookId,
          readingId: active.id,
          date: when.date,
          datePrecision: when.precision,
          pages: counts.get(draft.id)!,
          minutes,
          pageEnd: reached.pageEnd,
          format,
          progressEnd: reached.progressEnd,
          note,
        },
      });
      await includeInReading(tx, active, when);
      if (latest)
        await tx.userBook.update({
          where: { id: entry.id },
          data: reached.progress,
        });
      return format === "PRINT"
        ? Boolean(pageCount && reached.pageEnd >= pageCount)
        : reached.progressEnd != null && reached.progressEnd >= 1;
    });
    revalidate();
    return { reachedEnd };
  });
}

async function ownSession(
  tx: Tx,
  userId: string,
  sessionId: string,
  pageCount?: unknown,
) {
  const session = await tx.readingSession.findFirst({
    where: { id: String(sessionId), userId },
    include: {
      book: { select: { id: true, pageCount: true } },
      reading: { select: { id: true, status: true, startedAt: true } },
    },
  });
  if (!session) fail("Registro de leitura não encontrado.");
  const { entry, total } = await withPages(
    tx,
    await shelfEntry(tx, userId, session.bookId),
    session.book,
    pageCount,
  );
  const before = await tx.readingSession.findMany({
    where: { readingId: session.readingId },
    select: sessionSlot,
  });
  const counted = before.find((s) => s.id === session.id);
  return { session: { ...session, ...counted }, entry, total, before };
}

async function followLastSession(
  tx: Tx,
  { session, entry, total, before }: Awaited<ReturnType<typeof ownSession>>,
  after: SessionRow[],
) {
  if (session.reading.status !== "ACTIVE") return;
  const was = sortSessions(before).at(-1) ?? null;
  const is = sortSessions(after).at(-1) ?? null;
  const at = (s: SessionRow | null) => progressFrom(s, entry, total);
  const expected = at(was);
  const untouched =
    entry.format === "EBOOK"
      ? Math.abs(
          (entry.progressPercent ?? 0) - (expected.progressPercent ?? 0),
        ) < 0.1
      : entry.format === "AUDIO"
        ? Math.abs((entry.audioPosition ?? 0) - (expected.audioPosition ?? 0)) <
          1
        : entry.currentPage === expected.currentPage;
  if (untouched)
    await tx.userBook.update({ where: { id: entry.id }, data: at(is) });
}

export async function updateReadingSession(
  sessionId: string,
  input: ReadingSessionInput,
) {
  return withUser(async (userId) => {
    const { when, minutes, note } = parseDetails(input);
    await db.$transaction(async (tx) => {
      const found = await ownSession(tx, userId, sessionId, input.pageCount);
      const { session, entry, total, before } = found;
      const keepsPosition =
        session.format === "AUDIO" && !String(input.audioPosition ?? "").trim();
      const reached = keepsPosition
        ? session
        : parseReached(input, session.format, total, entry.audioLength);
      const changed = {
        date: when.date,
        datePrecision: when.precision,
        pageEnd: reached.pageEnd,
        progressEnd: reached.progressEnd,
      };
      const after = before.map((s) =>
        s.id === session.id ? { ...s, ...changed } : s,
      );
      const counts = recountPages(before, after);
      await tx.readingSession.update({
        where: { id: session.id },
        data: { ...changed, minutes, note },
      });
      await saveCounts(tx, before, counts);
      await followLastSession(tx, found, after);
      await includeInReading(tx, session.reading, when);
    });
    revalidate();
  });
}

export async function deleteReadingSession(sessionId: string) {
  return withUser(async (userId) => {
    await db.$transaction(async (tx) => {
      const found = await ownSession(tx, userId, sessionId);
      const after = found.before.filter((s) => s.id !== found.session.id);
      await tx.readingSession.delete({ where: { id: found.session.id } });
      await saveCounts(tx, after, recountPages(found.before, after));
      await followLastSession(tx, found, after);
    });
    revalidate();
  });
}

export async function loadReadingOptions() {
  return withUser(async (userId) => ({
    books: await getReadingOptions(userId),
    today: todayISO(),
  }));
}
