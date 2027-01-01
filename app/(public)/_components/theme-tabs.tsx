"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { BookRow, BookTile, SCROLL_ROW } from "@/components/shared/book-row";
import SeeAll from "@/components/shared/see-all";
import type { Book } from "@/lib/types/book";
import { cn } from "@/lib/utils";

export default function ThemeTabs({
  shelves,
  taken,
}: {
  shelves: { heading: string; books: Book[] }[];
  taken: string[];
}) {
  const [active, setActive] = useState(0);
  const [moved, setMoved] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const show = (i: number) => {
    setMoved(true);
    setActive(i);
    tabs.current[i]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const next = {
      ArrowRight: (active + 1) % shelves.length,
      ArrowLeft: (active - 1 + shelves.length) % shelves.length,
      Home: 0,
      End: shelves.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    show(next);
    tabs.current[next]?.focus();
  };

  return (
    <section
      aria-labelledby="temas"
      className="px-4 sm:px-8 lg:px-20"
      data-screen-label="Por tema"
    >
      <div className="flex items-baseline justify-between gap-4 pb-4">
        <h2
          id="temas"
          className="m-0 text-[24px] font-bold text-(--ink-2) tracking-[-0.01em]"
        >
          Escolha pelo tema
        </h2>
        <SeeAll href="/temas">Ver todos</SeeAll>
      </div>
      <div
        role="tablist"
        aria-labelledby="temas"
        onKeyDown={onKeyDown}
        className={cn(SCROLL_ROW, "snap-none gap-2 mb-3")}
      >
        {shelves.map(({ heading }, i) => {
          const on = i === active;
          return (
            <button
              key={heading}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tema-${i}`}
              aria-selected={on}
              aria-controls="tema-livros"
              tabIndex={on ? 0 : -1}
              onClick={() => show(i)}
              className={cn(
                "h-10 shrink-0 rounded-full px-4 text-[14px] font-semibold cursor-pointer transition-colors duration-150",
                on
                  ? "bg-(--ink-2) text-(--yellow)"
                  : "border border-[rgba(var(--ink-rgb),0.18)] text-(--ink-2) hover:bg-(--yellow-soft)",
              )}
            >
              {heading}
            </button>
          );
        })}
      </div>
      <div
        key={active}
        role="tabpanel"
        id="tema-livros"
        aria-labelledby={`tema-${active}`}
      >
        <BookRow>
          {shelves[active].books.map((book, i) => (
            <BookTile
              key={book.id}
              book={book}
              morph={taken.includes(book.id) ? undefined : book.id}
              note={book.author}
              className={cn(
                moved &&
                  "animate-[deal_0.45s_cubic-bezier(0.22,1,0.36,1)_backwards]",
              )}
              delay={moved ? i * 35 : undefined}
            />
          ))}
        </BookRow>
      </div>
    </section>
  );
}
