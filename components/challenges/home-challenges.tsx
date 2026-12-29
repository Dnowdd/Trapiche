"use client";

import Link from "next/link";
import { suggestTemplates } from "@/lib/challenges";
import type { ChallengeItem } from "@/lib/queries/challenges";
import ChallengeCard from "./challenge-card";
import TemplateCard from "./template-card";
import { useChallengeDialog, type TagOption } from "./use-challenge-dialog";

const SLOTS = 3;

export default function HomeChallenges({
  items,
  tags,
}: {
  items: ChallengeItem[];
  tags: TagOption[];
}) {
  const { startTemplate, dialog } = useChallengeDialog(tags);
  const current = items
    .filter((c) => !c.ended)
    .sort((a, b) => Number(a.complete) - Number(b.complete));
  const shown = current.slice(0, SLOTS);

  return (
    <section aria-labelledby="home-challenges" className="mb-12">
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <h2
          id="home-challenges"
          className="m-0 text-[20px] md:text-[24px] font-bold text-(--ink)"
        >
          {shown.length ? "Seus desafios" : "Comece um desafio"}
        </h2>
        <Link
          prefetch={false}
          href="/desafios"
          className="shrink-0 text-[14px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)"
        >
          Todos os desafios
        </Link>
      </div>
      <ul className="m-0 p-0 list-none grid gap-3 sm:gap-4 md:grid-cols-3">
        {shown.map((c) => (
          <ChallengeCard key={c.id} c={c} />
        ))}
        {suggestTemplates(current, SLOTS - shown.length).map((t) => (
          <TemplateCard
            key={t.id}
            template={t}
            onStart={() => startTemplate(t)}
          />
        ))}
      </ul>
      {dialog}
    </section>
  );
}
