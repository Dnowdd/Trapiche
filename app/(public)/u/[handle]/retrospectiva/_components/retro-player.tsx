"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { Pause, Play, X } from "lucide-react";
import Count from "@/components/motion/count";
import Stage from "@/components/motion/stage";
import BookCover from "@/components/shared/book-cover";
import { backdropCls } from "@/components/shared/modal";
import Stars from "@/components/shared/stars";
import Voyage from "@/components/shared/voyage";
import { cn } from "@/lib/utils";
import type { Book } from "@/lib/types/book";
import type { RetroShare, Scene } from "./retro-story";
import ShareButton, { StoryButton } from "./share-button";

const SCENE_SECONDS = 6;

const FIXED = {
  "--cream": "#fff8d5",
  "--cream-deep": "#dcebd9",
  "--yellow": "#ffe767",
  "--ink": "#343600",
  "--ink-2": "#343600",
  "--ink-rgb": "67, 62, 18",
  "--sea": "#0f6476",
} as CSSProperties;

const LOOK: Record<Scene["kind"], { cls: string; light: boolean }> = {
  open: { cls: "bg-[#ffe767] text-[#343600]", light: true },
  books: { cls: "bg-[#0b4353] text-[#fff8d5]", light: false },
  pages: { cls: "bg-[#a8412a] text-[#fff8d5]", light: false },
  book: { cls: "bg-[#fff8d5] text-[#343600]", light: true },
  month: { cls: "bg-[#0b4353] text-[#fff8d5]", light: false },
  author: { cls: "bg-[#ffe767] text-[#343600]", light: true },
  streak: { cls: "bg-[#a8412a] text-[#fff8d5]", light: false },
  end: { cls: "bg-[#0b4353] text-[#fff8d5]", light: false },
};

const spring = { type: "spring", stiffness: 170, damping: 18 } as const;

function Up({ delay = 0, children }: { delay?: number; children: ReactNode }) {
  return (
    <m.div
      initial={{ y: 28, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ ...spring, delay }}
    >
      {children}
    </m.div>
  );
}

const huge =
  "font-display font-extrabold leading-[0.9] tracking-[-0.03em] text-[104px]";
const big =
  "font-display font-bold leading-[1.05] text-[32px] text-balance m-0";
const small = "mt-4 mb-0 text-[18px] leading-normal opacity-90 text-pretty";

