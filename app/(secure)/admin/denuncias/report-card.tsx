"use client";

import Link from "next/link";
import Avatar from "@/components/shared/avatar";
import BookCover from "@/components/shared/book-cover";
import SuspendToggle from "@/components/admin/suspend-toggle";
import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import { resolveReport, restoreContent } from "@/lib/actions/reports";
import type { ReportStatus } from "@/lib/generated/prisma/client";
import type { ReportItem } from "@/lib/queries/reports";

const KIND_LABEL: Record<ReportItem["kind"], string> = {
  review: "Resenha",
  comment: "Comentário",
  quote: "Citação",
  list: "Lista",
  profile: "Perfil",
  book: "Livro",
  assistant: "Resposta do Prático",
};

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

  return (
    <article className="bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.07)] rounded-[22px] py-5 px-6">
      <div className="tabular-nums text-[12px] text-(--ink-4) mb-2 flex flex-wrap gap-x-3.5">
        <span>{KIND_LABEL[r.kind]}</span>
        {r.author && (
          <>
            <Link
              prefetch={false}
              href={`/u/${r.author.handle}`}
              className="hover:text-(--ink-2)"
            >
              {r.author.name} (@{r.author.handle})
            </Link>
          </>
        )}
        {r.book && (
          <>
            <Link
              prefetch={false}
              href={`/book/${r.book.id}`}
              className="hover:text-(--ink-2)"
            >
              {r.book.title}
            </Link>
          </>
        )}
        {r.list && (
          <>
            <Link
              prefetch={false}
              href={`/lists/${r.list.id}`}
              className="hover:text-(--ink-2)"
            >
              ver lista
            </Link>
          </>
        )}
        {r.author?.suspendedAt && (
          <>
            <span>conta suspensa</span>
          </>
        )}
        {r.spoiler && (
          <>
            <span>marcada como spoiler</span>
          </>
        )}
      </div>
      {r.kind === "profile" && r.author && (
        <Avatar
          name={r.author.name}
          image={r.image}
          size={64}
          className="mb-3"
        />
      )}
      {r.question && (
        <div className="mb-3 rounded-[14px] bg-[rgba(var(--ink-rgb),0.05)] px-4 py-3">
          <div className="text-[12px] text-(--ink-4)">Pergunta</div>
          <p className="m-0 mt-0.5 text-[14px] leading-[1.6] text-(--ink-3) whitespace-pre-line wrap-anywhere">
            {r.question}
          </p>
        </div>
      )}
      {r.cover && (
        <div className="mb-3">
          <BookCover
            book={r.cover}
            size="sm"
            sizes="60px"
            style={{ width: 60, height: 90 }}
          />
        </div>
      )}
      <p className="m-0 mb-4 text-[14px] leading-[1.6] text-(--ink-2) whitespace-pre-line">
        {r.text || "Sem texto."}
      </p>
      <ul className="m-0 mb-4 p-0 list-none flex flex-col gap-1.5 border-t border-(--rule) pt-3">
        {r.reasons.map((x, i) => (
          <li key={i} className="text-[13px] text-(--ink-3)">
            <strong className="text-(--ink-2)">{x.reason}</strong>, por{" "}
            {x.by ? `@${x.by.handle}` : "conta excluída"}, {x.when}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 justify-end">
        {r.author && !r.author.isAdmin && (
          <SuspendToggle
            userId={r.author.id}
            handle={r.author.handle}
            suspended={r.author.suspendedAt !== null}
            className="h-9"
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
