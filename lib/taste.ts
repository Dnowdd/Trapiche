import { createHash } from "node:crypto";
import { AUTHORS_BY_THEME } from "./data/author-themes";
import { cleanAuthor, normalize, workKey } from "./editions";
import { themesOfCategories, type Theme } from "./themes";
import type { CatalogBook } from "./types/book";

export interface Liked {
  title: string;
  author?: string;
  categories: string[];
  weight: number;
}

export interface Suggestion {
  bookId: string;
  reason: string;
}

const SAME_AUTHOR = 1.4;
const DAILY_SHUFFLE = 0.35;

const nameKey = (author?: string) => normalize(cleanAuthor(author ?? ""));

const THEMES_OF_AUTHOR = new Map<string, Theme[]>(
  AUTHORS_BY_THEME.flatMap(([themes, authors]) =>
    authors.map((a) => [nameKey(a), themes] as const),
  ),
);

export const luckOfDay = (day: string, id: string) =>
  createHash("sha256").update(`${day}:${id}`).digest().readUInt32BE() / 2 ** 32;

export function readCatalog(catalog: CatalogBook[]) {
  const byWork = new Map(
    catalog.map((b) => [workKey(b.title, b.author), b.themes]),
  );
  const byAuthor = new Map<string, Theme[]>();
  const uses = new Map<Theme, number>();
  for (const { author, themes } of catalog) {
    const key = nameKey(author);
    byAuthor.set(key, [...(byAuthor.get(key) ?? []), ...themes]);
    for (const t of themes) uses.set(t, (uses.get(t) ?? 0) + 1);
  }
  return {
    rarity: (t: Theme) => Math.log(1 + catalog.length / (uses.get(t) ?? 1)),
    themesOf({ title, author, categories }: Liked): Theme[] {
      const known =
        byWork.get(workKey(title, author)) ??
        THEMES_OF_AUTHOR.get(nameKey(author)) ??
        byAuthor.get(nameKey(author)) ??
        [];
      return [...new Set([...known, ...themesOfCategories(categories)])];
    },
  };
}

export function suggestFromCatalog(
  liked: Liked[],
  catalog: CatalogBook[],
  day: string,
): Suggestion[] {
  const { rarity, themesOf } = readCatalog(catalog);
  const strength = (themes: Theme[]) =>
    Math.sqrt(themes.reduce((sum, t) => sum + rarity(t) ** 2, 0));
  const seeds = liked
    .map((book) => ({ ...book, themes: themesOf(book) }))
    .filter((s) => s.themes.length);

  return catalog
    .flatMap((book) => {
      const closest = { score: 0, title: "" };
      let total = 0;
      for (const seed of seeds) {
        const shared = book.themes.filter((t) => seed.themes.includes(t));
        if (!shared.length) continue;
        const score =
          (seed.weight * strength(shared) ** 2) /
          (strength(book.themes) * strength(seed.themes));
        total += score;
        if (score > closest.score)
          Object.assign(closest, { score, title: seed.title });
      }
      if (!total) return [];
      const sameAuthor = seeds.some(
        (s) => nameKey(s.author) === nameKey(book.author),
      );
      return [
        {
          bookId: book.id,
          reason: sameAuthor
            ? `Mais de ${book.author}`
            : `Pra quem gostou de ${closest.title}`,
          score:
            (total + closest.score) *
            (sameAuthor ? SAME_AUTHOR : 1) *
            (1 + DAILY_SHUFFLE * luckOfDay(day, book.id)),
        },
      ];
    })
    .sort((a, b) => b.score - a.score || (a.bookId < b.bookId ? -1 : 1))
    .map(({ bookId, reason }) => ({ bookId, reason }));
}
