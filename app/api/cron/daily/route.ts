import { NextRequest, NextResponse } from "next/server";
import { ensureBook } from "@/lib/books";
import { db } from "@/lib/db";
import { isOpenLibraryId } from "@/lib/open-library";
import { sendMonthlyDigests, sendReadingReminders } from "@/lib/reminders";
import { remindOverdueLoans } from "@/lib/queries/loans";

export const maxDuration = 300;

const GOOGLE_REFRESH_BATCH = 100;

async function inBatches<T>(
  items: T[],
  size: number,
  fn: (item: T) => Promise<unknown>,
) {
  for (let i = 0; i < items.length; i += size)
    await Promise.allSettled(items.slice(i, i + size).map(fn));
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dayAgo = new Date(Date.now() - 86_400_000);
  const stale = await db.book.findMany({
    where: {
      syncedAt: { lt: dayAgo },
      addedById: null,
      NOT: { AND: [{ id: { startsWith: "OL" } }, { id: { endsWith: "M" } }] },
    },
    orderBy: { syncedAt: "asc" },
    select: { id: true },
    take: GOOGLE_REFRESH_BATCH,
  });
  const google = stale.map((b) => b.id).filter((id) => !isOpenLibraryId(id));
  await inBatches(google, 5, (id) => ensureBook(id));

  const [digests, reminders, loans] = await Promise.all([
    sendMonthlyDigests().catch((err) => {
      console.error("[cron] digests failed", err);
      return null;
    }),
    sendReadingReminders().catch((err) => {
      console.error("[cron] reminders failed", err);
      return null;
    }),
    remindOverdueLoans().catch((err) => {
      console.error("[cron] loan reminders failed", err);
      return null;
    }),
  ]);
  await db.importJob
    .updateMany({
      where: {
        status: "RUNNING",
        createdAt: { lt: new Date(Date.now() - 7 * 86_400_000) },
      },
      data: { status: "CANCELED", finishedAt: new Date() },
    })
    .catch(() => null);

  return NextResponse.json({
    refreshed: google.length,
    digests,
    reminders,
    loans,
  });
}
