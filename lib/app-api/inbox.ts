import { markNotificationsRead } from "../actions/notifications";
import {
  openTicket,
  sendSupportMessage,
  setTicketClosed,
} from "../actions/support";
import { ApiError } from "../api/http";
import { visibleNotices } from "../blocks";
import { db } from "../db";
import type { Prisma } from "../generated/prisma/client";
import { forgetDevice, registerDevice } from "../push";
import { getSession } from "../session";
import {
  getMyTickets,
  getTicket,
  markTicketRead,
  type TicketMessage,
} from "../queries/support";
import { iso, type CallContext, type Method } from "./context";

// The app has no staff area, so staff notices would lead nowhere.
const inApp = (userId: string): Prisma.NotificationWhereInput => ({
  ...visibleNotices(userId),
  kind: { not: "SUPPORT_MESSAGE" },
});

export const unreadNotifications = (userId: string) =>
  db.notification.count({ where: { ...inApp(userId), readAt: null } });

const SYSTEM = ["SUPPORT_REPLIED", "LOAN_DUE"];

const notifications: Method = async ({ userId, out }) => {
  const rows = await db.notification.findMany({
    where: inApp(userId),
    orderBy: { createdAt: "desc" },
    take: 60,
    include: {
      review: { select: { bookId: true } },
      list: {
        select: {
          id: true,
          visibility: true,
          hiddenAt: true,
          members: { where: { userId }, select: { userId: true } },
        },
      },
      ticket: { select: { number: true } },
      loan: { select: { person: true, bookId: true } },
    },
  });
  return rows.map((n) => {
    const bookId = n.review?.bookId ?? n.loan?.bookId;
    const listVisible =
      n.list &&
      ((n.list.visibility === "PUBLIC" && !n.list.hiddenAt) ||
        n.list.members.length > 0);
    return {
      id: n.id,
      kind: n.kind,
      actorId: out.user(SYSTEM.includes(n.kind) ? userId : n.actorId),
      bookId: bookId ? out.book(bookId) : null,
      listId: listVisible ? n.listId : null,
      ticketNumber: n.ticket?.number ?? null,
      loanId: n.loanId,
      person: n.loan?.person ?? null,
      readAt: iso(n.readAt),
      createdAt: iso(n.createdAt),
    };
  });
};

const shapeMessage = (m: TicketMessage) => ({
  id: m.id,
  staff: m.staff,
  body: m.body,
  createdAt: m.at,
  attachments: m.attachments.map(({ url, width, height }) => ({
    url,
    width,
    height,
  })),
});

async function ownTicketId({ userId, params }: CallContext) {
  const ticket = await db.supportTicket.findFirst({
    where: { number: params.requiredNumber("number"), userId },
    select: { id: true },
  });
  if (!ticket) throw new ApiError(404, "not_found", "Ticket não encontrado.");
  return ticket.id;
}

const ticket: Method = async (ctx) => {
  const detail = await getTicket(await ownTicketId(ctx));
  if (!detail) return null;
  await markTicketRead(detail.id, ctx.userId, false, detail.messages);
  return {
    number: detail.number,
    subject: detail.subject,
    category: detail.category,
    status: detail.status,
    unread: false,
    messages: detail.messages.map(shapeMessage),
  };
};

const tickets: Method = async ({ userId }) => {
  const mine = await getMyTickets(userId);
  const last = await db.supportMessage.findMany({
    where: { ticketId: { in: mine.map((t) => t.id) } },
    orderBy: { createdAt: "desc" },
    distinct: ["ticketId"],
    select: {
      id: true,
      ticketId: true,
      staff: true,
      body: true,
      createdAt: true,
    },
  });
  const lastOf = new Map(last.map((m) => [m.ticketId, m]));
  return mine.map((t) => {
    const message = lastOf.get(t.id);
    return {
      number: t.number,
      subject: t.subject,
      category: t.category,
      status: t.status,
      unread: t.unread,
      messages: message
        ? [
            {
              id: message.id,
              staff: message.staff,
              body: message.body,
              createdAt: iso(message.createdAt),
              attachments: [],
            },
          ]
        : [],
    };
  });
};

async function sessionId() {
  const id = (await getSession())?.session.id;
  if (!id) throw new ApiError(401, "unauthenticated", "Entre na sua conta.");
  return id;
}

const registerPush: Method = async ({ params }) => {
  await registerDevice(params.id("installationId"), await sessionId());
};

export const inboxMethods = {
  "push.register": registerPush,
  "push.unregister": async () => forgetDevice(await sessionId()),
  "notifications.list": notifications,
  "notifications.readAll": ({ act }) =>
    act(() => markNotificationsRead(new Date().toISOString())),
  "notifications.read": async ({ userId, params }) => {
    await db.notification.updateMany({
      where: { id: params.id("notificationId"), userId, readAt: null },
      data: { readAt: new Date() },
    });
  },
  "support.tickets": tickets,
  "support.ticket": ticket,
  "support.open": async ({ params, form, act }) => {
    const created = await act(() =>
      openTicket(
        {
          subject: params.requiredText("subject"),
          category: params.requiredOneOf("category", [
            "ACCOUNT",
            "BUG",
            "BOOK_DATA",
            "SUGGESTION",
            "OTHER",
          ]),
          body: params.requiredText("message"),
        },
        form ?? undefined,
      ),
    );
    return db.supportTicket.findUniqueOrThrow({
      where: { id: created!.id },
      select: { number: true },
    });
  },
  "support.send": async (ctx) => {
    const id = await ownTicketId(ctx);
    await ctx.act(() =>
      sendSupportMessage(
        id,
        ctx.params.text("message") ?? "",
        ctx.form ?? undefined,
      ),
    );
  },
  "support.close": async (ctx) => {
    const id = await ownTicketId(ctx);
    await ctx.act(() => setTicketClosed(id, true));
  },
} satisfies Record<string, Method>;
