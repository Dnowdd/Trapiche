import { parseIsbn } from "../isbn";
import {
  mapRows,
  mapShelf,
  MAX_IMPORT_ROWS,
  parseCsv,
  parseRating,
  type ImportShelf,
} from "./csv";

export interface ListedBook {
  title: string;
  author: string | null;
  isbn: string | null;
  shelf: ImportShelf | null;
  rating: number | null;
}

export const LIST_FILE_NAME = "Lista colada";

const BULLET = /^(?:[-–—•*·▪◦✓✔☑]|\[[ xX]?\]|\d{1,4}[.)º°])\s+/;
const COUNT = /\s*\((\d+)\)\s*$/;
const HEADING = /^#*\s*(.+?)\s*(?::|\((?:\d+)\)|:?\s*\d+)?$/;
const BARE_HEADING =
  /^(?:lidos|lendo|quero ler|vou ler|relendo|abandonados|abandonei|desejados)$/i;
const ISBN =
  /(?:\bisbn(?:-1[03])?\b[:\s]*)?\b(97[89][\d-]{10,14}|\d{9}[\dXx])\b/i;
const STARS_AT_END = /[\s,;|–—-]*([★⭐☆½\uFE0F]+)\s*$/u;
const SCORE_AT_END =
  /[\s,;|–—-]*(?:nota:?\s*)?\(?(\d(?:[.,]\d)?)\s*\/\s*5\)?\s*$/i;
const DASH = /\s+[-–—|]\s+|\t+/;
const NOT_AN_AUTHOR =
  /\d|^(?:vol(?:ume)?|livro|parte|tomo|box|edi[çc][aã]o|cole[çc][aã]o|s[eé]rie)\b/i;
const AUTHOR_LINE = /^(?:d[eoa]|por|by|[Aa]utora?:)\s+(\p{Lu}.+)$/u;
const NAME = String.raw`\p{Lu}[\p{L}.'’-]*(?:\s+(?:(?:d[aeo]s?|e|van|von|del|la|le)\s+)?\p{Lu}[\p{L}.'’-]*)+`;
const AFTER_BY = new RegExp(
  String.raw`^(.+?),?\s+(?:por|by)\s+(${NAME})$`,
  "u",
);
const AFTER_COMMA_OF = new RegExp(
  String.raw`^(.+),\s+d[eoa]\s+(\p{Lu}.*)$`,
  "u",
);
const AFTER_COMMA = new RegExp(String.raw`^([^,]+),\s+(${NAME})$`, "u");
const IN_PARENS = new RegExp(String.raw`^(.+?)\s+\((${NAME})\)$`, "u");

const unquoted = (text: string) =>
  text.replace(/^["“”'‘’«]+|["“”'‘’»]+$/g, "").trim();

function splitAuthor(line: string): [string, string | null] {
  const parts = line.split(DASH);
  if (parts.length > 1) {
    const last = parts.at(-1)!.trim();
    if (last && !NOT_AN_AUTHOR.test(last))
      return [
        line.slice(0, line.lastIndexOf(last)).replace(/[\s–—|-]+$/, ""),
        last,
      ];
    return [line, null];
  }
  for (const shape of [IN_PARENS, AFTER_COMMA_OF, AFTER_BY, AFTER_COMMA]) {
    const found = shape.exec(line);
    if (found) return [found[1], found[2]];
  }
  return [line, null];
}

function headingShelf(line: string) {
  const name = HEADING.exec(line)?.[1] ?? line;
  const marked = /:\s*$/.test(line) || COUNT.test(line) || line.startsWith("#");
  return marked || BARE_HEADING.test(name) ? mapShelf(name) : null;
}

export function parseList(text: string): ListedBook[] {
  const table = text.includes("\n") ? mapRows(parseCsv(text)) : null;
  if (table && !table.missingTitle && /[;,\t]/.test(text.split("\n")[0]))
    return table.rows.map(({ title, author, isbn, shelf, rating }) => ({
      title,
      author,
      isbn,
      shelf,
      rating,
    }));

  const books: ListedBook[] = [];
  const seen = new Set<string>();
  let shelf: ImportShelf | null = null;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw
      .replace(/\u00a0/g, " ")
      .trim()
      .replace(BULLET, "");
    if (!line) continue;
    const heading = headingShelf(line);
    if (heading) {
      shelf = heading;
      continue;
    }
    const previous = books.at(-1);
    const signed = AUTHOR_LINE.exec(line)?.[1];
    if (signed && previous && !previous.author && !DASH.test(line)) {
      previous.author = signed.slice(0, 200);
      continue;
    }
    let isbn: string | null = null;
    const code = ISBN.exec(line);
    if (code && parseIsbn(code[1])) {
      isbn = code[1].replace(/-/g, "").toUpperCase();
      line = line
        .replace(code[0], " ")
        .replace(/\(\s*\)/, " ")
        .trim();
    }
    let rating: number | null = null;
    const score = STARS_AT_END.exec(line) ?? SCORE_AT_END.exec(line);
    if (score) {
      rating = parseRating(score[1], 5);
      line = line.slice(0, score.index);
    }
    line = line.replace(/^[\s,;|–—-]+|[\s,;|–—-]+$/g, "");
    const [title, author] = splitAuthor(unquoted(line));
    const name = unquoted(title).slice(0, 300) || isbn;
    if (!name || !/[\p{L}\p{N}]/u.test(name)) continue;
    const key = `${name}|${author ?? ""}|${isbn ?? ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    books.push({
      title: name,
      author: author ? unquoted(author).slice(0, 200) : null,
      isbn,
      shelf,
      rating,
    });
    if (books.length >= MAX_IMPORT_ROWS) break;
  }
  return books;
}

const SHELF_WORD: Record<ImportShelf, string> = {
  READ: "read",
  READING: "reading",
  WANT: "to read",
  REREADING: "rereading",
  ABANDONED: "abandoned",
};

const quoted = (value: string | number | null) =>
  `"${String(value ?? "").replaceAll('"', '""')}"`;

export function listToCsv(books: ListedBook[], shelf: ImportShelf) {
  return [
    "title;author;isbn;shelf;rating",
    ...books.map((b) =>
      [b.title, b.author, b.isbn, SHELF_WORD[b.shelf ?? shelf], b.rating]
        .map(quoted)
        .join(";"),
    ),
  ].join("\n");
}
