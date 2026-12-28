import type { Metadata } from "next";
import { EmptyShelf } from "@/components/shared/shelf";
import Link from "next/link";
import { requireSession } from "@/lib/session";
import { getMyTickets } from "@/lib/queries/support";
import SupportShell from "@/components/support/shell";
import TicketRow from "@/components/support/ticket-row";

export const metadata: Metadata = { title: "Suporte" };

export default async function SupportPage() {
  const session = await requireSession();
  const tickets = await getMyTickets(session.user.id);

  return (
    <SupportShell
      title="Suporte"
      aside={
        <Link
          prefetch={false}
          href="/suporte/novo"
          className="h-10.5 px-4.5 rounded-full bg-(--ink-2) text-(--yellow) text-[14px] font-semibold inline-flex items-center gap-2 self-start sm:self-auto hover:bg-(--ink)"
        >
          + Novo ticket
        </Link>
      }
    >
      <p className="m-0 -mt-2 mb-6 text-[14px] text-(--ink-3) max-w-140 leading-[1.55]">
        Achou um problema, um livro com dado errado ou tem uma ideia? Abra um
        ticket e converse direto com a gente por aqui.
      </p>
      {tickets.length === 0 ? (
        <EmptyShelf title="Nenhum ticket ainda">
          Quando você abrir um, a conversa aparece aqui.
        </EmptyShelf>
      ) : (
        <div className="rounded-[22px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) overflow-hidden">
          {tickets.map((t) => (
            <TicketRow key={t.id} t={t} href={`/suporte/${t.id}`} />
          ))}
        </div>
      )}
    </SupportShell>
  );
}
