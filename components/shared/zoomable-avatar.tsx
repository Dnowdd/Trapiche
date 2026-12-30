"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import Avatar from "./avatar";
import { backdropCls } from "./modal";
import SoftImage from "./soft-image";

const largest = (image: string) => image.replace(/=s\d+-c$/, "=s800-c");

export default function ZoomableAvatar({
  name,
  image,
  size,
  className,
}: {
  name: string;
  image: string | null;
  size: number;
  className?: string;
}) {
  const avatar = (
    <Avatar name={name} image={image} size={size} className={className} />
  );
  if (!image) return avatar;

  return (
    <Dialog.Root>
      <Dialog.Trigger
        aria-label={`Ver foto de ${name} em tela cheia`}
        className="block shrink-0 rounded-full cursor-zoom-in"
      >
        {avatar}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop
          forceRender
          className={cn(backdropCls, "bg-black/85")}
        />
        <Dialog.Popup className="group fixed inset-0 z-50 m-auto size-[min(100vw-32px,100dvh-144px,800px)] outline-none transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0">
          <Dialog.Title className="sr-only">Foto de {name}</Dialog.Title>
          <div className="relative size-full overflow-hidden rounded-[22px] transition-transform duration-150 group-data-starting-style:scale-95 group-data-ending-style:scale-95">
            <SoftImage
              src={largest(image)}
              alt={name}
              fill
              unoptimized
              loading="eager"
              sizes="800px"
              className="object-cover"
            />
          </div>
          <Dialog.Close
            aria-label="Fechar"
            className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] right-4 size-11 rounded-full flex items-center justify-center bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={20} aria-hidden />
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
