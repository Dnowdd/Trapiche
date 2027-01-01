"use client";

import QuoteStory from "@/components/quotes/quote-story";
import { shareLink } from "@/components/reading/share";

export default function ShareQuote({
  id,
  title,
}: {
  id: string;
  title: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <QuoteStory
        id={id}
        title={title}
        className="h-9 px-3.5 rounded-full border border-[rgba(var(--ink-rgb),0.25)] text-(--ink-2) text-[13px] font-semibold cursor-pointer hover:bg-(--yellow-soft)"
      />
      <button
        type="button"
        onClick={() => shareLink(`/citacao/${id}`, `Citação de ${title}`)}
        className="h-9 px-3.5 rounded-full bg-(--ink-2) text-(--yellow) text-[13px] font-semibold cursor-pointer hover:bg-(--ink)"
      >
        Compartilhar
      </button>
    </div>
  );
}
