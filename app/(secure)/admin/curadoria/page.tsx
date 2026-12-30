import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PickToggle from "@/components/admin/pick-toggle";
import BookCover from "@/components/shared/book-cover";
import { control } from "@/components/shared/form";
import Pager, { pageIndex } from "@/components/support/pager";
import SupportShell from "@/components/support/shell";
import { HOME_PICKS_MAX, HOME_SHOWS, type PickKind } from "@/lib/home-picks";
import {
  countPicks,
  CURATION_PAGE,
  getCandidates,
} from "@/lib/queries/curation";
import { isAdmin } from "@/lib/queries/reports";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Curadoria da home" };

const KINDS: Record<
  string,
  {
    kind: PickKind;
    label: string;
    automatic: string;
    search: string;
    empty: string;
  }
> = {
  resenhas: {
    kind: "review",
    label: "Resenhas",
    automatic: "as mais recentes",
    search: "Buscar por livro, texto ou leitor",
    empty: "Nenhuma resenha encontrada.",
  },
  listas: {
    kind: "list",
    label: "Listas",
    automatic: "as mais seguidas",
    search: "Buscar por título ou dono da lista",
    empty: "Nenhuma lista pública encontrada.",
  },
  livros: {
    kind: "book",
    label: "Livros",
    automatic: "os que estão em mais estantes",
    search: "Buscar por título, autor ou ISBN",
    empty:
      "Nenhum livro encontrado. Aqui só entram livros que alguém já guardou no Trapiche.",
  },
};

const pill =
  "h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors";

