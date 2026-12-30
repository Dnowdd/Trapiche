import { visibleNotices } from "../blocks";
import { db } from "../db";
import { fmtAgo } from "../dates";
import { masked } from "../hidden-books";
import { photoOf, photoSelect } from "../photos";
import { initialsOf } from "./book";

export async function getNotifications(userId: string, take = 30) {
  const [rows, unread] = await Promise.all([
    db.notification.findMany({
      where: visibleNotices(userId),
      orderBy: { createdAt: "desc" },
      take,
      include: {
        actor: { select: { name: true, handle: true, ...photoSelect } },
        review: {
          select: {
            book: { select: { id: true, title: true, hiddenAt: true } },
          },
        },
        list: {
          select: {
            id: true,
            title: true,
            visibility: true,
            hiddenAt: true,
            members: { where: { userId }, select: { userId: true } },
          },
        },
        ticket: { select: { id: true, number: true } },
        loan: {
          select: {
            person: true,
            book: { select: { id: true, title: true, hiddenAt: true } },
          },
        },
      },
    }),
    db.notification.count({
      where: { ...visibleNotices(userId), readAt: null },
    }),
  ]);
  return {
    unread,
    items: rows.map((n) => {
      const book = n.review && masked(n.review.book);
      const lent = n.loan && masked(n.loan.book);
      const list =
        n.list &&
        ((n.list.visibility === "PUBLIC" && !n.list.hiddenAt) ||
          n.list.members.length)
          ? n.list
          : null;
      const text = {
        REVIEW_LIKED: `curtiu sua resenha de ${book?.title}`,
        REVIEW_COMMENTED: `comentou na sua resenha de ${book?.title}`,
        LIST_FOLLOWED: list
          ? `começou a seguir sua lista ${list.title}`
          : "começou a seguir uma lista sua",
        LIST_MEMBER_ADDED: list
          ? `te adicionou na lista ${list.title}`
          : "te adicionou em uma lista",
        SUPPORT_REPLIED: `respondeu seu ticket #${n.ticket?.number}`,
        SUPPORT_MESSAGE: `escreveu no ticket #${n.ticket?.number}`,
        LOAN_DUE: `${lent?.title} está com ${n.loan?.person} e passou da data de devolução`,
      }[n.kind];
      const staffReply = n.kind === "SUPPORT_REPLIED";
      const loanReminder = n.kind === "LOAN_DUE";
      const href = n.loan
        ? `/book/${n.loan.book.id}#emprestimo`
        : n.ticket
          ? staffReply
            ? `/suporte/${n.ticket.id}`
            : `/admin/suporte/${n.ticket.id}`
          : book
            ? `/book/${book.id}#avaliacoes`
            : list
              ? `/lists/${list.id}`
              : `/u/${n.actor.handle}`;
      const system = staffReply || loanReminder;
      const actor = loanReminder
        ? "Lembrete"
        : staffReply
          ? "Suporte do Trapiche"
          : n.actor.name;
      return {
        id: n.id,
        actor,
        initials: system ? "TR" : initialsOf(n.actor.name),
        image: system ? null : photoOf(n.actor, userId),
        text,
        href,
        when: fmtAgo(n.createdAt),
        at: n.createdAt.toISOString(),
        unread: n.readAt === null,
      };
    }),
  };
}

export type NotificationItem = Awaited<
  ReturnType<typeof getNotifications>
>["items"][number];
