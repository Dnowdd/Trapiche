"use server";

import { alertTicket } from "../admin-alerts";
import { db } from "../db";
import { fail, withUser } from "./result";
import { rateLimited } from "../rate-limit";
import { sendSupportReply } from "../emails/send";
import { appUrl } from "../emails/layout";
import {
  markTicketRead,
  messageInclude,
  newMessagesSince,
  toMessage,
} from "../queries/support";
import { imageType } from "../image-type";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENTS_MAX,
  ATTACHMENTS_MAX_PER_DAY,
  ATTACHMENTS_MAX_TOTAL_BYTES,
  MESSAGE_MAX,
  OPEN_TICKETS_MAX,
  SUBJECT_MAX,
  TICKET_CATEGORIES,
  type TicketCategoryId,
} from "../support";
import { lockUser, type Tx } from "../shelf";
import { pushTicket } from "../notifications";

async function access(ticketId: string, userId: string) {
  const [ticket, viewer] = await Promise.all([
    db.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true, userId: true, status: true },
    }),
    db.user.findUnique({ where: { id: userId }, select: { isAdmin: true } }),
  ]);
  if (!ticket) fail("Ticket não encontrado.", "not_found");
  const owner = ticket.userId === userId;
  const admin = viewer?.isAdmin ?? false;
  if (!owner && !admin) fail("Ticket não encontrado.", "not_found");
  return { ticket, owner, staff: admin && !owner };
}

async function requireRoom(userId: string, files: File[]) {
  if (!files.length) return;
  const mine = { message: { authorId: userId, staff: false } };
  const [total, today] = await Promise.all([
    db.supportAttachment.aggregate({ where: mine, _sum: { size: true } }),
    db.supportAttachment.count({
      where: { ...mine, createdAt: { gt: new Date(Date.now() - 86_400_000) } },
    }),
  ]);
  if (today + files.length > ATTACHMENTS_MAX_PER_DAY)
    fail(
      `Dá pra enviar até ${ATTACHMENTS_MAX_PER_DAY} imagens por dia no suporte. Mande o resto amanhã ou descreva por texto.`,
    );
  const bytes = files.reduce((sum, file) => sum + file.size, 0);
  if ((total._sum.size ?? 0) + bytes > ATTACHMENTS_MAX_TOTAL_BYTES)
    fail(
      "Você já enviou muitas imagens para o suporte. Descreva o problema por texto.",
    );
}

async function readAttachments(userId: string, form?: FormData, staff = false) {
  const files = (form?.getAll("file") ?? []).filter(
    (f): f is File => f instanceof File && f.size > 0,
  );
  if (files.length > ATTACHMENTS_MAX)
    fail(`Dá pra anexar até ${ATTACHMENTS_MAX} imagens por mensagem.`);
  if (!staff) await requireRoom(userId, files);
  const widths = form?.getAll("width") ?? [];
  const heights = form?.getAll("height") ?? [];
  return Promise.all(
    files.map(async (file, i) => {
      if (file.size > ATTACHMENT_MAX_BYTES)
        fail("Uma das imagens ficou grande demais.");
      const data = new Uint8Array(await file.arrayBuffer());
      const mimeType = imageType(data);
      if (!mimeType) fail("Anexe imagens JPG, PNG ou WebP.");
      const dim = (v: FormDataEntryValue | undefined) =>
        Math.min(4000, Math.max(1, Math.round(Number(v) || 1)));
      return {
        data,
        mimeType,
        size: data.length,
        width: dim(widths[i]),
        height: dim(heights[i]),
      };
    }),
  );
}

function cleanBody(raw: unknown, allowEmpty = false) {
  const body = String(raw ?? "").trim();
  if (!body && !allowEmpty) fail("Escreva uma mensagem.");
  if (body.length > MESSAGE_MAX)
    fail(`A mensagem pode ter no máximo ${MESSAGE_MAX} caracteres.`);
  return body;
}

async function requireOpenSlot(tx: Tx, userId: string, advice: string) {
  const open = await tx.supportTicket.count({
    where: { userId, status: { not: "CLOSED" } },
  });
  if (open >= OPEN_TICKETS_MAX)
    fail(`Você já tem ${open} tickets em aberto. ${advice}`);
}

async function replaceNotice(
  recipients: string[],
  actorId: string,
  ticketId: string,
  kind: "SUPPORT_REPLIED" | "SUPPORT_MESSAGE",
  createdAt: Date,
) {
  const to = recipients.filter((id) => id !== actorId);
  if (!to.length) return;
  await db.$transaction([
    db.notification.deleteMany({
      where: { userId: { in: to }, ticketId, kind, readAt: null },
    }),
    db.notification.createMany({
      data: to.map((userId) => ({
        userId,
        actorId,
        ticketId,
        kind,
        createdAt,
      })),
    }),
  ]);
  pushTicket(to, ticketId, kind);
}

