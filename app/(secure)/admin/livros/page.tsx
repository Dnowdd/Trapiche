import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import HideBookToggle from "@/components/admin/hide-book-toggle";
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
import { EmptyShelf } from "@/components/shared/shelf";
import Pager, { pageIndex } from "@/components/support/pager";
import { ADMIN_BOOKS_PAGE, getAdminBooks } from "@/lib/queries/manual-books";
import { isAdmin } from "@/lib/queries/reports";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Livros" };

const FILTERS = {
  leitores: {
    filter: "readers",
    label: "Cadastrados por leitores",
    empty: "Nenhum leitor cadastrou livros ainda.",
  },
  ocultos: {
    filter: "hidden",
    label: "Ocultos",
    empty: "Nenhum livro oculto.",
  },
  todos: {
    filter: "all",
    label: "Todos",
    empty: "Nenhum livro salvo ainda.",
  },
} as const;

export default async function AdminBooks({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string; q?: string; p?: string }>;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const sp = await searchParams;
  const tab = (
    sp.ver && Object.hasOwn(FILTERS, sp.ver) ? sp.ver : "leitores"
  ) as keyof typeof FILTERS;
  const { filter, empty } = FILTERS[tab];
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = pageIndex(sp.p);
  const href = (to: { ver?: string; q?: string; p?: number }) => {
    const params = Object.entries({ ver: tab, q, p: 0, ...to }).filter(
      ([, value]) => value,
    );
    return `/admin/livros?${new URLSearchParams(params.map(([k, v]) => [k, String(v)]))}`;
  };
  const { items, total } = await getAdminBooks({ query: q, filter, page });
  if (!items.length && page > 0) redirect(href({}));

  return (
    <AdminPage
      title="Livros"
      description="Um livro oculto some da busca, da home e das listas, e a página dele deixa de abrir para os leitores."
    >
      <Tabs
        label="Quais livros"
        items={Object.entries(FILTERS).map(([id, f]) => ({
          href: href({ ver: id }),
          label: f.label,
          active: id === tab,
        }))}
      />
      <SearchBar
        placeholder="Buscar por título, autor ou ISBN"
        query={q}
        keep={{ ver: tab }}
        clearHref={href({ q: "" })}
      />

      {items.length === 0 ? (
        q ? (
          <p className="text-[14px] text-(--ink-3)">
            Nenhum livro com “{q}” nesta aba.
          </p>
        ) : (
          <EmptyShelf title="Nada por aqui">{empty}</EmptyShelf>
        )
      ) : (
        <>
          <ResultCount query={q}>
            {plural(total, "livro", "livros")}
          </ResultCount>
          <Rows>
            {items.map((b) => (
              <li key={b.id} className={cn(row, "flex items-start gap-4")}>
                <BookCover
                  book={b.cover}
                  size="sm"
                  sizes="52px"
                  style={{ width: 52, height: 78, flexShrink: 0 }}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link
                        prefetch={false}
                        href={`/book/${b.id}`}
                        className="text-[15px] font-semibold text-(--ink) wrap-anywhere hover:underline"
                      >
                        {b.title}
                      </Link>
                      {b.hidden && <Tag tone="ink">oculto</Tag>}
                      {b.badIsbn && <Tag tone="danger">ISBN inválido</Tag>}
                      {b.openReports > 0 && (
                        <Link
                          prefetch={false}
                          href="/admin/denuncias"
                          className="hover:underline"
                        >
                          <Tag tone="yellow">
                            {plural(
                              b.openReports,
                              "denúncia aberta",
                              "denúncias abertas",
                            )}
                          </Tag>
                        </Link>
                      )}
                    </div>
                    <div className="mt-0.5 text-[14px] text-(--ink-3) wrap-anywhere">
                      {[b.author, b.edition].filter(Boolean).join(", ")}
                    </div>
                    <div className="mt-1 text-[13px] text-(--ink-4) tabular-nums wrap-anywhere">
                      {b.isbn ? `ISBN ${b.isbn}` : "Sem ISBN"}, na estante de{" "}
                      {plural(b.readers, "leitor", "leitores")}
                      {b.addedBy && (
                        <>
                          , cadastrado por{" "}
                          <Link
                            prefetch={false}
                            href={`/u/${b.addedBy.handle}`}
                            className="hover:text-(--ink-2) hover:underline"
                          >
                            @{b.addedBy.handle}
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                  <HideBookToggle
                    bookId={b.id}
                    title={b.title}
                    hidden={b.hidden}
                    className="h-9 shrink-0 self-start text-[13px] sm:self-center"
                  />
                </div>
              </li>
            ))}
          </Rows>
        </>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / ADMIN_BOOKS_PAGE)}
        href={(n) => href({ p: n })}
      />
    </AdminPage>
  );
}
