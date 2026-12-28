import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import Sea from "@/components/shared/sea";
import { loginHref } from "@/lib/links";
import type { Book } from "@/lib/types/book";

const POSTS = ["6%", "38%", "70%"];

export default function Hero({ books }: { books: Book[] }) {
  return (
    <section className="relative overflow-hidden" data-screen-label="02 Hero">
      <div className="grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-x-10 items-end">
        <div className="pt-12 md:pt-20 lg:pt-24 pb-12 md:pb-52 px-5 sm:px-8 lg:pl-20 lg:pr-0">
          <h1 className="m-0 text-[52px] sm:text-[64px] lg:text-[80px] font-extrabold leading-[0.96] tracking-[-0.03em] text-(--ink)">
            O porto seguro das suas leituras
          </h1>
          <p className="m-0 mt-6 max-w-[42ch] text-[18px] leading-normal text-(--ink-3) text-pretty">
            Um diário para guardar os livros que você lê, a página em que parou
            e o que ficou de cada um. Sem ranking e sem rede social.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link
              prefetch={false}
              href="/auth?mode=register"
              className="h-13 px-7 rounded-full cta text-[16px] font-bold inline-flex items-center transition-transform duration-150 hover:scale-[1.03]"
            >
              Criar minha estante
            </Link>
            <Link
              prefetch={false}
              href={loginHref("/importar", "register")}
              className="text-[16px] font-medium text-(--ink-2) underline underline-offset-4 decoration-[rgba(var(--ink-rgb),0.35)] hover:decoration-current"
            >
              Trazer do Skoob ou Goodreads
            </Link>
          </div>
        </div>

        <div className="relative ml-[30%] md:ml-0 pb-30">
          <div className="flex items-end gap-2.5 sm:gap-4 pl-3 sm:pl-6">
            {books.map((b, i) => (
              <Link
                prefetch={false}
                key={b.id}
                href={`/book/${b.googleId ?? b.id}`}
                className={
                  [
                    "w-[27%] md:w-[26%] shrink-0",
                    "w-[31%] md:w-[31%] shrink-0",
                    "w-[25%] md:w-[24%] shrink-0 origin-bottom-left md:rotate-6",
                  ][i]
                }
              >
                <BookCover
                  book={b}
                  size="lg"
                  sizes="(max-width: 768px) 28vw, 200px"
                  loading="eager"
                  style={{ width: "100%", aspectRatio: "2/3" }}
                />
              </Link>
            ))}
          </div>
          <div className="relative h-3 md:h-3.5 -mr-10 bg-(--board)">
            {POSTS.map((left) => (
              <span
                key={left}
                className="absolute top-full w-3 md:w-4 h-28 bg-(--board) brightness-75"
                style={{ left }}
              />
            ))}
          </div>
        </div>
      </div>

      <Sea boat="text-(--ink) left-[2%] md:left-[30%]" />
    </section>
  );
}
