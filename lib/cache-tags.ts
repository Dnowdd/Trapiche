import { revalidateTag } from "next/cache";
import { db } from "./db";

export const bookTag = (id: string) => `book:${id}`;
export const workTag = (id: string) => `work:${id}`;
export const quoteTag = (id: string) => `quote:${id}`;
export const seriesTag = (slug: string) => `series:${slug}`;

function expire(tags: string[]) {
  for (const tag of new Set(tags)) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {}
  }
}

export async function expireBooks(bookIds: (string | null | undefined)[]) {
  const ids = [...new Set(bookIds.filter((x): x is string => Boolean(x)))];
  if (!ids.length) return;
  const books = await db.book
    .findMany({
      where: { id: { in: ids } },
      select: { id: true, workId: true },
    })
    .catch(() => []);
  const works = new Map(books.map((b) => [b.id, b.workId]));
  expire(ids.flatMap((id) => [bookTag(id), workTag(works.get(id) ?? id)]));
}

export async function expireQuote(quoteId: string, bookId: string | null) {
  expire([quoteTag(quoteId)]);
  await expireBooks([bookId]);
}

export function expireSeries(slugs: (string | null | undefined)[]) {
  expire(slugs.filter((x): x is string => Boolean(x)).map(seriesTag));
}

export async function expireSeriesOfWork(workId: string) {
  const series = await db.series
    .findMany({
      where: { works: { some: { workId } } },
      select: {
        slug: true,
        works: {
          select: { work: { select: { books: { select: { id: true } } } } },
        },
      },
    })
    .catch(() => []);
  expireSeries(series.map((s) => s.slug));
  await expireBooks(
    series.flatMap((s) =>
      s.works.flatMap((w) => w.work.books.map((b) => b.id)),
    ),
  );
}

export async function expireListBooks(listId: string) {
  const items = await db.listItem
    .findMany({ where: { listId }, select: { bookId: true } })
    .catch(() => []);
  await expireBooks(items.map((i) => i.bookId));
}
