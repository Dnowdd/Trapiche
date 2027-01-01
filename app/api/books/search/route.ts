import { NextRequest, NextResponse } from "next/server";
import { sharpCover } from "@/lib/cover-url";
import { searchCatalog, withTeamFixes } from "@/lib/queries/curated";
import { searchManualBooks } from "@/lib/queries/manual-books";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { withinReach } from "@/lib/reach";
import type { GoogleBooksVolume, SearchResult } from "@/lib/types/book";

const SEARCHES_PER_DAY = 1500;

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q");
  const max = Math.trunc(Number(req.nextUrl.searchParams.get("max"))) || 10;

  if (!q || q.trim().length < 2) {
    return NextResponse.json({ error: "Query muito curta" }, { status: 400 });
  }
  const ip = clientIp(req.headers);
  if (await rateLimited(`search:${ip}`, 30, 60_000)) {
    return NextResponse.json(
      { error: "Muitas buscas seguidas. Espere um pouco." },
      { status: 429 },
    );
  }

  const spent = await rateLimited(
    `search-day:${ip}`,
    SEARCHES_PER_DAY,
    24 * 3_600_000,
  );

  try {
    const [{ works, authors, google, degraded }, manual] = await Promise.all([
      withinReach(spent ? "stored" : "everything", () =>
        searchCatalog(q, Math.min(Math.max(max, 1), 40)),
      ),
      searchManualBooks(q, 6).catch(() => []),
    ]);
    const mains = await withTeamFixes(works.map((w) => w.main));
    const toResult = (
      main: GoogleBooksVolume,
      editions: number,
    ): SearchResult => {
      const info = main.volumeInfo;
      const thumb =
        info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
      return {
        id: main.id,
        title: info.title,
        authors: info.authors ?? [],
        year: info.publishedDate?.slice(0, 4) ?? null,
        publisher: info.publisher ?? null,
        coverUrl: thumb ? sharpCover(thumb, 2) : null,
        editions,
      };
    };
    return NextResponse.json({
      degraded,
      items: works.map((w, i) => toResult(mains[i], w.editions.length)),
      authors,
      google: google.map((v) => toResult(v, 1)),
      readers: manual.map((b): SearchResult => ({
        id: b.id,
        title: b.title,
        authors: b.authors,
        year: b.publishedDate?.slice(0, 4) ?? null,
        publisher: b.publisher,
        coverUrl: null,
        editions: 1,
      })),
    });
  } catch (err) {
    console.error("[search]", err);
    return NextResponse.json(
      { error: "A busca falhou. Tente de novo." },
      { status: 500 },
    );
  }
}
