import { db } from "./db";
import { hasFakeIsbn } from "./isbn";
import type { GoogleBooksVolume } from "./types/book";

export const HIDDEN_TITLE = "Livro indisponível";
export const HIDDEN_BOOK = "Este livro não está disponível no Trapiche.";

const BLANK: Record<string, unknown> = {
  title: HIDDEN_TITLE,
  subtitle: null,
  authors: [],
  publisher: null,
  publishedDate: null,
  description: null,
  coverUrl: null,
  categories: [],
  isbn10: null,
  isbn13: null,
  dimensions: null,
};

/** Readers keep their own records of a hidden book, but not what it says. */
export function masked<T extends { hiddenAt?: Date | null }>(book: T): T {
  if (!book.hiddenAt) return book;
  return Object.fromEntries(
    Object.entries(book).map(([key, value]) => [
      key,
      Object.hasOwn(BLANK, key) ? BLANK[key] : value,
    ]),
  ) as T;
}

interface Found {
  id: string;
  isbns: (string | null | undefined)[];
}

/** A saved book follows its own flag; one never saved is out if its ISBN is fake. */
export async function hiddenAmong(found: Found[]) {
  if (!found.length) return new Set<string>();
  const saved = await db.book.findMany({
    where: { id: { in: [...new Set(found.map((f) => f.id))] } },
    select: { id: true, hiddenAt: true },
  });
  const hidden = new Set(
    found.filter((f) => hasFakeIsbn(f.isbns)).map((f) => f.id),
  );
  for (const { id, hiddenAt } of saved)
    if (hiddenAt) hidden.add(id);
    else hidden.delete(id);
  return hidden;
}

export const foundVolume = (v: GoogleBooksVolume): Found => ({
  id: v.id,
  isbns: (v.volumeInfo.industryIdentifiers ?? [])
    .filter((x) => x.type.startsWith("ISBN"))
    .map((x) => x.identifier),
});

export async function withoutHidden<T>(
  items: T[],
  describe: (item: T) => Found,
) {
  const hidden = await hiddenAmong(items.map(describe));
  return hidden.size
    ? items.filter((item) => !hidden.has(describe(item).id))
    : items;
}

export const withoutHiddenVolumes = (volumes: GoogleBooksVolume[]) =>
  withoutHidden(volumes, foundVolume);
