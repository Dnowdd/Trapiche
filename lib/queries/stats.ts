import { cache } from "react";
import { db } from "../db";
import { bookSummarySelect, toCover } from "../books";
import { categoryLabels } from "../categories";
import { cleanAuthor } from "../editions";
import {
  dayOf,
  daysBetween,
  fmtDayShort,
  longestStreak,
  MONTHS_LONG,
  spanDays,
  startOfDay,
  today,
  toISODay,
} from "../dates";
import { ratingsByWork, workOf } from "./ratings";

export function rangeOf(year: number, month?: number) {
  const from = new Date(Date.UTC(year, month ? month - 1 : 0, 1));
  const to = month
    ? new Date(Date.UTC(year, month, 1))
    : new Date(Date.UTC(year + 1, 0, 1));
  return { from, to };
}

const instants = ({ from, to }: { from: Date; to: Date }) => ({
  gte: startOfDay(from),
  lt: startOfDay(to),
});

export function finishedWhere(userId: string, year: number, month?: number) {
  const { from, to } = rangeOf(year, month);
  return {
    userId,
    status: "FINISHED" as const,
    OR: [
      {
        endedAt: { gte: from, lt: to },
        ...(month ? { endPrecision: { not: "YEAR" as const } } : {}),
      },
      {
        endedAt: null,
        activities: {
          some: {
            kind: "FINISHED" as const,
            createdAt: instants({ from, to }),
          },
        },
      },
    ],
  };
}

export function finishedCount(userId: string, year: number) {
  return db.reading.count({ where: finishedWhere(userId, year) });
}

export async function getGoal(userId: string, year: number) {
  const [goal, done] = await Promise.all([
    db.readingGoal.findUnique({ where: { userId_year: { userId, year } } }),
    finishedCount(userId, year),
  ]);
  const now = today();
  const current = now.getUTCFullYear() === year;
  const { from, to } = rangeOf(year);
  const elapsed = current
    ? (daysBetween(from, now) + 1) / daysBetween(from, to)
    : year < now.getUTCFullYear()
      ? 1
      : 0;
  const target = goal?.target ?? null;
  const expected = target ? Math.floor(target * elapsed) : null;
  return {
    year,
    target,
    done,
    current,
    pct: target ? Math.min(100, Math.round((done / target) * 100)) : 0,
    pace: target && expected != null ? done - expected : null,
  };
}

export type GoalData = Awaited<ReturnType<typeof getGoal>>;

function top<T extends string>(values: T[], n: number) {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, count]) => ({ name, count }));
}

export const finishActivity = {
  where: { kind: "FINISHED" },
  orderBy: { createdAt: "desc" },
  take: 1,
  select: { createdAt: true },
} as const;

export function finishedOn(r: {
  endedAt: Date | null;
  activities: { createdAt: Date }[];
}) {
  return (
    r.endedAt ?? (r.activities[0] ? dayOf(r.activities[0].createdAt) : null)
  );
}

export const periodReadings = cache(
  async (userId: string, year: number, month?: number) => {
    const readings = await db.reading.findMany({
      where: finishedWhere(userId, year, month),
      include: {
        book: {
          select: {
            ...bookSummarySelect,
            categories: true,
            language: true,
            publishedDate: true,
          },
        },
        activities: finishActivity,
      },
    });
    const logged = await db.readingSession.groupBy({
      by: ["readingId"],
      where: { userId, readingId: { in: readings.map((r) => r.id) } },
    });
    const withSessions = new Set(logged.map((s) => s.readingId));
    return readings.map((r) => ({ ...r, logged: withSessions.has(r.id) }));
  },
);

export const periodSessions = cache(
  (userId: string, year: number, month?: number) => {
    const { from, to } = rangeOf(year, month);
    return db.readingSession.findMany({
      where: {
        userId,
        date: { gte: from, lt: to },
        ...(month ? { datePrecision: { not: "YEAR" as const } } : {}),
      },
      select: {
        bookId: true,
        date: true,
        datePrecision: true,
        pages: true,
        minutes: true,
      },
    });
  },
);

function busiestBook(sessions: { bookId: string; minutes: number }[]) {
  const minutes = new Map<string, number>();
  for (const s of sessions)
    minutes.set(s.bookId, (minutes.get(s.bookId) ?? 0) + s.minutes);
  let best: { bookId: string; minutes: number } | null = null;
  for (const [bookId, total] of minutes)
    if (!best || total > best.minutes) best = { bookId, minutes: total };
  return best;
}

