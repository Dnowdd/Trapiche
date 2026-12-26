import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnavailableError } from "@/lib/action-error";
import { cachedJson } from "@/lib/api-cache";
import { getVolume, smartSearch } from "@/lib/google-books";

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
});
