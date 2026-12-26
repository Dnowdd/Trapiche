"use server";

import { revalidate } from "../revalidate";
import { db } from "../db";
import { isOnlyAdmin } from "../admins";
import { fail, withUser } from "./result";

export async function setAdmin(targetId: string, admin: boolean) {
  return withUser(async (userId) => {
    const viewer = await db.user.findUnique({
      where: { id: userId },
      select: { isAdmin: true },
    });
    if (!viewer?.isAdmin) fail("Só admins podem fazer isso.", "forbidden");
    const target = await db.user.findUnique({
      where: { id: targetId },
      select: { isAdmin: true },
    });
    if (!target) fail("Usuário não encontrado.", "not_found");
    if (target.isAdmin === admin) return;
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
