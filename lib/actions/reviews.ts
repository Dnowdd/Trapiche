"use server";

import { revalidate } from "../revalidate";
import { expireBooks, expireReview } from "../cache-tags";
import { unblocked } from "../blocks";
import { db } from "../db";
import { ensureBook } from "../books";
import { editionIds } from "../works";
import { notify, notifyOnce, unnotify } from "../notifications";
import { fail, throttle, withUser } from "./result";
import { getViewerId } from "../session";
import { fmtAgo } from "../dates";
import { photoOf, photoSelect } from "../photos";
import { initialsOf } from "../queries/book";
import { parseReview, upsertReview, type ReviewInput } from "../reviews";
import { lockUser } from "../shelf";

export async function saveReview(bookId: string, input: ReviewInput) {
  return withUser(async (userId) => {
    await throttle(userId, "review", 60, 3_600_000);
    const review = parseReview(input);
    await ensureBook(bookId);
    const ids = await editionIds(bookId);
    const reviewId = await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      return upsertReview(tx, userId, bookId, ids, review);
    });
    expireReview(reviewId);
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function deleteReview(bookId: string) {
  return withUser(async (userId) => {
    const where = { userId, bookId: { in: await editionIds(bookId) } };
    const reviews = await db.review.findMany({ where, select: { id: true } });
    await db.review.deleteMany({ where });
    reviews.forEach((r) => expireReview(r.id));
    await expireBooks([bookId], "purge");
    revalidate();
  });
}

async function visibleReview(id: string, viewerId: string) {
  const review = await db.review.findFirst({
    where: { id, hiddenAt: null, user: unblocked(viewerId) },
    select: { userId: true, bookId: true },
  });
  if (!review) fail("Essa resenha não existe mais.", "not_found");
  return review;
}

export async function toggleReviewLike(reviewId: string) {
  return withUser(async (userId) => {
    await throttle(userId, "like", 300, 3_600_000);
    const review = await visibleReview(reviewId, userId);
    if (review.userId === userId)
      fail("Você não pode curtir a própria resenha.");
    const key = { userId_reviewId: { userId, reviewId } };
    const liked = await db.reviewLike.findUnique({ where: key });
    const notice = {
      userId: review.userId,
      actorId: userId,
      kind: "REVIEW_LIKED" as const,
      reviewId,
    };
    if (liked) {
      await db.reviewLike.delete({ where: key });
      await unnotify(notice);
    } else {
      await db.reviewLike.create({ data: { userId, reviewId } });
      await notifyOnce(notice);
    }
    await expireBooks([review.bookId]);
    revalidate();
    return { liked: !liked };
  });
}

export async function addReviewComment(reviewId: string, text: string) {
  return withUser(async (userId) => {
    await throttle(userId, "comment", 30, 3_600_000);
    const value = typeof text === "string" ? text.trim() : "";
    if (!value) fail("Escreva um comentário.");
    if (value.length > 1000)
      fail("O comentário pode ter no máximo 1.000 caracteres.");
    const review = await visibleReview(reviewId, userId);
    const comment = await db.reviewComment.create({
      data: { reviewId, userId, text: value },
    });
    await notify({
      userId: review.userId,
      actorId: userId,
      kind: "REVIEW_COMMENTED",
      reviewId,
      commentId: comment.id,
    });
    await expireBooks([review.bookId]);
    revalidate();
  });
}

export async function deleteReviewComment(commentId: string) {
  return withUser(async (userId) => {
    const comment = await db.reviewComment.findUnique({
      where: { id: commentId },
      include: { review: { select: { userId: true, bookId: true } } },
    });
    if (!comment) return;
    if (comment.userId !== userId && comment.review.userId !== userId)
      fail("Você não pode apagar esse comentário.", "forbidden");
    await db.reviewComment.delete({ where: { id: commentId } });
    await expireBooks([comment.review.bookId]);
    revalidate();
  });
}

export async function getReviewComments(reviewId: string) {
  const viewerId = await getViewerId();
  const review = await db.review.findFirst({
    where: { id: reviewId, hiddenAt: null, user: unblocked(viewerId) },
    select: { userId: true },
  });
  if (!review) return [];
  const rows = await db.reviewComment.findMany({
    where: { reviewId, hiddenAt: null, user: unblocked(viewerId) },
    orderBy: { createdAt: "asc" },
    take: 200,
    include: {
      user: { select: { name: true, handle: true, ...photoSelect } },
    },
  });
  return rows.map((c) => ({
    id: c.id,
    userId: c.userId,
    text: c.text,
    user: c.user.name,
    handle: c.user.handle,
    initials: initialsOf(c.user.name),
    image: photoOf(c.user, viewerId),
    date: fmtAgo(c.createdAt),
    canDelete: viewerId === c.userId || viewerId === review.userId,
    mine: viewerId === c.userId,
  }));
}
