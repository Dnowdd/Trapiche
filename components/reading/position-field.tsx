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
  const [page, setPage] = useState(startPage);
  const [percent, setPercent] = useState(startPercent);
  const [chosen, setChosen] = useState<Record<string, Unit>>({});
  const key = keyOf(bookId, format);
  const usual: Unit = format === "EBOOK" ? "percent" : "page";
  const unit = total ? (chosen[key] ?? savedUnit(key) ?? usual) : usual;

  const asPage = () =>
    percent === "" || !total
      ? ""
      : String(pageFromFraction(Number(percent) / 100, total));
  const asPercent = () =>
    page === "" || !total ? "" : String(percentOfPage(Number(page), total));

  return {
    unit,
    total,
    page: unit === "page" ? page : asPage(),
    percent: unit === "percent" ? percent : asPercent(),
    set: unit === "page" ? setPage : setPercent,
    swap: () => {
      const next: Unit = unit === "page" ? "percent" : "page";
      if (next === "percent") setPercent(asPercent());
      else setPage(asPage());
      setChosen((c) => ({ ...c, [key]: next }));
      saveUnit(key, next);
    },
    clear: () => {
      setPage("");
      setPercent("");
    },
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
  const { unit, total, page, percent } = position;
  const inPages = unit === "page";
  const hint = inPages
    ? [total && `de ${total}`, note].filter(Boolean).join(", ")
    : percent && page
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
        value={inPages ? page : percent}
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
