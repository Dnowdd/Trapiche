import { bookSummarySelect } from "../books";
import { db } from "../db";
import { Prisma } from "../generated/prisma/client";
import { isbnForms, isManualId } from "../manual-books";
import { isAdmin } from "./reports";

export async function canEditManualBook(bookId: string, userId: string) {
  if (!isManualId(bookId)) return false;
  const book = await db.book.findUnique({
    where: { id: bookId },
    select: { addedById: true, curatedAt: true },
  });
  if (!book) return false;
  if (await isAdmin(userId)) return true;
  if (book.addedById !== userId || book.curatedAt) return false;
  const others = { bookId, userId: { not: userId } };
  const [shelved, reviewed, quoted, listed] = await Promise.all([
    db.userBook.count({ where: others }),
    db.review.count({ where: others }),
    db.quote.count({ where: others }),
    db.listItem.count({ where: { bookId, addedById: { not: userId } } }),
  ]);
  return !(shelved || reviewed || quoted || listed);
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const folded = (column: Prisma.Sql) =>
  Prisma.sql`regexp_replace(normalize(${column}, NFD), ${"[\\u0300-\\u036f]"}, '', 'g')`;

const likePattern = (q: string) => `%${fold(q).replace(/[\\%_]/g, "\\$&")}%`;

const namesBook = (pattern: string) => Prisma.sql`(
  ${folded(Prisma.sql`"title"`)} ILIKE ${pattern}
  OR ${folded(Prisma.sql`array_to_string("authors", ' ')`)} ILIKE ${pattern}
)`;

export async function knownBookIds(query: string, take = 500) {
  const isbns = isbnForms(query);
  const hits = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Book"
    WHERE ${namesBook(likePattern(query))}
      OR "isbn13" = ANY(${isbns}::text[])
      OR "isbn10" = ANY(${isbns}::text[])
    LIMIT ${take}
  `;
  return hits.map((h) => h.id);
}

const isManual = Prisma.sql`"id" >= 'TR' AND "id" < 'TS' AND "id" ~ '^TR[0-9A-Z]{14}$'`;

export async function searchManualBooks(query: string, take = 12) {
  const q = query.trim();
  if (q.length < 2) return [];
  const isbns = isbnForms(q);
  const hits = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Book"
    WHERE ${isManual}
      AND (
        ${namesBook(likePattern(q))}
        OR "isbn13" = ANY(${isbns}::text[])
        OR "isbn10" = ANY(${isbns}::text[])
      )
    ORDER BY "createdAt" ASC
    LIMIT ${take}
  `;
  if (!hits.length) return [];
  const rows = await db.book.findMany({
    where: { id: { in: hits.map((h) => h.id) } },
    select: { ...bookSummarySelect, publishedDate: true },
  });
  const order = new Map(hits.map((h, i) => [h.id, i]));
  return rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
}

export async function manualBookIdByIsbn(isbn: string) {
  const isbns = isbnForms(isbn);
  if (!isbns.length) return null;
  const [book] = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Book"
    WHERE ${isManual}
      AND ("isbn13" = ANY(${isbns}::text[]) OR "isbn10" = ANY(${isbns}::text[]))
    ORDER BY "createdAt" ASC
    LIMIT 1
  `;
  return book?.id ?? null;
}
