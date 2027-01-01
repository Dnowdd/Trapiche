import { cache } from "react";
import { ActionError } from "./action-error";
import { db } from "./db";
import { bestCover } from "./cover-probe";
import { sameTitle, tidyTitle, withoutPromo } from "./editions";
import { linkWork } from "./works";
import { autoLinkSeries } from "./series";
import { isManualId } from "./manual-books";
import { HIDDEN_BOOK, masked } from "./hidden-books";
import { hasFakeIsbn, withRealIsbns } from "./isbn";
import { bookSource, isGoogleBook } from "./book-source";
import { findCblBook, getCblBook } from "./cbl";
import {
  findIsbndbBook,
  isbndbEnabled,
  isbnOfIsbndbId,
  isIsbndbCover,
  isIsbndbId,
} from "./isbndb";
import { coverUrl, getVolume } from "./google-books";
import { rateLimited } from "./rate-limit";
import { currentReach, isByDesign, withinReach, type Reach } from "./reach";
import {
  getOpenLibraryBook,
  isOpenLibraryId,
  PLACEHOLDER_AUTHOR,
  searchOpenLibrary,
} from "./open-library";
import type { Book as BookRow } from "./generated/prisma/client";
import type { Book as CoverBook, GoogleBooksVolume } from "./types/book";

const PALETTES = [
  { bg: "#2A2920", fg: "#FFF8D5" },
  { bg: "#5B3A1E", fg: "#F8E99D" },
  { bg: "#1E3A3A", fg: "#FFE767" },
  { bg: "#7A2F1F", fg: "#FFE767" },
  { bg: "#0F2A4A", fg: "#FFF8D5" },
  { bg: "#B5522E", fg: "#FFF1D6" },
  { bg: "#2F4A5E", fg: "#F8E99D" },
  { bg: "#2E2A1E", fg: "#FFE767" },
  { bg: "#4F4030", fg: "#FFF8D5" },
  { bg: "#8A4B22", fg: "#FFF8D5" },
  { bg: "#1F4030", fg: "#F8E99D" },
  { bg: "#3A1F40", fg: "#FFE767" },
  { bg: "#5E5F27", fg: "#FFF8D5" },
  { bg: "#552020", fg: "#FFE767" },
];

const GLYPHS = ["♁", "✶", "★", "≈", "✦", "○", "▲", "◇", "✿", "▼", "◐", "❀"];

function hashIndex(str: string, len: number) {
  let h = 0;
  for (const c of str) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0;
  return Math.abs(h) % len;
}

export type BookSummary = Pick<
  BookRow,
  "id" | "title" | "authors" | "pageCount" | "coverUrl" | "publisher"
> & { hiddenAt?: Date | null };

export const bookSummarySelect = {
  id: true,
  title: true,
  authors: true,
  pageCount: true,
  coverUrl: true,
  publisher: true,
  workId: true,
  hiddenAt: true,
} as const;

export function cleanAuthors(authors: string[]) {
  return authors.filter((a) => a.trim() && !PLACEHOLDER_AUTHOR.test(a.trim()));
}

export function toCover(summary: BookSummary): CoverBook {
  const book = masked(summary);
  return {
    id: book.id,
    title: book.title,
    author: cleanAuthors(book.authors)[0] ?? "Autor desconhecido",
    pages: book.pageCount ?? 0,
    glyph: GLYPHS[hashIndex(book.id, GLYPHS.length)],
    palette: {
      ...PALETTES[hashIndex(book.id, PALETTES.length)],
      pub: book.publisher ?? undefined,
    },
    coverUrl: book.coverUrl ?? undefined,
  };
}

