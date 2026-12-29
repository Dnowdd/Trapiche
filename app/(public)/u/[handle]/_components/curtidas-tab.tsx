"use client";

import Link from "next/link";
import Chips from "@/components/shared/chips";
import BookCover from "@/components/shared/book-cover";
import CoverMorph from "@/components/shared/cover-morph";
import { EmptyShelf, LiftCover, ShelfGrid } from "@/components/shared/shelf";
import type { LikesPage } from "@/lib/queries/profile";
import Pager from "./pager";
import { useFilters } from "./use-filters";

export default function CurtidasTab({
  data,
  handle,
  isOwner,
  preview,
}: {
  data: LikesPage;
  handle: string;
  isOwner: boolean;
  preview: boolean;
}) {
  const { shown, apply, pager, list } = useFilters(handle, {
    tab: "curtidas",
    ano: data.year,
    visitante: preview ? "1" : undefined,
  });

  if (data.all === 0)
    return (
      <EmptyShelf>
        {isOwner
          ? "Você ainda não curtiu nenhum livro. Abra um livro e toque no coração."
          : "Nenhum livro curtido ainda."}
      </EmptyShelf>
    );

  return (
    <>
      <Chips
        label="Curti em"
        value={String(shown.ano ?? "todos")}
        onChange={(id) => apply({ ano: id === "todos" ? null : Number(id) })}
        options={[
          { id: "todos", label: "Tudo", count: data.all },
          ...data.years.map((y) => ({
            id: String(y.year),
            label: y.year === data.thisYear ? "Este ano" : String(y.year),
            count: y.count,
          })),
        ]}
      />
      <div {...list}>
        <ShelfGrid>
          {data.items.map((it) => (
            <Link
              prefetch={false}
              href={`/book/${it.book.id}`}
              className="group flex flex-col min-w-0"
              key={it.book.id}
            >
              <LiftCover>
                <CoverMorph id={it.book.id}>
                  <BookCover
                    book={it.book}
                    size="md"
                    style={{ width: "100%", aspectRatio: "2/3" }}
                  />
                </CoverMorph>
              </LiftCover>
              <div className="text-[14px] font-semibold text-(--ink-2) leading-tight line-clamp-2">
                {it.book.title}
              </div>
              <div className="mt-0.5 text-[12px] text-(--ink-4) truncate">
                {it.book.author}
              </div>
              <div className="mt-1 text-[12px] text-(--ink-5)">{it.when}</div>
            </Link>
          ))}
        </ShelfGrid>
        <Pager page={data.page} pages={data.pages} {...pager} />
      </div>
    </>
  );
}
