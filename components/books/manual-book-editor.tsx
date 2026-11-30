"use client";

import { useState } from "react";
import Modal from "@/components/shared/modal";
import { toast } from "@/components/shared/toast";
import { updateManualBook } from "@/lib/actions/books";
import ManualBookForm, { type ManualBookValues } from "./manual-book-form";

export default function ManualBookEditor({
  bookId,
  initial,
}: {
  bookId: string;
  initial: ManualBookValues;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-[12px] font-semibold text-(--ink-2) border-b border-(--ink-4) pb-px cursor-pointer hover:text-(--ink)"
      >
        Editar dados
      </button>
      {open && (
        <Modal
          open
          onOpenChange={setOpen}
          eyebrow="Seu cadastro"
          title="Editar dados do livro"
          description="Você pode editar enquanto só você usa este livro."
          width={560}
        >
          <ManualBookForm
            initial={initial}
            submitLabel="Salvar"
            action={(values) => updateManualBook(bookId, values)}
            onDone={() => {
              setOpen(false);
              toast("Dados do livro atualizados.");
            }}
          />
        </Modal>
      )}
    </>
  );
}