export default async function AdminCuration({
  searchParams,
}: {
  searchParams: Promise<{
    tipo?: string;
    ver?: string;
    q?: string;
    p?: string;
  }>;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const sp = await searchParams;
  const tab = sp.tipo && Object.hasOwn(KINDS, sp.tipo) ? sp.tipo : "resenhas";
  const { kind, automatic, search, empty } = KINDS[tab];
  const picked = sp.ver === "selecionados";
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = pageIndex(sp.p);
  const href = (to: {
    tipo?: string;
    ver?: string;
    q?: string;
    p?: number;
  }) => {
    const next = {
      tipo: tab,
      ver: picked ? "selecionados" : "",
      q,
      p: 0,
      ...to,
    };
    const params = Object.entries(next).filter(([, value]) => value);
    return `/admin/curadoria?${new URLSearchParams(params.map(([k, v]) => [k, String(v)]))}`;
  };

  const [counts, { items, total }] = await Promise.all([
    countPicks(),
    getCandidates({ kind, query: q, picked, page }),
  ]);
  if (!items.length && page > 0) redirect(href({}));
  const chosen = counts[kind];
  const shown = HOME_SHOWS[kind];

  return (
    <SupportShell title="Curadoria da home">
      <p className="m-0 mb-5 max-w-150 text-[14px] leading-[1.6] text-(--ink-3)">
        Selecione até {HOME_PICKS_MAX} de cada tipo. A home sorteia entre os
        selecionados e troca o sorteio todo dia.
      </p>

      <nav
        aria-label="O que selecionar"
        className="flex flex-wrap gap-1.5 mb-4"
      >
        {Object.entries(KINDS).map(([id, k]) => (
          <Link
            key={id}
            prefetch={false}
            href={href({ tipo: id, q: "" })}
            aria-current={id === tab ? "page" : undefined}
            className={cn(
              pill,
              id === tab
                ? "bg-(--ink-2) text-(--yellow)"
                : "text-(--ink-2) hover:bg-(--yellow-soft)",
            )}
          >
            {k.label}
            <span className="tabular-nums font-normal opacity-75">
              {counts[k.kind]}/{HOME_PICKS_MAX}
            </span>
          </Link>
        ))}
      </nav>

      <p
        className="m-0 mb-5 rounded-[14px] bg-(--yellow-soft) px-4 py-3 text-[14px] leading-normal text-(--ink-2)"
        aria-live="polite"
      >
        {chosen === 0
          ? `Nada selecionado: a home mostra ${automatic}, sem sorteio.`
          : chosen <= shown
            ? `${chosen} de até ${shown} por dia: a home mostra ${chosen === 1 ? "só esse item" : "sempre esses"}. Com mais de ${shown}, o sorteio começa a variar.`
            : `A home sorteia ${shown} dos ${chosen} selecionados por dia.`}
      </p>

      <form
        key={`${tab}-${picked}-${q}`}
        className="flex gap-2 mb-4"
        role="search"
      >
        <input type="hidden" name="tipo" value={tab} />
        {picked && <input type="hidden" name="ver" value="selecionados" />}
        <input
          name="q"
          defaultValue={q}
          placeholder={search}
          aria-label={search}
          className={`${control} h-11 flex-1 min-w-0`}
        />
        <button
          type="submit"
          className="h-11 px-5 rounded-full bg-(--ink-2) text-(--yellow) text-[14px] font-semibold cursor-pointer hover:bg-(--ink)"
        >
          Buscar
        </button>
      </form>

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex gap-1.5">
          {[
            { on: !picked, ver: "", label: "Todos" },
            { on: picked, ver: "selecionados", label: "Selecionados" },
          ].map((o) => (
            <Link
              key={o.label}
              prefetch={false}
              href={href({ ver: o.ver })}
              aria-current={o.on ? "true" : undefined}
              className={cn(
                pill,
                "h-8 border",
                o.on
                  ? "border-(--ink-2) bg-(--yellow-soft) text-(--ink)"
                  : "border-[rgba(var(--ink-rgb),0.15)] text-(--ink-3) hover:bg-(--yellow-soft)",
              )}
            >
              {o.label}
            </Link>
          ))}
        </div>
        <span className="tabular-nums text-[12px] text-(--ink-4)">
          {total.toLocaleString("pt-BR")}{" "}
          {total === 1 ? "resultado" : "resultados"}
          {q && ` para “${q}”`}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-[14px] text-(--ink-3)">
          {picked && !q ? "Nada selecionado ainda." : empty}
        </p>
      ) : (
        <ul className="m-0 p-0 list-none rounded-[22px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) overflow-hidden">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-3.5 px-4 sm:px-5 py-4 border-b border-(--rule) last:border-b-0"
            >
              {item.cover && (
                <BookCover
                  book={item.cover}
                  size="sm"
                  sizes="44px"
                  style={{ width: 44, height: 66, flexShrink: 0 }}
                />
              )}
              <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link
                      prefetch={false}
                      href={item.href}
                      className="text-[14px] font-semibold text-(--ink) wrap-anywhere hover:underline"
                    >
                      {item.title}
                    </Link>
                    {item.today && (
                      <span className="text-[12px] bg-(--yellow) text-(--ink) px-1.5 py-px rounded">
                        na home hoje
                      </span>
                    )}
                    {!item.available && (
                      <span className="text-[12px] bg-red-700 text-white px-1.5 py-px rounded">
                        fora do ar, não aparece
                      </span>
                    )}
                    {item.spoiler && (
                      <span className="text-[12px] border border-[rgba(var(--ink-rgb),0.2)] text-(--ink-3) px-1.5 py-px rounded">
                        spoiler
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 tabular-nums text-[12px] text-(--ink-4) wrap-anywhere">
                    {item.detail}
                  </div>
                  {item.text && (
                    <p className="m-0 mt-1.5 text-[13px] leading-[1.55] text-(--ink-3) line-clamp-3 whitespace-pre-line wrap-anywhere">
                      {item.text}
                    </p>
                  )}
                </div>
                <PickToggle
                  kind={kind}
                  id={item.id}
                  title={item.title}
                  picked={item.picked}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / CURATION_PAGE)}
        href={(n) => href({ p: n })}
      />
    </SupportShell>
  );
}
