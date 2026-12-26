"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Modal from "@/components/shared/modal";
import { Button, FormError, TextInput } from "@/components/shared/form";
import { useAction } from "@/components/reading/use-action";
import { addBookToList } from "@/lib/actions/lists";
import type { SearchResult } from "@/lib/types/book";

const DEBOUNCE_MS = 400;

interface Found {
  items: SearchResult[];
  google: SearchResult[];
  readers: SearchResult[];
  degraded: boolean;
}

type Outcome = { query: string } & (
  { found: Found } | { error: "limited" | "failed" }
);

async function searchBooks(
  query: string,
  signal: AbortSignal,
): Promise<Outcome> {
  const res = await fetch(
    `/api/books/search?q=${encodeURIComponent(query)}&max=8`,
    { signal },
  );
  if (!res.ok)
    return { query, error: res.status === 429 ? "limited" : "failed" };
  return { query, found: await res.json() };
}

function Result({
  book,
  listed,
  busy,
  onAdd,
}: {
  book: SearchResult;
  listed: boolean;
  busy: boolean;
  onAdd: () => void;
}) {
  return (
    <li className="flex items-center gap-3 py-2.5 border-b border-(--rule) last:border-b-0">
      <div className="w-9 h-13.5 rounded-[3px] shrink-0 overflow-hidden bg-(--cream-deep)">
        {book.coverUrl && (
          <Image
            src={book.coverUrl}
            alt=""
            width={36}
            height={54}
            className="object-cover w-full h-full"
          />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[14px] font-semibold text-(--ink) leading-[1.3] line-clamp-2">
          {book.title}
        </div>
        <div className="mt-0.5 text-[12px] text-(--ink-4) truncate">
          {[book.authors.join(", "), book.year].filter(Boolean).join(" · ")}
        </div>
      </div>
      {listed ? (
        <span className="shrink-0 text-[12px] font-semibold text-(--ink-3)">
          Na lista ✓
        </span>
      ) : (
        <Button
          type="button"
          variant="ghost"
          className="h-9 px-3 text-[12px] shrink-0"
          loading={busy}
          aria-label={`Adicionar ${book.title}`}
          onClick={onAdd}
        >
          Adicionar
        </Button>
      )}
    </li>
  );
}

function BookFinder({
  listId,
  bookIds,
}: {
  listId: string;
  bookIds: string[];
}) {
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const { pending, error, setError, run } = useAction();
  const trimmed = query.trim();
  const searchable = trimmed.length >= 2;

  useEffect(() => {
    if (!searchable) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        searchBooks(trimmed, controller.signal)
          .catch((): Outcome => ({ query: trimmed, error: "failed" }))
          .then((next) => {
            if (!controller.signal.aborted) setOutcome(next);
          }),
      DEBOUNCE_MS,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchable, attempt]);

  const add = (id: string) => {
    setBusy(id);
    run(
      () => addBookToList(listId, id),
      () => setAdded((prev) => [...prev, id]),
    );
  };

  const retry = () => {
    setOutcome(null);
    setAttempt((n) => n + 1);
  };

  const rows = (books: SearchResult[]) => (
    <ul className="m-0 p-0 list-none">
      {books.map((b) => (
        <Result
          key={b.id}
          book={b}
          listed={bookIds.includes(b.id) || added.includes(b.id)}
          busy={pending && busy === b.id}
          onAdd={() => add(b.id)}
        />
      ))}
    </ul>
  );

  const retryButton = (
    <button
      type="button"
      className="font-semibold text-(--ink-2) underline underline-offset-2 cursor-pointer"
      onClick={retry}
    >
      Tentar de novo
    </button>
  );

  const results = () => {
    if (!searchable)
      return "Digite pelo menos 2 letras do título, do autor ou o ISBN.";
    if (outcome?.query !== trimmed)
      return (
        <span role="status" className="inline-flex items-center gap-2.5">
          <span className="w-4 h-4 rounded-full border-2 border-(--ink-4) border-t-transparent animate-spin" />
          Buscando “{trimmed}”…
        </span>
      );
    if ("error" in outcome)
      return (
        <>
          {outcome.error === "limited"
            ? "Muitas buscas seguidas. Espere alguns segundos."
            : "A busca falhou."}{" "}
          {retryButton}
        </>
      );
    const { items, google, readers, degraded } = outcome.found;
    const total = items.length + google.length + readers.length;
    const outage = degraded && (
      <p className="m-0">
        O catálogo de livros está fora do ar, então faltam resultados.{" "}
        {retryButton}
      </p>
    );
    if (!total) return outage || <>Nada encontrado para “{trimmed}”.</>;
    return (
      <>
        {outage}
        {rows(items)}
        {google.length > 0 && (
          <>
            <div className="mt-3 flex items-center justify-between font-mono text-[10px] text-(--ink-4) tracking-[0.08em] uppercase">
              Google Books
              {/* eslint-disable-next-line @next/next/no-img-element -- Google's branding rules require the unaltered official badge. */}
              <img
                src="/powered-by-google.png"
                alt="Powered by Google"
                width={62}
                height={30}
                className="h-4 w-auto"
              />
            </div>
            {rows(google)}
          </>
        )}
        {readers.length > 0 && (
          <>
            <div className="mt-3 font-mono text-[10px] text-(--ink-4) tracking-[0.08em] uppercase">
              Cadastrados por leitores
            </div>
            {rows(readers)}
          </>
        )}
      </>
    );
  };

  return (
    <>
      <FormError message={error} />
      <TextInput
        type="search"
        value={query}
        autoFocus
        autoComplete="off"
        aria-label="Buscar livros para a lista"
        placeholder="Título, autor ou ISBN"
        onChange={(e) => {
          setQuery(e.target.value);
          setError("");
        }}
      />
      <div className="mt-3 min-h-60 max-h-[45vh] overflow-y-auto text-[13px] text-(--ink-4)">
        {results()}
      </div>
    </>
  );
}

export default function AddBooks({
  listId,
  bookIds,
}: {
  listId: string;
  bookIds: string[];
}) {
  const [open, setOpen] = useState(false);
  const empty = bookIds.length === 0;

  return (
    <>
      <div
        className={
          empty
            ? "mt-10 border-[1.5px] border-dashed border-[rgba(var(--ink-rgb),0.22)] rounded-[18px] py-12 px-8 text-center"
            : "mt-6 flex justify-end"
        }
      >
        {empty && (
          <>
            <div className="text-[16px] font-semibold text-(--ink-2)">
              Lista vazia por enquanto
            </div>
            <p className="m-0 mt-1.5 mb-5 text-[13px] text-(--ink-4)">
              Busque os livros e adicione sem sair daqui.
            </p>
          </>
        )}
        <Button
          type="button"
          variant={empty ? "primary" : "ghost"}
          className={empty ? undefined : "h-9 px-3.5 text-[12px]"}
          onClick={() => setOpen(true)}
        >
          Adicionar livros
        </Button>
      </div>
      <Modal
        open={open}
        onOpenChange={setOpen}
        eyebrow="Listas"
        title="Adicionar livros"
        width={560}
      >
        <BookFinder listId={listId} bookIds={bookIds} />
      </Modal>
    </>
  );
}
