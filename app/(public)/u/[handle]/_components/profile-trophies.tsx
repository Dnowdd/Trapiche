"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import Medal from "@/components/challenges/medal";
import { TIER_COLOR } from "@/components/challenges/trophy";
import TrophyStory from "@/components/challenges/trophy-story";
import { Button } from "@/components/shared/form";
import Modal from "@/components/shared/modal";
import { TIER_LABEL, type Tier, type TrophyId } from "@/lib/challenges";

export interface WonTrophy {
  id: string;
  title: string;
  trophy: TrophyId;
  tier: Tier;
  note: string;
  featured: boolean;
}

const SHOWN = 6;

export const ringOf = (t: WonTrophy) => ({
  color: TIER_COLOR[t.tier],
  percent: 100,
});

export function TrophyStat({
  trophies,
  onOpen,
}: {
  trophies: WonTrophy[];
  onOpen: () => void;
}) {
  const shown = trophies.length > SHOWN ? SHOWN - 1 : SHOWN;
  const hidden = trophies.length - shown;
  const label = `${trophies.length} ${trophies.length === 1 ? "troféu" : "troféus"}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group max-sm:flex max-sm:items-center max-sm:gap-2.5 text-left cursor-pointer"
    >
      <span
        data-seen="true"
        className="insignias insignias-row max-sm:[--medal:30px]"
        aria-hidden="true"
      >
        {trophies.slice(0, shown).map((t, i) => (
          <span
            key={t.id}
            className="insignia"
            style={{ "--i": i } as CSSProperties}
          >
            <Medal trophy={t.trophy} ring={ringOf(t)} />
            <span className="insignia-tip">
              <b className="block font-semibold">{t.title}</b>
              Troféu de {TIER_LABEL[t.tier]}
            </span>
          </span>
        ))}
        {hidden > 0 && (
          <span className="insignia" style={{ "--i": shown } as CSSProperties}>
            <span className="insignia-chip insignia-more">+{hidden}</span>
          </span>
        )}
      </span>
      <span className="block sm:mt-1 text-[14px] text-(--ink-3) underline-offset-4 decoration-(--ink-4) group-hover:underline">
        {label}
      </span>
    </button>
  );
}

export function TrophyCollection({
  trophies,
  owner,
  name,
  onClose,
  onFeature,
}: {
  trophies: WonTrophy[];
  owner: boolean;
  name: string;
  onClose: () => void;
  onFeature: () => void;
}) {
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={owner ? "Seus troféus" : `Troféus de ${name}`}
      width={620}
    >
      <ul className="m-0 p-0 list-none grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-7">
        {trophies.map((t) => (
          <li key={t.id} className="flex flex-col items-center text-center">
            <Medal trophy={t.trophy} ring={ringOf(t)} className="w-20" />
            <span className="mt-2.5 text-[15px] font-semibold leading-snug text-(--ink) text-balance wrap-anywhere">
              {t.title}
            </span>
            <span className="mt-0.5 text-[13px] text-(--ink-3)">
              {TIER_LABEL[t.tier][0].toUpperCase() +
                TIER_LABEL[t.tier].slice(1)}
              , {t.note}
            </span>
            {t.featured && (
              <span className="mt-1.5 px-2.5 h-6 inline-flex items-center rounded-full bg-(--yellow) text-[12px] font-semibold text-(--ink)">
                Em destaque
              </span>
            )}
            {owner && (
              <TrophyStory
                id={t.id}
                title={t.title}
                className="mt-1.5 cursor-pointer text-[13px] text-(--ink-3) underline underline-offset-3 hover:text-(--ink)"
              />
            )}
          </li>
        ))}
      </ul>
      {owner && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            prefetch={false}
            href="/desafios"
            className="text-[14px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)"
          >
            Ganhar mais troféus
          </Link>
          <Button type="button" onClick={onFeature}>
            Escolher o destaque
          </Button>
        </div>
      )}
    </Modal>
  );
}
