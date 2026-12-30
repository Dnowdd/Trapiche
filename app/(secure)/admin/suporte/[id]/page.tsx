import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { assistantEnabled } from "@/lib/assistant/config";
import { isAdmin } from "@/lib/queries/reports";
import { getTicket, markTicketRead } from "@/lib/queries/support";
import { fmtJoined } from "@/lib/dates";
import { CategoryTag } from "@/components/admin/ticket-row";
import { AdminPage, plural, Tag } from "@/components/admin/ui";
import Avatar from "@/components/shared/avatar";
import ReadSignal from "@/components/notifications/read-signal";
import ChatThread from "@/components/support/chat-thread";

export const metadata: Metadata = { title: "Ticket de suporte" };

export default async function StaffTicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const ticket = await getTicket(id);
  if (!ticket) notFound();
  const staff = ticket.user.id !== session.user.id;
  await markTicketRead(ticket.id, session.user.id, staff, ticket.messages);
  const u = ticket.user;
  const facts = [
    { label: "E-mail", value: u.email },
    { label: "Conta criada", value: fmtJoined(u.createdAt) },
    { label: "Na estante", value: plural(u._count.shelf, "livro", "livros") },
    {
      label: "Já abriu",
      value: plural(u._count.supportTickets, "ticket", "tickets"),
    },
  ];

  return (
    <AdminPage
      title={ticket.subject}
      back={{ href: "/admin/suporte", label: "Tickets" }}
      description={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <CategoryTag category={ticket.category} />
          Ticket #{ticket.number}, aberto em {ticket.opened}
        </span>
      }
    >
      <ReadSignal />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_250px]">
        <ChatThread
          ticketId={ticket.id}
          initialMessages={ticket.messages}
          initialStatus={ticket.status}
          viewerId={session.user.id}
          staffView={staff}
          writer={staff && assistantEnabled()}
        />
        <aside className="rounded-[18px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) p-5 xl:sticky xl:top-5">
          <div className="flex items-center gap-3">
            <Avatar name={u.name} image={u.image} size={48} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[16px] font-bold text-(--ink)">
                  {u.name}
                </span>
                {u.suspendedAt && <Tag tone="danger">suspensa</Tag>}
              </div>
              <Link
                prefetch={false}
                href={`/u/${u.handle}`}
                className="text-[13px] text-(--ink-4) hover:text-(--ink-2) hover:underline"
              >
                @{u.handle}
              </Link>
            </div>
          </div>
          <dl className="m-0 mt-4 grid grid-cols-2 gap-3 text-[14px] md:max-xl:grid-cols-4 xl:grid-cols-1">
            {facts.map((f) => (
              <div key={f.label} className="min-w-0 first:max-md:col-span-2">
                <dt className="text-[13px] text-(--ink-4)">{f.label}</dt>
                <dd className="m-0 text-(--ink-2) wrap-anywhere">{f.value}</dd>
              </div>
            ))}
          </dl>
          <Link
            prefetch={false}
            href={`/admin/usuarios?${new URLSearchParams({ q: u.handle })}`}
            className="mt-4 inline-block text-[13px] font-semibold text-(--sea) underline-offset-3 hover:underline"
          >
            Gerenciar conta
          </Link>
        </aside>
      </div>
    </AdminPage>
  );
}
