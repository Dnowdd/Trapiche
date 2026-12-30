"use client";

import Link from "next/link";
import { X } from "lucide-react";
import BookCover from "@/components/shared/book-cover";
import { toast } from "@/components/shared/toast";
import { useConfirm } from "@/components/shared/use-confirm";
import { useAction } from "@/components/reading/use-action";
import { deleteChallenge } from "@/lib/actions/challenges";
import { countBooks, TIER_LABEL, tierOf, trophyOf } from "@/lib/challenges";
import type { ChallengeItem } from "@/lib/queries/challenges";
import { cn } from "@/lib/utils";
import Trophy from "./trophy";

function status(c: ChallengeItem) {
  if (c.complete) return `Troféu de ${TIER_LABEL[tierOf(c)]} conquistado!`;
  if (c.upcoming && !c.timeless) return `Começa em ${c.from}`;
  const left = c.target - c.done;
  const missing = `${left === 1 ? "Falta" : "Faltam"} ${countBooks(left)}`;
  if (c.timeless) return missing;
  if (c.daysLeft === 0) return `${missing}, e hoje é o último dia`;
  return `${missing} em ${c.daysLeft} ${c.daysLeft === 1 ? "dia" : "dias"}`;
}

export function DeleteChallenge({ c }: { c: ChallengeItem }) {
  const { pending, run } = useAction();
  const { confirm, confirmDialog } = useConfirm();
  return (
    <>
      <button
        type="button"
        aria-label={`Apagar o desafio ${c.title}`}
        disabled={pending}
        onClick={async () => {
          const ok = await confirm({
            title: `Apagar o desafio “${c.title}”?`,
            description: c.complete
              ? "O troféu sai da sua coleção. Seus livros continuam na estante."
              : "O progresso do desafio some. Seus livros continuam na estante.",
            confirmLabel: "Apagar",
          });
          if (ok)
            run(
              () => deleteChallenge(c.id),
              () => toast("Desafio apagado."),
              toast,
            );
        }}
        className="size-8 -mr-2 -mt-1.5 shrink-0 rounded-lg flex items-center justify-center text-(--ink-4) hover:text-(--danger) hover:bg-[rgba(var(--ink-rgb),0.06)] cursor-pointer"
      >
        <X size={14} aria-hidden />
      </button>
      {confirmDialog}
    </>
  );
}

export default function ChallengeCard({ c }: { c: ChallengeItem }) {
  return (
    <li
      className={cn(
        "flex gap-3 rounded-[22px] p-5",
        c.complete
          ? "bg-(--yellow-soft)"
          : "bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.1)]",
      )}
    >
      <div
        role="progressbar"
        aria-label={`Progresso de ${c.title}`}
        aria-valuenow={c.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="self-center"
      >
        <Trophy
          id={trophyOf(c)}
          tier={tierOf(c)}
          percent={c.percent}
          className="w-22"
        />
      </div>
      <div className="min-w-0 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <h3 className="m-0 text-[18px] font-bold leading-tight text-(--ink) wrap-break-word">
            {c.title}
          </h3>
          <DeleteChallenge c={c} />
        </div>
        <p className="m-0 mt-1 text-[13px] text-(--ink-4)">
          {c.kind === "ANY" ? "Qualquer livro" : `Livros ${c.detail}`}
          {c.timeless ? ", sem prazo" : `, até ${c.until}`}
        </p>
        <div className="mt-auto pt-3 flex items-baseline gap-1.5">
          <span className="font-display text-[36px] font-extrabold tracking-[-0.03em] leading-none text-(--ink)">
            {c.done}
          </span>
          <span className="text-[14px] text-(--ink-3)">
            de {countBooks(c.target)}
          </span>
        </div>
        <p className="m-0 mt-1 text-[13px] font-medium text-(--ink-3)">
          {status(c)}
        </p>
        {c.books.length > 0 && (
          <div className="mt-3 flex gap-1.5">
            {c.books.map((b) => (
              <Link
                prefetch={false}
                key={b.id}
                href={`/book/${b.id}`}
                aria-label={b.title}
                title={b.title}
              >
                <BookCover
                  book={b}
                  size="sm"
                  style={{ width: 26, height: 39 }}
                />
              </Link>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}
