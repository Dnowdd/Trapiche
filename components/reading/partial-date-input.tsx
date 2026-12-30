"use client";

import { useId, useState } from "react";
import { TextInput } from "@/components/shared/form";
import { MIN_READING_YEAR } from "@/lib/dates";
import { cn } from "@/lib/utils";

const MAX_YEAR = 2099;

type Kind = "Y" | "MY" | "DMY";

const MASKS: Record<Kind, string> = {
  Y: "aaaa",
  MY: "mm/aaaa",
  DMY: "dd/mm/aaaa",
};

function prefixOk(typed: string, length: number, min: number, max: number) {
  return (
    typed.length <= length &&
    Number(typed.padEnd(length, "9")) >= min &&
    Number(typed.padEnd(length, "0")) <= max
  );
}

const dayOk = (d: string) => prefixOk(d, 2, 1, 31);
const monthOk = (m: string) => prefixOk(m, 2, 1, 12);
const yearOk = (y: string) => prefixOk(y, 4, MIN_READING_YEAR, MAX_YEAR);

const FITS: Record<Kind, (digits: string) => boolean> = {
  Y: yearOk,
  MY: (n) => monthOk(n.slice(0, 2)) && yearOk(n.slice(2)),
  DMY: (n) =>
    dayOk(n.slice(0, 2)) && monthOk(n.slice(2, 4)) && yearOk(n.slice(4)),
};

const fits = (digits: string) =>
  Object.values(FITS).some((accepts) => accepts(digits));

function kindOf(digits: string): Kind {
  if (digits.length < 3) return "DMY";
  return (["Y", "DMY", "MY"] as const).find((k) => FITS[k](digits)) ?? "DMY";
}

function whyNot(digits: string) {
  if (!dayOk(digits.slice(0, 2))) return "O dia vai de 1 a 31.";
  if (!monthOk(digits.slice(2, 4))) return "O mês vai de 1 a 12.";
  return `O ano começa em ${MIN_READING_YEAR}.`;
}

export function typeDate(typed: string, digits: string) {
  const erasing = typed.length < maskDigits(digits).length;
  const next = typed
    .replace(/(?<!\d)(\d)(?=\/)/g, "0$1")
    .replace(/\D/g, "")
    .slice(0, 8);
  if (erasing || fits(next)) return { digits: next, refused: "" };
  const padded = `${next.slice(0, -1)}0${next.slice(-1)}`;
  if ((next.length === 1 || next.length === 3) && fits(padded))
    return { digits: padded, refused: "" };
  if (!fits(digits)) return { digits: next, refused: "" };
  return { digits, refused: whyNot(next) };
}

function format(digits: string, kind: Kind) {
  if (kind === "Y") return digits;
  if (kind === "MY")
    return digits.length > 2
      ? `${digits.slice(0, 2)}/${digits.slice(2)}`
      : digits;
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)]
    .filter(Boolean)
    .join("/");
}

function validDay(y: number, m: number, d: number) {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function valueFromDigits(digits: string): string | null {
  if (!digits) return "";
  const kind = kindOf(digits);
  if (kind === "Y" && digits.length === 4) return digits;
  if (kind === "MY" && digits.length === 6)
    return `${digits.slice(2)}-${digits.slice(0, 2)}`;
  if (kind === "DMY" && digits.length === 8) {
    const d = +digits.slice(0, 2);
    const m = +digits.slice(2, 4);
    const y = +digits.slice(4);
    if (y < MIN_READING_YEAR || y > MAX_YEAR || !validDay(y, m, d)) return null;
    return `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
  }
  return null;
}

export function digitsFromValue(value: string) {
  const [y, m, d] = value.split("-");
  return `${d ?? ""}${m ?? ""}${y ?? ""}`;
}

export function maskDigits(digits: string) {
  return format(digits, kindOf(digits));
}

export default function PartialDateInput({
  label,
  value,
  onChange,
  today,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  today: string;
}) {
  const id = useId();
  const [digits, setDigits] = useState(value ? digitsFromValue(value) : "");
  const [blurred, setBlurred] = useState(false);
  const [refused, setRefused] = useState("");

  const kind = kindOf(digits);
  const text = format(digits, kind);
  const ghost = digits ? MASKS[kind].slice(text.length) : "";

  const future = value ? value > today.slice(0, value.length) : false;
  const complete =
    (kind === "DMY" && digits.length === 8) ||
    (kind === "MY" && digits.length === 6);
  const invalid = value === null && (blurred || complete);

  const set = (next: string) => {
    setRefused("");
    setDigits(next);
    onChange(valueFromDigits(next));
  };

  const hint = invalid
    ? "Data incompleta ou inválida. Ex.: 2021, 03/2021 ou 12/03/2021."
    : future
      ? "Essa data está no futuro."
      : refused;

  return (
    <div className="mb-4 min-w-0">
      <div className="flex items-center justify-between mb-1">
        <label
          htmlFor={id}
          className="tabular-nums text-[12px] text-(--ink-3) "
        >
          {label}
        </label>
        <button
          type="button"
          className="text-[12px] text-(--ink-3) hover:text-(--ink) cursor-pointer"
          onClick={() => set(digitsFromValue(today))}
        >
          Hoje
        </button>
      </div>
      <div className="relative">
        <TextInput
          id={id}
          placeholder="dd/mm/aaaa"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          aria-invalid={invalid || future}
          aria-describedby={`${id}-hint`}
          className={cn(
            "tabular-nums",
            (invalid || future) &&
              "border-[rgba(154,74,42,0.5)] focus:border-[rgba(154,74,42,0.7)]",
          )}
          onChange={(e) => {
            setBlurred(false);
            const next = typeDate(e.target.value, digits);
            if (next.refused) setRefused(next.refused);
            else set(next.digits);
          }}
          onBlur={() => {
            setBlurred(true);
            setRefused("");
          }}
        />
        {ghost && (
          <span
            aria-hidden
            className="absolute inset-y-0 left-[calc(0.875rem+1.5px)] flex items-center text-[14px] tabular-nums pointer-events-none whitespace-pre"
          >
            <span className="invisible">{text}</span>
            <span className="text-(--ink-5)">{ghost}</span>
          </span>
        )}
      </div>
      <div
        id={`${id}-hint`}
        aria-live="polite"
        className={cn(
          "mt-1.5 text-[12px] leading-normal",
          invalid || future ? "text-(--danger)" : "text-(--ink-4)",
        )}
      >
        {hint}
      </div>
    </div>
  );
}
