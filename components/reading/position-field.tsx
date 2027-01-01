"use client";

import { useId, useState } from "react";
import { TextInput } from "@/components/shared/form";
import {
  pageFromFraction,
  percentOfPage,
  type ReadingFormat,
} from "@/lib/progress";

type Unit = "page" | "percent";

const keyOf = (bookId: string, format: ReadingFormat) =>
  `trapiche-unit:${format}:${bookId}`;

function savedUnit(key: string): Unit | null {
  try {
    const unit = localStorage.getItem(key);
    return unit === "page" || unit === "percent" ? unit : null;
  } catch {
    return null;
  }
}

function saveUnit(key: string, unit: Unit) {
  try {
    localStorage.setItem(key, unit);
  } catch {}
}

export function usePosition({
  bookId,
  format,
  total,
  page: startPage = "",
  percent: startPercent = "",
}: {
  bookId: string;
  format: ReadingFormat;
  total: number | undefined;
  page?: string;
  percent?: string;
}) {
  const [typed, setTyped] = useState<{ unit: Unit; value: string } | null>(
    null,
  );
  const [chosen, setChosen] = useState<Record<string, Unit>>({});
  const key = keyOf(bookId, format);
  const usual: Unit = format === "EBOOK" ? "percent" : "page";
  const unit = total ? (chosen[key] ?? savedUnit(key) ?? usual) : usual;
  const other: Unit = unit === "page" ? "percent" : "page";

  const start = { page: startPage, percent: startPercent };
  const known = typed ?? {
    unit: start[unit] === "" ? other : unit,
    value: start[unit] || start[other],
  };
  const convert = (to: Unit) => {
    if (known.unit === to) return known.value;
    if (known.value === "" || !total) return "";
    const value = Number(known.value);
    return String(
      to === "page"
        ? pageFromFraction(value / 100, total)
        : Math.min(100, (value / total) * 100),
    );
  };
  const page = convert("page");
  const percent = convert("percent");
  const rounded =
    known.unit === "percent" || percent === ""
      ? percent
      : String(percentOfPage(Number(page), total!));

  return {
    unit,
    total,
    page,
    percent,
    shown: unit === "page" ? page : rounded,
    set: (value: string) => setTyped({ unit, value }),
    swap: () => {
      setChosen((c) => ({ ...c, [key]: other }));
      saveUnit(key, other);
    },
    clear: () => setTyped(null),
  };
}

export default function PositionField({
  position,
  labels,
  placeholder = "Ex.: 120",
  note = "",
  required = true,
}: {
  position: ReturnType<typeof usePosition>;
  labels: Record<Unit, string>;
  placeholder?: string;
  note?: string;
  required?: boolean;
}) {
  const id = useId();
  const { unit, total, page, shown } = position;
  const inPages = unit === "page";
  const hint = inPages
    ? [total && `de ${total}`, note].filter(Boolean).join(", ")
    : page
      ? [`pág. ${page} de ${total}`, note].filter(Boolean).join(", ")
      : "O número que o leitor de e-book mostra.";

  return (
    <div className="mb-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-2 mb-1">
        <label htmlFor={id} className="text-[12px] text-(--ink-3)">
          {labels[unit]}
        </label>
        {total ? (
          <button
            type="button"
            aria-label={inPages ? "Informar em %" : "Informar em págs."}
            onClick={position.swap}
            className="text-[12px] text-(--ink-3) underline decoration-dotted underline-offset-2 cursor-pointer hover:text-(--ink)"
          >
            {inPages ? "em %" : "em págs."}
          </button>
        ) : null}
      </div>
      <TextInput
        key={unit}
        id={id}
        type="number"
        inputMode={inPages ? "numeric" : "decimal"}
        min={0}
        max={inPages ? total : 100}
        step={inPages ? 1 : 0.1}
        required={required}
        value={shown}
        placeholder={inPages ? placeholder : "45"}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => position.set(e.target.value)}
      />
      {hint && (
        <span
          id={`${id}-hint`}
          className="block mt-1.5 text-[12px] text-(--ink-4) leading-normal tabular-nums"
        >
          {hint}
        </span>
      )}
    </div>
  );
}
