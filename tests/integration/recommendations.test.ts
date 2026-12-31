import { describe, expect, it } from "vitest";
import { getCatalog } from "@/app/catalog";
import { getRecommendations } from "@/lib/queries/recommendations";
import { testDb } from "./setup";

const ME = "user-test";

async function read(id: string, title: string, author: string, more = {}) {
  await testDb.book.create({ data: { id, title, authors: [author], ...more } });
  await testDb.userBook.create({
    data: { userId: ME, bookId: id, status: "READ" },
  });
}
const onHome = () => getRecommendations(ME, 8, { fallback: false });

describe("recommendations on the home", () => {
  it("fill the row for a reader of foreign books, with no peers around", async () => {
    await read("hobbit", "O Hobbit", "J.R.R. Tolkien");
    const found = await onHome();
    expect(found).toHaveLength(8);
    const catalog = new Map(getCatalog().map((b) => [b.id, b]));
    expect(catalog.get(found[0].book.id)?.themes).toContain("fantasia");
    expect(found[0].reason).toBe("Pra quem gostou de O Hobbit");
    expect(found[0].book.coverUrl).toBeTruthy();
  });

  it("never show more than two books by one author", async () => {
    await read("dom", "Dom Casmurro", "Machado de Assis");
    for (let i = 0; i < 12; i++)
      await testDb.book.create({
        data: {
          id: `machado-${i}`,
          title: `Conto ${"abcdefghijkl"[i]}`,
          authors: ["Machado de Assis"],
          coverUrl: "https://covers.openlibrary.org/b/id/1-L.jpg",
        },
      });
    const authors = (await onHome()).map((r) => r.book.author);
    expect(authors).toHaveLength(8);
    expect(authors.filter((a) => a === "Machado de Assis")).toHaveLength(2);
  });

  it("leave out what is on the shelf in any edition, low ratings and hidden books", async () => {
    await read("torto", "Torto arado", "Itamar Vieira Junior");
    await read("ruim", "It", "Stephen King");
    await testDb.review.create({
      data: { userId: ME, bookId: "ruim", rating: 1 },
    });
    const before = await onHome();
    expect(before.map((r) => r.book.title)).not.toContain("Torto Arado");
    expect(before.map((r) => r.reason)).not.toContain("Pra quem gostou de It");

    const { id, title, author } = before[0].book;
    await testDb.book.create({
      data: { id, title, authors: [author], hiddenAt: new Date() },
    });
    expect((await onHome()).map((r) => r.book.id)).not.toContain(id);
  });
});
