"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/shared/form";
import { SeaBack, SeaFront } from "@/components/shared/sea";
import {
  countBooks,
  templateOf,
  TEMPLATES,
  TIER_LABEL,
  TIERS,
  tierOf,
  trophyOf,
  type Tier,
} from "@/lib/challenges";
import { FOUNDER } from "@/lib/founder";
import type { ChallengeItem } from "@/lib/queries/challenges";
import { cn } from "@/lib/utils";
import ChallengeCard, { DeleteChallenge } from "./challenge-card";
import TemplateCard from "./template-card";
import TemplateGroups from "./template-groups";
import Trophy from "./trophy";
import TrophyStory from "./trophy-story";
import { useChallengeDialog, type TagOption } from "./use-challenge-dialog";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="m-0 mb-4 text-[24px] md:text-[28px] font-bold text-(--ink)">
        {title}
      </h2>
      {children}
    </section>
  );
}

const pastRow =
  "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 py-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]";
const pastAction = "flex max-sm:col-start-2 max-sm:row-start-2";

function PastRow({ c, action }: { c: ChallengeItem; action?: ReactNode }) {
  return (
    <li className={pastRow}>
      <Trophy
        id={trophyOf(c)}
        tier={tierOf(c)}
        percent={c.percent}
        className="w-12 max-sm:row-span-2 max-sm:self-start"
      />
      <div className="min-w-0">
        <div className="text-[15px] font-semibold text-(--ink-2) wrap-break-word">
          {c.title}
        </div>
        <div className="text-[13px] text-(--ink-4)">
          {c.complete
            ? `Troféu de ${TIER_LABEL[tierOf(c)]}, ${countBooks(c.done)}`
            : `${c.done} de ${countBooks(c.target)}`}
          {!c.timeless && `, ${c.ended ? "terminou em" : "vai até"} ${c.until}`}
        </div>
      </div>
      <div className={pastAction}>{action}</div>
      <DeleteChallenge c={c} />
    </li>
  );
}

const listCls = "m-0 p-0 list-none";
const rowButton =
  "shrink-0 h-9 px-3.5 rounded-full border border-[rgba(var(--ink-rgb),0.2)] text-[14px] font-medium text-(--ink-2) hover:bg-(--yellow-soft) cursor-pointer";

