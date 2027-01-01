import { cache } from "react";
import { getBlockedUsers, hasBlocked, isBlocked, unblocked } from "../blocks";
import { db } from "../db";
import { bookSummarySelect, toCover } from "../books";
import { masked } from "../hidden-books";
import { normalize } from "../editions";
import {
  addDays,
  daysBetween,
  dayOf,
  fmtAgo,
  fmtDay,
  fmtDayWeek,
  fmtExpected,
  fmtJoined,
  fmtPartial,
  longestStreak,
  spanDays,
  startOfDay,
  streakFrom,
  today,
  toISODay,
  WEEKDAYS_LONG,
} from "../dates";
import { founderSince } from "../founder";
import { photoOf, photoSelect } from "../photos";
import { initialsOf } from "./book";
import { ratingsByWork, workOf } from "./ratings";
import { finishedCount } from "./stats";
import { byLine, visibleListsWhere } from "./lists";
import {
  privacySelect,
  profileAccess,
  publicListWhere,
  type Section,
} from "../privacy";
import { countProfileQuotes, getProfileQuotes, visibleQuotes } from "./quotes";
import { pagesOf, progressOf } from "../progress";
import { editableSession } from "../reading-sessions";
import {
  Prisma,
  type DatePrecision,
  type ShelfStatus,
} from "../generated/prisma/client";

export const PAGE_SIZE = 60;
export const READING_PREVIEW = 6;
const LONGEST_FORECAST_DAYS = 365;
const MAX_HANDLE_LENGTH = 64;

export const TABS = [
  "inicio",
  "estante",
  "diario",
  "avaliacoes",
  "citacoes",
  "listas",
  "curtidas",
] as const;
export type Tab = (typeof TABS)[number];

export const TAB_SECTION: Partial<Record<Tab, Section>> = {
  estante: "shelf",
  diario: "diary",
  curtidas: "likes",
};

export const SHELF_LABEL: Record<ShelfStatus, string> = {
  READING: "Lendo",
  WANT: "Quero ler",
  READ: "Lido",
  REREADING: "Relendo",
  ABANDONED: "Abandonado",
};

function listsWhereForProfile(
  userId: string,
  viewerId: string | null,
): Prisma.ListWhereInput {
  const memberOfProfile = { members: { some: { userId } } };
  if (viewerId === userId)
    return { ...memberOfProfile, owner: unblocked(viewerId) };
  return { AND: [memberOfProfile, visibleListsWhere(viewerId)] };
}

const profileUser = cache((handle: string) =>
  db.user.findUnique({
    where: { handle, suspendedAt: null },
    select: {
      id: true,
      name: true,
      handle: true,
      bio: true,
      city: true,
      image: true,
      createdAt: true,
      email: true,
      emailVerified: true,
      inactivityReminder: true,
      monthlyDigest: true,
      founderFeatured: true,
      ...privacySelect,
    },
  }),
);

export async function findHandle(handle: string, viewerId: string | null) {
  if (handle.length > MAX_HANDLE_LENGTH) return null;
  const wanted = handle.toLowerCase();
  const [match] = await db.$queryRaw<{ id: string; handle: string }[]>`
    SELECT "id", "handle" FROM "User"
    WHERE lower("handle") = ${wanted} AND "suspendedAt" IS NULL
    ORDER BY ("handle" = ${wanted}) DESC, "createdAt"
    LIMIT 1
  `;
  if (!match) return null;
  const hidden =
    (await isBlocked(viewerId, match.id)) &&
    !(await hasBlocked(viewerId!, match.id));
  return hidden ? null : match.handle;
}

export async function getProfileCard(handle: string, viewerId: string | null) {
  const user = await profileUser(handle);
  if (!user || (await isBlocked(viewerId, user.id))) return null;
  const access = profileAccess(user, false, false);
  const bio = access.canView ? user.bio : null;
  return {
    name: user.name,
    handle: user.handle,
    bio,
    canView: access.canView,
    indexable: access.indexable,
    read:
      !bio && access.sections.shelf
        ? await db.userBook.count({
            where: { userId: user.id, status: "READ" },
          })
        : 0,
  };
}

