"use client";

import { useEffect, useState } from "react";
import CoverMorph from "./cover-morph";
import CoverSea from "./cover-sea";
import { Skeleton } from "./skeleton";

interface Clicked {
  id: string;
  src: string;
  at: number;
}

const FRESH_MS = 4000;
let clicked: Clicked | null = null;

function remember(e: MouseEvent) {
  clicked = null;
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = (e.target as Element).closest?.<HTMLAnchorElement>(
    'a[href^="/book/"]',
  );
  const img = link?.querySelector("img");
  if (!link || !img?.currentSrc) return;
  clicked = {
    id: decodeURIComponent(link.pathname.split("/")[2]),
    src: img.currentSrc,
    at: Date.now(),
  };
}

export function CoverMemory() {
  useEffect(() => {
    document.addEventListener("click", remember, true);
    return () => document.removeEventListener("click", remember, true);
  }, []);
  return null;
}

function useClicked() {
  const [cover] = useState(() =>
    clicked && Date.now() - clicked.at < FRESH_MS ? clicked : null,
  );
  return cover;
}

export function LoadingSea() {
  return <CoverSea covers={[{ src: useClicked()?.src }]} />;
}

export function LoadingCover({ className }: { className: string }) {
  const cover = useClicked();
  if (!cover) return <Skeleton className={className} />;
  return (
    <CoverMorph id={cover.id}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Reuses the image the browser already loaded, at the exact same URL. */}
      <img src={cover.src} alt="" className={`${className} object-cover`} />
    </CoverMorph>
  );
}
