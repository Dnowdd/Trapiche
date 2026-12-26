import type { Prisma } from "../generated/prisma/client";
import { partialDate } from "./serialize";

export const apiSessionSelect = {
  id: true,
  bookId: true,
  readingId: true,
  date: true,
  datePrecision: true,
  pages: true,
  pageEnd: true,
  progressEnd: true,
  minutes: true,
  format: true,
  note: true,
} as const;

export function apiSession(
  s: Prisma.ReadingSessionGetPayload<{ select: typeof apiSessionSelect }>,
) {
  return {
    id: s.id,
    bookId: s.bookId,
    readingId: s.readingId,
    date: partialDate(s.date, s.datePrecision),
    pages: s.pages,
    pageEnd: s.pageEnd,
    percentEnd:
      s.progressEnd != null ? Math.round(s.progressEnd * 1000) / 10 : null,
    minutes: s.minutes,
    format: s.format,
    note: s.note,
  };
}
