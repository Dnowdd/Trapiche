import Link from "next/link";
import {
  BookOpen,
  Bug,
  KeyRound,
  Lightbulb,
  MessageCircle,
  type LucideIcon,
} from "lucide-react";
import Avatar from "@/components/shared/avatar";
import type { StaffTicketSummary } from "@/lib/queries/support";
import { TICKET_CATEGORIES, type TicketCategoryId } from "@/lib/support";
import { cn } from "@/lib/utils";
import { plural, row, Tag } from "./ui";

const ICONS: Record<TicketCategoryId, LucideIcon> = {
  ACCOUNT: KeyRound,
  BUG: Bug,
  BOOK_DATA: BookOpen,
  SUGGESTION: Lightbulb,
  OTHER: MessageCircle,
};

export function CategoryTag({ category }: { category: TicketCategoryId }) {
  const Icon = ICONS[category];
  return (
    <Tag tone="sea">
      <Icon size={12} aria-hidden />
      {TICKET_CATEGORIES[category]}
    </Tag>
  );
}

export default function StaffTicketRow({
  t,
  compact = false,
}: {
  t: StaffTicketSummary;
  compact?: boolean;
}) {
  return (
    <li className="border-b border-(--rule) last:border-b-0">
      <Link
        prefetch={false}
        href={`/admin/suporte/${t.id}`}
        className={cn(
          row,
          "flex items-start gap-3.5 border-b-0 transition-colors hover:bg-(--yellow-soft)",
          compact && "py-3",
        )}
      >
        <Avatar
          name={t.user.name}
          image={t.user.image}
          size={compact ? 36 : 42}
          className="border"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-3">
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-(--ink)",
                compact ? "text-[14px]" : "text-[16px]",
                t.unread ? "font-bold" : "font-semibold",
              )}
            >
              {t.unread && (
                <span className="mr-2 inline-block size-2 rounded-full bg-[#c4552b] align-middle">
                  <span className="sr-only">Mensagem nova: </span>
                </span>
              )}
              {t.subject}
            </span>
            <span className="shrink-0 text-[13px] text-(--ink-4) tabular-nums">
              {t.updated}
            </span>
          </div>
          {!compact && t.preview && (
            <p className="m-0 mt-1 line-clamp-2 max-w-180 text-[14px] leading-normal text-(--ink-3) wrap-anywhere">
              {t.preview}
            </p>
          )}
          <div
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-(--ink-4)",
              compact ? "mt-1" : "mt-2",
            )}
          >
            <CategoryTag category={t.category} />
            <span>
              {t.user.name} (@{t.user.handle})
            </span>
            {!compact && (
              <span className="tabular-nums">
                #{t.number}, {plural(t.messages, "mensagem", "mensagens")}
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}
