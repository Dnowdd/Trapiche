import { after } from "next/server";
import { getFeaturedBooks } from "@/app/catalog";
import { createManualBook, updateManualBook } from "../actions/books";
import { ApiError } from "../api/http";
import { searchCities } from "../cities";
import { loadBook, volumeToRow } from "../books";
import { sharpCover } from "../cover-url";
import { spanDays } from "../dates";
import { db } from "../db";
import { withoutHiddenVolumes } from "../hidden-books";
import { parseIsbn } from "../isbn";
import { searchOpenLibrary } from "../open-library";
import { publicListWhere } from "../privacy";
import { byAuthor, relatedBooks } from "../queries/book";
import { searchCatalog, withTeamFixes } from "../queries/curated";
import { getHomeBooks } from "../queries/home";
import {
  canEditManualBook,
  manualBookIdByIsbn,
  searchManualBooks,
} from "../queries/manual-books";
import { getAuthorPage, getPublisherPage } from "../queries/people";
import { getRecommendations } from "../queries/recommendations";
import { getBookSeries, getSeriesPage } from "../queries/series";
import { recordSearchMiss } from "../search-misses";
import type { GoogleBooksVolume } from "../types/book";
import { editionIds } from "../works";
import { limitCatalog, type CallContext, type Method } from "./context";
import type { Entities } from "./entities";

async function requireBook(id: string) {
  const book = await loadBook(id);
  if (!book)
    throw new ApiError(404, "not_found", "Não encontramos esse livro.");
  return book;
}

const get: Method = async ({ userId, params, out }) => {
  const book = await loadBook(params.id("bookId"));
  if (!book) return null;
  return {
    id: out.row(book, { complete: true }),
    editable: await canEditManualBook(book.id, userId),
  };
};

const popular: Method = async ({ params, out }) => {
  const { items } = await getHomeBooks(params.limit(8, 24));
  return items.map(({ book, readers }) => ({ id: out.cover(book), readers }));
};

const featured: Method = async ({ params, out }) =>
  (await getFeaturedBooks(params.limit(24, 80))).map((b) => out.fixed(b));

function addVolume(v: GoogleBooksVolume, out: Entities) {
  const row = volumeToRow(v);
  return out.row({
    ...row,
    coverUrl: row.coverUrl && sharpCover(row.coverUrl, 2),
  });
}

const inPortuguese = (v: GoogleBooksVolume) =>
  Boolean(v.volumeInfo.language?.startsWith("pt"));

const search: Method = async ({ userId, params, out }) => {
  const query = params.requiredText("query").trim().slice(0, 200);
  if (query.length < 2)
    return {
      ids: [],
      readers: [],
      authors: [],
      editions: {},
      google: false,
      degraded: false,
      corrected: null,
    };
  await limitCatalog(userId);
  const [{ works, authors, google, degraded, corrected }, manual] =
    await Promise.all([
      searchCatalog(query, params.limit(20, 40)),
      searchManualBooks(query, 6).catch(() => []),
    ]);
  const inLanguage = (v: GoogleBooksVolume) =>
    !params.flag("onlyPortuguese") || inPortuguese(v);
  const kept = works.filter((w) => inLanguage(w.main));
  const mains = await withTeamFixes(kept.map((w) => w.main));
  const extras = google.filter(inLanguage);
  return {
    ids: [...mains, ...extras].map((v) => addVolume(v, out)),
    readers: manual.map((b) => out.book(b.id)),
    authors: authors.map((a) => ({ name: a.name, works: a.works ?? 0 })),
    editions: Object.fromEntries(
      kept.map(({ main, editions }) => [
        main.id,
        Math.max(editions.length, main.volumeInfo.workEditions ?? 1),
      ]),
    ),
    google: extras.length > 0,
    degraded,
    corrected: corrected ?? null,
  };
};

const CATEGORY_SUBJECTS = {
  brazilian: '"brazilian fiction" OR "brazilian literature"',
  romance: '"love stories" OR "romance fiction"',
  fantasy: 'fantasy OR "fantasy fiction"',
  "science-fiction": '"science fiction"',
  mystery: '"detective and mystery stories" OR "mystery fiction"',
  horror: 'horror OR "horror tales"',
  young: '"juvenile fiction"',
  philosophy: "philosophy",
};
type Category = keyof typeof CATEGORY_SUBJECTS;
const CATEGORIES = Object.keys(CATEGORY_SUBJECTS) as Category[];

const byCategory: Method = async ({ userId, params, out }) => {
  const category = params.requiredOneOf("category", CATEGORIES);
  await limitCatalog(userId);
  const found = await searchOpenLibrary(
    `subject:(${CATEGORY_SUBJECTS[category]}) language:por`,
    60,
    "readinglog",
  );
  const books = await withTeamFixes(
    await withoutHiddenVolumes(found.filter(inPortuguese)),
  );
  return books.map((v) => addVolume(v, out));
};

const byIsbn: Method = async ({ userId, params, out }) => {
  const isbn = parseIsbn(params.id("isbn"));
  if (!isbn) return null;
  await limitCatalog(userId);
  const { works, google, degraded } = await searchCatalog(isbn, 3);
  const id =
    works[0]?.main.id ??
    google[0]?.id ??
    (await manualBookIdByIsbn(isbn).catch(() => null));
  if (!id && degraded)
    throw new ApiError(
      503,
      "catalog_unavailable",
      "A busca está fora do ar. Tente de novo em alguns minutos.",
    );
  if (!id) {
    after(() => recordSearchMiss(isbn, userId));
    return null;
  }
  const book = await loadBook(id);
  return book && out.row(book, { complete: true });
};

