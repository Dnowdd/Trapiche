import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();
const calls = (host: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).includes(host)).length;

const DUNA = "9788576573135";
const TORTO = "9786580309313";
let dailyLeft = 5000;

let google: typeof import("@/lib/google-books");
let isbndb: typeof import("@/lib/isbndb");
let openLibrary: typeof import("@/lib/open-library");
let reach: typeof import("@/lib/reach");

beforeEach(async () => {
  dailyLeft = 5000;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => {
    const { hostname, pathname } = new URL(String(url));
    if (hostname === "api2.isbndb.com") {
      const isbns = init?.body
        ? (JSON.parse(String(init.body)) as { isbns: string[] }).isbns
        : [];
      return Response.json(
        {
          data: isbns.map((isbn13) => ({
            isbn13,
            title: "Duna",
            authors: ["Frank Herbert"],
          })),
        },
        { headers: { ratelimit: `"rate";r=50;t=0, "daily";r=${dailyLeft}` } },
      );
    }
    if (hostname === "www.googleapis.com")
      return Response.json({
        id: pathname.split("/").at(-1),
        volumeInfo: { title: "Duna" },
      });
    return Response.json({ docs: [] });
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ISBN_DB_API_KEY", "test");
  vi.stubEnv("GOOGLE_BOOKS_API_KEY", "test");
  vi.resetModules();
  google = await import("@/lib/google-books");
  isbndb = await import("@/lib/isbndb");
  openLibrary = await import("@/lib/open-library");
  reach = await import("@/lib/reach");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const volumeId = (n: number) => `vol${String(n).padStart(9, "0")}`;

describe("reach of a page", () => {
  it("keeps crawlers from asking anyone", async () => {
    await reach.withinReach("stored", async () => {
      for (const ask of [
        () => google.getVolume(volumeId(1)),
        () => isbndb.findIsbndbBook(DUNA),
        () => isbndb.searchIsbndb("duna"),
        () => openLibrary.searchOpenLibraryPt("duna"),
      ])
        await expect(ask()).rejects.toSatisfy(reach.isByDesign);
      expect((await google.smartSearch("duna")).works).toEqual([]);
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lets a visitor's page ask only sources without a quota", async () => {
    await reach.withinReach("visitor", async () => {
      await expect(google.getVolume(volumeId(1))).rejects.toThrow();
      await expect(isbndb.findIsbndbBook(DUNA)).rejects.toThrow();
      await openLibrary.searchOpenLibraryPt("duna");
    });
    expect(calls("googleapis.com") + calls("isbndb.com")).toBe(0);
    expect(calls("openlibrary.org")).toBeGreaterThan(0);
  });

  it("does not make a refused lookup fail for people afterwards", async () => {
    await reach
      .withinReach("stored", () => isbndb.findIsbndbBook(DUNA))
      .catch(() => null);
    expect((await isbndb.findIsbndbBook(DUNA))?.id).toBe(`IDB${DUNA}`);
  });

  it("caps the books visitors open, without touching search and import", async () => {
    const open = (n: number) =>
      reach.withinReach("opening", () => google.getVolume(volumeId(n)));
    for (let n = 0; n < 100; n++) await open(n);
    await expect(open(100)).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof reach.OutOfReach && !reach.isByDesign(err),
    );
    expect(calls("googleapis.com")).toBe(100);
    expect((await google.getVolume(volumeId(100)))?.id).toBe(volumeId(100));
  });

  it("leaves the last ISBNdb calls of the day to search and import", async () => {
    dailyLeft = 1500;
    await isbndb.findIsbndbBook(DUNA);
    await expect(
      reach.withinReach("member", () => isbndb.findIsbndbBook(TORTO)),
    ).rejects.toThrow();
    expect(calls("api2.isbndb.com")).toBe(1);
    expect((await isbndb.findIsbndbBook(TORTO))?.id).toBe(`IDB${TORTO}`);
    expect(isbndb.canSearchIsbndb()).toBe(true);
  });
});