export async function getProfile(handle: string, viewerId: string | null) {
  const user = await profileUser(handle);
  if (!user || (await isBlocked(viewerId, user.id))) return null;
  const userId = user.id;
  const isOwner = viewerId === userId;
  const access = profileAccess(user, isOwner, viewerId != null);
  const base = {
    user: {
      id: user.id,
      name: user.name,
      handle: user.handle,
      bio: access.canView ? user.bio : null,
      city: access.showCity ? user.city : null,
      image: photoOf(user, viewerId),
      createdAt: user.createdAt,
      initials: initialsOf(user.name),
      joined: fmtJoined(user.createdAt),
    },
    privacy: isOwner
      ? {
          profileVisibility: user.profileVisibility,
          photoVisibility: user.photoVisibility,
          searchIndexing: user.searchIndexing,
          showShelf: user.showShelf,
          showDiary: user.showDiary,
          showActivity: user.showActivity,
          showLikes: user.showLikes,
          showGoal: user.showGoal,
          showCity: user.showCity,
          inactivityReminder: user.inactivityReminder,
          monthlyDigest: user.monthlyDigest,
        }
      : null,
    account: isOwner
      ? { email: user.email, emailVerified: user.emailVerified }
      : null,
    blocked: isOwner
      ? (await getBlockedUsers(userId)).map((b) => ({
          id: b.blocked.id,
          name: b.blocked.name,
          handle: b.blocked.handle,
          image: photoOf(b.blocked, userId),
          since: `Desde ${fmtDay(dayOf(b.createdAt))}`,
        }))
      : [],
    founder: access.sections.goal
      ? { since: founderSince(user.createdAt), featured: user.founderFeatured }
      : null,
    visibility: user.profileVisibility,
    access,
    isOwner,
    loggedIn: viewerId != null,
  };
  const sec = access.sections;
  if (!access.canView)
    return {
      ...base,
      stats: [],
      shelf: null,
      hasBooks: false,
      counts: null,
      tabs: [] as Tab[],
    };

  const year = today().getUTCFullYear();
  const [byStatus, reviews, sessions, lists, likes, readThisYear, quotes] =
    await Promise.all([
      db.userBook.groupBy({
        by: ["status"],
        where: { userId, status: { not: null } },
        _count: { status: true },
      }),
      db.review.count({ where: { userId } }),
      db.readingSession.count({ where: { userId } }),
      db.list.count({ where: listsWhereForProfile(userId, viewerId) }),
      db.userBook.count({ where: { userId, liked: true } }),
      finishedCount(userId, year),
      countProfileQuotes(userId, isOwner),
    ]);

  const count = (s: ShelfStatus) =>
    byStatus.find((g) => g.status === s)?._count.status ?? 0;
  const shelfTotal = byStatus.reduce((a, g) => a + g._count.status, 0);
  const shown = (s: ShelfStatus) => (sec.shelf ? count(s) : 0);

  const stats: { value: number; label: string; href: string | null }[] = [
    {
      value: count("READ"),
      label: count("READ") === 1 ? "lido" : "lidos",
      href: sec.shelf ? "estante&status=READ" : null,
    },
    {
      value: readThisYear,
      label: `em ${year}`,
      href: sec.shelf ? "estante&status=READ" : null,
    },
    {
      value: count("READING") + count("REREADING"),
      label: "lendo",
      href: sec.shelf ? "estante&status=READING" : null,
    },
    {
      value: reviews,
      label: reviews === 1 ? "resenha" : "resenhas",
      href: "avaliacoes",
    },
    { value: lists, label: lists === 1 ? "lista" : "listas", href: "listas" },
  ];

  return {
    ...base,
    stats: sec.shelf ? stats : stats.slice(3),
    hasBooks: shelfTotal > 0,
    shelf: {
      READ: shown("READ"),
      READING: shown("READING"),
      WANT: shown("WANT"),
      REREADING: shown("REREADING"),
      ABANDONED: shown("ABANDONED"),
    } satisfies Record<ShelfStatus, number>,
    counts: {
      inicio: null,
      estante: sec.shelf ? shelfTotal : null,
      diario: sec.diary ? sessions : null,
      avaliacoes: reviews,
      citacoes: quotes,
      listas: lists,
      curtidas: sec.likes ? likes : null,
    } satisfies Record<Tab, number | null>,
    tabs: TABS.filter((t) => {
      const section = TAB_SECTION[t];
      return !section || sec[section];
    }),
  };
}

export async function getBlockedProfile(handle: string, viewerId: string) {
  const user = await profileUser(handle);
  if (!user || !(await hasBlocked(viewerId, user.id))) return null;
  return {
    id: user.id,
    name: user.name,
    handle: user.handle,
    image: photoOf(user, viewerId),
  };
}

export type ProfileData = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

function forecast(fraction: number | null, pace: number) {
  if (fraction == null || pace <= 0) return "sem previsão";
  const days = Math.ceil((1 - fraction) / pace);
  return days > LONGEST_FORECAST_DAYS
    ? "sem previsão"
    : fmtExpected(addDays(today(), days));
}

export async function getReadingOptions(userId: string) {
  const rows = await db.userBook.findMany({
    where: { userId, status: { in: ["READING", "REREADING"] } },
    orderBy: { statusChangedAt: "desc" },
    select: {
      currentPage: true,
      pageCount: true,
      format: true,
      progressPercent: true,
      audioPosition: true,
      audioLength: true,
      book: {
        select: { id: true, title: true, pageCount: true, hiddenAt: true },
      },
    },
  });
  return rows.map(({ book, ...r }) => ({
    ...masked(book),
    ...r,
    pageCount: pagesOf(r, book),
  }));
}

