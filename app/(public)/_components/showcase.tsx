import Link from "next/link";
import { assistantEnabled } from "@/lib/assistant/config";
import { loginHref } from "@/lib/links";
import type { Book } from "@/lib/types/book";
import ShowcaseStage from "./showcase-stage";

export default function Showcase({ books }: { books: Book[] }) {
  return (
    <section
      className="px-2 sm:px-6 lg:px-10"
      data-screen-label="Por dentro do app"
    >
      <ShowcaseStage books={books} assistant={assistantEnabled()} />
      <div className="mt-7 px-3 sm:px-4 lg:px-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="m-0 max-w-[52ch] text-[16px] leading-normal text-(--ink-3) text-pretty">
          <strong className="font-semibold text-(--ink-2)">
            Já tem uma estante no Skoob ou no Goodreads?
          </strong>{" "}
          Livros, notas, resenhas e datas vêm junto.{" "}
          <Link
            prefetch={false}
            href="/skoob"
            className="underline underline-offset-2 hover:text-(--ink)"
          >
            Como sair do Skoob
          </Link>
        </p>
        <Link
          prefetch={false}
          href={loginHref("/importar", "register")}
          className="shrink-0 self-start sm:self-auto h-11 px-5 rounded-lg bg-(--ink-2) text-(--cream) text-[14px] font-semibold inline-flex items-center transition-transform duration-120 hover:-translate-y-px"
        >
          Trazer minha estante
        </Link>
      </div>
    </section>
  );
}
