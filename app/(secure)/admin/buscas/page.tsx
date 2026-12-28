import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import DismissMiss from "@/components/admin/dismiss-miss";
import Pager, { pageIndex } from "@/components/support/pager";
import SupportShell from "@/components/support/shell";
import { getSearchMisses, MISSES_PAGE } from "@/lib/queries/admin";
import { isAdmin } from "@/lib/queries/reports";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Buscas sem resultado" };

const action = "text-[12px] font-semibold text-(--ink-2) hover:underline";

export default async function AdminSearchMisses({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const page = pageIndex((await searchParams).p);
  const { items, total } = await getSearchMisses(page);
  const addHref = (term: string, label: string) =>
    `/livro/novo?${new URLSearchParams(/^97[89]\d{10}$/.test(term) ? { isbn: term } : { titulo: label })}`;

  return (
    <SupportShell eyebrow="Administração" title="Buscas sem resultado">
      <p className="m-0 mb-5 text-[14px] leading-[1.6] text-(--ink-3)">
        O que as pessoas procuraram e não acharam, do mais buscado para o menos.
        Não guardamos quem buscou. Cada item some depois de 90 dias sem novas
        buscas.
      </p>
      {items.length === 0 ? (
        <p className="text-[14px] text-(--ink-3)">
          Nenhuma busca ficou sem resultado.
        </p>
      ) : (
        <ul className="m-0 p-0 list-none rounded-[18px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) overflow-hidden">
          {items.map((m) => (
            <li
              key={m.term}
              className="flex items-center gap-3 px-4 sm:px-5 py-3 border-b border-(--rule) last:border-b-0"
            >
              <span className="w-10 shrink-0 text-[20px] font-extrabold text-(--ink) tabular-nums">
                {m.count}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-semibold text-(--ink) wrap-break-word">
                  {m.label}
                </div>
                <div className="font-mono text-[10.5px] text-(--ink-4)">
                  última vez {m.last}
                </div>
              </div>
              <div className="shrink-0 flex flex-col sm:flex-row items-end sm:items-center gap-x-4 gap-y-1">
                <Link
                  prefetch={false}
                  href={`/search?${new URLSearchParams({ q: m.label })}`}
                  className={action}
                >
                  Buscar
                </Link>
                <Link
                  prefetch={false}
                  href={addHref(m.term, m.label)}
                  className={action}
                >
                  Cadastrar
                </Link>
              </div>
              <DismissMiss term={m.term} label={m.label} />
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / MISSES_PAGE)}
        href={(n) => `/admin/buscas?p=${n}`}
      />
    </SupportShell>
  );
}
