"use client";

import { useState } from "react";
import Modal from "@/components/shared/modal";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextInput,
} from "@/components/shared/form";
import { updateProgress } from "@/lib/actions/shelf";
import { fmtDuration, type ReadingFormat } from "@/lib/progress";
import { useAction } from "./use-action";
import PartialDateInput from "./partial-date-input";
import PositionField, { usePosition } from "./position-field";

export function PageCountField({
  value,
  onChange,
  own,
}: {
  value: string;
  onChange: (value: string) => void;
  own?: boolean;
}) {
  return (
    <FormField
      label="Total de páginas"
      hint={
        own
          ? "O total certo do seu exemplar. Vale só para você."
          : "Esse livro veio sem o número de páginas. Se souber, conta pra gente."
      }
    >
      <TextInput
        type="number"
        inputMode="numeric"
        min={1}
        max={10000}
        value={value}
        placeholder="Ex.: 320"
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  );
}

export function WrongTotal({
  pageCount,
  value,
  onChange,
}: {
  pageCount: number;
  value: string | null;
  onChange: (value: string) => void;
}) {
  if (value != null)
    return <PageCountField own value={value} onChange={onChange} />;
  return (
    <p className="m-0 mb-4 text-[13px] text-(--ink-4)">
      Seu livro não tem {pageCount} páginas?{" "}
      <button
        type="button"
        onClick={() => onChange(String(pageCount))}
        className="font-semibold text-(--ink-2) underline underline-offset-2 cursor-pointer hover:text-(--ink)"
      >
        Corrigir total
      </button>
    </p>
  );
}

export function DurationField({
  label,
  value,
  onChange,
  hint,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  required?: boolean;
}) {
  return (
    <FormField label={label} hint={hint ?? "Ex.: 2h15, 2:15 ou 135 (minutos)."}>
      <TextInput
        inputMode="text"
        required={required}
        value={value}
        placeholder="2h15"
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  );
}

interface ProgressModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookId: string;
  today: string;
  currentPage: number;
  pageCount: number | null;
  startedAt: string;
  format?: ReadingFormat;
  progressPercent?: number | null;
  audioPosition?: number | null;
  audioLength?: number | null;
}

export default function ProgressModal({
  open,
  onOpenChange,
  bookId,
  today,
  currentPage,
  pageCount,
  startedAt,
  format = "PRINT",
  progressPercent = null,
  audioPosition = null,
  audioLength = null,
}: ProgressModalProps) {
  const [position, setPosition] = useState(
    audioPosition ? fmtDuration(audioPosition) : "",
  );
  const [length, setLength] = useState(
    audioLength ? fmtDuration(audioLength) : "",
  );
  const [start, setStart] = useState<string | null>(startedAt);
  const [total, setTotal] = useState<string | null>(null);
  const { pending, error, run } = useAction();
  const invalid = start === null || start > today.slice(0, start.length);
  const reach = usePosition({
    bookId,
    format,
    total: Number(total) || pageCount || undefined,
    page: String(currentPage),
    percent: progressPercent != null ? String(progressPercent) : "",
  });
  const asksTotal = format === "PRINT" && !pageCount;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    run(
      () =>
        updateProgress(bookId, {
          currentPage: reach.page,
          percent: reach.percent,
          audioPosition: position,
          audioLength: format === "AUDIO" ? length : undefined,
          startedAt: start,
          pageCount: total,
        }),
      () => onOpenChange(false),
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Editar progresso"
      description={
        format === "AUDIO"
          ? "Atualize até onde ouviu e quando começou. A data pode ser só o ano, o mês ou o dia."
          : format === "EBOOK"
            ? "Atualize até onde leu e quando começou. A data pode ser só o ano, o mês ou o dia."
            : "Corrija a página atual ou quando começou. A data é opcional: pode ser só o ano, o mês ou o dia certinho."
      }
    >
      <form onSubmit={submit}>
        <FormError message={error} />
        {format === "AUDIO" ? (
          <>
            <div className="grid grid-cols-2 gap-3.5">
              <DurationField
                label="Ouvi até"
                value={position}
                onChange={setPosition}
                required
              />
              <DurationField
                label="Duração total"
                value={length}
                onChange={setLength}
                hint="Opcional. Com ela, a gente calcula o %."
              />
            </div>
            <PartialDateInput
              label="Começou em"
              value={start}
              onChange={setStart}
              today={today}
            />
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3.5">
              <PositionField
                position={reach}
                labels={{ page: "Página atual", percent: "Lido (%)" }}
              />
              {asksTotal ? (
                <PageCountField value={total ?? ""} onChange={setTotal} />
              ) : (
                <PartialDateInput
                  label="Começou em"
                  value={start}
                  onChange={setStart}
                  today={today}
                />
              )}
            </div>
            {asksTotal ? (
              <PartialDateInput
                label="Começou em"
                value={start}
                onChange={setStart}
                today={today}
              />
            ) : pageCount && (format === "PRINT" || reach.unit === "page") ? (
              <WrongTotal
                pageCount={pageCount}
                value={total}
                onChange={setTotal}
              />
            ) : null}
          </>
        )}
        <FormActions>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" loading={pending} disabled={invalid}>
            Salvar
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
