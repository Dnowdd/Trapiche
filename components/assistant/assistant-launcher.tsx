"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Maximize2, ShipWheel, SquarePen, X } from "lucide-react";
import { ASSISTANT_NAME } from "@/lib/assistant/config";
import ChatView, { PilotMark, type ComposerHandle } from "./chat-view";
import { useAssistantChat } from "./use-assistant-chat";
import { cn } from "@/lib/utils";

const KEY = "trapiche-assistant";

interface Saved {
  open: boolean;
  threadId: string | null;
}

function readSaved(): Saved {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return { open: false, threadId: null, ...JSON.parse(raw) };
  } catch {
    return { open: false, threadId: null };
  }
  return { open: false, threadId: null };
}

function writeSaved(saved: Saved) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    return;
  }
}

const iconButton =
  "size-9 rounded-[10px] flex items-center justify-center text-(--ink-3) hover:text-(--ink) hover:bg-[rgba(var(--ink-rgb),0.07)] cursor-pointer";

export const OPEN_EVENT = "pratico:open";

export function openPratico(prompt?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { prompt } }));
}

const NARROW = "(max-width: 639px)";

function useTucked(active: boolean) {
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    if (!active) return;
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 12) return;
      setTucked(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [active]);
  return tucked;
}

function useInertBackground(
  open: boolean,
  panel: React.RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    if (!open) return;
    const narrow = window.matchMedia(NARROW);
    let release = () => {};
    const apply = () => {
      release();
      release = () => {};
      const el = panel.current;
      if (!narrow.matches || !el) return;
      const behind = [...document.body.children].filter(
        (x): x is HTMLElement =>
          x instanceof HTMLElement &&
          x !== el &&
          !x.inert &&
          !x.hasAttribute("aria-live"),
      );
      for (const x of behind) x.inert = true;
      el.setAttribute("aria-modal", "true");
      release = () => {
        for (const x of behind) x.inert = false;
        el.removeAttribute("aria-modal");
      };
    };
    apply();
    narrow.addEventListener("change", apply);
    return () => {
      narrow.removeEventListener("change", apply);
      release();
    };
  }, [open, panel]);
}

export default function AssistantLauncher({
  firstName,
}: {
  firstName: string;
}) {
  const pathname = usePathname();
  const bookId = /^\/book\/([^/?#]+)/.exec(pathname)?.[1] ?? null;
  const hidden = pathname.startsWith("/assistente");
  const [open, setOpen] = useState(false);
  const restored = useRef<string | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const chat = useAssistantChat({ bookId });
  const {
    open: openThread,
    messages,
    threadId,
    unopened,
    loadShareData,
    reset,
    send,
  } = chat;
  const tucked = useTucked(!open && !hidden);
  useInertBackground(open && !hidden, panel);

  useEffect(() => {
    const saved = readSaved();
    restored.current = saved.threadId;
    if (!saved.open) return;
    const frame = requestAnimationFrame(() => {
      setOpen(true);
      restored.current = null;
      void loadShareData();
      if (saved.threadId) void openThread(saved.threadId);
    });
    return () => cancelAnimationFrame(frame);
  }, [openThread, loadShareData]);

  useEffect(() => {
    if (!hidden)
      writeSaved({ open, threadId: threadId ?? unopened ?? restored.current });
  }, [open, threadId, unopened, hidden]);

  const show = useCallback(
    async (prompt?: string) => {
      setOpen(true);
      void loadShareData();
      const pending = restored.current;
      restored.current = null;
      requestAnimationFrame(() => composer.current?.focus());
      if (prompt) {
        if (!messages.length) reset();
        const unsent = await send(prompt);
        if (unsent) composer.current?.restore(unsent);
      } else if (pending && !messages.length) void openThread(pending);
    },
    [messages.length, openThread, loadShareData, reset, send],
  );

  useEffect(() => {
    const onOpen = (e: Event) => {
      void show((e as CustomEvent<{ prompt?: string }>).detail?.prompt);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [show]);

  const hide = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) hide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, hide]);

  if (hidden) return null;

  const onNavigate = () => {
    if (window.matchMedia(NARROW).matches) setOpen(false);
  };

  return (
    <>
      <button
        ref={launcher}
        type="button"
        hidden={open}
        onClick={() => void show()}
        aria-haspopup="dialog"
        aria-controls="pratico-panel"
        aria-label={`Abrir o ${ASSISTANT_NAME}, assistente de leitura com IA`}
        title={ASSISTANT_NAME}
        className={cn(
          "pratico-fab group fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 size-12 sm:size-15 rounded-full flex items-center justify-center text-[#343600] cursor-pointer transition-[translate,opacity] duration-200 hover:-translate-y-0.5 focus-visible:translate-y-0 focus-visible:opacity-100 animate-[rise_0.4s_cubic-bezier(0.2,0.8,0.2,1)] [&[hidden]]:hidden",
          tucked && "max-sm:translate-y-20 max-sm:opacity-0",
        )}
      >
        <ShipWheel
          strokeWidth={1.8}
          aria-hidden
          className="size-6 sm:size-7.5 transition-transform duration-700 ease-out group-hover:rotate-180"
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={panel}
            id="pratico-panel"
            role="dialog"
            aria-label={`${ASSISTANT_NAME}, assistente de leitura`}
            className="fixed inset-0 z-50 flex flex-col bg-(--cream) sm:inset-auto sm:bottom-4 sm:right-4 sm:top-4 sm:w-110 sm:rounded-[22px] sm:border sm:border-[rgba(var(--ink-rgb),0.1)] shadow-[0_32px_80px_-24px_rgba(var(--shadow-rgb),0.55),0_2px_10px_rgba(var(--shadow-rgb),0.1)] origin-bottom-right animate-[panelIn_0.28s_cubic-bezier(0.2,0.8,0.2,1)] overflow-hidden"
          >
            <div className="flex h-16 shrink-0 items-center gap-3 border-b border-(--rule) pl-4 pr-2.5">
              <PilotMark size={34} spinning={chat.streaming} />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-bold leading-tight text-(--ink)">
                  {ASSISTANT_NAME}
                </div>
                <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-(--ink-4)">
                  {chat.streaming ? "Escrevendo…" : "Assistente de leitura"}
                </div>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    chat.reset();
                    requestAnimationFrame(() => composer.current?.focus());
                  }}
                  aria-label="Nova conversa"
                  title="Nova conversa"
                  className={iconButton}
                >
                  <SquarePen size={16} aria-hidden />
                </button>
              )}
              {!chat.streaming && (
                <Link
                  href={threadId ? `/assistente?c=${threadId}` : "/assistente"}
                  onClick={() => setOpen(false)}
                  aria-label="Abrir em tela cheia"
                  title="Abrir em tela cheia"
                  className={iconButton}
                >
                  <Maximize2 size={15} aria-hidden />
                </Link>
              )}
              <button
                type="button"
                onClick={hide}
                aria-label="Fechar"
                title="Fechar"
                className={iconButton}
              >
                <X size={18} aria-hidden />
              </button>
            </div>
            <ChatView
              chat={chat}
              firstName={firstName}
              onBook={Boolean(bookId)}
              variant="panel"
              onNavigate={onNavigate}
              composerRef={composer}
            />
          </div>,
          document.body,
        )}
    </>
  );
}
