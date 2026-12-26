"use client";

import { useState } from "react";
import { Dices } from "lucide-react";
import PilePicker, { type PileItem } from "@/components/reading/pile-picker";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { loadPile } from "@/lib/actions/pile";

export default function PileDraw({
  size,
  preloaded,
  tags,
}: {
  size: number;
  preloaded: PileItem[] | null;
  tags: { id: string; name: string }[];
}) {
  const [pile, setPile] = useState(
    preloaded && { items: preloaded, loadedFor: size },
  );
  const { pending, run } = useAction();

  if (size === 0) return null;
  if (pile?.loadedFor === size)
    return <PilePicker items={pile.items} tags={tags} autoOpen />;
  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending}
      onClick={() =>
        run(
          loadPile,
          (items) => setPile({ items: items ?? [], loadedFor: size }),
          toast,
        )
      }
      className="inline-flex items-center gap-2 h-9 px-3.5 rounded-[10px] bg-(--ink-2) text-(--yellow) text-[12.5px] font-semibold cursor-pointer hover:bg-(--ink) disabled:cursor-wait disabled:opacity-70"
    >
      <Dices
        size={15}
        className={pending ? "motion-safe:animate-spin" : ""}
        aria-hidden
      />
      Não sei o que ler
    </button>
  );
}