export async function getReadingNow(userId: string, take?: number) {
  const rows = await db.userBook.findMany({
    where: { userId, status: { in: ["READING", "REREADING"] } },
    orderBy: { statusChangedAt: "desc" },
    take,
    include: { book: { select: bookSummarySelect } },
  });
  const readings = await db.reading.findMany({
    where: {
      userId,
      status: "ACTIVE",
      bookId: { in: rows.map((r) => r.bookId) },
    },
  });
  const readingOf = new Map(readings.map((r) => [r.bookId, r]));
  return rows.map((r) => {
    const reading = readingOf.get(r.bookId);
    const pageCount = pagesOf(r, r.book);
    const total = pageCount ?? 0;
    const prog = progressOf(r, pageCount);
    const started = reading?.startedAt ?? null;
    const elapsed = started
      ? Math.max(1, daysBetween(started, today()) + 1)
      : 0;
    const pace = elapsed && prog.fraction ? prog.fraction / elapsed : 0;
    return {
      book: toCover(r.book),
      currentPage: r.currentPage,
      pageCount,
      format: r.format,
      progressPercent: r.progressPercent,
      audioPosition: r.audioPosition,
      audioLength: r.audioLength,
      progress: prog.percent ?? 0,
      known: prog.percent != null,
      big: prog.big,
      short: prog.short,
      page: r.currentPage,
      total,
      started: reading
        ? fmtPartial(reading.startedAt, reading.startPrecision)
        : null,
      expected: forecast(prog.fraction, pace),
    };
  });
}

async function countListItems(listIds: string[]) {
  if (!listIds.length) return new Map<string, number>();
  const rows = await db.listItem.groupBy({
    by: ["listId"],
    where: { listId: { in: [...new Set(listIds)] } },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.listId, r._count._all]));
}

export async function getProfileSea(userId: string, shelf: boolean) {
  const pick = (where: Prisma.UserBookWhereInput) =>
    db.userBook.findMany({
      where: { userId, book: { hiddenAt: null }, ...where },
      orderBy: [{ favoritePosition: "asc" }, { statusChangedAt: "desc" }],
      take: 5,
      select: { book: { select: bookSummarySelect } },
    });
  const favorites = await pick({ favoritePosition: { not: null } });
  const books =
    favorites.length || !shelf
      ? favorites
      : await pick({ status: { in: ["READ", "READING", "REREADING"] } });
  return books.map(({ book }) => toCover(book));
}

export async function getInicio(
  userId: string,
  viewerId: string | null,
  limit: number,
  sections: { shelf: boolean; activity: boolean },
) {
  const visibleLists = listsWhereForProfile(userId, viewerId);
  const [favorites, readingNow, activity] = await Promise.all([
    db.userBook.findMany({
      where: { userId, favoritePosition: { not: null } },
      orderBy: { favoritePosition: "asc" },
      include: { book: { select: bookSummarySelect } },
    }),
    sections.shelf
      ? getReadingNow(userId, READING_PREVIEW)
      : Promise.resolve([]),
    !sections.activity
      ? Promise.resolve([])
      : db.activity.findMany({
          where: {
            userId,
            OR: [{ listId: null }, { list: visibleLists }],
          },
          orderBy: { createdAt: "desc" },
          take: limit + 1,
          include: {
            book: { select: bookSummarySelect },
            review: { select: { spoiler: true, hiddenAt: true } },
            reading: {
              select: {
                startedAt: true,
                startPrecision: true,
                endedAt: true,
                endPrecision: true,
              },
            },
            list: { select: { title: true, id: true } },
          },
        }),
  ]);
  const listSizes = await countListItems(
    activity.flatMap((a) => (a.list ? [a.list.id] : [])),
  );
  return {
    favorites: favorites.map((f) => toCover(f.book)),
    readingNow,
    activity: activity.slice(0, limit).map((a) => ({
      id: a.id,
      kind: a.kind,
      when: !a.reading
        ? fmtAgo(a.createdAt)
        : a.kind === "STARTED"
          ? fmtPartial(a.reading.startedAt, a.reading.startPrecision)
          : fmtPartial(a.reading.endedAt, a.reading.endPrecision),
      book: a.book ? toCover(a.book) : null,
      list: a.list ? { ...a.list, count: listSizes.get(a.list.id) ?? 0 } : null,
      rating: a.rating,
      text: a.review?.hiddenAt ? null : a.text,
      spoiler: a.review?.spoiler ?? false,
      days: a.reading ? spanDays(a.reading) : a.days,
    })),
    hasMoreActivity: activity.length > limit,
  };
}

