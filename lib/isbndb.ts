import { cachedJson, cachedValue } from "./api-cache";
import {
  cleanAuthor,
  normalize,
  tidyTitle,
  titleTokens,
  withoutShouting,
} from "./editions";
import { PLACEHOLDER_AUTHOR } from "./open-library";
import { parseIsbn } from "./isbn";
import { assertWithinReach, currentReach, OutOfReach } from "./reach";
import type { GoogleBooksVolume } from "./types/book";

const API_BASE = "https://api2.isbndb.com";
export const ISBNDB_COVERS_HOST = "images.isbndb.com";
const ISBNDB_ID = /^IDB(97[89]\d{10})$/;
const DAY = 86_400_000;
const DATA_TTL = 14 * 86_400;
const COVER_TTL = 7 * 86_400;
const TIMEOUT_MS = 6_000;
const BATCH_SIZE = 100;
const BATCH_WAIT_MS = 40;
const SEARCH_RESERVE = { rate: 15, daily: 1000 };
const PAGE_RESERVE = { rate: 15, daily: 2000 };
const TYPING_RESERVE = { rate: 25, daily: 2500 };
const FEWEST_PAGES = 5;
const SHORTEST_SYNOPSIS = 40;
const SHARP_COVER_BYTES = 12_000;

interface IsbndbRecord {
  title?: string;
  title_long?: string;
  isbn13?: string;
  isbn10?: string;
  authors?: string[];
  publisher?: string;
  language?: string;
  date_published?: string;
  pages?: number;
  image?: string;
  synopsis?: string;
  binding?: string;
}

export const isIsbndbCover = (url?: string | null) =>
  Boolean(url?.startsWith(`https://${ISBNDB_COVERS_HOST}/`));

export function isIsbndbId(id: string) {
  return ISBNDB_ID.test(id);
}

export function isbnOfIsbndbId(id: string) {
  return ISBNDB_ID.exec(id)?.[1] ?? null;
}

export function isbndbRetiredAt() {
  const date = new Date(process.env.ISBNDB_RETIRED_AT || NaN);
  return date.getTime() <= Date.now() ? date : null;
}

export function isbndbEnabled() {
  return Boolean(process.env.ISBN_DB_API_KEY) && !isbndbRetiredAt();
}

const quota = {
  rate: { left: Infinity, resetAt: 0 },
  daily: { left: Infinity, resetAt: 0 },
};
type Window = keyof typeof quota;

function noteQuota(res: Response) {
  const now = Date.now();
  const resetAt = {
    rate: now + 60_000,
    daily: (Math.floor(now / DAY) + 1) * DAY,
  };
  const header = res.headers.get("ratelimit") ?? "";
  for (const [, name, left] of header.matchAll(/"(rate|daily)";r=(\d+)/g))
    quota[name as Window] = {
      left: Number(left),
      resetAt: resetAt[name as Window],
    };
  if (res.status === 429 && quota.daily.left > 0)
    quota.rate = { left: 0, resetAt: resetAt.rate };
}

const hasQuota = (reserve: Record<Window, number>) =>
  (["rate", "daily"] as const).every(
    (w) => quota[w].left > reserve[w] || Date.now() >= quota[w].resetAt,
  );

const reserve = () =>
  currentReach() === "everything" ? SEARCH_RESERVE : PAGE_RESERVE;

function assertPageQuota() {
  if (currentReach() !== "everything" && !hasQuota(PAGE_RESERVE))
    throw new OutOfReach("ISBNdb", false);
}

async function request(url: string, init: RequestInit = {}) {
  if (!hasQuota({ rate: 0, daily: 0 })) throw new Error("ISBNdb quota is over");
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: process.env.ISBN_DB_API_KEY!,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  noteQuota(res);
  return res;
}

interface Waiting {
  isbn: string;
  resolve: (record: IsbndbRecord | null) => void;
  reject: (err: unknown) => void;
}

const queue: Waiting[] = [];

async function flush() {
  const batch = queue.splice(0, BATCH_SIZE);
  if (queue.length) setTimeout(flush, 0);
  try {
    const res = await request(`${API_BASE}/books`, {
      method: "POST",
      body: JSON.stringify({ isbns: [...new Set(batch.map((w) => w.isbn))] }),
    });
    if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
    const { data = [] } = (await res.json()) as { data?: IsbndbRecord[] };
    for (const { isbn, resolve } of batch)
      resolve(data.find((r) => r.isbn13 === isbn) ?? null);
  } catch (err) {
    batch.forEach(({ reject }) => reject(err));
  }
}

