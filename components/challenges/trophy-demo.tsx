"use client";

import { useEffect, useState } from "react";
import {
  countBooks,
  LEVELS,
  TEMPLATES,
  TIER_LABEL,
  TIERS,
} from "@/lib/challenges";
import { cn } from "@/lib/utils";
import Trophy from "./trophy";

const SAMPLE = TEMPLATES.find((t) => t.id === "calhamacos")!;
const SPINES = ["#b5452b", "#b98b45", "#fff8d5", "#d86f45", "#8fd0d3"];
const HEIGHTS = [52, 60, 46, 56, 64, 50];
const INTRO = [900, 1600];

export default function TrophyDemo() {
  const [level, setLevel] = useState(1);
  const [read, setRead] = useState(0);
  const [touched, setTouched] = useState(false);
  const { target } = SAMPLE.levels[level];
  const done = read >= target;

  useEffect(() => {
    if (touched) return;
    const timers = INTRO.map((ms, i) => setTimeout(() => setRead(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [touched]);

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-5 sm:gap-x-8">
      <div
        key={`${level}-${done}`}
        className={done ? "animate-[award_0.45s_ease-out]" : undefined}
      >
        <Trophy
          id={SAMPLE.trophy}
          tier={TIERS[level]}
          percent={(Math.min(read, target) / target) * 100}
          className="w-32 sm:w-44"
        />
      </div>
      <div className="min-w-0">
        <h2 className="m-0 text-[22px] font-bold leading-tight sm:text-[26px]">
          {SAMPLE.title}
        </h2>
        <p
          aria-live={touched ? "polite" : "off"}
          className="m-0 mt-1 text-[15px] leading-normal text-(--cream-deep)"
        >
          {done
            ? `Troféu de ${TIER_LABEL[TIERS[level]]} conquistado!`
            : `${read} de ${countBooks(target)}`}
        </p>
        <div
          aria-hidden="true"
          className="mt-4 flex h-16 items-end gap-1 border-b-4 border-[#b98b45]"
        >
          {Array.from({ length: target }, (_, i) => (
            <span
              key={i}
              className={cn(
                "max-w-11 min-w-0 flex-1 rounded-t-[3px] transition-[background-color,border-color,transform] duration-300 ease-out",
                i < read
                  ? "border-2 border-transparent"
                  : "translate-y-1 border-2 border-b-0 border-dashed border-white/35",
              )}
              style={{
                height: HEIGHTS[i % HEIGHTS.length],
                backgroundColor:
                  i < read ? SPINES[i % SPINES.length] : "transparent",
              }}
            />
          ))}
        </div>
      </div>
      <fieldset className="col-span-2 m-0 min-w-0 border-0 p-0">
        <legend className="sr-only">Dificuldade</legend>
        <div className="grid grid-cols-3 gap-2">
          {LEVELS.map((name, i) => (
            <label key={name} className="flex cursor-pointer">
              <input
                type="radio"
                name="demo-level"
                className="peer sr-only"
                checked={level === i}
                onChange={() => {
                  setTouched(true);
                  setLevel(i);
                  setRead(0);
                }}
              />
              <span className="flex w-full flex-col rounded-[14px] border-[1.5px] border-white/25 px-3 py-2.5 text-[13px] text-(--cream-deep) transition-colors peer-checked:border-(--yellow) peer-checked:bg-white/10 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--yellow) hover:bg-white/8">
                {name}
                <span className="font-display text-[16px] font-bold text-(--cream)">
                  {countBooks(SAMPLE.levels[i].target)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        onClick={() => {
          setTouched(true);
          setRead(done ? 0 : read + 1);
        }}
        className="col-span-2 h-12 cursor-pointer rounded-full border-[1.5px] border-(--cream) px-6 text-[16px] font-semibold text-(--cream) transition-colors hover:bg-white/10"
      >
        {done ? "Recomeçar" : "Terminei um livro"}
      </button>
    </div>
  );
}
