"use client";

import { X } from "lucide-react";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { dismissSearchMiss } from "@/lib/actions/admin";

export default function DismissMiss({
  term,
  label,
}: {
  term: string;
  label: string;
}) {
  const { pending, run } = useAction();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Tirar “${label}” da lista`}
      title="Tirar da lista"
      onClick={() =>
        run(
          () => dismissSearchMiss(term),
          () => toast("Busca tirada da lista."),
          toast,
        )
      }
      className="size-8 shrink-0 rounded-lg flex items-center justify-center text-(--ink-4) cursor-pointer hover:text-(--ink-2) hover:bg-(--yellow-soft) disabled:opacity-50 disabled:cursor-wait"
    >
      <X size={15} aria-hidden />
    </button>
  );
}
