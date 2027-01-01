import { cache } from "react";
import { blockedAmong, unblocked } from "../blocks";
import { db } from "../db";
import { bookSummarySelect, toCover } from "../books";
import { fmtAgo } from "../dates";
import { initialsOf } from "./book";
import { photoOf, photoSelect } from "../photos";
import { publicListWhere } from "../privacy";
import type { Prisma } from "../generated/prisma/client";

export function visibleListsWhere(
  viewerId: string | null,
): Prisma.ListWhereInput {
  if (!viewerId) return publicListWhere;
  return {
    owner: unblocked(viewerId),
    OR: [publicListWhere, { members: { some: { userId: viewerId } } }],
  };
}

export function byLine(
  owner: { name: string },
  membersCount: number,
  ownerIsViewer: boolean,
) {
  const base = ownerIsViewer ? "Você" : owner.name;
  const others = membersCount - 1;
  return others > 0 ? `${base} e + ${others}` : base;
}

export const listCardSelect = {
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
} satisfies Prisma.ListSelect;

export const listsToShow = (viewerId: string | null) =>
  ({
    ...publicListWhere,
    items: { some: { book: { hiddenAt: null } } },
    owner: unblocked(viewerId),
  }) satisfies Prisma.ListWhereInput;

export const MOST_FOLLOWED = [
  { followers: { _count: "desc" } },
  { updatedAt: "desc" },
  { id: "asc" },
] satisfies Prisma.ListOrderByWithRelationInput[];

export const toListCard = (
  l: Prisma.ListGetPayload<{ select: typeof listCardSelect }>,
  photosFor: string | null,
) => ({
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
});

export type ListCardData = ReturnType<typeof toListCard>;

const LISTS_PER_PAGE = 24;

export const getPublicLists = cache(async function getPublicLists(
  viewerId: string | null,
  page: number,
) {
  const where = listsToShow(viewerId);
  const [rows, total] = await Promise.all([
    db.list.findMany({
      where,
      orderBy: MOST_FOLLOWED,
      skip: (page - 1) * LISTS_PER_PAGE,
      take: LISTS_PER_PAGE,
      select: listCardSelect,
    }),
    db.list.count({ where }),
  ]);
  return {
    items: rows.map((l) => toListCard(l, viewerId)),
    total,
    pages: Math.max(1, Math.ceil(total / LISTS_PER_PAGE)),
  };
});

export const getListPage = cache(async function getListPage(
  id: string,
  viewerId: string | null,
) {
  const list = await db.list.findFirst({
    where: { id, ...visibleListsWhere(viewerId) },
    include: {
      owner: { select: { name: true, handle: true, ...photoSelect } },
      members: {
        orderBy: { createdAt: "asc" },
        include: {
          user: { select: { name: true, handle: true, ...photoSelect } },
        },
      },
      items: {
        orderBy: { createdAt: "desc" },
        include: {
          book: { select: bookSummarySelect },
          addedBy: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!list) return null;

  const me = viewerId
    ? list.members.find((m) => m.userId === viewerId)
    : undefined;
  const [followers, follow, blocked] = await Promise.all([
    db.listFollow.count({ where: { listId: id } }),
    viewerId && !me
      ? db.listFollow.findUnique({
          where: { listId_userId: { listId: id, userId: viewerId } },
        })
      : null,
    blockedAmong(
      viewerId,
      list.items.flatMap((i) => i.addedBy?.id ?? []),
    ),
  ]);

  return {
    id: list.id,
    title: list.title,
    note: list.note,
    visibility: list.visibility,
    hidden: list.hiddenAt != null,
    updated: fmtAgo(list.updatedAt),
    owner: {
      id: list.owner.id,
      name: list.owner.name,
      handle: list.owner.handle,
      image: photoOf(list.owner, viewerId),
      initials: initialsOf(list.owner.name),
    },
    by: byLine(list.owner, list.members.length, list.ownerId === viewerId),
    followers,
    members: list.members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      handle: m.user.handle,
      initials: initialsOf(m.user.name),
      image: photoOf(m.user, viewerId),
      role: m.role,
    })),
    items: list.items.map((i) => ({
      book: toCover(i.book),
      addedBy: i.addedBy && !blocked.has(i.addedBy.id) ? i.addedBy.name : null,
      when: fmtAgo(i.createdAt),
    })),
    viewer: {
      loggedIn: viewerId != null,
      isOwner: list.ownerId === viewerId,
      isMember: Boolean(me),
      pinned: me?.pinned ?? false,
      following: follow != null,
    },
  };
});

export type ListPageData = NonNullable<Awaited<ReturnType<typeof getListPage>>>;
