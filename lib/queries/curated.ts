import { db } from "../db";
import type { GoogleBooksVolume } from "../types/book";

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
