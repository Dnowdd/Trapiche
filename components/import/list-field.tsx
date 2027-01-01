"use client";

import { useId } from "react";
import { control, TextArea } from "@/components/shared/form";
import type { ImportShelf } from "@/lib/import/csv";
import { cn } from "@/lib/utils";

const EXAMPLE = `Dom Casmurro - Machado de Assis
Torto Arado, Itamar Vieira Junior ★★★★★

Quero ler:
O Avesso da Pele - Jeferson Tenório`;

const SHELVES: [ImportShelf, string][] = [
  ["READ", "Lidos"],
  ["WANT", "Quero ler"],
  ["READING", "Lendo"],
  ["ABANDONED", "Abandonados"],
];

export default function ListField({
  text,
  shelf,
  onText,
  onShelf,
  className,
}: {
  text: string;
  shelf: ImportShelf;
  onText: (text: string) => void;
  onShelf: (shelf: ImportShelf) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="mb-2 block text-[14px] font-semibold text-(--ink-2)"
      >
        Um livro por linha, com o autor se você tiver
      </label>
      <TextArea
        id={id}
        value={text}
        placeholder={EXAMPLE}
        spellCheck={false}
        maxLength={400_000}
        className="block min-h-44 text-[16px] sm:text-[15px]"
        onChange={(e) => onText(e.target.value)}
      />
      <label className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-(--ink-3)">
        Colocar na estante
        <select
          value={shelf}
          onChange={(e) => onShelf(e.target.value as ImportShelf)}
          className={cn(control, "h-10 w-auto pr-8 cursor-pointer")}
        >
          {SHELVES.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
