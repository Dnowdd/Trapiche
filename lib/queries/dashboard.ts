import { db } from "../db";
import { getOpenLoans } from "./loans";
import { getChallenges } from "./challenges";
import { bookSummarySelect, toCover } from "../books";
import { fmtAgo } from "../dates";
import { normalize } from "../editions";
import type { ShelfStatus } from "../generated/prisma/client";
import { getFeaturedBooks } from "@/app/catalog";
import { getHomePopular, HOME_POPULAR } from "./home";
import { dropOwned } from "./recommendations";
import { getReadingNow, READING_PREVIEW } from "./profile";
import { recapSeason } from "../recap";
import { getGoalCard, getRecapTeaser } from "./stats";

const greetingFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "numeric",
  hourCycle: "h23",
});

const PICKS = 12;

export function greeting(now = new Date()) {
  const hour = Number(greetingFmt.format(now));
  if (hour < 5) return "Boa madrugada";
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

export async function getPicks(userId: string) {
  const [popular, featured] = await Promise.all([
    getHomePopular(18),
    getFeaturedBooks(80),
  ]);
  const seen = new Set(
    popular.slice(0, HOME_POPULAR).map((p) => normalize(p.book.title)),
  );
  const candidates = [
    ...popular.slice(HOME_POPULAR).map((p) => p.book),
    ...featured,
  ].filter((b) => {
    const title = normalize(b.title);
    if (seen.has(title)) return false;
    seen.add(title);
    return true;
  });
  const fresh = await dropOwned(userId, candidates, { status: { not: null } });
  return fresh.slice(0, PICKS);
}

export async function getDashboard(userId: string) {
  const season = recapSeason();
  const [
    user,
    readingNow,
    goal,
    goalsSet,
    recap,
    pile,
    byStatus,
    loans,
    challenges,
    tags,
  ] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        name: true,
        handle: true,
        image: true,
        bio: true,
        createdAt: true,
      },
    }),
    getReadingNow(userId, READING_PREVIEW),
    getGoalCard(userId),
    db.readingGoal.count({ where: { userId } }),
    season ? getRecapTeaser(userId, season) : null,
    db.userBook.findMany({
      where: { userId, status: "WANT" },
      orderBy: { statusChangedAt: "desc" },
      take: 6,
      include: { book: { select: bookSummarySelect } },
    }),
    db.userBook.groupBy({
      by: ["status"],
      where: { userId, status: { not: null } },
      _count: { status: true },
    }),
    getOpenLoans(userId),
    getChallenges(userId),
    db.tag.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const count = (status: ShelfStatus) =>
    byStatus.find((g) => g.status === status)?._count.status ?? 0;
  const shelfCount = byStatus.reduce((sum, g) => sum + g._count.status, 0);
  const steps = {
    photo: user.image != null,
    books: shelfCount >= 3,
    goal: goalsSet > 0,
    bio: Boolean(user.bio),
  };
  const onboarding = Object.values(steps).some((done) => !done);

  return {
    user,
    readingNow,
    recap,
    reading: { READING: count("READING"), REREADING: count("REREADING") },
    goal,
    loans,
    challenges,
    tags,
    pile: pile.map((p) => ({
      book: toCover(p.book),
      since: p.statusChangedAt ? fmtAgo(p.statusChangedAt) : null,
    })),
    shelfCount,
    steps,
    onboarding,
    picks: onboarding ? await getPicks(userId) : [],
  };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
