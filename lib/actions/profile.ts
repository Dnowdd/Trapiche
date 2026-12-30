"use server";

import { revalidate } from "../revalidate";
import { expireReader } from "../cache-tags";
import { db } from "../db";
import { isOnlyAdmin } from "../admins";
import { fail, withUser } from "./result";
import { imageType } from "../image-type";
import { HANDLE_RULE, cleanHandle, validHandle } from "../handle-rule";
import { handleTaken } from "../handles";
import { uploadedPhoto } from "../photos";

export async function updateProfile(input: {
  name: string;
  handle: string;
  bio?: string;
  city?: string;
}) {
  return withUser(async (userId) => {
    const name = String(input.name ?? "").trim();
    if (!name) fail("Informe seu nome.");
    if (name.length > 60) fail("O nome pode ter no máximo 60 caracteres.");
    const handle = cleanHandle(String(input.handle ?? ""));
    if (!validHandle(handle)) fail(HANDLE_RULE);
    const bio = String(input.bio ?? "").trim();
    if (bio.length > 400) fail("A bio pode ter no máximo 400 caracteres.");
    const city = String(input.city ?? "").trim();
    if (city.length > 60) fail("A cidade pode ter no máximo 60 caracteres.");

    if (await handleTaken(handle, userId))
      fail(`O usuário @${handle} já está em uso.`);

    const before = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { handle: true },
    });
    await db.user.update({
      where: { id: userId },
      data: { name, handle, bio: bio || null, city: city || null },
    });
    expireReader(before.handle);
    revalidate();
    return { handle };
  });
}

export async function deleteAccount(confirmHandle: string) {
  return withUser(async (userId) => {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { handle: true },
    });
    if (!user) fail("Conta não encontrada.");
    if (confirmHandle.trim().replace(/^@/, "") !== user.handle)
      fail("Digite seu @ exatamente para confirmar.");
    await db.$transaction(async (tx) => {
      if (await isOnlyAdmin(tx, userId))
        fail(
          "Você é a única pessoa que administra o Trapiche. Antes de excluir a conta, torne outra pessoa admin em Admin → Usuários.",
        );
      await tx.report.deleteMany({
        where: { reporterId: userId, assistantMessageId: { not: null } },
      });
      await tx.user.delete({ where: { id: userId } });
    });
    expireReader(user.handle);
  });
}

const AVATAR_MAX_BYTES = 512 * 1024;

export async function uploadAvatar(form: FormData) {
  return withUser(async (userId) => {
    const file = form.get("file");
    if (!(file instanceof Blob) || file.size === 0) fail("Escolha uma imagem.");
    if (file.size > AVATAR_MAX_BYTES) fail("A imagem ficou grande demais.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mimeType = imageType(bytes);
    if (!mimeType) fail("Use uma imagem JPG, PNG ou WebP.");

    const avatar = await db.userAvatar.upsert({
      where: { userId },
      create: { userId, data: bytes, mimeType },
      update: { data: bytes, mimeType },
      select: { updatedAt: true },
    });
    const image = uploadedPhoto(userId, avatar.updatedAt);
    const { handle } = await db.user.update({
      where: { id: userId },
      data: { image },
      select: { handle: true },
    });
    expireReader(handle);
    revalidate();
    return { image };
  });
}

export async function removeAvatar() {
  return withUser(async (userId) => {
    await db.userAvatar.deleteMany({ where: { userId } });
    const { handle } = await db.user.update({
      where: { id: userId },
      data: { image: null },
      select: { handle: true },
    });
    expireReader(handle);
    revalidate();
  });
}

const VISIBILITIES = ["PUBLIC", "MEMBERS", "PRIVATE"] as const;
const PRIVACY_FLAGS = [
  "searchIndexing",
  "showShelf",
  "showDiary",
  "showActivity",
  "showLikes",
  "showGoal",
  "showCity",
] as const;

export type PrivacyInput = {
  profileVisibility: (typeof VISIBILITIES)[number];
  photoVisibility?: (typeof VISIBILITIES)[number];
} & Record<(typeof PRIVACY_FLAGS)[number], boolean>;

export async function updatePrivacy(input: PrivacyInput) {
  return withUser(async (userId) => {
    if (!VISIBILITIES.includes(input.profileVisibility))
      fail("Escolha quem pode ver seu perfil.");
    const { photoVisibility } = input;
    if (photoVisibility && !VISIBILITIES.includes(photoVisibility))
      fail("Escolha quem pode ver sua foto.");
    const data: Partial<PrivacyInput> = {
      profileVisibility: input.profileVisibility,
      photoVisibility,
    };
    for (const flag of PRIVACY_FLAGS) data[flag] = input[flag] === true;
    const { handle } = await db.user.update({
      where: { id: userId },
      data,
      select: { handle: true },
    });
    expireReader(handle);
    revalidate();
  });
}

export async function updateEmailPreferences(input: {
  inactivityReminder: boolean;
  monthlyDigest: boolean;
}) {
  return withUser(async (userId) => {
    await db.user.update({
      where: { id: userId },
      data: {
        inactivityReminder: input.inactivityReminder === true,
        monthlyDigest: input.monthlyDigest === true,
      },
    });
    revalidate();
  });
}
