import { UnavailableError } from "./action-error";
import { cachedJson } from "./api-cache";
import {
  authorSurname,
  normalize,
  sameTitle,
  tidyTitle,
  workKey,
} from "./editions";
import { bestIsbn, parseIsbn } from "./isbn";
import type { GoogleBooksVolume } from "./types/book";
import { parseSeries } from "./series";

const API_BASE = "https://openlibrary.org";
const COVERS_BASE = "https://covers.openlibrary.org";
const USER_AGENT = "Trapiche/0.1 (david.queiroz@dnowdd.com)";

const LANGUAGES: Record<string, string> = {
  por: "pt",
  eng: "en",
  spa: "es",
  fre: "fr",
  ita: "it",
  ger: "de",
};

type TextValue = string | { value: string };

interface OLEdition {
  key: string;
  title?: string;
  subtitle?: string;
  publishers?: string[];
  publish_date?: string;
  number_of_pages?: number;
  languages?: { key: string }[];
  isbn_10?: string[];
  isbn_13?: string[];
  covers?: number[];
  description?: TextValue;
  physical_dimensions?: string;
  authors?: { key: string }[];
  works?: { key: string }[];
  series?: string[];
}

interface OLWork {
  key: string;
  title?: string;
  description?: TextValue;
  authors?: { author: { key: string } }[];
}

const isTitled = <T extends { title?: string }>(
  record: T,
): record is T & { title: string } => Boolean(record.title);

export function isOpenLibraryId(id: string) {
  return /^OL\d+M$/.test(id);
}

interface OLRecord {
  type?: { key?: string };
  location?: string;
}

const MOST_REDIRECTS = 3;

// Merged and deleted records still answer 200, with a stub in place of the book.
async function olFetch<T>(
  path: string,
  redirects = MOST_REDIRECTS,
): Promise<T | null> {
  const found = await olJson<T & OLRecord>(path);
  const type = found?.type?.key;
  if (type === "/type/delete") return null;
  if (type !== "/type/redirect") return found;
  const to = found?.location ?? "";
  return redirects > 0 && /^\/(books|works|authors)\/OL\d+[MWA]$/.test(to)
    ? olFetch<T>(`${to}.json`, redirects - 1)
    : null;
}

async function olJson<T>(path: string): Promise<T | null> {
  try {
    return await cachedJson<T>(
      `${API_BASE}${path}`,
      { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } },
      (data) => {
        const docs = (data as { docs?: unknown[] }).docs;
        const entries = (data as { entries?: unknown[] }).entries;
        return (docs ?? entries ?? [1]).length > 0;
      },
    );
  } catch (err) {
    if (err instanceof UnavailableError) throw err;
    return null;
  }
}

export function toIsbn13(isbn: string | null | undefined) {
  if (!isbn) return null;
  const clean = isbn.replace(/[^0-9X]/gi, "").toUpperCase();
  if (clean.length === 13) return clean;
  if (clean.length !== 10) return null;
  const core = `978${clean.slice(0, 9)}`;
  const sum = [...core].reduce(
    (s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3),
    0,
  );
  return `${core}${(10 - (sum % 10)) % 10}`;
}

function text(v?: TextValue) {
  if (!v) return null;
  return typeof v === "string" ? v : v.value;
}

function year(date?: string) {
  return date?.match(/\b(1[5-9]|20)\d{2}\b/)?.[0] ?? null;
}

function idOf(key: string) {
  return key.split("/").pop()!;
}

async function authorNames(keys: string[]) {
  const authors = await Promise.all(
    keys.slice(0, 3).map((k) => olFetch<{ name?: string }>(`${k}.json`)),
  );
  return authors
    .map((a) => a?.name)
    .filter((n): n is string => Boolean(n) && !PLACEHOLDER_AUTHOR.test(n!));
}

function editionToRow(
  e: OLEdition & { title: string },
  authors: string[],
  workDescription?: string | null,
) {
  const lang = e.languages?.[0]?.key.split("/").pop();
  const cover = e.covers?.find((c) => c > 0);
  const series = e.series?.map(parseSeries).find(Boolean) ?? null;
  const isbn10 = bestIsbn(e.isbn_10);
  return {
    id: idOf(e.key),
    title: tidyTitle(e.title),
    subtitle: e.subtitle ?? null,
    authors,
    publisher: e.publishers?.[0] ?? null,
    publishedDate: year(e.publish_date),
    pageCount: e.number_of_pages || null,
    language: lang ? (LANGUAGES[lang] ?? lang) : null,
    categories: [] as string[],
    description: text(e.description) ?? workDescription ?? null,
    coverUrl: cover ? `${COVERS_BASE}/b/id/${cover}-L.jpg` : null,
    isbn10,
    isbn13:
      bestIsbn(e.isbn_13) ??
      (isbn10 && parseIsbn(isbn10) ? toIsbn13(isbn10) : null),
    dimensions: e.physical_dimensions ?? null,
    googleRating: null,
    googleRatingsCount: null,
    seriesName: series?.name ?? null,
    seriesPosition: series?.position ?? null,
  };
}

