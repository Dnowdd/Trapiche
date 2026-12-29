"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Chips from "@/components/shared/chips";
import BookCover from "@/components/shared/book-cover";
import CoverMorph from "@/components/shared/cover-morph";
import { EmptyShelf, LiftCover, ShelfGrid } from "@/components/shared/shelf";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { returnToPile } from "@/lib/actions/shelf";
import type { ShelfPage, ShelfSort } from "@/lib/queries/profile";
import type { getUserTags } from "@/lib/queries/tags";
import TagChip from "@/components/tags/tag-chip";
import ManageTags from "@/components/tags/manage-tags";
import type { PileItem } from "@/components/reading/pile-picker";
import { cn } from "@/lib/utils";
import { Search, X } from "lucide-react";
import FilterSelect from "./filter-select";
import Pager from "./pager";
import PileDraw from "./pile-draw";
import { useFilters } from "./use-filters";

const SORTS: { id: ShelfSort; label: string }[] = [
  { id: "recent", label: "Mudança mais recente" },
  { id: "added", label: "Adicionados por último" },
  { id: "finished", label: "Terminados por último" },
  { id: "rating", label: "Maior nota" },
  { id: "title", label: "Título (A–Z)" },
  { id: "author", label: "Autor (A–Z)" },
];

const SEARCH_DELAY_MS = 350;

const STATUS_SHORT: Record<string, string> = {
  READ: "Lido",
  READING: "Lendo",
  WANT: "Quero ler",
  REREADING: "Relendo",
  ABANDONED: "Abandonado",
};

type Tags = Awaited<ReturnType<typeof getUserTags>>;

type Item = ShelfPage["items"][number];
type Status = Item["status"];

const FILTERS: { id: Status; label: string }[] = [
  { id: "READ", label: "Lidos" },
  { id: "READING", label: "Lendo" },
  { id: "WANT", label: "Quero ler" },
  { id: "REREADING", label: "Relendo" },
  { id: "ABANDONED", label: "Abandonados" },
];

const EMPTY: Record<Status, { owner: string; visitor: string }> = {
  READ: {
    owner: "Quando terminar um livro, ele aparece aqui.",
    visitor: "Nenhum livro lido ainda.",
  },
  READING: {
    owner: "Nenhuma leitura em andamento. Abra um livro e marque “Lendo”.",
    visitor: "Nenhuma leitura em andamento.",
  },
  WANT: {
    owner:
      "Sua pilha está vazia. Marque “Quero ler” nos livros que te chamarem.",
    visitor: "A pilha de quero ler está vazia.",
  },
  REREADING: {
    owner: "Voltou a um livro que já leu? Marque “Relendo” na página dele.",
    visitor: "Nenhuma releitura em andamento.",
  },
  ABANDONED: {
    owner: "Nenhum livro abandonado. E se tiver, tudo bem.",
    visitor: "Nenhum livro abandonado.",
  },
};

function BackToPile({ bookId }: { bookId: string }) {
  const { pending, run } = useAction();
  return (
    <button
      disabled={pending}
      onClick={() =>
        run(
          () => returnToPile(bookId),
          () => toast("De volta para a pilha de quero ler."),
          toast,
        )
      }
      className="text-[12px] py-1.5 px-3 border border-(--ink-3) rounded-full text-(--ink-2) font-medium cursor-pointer hover:bg-(--yellow-soft) disabled:cursor-wait disabled:opacity-60"
    >
      Voltar à pilha
    </button>
  );
}

function CoverTile({ it, withStatus }: { it: Item; withStatus?: boolean }) {
  const badge = it.lentTo
    ? `com ${it.lentTo.split(" ")[0]}`
    : withStatus
      ? STATUS_SHORT[it.status]
      : it.status === "REREADING"
        ? `${Math.max(2, it.reads)}ª leitura`
        : it.status === "READ" && it.reads > 1
          ? `lido ${it.reads}×`
          : null;
  return (
    <Link
      prefetch={false}
      href={`/book/${it.book.id}`}
      className="group flex flex-col min-w-0"
    >
      <LiftCover>
        <CoverMorph id={it.book.id}>
          <BookCover
            book={it.book}
            size="md"
            style={{ width: "100%", aspectRatio: "2/3" }}
          />
        </CoverMorph>
        {badge && (
          <span className="absolute top-2 left-2 tabular-nums text-[12px] bg-(--ink-2) text-(--yellow) py-0.75 px-2 rounded-full z-2">
            {badge}
          </span>
        )}
        {it.progress != null && (
          <div className="absolute left-2 right-2 bottom-2 h-1 rounded-sm bg-[rgba(255,255,255,0.4)] overflow-hidden z-2 shadow-[0_0_0_1px_rgba(0,0,0,0.08)]">
            <div
              className="h-full bg-(--yellow)"
              style={{ width: it.progress + "%" }}
            />
          </div>
        )}
      </LiftCover>
      <div>
        <div className="text-[14px] font-semibold text-(--ink-2) tracking-[-0.005em] leading-tight line-clamp-2">
          {it.book.title}
        </div>
        <div className="text-[12px] text-(--ink-4) mt-0.5 truncate">
          {it.book.author}
        </div>
        {(it.date || it.progress != null) && (
          <div className="mt-1 tabular-nums text-[12px] text-(--ink-5) ">
            {[it.progress != null && `${it.progress}%`, it.date]
              .filter(Boolean)
              .join(", ")}
          </div>
        )}
      </div>
    </Link>
  );
}

