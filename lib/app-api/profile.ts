import {
  deleteAccount,
  removeAvatar,
  updateEmailPreferences,
  updatePrivacy,
  updateProfile,
  uploadAvatar,
} from "../actions/profile";
import { blockUser, unblockUser } from "../actions/blocks";
import { setReadingGoal } from "../actions/goals";
import { assistantEnabled, dailyMessagesFor } from "../assistant/config";
import { categoryLabels } from "../categories";
import { today } from "../dates";
import { cleanAuthor } from "../editions";
import { ApiError } from "../api/http";
import { getBlockedUsers, hasBlocked, isBlocked } from "../blocks";
import { db } from "../db";
import { privacySelect } from "../privacy";
import { visibleListsWhere } from "../queries/lists";
import { findHandle } from "../queries/profile";
import { getRetroStats } from "../queries/retro-stats";
import {
  getGoal,
  getRetrospective,
  periodReadings,
  periodSessions,
} from "../queries/stats";
import { canSee, iso, type CallContext, type Method } from "./context";
import { unreadNotifications } from "./inbox";

const EMPTY_COUNTS = {
  WANT: 0,
  READING: 0,
  READ: 0,
  REREADING: 0,
  ABANDONED: 0,
};

function ranked<T>(values: T[], take = Infinity) {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, take);
}

const me: Method = async ({ userId, out }) => {
  const [{ createdAt, ...user }, usage, unread] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        createdAt: true,
        email: true,
        emailVerified: true,
        isAdmin: true,
        monthlyDigest: true,
        inactivityReminder: true,
        assistantShareData: true,
      },
    }),
    db.assistantUsage.findUnique({
      where: { userId_day: { userId, day: today() } },
      select: { messages: true },
    }),
    unreadNotifications(userId),
  ]);
  return {
    id: out.user(userId),
    ...user,
    unread,
    assistant: {
      enabled: assistantEnabled(),
      remaining: Math.max(
        0,
        dailyMessagesFor(createdAt) - (usage?.messages ?? 0),
      ),
    },
  };
};

async function reader({ userId, out }: CallContext, id: string | undefined) {
  if (!id) return null;
  if (await hasBlocked(userId, id)) return out.blockedUser(id);
  return (await isBlocked(userId, id)) ? null : out.user(id);
}

const byId: Method = async (ctx) => {
  const user = await db.user.findFirst({
    where: { id: ctx.params.id("userId"), suspendedAt: null },
    select: { id: true },
  });
  return reader(ctx, user?.id);
};

const byHandle: Method = async (ctx) => {
  const handle = await findHandle(ctx.params.id("handle"), ctx.userId);
  const user = handle
    ? await db.user.findUnique({ where: { handle }, select: { id: true } })
    : null;
  return reader(ctx, user?.id);
};

const blocked: Method = async ({ userId, out }) =>
  (await getBlockedUsers(userId)).map((b) => ({
    userId: out.blockedUser(b.blocked.id),
    createdAt: iso(b.createdAt),
  }));

const firstSteps: Method = async ({ userId }) => {
  const [user, booksOnShelf, goals] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { image: true, bio: true },
    }),
    db.userBook.count({ where: { userId, status: { not: null } } }),
    db.readingGoal.count({ where: { userId } }),
  ]);
  return {
    booksOnShelf,
    hasPhoto: user.image != null,
    hasGoal: goals > 0,
    hasBio: Boolean(user.bio),
  };
};

const goal: Method = async ({ userId, params }) => {
  const owner = params.id("userId");
  const year = params.number("year") ?? today().getUTCFullYear();
  if (!(await canSee(owner, userId, "goal")))
    return { year, target: null, done: 0 };
  const { target, done } = await getGoal(owner, year);
  return { year, target, done };
};

const activity: Method = async ({ userId, params, out }) => {
  const owner = params.id("userId");
  if (!(await canSee(owner, userId, "activity"))) return [];
  const rows = await db.activity.findMany({
    where: {
      userId: owner,
      OR: [{ listId: null }, { list: visibleListsWhere(userId) }],
    },
    orderBy: { createdAt: "desc" },
    take: params.limit(8),
  });
  return rows.map((a) => ({
    kind: a.kind,
    userId: out.user(a.userId),
    bookId: a.bookId && out.book(a.bookId),
    listId: a.listId,
    rating: a.rating,
    days: a.days,
    createdAt: iso(a.createdAt),
  }));
};

const statusCounts: Method = async ({ userId, params }) => {
  const owner = params.id("userId");
  if (!(await canSee(owner, userId, "shelf"))) return EMPTY_COUNTS;
  const groups = await db.userBook.groupBy({
    by: ["status"],
    where: { userId: owner, status: { not: null } },
    _count: { status: true },
  });
  return {
    ...EMPTY_COUNTS,
    ...Object.fromEntries(groups.map((g) => [g.status, g._count.status])),
  };
};

