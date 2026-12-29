import { isBlocked } from "./blocks";
import { db } from "./db";
import type { NotificationKind } from "./generated/prisma/client";

interface Notice {
  userId: string;
  actorId: string;
  kind: NotificationKind;
  reviewId?: string;
  commentId?: string;
  listId?: string;
  ticketId?: string;
}

export async function notify(n: Notice) {
  if (n.userId === n.actorId || (await isBlocked(n.actorId, n.userId))) return;
  await db.notification.create({ data: n }).catch(() => null);
}

export async function notifyOnce(n: Omit<Notice, "commentId" | "ticketId">) {
  const { userId, actorId, kind, reviewId, listId } = n;
  const told = await db.notification.count({
    where: {
      userId,
      actorId,
      kind,
      reviewId: reviewId ?? null,
      listId: listId ?? null,
    },
  });
  if (!told) await notify(n);
}

export async function unnotify(n: Omit<Notice, "commentId">) {
  await db.notification
    .deleteMany({
      where: {
        userId: n.userId,
        actorId: n.actorId,
        kind: n.kind,
        reviewId: n.reviewId ?? null,
        listId: n.listId ?? null,
        readAt: null,
      },
    })
    .catch(() => null);
}