function plainText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function dimensionsOf(v: GoogleBooksVolume) {
  const d = v.volumeInfo.dimensions;
  if (!d) return null;
  const num = (x?: string) =>
    x ? Number.parseFloat(x).toLocaleString("pt-BR") : null;
  const w = num(d.width);
  const h = num(d.height);
  const t = num(d.thickness);
  if (w && h && t) return `${w} × ${h} × ${t} cm`;
  if (w && h) return `${w} × ${h} cm`;
  const parts = [
    h && `altura ${h} cm`,
    w && `largura ${w} cm`,
    t && `espessura ${t} cm`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

export function volumeToRow(v: GoogleBooksVolume) {
  const info = v.volumeInfo;
  const isbn = (type: string) =>
    info.industryIdentifiers?.find((x) => x.type === type)?.identifier ?? null;
  return {
    id: v.id,
    title: withoutPromo(tidyTitle(info.title)),
    subtitle: info.subtitle ?? null,
    authors: info.authors ?? [],
    publisher: info.publisher ?? null,
    publishedDate: info.publishedDate ?? null,
    pageCount: info.pageCount || null,
    language: info.language ?? null,
    categories: info.categories ?? [],
    description: info.description ? plainText(info.description) : null,
    coverUrl: coverUrl(v) ?? null,
    isbn10: isbn("ISBN_10"),
    isbn13: isbn("ISBN_13"),
    dimensions: dimensionsOf(v),
    googleRating: info.averageRating ?? null,
    googleRatingsCount: info.ratingsCount ?? null,
    seriesName: null as string | null,
    seriesPosition: null as number | null,
  };
}

export type BookData = ReturnType<typeof volumeToRow> & {
  syncedAt: Date;
  workId?: string | null;
  curatedAt?: Date | null;
  addedById?: string | null;
  hiddenAt?: Date | null;
};

const OPEN_DATA_STALE_MS = 30 * 86_400_000;
const GOOGLE_STALE_MS = 86_400_000;
const COVERLESS_STALE_MS = 86_400_000;

// ISBNdb data may only be kept while the subscription lasts, so its books must be rebuildable from open sources.
export async function openDataRow(id: string) {
  const isbn = isbnOfIsbndbId(id);
  if (!isbn) return null;
  const [edition] = await searchOpenLibrary(`isbn:${isbn}`, 1);
  const [open, cbl] = await Promise.all([
    edition ? getOpenLibraryBook(edition.id) : null,
    findCblBook(isbn),
  ]);
  const official = cbl && volumeToRow(cbl);
  if (!open?.authors.length) return official && { ...official, id };
  return {
    ...open,
    id,
    isbn13: isbn,
    description: open.description ?? official?.description ?? null,
    pageCount: open.pageCount ?? official?.pageCount ?? null,
  };
}

async function fetchRow(id: string) {
  const source = bookSource(id);
  if (source === "isbndb") {
    if (!isbndbEnabled()) return openDataRow(id);
    const found = await findIsbndbBook(isbnOfIsbndbId(id)!);
    return found && volumeToRow(found);
  }
  if (source === "open_library") return getOpenLibraryBook(id);
  const volume = await (source === "cbl" ? getCblBook(id) : getVolume(id));
  return volume && volumeToRow(volume);
}

const mayBorrowCover = (book: { id: string; isbn13: string | null }) =>
  isbndbEnabled() && isOpenLibraryId(book.id) && book.isbn13 != null;

async function borrowedCover(
  row: { id: string; title: string; isbn13: string | null },
  current?: string | null,
) {
  if (!mayBorrowCover(row)) return null;
  try {
    const found = await findIsbndbBook(row.isbn13!);
    return found && sameTitle(found.volumeInfo.title, row.title)
      ? (coverUrl(found) ?? null)
      : null;
  } catch {
    return isIsbndbCover(current) ? current! : null;
  }
}

const SAVED_BOOK_PATIENCE_MS = 2_500;

// Past this, a book a visitor opens is shown but not saved, so a script cannot fill the database.
const VISITOR_BOOKS_PER_DAY = 1_000;

const OPENING_REACH: Partial<Record<Reach, Reach>> = {
  member: "everything",
  visitor: "opening",
};

function keepsSaved(id: string) {
  const reach = currentReach();
  return (
    reach === "stored" ||
    (reach === "visitor" && (isGoogleBook(id) || isIsbndbId(id)))
  );
}

interface Synced {
  cached: BookRow | null;
  fresh: BookRow | null;
  err?: unknown;
}

async function syncBook(
  id: string,
  persist: boolean,
  patienceMs?: number,
): Promise<Synced> {
  const openData = !isGoogleBook(id);
  const cached = await db.book.findUnique({ where: { id } });
  const openDataStaleMs =
    cached &&
    !cached.coverUrl &&
    mayBorrowCover(cached) &&
    currentReach() !== "visitor"
      ? COVERLESS_STALE_MS
      : OPEN_DATA_STALE_MS;
  const staleMs = openData ? openDataStaleMs : GOOGLE_STALE_MS;
  if (!cached && isManualId(id)) return { cached, fresh: null };
  if (
    cached &&
    (isManualId(id) ||
      cached.curatedAt ||
      cached.hiddenAt ||
      keepsSaved(id) ||
      (isIsbndbId(id) && !isbndbEnabled()) ||
      Date.now() - cached.syncedAt.getTime() < staleMs)
  ) {
    if (!cached.workId)
      cached.workId = await linkWork(cached).catch(() => null);
    return { cached, fresh: cached };
  }
  const synced = fetchAndSave(id, cached, persist);
  if (!cached || !patienceMs) return synced;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Synced>((resolve) => {
    timer = setTimeout(() => resolve({ cached, fresh: null }), patienceMs);
  });
  return Promise.race([synced, late]).finally(() => clearTimeout(timer));
}

async function fetchAndSave(
  id: string,
  cached: BookRow | null,
  persist: boolean,
): Promise<Synced> {
  const openData = !isGoogleBook(id);
  try {
    const reach = currentReach();
    const row = await withinReach(OPENING_REACH[reach] ?? reach, () =>
      fetchRow(id),
    );
    if (!row) {
      if (cached)
        await db.book.update({
          where: { id },
          data: { syncedAt: new Date() },
        });
      return { cached, fresh: null };
    }
    // Kept for the team to see; an admin who restores the book is never overruled.
    const fake = !cached && hasFakeIsbn([row.isbn13, row.isbn10]);
    const data = {
      ...(fake ? row : withRealIsbns(row)),
      ...(fake && { hiddenAt: new Date() }),
      authors: row.authors.length ? row.authors : (cached?.authors ?? []),
      description: row.description ?? cached?.description ?? null,
      pageCount: row.pageCount ?? cached?.pageCount ?? null,
      coverUrl:
        (await bestCover(row.coverUrl)) ??
        (await borrowedCover(row, cached?.coverUrl)),
      syncedAt: new Date(),
    };
    const fallback = {
      ...data,
      createdAt: cached?.createdAt ?? new Date(),
      workId: cached?.workId ?? null,
      curatedAt: cached?.curatedAt ?? null,
      curatedById: cached?.curatedById ?? null,
      addedById: cached?.addedById ?? null,
      hiddenAt: fake ? new Date() : (cached?.hiddenAt ?? null),
    };
    const shouldSave =
      persist ||
      cached != null ||
      (openData &&
        !isIsbndbId(id) &&
        (reach !== "visitor" ||
          !(await rateLimited(
            "visitor-books",
            VISITOR_BOOKS_PER_DAY,
            24 * 3_600_000,
          ))));
    const fresh = shouldSave
      ? await db.book
          .upsert({ where: { id }, create: data, update: data })
          .catch(() => fallback)
      : fallback;
    if (shouldSave && !fresh.workId)
      fresh.workId = await linkWork(fresh).catch(() => null);
    if (shouldSave) await autoLinkSeries(fresh).catch(() => null);
    return { cached, fresh };
  } catch (err) {
    return { cached, fresh: null, err };
  }
}

export const loadBook = cache(async (id: string): Promise<BookData | null> => {
  const { cached, fresh, err } = await syncBook(
    id,
    false,
    SAVED_BOOK_PATIENCE_MS,
  );
  const book = fresh ?? cached;
  if (!book && err) throw err;
  if (!book || book.hiddenAt) return null;
  return { ...withRealIsbns(book), authors: cleanAuthors(book.authors) };
});

export async function loadSavedBook(id: string) {
  try {
    return await withinReach("stored", () => loadBook(id));
  } catch (err) {
    if (isByDesign(err)) return null;
    throw err;
  }
}

export async function ensureBook(id: string) {
  const { cached, fresh, err } = await syncBook(
    id,
    true,
    SAVED_BOOK_PATIENCE_MS,
  );
  const book = fresh ?? cached;
  if (book?.hiddenAt) throw new ActionError(HIDDEN_BOOK, "not_found");
  if (book) return book;
  throw err ?? new ActionError("Não encontramos esse livro.", "not_found");
}

export async function refreshBook(id: string) {
  const { err } = await syncBook(id, true);
  if (err) throw err;
}

const LANGUAGE_NAMES: Record<string, string> = {
  pt: "Português",
  por: "Português",
  en: "Inglês",
  eng: "Inglês",
  es: "Espanhol",
  spa: "Espanhol",
  fr: "Francês",
  fre: "Francês",
  fra: "Francês",
  it: "Italiano",
  ita: "Italiano",
  de: "Alemão",
  ger: "Alemão",
  deu: "Alemão",
};

export function languageLabel(code: string | null) {
  if (!code) return null;
  const base = code.trim().toLowerCase().split(/[-_]/)[0];
  return LANGUAGE_NAMES[base] ?? base;
}

export function yearOf(publishedDate: string | null) {
  return publishedDate?.slice(0, 4) ?? null;
}

const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

export function fmtPublished(publishedDate: string | null) {
  if (!publishedDate) return null;
  const [y, m, d] = publishedDate.split("-");
  if (!m) return y;
  const month = MONTHS[Number(m) - 1];
  if (!d || (d === "01" && m === "01")) return d ? y : `${month} ${y}`;
  return `${Number(d)} ${month} ${y}`;
}
