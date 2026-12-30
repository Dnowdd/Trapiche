import Link from "next/link";
import Trophy from "@/components/challenges/trophy";
import { tierOf, trophyOf } from "@/lib/challenges";
import type { ChallengeItem } from "@/lib/queries/challenges";

export default function ChallengesCard({
  items,
  isOwner,
}: {
  items: ChallengeItem[];
  isOwner: boolean;
}) {
  const pending = items
    .filter((c) => !c.complete)
    .sort((a, b) => Number(a.ended) - Number(b.ended));
  if (!isOwner && !pending.length) return null;

  return (
    <section className="px-1">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2 className="m-0 text-[18px] font-bold text-(--ink)">
          {isOwner ? "Seus desafios" : "Desafios de leitura"}
        </h2>
        {isOwner && (
          <Link
            prefetch={false}
            href="/desafios"
            className="text-[14px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)"
          >
            {pending.length ? "Ver todos" : "Escolher um"}
          </Link>
        )}
      </div>
      {!pending.length && (
        <p className="m-0 text-[14px] text-(--ink-3) leading-normal">
          Um livro por mês, três calhamaços, uma temporada de Machado. O
          progresso conta sozinho.
        </p>
      )}
      {pending.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col gap-4">
          {pending.map((c) => (
            <li key={c.id} className="flex items-center gap-3">
              <Trophy
                id={trophyOf(c)}
                tier={tierOf(c)}
                percent={c.percent}
                className="w-11"
              />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3 text-[14px] text-(--ink-2)">
                  <span className="font-bold truncate">{c.title}</span>
                  <span className="font-semibold tabular-nums">
                    {c.done}/{c.target}
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-(--sea)/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-(--sea)"
                    style={{ width: `${c.percent}%` }}
                  />
                </div>
                <div className="mt-1 text-[12px] text-(--ink-4)">
                  {c.timeless
                    ? "sem prazo"
                    : `${c.ended ? "terminou em" : "até"} ${c.until}`}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
