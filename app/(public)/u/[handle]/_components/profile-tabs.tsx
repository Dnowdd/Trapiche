"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProfileData, Tab } from "@/lib/queries/profile";
import { cn } from "@/lib/utils";

const LABELS: Record<Tab, string> = {
  inicio: "Início",
  estante: "Estante",
  diario: "Diário",
  avaliacoes: "Avaliações",
  citacoes: "Citações",
  listas: "Listas",
  curtidas: "Curtidas",
};

const edge =
  "pointer-events-none absolute inset-y-0 w-12 flex items-center text-(--ink-3) transition-opacity duration-200 from-(--cream) from-40% to-transparent";

export default function ProfileTabs({
  handle,
  active,
  counts,
  tabs,
  suffix = "",
}: {
  handle: string;
  active: Tab;
  counts: NonNullable<ProfileData["counts"]>;
  tabs: Tab[];
  suffix?: string;
}) {
  const strip = useRef<HTMLUListElement>(null);
  const [line, setLine] = useState<{ left: number; width: number } | null>(
    null,
  );
  const [more, setMore] = useState({ before: false, after: false });

  const measure = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    const current = el.querySelector<HTMLElement>('[aria-current="page"]');
    if (current) {
      const { offsetLeft: left, offsetWidth: width } = current;
      setLine((prev) =>
        prev?.left === left && prev.width === width ? prev : { left, width },
      );
    }
    const before = el.scrollLeft > 4;
    const after = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((prev) =>
      prev.before === before && prev.after === after ? prev : { before, after },
    );
  }, []);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure, active]);

  useEffect(() => {
    const el = strip.current;
    const current = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !current) return;
    el.scrollLeft =
      current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2;
  }, [active]);

  return (
    <nav
      id="secoes"
      aria-label="Seções do perfil"
      className="scroll-mt-4 px-4 sm:px-8 lg:px-15 border-b border-[rgba(var(--ink-rgb),0.12)]"
    >
      <div className="relative -mx-4 sm:mx-0">
        <ul
          ref={strip}
          onScroll={measure}
          className="relative m-0 list-none flex gap-6 sm:gap-8 overflow-x-auto px-4 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((t) => (
            <li key={t} className="shrink-0">
              <Link
                href={`/u/${handle}?tab=${t}${suffix}`}
                scroll={false}
                aria-current={active === t ? "page" : undefined}
                className="group pt-4 pb-3.5 text-[16px] text-(--ink-3) flex items-baseline gap-1.5 whitespace-nowrap transition-colors duration-150 hover:text-(--ink-2) focus-visible:-outline-offset-2 aria-[current=page]:text-(--ink) aria-[current=page]:font-semibold"
              >
                {LABELS[t]}
                {counts[t] != null && (
                  <span className="tabular-nums text-[13px] font-normal text-(--ink-4)">
                    {counts[t]}
                  </span>
                )}
              </Link>
            </li>
          ))}
          {line && (
            <li
              aria-hidden
              role="presentation"
              className="absolute bottom-0 left-0 h-0.75 rounded-full bg-(--ink-2) transition-[transform,width] duration-300 ease-out"
              style={{
                width: line.width,
                transform: `translateX(${line.left}px)`,
              }}
            />
          )}
        </ul>
        <span
          aria-hidden
          className={cn(
            edge,
            "left-0 pl-1.5 bg-linear-to-r",
            !more.before && "opacity-0",
          )}
        >
          <ChevronLeft size={15} />
        </span>
        <span
          aria-hidden
          className={cn(
            edge,
            "right-0 pr-1.5 justify-end bg-linear-to-l",
            !more.after && "opacity-0",
          )}
        >
          <ChevronRight size={15} />
        </span>
      </div>
    </nav>
  );
}
