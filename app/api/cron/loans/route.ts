import * as Sentry from "@sentry/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { remindOverdueLoans } from "@/lib/queries/loans";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await remindOverdueLoans());
  } catch (err) {
    console.error("[cron] loans failed", err);
    Sentry.captureException(err);
    await Sentry.flush(2000);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
