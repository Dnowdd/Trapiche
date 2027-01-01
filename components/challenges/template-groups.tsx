import type { ReactNode } from "react";
import { TEMPLATE_GROUPS, type ChallengeTemplate } from "@/lib/challenges";

export default function TemplateGroups({
  card,
}: {
  card: (template: ChallengeTemplate) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-8">
      {TEMPLATE_GROUPS.map((g) => (
        <div key={g.title}>
          <h3 className="m-0 mb-3 text-[16px] font-semibold text-(--ink-3)">
            {g.title}
          </h3>
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {g.templates.map(card)}
          </ul>
        </div>
      ))}
    </div>
  );
}
