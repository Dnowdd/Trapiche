"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Square, Undo2, WandSparkles } from "lucide-react";
import { Button, TextArea } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import {
  DRAFT_CONTEXT_MAX,
  DRAFT_EDITS,
  DRAFT_OUTCOMES,
  DRAFT_TONES,
  type DraftEdit,
  type DraftEvent,
  type DraftOutcome,
  type DraftTone,
} from "@/lib/support-draft";
import { MESSAGE_MAX } from "@/lib/support";
import { cn } from "@/lib/utils";

const LOST = "A conexão caiu no meio do rascunho. Tente de novo.";

export function useReplyWriter(
  ticketId: string,
  draft: string,
  setDraft: (text: string) => void,
) {
  const [writing, setWriting] = useState(false);
  const [previous, setPrevious] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const write = async (input: {
    outcome: DraftOutcome | null;
    context: string;
    tone: DraftTone;
    edit: DraftEdit | null;
  }) => {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    const before = draft;
    setWriting(true);
    let text = "";
    let failure: string | null = LOST;
    try {
      const res = await fetch("/api/support/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, ticketId, draft: before }),
        signal: abort.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        failure = data?.error ?? "A IA não respondeu agora. Tente de novo.";
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line) as DraftEvent;
          if (event.type === "delta") {
            text = (text + event.text).slice(0, MESSAGE_MAX);
            setDraft(text);
          } else if (event.type === "error") failure = event.message;
          else {
            failure = null;
            if (event.truncated)
              toast("O rascunho foi cortado no fim. Confira antes de enviar.");
          }
        }
      }
    } catch {
      if (abort.signal.aborted) failure = null;
    } finally {
      controller.current = null;
      setWriting(false);
      if (failure) {
        setDraft(before);
        toast(failure);
      } else if (text) setPrevious(before);
    }
  };

  return {
    writing,
    write,
    stop: () => controller.current?.abort(),
    undo:
      previous === null || writing
        ? null
        : () => {
            setDraft(previous);
            setPrevious(null);
          },
    reset: () => setPrevious(null),
  };
}

const chip =
  "h-9 rounded-full border px-3.5 text-[13px] font-semibold cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-55";
const chipOff =
  "border-[rgba(var(--ink-rgb),0.18)] text-(--ink-2) enabled:hover:bg-(--yellow-soft)";

function Choice<T extends string>({
  legend,
  options,
  value,
  onChange,
  disabled,
}: {
  legend: string;
  options: Record<T, string>;
  value: T | null;
  onChange: (value: T) => void;
  disabled: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-semibold text-(--ink-2)">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(options) as T[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={cn(
              chip,
              value === id
                ? "border-(--ink-2) bg-(--ink-2) text-(--yellow)"
                : chipOff,
            )}
          >
            {options[id]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function ReplyWriter({
  writer,
  hasDraft,
}: {
  writer: ReturnType<typeof useReplyWriter>;
  hasDraft: boolean;
}) {
  const [outcome, setOutcome] = useState<DraftOutcome | null>(null);
  const [tone, setTone] = useState<DraftTone>("warm");
  const [context, setContext] = useState("");
  const contextId = useId();
  const { writing } = writer;
  const write = (edit: DraftEdit | null) =>
    writer.write({ outcome, context, tone, edit });

  return (
    <section
      aria-label="Escrever com IA"
      className="flex animate-[rise_0.2s_ease-out] flex-col gap-4 rounded-2xl bg-(--sea-soft) p-4"
    >
      <Choice
        legend="O que ficou decidido?"
        options={DRAFT_OUTCOMES}
        value={outcome}
        onChange={(id) => setOutcome(outcome === id ? null : id)}
        disabled={writing}
      />
      <div>
        <label
          htmlFor={contextId}
          className="mb-1.5 block text-[13px] font-semibold text-(--ink-2)"
        >
          O que a resposta precisa dizer?
        </label>
        <TextArea
          id={contextId}
          value={context}
          maxLength={DRAFT_CONTEXT_MAX}
          disabled={writing}
          rows={2}
          placeholder="Ex.: a capa já foi trocada, pode levar uma hora para aparecer"
          onChange={(e) => setContext(e.target.value)}
          className="min-h-18"
        />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Choice
          legend="Tom"
          options={DRAFT_TONES}
          value={tone}
          onChange={setTone}
          disabled={writing}
        />
        {writing ? (
          <Button type="button" variant="ghost" onClick={writer.stop}>
            <Square size={13} aria-hidden fill="currentColor" />
            Parar
          </Button>
        ) : (
          <Button type="button" onClick={() => write(null)}>
            <WandSparkles size={16} aria-hidden />
            {hasDraft ? "Escrever outra" : "Escrever resposta"}
          </Button>
        )}
      </div>
      {hasDraft && !writing && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[rgba(var(--ink-rgb),0.12)] pt-3">
          <span className="mr-1 text-[13px] font-semibold text-(--ink-2)">
            Ajustar o texto
          </span>
          {(Object.keys(DRAFT_EDITS) as DraftEdit[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => write(id)}
              className={cn(chip, chipOff)}
            >
              {DRAFT_EDITS[id]}
            </button>
          ))}
          {writer.undo && (
            <button
              type="button"
              onClick={writer.undo}
              className="ml-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-(--ink-2) hover:bg-[rgba(var(--ink-rgb),0.08)]"
            >
              <Undo2 size={14} aria-hidden />
              Desfazer
            </button>
          )}
        </div>
      )}
      <p className="m-0 text-[13px] leading-normal text-(--ink-3)">
        A IA lê o texto do ticket, sem as imagens e sem os e-mails. O rascunho
        aparece abaixo para você revisar, e só sai quando você enviar.
      </p>
    </section>
  );
}
