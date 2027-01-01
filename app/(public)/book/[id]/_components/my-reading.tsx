"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import LogSessionModal from "@/components/reading/log-session-modal";
import FinishModal from "@/components/reading/finish-modal";
import PagesModal, { type PagesReach } from "@/components/reading/pages-modal";
import ProgressModal from "@/components/reading/progress-modal";
import type { BookPageData } from "@/lib/queries/book";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { setReadingFormat } from "@/lib/actions/shelf";
import { FORMAT_LABEL, type ReadingFormat } from "@/lib/progress";
import type { EditableSession } from "@/lib/reading-sessions";
import { cn } from "@/lib/utils";
import Voyage from "@/components/shared/voyage";
import Tally from "@/components/motion/tally";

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
      className="inline-flex p-0.75 rounded-full bg-white/10"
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
            "h-7 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors duration-120 disabled:cursor-wait",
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
  "text-[14px] font-medium h-11 px-4 rounded-full border border-white/30 text-(--cream) cursor-pointer transition-colors duration-150 hover:bg-white/10";

export default function MyReading({
  data,
  today,
  pagesReach,
}: {
  data: BookPageData;
  today: string;
  pagesReach: PagesReach;
}) {
  const [modal, setModal] = useState<
    null | "log" | "finish" | "progress" | "pages"
  >(null);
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
          <div className="deep text-(--cream) rounded-[30px] p-6 md:py-8 md:px-9 grid gap-8 lg:gap-12 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="m-0 text-[20px] md:text-[24px] font-bold text-(--cream) tracking-[-0.01em]">
                  {v.status === "REREADING" ? "Sua releitura" : "Sua leitura"}
                </h2>
                <FormatSwitch
                  bookId={book.id}
                  value={r.format as ReadingFormat}
                />
              </div>

              <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-display text-[64px] font-extrabold text-(--yellow) leading-none tracking-[-0.03em]">
                  {r.known ? <Tally to={r.progress} suffix="%" /> : r.big}
                </span>
                <span className="tabular-nums text-[14px] text-(--cream-deep)">
                  {r.label}
                </span>
                {r.known && r.format === "PRINT" && (
                  <button
                    type="button"
                    onClick={() => setModal("pages")}
                    className="text-[14px] text-(--cream-deep) underline decoration-dotted underline-offset-4 cursor-pointer hover:text-(--yellow)"
                  >
                    Corrigir total
                  </button>
                )}
                {!r.known && (
                  <button
                    type="button"
                    onClick={() => setModal("progress")}
                    className="text-[14px] text-(--yellow) underline underline-offset-2 cursor-pointer hover:text-(--cream)"
                  >
                    {r.format === "AUDIO"
                      ? "Informar duração do audiolivro"
                      : "Informar total de páginas"}
                  </button>
                )}
              </div>
              {r.known && (
                <div className="mt-2">
                  <Voyage
                    percent={r.progress}
                    label={`Progresso de ${book.title}`}
                    tone="deep"
                    size="lg"
                  />
                </div>
              )}

              <p className="m-0 mt-5 text-[14px] leading-normal text-(--cream-deep) [&_strong]:text-(--cream) [&_strong]:font-semibold">
                {r.started ? (
                  <>
                    Desde <strong>{r.started}</strong>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setModal("progress")}
                    className="underline decoration-dotted underline-offset-4 cursor-pointer hover:text-(--yellow)"
                  >
                    Informar quando começou
                  </button>
                )}
                {r.streakDays > 1 && (
                  <>
                    , <strong>{r.streakDays} dias seguidos</strong>
                  </>
                )}
                {r.number > 1 && (
                  <>
                    , <strong>{r.number}ª vez</strong>
                  </>
                )}
                .
                {r.expectedDone && (
                  <>
                    {" "}
                    Previsão de terminar: <strong>{r.expectedDone}</strong>.
                  </>
                )}
              </p>

              <div className="mt-6 flex gap-2 flex-wrap">
                <button
                  className="text-[14px] font-semibold h-11 px-5 rounded-full bg-(--yellow) text-(--ink) cursor-pointer transition-transform duration-100 active:scale-[0.97]"
                  onClick={() => setModal("log")}
                >
                  Registrar leitura
                </button>
                <button className={ghost} onClick={() => setModal("finish")}>
                  Marcar como concluído
                </button>
                <button className={ghost} onClick={() => setModal("progress")}>
                  Editar progresso
                </button>
              </div>
            </div>

            <div className="self-start min-w-0 max-lg:border-t lg:border-l border-white/15 max-lg:pt-6 lg:pl-9">
              <h3 className="m-0 mb-2.5 text-[16px] font-semibold text-(--cream)">
                Últimas sessões
              </h3>
              {r.sessions.length === 0 ? (
                <p className="m-0 py-2 text-[13px] text-(--cream-deep) leading-normal">
                  Nenhuma sessão ainda. Registre sua primeira leitura para ver o
                  ritmo, a previsão e a sequência.
                </p>
              ) : (
                r.sessions.map((s) => (
                  <div
                    className="grid grid-cols-[82px_1fr_auto_auto] gap-2 text-[13px] items-center py-1 max-lg:nth-[n+5]:hidden"
                    key={s.id}
                  >
                    <span className="tabular-nums text-[12px] text-(--cream-deep) ">
                      {s.date}
                    </span>
                    <span className="text-(--cream) font-medium [&_strong]:text-(--yellow) [&_strong]:font-bold">
                      {s.format === "AUDIO" || !s.pages ? (
                        s.reached
                      ) : (
                        <>
                          <strong>{s.pages} pgs</strong>, {s.reached}
                        </>
                      )}
                    </span>
                    <span className="text-(--cream-deep) tabular-nums text-[12px]">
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
              pageCount: v.pageCount,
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
              pageCount: v.pageCount,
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
          pageCount={v.pageCount}
          startedAt={r.startedPartial}
          format={r.format as ReadingFormat}
          progressPercent={r.progressPercent}
          audioPosition={r.audioPosition}
          audioLength={r.audioLength}
        />
      )}
      {modal === "pages" && (
        <PagesModal
          onClose={() => setModal(null)}
          bookId={book.id}
          recorded={book.pageCount}
          own={v.ownPageCount}
          onShelf
          reach={pagesReach}
        />
      )}
    </>
  );
}
