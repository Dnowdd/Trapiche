import { dayOf, partialToISO, type Precision } from "../dates";

type Status = "WANT" | "READING" | "READ" | "ABANDONED" | "REREADING";

export interface ExportRow {
  id: string;
  title: string;
  authors: string[];
  isbn10: string | null;
  isbn13: string | null;
  publisher: string | null;
  publishedDate: string | null;
  pageCount: number | null;
  status: Status;
  addedAt: Date;
  readAt: Date | null;
  readPrecision: Precision;
  readCount: number;
  rating: number | null;
  review: string | null;
  spoiler: boolean;
  tags: string[];
}

const HEADERS = [
  "Book Id",
  "Title",
  "Author",
  "Additional Authors",
  "ISBN",
  "ISBN13",
  "My Rating",
  "Publisher",
  "Number of Pages",
  "Year Published",
  "Date Read",
  "Date Added",
  "Bookshelves",
  "Exclusive Shelf",
  "My Review",
  "Spoiler",
  "Read Count",
];

const SHELF: Record<Status, string> = {
  WANT: "to-read",
  READING: "currently-reading",
  REREADING: "currently-reading",
  READ: "read",
  ABANDONED: "did-not-finish",
};

const day = (d: Date | null, precision: Precision = "DAY") =>
  partialToISO(d, precision).replaceAll("-", "/");

const quoted = (s: string) =>
  /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;

function cell(value: string | number | null | undefined) {
  if (typeof value !== "string") return value == null ? "" : String(value);
  return quoted(/^'*[=+\-@\t\r]/.test(value) ? `'${value}` : value);
}

const isbn = (v: string | null) =>
  v ? quoted(`="${v.replace(/[^\dX]/gi, "")}"`) : "";

export function toGoodreadsCsv(rows: ExportRow[]) {
  const lines = rows.map((r) => {
    const shelf = SHELF[r.status];
    const shelves = [
      ...new Set([shelf, ...r.tags.map((t) => t.replace(/\s+/g, "-"))]),
    ];
    return [
      cell(r.id),
      cell(r.title),
      cell(r.authors[0]),
      cell(r.authors.slice(1).join(", ")),
      isbn(r.isbn10),
      isbn(r.isbn13),
      cell(r.rating != null ? Math.round(r.rating) : 0),
      cell(r.publisher),
      cell(r.pageCount),
      cell(r.publishedDate?.slice(0, 4)),
      cell(day(r.readAt, r.readPrecision)),
      cell(day(dayOf(r.addedAt))),
      cell(shelves.join(", ")),
      cell(shelf),
      cell(r.review),
      cell(r.spoiler ? "true" : ""),
      cell(r.readCount),
    ].join(",");
  });
  return `﻿${[HEADERS.join(","), ...lines].join("\n")}\n`;
}
