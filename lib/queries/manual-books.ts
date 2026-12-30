import { bookSummarySelect, toCover } from "../books";
import { db } from "../db";
import { Prisma } from "../generated/prisma/client";
import { bestIsbn, parseIsbn } from "../isbn";
import { isbnForms, isManualId } from "../manual-books";
import { isAdmin } from "./reports";

export async function canEditManualBook(bookId: string, userId: string) {
  if (!isManualId(bookId)) return false;
  const book = await db.book.findUnique({
    where: { id: bookId },
    select: { addedById: true, curatedAt: true, hiddenAt: true },
  });
  if (!book) return false;
  if (await isAdmin(userId)) return true;
  if (book.addedById !== userId || book.curatedAt || book.hiddenAt)
    return false;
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

const BOOK_FILTERS = {
  readers: isManual,
  hidden: Prisma.sql`"hiddenAt" IS NOT NULL`,
  all: Prisma.sql`TRUE`,
};

export const ADMIN_BOOKS_PAGE = 25;

export async function getAdminBooks({
  query,
  filter,
  page,
}: {
  query: string;
  filter: keyof typeof BOOK_FILTERS;
  page: number;
}) {
  const q = query.trim();
  const isbns = isbnForms(q);
  const where = Prisma.sql`${BOOK_FILTERS[filter]} AND ${
    q
      ? Prisma.sql`(
          ${namesBook(likePattern(q))}
          OR "isbn13" = ANY(${isbns}::text[])
          OR "isbn10" = ANY(${isbns}::text[])
        )`
      : Prisma.sql`TRUE`
  }`;
  const [hits, [{ total }]] = await Promise.all([
    db.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Book" WHERE ${where}
      ORDER BY "hiddenAt" DESC NULLS LAST, "createdAt" DESC, "id"
      LIMIT ${ADMIN_BOOKS_PAGE} OFFSET ${page * ADMIN_BOOKS_PAGE}
    `,
    db.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM "Book" WHERE ${where}
    `,
  ]);
  const rows = await db.book.findMany({
    where: { id: { in: hits.map((h) => h.id) } },
    select: {
      ...bookSummarySelect,
      publishedDate: true,
      isbn13: true,
      isbn10: true,
      addedBy: { select: { name: true, handle: true } },
      _count: {
        select: {
          shelf: { where: { status: { not: null } } },
          reports: { where: { status: "OPEN" } },
        },
      },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const items = hits.flatMap(({ id }) => {
    const b = byId.get(id);
    if (!b) return [];
    const isbn = bestIsbn([b.isbn13, b.isbn10]);
    return {
      id,
      cover: toCover({ ...b, hiddenAt: null }),
      title: b.title,
      author: b.authors.join(", "),
      edition: [b.publisher, b.publishedDate?.slice(0, 4)]
        .filter(Boolean)
        .join(", "),
      isbn,
      badIsbn: isbn !== null && !parseIsbn(isbn),
      addedBy: b.addedBy,
      readers: b._count.shelf,
      openReports: b._count.reports,
      hidden: b.hiddenAt !== null,
    };
  });
  return { items, total };
}

export async function searchManualBooks(query: string, take = 12) {
  const q = query.trim();
  if (q.length < 2) return [];
  const isbns = isbnForms(q);
  const hits = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Book"
    WHERE ${isManual}
      AND "hiddenAt" IS NULL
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
      AND "hiddenAt" IS NULL
      AND ("isbn13" = ANY(${isbns}::text[]) OR "isbn10" = ANY(${isbns}::text[]))
    ORDER BY "createdAt" ASC
    LIMIT 1
  `;
  return book?.id ?? null;
}
