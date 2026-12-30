import { db } from "../db";

export const PLACEHOLDER = "__placeholder__";
const LISTED_BOOKS = 100;
const LISTED_SERIES = 50;
const LISTED_QUOTES = 50;

const orPlaceholder = (ids: string[]) =>
  ids.length ? ids.map((id) => ({ id })) : [{ id: PLACEHOLDER }];

export async function listedBooks() {
  const books = await db.book.findMany({
    where: {
      hiddenAt: null,
      AND: [
        { OR: [{ id: { startsWith: "OL" } }, { curatedAt: { not: null } }] },
        { OR: [{ addedById: null }, { curatedAt: { not: null } }] },
        {
          OR: [
            { shelf: { some: {} } },
            { reviews: { some: { hiddenAt: null } } },
          ],
        },
      ],
    },
    orderBy: [{ shelf: { _count: "desc" } }, { id: "asc" }],
    take: LISTED_BOOKS,
    select: { id: true },
  });
  return orPlaceholder(books.map((b) => b.id));
}

export async function listedSeries() {
  const series = await db.series.findMany({
    where: { works: { some: {} } },
    orderBy: [{ works: { _count: "desc" } }, { slug: "asc" }],
    take: LISTED_SERIES,
    select: { slug: true },
  });
  return orPlaceholder(series.map((s) => s.slug)).map(({ id }) => ({
    slug: id,
  }));
}

export async function listedQuotes() {
  const quotes = await db.quote.findMany({
    where: { private: false, hiddenAt: null, book: { hiddenAt: null } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: LISTED_QUOTES,
    select: { id: true },
  });
  return orPlaceholder(quotes.map((q) => q.id));
}
