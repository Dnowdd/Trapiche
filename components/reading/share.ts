import { toast } from "@/components/shared/toast";

export async function shareLink(path: string, title: string) {
  const url = new URL(path, window.location.origin).toString();
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copiado.");
  } catch {
    toast(url);
  }
}

const imageFile = (image: Blob, fileName: string) =>
  new File([image], fileName, { type: "image/png" });

export function canShareImages() {
  return Boolean(
    navigator.canShare?.({ files: [imageFile(new Blob(), "imagem.png")] }),
  );
}

export function downloadImage(image: Blob, fileName: string) {
  const url = URL.createObjectURL(image);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  toast("Imagem baixada. É só postar nos stories.");
}

export async function shareImage(image: Blob, fileName: string, title: string) {
  const files = [imageFile(image, fileName)];
  if (!navigator.canShare?.({ files })) return downloadImage(image, fileName);
  await navigator.share({ files, title }).catch((err) => {
    if (!(err instanceof DOMException && err.name === "AbortError")) throw err;
  });
}
