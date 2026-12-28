"use client";

import Stars from "@/components/shared/stars";
import { Heart, MessageCircle } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import ReviewModal from "@/components/reading/review-modal";
import type { ReviewsPage } from "@/lib/queries/profile";
import CoverMorph from "@/components/shared/cover-morph";
import { EmptyShelf } from "@/components/shared/shelf";
import SpoilerText from "@/components/shared/spoiler-text";
import Chips from "@/components/shared/chips";
import FilterSelect from "./filter-select";
import Pager from "./pager";
import { useFilters } from "./use-filters";

type Item = ReviewsPage["items"][number];

const fmtStars = (value: number) =>
  `${value.toLocaleString("pt-BR")} ${value === 1 ? "estrela" : "estrelas"}`;

export default function AvaliacoesTab({
  data,
  handle,
  isOwner,
  preview,
}: {
  data: ReviewsPage;
  handle: string;
  isOwner: boolean;
  preview: boolean;
}) {
  const [editing, setEditing] = useState<Item | null>(null);
  const { shown, apply, pager, list } = useFilters(handle, {
    tab: "avaliacoes",
    ano: data.year,
    nota: data.rating,
    visitante: preview ? "1" : undefined,
  });
  const { items } = data;

  if (data.all === 0)
    return (
      <EmptyShelf>
        {isOwner
          ? "Você ainda não avaliou nenhum livro. Abra um livro que já leu e escreva sua resenha."
          : "Nenhuma avaliação ainda."}
      </EmptyShelf>
    );

  const everyRating = data.ratings.reduce((sum, r) => sum + r.count, 0);

  return (
    <>
      {data.all > 1 && (
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-x-6">
          <Chips
            label="Ano"
            value={String(shown.ano ?? "todos")}
            onChange={(id) =>
              apply({ ano: id === "todos" ? null : Number(id) })
            }
            options={[
              {
                id: "todos",
                label: "Todos",
                count: data.years.reduce((sum, y) => sum + y.count, 0),
              },
              ...data.years.map((y) => ({
                id: String(y.value),
                label: String(y.value),
                count: y.count,
              })),
            ]}
          />
          <FilterSelect
            label="Filtrar por nota"
            className="mb-[22px] md:-mt-1 md:w-56 shrink-0"
            value={String(shown.nota ?? "todas")}
            onChange={(id) =>
              apply({ nota: id === "todas" ? null : Number(id) })
            }
            options={[
              { id: "todas", label: `Todas as notas (${everyRating})` },
              ...data.ratings.map((r) => ({
                id: String(r.value),
                label: `${fmtStars(r.value)} (${r.count})`,
              })),
            ]}
          />
        </div>
      )}
      <div {...list}>
        <div>
          {items.length === 0 && (
            <EmptyShelf>
              <p className="m-0">Nenhuma avaliação com esses filtros.</p>
              <button
                type="button"
                onClick={() => apply({ ano: null, nota: null })}
                className="mt-2 text-[14px] text-(--ink-2) border-b border-(--ink-4) pb-px cursor-pointer hover:text-(--ink)"
              >
                Limpar filtros
              </button>
            </EmptyShelf>
          )}
          {items.map((r) => (
            <article
              className="py-7 first:pt-1 border-b border-[rgba(var(--ink-rgb),0.12)] last:border-b-0 grid grid-cols-[72px_1fr] sm:grid-cols-[112px_1fr] gap-4 sm:gap-7 items-start"
              key={r.id}
            >
              <Link prefetch={false} href={`/book/${r.book.id}`}>
                <CoverMorph id={r.book.id}>
                  <BookCover
                    book={r.book}
                    size="md"
                    sizes="(max-width: 640px) 72px, 112px"
                    style={{ width: "100%", aspectRatio: "2/3" }}
                  />
                </CoverMorph>
              </Link>
              <div className="min-w-0">
                <Link
                  prefetch={false}
                  href={`/book/${r.book.id}`}
                  className="font-display text-[20px] sm:text-[24px] font-bold leading-tight text-(--ink) text-balance hover:underline"
                >
                  {r.book.title}
                </Link>
                <div className="mt-0.5 text-[14px] text-(--ink-4)">
                  {r.book.author}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-(--ink-4)">
                  <Stars value={r.stars} className="text-[24px]" />
                  <span>
                    {r.date}
                    {r.days != null &&
                      `, lido em ${r.days} ${r.days === 1 ? "dia" : "dias"}`}
                  </span>
                </div>
                {isOwner && r.hidden && (
                  <p className="m-0 mt-3 text-[13px] text-(--danger)">
                    Texto ocultado pela moderação. Só você o vê.
                  </p>
                )}
                {r.text && (
                  <SpoilerText
                    spoiler={r.spoiler && !isOwner}
                    className="mt-3 mb-0 max-w-[68ch] text-[16px] leading-[1.6] text-(--ink-2) text-pretty whitespace-pre-line"
                  >
                    {r.text}
                  </SpoilerText>
                )}
                {(r.likes > 0 || r.comments > 0 || isOwner) && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-(--ink-3) tabular-nums">
                    {r.likes > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5" /> {r.likes}{" "}
                        {r.likes === 1 ? "curtida" : "curtidas"}
                      </span>
                    )}
                    {r.comments > 0 && (
                      <Link
                        prefetch={false}
                        href={`/book/${r.book.id}/resenhas`}
                        className="inline-flex items-center gap-1.5 hover:text-(--ink)"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> {r.comments}{" "}
                        {r.comments === 1 ? "comentário" : "comentários"}
                      </Link>
                    )}
                    {isOwner && (
                      <button
                        type="button"
                        className="cursor-pointer underline underline-offset-3 decoration-[rgba(var(--ink-rgb),0.35)] hover:text-(--ink) hover:decoration-current"
                        onClick={() => setEditing(r)}
                      >
                        Editar
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
        <Pager page={data.page} pages={data.pages} {...pager} />
      </div>
      {editing && (
        <ReviewModal
          open
          onOpenChange={(o) => !o && setEditing(null)}
          bookId={editing.book.id}
          title={editing.book.title}
          initial={{
            rating: editing.stars,
            text: editing.text,
            spoiler: editing.spoiler,
          }}
        />
      )}
    </>
  );
}
