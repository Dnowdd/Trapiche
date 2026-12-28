"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Pause, Play } from "lucide-react";
import BookCover from "@/components/shared/book-cover";
import Voyage from "@/components/shared/voyage";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import type { Book } from "@/lib/types/book";
import { cn } from "@/lib/utils";
import ShowcaseChat, { CHAT_MS } from "./showcase-chat";

const LIFT =
  "0 40px 60px -28px rgba(0,0,0,0.75),0 12px 26px -12px rgba(0,0,0,0.5)";

const SCENE_MS = 7000;

function Count({ to, ms = 1400 }: { to: number; ms?: number }) {
  const [n, setN] = useState(() => (prefersReducedMotion() ? to : 0));
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      setN(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [to, ms]);
  return n.toLocaleString("pt-BR");
}

function Cover({ book, className }: { book: Book; className: string }) {
  return (
    <div className={cn("shrink-0", className)}>
      <BookCover
        book={book}
        sizes="250px"
        style={{ width: "100%", aspectRatio: "2/3", boxShadow: LIFT }}
      />
    </div>
  );
}

function Shelf({ books }: { books: Book[] }) {
  const columns = [0, 1, 2, 3].map((c) => books.filter((_, i) => i % 4 === c));
  return (
    <div className="absolute inset-0 overflow-hidden [mask-image:linear-gradient(transparent,#000_8%,#000_92%,transparent)] lg:[mask-image:linear-gradient(to_right,transparent,rgba(0,0,0,0.06)_8%,rgba(0,0,0,0.3)_18%,rgba(0,0,0,0.75)_30%,#000_42%)]">
      <div className="absolute -inset-y-24 -left-6 -right-28 flex gap-4 sm:gap-5 rotate-[7deg]">
        {columns.map((column, c) => (
          <div
            key={c}
            className="flex-1 h-max animate-[wall_70s_linear_infinite]"
            style={{
              animationDirection: c % 2 ? "reverse" : "normal",
              animationDuration: `${64 + c * 9}s`,
            }}
          >
            {[0, 1].map((copy) => (
              <div key={copy}>
                {column.map((b) => (
                  <div key={b.id} className="pb-4 sm:pb-5">
                    <BookCover
                      book={b}
                      sizes="190px"
                      style={{
                        width: "100%",
                        aspectRatio: "2/3",
                        borderRadius: 5,
                      }}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const SESSIONS = [
  ["Hoje", "22 páginas", "31 min"],
  ["Ontem", "18 páginas", "26 min"],
  ["Sábado", "40 páginas", "58 min"],
];

function Diary({ book }: { book: Book }) {
  const pages = book.pages || 240;
  return (
    <div className="absolute inset-0 flex items-center justify-center px-5 sm:px-10">
      <Cover
        book={book}
        className="w-44 sm:w-62 -rotate-5 -mr-20 sm:-mr-10 max-sm:-translate-y-14"
      />
      <div className="relative z-1 shrink-0 w-58 sm:w-76 max-sm:translate-y-8 rounded-[20px] bg-[#fff8d5] p-5 sm:p-6 text-[#343600] shadow-[0_40px_60px_-28px_rgba(0,0,0,0.8)] [--ink:#343600] [--sea:#0f6476]">
        <div className="font-display text-[52px] sm:text-[64px] font-extrabold leading-none tracking-[-0.03em]">
          <Count to={62} />%
        </div>
        <div className="mt-1.5 mb-4 text-[14px] text-[#66623d]">
          página <Count to={Math.round(pages * 0.62)} /> de {pages}
        </div>
        <Voyage percent={62} label="Progresso da leitura" pier={false} />
        <div className="mt-4">
          {SESSIONS.map(([day, read, time], i) => (
            <div
              key={day}
              className="flex justify-between gap-2 whitespace-nowrap border-t border-[#343600]/12 py-2.5 text-[14px] animate-[rise_0.5s_ease-out_both]"
              style={{ animationDelay: `${700 + i * 220}ms` }}
            >
              <span className="text-[#66623d]">{day}</span>
              <span className="font-semibold">{read}</span>
              <span className="text-[#66623d] max-sm:hidden">{time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Year({ books }: { books: Book[] }) {
  const card =
    "absolute left-1/2 top-1/2 w-46 sm:w-66 aspect-[9/15] rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 flex flex-col animate-[fan_0.9s_cubic-bezier(0.22,1,0.36,1)] shadow-[0_40px_60px_-28px_rgba(0,0,0,0.8)]";
  const number =
    "font-display font-extrabold leading-none tracking-[-0.03em] text-[40px] sm:text-[64px]";
  return (
    <div className="absolute inset-0">
      <div
        className={cn(
          card,
          "bg-[#a8412a] text-[#fff8d5] [transform:translate(-94%,-47%)_rotate(-11deg)]",
        )}
      >
        <span className={number}>
          <Count to={71} />h
        </span>
        <span className="mt-1.5 text-[14px] sm:text-[16px]">de leitura</span>
      </div>
      <div
        className={cn(
          card,
          "bg-[#ffe767] text-[#343600] items-end text-right [transform:translate(-6%,-47%)_rotate(11deg)]",
        )}
      >
        <span className={number}>
          <Count to={14} />
        </span>
        <span className="mt-1.5 text-[14px] sm:text-[16px]">
          dias
          <br />
          seguidos
        </span>
      </div>
      <div
        className={cn(
          card,
          "bg-[#0b4353] text-[#fff8d5] [transform:translate(-50%,-50%)]",
        )}
      >
        <span className="font-display text-[18px] sm:text-[22px] font-bold leading-tight">
          Seu ano
          <br />
          em livros
        </span>
        <span
          className={cn(
            number,
            "mt-3 sm:mt-5 text-[72px] sm:text-[104px] text-[#ffe767]",
          )}
        >
          <Count to={23} />
        </span>
        <span className="mt-1 text-[14px] sm:text-[16px]">
          lidos, 4.772 páginas
        </span>
        <div className="mt-auto flex justify-center pb-1">
          {books.slice(0, 4).map((b, i) => (
            <Cover
              key={b.id}
              book={b}
              className={cn(
                "w-12 sm:w-17.5",
                i > 0 && "-ml-4 sm:-ml-5",
                [
                  "-rotate-9",
                  "-rotate-3 -translate-y-1.5",
                  "rotate-3 -translate-y-1.5",
                  "rotate-9",
                ][i],
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ShowcaseStage({
  books,
  assistant,
}: {
  books: Book[];
  assistant: boolean;
}) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [inView, setInView] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.3 },
    );
    if (panel.current) observer.observe(panel.current);
    return () => observer.disconnect();
  }, []);

  const short = books
    .filter((b) => b.pages > 40)
    .sort((a, b) => a.pages - b.pages)
    .slice(0, 3);

  const scenes: {
    title: string;
    body: string;
    scene: ReactNode;
    ms?: number;
  }[] = [
    {
      title: "Uma estante só sua",
      body: "O que você leu, está lendo, quer ler ou largou no meio. Com as capas que você tem em casa.",
      scene: <Shelf books={books} />,
    },
    {
      title: "Um diário de cada leitura",
      body: "Anote a página em que parou. O Trapiche conta o ritmo e diz quando você deve terminar.",
      scene: <Diary book={books.find((b) => b.pages > 200) ?? books[0]} />,
    },
    {
      title: "O seu ano para mostrar",
      body: "Livros, páginas, horas e sequências viram uma retrospectiva pronta para os stories.",
      scene: <Year books={books.slice(1, 5)} />,
    },
    ...(assistant
      ? [
          {
            title: "Alguém para pedir dica",
            body: "O Prático conversa sobre livros. Só olha a sua conta se você deixar.",
            scene: <ShowcaseChat books={short} />,
            ms: CHAT_MS,
          },
        ]
      : []),
  ];

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[
      e.key
    ];
    if (!step) return;
    e.preventDefault();
    const next = (active + step + scenes.length) % scenes.length;
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <div
      ref={panel}
      className="relative overflow-hidden rounded-[24px] md:rounded-[32px] bg-[#2b2710] text-[#fff8d5] bg-[radial-gradient(90%_90%_at_80%_10%,rgba(255,231,103,0.2),transparent_60%)] lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:min-h-170"
    >
      <h2 className="m-0 px-6 sm:px-10 lg:pl-14 lg:pr-4 pt-10 lg:pt-16 text-[38px] sm:text-[48px] lg:text-[56px] font-extrabold leading-none tracking-[-0.03em] text-balance">
        Tudo o que você lê, num lugar só
      </h2>

      <div
        role="tabpanel"
        id="showcase-panel"
        aria-labelledby={`showcase-tab-${active}`}
        className="relative overflow-hidden h-115 sm:h-140 lg:h-auto max-lg:mt-8 lg:col-start-2 lg:row-start-1 lg:row-span-2"
      >
        <div
          key={active}
          aria-hidden="true"
          className="absolute inset-0 animate-[modeIn_0.5s_cubic-bezier(0.22,1,0.36,1)]"
        >
          {scenes[active].scene}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Por dentro do Trapiche"
        aria-orientation="vertical"
        onKeyDown={onKeyDown}
        className="group/tabs max-lg:min-h-100 px-6 sm:px-10 lg:pl-14 lg:pr-4 pt-6 lg:pt-10 pb-8 lg:pb-14 flex flex-col lg:justify-end"
      >
        {scenes.map(({ title, body, ms = SCENE_MS }, i) => {
          const on = i === active;
          return (
            <button
              key={title}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`showcase-tab-${i}`}
              aria-controls="showcase-panel"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(i)}
              className="group text-left py-3 cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffe767]"
            >
              <span
                className={cn(
                  "block font-display text-[22px] sm:text-[24px] font-bold leading-tight transition-colors duration-200",
                  on
                    ? "text-[#ffe767]"
                    : "text-[#fff8d5]/65 group-hover:text-[#fff8d5]",
                )}
              >
                {title}
              </span>
              <span
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
                  on ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0",
                )}
              >
                <span className="overflow-hidden">
                  <span className="block pt-2 max-w-[40ch] text-[16px] leading-normal text-[#fff8d5]/85 text-pretty">
                    {body}
                  </span>
                  {on && (
                    <span className="mt-4 block h-0.75 max-w-60 overflow-hidden rounded-full bg-[#fff8d5]/18 motion-reduce:hidden">
                      <span
                        className={cn(
                          "block h-full origin-left rounded-full bg-[#ffe767] animate-[progress_linear_both] group-hover/tabs:[animation-play-state:paused]",
                          (!playing || !inView) &&
                            "[animation-play-state:paused]",
                        )}
                        style={{ animationDuration: `${ms}ms` }}
                        onAnimationEnd={() =>
                          setActive((active + 1) % scenes.length)
                        }
                      />
                    </span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label={playing ? "Pausar as cenas" : "Passar as cenas sozinho"}
        onClick={() => setPlaying(!playing)}
        className="absolute z-2 max-lg:bottom-3 right-3 lg:top-6 lg:right-6 grid size-11 place-items-center rounded-full bg-[#1f1c0b]/80 text-[#fff8d5] cursor-pointer transition-colors duration-150 hover:bg-[#1f1c0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffe767] motion-reduce:hidden"
      >
        {playing ? (
          <Pause size={16} fill="currentColor" strokeWidth={0} />
        ) : (
          <Play size={16} fill="currentColor" strokeWidth={0} />
        )}
      </button>
    </div>
  );
}
