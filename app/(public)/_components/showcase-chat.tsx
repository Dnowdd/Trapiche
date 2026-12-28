"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowUp, Check } from "lucide-react";
import BookCover from "@/components/shared/book-cover";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import type { Book } from "@/lib/types/book";
import { cn } from "@/lib/utils";

const ASK = "Quero um livro curto pro fim de semana";
const PICK = "O primeiro!";
const KEY = 42;

const ASK_START = 500;
const ASK_SENT = ASK_START + ASK.length * KEY + 350;
const THINKING = ASK_SENT + 450;
const ANSWERED = THINKING + 1500;
const PICK_START = ANSWERED + 2000;
const PICK_SENT = PICK_START + PICK.length * KEY + 350;
const SAVED = PICK_SENT + 800;

export const CHAT_MS = SAVED + 2600;

function typed(text: string, start: number, sent: number, now: number) {
  if (now < start || now >= sent) return "";
  return text.slice(0, Math.floor((now - start) / KEY));
}

function Message({
  shown,
  className,
  children,
}: {
  shown: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows] duration-400 ease-out",
        shown ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
      )}
    >
      <div className="min-h-0 overflow-hidden flex flex-col">
        <div
          className={cn(
            "mt-3.5 transition-[opacity,transform] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]",
            !shown && "opacity-0 translate-y-4 scale-95",
            className,
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

const MINE =
  "self-end origin-bottom-right max-w-[85%] rounded-[20px] rounded-br-[5px] bg-[#ffe767] px-5 py-3.5 text-[#343600]";
const THEIRS =
  "self-start origin-bottom-left rounded-[20px] rounded-bl-[5px] bg-[#fff8d5] text-[#343600]";

export default function ShowcaseChat({ books }: { books: Book[] }) {
  const [now, setNow] = useState(() => (prefersReducedMotion() ? CHAT_MS : 0));

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const start = performance.now();
    const timer = setInterval(() => {
      const passed = performance.now() - start;
      setNow(passed);
      if (passed > SAVED) clearInterval(timer);
    }, KEY);
    return () => clearInterval(timer);
  }, []);

  const draft =
    typed(ASK, ASK_START, ASK_SENT, now) ||
    typed(PICK, PICK_START, PICK_SENT, now);

  return (
    <div className="absolute inset-0 mx-auto flex max-w-150 flex-col justify-end [mask-image:linear-gradient(transparent,#000_18%)] lg:[mask-image:none] px-5 pb-6 sm:px-12 lg:pb-14 text-[16px] sm:text-[17px] leading-[1.45]">
      <Message shown={now >= ASK_SENT} className={MINE}>
        {ASK}
      </Message>
      <Message
        shown={now >= THINKING && now < ANSWERED}
        className={cn(THEIRS, "flex gap-1.5 px-5 py-4.5")}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-2 rounded-full bg-[#343600]/60 animate-[dot_1.1s_ease-in-out_infinite]"
            style={{ animationDelay: `${i * 0.16}s` }}
          />
        ))}
      </Message>
      <Message
        shown={now >= ANSWERED}
        className={cn(THEIRS, "max-w-[94%] p-4.5 sm:p-5")}
      >
        Separei três fininhos que ainda não estão na sua estante.
        <div className="mt-4 flex gap-3 sm:gap-4">
          {books.map((b, i) => (
            <div
              key={b.id}
              className={cn(
                "w-22 sm:w-30 min-w-0 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                now < ANSWERED && "opacity-0 translate-y-5 rotate-4",
              )}
              style={{ transitionDelay: `${250 + i * 160}ms` }}
            >
              <BookCover
                book={b}
                sizes="130px"
                loading="eager"
                style={{ width: "100%", aspectRatio: "2/3" }}
              />
              <div className="mt-2 text-[13px] text-[#66623d]">
                {b.pages} páginas
              </div>
            </div>
          ))}
        </div>
      </Message>
      <Message shown={now >= PICK_SENT} className={MINE}>
        {PICK}
      </Message>
      <Message
        shown={now >= SAVED}
        className="self-start inline-flex items-center gap-2 text-[15px] text-[#fff8d5]/85"
      >
        <Check size={17} strokeWidth={2.6} className="text-[#ffe767]" />
        Guardado em Quero ler
      </Message>

      <div className="mt-5 flex h-14 shrink-0 items-center gap-3 rounded-full border border-[#fff8d5]/18 bg-[#1f1c0b] pl-5 pr-2">
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            draft ? "text-[#fff8d5]" : "text-[#fff8d5]/50",
          )}
        >
          {draft || "Pergunte ao Prático…"}
          {draft && (
            <span className="ml-px inline-block h-[1.1em] w-0.5 translate-y-[0.2em] bg-[#ffe767]" />
          )}
        </span>
        <span
          className={cn(
            "grid size-10 place-items-center rounded-full transition-[background-color,color,transform] duration-200",
            draft
              ? "bg-[#ffe767] text-[#343600]"
              : "scale-90 bg-[#fff8d5]/12 text-[#fff8d5]/50",
          )}
        >
          <ArrowUp size={18} strokeWidth={2.4} />
        </span>
      </div>
    </div>
  );
}
