import catalogData from "@/lib/data/books.json";
import { isbndbRetiredAt } from "@/lib/isbndb";
import type { Book, CatalogBook } from "@/lib/types/book";

const { generatedAt, books } = catalogData as unknown as {
  generatedAt: string;
  books: CatalogBook[];
};

export const catalogMeta = { generatedAt };

function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Um livro por autor, em rodízio — evita 14 Machados seguidos na home. */
export function spreadByAuthor(books: CatalogBook[]): CatalogBook[] {
  const groups = new Map<string, CatalogBook[]>();
  for (const book of books) {
    const key = norm(book.author);
    const group = groups.get(key);
    if (group) group.push(book);
    else groups.set(key, [book]);
  }

  const buckets = [...groups.values()];
  const out: CatalogBook[] = [];
  for (let round = 0; out.length < books.length; round++) {
    let added = false;
    for (const bucket of buckets) {
      const book = bucket[round];
      if (book) {
        out.push(book);
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

// ISBNdb lets its covers be shown only while the subscription lasts.
const shown = (list: CatalogBook[]) =>
  isbndbRetiredAt()
    ? list.map((book) => ({ ...book, coverUrl: undefined }))
    : list;

const FEATURED = spreadByAuthor(books);

export function getCatalog(): CatalogBook[] {
  return shown(books);
}

export function searchCatalog(query: string, limit = 10): CatalogBook[] {
  const needle = norm(query);
  if (needle.length < 2) return [];
  return getCatalog()
    .filter(
      (b) => norm(b.title).includes(needle) || norm(b.author).includes(needle),
    )
    .slice(0, limit);
}

export async function getFeaturedBooks(maxResults = 24): Promise<Book[]> {
  return shown(FEATURED.slice(0, maxResults));
}
