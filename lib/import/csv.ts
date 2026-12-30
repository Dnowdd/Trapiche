import { MIN_READING_YEAR, parsePartialISO, today } from "../dates";
import { normalize } from "../editions";
import { parseTagName, TAG_NAME_MAX } from "../tags";

function toIsbn13(clean: string) {
  if (clean.length === 13) return clean;
  const core = `978${clean.slice(0, 9)}`;
  const sum = [...core].reduce(
    (s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3),
    0,
  );
  return `${core}${(10 - (sum % 10)) % 10}`;
}

export type ImportShelf =
  "WANT" | "READING" | "READ" | "ABANDONED" | "REREADING";
export type ImportSourceKind = "GOODREADS" | "SKOOB" | "CSV";

export interface ParsedRow {
  title: string;
  author: string | null;
  isbn: string | null;
  shelf: ImportShelf | null;
  rating: number | null;
  review: string | null;
  spoiler: boolean;
  dateRead: string | null;
  tags: string[];
}

export const MAX_IMPORT_ROWS = 5000;

export function decodeCsv(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function parseCsv(text: string): string[][] {
  const content = text.replace(/^\uFEFF/, "");
  const declared = /^"?sep=(.)"?[^\S\r\n]*(?:\r\n|\n|\r)/i.exec(content);
  const src = declared ? content.slice(declared[0].length) : content;
  const delimiter = declared?.[1] ?? detectDelimiter(src);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"' && field === "") quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  return rows;
}

function detectDelimiter(src: string) {
  const firstLine = src.slice(0, src.search(/\r?\n/) >>> 0 || src.length);
  const counts = [",", ";", "\t"].map((d) => ({
    d,
    n: firstLine.split(d).length,
  }));
  return counts.sort((a, b) => b.n - a.n)[0].d;
}

const key = (h: string) => normalize(h).replace(/\s+/g, " ");

const ALIASES: Record<keyof ParsedRow | "isbn10" | "status", string[]> = {
  title: ["title", "titulo", "nome", "livro", "book", "nome do livro"],
  author: ["author", "autor", "autora", "autores", "authors", "escritor"],
  isbn: ["isbn13", "isbn 13", "isbn"],
  isbn10: ["isbn10", "isbn 10"],
  shelf: ["exclusive shelf", "estante", "status", "situacao", "shelf"],
  status: ["tipo", "leitura"],
  rating: [
    "my rating",
    "avaliacao",
    "nota",
    "rating",
    "minha nota",
    "estrelas",
  ],
  review: ["my review", "resenha", "review", "comentario", "minha resenha"],
  spoiler: ["spoiler", "spoilers", "tem spoiler", "contem spoiler"],
  dateRead: [
    "date read",
    "data de leitura",
    "lido em",
    "data lido",
    "terminei em",
    "data de conclusao",
    "data",
  ],
  tags: ["bookshelves", "tags", "etiquetas", "prateleiras", "marcadores"],
};

function columnIndex(headers: string[], names: string[]) {
  const keys = headers.map(key);
  for (const n of names) {
    const i = keys.indexOf(n);
    if (i >= 0) return i;
  }
  return -1;
}

export function detectSource(headers: string[]): ImportSourceKind {
  const keys = headers.map(key);
  if (keys.includes("exclusive shelf") || keys.includes("bookshelves"))
    return "GOODREADS";
  if (keys.some((k) => ["titulo", "autor", "estante", "nota"].includes(k)))
    return "SKOOB";
  return "CSV";
}

const SHELF_WORDS: [RegExp, ImportShelf][] = [
  [
    /^(read|lidos?|ja lidos?|li|ja li|relidos?|concluidos?|terminados?|finalizados?|finished|completed)$/,
    "READ",
  ],
  [
    /^(currently reading|reading|lendo|estou lendo|leitura atual|em andamento)$/,
    "READING",
  ],
  [
    /^(to read|want to read|tbr|quero ler|vou ler|para ler|pra ler|a ler|desejados?|desejo|lista de desejos|wishlist|pilha|nao lidos?|unread)$/,
    "WANT",
  ],
  [/^(relendo|relendo agora|rereading|re reading)$/, "REREADING"],
  [
    /^(abandonei|abandonados?|abandoned|did not finish|didn t finish|dnf|gave up|unfinished|parei|on hold|paused|pausados?|em pausa)$/,
    "ABANDONED",
  ],
];

export function mapShelf(raw: string | undefined): ImportShelf | null {
  if (!raw?.trim()) return null;
  const k = normalize(raw);
  for (const [re, shelf] of SHELF_WORDS) if (re.test(k)) return shelf;
  return null;
}

export type RatingScale = 5 | 10 | 100;

const STARS = /^[★⭐☆½\uFE0F\s]+$/u;
const PLAIN_NUMBER = /^[^\d-]*(\d+(?:[.,]\d+)?)/;
const RATIO =
  /^[^\d-]*(\d+(?:[.,]\d+)?)\s*(?:\/|de|of|out of)\s*(\d+(?:[.,]\d+)?)/i;

const decimal = (raw: string) => Number(raw.replace(",", "."));

function plainRating(raw: string | undefined) {
  const s = raw?.trim() ?? "";
  return RATIO.test(s) ? null : (PLAIN_NUMBER.exec(s)?.[1] ?? null);
}

export function ratingScale(column: (string | undefined)[]) {
  let max = 0;
  for (const raw of column) {
    const plain = plainRating(raw);
    if (plain) max = Math.max(max, decimal(plain));
  }
  if (!max) return null;
  return max > 10 ? 100 : max > 5 ? 10 : 5;
}

export function parseRating(raw: string | undefined, scale: RatingScale) {
  const s = raw?.trim();
  if (!s) return null;
  let stars: number;
  if (STARS.test(s))
    stars = (s.match(/[★⭐]/gu)?.length ?? 0) + (s.includes("½") ? 0.5 : 0);
  else {
    const [, value, of] = RATIO.exec(s) ?? [
      null,
      plainRating(s),
      String(scale),
    ];
    if (!value) return null;
    stars = (decimal(value) / decimal(of)) * 5;
  }
  if (!Number.isFinite(stars) || stars <= 0) return null;
  return Math.min(5, Math.max(0.5, Math.round(stars * 2) / 2));
}

export function parseDate(raw: string | undefined): string | null {
  const s = raw?.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!\d)/);
  if (m) return partialDate(m[1], m[2], m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/);
  if (m) return partialDate(fullYear(m[3]), m[2], m[1]);
  m = s.match(/^(\d{4})[/.-](\d{1,2})$/);
  if (m) return partialDate(m[1], m[2]);
  m = s.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (m) return partialDate(m[2], m[1]);
  return /^\d{4}$/.test(s) ? partialDate(s) : null;
}

