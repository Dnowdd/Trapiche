"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Play } from "lucide-react";
import type { Book } from "@/lib/types/book";

export type Scene =
  | { kind: "open"; title: string }
  | { kind: "books"; count: number; rereads: number; covers: Book[] }
  | { kind: "pages"; pages: number; hours: number; days: number }
  | { kind: "book"; line: string; book: Book; rating: number | null }
  | { kind: "month"; name: string; pages: number; covers: Book[] }
  | { kind: "author"; name: string; count: number }
  | { kind: "streak"; days: number }
  | { kind: "end"; label: string };

export interface RetroShare {
  image: { src: string; fileName: string; title: string };
  link: { path: string; title: string };
}

const Player = dynamic(() => import("./retro-player"), { ssr: false });

export default function RetroStory({
  scenes,
  share,
}: {
  scenes: Scene[];
  share: RetroShare;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-12 pl-5 pr-6 inline-flex items-center gap-2.5 rounded-full bg-(--yellow) text-(--ink) text-[16px] font-bold cursor-pointer transition-transform duration-150 hover:scale-[1.03]"
      >
        <Play size={18} fill="currentColor" aria-hidden />
        Assistir
      </button>
      {open && (
        <Player scenes={scenes} share={share} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