// One call takes 100 ISBNs but only 60 calls fit in a minute, so lookups made together share a call.
function lookUp(isbn: string) {
  return new Promise<IsbndbRecord | null>((resolve, reject) => {
    queue.push({ isbn, resolve, reject });
    if (queue.length === 1) setTimeout(flush, BATCH_WAIT_MS);
  });
}

const EDITION_NOTE =
  /\s*[([](?:em portugu[eê]se?(?: do brasil)?|portuguese edition|capa (?:dura|comum)|brochura)[)\]]/gi;
const NAMED_EDITION =
  /^(.*[^\s:–-])[\s:–-]+(edi[çc][aã]o\s*(?:tradicional|pottermore|alem[aã]|comemorativa|especial|de luxo|de bolso|de colecionador|definitiva|limitada|econ[oô]mica|ilustrada|revista|atualizada|ampliada).*)$/i;
const CATALOG_CARD = /^\s*(?:\d+\.\s|text:)/i;
const CLASSROOM_COPY =
  /\bpnld\b|(?:material|livro|manual)(?: digital)? do (?:professor|aluno)|material (?:de apoio|digital|di$)/i;
const SHOP_NOTE =
  /\s*[([][^)\]]*(?:autografad|brinde|pr[eé]-?venda|p[oô]ster|\bleia (?:sp|paran))[^)\]]*[)\]]|\s*\+ marcador\b.*$|\s+-\s+governo$/gi;
const BUNDLE = /\b(?:kit|combo)\b/i;
const DIGEST =
  /^\W*s[uú]mula\b|\bresumo (?:liter|estend|pormen|e an[aá]l|d[aeo]\b)|\(an[aá]lise do livro\)|\broteiro de leitura\b/i;
const USED_BOOK_SHOP = /^fisicalbook$/i;
const NOT_A_BOOK = /^(?:video|merchandise|kit)$/i;
const NO_AUTHOR = /^[\W_]*$|^v[aá]rios|autor(?:es)? desconhecido/i;

function repaired(text: string) {
  if (!/Ã[\u0080-\u00bf]/.test(text)) return text;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(text, (c) => c.charCodeAt(0)),
    );
  } catch {
    return text;
  }
}

const clean = (text?: string) =>
  text &&
  withoutShouting(
    repaired(text)
      .replace(/\*+\s*$/, "")
      .replace(/\s+/g, " ")
      .trim(),
  );

const count = (text: string, words: RegExp) => text.match(words)?.length ?? 0;

function synopsisOf(record: IsbndbRecord) {
  const text = record.synopsis && repaired(record.synopsis).trim();
  if (!text || text.length < SHORTEST_SYNOPSIS || CATALOG_CARD.test(text))
    return undefined;
  const english = count(text, /\b(the|and|of|with|his|her)\b/gi);
  const portuguese = count(text, /\b(que|de|do|da|uma?|para|com)\b/gi);
  return isPortuguese(record) && english > portuguese ? undefined : text;
}

const isPortuguese = (record: IsbndbRecord) =>
  /^(pt|por)/i.test(record.language ?? "");

const authorsOf = (record: IsbndbRecord) =>
  (record.authors ?? [])
    .map((a) => clean(a)!)
    .filter((a) => a && !NO_AUTHOR.test(a) && !PLACEHOLDER_AUTHOR.test(a));

const titleOf = (record: IsbndbRecord) => {
  const title = record.title
    ?.replace(EDITION_NOTE, "")
    .replace(SHOP_NOTE, "")
    .trim();
  return title && clean(tidyTitle(title));
};

function splitEdition(title: string) {
  const [, main, edition] = NAMED_EDITION.exec(title) ?? [];
  return main ? { title: main, subtitle: edition } : { title };
}

const isUsable = (record: IsbndbRecord) =>
  Boolean(titleOf(record) && authorsOf(record).length && record.isbn13);

async function realCover(url?: string) {
  if (!url || !isIsbndbCover(url)) return undefined;
  const cover = await cachedValue(
    `isbndb-cover:v2:${url}`,
    async () => {
      await assertWithinReach(url);
      const res = await fetch(url, {
        method: "HEAD",
        cache: "no-store",
        signal: AbortSignal.timeout(3_000),
      });
      if (!res.ok) return null;
      const bytes = Number(res.headers.get("content-length") ?? Infinity);
      return {
        real: res.headers.get("x-image-not-found") !== "true",
        sharp: bytes >= SHARP_COVER_BYTES,
      };
    },
    COVER_TTL,
  ).catch(() => null);
  if (!cover?.real) return undefined;
  return cover.sharp ? { thumbnail: url } : { smallThumbnail: url };
}

