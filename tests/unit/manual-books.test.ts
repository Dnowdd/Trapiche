import { describe, expect, it } from "vitest";
import {
  isbnForms,
  isManualId,
  newManualId,
  parseBookFields,
  parseIsbn,
} from "@/lib/manual-books";
import { isOpenLibraryId } from "@/lib/open-library";

describe("manual book ids", () => {
  it("never collide with Open Library or Google Books ids", () => {
    const id = newManualId();
    expect(isManualId(id)).toBe(true);
    expect(id).toHaveLength(16);
    expect(isOpenLibraryId(id)).toBe(false);
    expect(isManualId("OL7353617M")).toBe(false);
    expect(isManualId("zyTCAlFPjgYC")).toBe(false);
    expect(isManualId("book-1")).toBe(false);
  });
});

describe("parseIsbn", () => {
  it("accepts ISBN-13 and ISBN-10 with any punctuation", () => {
    expect(parseIsbn("978-85-01-02105-2")).toEqual({
      isbn13: "9788501021052",
      isbn10: null,
    });
    expect(parseIsbn("85-359-0277-5")).toEqual({
      isbn13: "9788535902778",
      isbn10: "8535902775",
    });
    expect(parseIsbn("")).toEqual({ isbn13: null, isbn10: null });
  });

  it("rejects wrong check digits and lengths", () => {
    expect(() => parseIsbn("9788501021051")).toThrow("ISBN inválido");
    expect(() => parseIsbn("8535902776")).toThrow("ISBN inválido");
    expect(() => parseIsbn("12345")).toThrow("ISBN inválido");
  });
});

describe("parseBookFields", () => {
  it("cleans and normalizes the fields", () => {
    expect(
      parseBookFields({
        title: "  Torto   Arado ",
        authors: "Itamar Vieira Junior,  ",
        publisher: "Todavia",
        publishedDate: "2019",
        pageCount: "264",
        language: "pt",
      }),
    ).toEqual({
      title: "Torto Arado",
      subtitle: null,
      authors: ["Itamar Vieira Junior"],
      publisher: "Todavia",
      publishedDate: "2019",
      pageCount: 264,
      language: "pt",
    });
  });

  it("requires title and author and validates the rest", () => {
    const base = { title: "Torto Arado", authors: "Itamar Vieira Junior" };
    expect(() => parseBookFields({ ...base, title: " " })).toThrow("título");
    expect(() => parseBookFields({ ...base, authors: "," })).toThrow("autor");
    expect(() => parseBookFields({ ...base, publishedDate: "ontem" })).toThrow(
      "ano",
    );
    expect(() => parseBookFields({ ...base, pageCount: "0" })).toThrow(
      "páginas",
    );
    expect(() => parseBookFields({ ...base, language: "português" })).toThrow(
      "idioma",
    );
    expect(() => parseBookFields({ ...base, title: "x".repeat(301) })).toThrow(
      "300",
    );
  });
});

describe("publication dates", () => {
  const parse = (publishedDate: string) =>
    parseBookFields({ title: "X", authors: "Y", publishedDate }).publishedDate;

  it("accepts real years and dates", () => {
    expect(parse("1899")).toBe("1899");
    expect(parse("2024-02-29")).toBe("2024-02-29");
    expect(parse("2024-05")).toBe("2024-05");
  });

  it("refuses impossible dates and absurd years", () => {
    for (const date of ["2024-99-99", "2023-02-29", "2024-13"])
      expect(() => parse(date)).toThrow("data válida");
    for (const year of ["0000", "9999"])
      expect(() => parse(year)).toThrow("O ano precisa estar entre");
  });
});

describe("isbnForms", () => {
  it("returns both lengths", () => {
    expect(isbnForms("85-359-0277-5")).toEqual(["8535902775", "9788535902778"]);
    expect(isbnForms("9788535902778")).toEqual(["9788535902778", "8535902775"]);
    expect(isbnForms("9791234567896")).toEqual(["9791234567896"]);
    expect(isbnForms("1984")).toEqual([]);
  });
});
