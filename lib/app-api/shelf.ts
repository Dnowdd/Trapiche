import {
  deleteReadingSession,
  logReadingSession,
  updateReadingSession,
} from "../actions/sessions";
import {
  abandonBook,
  addPastReading,
  deleteReading,
  finishBook,
  loadEditions,
  saveFavorites,
  setPageCount,
  setReadingFormat,
  setShelfStatus,
  switchEdition,
  toggleBookLike,
  toggleFavorite,
  updateProgress,
  updateReading,
} from "../actions/shelf";
import { setBookTags } from "../actions/tags";
import {
  daysBetween,
  longestStreak,
  spanDays,
  startOfDay,
  streakFrom,
  today,
  toISODay,
  WEEKDAYS_LONG,
} from "../dates";
import { db } from "../db";
import type { Prisma, UserBook } from "../generated/prisma/client";
import { getHomePopular } from "../queries/home";
import { dropOwned } from "../queries/recommendations";
import { editionIds } from "../works";
import { canSee, iso, partial, type CallContext, type Method } from "./context";

const STATUSES = ["WANT", "READING", "READ", "REREADING", "ABANDONED"] as const;
const FORMATS = ["PRINT", "EBOOK", "AUDIO"] as const;
const MAX_FAVORITES = 5;

type Entry = UserBook & { tags: { tagId: string }[] };

function shapeEntry(e: Entry, { out }: CallContext) {
  return {
    bookId: out.book(e.bookId),
    status: e.status,
    statusChangedAt: iso(e.statusChangedAt ?? e.createdAt),
    liked: e.liked,
    likedAt: iso(e.likedAt),
    favoritePosition: e.favoritePosition,
    currentPage: e.currentPage,
    ownPageCount: e.pageCount,
    format: e.format,
    progressPercent: e.progressPercent,
    audioPosition: e.audioPosition,
    audioLength: e.audioLength,
    abandonReason: e.abandonReason,
    wantsToReturn: e.wantsToReturn,
    tagIds: e.tags.map((t) => t.tagId),
  };
}

const tagsFor = (isOwner: boolean) => ({
  where: isOwner ? {} : { tag: { private: false } },
  select: { tagId: true },
});

async function entries(
  ctx: CallContext,
  section: "shelf" | "likes" | undefined,
  where: Prisma.UserBookWhereInput,
  orderBy: Prisma.UserBookOrderByWithRelationInput,
) {
  const owner = ctx.params.id("userId");
  if (!(await canSee(owner, ctx.userId, section))) return [];
  const rows = await db.userBook.findMany({
    where: { ...where, userId: owner },
    orderBy,
    include: { tags: tagsFor(owner === ctx.userId) },
  });
  return rows.map((e) => shapeEntry(e, ctx));
}

const NEWEST = {
  statusChangedAt: { sort: "desc", nulls: "last" },
} as const;

const entry: Method = async (ctx) => {
  const row = await db.userBook.findUnique({
    where: {
      userId_bookId: { userId: ctx.userId, bookId: ctx.params.id("bookId") },
    },
    include: { tags: tagsFor(true) },
  });
  return row && shapeEntry(row, ctx);
};

const list: Method = async (ctx) => {
  const status = ctx.params.oneOf("status", STATUSES);
  const tagId = ctx.params.text("tagId");
  const isOwner = ctx.params.id("userId") === ctx.userId;
  return entries(
    ctx,
    "shelf",
    {
      status: status ?? { not: null },
      ...(tagId
        ? { tags: { some: { tagId, tag: isOwner ? {} : { private: false } } } }
        : {}),
    },
    NEWEST,
  );
};

const liked: Method = async (ctx) => {
  const year = ctx.params.number("year");
  const thisYear = today().getUTCFullYear();
  const likedAt = year
    ? {
        gte: startOfDay(new Date(Date.UTC(year, 0, 1))),
        lt: startOfDay(new Date(Date.UTC(year + 1, 0, 1))),
      }
    : undefined;
  return entries(
    ctx,
    "likes",
    {
      liked: true,
      ...(year === thisYear
        ? { OR: [{ likedAt }, { likedAt: null }] }
        : { likedAt }),
    },
    { likedAt: { sort: "desc", nulls: "last" } },
  );
};

const otherEdition: Method = async (ctx) => {
  const bookId = ctx.params.id("bookId");
  const ids = (await editionIds(bookId)).filter((id) => id !== bookId);
  const row = await db.userBook.findFirst({
    where: { userId: ctx.userId, bookId: { in: ids }, status: { not: null } },
    orderBy: { updatedAt: "desc" },
    include: { tags: tagsFor(true) },
  });
  return row && shapeEntry(row, ctx);
};

const readings: Method = async ({ userId, params }) => {
  const rows = await db.reading.findMany({
    where: { userId, bookId: { in: await editionIds(params.id("bookId")) } },
    orderBy: [{ number: "desc" }, { createdAt: "desc" }],
  });
  return rows.map((r) => ({
    id: r.id,
    bookId: r.bookId,
    number: r.number,
    status: r.status,
    startedAt: partial(r.startedAt, r.startPrecision),
    endedAt: partial(r.endedAt, r.endPrecision),
    endPage: r.endPage,
  }));
};