function shelfDate(
  status: string,
  readings: {
    status: string;
    startedAt: Date | null;
    startPrecision: DatePrecision;
    endedAt: Date | null;
    endPrecision: DatePrecision;
  }[],
) {
  if (status === "READ") {
    const last = readings.find((x) => x.status === "FINISHED");
    return last ? fmtPartial(last.endedAt, last.endPrecision) : null;
  }
  if (status === "READING" || status === "REREADING") {
    const active = readings.find((x) => x.status === "ACTIVE");
    const started =
      active && fmtPartial(active.startedAt, active.startPrecision);
    return started ? `desde ${started}` : null;
  }
  return null;
}

function groupByBook<T extends { bookId: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(row.bookId);
    if (list) list.push(row);
    else map.set(row.bookId, [row]);
  }
  return map;
}

async function shelfItems(
  userId: string,
  isOwner: boolean,
  only: { bookId?: { in: string[] } } = {},
) {
  const rows = await db.userBook.findMany({
    where: { userId, status: { not: null }, ...only },
    orderBy: { statusChangedAt: "desc" },
    include: {
      book: { select: bookSummarySelect },
      tags: {
        where: isOwner ? {} : { tag: { private: false } },
        select: { tagId: true },
      },
    },
  });
  const [readings, ratings, loans] = await Promise.all([
    db.reading.findMany({
      where: { userId, ...only },
      orderBy: { number: "desc" },
      select: {
        bookId: true,
        status: true,
        startedAt: true,
        startPrecision: true,
        endedAt: true,
        endPrecision: true,
        endPage: true,
      },
    }),
    ratingsByWork(
      userId,
      rows.map((r) => r.book),
      isOwner ? {} : { hiddenAt: null },
    ),
    isOwner
      ? db.loan.findMany({
          where: { userId, returnedAt: null, ...only },
          select: { bookId: true, person: true },
        })
      : Promise.resolve([]),
  ]);
  const lentTo = new Map(loans.map((l) => [l.bookId, l.person]));
  const readingsOf = groupByBook(readings);
  return rows.map((r) => {
    const mine = readingsOf.get(r.bookId) ?? [];
    const lastFinish = mine.reduce<number | null>(
      (latest, x) =>
        x.status === "FINISHED" && x.endedAt
          ? Math.max(latest ?? -Infinity, x.endedAt.getTime())
          : latest,
      null,
    );
    const reads = mine.filter((x) => x.status !== "ABANDONED").length;
    const pageCount = pagesOf(r, r.book);
    const total = pageCount ?? 0;
    let abandoned = null;
    if (r.status === "ABANDONED") {
      const reading = mine.find((x) => x.status === "ABANDONED");
      const page = reading?.endPage ?? r.currentPage;
      abandoned = {
        percent: total ? Math.min(100, Math.round((page / total) * 100)) : 0,
        page,
        total,
        at: reading ? fmtPartial(reading.endedAt, reading.endPrecision) : null,
        spentDays: reading ? spanDays(reading) : null,
        reason: r.abandonReason,
        again: r.wantsToReturn,
      };
    }
    return {
      book: toCover(r.book),
      status: r.status!,
      tags: r.tags.map((t) => t.tagId),
      addedAt: r.createdAt.getTime(),
      changedAt: (r.statusChangedAt ?? r.createdAt).getTime(),
      finishedAt: lastFinish,
      rating: ratings.get(workOf(r.book)) ?? null,
      lentTo: lentTo.get(r.bookId) ?? null,
      date: shelfDate(r.status!, mine),
      reads,
      progress:
        r.status === "READING" || r.status === "REREADING"
          ? progressOf(r, pageCount).percent
          : null,
      abandoned,
    };
  });
}

export const getEstante = (userId: string, isOwner: boolean) =>
  shelfItems(userId, isOwner);

export type ShelfSort =
  "recent" | "added" | "finished" | "rating" | "title" | "author";

export interface ShelfFilter {
  status?: ShelfStatus | null;
  tag?: string | null;
  search?: string;
  sort?: ShelfSort;
  page?: number;
}

const SHELF_ORDER: Record<ShelfSort, Prisma.Sql> = {
  recent: Prisma.sql`COALESCE(ub."statusChangedAt", ub."createdAt") DESC`,
  added: Prisma.sql`ub."createdAt" DESC`,
  finished: Prisma.sql`f."finishedAt" DESC NULLS LAST`,
  rating: Prisma.sql`n."rating" DESC NULLS LAST`,
  title: Prisma.sql`b."title" COLLATE "pt-BR-x-icu"`,
  author: Prisma.sql`COALESCE(b."authors"[1], '') COLLATE "pt-BR-x-icu"`,
};

