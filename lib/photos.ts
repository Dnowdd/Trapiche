import { createHmac, timingSafeEqual } from "node:crypto";
import type { ProfileVisibility } from "./generated/prisma/client";

export const photoSelect = {
  id: true,
  image: true,
  photoVisibility: true,
} as const;

interface PhotoOwner {
  id: string;
  image: string | null;
  photoVisibility: ProfileVisibility;
}

/** Stands for a signed-in reader where the page is cached for all of them. */
export const ANY_MEMBER = "any-member";

const UPLOADED = "/api/avatars/";

export function mayViewPhoto(
  owner: Pick<PhotoOwner, "id" | "photoVisibility">,
  viewerId: string | null,
) {
  if (owner.photoVisibility === "PUBLIC" || owner.id === viewerId) return true;
  return owner.photoVisibility === "MEMBERS" && Boolean(viewerId);
}

function sign(image: string, visibility: ProfileVisibility) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret)
    throw new Error("BETTER_AUTH_SECRET is required for photo links");
  return createHmac("sha256", secret)
    .update(`photo:${visibility}:${image}`)
    .digest("base64url");
}

export const uploadedPhoto = (userId: string, updatedAt: Date) =>
  `${UPLOADED}${userId}?v=${updatedAt.getTime()}`;

export function photoOf(owner: PhotoOwner, viewerId: string | null) {
  const { image, photoVisibility } = owner;
  if (!image || !mayViewPhoto(owner, viewerId)) return null;
  return photoVisibility === "PUBLIC" || !image.startsWith(UPLOADED)
    ? image
    : `${image}&s=${sign(image, photoVisibility)}`;
}

export function isSignedPhoto(
  image: string,
  visibility: ProfileVisibility,
  signature: string,
) {
  const expected = Buffer.from(sign(image, visibility));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
