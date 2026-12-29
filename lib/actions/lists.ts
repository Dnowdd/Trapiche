"use server";

import { revalidate } from "../revalidate";
import { expireBooks, expireList, expireListBooks } from "../cache-tags";
import { hasBlocked, isBlocked } from "../blocks";
import { db } from "../db";
import { ensureBook } from "../books";
import { fail, throttle, withUser } from "./result";
import { notify, notifyOnce, unnotify } from "../notifications";
import type { ListVisibility } from "../generated/prisma/client";

const VISIBILITIES: ListVisibility[] = ["PUBLIC", "PRIVATE", "SHARED"];

function parseListInput(input: {
  title: string;
  note?: string;
  visibility: string;
}) {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) fail("Dê um nome para a lista.");
  if (title.length > 80) fail("O nome pode ter no máximo 80 caracteres.");
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > 300) fail("A descrição pode ter no máximo 300 caracteres.");
  if (!VISIBILITIES.includes(input.visibility as ListVisibility))
    fail("Escolha a visibilidade da lista.");
  return {
    title,
    note: note || null,
    visibility: input.visibility as ListVisibility,
  };
}

async function membership(listId: string, userId: string) {
  const list = await db.list.findUnique({
    where: { id: listId },
    include: { members: { where: { userId } } },
  });
  const member = list?.members[0] ?? null;
  if (
    !list ||
    (!member && (list.visibility !== "PUBLIC" || list.hiddenAt)) ||
    (await isBlocked(userId, list.ownerId))
  )
    fail("Essa lista não existe mais.", "not_found");
  return { list, member };
}

async function requireOwner(listId: string, userId: string) {
  const { list } = await membership(listId, userId);
  if (list.ownerId !== userId)
    fail("Só quem criou a lista pode fazer isso.", "forbidden");
  return list;
}

const dropInvites = (listId: string, userId: string) =>
  db.notification.deleteMany({
    where: { listId, userId, kind: "LIST_MEMBER_ADDED" },
  });

export async function createList(input: {
  title: string;
  note?: string;
  visibility: string;
}) {
  return withUser(async (userId) => {
    await throttle(userId, "list", 20, 3_600_000);
    const data = parseListInput(input);
    const list = await db.$transaction(async (tx) => {
      const list = await tx.list.create({
        data: {
          ...data,
          ownerId: userId,
          members: { create: { userId, role: "OWNER" } },
        },
      });
      await tx.activity.create({
        data: { userId, listId: list.id, kind: "LIST_CREATED" },
      });
      return list;
    });
    revalidate();
    return { id: list.id };
  });
}

export async function updateList(
  listId: string,
  input: { title: string; note?: string; visibility: string },
) {
  return withUser(async (userId) => {
    const data = parseListInput(input);
    const list = await requireOwner(listId, userId);
    await db.$transaction(async (tx) => {
      await tx.list.update({ where: { id: listId }, data });
      if (list.visibility === "SHARED" && data.visibility !== "SHARED") {
        await tx.listMember.deleteMany({
          where: { listId, role: "EDITOR" },
        });
        await tx.notification.deleteMany({
          where: { listId, kind: "LIST_MEMBER_ADDED" },
        });
      }
      if (data.visibility !== "PUBLIC") {
        await tx.listFollow.deleteMany({ where: { listId } });
      }
    });
    expireList(listId);
    if (list.visibility !== "PUBLIC" && data.visibility === "PUBLIC")
      await expireListBooks(listId);
    revalidate();
  });
}

export async function deleteList(listId: string) {
  return withUser(async (userId) => {
    await requireOwner(listId, userId);
    await db.list.delete({ where: { id: listId } });
    expireList(listId);
  });
}

