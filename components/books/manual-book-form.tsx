"use client";

import { useState } from "react";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextInput,
} from "@/components/shared/form";
import { useAction } from "@/components/reading/use-action";
import type { ActionResult } from "@/lib/actions/result";
import type { ManualBookInput } from "@/lib/actions/books";

export type ManualBookValues = Required<{
  [K in keyof ManualBookInput]: string;
}>;

export default function ManualBookForm<T>({
  initial,
  submitLabel,
  action,
  onDone,
}: {
  initial: ManualBookValues;
  submitLabel: string;
  action: (values: ManualBookValues) => Promise<ActionResult<T>>;
  onDone: (data: T | undefined) => void;
}) {
  const [form, setForm] = useState(initial);
  const { pending, error, run } = useAction();
  const set =
    (k: keyof ManualBookValues) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => action(form), onDone);
      }}
    >
      <FormError message={error} />
      <FormField label="Título">
        <TextInput
          value={form.title}
          placeholder="Capitães da Areia"
          required
          maxLength={300}
          onChange={set("title")}
        />
      </FormField>
      <FormField label="Subtítulo" hint="Opcional">
        <TextInput
          value={form.subtitle}
          placeholder="Se o livro tiver"
          maxLength={300}
          onChange={set("subtitle")}
        />
      </FormField>
      <FormField label="Autores" hint="Mais de um? Separe por vírgula.">
        <TextInput
          value={form.authors}
          placeholder="Jorge Amado"
          required
          onChange={set("authors")}
        />
      </FormField>
      <div className="grid sm:grid-cols-2 gap-x-3">
        <FormField label="Editora" hint="Opcional">
          <TextInput
            value={form.publisher}
            placeholder="Companhia das Letras"
            maxLength={200}
            onChange={set("publisher")}
          />
        </FormField>
        <FormField
          label="ISBN"
          hint="Opcional. Fica perto do código de barras."
        >
          <TextInput
            value={form.isbn}
            inputMode="numeric"
            placeholder="978…"
            onChange={set("isbn")}
          />
        </FormField>
      </div>
      <div className="grid grid-cols-3 gap-x-3">
        <FormField label="Ano">
          <TextInput
            value={form.publishedDate}
            inputMode="numeric"
            placeholder="2024"
            onChange={set("publishedDate")}
          />
        </FormField>
        <FormField label="Páginas">
          <TextInput
            value={form.pageCount}
            placeholder="280"
            inputMode="numeric"
            onChange={set("pageCount")}
          />
        </FormField>
        <FormField label="Idioma" hint="pt, en, es…">
          <TextInput
            value={form.language}
            placeholder="pt"
            maxLength={10}
            onChange={set("language")}
          />
        </FormField>
      </div>
      <FormActions>
        <Button type="submit" loading={pending}>
          {submitLabel}
        </Button>
      </FormActions>
    </form>
  );
}
