import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { isAdmin } from "@/lib/queries/reports";
import {
  getStaffCounts,
  getStaffTickets,
  TICKETS_PAGE,
} from "@/lib/queries/support";
import Pager, { pageIndex } from "@/components/support/pager";
import SupportShell from "@/components/support/shell";
import TicketRow from "@/components/support/ticket-row";

export const metadata: Metadata = { title: "Tickets de suporte" };

const TABS = [
  { status: "OPEN", label: "Aguardando resposta" },
  { status: "ANSWERED", label: "Aguardando usuário" },
  { status: "CLOSED", label: "Fechados" },
] as const;

const ORDERS = [
  { oldest: false, label: "Mais recentes" },
  { oldest: true, label: "Mais antigos" },
] as const;

export default async function StaffSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; ordem?: string; p?: string }>;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const { status: raw, ordem, p } = await searchParams;
  const status = TABS.find((t) => t.status === raw)?.status ?? "OPEN";
  const oldest = ordem === "antigos";
  const page = pageIndex(p);
  const [tickets, counts] = await Promise.all([
    getStaffTickets(status, { page, oldest }),
    getStaffCounts(),
  ]);
  const total = counts[status];
  const href = (next: { oldest?: boolean; page?: number }) => {
    const params = new URLSearchParams({ status });
    if (next.oldest ?? oldest) params.set("ordem", "antigos");
    if (next.page) params.set("p", String(next.page));
    return `/admin/suporte?${params}`;
  };

  return (
    <SupportShell eyebrow="Administração" title="Tickets de suporte">
      <nav className="flex gap-2 mb-6 flex-wrap">
        {TABS.map((t) => (
          <Link
            prefetch={false}
            key={t.status}
            href={`/admin/suporte?status=${t.status}`}
            aria-current={t.status === status ? "page" : undefined}
            className="group h-9 px-4 inline-flex items-center gap-2 rounded-full border border-[rgba(var(--ink-rgb),0.15)] text-[13px] font-semibold text-(--ink-3) hover:bg-(--yellow-soft) aria-[current=page]:bg-(--ink-2) aria-[current=page]:text-(--yellow) aria-[current=page]:border-(--ink-2)"
          >
            {t.label}
            <span className="font-mono text-[10px] text-(--ink-5) group-aria-[current=page]:text-(--yellow-soft)">
              {counts[t.status]}
            </span>
          </Link>
        ))}
      </nav>
      {total > 1 && (
        <div className="mb-3 flex items-center justify-between gap-3 flex-wrap text-[12px]">
          <span className="font-mono text-[11px] text-(--ink-4)">
            {total.toLocaleString("pt-BR")} tickets
          </span>
          <nav aria-label="Ordem" className="flex gap-3">
            {ORDERS.map((o) => (
              <Link
                prefetch={false}
                key={o.label}
                href={href({ oldest: o.oldest })}
                aria-current={o.oldest === oldest ? "true" : undefined}
                className="text-(--ink-4) hover:text-(--ink-2) aria-[current=true]:font-semibold aria-[current=true]:text-(--ink-2)"
              >
                {o.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
      {tickets.length === 0 ? (
        <p className="text-[14px] text-(--ink-3)">
          {total > 0 ? (
            <>
              Essa página não existe mais.{" "}
              <Link
                prefetch={false}
                href={href({})}
                className="font-semibold text-(--ink-2) underline"
              >
                Voltar ao início da fila
              </Link>
            </>
          ) : status === "OPEN" ? (
            "Nenhum ticket esperando resposta. Caixa zerada!"
          ) : (
            "Nada por aqui."
          )}
        </p>
      ) : (
        <div className="rounded-[18px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) overflow-hidden">
          {tickets.map((t) => (
            <TicketRow
              key={t.id}
              t={t}
              href={`/admin/suporte/${t.id}`}
              staffView
            />
          ))}
        </div>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / TICKETS_PAGE)}
        href={(n) => href({ page: n })}
      />
    </SupportShell>
  );
}
