import type { ReactNode } from "react";
import Link from "next/link";
import { ShipWheel } from "lucide-react";
import BookCover from "@/components/shared/book-cover";
import Stars from "@/components/shared/stars";
import Voyage from "@/components/shared/voyage";
import { assistantEnabled } from "@/lib/assistant/config";
import { loginHref } from "@/lib/links";
import type { Book } from "@/lib/types/book";
import { cn } from "@/lib/utils";

const QUESTIONS = [
  "O que eu leio depois?",
  "Como está meu ano de leitura?",
  "Um livro curto pro fim de semana",
];

function Feature({
  title,
  body,
  flip,
  children,
}: {
  title: string;
  body: string;
  flip?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid md:grid-cols-2 gap-x-14 gap-y-6 items-center">
      <div className={cn("max-w-[44ch]", flip && "md:order-2")}>
        <h3 className="m-0 text-[28px] md:text-[40px] font-bold leading-[1.08] tracking-[-0.02em] text-(--ink) text-balance">
          {title}
        </h3>
        <p className="m-0 mt-4 text-[16px] md:text-[18px] leading-normal text-(--ink-3) text-pretty">
          {body}
        </p>
      </div>
      {children}
    </div>
  );
}

function Progress({ book }: { book: Book }) {
  const total = book.pages || 368;
  const page = Math.round(total * 0.62);
  return (
    <div className="deep rounded-[30px] overflow-hidden text-(--cream)">
      <div className="p-6 sm:p-8 pb-4 sm:pb-4 flex items-end gap-6">
        <div className="w-28 sm:w-36 shrink-0">
          <BookCover
            book={book}
            sizes="144px"
            style={{ width: "100%", aspectRatio: "2/3" }}
          />
        </div>
        <div className="min-w-0 pb-1">
          <div className="font-display text-[20px] sm:text-[24px] font-bold leading-tight line-clamp-2">
            {book.title}
          </div>
          <div className="mt-3 font-display text-[52px] sm:text-[64px] font-extrabold leading-none text-(--yellow)">
            {page}
          </div>
          <div className="mt-1.5 text-[14px] text-(--cream-deep)">
            de {total} páginas
          </div>
        </div>
      </div>
      <Voyage
        percent={62}
        label="Exemplo de progresso de leitura"
        tone="deep"
        size="lg"
      />
    </div>
  );
}

function Impression({ book }: { book: Book }) {
  return (
    <div className="flex items-center gap-6 sm:gap-8">
      <div className="w-32 sm:w-44 shrink-0 -rotate-3">
        <BookCover
          book={book}
          sizes="176px"
          style={{ width: "100%", aspectRatio: "2/3" }}
        />
      </div>
      <div>
        <Stars value={4.5} className="text-[32px] sm:text-[40px]" />
        <p className="m-0 mt-4 font-display font-medium text-[20px] sm:text-[24px] leading-snug text-(--ink-2) text-balance">
          Reli depois de dez anos e parecia outro livro.
        </p>
      </div>
    </div>
  );
}

const SCENES = [
  {
    cls: "bg-[#0b4353] text-[#fff8d5] -rotate-4 translate-y-3",
    big: "23",
    small: "livros",
  },
  {
    cls: "bg-[#ffe767] text-[#343600] z-1 scale-108",
    big: "6.482",
    small: "páginas viradas",
  },
  {
    cls: "bg-[#a8412a] text-[#fff8d5] rotate-4 translate-y-3 pl-7",
    big: "14",
    small: "dias seguidos",
  },
];

function YearScenes() {
  return (
    <div
      role="img"
      aria-label="Exemplo de cenas da retrospectiva: 23 livros, 6.482 páginas viradas, 14 dias seguidos"
      className="flex justify-center -space-x-3 py-6"
    >
      {SCENES.map((s) => (
        <div
          key={s.small}
          aria-hidden="true"
          className={cn(
            "relative w-[35%] max-w-46 aspect-9/15 rounded-[22px] p-4 flex flex-col justify-center overflow-hidden",
            s.cls,
          )}
        >
          <div className="font-display text-[32px] sm:text-[44px] font-extrabold leading-none tracking-[-0.03em]">
            {s.big}
          </div>
          <div className="mt-1.5 text-[13px] sm:text-[16px] font-medium leading-tight">
            {s.small}
          </div>
          <div className="ripple absolute left-0 -right-60 bottom-0 h-5 bg-current opacity-25" />
        </div>
      ))}
    </div>
  );
}

export default function Features({ books }: { books: Book[] }) {
  return (
    <section
      id="como-funciona"
      className="px-5 sm:px-8 lg:px-20 scroll-mt-6"
      data-screen-label="03 Como funciona"
    >
      <h2 className="sr-only">Como funciona</h2>
      <div className="flex flex-col gap-20 md:gap-28">
        <Feature
          title="Marque onde você parou"
          body="Diga a página, a porcentagem ou o minuto do audiolivro. O barco anda, e o Trapiche calcula quanto falta e quando você deve chegar ao fim."
        >
          <Progress book={books[0]} />
        </Feature>
        <Feature
          flip
          title="Guarde o que ficou do livro"
          body="Nota de meia em meia estrela, resenha, citações, um diário do que leu em cada dia e tags com os nomes que você quiser."
        >
          <Impression book={books[1]} />
        </Feature>
        <Feature
          title="Reveja o ano em cenas"
          body="Livros, páginas, horas e o seu favorito viram uma retrospectiva para assistir e postar nos stories. Dá para ver o ano inteiro ou um mês só."
        >
          <YearScenes />
        </Feature>
        {assistantEnabled() && (
          <Feature
            flip
            title="Pergunte ao Prático"
            body="O assistente do Trapiche conversa sobre livros. Ele só olha a sua conta se você deixar, e só muda algo se você confirmar."
          >
            <div className="flex items-center gap-6 sm:gap-8">
              <ShipWheel
                aria-hidden
                strokeWidth={1.4}
                className="size-24 sm:size-36 shrink-0 text-(--sea)"
              />
              <ul className="m-0 p-0 list-none flex flex-col items-start gap-2.5">
                {QUESTIONS.map((q) => (
                  <li
                    key={q}
                    className="rounded-[22px] rounded-bl-[4px] bg-(--yellow-soft) px-4.5 py-2.5 text-[16px] text-(--ink-2)"
                  >
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          </Feature>
        )}
      </div>
    </section>
  );
}

export function ImportCall() {
  return (
    <section className="mx-5 sm:mx-8 lg:mx-20 rounded-[30px] bg-(--yellow) px-6 sm:px-10 py-9 sm:py-11 flex flex-col md:flex-row md:items-center justify-between gap-6">
      <div>
        <h2 className="m-0 text-[28px] md:text-[32px] font-bold leading-[1.1] tracking-[-0.015em] text-(--ink) text-balance">
          Já tem uma estante no Skoob ou Goodreads?
        </h2>
        <p className="m-0 mt-3 max-w-[56ch] text-[16px] leading-normal text-(--ink-2)">
          Importe o arquivo CSV e traga livros, notas, resenhas e datas. As
          prateleiras viram tags.
        </p>
      </div>
      <Link
        prefetch={false}
        href={loginHref("/importar", "register")}
        className="shrink-0 self-start md:self-auto h-12 px-6 rounded-full cta text-[16px] font-bold inline-flex items-center"
      >
        Trazer minha estante
      </Link>
    </section>
  );
}
