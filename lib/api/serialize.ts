import { bookSource } from "../book-source";
import { masked } from "../hidden-books";
import { isIsbndbCover } from "../isbndb";
import { appUrl } from "../emails/layout";

export const apiBookSelect = {
  id: true,
  title: true,
  authors: true,
  isbn13: true,
  isbn10: true,
  pageCount: true,
  publisher: true,
  publishedDate: true,
  coverUrl: true,
  hiddenAt: true,
} as const;

export function apiBook(row: {
  id: string;
  title: string;
  authors: string[];
  isbn13: string | null;
  isbn10: string | null;
  pageCount: number | null;
  publisher: string | null;
  publishedDate: string | null;
  coverUrl: string | null;
  hiddenAt: Date | null;
}) {
  const b = masked(row);
  const source = bookSource(b.id);
  return {
    id: b.id,
    source,
    title: b.title,
    authors: b.authors,
    isbn13: b.isbn13,
    isbn10: b.isbn10,
    pageCount: b.pageCount,
    ...(source !== "google_books" && source !== "isbndb"
      ? {
          publisher: b.publisher,
          publishedDate: b.publishedDate,
          coverUrl: isIsbndbCover(b.coverUrl) ? null : b.coverUrl,
        }
      : {}),
    url: appUrl(`/book/${b.id}`),
  };
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function partialDate(
  date: Date | null,
  precision: "DAY" | "MONTH" | "YEAR",
) {
  if (!date) return null;
  const day = date.toISOString().slice(0, 10);
  return precision === "YEAR"
    ? day.slice(0, 4)
    : precision === "MONTH"
      ? day.slice(0, 7)
      : day;
}

export { iso };
