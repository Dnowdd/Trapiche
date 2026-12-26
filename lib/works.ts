import { cache } from "react";
import { db } from "./db";
import { cleanAuthor, legacyWorkKeys, workKey } from "./editions";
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

export async function linkWork(book: {
  id: string;
  title: string;
  authors: string[];
  workId?: string | null;
}) {
  if (book.workId) return book.workId;
  const name = book.authors.find(
    (a) => a.trim() && !PLACEHOLDER_AUTHOR.test(a),
  );
  if (!name) return null;
  const author = cleanAuthor(name);
  const key = workKey(book.title, author);
  if (!key.split("|")[0]) return null;
  const work =
    (await storedWork(book.title, author, key)) ??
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
