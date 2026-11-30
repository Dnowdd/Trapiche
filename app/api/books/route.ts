import { NextRequest, NextResponse } from "next/server";
import { catalogMeta, getCatalog, searchCatalog } from "@/app/catalog";
import { createManualBook } from "@/lib/actions/books";
import { getViewerId } from "@/lib/session";
import type { CatalogBook } from "@/lib/types/book";

/**
 * Catálogo mockado da home — servido de lib/data/books.json.
 *
 *   GET /api/books                → tudo
 *   GET /api/books?limit=8        → os 8 primeiros
 *   GET /api/books?author=clarice → filtra por autor
 *   GET /api/books?q=sertao       → busca por título ou autor
 *   GET /api/books?withCover=1    → só os que têm capa
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const q = params.get("q");
  const author = params.get("author");
  const limit = Number(params.get("limit") ?? "0");
  const withCover = params.get("withCover") === "1";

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

  if (withCover) books = books.filter((b) => Boolean(b.coverUrl));
  if (limit > 0) books = books.slice(0, limit);

  return NextResponse.json({
    generatedAt: catalogMeta.generatedAt,
    total: books.length,
    books,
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
