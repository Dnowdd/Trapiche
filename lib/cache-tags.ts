import { cacheTag, revalidateTag } from "next/cache";
import { db } from "./db";

export const bookTag = (id: string) => `book:${id}`;
export const workTag = (id: string) => `work:${id}`;
export const quoteTag = (id: string) => `quote:${id}`;
export const reviewTag = (id: string) => `review:${id}`;
export const listTag = (id: string) => `list:${id}`;
export const seriesTag = (slug: string) => `series:${slug}`;
export const readerTag = (handle: string) => `reader:${handle}`;

export const HOME_TAG = "home";
/** On cached pages that list books found outside the database. */
export const CATALOG_TAG = "catalog";

export function tagWith(tags: string[]) {
  if (tags.length) cacheTag(...new Set(tags));
}

type Expiry = "refresh" | "purge";

// "refresh" keeps a listed page prerendered; "purge" makes it dynamic until the next deploy, so it is only for content that must vanish at once.
function expire(tags: string[], how: Expiry = "refresh") {
  for (const tag of new Set(tags)) {
    try {
      revalidateTag(tag, how === "purge" ? { expire: 0 } : "max");
    } catch {}
  }
}

export const expireReader = (handle: string) =>
  expire([readerTag(handle)], "purge");

export const expireReview = (id: string) => expire([reviewTag(id)], "purge");

export const expireHome = () => expire([HOME_TAG]);

export const expireList = (id: string, how?: Expiry) =>
  expire([listTag(id)], how);

export async function expireBooks(
  bookIds: (string | null | undefined)[],
  how?: Expiry,
) {
  const ids = [...new Set(bookIds.filter((x): x is string => Boolean(x)))];
  if (!ids.length) return;
  const books = await db.book
    .findMany({
      where: { id: { in: ids } },
      select: { id: true, workId: true },
    })
    .catch(() => []);
  const works = new Map(books.map((b) => [b.id, b.workId]));
  expire(
    ids.flatMap((id) => [bookTag(id), workTag(works.get(id) ?? id)]),
    how,
  );
}

/** A book hidden or restored: it must leave, or return to, every page at once. */
export async function expireHiddenBook(bookId: string) {
  const book = await db.book.findUnique({
    where: { id: bookId },
    select: {
      workId: true,
      quotes: { select: { id: true } },
      reviews: { select: { id: true } },
      listItems: { select: { listId: true } },
    },
  });
  expire(
    [
      HOME_TAG,
      CATALOG_TAG,
      bookTag(bookId),
      workTag(book?.workId ?? bookId),
      ...(book?.quotes ?? []).map((q) => quoteTag(q.id)),
      ...(book?.reviews ?? []).map((r) => reviewTag(r.id)),
      ...(book?.listItems ?? []).map((i) => listTag(i.listId)),
    ],
    "purge",
  );
  if (book?.workId) await expireSeriesOfWork(book.workId);
}

export async function expireQuote(quoteId: string, bookId: string | null) {
  expire([quoteTag(quoteId)], "purge");
  await expireBooks([bookId], "purge");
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

export async function expireListBooks(listId: string, how?: Expiry) {
  const items = await db.listItem
    .findMany({ where: { listId }, select: { bookId: true } })
    .catch(() => []);
  await expireBooks(
    items.map((i) => i.bookId),
    how,
  );
}
