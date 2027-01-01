import { db } from "../db";
import { ActionError, UnavailableError } from "../action-error";
import { ensureBook } from "../books";
import { findCblBook } from "../cbl";
import { authorSurname, sameTitle, titleTokens } from "../editions";
import { editionIdByIsbn, searchOpenLibrary, toIsbn13 } from "../open-library";
import { foundVolume } from "../hidden-books";
import { hasFakeIsbn } from "../isbn";
import { findIsbndbBook, searchIsbndb } from "../isbndb";
import { catalogVolumes, fetchVolumes } from "../google-books";
import { sameWorks } from "../queries/ratings";
import { lockUser, type Tx } from "../shelf";
import { TAG_COLORS } from "../tags";
import type { Book, ImportRow } from "../generated/prisma/client";
import type { GoogleBooksVolume } from "../types/book";

export const BATCH_SIZE = 6;
// ImportRow has no spoiler column: a pending row carries the flag in `error`.
export const SPOILER_MARK = "spoiler";

function authorMatches(
  candidates: string[] | undefined,
  author: string | null,
) {
  if (!author) return true;
  const surname = authorSurname(author);
  return (candidates ?? []).some((a) => authorSurname(a) === surname);
}

const GENERIC_WORDS = new Set([
  "romance",
  "novela",
  "contos",
  "cronicas",
  "poemas",
  "poesia",
  "novel",
  "edicoes",
  "especial",
  "comemorativa",
  "ilustrada",
  "ilustrado",
  "comentada",
  "integral",
  "nova",
  "bolso",
  "capa",
  "dura",
]);

const isNumber = (token: string) => /^(\d{1,3}|[ivx]+)$/.test(token);

function exactTitle(candidate: string, wanted: string) {
  const [a, b] = [titleTokens(candidate), titleTokens(wanted)];
  return a.size > 0 && a.size === b.size && [...a].every((t) => b.has(t));
}

function closeTitle(candidate: string, wanted: string) {
  if (!sameTitle(candidate, wanted)) return false;
  const [a, b] = [titleTokens(candidate), titleTokens(wanted)];
  return (
    [...b].every((t) => a.has(t) || GENERIC_WORDS.has(t)) &&
    [...a].every((t) => b.has(t) || !isNumber(t))
  );
}

interface Wanted {
  title: string;
  author: string | null;
  isbn: string | null;
}

function bestMatch(volumes: GoogleBooksVolume[], row: Wanted) {
  const candidates = volumes
    .filter((v) => !hasFakeIsbn(foundVolume(v).isbns))
    .filter((v) =>
      authorMatches(
        [...(v.volumeInfo.authors ?? []), ...(v.volumeInfo.contributors ?? [])],
        row.author,
      ),
    )
    .map(({ id, volumeInfo: info }) => ({
      id,
      titles: [
        info.title,
        info.olWorkTitle,
        info.subtitle && `${info.title} ${info.subtitle}`,
      ].filter((t): t is string => Boolean(t)),
      sameIsbn:
        row.isbn != null &&
        info.industryIdentifiers?.some(
          (x) => toIsbn13(x.identifier) === row.isbn,
        ),
    }));
  const hit =
    candidates.find((c) => c.titles.some((t) => exactTitle(t, row.title))) ??
    candidates.find((c) =>
      c.titles.some((t) =>
        c.sameIsbn ? sameTitle(t, row.title) : closeTitle(t, row.title),
      ),
    );
  return hit?.id ?? null;
}

export async function matchBook(row: Wanted) {
  let outage: UnavailableError | null = null;
  const noteOutage = (err: unknown) => {
    if (err instanceof UnavailableError) outage = err;
  };
  const curated =
    !row.isbn &&
    row.author &&
    bestMatch(
      catalogVolumes((b) => authorMatches([b.author], row.author)),
      row,
    );
  if (curated) return curated;
  // Only Open Library may hold the queue: when the others fail there is still a source to ask.
  const isbndb = row.isbn && (await findIsbndbBook(row.isbn).catch(() => null));
  const paid = isbndb ? bestMatch([isbndb], row) : null;
  if (isbndb && paid && isbndb.volumeInfo.imageLinks) return paid;
  if (row.isbn) {
    const id = await editionIdByIsbn(row.isbn, row.title).catch(noteOutage);
    if (id) return id;
  }
  if (paid) return paid;
  const query = [row.title, row.author].filter(Boolean).join(" ");
  const open = await searchOpenLibrary(query, 10).catch(noteOutage);
  const hit = bestMatch(open ?? [], row);
  if (hit) return hit;
  const cbl = row.isbn && (await findCblBook(row.isbn).catch(() => null));
  const brazilian = cbl && bestMatch([cbl], row);
  if (brazilian) return brazilian;
  const google = await fetchVolumes(
    row.isbn ? `isbn:${row.isbn}` : query,
    10,
  ).catch(() => []);
  const found =
    bestMatch(google, row) ??
    bestMatch(await searchIsbndb(query, 10).catch(() => []), row);
  if (!found && outage) throw outage;
  return found;
}

