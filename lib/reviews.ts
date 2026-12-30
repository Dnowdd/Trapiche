import { fail } from "./actions/result";
import type { Prisma } from "./generated/prisma/client";

export interface ReviewInput {
  rating: number;
  text?: string;
  spoiler?: boolean;
}

export function parseReview(input: ReviewInput) {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating * 2) || rating < 0.5 || rating > 5)
    fail("Escolha uma nota de meia a 5 estrelas.");
  const text = typeof input.text === "string" ? input.text.trim() : undefined;
  if (text && text.length > 5000)
    fail("A resenha pode ter no máximo 5.000 caracteres.");
  return { rating, text, spoiler: input.spoiler };
}

export async function upsertReview(
  tx: Prisma.TransactionClient,
  userId: string,
  bookId: string,
  editionIds: string[],
  { rating, ...input }: ReturnType<typeof parseReview>,
) {
  const existing =
    (await tx.review.findUnique({
      where: { userId_bookId: { userId, bookId } },
    })) ??
    (await tx.review.findFirst({
      where: { userId, bookId: { in: editionIds } },
      orderBy: { updatedAt: "desc" },
    }));
  const text = input.text ?? existing?.text ?? "";
  const spoiler = Boolean(text && (input.spoiler ?? existing?.spoiler));
  const review = existing
    ? await tx.review.update({
        where: { id: existing.id },
        data: { rating, text: text || null, spoiler },
      })
    : await tx.review.create({
        data: { userId, bookId, rating, text: text || null, spoiler },
      });
  const snippet = text ? text.slice(0, 280) : null;
  if (existing) {
    await tx.activity.updateMany({
      where: { reviewId: review.id },
      data: { rating, text: snippet },
    });
  } else {
    await tx.activity.create({
      data: {
        userId,
        bookId,
        reviewId: review.id,
        kind: "REVIEW",
        rating,
        text: snippet,
      },
    });
  }
  return review.id;
}

export async function dropBareRating(
  tx: Prisma.TransactionClient,
  userId: string,
  editionIds: string[],
) {
  const bookId = { in: editionIds };
  const shelved = await tx.userBook.count({
    where: { userId, bookId, status: { not: null } },
  });
  if (shelved) return [];
  const bare = await tx.review.findMany({
    where: { userId, bookId, OR: [{ text: null }, { text: "" }] },
    select: { id: true },
  });
  const ids = bare.map((r) => r.id);
  await tx.review.deleteMany({ where: { id: { in: ids } } });
  return ids;
}