async function toVolume(record: IsbndbRecord): Promise<GoogleBooksVolume> {
  const isbn13 = record.isbn13!;
  const [author, ...contributors] = authorsOf(record);
  const year = record.date_published?.slice(0, 4);
  return {
    id: `IDB${isbn13}`,
    volumeInfo: {
      ...splitEdition(titleOf(record)!),
      authors: [author],
      contributors,
      publisher: clean(record.publisher),
      publishedDate:
        year && /^\d{4}$/.test(year) && year !== "1900" ? year : undefined,
      description: synopsisOf(record),
      pageCount: (record.pages ?? 0) >= FEWEST_PAGES ? record.pages : undefined,
      language: isPortuguese(record) ? "pt" : record.language,
      imageLinks: await realCover(record.image),
      industryIdentifiers: [
        { type: "ISBN_13", identifier: isbn13 },
        ...(record.isbn10
          ? [{ type: "ISBN_10", identifier: record.isbn10 }]
          : []),
      ],
    },
  };
}

export async function findIsbndbBook(isbn: string) {
  if (!isbndbEnabled() || isbn.length !== 13 || !parseIsbn(isbn)) return null;
  const found = await cachedJson<{ book: IsbndbRecord | null }>(
    `${API_BASE}/book/${isbn}`,
    {},
    ({ book }) => book != null && isUsable(book),
    DATA_TTL,
    1,
    async () => {
      assertPageQuota();
      return Response.json({ book: await lookUp(isbn) });
    },
  );
  return found?.book ? toVolume(found.book) : null;
}

// Their search returns books that share a single word with the query.
function answers(query: string) {
  const wanted = [...titleTokens(query)];
  return (record: IsbndbRecord) => {
    const own = normalize(
      [record.title, record.title_long, ...(record.authors ?? [])].join(" "),
    ).split(" ");
    const hits = wanted.filter((t) => own.some((word) => word.startsWith(t)));
    return hits.length >= Math.ceil((wanted.length * 2) / 3);
  };
}

function isWorthShowing(query: string) {
  const unwanted = [CLASSROOM_COPY, BUNDLE, DIGEST].filter(
    (kind) => !kind.test(query),
  );
  return (record: IsbndbRecord) =>
    isUsable(record) &&
    !USED_BOOK_SHOP.test(record.publisher?.trim() ?? "") &&
    !NOT_A_BOOK.test(record.binding ?? "") &&
    !unwanted.some((kind) => kind.test(record.title!));
}

export const canSearchIsbndb = () => isbndbEnabled() && hasQuota(reserve());

export const canTypeOnIsbndb = () =>
  canSearchIsbndb() && hasQuota(TYPING_RESERVE);

async function askIsbndb(query: string, limit: number, column = "") {
  const path = encodeURIComponent(query.trim().slice(0, 150));
  const search = (language: string) =>
    cachedJson<{ books?: IsbndbRecord[] }>(
      `${API_BASE}/books/${path}?pageSize=${limit}&language=${language}${column}`,
      {},
      ({ books }) => Boolean(books?.length),
      DATA_TTL,
      1,
      request,
    );
  const [brazil, portuguese] = await Promise.allSettled([
    search("pt-br"),
    search("pt"),
  ]);
  if (brazil.status === "rejected" && portuguese.status === "rejected")
    throw brazil.reason;
  return [brazil, portuguese].flatMap((r) =>
    r.status === "fulfilled" ? (r.value?.books ?? []) : [],
  );
}

export async function searchIsbndb(query: string, limit = 20) {
  if (!canSearchIsbndb()) return [];
  const books = await askIsbndb(query, limit);
  return Promise.all(
    books.filter(answers(query)).filter(isWorthShowing(query)).map(toVolume),
  );
}

export async function searchIsbndbByAuthor(name: string, limit = 40) {
  if (!canSearchIsbndb()) return [];
  const wanted = normalize(name);
  const books = await askIsbndb(name, limit, "&column=author");
  return Promise.all(
    books
      .filter(isWorthShowing(name))
      .filter((b) => normalize(cleanAuthor(authorsOf(b)[0])) === wanted)
      .map(toVolume),
  );
}