function fullYear(year: string) {
  if (year.length === 4) return year;
  const century = Number(year) > today().getUTCFullYear() % 100 ? "19" : "20";
  return century + year;
}

function partialDate(...parts: string[]) {
  const iso = parts.map((p) => p.padStart(2, "0")).join("-");
  const parsed = parsePartialISO(iso);
  if (!parsed || parsed.date > today()) return null;
  return parsed.date.getUTCFullYear() < MIN_READING_YEAR ? null : iso;
}

function cleanIsbn(raw: string | undefined) {
  const digits = (raw ?? "").replace(/[^0-9Xx]/g, "").toUpperCase();
  if (digits.length !== 10 && digits.length !== 13) return null;
  return toIsbn13(digits);
}

function cleanReview(raw: string | undefined) {
  if (!raw?.trim()) return null;
  const text = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text ? text.slice(0, 5000) : null;
}

const FORMULA_GUARD = /^'(?='*[=+\-@\t\r])/;

const YES = /^(true|verdadeiro|1|sim|s|yes|y|x)$/i;

function cleanTag(raw: string) {
  const name = raw
    .replace(/[-\s]+/g, " ")
    .trim()
    .slice(0, TAG_NAME_MAX);
  return /[^#\s]/.test(name) ? parseTagName(name) : "";
}

function uniqueTags(tags: string[]) {
  const byKey = new Map<string, string>();
  for (const t of tags)
    if (t && !byKey.has(t.toLowerCase())) byKey.set(t.toLowerCase(), t);
  return [...byKey.values()].slice(0, 10);
}

export interface MappedCsv {
  source: ImportSourceKind;
  rows: ParsedRow[];
  missingTitle: boolean;
  total: number;
  scale: RatingScale | null;
  unratedReviews: number;
  ignoredDates: number;
  unknownShelves: { name: string; count: number }[];
}

export function mapRows(table: string[][]): MappedCsv {
  const [headers = [], ...body] = table;
  const col = (k: keyof typeof ALIASES) => columnIndex(headers, ALIASES[k]);
  const c = {
    title: col("title"),
    author: col("author"),
    isbn: col("isbn"),
    isbn10: col("isbn10"),
    shelf: col("shelf"),
    status: col("status"),
    rating: col("rating"),
    review: col("review"),
    spoiler: col("spoiler"),
    dateRead: col("dateRead"),
    tags: col("tags"),
  };
  const get = (r: string[], i: number) =>
    i >= 0 ? r[i]?.replace(FORMULA_GUARD, "") : undefined;
  const books = c.title < 0 ? [] : body.filter((r) => get(r, c.title)?.trim());
  const scale = ratingScale(books.map((r) => get(r, c.rating)));
  const unknown = new Map<string, number>();
  let ignoredDates = 0;

  const rows = books.slice(0, MAX_IMPORT_ROWS).map((r): ParsedRow => {
    const review = cleanReview(get(r, c.review));
    const rawDate = get(r, c.dateRead);
    const dateRead = parseDate(rawDate);
    if (rawDate?.trim() && !dateRead) ignoredDates++;
    const rawShelf = get(r, c.shelf)?.trim() ?? "";
    let shelf = mapShelf(rawShelf);
    const ownShelf = shelf ? "" : rawShelf;
    shelf ??= mapShelf(get(r, c.status));
    const rawTags = (get(r, c.tags) ?? "")
      .split(/[,;|]/)
      .map((t) => t.replace(/\(#\d+\)$/, "").trim())
      .filter(Boolean);
    if (!shelf) shelf = rawTags.map(mapShelf).find(Boolean) ?? null;
    if (!shelf && dateRead) shelf = "READ";
    if (!shelf && ownShelf)
      unknown.set(ownShelf, (unknown.get(ownShelf) ?? 0) + 1);
    const tags = rawTags.filter(
      (t) => t.toLowerCase() !== "favorites" && !mapShelf(t),
    );
    return {
      title: get(r, c.title)!.trim().slice(0, 300),
      author: get(r, c.author)?.split(/[;,]/)[0].trim().slice(0, 200) || null,
      isbn: cleanIsbn(get(r, c.isbn)) ?? cleanIsbn(get(r, c.isbn10)),
      shelf,
      rating: parseRating(get(r, c.rating), scale ?? 5),
      review: review,
      spoiler: review != null && YES.test(get(r, c.spoiler)?.trim() ?? ""),
      dateRead,
      tags: uniqueTags([ownShelf, ...tags].map(cleanTag)),
    };
  });
  return {
    source: detectSource(headers),
    rows,
    missingTitle: c.title < 0,
    total: books.length,
    scale,
    unratedReviews: rows.filter((r) => r.review && !r.rating).length,
    ignoredDates,
    unknownShelves: [...unknown]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
  };
}

export const TEMPLATE_CSV =
  "\uFEFFtitulo;autor;isbn;estante;nota;data de leitura;resenha;tags\n" +
  "Grande Sertão: Veredas;João Guimarães Rosa;9788535908770;lido;5;2024-03-10;Uma travessia.;clássicos, pra reler\n" +
  "Torto Arado;Itamar Vieira Junior;;quero ler;;;;clube do livro\n";
