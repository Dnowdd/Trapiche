"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  countBooks,
  TEMPLATES,
  TIER_LABEL,
  tierOf,
  trophyOf,
  type ChallengeTemplate,
  type TrophyId,
} from "@/lib/challenges";
import { FOUNDER } from "@/lib/founder";
import type { ChallengeItem } from "@/lib/queries/challenges";
import Medal from "./medal";
import { TIER_COLOR } from "./trophy";
import { useChallengeDialog, type TagOption } from "./use-challenge-dialog";

const SHOWN = 17;

const FIRST: TrophyId[] = [
  "calendar",
  "books",
  "machado",
  "mug",
  "globe",
  "moon",
  "cactus",
  "parasol",
  "magnifier",
  "phones",
  "hat",
];

interface Badge {
  key: string;
  trophy: TrophyId;
  title: string;
  note: string;
  ring?: { color: string; percent: number };
  template?: ChallengeTemplate;
}

function badgesOf(items: ChallengeItem[], founder: boolean): Badge[] {
  const running = items.filter((c) => !c.ended && !c.complete);
  const conquered = items.filter((c) => c.complete);
  const taken = new Set([...running, ...conquered].map((c) => trophyOf(c)));
  const rank = (t: ChallengeTemplate) => {
    const i = FIRST.indexOf(t.trophy);
    return i < 0 ? FIRST.length : i;
  };
  return [
    ...running.map((c) => ({
      key: c.id,
      trophy: trophyOf(c),
      title: c.title,
      note: `${c.done} de ${countBooks(c.target)}`,
      ring: { color: "var(--sea)", percent: c.percent },
    })),
    ...conquered.map((c) => ({
      key: c.id,
      trophy: trophyOf(c),
      title: c.title,
      note: `Troféu de ${TIER_LABEL[tierOf(c)]}`,
      ring: { color: TIER_COLOR[tierOf(c)], percent: 100 },
    })),
    ...(founder
      ? [
          {
            key: FOUNDER.id,
            trophy: FOUNDER.trophy,
            title: FOUNDER.title,
            note: `Troféu de ${TIER_LABEL[FOUNDER.tier]}`,
            ring: { color: TIER_COLOR[FOUNDER.tier], percent: 100 },
          },
        ]
      : []),
    ...TEMPLATES.filter((t) => !taken.has(t.trophy))
      .sort((a, b) => rank(a) - rank(b))
      .map((t) => ({
        key: t.id,
        trophy: t.trophy,
        title: t.title,
        note: "Começar",
        template: t,
      })),
  ];
}

function Chip({ badge: b }: { badge: Badge }) {
  return (
    <>
      <Medal trophy={b.trophy} ring={b.ring} />
      <span className="insignia-tip">
        <b className="block font-semibold">{b.title}</b>
        {b.note}
      </span>
    </>
  );
}

export default function HomeChallenges({
  items,
  tags,
  founder,
}: {
  items: ChallengeItem[];
  tags: TagOption[];
  founder: boolean;
}) {
  const { startTemplate, dialog } = useChallengeDialog(tags);
  const row = useRef<HTMLUListElement>(null);
  const [seen, setSeen] = useState(false);
  const badges = badgesOf(items, founder);
  const running = items.filter((c) => !c.ended && !c.complete).length;

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      aria-labelledby="home-challenges"
      className="rounded-[30px] bg-(--yellow-soft) p-6"
    >
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <h2
          id="home-challenges"
          className="m-0 text-[18px] font-bold text-(--ink)"
        >
          Desafios
        </h2>
        {running > 0 && (
          <span className="text-[14px] text-(--ink-3)">
            {running} em andamento
          </span>
        )}
      </div>
      <ul ref={row} data-seen={seen} className="insignias m-0 p-0 list-none">
        {badges.slice(0, SHOWN).map((b, i) => (
          <li key={b.key} style={{ "--i": i } as CSSProperties}>
            {b.template ? (
              <button type="button" onClick={() => startTemplate(b.template!)}>
                <Chip badge={b} />
              </button>
            ) : (
              <Link prefetch={false} href="/desafios">
                <Chip badge={b} />
              </Link>
            )}
          </li>
        ))}
        <li style={{ "--i": SHOWN } as CSSProperties}>
          <Link
            prefetch={false}
            href="/desafios"
            aria-label="Ver todos os desafios"
          >
            <span className="insignia-chip insignia-more">
              +{badges.length - SHOWN}
            </span>
            <span className="insignia-tip">Ver todos</span>
          </Link>
        </li>
      </ul>
      {dialog}
    </section>
  );
}
