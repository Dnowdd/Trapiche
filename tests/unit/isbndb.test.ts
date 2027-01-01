import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Isbndb = typeof import("@/lib/isbndb");
type Search = typeof import("@/lib/google-books");

const fetchMock = vi.fn<typeof fetch>();
const REAL = "https://images.isbndb.com/covers/1.jpg";
const FAKE = "https://images.isbndb.com/covers/2.jpg";
const DUNA = "9788576573135";
const TORTO = "9786580309313";

interface Reply {
  status?: number;
  body?: unknown;
  quota?: string;
}
let books: Record<string, unknown>[] = [];
let found: (language: string | null) => Reply = () => ({ body: { books: [] } });
let bulk: () => Reply = () => ({ body: { data: books } });
let openLibrary: unknown[] = [];

const calls = (part: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).includes(part));

let isbndb: Isbndb;
let search: Search;

beforeEach(async () => {
  books = [];
  openLibrary = [];
  found = () => ({ body: { books: [] } });
  bulk = () => ({ body: { data: books } });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    const { hostname, pathname, searchParams } = new URL(String(url));
    if (hostname === "images.isbndb.com")
      return new Response(null, {
        headers: { "x-image-not-found": String(String(url) === FAKE) },
      });
    if (hostname === "api2.isbndb.com") {
      const { status, body, quota } =
        pathname === "/books" ? bulk() : found(searchParams.get("language"));
      return new Response(JSON.stringify(body ?? {}), {
        status,
        headers: quota ? { ratelimit: quota } : {},
      });
    }
    if (hostname === "openlibrary.org")
      return Response.json({ docs: openLibrary });
    return Response.json({ items: [] });
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ISBN_DB_API_KEY", "secret-key");
  vi.stubEnv("GOOGLE_BOOKS_API_KEY", "test");
  vi.resetModules();
  isbndb = await import("@/lib/isbndb");
  search = await import("@/lib/google-books");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const record = (isbn13: string, more = {}) => ({
  isbn13,
  title: "Duna",
  authors: ["Frank Herbert"],
  language: "pt-br",
  image: REAL,
  ...more,
});

describe("ISBNdb records", () => {
  it("share one call when looked up together", async () => {
    books = [record(DUNA), record(TORTO, { title: "Torto arado" })];
    const [a, b, none] = await Promise.all([
      isbndb.findIsbndbBook(DUNA),
      isbndb.findIsbndbBook(TORTO),
      isbndb.findIsbndbBook("9788535914849"),
    ]);
    expect(a?.id).toBe(`IDB${DUNA}`);
    expect(b?.volumeInfo.title).toBe("Torto arado");
    expect(none).toBeNull();
    expect(calls("api2.isbndb.com")).toHaveLength(1);
    const [url, init] = calls("api2.isbndb.com")[0];
    expect(String(url)).not.toContain("secret-key");
    expect(new Headers(init?.headers).get("Authorization")).toBe("secret-key");
  });

  it("are cleaned before they reach the reader", async () => {
    books = [
      record(DUNA, {
        title: "O PLANALTO DO ITATIAIA (Portuguese Edition)",
        authors: ["Unknown Author", "HELTON LEITE", "Tradutora Teste"],
        date_published: "1900",
        pages: 1,
        image: FAKE,
        synopsis: "In a future North America, the rulers of Panem and the war.",
      }),
      record(TORTO, {
        date_published: "2019-08-01",
        pages: 262,
        synopsis:
          "Para o protagonista, matar nÃ£o causa remorso, mas tristeza.",
      }),
    ];
    const [messy, good] = await Promise.all(
      [DUNA, TORTO].map(isbndb.findIsbndbBook),
    );
    expect(messy?.volumeInfo).toMatchObject({
      title: "O Planalto do Itatiaia",
      authors: ["Helton Leite"],
      contributors: ["Tradutora Teste"],
      language: "pt",
    });
    for (const key of [
      "publishedDate",
      "pageCount",
      "imageLinks",
      "description",
    ] as const)
      expect(messy?.volumeInfo[key]).toBeUndefined();
    expect(good?.volumeInfo).toMatchObject({
      publishedDate: "2019",
      pageCount: 262,
      imageLinks: { thumbnail: REAL },
      description: expect.stringContaining("matar não causa"),
    });
  });

  it("keep a named edition out of the title and catalog cards out of the synopsis", async () => {
    books = [
      record(DUNA, {
        title: "Duna Edição Pottermore",
        synopsis: "1. Ficção. 2. Literatura infantojuvenil inglesa",
      }),
      record(TORTO, { title: "A edição perdida" }),
    ];
    const [named, plain] = await Promise.all(
      [DUNA, TORTO].map(isbndb.findIsbndbBook),
    );
    expect(named?.volumeInfo).toMatchObject({
      title: "Duna",
      subtitle: "Edição Pottermore",
      description: undefined,
    });
    expect(plain?.volumeInfo.title).toBe("A edição perdida");
  });

  it("without an author are left to the other sources", async () => {
    books = [record(DUNA, { authors: ["_"] })];
    expect(await isbndb.findIsbndbBook(DUNA)).toBeNull();
  });
});

describe("ISBNdb limits", () => {
  it("stop the calls after a 429 and let the other sources answer", async () => {
    bulk = () => ({
      status: 429,
      quota: '"rate";r=0;t=30, "daily";r=4000;t=9',
    });
    openLibrary = [
      {
        key: "/works/OL1W",
        title: "Duna",
        author_name: ["Frank Herbert"],
        editions: {
          docs: [{ key: "/books/OL1M", title: "Duna", isbn: [DUNA] }],
        },
      },
    ];
    const first = await search.smartSearch(DUNA);
    expect(first.works.map((w) => w.main.id)).toEqual(["OL1M"]);
    await expect(isbndb.findIsbndbBook(TORTO)).rejects.toThrow();
    expect(calls("api2.isbndb.com")).toHaveLength(1);
  });

  it("keep the last calls of the day for ISBN lookups", async () => {
    books = [record(DUNA)];
    bulk = () => ({
      body: { data: books },
      quota: '"rate";r=50;t=0, "daily";r=900;t=100',
    });
    await isbndb.findIsbndbBook(DUNA);
    expect(await isbndb.searchIsbndb("duna")).toEqual([]);
    expect(calls("/books/duna")).toHaveLength(0);
    books = [record(TORTO)];
    expect((await isbndb.findIsbndbBook(TORTO))?.id).toBe(`IDB${TORTO}`);
  });

  it("make no call without a key or once the plan has ended", async () => {
    vi.stubEnv("ISBNDB_RETIRED_AT", "2020-01-01");
    expect(await isbndb.findIsbndbBook(DUNA)).toBeNull();
    expect(await isbndb.searchIsbndb("duna")).toEqual([]);
    vi.stubEnv("ISBNDB_RETIRED_AT", "2999-01-01");
    expect(isbndb.isbndbEnabled()).toBe(true);
    vi.stubEnv("ISBN_DB_API_KEY", "");
    expect(await isbndb.findIsbndbBook(DUNA)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("search with ISBNdb", () => {
  const duna = (isbn: string, image: string) => ({
    body: { books: [record(isbn, { image, publisher: "Aleph" })] },
  });

  it("looks in both kinds of Portuguese", async () => {
    found = (language) => duna(language === "pt" ? DUNA : TORTO, REAL);
    const { works, google } = await search.smartSearch("duna", 10);
    expect(works).toHaveLength(1);
    expect(works[0].editions.map((e) => e.id).sort()).toEqual(
      [`IDB${TORTO}`, `IDB${DUNA}`].sort(),
    );
    expect(google).toEqual([]);
    expect(calls("googleapis")).toHaveLength(0);
  });

  const inOpenLibrary = {
    key: "/works/OL1W",
    title: "Duna",
    author_name: ["Frank Herbert"],
    editions: { docs: [{ key: "/books/OL1M", title: "Duna", isbn: [DUNA] }] },
  };
  const quotaLeft = async (daily: number) => {
    books = [record(TORTO)];
    bulk = () => ({
      body: { data: books },
      quota: `"rate";r=50;t=0, "daily";r=${daily};t=100`,
    });
    await isbndb.findIsbndbBook(TORTO);
  };

  it("does not wait for a slow Open Library once it has the title", async () => {
    vi.useFakeTimers();
    try {
      const answer = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation((url, init) =>
        String(url).includes("openlibrary.org")
          ? new Promise(() => {})
          : answer(url, init),
      );
      found = () => duna(DUNA, REAL);
      let works: unknown[] | undefined;
      void search.smartSearch("duna").then((r) => (works = r.works));
      await vi.advanceTimersByTimeAsync(600);
      expect(works).toBeUndefined();
      await vi.advanceTimersByTimeAsync(200);
      expect(works).toHaveLength(1);

      let byAuthor: unknown[] | undefined;
      void search
        .smartSearch("frank herbert")
        .then((r) => (byAuthor = r.works));
      await vi.advanceTimersByTimeAsync(2000);
      expect(byAuthor).toBeUndefined();
      await vi.advanceTimersByTimeAsync(600);
      expect(byAuthor).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("goes back to second place while typing when the day is running out", async () => {
    await quotaLeft(2000);
    openLibrary = [inOpenLibrary];
    await search.smartSearch("duna");
    expect(calls("/books/duna")).toHaveLength(0);
    await search.smartSearch("duna", 10, { thorough: true });
    expect(calls("/books/duna")).toHaveLength(2);
  });

  it("is not asked for the first letters of a title", async () => {
    openLibrary = [
      {
        ...inOpenLibrary,
        title: "It",
        editions: { docs: [{ key: "/books/OL2M", title: "It", cover_i: 1 }] },
      },
    ];
    await search.smartSearch("it");
    expect(calls("api2.isbndb.com")).toHaveLength(0);
  });

  it("leaves out bundles, digests and used book listings", async () => {
    const listed = [
      record("9788535914849", { title: "Kit Duna 6 volumes" }),
      record("9788532530783", {
        title: "Resumo literário e comentado de Duna",
      }),
      record("9786559210572", { publisher: "FisicalBook" }),
      record("9786555320268", { title: "Duna em vídeo", binding: "Video" }),
      record(DUNA, { title: "DUNA (PRÉ-VENDA COM BRINDE)" }),
    ];
    found = (language) => ({
      body: { books: language === "pt" ? listed : [] },
    });
    const ids = async (query: string) =>
      (await isbndb.searchIsbndb(query)).map((v) => v.id);
    expect(await ids("duna")).toEqual([`IDB${DUNA}`]);
    expect(await ids("kit duna")).toEqual(["IDB9788535914849"]);
  });

  it("cleans the notes a shop left in the title", async () => {
    const titled = async (title: string) => {
      books = [record(DUNA, { title })];
      vi.resetModules();
      const fresh: Isbndb = await import("@/lib/isbndb");
      return (await fresh.findIsbndbBook(DUNA))?.volumeInfo.title;
    };
    expect(await titled("VILAREJO, O (AUTOGRAFADO)")).toBe("O Vilarejo");
    expect(await titled("Conectadas + marcador")).toBe("Conectadas");
    expect(await titled("Sapiens - GOVERNO")).toBe("Sapiens");
    expect(await titled("Marcelo, Marmelo, Martelo")).toBe(
      "Marcelo, Marmelo, Martelo",
    );
  });

  it("finds a title typed with its author and leaves out classroom copies", async () => {
    found = (language) => ({
      body: {
        books:
          language === "pt"
            ? [record(DUNA)]
            : [
                record(TORTO, {
                  title: "Duna (PNLD 2021) Material do professor",
                }),
                record("9788535914849", {
                  title: "Romance de Frank Herbert Duna",
                }),
              ],
      },
    });
    const { works } = await search.smartSearch("duna frank herbert");
    expect(works.map((w) => w.main.id)).toEqual([
      `IDB${DUNA}`,
      "IDB9788535914849",
    ]);
  });

  it("puts what an author wrote before what was written about them", async () => {
    const by = (n: number, title: string, author: string) =>
      record(`978000000000${n}`, { title, authors: [author] });
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) =>
      String(url).includes("openlibrary.org")
        ? new Response("{}", { status: 503 })
        : answer(url, init),
    );
    found = (language) => ({
      body: {
        books:
          language === "pt"
            ? []
            : [
                by(1, "Ágata Cristina: uma biografia", "Joana Lima"),
                by(2, "Coleção Ágata Cristina", "Ágata Cristina"),
                by(3, "O trem azul", "Cristina, Ágata"),
                by(4, "O trem azul: romance", "Ágata Cristina"),
                by(5, "A casa torta", "Ágata Cristina"),
                by(6, "Morte no rio", "Ágata Cristina"),
              ],
      },
    });
    const titles = (await search.smartSearch("agata cristina")).works.map(
      (w) => w.main.volumeInfo.title,
    );
    expect(titles.slice(0, 3).sort()).toEqual([
      "A casa torta",
      "Morte no rio",
      "O trem azul",
    ]);
    expect(titles.slice(3)).toEqual([
      "Coleção Ágata Cristina",
      "Ágata Cristina: uma biografia",
    ]);
  });

  it("knows the authors of our own catalog without asking anyone", async () => {
    found = () => ({ status: 503 });
    const { works } = await search.smartSearch("machado de assis");
    expect(works.length).toBeGreaterThan(5);
    expect(
      works.every((w) => w.main.volumeInfo.authors?.[0] === "Machado de Assis"),
    ).toBe(true);
  });

  it("finds nothing when the books only share a word with the query", async () => {
    found = () => ({
      body: { books: [record(DUNA, { title: "O livro de Duna" })] },
    });
    expect(await search.smartSearch("xqzw livro abcd")).toMatchObject({
      works: [],
      degraded: false,
    });
    expect((await search.smartSearch("o livro de dun")).works).toHaveLength(1);
  });

  it("only calls it an outage when ISBNdb did not answer either", async () => {
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) =>
      String(url).includes("openlibrary.org")
        ? new Response("{}", { status: 503 })
        : answer(url, init),
    );
    expect(await search.smartSearch("nada disso existe")).toMatchObject({
      degraded: false,
    });
    found = () => ({ status: 503 });
    expect(await search.smartSearch("nem isto existe")).toMatchObject({
      degraded: true,
    });
  });

  it("prefers the source that has a real cover", async () => {
    books = [record(DUNA, { image: FAKE })];
    openLibrary = [
      {
        key: "/works/OL1W",
        title: "Duna",
        author_name: ["Frank Herbert"],
        editions: {
          docs: [{ key: "/books/OL1M", title: "Duna", cover_i: 5 }],
        },
      },
    ];
    const { works } = await search.smartSearch(DUNA);
    expect(works[0].main.id).toBe("OL1M");
  });
});