function shelfJoins(userId: string, isOwner: boolean, sort: ShelfSort) {
  if (sort === "finished")
    return Prisma.sql`LEFT JOIN (
      SELECT "bookId", max("endedAt") AS "finishedAt" FROM "Reading"
      WHERE "userId" = ${userId} AND "status" = 'FINISHED'
      GROUP BY "bookId"
    ) f ON f."bookId" = ub."bookId"`;
  if (sort === "rating")
    return Prisma.sql`LEFT JOIN (
      SELECT DISTINCT ON (1) COALESCE(rb."workId", rb."id") AS "work", r."rating"
      FROM "Review" r JOIN "Book" rb ON rb."id" = r."bookId"
      WHERE r."userId" = ${userId} AND (${isOwner} OR r."hiddenAt" IS NULL)
      ORDER BY 1, r."updatedAt" DESC
    ) n ON n."work" = COALESCE(b."workId", b."id")`;
  return Prisma.empty;
}

function shelfMatch({ status, tag, search }: ShelfFilter) {
  const term = normalize(search ?? "");
  if (term)
    return Prisma.sql`strpos(
      regexp_replace(
        regexp_replace(
          lower(regexp_replace(
            normalize(b."title" || ' ' || array_to_string(b."authors", ' '), NFD),
            '[\\u0300-\\u036f]', '', 'g'
          )),
          '\\([^)]*\\)', ' ', 'g'
        ),
        '[^[:alnum:]&]+', ' ', 'g'
      ),
      ${term}
    ) > 0`;
  if (tag)
    return Prisma.sql`EXISTS (
      SELECT 1 FROM "UserBookTag" t
      WHERE t."userBookId" = ub."id" AND t."tagId" = ${tag}
    )`;
  return status
    ? Prisma.sql`ub."status" = ${status}::"ShelfStatus"`
    : Prisma.sql`TRUE`;
}

export async function getShelfPage(
  userId: string,
  isOwner: boolean,
  filter: ShelfFilter,
) {
  const sort = filter.sort ?? "recent";
  const skip = (Math.max(1, filter.page ?? 1) - 1) * PAGE_SIZE;
  const hits = await db.$queryRaw<{ bookId: string; total: number }[]>`
    WITH hits AS (
      SELECT
        ub."bookId",
        row_number() OVER (
          ORDER BY ${SHELF_ORDER[sort]}, ub."statusChangedAt" DESC, ub."id"
        ) AS "position"
      FROM "UserBook" ub
      JOIN "Book" b ON b."id" = ub."bookId"
      ${shelfJoins(userId, isOwner, sort)}
      WHERE ub."userId" = ${userId}
        AND ub."status" IS NOT NULL
        AND ${shelfMatch(filter)}
    ),
    size AS (SELECT count(*)::int AS "total" FROM hits)
    SELECT "bookId", "total"
    FROM hits, size
    WHERE "position" > LEAST(${skip}::int, ("total" - 1) / ${PAGE_SIZE}::int * ${PAGE_SIZE}::int)
    ORDER BY "position"
    LIMIT ${PAGE_SIZE}
  `;
  const total = hits[0]?.total ?? 0;
  const ids = hits.map((h) => h.bookId);
  const itemOf = new Map(
    (ids.length
      ? await shelfItems(userId, isOwner, { bookId: { in: ids } })
      : []
    ).map((i) => [i.book.id, i]),
  );
  return {
    items: ids.map((id) => itemOf.get(id)!),
    ...paging(total, filter.page),
  };
}

export type ShelfPage = Awaited<ReturnType<typeof getShelfPage>>;

export async function getPile(userId: string) {
  const rows = await db.userBook.findMany({
    where: { userId, status: "WANT" },
    orderBy: { statusChangedAt: "desc" },
    select: {
      book: { select: bookSummarySelect },
      tags: { select: { tagId: true } },
    },
  });
  return rows.map((r) => ({
    book: toCover(r.book),
    tags: r.tags.map((t) => t.tagId),
  }));
}

export function paging(total: number, page = 1) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return { total, pages, page: Math.min(Math.max(1, page), pages) };
}

