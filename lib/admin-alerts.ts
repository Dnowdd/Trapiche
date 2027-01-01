import { db } from "./db";
import { appUrl } from "./emails/layout";
import { sendAdminAlert } from "./emails/send";
import { rateLimited } from "./rate-limit";

const HOUR = 3_600_000;
const ALERTS_PER_DAY = 20;

interface Alert {
  actorId: string;
  subject: string;
  title: string;
  intro: string;
  excerpt: string;
  path: string;
}

async function alertAdmins({ actorId, path, ...alert }: Alert) {
  const admins = await db.user.findMany({
    where: { isAdmin: true, suspendedAt: null, id: { not: actorId } },
    select: { email: true, name: true },
  });
  if (!admins.length) return;
  if (await rateLimited("admin-alerts", ALERTS_PER_DAY, 24 * HOUR)) return;
  for (const { email, name } of admins)
    await sendAdminAlert({ to: email, name, ...alert, url: appUrl(path) });
}

const orLog = (alert: Promise<void>) =>
  alert.catch((err) => console.error("[admin alert]", err));

export const alertReport = (actorId: string, what: string, reason: string) =>
  orLog(
    alertAdmins({
      actorId,
      subject: "Nova denúncia no Trapiche",
      title: "Chegou uma denúncia.",
      intro: `Um leitor denunciou ${what}. O motivo:`,
      excerpt: reason,
      path: "/admin/denuncias",
    }),
  );

async function ticketAlert(actorId: string, ticketId: string, message: string) {
  if (await rateLimited(`admin-alerts:ticket:${ticketId}`, 1, HOUR)) return;
  const ticket = await db.supportTicket.findUnique({
    where: { id: ticketId },
    select: { number: true, subject: true },
  });
  if (!ticket) return;
  await alertAdmins({
    actorId,
    subject: `Suporte: ticket #${ticket.number}`,
    title: "Tem mensagem no suporte.",
    intro: `Um leitor escreveu no ticket #${ticket.number}, “${ticket.subject}”:`,
    excerpt: message || "Enviou uma imagem.",
    path: `/admin/suporte/${ticketId}`,
  });
}

export const alertTicket = (...ticket: Parameters<typeof ticketAlert>) =>
  orLog(ticketAlert(...ticket));
