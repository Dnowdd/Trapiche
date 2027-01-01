"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  CalendarDays,
  Download,
  FileUp,
  Library,
  Plus,
  RotateCw,
  Search,
  Star,
  Tags,
} from "lucide-react";
import ListField from "@/components/import/list-field";
import { Button, FormError } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { settle } from "@/components/reading/use-action";
import {
  cancelImport,
  processImport,
  retryNotFound,
  startImport,
} from "@/lib/actions/import";
import {
  decodeCsv,
  mapRows,
  MAX_IMPORT_ROWS,
  parseCsv,
  TEMPLATE_CSV,
  type ImportShelf,
  type MappedCsv,
  type ParsedRow,
} from "@/lib/import/csv";
import { LIST_FILE_NAME, listToCsv, parseList } from "@/lib/import/list";
import { forgetList, savedList } from "@/lib/import/saved-list";
import type { ImportState } from "@/lib/queries/import";
import { cn } from "@/lib/utils";

const SOURCE_LABEL = {
  GOODREADS: "Goodreads",
  SKOOB: "Skoob",
  CSV: "Planilha",
} as const;

const SHELF_LABEL: Record<NonNullable<ParsedRow["shelf"]>, string> = {
  READ: "Lidos",
  READING: "Lendo",
  WANT: "Quero ler",
  REREADING: "Relendo",
  ABANDONED: "Abandonados",
};