export async function getDiario(
  userId: string,
  entriesLimit: number,
  isOwner = false,
) {
  const now = today();
  const year = now.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const lastYearStart = new Date(Date.UTC(year - 1, 0, 1));

  const finish = {
    bookId: true,
    startedAt: true,
    startPrecision: true,
    endedAt: true,
    endPrecision: true,
  } as const;
  const finishedBy = { userId, status: "FINISHED" } as const;
  const [days, finished, entries, entriesTotal] = await Promise.all([
    db.readingSession.groupBy({
      by: ["date", "datePrecision"],
      where: { userId },
      _sum: { minutes: true, pages: true },
    }),
    db.reading.findMany({
      where: { ...finishedBy, endedAt: { not: null } },
      select: finish,
    }),
    db.readingSession.findMany({
      where: { userId },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: entriesLimit,
      include: { book: { select: bookSummarySelect } },
    }),
    db.readingSession.count({ where: { userId } }),
  ]);

  const copies = new Map(
    isOwner && entries.length
      ? (
          await db.userBook.findMany({
            where: { userId, bookId: { in: entries.map((e) => e.bookId) } },
            select: { bookId: true, audioLength: true, pageCount: true },
          })
        ).map((b) => [b.bookId, b])
      : [],
  );

  const sessions = days.map((d) => ({
    date: d.date,
    datePrecision: d.datePrecision,
    minutes: d._sum.minutes ?? 0,
    pages: d._sum.pages ?? 0,
  }));

  const minutesByDay: Record<string, number> = {};
  for (const s of sessions) {
    if (s.datePrecision !== "DAY") continue;
    const k = toISODay(s.date);
    minutesByDay[k] = (minutesByDay[k] ?? 0) + s.minutes;
  }

  const inYear = (d: Date, start: Date) =>
    d >= start && d < new Date(Date.UTC(start.getUTCFullYear() + 1, 0, 1));
  const summarize = (start: Date) => {
    const ss = sessions.filter((s) => inYear(s.date, start));
    const fs = finished.filter((f) => f.endedAt && inYear(f.endedAt, start));
    const spans = fs.map(spanDays).filter((d): d is number => d != null);
    const minutes = ss.reduce((a, s) => a + s.minutes, 0);
    const isCurrent = start.getUTCFullYear() === year;
    const first = ss.reduce<Date | null>(
      (min, x) => (!min || x.date < min ? x.date : min),
      null,
    );
    const until = isCurrent
      ? addDays(now, 1)
      : new Date(Date.UTC(start.getUTCFullYear() + 1, 0, 1));
    const daysInPeriod = Math.max(1, daysBetween(first ?? start, until));
    return {
      year: start.getUTCFullYear(),
      books: fs.length,
      pages: ss.reduce((a, s) => a + s.pages, 0),
      hours: Math.round(minutes / 60),
      avgPerDay: Math.round(minutes / daysInPeriod),
      avgPerBook: spans.length
        ? Math.round(spans.reduce((a, d) => a + d, 0) / spans.length)
        : null,
    };
  };

  const byWeekday = Array.from({ length: 7 }, () => ({ minutes: 0, days: 0 }));
  for (const [iso, minutes] of Object.entries(minutesByDay)) {
    const wd = new Date(`${iso}T00:00:00Z`).getUTCDay();
    byWeekday[wd].minutes += minutes;
    byWeekday[wd].days += 1;
  }
  const busiestIdx = byWeekday.reduce(
    (best, w, i) =>
      w.days && w.minutes / w.days > (best.avg ?? 0)
        ? { i, avg: w.minutes / w.days }
        : best,
    { i: -1, avg: 0 } as { i: number; avg: number },
  );

  const withDays = finished.flatMap((f) => {
    const days = spanDays(f);
    return days == null ? [] : [{ bookId: f.bookId, days }];
  });
  const sortedByDays = withDays.sort((a, b) => a.days - b.days);
  const fastest = sortedByDays[0];
  const slowest = sortedByDays.at(-1);
  const extremes = await db.book.findMany({
    where: { id: { in: [fastest, slowest].flatMap((x) => x?.bookId ?? []) } },
    select: { id: true, title: true, hiddenAt: true },
  });
  const withTitle = (x: { bookId: string; days: number }) => ({
    title: masked(extremes.find((b) => b.id === x.bookId)!).title,
    days: x.days,
  });

  const sessionDays = Object.keys(minutesByDay).map(
    (k) => new Date(`${k}T00:00:00Z`),
  );
  const years = [
    ...new Set([year, ...sessions.map((s) => s.date.getUTCFullYear())]),
  ].sort((a, b) => b - a);

  return {
    thisYear: summarize(yearStart),
    lastYear: summarize(lastYearStart),
    streak: streakFrom(sessionDays),
    record: longestStreak(sessionDays),
    busiest:
      busiestIdx.i >= 0
        ? { day: WEEKDAYS_LONG[busiestIdx.i], avg: Math.round(busiestIdx.avg) }
        : null,
    fastest: fastest ? withTitle(fastest) : null,
    slowest:
      fastest && slowest && slowest.days > fastest.days
        ? withTitle(slowest)
        : null,
    minutesByDay,
    years,
    today: toISODay(now),
    entries: entries.map((e) => ({
      id: e.id,
      date:
        e.datePrecision === "DAY"
          ? fmtDayWeek(e.date)
          : fmtPartial(e.date, e.datePrecision)!,
      book: toCover(e.book),
      pages: e.pages,
      minutes: e.minutes,
      format: e.format,
      note: e.note,
      edit: isOwner
        ? {
            session: editableSession(
              e,
              copies.get(e.bookId)?.audioLength ?? null,
            ),
            pageCount: pagesOf(copies.get(e.bookId), e.book),
            audioLength: copies.get(e.bookId)?.audioLength ?? null,
          }
        : null,
    })),
    entriesTotal,
  };
}

