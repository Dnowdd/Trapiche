"use client";

import Avatar from "@/components/shared/avatar";
import { useState } from "react";
import Link from "next/link";
import type React from "react";
import BookCover from "@/components/shared/book-cover";
import Chips from "@/components/shared/chips";
import ListFormModal from "@/components/lists/list-form-modal";
import { VISIBILITY_LABEL } from "@/components/lists/visibility";
import { cn } from "@/lib/utils";
import type { getListas } from "@/lib/queries/profile";

type ListItem = Awaited<ReturnType<typeof getListas>>[number];

const grid = "grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3";

const ROTATIONS = ["-9deg", "-3deg", "3deg", "9deg"];

const stackStyle = (i: number): React.CSSProperties => ({
  position: "absolute",
  bottom: 14,
  width: 95,
  height: 140,
  borderRadius: 3,
  boxShadow: "0 10px 16px -8px rgba(var(--shadow-rgb),0.45)",
  left: `${20 + i * 20}%`,
  transform: `translateX(-50%) rotate(${ROTATIONS[i]})`,
  zIndex: i + 1,
});

const ListCardRich = ({ list }: { list: ListItem }) => (
  <Link
    prefetch={false}
    href={`/lists/${list.id}`}
    className="group flex flex-col"
  >
    <div className="h-44 relative rounded-[22px] overflow-hidden bg-(--yellow-soft)">
      {list.books.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center text-[14px] text-(--ink-3)">
          Lista vazia
        </div>
      )}
      <div className="absolute inset-0 transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
        {list.books.map((b, i) => (
          <BookCover key={b.id} book={b} size="sm" style={stackStyle(i)} />
        ))}
      </div>
    </div>
    <h3 className="m-0 mt-3.5 text-[18px] font-bold text-(--ink) leading-tight text-balance group-hover:underline">
      {list.title}
    </h3>
    {list.note && (
      <p className="m-0 mt-1 text-[14px] text-(--ink-3) leading-normal line-clamp-2">
        {list.note}
      </p>
    )}
    <div className="mt-2 flex items-center gap-1.5 text-[13px] text-(--ink-4) tabular-nums">
      <Avatar
        name={list.byName}
        image={list.byImage}
        size={18}
        className="border border-(--ink-3)"
      />
      <span>
        {list.by}, {list.count} {list.count === 1 ? "livro" : "livros"},{" "}
        {(list.following
          ? "seguindo"
          : VISIBILITY_LABEL[list.visibility]
        ).toLowerCase()}
      </span>
    </div>
  </Link>
);

export default function ListasTab({
  items,
  isOwner,
}: {
  items: ListItem[];
  isOwner: boolean;
}) {
  const [filter, setFilter] = useState("todas");
  const [creating, setCreating] = useState(false);
  const own = items.filter((l) => !l.following);
  const minhas = own.filter((l) => l.mine);
  const compartilhadas = own.filter((l) => l.visibility === "SHARED");
  const privadas = own.filter((l) => l.visibility === "PRIVATE");
  const seguindo = items.filter((l) => l.following);

  const list =
    filter === "minhas"
      ? minhas
      : filter === "compartilhadas"
        ? compartilhadas
        : filter === "privadas"
          ? privadas
          : filter === "seguindo"
            ? seguindo
            : own;

  const pinned = list.filter((l) => l.pinned);
  const others = list.filter((l) => !l.pinned);

  const options = [
    { id: "todas", label: "Todas", count: own.length },
    { id: "minhas", label: "Minhas", count: minhas.length },
    {
      id: "compartilhadas",
      label: "Compartilhadas",
      count: compartilhadas.length,
    },
    ...(isOwner
      ? [
          { id: "privadas", label: "Privadas", count: privadas.length },
          { id: "seguindo", label: "Seguindo", count: seguindo.length },
        ]
      : []),
  ];

  return (
    <>
      <Chips
        label="Mostrar"
        value={filter}
        onChange={setFilter}
        options={options}
      />

      {pinned.length > 0 && (
        <>
          <h2 className="m-0 mb-4 text-[20px] font-bold text-(--ink)">
            Fixadas
          </h2>
          <div className={cn(grid, "mb-12")}>
            {pinned.map((l) => (
              <ListCardRich key={l.id} list={l} />
            ))}
          </div>
          {others.length > 0 && (
            <h2 className="m-0 mb-4 text-[20px] font-bold text-(--ink)">
              Outras listas
            </h2>
          )}
        </>
      )}

      <div className={grid}>
        {others.map((l) => (
          <ListCardRich key={l.id} list={l} />
        ))}
        {isOwner && filter !== "seguindo" && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="bg-transparent border-[1.5px] border-dashed border-[rgba(var(--ink-rgb),0.22)] rounded-[22px] p-4.5 flex flex-col items-center justify-center h-44 text-center gap-2 cursor-pointer transition-colors duration-150 hover:bg-(--yellow-soft)"
          >
            <span className="text-[16px] font-semibold text-(--ink-2)">
              Criar nova lista
            </span>
            <span className="text-[13px] text-(--ink-3) max-w-55 leading-[1.4]">
              Listas podem ser privadas, públicas ou compartilhadas com amigos.
            </span>
          </button>
        )}
        {!isOwner && others.length === 0 && pinned.length === 0 && (
          <p className="m-0 text-[14px] text-(--ink-4) col-span-full text-[16px]">
            Nenhuma lista pública ainda.
          </p>
        )}
        {isOwner && filter === "seguindo" && seguindo.length === 0 && (
          <p className="m-0 text-[14px] text-(--ink-4) col-span-full text-[16px]">
            Você ainda não segue nenhuma lista. Abra uma lista pública da
            comunidade e clique em “Seguir lista”.
          </p>
        )}
      </div>
      {creating && <ListFormModal open onOpenChange={setCreating} />}
    </>
  );
}
