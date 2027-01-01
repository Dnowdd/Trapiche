import { db } from "../db";
import { bookSummarySelect, toCover } from "../books";
import { addDays, daysBetween, fmtDay, today, toISODay } from "../dates";
import { pushDueLoans } from "../notifications";
import { editionIds } from "../works";

type LoanRow = {
  id: string;
  person: string;
  lentAt: Date;
  dueAt: Date | null;
  returnedAt: Date | null;
  note: string | null;
};

export function shapeLoan(l: LoanRow) {
  const now = today();
  const days = daysBetween(l.lentAt, l.returnedAt ?? now);
  return {
    id: l.id,
    person: l.person,
    note: l.note,
    lentAt: toISODay(l.lentAt),
    dueAt: l.dueAt ? toISODay(l.dueAt) : null,
    returnedAt: l.returnedAt ? toISODay(l.returnedAt) : null,
    lent: fmtDay(l.lentAt),
    due: l.dueAt ? fmtDay(l.dueAt) : null,
    returned: l.returnedAt ? fmtDay(l.returnedAt) : null,
    days,
    overdue: !l.returnedAt && l.dueAt != null && l.dueAt < now,
  };
}

export type LoanItem = ReturnType<typeof shapeLoan>;

export async function getBookLoans(bookId: string, viewerId: string | null) {
  if (!viewerId) return null;
  const ids = await editionIds(bookId);
  const rows = await db.loan.findMany({
    where: { userId: viewerId, bookId: { in: ids } },
    orderBy: { lentAt: "desc" },
    take: 10,
  });
  const loans = rows.map(shapeLoan);
  return {
    open: loans.find((l) => !l.returnedAt) ?? null,
    history: loans.filter((l) => l.returnedAt),
  };
}

export type BookLoans = NonNullable<Awaited<ReturnType<typeof getBookLoans>>>;

export async function getOpenLoans(userId: string) {
  const rows = await db.loan.findMany({
    where: { userId, returnedAt: null },
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { lentAt: "asc" }],
    include: { book: { select: bookSummarySelect } },
  });
  return rows.map((l) => ({ ...shapeLoan(l), book: toCover(l.book) }));
}

const REMINDER_BATCH = 500;
const REMIND_FOR_DAYS = 60;

export async function remindOverdueLoans(now = new Date(), budgetMs = 20_000) {
  const deadline = Date.now() + budgetMs;
  const overdue = {
    returnedAt: null,
    dueAt: { lt: today(), gte: addDays(today(), -REMIND_FOR_DAYS) },
    OR: [
      { remindedAt: null },
      { remindedAt: { lt: new Date(now.getTime() - 14 * 86_400_000) } },
    ],
  };
  let reminded = 0;
  for (;;) {
    const batch = await db.loan.findMany({
      where: overdue,
      orderBy: { id: "asc" },
      select: { id: true },
      take: REMINDER_BATCH,
    });
    const loans = await db.$transaction(async (tx) => {
      const loans = await tx.loan.updateManyAndReturn({
        where: { ...overdue, id: { in: batch.map((l) => l.id) } },
        data: { remindedAt: now },
        select: {
          id: true,
          userId: true,
          person: true,
          book: { select: { title: true } },
        },
      });
      await tx.notification.createMany({
        data: loans.map((loan) => ({
          userId: loan.userId,
          actorId: loan.userId,
          kind: "LOAN_DUE" as const,
          loanId: loan.id,
        })),
      });
      return loans;
    });
    reminded += loans.length;
    pushDueLoans(loans.map((l) => ({ ...l, title: l.book.title })));
    if (batch.length < REMINDER_BATCH || Date.now() >= deadline)
      return { reminded };
  }
}
