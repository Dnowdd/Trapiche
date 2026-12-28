"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import LogSessionModal from "@/components/reading/log-session-modal";
import FinishModal from "@/components/reading/finish-modal";
import ProgressModal from "@/components/reading/progress-modal";
import type { BookPageData } from "@/lib/queries/book";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { setReadingFormat } from "@/lib/actions/shelf";
import { FORMAT_LABEL, type ReadingFormat } from "@/lib/progress";
import type { EditableSession } from "@/lib/reading-sessions";
import { cn } from "@/lib/utils";

const FORMATS: ReadingFormat[] = ["PRINT", "EBOOK", "AUDIO"];

function FormatSwitch({
  bookId,
  value,
}: {
  bookId: string;
  value: ReadingFormat;
}) {
  const { pending, run } = useAction();
  return (
    <div
      role="radiogroup"
      aria-label="Formato da leitura"
      className="inline-flex p-0.75 rounded-[9px] bg-[rgba(255,248,213,0.08)] border border-[rgba(255,248,213,0.12)]"
    >
      {FORMATS.map((f) => (
        <button
          key={f}
          type="button"
          role="radio"
          aria-checked={value === f}
          disabled={pending}
          onClick={() =>
            value !== f &&
            run(
              () => setReadingFormat(bookId, f),
              () => toast(`Formato: ${FORMAT_LABEL[f].toLowerCase()}.`),
              toast,
            )
          }
          className={cn(
            "h-7 px-2.5 rounded-[7px] text-[11.5px] font-semibold cursor-pointer transition-colors duration-120 disabled:cursor-wait",
            value === f
              ? "bg-(--yellow) text-(--ink)"
              : "text-(--cream-deep) hover:text-(--cream)",
          )}
        >
          {FORMAT_LABEL[f]}
        </button>
      ))}
    </div>
  );
}

const ghost =
  "text-[12px] font-medium py-2.25 px-3.5 rounded-[7px] bg-transparent border border-[rgba(255,248,213,0.3)] text-(--cream) cursor-pointer transition-[transform,background] duration-100 hover:bg-[rgba(255,248,213,0.05)] hover:-translate-y-px";

