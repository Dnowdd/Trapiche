import type { Tx } from "./shelf";

export async function isOnlyAdmin(tx: Tx, userId: string) {
  const admins = await tx.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "User" WHERE "isAdmin" ORDER BY "id" FOR UPDATE`;
  return admins.length === 1 && admins[0].id === userId;
}
