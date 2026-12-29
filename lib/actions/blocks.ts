"use server";

import { hasBlocked, isBlocked, separate } from "../blocks";
import { expireList } from "../cache-tags";
import { db } from "../db";
import { revalidate } from "../revalidate";
import { lockUser } from "../shelf";
import { fail, throttle, withUser } from "./result";

const MAX_PER_HOUR = 60;

export async function blockUser(targetId: string) {
  return withUser(async (userId) => {
    await throttle(userId, "block", MAX_PER_HOUR, 3_600_000);
    if (typeof targetId !== "string" || !targetId)
      fail("Escolha quem você quer bloquear.");
    if (targetId === userId) fail("Você não pode bloquear a si mesmo.");
    if (await hasBlocked(userId, targetId)) return;
    const target = await db.user.findFirst({
      where: { id: targetId, suspendedAt: null },
      select: { id: true },
    });
    if (!target || (await isBlocked(userId, targetId)))
      fail("Essa pessoa não existe mais.", "not_found");

    const shared = await db.$transaction(async (tx) => {
      for (const id of [userId, targetId].sort()) await lockUser(tx, id);
      await tx.userBlock.createMany({
        data: { blockerId: userId, blockedId: targetId },
        skipDuplicates: true,
      });
      const lists = await tx.list.findMany({
        where: {
          OR: [
            { ownerId: userId, followers: { some: { userId: targetId } } },
            { ownerId: targetId, followers: { some: { userId } } },
          ],
        },
        select: { id: true },
      });
      await separate(tx, userId, targetId);
      return lists;
    });
    shared.forEach((l) => expireList(l.id));
    revalidate();
  });
}

export async function unblockUser(targetId: string) {
  return withUser(async (userId) => {
    await throttle(userId, "unblock", MAX_PER_HOUR, 3_600_000);
    if (typeof targetId !== "string" || !targetId)
      fail("Escolha quem você quer desbloquear.");
    await db.userBlock.deleteMany({
      where: { blockerId: userId, blockedId: targetId },
    });
    revalidate();
  });
}
