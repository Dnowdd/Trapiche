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

  it("keeps the saved book when its record is merged or deleted", async () => {
    const kept = {
      title: "Livro salvo",
      authors: ["Fulano Auditado"],
      coverUrl: "https://covers.openlibrary.org/b/id/77-L.jpg",
    };
    await testDb.book.createMany({
      data: ["OL907M", "OL909M", "OL910M"].map((id) => ({
        id,
        ...kept,
        syncedAt: new Date(0),
      })),
    });
    const stub = (type: string, location?: string) => () =>
      reply(200, { type: { key: `/type/${type}` }, location });
    openLibrary({
      "/books/OL907M.json": stub("redirect", "/books/OL908M"),
      "/books/OL908M.json": () =>
        reply(200, { ...edition("OL908M", "Livro unificado"), covers: [88] }),
      "/authors/OL908MA.json": () => reply(200, { name: "Fulano Auditado" }),
      "/books/OL909M.json": stub("delete"),
      "/books/OL910M.json": stub("redirect", "@example.test/books/OL908M"),
    });
    expect(await loadBook("OL907M")).toMatchObject({
      id: "OL907M",
      title: "Livro unificado",
      coverUrl: "https://covers.openlibrary.org/b/id/88-L.jpg",
    });
    for (const id of ["OL909M", "OL910M"]) {
      expect(await loadBook(id)).toMatchObject(kept);
      const row = await testDb.book.findUniqueOrThrow({ where: { id } });
      expect(row).toMatchObject(kept);
    }
    expect(await testDb.book.count({ where: { id: "OL908M" } })).toBe(0);
  });

  it("does not make a saved book wait for a source that hangs", async () => {
    await testDb.book.create({
      data: { id: "OL911M", title: "Livro salvo", syncedAt: new Date(0) },
    });
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_, reject) =>
          init!.signal!.addEventListener("abort", () =>
            reject(new Error("timeout")),
          ),
        ),
    );
    const start = Date.now();
    expect(await loadBook("OL911M")).toMatchObject({ title: "Livro salvo" });
    expect(Date.now() - start).toBeLessThan(4_000);
  });

  it("returns nothing only when the edition does not exist", async () => {
    openLibrary({ "/books/OL905M.json": () => reply(429) });
    expect(await loadBook("OL904M")).toBeNull();
    await expect(loadBook("OL905M")).rejects.toThrow("unavailable");
    expect(await loadBook("nao-existe")).toBeNull();
  });

  it("borrows the title of the work, and drops a record with none", async () => {
    openLibrary({
      "/books/OL912M.json": () =>
        reply(200, { ...edition("OL912M", ""), title: undefined }),
      "/works/OL912MW.json": () => reply(200, { title: "Título da obra" }),
      "/authors/OL912MA.json": () => reply(200, { name: "Autora" }),
      "/books/OL913M.json": () => reply(200, { key: "/books/OL913M" }),
    });
    expect(await loadBook("OL912M")).toMatchObject({ title: "Título da obra" });
    expect(await loadBook("OL913M")).toBeNull();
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
