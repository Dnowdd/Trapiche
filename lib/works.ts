import { cache } from "react";
import { db } from "./db";
import {
  authorSurname,
  cleanAuthor,
  isKnownSubtitle,
  legacyWorkKeys,
  sameTitle,
  splitSubtitle,
  titleTokens,
  workKey,
} from "./editions";
import { PLACEHOLDER_AUTHOR } from "./open-library";

async function storedWork(title: string, author: string, key: string) {
  const { same, withoutVolume } = legacyWorkKeys(title, author);
  if (!same.length && !withoutVolume.length) return null;
  const works = await db.work.findMany({
    where: { key: { in: [key, ...same, ...withoutVolume] } },
    select: {
      id: true,
      key: true,
      title: true,
      books: { select: { title: true } },
    },
  });
  const onlyThisVolume = (w: (typeof works)[number]) =>
    withoutVolume.includes(w.key) &&
    [w, ...w.books].every((b) => workKey(b.title, author) === key);
  return (
    works.find((w) => w.key === key) ??
    works.find((w) => same.includes(w.key)) ??
    works.find(onlyThisVolume) ??
    null
  );
}

interface LinkableBook {
  id: string;
  title: string;
  subtitle?: string | null;
  authors: string[];
  isbn13?: string | null;
  workId?: string | null;
}

const linkedBook = {
  title: true,
  authors: true,
  work: { select: { id: true, key: true } },
} as const;

async function workOfSameIsbn(book: LinkableBook, author: string) {
  if (!book.isbn13) return null;
  const twins = await db.book.findMany({
    where: { isbn13: book.isbn13, id: { not: book.id }, workId: { not: null } },
    select: linkedBook,
  });
  const numbers = (title: string) =>
    [...titleTokens(title)].filter((t) => /^\d+$/.test(t)).join();
  return (
    twins.find(
      (t) =>
        authorSurname(t.authors[0]) === authorSurname(author) &&
        sameTitle(t.title, book.title) &&
        numbers(t.title) === numbers(book.title),
    )?.work ?? null
  );
}

async function workBySubtitle(book: LinkableBook, author: string) {
  const split = splitSubtitle(book.title);
  if (split) {
    const work = await db.work.findUnique({
      where: { key: workKey(split.main, author) },
      select: { id: true, books: { select: { subtitle: true } } },
    });
    const recorded = work?.books.map((b) => b.subtitle) ?? [];
    return isKnownSubtitle(split.subtitle, recorded) ? work : null;
  }
  if (book.subtitle)
    return db.work.findUnique({
      where: { key: workKey(`${book.title}: ${book.subtitle}`, author) },
      select: { id: true },
    });
  const named = await db.book.findMany({
    where: {
      title: { equals: book.title, mode: "insensitive" },
      subtitle: { not: null },
      id: { not: book.id },
      workId: { not: null },
    },
    select: { ...linkedBook, subtitle: true },
  });
  return (
    named.find(
      (b) => b.work?.key === workKey(`${b.title}: ${b.subtitle}`, author),
    )?.work ?? null
  );
}

function identify(book: LinkableBook) {
  const name = book.authors.find(
    (a) => a.trim() && !PLACEHOLDER_AUTHOR.test(a),
  );
  if (!name) return null;
  const author = cleanAuthor(name);
  const key = workKey(book.title, author);
  return key.split("|")[0] ? { author, key } : null;
}

async function relatedWork(book: LinkableBook, author: string, key: string) {
  return (
    (await storedWork(book.title, author, key)) ??
    (await workOfSameIsbn(book, author)) ??
    (await workBySubtitle(book, author))
  );
}

export async function linkWork(book: LinkableBook) {
  if (book.workId) return book.workId;
  const identity = identify(book);
  if (!identity) return null;
  const { author, key } = identity;
  const work =
    (await relatedWork(book, author, key)) ??
    (await db.work.upsert({
      where: { key },
      create: { key, title: book.title, author },
      update: {},
    }));
  await db.book
    .update({ where: { id: book.id }, data: { workId: work.id } })
    .catch(() => null);
  return work.id;
}

export const editionIds = cache(async (bookId: string) => {
  const book = await db.book.findUnique({
    where: { id: bookId },
    select: { workId: true },
  });
  if (!book?.workId) return [bookId];
  const siblings = await db.book.findMany({
    where: { workId: book.workId },
    select: { id: true },
  });
  const ids = siblings.map((b) => b.id);
  return ids.includes(bookId) ? ids : [bookId, ...ids];
});

export async function editionIdsOf(book: LinkableBook) {
  const ids = await editionIds(book.id);
  if (book.workId || ids.length > 1) return ids;
  const identity = identify(book);
  if (!identity) return ids;
  const { author, key } = identity;
  const work =
    (await relatedWork(book, author, key)) ??
    (await db.work.findUnique({ where: { key }, select: { id: true } }));
  if (!work) return ids;
  const siblings = await db.book.findMany({
    where: { workId: work.id, id: { not: book.id } },
    select: { id: true },
  });
  return [...ids, ...siblings.map((b) => b.id)];
}