async function tagIds(tx: Tx, userId: string, names: string[]) {
  if (!names.length) return [];
  const existing = await tx.tag.findMany({
    where: { userId },
    select: { id: true, name: true },
  });
  const ids: string[] = [];
  let count = existing.length;
  for (const name of names) {
    const found = existing.find(
      (t) => t.name.toLowerCase() === name.toLowerCase(),
    );
    if (found) {
      ids.push(found.id);
      continue;
    }
    if (count >= 50) continue;
    const tag = await tx.tag.create({
      data: { userId, name, color: TAG_COLORS[count % TAG_COLORS.length] },
      select: { id: true, name: true },
    });
    existing.push(tag);
    ids.push(tag.id);
    count++;
  }
  return ids;
}

async function shelve(
  tx: Tx,
  userId: string,
  row: ImportRow,
  book: Pick<Book, "id" | "pageCount">,
) {
  const bookId = book.id;
  const { workId } = await tx.book.findUniqueOrThrow({
    where: { id: bookId },
    select: { workId: true },
  });
  const sameWork = { userId, ...sameWorks([{ id: bookId, workId }]) };
  const shelved = await tx.userBook.findFirst({
    where: { ...sameWork, status: { not: null } },
    select: { id: true },
  });
  if (shelved) return { status: "SKIPPED" as const, reviewed: false };

  const status = row.shelf ?? "WANT";
  const placed = {
    status,
    statusChangedAt: row.dateRead ?? new Date(),
    currentPage: status === "READ" ? (book.pageCount ?? 0) : 0,
  };
  const entry = await tx.userBook.upsert({
    where: { userId_bookId: { userId, bookId } },
    create: { userId, bookId, ...placed },
    update: placed,
  });
  if (status !== "WANT") {
    const finished = status === "READ";
    await tx.reading.create({
      data: {
        userId,
        bookId,
        number: 1 + (await tx.reading.count({ where: { userId, bookId } })),
        status: finished
          ? "FINISHED"
          : status === "ABANDONED"
            ? "ABANDONED"
            : "ACTIVE",
        endedAt: finished ? row.dateRead : null,
        endPrecision: finished ? row.datePrecision : "DAY",
      },
    });
  }
  const reviewed =
    row.rating != null &&
    !(await tx.review.findFirst({ where: sameWork, select: { id: true } }));
  if (reviewed)
    await tx.review.create({
      data: {
        userId,
        bookId,
        rating: row.rating!,
        text: row.review,
        spoiler: row.error === SPOILER_MARK,
      },
    });
  const tags = await tagIds(tx, userId, row.tags);
  if (tags.length)
    await tx.userBookTag.createMany({
      data: tags.map((tagId) => ({ userBookId: entry.id, tagId })),
      skipDuplicates: true,
    });
  return { status: "IMPORTED" as const, reviewed };
}

export async function applyRow(userId: string, row: ImportRow, bookId: string) {
  const book = await ensureBook(bookId);
  return db.$transaction(
    async (tx) => {
      await lockUser(tx, userId);
      const claimed = await tx.importRow.updateMany({
        where: { id: row.id, status: "PENDING", job: { status: "RUNNING" } },
        data: { status: "IMPORTED", bookId, error: null },
      });
      if (!claimed.count) return null;
      const result = await shelve(tx, userId, row, book);
      if (result.status !== "IMPORTED")
        await tx.importRow.update({
          where: { id: row.id },
          data: { status: result.status },
        });
      return result;
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}

export interface RowOutcome {
  unavailable?: boolean;
  reviewedBookId?: string;
}

function closeRow(
  id: string,
  data: { status: "NOT_FOUND" | "FAILED"; error?: string },
) {
  return db.importRow.updateMany({ where: { id, status: "PENDING" }, data });
}

export async function processRow(
  userId: string,
  row: ImportRow,
): Promise<RowOutcome> {
  try {
    const bookId = await matchBook(row);
    if (bookId) {
      const result = await applyRow(userId, row, bookId);
      return result?.reviewed ? { reviewedBookId: bookId } : {};
    }
    await closeRow(row.id, { status: "NOT_FOUND" });
  } catch (err) {
    if (err instanceof UnavailableError) return { unavailable: true };
    if (err instanceof ActionError && err.code === "not_found") {
      await closeRow(row.id, { status: "NOT_FOUND" });
      return {};
    }
    console.error("[import] row failed", row.id, err);
    await closeRow(row.id, {
      status: "FAILED",
      error: err instanceof Error ? err.message.slice(0, 300) : "erro",
    });
  }
  return {};
}
