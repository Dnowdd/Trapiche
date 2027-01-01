"use client";

import { useState } from "react";
import Modal from "@/components/shared/modal";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextArea,
} from "@/components/shared/form";
import { abandonBook } from "@/lib/actions/shelf";
import { percentOfPage, type ReadingFormat } from "@/lib/progress";
import PositionField, { usePosition } from "./position-field";
import { useAction } from "./use-action";

interface AbandonModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookId: string;
  title: string;
  currentPage: number;
  pageCount: number | null;
  format: ReadingFormat;
}

export default function AbandonModal({
  open,
  onOpenChange,
  bookId,
  title,
  currentPage,
  pageCount,
  format,
}: AbandonModalProps) {
  const reach = usePosition({
    bookId,
    format: pageCount ? format : "PRINT",
    total: pageCount || undefined,
    page: String(currentPage || ""),
    percent:
      currentPage && pageCount
        ? String(percentOfPage(currentPage, pageCount))
        : "",
  });
  const [reason, setReason] = useState("");
  const [again, setAgain] = useState(true);
  const { pending, error, run } = useAction();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () =>
        abandonBook(bookId, {
          page: reach.page || 0,
          reason,
          wantsToReturn: again,
        }),
      () => onOpenChange(false),
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Abandonar ${title}?`}
      description="Abandonar também é leitura. O livro vai para a aba Abandonos do seu perfil."
    >
      <form onSubmit={submit}>
        <FormError message={error} />
        <PositionField
          position={reach}
          labels={{
            page: "Parou em qual página?",
            percent: "Parou em quantos %?",
          }}
          placeholder="0"
          required={false}
        />
        <FormField label="Por quê?" hint="Opcional. Aparece no seu perfil.">
          <TextArea
            value={reason}
            maxLength={500}
            placeholder="Só não engatou, não era o momento…"
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
        <div
          className="flex gap-2"
          role="radiogroup"
          aria-label="Pretende voltar?"
        >
          {[
            { v: true, label: "Pretendo voltar" },
            { v: false, label: "Não pretendo" },
          ].map((o) => (
            <button
              key={String(o.v)}
              type="button"
              role="radio"
              aria-checked={again === o.v}
              onClick={() => setAgain(o.v)}
              className="text-[13px] font-medium py-2 px-3.5 rounded-full border border-[rgba(var(--ink-rgb),0.15)] text-(--ink-3) cursor-pointer hover:bg-(--yellow-soft) aria-checked:bg-(--ink-2) aria-checked:text-(--yellow) aria-checked:border-(--ink-2)"
            >
              {o.label}
            </button>
          ))}
        </div>
        <FormActions>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" loading={pending}>
            Abandonar
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
