import type { ReactNode } from "react";
import { BoatShape } from "./boat";
import { cn } from "@/lib/utils";

export function ShelfGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "shelf-grid -mx-2.25 -mt-2 px-2.25 pt-2 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-x-3 sm:gap-x-4.5 gap-y-8 sm:gap-y-10",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function OnShelf({ children }: { children: ReactNode }) {
  return (
    <div className="shelf-board mb-5">
      <div>
        <div className="relative transition-transform duration-200 ease-out group-hover:-translate-y-1.5">
          {children}
        </div>
      </div>
    </div>
  );
}

export function EmptyShelf({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="py-10 px-6 text-center">
      <svg
        aria-hidden="true"
        viewBox="0 0 220 96"
        className="mx-auto mb-6 w-55 h-auto"
      >
        <g fill="var(--sea)">
          <rect x="34" y="26" width="13" height="58" rx="2" />
          <rect x="66" y="22" width="12" height="62" rx="2" />
        </g>
        <rect x="49" y="34" width="15" height="50" rx="2" fill="#f5dd5c" />
        <rect
          x="89"
          y="30"
          width="13"
          height="56"
          rx="2"
          fill="#b0472f"
          transform="rotate(-14 89 84)"
        />
        <svg
          x="130"
          y="33.2"
          width="54"
          height="50.8"
          viewBox="0 0 100 94"
          color="var(--ink)"
        >
          <BoatShape />
        </svg>
        <rect x="14" y="84" width="192" height="9" rx="2" fill="var(--board)" />
      </svg>
      {title && (
        <div className="font-display text-[20px] font-bold text-(--ink)">
          {title}
        </div>
      )}
      <div className="mt-1.5 mx-auto max-w-105 text-[16px] leading-normal text-(--ink-3) text-pretty">
        {children}
      </div>
    </div>
  );
}
