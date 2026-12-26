"use client";

import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Dialog } from "@base-ui/react/dialog";

export const backdropCls =
  "fixed inset-0 z-50 bg-[rgba(52,54,0,0.35)] backdrop-blur-[2px] transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0";

export const popupCls =
  "fixed left-1/2 top-[calc(var(--area-top,0px)+var(--area-height,100dvh)/2)] z-50 -translate-x-1/2 -translate-y-1/2 max-h-[calc(var(--area-height,100dvh)-48px)] overflow-y-auto overscroll-contain w-[calc(100vw-32px)] rounded-[18px] bg-(--cream) border border-[rgba(var(--ink-rgb),0.10)] shadow-[0_30px_80px_-20px_rgba(var(--shadow-rgb),0.45)] py-7 px-6 sm:px-8 outline-none transition-[opacity,transform] duration-150 data-starting-style:opacity-0 data-starting-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:scale-[0.97]";

const KEYBOARD_MIN_HEIGHT = 120;

function subscribeToViewport(notify: () => void) {
  const viewport = window.visualViewport;
  viewport?.addEventListener("resize", notify);
  viewport?.addEventListener("scroll", notify);
  return () => {
    viewport?.removeEventListener("resize", notify);
    viewport?.removeEventListener("scroll", notify);
  };
}

function areaAboveKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return "";
  const covered =
    document.documentElement.clientHeight - viewport.height * viewport.scale;
  if (covered < KEYBOARD_MIN_HEIGHT) return "";
  return `${Math.round(viewport.offsetTop)} ${Math.round(viewport.height)}`;
}

function useAreaAboveKeyboard() {
  const area = useSyncExternalStore(
    subscribeToViewport,
    areaAboveKeyboard,
    () => "",
  );
  if (!area) return undefined;
  const [top, height] = area.split(" ");
  return {
    "--area-top": `${top}px`,
    "--area-height": `${height}px`,
  } as CSSProperties;
}

const FIELD = "input:not([type=hidden]), select, textarea";

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  width?: number;
}

export default function Modal({
  open,
  onOpenChange,
  eyebrow,
  title,
  description,
  children,
  width = 480,
}: ModalProps) {
  const popup = useRef<HTMLDivElement>(null);
  const area = useAreaAboveKeyboard();
  const height = area?.["--area-height" as keyof CSSProperties];

  useEffect(() => {
    const field = document.activeElement;
    if (height && field?.matches(FIELD) && popup.current?.contains(field))
      field.scrollIntoView({ block: "nearest" });
  }, [height]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropCls} />
        <Dialog.Popup
          ref={popup}
          className={popupCls}
          style={{ maxWidth: width, ...area }}
          initialFocus={(openedBy) => {
            const el = popup.current;
            if (openedBy === "touch") return el;
            if (el?.contains(document.activeElement)) return false;
            return el?.querySelector<HTMLElement>(FIELD) ?? true;
          }}
        >
          {eyebrow && (
            <div className="font-mono text-[10px] text-(--ink-4) tracking-[0.08em] uppercase mb-1.5">
              {eyebrow}
            </div>
          )}
          <Dialog.Title className="m-0 text-[22px] font-bold tracking-[-0.015em] text-(--ink) leading-tight">
            {title}
          </Dialog.Title>
          {description && (
            <Dialog.Description className="mt-1.5 mb-0 text-[13px] text-(--ink-3) leading-[1.55]">
              {description}
            </Dialog.Description>
          )}
          <div className="mt-5">{children}</div>
          <Dialog.Close
            aria-label="Fechar"
            className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-(--ink-4) hover:text-(--ink-2) hover:bg-[rgba(var(--ink-rgb),0.06)] cursor-pointer"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
