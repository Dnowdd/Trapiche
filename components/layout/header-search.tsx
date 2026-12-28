"use client";

import IsbnScanner from "@/components/search/isbn-scanner";
import { useCallback, useState, useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import SoftImage from "@/components/shared/soft-image";
import type { SearchResult } from "@/lib/types/book";
import { authorHref } from "@/lib/links";
import { initialsOf } from "@/lib/utils";

const DEBOUNCE_MS = 400;

function CoverThumb({ url }: { url: string | null }) {
  return (
    <div className="relative w-9 h-13.5 rounded-[3px] shrink-0 overflow-hidden bg-(--cream-deep) shadow-[0_1px_3px_rgba(var(--shadow-rgb),0.18)]">
      {url && (
        <SoftImage
          src={url}
          alt=""
          width={36}
          height={54}
          className="relative object-cover w-full h-full"
          sizes="36px"
        />
      )}
    </div>
  );
}

const OUTAGE =
  "A busca está fora do ar agora. Tente de novo em alguns minutos.";

type Entry =
  | { kind: "all"; query: string }
  | { kind: "author"; name: string; works: number }
  | { kind: "book"; item: SearchResult };

interface Found {
  query: string;
  items: SearchResult[];
  authors: { name: string; works: number }[];
  google: SearchResult[];
  readers: SearchResult[];
  failed?: boolean;
  limited?: boolean;
  degraded?: boolean;
}

const nothing = (query: string): Found => ({
  query,
  items: [],
  authors: [],
  google: [],
  readers: [],
});

export default function HeaderSearch() {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);
  const inFlight = useRef<string | null>(null);
  const router = useRouter();
  const listId = useId();

  const trimmed = query.trim();

  const close = useCallback(() => {
    setOpen(false);
    setFocusedIdx(-1);
  }, []);

  const search = useCallback(async (q: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (inFlight.current === q) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    inFlight.current = q;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/books/search?q=${encodeURIComponent(q)}&max=8`,
        { signal: controller.signal },
      );
      if (res.status === 429) {
        setFound({ ...nothing(q), limited: true });
        return;
      }
      if (!res.ok) throw new Error();
      const data = await res.json();
      setFound({
        query: q,
        items: data.items ?? [],
        authors: data.authors ?? [],
        google: data.google ?? [],
        readers: data.readers ?? [],
        degraded: data.degraded,
      });
      setFocusedIdx(-1);
    } catch {
      if (!controller.signal.aborted) setFound({ ...nothing(q), failed: true });
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        inFlight.current = null;
      }
    }
  }, []);

  useEffect(() => {
    if (trimmed.length < 2) return;
    timer.current = setTimeout(() => search(trimmed), DEBOUNCE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      request.current?.abort();
      inFlight.current = null;
    };
  }, [trimmed, search]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [close]);

  const reset = () => {
    setQuery("");
    setFound(null);
    setLoading(false);
    close();
  };

  const go = (entry: Entry) => {
    const href =
      entry.kind === "all"
        ? `/search?q=${encodeURIComponent(entry.query)}`
        : entry.kind === "author"
          ? authorHref(entry.name)
          : `/book/${entry.item.id}`;
    reset();
    inputRef.current?.blur();
    router.push(href);
  };

  const onChange = (value: string) => {
    setQuery(value);
    setFocusedIdx(-1);
    const searchable = value.trim().length >= 2;
    setOpen(searchable);
    if (!searchable) {
      setFound(null);
      setLoading(false);
    }
  };

  const hits =
    (found?.authors.length ?? 0) +
    (found?.items.length ?? 0) +
    (found?.google.length ?? 0) +
    (found?.readers.length ?? 0);
  const entries: Entry[] =
    found && hits
      ? [
          ...found.authors.map((a) => ({ kind: "author" as const, ...a })),
          ...found.items.map((item) => ({ kind: "book" as const, item })),
          { kind: "all" as const, query: found.query },
          ...found.google.map((item) => ({ kind: "book" as const, item })),
          ...found.readers.map((item) => ({ kind: "book" as const, item })),
        ]
      : [];
  const fresh = found?.query === trimmed;
  const showDropdown =
    open && trimmed.length >= 2 && (found !== null || loading);
  const searching = !found || (loading && !fresh);
  const showList = showDropdown && !searching && entries.length > 0;
  const active = showList && fresh ? focusedIdx : -1;

  const announcement = !showDropdown
    ? ""
    : searching
      ? "Buscando…"
      : found.limited || found.failed || (found.degraded && !hits)
        ? ""
        : hits
          ? `${hits} ${hits === 1 ? "resultado" : "resultados"} para ${found.query}. Use as setas para escolher.`
          : `Nada encontrado para ${found.query}.`;

  useEffect(() => {
    if (active < 0) return;
    document
      .getElementById(optionId(listId, active))
      ?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") return close();
    if (e.key === "Enter") {
      e.preventDefault();
      if (trimmed.length >= 2)
        go(entries[active] ?? { kind: "all", query: trimmed });
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    if (!showDropdown) return setOpen(true);
    if (!showList || !fresh) return;
    setFocusedIdx((i) =>
      e.key === "ArrowDown"
        ? Math.min(i + 1, entries.length - 1)
        : Math.max(i - 1, -1),
    );
  };

  const retry = () => {
    inputRef.current?.focus();
    void search(trimmed);
  };

  const row = {
    listId,
    active,
    onSelect: (i: number) => go(entries[i]),
    onHover: setFocusedIdx,
  };
  const allIdx = (found?.authors.length ?? 0) + (found?.items.length ?? 0);
  const googleIdx = allIdx + 1;
  const readersIdx = googleIdx + (found?.google.length ?? 0);

  return (
    <div
      ref={containerRef}
      role="search"
      className="relative w-full order-last md:order-none md:w-110 md:max-w-[40vw] lg:max-w-none"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          close();
      }}
    >
      <div
        className={[
          "h-10 rounded-[14px] bg-(--cream) flex items-center gap-2.5 px-4 cursor-text",
          "border transition-[border-color,box-shadow] duration-150",
          "has-[input:focus-visible]:border-(--ink-3)",
          showDropdown || query
            ? "border-[rgba(var(--ink-rgb),0.20)] shadow-[0_4px_14px_-6px_rgba(var(--shadow-rgb),0.18)]"
            : "border-[rgba(var(--ink-rgb),0.07)]",
        ].join(" ")}
        onClick={(e) => {
          if (e.target === e.currentTarget) inputRef.current?.focus();
        }}
      >
        <svg
          className={[
            "shrink-0 text-(--ink-3)",
            loading ? "animate-pulse" : "",
          ].join(" ")}
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>

        <input
          ref={inputRef}
          id="header-search"
          role="combobox"
          aria-label="Buscar livros"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={showList ? listId : undefined}
          aria-activedescendant={
            active >= 0 ? optionId(listId, active) : undefined
          }
          className="border-0 bg-transparent w-full text-[14px] text-(--ink-2) outline-none placeholder:text-(--ink-4)"
          placeholder="Busque por título, autor ou ISBN"
          value={query}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          autoComplete="off"
          spellCheck={false}
        />
        {!query && <IsbnScanner />}

        {query && (
          <button
            type="button"
            className="text-(--ink-4) hover:text-(--ink-2) transition-colors duration-100 shrink-0"
            onClick={() => {
              reset();
              inputRef.current?.focus();
            }}
            aria-label="Limpar busca"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
      <div role="status" className="sr-only">
        {announcement}
      </div>

      {showDropdown && (
        <div className="absolute top-full left-0 right-0 mt-2 rounded-[22px] bg-(--cream) border border-[rgba(var(--ink-rgb),0.09)] shadow-[0_20px_60px_-16px_rgba(var(--shadow-rgb),0.28),0_4px_12px_-4px_rgba(var(--shadow-rgb),0.10)] overflow-hidden z-50 animate-in fade-in slide-in-from-top-1 duration-150">
          {loading && (
            <div className="h-0.5 overflow-hidden bg-[rgba(var(--ink-rgb),0.06)]">
              <div className="h-full w-1/3 bg-(--ink-3) animate-[search-progress_1s_ease-in-out_infinite]" />
            </div>
          )}
          {searching ? (
            <div className="px-5 py-5 flex items-center gap-3 text-[14px] text-(--ink-3)">
              <span className="w-4 h-4 rounded-full border-2 border-(--ink-4) border-t-transparent animate-spin" />
              Buscando “{trimmed}”…
            </div>
          ) : entries.length === 0 ? (
            <div className="px-5 py-6 text-center text-[14px] text-(--ink-4)">
              {found.limited ? (
                <span role="alert">
                  Muitas buscas seguidas. Espere alguns segundos.
                </span>
              ) : found.failed || found.degraded ? (
                <>
                  <span role="alert">
                    {found.failed ? "A busca falhou." : OUTAGE}
                  </span>{" "}
                  <Retry onClick={retry} />
                </>
              ) : (
                <>Nada encontrado para “{found.query}”</>
              )}
            </div>
          ) : (
            <>
              <div
                role="listbox"
                id={listId}
                aria-label="Resultados da busca"
                className="max-h-[min(27.5rem,calc(100dvh-9rem))] overflow-y-auto overscroll-contain p-1.5"
              >
                {found.authors.length > 0 && (
                  <Group label="Autores">
                    {found.authors.map((a, i) => (
                      <Row key={a.name} index={i} {...row}>
                        <span
                          aria-hidden
                          className="w-9 h-9 rounded-full shrink-0 bg-(--yellow) border border-(--ink-2) flex items-center justify-center text-[13px] font-bold text-(--ink-2)"
                        >
                          {initialsOf(a.name)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[14px] font-semibold text-(--ink) truncate">
                            {a.name}
                          </div>
                          <div className="text-[13px] text-(--ink-4)">
                            Autor, ver todas as obras
                          </div>
                        </div>
                      </Row>
                    ))}
                  </Group>
                )}
                {found.items.length > 0 && (
                  <Group label="Livros" hideLabel={!found.authors.length}>
                    {found.items.map((item, j) => (
                      <BookRow
                        key={item.id}
                        item={item}
                        index={found.authors.length + j}
                        {...row}
                      />
                    ))}
                  </Group>
                )}
                <Row index={allIdx} {...row}>
                  <span className="text-[14px] font-medium text-(--ink-2)">
                    Ver todos os resultados para “{found.query}”
                  </span>
                </Row>
                {found.google.length > 0 && (
                  <Group
                    label="Google Books"
                    aside={
                      // eslint-disable-next-line @next/next/no-img-element -- Google's branding rules require the unaltered official badge.
                      <img
                        src="/powered-by-google.png"
                        alt="Powered by Google"
                        width={62}
                        height={30}
                        className="h-4 w-auto"
                      />
                    }
                  >
                    {found.google.map((item, j) => (
                      <BookRow
                        key={`g-${item.id}`}
                        item={item}
                        index={googleIdx + j}
                        {...row}
                      />
                    ))}
                  </Group>
                )}
                {found.readers.length > 0 && (
                  <Group label="Cadastrados por leitores">
                    {found.readers.map((item, j) => (
                      <BookRow
                        key={`r-${item.id}`}
                        item={item}
                        index={readersIdx + j}
                        {...row}
                      />
                    ))}
                  </Group>
                )}
              </div>
              {found.degraded && (
                <div className="px-4.5 py-3 border-t border-[rgba(var(--ink-rgb),0.06)] text-[13px] text-(--ink-3)">
                  <span role="alert">{OUTAGE}</span> <Retry onClick={retry} />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Retry({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="font-semibold text-(--ink-2) border-b border-(--ink-4) cursor-pointer hover:text-(--ink)"
      onClick={onClick}
    >
      Tentar de novo
    </button>
  );
}

const optionId = (listId: string, index: number) => `${listId}-${index}`;

interface OptionProps {
  listId: string;
  index: number;
  active: number;
  onSelect: (index: number) => void;
  onHover: (index: number) => void;
}

function BookRow({ item, ...option }: OptionProps & { item: SearchResult }) {
  return (
    <Row {...option}>
      <CoverThumb url={item.coverUrl} />
      <div className="flex-1 min-w-0">
        <div className="text-[14px] font-semibold text-(--ink) leading-[1.3] line-clamp-2 tracking-[-0.005em]">
          {item.title}
        </div>
        <div className="text-[13px] text-(--ink-4) mt-0.5 truncate">
          {[item.authors.join(", ") || null, item.year]
            .filter(Boolean)
            .join(", ")}
        </div>
        {item.editions > 1 && (
          <div className="text-[12px] text-(--ink-4) mt-0.5">
            {item.editions} edições
          </div>
        )}
      </div>
    </Row>
  );
}

function Group({
  label,
  hideLabel,
  aside,
  children,
}: {
  label: string;
  hideLabel?: boolean;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="[&:not(:first-child)]:mt-1 [&:not(:first-child)]:pt-1 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-[rgba(var(--ink-rgb),0.06)]"
    >
      {!hideLabel && (
        <div
          aria-hidden
          className="px-3 pt-2 pb-1 flex items-center justify-between tabular-nums text-[12px] text-(--ink-4) "
        >
          {label}
          {aside}
        </div>
      )}
      {children}
    </div>
  );
}

function Row({
  listId,
  index,
  active,
  onSelect,
  onHover,
  children,
}: OptionProps & { children: React.ReactNode }) {
  return (
    <div
      id={optionId(listId, index)}
      role="option"
      aria-selected={index === active}
      className={[
        "px-3 py-2.5 rounded-[14px] flex items-center gap-3.5 cursor-pointer transition-colors duration-100",
        index === active ? "bg-[rgba(var(--ink-rgb),0.06)]" : "",
      ].join(" ")}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onSelect(index)}
      onMouseMove={() => onHover(index)}
    >
      {children}
    </div>
  );
}
