import * as Sentry from "@sentry/nextjs";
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

const MONITOR = "daily-cron";
const MONITOR_CONFIG = {
  schedule: { type: "crontab", value: "0 6 * * *" },
  timezone: "UTC",
  checkinMargin: 60,
  maxRuntime: 10,
} as const;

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

  const checkInId = Sentry.captureCheckIn(
    { monitorSlug: MONITOR, status: "in_progress" },
    MONITOR_CONFIG,
  );
  const steps = {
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
  };
  Sentry.captureCheckIn({
    checkInId,
    monitorSlug: MONITOR,
    status: Object.values(steps).every((s) => s.ok) ? "ok" : "error",
  });
  await Sentry.flush(2000);
  return NextResponse.json(steps);
}