type PersonPage = Awaited<
  ReturnType<typeof getAuthorPage | typeof getPublisherPage>
>;

const personBooks = (page: PersonPage, out: Entities) =>
  page
    ? [...page.works, ...page.googleWorks].map((w) => out.cover(w.cover))
    : [];

const editions: Method = async ({ params, out }) => {
  const workId = params.id("workId");
  const rows = await db.book.findMany({
    where: { OR: [{ workId }, { id: workId }], hiddenAt: null },
    select: { id: true },
    take: 60,
  });
  return rows.map((b) => out.book(b.id));
};

const moreByAuthor: Method = async ({ userId, params, out }) => {
  await limitCatalog(userId);
  const book = await requireBook(params.id("bookId"));
  const { block } = await byAuthor(book, book.authors[0] ?? null);
  return block?.items.map((i) => out.cover(i.cover)) ?? [];
};

const related: Method = async ({ userId, params, out }) => {
  await limitCatalog(userId);
  const book = await requireBook(params.id("bookId"));
  const { books } = await relatedBooks(
    book.id,
    book.categories,
    book.authors[0] ?? null,
  );
  return books.map((b) => out.cover(b));
};

const stats: Method = async ({ params }) => {
  const bookId = { in: await editionIds(params.id("bookId")) };
  const [ratings, finished, inPublicLists, readers] = await Promise.all([
    db.review.groupBy({
      by: ["rating"],
      where: { bookId, hiddenAt: null },
      _count: { rating: true },
    }),
    db.reading.findMany({
      where: {
        bookId,
        status: "FINISHED",
        startedAt: { not: null },
        endedAt: { not: null },
        startPrecision: "DAY",
        endPrecision: "DAY",
      },
      select: {
        startedAt: true,
        startPrecision: true,
        endedAt: true,
        endPrecision: true,
      },
    }),
    db.list.count({
      where: { ...publicListWhere, items: { some: { bookId } } },
    }),
    db.userBook.findMany({
      where: { bookId, status: { not: null } },
      distinct: ["userId"],
      select: { userId: true },
    }),
  ]);
  const distribution = [0, 0, 0, 0, 0];
  let sum = 0;
  let count = 0;
  for (const g of ratings) {
    distribution[5 - Math.max(1, Math.floor(g.rating))] += g._count.rating;
    sum += g.rating * g._count.rating;
    count += g._count.rating;
  }
  const days = finished.reduce((total, r) => total + (spanDays(r) ?? 0), 0);
  return {
    average: count ? sum / count : 0,
    count,
    distribution,
    readers: readers.length,
    averageDays: finished.length ? Math.round(days / finished.length) : null,
    inPublicLists,
  };
};

const manualInput = ({ params }: CallContext) => ({
  title: params.requiredText("title"),
  subtitle: params.text("subtitle"),
  authors: params.requiredText("authors"),
  publisher: params.text("publisher"),
  publishedDate: params.text("publishedDate"),
  pageCount: params.text("pageCount"),
  language: params.text("language"),
  isbn: params.text("isbn"),
});

const createManual: Method = async (ctx) => {
  const created = await ctx.act(() => createManualBook(manualInput(ctx)));
  const book = await requireBook(created!.id);
  return {
    id: ctx.out.row(book, { complete: true }),
    existing: created!.existing,
    editable: await canEditManualBook(book.id, ctx.userId),
  };
};

const updateManual: Method = async (ctx) => {
  const id = ctx.params.id("bookId");
  await ctx.act(() => updateManualBook(id, manualInput(ctx)));
  ctx.out.row(await requireBook(id), { complete: true });
};

type SeriesShape = NonNullable<Awaited<ReturnType<typeof getSeriesPage>>>;

const shapeSeries = (series: SeriesShape, out: Entities) => ({
  slug: series.slug,
  name: series.name,
  description: series.description,
  author: series.items[0]?.book.author ?? "",
  works: series.items.map((i) => ({
    position: i.position,
    title: i.book.title,
    bookId: out.cover(i.book),
  })),
});

export const catalogMethods = {
  "cities.search": async ({ params }) => ({
    cities: await searchCities(params.text("q") ?? ""),
  }),
  "books.get": get,
  "books.popular": popular,
  "books.featured": featured,
  "books.search": search,
  "books.byCategory": byCategory,
  "books.byIsbn": byIsbn,
  "books.byAuthor": async ({ userId, params, out }) => {
    await limitCatalog(userId);
    return personBooks(await getAuthorPage(params.id("name")), out);
  },
  "books.byPublisher": async ({ userId, params, out }) => {
    await limitCatalog(userId);
    return personBooks(await getPublisherPage(params.id("name")), out);
  },
  "books.editions": editions,
  "books.moreByAuthor": moreByAuthor,
  "books.related": related,
  "books.stats": stats,
  "books.createManual": createManual,
  "books.updateManual": updateManual,
  "books.recommended": async ({ userId, params, out }) =>
    (await getRecommendations(userId, params.limit(8, 24))).map(({ book }) =>
      out.cover(book),
    ),
  "books.seriesOf": async ({ userId, params, out }) => {
    const series = await getBookSeries(params.id("bookId"), userId);
    return series && !series.empty ? shapeSeries(series, out) : null;
  },
  "books.series": async ({ userId, params, out }) => {
    const series = await getSeriesPage(params.id("slug"), userId);
    return series && shapeSeries(series, out);
  },
} satisfies Record<string, Method>;