export type OpenLibraryRow = ReturnType<typeof editionToRow>;

export async function getOpenLibraryBook(id: string) {
  const edition = await olFetch<OLEdition>(`/books/${id}.json`);
  if (!edition) return null;
  const work = edition.works?.[0]
    ? await olFetch<OLWork>(`${edition.works[0].key}.json`)
    : null;
  const authorKeys =
    edition.authors?.map((a) => a.key) ??
    work?.authors?.map((a) => a.author.key) ??
    [];
  const title = edition.title || work?.title;
  if (!title) return null;
  const row = editionToRow(
    { ...edition, title },
    await authorNames(authorKeys),
    text(work?.description),
  );
  return { ...row, id };
}

async function workByIsbn(isbns: string[], title: string) {
  for (const isbn of isbns.slice(0, 3)) {
    const edition = await olFetch<OLEdition>(`/isbn/${isbn}.json`);
    const work = edition?.works?.[0];
    if (work && edition.title && sameTitle(edition.title, title))
      return work.key;
  }
  return null;
}

async function workBySearch(title: string, author?: string) {
  const params = new URLSearchParams({
    title,
    fields: "key,title,author_name",
    limit: "10",
  });
  if (author) params.set("author", authorSurname(author));
  const res = await olFetch<{
    docs: { key: string; title?: string; author_name?: string[] }[];
  }>(`/search.json?${params}`);
  const key = workKey(title, author);
  return (
    res?.docs
      .filter(isTitled)
      .find(
        (d) =>
          workKey(d.title, d.author_name?.[0]) === key ||
          (normalize(d.title) === normalize(title) &&
            d.author_name?.some(
              (a) => authorSurname(a) === authorSurname(author),
            )),
      )?.key ?? null
  );
}

export async function findOpenLibraryEditions({
  title,
  author,
  isbns,
}: {
  title: string;
  author?: string;
  isbns: string[];
}): Promise<OpenLibraryRow[]> {
  const workPath =
    (await workByIsbn(isbns, title)) ?? (await workBySearch(title, author));
  if (!workPath) return [];
  const res = await olFetch<{ entries: OLEdition[] }>(
    `${workPath}/editions.json?limit=50`,
  );
  const authors = author ? [author] : [];
  return (res?.entries ?? [])
    .filter(isTitled)
    .filter((e) => e.publishers?.length && (e.isbn_13 || e.isbn_10))
    .map((e) => editionToRow(e, authors));
}

interface OLAuthor {
  name?: string;
  bio?: TextValue;
  birth_date?: string;
  death_date?: string;
  photos?: number[];
}

interface OLAuthorDoc {
  key: string;
  name: string;
  alternate_names?: string[];
  work_count?: number;
}

export interface OpenLibraryAuthor {
  name: string;
  works: number;
  keys: string[];
  aliases: string[];
}

const namesOf = (d: OLAuthorDoc) =>
  [d.name, ...(d.alternate_names ?? [])].map(normalize);

function knownAs(d: OLAuthorDoc, query: string) {
  if (normalize(d.name) === query) return d.name;
  const alternates = (d.alternate_names ?? []).filter(
    (n) => normalize(n) === query,
  );
  return (
    alternates.find((n) => /\p{Lu}/u.test(n) && /\p{Ll}/u.test(n)) ?? d.name
  );
}

const PT_HINTS =
  /\b(foi|nasceu|escritora?|brasileir[oa]|romances?|obras?|autora?)\b/gi;

function pickBio(raw: string | null) {
  if (!raw) return null;
  const parts = raw
    .split(/\n\s*-{4,}\s*\n/)
    .map((p) =>
      p
        .split("\n")
        .filter((l) => !/^\s*\[\d+\]:/.test(l))
        .join("\n")
        .replace(/\(\[[^\]]*\]\[\d+\]\)/g, "")
        .replace(/\[([^\]]+)\]\[\d+\]/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/(\*\*|\*|__|_)([^*_\n]+)\1/g, "$2")
        .trim(),
    )
    .filter(Boolean);
  if (!parts.length) return null;
  const score = (p: string) => p.match(PT_HINTS)?.length ?? 0;
  return parts.reduce((best, p) => (score(p) > score(best) ? p : best));
}

