import { createHash } from "node:crypto";
import { todayISO } from "./dates";
import { db } from "./db";
import type { Prisma } from "./generated/prisma/client";

export const HOME_PICKS_MAX = 100;

export const PICK_KINDS = ["review", "list", "book"] as const;
export type PickKind = (typeof PICK_KINDS)[number];

export const HOME_SHOWS: Record<PickKind, number> = {
  review: 6,
  list: 3,
  book: 8,
};

const rank = (day: string, id: string) =>
  createHash("sha256").update(`${day}:${id}`).digest("hex");

/** The same picks all day long, a new draw at midnight in São Paulo. */
export function drawOfDay(ids: string[], limit: number, day = todayISO()) {
  return ids
    .map((id) => ({ id, rank: rank(day, id) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : 1))
    .slice(0, limit)
    .map((x) => x.id);
}

function draw(ids: (string | null)[], limit: number) {
  const picked = ids.filter((id): id is string => id != null);
  return picked.length ? drawOfDay(picked, limit) : null;
}

export async function drawReviews(
  where: Prisma.ReviewWhereInput,
  take: number,
) {
  const picks = await db.homePick.findMany({
    where: { review: where },
    select: { reviewId: true },
  });
  return draw(
    picks.map((p) => p.reviewId),
    take,
  );
}

export async function drawLists(where: Prisma.ListWhereInput, take: number) {
  const picks = await db.homePick.findMany({
    where: { list: where },
    select: { listId: true },
  });
  return draw(
    picks.map((p) => p.listId),
    take,
  );
}

export async function drawBooks(take: number) {
  const picks = await db.homePick.findMany({
    where: { book: { hiddenAt: null } },
    select: { bookId: true },
  });
  return draw(
    picks.map((p) => p.bookId),
    take,
  );
}

export const inOrder = <T extends { id: string }>(
  rows: T[],
  ids: string[] | null,
) => (ids ? rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : rows);
