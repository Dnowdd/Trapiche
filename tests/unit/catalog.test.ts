import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getCatalog, getFeaturedBooks } from "@/app/catalog";
import { workKey } from "@/lib/editions";
import { isIsbndbCover, isIsbndbId } from "@/lib/isbndb";
import { parseIsbn } from "@/lib/isbn";
import { THEMES } from "@/lib/themes";

vi.mock("@/lib/actions/books", () => ({ createManualBook: vi.fn() }));
vi.mock("@/lib/session", () => ({ getViewerId: vi.fn() }));

const { GET } = await import("@/app/api/books/route");

afterEach(() => vi.unstubAllEnvs());

describe("home catalog", () => {
  it("only has Brazilian editions from ISBNdb, with cover and themes", () => {
    for (const b of getCatalog()) {
      expect(isIsbndbId(b.id), b.title).toBe(true);
      expect(b.isbn, b.title).toMatch(/^978(65|85)/);
      expect(parseIsbn(b.isbn), b.title).toBe(b.isbn);
      expect(isIsbndbCover(b.coverUrl), b.title).toBe(true);
      expect(b.themes.length, b.title).toBeGreaterThan(0);
      for (const t of b.themes) expect(THEMES).toContain(t);
    }
  });

  it("lists each book once", () => {
    const works = getCatalog().map((b) => workKey(b.title, b.author));
    expect(works.filter((w, i) => works.indexOf(w) !== i)).toEqual([]);
  });

  it("opens with a different author in every book", async () => {
    const authors = (await getFeaturedBooks(60)).map((b) => b.author);
    expect(new Set(authors).size).toBe(60);
  });

  it("drops the covers once the ISBNdb plan has ended", async () => {
    vi.stubEnv("ISBNDB_RETIRED_AT", "2020-01-01");
    expect(getCatalog().some((b) => b.coverUrl)).toBe(false);
    expect((await getFeaturedBooks()).some((b) => b.coverUrl)).toBe(false);
  });

  it("goes out through the public API without covers", async () => {
    const ask = async (query: string) =>
      (await GET(new NextRequest(`http://localhost/api/books${query}`))).json();
    const { books, total } = await ask("?q=torto arado&limit=5");
    expect(total).toBe(1);
    expect(books[0]).toMatchObject({ title: "Torto Arado" });
    expect(books[0]).not.toHaveProperty("coverUrl");
  });
});
