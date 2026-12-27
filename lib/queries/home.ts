import { cacheLife } from "next/cache";
import { db } from "../db";
import { bookSummarySelect, toCover } from "../books";
import { dayOf, fmtDay } from "../dates";
import { getFeaturedBooks } from "@/app/catalog";
import { publicListWhere } from "../privacy";
import { initialsOf } from "./book";

export const HOME_POPULAR = 8;
const POPULAR_SAMPLE = 5000;
const POPULAR_MAX = 24;

const POPULAR_MEMO_MS = 10 * 60_000;

let popularMemo: {
  until: number;
  books: ReturnType<typeof queryPopular>;
} | null = null;

async function popularBooks() {
  "use cache";
  cacheLife("hours");
  if (!popularMemo || popularMemo.until < Date.now()) {
    const books = queryPopular();
    popularMemo = { until: Date.now() + POPULAR_MEMO_MS, books };
    books.catch(() => (popularMemo = null));
  }
  return popularMemo.books;
}

async function queryPopular() {
  const top = await db.$queryRaw<{ bookId: string; readers: number }[]>`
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
  const rows = await db.book.findMany({
    where: { id: { in: top.map((t) => t.bookId) } },
    select: bookSummarySelect,
  });
  const bookOf = new Map(rows.map((r) => [r.id, toCover(r)]));
  return top.map((t) => ({
    book: bookOf.get(t.bookId)!,
    readers: t.readers,
  }));
}

export async function getHomePopular(limit = HOME_POPULAR) {
  const popular = (await popularBooks()).slice(0, limit);
  if (popular.length >= limit) return popular;

  const seen = new Set(popular.map((p) => p.book.title.toLowerCase()));
  const fill = (await getFeaturedBooks())
    .filter((b) => !seen.has(b.title.toLowerCase()))
    .slice(0, limit - popular.length)
    .map((book) => ({ book, readers: 0 }));
  return [...popular, ...fill];
}

export async function getHomeLists(limit = 3) {
  const lists = await db.list.findMany({
    where: { ...publicListWhere, items: { some: {} } },
    orderBy: [{ followers: { _count: "desc" } }, { updatedAt: "desc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      owner: { select: { name: true, handle: true, image: true } },
      _count: { select: { items: true, followers: true } },
      items: {
        orderBy: { createdAt: "asc" },
        take: 3,
        select: { book: { select: bookSummarySelect } },
      },
    },
  });
  return lists.map((l) => ({
    id: l.id,
    title: l.title,
    by: l.owner.name,
    byInitials: initialsOf(l.owner.name),
    byName: l.owner.name,
    byHandle: l.owner.handle,
    byImage: l.owner.image,
    count: l._count.items,
    followers: l._count.followers,
    books: l.items.map((i) => toCover(i.book)),
  }));
}

export async function getHomeReviews(limit = 6) {
  const reviews = await db.review.findMany({
    where: { text: { not: null }, hiddenAt: null },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      rating: true,
      text: true,
      spoiler: true,
      createdAt: true,
      user: { select: { name: true, handle: true, image: true } },
      book: { select: bookSummarySelect },
    },
  });
  return reviews.map((r) => ({
    id: r.id,
    stars: r.rating,
    text: r.text!,
    spoiler: r.spoiler,
    date: fmtDay(dayOf(r.createdAt)),
    user: r.user.name,
    handle: r.user.handle,
    initials: initialsOf(r.user.name),
    image: r.user.image,
    book: toCover(r.book),
  }));
}
