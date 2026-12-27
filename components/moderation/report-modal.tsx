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
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import { reportContent } from "@/lib/actions/reports";
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons";

export type ReportTarget =
  | { reviewId: string }
  | { commentId: string }
  | { quoteId: string }
  | { listId: string }
  | { profileId: string };

function nounOf(target: ReportTarget) {
  if ("reviewId" in target) return "esta resenha";
  if ("commentId" in target) return "este comentário";
  if ("quoteId" in target) return "esta citação";
  if ("listId" in target) return "esta lista";
  return "este perfil";
}

export default function ReportModal({
  open,
  onOpenChange,
  target,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ReportTarget;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const { pending, error, setError, run } = useAction();
  const noun = nounOf(target);
  const reasons = (Object.keys(REPORT_REASONS) as ReportReason[]).filter(
    (key) => !("profileId" in target && key === "spoiler"),
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) {
      setError("Escolha um motivo.");
      return;
    }
    run(
      () => reportContent({ ...target, reason, details }),
      () => {
        onOpenChange(false);
        toast("Denúncia enviada. Obrigado por avisar.");
      },
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Denunciar"
      title={`O que há de errado com ${noun}?`}
      description="A moderação analisa cada denúncia. A pessoa denunciada não fica sabendo quem denunciou."
    >
      <form onSubmit={submit}>
        <FormError message={error} />
        <div role="radiogroup" className="flex flex-col gap-2 mb-4">
          {reasons.map((key) => (
            <label
              key={key}
              className="flex items-center gap-3 rounded-[12px] border border-[rgba(var(--ink-rgb),0.12)] px-4 py-3 text-[14px] text-(--ink-2) cursor-pointer has-checked:border-(--ink-2) has-checked:bg-(--cream-card)"
            >
              <input
                type="radio"
                name="reason"
                value={key}
                checked={reason === key}
                onChange={() => setReason(key)}
                className="size-4 accent-(--ink-2)"
              />
              {REPORT_REASONS[key]}
            </label>
          ))}
        </div>
        <FormField label="Detalhes" hint="Opcional.">
          <TextArea
            value={details}
            maxLength={500}
            className="min-h-20"
            onChange={(e) => setDetails(e.target.value)}
          />
        </FormField>
        <FormActions>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            Enviar denúncia
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
