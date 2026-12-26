import { ActionError } from "./action-error";
import { parsePartialISO, today } from "./dates";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const MANUAL_ID = /^TR[0-9A-Z]{14}$/;

export const MANUAL_DAILY_LIMIT = 15;
const FIRST_PRINTED_YEAR = 1400;

export function isManualId(id: string) {
  return MANUAL_ID.test(id);
}

export function newManualId() {
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return `TR${[...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("")}`;
}

export interface BookFieldsInput {
  title?: unknown;
  subtitle?: unknown;
  authors?: unknown;
  publisher?: unknown;
  publishedDate?: unknown;
  pageCount?: unknown;
  language?: unknown;
  isbn?: unknown;
}

function fail(message: string): never {
  throw new ActionError(message);
}

export function textField(v: unknown, max: number, label: string) {
  const s = String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length > max) fail(`${label}: no máximo ${max} caracteres.`);
  return s || null;
}

function isbn13Valid(d: string) {
  if (!/^97[89]\d{10}$/.test(d)) return false;
  const sum = [...d.slice(0, 12)].reduce(
    (a, c, i) => a + Number(c) * (i % 2 ? 3 : 1),
    0,
  );
  return (10 - (sum % 10)) % 10 === Number(d[12]);
}

function isbn10Valid(d: string) {
  if (!/^\d{9}[\dX]$/.test(d)) return false;
  const sum = [...d].reduce(
    (a, c, i) => a + (c === "X" ? 10 : Number(c)) * (10 - i),
    0,
  );
  return sum % 11 === 0;
}

function isbn10To13(d: string) {
  const core = `978${d.slice(0, 9)}`;
  const sum = [...core].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return `${core}${(10 - (sum % 10)) % 10}`;
}

function isbn13To10(d: string) {
  if (!d.startsWith("978")) return null;
  const core = d.slice(3, 12);
  const sum = [...core].reduce((a, c, i) => a + Number(c) * (10 - i), 0);
  const check = (11 - (sum % 11)) % 11;
  return `${core}${check === 10 ? "X" : check}`;
}

export function isbnForms(value: string) {
  const clean = value.replace(/[\s-]/g, "").toUpperCase();
  if (/^\d{9}[\dX]$/.test(clean)) return [clean, isbn10To13(clean)];
  if (!/^\d{13}$/.test(clean)) return [];
  const short = isbn13To10(clean);
  return short ? [clean, short] : [clean];
}

export function parseIsbn(value: unknown) {
  const clean = String(value ?? "")
    .replace(/[^0-9X]/gi, "")
    .toUpperCase();
  if (!clean) return { isbn13: null, isbn10: null };
  if (clean.length === 13 && isbn13Valid(clean))
    return { isbn13: clean, isbn10: null };
  if (clean.length === 10 && isbn10Valid(clean))
    return { isbn13: isbn10To13(clean), isbn10: clean };
  return fail("ISBN inválido. Confira os números na contracapa do livro.");
}

export function parseBookFields(input: BookFieldsInput) {
  const title = textField(input.title, 300, "Título");
  if (!title) fail("Informe o título.");
  const authors = String(input.authors ?? "")
    .split(",")
    .map((a) => a.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 10);
  if (!authors.length) fail("Informe pelo menos um autor.");
  if (authors.some((a) => a.length > 200)) fail("Nome de autor longo demais.");
  const publishedDate = textField(input.publishedDate, 10, "Ano");
  if (publishedDate) {
    const parsed = parsePartialISO(publishedDate);
    if (!parsed) fail("Use o ano (2024) ou uma data válida (2024-05-10).");
    const year = parsed.date.getUTCFullYear();
    const limit = today().getUTCFullYear() + 1;
    if (year < FIRST_PRINTED_YEAR || year > limit)
      fail(`O ano precisa estar entre ${FIRST_PRINTED_YEAR} e ${limit}.`);
  }
  let pageCount: number | null = null;
  const rawPages = String(input.pageCount ?? "").trim();
  if (rawPages) {
    pageCount = Number(rawPages);
    if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 20000)
      fail("Informe um número de páginas válido.");
  }
  const language = textField(input.language, 10, "Idioma");
  if (language && !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(language))
    fail("Use o código do idioma, como pt, en ou es.");
  return {
    title,
    subtitle: textField(input.subtitle, 300, "Subtítulo"),
    authors,
    publisher: textField(input.publisher, 200, "Editora"),
    publishedDate,
    pageCount,
    language,
  };
}
