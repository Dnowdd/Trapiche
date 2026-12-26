import { describe, expect, it } from "vitest";
import { toGoodreadsCsv, type ExportRow } from "@/lib/import/export";
import { mapRows, parseCsv } from "@/lib/import/csv";

describe("goodreads csv export", () => {
  it("round-trips through the importer", () => {
    const csv = toGoodreadsCsv([
      {
        id: "OL1M",
        title: 'Grande Sertão: "Veredas"',
        authors: ["João Guimarães Rosa", "Outro"],
        isbn10: "8535908773",
        isbn13: "9788535908770",
        publisher: "Cia, das Letras",
        publishedDate: "2019-05-01",
        pageCount: 600,
        status: "READ",
        addedAt: new Date("2024-01-02T10:00:00Z"),
        readAt: new Date("2024-03-10T00:00:00Z"),
        readPrecision: "DAY",
        readCount: 1,
        rating: 4.5,
        review: "Linha 1\nLinha 2, com vírgula",
        spoiler: false,
        tags: ["clube do livro"],
      },
      {
        id: "OL2M",
        title: "Torto Arado",
        authors: [],
        isbn10: null,
        isbn13: null,
        publisher: null,
        publishedDate: null,
        pageCount: null,
        status: "ABANDONED",
        addedAt: new Date("2024-02-01T00:00:00Z"),
        readAt: null,
        readPrecision: "DAY",
        readCount: 0,
        rating: null,
        review: null,
        spoiler: false,
        tags: [],
      },
    ]);
    expect(csv.startsWith("﻿Book Id,Title,Author")).toBe(true);
    const { source, rows } = mapRows(parseCsv(csv));
    expect(source).toBe("GOODREADS");
    expect(rows[0]).toMatchObject({
      title: 'Grande Sertão: "Veredas"',
      author: "João Guimarães Rosa",
      isbn: "9788535908770",
      shelf: "READ",
      rating: 5,
      dateRead: "2024-03-10",
      review: "Linha 1\nLinha 2, com vírgula",
      tags: ["clube do livro"],
    });
    expect(rows[1]).toMatchObject({ title: "Torto Arado", shelf: "ABANDONED" });
  });

  const row = (data: Partial<ExportRow>): ExportRow => ({
    id: "OL3M",
    title: "Livro",
    authors: ["Alguém"],
    isbn10: null,
    isbn13: null,
    publisher: null,
    publishedDate: null,
    pageCount: null,
    status: "READ",
    addedAt: new Date("2024-01-02T10:00:00Z"),
    readAt: null,
    readPrecision: "DAY",
    readCount: 1,
    rating: 4,
    review: null,
    spoiler: false,
    tags: [],
    ...data,
  });

  it("neutralizes formulas and restores the text on import", () => {
    const texts = [
      '=HYPERLINK("http://evil.example","clique")',
      "+55 receitas",
      "-Ismos",
      "@usuario",
      "'=já escapado",
      "'Tis a book",
    ];
    const csv = toGoodreadsCsv(
      texts.map((t) => row({ title: t, authors: [t], review: t })),
    );
    const table = parseCsv(csv);
    for (const line of table.slice(1))
      for (const cell of line) expect(cell).not.toMatch(/^[=+\-@\t\r]/);
    const { rows } = mapRows(table);
    expect(rows.map((r) => r.title)).toEqual(texts);
    expect(rows.map((r) => r.review)).toEqual(texts);
  });

  it("guards cells that start with a tab or carriage return", () => {
    const csv = toGoodreadsCsv([
      row({ publisher: "\t=1+1" }),
      row({ publisher: "\r=1+1" }),
    ]);
    const [, tab, cr] = parseCsv(csv);
    expect([tab[7], cr[7]]).toEqual(["'\t=1+1", "'\r=1+1"]);
  });

  it("keeps the ISBN formula but nothing else inside it", () => {
    const csv = toGoodreadsCsv([
      row({ isbn13: "9788535908770", isbn10: '"&HYPERLINK("http")&"' }),
    ]);
    const line = parseCsv(csv)[1];
    expect(line[5]).toBe('="9788535908770"');
    expect(line[4]).toBe('=""');
  });

  it("keeps partial dates and loose angle brackets", () => {
    const review = "x <3 y > z, R&D & cia";
    const csv = toGoodreadsCsv([
      row({ readAt: new Date("2020-01-01"), readPrecision: "YEAR", review }),
      row({ readAt: new Date("2020-05-01"), readPrecision: "MONTH" }),
    ]);
    const { rows } = mapRows(parseCsv(csv));
    expect(rows.map((r) => r.dateRead)).toEqual(["2020", "2020-05"]);
    expect(rows[0].review).toBe(review);
  });
});
