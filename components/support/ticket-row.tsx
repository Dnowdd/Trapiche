import Link from "next/link";
import { TICKET_CATEGORIES } from "@/lib/support";
import type { TicketSummary } from "@/lib/queries/support";
import StatusBadge from "./status-badge";

export default function TicketRow({
  t,
  href,
}: {
  t: TicketSummary;
  href: string;
}) {
  return (
    <Link
      prefetch={false}
      href={href}
      className="group flex gap-3.5 items-start px-4 sm:px-5 py-4 border-b border-(--rule) last:border-b-0 transition-colors duration-150 hover:bg-(--yellow-soft)"
    >
      <span className="mt-0.5 w-9 h-9 shrink-0 rounded-full bg-(--cream-deep) flex items-center justify-center tabular-nums text-[12px] font-semibold text-(--ink-3)">
        #{t.number}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          {t.unread && (
            <span
              aria-label="Mensagem nova"
              className="w-2 h-2 rounded-full bg-[#c4552b] shrink-0"
            />
          )}
          <span
            className={`text-[16px] tracking-[-0.005em] text-(--ink) truncate ${t.unread ? "font-bold" : "font-semibold"}`}
          >
            {t.subject}
          </span>
        </div>
        <div className="mt-1 tabular-nums text-[12px] text-(--ink-4) flex gap-x-3.5 gap-y-0.5 flex-wrap">
          <span>{TICKET_CATEGORIES[t.category]}</span>
          <span>
            {t.messages} {t.messages === 1 ? "mensagem" : "mensagens"}
          </span>
          <span>{t.updated}</span>
        </div>
      </div>
      <StatusBadge status={t.status} className="hidden sm:inline-flex" />
    </Link>
  );
}
