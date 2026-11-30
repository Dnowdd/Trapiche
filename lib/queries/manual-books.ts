import { bookSummarySelect } from "../books";
import { db } from "../db";
import { isManualId } from "../manual-books";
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

export async function searchManualBooks(query: string, take = 12) {
  const q = query.trim();
  if (q.length < 2) return [];
  const digits = q.replace(/[^0-9X]/gi, "").toUpperCase();
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const hits = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Book"
    WHERE "addedById" IS NOT NULL
      AND (
        "title" ILIKE ${pattern}
        OR array_to_string("authors", ' ') ILIKE ${pattern}
        OR "isbn13" = ${digits}
        OR "isbn10" = ${digits}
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
  const book = await db.book.findFirst({
    where: {
      addedById: { not: null },
      OR: [{ isbn13: isbn }, { isbn10: isbn }],
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return book?.id ?? null;
}
