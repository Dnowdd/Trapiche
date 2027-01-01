import type { ReactNode } from "react";
import { Check, Search } from "lucide-react";
import InView from "@/components/motion/in-view";
import BookCover from "@/components/shared/book-cover";
import type { Book } from "@/lib/types/book";
import { cn } from "@/lib/utils";

const COVER = { width: "100%", aspectRatio: "2/3" };

function FindBook({ book }: { book: Book }) {
  const typing = Math.min(1.8, book.title.length * 0.09);
  const found = 0.4 + typing;
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-4 px-6">
      <div className="flex h-11 items-center gap-2.5 rounded-full bg-(--cream-card) px-4 text-[16px] text-(--ink-2) shadow-(--shadow-card)">
        <Search size={16} className="shrink-0 text-(--ink-4)" />
        <span
          className="truncate"
          style={{
            animation: `typed ${typing}s steps(${book.title.length}) 0.3s both`,
          }}
        >
          {book.title}
        </span>
      </div>
      <div
        className="flex items-center gap-4 rounded-[18px] bg-(--cream-card) p-3 pr-4 shadow-(--shadow-lift)"
        style={{
          animation: `rise 0.5s cubic-bezier(0.22,1,0.36,1) ${found}s both`,
        }}
      >
        <div className="w-15 shrink-0">
          <BookCover book={book} sizes="60px" style={COVER} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16px] font-semibold text-(--ink)">
            {book.title}
          </div>
          <div className="truncate text-[14px] text-(--ink-3)">
            {book.author}
          </div>
          <div className="relative mt-2 h-8 text-[14px] font-semibold">
            <span
              className="absolute left-0 inline-flex h-8 items-center rounded-full border border-[rgba(var(--ink-rgb),0.2)] px-3 text-(--ink-2)"
              style={{
                animation: `swap-out 0.25s ease-in ${found + 1.1}s forwards`,
              }}
            >
              Quero ler
            </span>
            <span
              className="absolute left-0 inline-flex h-8 items-center gap-1.5 rounded-full bg-(--ink-2) px-3 text-(--yellow)"
              style={{
                animation: `award 0.45s cubic-bezier(0.3,1.4,0.6,1) ${found + 1.3}s both`,
              }}
            >
              <Check size={14} strokeWidth={2.8} />
              Na estante
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const PILE = [
  "left-[8%] top-[17%] [rotate:-10deg]",
  "left-[27%] top-[11%] z-1 [rotate:-3deg]",
  "left-[47%] top-[12%] z-2 [rotate:4deg]",
  "left-[66%] top-[18%] z-3 [rotate:11deg]",
];

function MakeList({ books }: { books: Book[] }) {
  return (
    <div className="absolute inset-0">
      {books.slice(0, 4).map((book, i) => (
        <div
          key={book.id}
          className={cn("absolute w-[26%]", PILE[i])}
          style={{
            animation: `drop 0.6s cubic-bezier(0.3,1.3,0.6,1) ${0.2 + i * 0.22}s both`,
          }}
        >
          <BookCover book={book} sizes="110px" style={COVER} />
        </div>
      ))}
      <div className="absolute z-4 inset-x-5 bottom-5 flex items-center justify-between gap-3 rounded-[18px] bg-(--cream-card) px-4 py-3 shadow-(--shadow-lift)">
        <span className="truncate font-display text-[18px] font-bold text-(--ink)">
          Para ler na rede
        </span>
        <span className="shrink-0 text-[14px] text-(--ink-3)">4 livros</span>
      </div>
    </div>
  );
}

function Discover({ books }: { books: Book[] }) {
  const [main, ...others] = books;
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-4 px-6">
      <div className="font-display text-[18px] font-bold text-(--ink)">
        Quem leu esse, leu também
      </div>
      <div className="flex items-end gap-3">
        <div className="z-1 w-[34%] shrink-0">
          <BookCover book={main} sizes="130px" style={COVER} />
        </div>
        {others.slice(0, 3).map((book, i) => (
          <div
            key={book.id}
            className="min-w-0 flex-1"
            style={{
              animation: `deal 0.6s cubic-bezier(0.22,1,0.36,1) ${0.35 + i * 0.18}s both`,
            }}
          >
            <BookCover book={book} sizes="80px" style={COVER} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HowItWorks({ books }: { books: Book[] }) {
  if (books.length < 9) return null;
  const steps: { title: string; body: string; scene: ReactNode }[] = [
    {
      title: "Cadastre o que você lê",
      body: "Busque por título ou autor, ou aponte a câmera para o código de barras. Capa, edições e dados já vêm prontos.",
      scene: <FindBook book={books[0]} />,
    },
    {
      title: "Crie listas do seu jeito",
      body: "Por tema, por clima, para o clube do livro. Só suas, públicas ou montadas junto com alguém.",
      scene: <MakeList books={books.slice(1, 5)} />,
    },
    {
      title: "Descubra com gente real",
      body: "Leia resenhas de quem terminou o livro e veja o que mais essas pessoas leram. Sem lista de mais vendidos.",
      scene: <Discover books={books.slice(5, 9)} />,
    },
  ];

  return (
    <section
      className="px-4 sm:px-8 lg:px-20 scroll-mt-6"
      id="como-funciona"
      data-screen-label="03 Como funciona"
    >
      <h2 className="m-0 mb-7 max-w-[22ch] text-[28px] md:text-[36px] font-extrabold leading-[1.05] tracking-[-0.02em] text-(--ink-2) text-balance">
        Sem ranking, sem leitura por obrigação
      </h2>

      <div className="grid gap-x-6 gap-y-10 md:grid-cols-3">
        {steps.map(({ title, body, scene }) => (
          <div key={title}>
            <InView className="relative h-66 overflow-hidden rounded-[24px] bg-(--yellow-soft)">
              <div aria-hidden="true">{scene}</div>
            </InView>
            <h3 className="m-0 mt-5 text-[22px] font-bold leading-[1.1] tracking-[-0.01em] text-(--ink-2)">
              {title}
            </h3>
            <p className="m-0 mt-2 max-w-[44ch] text-[16px] leading-[1.5] text-(--ink-3) text-pretty">
              {body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
