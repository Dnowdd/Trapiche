import { getCatalog } from "@/app/catalog";
import { cachedRanking } from "../api-cache";
import { db } from "../db";
import { bookSummarySelect, cleanAuthors, toCover } from "../books";
import { todayISO } from "../dates";
import { cleanAuthor, workKey } from "../editions";
import type { Prisma } from "../generated/prisma/client";
import { suggestFromCatalog, type Liked } from "../taste";
import type { Book as CoverBook } from "../types/book";
import { getHomePopular } from "./home";

const MAX_SEEDS = 200;
const MAX_PEERS = 300;
const MAX_AUTHORS = 12;
const MAX_LIKED = 60;
const MAX_PER_AUTHOR = 2;

export interface Recommendation {
  book: CoverBook;
  reason: string;
}

export const keyOf = (title: string, authors: string[]) =>
  workKey(title, cleanAuthors(authors)[0]);

export async function dropOwned<T extends CoverBook>(
  userId: string,
  books: T[],
  shelf: Prisma.UserBookWhereInput = {},
) {
  if (!books.length) return books;
  const ids = books.flatMap((b) => (b.googleId ? [b.id, b.googleId] : [b.id]));
  const keys = new Map(books.map((b) => [b.id, keyOf(b.title, [b.author])]));
  const known = await db.book.findMany({
    where: { id: { in: ids }, workId: { not: null } },
    select: { id: true, workId: true },
  });
  const workOfId = new Map(known.map((b) => [b.id, b.workId!]));
  const owned = await db.userBook.findMany({
    where: {
      userId,
      ...shelf,
      book: {
        OR: [
          { id: { in: ids } },
          { workId: null },
          { workId: { in: [...workOfId.values()] } },
          { work: { key: { in: [...keys.values()] } } },
          { title: { in: books.map((b) => b.title), mode: "insensitive" } },
        ],
      },
    },
    select: {
      book: { select: { id: true, workId: true, title: true, authors: true } },
    },
  });
  const mine = new Set(
    owned.flatMap(({ book: b }) => [
      b.id,
      b.workId ?? b.id,
      keyOf(b.title, b.authors),
    ]),
  );
  return books.filter(
    (b) =>
      !mine.has(keys.get(b.id)!) &&
      ![b.id, b.googleId].some(
        (id) => id && (mine.has(id) || mine.has(workOfId.get(id) ?? id)),
      ),
  );
}

export async function likedBooks(userId: string): Promise<Liked[]> {
  const engaged = await db.userBook.findMany({
    where: {
      userId,
      OR: [
        { status: { in: ["READ", "READING", "REREADING"] } },
        { liked: true },
        { favoritePosition: { not: null } },
      ],
      NOT: { book: { reviews: { some: { userId, rating: { lt: 3 } } } } },
    },
    orderBy: [
      { favoritePosition: { sort: "asc", nulls: "last" } },
      { liked: "desc" },
      { statusChangedAt: "desc" },
    ],
    take: MAX_LIKED,
    select: {
      liked: true,
      favoritePosition: true,
      book: {
        select: {
          title: true,
          authors: true,
          categories: true,
          reviews: { where: { userId }, select: { rating: true }, take: 1 },
        },
      },
    },
  });
  return engaged.map(({ liked, favoritePosition, book }) => ({
    title: book.title,
    author: cleanAuthors(book.authors)[0],
    categories: book.categories,
    weight:
      1 +
      (favoritePosition != null ? 2 : 0) +
      (liked ? 1 : 0) +
      Math.max(0, (book.reviews[0]?.rating ?? 3) - 3),
  }));
}

const authorsOf = (liked: Liked[]) =>
  [
    ...new Set(liked.flatMap((b) => (b.author ? [cleanAuthor(b.author)] : []))),
  ].slice(0, MAX_AUTHORS);

