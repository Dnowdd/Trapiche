"use client";

import { useState } from "react";

interface Day {
  label: string;
  count: number;
}

function niceMax(max: number) {
  if (max <= 4) return max <= 2 ? 2 : 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= max)!;
}

export default function SignupsChart({ days }: { days: Day[] }) {
  const [shown, setShown] = useState<number | null>(null);
  const top = niceMax(Math.max(...days.map((d) => d.count)));
  const day = shown === null ? null : days[shown];

  return (
    <figure className="m-0 px-5 pb-4.5">
      <div
        aria-hidden
        className="relative h-40"
        onPointerLeave={() => setShown(null)}
      >
        {[top, top / 2, 0].map((n) => (
          <div
            key={n}
            className="absolute inset-x-0 flex items-center gap-2"
            style={{ bottom: `calc(${(n / top) * 100}% - 8px)` }}
          >
            <span className="w-6 text-right text-[12px] leading-4 text-(--ink-4) tabular-nums">
              {n}
            </span>
            <span className="h-px flex-1 bg-[rgba(var(--ink-rgb),0.1)]" />
          </div>
        ))}
        <div className="absolute inset-y-0 right-0 left-8 flex">
          {days.map((d, i) => (
            <div
              key={d.label}
              className="relative flex h-full flex-1 items-end justify-center px-px"
              onPointerEnter={() => setShown(i)}
              onPointerDown={() => setShown(i)}
            >
              <div
                className="w-full max-w-5 rounded-t-[4px] bg-(--data-mark) transition-opacity duration-100"
                style={{
                  height: `${(d.count / top) * 100}%`,
                  opacity: shown === null || shown === i ? 1 : 0.4,
                }}
              />
            </div>
          ))}
          {day && (
            <div
              className="pointer-events-none absolute z-10 w-max -translate-x-1/2 rounded-[10px] bg-(--ink) px-3 py-1.5 text-center text-(--cream)"
              style={{
                left: `clamp(56px, ${((shown! + 0.5) / days.length) * 100}%, calc(100% - 56px))`,
                bottom: `calc(${(day.count / top) * 100}% + 8px)`,
              }}
            >
              <div className="text-[14px] font-bold tabular-nums">
                {day.count} {day.count === 1 ? "cadastro" : "cadastros"}
              </div>
              <div className="text-[12px]">{day.label}</div>
            </div>
          )}
        </div>
      </div>
      <div
        aria-hidden
        className="mt-2 flex justify-between pl-8 text-[12px] text-(--ink-4)"
      >
        <span>{days[0].label}</span>
        <span>hoje</span>
      </div>
      <table className="sr-only">
        <caption>Cadastros por dia</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
