import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadBook } from "@/lib/books";
import { testDb } from "./setup";

const fetchMock = vi.fn<typeof fetch>();
const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status });

const edition = (id: string, title: string) => ({
  key: `/books/${id}`,
  title,
  works: [{ key: `/works/${id}W` }],
  authors: [{ key: `/authors/${id}A` }],
});

function openLibrary(routes: Record<string, () => Response>) {
  fetchMock.mockImplementation(async (url) => {
    const { pathname } = new URL(String(url));
    return routes[pathname]?.() ?? reply(404);
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("syncing a book from Open Library", () => {
  it("does not save a half-loaded book", async () => {
    openLibrary({
      "/books/OL901M.json": () => reply(200, edition("OL901M", "Meio livro")),
      "/works/OL901MW.json": () => reply(200, { description: "Boa" }),
      "/authors/OL901MA.json": () => reply(503),
    });
    await expect(loadBook("OL901M")).rejects.toThrow("unavailable");
    expect(await testDb.book.count({ where: { id: "OL901M" } })).toBe(0);
    expect(await testDb.work.count()).toBe(0);
  });

  it("keeps what is saved when the source fails or loses data", async () => {
    const saved = {
      title: "Livro salvo",
      authors: ["Fulano Auditado"],
      description: "Sinopse boa",
      syncedAt: new Date(0),
    };
    await testDb.book.createMany({
      data: [
        { id: "OL902M", ...saved },
        { id: "OL903M", ...saved },
      ],
    });
    openLibrary({
      "/books/OL902M.json": () => reply(200, edition("OL902M", "Livro salvo")),
      "/works/OL902MW.json": () => reply(503),
      "/books/OL903M.json": () => reply(200, edition("OL903M", "Livro salvo")),
    });
    expect(await loadBook("OL902M")).toMatchObject({
      authors: ["Fulano Auditado"],
      description: "Sinopse boa",
    });
    expect(await loadBook("OL903M")).toMatchObject({
      authors: ["Fulano Auditado"],
      description: "Sinopse boa",
    });
    const synced = await testDb.book.findUniqueOrThrow({
      where: { id: "OL903M" },
    });
    expect(synced.syncedAt.getTime()).toBeGreaterThan(0);
  });

  it("returns nothing only when the edition does not exist", async () => {
    openLibrary({ "/books/OL905M.json": () => reply(429) });
    expect(await loadBook("OL904M")).toBeNull();
    await expect(loadBook("OL905M")).rejects.toThrow("unavailable");
    expect(await loadBook("nao-existe")).toBeNull();
  });

  it("does not group books without an author", async () => {
    openLibrary({
      "/books/OL906M.json": () =>
        reply(200, { key: "/books/OL906M", title: "Sem autor" }),
    });
    expect(await loadBook("OL906M")).toMatchObject({ title: "Sem autor" });
    expect(await testDb.work.count()).toBe(0);
  });
});

describe("syncing a book from the CBL", () => {
  it("saves the book found by its ISBN", async () => {
    openLibrary({
      "/api/isbn/v1/9786559210572": () =>
        reply(200, {
          title: "Grande sertão: veredas",
          authors: ["João Guimarães Rosa"],
          publisher: "Companhia das Letras",
          year: 2021,
          page_count: 584,
          dimensions: { width: 12.5, height: 18, unit: "CENTIMETER" },
        }),
    });
    await loadBook("CBL9786559210572");
    expect(
      await testDb.book.findUnique({ where: { id: "CBL9786559210572" } }),
    ).toMatchObject({
      isbn13: "9786559210572",
      pageCount: 584,
      publishedDate: "2021",
      dimensions: "12,5 × 18 cm",
      coverUrl: null,
      workId: expect.any(String),
    });
  });
});
