import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testDb, viewer } from "./setup";

vi.mock("@/lib/books", (importOriginal) => importOriginal());

const { ensureBook, loadBook } = await import("@/lib/books");
const { createManualBook } = await import("@/lib/actions/books");
const { matchBook } = await import("@/lib/import/process");
const { replaceIsbndbData } = await import("@/lib/maintenance");
const { updateBookData } = await import("@/lib/actions/books");
const { withTeamFixes } = await import("@/lib/queries/curated");
const { editionsOf, getBookPage } = await import("@/lib/queries/book");
const { loadEditions, setShelfStatus, switchEdition, updateProgress } =
  await import("@/lib/actions/shelf");
const { linkWork } = await import("@/lib/works");
const { findIsbndbBook } = await import("@/lib/isbndb");
const { apiBook } = await import("@/lib/api/serialize");

const COVER = "https://images.isbndb.com/covers/1.jpg";
const ISBNS = {
  viewed: "9788576573135",
  imported: "9786580309313",
  manual: "9788535914849",
  inCbl: "9786559210572",
  nowhere: "9788532530783",
  curated: "9786555320268",
};
const titles = new Map(
  Object.entries(ISBNS).map(([name, isbn]) => [isbn, `Livro ${name}`]),
);
const fetchMock = vi.fn<typeof fetch>();
const asked = (host: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).includes(host)).length;

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => {
    const { hostname, pathname } = new URL(String(url));
    if (hostname === "images.isbndb.com") return new Response(null);
    if (hostname === "api2.isbndb.com" && init?.body) {
      const { isbns } = JSON.parse(String(init.body)) as { isbns: string[] };
      return Response.json({
        data: isbns.map((isbn13) => ({
          isbn13,
          title: titles.get(isbn13),
          authors: ["Tradutora Teste", "Autora Teste"],
          publisher: "Editora Teste",
          image: COVER,
          pages: 200,
        })),
      });
    }
    if (hostname === "api2.isbndb.com" && !init?.body)
      return Response.json({
        books: [ISBNS.viewed, ISBNS.manual].map((isbn13) => ({
          isbn13,
          title: "Livro viewed",
          authors: ["Tradutora Teste"],
          publisher: "Editora Teste",
          image: COVER,
        })),
      });
    if (hostname === "brasilapi.com.br" && pathname.endsWith(ISBNS.inCbl))
      return Response.json({
        title: "Livro da CBL",
        authors: ["Autora Teste"],
        publisher: "Editora da CBL",
      });
    if (hostname === "brasilapi.com.br")
      return new Response("{}", { status: 404 });
    return Response.json({ docs: [], items: [] });
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ISBN_DB_API_KEY", "test");
  vi.stubEnv("GOOGLE_BOOKS_API_KEY", "test");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const saved = (id: string) => testDb.book.findUnique({ where: { id } });

describe("books from ISBNdb", () => {
  it("are saved when a reader uses them, not when someone looks", async () => {
    const id = `IDB${ISBNS.viewed}`;
    expect(await loadBook(id)).toMatchObject({
      title: "Livro viewed",
      coverUrl: COVER,
    });
    expect(await saved(id)).toBeNull();
    await ensureBook(id);
    expect(await saved(id)).toMatchObject({ isbn13: ISBNS.viewed });
  });

  it("are the first choice of an import, even listed under the translator", async () => {
    expect(
      await matchBook({
        title: "Livro imported",
        author: "Autora Teste",
        isbn: ISBNS.imported,
      }),
    ).toBe(`IDB${ISBNS.imported}`);
    expect(asked("openlibrary.org")).toBe(0);
  });

  it("are not taken for another title with the same ISBN", async () => {
    expect(
      await matchBook({
        title: "Outra coisa",
        author: "Autora Teste",
        isbn: ISBNS.imported,
      }),
    ).toBeNull();
  });

  it("spare a reader from adding a book by hand", async () => {
    viewer.id = "user-test";
    const res = await createManualBook({
      title: "Livro manual",
      authors: "Autora Teste",
      isbn: ISBNS.manual,
    });
    expect(res).toMatchObject({
      ok: true,
      data: { id: `IDB${ISBNS.manual}`, existing: true },
    });
  });

  it("list the other editions on the book page", async () => {
    const book = await ensureBook(`IDB${ISBNS.viewed}`);
    const { editions } = await editionsOf(book);
    expect(editions.map((e) => e.cover.id)).toEqual([`IDB${ISBNS.manual}`]);
  });

  it("take over what was marked on an edition from another source", async () => {
    viewer.id = "user-test";
    await testDb.book.create({
      data: {
        id: "mine",
        title: "Livro viewed",
        authors: ["Tradutora Teste"],
        pageCount: 100,
      },
    });
    await linkWork(
      await testDb.book.findUniqueOrThrow({ where: { id: "mine" } }),
    );
    await setShelfStatus("mine", "READING");
    await updateProgress("mine", { currentPage: 50 });
    const target = `IDB${ISBNS.viewed}`;

    const page = await getBookPage(target, "user-test");
    expect(await saved(target)).toBeNull();
    expect(page?.viewer).toMatchObject({
      marked: false,
      otherEditions: [{ id: "mine", currentPage: 50, pageCount: 100 }],
    });

    const listed = await loadEditions("mine");
    expect(listed.ok && listed.data?.editions.map((e) => e.cover.id)).toContain(
      target,
    );
    expect(await switchEdition("mine", target, { currentPage: 63 })).toEqual({
      ok: true,
    });
    expect(await testDb.userBook.findMany()).toMatchObject([
      { bookId: target, status: "READING", currentPage: 63 },
    ]);
  });

  it("lose a bad cover everywhere once the team removes it", async () => {
    await testDb.user.update({
      where: { id: "user-test" },
      data: { isAdmin: true },
    });
    const id = `IDB${ISBNS.viewed}`;
    const edit = { title: "Livro viewed", authors: "Autora Teste" };
    expect((await updateBookData(id, { ...edit, coverUrl: COVER })).ok).toBe(
      true,
    );
    expect((await updateBookData(id, { ...edit, coverUrl: "" })).ok).toBe(true);
    const found = await findIsbndbBook(ISBNS.viewed);
    expect(found?.volumeInfo.imageLinks).toBeDefined();
    const [fixed] = await withTeamFixes([found!]);
    expect(fixed.volumeInfo.imageLinks).toBeUndefined();
  });

  it("go out through the public API without publisher, date and cover", async () => {
    const book = await ensureBook(`IDB${ISBNS.viewed}`);
    const sent = apiBook(book);
    expect(sent.source).toBe("isbndb");
    for (const field of ["publisher", "publishedDate", "coverUrl"])
      expect(sent).not.toHaveProperty(field);
  });
});

describe("covers missing from Open Library", () => {
  const openLibraryBook = (title: string, covers?: number[]) =>
    fetchMock.mockImplementation(
      ((answer) => async (url, init) => {
        const { hostname, pathname } = new URL(String(url));
        return hostname === "openlibrary.org" && pathname.startsWith("/books/")
          ? Response.json({
              key: pathname.replace(".json", ""),
              title,
              covers,
              isbn_13: [ISBNS.viewed],
            })
          : answer(url, init);
      })(fetchMock.getMockImplementation()!),
    );

  it("come from ISBNdb and stay out of the public API", async () => {
    openLibraryBook("Livro viewed");
    const book = await loadBook("OL1001M");
    expect(book?.coverUrl).toBe(COVER);
    expect(apiBook((await saved("OL1001M"))!).coverUrl).toBeNull();
  });

  it("are not taken from another title, nor asked for when there is one", async () => {
    openLibraryBook("Outro título");
    expect((await loadBook("OL1002M"))?.coverUrl).toBeNull();
    openLibraryBook("Livro viewed", [77]);
    const before = asked("api2.isbndb.com");
    expect((await loadBook("OL1003M"))?.coverUrl).toContain("/b/id/77-L.jpg");
    expect(asked("api2.isbndb.com")).toBe(before);
  });

  it("reach books saved without one a day ago", async () => {
    openLibraryBook("Livro viewed");
    const old = { title: "Livro viewed", authors: [], isbn13: ISBNS.viewed };
    const syncedAt = new Date(Date.now() - 2 * 86_400_000);
    await testDb.book.create({ data: { id: "OL1004M", ...old, syncedAt } });
    expect((await loadBook("OL1004M"))?.coverUrl).toBe(COVER);
  });
});

describe("leaving ISBNdb", () => {
  it("replaces everything that came from it and keeps the books", async () => {
    const at = new Date("2026-01-10");
    const paid = {
      title: "Título pago",
      authors: ["Autora Teste"],
      publisher: "Editora paga",
      description: "Sinopse paga",
      coverUrl: COVER,
      pageCount: 200,
      syncedAt: at,
    };
    const id = (isbn: string) => `IDB${isbn}`;
    await testDb.book.createMany({
      data: [
        { id: id(ISBNS.inCbl), isbn13: ISBNS.inCbl, ...paid },
        { id: id(ISBNS.nowhere), isbn13: ISBNS.nowhere, ...paid },
        { id: id(ISBNS.curated), ...paid, curatedAt: at, title: "Da equipe" },
        { id: "OL999M", ...paid },
      ],
    });
    expect(await replaceIsbndbData()).toEqual({ active: false });

    vi.stubEnv("ISBNDB_RETIRED_AT", "2026-02-01");
    expect(await replaceIsbndbData()).toMatchObject({
      active: true,
      failed: 0,
      left: 0,
    });
    expect(await saved(id(ISBNS.inCbl))).toMatchObject({
      title: "Livro da CBL",
      publisher: "Editora da CBL",
      description: null,
      coverUrl: null,
      pageCount: null,
    });
    expect(await saved(id(ISBNS.nowhere))).toMatchObject({
      title: "Título pago",
      publisher: null,
      description: null,
      coverUrl: null,
    });
    expect(await saved(id(ISBNS.curated))).toMatchObject({
      title: "Da equipe",
      description: null,
      coverUrl: null,
    });
    expect(await saved("OL999M")).toMatchObject({
      publisher: "Editora paga",
      coverUrl: null,
    });
    expect(asked("api2.isbndb.com")).toBe(0);
    expect(await replaceIsbndbData()).toMatchObject({ replaced: 0, left: 0 });
  });
});
