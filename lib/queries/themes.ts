import { cacheLife } from "next/cache";
import { getCatalog, spreadByAuthor } from "@/app/catalog";
import { PAGE_LIFE } from "../cache-life";
import { CATALOG_TAG, tagWith } from "../cache-tags";
import { db } from "../db";
import { findThemePage, type ThemeSlug } from "../theme-pages";

export async function getThemeBooks(slug: ThemeSlug) {
  "use cache";
  tagWith([CATALOG_TAG]);
  cacheLife(PAGE_LIFE);
  const theme = findThemePage(slug)!;
  const books = spreadByAuthor(getCatalog().filter(theme.has));
  const saved = new Map(
    (
      await db.book.findMany({
        where: { id: { in: books.map((b) => b.id) } },
        select: { id: true, hiddenAt: true },
      })
    ).map((b) => [b.id, b] as const),
  );
  return books
    .filter((b) => !saved.get(b.id)?.hiddenAt)
    .map((book) => ({ book, saved: saved.has(book.id) }));
}