const retrospective: Method = async ({ userId, params, out }) => {
  const owner = params.id("userId");
  const year = params.requiredNumber("year");
  const month = params.number("month");
  if (
    !Number.isInteger(year) ||
    year < 1900 ||
    year > today().getUTCFullYear() + 1 ||
    (month !== undefined &&
      !(Number.isInteger(month) && month > 0 && month < 13))
  )
    throw new ApiError(400, "invalid_parameter", "Período inválido.");
  if (!(await canSee(owner, userId, "diary")))
    throw new ApiError(403, "forbidden", "Este leitor não mostra o diário.");

  const [retro, stats, readings, sessions] = await Promise.all([
    getRetrospective(owner, year, month),
    getRetroStats(owner, year, month),
    periodReadings(owner, year, month),
    periodSessions(owner, year, month),
  ]);
  const finished = readings
    .flatMap((r) => (r.endedAt ? [{ r, on: r.endedAt }] : []))
    .sort((a, b) => b.on.getTime() - a.on.getTime());
  const months = Array.from({ length: 12 }, (_, i): string[] =>
    finished
      .filter(
        ({ r, on }) => on.getUTCMonth() === i && r.endPrecision !== "YEAR",
      )
      .map(({ r }) => out.book(r.bookId)),
  );
  const formats = await db.userBook.findMany({
    where: { userId: owner, bookId: { in: readings.map((r) => r.bookId) } },
    select: { format: true },
  });
  const pagesByMonth = Array<number>(12).fill(0);
  for (const s of sessions)
    if (s.datePrecision !== "YEAR")
      pagesByMonth[s.date.getUTCMonth()] += s.pages;
  const highlight = (h: typeof retro.highlights.favorite) =>
    h && { bookId: out.cover(h.book), rating: h.rating, detail: h.detail };

  return {
    label: retro.label,
    years: retro.years,
    lastMonth: retro.lastMonth,
    totals: { ...retro.totals, sessions: sessions.length },
    averageRating: stats.average,
    ratings: stats.ratings,
    highlights: {
      favorite: highlight(retro.highlights.favorite),
      mostTime: highlight(retro.highlights.mostTime),
      longest: highlight(retro.highlights.longest),
      fastest: highlight(retro.highlights.fastest),
    },
    shelf: finished.map(({ r }) => out.book(r.bookId)),
    months,
    pagesByMonth,
    authors: ranked(
      readings.flatMap((r) =>
        r.book.authors[0] ? [cleanAuthor(r.book.authors[0])] : [],
      ),
      4,
    ),
    genres: ranked(
      readings.flatMap((r) => categoryLabels(r.book.categories)),
      4,
    ),
    languages: stats.languages.map((s) => [s.label, s.count]),
    decades: stats.decades.map((s) => [s.label, s.count]),
    formats: ranked(formats.map((f) => f.format)),
  };
};

const setPrivacy: Method = async ({ userId, params, act }) => {
  const current = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: privacySelect,
  });
  await act(() =>
    updatePrivacy({
      profileVisibility:
        params.oneOf("profileVisibility", ["PUBLIC", "MEMBERS", "PRIVATE"]) ??
        current.profileVisibility,
      photoVisibility:
        params.oneOf("photoVisibility", ["PUBLIC", "MEMBERS", "PRIVATE"]) ??
        current.photoVisibility,
      searchIndexing: params.flag("searchIndexing") ?? current.searchIndexing,
      showShelf: params.flag("showShelf") ?? current.showShelf,
      showDiary: params.flag("showDiary") ?? current.showDiary,
      showActivity: params.flag("showActivity") ?? current.showActivity,
      showLikes: params.flag("showLikes") ?? current.showLikes,
      showGoal: params.flag("showGoal") ?? current.showGoal,
      showCity: params.flag("showCity") ?? current.showCity,
    }),
  );
};

const setEmails: Method = async ({ userId, params, act }) => {
  const current = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { monthlyDigest: true, inactivityReminder: true },
  });
  await act(() =>
    updateEmailPreferences({
      monthlyDigest: params.flag("monthlyDigest") ?? current.monthlyDigest,
      inactivityReminder:
        params.flag("inactivityReminder") ?? current.inactivityReminder,
    }),
  );
};

export const profileMethods = {
  "me.get": me,
  "me.firstSteps": firstSteps,
  "me.setGoal": ({ params, act }) =>
    act(() =>
      setReadingGoal(
        params.number("year") ?? today().getUTCFullYear(),
        params.requiredNumber("target"),
      ),
    ),
  "me.update": ({ params, act }) =>
    act(() =>
      updateProfile({
        name: params.requiredText("name"),
        handle: params.requiredText("handle"),
        city: params.text("city"),
        bio: params.text("bio"),
      }),
    ),
  "me.setPhoto": ({ form, act }) =>
    act(() => uploadAvatar(form ?? new FormData())),
  "me.removePhoto": ({ act }) => act(removeAvatar),
  "me.setPrivacy": setPrivacy,
  "me.setEmails": setEmails,
  "me.delete": ({ params, act }) =>
    act(() => deleteAccount(params.requiredText("handle"))),
  "users.byId": byId,
  "users.byHandle": byHandle,
  "users.block": ({ params, act }) => act(() => blockUser(params.id("userId"))),
  "users.unblock": ({ params, act }) =>
    act(() => unblockUser(params.id("userId"))),
  "users.blocked": blocked,
  "users.goal": goal,
  "users.activity": activity,
  "users.statusCounts": statusCounts,
  "users.retrospective": retrospective,
} satisfies Record<string, Method>;
