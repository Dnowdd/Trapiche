import Link from "next/link";
import {
  TIER_LABEL,
  type ChallengeTemplate,
  type Tier,
} from "@/lib/challenges";
import Trophy from "./trophy";

function note(t: ChallengeTemplate, running: boolean, won?: Tier) {
  if (running) return "Em andamento";
  if (won) return `Você já tem o de ${TIER_LABEL[won]}`;
  const targets = t.levels.map((l) => l.target);
  return `De ${Math.min(...targets)} a ${Math.max(...targets)} livros`;
}

const card =
  "group w-full min-w-0 flex flex-col items-center rounded-[22px] bg-(--yellow-soft) px-3 pt-4 pb-4 sm:px-5 sm:pb-5 text-center cursor-pointer transition-colors hover:bg-(--yellow)";

export default function TemplateCard({
  template: t,
  running = false,
  won,
  onStart,
  href,
}: {
  template: ChallengeTemplate;
  running?: boolean;
  won?: Tier;
} & (
  { onStart: () => void; href?: never } | { href: string; onStart?: never }
)) {
  const content = (
    <>
      <Trophy
        id={t.trophy}
        className="w-20 sm:w-24 transition-transform duration-200 ease-out group-hover:-translate-y-1"
      />
      <span className="mt-3 font-display text-[16px] sm:text-[17px] font-bold leading-tight text-(--ink) text-balance">
        {t.title}
      </span>
      <span className="mt-1 mb-2 text-[13px] leading-normal text-(--ink-3) text-balance">
        {t.blurb}
      </span>
      <span className="mt-auto text-[13px] font-semibold text-(--ink-2)">
        {note(t, running, won)}
      </span>
    </>
  );
  return (
    <li className="flex min-w-0">
      {href ? (
        <Link prefetch={false} href={href} className={card}>
          {content}
        </Link>
      ) : (
        <button type="button" onClick={onStart} className={card}>
          {content}
        </button>
      )}
    </li>
  );
}
