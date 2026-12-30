import { db } from "@/lib/db";
import { isSignedPhoto, mayViewPhoto, uploadedPhoto } from "@/lib/photos";
import { isAdmin } from "@/lib/queries/reports";
import { getViewerId } from "@/lib/session";

async function sessionMayView(owner: Parameters<typeof mayViewPhoto>[0]) {
  const viewerId = await getViewerId();
  if (!viewerId) return false;
  return mayViewPhoto(owner, viewerId) || (await isAdmin(viewerId));
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const avatar = await db.userAvatar.findUnique({
    where: { userId: id },
    include: { user: { select: { photoVisibility: true } } },
  });
  if (!avatar) return new Response(null, { status: 404 });
  const { photoVisibility } = avatar.user;
  const open = photoVisibility === "PUBLIC";
  const signature = new URL(request.url).searchParams.get("s") ?? "";
  if (
    !open &&
    !isSignedPhoto(
      uploadedPhoto(id, avatar.updatedAt),
      photoVisibility,
      signature,
    ) &&
    !(await sessionMayView({ id, photoVisibility }))
  )
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  return new Response(new Uint8Array(avatar.data), {
    headers: {
      "Content-Type": avatar.mimeType,
      "Cache-Control": open
        ? "public, max-age=31536000, immutable"
        : "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