export async function getRetrospective(
  userId: string,
  year: number,
  month?: number,
) {
  const { from, to } = rangeOf(year, month);
  const [readings, sessions, abandoned, reviewsWritten, first] =
    await Promise.all([
      periodReadings(userId, year, month),
      periodSessions(userId, year, month),
      db.reading.count({
        where: {
          userId,
          status: "ABANDONED",
          endedAt: { gte: from, lt: to },
        },
      }),
      db.review.count({
        where: { userId, createdAt: instants({ from, to }) },
      }),
      db.reading.aggregate({
        where: { userId },
        _min: { createdAt: true, startedAt: true, endedAt: true },
      }),
    ]);

  const bookIds = [...new Set(readings.map((r) => r.bookId))];
  const busiest = busiestBook(sessions);
  const [mostTimeBook, finishes] = await Promise.all([
    busiest &&
      db.book.findUnique({
        where: { id: busiest.bookId },
        select: bookSummarySelect,
      }),
    db.reading.findMany({
      where: { userId, status: "FINISHED", bookId: { in: bookIds } },
      select: { bookId: true, number: true },
    }),
  ]);
  const ratings = await ratingsByWork(userId, [
    ...readings.map((r) => r.book),
    ...(mostTimeBook ? [mostTimeBook] : []),
  ]);
  const firstFinish = new Map<string, number>();
  for (const f of finishes)
    firstFinish.set(
      f.bookId,
      Math.min(f.number, firstFinish.get(f.bookId) ?? Infinity),
    );

  const books = readings
    .map((r) => ({
      reading: r,
      date: finishedOn(r),
      rating: ratings.get(workOf(r.book)) ?? null,
      days: spanDays(r),
      reread: r.number > (firstFinish.get(r.bookId) ?? 0),
    }))
    .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));

  const unloggedPages = (list: typeof books) =>
    list.reduce(
      (s, b) => s + (b.reading.logged ? 0 : (b.reading.book.pageCount ?? 0)),
      0,
    );
  const pages =
    sessions.reduce((s, x) => s + x.pages, 0) + unloggedPages(books);
  const minutes = sessions.reduce((s, x) => s + x.minutes, 0);
  const sessionDays = sessions
    .filter((s) => s.datePrecision === "DAY")
    .map((s) => s.date);
  const readingDays = new Set(sessionDays.map(toISODay)).size;

  const rated = books.filter((b) => b.rating != null);
  const favorite = rated.sort((a, b) => b.rating! - a.rating!)[0] ?? null;
  const longest =
    [...books].sort(
      (a, b) =>
        (b.reading.book.pageCount ?? 0) - (a.reading.book.pageCount ?? 0),
    )[0] ?? null;
  const fastest =
    books.filter((b) => b.days != null).sort((a, b) => a.days! - b.days!)[0] ??
    null;

  const months = month
    ? null
    : MONTHS_LONG.map((name, i) => {
        const inMonth = books.filter(
          (b) =>
            b.date &&
            b.date.getUTCMonth() === i &&
            !(b.reading.endedAt && b.reading.endPrecision === "YEAR"),
        );
        const monthSessions = sessions.filter(
          (s) => s.datePrecision !== "YEAR" && s.date.getUTCMonth() === i,
        );
        return {
          month: i + 1,
          name,
          books: inMonth.length,
          pages:
            monthSessions.reduce((s, x) => s + x.pages, 0) +
            unloggedPages(inMonth),
          minutes: monthSessions.reduce((s, x) => s + x.minutes, 0),
          covers: inMonth.slice(0, 3).map((b) => toCover(b.reading.book)),
        };
      });

  const now = today();
  const { createdAt, startedAt, endedAt } = first._min;
  const startYear = Math.min(
    now.getUTCFullYear(),
    ...[createdAt && dayOf(createdAt), startedAt, endedAt]
      .filter((d): d is Date => d != null)
      .map((d) => d.getUTCFullYear()),
  );

  const pick = (b: (typeof books)[number] | null, extra?: string) =>
    b
      ? {
          book: toCover(b.reading.book),
          rating: b.rating,
          detail: extra ?? null,
        }
      : null;

  return {
    year,
    month: month ?? null,
    label: month ? `${MONTHS_LONG[month - 1]} de ${year}` : String(year),
    years: Array.from(
      { length: now.getUTCFullYear() - startYear + 1 },
      (_, i) => now.getUTCFullYear() - i,
    ),
    lastMonth:
      year === now.getUTCFullYear()
        ? now.getUTCMonth() + 1
        : year < now.getUTCFullYear()
          ? 12
          : 0,
    totals: {
      books: books.length,
      pages,
      minutes,
      readingDays,
      streak: longestStreak(sessionDays).length,
      abandoned,
      reviews: reviewsWritten,
      rereads: books.filter((b) => b.reread).length,
    },
    books: books.map((b) => ({
      ...toCover(b.reading.book),
      rating: b.rating,
      when:
        b.date && !(b.reading.endedAt && b.reading.endPrecision !== "DAY")
          ? fmtDayShort(b.date)
          : null,
      reread: b.reread,
    })),
    authors: top(
      books.flatMap((b) =>
        b.reading.book.authors[0]
          ? [cleanAuthor(b.reading.book.authors[0])]
          : [],
      ),
      3,
    ),
    genres: top(
      books.flatMap((b) => categoryLabels(b.reading.book.categories)),
      3,
    ),
    highlights: {
      favorite: pick(favorite),
      mostTime:
        busiest && mostTimeBook
          ? {
              book: toCover(mostTimeBook),
              rating: ratings.get(workOf(mostTimeBook)) ?? null,
              detail: fmtMinutes(busiest.minutes),
            }
          : null,
      longest: longest?.reading.book.pageCount
        ? pick(
            longest,
            `${longest.reading.book.pageCount.toLocaleString("pt-BR")} páginas`,
          )
        : null,
      fastest: fastest
        ? pick(
            fastest,
            `${fastest.days} ${fastest.days === 1 ? "dia" : "dias"}`,
          )
        : null,
    },
    months,
  };
}

export type Retrospective = Awaited<ReturnType<typeof getRetrospective>>;

export function fmtMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
}

export const fmtHours = (minutes: number) =>
  minutes < 600
    ? fmtMinutes(minutes)
    : `${Math.round(minutes / 60).toLocaleString("pt-BR")}h`;
