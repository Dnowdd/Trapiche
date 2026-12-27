"use client";

import Link from "next/link";
import Avatar from "@/components/shared/avatar";
import SuspendToggle from "@/components/admin/suspend-toggle";
import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import { resolveReport, restoreContent } from "@/lib/actions/reports";
import type { ReportItem } from "@/lib/queries/reports";

const KIND_LABEL: Record<ReportItem["kind"], string> = {
  review: "Resenha",
  comment: "Comentário",
  quote: "Citação",
  list: "Lista",
  profile: "Perfil",
};

export default function ReportCard({
  report: r,
  status,
}: {
  report: ReportItem;
  status: "OPEN" | "HIDDEN" | "DISMISSED";
}) {
  const { pending, run } = useAction();
  const act = (fn: () => ReturnType<typeof resolveReport>, done: string) =>
    run(fn, () => toast(done), toast);

  return (
    <article className="bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.07)] rounded-[16px] py-5 px-6">
      <div className="font-mono text-[10px] text-(--ink-4) tracking-[0.06em] uppercase mb-2 flex flex-wrap gap-x-2">
        <span>{KIND_LABEL[r.kind]}</span>
        {r.author && (
          <>
            <span>·</span>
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
            <span>·</span>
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
            <span>·</span>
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
            <span>·</span>
            <span>conta suspensa</span>
          </>
        )}
        {r.spoiler && (
          <>
            <span>·</span>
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
      <p className="m-0 mb-4 text-[14px] leading-[1.6] text-(--ink-2) whitespace-pre-line">
        {r.text || "Sem texto."}
      </p>
      <ul className="m-0 mb-4 p-0 list-none flex flex-col gap-1.5 border-t border-(--rule) pt-3">
        {r.reasons.map((x, i) => (
          <li key={i} className="text-[12px] text-(--ink-3)">
            <strong className="text-(--ink-2)">{x.reason}</strong> · por{" "}
            {x.by ? `@${x.by.handle}` : "conta excluída"} · {x.when}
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
              {r.kind === "profile" ? "Limpar foto e bio" : "Ocultar conteúdo"}
            </Button>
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