function AbandonedRow({ it, isOwner }: { it: Item; isOwner: boolean }) {
  const a = it.abandoned!;
  const spent =
    a.spentDays != null &&
    `depois de ${a.spentDays} ${a.spentDays === 1 ? "dia" : "dias"}`;
  return (
    <article className="py-6 first:pt-1 border-b border-[rgba(var(--ink-rgb),0.12)] last:border-b-0 grid grid-cols-[72px_1fr] sm:grid-cols-[88px_1fr_auto] gap-x-4 sm:gap-x-7 gap-y-4 items-start">
      <Link prefetch={false} href={`/book/${it.book.id}`}>
        <CoverMorph id={it.book.id}>
          <BookCover
            book={it.book}
            size="sm"
            sizes="88px"
            style={{ width: "100%", aspectRatio: "2/3" }}
          />
        </CoverMorph>
      </Link>
      <div className="min-w-0">
        <Link
          prefetch={false}
          href={`/book/${it.book.id}`}
          className="font-display text-[18px] sm:text-[20px] font-bold leading-tight text-(--ink) hover:underline"
        >
          {it.book.title}
        </Link>
        <div className="text-[14px] text-(--ink-4) mt-0.5">
          {it.book.author}
        </div>
        {a.reason && (
          <p className="m-0 mt-3 max-w-[60ch] font-display font-medium text-[16px] leading-normal text-(--ink-2) text-pretty">
            “{a.reason}”
          </p>
        )}
        <p className="m-0 mt-3 text-[14px] text-(--ink-3) tabular-nums">
          Parou em <strong className="text-(--ink)">{a.percent}%</strong>
          {a.total ? `, na página ${a.page} de ${a.total}` : ""}
        </p>
        <p className="m-0 mt-0.5 text-[13px] text-(--ink-4) tabular-nums">
          {[a.at, spent].filter(Boolean).join(", ")}
        </p>
      </div>
      <div className="col-start-2 sm:col-start-3 text-[13px] text-(--ink-4)">
        {!a.again ? (
          "Sem planos de voltar"
        ) : isOwner ? (
          <BackToPile bookId={it.book.id} />
        ) : (
          "Pretende voltar"
        )}
      </div>
    </article>
  );
}

function useSearch(
  committed: string,
  submit: (term: string, mode: "push" | "replace") => void,
) {
  const [query, setQuery] = useState(committed);
  const [sent, setSent] = useState(committed);
  const [seen, setSeen] = useState(committed);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  if (committed !== seen) {
    setSeen(committed);
    if (committed !== sent) {
      setSent(committed);
      setQuery(committed);
    }
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  const send = (value: string) => {
    clearTimeout(timer.current);
    const term = value.trim();
    if (term === sent) return;
    setSent(term);
    submit(term, sent ? "replace" : "push");
  };

  return {
    query,
    type: (value: string) => {
      setQuery(value);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => send(value), SEARCH_DELAY_MS);
    },
    submitNow: () => send(query),
    clear: () => {
      setQuery("");
      send("");
    },
  };
}

