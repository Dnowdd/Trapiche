import { isBlocked } from "./blocks";
import { db } from "./db";
import { appUrl } from "./emails/layout";
import type { NotificationKind } from "./generated/prisma/client";
import { queuePushes, type Push } from "./push";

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
  const created = await db.notification
    .create({ data: n, select: { id: true } })
    .catch(() => null);
  if (created) queuePushes(() => noticePush(n, created.id));
}

async function noticePush(n: Notice, id: string): Promise<Push[]> {
  if (n.kind !== "REVIEW_COMMENTED" && n.kind !== "LIST_MEMBER_ADDED")
    return [];
  const row = await db.notification.findUnique({
    where: { id },
    select: {
      actor: { select: { name: true } },
      review: {
        select: { bookId: true, book: { select: { title: true } } },
      },
      list: { select: { title: true } },
    },
  });
  if (!row) return [];
  const base = { userId: n.userId, tag: id };
  if (row.review)
    return [
      {
        ...base,
        title: `${row.actor.name} comentou na sua resenha`,
        body: row.review.book.title,
        data: { kind: n.kind, notification: id, book: row.review.bookId },
      },
    ];
  if (row.list)
    return [
      {
        ...base,
        title: `${row.actor.name} convidou você para uma lista`,
        body: row.list.title,
        data: { kind: n.kind, notification: id, list: n.listId! },
      },
    ];
  return [];
}

export function pushTicket(
  userIds: string[],
  ticketId: string,
  kind: "SUPPORT_REPLIED" | "SUPPORT_MESSAGE",
) {
  queuePushes(async () => {
    const ticket = await db.supportTicket.findUnique({
      where: { id: ticketId },
      select: { number: true, subject: true },
    });
    if (!ticket) return [];
    const replied = kind === "SUPPORT_REPLIED";
    return userIds.map((userId): Push => ({
      userId,
      title: replied ? "O suporte respondeu você" : "Nova mensagem no suporte",
      body: `Ticket #${ticket.number}: ${ticket.subject}`,
      tag: `ticket-${ticketId}`,
      data: replied
        ? { kind, ticket: String(ticket.number) }
        : { kind, url: appUrl(`/admin/suporte/${ticketId}`) },
    }));
  });
}

export interface DueLoan {
  userId: string;
  person: string;
  title: string;
}

export function pushDueLoans(loans: DueLoan[]) {
  const byReader = Map.groupBy(loans, (l) => l.userId);
  queuePushes(async () =>
    [...byReader].map(([userId, mine]) => ({
      userId,
      title: "Hora de pedir de volta",
      body:
        mine.length === 1
          ? `${mine[0].title} está com ${mine[0].person} e passou da data de devolução.`
          : `${mine.length} livros emprestados passaram da data de devolução.`,
      tag: "loans",
      data: { kind: "LOAN_DUE" },
    })),
  );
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
