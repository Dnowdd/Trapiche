import { db } from "./db";
import { MONTHS_LONG, today, toISODay } from "./dates";
import { EmailError } from "./emails/error";
import { appUrl } from "./emails/layout";
import { sendMonthlyDigest, sendReadingReminder } from "./emails/send";
import { pagesOf } from "./progress";
import { getRetrospective } from "./queries/stats";
import { unsubscribeUrl } from "./unsubscribe";
import type { Prisma } from "./generated/prisma/client";

export const INACTIVE_DAYS = 10;
export const REMINDER_GAP_DAYS = 14;
export const GIVE_UP_DAYS = 70;
const BATCH = 200;
const DAY = 86_400_000;
const DIGESTS_BUDGET_MS = 100_000;
const REMINDERS_BUDGET_MS = 50_000;
const SEND_GAP_MS = 250;
const DEFAULT_BULK_PER_DAY = 60;

/** Leaves room in the provider's daily quota for account and password e-mails. */
export function dailyBulkEmails() {
  const raw = process.env.EMAIL_BULK_PER_DAY;
  const value = Number(raw);
  return raw && Number.isInteger(value) && value >= 0
    ? value
    : DEFAULT_BULK_PER_DAY;
}

export function previousMonth(now: Date) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const year = m === 0 ? y - 1 : y;
  const month = m === 0 ? 12 : m;
  return { year, month, key: `${year}-${String(month).padStart(2, "0")}` };
}

async function mailReaders<T extends { id: string }>(
  kind: string,
  budgetMs: number,
  max: number,
  load: (after: Prisma.UserWhereInput) => Promise<T[]>,
  mail: (reader: T) => Promise<boolean>,
) {
  const deadline = Date.now() + budgetMs;
  const result = {
    checked: 0,
    sent: 0,
    failed: 0,
    stopped: null as string | null,
  };
  let after: Prisma.UserWhereInput = {};
  for (;;) {
    const readers = await load(after);
    for (const reader of readers) {
      if (result.sent >= max) return { ...result, stopped: "cap" };
      if (Date.now() >= deadline) return { ...result, stopped: "time" };
      result.checked++;
      try {
        if (!(await mail(reader))) continue;
        result.sent++;
      } catch (err) {
        result.failed++;
        console.error(
          `[cron] ${kind} failed for reader ${reader.id}`,
          err instanceof EmailError ? err.message : err,
        );
        if (err instanceof EmailError && err.blocksEveryone)
          return { ...result, stopped: err.code };
      }
      await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS));
    }
    if (readers.length < BATCH) return result;
    after = { id: { gt: readers[readers.length - 1].id } };
  }
}

export async function sendMonthlyDigests(
  now = today(),
  budgetMs = DIGESTS_BUDGET_MS,
  max = dailyBulkEmails(),
) {
  if (now.getUTCDate() > 7)
    return { checked: 0, sent: 0, failed: 0, stopped: null };
  const { year, month, key } = previousMonth(now);
  return mailReaders(
    "digest",
    budgetMs,
    max,
    (after) =>
      db.user.findMany({
        where: {
          ...after,
          monthlyDigest: true,
          emailVerified: true,
          suspendedAt: null,
          OR: [{ lastDigestMonth: null }, { lastDigestMonth: { lt: key } }],
          createdAt: {
            lt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
          },
        },
        orderBy: { id: "asc" },
        select: { id: true, email: true, name: true, handle: true },
        take: BATCH,
      }),
    async (user) => {
      const retro = await getRetrospective(user.id, year, month);
      const t = retro.totals;
      const active = t.books > 0 || t.pages > 0 || t.minutes > 0;
      if (active)
        await sendMonthlyDigest({
          to: user.email,
          idempotencyKey: `digest:${user.id}:${key}`,
          name: user.name,
          label: MONTHS_LONG[month - 1].toLowerCase(),
          books: retro.books.map((b) => ({
            title: b.title,
            author: b.author,
            rating: b.rating,
            url: appUrl(`/book/${b.id}`),
          })),
          pages: t.pages,
          hours: Math.round(t.minutes / 60),
          readingDays: t.readingDays,
          retroUrl: appUrl(
            `/u/${user.handle}/retrospectiva?ano=${year}&mes=${month}`,
          ),
          unsubscribeUrl: unsubscribeUrl(user.id, "digest"),
        });
      await db.user.update({
        where: { id: user.id },
        data: { lastDigestMonth: key },
      });
      return active;
    },
  );
}

const inReading = {
  book: { hiddenAt: null },
  status: { in: ["READING", "REREADING"] },
} satisfies Prisma.UserBookWhereInput;

export async function sendReadingReminders(
  now = new Date(),
  budgetMs = REMINDERS_BUDGET_MS,
  max = dailyBulkEmails(),
) {
  const inactiveSince = new Date(now.getTime() - INACTIVE_DAYS * DAY);
  const gap = new Date(now.getTime() - REMINDER_GAP_DAYS * DAY);
  const seenSince = { gte: new Date(now.getTime() - GIVE_UP_DAYS * DAY) };
  return mailReaders(
    "reminder",
    budgetMs,
    max,
    (after) =>
      db.user.findMany({
        where: {
          ...after,
          inactivityReminder: true,
          emailVerified: true,
          suspendedAt: null,
          OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: gap } }],
          shelf: {
            some: { ...inReading, statusChangedAt: { lt: inactiveSince } },
            none: { ...inReading, updatedAt: { gte: inactiveSince } },
          },
          readingSessions: { none: { createdAt: { gte: inactiveSince } } },
          AND: {
            OR: [
              { shelf: { some: { ...inReading, updatedAt: seenSince } } },
              { readingSessions: { some: { createdAt: seenSince } } },
            ],
          },
        },
        orderBy: { id: "asc" },
        select: {
          id: true,
          email: true,
          name: true,
          lastReminderAt: true,
          readingSessions: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { createdAt: true },
          },
          shelf: {
            where: inReading,
            orderBy: { updatedAt: "desc" },
            take: 3,
            select: {
              currentPage: true,
              pageCount: true,
              updatedAt: true,
              book: { select: { id: true, title: true, pageCount: true } },
            },
          },
        },
        take: BATCH,
      }),
    async (user) => {
      const last = Math.max(
        ...user.readingSessions.map((s) => s.createdAt.getTime()),
        ...user.shelf.map((s) => s.updatedAt.getTime()),
      );
      await sendReadingReminder({
        to: user.email,
        idempotencyKey: `reminder:${user.id}:${user.lastReminderAt ? toISODay(user.lastReminderAt) : "first"}`,
        name: user.name,
        days: Math.floor((now.getTime() - last) / DAY),
        books: user.shelf.map((s) => {
          const pages = pagesOf(s, s.book);
          return {
            title: s.book.title,
            url: appUrl(`/book/${s.book.id}`),
            progress: pages
              ? Math.min(100, Math.round((s.currentPage / pages) * 100))
              : null,
          };
        }),
        unsubscribeUrl: unsubscribeUrl(user.id, "reminder"),
      });
      await db.user.update({
        where: { id: user.id },
        data: { lastReminderAt: now },
      });
      return true;
    },
  );
}
