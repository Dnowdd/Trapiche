import { beforeEach, describe, expect, it, vi } from "vitest";
import { testDb, viewer } from "./setup";

const openLibrary = { isbnHit: null as string | null };

vi.mock("@/lib/open-library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/open-library")>()),
  editionIdByIsbn: async () => openLibrary.isbnHit,
}));
vi.mock("@/lib/rate-limit", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/rate-limit")>();
  return { ...real, rateLimited: vi.fn(real.rateLimited) };
});

const { createManualBook, updateManualBook, updateBookData } =
  await import("@/lib/actions/books");
const { searchManualBooks, manualBookIdByIsbn, canEditManualBook } =
  await import("@/lib/queries/manual-books");
const { isManualId } = await import("@/lib/manual-books");
const { loadBook } = await import("@/lib/books");
const { rateLimited } = await import("@/lib/rate-limit");

const input = {
  title: "O avesso da pele",
  authors: "Jeferson Tenório",
  publisher: "Companhia das Letras",
  publishedDate: "2020",
  pageCount: "192",
  language: "pt",
  isbn: "978-85-359-3339-0",
};

async function create(data: Partial<typeof input> = {}) {
  const result = await createManualBook({ ...input, ...data });
  if (!result.ok || !result.data) throw new Error(JSON.stringify(result));
  return result.data;
}

async function otherUser() {
  const now = new Date();
  await testDb.user.create({
    data: {
      id: "user-other",
      name: "Outro Leitor",
      email: "outro@example.com",
      emailVerified: true,
      handle: "outro",
      createdAt: now,
      updatedAt: now,
    },
  });
}

beforeEach(() => {
  openLibrary.isbnHit = null;
  vi.mocked(rateLimited).mockClear();
});

