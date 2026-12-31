#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { THEMES } from "../lib/themes.ts";
import { parseIsbn } from "../lib/isbn.ts";
import list from "./data/book-list.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "lib/data/books.json");
const API = "https://api2.isbndb.com";
const BATCH = 100;
const COVERS_AT_ONCE = 8;
const NARROWEST_COVER = 200;
const FEWEST_PAGES = 5;

const PALETTES = [
  { bg: "#2A2920", fg: "#FFF8D5" },
  { bg: "#5B3A1E", fg: "#F8E99D" },
  { bg: "#1E3A3A", fg: "#FFE767" },
  { bg: "#7A2F1F", fg: "#FFE767" },
  { bg: "#0F2A4A", fg: "#FFF8D5" },
  { bg: "#FFE767", fg: "#343600" },
  { bg: "#F8E99D", fg: "#433E12" },
  { bg: "#2E2A1E", fg: "#FFE767" },
  { bg: "#4F4030", fg: "#FFF8D5" },
  { bg: "#8A4B22", fg: "#FFF8D5" },
  { bg: "#1F4030", fg: "#F8E99D" },
  { bg: "#3A1F40", fg: "#FFE767" },
  { bg: "#FFF8D5", fg: "#433E12" },
  { bg: "#552020", fg: "#FFE767" },
];
const GLYPHS = ["♁", "✶", "★", "≈", "✦", "○", "▲", "◇", "✿", "▼", "◐", "❀"];

function readKey() {
  const file = path.join(ROOT, ".env");
  const line = existsSync(file)
    ? readFileSync(file, "utf8").match(/^ISBN_DB_API_KEY\s*=\s*"?([^"\s]+)/m)
    : null;
  const key = process.env.ISBN_DB_API_KEY || line?.[1];
  if (!key) throw new Error("ISBN_DB_API_KEY não encontrada (.env)");
  return key;
}

const key = readKey();

async function isbndb(route, init = {}) {
  const res = await fetch(`${API}${route}`, {
    ...init,
    headers: { Authorization: key, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 404) return {};
  if (!res.ok) throw new Error(`ISBNdb ${res.status} em ${route}`);
  return res.json();
}

const slugify = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

function pick(options, text) {
  let hash = 0;
  for (const c of text) hash = (Math.imul(31, hash) + c.charCodeAt(0)) | 0;
  return options[Math.abs(hash) % options.length];
}

async function coverProblem(url) {
  if (!url) return "sem capa";
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok || res.headers.get("x-image-not-found") === "true")
    return "capa é a imagem de 'sem foto'";
  const image = Buffer.from(await res.arrayBuffer());
  const { width = 0 } = await sharp(image).metadata();
  return width < NARROWEST_COVER ? `capa com só ${width}px` : null;
}

function parse(line) {
  const [isbn, title, author, themes = ""] = line
    .split("|")
    .map((part) => part.trim());
  const entry = { isbn, title, author, themes: themes.split(/\s+/) };
  const unknown = entry.themes.filter((t) => !THEMES.includes(t));
  if (!parseIsbn(isbn ?? "") || !title || !author || unknown.length)
    throw new Error(`Linha inválida: "${line}" ${unknown.join(", ")}`);
  return entry;
}

async function mapAtOnce(items, atOnce, work) {
  const queue = items.entries();
  const results = [];
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      for (const [i, item] of queue) results[i] = await work(item);
    }),
  );
  return results;
}

async function showCandidates(text) {
  const { books = [] } = await isbndb(
    `/books/${encodeURIComponent(text)}?pageSize=40`,
  );
  const checked = await mapAtOnce(books, COVERS_AT_ONCE, async (b) => ({
    ...b,
    problem: await coverProblem(b.image).catch((err) => err.message),
  }));
  for (const b of checked)
    console.log(
      `${b.isbn13} | ${b.title} | ${b.authors?.[0] ?? "?"}\n` +
        `    ${b.publisher ?? "sem editora"}, ${b.date_published ?? "sem data"}, ${b.binding ?? "?"}: ${b.problem ?? b.image}`,
    );
}

async function build() {
  const entries = list.map(parse);
  const repeated = entries.filter(
    (e, i) => entries.findIndex((o) => o.isbn === e.isbn) !== i,
  );
  if (repeated.length)
    throw new Error(`ISBN repetido: ${repeated.map((e) => e.title)}`);

  const found = new Map();
  for (let i = 0; i < entries.length; i += BATCH) {
    const isbns = entries.slice(i, i + BATCH).map((e) => e.isbn);
    const { data = [] } = await isbndb("/books", {
      method: "POST",
      body: JSON.stringify({ isbns }),
    });
    for (const record of data) found.set(record.isbn13, record);
  }

  const problems = [];
  const books = await mapAtOnce(entries, COVERS_AT_ONCE, async (entry) => {
    const record = found.get(entry.isbn);
    const problem = record
      ? await coverProblem(record.image).catch((err) => err.message)
      : "ISBN não está no ISBNdb";
    if (problem) {
      problems.push(`${entry.isbn} ${entry.title}: ${problem}`);
      return null;
    }
    return {
      id: `IDB${entry.isbn}`,
      isbn: entry.isbn,
      slug: slugify(`${entry.title}-${entry.author}`),
      title: entry.title,
      author: entry.author,
      themes: entry.themes,
      pages: record.pages >= FEWEST_PAGES ? record.pages : 0,
      coverUrl: record.image,
      glyph: pick(GLYPHS, entry.isbn),
      palette: pick(PALETTES, entry.isbn),
    };
  });

  if (problems.length) {
    console.error(problems.join("\n"));
    throw new Error(
      `${problems.length} livros com problema. Nada foi gravado; troque o ISBN com --candidates.`,
    );
  }
  writeFileSync(
    OUT,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), books }, null, 2)}\n`,
  );
  console.log(`${books.length} livros em ${path.relative(ROOT, OUT)}`);
}

const candidates = process.argv
  .find((a) => a.startsWith("--candidates="))
  ?.slice("--candidates=".length);
await (candidates ? showCandidates(candidates) : build());
