import { NextRequest, NextResponse } from "next/server";
import {
  cancelStaleImports,
  deleteExpiredSessions,
  deleteExpiredVerifications,
  deleteOldSearchMisses,
  refreshGoogleBooks,
  replaceIsbndbData,
} from "@/lib/maintenance";
import { remindOverdueLoans } from "@/lib/queries/loans";
import { sendMonthlyDigests, sendReadingReminders } from "@/lib/reminders";

export const maxDuration = 300;

async function step(name: string, run: () => Promise<object>) {
  try {
    return { ok: true, ...(await run()) };
  } catch (err) {
    console.error(`[cron] ${name} failed`, err);
    return { ok: false };
  }
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({
    digests: await step("digests", () => sendMonthlyDigests()),
    reminders: await step("reminders", () => sendReadingReminders()),
    loans: await step("loans", () => remindOverdueLoans()),
    sessions: await step("sessions", () => deleteExpiredSessions()),
    verifications: await step("verifications", () =>
      deleteExpiredVerifications(),
    ),
    imports: await step("imports", () => cancelStaleImports()),
    searchMisses: await step("search misses", () => deleteOldSearchMisses()),
    books: await step("books", () => refreshGoogleBooks()),
    isbndb: await step("isbndb", () => replaceIsbndbData()),
  });
}
