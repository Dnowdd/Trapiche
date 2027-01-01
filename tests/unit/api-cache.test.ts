import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnavailableError } from "@/lib/action-error";
import { cachedJson } from "@/lib/api-cache";
import { getVolume, smartSearch } from "@/lib/google-books";
import { searchOpenLibrary } from "@/lib/open-library";

const fetchMock = vi.fn<typeof fetch>();
const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status });

let n = 0;
const freshUrl = () => `https://example.test/${++n}.json`;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GOOGLE_BOOKS_API_KEY", "test-key");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("catalog requests", () => {
  it("tell a missing record from an unavailable source", async () => {
    fetchMock.mockResolvedValueOnce(reply(404));
    expect(await cachedJson(freshUrl())).toBeNull();

    for (const status of [429, 403, 503]) {
      fetchMock.mockResolvedValueOnce(reply(status));
      await expect(cachedJson(freshUrl())).rejects.toBeInstanceOf(
        UnavailableError,
      );
    }
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(cachedJson(freshUrl())).rejects.toBeInstanceOf(
      UnavailableError,
    );
  });

  it("never take a rejected key for a missing book", async () => {
    fetchMock.mockResolvedValueOnce(
      reply(400, {
        error: { message: "API key not valid. Please pass a valid API key." },
      }),
    );
    await expect(cachedJson(freshUrl())).rejects.toBeInstanceOf(
      UnavailableError,
    );
    fetchMock.mockResolvedValueOnce(reply(400, { error: "bad query" }));
    expect(await cachedJson(freshUrl())).toBeNull();
  });

  it("remember the outcome without asking again", async () => {
    const missing = freshUrl();
    const down = freshUrl();
    fetchMock.mockResolvedValueOnce(reply(404));
    fetchMock.mockResolvedValueOnce(reply(429));
    await cachedJson(missing);
    await cachedJson(down).catch(() => null);
    expect(await cachedJson(missing)).toBeNull();
    await expect(cachedJson(down)).rejects.toBeInstanceOf(UnavailableError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retry a server error but not a rate limit", async () => {
    fetchMock.mockResolvedValueOnce(reply(500));
    fetchMock.mockResolvedValueOnce(reply(200, { ok: 1 }));
    expect(await cachedJson(freshUrl(), {}, undefined, undefined, 2)).toEqual({
      ok: 1,
    });
    fetchMock.mockResolvedValueOnce(reply(429));
    await cachedJson(freshUrl(), {}, undefined, undefined, 2).catch(() => null);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("never ask Google for an id that cannot exist", async () => {
    expect(await getVolume("../admin")).toBeNull();
    expect(await getVolume("curto")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("book search", () => {
  const edition = {
    docs: [
      {
        key: "/works/OL1W",
        title: "Duna",
        author_name: ["Frank Herbert"],
        editions: {
          docs: [
            { key: "/books/OL1M", title: "Duna", isbn: ["9788576573135"] },
          ],
        },
      },
    ],
  };

  it("drops the records that come without a title", async () => {
    const untitled = (key: string, title?: string) => ({
      key: `/works/${key}W`,
      author_name: ["Frank Herbert"],
      editions: {
        docs: [{ key: `/books/${key}M`, title, isbn: ["9788576573135"] }],
      },
    });
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("openlibrary.org/search.json")
        ? reply(200, { docs: [untitled("OL7"), untitled("OL8", "Duna")] })
        : reply(200, { items: [] }),
    );
    expect(
      (await searchOpenLibrary("sem titulo")).map((v) => [
        v.id,
        v.volumeInfo.title,
      ]),
    ).toEqual([["OL8M", "Duna"]]);
  });

  it("does not ask Google when the ISBN was already found", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("openlibrary.org/search.json")
        ? reply(200, edition)
        : reply(200, { items: [] }),
    );
    const found = await smartSearch("9788576573135");
    expect(found.works.map((w) => w.main.id)).toEqual(["OL1M"]);
    expect(found.degraded).toBe(false);
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("googleapis")),
    ).toBe(false);
  });

  function brazilian(record: unknown, status = 200) {
    fetchMock.mockImplementation(async (url) => {
      const { hostname } = new URL(String(url));
      if (hostname === "brasilapi.com.br") return reply(status, record);
      return hostname === "openlibrary.org"
        ? reply(200, { docs: [] })
        : reply(200, {
            items: [{ id: "googlegoogle", volumeInfo: { title: "Do Google" } }],
          });
    });
  }
  const asked = (host: string) =>
    fetchMock.mock.calls.filter(([url]) => String(url).includes(host)).length;

  it("asks the CBL for a Brazilian ISBN before Google", async () => {
    brazilian({
      title: "Livro brasileiro",
      authors: ["Autora Teste", "Tradutora Teste"],
      publisher: "Editora Teste*",
      year: 2021,
      page_count: 1,
      dimensions: { width: 14, height: 21, unit: "CENTIMETER" },
    });
    const found = await smartSearch("978-65-5532-026-8");
    expect(found.works.map((w) => w.main)).toMatchObject([
      {
        id: "CBL9786555320268",
        volumeInfo: { authors: ["Autora Teste"], publisher: "Editora Teste" },
      },
    ]);
    expect(found.works[0].main.volumeInfo.pageCount).toBeUndefined();
    expect(asked("googleapis")).toBe(0);
  });

  it("goes on to Google when the CBL has no author or is down", async () => {
    brazilian({ title: "Sem autor", authors: [] });
    expect(await smartSearch("9788532530783")).toMatchObject({
      works: [],
      google: [{ id: "googlegoogle" }],
      degraded: false,
    });
    brazilian({}, 503);
    expect(await smartSearch("9786559210572")).toMatchObject({
      works: [],
      google: [{ id: "googlegoogle" }],
    });
  });

  it("never asks the CBL for a foreign ISBN", async () => {
    brazilian({ title: "Livro", authors: ["Alguém"] });
    await smartSearch("9780141036144");
    expect(asked("brasilapi")).toBe(0);
    expect(asked("googleapis")).toBe(1);
  });

  it("says when the sources are down instead of finding nothing", async () => {
    fetchMock.mockImplementation(async () => reply(503));
    expect(await smartSearch("um livro qualquer")).toMatchObject({
      works: [],
      google: [],
      degraded: true,
    });
    fetchMock.mockImplementation(async () => reply(200, { docs: [] }));
    expect(await smartSearch("outro livro sem nada")).toMatchObject({
      works: [],
      degraded: false,
    });
  });

  const doc = (n: number, title: string, author: string, editions: number) => ({
    key: `/works/OL${n}W`,
    title,
    author_name: [author],
    edition_count: editions,
    editions: {
      docs: [{ key: `/books/OL${n}M`, title, isbn: ["9788576573135"] }],
    },
  });

  function openLibrary(
    byAuthor: unknown[],
    byTitle: unknown[],
    authors: unknown[] = [],
  ) {
    fetchMock.mockImplementation(async (url) => {
      const u = new URL(String(url));
      if (u.pathname === "/search/authors.json")
        return reply(200, { docs: authors });
      return u.searchParams.get("q")?.startsWith("author_key:")
        ? reply(200, { docs: byAuthor })
        : reply(200, { docs: byTitle });
    });
  }

  it("searches the same thing in any case and spacing", async () => {
    openLibrary([], [doc(41, "Vento norte", "Autora Dali", 3)]);
    const asked = () => fetchMock.mock.calls.map(([url]) => String(url)).sort();
    const upper = await smartSearch("  VENTO   NORTE ");
    const first = asked();
    fetchMock.mockClear();
    const lower = await smartSearch("vento norte");
    expect(lower).toEqual(upper);
    expect(first.length).toBeGreaterThan(0);
    expect(asked().every((url) => first.includes(url))).toBe(true);
  });

  it("does not lose a book whose edition has a broken accent", async () => {
    const broken = doc(43, "Canções do cais", "Autora Dali", 23);
    broken.editions.docs[0].title = "Canço es do cais";
    openLibrary([], [broken, doc(44, "Canções do cais", "Outra Pessoa", 1)]);
    const found = await smartSearch("canções do cais");
    expect(found.works[0].main.volumeInfo).toMatchObject({
      title: "Canções do cais",
      authors: ["Autora Dali"],
    });
  });

  it("finds a book whose name was mistyped", async () => {
    fetchMock.mockImplementation(async (url) => {
      const q = new URL(String(url)).searchParams.get("q") ?? "";
      const hit = q.includes("*") || q.startsWith("farol submerso");
      return reply(200, {
        docs: hit ? [doc(42, "Farol submerso", "Autora Dali", 3)] : [],
      });
    });
    const found = await smartSearch("farl submerzo");
    expect(found.corrected).toBe("farol submerso");
    expect(found.works[0].main.volumeInfo.title).toBe("Farol submerso");
  });

  it("puts the books an author wrote before the books about them", async () => {
    openLibrary(
      [doc(11, "Mar morto", "Clara Teste", 7)],
      [doc(12, "Clara Teste", "Outra Pessoa", 1)],
      [{ key: "OL7A", name: "Clara Teste", work_count: 9 }],
    );
    const found = await smartSearch("clara teste");
    expect(found.works.map((w) => w.main.volumeInfo.title)).toEqual([
      "Mar morto",
      "Clara Teste",
    ]);
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("googleapis")),
    ).toBe(false);
  });

  it("keeps a famous title ahead of an author with the same name", async () => {
    openLibrary(
      [doc(21, "Manual de jardinagem", "Bruxo Famoso", 1)],
      [doc(22, "Bruxo Famoso", "Escritora Conhecida", 90)],
      [{ key: "OL8A", name: "Bruxo Famoso", work_count: 9 }],
    );
    const found = await smartSearch("bruxo famoso");
    expect(found.works[0].main.volumeInfo.title).toBe("Bruxo Famoso");
  });

  it("joins the records of an author known by another name", async () => {
    openLibrary(
      [doc(31, "Porto", "Jonas Leal Prado de Faria", 40)],
      [],
      [
        {
          key: "OL1A",
          name: "Jonas Leal Prado de Faria",
          alternate_names: ["JONAS PRADO", "Jonas Prado"],
          work_count: 351,
        },
        { key: "OL2A", name: "Jonas Prado", work_count: 7 },
      ],
    );
    const found = await smartSearch("jonas prado");
    expect(found.authors).toEqual([{ name: "Jonas Prado", works: 351 }]);
    expect(found.works[0].main.volumeInfo.authors).toEqual(["Jonas Prado"]);
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes("author_key%3A%28OL1A+OR+OL2A%29"),
      ),
    ).toBe(true);
  });
});
