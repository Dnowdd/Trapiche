import type {
  Book,
  BookPalette,
  GoogleBooksResponse,
  GoogleBooksVolume,
} from "./types/book";
import { UnavailableError } from "./action-error";
import { cachedJson, GOOGLE_TTL } from "./api-cache";
import { findCblBook } from "./cbl";
import { sharpCover } from "./cover-url";
import {
  searchOpenLibrary,
  searchOpenLibraryAuthors,
  searchOpenLibraryByAuthor,
  searchOpenLibraryPt,
  toIsbn13,
} from "./open-library";
import {
  authorSurname,
  groupWorks,
  queryMatch,
  sameWork,
  sortEditions,
  workKey,
  type Work,
} from "./editions";

const API_BASE = "https://www.googleapis.com/books/v1";

function getKey() {
  const key = process.env.GOOGLE_BOOKS_API_KEY;
  if (!key) throw new Error("GOOGLE_BOOKS_API_KEY not set");
  return key;
}

export function coverUrl(volume: GoogleBooksVolume): string | undefined {
  const links = volume.volumeInfo.imageLinks;
  if (!links) return undefined;
  const url =
    links.large ??
    links.medium ??
    links.small ??
    links.thumbnail ??
    links.smallThumbnail;
  return url ? sharpCover(url, 4) : undefined;
}

const DEGRADED_MS = 60_000;
let degradedUntil = 0;

async function googleJson<T>(
  url: string,
  accept: (data: T) => boolean,
): Promise<T | null> {
  try {
    const attempts = Date.now() < degradedUntil ? 1 : 2;
    return await cachedJson<T>(url, {}, accept, GOOGLE_TTL, attempts);
  } catch (err) {
    if (err instanceof UnavailableError)
      degradedUntil = Date.now() + DEGRADED_MS;
    throw err;
  }
}

export async function fetchVolumes(
  query: string,
  maxResults = 10,
  orderBy: "relevance" | "newest" = "relevance",
  lang?: string,
  startIndex = 0,
): Promise<GoogleBooksVolume[]> {
  const key = getKey();
  const langParam = lang ? `&langRestrict=${encodeURIComponent(lang)}` : "";
  const url = `${API_BASE}/volumes?q=${encodeURIComponent(query)}&maxResults=${maxResults}&startIndex=${startIndex}&orderBy=${orderBy}&printType=books${langParam}&key=${key}`;
  const data = await googleJson<GoogleBooksResponse>(
    url,
    (d) => (d.items?.length ?? 0) > 0,
  );
  return (data?.items ?? []).filter((v) => v.volumeInfo?.title);
}

export async function searchPages(
  query: string,
  pages = 3,
): Promise<GoogleBooksVolume[]> {
  const page = (i: number) =>
    fetchVolumes(query, 40, "relevance", undefined, i * 40);
  const [first, ...rest] = await Promise.all([
    page(0),
    ...Array.from({ length: pages - 1 }, (_, i) =>
      page(i + 1).catch(() => [] as GoogleBooksVolume[]),
    ),
  ]);
  return [first, ...rest].flat();
}

export async function searchBooks(
  query: string,
  maxResults = 10,
  lang?: string,
): Promise<GoogleBooksVolume[]> {
  return fetchVolumes(query, maxResults, "relevance", lang);
}

export interface SearchAuthor {
  name: string;
  works: number;
}

const SEARCH_TIMEOUT_MS = 4000;
const GOOGLE_RESULTS = 3;

export function asIsbn(text: string) {
  const clean = text.replace(/[\s-]/g, "").toUpperCase();
  if (/^\d{13}$/.test(clean) && /^97[89]/.test(clean)) return clean;
  if (/^\d{9}[\dX]$/.test(clean)) return toIsbn13(clean);
  return null;
}

interface Attempt<T> {
  items: T[];
  failed: boolean;
}

const failedAttempt = { items: [], failed: true };

async function attempt<T>(promise: Promise<T[]>): Promise<Attempt<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Attempt<T>>((resolve) => {
    timer = setTimeout(() => resolve(failedAttempt), SEARCH_TIMEOUT_MS);
  });
  const found = promise.then(
    (items) => ({ items, failed: false }),
    () => failedAttempt,
  );
  return Promise.race([found, late]).finally(() => clearTimeout(timer));
}

export interface SearchOutcome {
  works: Work[];
  authors: SearchAuthor[];
  google: GoogleBooksVolume[];
  degraded: boolean;
}

const mostEditions = (works: Work[]) =>
  Math.max(0, ...works.map((w) => w.main.volumeInfo.workEditions ?? 1));

