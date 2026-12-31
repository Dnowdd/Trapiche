import { cacheLife } from "next/cache";
import { cachedRanking } from "../api-cache";
import { unblocked } from "../blocks";
import { HOME_TAG, tagWith } from "../cache-tags";
import { db } from "../db";
import { bookSummarySelect, toCover } from "../books";
import { dayOf, fmtDay } from "../dates";
import { withoutHidden } from "../hidden-books";
import {
  drawBooks,
  drawLists,
  drawReviews,
  HOME_SHOWS,
  inOrder,
} from "../home-picks";
import { photoOf, photoSelect } from "../photos";
import { getFeaturedBooks } from "@/app/catalog";
import { publicListWhere } from "../privacy";
import { initialsOf } from "./book";

export const HOME_POPULAR = HOME_SHOWS.book;
const POPULAR_SAMPLE = 5000;
const POPULAR_MAX = 24;

async function popularBooks() {
  const top = await cachedRanking("popular", [], rankPopular);
  const rows = await db.book.findMany({
    where: { id: { in: top.map((t) => t.bookId) }, hiddenAt: null },
    select: bookSummarySelect,
  });
  const bookOf = new Map(rows.map((r) => [r.id, toCover(r)]));
  return top.flatMap(({ bookId, readers }) => {
    const book = bookOf.get(bookId);
    return book ? [{ book, readers }] : [];
  });
}

function rankPopular() {
  return db.$queryRaw<{ bookId: string; readers: number }[]>`
    WITH entries AS (
      SELECT "userId", "bookId", "statusChangedAt"
      FROM "UserBook"
      WHERE "status" IS NOT NULL
      ORDER BY "statusChangedAt" DESC
      LIMIT ${POPULAR_SAMPLE}
    ),
    recent AS (
      SELECT
        e.*,
        COALESCE(b."workId", b."id") AS "work",
        COALESCE(b."coverUrl", '') <> '' AS "hasCover"
      FROM entries e JOIN "Book" b ON b."id" = e."bookId"
    ),
    works AS (
      SELECT
        "work",
        count(DISTINCT "userId")::int AS "readers",
        max("statusChangedAt") AS "latest"
      FROM recent
      GROUP BY "work"
      ORDER BY "readers" DESC, "latest" DESC
      LIMIT ${POPULAR_MAX}
    )
    SELECT w."readers", (
      SELECT r."bookId" FROM recent r
      WHERE r."work" = w."work"
      GROUP BY r."bookId", r."hasCover"
      ORDER BY r."hasCover" DESC, count(*) DESC, max(r."statusChangedAt") DESC
      LIMIT 1
    ) AS "bookId"
    FROM works w
    ORDER BY w."readers" DESC, w."latest" DESC
  `;
}

export async function getHomePopular(limit = HOME_POPULAR) {
  const popular = (await popularBooks()).slice(0, limit);
  if (popular.length >= limit) return popular;

  const seen = new Set(popular.map((p) => p.book.title.toLowerCase()));
  const fill = (
    await withoutHidden(await getFeaturedBooks(), (b) => ({
      id: b.id,
      isbns: [],
    }))
  )
    .filter((b) => !seen.has(b.title.toLowerCase()))
    .slice(0, limit - popular.length)
    .map((book) => ({ book, readers: 0 }));
  return [...popular, ...fill];
}

export async function getHomeBooks(limit = HOME_POPULAR) {
  const picks = await drawBooks(limit);
  if (!picks) return { curated: false, items: await getHomePopular(limit) };
  const rows = await db.book.findMany({
    where: { id: { in: picks } },
    select: bookSummarySelect,
  });
  return {
    curated: true,
    items: inOrder(rows, picks).map((r) => ({ book: toCover(r), readers: 0 })),
  };
}

export async function getCachedHomeBooks() {
  "use cache";
  cacheLife("hours");
  tagWith([HOME_TAG]);
  return getHomeBooks();
}

export async function getHomeLists(
  limit = HOME_SHOWS.list,
  viewerId: string | null = null,
  photosFor = viewerId,
) {
  const where = {
    ...publicListWhere,
    items: { some: { book: { hiddenAt: null } } },
    owner: unblocked(viewerId),
  };
  const picks = await drawLists(where, limit);
  const lists = await db.list.findMany({
    where: picks ? { id: { in: picks } } : where,
    orderBy: [{ followers: { _count: "desc" } }, { updatedAt: "desc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      owner: { select: { name: true, handle: true, ...photoSelect } },
      _count: { select: { items: true, followers: true } },
      items: {
        orderBy: { createdAt: "asc" },
        take: 3,
        where: { book: { hiddenAt: null } },
        select: { book: { select: bookSummarySelect } },
      },
    },
  });
  return inOrder(lists, picks).map((l) => ({
    id: l.id,
    title: l.title,
    by: l.owner.name,
    byInitials: initialsOf(l.owner.name),
    byName: l.owner.name,
    byHandle: l.owner.handle,
    byImage: photoOf(l.owner, photosFor),
    count: l._count.items,
    followers: l._count.followers,
    books: l.items.map((i) => toCover(i.book)),
  }));
}

export async function getHomeReviews(
  limit = HOME_SHOWS.review,
  viewerId: string | null = null,
  photosFor = viewerId,
) {
  const where = {
    text: { not: null },
    hiddenAt: null,
    book: { hiddenAt: null },
    user: unblocked(viewerId),
  };
  const picks = await drawReviews(where, limit);
  const reviews = await db.review.findMany({
    where: picks ? { id: { in: picks } } : where,
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      rating: true,
      text: true,
      spoiler: true,
      createdAt: true,
      user: { select: { name: true, handle: true, ...photoSelect } },
      book: { select: bookSummarySelect },
    },
  });
  return inOrder(reviews, picks).map((r) => ({
    id: r.id,
    stars: r.rating,
    text: r.text!,
    spoiler: r.spoiler,
    date: fmtDay(dayOf(r.createdAt)),
    user: r.user.name,
    handle: r.user.handle,
    initials: initialsOf(r.user.name),
    image: photoOf(r.user, photosFor),
    book: toCover(r.book),
  }));
}
