import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PickToggle from "@/components/admin/pick-toggle";
import {
  AdminPage,
  plural,
  ResultCount,
  row,
  Rows,
  SearchBar,
  Tabs,
  Tag,
} from "@/components/admin/ui";
import BookCover from "@/components/shared/book-cover";
import Pager, { pageIndex } from "@/components/support/pager";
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
    <AdminPage
      title="Curadoria da home"
      description={`Selecione até ${HOME_PICKS_MAX} de cada tipo. A home sorteia entre os selecionados e troca o sorteio todo dia.`}
    >
      <Tabs
        label="O que selecionar"
        items={Object.entries(KINDS).map(([id, k]) => ({
          href: href({ tipo: id, q: "" }),
          label: k.label,
          active: id === tab,
          count: `${counts[k.kind]}/${HOME_PICKS_MAX}`,
        }))}
      />

      <div
        className="mb-5 rounded-2xl bg-(--yellow-soft) px-4 py-3.5"
        aria-live="polite"
      >
        <p className="m-0 text-[14px] leading-normal text-(--ink-2)">
          {chosen === 0
            ? `Nada selecionado: a home mostra ${automatic}, sem sorteio.`
            : chosen <= shown
              ? `${chosen} de até ${shown} por dia: a home mostra ${chosen === 1 ? "só esse item" : "sempre esses"}. Com mais de ${shown}, o sorteio começa a variar.`
              : `A home sorteia ${shown} dos ${chosen} selecionados por dia.`}
        </p>
        <div
          aria-hidden
          className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[rgba(var(--ink-rgb),0.12)]"
        >
          <div
            className="h-full rounded-full bg-(--sea) transition-[width] duration-300"
            style={{ width: `${(100 * chosen) / HOME_PICKS_MAX}%` }}
          />
        </div>
      </div>

      <SearchBar
        placeholder={search}
        query={q}
        keep={{ tipo: tab, ver: picked ? "selecionados" : "" }}
        clearHref={href({ q: "" })}
      />

      <ResultCount
        query={q}
        aside={
          <nav aria-label="Filtro" className="flex gap-3">
            {[
              { on: !picked, ver: "", label: "Todos" },
              { on: picked, ver: "selecionados", label: "Só os selecionados" },
            ].map((o) => (
              <Link
                key={o.label}
                prefetch={false}
                href={href({ ver: o.ver })}
                aria-current={o.on ? "true" : undefined}
                className="hover:text-(--ink-2) aria-[current=true]:font-semibold aria-[current=true]:text-(--ink-2)"
              >
                {o.label}
              </Link>
            ))}
          </nav>
        }
      >
        {plural(total, "resultado", "resultados")}
      </ResultCount>

      {items.length === 0 ? (
        <p className="text-[14px] text-(--ink-3)">
          {picked && !q ? "Nada selecionado ainda." : empty}
        </p>
      ) : (
        <Rows>
          {items.map((item) => (
            <li key={item.id} className={cn(row, "flex items-start gap-4")}>
              {item.cover && (
                <BookCover
                  book={item.cover}
                  size="sm"
                  sizes="52px"
                  style={{ width: 52, height: 78, flexShrink: 0 }}
                />
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link
                      prefetch={false}
                      href={item.href}
                      className="text-[15px] font-semibold text-(--ink) wrap-anywhere hover:underline"
                    >
                      {item.title}
                    </Link>
                    {item.today && <Tag tone="yellow">na home hoje</Tag>}
                    {!item.available && (
                      <Tag tone="danger">fora do ar, não aparece</Tag>
                    )}
                    {item.spoiler && <Tag>spoiler</Tag>}
                  </div>
                  <div className="mt-0.5 text-[13px] text-(--ink-4) tabular-nums wrap-anywhere">
                    {item.detail}
                  </div>
                  {item.text && (
                    <p className="m-0 mt-2 line-clamp-3 max-w-170 text-[14px] leading-[1.55] whitespace-pre-line text-(--ink-3) wrap-anywhere">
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
        </Rows>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / CURATION_PAGE)}
        href={(n) => href({ p: n })}
      />
    </AdminPage>
  );
}
