import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expiredTags, testDb, viewer } from "./setup";

vi.mock("@/lib/books", (importOriginal) => importOriginal());

const { createManualBook } = await import("@/lib/actions/books");
const { addBookToList, createList } = await import("@/lib/actions/lists");
const { saveReview } = await import("@/lib/actions/reviews");
const { reportContent, resolveReport, restoreContent, setBookHidden } =
  await import("@/lib/actions/reports");
const { setShelfStatus } = await import("@/lib/actions/shelf");
const { handleAppRequest } = await import("@/lib/app-api/handle");
const { bookTag, CATALOG_TAG, HOME_TAG, listTag } =
  await import("@/lib/cache-tags");
const { loadBook } = await import("@/lib/books");
const { HIDDEN_BOOK, HIDDEN_TITLE } = await import("@/lib/hidden-books");
const { hasFakeIsbn } = await import("@/lib/isbn");
const { getHiddenBook, getPublicBook, getViewerBook } =
  await import("@/lib/queries/book-page");
const { searchCatalog } = await import("@/lib/queries/curated");
const { getHomeBooks, getHomeReviews } = await import("@/lib/queries/home");
const { getListPage } = await import("@/lib/queries/lists");
const { getAdminBooks, manualBookIdByIsbn, searchManualBooks } =
  await import("@/lib/queries/manual-books");
const { getAuthorPage } = await import("@/lib/queries/people");
const { getShelfPage } = await import("@/lib/queries/profile");
const { getReports } = await import("@/lib/queries/reports");
const { default: sitemap } = await import("@/app/sitemap");

const BOOK = "TR00000000000001";
const ISBN = "9788535902778";
const TITLE = "Livro Inventado";

async function person(id: string, isAdmin = false) {
  const now = new Date();
  await testDb.user.create({
    data: {
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      isAdmin,
      createdAt: now,
      updatedAt: now,
    },
  });
}

const as = async <T>(id: string | null, act: () => Promise<T>) => {
  viewer.id = id;
  return act();
};
const hide = (hidden = true) =>
  as("chefe", () => setBookHidden(BOOK, hidden)).then((r) =>
    expect(r.ok).toBe(true),
  );

beforeEach(async () => {
  vi.stubEnv("GOOGLE_BOOKS_API_KEY", "fake");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ docs: [], items: [] })),
  );
  await person("chefe", true);
  await person("bia");
  await testDb.book.create({
    data: {
      id: BOOK,
      title: TITLE,
      authors: ["Autora Falsa"],
      isbn13: ISBN,
      pageCount: 100,
      syncedAt: new Date(),
      addedById: "user-test",
    },
  });
});

