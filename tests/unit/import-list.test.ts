import { describe, expect, it } from "vitest";
import { mapRows, parseCsv } from "@/lib/import/csv";
import { listToCsv, parseList } from "@/lib/import/list";

const one = (line: string) => {
  const [book] = parseList(line);
  return [book.title, book.author];
};

describe("parseList", () => {
  it.each([
    ["Dom Casmurro - Machado de Assis", "Dom Casmurro", "Machado de Assis"],
    ["12. Dom Casmurro – Machado de Assis", "Dom Casmurro", "Machado de Assis"],
    [
      "• “Torto Arado” | Itamar Vieira Junior",
      "Torto Arado",
      "Itamar Vieira Junior",
    ],
    [
      "Torto Arado\tItamar Vieira Junior",
      "Torto Arado",
      "Itamar Vieira Junior",
    ],
    [
      "A hora da estrela (Clarice Lispector)",
      "A hora da estrela",
      "Clarice Lispector",
    ],
    [
      "A hora da estrela, de Clarice Lispector",
      "A hora da estrela",
      "Clarice Lispector",
    ],
    ["O Quinze, Rachel de Queiroz", "O Quinze", "Rachel de Queiroz"],
    [
      "A culpa é das estrelas por John Green",
      "A culpa é das estrelas",
      "John Green",
    ],
    ["1984 - George Orwell", "1984", "George Orwell"],
    ["Duna - Messias - Frank Herbert", "Duna - Messias", "Frank Herbert"],
  ])("reads the title and the author of %s", (line, title, author) => {
    expect(one(line)).toEqual([title, author]);
  });

  it.each([
    "Marcelo, Marmelo, Martelo",
    "Eu, Robô",
    "Deus, um delírio",
    "O Hobbit (edição de luxo)",
    "Apaixonada por Você",
    "1984",
    "Harry Potter - Volume 1",
    "Desejo",
  ])("does not invent an author for %s", (line) => {
    expect(one(line)).toEqual([line, null]);
  });

  it("follows the shelves written in the list", () => {
    const books = parseList(
      "Vidas Secas\nLidos (2):\nDom Casmurro\n\nQuero ler:\n- Torto Arado\nAbandonados\nUlysses",
    );
    expect(books.map((b) => [b.title, b.shelf])).toEqual([
      ["Vidas Secas", null],
      ["Dom Casmurro", "READ"],
      ["Torto Arado", "WANT"],
      ["Ulysses", "ABANDONED"],
    ]);
  });

  it("reads the stars, the score and the ISBN", () => {
    expect(
      parseList(
        "Dom Casmurro - Machado de Assis ★★★★½\nTorto Arado, Itamar Vieira Junior 4,5/5\nDuna - Frank Herbert - ISBN 978-85-7657-313-5",
      ),
    ).toMatchObject([
      { title: "Dom Casmurro", author: "Machado de Assis", rating: 4.5 },
      { title: "Torto Arado", author: "Itamar Vieira Junior", rating: 4.5 },
      { title: "Duna", author: "Frank Herbert", isbn: "9788576573135" },
    ]);
  });

  it("joins an author written on the line below", () => {
    expect(parseList("Vidas Secas\nde Graciliano Ramos\nDuna")).toMatchObject([
      { title: "Vidas Secas", author: "Graciliano Ramos" },
      { title: "Duna", author: null },
    ]);
    expect(
      parseList("Duna\nDe repente, nas profundezas do bosque"),
    ).toHaveLength(2);
  });

  it("understands cells copied from a spreadsheet with a header", () => {
    expect(
      parseList("Título\tAutor\tEstante\nDuna\tFrank Herbert\tlendo"),
    ).toMatchObject([
      { title: "Duna", author: "Frank Herbert", shelf: "READING" },
    ]);
  });

  it("skips blank lines and repeated books", () => {
    expect(parseList("Duna\n\n  \nduna\n---\n")).toHaveLength(1);
  });

  it("becomes a file the importer reads", () => {
    const { rows, source } = mapRows(
      parseCsv(
        listToCsv(
          parseList(
            'Lendo:\nO "livro"; estranho - Ana Lima ★★★\nRelendo:\nDuna',
          ),
          "READ",
        ),
      ),
    );
    expect(source).toBe("CSV");
    expect(rows).toMatchObject([
      {
        title: 'O "livro"; estranho',
        author: "Ana Lima",
        shelf: "READING",
        rating: 3,
      },
      { title: "Duna", shelf: "REREADING" },
    ]);
  });
});
