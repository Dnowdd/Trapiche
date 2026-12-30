import { after, NextRequest, NextResponse } from "next/server";
import { searchCatalog } from "@/lib/queries/curated";
import { parseIsbn } from "@/lib/isbn";
import { manualBookIdByIsbn } from "@/lib/queries/manual-books";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { recordSearchMiss } from "@/lib/search-misses";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ isbn: string }> },
) {
  const isbn = parseIsbn((await params).isbn);
  if (!isbn)
    return NextResponse.json({ error: "ISBN inválido." }, { status: 400 });
  if (await rateLimited(`isbn:${clientIp(req.headers)}`, 30, 60_000))
    return NextResponse.json(
      { error: "Muitas buscas seguidas. Espere um pouco." },
      { status: 429 },
    );
  const { works, google, degraded } = await searchCatalog(isbn, 3);
  const id =
    works[0]?.main.id ??
    google[0]?.id ??
    (await manualBookIdByIsbn(isbn).catch(() => null));
  if (!id && degraded)
    return NextResponse.json(
      { error: "A busca está fora do ar. Tente de novo em alguns minutos." },
      { status: 503 },
    );
  if (!id) after(() => recordSearchMiss(isbn, clientIp(req.headers)));
  return NextResponse.json({ isbn, id });
}
