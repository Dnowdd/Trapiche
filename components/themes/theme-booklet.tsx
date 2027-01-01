import type { CSSProperties } from "react";
import Link from "next/link";
import {
  THEME_INK,
  themeHref,
  themePaper,
  type ThemePage,
} from "@/lib/theme-pages";
import { SCROLL_ROW } from "@/components/shared/book-row";
import { longestWord } from "@/lib/cover-title";
import { THEME_SCENES } from "@/lib/theme-scenes";
import { cn } from "@/lib/utils";

const SAGGING = "M0 1Q50 19 100 1";
const PULLED_DOWN = "M0 1Q62 2 100 11";

export function Rope({
  shape = SAGGING,
  className,
}: {
  shape?: string;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 14"
      preserveAspectRatio="none"
      className={cn("absolute inset-x-0 top-0 h-3.5 w-full", className)}
    >
      <path
        d={shape}
        fill="none"
        stroke="var(--board)"
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function LongRope() {
  return (
    <>
      <Rope
        shape={PULLED_DOWN}
        className="right-1/2 left-auto w-[100vw] max-w-[100rem]"
      />
      <Rope
        shape={PULLED_DOWN}
        className="left-1/2 w-[100vw] max-w-[100rem] -scale-x-100"
      />
    </>
  );
}

export function Booklet({
  theme,
  className,
}: {
  theme: ThemePage;
  className?: string;
}) {
  const paper = themePaper(theme.slug);
  return (
    <span
      className={cn(
        "relative block @container aspect-2/3 rounded-[3px] shadow-[0_1px_2px_rgba(40,36,8,0.14),0_12px_22px_-12px_rgba(40,36,8,0.5)]",
        className,
      )}
      style={
        {
          backgroundColor: paper,
          color: THEME_INK,
          "--title": `${Math.min(15.5, 104 / longestWord(theme.name)).toFixed(1)}cqw`,
        } as CSSProperties
      }
    >
      <span
        aria-hidden="true"
        className="absolute left-1/2 -top-2.5 z-1 h-6 w-2.5 -translate-x-1/2 rounded-[2px] bg-(--board) shadow-[0_1px_2px_rgba(40,36,8,0.35),inset_0_9px_0_-8px_rgba(40,36,8,0.55)]"
      />
      <span className="absolute inset-[4cqw] flex flex-col items-center rounded-[2px] border-[0.9cqw] border-current px-[4cqw] pt-[9cqw] pb-[4cqw]">
        <span className="flex min-h-0 flex-1 items-center text-center font-display text-(length:--title) leading-[1.02] font-extrabold tracking-[-0.03em] text-balance">
          {theme.name}
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 400 340"
          className="w-full shrink-0 overflow-hidden"
          dangerouslySetInnerHTML={{
            __html: THEME_SCENES[theme.slug](paper, "currentColor"),
          }}
        />
      </span>
    </span>
  );
}

export function HangingBooklet({
  theme,
  className,
}: {
  theme: ThemePage;
  className?: string;
}) {
  return (
    <li className={cn("relative px-2 pt-5 sm:px-3", className)}>
      <Rope />
      <Link
        prefetch={false}
        href={themeHref(theme.slug)}
        className="group block rounded-[3px]"
      >
        <Booklet
          theme={theme}
          className="origin-[50%_-6px] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-safe:group-hover:rotate-3 motion-safe:group-active:-rotate-2"
        />
      </Link>
    </li>
  );
}

export function ThemeLine({ themes }: { themes: ThemePage[] }) {
  return (
    <ul
      className={cn(
        SCROLL_ROW,
        "m-0 list-none gap-0 px-0 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-6",
      )}
    >
      {themes.map((theme) => (
        <HangingBooklet
          key={theme.slug}
          theme={theme}
          className="w-40 shrink-0 snap-start sm:w-48 lg:w-auto"
        />
      ))}
    </ul>
  );
}
