import { NextRequest, NextResponse } from "next/server";
import { catalogMeta, getCatalog, searchCatalog } from "@/app/catalog";
import { createManualBook } from "@/lib/actions/books";
import { getViewerId } from "@/lib/session";
import type { CatalogBook } from "@/lib/types/book";

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const q = params.get("q");
  const author = params.get("author");
  const limit = Number(params.get("limit") ?? "0");

  let books: CatalogBook[] = q ? searchCatalog(q, 500) : getCatalog();

  if (author) {
    const needle = author
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    books = books.filter((b) =>
      b.author
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .includes(needle),
    );
  }

  if (limit > 0) books = books.slice(0, limit);

  return NextResponse.json({
    generatedAt: catalogMeta.generatedAt,
    total: books.length,
    // ISBNdb covers may be shown on the site, not handed out by a public API.
    books: books.map((b) => ({ ...b, coverUrl: undefined })),
  });
}

export async function POST(req: NextRequest) {
  if (!(await getViewerId()))
    return NextResponse.json({ error: "Entre na sua conta." }, { status: 401 });
  const origin = req.headers.get("origin");
  const hosts = [
    req.headers.get("x-forwarded-host"),
    req.headers.get("host"),
    req.nextUrl.host,
  ];
  if (origin && !hosts.includes(URL.parse(origin)?.host ?? "invalid"))
    return NextResponse.json(
      { error: "Origem não permitida." },
      { status: 403 },
    );
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body))
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  const result = await createManualBook(body);
  if (!result.ok)
    return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json(result.data, {
    status: result.data?.existing ? 200 : 201,
  });
}
