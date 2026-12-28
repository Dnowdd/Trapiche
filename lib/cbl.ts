import { cachedJson } from "./api-cache";
import { parseIsbn } from "./isbn";
import type { GoogleBooksVolume } from "./types/book";

const API_BASE = "https://brasilapi.com.br/api/isbn/v1";
const BRAZILIAN_ISBN = /^978(65|85)\d{8}$/;
const CBL_ID = /^CBL(978(?:65|85)\d{8})$/;
const FEWEST_PAGES = 5;

interface CblRecord {
  title?: string | null;
  subtitle?: string | null;
  authors?: string[] | null;
  publisher?: string | null;
  synopsis?: string | null;
  year?: number | null;
  page_count?: number | null;
  dimensions?: { width?: number; height?: number; unit?: string } | null;
}

export function isCblId(id: string) {
  return CBL_ID.test(id);
}

const clean = (value?: string | null) =>
  value?.replace(/\*+\s*$/, "").trim() || undefined;

// The CBL lists translators after the author without saying who is who.
const authorOf = (record: CblRecord) =>
  record.authors?.map(clean).find(Boolean);

export async function findCblBook(
  isbn: string,
): Promise<GoogleBooksVolume | null> {
  if (!BRAZILIAN_ISBN.test(isbn) || !parseIsbn(isbn)) return null;
  const record = await cachedJson<CblRecord>(
    `${API_BASE}/${isbn}?providers=cbl`,
    { headers: { Accept: "application/json" } },
    (r) => Boolean(clean(r.title) && authorOf(r)),
  );
  if (!record) return null;
  const size = record.dimensions;
  return {
    id: `CBL${isbn}`,
    volumeInfo: {
      title: clean(record.title)!,
      subtitle: clean(record.subtitle),
      authors: [authorOf(record)!],
      publisher: clean(record.publisher),
      publishedDate: record.year ? String(record.year) : undefined,
      description: clean(record.synopsis),
      pageCount:
        (record.page_count ?? 0) >= FEWEST_PAGES
          ? record.page_count!
          : undefined,
      industryIdentifiers: [{ type: "ISBN_13", identifier: isbn }],
      dimensions:
        size?.unit === "CENTIMETER" && size.width && size.height
          ? { width: `${size.width} cm`, height: `${size.height} cm` }
          : undefined,
    },
  };
}

export async function getCblBook(id: string) {
  const isbn = CBL_ID.exec(id)?.[1];
  return isbn ? findCblBook(isbn) : null;
}
