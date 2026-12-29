"use client";

import { useState, type ReactNode } from "react";
import Modal from "@/components/shared/modal";
import {
  Button,
  FormActions,
  FormError,
  FormField,
  TextInput,
} from "@/components/shared/form";

export default function ConfirmModal({
  title,
  children,
  confirmLabel,
  expected,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  expected?: string;
  pending: boolean;
  error: string;
  onConfirm: (typed: string) => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const matches =
    !expected ||
    typed.trim().replace(/^@/, "") === expected.trim().replace(/^@/, "");

  return (
    <Modal
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={title}
      width={460}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setMismatch(!matches);
          if (matches) onConfirm(typed);
        }}
      >
        <div className="mb-5 text-[14px] leading-[1.6] text-(--ink-3)">
          {children}
        </div>
        <FormError
          message={
            mismatch ? `Digite ${expected} exatamente para confirmar.` : error
          }
        />
        {expected && (
          <FormField label={`Digite ${expected} para confirmar`}>
            <TextInput
              value={typed}
              placeholder={expected}
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={mismatch}
              onChange={(e) => {
                setTyped(e.target.value);
                setMismatch(false);
              }}
            />
          </FormField>
        )}
        <FormActions>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            {confirmLabel}
          </Button>
        </FormActions>
      </form>
    </Modal>
  );
}
