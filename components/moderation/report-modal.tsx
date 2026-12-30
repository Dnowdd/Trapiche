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
import { reportAssistantAnswer, reportContent } from "@/lib/actions/reports";
import {
  ASSISTANT_REPORT_REASONS,
  BOOK_REPORT_REASONS,
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  type AssistantReportReason,
  type BookReportReason,
  type ReportReason,
} from "@/lib/report-reasons";

export type ReportTarget =
  | { reviewId: string }
  | { commentId: string }
  | { quoteId: string }
  | { listId: string }
  | { profileId: string }
  | { bookId: string }
  | { assistantMessageId: string };

function nounOf(target: ReportTarget) {
  if ("reviewId" in target) return "esta resenha";
  if ("commentId" in target) return "este comentário";
  if ("quoteId" in target) return "esta citação";
  if ("listId" in target) return "esta lista";
  if ("bookId" in target) return "este livro";
  if ("assistantMessageId" in target) return "esta resposta";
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
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const { pending, error, setError, run } = useAction();
  const noun = nounOf(target);
  const assistant = "assistantMessageId" in target;
  const book = "bookId" in target;
  const reasons = Object.entries(
    assistant
      ? ASSISTANT_REPORT_REASONS
      : book
        ? BOOK_REPORT_REASONS
        : REPORT_REASONS,
  ).filter(([key]) => !("profileId" in target && key === "spoiler"));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) {
      setError("Escolha um motivo.");
      return;
    }
    run(
      () =>
        "assistantMessageId" in target
          ? reportAssistantAnswer({
              messageId: target.assistantMessageId,
              reason: reason as AssistantReportReason,
              details,
            })
          : reportContent({
              ...target,
              reason: reason as ReportReason | BookReportReason,
              details,
            }),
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
      title={`O que há de errado com ${noun}?`}
      description={
        assistant
          ? "A moderação recebe uma cópia desta resposta e da sua pergunta. O resto da conversa não é enviado."
          : book
            ? "A moderação confere o livro e pode tirá-lo do ar. Quem cadastrou o livro não fica sabendo quem denunciou."
            : "A moderação analisa cada denúncia. A pessoa denunciada não fica sabendo quem denunciou."
      }
    >
      <form onSubmit={submit}>
        <FormError message={error} />
        <div role="radiogroup" className="flex flex-col gap-2 mb-4">
          {reasons.map(([key, label]) => (
            <label
              key={key}
              className="flex items-center gap-3 rounded-[14px] border border-[rgba(var(--ink-rgb),0.12)] px-4 py-3 text-[14px] text-(--ink-2) cursor-pointer has-checked:border-(--ink-2) has-checked:bg-(--cream-card)"
            >
              <input
                type="radio"
                name="reason"
                value={key}
                checked={reason === key}
                onChange={() => setReason(key)}
                className="size-4 accent-(--ink-2)"
              />
              {label}
            </label>
          ))}
        </div>
        <FormField label="Detalhes" hint="Opcional.">
          <TextArea
            value={details}
            maxLength={REPORT_DETAILS_MAX}
            placeholder="Conte o que aconteceu, se quiser"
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