export default function EstanteTab({
  data,
  shelf,
  tags,
  status,
  tag,
  search,
  sort,
  handle,
  isOwner,
  preview,
  pile,
}: {
  data: ShelfPage;
  shelf: Record<Status, number>;
  tags: Tags;
  status: Status;
  tag: string | null;
  search: string;
  sort: ShelfSort;
  handle: string;
  isOwner: boolean;
  preview: boolean;
  pile: PileItem[] | null;
}) {
  const { shown, pending, apply, pager, list } = useFilters(handle, {
    tab: "estante",
    status,
    tag,
    busca: search,
    ordem: sort === "recent" ? undefined : sort,
    visitante: preview ? "1" : undefined,
  });
  const box = useSearch(search, (busca, mode) => apply({ busca }, mode));
  const total = Object.values(shelf).reduce((sum, n) => sum + n, 0);
  const searching = Boolean(shown.busca);
  const activeTag = tags.find((t) => t.id === shown.tag) ?? null;
  const visibleTags = tags.filter((t) => t.count > 0 || isOwner);
  const { items } = data;
  const abandoned = !search && !tag && status === "ABANDONED";

  return (
    <>
      {total > 0 && (
        <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
          <form
            role="search"
            className="relative flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              box.submitNow();
            }}
          >
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-(--ink-4) pointer-events-none"
              aria-hidden
            />
            <input
              type="search"
              aria-label="Buscar na estante"
              enterKeyHint="search"
              value={box.query}
              onChange={(e) => box.type(e.target.value)}
              placeholder={`Buscar entre ${total} ${total === 1 ? "livro" : "livros"} por título ou autor`}
              className="w-full h-10 rounded-full border-[1.5px] border-[rgba(var(--ink-rgb),0.14)] bg-(--cream-card) pl-10 pr-9 text-[14px] text-(--ink-2) outline-none focus:border-(--ink-3) placeholder:text-(--ink-4) [&::-webkit-search-cancel-button]:hidden"
            />
            {box.query && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={box.clear}
                className="absolute right-2 top-1/2 -translate-y-1/2 size-7 rounded-full flex items-center justify-center text-(--ink-4) hover:text-(--ink-2) cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </form>
          <FilterSelect
            label="Ordenar"
            className="sm:w-60"
            value={shown.ordem ?? "recent"}
            options={SORTS}
            onChange={(id) =>
              apply({ ordem: id === "recent" ? undefined : id })
            }
          />
        </div>
      )}
      {!searching && (visibleTags.length > 0 || isOwner) && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="tabular-nums text-[12px] text-(--ink-4) mr-1">
            Tags
          </span>
          {visibleTags.map((t) => {
            const active = activeTag?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => apply({ tag: active ? null : t.id })}
                className="cursor-pointer"
              >
                <TagChip
                  name={t.name}
                  color={t.color}
                  isPrivate={t.private}
                  active={active}
                >
                  <span
                    className={cn(
                      "tabular-nums text-[12px]",
                      active ? "text-(--yellow-soft)" : "text-(--ink-4)",
                    )}
                  >
                    {t.count}
                  </span>
                </TagChip>
              </button>
            );
          })}
          {isOwner && <ManageTags tags={tags} />}
        </div>
      )}
      {searching || activeTag ? (
        <div
          role="status"
          className="mb-[22px] flex items-center gap-3 min-h-8 text-[14px] text-(--ink-3)"
        >
          {pending ? (
            "Procurando…"
          ) : searching ? (
            <span>
              {data.total} {data.total === 1 ? "resultado" : "resultados"} em
              toda a estante
            </span>
          ) : (
            <>
              <span>
                {data.total} {data.total === 1 ? "livro" : "livros"} com a tag{" "}
                <strong className="text-(--ink-2)">{activeTag!.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => apply({ tag: null })}
                className="text-[13px] border-b border-(--ink-4) pb-px cursor-pointer hover:text-(--ink)"
              >
                Limpar filtro
              </button>
            </>
          )}
        </div>
      ) : (
        <Chips
          value={shown.status!}
          onChange={(id) => apply({ status: id, tag: null })}
          options={FILTERS.map((f) => ({ ...f, count: shelf[f.id] }))}
        />
      )}
      {isOwner && !searching && !activeTag && shown.status === "WANT" && (
        <div className="-mt-2 mb-5">
          <PileDraw
            key={pile ? "preloaded" : "on-demand"}
            size={shelf.WANT}
            preloaded={pile}
            tags={tags}
          />
        </div>
      )}
      <div {...list}>
        {items.length === 0 ? (
          <EmptyShelf>
            {search
              ? `Nada na estante com “${search}”.`
              : tag
                ? "Nenhum livro da estante com essa tag."
                : EMPTY[status][isOwner ? "owner" : "visitor"]}
          </EmptyShelf>
        ) : abandoned ? (
          <div>
            {items.map((it) => (
              <AbandonedRow key={it.book.id} it={it} isOwner={isOwner} />
            ))}
          </div>
        ) : (
          <ShelfGrid>
            {items.map((it) => (
              <CoverTile
                key={it.book.id}
                it={it}
                withStatus={Boolean(search)}
              />
            ))}
          </ShelfGrid>
        )}
        <Pager page={data.page} pages={data.pages} {...pager} />
      </div>
    </>
  );
}
