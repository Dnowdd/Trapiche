import type { Metadata } from "next";
import Link from "next/link";
import SupportShell from "@/components/support/shell";
import NewManualBook from "@/components/books/new-manual-book";

export const metadata: Metadata = { title: "Cadastrar um livro" };

export default async function NewBookPage({
  searchParams,
}: {
  searchParams: Promise<{ titulo?: string; autor?: string; isbn?: string }>;
}) {
  const { titulo, autor, isbn } = await searchParams;
  const clean = (v: string | undefined, max: number) =>
    typeof v === "string" ? v.trim().slice(0, max) : "";

  return (
    <SupportShell
      eyebrow="Catálogo"
      title="Cadastrar um livro"
      back={{ href: "/search", label: "Buscar de novo" }}
    >
      <div className="max-w-160">
        <p className="m-0 mb-6 text-[14px] leading-[1.6] text-(--ink-3)">
          Não achou o livro na busca? Cadastre com os dados da ficha
          catalográfica. Ele ganha uma capa do Trapiche, gerada a partir do
          título, e já pode ir para a sua estante.
        </p>
        <NewManualBook
          prefill={{
            title: clean(titulo, 300),
            authors: clean(autor, 400),
            isbn: clean(isbn, 20),
          }}
        />
        <p className="m-0 mt-6 text-[12px] leading-[1.6] text-(--ink-4)">
          Informe só dados do livro: título, autor, editora, ano, páginas e
          ISBN. Capas e sinopses não são aceitas no cadastro, porque pertencem
          às editoras e aos autores. O cadastro fica visível para outros
          leitores e segue os{" "}
          <Link
            href="/termos"
            className="underline underline-offset-2 hover:text-(--ink-2)"
          >
            Termos de uso
          </Link>
          .
        </p>
      </div>
    </SupportShell>
  );
}
