"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BookCover from "@/components/shared/book-cover";
import Modal from "@/components/shared/modal";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextInput,
} from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { loadEditions, switchEdition } from "@/lib/actions/shelf";
import { pageFromFraction, type ReadingFormat } from "@/lib/progress";
import type { EditionItem } from "@/lib/queries/book";
import { settle, useAction } from "./use-action";

type Edition = Pick<
  EditionItem,
  "cover" | "publisher" | "year" | "pages" | "isbn"
>;
type Listed = Edition & { onShelf: boolean };

export interface MarkedCopy {
  id: string;
  status: string | null;
  format: ReadingFormat;
  currentPage: number;
  pageCount: number | null;
}

function detailsOf({ year, pages }: Edition) {
  return [year, pages ? `${pages} páginas` : null].filter(Boolean).join(", ");
}

function EditionSummary({ edition }: { edition: Edition }) {
  const details = detailsOf(edition);
  return (
    <>
      <span className="w-12 shrink-0">
        <BookCover
          book={edition.cover}
          size="sm"
          style={{ width: "100%", aspectRatio: "2/3" }}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold text-(--ink-2) leading-snug line-clamp-2">
          {edition.publisher ?? "Editora não informada"}
        </span>
        {details && (
          <span className="block mt-0.5 text-[13px] text-(--ink-4)">
            {details}
          </span>
        )}
        {edition.isbn && (
          <span className="block text-[12px] tabular-nums text-(--ink-4)">
            ISBN {edition.isbn}
          </span>
        )}
      </span>
    </>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-label="Buscando edições">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3.5 py-2.5 animate-pulse">
          <div className="w-12 aspect-2/3 rounded bg-[rgba(var(--ink-rgb),0.08)]" />
          <div className="flex-1">
            <div className="h-3.5 w-2/5 rounded bg-[rgba(var(--ink-rgb),0.08)]" />
            <div className="mt-2 h-3 w-1/3 rounded bg-[rgba(var(--ink-rgb),0.06)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Confirm({
  from,
  target,
  onBack,
  onDone,
}: {
  from: MarkedCopy;
  target: Edition;
  onBack: () => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const reading = from.status === "READING" || from.status === "REREADING";
  const asksPage =
    reading &&
    from.format === "PRINT" &&
    from.currentPage > 0 &&
    from.pageCount !== target.pages;
  const suggested =
    from.pageCount && target.pages
      ? pageFromFraction(
          Math.min(1, from.currentPage / from.pageCount),
          target.pages,
        )
      : Math.min(from.currentPage, target.pages ?? from.currentPage);
  const [page, setPage] = useState(String(suggested));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () =>
        switchEdition(
          from.id,
          target.cover.id,
          asksPage ? { currentPage: page || 0 } : {},
        ),
      () => {
        toast("Agora esta é a sua edição.");
        onDone();
        router.replace(`/book/${target.cover.id}`);
      },
    );
  };

  return (
    <form onSubmit={submit}>
      <FormError message={error} />
      <div className="flex items-center gap-3.5 mb-5">
        <EditionSummary edition={target} />
      </div>
      {asksPage && (
        <FormField
          label="Em que página você está nesta edição?"
          hint={`Na outra você marcou a página ${from.currentPage}${from.pageCount ? ` de ${from.pageCount}` : ""}.`}
        >
          <TextInput
            type="number"
            min={0}
            max={target.pages ?? undefined}
            inputMode="numeric"
            required
            placeholder="Ex.: 120"
            value={page}
            onChange={(e) => setPage(e.target.value)}
          />
        </FormField>
      )}
      <FormActions>
        <Button type="button" variant="ghost" onClick={onBack}>
          Voltar
        </Button>
        <Button type="submit" loading={pending}>
          Usar esta edição
        </Button>
      </FormActions>
    </form>
  );
}

function EditionList({
  bookId,
  onPick,
}: {
  bookId: string;
  onPick: (edition: Edition) => void;
}) {
  const [editions, setEditions] = useState<Listed[] | null>(null);
  const [partial, setPartial] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    settle(() => loadEditions(bookId)).then((result) => {
      if (!live) return;
      if (!result.ok) return setError(result.error);
      setEditions(result.data?.editions ?? []);
      setPartial(result.data?.partial ?? false);
    });
    return () => {
      live = false;
    };
  }, [bookId]);

  if (error) return <FormError message={error} />;
  if (!editions) return <ListSkeleton />;
  return (
    <>
      {partial && (
        <p className="m-0 mb-3 text-[13px] text-(--ink-3)">
          Uma das fontes não respondeu. Pode faltar edição na lista.
        </p>
      )}
      {editions.length > 0 ? (
        <ul className="m-0 -mx-2.5 p-0 list-none">
          {editions.map((e) => (
            <li key={e.cover.id}>
              {e.onShelf ? (
                <div className="flex items-center gap-3.5 px-2.5 py-2.5">
                  <EditionSummary edition={e} />
                  <span className="shrink-0 text-[13px] text-(--ink-4)">
                    Já na estante
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onPick(e)}
                  className="w-full flex items-center gap-3.5 px-2.5 py-2.5 rounded-[14px] text-left cursor-pointer transition-colors duration-120 hover:bg-(--yellow-soft)"
                >
                  <EditionSummary edition={e} />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[14px] text-(--ink-3)">
          Não achamos outra edição deste livro.
        </p>
      )}
      <p className="m-0 mt-4 pt-4 border-t border-(--rule) text-[13px] text-(--ink-3) leading-normal">
        Não achou a sua?{" "}
        <Link
          prefetch={false}
          href="/search"
          className="font-semibold text-(--ink-2) underline underline-offset-2"
        >
          Busque pelo ISBN
        </Link>{" "}
        e toque em “Usar esta edição” na página dela.
      </p>
    </>
  );
}

export default function SwitchEditionModal({
  from,
  target,
  onClose,
}: {
  from: MarkedCopy;
  target?: Edition;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<Edition | null>(target ?? null);
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={picked ? "Usar esta edição?" : "Trocar edição"}
      description={
        picked
          ? "Status, leituras, resenha, citações, empréstimos e listas passam para ela."
          : "Escolha a edição que você tem. Nada do que você marcou se perde."
      }
    >
      {picked ? (
        <Confirm
          key={picked.cover.id}
          from={from}
          target={picked}
          onBack={target ? onClose : () => setPicked(null)}
          onDone={onClose}
        />
      ) : (
        <EditionList bookId={from.id} onPick={setPicked} />
      )}
    </Modal>
  );
}
