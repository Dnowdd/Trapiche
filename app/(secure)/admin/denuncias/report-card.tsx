"use client";

import Link from "next/link";
import {
  BookOpen,
  Flag,
  ListOrdered,
  MessageCircle,
  Quote,
  ShipWheel,
  Star,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Avatar from "@/components/shared/avatar";
import BookCover from "@/components/shared/book-cover";
import SuspendToggle from "@/components/admin/suspend-toggle";
import { Tag } from "@/components/admin/ui";
import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import { resolveReport, restoreContent } from "@/lib/actions/reports";
import type { ReportStatus } from "@/lib/generated/prisma/client";
import type { ReportItem } from "@/lib/queries/reports";

const KINDS: Record<ReportItem["kind"], { label: string; icon: LucideIcon }> = {
  review: { label: "Resenha", icon: Star },
  comment: { label: "Comentário", icon: MessageCircle },
  quote: { label: "Citação", icon: Quote },
  list: { label: "Lista", icon: ListOrdered },
  profile: { label: "Perfil", icon: UserRound },
  book: { label: "Livro", icon: BookOpen },
  assistant: { label: "Resposta do Prático", icon: ShipWheel },
};

const link = "font-medium hover:text-(--ink) hover:underline";

export default function ReportCard({
  report: r,
  status,
}: {
  report: ReportItem;
  status: ReportStatus;
}) {
  const { pending, run } = useAction();
  const act = (fn: () => ReturnType<typeof resolveReport>, done: string) =>
    run(fn, () => toast(done), toast);

  const { label, icon: Icon } = KINDS[r.kind];

  return (
    <article className="overflow-hidden rounded-[18px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card)">
      <div className="flex items-start gap-3.5 px-5 pt-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--sea-soft) text-(--ink)">
          <Icon size={18} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="m-0 text-[16px] font-bold text-(--ink)">{label}</h2>
            {r.author?.suspendedAt && <Tag tone="danger">conta suspensa</Tag>}
            {r.spoiler && <Tag>marcada como spoiler</Tag>}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3.5 text-[13px] text-(--ink-3)">
            {r.author && (
              <Link
                prefetch={false}
                href={`/u/${r.author.handle}`}
                className={link}
              >
                {r.author.name} (@{r.author.handle})
              </Link>
            )}
            {r.book && (
              <Link
                prefetch={false}
                href={`/book/${r.book.id}`}
                className={link}
              >
                {r.book.title}
              </Link>
            )}
            {r.list && (
              <Link
                prefetch={false}
                href={`/lists/${r.list.id}`}
                className={link}
              >
                Ver lista
              </Link>
            )}
          </div>
        </div>
      </div>

      <ul className="m-0 mt-4 flex list-none flex-col gap-1.5 bg-(--yellow-soft) px-5 py-3">
        {r.reasons.map((x, i) => (
          <li
            key={i}
            className="flex items-start gap-2 text-[14px] text-(--ink-3)"
          >
            <Flag size={14} aria-hidden className="mt-1 shrink-0" />
            <span className="wrap-anywhere">
              <strong className="text-(--ink)">{x.reason}</strong>, por{" "}
              {x.by ? `@${x.by.handle}` : "conta excluída"}, {x.when}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex items-start gap-4 px-5 py-4">
        {r.kind === "profile" && r.author && (
          <Avatar name={r.author.name} image={r.image} size={64} />
        )}
        {r.cover && (
          <BookCover
            book={r.cover}
            size="sm"
            sizes="60px"
            style={{ width: 60, height: 90, flexShrink: 0 }}
          />
        )}
        <div className="min-w-0 max-w-170">
          {r.question && (
            <div className="mb-3">
              <div className="text-[13px] text-(--ink-4)">Pergunta</div>
              <p className="m-0 mt-0.5 text-[14px] leading-[1.6] whitespace-pre-line text-(--ink-3) wrap-anywhere">
                {r.question}
              </p>
              <div className="mt-3 text-[13px] text-(--ink-4)">Resposta</div>
            </div>
          )}
          <p className="m-0 text-[15px] leading-[1.6] whitespace-pre-line text-(--ink-2) wrap-anywhere">
            {r.text || "Sem texto."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2 px-5 pb-5 empty:hidden">
        {r.author && !r.author.isAdmin && (
          <SuspendToggle
            userId={r.author.id}
            handle={r.author.handle}
            suspended={r.author.suspendedAt !== null}
            className="h-9 mr-auto"
          />
        )}
        {status === "OPEN" && (
          <>
            <Button
              variant="ghost"
              className="h-9"
              loading={pending}
              onClick={() =>
                act(
                  () => resolveReport(r.id, "dismiss"),
                  "Denúncia descartada.",
                )
              }
            >
              Descartar
            </Button>
            {r.kind === "assistant" ? (
              <Button
                className="h-9"
                loading={pending}
                onClick={() =>
                  act(
                    () => resolveReport(r.id, "resolve"),
                    "Denúncia resolvida.",
                  )
                }
              >
                Marcar como resolvida
              </Button>
            ) : (
              <Button
                variant="danger"
                className="h-9"
                loading={pending}
                onClick={() =>
                  act(
                    () => resolveReport(r.id, "hide"),
                    r.kind === "profile"
                      ? "Foto, bio e cidade removidas."
                      : "Conteúdo ocultado.",
                  )
                }
              >
                {r.kind === "profile"
                  ? "Limpar foto e bio"
                  : r.kind === "book"
                    ? "Ocultar livro"
                    : "Ocultar conteúdo"}
              </Button>
            )}
          </>
        )}
        {status === "HIDDEN" && r.kind !== "profile" && (
          <Button
            variant="ghost"
            className="h-9"
            loading={pending}
            onClick={() =>
              act(() => restoreContent(r.id), "Conteúdo restaurado.")
            }
          >
            Restaurar conteúdo
          </Button>
        )}
      </div>
    </article>
  );
}
