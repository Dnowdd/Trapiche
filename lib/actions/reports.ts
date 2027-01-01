"use server";

import { revalidate } from "../revalidate";
import {
  expireBooks,
  expireHiddenBook,
  expireList,
  expireListBooks,
  expireQuote,
  expireReader,
  expireReview,
} from "../cache-tags";
import { alertReport } from "../admin-alerts";
import { hasBlocked, isBlocked } from "../blocks";
import { ensureBook } from "../books";
import { db } from "../db";
import { fail, throttle, withUser } from "./result";
import {
  ASSISTANT_REPORT_REASONS,
  BOOK_REPORT_REASONS,
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  type AssistantReportReason,
  type BookReportReason,
  type ReportReason,
} from "../report-reasons";
import { lockUser } from "../shelf";

const TARGETS = [
  "reviewId",
  "commentId",
  "quoteId",
  "listId",
  "profileId",
  "bookId",
] as const;
type Target = Record<(typeof TARGETS)[number], string | null>;

const TARGET_LABEL: Record<(typeof TARGETS)[number], string> = {
  reviewId: "uma resenha",
  commentId: "um comentário",
  quoteId: "uma citação",
  listId: "uma lista",
  profileId: "um perfil",
  bookId: "um livro",
};

async function ownerOf(target: Omit<Target, "bookId">) {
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

function reasonText(
  labels: Record<string, string>,
  reason: string,
  details: unknown,
) {
  if (typeof reason !== "string" || !Object.hasOwn(labels, reason))
    fail("Escolha um motivo.");
  const text = typeof details === "string" ? details.trim() : "";
  if (text.length > REPORT_DETAILS_MAX)
    fail(`O detalhe pode ter no máximo ${REPORT_DETAILS_MAX} caracteres.`);
  return text ? `${labels[reason]}: ${text}` : labels[reason];
}

export async function reportContent(
  input: Partial<Record<(typeof TARGETS)[number], string>> & {
    reason: ReportReason | BookReportReason;
    details?: string;
  },
) {
  return withUser(async (userId) => {
    await throttle(userId, "report", 20, 3_600_000);
    const reason = reasonText(
      input.bookId ? BOOK_REPORT_REASONS : REPORT_REASONS,
      input.reason,
      input.details,
    );
    const given = TARGETS.filter((key) => input[key]);
    if (given.length !== 1 || typeof input[given[0]] !== "string")
      fail("Denúncia inválida.");

    const target = Object.fromEntries(
      TARGETS.map((key) => [key, input[key] ?? null]),
    ) as Target;
    if (target.bookId) await ensureBook(target.bookId);
    else {
      const owner = await ownerOf(target);
      const hiddenFromMe =
        owner &&
        (await isBlocked(userId, owner)) &&
        !(await hasBlocked(userId, owner));
      if (!owner || hiddenFromMe)
        fail("Esse conteúdo não existe mais.", "not_found");
      if (owner === userId) fail("Você não pode denunciar o próprio conteúdo.");
    }

    const where = { reporterId: userId, status: "OPEN" as const, ...target };
    const created = await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      if (await tx.report.count({ where })) return false;
      await tx.report.create({ data: { ...where, reason } });
      return true;
    });
    if (created) await alertReport(userId, TARGET_LABEL[given[0]], reason);
  });
}

export async function reportAssistantAnswer(input: {
  messageId: string;
  reason: AssistantReportReason;
  details?: string;
}) {
  return withUser(async (userId) => {
    await throttle(userId, "report", 20, 3_600_000);
    const reason = reasonText(
      ASSISTANT_REPORT_REASONS,
      input.reason,
      input.details,
    );
    if (typeof input.messageId !== "string") fail("Denúncia inválida.");
    const answer = await db.assistantMessage.findFirst({
      where: { id: input.messageId, role: "ASSISTANT", thread: { userId } },
      select: { id: true, threadId: true, content: true, createdAt: true },
    });
    if (!answer) fail("Essa resposta não existe mais.", "not_found");
    const question = await db.assistantMessage.findFirst({
      where: {
        threadId: answer.threadId,
        role: "USER",
        createdAt: { lte: answer.createdAt },
      },
      orderBy: { createdAt: "desc" },
      select: { content: true },
    });
    const where = {
      reporterId: userId,
      status: "OPEN" as const,
      assistantMessageId: answer.id,
    };
    const created = await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      if (await tx.report.count({ where })) return false;
      await tx.report.create({
        data: {
          ...where,
          reason,
          assistantQuestion: question?.content ?? null,
          assistantAnswer: answer.content,
        },
      });
      return true;
    });
    if (created) await alertReport(userId, "uma resposta do Prático", reason);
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
    | "review"
    | "reviewComment"
    | "quote"
    | "list"
    | "user"
    | "userAvatar"
    | "book"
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
  else if (target.bookId)
    await tx.book.update({ where: { id: target.bookId }, data: { hiddenAt } });
  else if (target.profileId && hiddenAt) {
    await tx.userAvatar.deleteMany({ where: { userId: target.profileId } });
    await tx.user.update({
      where: { id: target.profileId },
      data: { image: null, bio: null, city: null },
    });
  }
}

async function expireTarget(target: Target) {
  if (target.bookId) return expireHiddenBook(target.bookId);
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
  action: "hide" | "dismiss" | "resolve",
) {
  return withAdmin(async () => {
    const report = await db.report.findUnique({ where: { id: reportId } });
    if (!report) fail("Essa denúncia não existe mais.", "not_found");
    const now = new Date();
    // A Prático report has no target, so matching by target would close all of them.
    if (report.assistantMessageId) {
      if (action === "hide")
        fail("Não dá para ocultar uma resposta do Prático.");
      await db.report.updateMany({
        where: { id: reportId, status: "OPEN" },
        data: {
          status: action === "resolve" ? "RESOLVED" : "DISMISSED",
          resolvedAt: now,
        },
      });
      return revalidate();
    }
    if (action === "resolve") fail("Oculte ou descarte essa denúncia.");
    const target = targetOf(report);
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

export async function setBookHidden(bookId: string, hidden: boolean) {
  return withAdmin(async () => {
    const saved = await db.book.findUnique({
      where: { id: String(bookId) },
      select: { hiddenAt: true },
    });
    if (!saved && hidden) await ensureBook(bookId);
    else if (!saved) fail("Livro não encontrado.", "not_found");
    if (saved && (saved.hiddenAt !== null) === hidden) return;
    const now = new Date();
    await db.$transaction([
      db.book.update({
        where: { id: bookId },
        data: { hiddenAt: hidden ? now : null },
      }),
      db.report.updateMany({
        where: { bookId, status: hidden ? "OPEN" : "HIDDEN" },
        data: hidden
          ? { status: "HIDDEN", resolvedAt: now }
          : { status: "DISMISSED" },
      }),
    ]);
    await expireHiddenBook(bookId);
    revalidate();
  });
}

export async function restoreContent(reportId: string) {
  return withAdmin(async () => {
    const report = await db.report.findUnique({ where: { id: reportId } });
    if (!report) fail("Essa denúncia não existe mais.", "not_found");
    if (report.assistantMessageId) fail("Não há conteúdo para restaurar.");
    const target = targetOf(report);
    if (target.profileId) fail("Foto e bio removidas não voltam.");
    const owner =
      !target.bookId &&
      (await db.user.findUnique({
        where: { id: (await ownerOf(target)) ?? "" },
        select: { suspendedAt: true },
      }));
    if (owner && owner.suspendedAt)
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
