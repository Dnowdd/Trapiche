"use client";

import { useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import Modal from "@/components/shared/modal";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextInput,
} from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import { createChallenge } from "@/lib/actions/challenges";
import {
  countBooks,
  describeChallenge,
  FORMATS,
  isTimeless,
  LANGUAGES,
  LEVELS,
  LONG_PAGES,
  periodEndISO,
  PERIODS,
  SHORT_PAGES,
  TEMPLATES,
  TIER_LABEL,
  tierOf,
  TIERS,
  trophyOf,
  type ChallengeKindId,
  type ChallengeTemplate,
  type PeriodId,
  type Tier,
  type TrophyId,
} from "@/lib/challenges";
import { dayFromISO, fmtDay, todayISO } from "@/lib/dates";
import Trophy from "./trophy";

export interface TagOption {
  id: string;
  name: string;
}

export interface Draft {
  title?: string;
  kind: ChallengeKindId;
  value: string | null;
  target: number;
  period: PeriodId | null;
}

const CREATED = "Desafio criado. Boa sorte!";
const MAX_TARGET = 500;
const TITLE_MAX = 80;

const DEFAULT_PERIOD: PeriodId = "quarter";

const fmtISO = (iso: string) => fmtDay(dayFromISO(iso));

function Scene({
  trophy,
  tier,
  children,
}: {
  trophy: TrophyId;
  tier: Tier;
  children: ReactNode;
}) {
  return (
    <div className="deep rounded-[22px] px-4 sm:px-6 py-4 flex items-center gap-4 sm:gap-5 text-(--cream)">
      <div key={`${trophy}-${tier}`} className="animate-[award_0.45s_ease-out]">
        <Trophy id={trophy} tier={tier} className="w-24 sm:w-28" />
      </div>
      <div aria-live="polite" className="min-w-0">
        <p className="m-0 font-display text-[20px] font-bold leading-snug text-balance wrap-anywhere">
          {children}
        </p>
        <p className="m-0 mt-1.5 text-[14px] text-(--cream-deep)">
          Vale um troféu de {TIER_LABEL[tier]}
        </p>
      </div>
    </div>
  );
}