describe("hiding a book", () => {
  it("is only for admins", async () => {
    viewer.id = "bia";
    expect(await setBookHidden(BOOK, true)).toMatchObject({ ok: false });
    viewer.id = null;
    expect(await setBookHidden(BOOK, true)).toMatchObject({ ok: false });
    expect(await loadBook(BOOK)).not.toBeNull();
  });

  it("closes the page for readers and keeps it reviewable by the team", async () => {
    viewer.id = "bia";
    expect(await getViewerBook(BOOK)).not.toBeNull();
    await hide();
    for (const tag of [bookTag(BOOK), HOME_TAG, CATALOG_TAG])
      expect(expiredTags).toContain(tag);

    expect(await getPublicBook(BOOK)).toBeNull();
    viewer.id = null;
    expect(await getHiddenBook(BOOK)).toBeNull();
    viewer.id = "bia";
    expect(await getViewerBook(BOOK)).toBeNull();
    expect(await getHiddenBook(BOOK)).toBeNull();
    viewer.id = "chefe";
    expect(await getHiddenBook(BOOK)).toMatchObject({
      admin: true,
      onShelf: false,
      cover: { title: TITLE },
      isbn: `ISBN ${ISBN}`,
    });

    await hide(false);
    viewer.id = "bia";
    expect(await getViewerBook(BOOK)).not.toBeNull();
  });

  it("takes it out of every place where books are found", async () => {
    await testDb.homePick.create({ data: { bookId: BOOK } });
    await testDb.review.create({
      data: { userId: "user-test", bookId: BOOK, rating: 5, text: "Ótimo" },
    });
    viewer.id = null;
    const found = async () => ({
      search: (await searchManualBooks(TITLE)).length,
      isbn: await manualBookIdByIsbn(ISBN),
      home: JSON.stringify(await getHomeBooks()).includes(BOOK),
      reviews: (await getHomeReviews()).length,
    });
    expect(await found()).toEqual({
      search: 1,
      isbn: BOOK,
      home: true,
      reviews: 1,
    });
    await hide();
    viewer.id = null;
    expect(await found()).toEqual({
      search: 0,
      isbn: null,
      home: false,
      reviews: 0,
    });
    expect(JSON.stringify(await sitemap())).not.toContain(BOOK);
  });

  it("takes a Google Books volume out of the search and the author page", async () => {
    const volume = {
      id: "abcdefghijkl",
      volumeInfo: {
        title: TITLE,
        authors: ["Autora Falsa"],
        language: "pt",
        imageLinks: { thumbnail: "https://books.google.com/x" },
      },
    };
    vi.mocked(fetch).mockImplementation(async (url) => {
      const { hostname, pathname } = new URL(String(url));
      if (hostname !== "www.googleapis.com")
        return Response.json({ docs: [], items: [] });
      return Response.json(
        pathname.endsWith(volume.id) ? volume : { items: [volume] },
      );
    });
    const found = async () => [
      JSON.stringify(await searchCatalog(TITLE)).includes(volume.id),
      JSON.stringify(await getAuthorPage("Autora Falsa")).includes(volume.id),
    ];
    expect(await found()).toEqual([true, true]);
    viewer.id = "chefe";
    expect((await setBookHidden(volume.id, true)).ok).toBe(true);
    expect(await found()).toEqual([false, false]);
    expect(await loadBook(volume.id)).toBeNull();
  });

  it("masks it where a reader already keeps it, and lets them remove it", async () => {
    viewer.id = "bia";
    expect((await setShelfStatus(BOOK, "READING")).ok).toBe(true);
    const list = await createList({ title: "Minha", visibility: "PUBLIC" });
    if (!list.ok) throw new Error(list.error);
    const listId = list.data!.id;
    expect((await addBookToList(listId, BOOK)).ok).toBe(true);
    await hide();
    expect(expiredTags).toContain(listTag(listId));

    viewer.id = "bia";
    const kept = async () =>
      JSON.stringify([
        await getListPage(listId, "bia"),
        await getShelfPage("bia", true, {}),
      ]);
    expect(await kept()).toContain(HIDDEN_TITLE);
    expect(await kept()).not.toContain(TITLE);
    expect(await getHiddenBook(BOOK)).toMatchObject({
      admin: false,
      onShelf: true,
      cover: { title: HIDDEN_TITLE },
      isbn: null,
    });

    expect((await setShelfStatus(BOOK, null)).ok).toBe(true);
    expect(await getHiddenBook(BOOK)).toBeNull();
    expect(await setShelfStatus(BOOK, "WANT")).toMatchObject({
      ok: false,
      error: HIDDEN_BOOK,
    });
  });

  it("refuses new records of it", async () => {
    await hide();
    viewer.id = "bia";
    const list = await createList({ title: "Outra", visibility: "PUBLIC" });
    if (!list.ok) throw new Error(list.error);
    for (const res of [
      await setShelfStatus(BOOK, "WANT"),
      await saveReview(BOOK, { rating: 5, text: "Oi", spoiler: false }),
      await addBookToList(list.data!.id, BOOK),
      await reportContent({ bookId: BOOK, reason: "fake" }),
      await createManualBook({
        title: TITLE,
        authors: "Autora Falsa",
        isbn: ISBN,
      }),
    ])
      expect(res).toMatchObject({ ok: false, error: HIDDEN_BOOK });
    expect(await testDb.userBook.count({ where: { bookId: BOOK } })).toBe(0);
  });

  it("shows readers' books and hidden books to the team", async () => {
    await testDb.book.create({
      data: {
        id: "TR00000000000002",
        title: "Número errado",
        isbn13: "9788535902779",
      },
    });
    const list = (filter: "readers" | "hidden" | "all", query = "") =>
      getAdminBooks({ query, filter, page: 0 });
    expect((await list("readers")).total).toBe(2);
    expect((await list("all")).total).toBe(3);
    expect((await list("hidden")).total).toBe(0);
    await hide();
    expect((await list("hidden")).items).toMatchObject([
      { id: BOOK, title: TITLE, hidden: true, badIsbn: false },
    ]);
    expect((await list("all", "numero")).items).toMatchObject([
      { badIsbn: true, hidden: false },
    ]);
  });
});