function Drop({ books, cols }: { books: Book[]; cols: string }) {
  return (
    <div className={cn("mt-8 grid gap-x-3 gap-y-6", cols)}>
      {books.map((b, i) => (
        <div key={b.id} className="shelf-board">
          <m.div
            initial={{ y: -70, opacity: 0, rotate: i % 2 ? 7 : -7 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            transition={{ ...spring, delay: 0.5 + i * 0.13 }}
          >
            <BookCover
              book={b}
              size="sm"
              sizes="110px"
              style={{ width: "100%", aspectRatio: "2/3" }}
            />
          </m.div>
        </div>
      ))}
    </div>
  );
}

function SceneBody({ scene, share }: { scene: Scene; share: RetroShare }) {
  switch (scene.kind) {
    case "open":
      return (
        <Up>
          <h2 className="m-0 font-display font-extrabold text-[64px] leading-[0.98] tracking-[-0.03em] text-balance">
            {scene.title}
          </h2>
        </Up>
      );
    case "books":
      return (
        <>
          <div className="flex items-baseline gap-3">
            <span className={cn(huge, "text-[#ffe767]")}>
              <Count to={scene.count} />
            </span>
            <span className={big}>
              {scene.count === 1 ? "livro" : "livros"}
            </span>
          </div>
          {scene.rereads > 0 && (
            <p className="mt-2 mb-0 text-[16px] opacity-90">
              {scene.rereads === 1
                ? "Um deles foi releitura."
                : `${scene.rereads} deles foram releituras.`}
            </p>
          )}
          <Drop
            books={scene.covers.slice(0, scene.covers.length > 3 ? 6 : 3)}
            cols="grid-cols-3"
          />
        </>
      );
    case "pages":
      return (
        <>
          <span className={cn(huge, scene.pages > 9999 && "text-[88px]")}>
            <Count to={scene.pages} />
          </span>
          <Up delay={0.3}>
            <p className={cn(big, "mt-3")}>páginas viradas</p>
          </Up>
          {scene.hours > 0 && (
            <Up delay={1.1}>
              <p className={small}>
                Foram {scene.hours.toLocaleString("pt-BR")}{" "}
                {scene.hours === 1 ? "hora" : "horas"} de leitura
                {scene.days > 1 && `, espalhadas por ${scene.days} dias`}.
              </p>
            </Up>
          )}
        </>
      );
    case "book":
      return (
        <div className="flex flex-col items-center text-center">
          <Up>
            <p className={big}>{scene.line}</p>
          </Up>
          <m.div
            className="my-7 w-44"
            initial={{ y: 60, rotate: -14, scale: 0.7, opacity: 0 }}
            animate={{ y: 0, rotate: -3, scale: 1, opacity: 1 }}
            transition={{ ...spring, delay: 0.35 }}
          >
            <BookCover
              book={scene.book}
              size="lg"
              sizes="176px"
              style={{ width: "100%", aspectRatio: "2/3" }}
            />
          </m.div>
          <Up delay={0.8}>
            <p className="m-0 font-display text-[24px] font-bold leading-tight text-balance">
              {scene.book.title}
            </p>
            <p className="mt-1 mb-3 text-[16px]">{scene.book.author}</p>
            {scene.rating != null && (
              <Stars value={scene.rating} className="text-[32px]" />
            )}
          </Up>
        </div>
      );
    case "month":
      return (
        <>
          <Up>
            <h2 className="m-0 font-display font-extrabold text-[52px] leading-none text-[#ffe767]">
              {scene.name}
            </h2>
          </Up>
          <Up delay={0.25}>
            <p className={small}>
              foi o mês de mais fôlego, com{" "}
              <strong>
                <Count to={scene.pages} /> páginas
              </strong>
              .
            </p>
          </Up>
          {scene.covers.length > 0 && (
            <Drop books={scene.covers} cols="grid-cols-3" />
          )}
        </>
      );
    case "author":
      return (
        <>
          <Up>
            <p className="m-0 text-[20px]">Você voltou várias vezes a</p>
          </Up>
          <Up delay={0.35}>
            <p className="mt-3 mb-0 font-display font-extrabold text-[52px] leading-none tracking-[-0.02em] text-balance">
              {scene.name}
            </p>
          </Up>
          <Up delay={0.8}>
            <p className={small}>{scene.count} livros da mesma pessoa.</p>
          </Up>
        </>
      );
    case "streak":
      return (
        <>
          <span className={huge}>
            <Count to={scene.days} />
          </span>
          <Up delay={0.3}>
            <p className={cn(big, "mt-3")}>dias seguidos lendo</p>
          </Up>
          <Up delay={0.9}>
            <p className={small}>A maior sequência do período.</p>
          </Up>
        </>
      );
    case "end":
      return (
        <>
          <Up>
            <h2 className="m-0 font-display font-extrabold text-[52px] leading-none text-balance">
              Terra à vista
            </h2>
          </Up>
          <Up delay={0.3}>
            <p className={small}>
              Essa foi a viagem de {scene.label}. Leve de lembrança.
            </p>
          </Up>
          <Up delay={0.6}>
            <div className="mt-7 flex flex-wrap gap-3">
              <ShareButton {...share.link} />
              <StoryButton {...share.image} />
            </div>
          </Up>
        </>
      );
  }
}

const control =
  "size-10 rounded-full inline-flex items-center justify-center cursor-pointer hover:bg-black/10";

export default function RetroPlayer({
  scenes,
  share,
  onClose,
}: {
  scenes: Scene[];
  share: RetroShare;
  onClose: () => void;
}) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const still = useReducedMotion();
  const last = scenes.length - 1;
  const scene = scenes[at];
  const look = LOOK[scene.kind];
  const go = (to: number) => setAt(Math.min(last, Math.max(0, to)));

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={cn(backdropCls, "bg-[#0b1f24]/85")} />
        <Dialog.Popup
          style={FIXED}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(at + 1);
            if (e.key === "ArrowLeft") go(at - 1);
          }}
          className="fixed inset-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-1/2 sm:w-105 sm:h-[min(760px,calc(100dvh-32px))] sm:rounded-[30px] z-50 overflow-hidden outline-none"
        >
          <Dialog.Title className="sr-only">
            Retrospectiva em cenas
          </Dialog.Title>
          <Stage>
            <div
              className={cn(
                "relative size-full flex flex-col transition-colors duration-500",
                look.cls,
              )}
              onPointerDown={() => setHeld(true)}
              onPointerUp={() => setHeld(false)}
              onPointerCancel={() => setHeld(false)}
              onPointerLeave={() => setHeld(false)}
            >
              <div className="relative z-20 pt-3.5 px-4">
                <div className="flex gap-1" aria-hidden="true">
                  {scenes.map((s, i) => (
                    <span
                      key={s.kind + i}
                      className="flex-1 h-1 rounded-full bg-current/25 overflow-hidden"
                    >
                      {(i < at || (i === at && (still || at === last))) && (
                        <span className="block size-full bg-current" />
                      )}
                      {i === at && !still && at !== last && (
                        <span
                          className="block h-full bg-current animate-[fill_linear_both]"
                          style={{
                            animationDuration: `${SCENE_SECONDS}s`,
                            animationPlayState:
                              paused || held ? "paused" : "running",
                          }}
                          onAnimationEnd={() => go(at + 1)}
                        />
                      )}
                    </span>
                  ))}
                </div>
                <div className="mt-1.5 -mr-2 flex justify-end">
                  {!still && at !== last && (
                    <button
                      type="button"
                      className={control}
                      aria-label={paused ? "Continuar" : "Pausar"}
                      onClick={() => setPaused(!paused)}
                    >
                      {paused ? <Play size={18} /> : <Pause size={18} />}
                    </button>
                  )}
                  <Dialog.Close className={control} aria-label="Fechar">
                    <X size={20} />
                  </Dialog.Close>
                </div>
              </div>

              <button
                type="button"
                aria-label="Cena anterior"
                disabled={at === 0}
                onClick={() => go(at - 1)}
                className="absolute z-10 inset-y-0 left-0 w-1/4 cursor-pointer disabled:cursor-default outline-none focus-visible:bg-black/10"
              />
              {at !== last && (
                <button
                  type="button"
                  aria-label="Próxima cena"
                  onClick={() => go(at + 1)}
                  className="absolute z-10 inset-y-0 right-0 w-3/4 cursor-pointer outline-none focus-visible:bg-black/10"
                />
              )}

              <div
                aria-live="polite"
                className="relative flex-1 min-h-0 px-7 pb-6 flex flex-col justify-center"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <m.div
                    key={at}
                    className={cn("relative", at === last && "z-20")}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.16 }}
                  >
                    <SceneBody scene={scene} share={share} />
                  </m.div>
                </AnimatePresence>
              </div>

              <Voyage
                percent={(at / last) * 100}
                label={`Cena ${at + 1} de ${scenes.length}`}
                tone={look.light ? "day" : "deep"}
                size="lg"
              />
            </div>
          </Stage>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
