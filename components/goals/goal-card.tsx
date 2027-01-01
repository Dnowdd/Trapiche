"use client";

import { useState } from "react";
import Link from "next/link";
import Voyage from "@/components/shared/voyage";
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
import { setReadingGoal } from "@/lib/actions/goals";
import type { GoalCardData } from "@/lib/queries/stats";

const books = (n: number) => `${n} ${n === 1 ? "livro" : "livros"}`;

function pace(
  g: GoalCardData,
): { text: string; tone: "good" | "bad" | "neutral" } | null {
  if (g.target == null || g.pace == null) return null;
  if (g.done >= g.target)
    return { text: "Meta batida! Agora é tudo bônus.", tone: "good" };
  if (!g.current)
    return { text: `Faltaram ${books(g.target - g.done)}.`, tone: "neutral" };
  if (g.pace > 0)
    return { text: `${books(g.pace)} à frente do ritmo`, tone: "good" };
  if (g.pace < 0)
    return { text: `${books(-g.pace)} atrás do ritmo`, tone: "bad" };
  return { text: "No ritmo certinho", tone: "neutral" };
}

const TONE = {
  good: "text-(--sea) font-semibold",
  bad: "text-(--ink-3)",
  neutral: "text-(--ink-3)",
};

export default function GoalCard({
  goal,
  isOwner,
  handle,
  autoOpen = false,
}: {
  goal: GoalCardData;
  isOwner: boolean;
  handle: string;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen && isOwner);
  const p = pace(goal);

  return (
    <div className="rounded-[30px] bg-(--yellow-soft) p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-[18px] font-bold text-(--ink)">
          Meta de {goal.year}
        </h2>
        {isOwner && goal.target != null && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="text-[14px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink) cursor-pointer"
          >
            Editar
          </button>
        )}
      </div>

      {goal.target != null ? (
        <div className="mt-4">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-[52px] font-extrabold tracking-[-0.03em] text-(--ink) leading-none">
              {goal.done}
            </span>
            <span className="text-[16px] text-(--ink-3)">
              de {books(goal.target)}
            </span>
          </div>
          <Voyage percent={goal.pct} label={`Meta de ${goal.year}`} />
          {p && (
            <p className={`m-0 mt-3 text-[14px] ${TONE[p.tone]}`}>{p.text}</p>
          )}
        </div>
      ) : (
        <div>
          <div className="mt-4 font-display text-[52px] font-extrabold tracking-[-0.03em] text-(--ink) leading-none">
            {goal.done}
          </div>
          <div className="mt-1 text-[13px] text-(--ink-4)">
            {goal.done === 1 ? "livro lido" : "livros lidos"} em {goal.year}
          </div>
          {isOwner && goal.before > 0 && (
            <p className="m-0 mt-3 text-[14px] text-(--ink-3)">
              Em {goal.year - 1} foram {books(goal.before)}. E agora?
            </p>
          )}
          {isOwner && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="mt-5 w-full h-11 rounded-full bg-(--ink-2) text-[14px] font-semibold text-(--yellow) cursor-pointer hover:bg-(--ink)"
            >
              Definir uma meta para {goal.year}
            </button>
          )}
        </div>
      )}

      {goal.recap && (
        <Link
          prefetch={false}
          href={`/u/${handle}/retrospectiva?ano=${goal.recap}`}
          className="mt-5 inline-block text-[14px] font-medium text-(--ink-2) border-b border-(--ink-4) pb-px hover:border-(--ink)"
        >
          Retrospectiva de {goal.recap}
        </Link>
      )}
      {open && <GoalModal goal={goal} onOpenChange={setOpen} />}
    </div>
  );
}

function GoalModal({
  goal,
  onOpenChange,
}: {
  goal: GoalCardData;
  onOpenChange: (open: boolean) => void;
}) {
  const [value, setValue] = useState(goal.target ? String(goal.target) : "");
  const { pending, error, setError, run } = useAction();
  const remove = useAction();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) {
      setError("Digite um número de livros.");
      return;
    }
    run(
      () => setReadingGoal(goal.year, n),
      () => {
        onOpenChange(false);
        toast("Meta salva.");
      },
    );
  };

  return (
    <Modal
      open
      onOpenChange={onOpenChange}
      title="Quantos livros você quer ler?"
      description={`Contam as leituras terminadas em ${goal.year}, releituras incluídas.`}
      width={420}
    >
      <form onSubmit={submit}>
        <FormError message={error} />
        <FormField label="Livros">
          <TextInput
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            autoFocus
            placeholder={`Ex.: ${goal.before || 12}`}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </FormField>
        <FormActions>
          {goal.target != null && (
            <Button
              type="button"
              variant="danger"
              className="mr-auto"
              loading={remove.pending}
              onClick={() =>
                remove.run(
                  () => setReadingGoal(goal.year, null),
                  () => {
                    onOpenChange(false);
                    toast("Meta removida.");
                  },
                  toast,
                )
              }
            >
              Remover
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" variant="yellow" loading={pending}>
            Salvar
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