describe("reporting a book", () => {
  it("reaches the team, who hides and restores it from the report", async () => {
    viewer.id = "bia";
    expect(
      await reportContent({ bookId: BOOK, reason: "spoiler" }),
    ).toMatchObject({ ok: false });
    expect(await reportContent({ bookId: BOOK, reason: "fake" })).toMatchObject(
      { ok: true },
    );
    viewer.id = "chefe";
    const [report] = await getReports("OPEN");
    expect(report).toMatchObject({
      kind: "book",
      book: { id: BOOK, title: TITLE },
      author: { handle: "teste" },
      reasons: [{ reason: "Livro falso ou que não existe" }],
    });
    expect(report.text).toContain(`ISBN ${ISBN}`);

    expect((await resolveReport(report.id, "hide")).ok).toBe(true);
    expect(await loadBook(BOOK)).toBeNull();
    const [accepted] = await getReports("HIDDEN");
    expect(accepted.text).toContain(TITLE);
    expect((await restoreContent(report.id)).ok).toBe(true);
    expect(await loadBook(BOOK)).not.toBeNull();
  });

  it("works for a catalog book nobody added, and closes when it is hidden", async () => {
    viewer.id = "bia";
    expect(
      (await reportContent({ bookId: "book-1", reason: "offensive" })).ok,
    ).toBe(true);
    viewer.id = "chefe";
    expect(await getReports("OPEN")).toMatchObject([
      { kind: "book", author: null },
    ]);
    expect((await setBookHidden("book-1", true)).ok).toBe(true);
    expect(await getReports("OPEN")).toEqual([]);
    expect(await getReports("HIDDEN")).toHaveLength(1);
    expect((await setBookHidden("book-1", false)).ok).toBe(true);
    expect(await getReports("DISMISSED")).toHaveLength(1);
  });

  it("is available to the app", async () => {
    viewer.id = "bia";
    const res = await handleAppRequest(
      new Request("http://localhost:3100/api/app/v1", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3100",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          calls: [
            {
              method: "reports.create",
              params: { target: "bookId", targetId: BOOK, reason: "isbn" },
            },
          ],
        }),
      }),
    );
    expect((await res.json()).results).toMatchObject([{ ok: true }]);
    expect(await testDb.report.count({ where: { bookId: BOOK } })).toBe(1);
  });
});

