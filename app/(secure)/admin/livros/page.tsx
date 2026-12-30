import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import HideBookToggle from "@/components/admin/hide-book-toggle";
import BookCover from "@/components/shared/book-cover";
import { control } from "@/components/shared/form";
import Pager, { pageIndex } from "@/components/support/pager";
import SupportShell from "@/components/support/shell";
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

const SEARCH = "Buscar por título, autor ou ISBN";

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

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
  const href = (to: { ver?: string; p?: number }) => {
    const params = Object.entries({ ver: tab, q, p: 0, ...to }).filter(
      ([, value]) => value,
    );
    return `/admin/livros?${new URLSearchParams(params.map(([k, v]) => [k, String(v)]))}`;
  };
  const { items, total } = await getAdminBooks({ query: q, filter, page });
  if (!items.length && page > 0) redirect(href({}));

  return (
    <SupportShell title="Livros">
      <p className="m-0 mb-5 max-w-150 text-[14px] leading-[1.6] text-(--ink-3)">
        Um livro oculto some da busca, da home e das listas, e a página dele
        deixa de abrir para os leitores.
      </p>

      <nav aria-label="Quais livros" className="flex flex-wrap gap-1.5 mb-4">
        {Object.entries(FILTERS).map(([id, f]) => (
          <Link
            key={id}
            prefetch={false}
            href={href({ ver: id })}
            aria-current={id === tab ? "page" : undefined}
            className={cn(
              "h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center whitespace-nowrap transition-colors",
              id === tab
                ? "bg-(--ink-2) text-(--yellow)"
                : "text-(--ink-2) hover:bg-(--yellow-soft)",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <form key={`${tab}-${q}`} className="flex gap-2 mb-4" role="search">
        <input type="hidden" name="ver" value={tab} />
        <input
          name="q"
          defaultValue={q}
          placeholder={SEARCH}
          aria-label={SEARCH}
          className={`${control} h-11 flex-1 min-w-0`}
        />
        <button
          type="submit"
          className="h-11 px-5 rounded-full bg-(--ink-2) text-(--yellow) text-[14px] font-semibold cursor-pointer hover:bg-(--ink)"
        >
          Buscar
        </button>
      </form>

      <p className="m-0 mb-3 tabular-nums text-[12px] text-(--ink-4)">
        {plural(total, "livro", "livros")}
        {q && ` para “${q}”`}
      </p>

      {items.length === 0 ? (
        <p className="text-[14px] text-(--ink-3)">
          {q ? "Nenhum livro encontrado." : empty}
        </p>
      ) : (
        <ul className="m-0 p-0 list-none rounded-[22px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) overflow-hidden">
          {items.map((b) => (
            <li
              key={b.id}
              className="flex items-start gap-3.5 px-4 sm:px-5 py-4 border-b border-(--rule) last:border-b-0"
            >
              <BookCover
                book={b.cover}
                size="sm"
                sizes="44px"
                style={{ width: 44, height: 66, flexShrink: 0 }}
              />
              <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link
                      prefetch={false}
                      href={`/book/${b.id}`}
                      className="text-[14px] font-semibold text-(--ink) wrap-anywhere hover:underline"
                    >
                      {b.title}
                    </Link>
                    {b.hidden && (
                      <span className="text-[12px] bg-(--ink-2) text-(--yellow) px-1.5 py-px rounded">
                        oculto
                      </span>
                    )}
                    {b.badIsbn && (
                      <span className="text-[12px] bg-red-700 text-white px-1.5 py-px rounded">
                        ISBN inválido
                      </span>
                    )}
                    {b.openReports > 0 && (
                      <Link
                        prefetch={false}
                        href="/admin/denuncias"
                        className="text-[12px] bg-(--yellow) text-(--ink) px-1.5 py-px rounded hover:underline"
                      >
                        {plural(
                          b.openReports,
                          "denúncia aberta",
                          "denúncias abertas",
                        )}
                      </Link>
                    )}
                  </div>
                  <div className="mt-0.5 text-[13px] text-(--ink-3) wrap-anywhere">
                    {[b.author, b.edition].filter(Boolean).join(", ")}
                  </div>
                  <div className="mt-0.5 tabular-nums text-[12px] text-(--ink-4) wrap-anywhere">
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
                  className="h-9 shrink-0 self-start"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / ADMIN_BOOKS_PAGE)}
        href={(n) => href({ p: n })}
      />
    </SupportShell>
  );
}