describe("manual books", () => {
  it("requires a session", async () => {
    viewer.id = null;
    expect((await createManualBook(input)).ok).toBe(false);
    expect(
      await testDb.book.count({ where: { addedById: { not: null } } }),
    ).toBe(0);
  });

  it("creates a book with a generated cover, no synopsis and a work", async () => {
    const { id, existing } = await create();
    expect(existing).toBe(false);
    expect(isManualId(id)).toBe(true);
    const book = await testDb.book.findUniqueOrThrow({ where: { id } });
    expect(book).toMatchObject({
      title: "O avesso da pele",
      authors: ["Jeferson Tenório"],
      pageCount: 192,
      isbn13: "9788535933390",
      addedById: "user-test",
      coverUrl: null,
      description: null,
    });
    expect(book.workId).not.toBeNull();
    expect((await loadBook(id))?.title).toBe("O avesso da pele");
  });

  it("ignores cover and synopsis sent by the client", async () => {
    const { id } = await create({
      coverUrl: "https://evil.example/capa.jpg",
      description: "Sinopse copiada da editora",
    } as never);
    expect(
      await testDb.book.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({ coverUrl: null, description: null });
  });

  it("returns the existing book instead of duplicating", async () => {
    const first = await create();
    expect(await create()).toEqual({ id: first.id, existing: true });
    expect(await create({ isbn: "" })).toEqual({
      id: first.id,
      existing: true,
    });

    await testDb.book.create({
      data: { id: "OL9M", title: "Outro", authors: ["Alguém"] },
    });
    openLibrary.isbnHit = "OL9M";
    expect(
      await create({
        title: "Outro",
        authors: "Alguém",
        isbn: "9788501021052",
      }),
    ).toEqual({ id: "OL9M", existing: true });
    expect(
      await testDb.book.count({ where: { addedById: { not: null } } }),
    ).toBe(1);
  });

  it("validates the input", async () => {
    expect((await createManualBook({ ...input, title: "" })).ok).toBe(false);
    expect((await createManualBook({ ...input, isbn: "123" })).ok).toBe(false);
    expect((await createManualBook({ ...input, authors: "" })).ok).toBe(false);
  });

  it("limits how many books one reader registers per day", async () => {
    vi.mocked(rateLimited).mockResolvedValueOnce(true);
    const result = await createManualBook(input);
    expect(result.ok).toBe(false);
    expect(vi.mocked(rateLimited).mock.calls[0][0]).toBe(
      "action:manual-book:user-test",
    );
  });

  it("is found by title, author and ISBN", async () => {
    const { id } = await create();
    expect((await searchManualBooks("avesso")).map((b) => b.id)).toEqual([id]);
    expect((await searchManualBooks("TENÓRIO")).map((b) => b.id)).toEqual([id]);
    expect(
      (await searchManualBooks("978-85-359-3339-0")).map((b) => b.id),
    ).toEqual([id]);
    expect(await searchManualBooks("100%")).toEqual([]);
    expect(await searchManualBooks("rio")).toEqual([
      expect.objectContaining({ id }),
    ]);
    expect(await manualBookIdByIsbn("9788535933390")).toBe(id);
    expect(await manualBookIdByIsbn("9788501021052")).toBeNull();
  });

  it("lets the owner edit until someone else uses the book", async () => {
    const { id } = await create();
    expect(
      (await updateManualBook(id, { ...input, title: "O Avesso da Pele" })).ok,
    ).toBe(true);
    expect((await testDb.book.findUniqueOrThrow({ where: { id } })).title).toBe(
      "O Avesso da Pele",
    );

    await otherUser();
    viewer.id = "user-other";
    expect(await canEditManualBook(id, "user-other")).toBe(false);
    expect((await updateManualBook(id, input)).ok).toBe(false);

    await testDb.userBook.create({
      data: { userId: "user-other", bookId: id, status: "WANT" },
    });
    viewer.id = "user-test";
    expect(await canEditManualBook(id, "user-test")).toBe(false);
    expect((await updateManualBook(id, input)).ok).toBe(false);
  });

  it("refuses an ISBN that belongs to another book and non-manual ids", async () => {
    const { id } = await create();
    await testDb.book.create({
      data: {
        id: "OL9M",
        title: "Outro",
        authors: ["Alguém"],
        isbn13: "9788501021052",
      },
    });
    expect(
      (await updateManualBook(id, { ...input, isbn: "9788501021052" })).ok,
    ).toBe(false);
    expect((await updateManualBook("OL9M", input)).ok).toBe(false);
    expect((await updateManualBook("book-1", input)).ok).toBe(false);
  });

  it("lets an admin review it, which locks the owner out", async () => {
    const { id } = await create();
    expect((await updateBookData(id, { title: "x", authors: "y" })).ok).toBe(
      false,
    );
    await otherUser();
    await testDb.user.update({
      where: { id: "user-other" },
      data: { isAdmin: true },
    });
    viewer.id = "user-other";
    expect(
      (
        await updateBookData(id, {
          title: "O avesso da pele",
          authors: "Jeferson Tenório",
        })
      ).ok,
    ).toBe(true);
    const book = await testDb.book.findUniqueOrThrow({ where: { id } });
    expect(book.curatedById).toBe("user-other");
    expect(book.workId).not.toBeNull();
    expect(await canEditManualBook(id, "user-test")).toBe(false);
    expect(await canEditManualBook(id, "user-other")).toBe(true);
  });

  it("keeps the book when its creator deletes the account", async () => {
    const { id } = await create();
    await testDb.user.delete({ where: { id: "user-test" } });
    expect(
      (await testDb.book.findUniqueOrThrow({ where: { id } })).addedById,
    ).toBeNull();
    expect((await searchManualBooks("avesso")).map((b) => b.id)).toEqual([id]);
    expect(await manualBookIdByIsbn("9788535933390")).toBe(id);
  });

  it("is found without accents and by either ISBN length", async () => {
    const { id } = await create({
      title: "Grande Sertão",
      authors: "João Guimarães Rosa",
    });
    const ids = async (q: string) =>
      (await searchManualBooks(q)).map((b) => b.id);
    for (const q of ["sertao", "SERTÃO", "guimaraes", "8535933395"])
      expect(await ids(q)).toEqual([id]);
    expect(await manualBookIdByIsbn("8535933395")).toBe(id);

    await testDb.book.update({
      where: { id },
      data: { isbn13: null, isbn10: "8535933395" },
    });
    expect(await ids("978-85-359-3339-0")).toEqual([id]);
    expect(await manualBookIdByIsbn("9788535933390")).toBe(id);
  });

  it("leaves catalog books out of the search", async () => {
    await testDb.book.create({
      data: {
        id: "TRabcdefghij",
        title: "Tudo é rio",
        authors: ["Carla Madeira"],
        isbn13: "9788501021052",
      },
    });
    expect(await searchManualBooks("tudo e rio")).toEqual([]);
    expect(await manualBookIdByIsbn("9788501021052")).toBeNull();
  });
});