export default function ChallengesBoard({
  items,
  tags,
  founder,
  starting,
}: {
  items: ChallengeItem[];
  tags: TagOption[];
  founder: string | null;
  starting?: string;
}) {
  const { startTemplate, startCustom, dialog } = useChallengeDialog(
    tags,
    starting,
  );
  const running = items.filter((c) => !c.complete && !c.ended);
  const conquered = items.filter((c) => c.complete);
  const missed = items.filter((c) => !c.complete && c.ended);
  const runningIds = new Set(running.map((c) => templateOf(c)?.id));
  const won = new Map<string, Tier>();
  for (const c of conquered) {
    const id = templateOf(c)?.id;
    if (!id) continue;
    const best = Math.max(
      TIERS.indexOf(tierOf(c)),
      TIERS.indexOf(won.get(id) ?? "bronze"),
    );
    won.set(id, TIERS[best]);
  }

  const retry = (c: ChallengeItem) => {
    const template = templateOf(c);
    if (template) return startTemplate(template);
    const tagGone = c.kind === "TAG" && !tags.some((t) => t.id === c.value);
    startCustom({
      title: c.title,
      kind: tagGone ? "ANY" : c.kind,
      value: tagGone ? null : c.value,
      target: c.target,
      period: "quarter",
    });
  };

  return (
    <>
      <header className="deep relative overflow-hidden rounded-[22px] md:rounded-[30px] px-5 sm:px-10 pt-8 sm:pt-10 pb-24 text-(--cream)">
        <h1 className="m-0 text-[36px] sm:text-[52px] font-extrabold tracking-[-0.025em] leading-none">
          Desafios
        </h1>
        <p className="m-0 mt-3 max-w-[48ch] text-[16px] leading-normal text-(--cream-deep)">
          Escolha um troféu e comece a ler. Ele se completa a cada livro
          terminado. Bronze, prata ou ouro: depende do seu fôlego.
        </p>
        <p className="m-0 mt-7 text-[14px] font-semibold">
          {won.size === 0
            ? `${TEMPLATES.length} troféus para conquistar`
            : `${won.size} de ${TEMPLATES.length} troféus conquistados`}
        </p>
        <ul className="m-0 mt-3 p-0 list-none grid grid-cols-7 md:grid-cols-14 gap-x-2 gap-y-4 sm:gap-x-4">
          {TEMPLATES.map((t) => {
            const tier = won.get(t.id);
            return (
              <li key={t.id} title={t.title}>
                <Trophy
                  id={t.trophy}
                  tier={tier}
                  percent={tier ? 100 : 0}
                  className={cn("w-full", !tier && "opacity-35")}
                />
                <span className="sr-only">
                  {t.title}:{" "}
                  {tier
                    ? `troféu de ${TIER_LABEL[tier]}`
                    : "ainda não conquistado"}
                </span>
              </li>
            );
          })}
        </ul>
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-16">
          <SeaBack far="h-14" near="h-10" />
          <SeaFront className="h-5" />
        </div>
      </header>

      {running.length > 0 && (
        <Section title="Em andamento">
          <ul className={`${listCls} grid gap-4 md:grid-cols-2 lg:grid-cols-3`}>
            {running.map((c) => (
              <ChallengeCard key={c.id} c={c} />
            ))}
          </ul>
        </Section>
      )}

      <Section title="Escolha um desafio pronto">
        <TemplateGroups
          card={(t) => (
            <TemplateCard
              key={t.id}
              template={t}
              running={runningIds.has(t.id)}
              won={won.get(t.id)}
              onStart={() => startTemplate(t)}
            />
          )}
        />
      </Section>

      <section className="mt-12 rounded-[22px] md:rounded-[30px] border-2 border-dashed border-[rgba(var(--ink-rgb),0.25)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div>
          <h2 className="m-0 text-[22px] md:text-[24px] font-bold text-(--ink)">
            Prefere inventar o seu?
          </h2>
          <p className="m-0 mt-1.5 max-w-[56ch] text-[15px] leading-normal text-(--ink-3)">
            Você decide quais livros contam, quantos são e até quando. Serve
            para um autor, um idioma ou qualquer tag sua.
          </p>
        </div>
        <Button
          type="button"
          className="shrink-0 self-start sm:self-auto"
          onClick={() => startCustom()}
        >
          Criar desafio personalizado
        </Button>
      </section>

      {(conquered.length > 0 || founder) && (
        <Section title="Conquistados">
          <ul className={`${listCls} divide-y divide-(--rule)`}>
            {conquered.map((c) => (
              <PastRow
                key={c.id}
                c={c}
                action={
                  <TrophyStory
                    id={c.id}
                    title={c.title}
                    className={rowButton}
                  />
                }
              />
            ))}
            {founder && (
              <li className={pastRow}>
                <Trophy
                  id={FOUNDER.trophy}
                  tier={FOUNDER.tier}
                  className="w-12 max-sm:row-span-2 max-sm:self-start"
                />
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-(--ink-2)">
                    {FOUNDER.title}
                  </div>
                  <div className="text-[13px] text-(--ink-4)">
                    Troféu de {TIER_LABEL[FOUNDER.tier]}, no Trapiche {founder}
                  </div>
                </div>
                <div className={pastAction}>
                  <TrophyStory
                    id={FOUNDER.id}
                    title={FOUNDER.title}
                    className={rowButton}
                  />
                </div>
              </li>
            )}
          </ul>
        </Section>
      )}

      {missed.length > 0 && (
        <Section title="Ficaram pelo caminho">
          <ul className={`${listCls} divide-y divide-(--rule)`}>
            {missed.map((c) => (
              <PastRow
                key={c.id}
                c={c}
                action={
                  <button
                    type="button"
                    onClick={() => retry(c)}
                    className={rowButton}
                  >
                    Tentar de novo
                  </button>
                }
              />
            ))}
          </ul>
        </Section>
      )}
      {dialog}
    </>
  );
}
