"use client";

import { useState } from "react";
import Modal from "@/components/shared/modal";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextArea,
  TextInput,
} from "@/components/shared/form";
import {
  deleteReadingSession,
  logReadingSession,
  updateReadingSession,
} from "@/lib/actions/sessions";
import { toast } from "@/components/shared/toast";
import { useConfirm } from "@/components/shared/use-confirm";
import { useAction } from "./use-action";
import PartialDateInput from "./partial-date-input";
import PositionField, { usePosition } from "./position-field";
import { DurationField, PageCountField, WrongTotal } from "./progress-modal";
import { fmtDuration, type ReadingFormat } from "@/lib/progress";
import type { EditableSession } from "@/lib/reading-sessions";

export interface ReadingOption {
  id: string;
  title: string;
  currentPage: number;
  pageCount: number | null;
  format?: ReadingFormat;
  progressPercent?: number | null;
  audioPosition?: number | null;
  audioLength?: number | null;
}

interface LogSessionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  books: ReadingOption[];
  today: string;
  session?: EditableSession;
  onReachedEnd?: (bookId: string) => void;
}

export default function LogSessionModal({
  open,
  onOpenChange,
  books,
  today,
  session,
  onReachedEnd,
}: LogSessionModalProps) {
  const [bookId, setBookId] = useState(books[0]?.id ?? "");
  const book = books.find((b) => b.id === bookId) ?? books[0];
  const [date, setDate] = useState<string | null>(session?.date ?? today);
  const [total, setTotal] = useState<string | null>(null);
  const [position, setPosition] = useState(
    session?.audioPosition ? fmtDuration(session.audioPosition) : "",
  );
  const [minutes, setMinutes] = useState(
    session ? String(session.minutes) : "",
  );
  const [note, setNote] = useState(session?.note ?? "");
  const { pending, error, run } = useAction();
  const removing = useAction();
  const { confirm, confirmDialog } = useConfirm();

  const format = session?.format ?? book?.format ?? "PRINT";
  const reach = usePosition({
    bookId: book?.id ?? "",
    format,
    total: Number(total) || book?.pageCount || undefined,
    page: session ? String(session.pageEnd) : "",
    percent: session?.percent != null ? String(session.percent) : "",
  });
  const pagesRead =
    book && reach.page && !session
      ? Math.max(0, Number(reach.page) - book.currentPage)
      : 0;

  const dateInvalid = !date || date > today.slice(0, date.length);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!book || dateInvalid) return;
    const input = {
      date: date!,
      pageEnd: reach.page,
      percentEnd: reach.percent,
      audioPosition: position,
      minutes,
      note,
      pageCount: total,
    };
    if (session) {
      run(
        () => updateReadingSession(session.id, input),
        () => {
          onOpenChange(false);
          toast("Registro atualizado.");
        },
      );
      return;
    }
    run(
      () => logReadingSession(book.id, input),
      (data) => {
        onOpenChange(false);
        reach.clear();
        setPosition("");
        setMinutes("");
        setNote("");
        setTotal(null);
        toast("Leitura registrada no diário.");
        if (data?.reachedEnd) onReachedEnd?.(book.id);
      },
    );
  };

  const remove = async (s: EditableSession) => {
    const sure = await confirm({
      title: "Apagar esse registro do diário?",
      description: "Isso não pode ser desfeito.",
      confirmLabel: "Apagar registro",
    });
    if (!sure) return;
    removing.run(
      () => deleteReadingSession(s.id),
      () => {
        onOpenChange(false);
        toast("Registro apagado.");
      },
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      detail={session ? book?.title : undefined}
      title={session ? "Editar registro" : "Registrar leitura"}
      description={
        session
          ? "As páginas dos registros seguintes são recalculadas."
          : books.length
            ? "Anote até onde você chegou e quanto tempo leu. Não lembra o dia? Pode colocar só o mês ou o ano."
            : undefined
      }
    >
      {!books.length ? (
        <p className="m-0 text-[14px] text-(--ink-3) leading-[1.55]">
          Você não está lendo nenhum livro agora. Abra um livro e marque como
          “Lendo” para registrar sessões no diário.
        </p>
      ) : (
        <form onSubmit={submit}>
          <FormError message={error || removing.error} />
          {books.length > 1 && (
            <FormField label="Livro">
              <select
                value={book?.id}
                onChange={(e) => {
                  setBookId(e.target.value);
                  setTotal(null);
                }}
                className="w-full h-11 rounded-[14px] border-[1.5px] border-[rgba(var(--ink-rgb),0.14)] bg-(--cream-card) px-3 text-[14px] text-(--ink-2) outline-none focus:border-(--ink-3)"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <PartialDateInput
            label="Quando"
            value={date}
            onChange={setDate}
            today={today}
          />
          {book && !session && !book.pageCount && format === "PRINT" && (
            <PageCountField value={total ?? ""} onChange={setTotal} />
          )}
          <div className="grid grid-cols-2 gap-3.5">
            {format === "AUDIO" ? (
              <DurationField
                label="Ouvi até"
                value={position}
                onChange={setPosition}
                required={!session || session.audioPosition != null}
                hint={
                  book?.audioLength
                    ? `de ${fmtDuration(book.audioLength)}`
                    : book?.audioPosition
                      ? `antes: ${fmtDuration(book.audioPosition)}`
                      : "Ex.: 2h15"
                }
              />
            ) : (
              <PositionField
                position={reach}
                labels={{ page: "Parei na página", percent: "Parei em (%)" }}
                placeholder={String(book?.currentPage ?? 0)}
                note={pagesRead ? `+${pagesRead} pgs` : ""}
              />
            )}
            <FormField
              label={format === "AUDIO" ? "Minutos ouvidos" : "Minutos"}
              hint="Obrigatório"
            >
              <TextInput
                type="number"
                inputMode="numeric"
                min={1}
                max={1440}
                required
                value={minutes}
                placeholder="30"
                onChange={(e) => setMinutes(e.target.value)}
              />
            </FormField>
          </div>
          {book?.pageCount &&
          (format === "PRINT" ||
            (format === "EBOOK" && reach.unit === "page")) ? (
            <WrongTotal
              pageCount={book.pageCount}
              value={total}
              onChange={setTotal}
            />
          ) : null}
          <FormField label="Nota" hint="Opcional. Aparece no seu diário.">
            <TextArea
              value={note}
              maxLength={500}
              placeholder="Um trecho, um lugar, um pensamento…"
              onChange={(e) => setNote(e.target.value)}
            />
          </FormField>
          <FormActions>
            {session && (
              <Button
                type="button"
                variant="danger"
                className="mr-auto"
                loading={removing.pending}
                disabled={pending}
                onClick={() => remove(session)}
              >
                Apagar
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="yellow"
              loading={pending}
              disabled={dateInvalid || removing.pending}
            >
              {session ? "Salvar" : "Registrar"}
            </Button>
          </FormActions>
          {confirmDialog}
        </form>
      )}
    </Modal>
  );
}
