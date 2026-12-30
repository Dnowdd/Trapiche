import { db } from "../db";
import {
  addDays,
  fmtAgo,
  fmtDayShort,
  fmtDayWeek,
  fmtJoined,
  startOfDay,
  today,
  toISODay,
} from "../dates";
import type { Prisma } from "../generated/prisma/client";

async function shelfCounts(userIds: string[]) {
  const rows = await db.userBook.groupBy({
    by: ["userId"],
    where: { userId: { in: userIds }, status: { not: null } },
    _count: true,
  });
  return new Map(rows.map((r) => [r.userId, r._count]));
}

export async function getAdminQueues() {
  const [tickets, reports] = await Promise.all([
    db.supportTicket.count({ where: { status: "OPEN" } }),
    db.report.count({ where: { status: "OPEN" } }),
  ]);
  return { tickets, reports };
}

export type AdminQueues = Awaited<ReturnType<typeof getAdminQueues>>;

const activeBetween = (gte: Date, lt?: Date) =>
  db.activity
    .groupBy({ by: ["userId"], where: { createdAt: { gte, lt } } })
    .then((g) => g.length);

export async function getAdminOverview() {
  const weekAgo = startOfDay(addDays(today(), -7));
  const twoWeeksAgo = addDays(weekAgo, -7);
  const lately = { createdAt: { gte: weekAgo } };
  const onShelf = { status: { not: null } };
  const [
    users,
    newUsers,
    activeReaders,
    activeBefore,
    books,
    newBooks,
    reviews,
    newReviews,
    recent,
  ] = await Promise.all([
    db.user.count(),
    db.user.count({ where: lately }),
    activeBetween(weekAgo),
    activeBetween(twoWeeksAgo, weekAgo),
    db.userBook.count({ where: onShelf }),
    db.userBook.count({ where: { ...onShelf, ...lately } }),
    db.review.count(),
    db.review.count({ where: lately }),
    db.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        handle: true,
        image: true,
        createdAt: true,
        emailVerified: true,
      },
    }),
  ]);
  const shelves = await shelfCounts(recent.map((u) => u.id));
  return {
    stats: {
      users,
      newUsers,
      activeReaders,
      activeBefore,
      books,
      newBooks,
      reviews,
      newReviews,
    },
    recent: recent.map((u) => ({
      ...u,
      joined: fmtAgo(u.createdAt),
      shelf: shelves.get(u.id) ?? 0,
    })),
  };
}

export const SIGNUP_DAYS = 30;

export async function getDailySignups() {
  const first = addDays(today(), 1 - SIGNUP_DAYS);
  const rows = await db.$queryRaw<{ day: string; joined: number }[]>`
    SELECT to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS day,
      count(*)::int AS joined
    FROM "User"
    WHERE "createdAt" >= ${startOfDay(first).toISOString()}::timestamp
    GROUP BY 1`;
  const byDay = new Map(rows.map((r) => [r.day, r.joined]));
  return Array.from({ length: SIGNUP_DAYS }, (_, i) => {
    const day = addDays(first, i);
    return { label: fmtDayWeek(day), count: byDay.get(toISODay(day)) ?? 0 };
  });
}

export const COHORT_WEEKS = 8;

interface CohortRow {
  week: Date;
  joined: number;
  shelved: number;
  settled: number;
  returned: number;
}

export async function getWeeklyCohorts(now = new Date()) {
  const rows = await db.$queryRaw<CohortRow[]>`
    WITH reader AS (
      SELECT u."id", u."createdAt" AS joined,
        date_trunc('week', u."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo') AS week,
        u."createdAt" + interval '7 days' AS due
      FROM "User" u
      WHERE NOT u."isAdmin" AND u."suspendedAt" IS NULL
    )
    SELECT r.week,
      count(*)::int AS joined,
      count(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM "UserBook" b WHERE b."userId" = r."id" AND b."status" IS NOT NULL
      ))::int AS shelved,
      count(*) FILTER (WHERE r.due <= ${now.toISOString()}::timestamp)::int AS settled,
      count(*) FILTER (WHERE r.due <= ${now.toISOString()}::timestamp AND (
        EXISTS (SELECT 1 FROM "Session" s WHERE s."userId" = r."id" AND s."updatedAt" >= r.due)
        OR EXISTS (SELECT 1 FROM "Activity" a WHERE a."userId" = r."id" AND a."createdAt" >= r.due)
        OR EXISTS (SELECT 1 FROM "ReadingSession" x WHERE x."userId" = r."id" AND x."createdAt" >= r.due)
        OR EXISTS (SELECT 1 FROM "UserBook" b WHERE b."userId" = r."id" AND b."updatedAt" >= r.due)
      ))::int AS returned
    FROM reader r
    GROUP BY r.week
    ORDER BY r.week DESC
    LIMIT ${COHORT_WEEKS}`;
  return rows.map(({ week, ...counts }) => ({
    ...counts,
    week: fmtDayShort(week),
  }));
}

export const MISSES_PAGE = 50;

export async function getSearchMisses(page: number) {
  const [items, total] = await Promise.all([
    db.searchMiss.findMany({
      orderBy: [{ count: "desc" }, { lastAt: "desc" }],
      skip: page * MISSES_PAGE,
      take: MISSES_PAGE,
    }),
    db.searchMiss.count(),
  ]);
  return {
    total,
    items: items.map((m) => ({
      term: m.term,
      label: m.label,
      count: m.count,
      last: fmtAgo(m.lastAt),
    })),
  };
}

export const USERS_PAGE = 30;

const USER_FILTERS = {
  all: {},
  admins: { isAdmin: true },
  suspended: { suspendedAt: { not: null } },
  unverified: { emailVerified: false },
} satisfies Record<string, Prisma.UserWhereInput>;

export type UserFilter = keyof typeof USER_FILTERS;

export async function searchUsers(
  query: string,
  page: number,
  filter: UserFilter = "all",
) {
  const q = query.trim().replace(/^@/, "");
  const where: Prisma.UserWhereInput = {
    ...USER_FILTERS[filter],
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { handle: { contains: q.toLowerCase() } },
        { email: { contains: q, mode: "insensitive" } },
      ],
    }),
  };
  const [rows, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ isAdmin: "desc" }, { createdAt: "desc" }],
      skip: page * USERS_PAGE,
      take: USERS_PAGE,
      select: {
        id: true,
        name: true,
        handle: true,
        email: true,
        image: true,
        isAdmin: true,
        suspendedAt: true,
        emailVerified: true,
        createdAt: true,
      },
    }),
    db.user.count({ where }),
  ]);
  const ids = rows.map((u) => u.id);
  const byUser = { by: ["userId" as const], where: { userId: { in: ids } } };
  const [shelves, reviews, tickets] = await Promise.all([
    shelfCounts(ids),
    db.review.groupBy({ ...byUser, _count: true }),
    db.supportTicket.groupBy({ ...byUser, _count: true }),
  ]);
  const reviewCounts = new Map(reviews.map((r) => [r.userId, r._count]));
  const ticketCounts = new Map(tickets.map((r) => [r.userId, r._count]));
  return {
    total,
    users: rows.map((u) => ({
      ...u,
      joined: fmtJoined(u.createdAt),
      shelf: shelves.get(u.id) ?? 0,
      reviews: reviewCounts.get(u.id) ?? 0,
      tickets: ticketCounts.get(u.id) ?? 0,
    })),
  };
}

export type AdminUser = Awaited<
  ReturnType<typeof searchUsers>
>["users"][number];
