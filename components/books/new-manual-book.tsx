"use client";

import { useRouter } from "next/navigation";
import { toast } from "@/components/shared/toast";
import { createManualBook } from "@/lib/actions/books";
import ManualBookForm, { type ManualBookValues } from "./manual-book-form";

const empty: ManualBookValues = {
  title: "",
  subtitle: "",
  authors: "",
  publisher: "",
  publishedDate: "",
  pageCount: "",
  language: "pt",
  isbn: "",
};

export default function NewManualBook({
  prefill,
}: {
  prefill: Partial<ManualBookValues>;
}) {
  const router = useRouter();
  return (
    <ManualBookForm
      initial={{ ...empty, ...prefill }}
      submitLabel="Cadastrar livro"
      action={createManualBook}
      onDone={(data) => {
        if (!data) return;
        toast(
          data.existing
            ? "Esse livro já estava no Trapiche."
            : "Livro cadastrado.",
        );
        router.push(`/book/${data.id}`);
      }}
    />
  );
}
