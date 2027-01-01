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
import Switch from "@/components/shared/switch";
import { toast } from "@/components/shared/toast";
import { setPageCount } from "@/lib/actions/shelf";
import { useAction } from "./use-action";

export type PagesReach = "mine" | "google" | "everyone";

interface PagesModalProps {
  onClose: () => void;
  bookId: string;
  recorded: number | null;
  own: number | null;
  onShelf: boolean;
  reach: PagesReach;
}

export default function PagesModal({
  onClose,
  bookId,
  recorded,
  own,
  onShelf,
  reach,
}: PagesModalProps) {
  const [pages, setPages] = useState(String(own ?? recorded ?? ""));
  const [everyone, setEveryone] = useState(reach === "everyone");
  const { pending, error, run } = useAction();
  const restoring = useAction();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () => setPageCount(bookId, { pageCount: pages, everyone }),
      () => {
        toast(
          everyone
            ? "Total de páginas corrigido para todo mundo."
            : "Total de páginas corrigido para você.",
        );
        onClose();
      },
    );
  };

  const restore = () =>
    restoring.run(
      () => setPageCount(bookId, { pageCount: null }),
      () => {
        toast(`Voltou para ${recorded} páginas.`);
        onClose();
      },
    );

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Quantas páginas tem o seu livro?"
      description={
        everyone
          ? "O número muda no registro do livro e aparece para todos os leitores."
          : "O número vale só para você e passa a contar no seu progresso, na previsão e nas estatísticas."
      }
    >
      <form onSubmit={submit}>
        <FormError message={error || restoring.error} />
        <FormField
          label="Total de páginas"
          hint={
            recorded
              ? `No registro do livro: ${recorded} páginas.`
              : "O registro do livro está sem esse número."
          }
        >
          <TextInput
            type="number"
            inputMode="numeric"
            min={1}
            max={10000}
            required
            autoFocus
            value={pages}
            placeholder="Ex.: 320"
            onChange={(e) => setPages(e.target.value)}
          />
        </FormField>
        {reach === "everyone" && onShelf && (
          <div className="border-t border-(--rule)">
            <Switch
              label="Corrigir para todo mundo"
              description="Desligue para mudar só na sua estante."
              checked={everyone}
              onChange={setEveryone}
            />
          </div>
        )}
        {reach === "google" && (
          <p className="m-0 text-[13px] leading-normal text-(--ink-4)">
            Este registro vem do Google Books, que não deixa mudar os dados para
            todo mundo.
          </p>
        )}
        <FormActions>
          {own != null && recorded ? (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto"
              loading={restoring.pending}
              disabled={pending}
              onClick={restore}
            >
              Voltar para {recorded}
            </Button>
          ) : null}
          <Button
            type="submit"
            loading={pending}
            disabled={restoring.pending || !pages}
          >
            Salvar
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
