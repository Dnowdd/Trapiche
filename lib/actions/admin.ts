"use server";

import { revalidate } from "../revalidate";
import {
  expireBooks,
  expireHome,
  expireList,
  expireListBooks,
  expireQuote,
  expireReader,
  expireReview,
} from "../cache-tags";
import { db } from "../db";
import { sendAccountSuspended } from "../emails/send";
import { HOME_PICKS_MAX, PICK_KINDS, type PickKind } from "../home-picks";
import { lockUser } from "../shelf";
import { isOnlyAdmin } from "../admins";
import { fail, withUser } from "./result";

async function requireAdmin(userId: string) {
  const viewer = await db.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });
  if (!viewer?.isAdmin) fail("Só admins podem fazer isso.", "forbidden");
}

export async function setAdmin(targetId: string, admin: boolean) {
  return withUser(async (userId) => {
    await requireAdmin(userId);
    const target = await db.user.findUnique({
      where: { id: targetId },
      select: { isAdmin: true, suspendedAt: true },
    });
    if (!target) fail("Usuário não encontrado.", "not_found");
    if (target.isAdmin === admin) return;
    if (admin && target.suspendedAt)
      fail("Reative a conta antes de tornar admin.");
    await db.$transaction(async (tx) => {
      if (!admin && (await isOnlyAdmin(tx, targetId)))
        fail("O Trapiche precisa ter pelo menos um admin.");
      await tx.user.update({
        where: { id: targetId },
        data: { isAdmin: admin },
      });
    });
    revalidate();
  });
}

export async function dismissSearchMiss(term: string) {
  return withUser(async (userId) => {
    await requireAdmin(userId);
    await db.searchMiss.deleteMany({ where: { term: String(term) } });
    revalidate();
  });
}

const PICK_KEY = {
  review: "reviewId",
  list: "listId",
  book: "bookId",
} as const;

export async function setHomePick(
  kind: PickKind,
  targetId: string,
  picked: boolean,
) {
  return withUser(async (userId) => {
    await requireAdmin(userId);
    if (!PICK_KINDS.includes(kind)) fail("Escolha o que vai para a home.");
    const key = PICK_KEY[kind];
    const pick = { [key]: String(targetId) };
    if (picked) {
      const total = await db.homePick.count({
        where: { [key]: { not: null } },
      });
      if (total >= HOME_PICKS_MAX)
        fail(
          `Dá para selecionar até ${HOME_PICKS_MAX}. Tire algum da seleção antes.`,
        );
      const added = await db.homePick
        .createMany({ data: [pick], skipDuplicates: true })
        .catch(() => null);
      if (!added) fail("Esse item não existe mais.", "not_found");
    } else {
      await db.homePick.deleteMany({ where: pick });
    }
    expireHome();
    revalidate();
  });
}

export async function setSuspended(targetId: string, suspended: boolean) {
  return withUser(async (userId) => {
    await requireAdmin(userId);
    if (targetId === userId) fail("Você não pode suspender a própria conta.");
    const now = new Date();
    const change = await db.$transaction(
      async (tx) => {
        await lockUser(tx, targetId);
        const target = await tx.user.findUnique({
          where: { id: targetId },
          select: {
            name: true,
            email: true,
            handle: true,
            isAdmin: true,
            suspendedAt: true,
          },
        });
        if (!target) fail("Usuário não encontrado.", "not_found");
        if (target.isAdmin)
          fail("Remova o acesso de admin antes de suspender.", "forbidden");
        if ((target.suspendedAt !== null) === suspended) return null;

        // Content hidden by the suspension carries its exact timestamp, so lifting it never restores what moderation hid on its own.
        const from = suspended ? null : target.suspendedAt;
        const data = { hiddenAt: suspended ? now : null };
        const where = { userId: targetId, hiddenAt: from };
        await tx.user.update({
          where: { id: targetId },
          data: { suspendedAt: data.hiddenAt },
        });
        const reviews = await tx.review.updateManyAndReturn({
          where,
          data,
          select: { id: true, bookId: true },
        });
        const comments = await tx.reviewComment.updateManyAndReturn({
          where,
          data,
          select: { review: { select: { bookId: true } } },
        });
        const quotes = await tx.quote.updateManyAndReturn({
          where,
          data,
          select: { id: true, bookId: true },
        });
        const lists = await tx.list.updateManyAndReturn({
          where: { ownerId: targetId, hiddenAt: from },
          data,
          select: { id: true },
        });
        if (suspended) {
          await tx.session.deleteMany({ where: { userId: targetId } });
          await tx.report.updateMany({
            where: { profileId: targetId, status: "OPEN" },
            data: { status: "HIDDEN", resolvedAt: now },
          });
        }
        return { target, reviews, comments, quotes, lists };
      },
      { timeout: 20_000 },
    );
    if (!change) return;

    expireReader(change.target.handle);
    change.reviews.forEach((r) => expireReview(r.id));
    for (const q of change.quotes) await expireQuote(q.id, null);
    for (const l of change.lists) {
      expireList(l.id, "purge");
      await expireListBooks(l.id, "purge");
    }
    await expireBooks(
      [
        ...change.reviews.map((r) => r.bookId),
        ...change.comments.map((c) => c.review.bookId),
        ...change.quotes.map((q) => q.bookId),
      ],
      "purge",
    );
    if (suspended)
      await sendAccountSuspended({
        to: change.target.email,
        name: change.target.name,
      });
    revalidate();
  });
}
