import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testDb, viewer } from "./setup";

vi.mock("@/lib/books", (importOriginal) => importOriginal());

const { loadSavedBook } = await import("@/lib/books");
const { getPublicBook, getViewerBook } =
  await import("@/lib/queries/book-page");
const { byAuthor, editionsOf, relatedBooks } =
  await import("@/lib/queries/book");
const { getAuthorPage, getPublisherPage } =
  await import("@/lib/queries/people");
const { withinReach } = await import("@/lib/reach");
const { isOutage } = await import("@/lib/action-error");
const { rateLimited } = await import("@/lib/rate-limit");

const fetchMock = vi.fn<typeof fetch>();
const asked = (host: string) =>
  fetchMock.mock.calls.filter(([url]) => new URL(String(url)).hostname === host)
    .length;
const quotaCalls = () => asked("www.googleapis.com") + asked("api2.isbndb.com");
const quotaPaths = () => [
  ...new Set(
    fetchMock.mock.calls
      .map(([url]) => new URL(String(url)))
      .filter((u) => /googleapis|isbndb/.test(u.hostname))
      .map((u) => u.pathname),
  ),
];

const GOOGLE_ID = "abcdefghijkl";
const ISBN = "9788576573135";
const OLD = new Date(0);

beforeEach(async () => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    const { hostname, pathname } = new URL(String(url));
    if (hostname === "www.googleapis.com" && pathname.endsWith(GOOGLE_ID))
      return Response.json({
        id: GOOGLE_ID,
        volumeInfo: { title: "Livro do Google", authors: ["Autora Salva"] },
      });
    if (hostname === "openlibrary.org" && pathname === "/books/OL801M.json")
      return Response.json({
        key: "/books/OL801M",
        title: "Livro novo",
        isbn_13: [ISBN],
      });
    return Response.json({ docs: [], items: [] });
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ISBN_DB_API_KEY", "test");
  vi.stubEnv("GOOGLE_BOOKS_API_KEY", "test");
  viewer.id = null;
  await testDb.book.createMany({
    data: [
      {
        id: "OL800M",
        title: "Livro salvo",
        authors: ["Autora Salva"],
        publisher: "Editora Salva",
        isbn13: ISBN,
        syncedAt: OLD,
      },
      {
        id: "savedgoogle1",
        title: "Outro livro salvo",
        authors: ["Autora Salva"],
        publisher: "Editora Salva",
        syncedAt: OLD,
      },
      {
        id: "OL802M",
        title: "Cadastro de leitor",
        authors: ["Autora Salva"],
        addedById: "user-test",
      },
    ],
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  viewer.id = "user-test";
});

async function openPage(id: string, reach: "visitor" | "stored") {
  const bundle = await getPublicBook(id, reach);
  if (!bundle || bundle.redirect !== null) return bundle;
  const { book } = bundle.data;
  const extras = await withinReach(reach, () =>
    Promise.all([
      editionsOf(book),
      byAuthor(book, book.authors[0]),
      relatedBooks(book.id, book.categories, book.authors[0]),
    ]),
  );
  return { book, partial: extras.some((e) => e.partial) };
}

describe("pages opened by a crawler", () => {
  it("show saved books without a single outside call", async () => {
    for (const id of ["OL800M", "savedgoogle1"])
      expect(await openPage(id, "stored")).toMatchObject({
        book: { id },
        partial: false,
      });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answer 'not found' for a book that is not saved, and save nothing", async () => {
    const before = await testDb.book.count();
    for (const id of ["OL801M", GOOGLE_ID, `IDB${ISBN}`]) {
      expect(await openPage(id, "stored")).toBeNull();
      expect(await loadSavedBook(id)).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await testDb.book.count()).toBe(before);
  });

  it("list an author's and a publisher's saved books", async () => {
    const [author, publisher, unknown] = await withinReach("stored", () =>
      Promise.all([
        getAuthorPage("Autora Salva"),
        getPublisherPage("editora salva"),
        getAuthorPage("Ninguém"),
      ]),
    );
    const ids = (page: typeof author | typeof publisher) =>
      page?.works.map((w) => w.cover.id).sort();
    expect(ids(author)).toEqual(["OL800M", "savedgoogle1"]);
    expect(ids(publisher)).toEqual(["OL800M", "savedgoogle1"]);
    expect(author?.partial).toBe(false);
    expect(unknown).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("pages opened without an account", () => {
  it("spend no quota on saved books, authors and publishers", async () => {
    for (const id of ["OL800M", "savedgoogle1"])
      expect(await openPage(id, "visitor")).toMatchObject({ partial: false });
    await withinReach("visitor", () =>
      Promise.all([
        getAuthorPage("Autora Salva"),
        getPublisherPage("Editora Salva"),
      ]),
    );
    expect(asked("openlibrary.org")).toBeGreaterThan(0);
    expect(quotaCalls()).toBe(0);
  });

  it("still open a book that is not saved yet", async () => {
    expect(await openPage(GOOGLE_ID, "visitor")).toMatchObject({
      book: { title: "Livro do Google" },
    });
    expect(quotaPaths()).toEqual([`/books/v1/volumes/${GOOGLE_ID}`]);
    expect(await openPage("OL801M", "visitor")).toMatchObject({
      book: { title: "Livro novo" },
    });
    expect(quotaPaths()).toEqual([`/books/v1/volumes/${GOOGLE_ID}`]);
  });
});

describe("a catalog that is down", () => {
  it("fails with a digest the error page knows", async () => {
    fetchMock.mockImplementation(
      async () => new Response("{}", { status: 503 }),
    );
    const err = await getPublicBook("OL899M").catch((e: unknown) => e);
    expect(isOutage(err)).toBe(true);
    expect(isOutage(new Error("bug"))).toBe(false);
    expect(await getPublicBook("OL800M")).not.toBeNull();
  });

  it("stops saving what visitors open past the daily cap", async () => {
    for (let i = 0; i < 1000; i++)
      await rateLimited("visitor-books", 1000, 24 * 3_600_000);
    expect(await openPage("OL801M", "visitor")).toMatchObject({
      book: { title: "Livro novo" },
    });
    expect(await testDb.book.count({ where: { id: "OL801M" } })).toBe(0);
  });
});

describe("pages opened by a signed-in reader", () => {
  it("keep every source", async () => {
    viewer.id = "user-test";
    const bundle = await getViewerBook("OL800M");
    expect(bundle).toMatchObject({ reach: "member", loggedIn: true });
    if (!bundle || bundle.redirect !== null) throw new Error("no book");
    await withinReach("member", () => editionsOf(bundle.data.book));
    expect(asked("www.googleapis.com")).toBeGreaterThan(0);
    expect(asked("api2.isbndb.com")).toBeGreaterThan(0);
  });
});
