"use client";

import { Pencil } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import BookCover from "@/components/shared/book-cover";
import LogSessionModal, {
  type ReadingOption,
} from "@/components/reading/log-session-modal";
import { profileHref } from "./filters";
import type { getDiario } from "@/lib/queries/profile";
import { EmptyShelf } from "@/components/shared/shelf";
import { calendarWeeks, type CalendarRange } from "@/lib/reading-calendar";

type Data = Awaited<ReturnType<typeof getDiario>>;

const levelClass: Record<string, string> = {
  l0: "bg-[rgba(var(--ink-rgb),0.05)]",
  l1: "bg-(--sea)/25",
  l2: "bg-(--sea)/50",
  l3: "bg-(--sea)/75",
  l4: "bg-(--sea)",
  future: "shadow-[inset_0_0_0_1px_rgba(var(--ink-rgb),0.07)]",
};

const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function levelFor(minutes: number) {
  if (minutes === 0) return "l0";
  if (minutes < 30) return "l1";
  if (minutes < 75) return "l2";
  if (minutes < 130) return "l3";
  return "l4";
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

function Fact({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string | null;
}) {
  return (
    <div className="py-3 border-t border-[rgba(var(--ink-rgb),0.12)] flex items-baseline justify-between gap-5">
      <dt className="shrink-0 text-[14px] text-(--ink-3)">{label}</dt>
      <dd className="m-0 min-w-0 text-right text-[16px] font-semibold text-(--ink) tabular-nums">
        {value}
        {detail && (
          <span className="block text-[13px] font-normal text-(--ink-4)">
            {detail}
          </span>
        )}
      </dd>
    </div>
  );
}

function comparedTo(last: { books: number; year: number }, diff: number) {
  if (diff === 0) return `Mesmo número de livros de ${last.year}.`;
  if (diff > 0)
    return `${plural(diff, "livro", "livros")} a mais que em ${last.year}.`;
  return `Em ${last.year} ${last.books === 1 ? "foi" : "foram"} ${plural(last.books, "livro", "livros")}.`;
}

function DiaryStats({ data }: { data: Data }) {
  const ty = data.thisYear;
  const ly = data.lastYear;
  const fresh = ty.books === 0 && ly.books > 0;
  const shown = fresh ? ly : ty;
  const { fastest, slowest } = data;

  return (
    <div className="mb-12 grid gap-x-16 gap-y-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div>
        <div className="font-display font-extrabold text-[64px] leading-none text-(--ink) tabular-nums">
          {shown.books}
        </div>
        <h2 className="m-0 mt-1 text-[24px] font-bold leading-tight text-(--ink)">
          {shown.books === 1 ? "livro lido" : "livros lidos"} em {shown.year}
        </h2>
        <p className="m-0 mt-3 max-w-[36ch] text-[16px] leading-normal text-(--ink-3) text-pretty">
          {shown.pages > 0 || shown.hours > 0
            ? `${plural(shown.pages, "página", "páginas")} em ${plural(shown.hours, "hora", "horas")} de leitura. `
            : ""}
          {fresh
            ? `Em ${ty.year}, nenhum livro terminado ainda.`
            : ly.books > 0 && comparedTo(ly, ty.books - ly.books)}
        </p>
      </div>
      <dl className="m-0 [&>:first-child]:border-t-0 md:[&>:first-child]:pt-1">
        <Fact
          label="Sequência"
          value={plural(data.streak, "dia seguido", "dias seguidos")}
          detail={
            data.record.length > data.streak
              ? `recorde de ${plural(data.record.length, "dia", "dias")} em ${data.record.year}`
              : null
          }
        />
        {shown.avgPerDay > 0 && (
          <Fact
            label={fresh ? `Por dia em ${ly.year}` : "Por dia"}
            value={`${shown.avgPerDay} min`}
            detail={
              !fresh && ly.avgPerDay > 0
                ? `eram ${ly.avgPerDay} em ${ly.year}`
                : null
            }
          />
        )}
        {data.busiest && (
          <Fact
            label="Dia em que mais lê"
            value={data.busiest.day}
            detail={`${data.busiest.avg} min em média`}
          />
        )}
        {fastest && (
          <Fact
            label="Leitura mais rápida"
            value={fastest.title}
            detail={plural(fastest.days, "dia", "dias")}
          />
        )}
        {slowest && slowest.title !== fastest?.title && (
          <Fact
            label="Leitura mais longa"
            value={slowest.title}
            detail={plural(slowest.days, "dia", "dias")}
          />
        )}
      </dl>
    </div>
  );
}

type Entry = Data["entries"][number];

function groupByDate(entries: Entry[]) {
  const days: { date: string; entries: Entry[] }[] = [];
  for (const e of entries) {
    const last = days.at(-1);
    if (last?.date === e.date) last.entries.push(e);
    else days.push({ date: e.date, entries: [e] });
  }
  return days;
}

function amountOf(e: Entry) {
  if (e.format === "AUDIO" && !e.pages) return `${e.minutes} min ouvindo`;
  const pages = plural(e.pages, "página", "páginas");
  return `${pages} em ${e.minutes} min${e.format === "EBOOK" ? ", no e-book" : ""}`;
}

function Heatmap({ data }: { data: Data }) {
  const [range, setRange] = useState<CalendarRange>("recent");
  const weeks = useMemo(
    () => calendarWeeks(range, data.minutesByDay, data.today),
    [range, data.minutesByDay, data.today],
  );
  const days = weeks.flatMap((w) => w.days);
  const period = range === "recent" ? "nos últimos 12 meses" : `em ${range}`;
  const total = days.reduce((s, d) => s + (d?.minutes ?? 0), 0);
  const totalDays = days.filter((d) => d && d.minutes > 0).length;
  const cellBase =
    "size-(--cell) rounded-[4px] transition-transform duration-100 relative hover:scale-[1.4] hover:z-2";
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [range]);

  return (
    <section className="mb-12">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4.5">
        <div>
          <h2 className="m-0 text-[20px] font-bold text-(--ink)">
            Dias de leitura
          </h2>
          <p className="m-0 mt-1 text-[14px] text-(--ink-3) tabular-nums">
            {plural(totalDays, "dia", "dias")} {period},{" "}
            {plural(Math.round(total / 60), "hora", "horas")} no total
          </p>
        </div>
        {data.years.length > 1 && (
          <div className="flex gap-1.5 bg-[rgba(var(--ink-rgb),0.05)] p-0.75 rounded-full">
            {(["recent", ...data.years] as const).map((y) => (
              <button
                key={y}
                type="button"
                className="tabular-nums text-[12px] py-1.5 px-3 rounded-full text-(--ink-3) cursor-pointer transition-colors duration-120 aria-pressed:bg-(--ink-2) aria-pressed:text-(--yellow)"
                aria-pressed={y === range}
                onClick={() => setRange(y)}
              >
                {y === "recent" ? "12 meses" : y}
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        ref={scroller}
        role="region"
        aria-label={`Calendário de leitura ${period}. Use as setas para rolar.`}
        tabIndex={0}
        className="[--cell:13px] xl:[--cell:17px] overflow-x-auto pb-1 rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-(--ink-3)"
      >
        <div
          aria-hidden="true"
          className="mb-1.5 flex w-max gap-0.75 pl-7 text-[12px] text-(--ink-4)"
        >
          {weeks.map((w, i) => (
            <span key={i} className="w-(--cell) shrink-0 whitespace-nowrap">
              {w.month === null ? "\u00a0" : MONTHS_SHORT[w.month]}
            </span>
          ))}
        </div>
        <div className="flex">
          <div className="flex flex-col gap-0.75 text-[12px] text-(--ink-5) mr-2 w-5">
            {["", "seg", "", "qua", "", "sex", ""].map((d, i) => (
              <span key={i} className="h-(--cell) leading-(--cell)">
                {d}
              </span>
            ))}
          </div>
          <div className="flex gap-0.75 items-start">
            {weeks.map((w, wi) => (
              <div className="flex flex-col gap-0.75" key={wi}>
                {w.days.map((d, di) => {
                  if (!d)
                    return <div key={di} className={`${cellBase} invisible`} />;
                  if (d.future)
                    return (
                      <div
                        key={di}
                        className={`${cellBase} ${levelClass.future}`}
                      />
                    );
                  const label = `${d.date.getUTCDate()} ${MONTHS_SHORT[d.date.getUTCMonth()]}, ${d.minutes} min`;
                  return (
                    <div
                      key={di}
                      className={`${cellBase} ${levelClass[levelFor(d.minutes)]}`}
                      title={label}
                      role="img"
                      aria-label={label}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 justify-between items-center mt-4 tabular-nums text-[12px] text-(--ink-4) ">
        <span>Cada quadradinho é um dia. Quanto mais azul, mais minutos.</span>
        <div className="flex gap-1.5 items-center">
          <span className="mr-1.5">menos</span>
          {["l0", "l1", "l2", "l3", "l4"].map((l) => (
            <div
              key={l}
              className={`w-2.75 h-2.75 rounded-[3px] ${levelClass[l]}`}
            />
          ))}
          <span className="ml-1.5">mais</span>
        </div>
      </div>
    </section>
  );
}

export default function DiarioTab({
  data,
  isOwner,
  handle,
  limit,
  readingBooks,
  preview,
}: {
  data: Data;
  isOwner: boolean;
  handle: string;
  limit: number;
  preview: boolean;
  readingBooks: ReadingOption[];
}) {
  const [logging, setLogging] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);

  if (
    data.entriesTotal === 0 &&
    data.thisYear.books === 0 &&
    data.lastYear.books === 0
  )
    return (
      <EmptyShelf
        title={isOwner ? "Seu diário começa aqui" : "Diário em branco"}
      >
        {isOwner ? (
          <>
            Abra um livro, marque “Lendo” e anote quantas páginas leu. Cada dia
            de leitura pinta um quadradinho do seu ano.
            <div className="mt-5">
              {readingBooks.length > 0 ? (
                <button
                  type="button"
                  className="h-11 px-5 rounded-full cta text-[14px] font-semibold cursor-pointer hover:opacity-90"
                  onClick={() => setLogging(true)}
                >
                  Registrar leitura
                </button>
              ) : (
                <Link
                  prefetch={false}
                  href="/search"
                  className="h-11 px-5 rounded-full cta text-[14px] font-semibold inline-flex items-center hover:opacity-90"
                >
                  Buscar livro
                </Link>
              )}
            </div>
            {logging && (
              <LogSessionModal
                open
                onOpenChange={setLogging}
                books={readingBooks}
                today={data.today}
              />
            )}
          </>
        ) : (
          "Nenhuma leitura registrada ainda."
        )}
      </EmptyShelf>
    );

  return (
    <>
      <DiaryStats data={data} />
      <Heatmap data={data} />
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <h2 className="m-0 text-[20px] font-bold text-(--ink)">
            Página por página
          </h2>
          {isOwner && (
            <button
              type="button"
              className="h-10 px-4.5 rounded-full cta text-[14px] font-semibold cursor-pointer hover:opacity-90"
              onClick={() => setLogging(true)}
            >
              Nova entrada
            </button>
          )}
        </div>
        {data.entries.length === 0 ? (
          <EmptyShelf>
            {isOwner
              ? "Nenhuma entrada ainda. Registre sua leitura do dia em “Nova entrada” ou na página do livro."
              : "Nenhuma entrada no diário ainda."}
          </EmptyShelf>
        ) : (
          <ol className="m-0 p-0 list-none">
            {groupByDate(data.entries).map((day) => (
              <li
                key={day.entries[0].id}
                className="py-5 border-b border-[rgba(var(--ink-rgb),0.12)] last:border-b-0 grid sm:grid-cols-[120px_1fr] gap-x-6 gap-y-3"
              >
                <h3 className="m-0 sm:pt-1 text-[16px] font-bold text-(--ink)">
                  {day.date}
                </h3>
                <ul className="m-0 p-0 list-none flex flex-col gap-5">
                  {day.entries.map((e) => (
                    <li key={e.id} className="flex items-start gap-4">
                      <Link
                        prefetch={false}
                        href={`/book/${e.book.id}`}
                        className="shrink-0"
                      >
                        <BookCover
                          book={e.book}
                          size="sm"
                          style={{
                            width: 48,
                            height: 72,
                            padding: "5px",
                            borderRadius: 4,
                          }}
                        />
                      </Link>
                      <div className="flex-1 min-w-0">
                        <Link
                          prefetch={false}
                          href={`/book/${e.book.id}`}
                          className="text-[16px] font-semibold leading-snug text-(--ink) hover:underline"
                        >
                          {e.book.title}
                        </Link>
                        <p className="m-0 mt-0.5 text-[14px] text-(--ink-3) tabular-nums">
                          {amountOf(e)}
                        </p>
                        {e.note && (
                          <p className="m-0 mt-2 max-w-[60ch] font-display font-medium text-[16px] leading-normal text-(--ink-2) text-pretty">
                            “{e.note}”
                          </p>
                        )}
                      </div>
                      {e.edit && (
                        <button
                          type="button"
                          aria-label={`Editar registro de ${e.date}: ${e.book.title}`}
                          title="Editar"
                          onClick={() => setEditing(e)}
                          className="size-10 -mr-2.5 rounded-full flex items-center justify-center text-(--ink-4) cursor-pointer transition-colors duration-120 hover:bg-(--yellow-soft) hover:text-(--ink)"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
        {data.entriesTotal > data.entries.length && (
          <div className="pt-4 text-center">
            <Link
              prefetch={false}
              href={profileHref(handle, {
                tab: "diario",
                entradas: limit + 40,
                visitante: preview ? "1" : undefined,
              })}
              scroll={false}
              className="text-[13px] text-(--ink-3) border-b border-(--ink-4) hover:text-(--ink)"
            >
              Ver mais entradas ({data.entriesTotal - data.entries.length})
            </Link>
          </div>
        )}
      </section>
      {editing?.edit && (
        <LogSessionModal
          key={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          today={data.today}
          session={editing.edit.session}
          books={[
            {
              id: editing.book.id,
              title: editing.book.title,
              currentPage: 0,
              pageCount: editing.edit.pageCount,
              audioLength: editing.edit.audioLength,
            },
          ]}
        />
      )}
      {logging && (
        <LogSessionModal
          open
          onOpenChange={setLogging}
          books={readingBooks}
          today={data.today}
        />
      )}
    </>
  );
}
