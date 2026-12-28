"use client";

import { ArrowUp, ShipWheel } from "lucide-react";
import { ASSISTANT_NAME } from "@/lib/assistant/config";
import { openPratico } from "./assistant-launcher";

const PROMPTS = [
  {
    label: "O que eu leio depois?",
    prompt: "Olhando o que eu li e gostei, o que você me recomenda ler depois?",
  },
  {
    label: "Como está meu ano de leitura?",
    prompt:
      "Como está meu ano de leitura? Quero os números e o que se destacou.",
  },
  {
    label: "Um livro curto pro fim de semana",
    prompt:
      "Me sugere livros curtos, de até 200 páginas, para ler neste fim de semana.",
  },
];

export default function PraticoHome() {
  return (
    <section aria-labelledby="pratico-home-title">
      <div className="flex items-center gap-3">
        <ShipWheel
          aria-hidden
          strokeWidth={1.8}
          className="size-7 shrink-0 text-(--sea)"
        />
        <h2
          id="pratico-home-title"
          className="m-0 text-[20px] md:text-[24px] font-bold leading-tight text-(--ink)"
        >
          Pergunte sobre os seus livros
        </h2>
      </div>
      <div>
        <button
          type="button"
          onClick={() => openPratico()}
          className="group mt-4 flex w-full items-center gap-3 rounded-full bg-(--cream-card) py-1.5 pl-5 pr-1.5 text-left border-[1.5px] border-[rgba(var(--ink-rgb),0.16)] cursor-pointer transition-colors hover:border-(--ink-3)"
        >
          <span className="flex-1 truncate text-[14px] text-(--ink-3)">
            Pergunte ao {ASSISTANT_NAME}…
          </span>
          <span className="size-9 shrink-0 rounded-full bg-(--sea-deep) text-[#ffe767] flex items-center justify-center transition-transform group-hover:-translate-y-px">
            <ArrowUp size={17} strokeWidth={2.4} aria-hidden />
          </span>
        </button>

        <div className="mt-3 flex flex-wrap gap-2">
          {PROMPTS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => openPratico(p.prompt)}
              className="h-8 rounded-full px-3 text-[13px] font-medium text-(--ink-2) bg-(--yellow-soft) cursor-pointer transition-colors hover:bg-(--yellow)"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
