import * as Sentry from "@sentry/nextjs";
import { NextRequest, NextResponse } from "next/server";
import {
  cancelStaleImports,
  deleteExpiredSessions,
  deleteExpiredVerifications,
  deleteOldImports,
  deleteOldSearchMisses,
  deleteUnconfirmedAccounts,
  refreshGoogleBooks,
  replaceIsbndbData,
} from "@/lib/maintenance";
import {
  dailyBulkEmails,
  sendMonthlyDigests,
  sendReadingReminders,
} from "@/lib/reminders";

export const maxDuration = 300;

const MONITOR = "daily-cron";
const MONITOR_CONFIG = {
  schedule: { type: "crontab", value: "0 6 * * *" },
  timezone: "UTC",
  checkinMargin: 60,
  maxRuntime: 10,
} as const;

interface Outcome {
  stopped?: string | null;
  failed?: number;
  sent?: number;
  refreshed?: number;
  replaced?: number;
  emptied?: number;
}

const PLANNED_STOPS = new Set(["time", "cap"]);

/** A step can end without throwing and still have done nothing useful. */
function problemOf({ stopped, failed = 0, ...o }: Outcome) {
  const done =
    (o.sent ?? 0) + (o.refreshed ?? 0) + (o.replaced ?? 0) + (o.emptied ?? 0);
  const partial = stopped === "unavailable" && done > 0;
  if (stopped && !PLANNED_STOPS.has(stopped) && !partial) return stopped;
  return failed > done ? `${failed} failed, ${done} done` : null;
}

async function step<T extends object>(
  name: string,
  run: () => Promise<T>,
): Promise<{ ok: boolean } & Partial<T>> {
  try {
    const outcome = await run();
    const problem = problemOf(outcome);
    if (problem) Sentry.captureException(new Error(`cron ${name}: ${problem}`));
    return { ok: !problem, ...outcome };
  } catch (err) {
    console.error(`[cron] ${name} failed`, err);
    Sentry.captureException(err);
    return { ok: false } as { ok: boolean } & Partial<T>;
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
  const digests = await step("digests", () => sendMonthlyDigests());
  const bulkLeft = dailyBulkEmails() - (digests.sent ?? 0);
  const steps = {
    digests,
    reminders: await step("reminders", () =>
      sendReadingReminders(undefined, undefined, bulkLeft),
    ),
    sessions: await step("sessions", () => deleteExpiredSessions()),
    verifications: await step("verifications", () =>
      deleteExpiredVerifications(),
    ),
    imports: await step("imports", () => cancelStaleImports()),
    oldImports: await step("old imports", () => deleteOldImports()),
    unconfirmed: await step("unconfirmed accounts", () =>
      deleteUnconfirmedAccounts(),
    ),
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
