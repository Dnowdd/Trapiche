"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, FormError } from "@/components/shared/form";
import { SeaBack, SeaFront } from "@/components/shared/sea";
import { Pier } from "@/components/shared/voyage";
import type { ImportShelf } from "@/lib/import/csv";
import { parseList } from "@/lib/import/list";
import { saveList } from "@/lib/import/saved-list";
import Barge from "./barge";
import ListField from "./list-field";

export default function ListLoader({
  importHref,
  children,
}: {
  importHref: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  const [shelf, setShelf] = useState<ImportShelf>("READ");
  const [error, setError] = useState("");
  const settled = useDeferredValue(text);
  const books = useMemo(() => parseList(settled), [settled]);

  const load = () => {
    if (!parseList(text).length) {
      setError("Cole ou digite pelo menos um livro.");
      form.current?.querySelector("textarea")?.focus();
      return;
    }
    saveList({ text, shelf });
    router.push(importHref);
  };

  return (
    <header className="dawn relative overflow-hidden rounded-[22px] px-4 pt-8 pb-66 sm:px-12 sm:pt-13 sm:pb-76 md:rounded-[30px] lg:pb-28">
      <div className="relative z-10 grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)]">
        <div className="lg:min-h-130">{children}</div>
        <form
          ref={form}
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
          className="self-start rounded-[22px] bg-(--cream) p-4 text-(--ink) shadow-(--shadow-lift) sm:p-6"
        >
          <ListField
            text={text}
            shelf={shelf}
            onText={(value) => {
              setText(value);
              setError("");
            }}
            onShelf={setShelf}
          />
          <FormError message={error} />
          <p
            aria-live="polite"
            className="m-0 mt-5 min-h-11 text-[14px] leading-normal text-(--ink-3)"
          >
            {books.length ? (
              <>
                <strong className="font-semibold text-(--ink)">
                  {books.length === 1
                    ? "1 livro a bordo"
                    : `${books.length} livros a bordo`}
                </strong>
                . No próximo passo você confere tudo antes de importar.
              </>
            ) : (
              "Vale lista do bloco de notas, do WhatsApp ou de uma planilha."
            )}
          </p>
          <Button type="submit" className="mt-3 h-12 w-full text-[16px]">
            Levar para o Trapiche
          </Button>
        </form>
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-64 overflow-hidden sm:h-72"
      >
        <div className="absolute top-0 left-[38%] size-28 rounded-full bg-(--dawn-sun) sm:size-44 lg:left-[36%]" />
        <SeaBack far="h-20 sm:h-24" near="h-14 sm:h-18" />
        <Pier className="absolute right-4 bottom-3 z-1 w-52 max-lg:hidden" />
        <Barge
          books={books}
          className="absolute bottom-4 left-1/2 z-1 w-[88%] max-w-105 -translate-x-1/2 sm:bottom-5 lg:left-12 lg:w-[42%] lg:max-w-120 lg:translate-x-0"
        />
        <SeaFront className="h-9 sm:h-11" />
      </div>
    </header>
  );
}