export async function getAuthorProfile(name: string) {
  const params = new URLSearchParams({ q: name, limit: "10" });
  const res = await olFetch<{
    docs: OLAuthorDoc[];
  }>(`/search/authors.json?${params}`);
  const match = res?.docs
    .filter((d) => d.name && namesOf(d).includes(normalize(name)))
    .sort((a, b) => (b.work_count ?? 0) - (a.work_count ?? 0))[0];
  if (!match) return null;
  const author = await olFetch<OLAuthor>(`/authors/${match.key}.json`);
  if (!author) return null;
  const photo = author.photos?.find((p) => p > 0);
  return {
    born: year(author.birth_date),
    died: year(author.death_date),
    bio: pickBio(text(author.bio)),
    photoUrl: photo ? `${COVERS_BASE}/a/id/${photo}-L.jpg` : null,
  };
}

const PUBLISHER_NOISE =
  /\b(editora|editorial|edicoes|edições|publicacoes|publicações|livros|ltda|s\.?a\.?|grupo)\b/gi;

export function publisherCore(name: string) {
  return name.replace(PUBLISHER_NOISE, " ").replace(/\s+/g, " ").trim() || name;
}

export async function findPublisherWorks(publisher: string, limit = 100) {
  const core = publisherCore(publisher);
  const params = new URLSearchParams({
    q: `publisher:"${core}"`,
    lang: "por",
    limit: String(limit),
    fields:
      "key,title,author_name,edition_count,first_publish_year,editions,editions.key,editions.title,editions.publisher,editions.cover_i,editions.isbn,editions.publish_date",
  });
  const res = await olFetch<{ docs: OLSearchDoc[] }>(`/search.json?${params}`);
  const wanted = normalize(core);
  return (res?.docs ?? [])
    .flatMap((d) => {
      const e = d.editions?.docs[0];
      const own = e?.publisher?.some((p) => {
        const n = normalize(p);
        return n.includes(wanted) || wanted.includes(n);
      });
      const title = e?.title || d.title;
      if (!e || !own || !title) return [];
      return [
        {
          id: idOf(e.key),
          isbns: e.isbn ?? [],
          title: tidyTitle(title),
          author: d.author_name?.[0] ?? null,
          year:
            year(e.publish_date?.[0]) ??
            (d.first_publish_year ? String(d.first_publish_year) : null),
          coverUrl: e.cover_i ? `${COVERS_BASE}/b/id/${e.cover_i}-L.jpg` : null,
          popularity: d.edition_count ?? 0,
        },
      ];
    })
    .sort((a, b) => b.popularity - a.popularity);
}

export const PLACEHOLDER_AUTHOR =
  /^\[.*\]$|not identified|unknown|desconhecid|anonymous|anônimo|anonimo/i;

interface OLSearchDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  edition_count?: number;
  editions?: {
    docs: {
      key: string;
      title?: string;
      subtitle?: string;
      language?: string[];
      publisher?: string[];
      cover_i?: number;
      isbn?: string[];
      publish_date?: string[];
    }[];
  };
}

const letters = (title: string) => normalize(title).replaceAll(" ", "");

// Some editions lost an accent and gained a space: "Capita es da areia".
const editionTitle = (edition: string | undefined, work: string) =>
  edition && letters(edition) !== letters(work) ? edition : work;

export async function searchOpenLibrary(
  query: string,
  limit = 20,
  sort?: "editions" | "readinglog",
): Promise<GoogleBooksVolume[]> {
  const params = new URLSearchParams({
    q: query,
    lang: "por",
    limit: String(limit),
    ...(sort && { sort }),
    fields:
      "key,title,author_name,first_publish_year,edition_count,editions,editions.key,editions.title,editions.subtitle,editions.language,editions.publisher,editions.cover_i,editions.isbn,editions.publish_date",
  });
  const res = await olFetch<{ docs: OLSearchDoc[] }>(`/search.json?${params}`);
  return (res?.docs ?? []).flatMap((d) => {
    const e = d.editions?.docs[0];
    const authors = d.author_name?.filter((a) => !PLACEHOLDER_AUTHOR.test(a));
    if (!e || !authors?.length) return [];
    if (!e.cover_i && !e.isbn?.length) return [];
    const workTitle = d.title || e.title;
    if (!workTitle) return [];
    const isbn = bestIsbn(e.isbn);
    return [
      {
        id: idOf(e.key),
        volumeInfo: {
          title: tidyTitle(editionTitle(e.title, workTitle)),
          subtitle: e.subtitle,
          authors,
          publisher: e.publisher?.[0],
          publishedDate:
            year(e.publish_date?.[0]) ??
            (d.first_publish_year ? String(d.first_publish_year) : undefined),
          language: e.language?.includes("por") ? "pt" : e.language?.[0],
          imageLinks: e.cover_i
            ? { thumbnail: `${COVERS_BASE}/b/id/${e.cover_i}-L.jpg` }
            : undefined,
          industryIdentifiers: isbn
            ? [
                {
                  type: "ISBN_13",
                  identifier: parseIsbn(isbn) ? toIsbn13(isbn)! : isbn,
                },
              ]
            : undefined,
          workEditions: d.edition_count,
          olWork: d.key,
          olWorkTitle: workTitle,
        },
      } as GoogleBooksVolume,
    ];
  });
}

