import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Plus, Search } from "lucide-react";
import DismissMiss from "@/components/admin/dismiss-miss";
import {
  AdminPage,
  plural,
  ResultCount,
  row,
  Rows,
} from "@/components/admin/ui";
import { EmptyShelf } from "@/components/shared/shelf";
import Pager, { pageIndex } from "@/components/support/pager";
import { getSearchMisses, MISSES_PAGE } from "@/lib/queries/admin";
import { isAdmin } from "@/lib/queries/reports";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Buscas sem resultado" };

const action =
  "inline-flex h-9 items-center gap-1.5 rounded-full border border-[rgba(var(--ink-rgb),0.18)] px-3.5 text-[13px] font-semibold text-(--ink-2) transition-colors hover:bg-(--yellow-soft)";

export default async function AdminSearchMisses({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const page = pageIndex((await searchParams).p);
  const { items, total } = await getSearchMisses(page);
  if (!items.length && page > 0) redirect("/admin/buscas");
  const addHref = (term: string, label: string) =>
    `/livro/novo?${new URLSearchParams(/^97[89]\d{10}$/.test(term) ? { isbn: term } : { titulo: label })}`;

  return (
    <AdminPage
      title="Buscas sem resultado"
      description="O que as pessoas procuraram e não acharam, do mais buscado para o menos. Não guardamos quem buscou. Cada item some depois de 90 dias sem novas buscas."
    >
      {items.length === 0 ? (
        <EmptyShelf title="Tudo encontrado">
          Nenhuma busca ficou sem resultado.
        </EmptyShelf>
      ) : (
        <>
          <ResultCount>{plural(total, "busca", "buscas")}</ResultCount>
          <Rows>
            {items.map((m) => (
              <li
                key={m.term}
                className={cn(
                  row,
                  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto_auto]",
                )}
              >
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-(--ink) wrap-break-word">
                    {m.label}
                  </div>
                  <div className="mt-0.5 text-[13px] text-(--ink-4) tabular-nums">
                    <strong className="text-(--ink-2)">
                      {plural(m.count, "vez", "vezes")}
                    </strong>
                    , a última {m.last}
                  </div>
                </div>
                <div className="flex gap-2 max-sm:order-last max-sm:col-span-2">
                  <Link
                    prefetch={false}
                    href={`/search?${new URLSearchParams({ q: m.label })}`}
                    className={action}
                  >
                    <Search size={14} aria-hidden />
                    Buscar de novo
                  </Link>
                  <Link
                    prefetch={false}
                    href={addHref(m.term, m.label)}
                    className={action}
                  >
                    <Plus size={14} aria-hidden />
                    Cadastrar livro
                  </Link>
                </div>
                <DismissMiss term={m.term} label={m.label} />
              </li>
            ))}
          </Rows>
        </>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / MISSES_PAGE)}
        href={(n) => `/admin/buscas?p=${n}`}
      />
    </AdminPage>
  );
}
