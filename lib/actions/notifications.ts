"use server";

import { db } from "../db";
import { getNotifications } from "../queries/notifications";
import { fail, withUser } from "./result";

export async function loadNotifications(take = 10) {
  return withUser((userId) => getNotifications(userId, take));
}

export async function markNotificationsRead(upToIso: string) {
  return withUser(async (userId) => {
    const upTo = new Date(upToIso);
    if (Number.isNaN(upTo.getTime())) fail("Data inválida.");
    await db.notification.updateMany({
      where: { userId, readAt: null, createdAt: { lte: upTo } },
      data: { readAt: new Date() },
    });
  });
}
