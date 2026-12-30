"use client";

import { Check, Plus } from "lucide-react";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { setHomePick } from "@/lib/actions/admin";
import type { PickKind } from "@/lib/home-picks";
import { cn } from "@/lib/utils";

export default function PickToggle({
  kind,
  id,
  title,
  picked,
}: {
  kind: PickKind;
  id: string;
  title: string;
  picked: boolean;
}) {
  const { pending, run } = useAction();
  const on = pending ? !picked : picked;
  const Icon = on ? Check : Plus;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? "Selecionado" : "Selecionar"}: “${title}”`}
      disabled={pending}
      onClick={() =>
        run(() => setHomePick(kind, id, !picked), undefined, toast)
      }
      className={cn(
        "h-9 shrink-0 self-start rounded-full border px-3.5 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-wait",
        on
          ? "border-(--ink-2) bg-(--ink-2) text-(--yellow)"
          : "border-[rgba(var(--ink-rgb),0.2)] text-(--ink-2) hover:bg-(--yellow-soft)",
      )}
    >
      <Icon size={14} aria-hidden />
      {on ? "Selecionado" : "Selecionar"}
    </button>
  );
}