async function rankCandidates(userId: string, authors: string[], take: number) {
  return db.$queryRaw<{ bookId: string; reason: string }[]>`
    WITH mine AS (
      SELECT
        COALESCE(b."workId", b."id") AS "work",
        b."title",
        ub."status" IN ('READ', 'READING', 'REREADING') AS "engaged",
        ub."liked",
        ub."favoritePosition" IS NOT NULL AS "favorite"
      FROM "UserBook" ub JOIN "Book" b ON b."id" = ub."bookId"
      WHERE ub."userId" = ${userId}
    ),
    rated AS (
      SELECT DISTINCT ON (1) COALESCE(b."workId", b."id") AS "work", r."rating"
      FROM "Review" r JOIN "Book" b ON b."id" = r."bookId"
      WHERE r."userId" = ${userId}
      ORDER BY 1, r."updatedAt" DESC
    ),
    seeds AS (
      SELECT
        m."work",
        min(m."title") AS "title",
        max(
          1 + m."favorite"::int * 2 + m."liked"::int
          + greatest(0, COALESCE(r."rating", 3) - 3)
        ) AS "weight"
      FROM mine m LEFT JOIN rated r USING ("work")
      WHERE (m."engaged" OR m."liked" OR m."favorite")
        AND COALESCE(r."rating", 5) >= 3
      GROUP BY m."work"
      ORDER BY "weight" DESC, m."work"
      LIMIT ${MAX_SEEDS}
    ),
    peers AS (
      SELECT
        p."userId",
        1 + ln(1 + sum(s."weight")) / ln(2) AS "score",
        (array_agg(s."title" ORDER BY s."weight" DESC, s."work"))[1] AS "via"
      FROM seeds s
      JOIN "Book" b ON b."workId" = s."work" OR b."id" = s."work"
      JOIN "UserBook" p ON p."bookId" = b."id"
      JOIN "User" u ON u."id" = p."userId"
      WHERE p."userId" <> ${userId}
        AND (p."status" IN ('READ', 'READING', 'REREADING') OR p."liked")
        AND u."suspendedAt" IS NULL
        AND u."profileVisibility" <> 'PRIVATE'
        AND u."showShelf"
      GROUP BY p."userId"
      ORDER BY "score" DESC, p."userId"
      LIMIT ${MAX_PEERS}
    ),
    votes AS MATERIALIZED (
      SELECT
        COALESCE(b."workId", b."id") AS "work",
        b."id" AS "bookId",
        p."score",
        'Quem leu ' || p."via" || ' também leu' AS "reason"
      FROM peers p
      JOIN "UserBook" t ON t."userId" = p."userId"
      JOIN "Book" b ON b."id" = t."bookId"
      WHERE t."status" = 'READ' OR t."liked" OR t."favoritePosition" IS NOT NULL
      UNION ALL
      (
        SELECT
          COALESCE(b."workId", b."id"),
          b."id",
          1.5,
          'Mais de ' || (
            SELECT a FROM unnest(${authors}::text[]) WITH ORDINALITY x(a, i)
            WHERE a = ANY(b."authors") ORDER BY i LIMIT 1
          )
        FROM "Book" b
        WHERE b."authors" && ${authors}::text[] AND b."coverUrl" IS NOT NULL
        ORDER BY b."id"
        LIMIT 200
      )
    ),
    best AS (
      SELECT "work", sum("score") AS "total"
      FROM votes
      WHERE "work" NOT IN (SELECT "work" FROM mine)
      GROUP BY "work"
      ORDER BY "total" DESC, "work"
      LIMIT ${take}
    )
    SELECT
      mode() WITHIN GROUP (ORDER BY v."bookId") AS "bookId",
      (array_agg(v."reason" ORDER BY v."score" DESC, v."reason"))[1] AS "reason"
    FROM best JOIN votes v USING ("work")
    GROUP BY "work", "total"
    ORDER BY "total" DESC, "work"
  `;
}

async function shelfVersion(userId: string) {
  const summary = {
    where: { userId },
    _count: { _all: true },
    _max: { updatedAt: true },
  } as const;
  const [books, reviews] = await Promise.all([
    db.userBook.aggregate(summary),
    db.review.aggregate(summary),
  ]);
  return [books, reviews].map(
    (s) => `${s._count._all}@${s._max.updatedAt?.getTime() ?? 0}`,
  );
}

async function rankAll(userId: string, take: number) {
  const liked = await likedBooks(userId);
  const depth = take * 4;
  const fromReaders = await rankCandidates(userId, authorsOf(liked), depth);
  const fromCatalog = suggestFromCatalog(liked, getCatalog(), todayISO());
  return Array.from({ length: depth }, (_, i) => [
    fromReaders[i],
    fromCatalog[i],
  ])
    .flat()
    .filter((r) => r != null);
}

function varied(books: CoverBook[], take: number) {
  const works = new Set<string>();
  const perAuthor = new Map<string, number>();
  return books
    .filter((book) => {
      const work = keyOf(book.title, [book.author]);
      const author = cleanAuthor(book.author).toLowerCase();
      const used = perAuthor.get(author) ?? 0;
      if (works.has(work) || (author && used >= MAX_PER_AUTHOR)) return false;
      works.add(work);
      perAuthor.set(author, used + 1);
      return true;
    })
    .slice(0, take);
}

export async function getRecommendations(
  userId: string,
  take = 8,
  { fallback = true } = {},
): Promise<Recommendation[]> {
  const ranked = await cachedRanking(
    "recommendations:v2",
    [userId, String(take), ...(await shelfVersion(userId))],
    () => rankAll(userId, take),
  );
  const rows = await db.book.findMany({
    where: { id: { in: ranked.map((r) => r.bookId) } },
    select: bookSummarySelect,
  });
  const coverOf = new Map<string, CoverBook | null>([
    ...getCatalog().map((b) => [b.id, b] as const),
    ...rows.map((r) => [r.id, r.hiddenAt ? null : toCover(r)] as const),
  ]);
  const reasonOf = new Map(
    ranked.toReversed().map((r) => [r.bookId, r.reason]),
  );
  const fresh = await dropOwned(
    userId,
    [...new Set(ranked.map((r) => r.bookId))].flatMap(
      (id) => coverOf.get(id) ?? [],
    ),
  );
  const result = varied(fresh, take).map((book) => ({
    book,
    reason: reasonOf.get(book.id)!,
  }));
  if (result.length >= take || !fallback) return result;

  const shown = new Set(
    result.map(({ book }) => keyOf(book.title, [book.author])),
  );
  const popular = await dropOwned(
    userId,
    (await getHomePopular(take * 2)).map((p) => ({
      ...p.book,
      readers: p.readers,
    })),
  );
  for (const { readers, ...book } of popular) {
    if (result.length >= take) break;
    if (shown.has(keyOf(book.title, [book.author]))) continue;
    result.push({
      book: { ...book, id: book.googleId ?? book.id },
      reason: readers > 0 ? "Popular no Trapiche" : "Sugestão do Trapiche",
    });
  }
  return result;
}
