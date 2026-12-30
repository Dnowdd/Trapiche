import { db } from "./db";
import type { NotificationKind, Prisma } from "./generated/prisma/client";
import { photoSelect } from "./photos";

const SYSTEM_NOTICES: NotificationKind[] = [
  "SUPPORT_REPLIED",
  "SUPPORT_MESSAGE",
  "LOAN_DUE",
];

export function unblocked(viewerId: string | null) {
  if (!viewerId) return undefined;
  return {
    blocksMade: { none: { blockedId: viewerId } },
    blocksReceived: { none: { blockerId: viewerId } },
  } satisfies Prisma.UserWhereInput;
}

const between = (a: string, b: string): Prisma.UserBlockWhereInput => ({
  OR: [
    { blockerId: a, blockedId: b },
    { blockerId: b, blockedId: a },
  ],
});

export async function isBlocked(viewerId: string | null, userId: string) {
  if (!viewerId || viewerId === userId) return false;
  return (await db.userBlock.count({ where: between(viewerId, userId) })) > 0;
}

export async function hasBlocked(blockerId: string, blockedId: string) {
  const block = await db.userBlock.findUnique({
    where: { blockerId_blockedId: { blockerId, blockedId } },
    select: { createdAt: true },
  });
  return block != null;
}

export async function hasBlocks(viewerId: string) {
  const block = await db.userBlock.findFirst({
    where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
    select: { createdAt: true },
  });
  return block != null;
}

export async function blockedAmong(viewerId: string | null, userIds: string[]) {
  const others = [...new Set(userIds)].filter((id) => id !== viewerId);
  if (!viewerId || !others.length) return new Set<string>();
  const rows = await db.userBlock.findMany({
    where: {
      OR: [
        { blockerId: viewerId, blockedId: { in: others } },
        { blockedId: viewerId, blockerId: { in: others } },
      ],
    },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(
    rows.map((r) => (r.blockerId === viewerId ? r.blockedId : r.blockerId)),
  );
}

export const visibleNotices = (userId: string) =>
  ({
    userId,
    OR: [{ kind: { in: SYSTEM_NOTICES } }, { actor: unblocked(userId) }],
  }) satisfies Prisma.NotificationWhereInput;

export async function separate(
  tx: Prisma.TransactionClient,
  a: string,
  b: string,
) {
  const pairs = [
    { userId: a, other: b },
    { userId: b, other: a },
  ];
  await tx.listFollow.deleteMany({
    where: {
      OR: pairs.map((p) => ({ userId: p.userId, list: { ownerId: p.other } })),
    },
  });
  await tx.listMember.deleteMany({
    where: {
      role: "EDITOR",
      OR: pairs.map((p) => ({ userId: p.userId, list: { ownerId: p.other } })),
    },
  });
  await tx.notification.deleteMany({
    where: {
      kind: { notIn: SYSTEM_NOTICES },
      OR: pairs.map((p) => ({ userId: p.userId, actorId: p.other })),
    },
  });
}

export function getBlockedUsers(blockerId: string) {
  return db.userBlock.findMany({
    where: { blockerId },
    orderBy: [{ createdAt: "desc" }, { blockedId: "asc" }],
    select: {
      createdAt: true,
      blocked: { select: { name: true, handle: true, ...photoSelect } },
    },
  });
}

export type BlockedUser = Awaited<ReturnType<typeof getBlockedUsers>>[number];
