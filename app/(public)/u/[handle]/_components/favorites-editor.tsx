"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import Modal from "@/components/shared/modal";
import BookCover from "@/components/shared/book-cover";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextInput,
} from "@/components/shared/form";
import { settle, useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { saveFavorites, searchMyShelf } from "@/lib/actions/shelf";
import type { Book } from "@/lib/types/book";

const MAX = 5;

function ShelfPicker({
  chosen,
  onPick,
}: {
  chosen: Book[];
  onPick: (book: Book) => void;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Book[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(
      async () => {
        const res = await settle(() => searchMyShelf(query.trim()));
        if (stale) return;
        setError(res.ok ? "" : res.error);
        setFound(res.ok ? (res.data ?? []) : []);
      },
      query ? 300 : 0,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  const options = found?.filter((b) => !chosen.some((c) => c.id === b.id));

  return (
    <div className="mt-5">
      <FormField label="Adicionar da sua estante">
        <TextInput
          type="search"
          value={query}
          placeholder="Título ou autor"
          onChange={(e) => setQuery(e.target.value)}
        />
      </FormField>
      <div aria-live="polite" className="min-h-37">
        {!options ? (
          <p className="m-0 text-[13px] text-(--ink-4)">Buscando…</p>
        ) : options.length === 0 ? (
          <p className="m-0 text-[13px] text-(--ink-4)">
            {error ||
              (query
                ? "Nenhum outro livro da sua estante com esse nome."
                : "Sua estante ainda não tem outros livros. Adicione alguns pela busca.")}
          </p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
            {options.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-label={`Adicionar ${b.title} aos favoritos`}
                onClick={() => onPick(b)}
                className="group w-19 shrink-0 text-left cursor-pointer"
              >
                <span className="relative block">
                  <BookCover
                    book={b}
                    size="sm"
                    style={{ width: 76, height: 114, padding: 6 }}
                  />
                  <span className="absolute right-1 bottom-1 size-6 rounded-full bg-(--ink-2) text-(--yellow) flex items-center justify-center group-hover:scale-110 transition-transform duration-120">
                    <Plus className="size-3.5" strokeWidth={2.6} />
                  </span>
                </span>
                <span className="mt-1.5 block text-[11px] font-medium text-(--ink-2) leading-tight line-clamp-2">
                  {b.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function FavoritesEditor({ favorites }: { favorites: Book[] }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(favorites);
  const { pending, error, run } = useAction();

  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setItems(next);
  };

  const show = () => {
    setItems(favorites);
    setOpen(true);
  };

  const iconBtn =
    "w-8 h-8 rounded-lg border border-[rgba(var(--ink-rgb),0.15)] flex items-center justify-center text-(--ink-3) cursor-pointer hover:bg-(--yellow-soft) hover:text-(--ink-2) disabled:opacity-30 disabled:cursor-default";

  return (
    <>
      {favorites.length > 0 ? (
        <button
          type="button"
          className="text-[12px] text-(--ink-3) border-b border-(--ink-4) pb-px cursor-pointer hover:text-(--ink)"
          onClick={show}
        >
          Editar →
        </button>
      ) : (
        <>
          <div className="grid grid-cols-5 gap-3 sm:gap-5">
            {Array.from({ length: MAX }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Escolher o favorito ${i + 1}`}
                onClick={show}
                className="aspect-2/3 rounded border border-dashed border-[rgba(var(--ink-rgb),0.25)] flex items-center justify-center text-(--ink-4) cursor-pointer transition-colors duration-120 hover:bg-(--yellow-soft) hover:text-(--ink-2)"
              >
                <Plus className="size-4" aria-hidden />
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[13px] text-(--ink-4)">
              Mostre no perfil os livros que mais marcaram você.
            </p>
            <Button type="button" variant="yellow" onClick={show}>
              Escolher favoritos
            </Button>
          </div>
        </>
      )}
      {open && (
        <Modal
          open
          onOpenChange={setOpen}
          eyebrow="Curadoria do leitor"
          title="Seus 5 favoritos"
          description="Escolha até 5 livros da sua estante e deixe na ordem que quiser."
          width={520}
        >
          <FormError message={error} />
          {items.length === 0 ? (
            <p className="m-0 text-[13px] text-(--ink-4)">
              {favorites.length
                ? "Nenhum favorito. Salve para limpar a lista."
                : "Nenhum favorito ainda. Escolha o primeiro aqui embaixo."}
            </p>
          ) : (
            <ol className="m-0 p-0 list-none flex flex-col gap-2">
              {items.map((b, i) => (
                <li
                  key={b.id}
                  className="flex items-center gap-3 bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.07)] rounded-[10px] py-2 px-3"
                >
                  <span className="font-mono text-[11px] text-(--ink-4) w-6">
                    0{i + 1}
                  </span>
                  <BookCover
                    book={b}
                    size="sm"
                    style={{
                      width: 28,
                      height: 42,
                      padding: 3,
                      borderRadius: 2,
                    }}
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-semibold text-(--ink-2) truncate">
                      {b.title}
                    </span>
                    <span className="block text-[11px] text-(--ink-4) truncate">
                      {b.author}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label="Subir"
                    className={iconBtn}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Descer"
                    className={iconBtn}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label="Tirar dos favoritos"
                    className={iconBtn}
                    onClick={() => setItems(items.filter((x) => x.id !== b.id))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ol>
          )}
          {items.length < MAX && (
            <ShelfPicker
              chosen={items}
              onPick={(b) => setItems([...items, b])}
            />
          )}
          <FormActions>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              loading={pending}
              onClick={() =>
                run(
                  () => saveFavorites(items.map((b) => b.id)),
                  () => {
                    setOpen(false);
                    toast("Favoritos atualizados.");
                  },
                )
              }
            >
              Salvar
            </Button>
          </FormActions>
        </Modal>
      )}
    </>
  );
}
