import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { isAdmin } from "@/lib/queries/reports";
import {
  getStaffCounts,
  getStaffTickets,
  TICKETS_PAGE,
} from "@/lib/queries/support";
import StaffTicketRow from "@/components/admin/ticket-row";
import {
  AdminPage,
  plural,
  ResultCount,
  Rows,
  SearchBar,
  Tabs,
} from "@/components/admin/ui";
import { EmptyShelf } from "@/components/shared/shelf";
import Pager, { pageIndex } from "@/components/support/pager";

export const metadata: Metadata = { title: "Tickets de suporte" };

const TABS = [
  { status: "OPEN", label: "Aguardando resposta" },
  { status: "ANSWERED", label: "Aguardando usuário" },
  { status: "CLOSED", label: "Fechados" },
] as const;

const ORDERS = [
  { ordem: "", label: "Mais recentes" },
  { ordem: "antigos", label: "Mais antigos" },
] as const;

export default async function StaffSupportPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    ordem?: string;
    q?: string;
    p?: string;
  }>;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const sp = await searchParams;
  const status = TABS.find((t) => t.status === sp.status)?.status ?? "OPEN";
  const ordem = sp.ordem === "antigos" ? "antigos" : "";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = pageIndex(sp.p);
  const href = (to: {
    status?: string;
    ordem?: string;
    q?: string;
    p?: number;
  }) => {
    const params = Object.entries({ status, ordem, q, p: 0, ...to }).filter(
      ([, value]) => value,
    );
    return `/admin/suporte?${new URLSearchParams(params.map(([k, v]) => [k, String(v)]))}`;
  };
  const [tickets, counts] = await Promise.all([
    getStaffTickets(status, { page, oldest: ordem === "antigos", query: q }),
    getStaffCounts(q),
  ]);
  if (!tickets.length && page > 0) redirect(href({}));
  const total = counts[status];

  return (
    <AdminPage title="Tickets de suporte">
      <Tabs
        label="Situação dos tickets"
        items={TABS.map((t) => ({
          href: href({ status: t.status }),
          label: t.label,
          active: t.status === status,
          count: counts[t.status],
        }))}
      />
      <SearchBar
        placeholder="Buscar por assunto, mensagem, pessoa ou número"
        query={q}
        keep={{ status, ordem }}
        clearHref={href({ q: "" })}
      />
      {tickets.length === 0 ? (
        q ? (
          <p className="text-[14px] text-(--ink-3)">
            Nenhum ticket com “{q}” nesta aba.
          </p>
        ) : (
          <EmptyShelf
            title={status === "OPEN" ? "Caixa zerada" : "Nada por aqui"}
          >
            {status === "OPEN"
              ? "Nenhum ticket esperando resposta."
              : status === "ANSWERED"
                ? "Nenhuma conversa esperando o usuário."
                : "Nenhum ticket foi fechado ainda."}
          </EmptyShelf>
        )
      ) : (
        <>
          <ResultCount
            query={q}
            aside={
              total > 1 && (
                <nav aria-label="Ordem" className="flex gap-3">
                  {ORDERS.map((o) => (
                    <Link
                      prefetch={false}
                      key={o.label}
                      href={href({ ordem: o.ordem })}
                      aria-current={o.ordem === ordem ? "true" : undefined}
                      className="hover:text-(--ink-2) aria-[current=true]:font-semibold aria-[current=true]:text-(--ink-2)"
                    >
                      {o.label}
                    </Link>
                  ))}
                </nav>
              )
            }
          >
            {plural(total, "ticket", "tickets")}
          </ResultCount>
          <Rows>
            {tickets.map((t) => (
              <StaffTicketRow key={t.id} t={t} />
            ))}
          </Rows>
        </>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / TICKETS_PAGE)}
        href={(n) => href({ p: n })}
      />
    </AdminPage>
  );
}
