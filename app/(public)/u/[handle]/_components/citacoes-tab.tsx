"use client";

import Chips from "@/components/shared/chips";
import QuoteCard from "@/components/quotes/quote-card";
import type { ProfileQuotesPage } from "@/lib/queries/profile";
import Pager from "./pager";
import { useFilters } from "./use-filters";

export default function CitacoesTab({
  data,
  handle,
  isOwner,
  preview,
  loggedIn,
}: {
  data: ProfileQuotesPage;
  handle: string;
  isOwner: boolean;
  preview: boolean;
  loggedIn: boolean;
}) {
  const { shown, apply, pager, list } = useFilters(handle, {
    tab: "citacoes",
    livro: data.bookId,
    visitante: preview ? "1" : undefined,
  });

  if (data.all === 0)
    return (
      <div className="rounded-[18px] border border-dashed border-[rgba(var(--ink-rgb),0.2)] py-14 px-6 text-center">
        <div className="font-serif text-[56px] leading-none text-(--yellow-deep)">
          “
        </div>
        <div className="mt-1 text-[17px] font-bold text-(--ink)">
          {isOwner ? "Seu caderno de citações" : "Nenhuma citação por aqui"}
        </div>
        <p className="m-0 mt-1.5 text-[14px] text-(--ink-4) max-w-100 mx-auto">
          {isOwner
            ? "Abra um livro e use “Guardar citação” para colecionar os trechos que te marcaram. Eles aparecem aqui."
            : "Quando guardar trechos de livros, eles aparecem aqui."}
        </p>
      </div>
    );

  return (
    <>
      {data.books.length > 1 && (
        <Chips
          label="Livro"
          value={shown.livro ?? "todos"}
          onChange={(id) => apply({ livro: id === "todos" ? null : id })}
          options={[
            { id: "todos", label: "Todos", count: data.all },
            ...data.books.map((b) => ({
              id: b.id,
              label: b.title,
              count: b.count,
            })),
          ]}
        />
      )}
      <div {...list}>
        <div className="columns-1 md:columns-2 gap-4 [&>*]:mb-4 [&>*]:break-inside-avoid">
          {data.items.map((q) => (
            <QuoteCard
              key={q.id}
              quote={q}
              book={q.book}
              bookId={q.book.id}
              bookTitle={q.book.title}
              showAuthor={false}
              loggedIn={loggedIn}
            />
          ))}
        </div>
        <Pager page={data.page} pages={data.pages} {...pager} />
      </div>
    </>
  );
}
