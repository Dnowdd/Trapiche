import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import type { Dashboard } from "@/lib/queries/dashboard";
import { today } from "@/lib/dates";
import { retroHref } from "@/lib/recap";

export default function RecapCard({
  recap: { year, books, covers },
  handle,
}: {
  recap: NonNullable<Dashboard["recap"]>;
  handle: string;
}) {
  const mid = (covers.length - 1) / 2;
  const over = year < today().getUTCFullYear();
  const count = `${books.toLocaleString("pt-BR")} ${books === 1 ? "livro terminado" : "livros terminados"}`;
  return (
    <section className="group relative mb-10 overflow-hidden rounded-[30px] dawn sm:flex sm:min-h-64 sm:items-center">
      <div className="relative z-2 px-6 pt-7 sm:w-[54%] sm:px-10 sm:pt-9 sm:pb-16">
        <h2 className="m-0 text-[36px] sm:text-[48px] font-extrabold leading-none tracking-[-0.03em] text-balance">
          Seu {year} em livros
        </h2>
        <p className="m-0 mt-3 max-w-[40ch] text-[16px] leading-normal text-pretty">
          {over ? `Foram ${count}.` : `${count} até aqui.`} Reveja os favoritos
          e o mês em que você mais leu.
        </p>
        <Link
          prefetch={false}
          href={retroHref(handle, year)}
          className="mt-5 h-11 px-5 rounded-full cta text-[14px] font-semibold inline-flex items-center after:absolute after:inset-0 after:content-['']"
        >
          Ver minha retrospectiva
        </Link>
      </div>
      <div
        aria-hidden
        className="absolute right-8 bottom-22 size-36 rounded-full bg-(--dawn-sun) sm:right-[14%] sm:top-7 sm:bottom-auto sm:size-44"
      />
      <div
        aria-hidden
        className="relative flex h-44 items-end justify-center sm:absolute sm:inset-y-0 sm:right-4 sm:h-auto sm:w-[46%] lg:right-10"
      >
        {covers.map((book, i) => (
          <div
            key={book.id}
            className="w-24 shrink-0 not-first:-ml-11 sm:w-30 sm:not-first:-ml-12 transition-transform duration-500 ease-out group-hover:-translate-y-3"
            style={{ transitionDelay: `${i * 40}ms` }}
          >
            <div
              style={{
                transform: `translateY(${4 + Math.abs(i - mid) * 7}%) rotate(${(i - mid) * 6}deg)`,
              }}
            >
              <BookCover
                book={book}
                size="sm"
                sizes="120px"
                style={{ width: "100%", aspectRatio: "2/3" }}
              />
            </div>
          </div>
        ))}
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-1 h-16 overflow-hidden"
      >
        <div className="swell absolute left-0 -right-180 bottom-0 h-16 bg-[#0f6476] [animation-delay:-9s] [animation-duration:29s]" />
        <div className="swell absolute left-0 -right-180 bottom-0 h-9 bg-(--dawn-sea)" />
      </div>
    </section>
  );
}
