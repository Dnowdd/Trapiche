import { NextResponse, type NextRequest } from "next/server";
import { searchCities } from "@/lib/cities";

export async function GET(req: NextRequest) {
  const cities = await searchCities(req.nextUrl.searchParams.get("q") ?? "");
  return NextResponse.json(
    { cities },
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
