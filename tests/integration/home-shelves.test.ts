import { describe, expect, it, vi } from "vitest";
import { getForYou, getThemeShelves } from "@/lib/queries/home-shelves";
import { getHomeBooks } from "@/lib/queries/home";
import { testDb } from "./setup";

const ME = "user-test";
const ids = async () =>
  (await getThemeShelves(ME)).flatMap((s) => s.books.map((b) => b.id));

describe("theme shelves on the home", () => {
  it("fill four rows without repeating a book of the page or asking the network", async () => {
    const network = vi.spyOn(globalThis, "fetch");
    const shelves = await getThemeShelves(ME);
    expect(shelves.map((s) => s.books.length)).toEqual([8, 8, 8, 8]);
    const titles = [
      ...shelves.flatMap((s) => s.books),
      ...(await getForYou(ME)).map((r) => r.book),
      ...(await getHomeBooks()).items.map((i) => i.book),
    ].map((b) => b.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(network).not.toHaveBeenCalled();
    network.mockRestore();
  });

  it("leave out books on the shelf and hidden books", async () => {
    const [owned, hidden] = await ids();
    await testDb.book.create({
      data: { id: owned, title: "Na estante", authors: ["A"] },
    });
    await testDb.userBook.create({
      data: { userId: ME, bookId: owned, status: "WANT" },
    });
    await testDb.book.create({
      data: {
        id: hidden,
        title: "Escondido",
        authors: ["B"],
        hiddenAt: new Date(),
      },
    });
    const after = await ids();
    expect(after).not.toContain(owned);
    expect(after).not.toContain(hidden);
  });
});
