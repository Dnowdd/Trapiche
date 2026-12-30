const sum = (digits: string, weight: (i: number) => number) =>
  [...digits].reduce(
    (total, d, i) => total + (d === "X" ? 10 : Number(d)) * weight(i),
    0,
  );

// These pass the check digit but are what people type when they have no ISBN.
const MADE_UP = /^(\d)\1{8}$|^(?:012345678|123456789|987654321)$/;

// 979-0 numbers sheet music (ISMN), not books.
const isIsbn13 = (isbn: string) =>
  /^97[89]\d{10}$/.test(isbn) &&
  !isbn.startsWith("9790") &&
  !MADE_UP.test(isbn.slice(3, 12)) &&
  sum(isbn, (i) => (i % 2 ? 3 : 1)) % 10 === 0;

const isIsbn10 = (isbn: string) =>
  /^\d{9}[\dX]$/.test(isbn) &&
  !MADE_UP.test(isbn.slice(0, 9)) &&
  sum(isbn, (i) => 10 - i) % 11 === 0;

export function parseIsbn(text: string) {
  const isbn = text.replace(/[^\p{L}\p{N}]/gu, "").toUpperCase();
  return isIsbn13(isbn) || isIsbn10(isbn) ? isbn : null;
}

/** True when a book claims an ISBN and none of the ones it claims can exist. */
export function hasFakeIsbn(isbns: (string | null | undefined)[]) {
  const claimed = isbns.filter((isbn) => isbn != null && isbn !== "");
  return claimed.length > 0 && !claimed.some((isbn) => parseIsbn(isbn!));
}

/** Prefers an ISBN that can exist over the first one a catalog lists. */
export function bestIsbn(isbns: (string | null)[] | undefined) {
  const claimed = isbns?.filter((isbn) => isbn !== null) ?? [];
  return claimed.find((isbn) => parseIsbn(isbn)) ?? claimed[0] ?? null;
}

export function withRealIsbns<
  T extends { isbn13: string | null; isbn10: string | null },
>(book: T): T {
  return {
    ...book,
    isbn13: book.isbn13 && parseIsbn(book.isbn13),
    isbn10: book.isbn10 && parseIsbn(book.isbn10),
  };
}

export function isbnLabel(book: {
  isbn13: string | null;
  isbn10: string | null;
}) {
  const isbn = bestIsbn([book.isbn13, book.isbn10]);
  if (!isbn) return "Sem ISBN";
  return parseIsbn(isbn) ? `ISBN ${isbn}` : `ISBN ${isbn} (inválido)`;
}