const yearOf = (column: Prisma.Sql) =>
  Prisma.sql`extract(year FROM ${column} - interval '3 hours')::int`;

const withinYear = (year: number) => ({
  gte: startOfDay(new Date(Date.UTC(year, 0, 1))),
  lt: startOfDay(new Date(Date.UTC(year + 1, 0, 1))),
});

const sumCounts = (rows: { count: number }[]) =>
  rows.reduce((sum, r) => sum + r.count, 0);

function facet<T extends { count: number }>(
  rows: T[],
  valueOf: (row: T) => number,
  matches: (row: T) => boolean,
) {
  return [...new Set(rows.map(valueOf))]
    .sort((a, b) => b - a)
    .map((value) => ({
      value,
      count: sumCounts(rows.filter((r) => valueOf(r) === value && matches(r))),
    }));
}

const pageWindow = (page: number) => ({
  skip: (page - 1) * PAGE_SIZE,
  take: PAGE_SIZE,
});

export async function getReviewsPage(
  userId: string,
  { isOwner, showDays }: { isOwner: boolean; showDays: boolean },
  filter: { year?: number; rating?: number; page?: number } = {},
) {
  const groups = await db.$queryRaw<
    { year: number; rating: number; count: number }[]
  >`
    SELECT
      ${yearOf(Prisma.sql`"createdAt"`)} AS "year",
      "rating",
      count(*)::int AS "count"
    FROM "Review"
    WHERE "userId" = ${userId}
    GROUP BY 1, 2
  `;
  const year = groups.find((g) => g.year === filter.year)?.year ?? null;
  const rating = groups.find((g) => g.rating === filter.rating)?.rating ?? null;
  const inYear = (g: { year: number }) => year == null || g.year === year;
  const inRating = (g: { rating: number }) =>
    rating == null || g.rating === rating;
  const paged = paging(
    sumCounts(groups.filter((g) => inYear(g) && inRating(g))),
    filter.page,
  );
  const rows = await db.review.findMany({
    where: {
      userId,
      ...(rating != null ? { rating } : {}),
      ...(year != null ? { createdAt: withinYear(year) } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...pageWindow(paged.page),
    include: { book: { select: bookSummarySelect } },
  });
  const reviewIds = { in: rows.map((r) => r.id) };
  const [readings, likes, comments] = await Promise.all([
    showDays
      ? db.reading.findMany({
          where: {
            userId,
            status: "FINISHED",
            bookId: { in: rows.map((r) => r.bookId) },
          },
          orderBy: { endedAt: "desc" },
          select: {
            bookId: true,
            startedAt: true,
            startPrecision: true,
            endedAt: true,
            endPrecision: true,
          },
        })
      : Promise.resolve([]),
    db.reviewLike.groupBy({
      by: ["reviewId"],
      where: { reviewId: reviewIds },
      _count: { _all: true },
    }),
    db.reviewComment.groupBy({
      by: ["reviewId"],
      where: { reviewId: reviewIds, hiddenAt: null },
      _count: { _all: true },
    }),
  ]);
  const readingsOf = groupByBook(readings);
  const likesOf = new Map(likes.map((l) => [l.reviewId, l._count._all]));
  const commentsOf = new Map(comments.map((c) => [c.reviewId, c._count._all]));
  return {
    ...paged,
    all: sumCounts(groups),
    year,
    rating,
    years: facet(groups, (g) => g.year, inRating),
    ratings: facet(groups, (g) => g.rating, inYear),
    items: rows.map((r) => {
      const reading = readingsOf.get(r.bookId)?.[0];
      return {
        id: r.id,
        book: toCover(r.book),
        stars: r.rating,
        text: r.hiddenAt && !isOwner ? "" : (r.text ?? ""),
        spoiler: r.spoiler,
        hidden: r.hiddenAt != null,
        date: fmtDay(dayOf(r.createdAt)),
        days: reading ? spanDays(reading) : null,
        likes: likesOf.get(r.id) ?? 0,
        comments: commentsOf.get(r.id) ?? 0,
      };
    }),
  };
}

export type ReviewsPage = Awaited<ReturnType<typeof getReviewsPage>>;

const listCard = {
  owner: { select: { name: true, ...photoSelect } },
  members: { select: { userId: true, pinned: true } },
  items: {
    orderBy: { createdAt: "desc" },
    take: 4,
    include: { book: { select: bookSummarySelect } },
  },
} satisfies Prisma.ListInclude;

export async function getListas(userId: string, viewerId: string | null) {
  const [own, followed] = await Promise.all([
    db.list.findMany({
      where: listsWhereForProfile(userId, viewerId),
      orderBy: { updatedAt: "desc" },
      include: listCard,
    }),
    viewerId === userId
      ? db.list.findMany({
          where: {
            followers: { some: { userId } },
            owner: unblocked(userId),
            ...publicListWhere,
          },
          orderBy: { updatedAt: "desc" },
          include: listCard,
        })
      : Promise.resolve([]),
  ]);
  const sizes = await countListItems([...own, ...followed].map((l) => l.id));

  const shape = (l: (typeof own)[number], following: boolean) => ({
    id: l.id,
    title: l.title,
    note: l.note,
    count: sizes.get(l.id) ?? 0,
    visibility: l.visibility,
    mine: l.ownerId === userId,
    following,
    byInitials: initialsOf(l.owner.name),
    byName: l.owner.name,
    byImage: photoOf(l.owner, viewerId),
    by: byLine(l.owner, l.members.length, l.ownerId === userId),
    updated: fmtAgo(l.updatedAt),
    pinned: l.members.find((m) => m.userId === userId)?.pinned ?? false,
    books: l.items.map((i) => toCover(i.book)),
  });

  return [
    ...own.map((l) => shape(l, false)),
    ...followed.map((l) => shape(l, true)),
  ];
}

export async function getLikesPage(
  userId: string,
  filter: { year?: number; page?: number } = {},
) {
  const thisYear = today().getUTCFullYear();
  const groups = await db.$queryRaw<{ year: number; count: number }[]>`
    SELECT
      COALESCE(${yearOf(Prisma.sql`"likedAt"`)}, ${thisYear}::int) AS "year",
      count(*)::int AS "count"
    FROM "UserBook"
    WHERE "userId" = ${userId} AND "liked"
    GROUP BY 1
    ORDER BY 1 DESC
  `;
  const year = groups.find((g) => g.year === filter.year)?.year ?? null;
  const paged = paging(
    sumCounts(groups.filter((g) => year == null || g.year === year)),
    filter.page,
  );
  const likedAt = year != null ? withinYear(year) : undefined;
  const rows = await db.userBook.findMany({
    where: {
      userId,
      liked: true,
      ...(year === thisYear
        ? { OR: [{ likedAt }, { likedAt: null }] }
        : { likedAt }),
    },
    orderBy: [{ likedAt: "desc" }, { id: "desc" }],
    ...pageWindow(paged.page),
    select: { likedAt: true, book: { select: bookSummarySelect } },
  });
  return {
    ...paged,
    all: sumCounts(groups),
    year,
    thisYear,
    years: groups,
    items: rows.map((r) => ({
      book: toCover(r.book),
      when: r.likedAt ? fmtAgo(r.likedAt) : "",
    })),
  };
}

export type LikesPage = Awaited<ReturnType<typeof getLikesPage>>;

const QUOTE_BOOKS = 8;

export async function getProfileQuotesPage(
  userId: string,
  isOwner: boolean,
  filter: { bookId?: string; page?: number } = {},
) {
  const groups = await db.quote.groupBy({
    by: ["bookId"],
    where: visibleQuotes(userId, isOwner),
    _count: { _all: true },
    _max: { createdAt: true },
  });
  groups.sort(
    (a, b) =>
      b._count._all - a._count._all ||
      b._max.createdAt!.getTime() - a._max.createdAt!.getTime(),
  );
  const picked = groups.find((g) => g.bookId === filter.bookId);
  const shown = groups.slice(0, QUOTE_BOOKS);
  if (picked && !shown.includes(picked)) shown.push(picked);
  const all = groups.reduce((sum, g) => sum + g._count._all, 0);
  const paged = paging(picked?._count._all ?? all, filter.page);
  const [titles, items] = await Promise.all([
    db.book.findMany({
      where: { id: { in: shown.map((g) => g.bookId) } },
      select: { id: true, title: true, hiddenAt: true },
    }),
    getProfileQuotes(userId, isOwner, {
      bookId: picked?.bookId,
      ...pageWindow(paged.page),
    }),
  ]);
  const titleOf = new Map(titles.map((b) => [b.id, masked(b).title]));
  return {
    ...paged,
    all,
    bookId: picked?.bookId ?? null,
    books: shown.map((g) => ({
      id: g.bookId,
      title: titleOf.get(g.bookId)!,
      count: g._count._all,
    })),
    items,
  };
}

export type ProfileQuotesPage = Awaited<
  ReturnType<typeof getProfileQuotesPage>
>;
