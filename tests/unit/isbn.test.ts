import { describe, expect, it } from "vitest";
import { masked, HIDDEN_TITLE } from "@/lib/hidden-books";
import {
  bestIsbn,
  hasFakeIsbn,
  isbnLabel,
  parseIsbn,
  withRealIsbns,
} from "@/lib/isbn";

describe("parseIsbn", () => {
  it("accepts real ISBNs with any punctuation", () => {
    expect(parseIsbn("978-85-359-0277-8")).toBe("9788535902778");
    expect(parseIsbn("85 359 0277 5")).toBe("8535902775");
    expect(parseIsbn("\u200e9788891908254")).toBe("9788891908254");
    expect(parseIsbn("080442957x")).toBe("080442957X");
    expect(parseIsbn("979-10-90636-07-1")).toBe("9791090636071");
  });

  it("refuses wrong check digits, lengths and prefixes", () => {
    for (const isbn of [
      "9788535902779",
      "8535902776",
      "978853590277",
      "1234567890128",
      "9790060115615",
      "",
      "abc",
    ])
      expect(parseIsbn(isbn), isbn).toBeNull();
  });

  it("refuses placeholders that pass the check digit", () => {
    for (const isbn of [
      "0000000000",
      "1111111111",
      "123456789X",
      "9780000000002",
      "9781234567897",
    ])
      expect(parseIsbn(isbn), isbn).toBeNull();
  });
});

it("drops only the mistyped number of a catalog book", () => {
  expect(
    withRealIsbns({
      title: "Real",
      isbn13: "9788535902779",
      isbn10: "8535902775",
    }),
  ).toEqual({ title: "Real", isbn13: null, isbn10: "8535902775" });
});

it("labels an invalid ISBN for the team", () => {
  expect(isbnLabel({ isbn13: "9788535902778", isbn10: null })).toBe(
    "ISBN 9788535902778",
  );
  expect(isbnLabel({ isbn13: "9788535902779", isbn10: null })).toBe(
    "ISBN 9788535902779 (inválido)",
  );
  expect(isbnLabel({ isbn13: null, isbn10: null })).toBe("Sem ISBN");
});

it("masks what a hidden book says and keeps the rest", () => {
  const book = {
    id: "b",
    title: "Ofensa",
    authors: ["X"],
    coverUrl: "https://x",
    pageCount: 10,
    hiddenAt: new Date(),
  };
  expect(masked(book)).toEqual({
    ...book,
    title: HIDDEN_TITLE,
    authors: [],
    coverUrl: null,
  });
  expect(masked({ ...book, hiddenAt: null }).title).toBe("Ofensa");
});

it("tells a fake ISBN from a missing or partly mistyped one", () => {
  expect(hasFakeIsbn(["9788535902779", null])).toBe(true);
  expect(hasFakeIsbn(["9788535902779", "8535902775"])).toBe(false);
  expect(hasFakeIsbn([null, undefined, ""])).toBe(false);
  expect(hasFakeIsbn([])).toBe(false);
});

it("prefers the ISBN that can exist", () => {
  expect(bestIsbn(["8535902776", null, "8535902775"])).toBe("8535902775");
  expect(bestIsbn(["8535902776"])).toBe("8535902776");
  expect(bestIsbn(undefined)).toBeNull();
});
