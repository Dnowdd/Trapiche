import { db } from "../db";
import { smartSearch } from "../google-books";
import { foundVolume, hiddenAmong } from "../hidden-books";
import type { GoogleBooksVolume } from "../types/book";

export async function searchCatalog(...search: Parameters<typeof smartSearch>) {
  const found = await smartSearch(...search);
  const hidden = await hiddenAmong([
    ...found.works.flatMap((w) => [w.main, ...w.editions].map(foundVolume)),
    ...found.google.map(foundVolume),
  ]);
  if (!hidden.size) return found;
  return {
    ...found,
    google: found.google.filter((v) => !hidden.has(v.id)),
    works: found.works.flatMap(({ main, editions }) => {
      const left = editions.filter((v) => !hidden.has(v.id));
      const shown = hidden.has(main.id) ? left[0] : main;
      return shown ? [{ main: shown, editions: left }] : [];
    }),
  };
}

export async function withTeamFixes(volumes: GoogleBooksVolume[]) {
  if (!volumes.length) return volumes;
  const fixed = await db.book.findMany({
    where: { id: { in: volumes.map((v) => v.id) }, curatedAt: { not: null } },
    select: { id: true, title: true, authors: true, coverUrl: true },
  });
  if (!fixed.length) return volumes;
  const byId = new Map(fixed.map((b) => [b.id, b]));
  return volumes.map((v): GoogleBooksVolume => {
    const book = byId.get(v.id);
    if (!book) return v;
    return {
      ...v,
      volumeInfo: {
        ...v.volumeInfo,
        title: book.title,
        authors: book.authors,
        imageLinks: book.coverUrl ? { thumbnail: book.coverUrl } : undefined,
      },
    };
  });
}
