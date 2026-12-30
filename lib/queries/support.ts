import { db } from "../db";
import { fmtAgo } from "../dates";
import {
  attachmentUrl,
  fmtMessageTime,
  type TicketCategoryId,
  type TicketStatusId,
} from "../support";
import type { Prisma } from "../generated/prisma/client";
import { initialsOf } from "./book";

export const messageInclude = {
  author: { select: { name: true, handle: true, image: true } },
  attachments: {
    orderBy: { createdAt: "asc" },
    select: { id: true, width: true, height: true },
  },
} as const;

type MessageRow = Awaited<
  ReturnType<
    typeof db.supportMessage.findMany<{ include: typeof messageInclude }>
  >
>[number];

export function toMessage(m: MessageRow) {
  const author = m.author?.name ?? "Trapiche";
  return {
    id: m.id,
    body: m.body,
    staff: m.staff,
    authorId: m.authorId,
    author,
    image: m.author?.image ?? null,
    initials: initialsOf(author),
    at: m.createdAt.toISOString(),
    time: fmtMessageTime(m.createdAt),
    attachments: m.attachments.map((a) => ({
      id: a.id,
      url: attachmentUrl(a.id),
      width: a.width,
      height: a.height,
    })),
  };
}

export type TicketMessage = ReturnType<typeof toMessage>;

async function messageCounts(ticketIds: string[]) {
  if (!ticketIds.length) return new Map<string, number>();
  const rows = await db.supportMessage.groupBy({
    by: ["ticketId"],
    where: { ticketId: { in: ticketIds } },
    _count: true,
  });
  return new Map(rows.map((r) => [r.ticketId, r._count]));
}

function toSummary(
  t: {
    id: string;
    number: number;
    subject: string;
    category: TicketCategoryId;
    status: TicketStatusId;
    lastMessageAt: Date;
    createdAt: Date;
  },
  messages: number,
  unread: boolean,
) {
  return {
    id: t.id,
    number: t.number,
    subject: t.subject,
    category: t.category,
    status: t.status,
    updated: fmtAgo(t.lastMessageAt),
    opened: fmtAgo(t.createdAt),
    messages,
    unread,
  };
}

export async function getMyTickets(userId: string) {
  const rows = await db.supportTicket.findMany({
    where: { userId },
    orderBy: { lastMessageAt: "desc" },
    include: {
      messages: {
        where: { staff: true },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });
  const counts = await messageCounts(rows.map((t) => t.id));
  return rows.map((t) =>
    toSummary(
      t,
      counts.get(t.id) ?? 0,
      t.messages[0] != null &&
        (t.userReadAt == null || t.messages[0].createdAt > t.userReadAt),
    ),
  );
}

export type TicketSummary = Awaited<ReturnType<typeof getMyTickets>>[number];

export const TICKETS_PAGE = 30;

function ticketSearch(query: string): Prisma.SupportTicketWhereInput {
  const q = query.trim().replace(/^[@#]/, "").slice(0, 100);
  if (!q) return {};
  const like = { contains: q, mode: "insensitive" as const };
  const number = /^\d{1,9}$/.test(q) ? Number(q) : null;
  return {
    OR: [
      { subject: like },
      { user: { OR: [{ name: like }, { handle: like }, { email: like }] } },
      { messages: { some: { body: like } } },
      ...(number === null ? [] : [{ number }]),
    ],
  };
}

export async function getStaffTickets(
  status: TicketStatusId,
  {
    page = 0,
    oldest = false,
    query = "",
    take = TICKETS_PAGE,
  }: { page?: number; oldest?: boolean; query?: string; take?: number } = {},
) {
  const order = oldest ? "asc" : "desc";
  const rows = await db.supportTicket.findMany({
    where: { status, ...ticketSearch(query) },
    orderBy: [{ lastMessageAt: order }, { number: order }],
    skip: page * take,
    take,
    include: {
      user: { select: { name: true, handle: true, image: true } },
      messages: {
        where: { staff: false },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true, body: true },
      },
    },
  });
  const counts = await messageCounts(rows.map((t) => t.id));
  return rows.map((t) => ({
    ...toSummary(
      t,
      counts.get(t.id) ?? 0,
      t.messages[0] != null &&
        (t.staffReadAt == null || t.messages[0].createdAt > t.staffReadAt),
    ),
    user: t.user,
    preview: t.messages[0]?.body.slice(0, 160) ?? "",
  }));
}

export type StaffTicketSummary = Awaited<
  ReturnType<typeof getStaffTickets>
>[number];

export async function getStaffCounts(query = "") {
  const groups = await db.supportTicket.groupBy({
    by: ["status"],
    where: ticketSearch(query),
    _count: { status: true },
  });
  const count = (s: TicketStatusId) =>
    groups.find((g) => g.status === s)?._count.status ?? 0;
  return {
    OPEN: count("OPEN"),
    ANSWERED: count("ANSWERED"),
    CLOSED: count("CLOSED"),
  };
}

export async function getTicket(id: string) {
  const t = await db.supportTicket.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          handle: true,
          email: true,
          image: true,
          createdAt: true,
          suspendedAt: true,
          _count: {
            select: {
              shelf: { where: { status: { not: null } } },
              supportTickets: true,
            },
          },
        },
      },
      messages: { orderBy: { createdAt: "asc" }, include: messageInclude },
    },
  });
  if (!t) return null;
  return {
    id: t.id,
    number: t.number,
    subject: t.subject,
    category: t.category,
    status: t.status,
    opened: fmtMessageTime(t.createdAt),
    user: t.user,
    messages: t.messages.map(toMessage),
  };
}

export type TicketDetail = NonNullable<Awaited<ReturnType<typeof getTicket>>>;

export async function newMessagesSince(ticketId: string, after: Date) {
  const [rows, ticket] = await Promise.all([
    db.supportMessage.findMany({
      where: { ticketId, createdAt: { gt: after } },
      orderBy: { createdAt: "asc" },
      include: messageInclude,
    }),
    db.supportTicket.findUnique({
      where: { id: ticketId },
      select: { status: true },
    }),
  ]);
  return { messages: rows.map(toMessage), status: ticket?.status ?? null };
}

export async function canSeeTicket(ticketUserId: string, viewerId: string) {
  if (ticketUserId === viewerId) return true;
  const viewer = await db.user.findUnique({
    where: { id: viewerId },
    select: { isAdmin: true },
  });
  return viewer?.isAdmin ?? false;
}

export async function markTicketRead(
  ticketId: string,
  userId: string,
  staff: boolean,
  delivered: TicketMessage[],
) {
  const last = delivered.at(-1);
  if (!last) return;
  const upTo = new Date(last.at);
  const field = staff ? "staffReadAt" : "userReadAt";
  await Promise.all([
    db.supportTicket.updateMany({
      where: {
        id: ticketId,
        OR: [{ [field]: null }, { [field]: { lt: upTo } }],
      },
      data: { [field]: upTo },
    }),
    db.notification.updateMany({
      where: { userId, ticketId, readAt: null, createdAt: { lte: upTo } },
      data: { readAt: new Date() },
    }),
  ]);
}