function putAuthorFirst(works: Work[], byAuthor: GoogleBooksVolume[]) {
  const own = groupWorks(byAuthor, "");
  if (!own.length) return { works, isAuthor: false };
  const keyOf = (w: Work) =>
    workKey(w.main.volumeInfo.title, w.main.volumeInfo.authors?.[0]);
  const ownKeys = new Set(own.map(keyOf));
  const others = works.filter((w) => !ownKeys.has(keyOf(w)));
  return mostEditions(own) >= mostEditions(others)
    ? { works: [...own, ...others], isAuthor: true }
    : { works, isAuthor: false };
}

export async function smartSearch(
  query: string,
  maxResults = 10,
): Promise<SearchOutcome> {
  const q = query.trim();
  const isbn = asIsbn(q);
  const authorSearch = isbn ? null : attempt(searchOpenLibraryAuthors(q));
  const [openLibrary, authors, byAuthor] = await Promise.all([
    attempt(
      isbn ? searchOpenLibrary(`isbn:${isbn}`, 5) : searchOpenLibraryPt(q, 20),
    ),
    authorSearch,
    authorSearch?.then(({ items: [author] }) =>
      author ? attempt(searchOpenLibraryByAuthor(author)) : null,
    ),
  ]);
  const ranked = putAuthorFirst(
    groupWorks(openLibrary.items, isbn ? "" : q),
    byAuthor?.items ?? [],
  );
  const cbl =
    isbn && !ranked.works.length
      ? await attempt(findCblBook(isbn).then((v) => (v ? [v] : [])))
      : null;
  const works = cbl?.items.length
    ? groupWorks(cbl.items, "")
    : ranked.works.slice(0, maxResults);
  const strong = isbn
    ? works.length > 0
    : ranked.isAuthor || works.some(({ main }) => queryMatch(main, q) >= 4);
  const google = strong
    ? null
    : await attempt(fetchVolumes(isbn ? `isbn:${isbn}` : q, GOOGLE_RESULTS));
  const extras = google?.items.slice(0, GOOGLE_RESULTS) ?? [];
  return {
    works,
    authors: (authors?.items ?? []).map(({ name, works }) => ({ name, works })),
    google: extras,
    degraded:
      !works.length &&
      !extras.length &&
      (openLibrary.failed || Boolean(cbl?.failed || google?.failed)),
  };
}

export async function findEditions(
  id: string,
  book: { title: string; subtitle?: string | null },
  author?: string,
): Promise<GoogleBooksVolume[]> {
  const { title } = book;
  const surname = authorSurname(author);
  const results = await Promise.all([
    fetchVolumes(`${title} ${author ?? ""}`.trim(), 40),
    fetchVolumes(
      surname ? `intitle:${title} inauthor:${surname}` : `intitle:${title}`,
      40,
    ),
  ]);
  const vols = results.flat();
  const seen = new Set([id]);
  return sortEditions(
    vols.filter((v) => {
      if (seen.has(v.id) || !v.volumeInfo.publisher) return false;
      if (!sameWork(v, book, author)) return false;
      seen.add(v.id);
      return true;
    }),
  );
}

export async function getBookByIsbn(
  isbn: string,
): Promise<GoogleBooksVolume | null> {
  const items = await fetchVolumes(`isbn:${isbn}`, 1);
  return items[0] ?? null;
}

export async function getBookByQuery(
  title: string,
  author: string,
): Promise<GoogleBooksVolume | null> {
  const items = await fetchVolumes(`intitle:${title}+inauthor:${author}`, 1);
  return items[0] ?? null;
}

const VOLUME_ID = /^[\w-]{12}$/;

export async function getVolume(volumeId: string) {
  if (!VOLUME_ID.test(volumeId)) return null;
  return googleJson<GoogleBooksVolume>(
    `${API_BASE}/volumes/${volumeId}?key=${getKey()}`,
    (v) => Boolean(v.volumeInfo?.title),
  );
}

export function volumeToBook(
  volume: GoogleBooksVolume,
  overrides: { id: string; glyph: string; palette: BookPalette; isbn?: string },
): Book {
  const info = volume.volumeInfo;
  return {
    id: overrides.id,
    googleId: volume.id,
    isbn: overrides.isbn,
    title: info.title,
    author: info.authors?.[0] ?? "Autor desconhecido",
    pages: info.pageCount ?? 0,
    glyph: overrides.glyph,
    palette: overrides.palette,
    coverUrl: coverUrl(volume),
    description: info.description,
    rating:
      info.averageRating != null
        ? { average: info.averageRating, count: info.ratingsCount ?? 0 }
        : undefined,
  };
}
