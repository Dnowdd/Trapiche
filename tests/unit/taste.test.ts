import { describe, expect, it } from "vitest";
import { suggestFromCatalog, type Liked } from "@/lib/taste";
import type { Theme } from "@/lib/themes";
import type { CatalogBook } from "@/lib/types/book";

const DAY = "2026-12-30";
const book = (title: string, author: string, themes: Theme[]): CatalogBook => ({
  id: title,
  isbn: title,
  slug: title,
  title,
  author,
  themes,
  pages: 0,
  glyph: "★",
  palette: { bg: "#000", fg: "#fff" },
});
const catalog = [
  book("Jantar Secreto", "Raphael Montes", ["suspense", "terror"]),
  book("Dias Perfeitos", "Raphael Montes", ["suspense", "terror"]),
  book("O Espadachim de Carvão", "Affonso Solano", ["fantasia", "aventura"]),
  book("Perdida", "Carina Rissi", ["romance", "jovem"]),
  book("Toda Poesia", "Paulo Leminski", ["poesia"]),
  book("Dom Casmurro", "Machado de Assis", ["classico"]),
  book("Helena", "Machado de Assis", ["classico"]),
];
const liked = (title: string, author: string, more: Partial<Liked> = {}) => ({
  title,
  author,
  categories: [],
  weight: 1,
  ...more,
});
const suggest = (books: Liked[], day = DAY) =>
  suggestFromCatalog(books, catalog, day);

describe("suggestions from the catalog", () => {
  it("find Brazilian books close to a foreign author", () => {
    const [first] = suggest([liked("O Hobbit", "J. R. R. Tolkien")]);
    expect(first).toEqual({
      bookId: "O Espadachim de Carvão",
      reason: "Pra quem gostou de O Hobbit",
    });
  });

  it("offer another book by the same author first", () => {
    const [first, second] = suggest([
      liked("Dias Perfeitos", "Raphael Montes"),
    ]);
    expect([first, second].map((s) => s.bookId).toSorted()).toEqual([
      "Dias Perfeitos",
      "Jantar Secreto",
    ]);
    expect(first.reason).toBe("Mais de Raphael Montes");
  });

  it("use the categories when nobody knows the author", () => {
    const found = suggest([
      liked("Versos", "Autora Nova", { categories: ["Poetry / General"] }),
    ]);
    expect(found.map((s) => s.bookId)).toEqual(["Toda Poesia"]);
  });

  it("listen more to what the reader liked most", () => {
    const [first] = suggest([
      liked("Duro de amar", "Colleen Hoover", { weight: 5 }),
      liked("O Hobbit", "J.R.R. Tolkien"),
    ]);
    expect(first.bookId).toBe("Perdida");
  });

  it("stay quiet about a reader they know nothing of", () => {
    expect(suggest([])).toEqual([]);
    expect(suggest([liked("Livro a", "Autora a")])).toEqual([]);
  });

  it("change the order from one day to another, not during it", () => {
    const shelf = [
      liked("Senhora", "José de Alencar", {
        categories: ["Fiction / Classics"],
      }),
    ];
    const orders = new Set(
      Array.from({ length: 20 }, (_, i) =>
        suggest(shelf, `2027-01-${String(i + 1).padStart(2, "0")}`)
          .map((s) => s.bookId)
          .join(),
      ),
    );
    expect(orders.size).toBe(2);
    expect(suggest(shelf)).toEqual(suggest(shelf));
  });
});