const suggestions: Method = async ({ userId, out }) => {
  const popular = await getHomePopular(18);
  const fresh = await dropOwned(
    userId,
    popular.map((p) => p.book),
    { status: { not: null } },
  );
  return fresh.slice(0, 6).map((b) => out.cover(b));
};

const finish: Method = async ({ userId, params, act }) => {
  const bookId = params.id("bookId");
  const active = params.has("startedAt")
    ? null
    : await db.reading.findFirst({
        where: { userId, bookId, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        select: { startedAt: true, startPrecision: true },
      });
  const rating = params.number("rating");
  await act(() =>
    finishBook(bookId, {
      startedAt:
        params.text("startedAt") ??
        (active
          ? (partial(active.startedAt, active.startPrecision) ?? undefined)
          : undefined),
      finishedAt: params.text("endedAt"),
      review:
        rating === undefined
          ? undefined
          : {
              rating,
              text: params.text("text"),
              spoiler: params.flag("spoiler"),
            },
    }),
  );
};

const abandon: Method = async ({ userId, params, act }) => {
  const bookId = params.id("bookId");
  const current = params.has("page")
    ? null
    : await db.userBook.findUnique({
        where: { userId_bookId: { userId, bookId } },
        select: { currentPage: true },
      });
  await act(() =>
    abandonBook(bookId, {
      page: params.number("page") ?? current?.currentPage ?? 0,
      reason: params.text("reason"),
      wantsToReturn: params.flag("wantsToReturn") ?? false,
    }),
  );
};

const progress: Method = async ({ userId, params, act }) => {
  const bookId = params.id("bookId");
  const current = await db.userBook.findUnique({
    where: { userId_bookId: { userId, bookId } },
    select: { currentPage: true, progressPercent: true, audioPosition: true },
  });
  await act(() =>
    updateProgress(bookId, {
      currentPage: params.number("page") ?? current?.currentPage ?? 0,
      percent: params.number("percent") ?? current?.progressPercent ?? 0,
      audioPosition:
        params.number("audioPosition") ?? current?.audioPosition ?? 0,
      audioLength: params.number("audioLength"),
      startedAt: params.text("startedAt"),
      pageCount: params.number("totalPages") ?? null,
    }),
  );
};

const favorite: Method = async ({ userId, params, act }) => {
  const bookId = params.id("bookId");
  const favorites = await db.userBook.findMany({
    where: { userId, favoritePosition: { not: null } },
    select: { bookId: true },
  });
  const full =
    favorites.length >= MAX_FAVORITES &&
    !favorites.some((f) => f.bookId === bookId);
  if (full) return { ok: false };
  await act(() => toggleFavorite(bookId));
  return { ok: true };
};

const readingDates = ({ params }: CallContext) => ({
  startedAt: params.text("startedAt"),
  finishedAt: params.text("endedAt"),
});

export const shelfMethods = {
  "shelf.entry": entry,
  "shelf.list": list,
  "shelf.reading": (ctx) =>
    entries(ctx, "shelf", { status: { in: ["READING", "REREADING"] } }, NEWEST),
  "shelf.favorites": (ctx) =>
    entries(
      ctx,
      undefined,
      { favoritePosition: { not: null } },
      { favoritePosition: "asc" },
    ),
  "shelf.liked": liked,
  "shelf.otherEdition": otherEdition,
  "shelf.readings": readings,
  "shelf.suggestions": suggestions,
  "shelf.start": ({ params, act }) =>
    act(() =>
      setShelfStatus(
        params.id("bookId"),
        params.flag("rereading") ? "REREADING" : "READING",
        { startedAt: params.text("startedAt") },
      ),
    ),
  "shelf.want": ({ params, act }) =>
    act(() => setShelfStatus(params.id("bookId"), "WANT")),
  "shelf.remove": ({ params, act }) =>
    act(() => setShelfStatus(params.id("bookId"), null)),
  "shelf.finish": finish,
  "shelf.abandon": abandon,
  "shelf.toggleLike": ({ params, act }) =>
    act(() => toggleBookLike(params.id("bookId"))),
  "shelf.toggleFavorite": favorite,
  "shelf.saveFavorites": ({ params, act }) =>
    act(() => saveFavorites(params.ids("bookIds"))),
  "shelf.updateProgress": progress,
  "shelf.setPageCount": ({ params, act }) =>
    act(() =>
      setPageCount(params.id("bookId"), {
        pageCount: params.number("totalPages") ?? null,
        everyone: params.flag("everyone"),
      }),
    ),
  "shelf.setFormat": ({ params, act }) =>
    act(() =>
      setReadingFormat(
        params.id("bookId"),
        params.requiredOneOf("format", FORMATS),
        { audioLength: params.number("audioLength") },
      ),
    ),
  "shelf.setTags": ({ params, act }) =>
    act(() => setBookTags(params.id("bookId"), params.ids("tagIds"))),
  "shelf.addPastReading": (ctx) =>
    ctx.act(() => addPastReading(ctx.params.id("bookId"), readingDates(ctx))),
  "shelf.editReading": (ctx) =>
    ctx.act(() => updateReading(ctx.params.id("readingId"), readingDates(ctx))),
  "shelf.deleteReading": ({ params, act }) =>
    act(() => deleteReading(params.id("readingId"))),
  "shelf.editions": async ({ params, act, out }) => {
    const found = await act(() => loadEditions(params.id("bookId")));
    return found!.editions.map((e) => ({
      bookId: out.cover(e.cover),
      onShelf: e.onShelf,
      year: e.year,
    }));
  },
  "shelf.switchEdition": ({ params, act }) =>
    act(() =>
      switchEdition(params.id("from"), params.id("to"), {
        currentPage: params.number("currentPage"),
      }),
    ),
} satisfies Record<string, Method>;

const sessions: Method = async ({ userId, params, out }) => {
  const owner = params.id("userId");
  if (!(await canSee(owner, userId, "diary"))) return [];
  const bookId = params.text("bookId");
  const rows = await db.readingSession.findMany({
    where: {
      userId: owner,
      ...(bookId ? { bookId: { in: await editionIds(bookId) } } : {}),
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    ...(params.has("limit") ? { take: params.limit(30) } : {}),
  });
  return rows.map((s) => ({
    id: s.id,
    bookId: out.book(s.bookId),
    readingId: s.readingId,
    date: partial(s.date, s.datePrecision),
    pages: s.pages,
    minutes: s.minutes,
    pageEnd: s.pageEnd,
    progressEnd: s.progressEnd,
    format: s.format,
    note: s.note,
    createdAt: iso(s.createdAt),
  }));
};

const diaryStats: Method = async ({ userId, params, out }) => {
  const owner = params.id("userId");
  const visible = await canSee(owner, userId, "diary");
  const [groups, finished] = visible
    ? await Promise.all([
        db.readingSession.groupBy({
          by: ["date", "datePrecision"],
          where: { userId: owner },
          _sum: { minutes: true, pages: true },
          _count: { _all: true },
          orderBy: { date: "asc" },
        }),
        db.reading.findMany({
          where: { userId: owner, status: "FINISHED", endedAt: { not: null } },
          select: {
            bookId: true,
            startedAt: true,
            startPrecision: true,
            endedAt: true,
            endPrecision: true,
          },
        }),
      ])
    : [[], []];
  const daily = groups.filter((g) => g.datePrecision === "DAY");
  const days = daily.map((g) => g.date);
  const total = (of: "pages" | "minutes") =>
    groups.reduce((sum, g) => sum + (g._sum[of] ?? 0), 0);
  const byWeekday = Array<number>(7).fill(0);
  for (const g of daily) byWeekday[g.date.getUTCDay()] += g._sum.pages ?? 0;
  const pages = total("pages");
  const elapsed = days.length
    ? Math.max(1, daysBetween(days[0], today()) + 1)
    : 1;
  const spans = finished
    .flatMap((r) => {
      const length = spanDays(r);
      return length == null ? [] : [{ bookId: r.bookId, days: length }];
    })
    .sort((a, b) => a.days - b.days);
  const extreme = (x: (typeof spans)[number] | undefined) =>
    x ? { bookId: out.book(x.bookId), days: x.days } : null;
  return {
    totalPages: pages,
    totalMinutes: total("minutes"),
    sessions: groups.reduce((sum, g) => sum + g._count._all, 0),
    dailyAveragePages: pages / elapsed,
    streakDays: streakFrom(days),
    bestStreak: longestStreak(days).length,
    busiestWeekday: days.length
      ? WEEKDAYS_LONG[byWeekday.indexOf(Math.max(...byWeekday))]
      : null,
    fastest: extreme(spans[0]),
    slowest: extreme(spans.at(-1)),
    days: daily.map((g) => [toISODay(g.date), g._sum.pages ?? 0]),
  };
};

const sessionInput = ({ params }: CallContext) => ({
  date: params.requiredText("date"),
  pageEnd: params.number("pageEnd"),
  percentEnd: params.number("percentEnd"),
  audioPosition: params.number("audioPosition"),
  minutes: params.requiredNumber("minutes"),
  note: params.text("note"),
  pageCount: params.number("totalPages") ?? null,
});

export const diaryMethods = {
  "diary.sessions": sessions,
  "diary.stats": diaryStats,
  "diary.add": (ctx) =>
    ctx.act(() =>
      logReadingSession(ctx.params.id("bookId"), sessionInput(ctx)),
    ),
  "diary.update": (ctx) =>
    ctx.act(() =>
      updateReadingSession(ctx.params.id("sessionId"), sessionInput(ctx)),
    ),
  "diary.delete": ({ params, act }) =>
    act(() => deleteReadingSession(params.id("sessionId"))),
} satisfies Record<string, Method>;
