import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  const session = await getSession();
  const user = session
    ? await db.user.findUnique({
        where: { id: session.user.id },
        select: { handle: true },
      })
    : null;
  const url = request.nextUrl.clone();
  url.pathname = user ? `/u/${user.handle}` : "/auth";
  if (!user)
    url.search = new URLSearchParams({
      next: `/profile${request.nextUrl.search}`,
    }).toString();
  return NextResponse.redirect(url);
}
