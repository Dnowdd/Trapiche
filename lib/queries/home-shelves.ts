import { cache } from "react";
import { getCatalog } from "@/app/catalog";
import { todayISO } from "../dates";
import { cleanAuthor } from "../editions";
import { withoutHidden } from "../hidden-books";
import { shelvesOfDay, type ThemeShelf } from "../home-shelves";
import type { Book } from "../types/book";
import { getCachedHomeBooks } from "./home";
import {
  dropOwned,
  getRecommendations,
  keyOf,
  likedBooks,
} from "./recommendations";

const SHELVES_SHOWN = 4;
const SHELVES_TRIED = 7;
const BOOKS_SHOWN = 8;
const BOOKS_TRIED = 24;
const MAX_PER_AUTHOR = 2;

export const getForYou = cache((userId: string) =>
  getRecommendations(userId, BOOKS_SHOWN, { fallback: false }).catch(() => []),
);

export async function getThemeShelves(userId: string): Promise<ThemeShelf[]> {
  const [liked, forYou, popular] = await Promise.all([
    likedBooks(userId),
    getForYou(userId),
    getCachedHomeBooks(),
  ]);
  const shelves = shelvesOfDay(liked, getCatalog(), todayISO())
    .slice(0, SHELVES_TRIED)
    .map((s) => ({ ...s, books: s.books.slice(0, BOOKS_TRIED) }));
  const candidates = [
    ...new Map(
      shelves.flatMap((s) => s.books).map((b) => [b.id, b] as const),
    ).values(),
  ];
  const visible = await withoutHidden(candidates, (b) => ({
    id: b.id,
    isbns: [b.isbn],
  }));
  const available = new Set(
    (await dropOwned(userId, visible)).map((b) => b.id),
  );

  const workOf = (book: Book) => keyOf(book.title, [book.author]);
  const shown = new Set(
    [...forYou, ...popular.items].map(({ book }) => workOf(book)),
  );
  const result: ThemeShelf[] = [];
  for (const { heading, books } of shelves) {
    if (result.length >= SHELVES_SHOWN) break;
    const perAuthor = new Map<string, number>();
    const picked = books
      .filter((book) => {
        const author = cleanAuthor(book.author);
        const used = perAuthor.get(author) ?? 0;
        if (
          used >= MAX_PER_AUTHOR ||
          !available.has(book.id) ||
          shown.has(workOf(book))
        )
          return false;
        perAuthor.set(author, used + 1);
        return true;
      })
      .slice(0, BOOKS_SHOWN);
    if (picked.length < BOOKS_SHOWN) continue;
    for (const book of picked) shown.add(workOf(book));
    result.push({ heading, books: picked });
  }
  return result;
}
