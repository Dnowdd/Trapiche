"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Button } from "./form";
import { backdropCls, popupCls } from "./modal";

interface Question {
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  tone?: "danger" | "default";
}

export function useConfirm() {
  const [question, setQuestion] = useState<Question | null>(null);
  const [open, setOpen] = useState(false);
  const answer = useRef<((ok: boolean) => void) | null>(null);

  const confirm = (next: Question) =>
    new Promise<boolean>((resolve) => {
      answer.current?.(false);
      answer.current = resolve;
      setQuestion(next);
      setOpen(true);
    });

  const settle = (ok: boolean) => {
    setOpen(false);
    answer.current?.(ok);
    answer.current = null;
  };

  const confirmDialog = question && (
    <AlertDialog.Root open={open} onOpenChange={(o) => !o && settle(false)}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop forceRender className={backdropCls} />
        <AlertDialog.Popup className={popupCls} style={{ maxWidth: 420 }}>
          <AlertDialog.Title className="m-0 text-[19px] font-bold tracking-[-0.015em] text-(--ink) leading-snug text-balance">
            {question.title}
          </AlertDialog.Title>
          {question.description && (
            <AlertDialog.Description className="mt-2 mb-0 text-[13.5px] text-(--ink-3) leading-[1.55]">
              {question.description}
            </AlertDialog.Description>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-2.5">
            <Button type="button" variant="ghost" onClick={() => settle(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant={question.tone === "default" ? "primary" : "danger"}
              onClick={() => settle(true)}
            >
              {question.confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );

  return { confirm, confirmDialog };
}
