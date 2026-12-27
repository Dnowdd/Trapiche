"use server";

import { revalidate } from "../revalidate";
import {
  expireBooks,
  expireList,
  expireListBooks,
  expireQuote,
  expireReader,
  expireReview,
} from "../cache-tags";
import { db } from "../db";
import { fail, throttle, withUser } from "./result";
import { REPORT_REASONS, type ReportReason } from "../report-reasons";
import { lockUser } from "../shelf";

const TARGETS = [
  "reviewId",
  "commentId",
  "quoteId",
  "listId",
  "profileId",
] as const;
type Target = Record<(typeof TARGETS)[number], string | null>;

async function ownerOf(target: Target) {
  const { reviewId, commentId, quoteId, listId, profileId } = target;
  if (reviewId) {
    const review = await db.review.findUnique({
      where: { id: reviewId },
      select: { userId: true },
    });
    return review?.userId;
  }
  if (commentId) {
    const comment = await db.reviewComment.findUnique({
      where: { id: commentId },
      select: { userId: true },
    });
    return comment?.userId;
  }
  if (quoteId) {
    const quote = await db.quote.findFirst({
      where: { id: quoteId, private: false },
      select: { userId: true },
    });
    return quote?.userId;
  }
  if (listId) {
    const list = await db.list.findFirst({
      where: { id: listId, visibility: "PUBLIC" },
      select: { ownerId: true },
    });
    return list?.ownerId;
  }
  const profile = await db.user.findUnique({
    where: { id: profileId! },
    select: { id: true },
  });
  return profile?.id;
}

export async function reportContent(
  input: Partial<Record<(typeof TARGETS)[number], string>> & {
    reason: ReportReason;
    details?: string;
  },
) {
  return withUser(async (userId) => {
    await throttle(userId, "report", 20, 3_600_000);
    if (!(input.reason in REPORT_REASONS)) fail("Escolha um motivo.");
    const given = TARGETS.filter((key) => input[key]);
    if (given.length !== 1 || typeof input[given[0]] !== "string")
      fail("Denúncia inválida.");
    const details =
      typeof input.details === "string" ? input.details.trim() : "";
    if (details.length > 500)
      fail("O detalhe pode ter no máximo 500 caracteres.");

    const target = Object.fromEntries(
      TARGETS.map((key) => [key, input[key] ?? null]),
    ) as Target;
    const owner = await ownerOf(target);
    if (!owner) fail("Esse conteúdo não existe mais.", "not_found");
    if (owner === userId) fail("Você não pode denunciar o próprio conteúdo.");

    const where = { reporterId: userId, status: "OPEN" as const, ...target };
    const label = REPORT_REASONS[input.reason];
    await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      if (await tx.report.count({ where })) return;
      await tx.report.create({
        data: { ...where, reason: details ? `${label}: ${details}` : label },
      });
    });
  });
}

async function withAdmin<T>(fn: (userId: string) => Promise<T>) {
  return withUser(async (userId) => {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { isAdmin: true },
    });
    if (!user?.isAdmin) fail("Sem permissão.", "forbidden");
    return fn(userId);
  });
}

function targetOf(report: Target): Target {
  const kind = TARGETS.find((key) => report[key]);
  return Object.fromEntries(
    TARGETS.map((key) => [key, key === kind ? report[key] : null]),
  ) as Target;
}

async function setHidden(
  tx: Pick<
    typeof db,
    "review" | "reviewComment" | "quote" | "list" | "user" | "userAvatar"
  >,
  target: Target,
  hiddenAt: Date | null,
) {
  if (target.reviewId)
    await tx.review.update({
      where: { id: target.reviewId },
      data: { hiddenAt },
    });
  else if (target.commentId)
    await tx.reviewComment.update({
      where: { id: target.commentId },
      data: { hiddenAt },
    });
  else if (target.quoteId)
    await tx.quote.update({
      where: { id: target.quoteId },
      data: { hiddenAt },
    });
  else if (target.listId)
    await tx.list.update({ where: { id: target.listId }, data: { hiddenAt } });
  else if (target.profileId && hiddenAt) {
    await tx.userAvatar.deleteMany({ where: { userId: target.profileId } });
    await tx.user.update({
      where: { id: target.profileId },
      data: { image: null, bio: null, city: null },
    });
  }
}

async function expireTarget(target: Target) {
  if (target.profileId) {
    const profile = await db.user.findUnique({
      where: { id: target.profileId },
      select: { handle: true },
    });
    if (profile) expireReader(profile.handle);
    return;
  }
  if (target.listId) {
    expireList(target.listId, "purge");
    return expireListBooks(target.listId, "purge");
  }
  if (target.reviewId) expireReview(target.reviewId);
  if (target.quoteId) {
    const quote = await db.quote.findUnique({
      where: { id: target.quoteId },
      select: { bookId: true },
    });
    return expireQuote(target.quoteId, quote?.bookId ?? null);
  }
  const review = target.reviewId
    ? await db.review.findUnique({
        where: { id: target.reviewId },
        select: { bookId: true },
      })
    : target.commentId
      ? await db.reviewComment
          .findUnique({
            where: { id: target.commentId },
            select: { review: { select: { bookId: true } } },
          })
          .then((c) => c?.review ?? null)
      : null;
  await expireBooks([review?.bookId], "purge");
}

export async function resolveReport(
  reportId: string,
  action: "hide" | "dismiss",
) {
  return withAdmin(async () => {
    const report = await db.report.findUnique({ where: { id: reportId } });
    if (!report) fail("Essa denúncia não existe mais.", "not_found");
    const target = targetOf(report);
    const now = new Date();
    await db.$transaction(async (tx) => {
      if (action === "hide") await setHidden(tx, target, now);
      await tx.report.updateMany({
        where: { ...target, status: "OPEN" },
        data: {
          status: action === "hide" ? "HIDDEN" : "DISMISSED",
          resolvedAt: now,
        },
      });
    });
    await expireTarget(target);
    revalidate();
  });
}

export async function restoreContent(reportId: string) {
  return withAdmin(async () => {
    const report = await db.report.findUnique({ where: { id: reportId } });
    if (!report) fail("Essa denúncia não existe mais.", "not_found");
    const target = targetOf(report);
    if (target.profileId) fail("Foto e bio removidas não voltam.");
    const owner = await db.user.findUnique({
      where: { id: (await ownerOf(target)) ?? "" },
      select: { suspendedAt: true },
    });
    if (owner?.suspendedAt)
      fail("Essa conta está suspensa. Reative a conta antes de restaurar.");
    await setHidden(db, target, null);
    await db.report.updateMany({
      where: { ...target, status: "HIDDEN" },
      data: { status: "DISMISSED" },
    });
    await expireTarget(target);
    revalidate();
  });
}
