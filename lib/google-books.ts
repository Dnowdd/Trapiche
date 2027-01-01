import type {
  Book,
  BookPalette,
  CatalogBook,
  GoogleBooksResponse,
  GoogleBooksVolume,
} from "./types/book";
import { getCatalog } from "@/app/catalog";
import { UnavailableError } from "./action-error";
import { cachedJson, GOOGLE_TTL } from "./api-cache";
import { findCblBook } from "./cbl";
import { sharpCover } from "./cover-url";
import { OutOfReach } from "./reach";
import {
  canSearchIsbndb,
  canTypeOnIsbndb,
  findIsbndbBook,
  searchIsbndb,
  searchIsbndbByAuthor,
} from "./isbndb";
import {
  searchOpenLibrary,
  searchOpenLibraryAuthors,
  searchOpenLibraryByAuthor,
  searchOpenLibraryPt,
  toIsbn13,
} from "./open-library";
import {
  authorSurname,
  cleanAuthor,
  groupWorks,
  normalize,
  queryMatch,
  sameWork,
  sortEditions,
  titleTokens,
  workKey,
  type Work,
} from "./editions";
import { correctQuery, prefixQuery } from "./spelling";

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
    if (err instanceof UnavailableError && !(err instanceof OutOfReach))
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
const SHORT_TIMEOUT_MS = 2500;
const LAST_RESORT_TIMEOUT_MS = 8000;
const GRACE_MS = 700;
const SHORTEST_TYPED = 4;
const GOOGLE_RESULTS = 3;
const ENOUGH_RESULTS = 3;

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