export async function addBookToList(listId: string, bookId: string) {
  return withUser(async (userId) => {
    await throttle(userId, "list-item", 200, 3_600_000);
    const { list, member } = await membership(listId, userId);
    if (!member) fail("Você não pode editar essa lista.", "forbidden");
    await ensureBook(bookId);
    const exists = await db.listItem.findUnique({
      where: { listId_bookId: { listId, bookId } },
    });
    if (exists) return;
    await db.$transaction([
      db.listItem.create({ data: { listId, bookId, addedById: userId } }),
      db.list.update({
        where: { id: list.id },
        data: { updatedAt: new Date() },
      }),
      db.activity.create({
        data: { userId, bookId, listId, kind: "ADDED_TO_LIST" },
      }),
    ]);
    expireList(listId);
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function removeBookFromList(listId: string, bookId: string) {
  return withUser(async (userId) => {
    const { member } = await membership(listId, userId);
    if (!member) fail("Você não pode editar essa lista.", "forbidden");
    await db.$transaction([
      db.listItem.deleteMany({ where: { listId, bookId } }),
      db.activity.deleteMany({
        where: { listId, bookId, kind: "ADDED_TO_LIST" },
      }),
      db.list.update({
        where: { id: listId },
        data: { updatedAt: new Date() },
      }),
    ]);
    expireList(listId);
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function toggleListPin(listId: string) {
  return withUser(async (userId) => {
    const { member } = await membership(listId, userId);
    if (!member) fail("Só dá para fixar listas que são suas.");
    await db.listMember.update({
      where: { listId_userId: { listId, userId } },
      data: { pinned: !member.pinned },
    });
    revalidate();
    return { pinned: !member.pinned };
  });
}

export async function toggleListFollow(listId: string) {
  return withUser(async (userId) => {
    const { list, member } = await membership(listId, userId);
    if (member) fail("Você já faz parte dessa lista.");
    const key = { listId_userId: { listId, userId } };
    const following = await db.listFollow.findUnique({ where: key });
    const notice = {
      userId: list.ownerId,
      actorId: userId,
      kind: "LIST_FOLLOWED" as const,
      listId,
    };
    if (following) {
      await db.listFollow.delete({ where: key });
      await unnotify(notice);
    } else {
      await db.listFollow.create({ data: { listId, userId } });
      await notifyOnce(notice);
    }
    expireList(listId);
    revalidate();
    return { following: !following };
  });
}

export async function addCollaborator(listId: string, handle: string) {
  return withUser(async (userId) => {
    await throttle(userId, "list-invite", 30, 3_600_000);
    const list = await requireOwner(listId, userId);
    if (list.visibility !== "SHARED")
      fail("Mude a lista para compartilhada para convidar pessoas.");
    const clean = String(handle ?? "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase();
    if (!clean) fail("Informe o @ da pessoa.");
    const user = await db.user.findUnique({
      where: { handle: clean },
      select: { id: true },
    });
    if (user && (await hasBlocked(userId, user.id)))
      fail(`Você bloqueou @${clean}. Desbloqueie para convidar.`);
    if (!user || (await isBlocked(userId, user.id)))
      fail(`Não encontramos ninguém com o usuário @${clean}.`);
    if (user.id === userId) fail("Você já é dono dessa lista.");
    const [added] = await db.$transaction([
      db.listMember.createMany({
        data: { listId, userId: user.id, role: "EDITOR" },
        skipDuplicates: true,
      }),
      db.listFollow.deleteMany({ where: { listId, userId: user.id } }),
    ]);
    if (added.count)
      await notify({
        userId: user.id,
        actorId: userId,
        kind: "LIST_MEMBER_ADDED",
        listId,
      });
    revalidate();
  });
}

export async function removeCollaborator(listId: string, memberId: string) {
  return withUser(async (userId) => {
    const { list } = await membership(listId, userId);
    if (list.ownerId !== userId && memberId !== userId)
      fail("Só quem criou a lista pode remover pessoas.", "forbidden");
    if (memberId === list.ownerId)
      fail("O dono não pode sair da própria lista.");
    await db.$transaction([
      db.listMember.deleteMany({
        where: { listId, userId: memberId, role: "EDITOR" },
      }),
      dropInvites(listId, memberId),
    ]);
    revalidate();
  });
}

export async function leaveList(listId: string) {
  return withUser(async (userId) => {
    const member = await db.listMember.findUnique({
      where: { listId_userId: { listId, userId } },
      select: { role: true },
    });
    if (member?.role === "OWNER")
      fail("O dono não pode sair da própria lista.");
    await db.$transaction([
      db.listMember.deleteMany({ where: { listId, userId, role: "EDITOR" } }),
      dropInvites(listId, userId),
    ]);
  });
}