function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: { id: T; label: string }[];
  value: T | "";
  onChange: (id: T) => void;
}) {
  return (
    <fieldset className="m-0 mb-5 p-0 border-0 min-w-0">
      <legend className="p-0 mb-2 text-[14px] font-semibold text-(--ink-2)">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.id} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              required
              className="peer sr-only"
              checked={value === o.id}
              onChange={() => onChange(o.id)}
            />
            <span className="h-10 px-3.5 rounded-full border-[1.5px] border-[rgba(var(--ink-rgb),0.18)] inline-flex items-center text-[14px] text-(--ink-2) hover:bg-(--yellow-soft) peer-checked:border-(--ink-2) peer-checked:bg-(--yellow) peer-checked:font-semibold">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function StartTemplate({
  template: t,
  onAdjust,
  onClose,
}: {
  template: ChallengeTemplate;
  onAdjust: (draft: Draft) => void;
  onClose: () => void;
}) {
  const [level, setLevel] = useState(1);
  const { pending, error, run } = useAction();
  const goal = t.levels[level];
  const startsAt = todayISO();
  const endsAt = goal.period ? periodEndISO(startsAt, goal.period) : undefined;

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t.title}
      description={t.blurb}
      width={520}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () =>
              createChallenge({
                title: t.title,
                kind: t.kind,
                value: t.value,
                target: goal.target,
                startsAt,
                endsAt,
              }),
            () => {
              onClose();
              toast(CREATED);
            },
          );
        }}
      >
        <Scene trophy={t.trophy} tier={TIERS[level]}>
          {countBooks(goal.target)}{" "}
          {endsAt
            ? `até ${fmtISO(endsAt)}`
            : describeChallenge(t.kind, t.value)}
        </Scene>
        <fieldset className="m-0 mt-5 mb-4 p-0 border-0 min-w-0">
          <legend className="p-0 mb-2 text-[14px] font-semibold text-(--ink-2)">
            Escolha a dificuldade
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {t.levels.map((l, i) => (
              <label key={LEVELS[i]} className="flex cursor-pointer">
                <input
                  type="radio"
                  name="level"
                  className="peer sr-only"
                  checked={level === i}
                  onChange={() => setLevel(i)}
                />
                <span className="w-full rounded-[14px] border-[1.5px] border-[rgba(var(--ink-rgb),0.18)] px-3 py-3 flex flex-col text-(--ink-3) hover:bg-(--yellow-soft) peer-checked:border-(--ink-2) peer-checked:bg-(--yellow)">
                  <span className="text-[13px]">{LEVELS[i]}</span>
                  <span className="mt-1 font-display text-[18px] font-bold leading-tight text-(--ink)">
                    {countBooks(l.target)}
                  </span>
                  {l.period && (
                    <span className="text-[13px]">
                      em {PERIODS[l.period].label}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="m-0 mb-4 text-[14px] leading-normal text-(--ink-3)">
          {endsAt
            ? "Começa hoje. O troféu vai se completando a cada livro que você terminar."
            : "Sem prazo. Os livros que você já terminou também contam."}
        </p>
        <FormError message={error} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              onAdjust({
                title: t.title,
                kind: t.kind,
                value: t.value,
                ...goal,
              })
            }
            className="text-[14px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink) cursor-pointer"
          >
            Ajustar do meu jeito
          </button>
          <Button type="submit" loading={pending}>
            Começar desafio
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const KINDS: { id: ChallengeKindId; label: string }[] = [
  { id: "ANY", label: "Qualquer livro" },
  { id: "AUTHOR", label: "De um autor" },
  { id: "LONG", label: `${LONG_PAGES} páginas ou mais` },
  { id: "SHORT", label: `Até ${SHORT_PAGES} páginas` },
  { id: "LANGUAGE", label: "Em um idioma" },
  { id: "FORMAT", label: "Em um formato" },
  { id: "TAG", label: "Com uma tag" },
];

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([id, label]) => ({
    id,
    label: capitalize(label),
  }));

const PERIOD_OPTIONS: { id: PeriodId | "dates"; label: string }[] = [
  ...Object.entries(PERIODS).map(([id, p]) => ({
    id: id as PeriodId,
    label: p.label,
  })),
  { id: "dates", label: "Escolher datas" },
];

const stepCls =
  "size-11 shrink-0 rounded-full border-[1.5px] border-[rgba(var(--ink-rgb),0.18)] flex items-center justify-center text-(--ink-2) hover:bg-(--yellow-soft) cursor-pointer";

function CustomChallenge({
  draft,
  tags,
  onClose,
}: {
  draft: Draft;
  tags: TagOption[];
  onClose: () => void;
}) {
  const [kind, setKind] = useState(draft.kind);
  const [value, setValue] = useState(draft.value ?? "");
  const [target, setTarget] = useState(String(draft.target));
  const [period, setPeriod] = useState<PeriodId | "dates">(
    draft.period ?? DEFAULT_PERIOD,
  );
  const [from, setFrom] = useState(todayISO);
  const [to, setTo] = useState(() =>
    periodEndISO(todayISO(), draft.period ?? DEFAULT_PERIOD),
  );
  const [title, setTitle] = useState(draft.title ?? "");
  const { pending, error, run } = useAction();

  const startsAt = period === "dates" ? from : todayISO();
  const endsAt = period === "dates" ? to : periodEndISO(startsAt, period);
  const count = Math.min(MAX_TARGET, Math.max(1, Number(target) || 1));
  const chosen = value.trim();
  const needsValue = ["AUTHOR", "LANGUAGE", "FORMAT", "TAG"].includes(kind);
  const goal =
    kind === "ANY" || (needsValue && !chosen)
      ? countBooks(count)
      : `${countBooks(count)} ${describeChallenge(kind, chosen, tags.find((t) => t.id === chosen)?.name)}`;
  const name = title.trim() || goal.slice(0, TITLE_MAX);

  const identity = {
    title: name,
    kind,
    value: chosen || null,
    target: count,
  };
  const timeless = isTimeless(identity);

  const pick = (next: ChallengeKindId) => {
    if (next === kind) return;
    setKind(next);
    setValue("");
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Desafio personalizado"
      width={560}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () =>
              createChallenge({
                title: name,
                kind,
                value: needsValue ? value : null,
                target,
                startsAt,
                endsAt,
              }),
            () => {
              onClose();
              toast(CREATED);
            },
          );
        }}
      >
        <Scene trophy={trophyOf(identity)} tier={tierOf(identity)}>
          {goal}
          {timeless ? ", sem prazo" : endsAt && ` até ${fmtISO(endsAt)}`}
        </Scene>
        <div className="mt-6">
          <Choice
            legend="O que conta"
            name="kind"
            options={KINDS.filter((k) => k.id !== "TAG" || tags.length > 0)}
            value={kind}
            onChange={pick}
          />
          {kind === "AUTHOR" && (
            <FormField label="Nome do autor, como aparece no livro">
              <TextInput
                value={value}
                required
                maxLength={120}
                placeholder="Clarice Lispector"
                onChange={(e) => setValue(e.target.value)}
              />
            </FormField>
          )}
          {(kind === "LANGUAGE" || kind === "FORMAT" || kind === "TAG") && (
            <Choice
              key={kind}
              legend={
                { LANGUAGE: "Idioma", FORMAT: "Formato", TAG: "Tag" }[kind]
              }
              name="value"
              options={
                kind === "TAG"
                  ? tags.map((t) => ({ id: t.id, label: t.name }))
                  : toOptions(kind === "LANGUAGE" ? LANGUAGES : FORMATS)
              }
              value={value}
              onChange={setValue}
            />
          )}
          <div className="mb-5">
            <label
              htmlFor="challenge-target"
              className="block mb-2 text-[14px] font-semibold text-(--ink-2)"
            >
              Quantos livros
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Um livro a menos"
                onClick={() => setTarget(String(Math.max(1, count - 1)))}
                className={stepCls}
              >
                <Minus size={16} aria-hidden />
              </button>
              <TextInput
                id="challenge-target"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_TARGET}
                placeholder="12"
                required
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="w-20 text-center text-[18px] font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                aria-label="Um livro a mais"
                onClick={() =>
                  setTarget(String(Math.min(MAX_TARGET, count + 1)))
                }
                className={stepCls}
              >
                <Plus size={16} aria-hidden />
              </button>
            </div>
          </div>
          {!timeless && (
            <Choice
              legend="Em quanto tempo, a partir de hoje"
              name="period"
              options={PERIOD_OPTIONS}
              value={period}
              onChange={setPeriod}
            />
          )}
          {!timeless && period === "dates" && (
            <div className="grid grid-cols-2 gap-3.5">
              <FormField label="De">
                <TextInput
                  type="date"
                  required
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </FormField>
              <FormField label="Até">
                <TextInput
                  type="date"
                  required
                  min={from}
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </FormField>
            </div>
          )}
          <FormField label="Nome do desafio (opcional)">
            <TextInput
              value={title}
              maxLength={TITLE_MAX}
              placeholder={goal.slice(0, TITLE_MAX)}
              onChange={(e) => setTitle(e.target.value)}
            />
          </FormField>
        </div>
        <FormError message={error} />
        <FormActions>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={pending}>
            Criar desafio
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}

const BLANK: Draft = {
  kind: "ANY",
  value: null,
  target: 5,
  period: DEFAULT_PERIOD,
};

export function useChallengeDialog(tags: TagOption[], starting?: string) {
  const [open, setOpen] = useState<
    | { mode: "template"; template: ChallengeTemplate }
    | { mode: "custom"; draft: Draft }
    | null
  >(() => {
    const template = TEMPLATES.find((t) => t.id === starting);
    return template ? { mode: "template", template } : null;
  });
  const close = () => {
    setOpen(null);
    if (starting) window.history.replaceState(null, "", "/desafios");
  };
  const startCustom = (draft: Draft = BLANK) =>
    setOpen({ mode: "custom", draft });

  return {
    startTemplate: (template: ChallengeTemplate) =>
      setOpen({ mode: "template", template }),
    startCustom,
    dialog:
      open?.mode === "template" ? (
        <StartTemplate
          template={open.template}
          onAdjust={startCustom}
          onClose={close}
        />
      ) : open?.mode === "custom" ? (
        <CustomChallenge draft={open.draft} tags={tags} onClose={close} />
      ) : null,
  };
}