function Steps() {
  const steps = [
    {
      title: "Goodreads",
      body: (
        <>
          Em <em>My Books</em>, abra <em>Import and export</em> e clique em{" "}
          <em>Export Library</em>. Baixe o CSV quando ficar pronto.
        </>
      ),
    },
    {
      title: "Skoob",
      body: (
        <>
          Lá não existe botão de exportar. Cole a lista dos seus livros aqui, ou
          gere o arquivo com uma extensão do navegador.{" "}
          <Link
            prefetch={false}
            href="/skoob"
            className="underline underline-offset-2 text-(--ink-2)"
          >
            Ver o passo a passo
          </Link>
        </>
      ),
    },
    {
      title: "Qualquer planilha",
      body: (
        <>
          Salve como CSV com pelo menos a coluna <em>título</em>. Use nosso
          modelo se quiser.
        </>
      ),
    },
  ];
  return (
    <dl className="m-0 grid gap-x-8 gap-y-6 sm:grid-cols-3 lg:grid-cols-1">
      {steps.map((s) => (
        <div key={s.title}>
          <dt className="text-[16px] font-bold text-(--ink)">{s.title}</dt>
          <dd className="m-0 mt-1 text-[14px] leading-normal text-(--ink-3)">
            {s.body}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const INCLUDED = [
  {
    icon: Library,
    title: "Estantes e status",
    body: "Lidos, lendo, quero ler e abandonados vão para o lugar certo.",
  },
  {
    icon: Star,
    title: "Notas e resenhas",
    body: "Viram suas avaliações, sem encher a atividade recente.",
  },
  {
    icon: CalendarDays,
    title: "Datas de leitura",
    body: "Quando você terminou cada livro entra no seu diário.",
  },
  {
    icon: Tags,
    title: "Prateleiras viram tags",
    body: "Suas prateleiras personalizadas continuam organizando a estante.",
  },
];

const RETRY_WAITS_MS = [5_000, 15_000, 45_000, 90_000, 150_000];
const CATALOG_DOWN =
  "O catálogo de livros está fora do ar. Nada se perdeu: os livros que faltam continuam na fila.";

interface Stall {
  message: string;
  paused: boolean;
}

async function processAll(
  jobId: string,
  isActive: () => boolean,
  {
    onState,
    onStall,
  }: {
    onState: (state: ImportState) => void;
    onStall: (stall: Stall | null) => void;
  },
) {
  let after = -1;
  let failures = 0;
  while (isActive()) {
    const res = await settle(() => processImport(jobId, after));
    if (!isActive()) return;
    const data = res.ok ? res.data : null;
    if (data) {
      onState(data);
      after = data.next;
      if (data.status !== "RUNNING") return onStall(null);
      if (!data.unavailable) {
        failures = 0;
        onStall(null);
        continue;
      }
    }
    const wait = RETRY_WAITS_MS.at(failures++);
    onStall({
      message: res.ok ? CATALOG_DOWN : res.error,
      paused: wait === undefined,
    });
    if (wait === undefined) return;
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

function foundIn(preview: MappedCsv, fromList: boolean) {
  if (fromList) return "Na sua lista";
  return preview.source === "CSV"
    ? "Na sua planilha"
    : `Arquivo do ${SOURCE_LABEL[preview.source]}`;
}

function Preview({
  preview,
  fromList,
  starting,
  onStart,
}: {
  preview: MappedCsv;
  fromList: boolean;
  starting: boolean;
  onStart: () => void;
}) {
  const counts = (Object.keys(SHELF_LABEL) as (keyof typeof SHELF_LABEL)[])
    .map((k) => ({
      label: SHELF_LABEL[k],
      n: preview.rows.filter((r) => (r.shelf ?? "WANT") === k).length,
    }))
    .filter((c) => c.n > 0);
  const tagCount = new Set(preview.rows.flatMap((r) => r.tags)).size;
  const rated = preview.rows.filter((r) => r.rating).length;
  return (
    <section className="rounded-[22px] bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.1)] p-5 sm:p-6">
      <div className="tabular-nums text-[12px] text-(--ink-4)">
        {foundIn(preview, fromList)}
      </div>
      <div className="mt-1 text-[24px] font-extrabold tracking-[-0.02em] text-(--ink)">
        {plural(preview.rows.length, "livro pronto", "livros prontos")} para
        importar
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {counts.map((c) => (
          <span
            key={c.label}
            className="h-7 px-3 rounded-full bg-(--ink-2) text-(--yellow) text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            {c.label}
            <span className="tabular-nums text-[12px] text-(--yellow-soft)">
              {c.n}
            </span>
          </span>
        ))}
        {rated > 0 && (
          <span className="h-7 px-3 rounded-full border border-[rgba(var(--ink-rgb),0.18)] text-[13px] text-(--ink-2) inline-flex items-center">
            {rated} com nota
            {preview.scale && `, escala de 0 a ${preview.scale}`}
          </span>
        )}
        {tagCount > 0 && (
          <span className="h-7 px-3 rounded-full border border-[rgba(var(--ink-rgb),0.18)] text-[13px] text-(--ink-2) inline-flex items-center">
            {tagCount}{" "}
            {tagCount === 1 ? "prateleira vira tag" : "prateleiras viram tags"}
          </span>
        )}
      </div>
      <Notes items={previewNotes(preview)} />
      <ul className="m-0 mt-4 p-0 list-none text-[14px] text-(--ink-3) divide-y divide-(--rule)">
        {preview.rows.slice(0, 5).map((r, i) => (
          <li key={i} className="py-2 flex justify-between gap-3">
            <span className="truncate">
              <strong className="text-(--ink-2)">{r.title}</strong>
              {r.author ? `, ${r.author}` : ""}
            </span>
            <span className="shrink-0 tabular-nums text-[12px] text-(--ink-4)">
              {SHELF_LABEL[r.shelf ?? "WANT"]}
              {r.rating ? `, ${r.rating}★` : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-4 text-[13px] text-(--ink-4) leading-normal">
        Livros que já estão na sua estante ficam como estão. Notas e resenhas
        importadas viram suas avaliações, e nada disso enche sua atividade
        recente.
      </p>
      <div className="mt-5 flex justify-end">
        <Button onClick={onStart} loading={starting}>
          Importar {plural(preview.rows.length, "livro", "livros")}
        </Button>
      </div>
    </section>
  );
}

function previewNotes(preview: MappedCsv) {
  const notes: string[] = [];
  if (preview.total > preview.rows.length)
    notes.push(
      `Esse arquivo tem ${plural(preview.total, "livro", "livros")}. Só os primeiros ${MAX_IMPORT_ROWS.toLocaleString("pt-BR")} entram agora: coloque o resto em outro arquivo.`,
    );
  if (preview.unknownShelves.length) {
    const shown = preview.unknownShelves
      .slice(0, 8)
      .map((s) => `“${s.name}” (${s.count})`)
      .join(", ");
    const rest = preview.unknownShelves.length - 8;
    notes.push(
      `Não reconhecemos ${preview.unknownShelves.length === 1 ? "esta estante" : "estas estantes"}: ${shown}${rest > 0 ? ` e mais ${rest}` : ""}. Os livros entram em “Quero ler” e o nome vira tag.`,
    );
  }
  if (preview.unratedReviews)
    notes.push(
      `${plural(preview.unratedReviews, "resenha está sem nota e não entra", "resenhas estão sem nota e não entram")}. Aqui toda resenha tem nota: preencha a nota no arquivo se quiser trazer o texto.`,
    );
  if (preview.ignoredDates)
    notes.push(
      `${plural(preview.ignoredDates, "data de leitura fica de fora", "datas de leitura ficam de fora")}, porque não deu para entender ou está no futuro.`,
    );
  return notes;
}

function Notes({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="m-0 mt-4 list-none rounded-[14px] bg-(--yellow-soft) px-4 py-1 text-[14px] leading-normal text-(--ink-2) divide-y divide-(--rule)">
      {items.map((text) => (
        <li key={text} className="py-2.5 wrap-anywhere">
          {text}
        </li>
      ))}
    </ul>
  );
}

function Stat({
  value,
  label,
  tone,
}: {
  value: number;
  label: string;
  tone?: "warn";
}) {
  return (
    <div className="rounded-[14px] bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.08)] px-4 py-3">
      <div
        className={cn(
          "text-[24px] font-extrabold tracking-[-0.02em] tabular-nums leading-none",
          tone === "warn" ? "text-(--danger)" : "text-(--ink)",
        )}
      >
        {value.toLocaleString("pt-BR")}
      </div>
      <div className="mt-1 tabular-nums text-[12px] text-(--ink-4)">
        {label}
      </div>
    </div>
  );
}

function Progress({
  state,
  handle,
  stall,
  onCancel,
  canceling,
  onResume,
  onRetry,
  retrying,
}: {
  state: ImportState;
  handle: string;
  stall: Stall | null;
  onCancel: () => void;
  canceling: boolean;
  onResume: () => void;
  onRetry: () => void;
  retrying: boolean;
}) {
  const pct = state.total ? Math.round((state.done / state.total) * 100) : 0;
  const running = state.status === "RUNNING";
  return (
    <section className="mt-8 rounded-[22px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream) overflow-hidden">
      <div className="bg-(--ink-2) text-(--cream) px-5 sm:px-6 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="tabular-nums text-[12px] text-(--yellow) opacity-80">
              {SOURCE_LABEL[state.source]}
              {state.fileName ? `, ${state.fileName}` : ""}
            </div>
            <div className="mt-1 text-[20px] font-bold">
              {running
                ? !stall
                  ? "Trazendo seus livros…"
                  : stall.paused
                    ? "Importação em pausa"
                    : "Esperando para tentar de novo…"
                : state.status === "CANCELED"
                  ? "Importação interrompida"
                  : "Importação concluída"}
            </div>
          </div>
          <div className="text-[32px] font-extrabold tabular-nums text-(--yellow)">
            {pct}%
          </div>
        </div>
        <div className="mt-3 h-2 rounded-full bg-[rgba(255,248,213,0.14)] overflow-hidden">
          <div
            className="h-full rounded-full bg-(--yellow) transition-[width] duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 tabular-nums text-[12px] text-(--cream-deep) ">
          {state.done.toLocaleString("pt-BR")} de{" "}
          {state.total.toLocaleString("pt-BR")} livros processados
          {running ? ", pode deixar esta aba aberta" : `, ${state.when}`}
        </div>
      </div>
      <div className="p-5 sm:p-6">
        {running && stall && (
          <div
            role="status"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-(--yellow-soft) px-4 py-3 text-[14px] leading-normal text-(--ink-2)"
          >
            <span className="min-w-0 flex-1 basis-60">
              {stall.message}{" "}
              {stall.paused
                ? "Continue quando quiser."
                : "Vamos tentar de novo sozinhos em instantes."}
            </span>
            {stall.paused && <Button onClick={onResume}>Continuar</Button>}
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Stat value={state.imported} label="Na estante" />
          <Stat value={state.skipped} label="Já estavam" />
          <Stat value={state.notFound} label="Não achados" tone="warn" />
          <Stat value={state.failed} label="Com erro" tone="warn" />
        </div>
        {!running && state.unratedReviews > 0 && (
          <Notes
            items={[
              `${plural(state.unratedReviews, "resenha estava sem nota e não entrou", "resenhas estavam sem nota e não entraram")}. O texto continua no seu arquivo: dê uma nota na página do livro e cole a resenha lá.`,
            ]}
          />
        )}
        {state.problems.length > 0 && !running && (
          <div className="mt-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="tabular-nums text-[12px] text-(--ink-4)">
                Esses ficaram de fora, busque de novo ou cadastre
              </div>
              {state.status === "DONE" && state.notFound > 0 && (
                <Button variant="ghost" loading={retrying} onClick={onRetry}>
                  <RotateCw size={14} aria-hidden /> Tentar de novo os não
                  achados
                </Button>
              )}
            </div>
            <ul className="m-0 p-0 list-none max-h-80 overflow-y-auto rounded-[14px] border border-[rgba(var(--ink-rgb),0.08)] divide-y divide-(--rule)">
              {state.problems.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-(--ink-2) truncate">
                      {p.title}
                    </div>
                    <div className="text-[12px] text-(--ink-4) truncate">
                      {[p.author, p.isbn && `ISBN ${p.isbn}`]
                        .filter(Boolean)
                        .join(", ") || "sem autor"}
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-wrap justify-end gap-1.5">
                    <Link
                      prefetch={false}
                      href={`/search?q=${encodeURIComponent(p.isbn ?? [p.title, p.author].filter(Boolean).join(" "))}`}
                      target="_blank"
                      className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[rgba(var(--ink-rgb),0.18)] text-[13px] text-(--ink-2) hover:bg-(--yellow-soft)"
                    >
                      <Search size={13} /> Buscar
                    </Link>
                    <Link
                      prefetch={false}
                      href={`/livro/novo?${new URLSearchParams({
                        titulo: p.title,
                        ...(p.author ? { autor: p.author } : {}),
                        ...(p.isbn ? { isbn: p.isbn } : {}),
                      })}`}
                      target="_blank"
                      className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[rgba(var(--ink-rgb),0.18)] text-[13px] text-(--ink-2) hover:bg-(--yellow-soft)"
                    >
                      <Plus size={13} /> Cadastrar
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2.5 justify-end">
          {running && (
            <Button variant="ghost" loading={canceling} onClick={onCancel}>
              Parar importação
            </Button>
          )}
          {!running && (
            <Link
              prefetch={false}
              href={`/u/${handle}?tab=estante`}
              className="h-11 px-5 rounded-full bg-(--ink-2) text-(--yellow) text-[14px] font-semibold inline-flex items-center hover:bg-(--ink)"
            >
              Ver minha estante
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Importer({
  handle,
  running,
  history,
}: {
  handle: string;
  running: ImportState | null;
  history: ImportState[];
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<MappedCsv | null>(null);
  const [error, setError] = useState("");
  const [state, setState] = useState<ImportState | null>(running);
  const [starting, setStarting] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [stall, setStall] = useState<Stall | null>(null);
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<"file" | "list">("file");
  const [list, setList] = useState("");
  const [shelf, setShelf] = useState<ImportShelf>("READ");
  const active = useRef<{ jobId: string } | null>(null);
  const settledList = useDeferredValue(list);
  const listed = useMemo(() => {
    const books = parseList(settledList);
    return books.length ? listToCsv(books, shelf) : null;
  }, [settledList, shelf]);
  const listPreview = useMemo(
    () => (listed ? mapRows(parseCsv(listed)) : null),
    [listed],
  );
  const shown = mode === "file" ? preview : listPreview;

  useEffect(() => {
    const saved = savedList();
    if (!saved) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The list a visitor pasted only exists in this browser.
    setMode("list");
    setList(saved.text);
    setShelf(saved.shelf);
  }, []);

  const pick = async (f: File | undefined) => {
    setError("");
    setPreview(null);
    setFile(null);
    if (!f) return;
    if (/\.(xlsx?|ods)$/i.test(f.name))
      return setError(
        "Essa planilha ainda não é CSV. Abra no Excel ou no Google Planilhas, salve como CSV e envie de novo.",
      );
    if (!/\.(csv|tsv|txt)$/i.test(f.name))
      return setError("Envie um arquivo .csv.");
    const parsed = mapRows(
      parseCsv(decodeCsv(new Uint8Array(await f.arrayBuffer()))),
      f.name,
    );
    if (parsed.missingTitle)
      return setError(
        "Não achamos a coluna de título nesse arquivo. Confira o modelo.",
      );
    if (!parsed.rows.length) return setError("Esse arquivo não tem livros.");
    setFile(f);
    setPreview(parsed);
  };

  const run = useCallback(async (jobId: string) => {
    if (active.current?.jobId === jobId) return;
    const mine = { jobId };
    active.current = mine;
    await processAll(jobId, () => active.current === mine, {
      onState: setState,
      onStall: setStall,
    });
    if (active.current === mine) active.current = null;
  }, []);

  useEffect(() => {
    if (running) void run(running.id);
  }, [running, run]);

  const start = async () => {
    const books =
      mode === "file" ? file : listed && new File([listed], LIST_FILE_NAME);
    if (!books) return;
    setError("");
    setStarting(true);
    const form = new FormData();
    form.set("file", books);
    const res = await settle(() => startImport(form));
    setStarting(false);
    if (!res.ok || !res.data) return setError(res.ok ? "Erro." : res.error);
    setPreview(null);
    setFile(null);
    setList("");
    forgetList();
    setState(res.data);
    void run(res.data.id);
  };

  const cancel = async () => {
    if (!state) return;
    setCanceling(true);
    const res = await settle(() => cancelImport(state.id));
    setCanceling(false);
    if (!res.ok || !res.data)
      return toast(res.ok ? "Algo deu errado." : res.error);
    active.current = null;
    setStall(null);
    setState(res.data);
  };

  const resume = () => {
    if (!state) return;
    setStall(null);
    void run(state.id);
  };

  const retry = async () => {
    if (!state) return;
    setRetrying(true);
    const res = await settle(() => retryNotFound(state.id));
    setRetrying(false);
    if (!res.ok || !res.data)
      return toast(res.ok ? "Algo deu errado." : res.error);
    setState(res.data);
    void run(res.data.id);
  };

  const aside = (
    <aside className="flex flex-col gap-6 lg:sticky lg:top-6">
      <section>
        <h2 className="m-0 mb-4 text-[20px] font-bold text-(--ink)">
          Como exportar
        </h2>
        <Steps />
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE_CSV)}`}
          download="trapiche-modelo.csv"
          className="mt-3 inline-flex items-center gap-2 text-[14px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)"
        >
          <Download size={14} aria-hidden /> Baixar planilha modelo
        </a>
      </section>
      {history.length > 0 && (
        <section>
          <div className="tabular-nums text-[12px] text-(--ink-4) mb-2">
            Importações anteriores
          </div>
          <ul className="m-0 p-0 list-none rounded-[22px] border border-[rgba(var(--ink-rgb),0.08)] divide-y divide-(--rule) overflow-hidden">
            {history.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => setState(h)}
                  className="w-full text-left flex flex-col gap-0.5 px-4 py-3 cursor-pointer hover:bg-(--yellow-soft)"
                >
                  <span className="text-[14px] text-(--ink-2) truncate">
                    <strong>{SOURCE_LABEL[h.source]}</strong>
                    {h.fileName ? `, ${h.fileName}` : ""}
                  </span>
                  <span className="tabular-nums text-[12px] text-(--ink-4)">
                    {h.imported} importados, {h.when}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );

  const layout = (main: React.ReactNode) => (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12 xl:gap-16 items-start">
      <div className="flex min-w-0 flex-col gap-6">{main}</div>
      {aside}
    </div>
  );

  if (state)
    return layout(
      <>
        <Progress
          state={state}
          handle={handle}
          stall={stall}
          onCancel={cancel}
          canceling={canceling}
          onResume={resume}
          onRetry={retry}
          retrying={retrying}
        />
        {state.status !== "RUNNING" && (
          <button
            type="button"
            onClick={() => setState(null)}
            className="mt-4 text-[14px] text-(--ink-3) border-b border-(--ink-4) pb-px cursor-pointer hover:text-(--ink)"
          >
            Importar mais livros
          </button>
        )}
      </>,
    );

  return layout(
    <>
      <div
        role="group"
        aria-label="Como trazer seus livros"
        className="inline-flex self-start rounded-full bg-(--yellow-soft) p-1"
      >
        {(
          [
            ["file", "Enviar arquivo"],
            ["list", "Colar lista"],
          ] as const
        ).map(([value, name]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => {
              setMode(value);
              setError("");
            }}
            className="h-10 rounded-full px-5 text-[14px] font-semibold text-(--ink-2) cursor-pointer transition-colors duration-150 aria-pressed:bg-(--ink-2) aria-pressed:text-(--yellow)"
          >
            {name}
          </button>
        ))}
      </div>
      <FormError message={error} />
      {mode === "list" && (
        <ListField
          text={list}
          shelf={shelf}
          onText={setList}
          onShelf={setShelf}
        />
      )}
      <label
        hidden={mode !== "file"}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void pick(e.dataTransfer.files[0]);
        }}
        className={cn(
          "not-[[hidden]]:flex flex-col items-center justify-center text-center gap-3 rounded-[22px] border-2 border-dashed px-6 py-12 lg:py-20 cursor-pointer transition-colors duration-150",
          dragging
            ? "border-(--ink-2) bg-(--yellow-soft)"
            : "border-[rgba(var(--ink-rgb),0.22)] hover:bg-(--yellow-soft)",
        )}
      >
        <span className="size-14 rounded-full bg-(--ink-2) text-(--yellow) flex items-center justify-center">
          <FileUp size={24} />
        </span>
        <span className="text-[16px] font-bold text-(--ink)">
          {file ? (
            file.name
          ) : (
            <>
              <span className="pointer-coarse:hidden">
                Arraste o CSV aqui ou clique para escolher
              </span>
              <span className="hidden pointer-coarse:inline">
                Toque para escolher o CSV
              </span>
            </>
          )}
        </span>
        <span className="text-[13px] text-(--ink-4)">
          Até 5.000 livros e 3,5 MB por arquivo.
        </span>
        <input
          type="file"
          accept=".csv,.tsv,.txt,.xls,.xlsx,.ods,text/csv"
          className="sr-only"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </label>

      {shown && (
        <Preview
          preview={shown}
          fromList={mode === "list"}
          starting={starting}
          onStart={start}
        />
      )}

      {!shown && (
        <section className="mt-3 grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {INCLUDED.map((item) => (
            <div key={item.title} className="flex gap-3.5">
              <item.icon
                size={22}
                strokeWidth={1.8}
                className="mt-0.5 shrink-0 text-(--sea)"
                aria-hidden
              />
              <span className="min-w-0">
                <span className="block text-[16px] font-bold text-(--ink)">
                  {item.title}
                </span>
                <span className="mt-0.5 block text-[14px] leading-normal text-(--ink-3)">
                  {item.body}
                </span>
              </span>
            </div>
          ))}
        </section>
      )}
    </>,
  );
}
