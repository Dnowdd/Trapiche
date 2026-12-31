import { luckOfDay, readCatalog, type Liked } from "./taste";
import type { Theme } from "./themes";
import type { CatalogBook } from "./types/book";

const SHELVES: [heading: string, themes: Theme[]][] = [
  ["Suspense, crime e terror", ["policial", "suspense", "terror"]],
  ["Fantasia brasileira", ["fantasia"]],
  ["Histórias de amor", ["romance"]],
  ["Literatura jovem", ["jovem"]],
  ["Pra dar risada", ["humor"]],
  ["Contos", ["contos"]],
  ["Poesia", ["poesia"]],
  ["Clássicos brasileiros", ["classico"]],
  ["Autores de agora", ["contemporaneo"]],
  ["Histórias de família", ["familia"]],
  ["Histórias do sertão", ["sertao"]],
  ["Vozes negras e indígenas", ["raca", "indigena"]],
  ["Histórias LGBT+", ["lgbt"]],
  ["Aconteceu no Brasil", ["historia", "reportagem", "biografia", "memorias"]],
  ["Quadrinhos", ["hq"]],
  ["Pra ler com as crianças", ["infantil"]],
];
const DAILY_CHANCE = 0.8;

export interface ThemeShelf {
  heading: string;
  books: CatalogBook[];
}

export function shelvesOfDay(
  liked: Liked[],
  catalog: CatalogBook[],
  day: string,
): ThemeShelf[] {
  const { themesOf } = readCatalog(catalog);
  const seeds = liked.map((book) => ({
    themes: themesOf(book),
    weight: book.weight,
  }));
  const total = seeds.reduce((sum, s) => sum + s.weight, 0) || 1;
  const shares = (themes: Theme[]) => (other: { themes: Theme[] }) =>
    other.themes.some((t) => themes.includes(t));
  const byLuck = (a: { luck: number }, b: { luck: number }) => b.luck - a.luck;

  return SHELVES.map(([heading, themes]) => ({
    heading,
    luck:
      seeds.filter(shares(themes)).reduce((sum, s) => sum + s.weight, 0) /
        total +
      DAILY_CHANCE * luckOfDay(day, heading),
    books: catalog
      .filter(shares(themes))
      .map((book) => ({ book, luck: luckOfDay(day, book.id) }))
      .toSorted(byLuck)
      .map(({ book }) => book),
  }))
    .toSorted(byLuck)
    .map(({ heading, books }) => ({ heading, books }));
}
