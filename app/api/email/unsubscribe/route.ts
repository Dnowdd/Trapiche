import { NextRequest, NextResponse } from "next/server";
import { unsubscribe } from "@/lib/unsubscribe-reader";

export function GET(req: NextRequest) {
  return NextResponse.redirect(
    new URL(`/emails/cancelar${req.nextUrl.search}`, req.url),
  );
}

export async function POST(req: NextRequest) {
  const kind = await unsubscribe(req.nextUrl.searchParams);
  return NextResponse.json({ ok: kind != null }, { status: kind ? 200 : 400 });
}