async function emailReply(ticketId: string, body: string, sentAt: Date) {
  const t = await db.supportTicket.findUnique({
    where: { id: ticketId },
    select: {
      number: true,
      subject: true,
      userReadAt: true,
      user: { select: { email: true, name: true } },
      messages: {
        where: { staff: true, createdAt: { lt: sentAt } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });
  if (!t) return;
  const previous = t.messages[0]?.createdAt;
  if (previous && (!t.userReadAt || t.userReadAt < previous)) return;
  await sendSupportReply({
    to: t.user.email,
    name: t.user.name,
    number: t.number,
    subject: t.subject,
    excerpt: body,
    url: appUrl(`/suporte/${ticketId}`),
  });
}

async function adminIds() {
  const admins = await db.user.findMany({
    where: { isAdmin: true },
    select: { id: true },
  });
  return admins.map((a) => a.id);
}

export async function openTicket(
  input: {
    subject: string;
    category: TicketCategoryId;
    body: string;
  },
  files?: FormData,
) {
  return withUser(async (userId) => {
    const subject = String(input.subject ?? "").trim();
    if (subject.length < 4) fail("Dê um assunto pro seu ticket.");
    if (subject.length > SUBJECT_MAX)
      fail(`O assunto pode ter no máximo ${SUBJECT_MAX} caracteres.`);
    if (!(input.category in TICKET_CATEGORIES)) fail("Escolha uma categoria.");
    const body = cleanBody(input.body);
    const attachments = await readAttachments(userId, files);
    if (await rateLimited(`ticket:${userId}`, 5, 60 * 60_000))
      fail("Muitos tickets em pouco tempo. Tente de novo mais tarde.");

    const now = new Date();
    const ticket = await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      await requireOpenSlot(
        tx,
        userId,
        "Feche algum ou continue a conversa por lá.",
      );
      return tx.supportTicket.create({
        data: {
          userId,
          subject,
          category: input.category,
          lastMessageAt: now,
          userReadAt: now,
          messages: {
            create: {
              authorId: userId,
              body,
              createdAt: now,
              attachments: { create: attachments },
            },
          },
        },
        select: { id: true },
      });
    });
    await replaceNotice(
      await adminIds(),
      userId,
      ticket.id,
      "SUPPORT_MESSAGE",
      now,
    );
    await alertTicket(userId, ticket.id, body);
    return { id: ticket.id };
  });
}

export async function sendSupportMessage(
  ticketId: string,
  rawBody: string,
  files?: FormData,
) {
  return withUser(async (userId) => {
    const { ticket, staff } = await access(ticketId, userId);
    const attachments = await readAttachments(userId, files, staff);
    const body = cleanBody(rawBody, attachments.length > 0);
    if (await rateLimited(`ticket-msg:${userId}`, 20, 60_000))
      fail("Calma! Muitas mensagens seguidas. Espere um pouquinho.");

    const message = await db.$transaction(async (tx) => {
      if (!staff) await lockUser(tx, userId);
      // The chat polls by createdAt, so messages of a ticket must commit in createdAt order.
      await tx.$queryRaw`SELECT 1 FROM "SupportTicket" WHERE "id" = ${ticketId} FOR NO KEY UPDATE`;
      const current = await tx.supportTicket.findUnique({
        where: { id: ticketId },
        select: { status: true, lastMessageAt: true },
      });
      if (!current) fail("Ticket não encontrado.", "not_found");
      if (!staff && current.status === "CLOSED")
        await requireOpenSlot(
          tx,
          userId,
          "Feche algum antes de reabrir este ou continue a conversa por lá.",
        );
      const createdAt = new Date(
        Math.max(Date.now(), current.lastMessageAt.getTime() + 1),
      );
      await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: staff ? "ANSWERED" : "OPEN",
          closedAt: null,
          lastMessageAt: createdAt,
        },
      });
      return tx.supportMessage.create({
        data: {
          ticketId,
          authorId: userId,
          body,
          staff,
          createdAt,
          attachments: { create: attachments },
        },
        include: messageInclude,
      });
    });
    const sentAt = message.createdAt;

    if (staff) {
      await replaceNotice(
        [ticket.userId],
        userId,
        ticketId,
        "SUPPORT_REPLIED",
        sentAt,
      );
      await emailReply(
        ticketId,
        body || "Enviamos uma imagem na conversa.",
        sentAt,
      ).catch(() => null);
    } else {
      await replaceNotice(
        await adminIds(),
        userId,
        ticketId,
        "SUPPORT_MESSAGE",
        sentAt,
      );
      await alertTicket(userId, ticketId, body);
    }

    return { message: toMessage(message), status: staff ? "ANSWERED" : "OPEN" };
  });
}

export async function pollTicket(ticketId: string, afterIso: string) {
  return withUser(async (userId) => {
    const { staff } = await access(ticketId, userId);
    const after = new Date(afterIso);
    if (Number.isNaN(after.getTime())) fail("Data inválida.");
    const result = await newMessagesSince(ticketId, after);
    await markTicketRead(ticketId, userId, staff, result.messages);
    return result;
  });
}

export async function setTicketClosed(ticketId: string, closed: boolean) {
  return withUser(async (userId) => {
    const { ticket, staff } = await access(ticketId, userId);
    if (!closed && !staff) fail("Pra reabrir, é só mandar uma nova mensagem.");
    if (closed === (ticket.status === "CLOSED")) return;
    const last = closed
      ? null
      : await db.supportMessage.findFirst({
          where: { ticketId },
          orderBy: { createdAt: "desc" },
          select: { staff: true },
        });
    await db.supportTicket.update({
      where: { id: ticketId },
      data: closed
        ? { status: "CLOSED", closedAt: new Date() }
        : { status: last?.staff ? "ANSWERED" : "OPEN", closedAt: null },
    });
  });
}