describe("impossible ISBNs", () => {
  it("cannot be registered", async () => {
    for (const isbn of [
      "9788535902779",
      "0000000000",
      "123456789X",
      "9781234567897",
    ])
      expect(
        await createManualBook({ title: "Novo", authors: "Alguém", isbn }),
        isbn,
      ).toMatchObject({ ok: false });
    expect(await testDb.book.count({ where: { title: "Novo" } })).toBe(0);
  });

  it("keep a catalog book from ever being shown, until the team brings it back", async () => {
    const volume = (id: string, isbn: string) => ({
      id,
      volumeInfo: {
        title: `${TITLE} ${id}`,
        authors: ["Autora Falsa"],
        language: "pt",
        imageLinks: { thumbnail: "https://books.google.com/x" },
        industryIdentifiers: [{ type: "ISBN_13", identifier: isbn }],
      },
    });
    const fake = volume("fakefakefake", "9788535902779");
    const real = volume("realrealreal", "9788501021052");
    vi.mocked(fetch).mockImplementation(async (url) => {
      const { hostname, pathname } = new URL(String(url));
      if (hostname === "openlibrary.org" && pathname === "/books/OL9M.json")
        return Response.json({
          key: "/books/OL9M",
          title: "Do Open Library",
          isbn_10: ["8535902776"],
        });
      if (hostname !== "www.googleapis.com")
        return Response.json({ docs: [], items: [] });
      const one = [fake, real].find((v) => pathname.endsWith(v.id));
      return Response.json(one ?? { items: [fake, real] });
    });
    const shown = async (id: string) => [
      JSON.stringify(await searchCatalog(TITLE)).includes(id),
      JSON.stringify(await getAuthorPage("Autora Falsa")).includes(id),
      (await loadBook(id)) !== null,
    ];
    viewer.id = "bia";
    expect(await shown(real.id)).toEqual([true, true, true]);
    expect(await shown(fake.id)).toEqual([false, false, false]);
    expect(await loadBook("OL9M")).toBeNull();
    expect(await setShelfStatus(fake.id, "WANT")).toMatchObject({
      ok: false,
      error: HIDDEN_BOOK,
    });
    expect(
      await testDb.book.findUnique({ where: { id: fake.id } }),
    ).toMatchObject({ isbn13: "9788535902779", hiddenAt: expect.any(Date) });

    viewer.id = "chefe";
    expect((await setBookHidden(fake.id, false)).ok).toBe(true);
    await testDb.book.update({
      where: { id: fake.id },
      data: { syncedAt: new Date(0) },
    });
    expect(await shown(fake.id)).toEqual([true, true, true]);
    expect((await loadBook(fake.id))?.isbn13).toBeNull();
  });

  it("are hidden by the migration under the same rules as the app", async () => {
    const digits = (seed: number) =>
      String((seed * 7_919_317 + 104_729) % 1_000_000_000).padStart(9, "0");
    const thirteens = [
      ISBN,
      "978-85-359-0277-8",
      "\u200e9788891908254",
      "978.85.359.0277.8",
      "97885359027789 (v. 1)",
      "9788535902779",
      "9780000000002",
      "9781234567897",
      "9790060115615",
      "9791090636071",
      "1234567890128",
      "978853590277",
      "978853590277X",
      ...Array.from({ length: 200 }, (_, i) => `978${digits(i)}${i % 10}`),
    ];
    const tens = [
      "8535902775",
      "8535902776",
      "080442957X",
      "0000000000",
      "123456789X",
      ...Array.from(
        { length: 200 },
        (_, i) => `${digits(i)}${"0123456789X"[i % 11]}`,
      ),
    ];
    const books = [
      ...thirteens.map((isbn13) => ({ isbn13, isbn10: null })),
      ...tens.map((isbn10) => ({ isbn13: null, isbn10 })),
      { isbn13: "9788535902779", isbn10: "8535902775" },
      { isbn13: ISBN, isbn10: "8535902776" },
      { isbn13: "9788535902779", isbn10: "8535902776" },
      { isbn13: null, isbn10: null },
      { isbn13: "", isbn10: null },
    ].map((isbns, i) => ({ id: `OL${i}M`, title: "Do catálogo", ...isbns }));
    await testDb.book.createMany({ data: books });
    const sql = readFileSync(
      "prisma/migrations/20261230150000_hidden_books/migration.sql",
      "utf8",
    );
    await testDb.$executeRawUnsafe(sql.slice(sql.indexOf('UPDATE "Book"')));
    const hidden = await testDb.book.findMany({
      where: { hiddenAt: { not: null } },
      select: { id: true },
    });
    const expected = books
      .filter((b) => hasFakeIsbn([b.isbn13, b.isbn10]))
      .map((b) => b.id);
    expect(expected.length).toBeGreaterThan(300);
    expect(expected.length).toBeLessThan(books.length - 30);
    expect(hidden.map((b) => b.id).sort()).toEqual(expected.sort());
  });
});
