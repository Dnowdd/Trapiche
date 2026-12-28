"use client";

import { useState } from "react";
import { toast } from "@/components/shared/toast";
import { cn } from "@/lib/utils";

export default function CopyButton({
  value,
  label = "Copiar",
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          toast("Não deu pra copiar. Selecione o texto e copie à mão.");
          return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
      className={cn(
        "h-8 px-3 rounded-full border border-[rgba(var(--ink-rgb),0.2)] text-[13px] font-semibold text-(--ink-2) cursor-pointer hover:bg-(--yellow-soft) shrink-0",
        className,
      )}
    >
      {copied ? "Copiado!" : label}
    </button>
  );
}