async function attempt<T>(
  promise: Promise<T[]>,
  timeoutMs = SEARCH_TIMEOUT_MS,
): Promise<Attempt<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Attempt<T>>((resolve) => {
    timer = setTimeout(() => resolve(failedAttempt), timeoutMs);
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
  /** What was searched instead, when the query had a typo. */
  corrected?: string;
}

const mostEditions = (works: Work[]) =>
  Math.max(0, ...works.map((w) => w.main.volumeInfo.workEditions ?? 1));

const keyOf = ({ main: { volumeInfo } }: Work) =>
  workKey(volumeInfo.title, volumeInfo.authors?.[0]);

const isBy = (v: GoogleBooksVolume, name: string) =>
  normalize(cleanAuthor(v.volumeInfo.authors?.[0] ?? "")) === name;

const names = (w: Work, name: string) =>
  normalize(w.main.volumeInfo.title).includes(name);

export const catalogVolumes = (
  wanted: (book: CatalogBook) => boolean,
): GoogleBooksVolume[] =>
  getCatalog()
    .filter(wanted)
    .map(({ id, title, author, coverUrl, pages }) => ({
      id,
      volumeInfo: {
        title,
        authors: [author],
        pageCount: pages,
        language: "pt",
        imageLinks: coverUrl ? { thumbnail: coverUrl } : undefined,
      },
    }));

const FEWEST_BOOKS = 3;
const ENOUGH_BOOKS = 20;

function putAuthorFirst(
  works: Work[],
  query: string,
  volumes: GoogleBooksVolume[],
  byAuthor: GoogleBooksVolume[],
) {
  const name = normalize(query);
  const own = groupWorks(
    [...byAuthor, ...volumes.filter((v) => isBy(v, name))],
    "",
  );
  const ownKeys = new Set(own.map(keyOf));
  const others = works.filter((w) => !ownKeys.has(keyOf(w)));
  const known = catalogVolumes((b) => normalize(b.author) === name);
  const books = own.filter((w) => !names(w, name));
  const isAuthor =
    known.length > 0 ||
    books.filter((w) => isBy(w.main, name)).length >= FEWEST_BOOKS ||
    (byAuthor.length > 0 && mostEditions(own) >= mostEditions(others));
  if (!isAuthor) return { works, isAuthor, books: 0 };
  const found = new Map(books.map((w) => [keyOf(w), w]));
  const first = known.map((main): Work => {
    const key = keyOf({ main, editions: [] });
    const same = found.get(key)?.editions ?? [];
    found.delete(key);
    return { main, editions: [main, ...same.filter((v) => v.id !== main.id)] };
  });
  return {
    works: [
      ...first,
      ...found.values(),
      ...own.filter((w) => names(w, name)),
      ...others,
    ],
    isAuthor,
    books: first.length + found.size,
  };
}

const GENRES = new Set(
  "romance romances contos historias novela poemas poesia cronicas".split(" "),
);

function withoutRepeats(works: Work[]) {
  const kept: { surname: string; tokens: ReadonlySet<string> }[] = [];
  const adds = (long: ReadonlySet<string>, short: ReadonlySet<string>) =>
    [...short].every((t) => long.has(t)) &&
    [...long].every((t) => short.has(t) || GENRES.has(t));
  return works.filter((w) => {
    const { title, authors } = w.main.volumeInfo;
    const surname = authorSurname(authors?.[0]);
    const tokens = titleTokens(title);
    const repeated = kept.some(
      (k) =>
        k.surname === surname &&
        (adds(tokens, k.tokens) || adds(k.tokens, tokens)),
    );
    if (!repeated) kept.push({ surname, tokens });
    return !repeated;
  });
}

const settled = <T>(search: Promise<Attempt<T>>, patience: number) =>
  attempt(
    search.then(({ items, failed }) =>
      failed ? Promise.reject(new Error("Open Library failed")) : items,
    ),
    patience,
  );

// An author's name is left out: only Open Library knows which of their books matter most.
const namesTitle = (volumes: GoogleBooksVolume[], query: string) =>
  volumes.some(
    (v) =>
      queryMatch(v, query) >= 4 &&
      !v.volumeInfo.authors?.some((a) =>
        normalize(a).includes(normalize(query)),
      ),
  );

const only = (book: Promise<GoogleBooksVolume | null>) =>
  book.then((v) => (v ? [v] : []));

async function searchByIsbn(isbn: string): Promise<SearchOutcome> {
  const openLibrary = attempt(searchOpenLibrary(`isbn:${isbn}`, 5));
  const isbndb = await attempt(only(findIsbndbBook(isbn)));
  const main = isbndb.items.some((v) => v.volumeInfo.imageLinks)
    ? [isbndb]
    : [isbndb, await openLibrary];
  const known = main.flatMap(({ items }) => items);
  const cbl = known.length ? null : await attempt(only(findCblBook(isbn)));
  const best =
    known.find((v) => v.volumeInfo.imageLinks) ?? known[0] ?? cbl?.items[0];
  const google = best
    ? null
    : await attempt(fetchVolumes(`isbn:${isbn}`, GOOGLE_RESULTS));
  return {
    works: best ? [{ main: best, editions: [best] }] : [],
    authors: [],
    google: google?.items ?? [],
    degraded:
      !best &&
      !google?.items.length &&
      [...main, cbl, google].some((source) => source?.failed),
  };
}

const respellFromCatalog = (query: string) =>
  correctQuery(
    query,
    getCatalog().map((b) => `${b.title} ${b.author}`),
  );

async function respellFromOpenLibrary(query: string) {
  const prefixes = prefixQuery(query);
  if (!prefixes) return null;
  const { items } = await attempt(
    searchOpenLibrary(`${prefixes} language:por`, 20),
    LAST_RESORT_TIMEOUT_MS,
  );
  return correctQuery(
    query,
    items.flatMap(({ volumeInfo: { title, olWorkTitle, authors } }) =>
      [title, olWorkTitle]
        .filter(Boolean)
        .map((t) => [t, ...(authors ?? [])].join(" ")),
    ),
  );
}

export async function smartSearch(
  query: string,
  maxResults = 10,
  { thorough = false, exact = false } = {},
): Promise<SearchOutcome> {
  const q = query.trim().replace(/\s+/g, " ").toLowerCase();
  const isbn = asIsbn(q);
  if (isbn) return searchByIsbn(isbn);
  const paid = canSearchIsbndb();
  const slowly = attempt(searchOpenLibraryPt(q, 20), LAST_RESORT_TIMEOUT_MS);
  const authorSearch = attempt(searchOpenLibraryAuthors(q));
  const authorBooks = authorSearch.then(({ items: [author] }) =>
    author
      ? attempt(searchOpenLibraryByAuthor(author))
      : { items: [], failed: false },
  );
  const fromIsbndb = () => attempt(searchIsbndb(q));
  const leads = thorough
    ? paid
    : q.length >= SHORTEST_TYPED && canTypeOnIsbndb();
  const alongside = leads ? await fromIsbndb() : null;
  const patience = !paid
    ? SEARCH_TIMEOUT_MS
    : namesTitle(alongside?.items ?? [], q)
      ? GRACE_MS
      : SHORT_TIMEOUT_MS;
  const [quickly, authors, byAuthor] = await Promise.all([
    settled(slowly, patience),
    settled(authorSearch, patience),
    settled(authorBooks, patience),
  ]);
  let openLibrary = quickly;
  const rank = (isbndb: GoogleBooksVolume[]) => {
    const volumes = [...openLibrary.items, ...isbndb];
    const { works, isAuthor, books } = putAuthorFirst(
      groupWorks(volumes, q),
      q,
      volumes,
      byAuthor.items,
    );
    const match = Math.max(0, ...works.map((w) => queryMatch(w.main, q)));
    return {
      works,
      books,
      isAuthor,
      strong: isAuthor || match >= 4,
      weak: !isAuthor && match < 2,
    };
  };
  let ranked = rank(alongside?.items ?? []);
  const isbndb = alongside ?? (ranked.strong ? null : await fromIsbndb());
  if (isbndb) ranked = rank(isbndb.items);
  if (thorough && paid && ranked.isAuthor && ranked.books < ENOUGH_BOOKS) {
    const more = await attempt(searchIsbndbByAuthor(q));
    if (more.items.length)
      ranked = rank([...more.items, ...(isbndb?.items ?? [])]);
  }
  const searchInstead = async (respelled: string | null) => {
    if (!respelled) return null;
    const found = await smartSearch(respelled, maxResults, {
      thorough,
      exact: true,
    });
    return found.works.length ? { ...found, corrected: respelled } : null;
  };
  if (ranked.weak && !exact) {
    const found = await searchInstead(respellFromCatalog(q));
    if (found) return found;
  }
  if (!ranked.works.length && openLibrary.failed) {
    openLibrary = await slowly;
    ranked = rank(isbndb?.items ?? []);
  }
  if (ranked.weak && !exact && !openLibrary.failed) {
    const found = await searchInstead(await respellFromOpenLibrary(q));
    if (found) return found;
  }
  const works = withoutRepeats(ranked.works).slice(0, maxResults);
  const google =
    ranked.strong || (isbndb?.items.length ?? 0) >= ENOUGH_RESULTS
      ? null
      : await attempt(fetchVolumes(q, GOOGLE_RESULTS));
  const extras = google?.items.slice(0, GOOGLE_RESULTS) ?? [];
  return {
    works,
    authors: authors.items.map(({ name, works }) => ({ name, works })),
    google: extras,
    degraded:
      !works.length &&
      !extras.length &&
      !(paid && isbndb && !isbndb.failed) &&
      [openLibrary, isbndb, google].some((source) => source?.failed),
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