export default function MyReading({
  data,
  today,
}: {
  data: BookPageData;
  today: string;
}) {
  const [modal, setModal] = useState<null | "log" | "finish" | "progress">(
    null,
  );
  const [editing, setEditing] = useState<EditableSession | null>(null);
  const v = data.viewer;
  const r = v?.reading;
  const book = data.book;
  if (!v) return null;
  const showCard = r && (v.status === "READING" || v.status === "REREADING");

  return (
    <>
      {showCard && (
        <section className="mt-10 md:mt-12" data-screen-label="02 Sua leitura">
          <div className="bg-(--ink-2) text-(--cream) rounded-[18px] p-6 md:py-7 md:px-8 grid gap-8 lg:gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="font-mono text-[11px] text-(--cream-deep) tracking-[0.06em] uppercase">
                  {v.status === "REREADING" ? "Sua releitura" : "Sua leitura"}
                </div>
                <FormatSwitch
                  bookId={book.id}
                  value={r.format as ReadingFormat}
                />
              </div>
              <h3 className="mt-1.5 mb-4 text-[24px] font-bold text-(--yellow) tracking-[-0.015em]">
                Você está aqui agora
              </h3>

              <div className="text-[56px] font-extrabold text-(--yellow) leading-none tracking-[-0.03em]">
                {r.known ? (
                  <>
                    {r.progress}
                    <span className="text-[28px] ml-1 text-(--cream-deep)">
                      %
                    </span>
                  </>
                ) : (
                  r.big
                )}
              </div>
              <div className="mt-1.5 font-mono text-[12px] text-(--cream-deep) tracking-[0.04em] flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{r.label}</span>
                {!r.known && (
                  <button
                    type="button"
                    onClick={() => setModal("progress")}
                    className="font-sans text-[12px] text-(--yellow) underline underline-offset-2 cursor-pointer hover:text-(--cream)"
                  >
                    {r.format === "AUDIO"
                      ? "Informar duração do audiolivro"
                      : "Informar total de páginas"}
                  </button>
                )}
              </div>
              {r.known && (
                <div className="mt-4 h-2 bg-[rgba(255,231,103,0.15)] rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-(--yellow) rounded-sm transition-[width] duration-300"
                    style={{ width: r.progress + "%" }}
                  />
                </div>
              )}

              <div className="mt-5.5 flex gap-2 flex-wrap">
                <button
                  className="text-[13px] font-semibold py-2.25 px-4 rounded-[7px] bg-(--yellow) text-(--ink) cursor-pointer transition-transform duration-100 hover:-translate-y-px"
                  onClick={() => setModal("log")}
                >
                  + Registrar leitura
                </button>
                <button className={ghost} onClick={() => setModal("finish")}>
                  Marcar como concluído
                </button>
                <button className={ghost} onClick={() => setModal("progress")}>
                  Editar progresso
                </button>
              </div>

              <div className="mt-6 flex gap-x-9 gap-y-4 flex-wrap">
                {[
                  {
                    value: r.started ?? (
                      <button
                        type="button"
                        onClick={() => setModal("progress")}
                        className="text-(--cream-deep) underline decoration-dotted underline-offset-4 cursor-pointer hover:text-(--yellow)"
                      >
                        Não informado
                      </button>
                    ),
                    label: "Começou em",
                  },
                  { value: r.expectedDone ?? "—", label: "Previsão" },
                  {
                    value: `${r.streakDays} ${r.streakDays === 1 ? "dia" : "dias"}`,
                    label: "Sequência",
                  },
                  ...(r.number > 1
                    ? [{ value: `${r.number}ª vez`, label: "Releitura" }]
                    : []),
                ].map((s) => (
                  <div className="flex flex-col gap-0.5" key={s.label}>
                    <span className="text-[18px] font-bold text-(--cream) tracking-[-0.01em]">
                      {s.value}
                    </span>
                    <span className="font-mono text-[10px] text-(--cream-deep) tracking-[0.06em] uppercase">
                      {s.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[rgba(255,248,213,0.06)] border border-[rgba(255,248,213,0.1)] rounded-[10px] py-4 px-4.5 self-start">
              <div className="font-mono text-[11px] text-(--cream-deep) tracking-[0.06em] uppercase mb-2.5 flex justify-between">
                <span>Últimas sessões</span>
                <span>{r.sessionsCount}</span>
              </div>
              {r.sessions.length === 0 ? (
                <p className="m-0 py-2 text-[12px] text-(--cream-deep) leading-normal">
                  Nenhuma sessão ainda. Registre sua primeira leitura para ver o
                  ritmo, a previsão e a sequência.
                </p>
              ) : (
                r.sessions.map((s) => (
                  <div
                    className="grid grid-cols-[84px_1fr_auto_auto] gap-2.5 text-[12px] items-center py-1 border-b border-[rgba(255,248,213,0.08)] last:border-b-0"
                    key={s.id}
                  >
                    <span className="font-mono text-[10px] text-(--cream-deep) tracking-[0.04em] uppercase">
                      {s.date}
                    </span>
                    <span className="text-(--cream) font-medium [&_strong]:text-(--yellow) [&_strong]:font-bold">
                      {s.format === "AUDIO" || !s.pages ? (
                        s.reached
                      ) : (
                        <>
                          <strong>{s.pages} pgs</strong> · {s.reached}
                        </>
                      )}
                    </span>
                    <span className="text-(--cream-deep) font-mono text-[11px]">
                      {s.minutes}min
                    </span>
                    <button
                      type="button"
                      aria-label={`Editar registro de ${s.date}`}
                      title="Editar"
                      onClick={() => setEditing(s.edit)}
                      className="w-7 h-7 -mr-1.5 rounded-md flex items-center justify-center text-(--cream-deep) cursor-pointer transition-colors duration-120 hover:bg-[rgba(255,248,213,0.1)] hover:text-(--yellow)"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {r && modal === "log" && (
        <LogSessionModal
          open
          onOpenChange={(o) => !o && setModal(null)}
          today={today}
          books={[
            {
              id: book.id,
              title: book.title,
              currentPage: v.currentPage,
              pageCount: book.pageCount,
              format: r.format as ReadingFormat,
              progressPercent: r.progressPercent,
              audioPosition: r.audioPosition,
              audioLength: r.audioLength,
            },
          ]}
          onReachedEnd={() => setModal("finish")}
        />
      )}
      {r && editing && (
        <LogSessionModal
          key={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          today={today}
          session={editing}
          books={[
            {
              id: book.id,
              title: book.title,
              currentPage: v.currentPage,
              pageCount: book.pageCount,
              audioLength: r.audioLength,
            },
          ]}
        />
      )}
      {modal === "finish" && (
        <FinishModal
          open
          onOpenChange={(o) => !o && setModal(null)}
          bookId={book.id}
          title={book.title}
          today={today}
          startedAt={r?.startedPartial}
          review={v.review}
          wasReading
        />
      )}
      {r && modal === "progress" && (
        <ProgressModal
          open
          onOpenChange={(o) => !o && setModal(null)}
          bookId={book.id}
          today={today}
          currentPage={r.page}
          pageCount={book.pageCount}
          startedAt={r.startedPartial}
          format={r.format as ReadingFormat}
          progressPercent={r.progressPercent}
          audioPosition={r.audioPosition}
          audioLength={r.audioLength}
        />
      )}
    </>
  );
}
