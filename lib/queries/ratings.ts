import { db } from "../db";
import type { Prisma } from "../generated/prisma/client";

interface WorkRef {
  id: string;
  workId: string | null;
}

export const workOf = (book: WorkRef) => book.workId ?? book.id;

export const sameWorks = (books: WorkRef[]) => ({
  OR: [
    { bookId: { in: [...new Set(books.map((b) => b.id))] } },
    {
      book: {
        workId: {
          in: [...new Set(books.flatMap((b) => (b.workId ? [b.workId] : [])))],
        },
      },
    },
  ],
});

export async function ratingsByWork(
  userId: string,
  books: WorkRef[],
  only: Prisma.ReviewWhereInput = {},
) {
  if (!books.length) return new Map<string, number>();
  const reviews = await db.review.findMany({
    where: { userId, ...only, ...sameWorks(books) },
    orderBy: { updatedAt: "asc" },
    select: { rating: true, book: { select: { id: true, workId: true } } },
  });
  return new Map(reviews.map((r) => [workOf(r.book), r.rating]));
}