export const authorQuery = (author: OpenLibraryAuthor) =>
  `author_key:(${author.keys.join(" OR ")})`;

export function underOneName(
  volumes: GoogleBooksVolume[],
  author: OpenLibraryAuthor,
): GoogleBooksVolume[] {
  return volumes.map((v) => ({
    ...v,
    volumeInfo: {
      ...v.volumeInfo,
      authors: v.volumeInfo.authors?.map((a) =>
        author.aliases.includes(normalize(a)) ? author.name : a,
      ),
    },
  }));
}

export async function searchOpenLibraryByAuthor(
  author: OpenLibraryAuthor,
  limit = 20,
) {
  return underOneName(
    await searchOpenLibrary(
      `${authorQuery(author)} language:por`,
      limit,
      "editions",
    ),
    author,
  );
}

export async function searchOpenLibraryPt(query: string, limit = 40) {
  const [inPortuguese, inAny] = await Promise.allSettled([
    searchOpenLibrary(`${query} language:por`, limit),
    searchOpenLibrary(query, limit),
  ]);
  if (inPortuguese.status === "rejected" && inAny.status === "rejected")
    throw inAny.reason;
  const pt = inPortuguese.status === "fulfilled" ? inPortuguese.value : [];
  const any = inAny.status === "fulfilled" ? inAny.value : [];
  const seen = new Set(pt.map((v) => v.volumeInfo.olWork));
  return [...pt, ...any.filter((v) => !seen.has(v.volumeInfo.olWork))];
}

export function withoutOpenLibraryDuplicates(
  openLibrary: GoogleBooksVolume[],
  others: GoogleBooksVolume[],
  author?: string,
) {
  const tokensOf = (title: string) =>
    workKey(title, author).split("|")[0].split(" ").filter(Boolean);
  const known = openLibrary.flatMap((v) =>
    [v.volumeInfo.title, v.volumeInfo.olWorkTitle]
      .filter((t): t is string => Boolean(t))
      .map(tokensOf)
      .filter((t) => t.length > 0),
  );
  return others.filter((v) => {
    const own = new Set(tokensOf(v.volumeInfo.title));
    return !known.some((k) => k.every((t) => own.has(t)));
  });
}

export async function searchOpenLibraryAuthors(query: string, limit = 3) {
  const tokens = normalize(query)
    .split(" ")
    .filter((t) => t.length > 1);
  if (!tokens.length) return [];
  const params = new URLSearchParams({ q: query, limit: "10" });
  const res = await olFetch<{ docs: OLAuthorDoc[] }>(
    `/search/authors.json?${params}`,
  );
  const docs = (res?.docs ?? [])
    .filter((d) => d.name)
    .sort((a, b) => (b.work_count ?? 0) - (a.work_count ?? 0));
  const found: OpenLibraryAuthor[] = [];
  for (const d of docs) {
    const same = found.find((f) => f.aliases.includes(normalize(d.name)));
    if (same) {
      same.keys.push(d.key);
      continue;
    }
    const works = d.work_count ?? 0;
    const name = knownAs(d, normalize(query));
    const words = normalize(name).split(" ");
    if (works < 2) continue;
    if (!tokens.every((t) => words.some((w) => w.startsWith(t)))) continue;
    found.push({ name, works, keys: [d.key], aliases: namesOf(d) });
  }
  return found.slice(0, limit);
}

export async function editionIdByIsbn(isbn: string, title: string) {
  const edition = await olFetch<OLEdition>(`/isbn/${isbn}.json`);
  return edition?.key && edition.title && sameTitle(edition.title, title)
    ? idOf(edition.key)
    : null;
}
