"use client";

import { useState } from "react";
import Image, { type ImageProps } from "next/image";
import { cn } from "@/lib/utils";
import Boat from "./boat";

const FADE_MS = 500;

function Loading({ scene }: { scene: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-image-loading
      className="@container absolute inset-0 overflow-hidden rounded-[inherit] bg-(--cream-deep) [content-visibility:auto] after:content-[''] after:absolute after:inset-0 after:-translate-x-full after:animate-[shimmer_1.6s_ease-in-out_infinite] after:bg-[linear-gradient(100deg,transparent_20%,color-mix(in_srgb,var(--shine)_50%,transparent)_50%,transparent_80%)]"
    >
      {scene && (
        <span className="absolute inset-0 text-(--ink)/35 @max-[63px]:hidden">
          <span className="absolute left-1/2 bottom-[31%] w-[42%] -translate-x-1/2">
            <Boat className="w-full" />
          </span>
          <span className="absolute inset-x-0 bottom-0 h-[36%] overflow-hidden">
            <span className="ripple absolute left-0 -right-60 top-0 h-10 bg-(--sea)/30" />
            <span className="absolute inset-x-0 top-10 bottom-0 bg-(--sea)/30" />
          </span>
        </span>
      )}
    </span>
  );
}

export default function SoftImage({
  scene = false,
  className,
  onLoad,
  ...props
}: Omit<ImageProps, "ref"> & { scene?: boolean }) {
  const [loaded, setLoaded] = useState<ImageProps["src"] | null>(null);
  const [settled, setSettled] = useState<ImageProps["src"] | null>(null);
  const waits = props.loading !== "eager" && loaded !== props.src;

  return (
    <>
      {settled !== props.src && <Loading scene={scene} />}
      <Image
        {...props}
        alt={props.alt}
        ref={(img) => {
          if (!img?.complete || !img.naturalWidth) return;
          setLoaded(props.src);
          setSettled(props.src);
        }}
        className={cn(
          "transition-opacity ease-out",
          waits && "opacity-0",
          className,
        )}
        style={{ transitionDuration: `${FADE_MS}ms`, ...props.style }}
        onLoad={(e) => {
          setLoaded(props.src);
          setTimeout(() => setSettled(props.src), FADE_MS);
          onLoad?.(e);
        }}
      />
    </>
  );
}
