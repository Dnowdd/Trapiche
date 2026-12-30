"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { WandSparkles } from "lucide-react";
import Avatar from "@/components/shared/avatar";
import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import {
  pollTicket,
  sendSupportMessage,
  setTicketClosed,
} from "@/lib/actions/support";
import { startPolling } from "@/lib/polling";
import type { TicketMessage } from "@/lib/queries/support";
import { mergeMessages } from "@/lib/support-thread";
import { MESSAGE_MAX, type TicketStatusId } from "@/lib/support";
import { hasBlank } from "@/lib/support-draft";
import { cn } from "@/lib/utils";
import StatusBadge from "./status-badge";
import {
  AttachButton,
  MessageImages,
  PendingList,
  useAttachments,
} from "./attachments";
import ReplyWriter, { useReplyWriter } from "./reply-writer";

const POLL = { min: 4000, max: 30_000 };

export default function ChatThread({
  ticketId,
  initialMessages,
  initialStatus,
  viewerId,
  staffView,
  writer: canWrite = false,
}: {
  ticketId: string;
  initialMessages: TicketMessage[];
  initialStatus: TicketStatusId;
  viewerId: string;
  staffView: boolean;
  writer?: boolean;
}) {
  const router = useRouter();
  const [received, setReceived] = useState(initialMessages);
  const messages = useMemo(
    () => mergeMessages(received, initialMessages),
    [received, initialMessages],
  );
  const [status, setStatus] = useState(initialStatus);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const closing = useAction();
  const files = useAttachments();
  const writer = useReplyWriter(ticketId, draft, setDraft);
  const [writerOpen, setWriterOpen] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const cursor = useRef(
    initialMessages.at(-1)?.at ?? new Date(0).toISOString(),
  );
  const poller = useRef<ReturnType<typeof startPolling> | null>(null);
  const reopened = useRef(false);

  const stick = useRef(true);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const toBottom = () => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    };
    const onScroll = () => {
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    };
    const observer = new ResizeObserver(toBottom);
    for (const child of Array.from(el.children)) observer.observe(child);
    el.addEventListener("scroll", onScroll);
    toBottom();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", onScroll);
    };
  }, [messages.length]);

  useEffect(() => {
    const current = startPolling(async () => {
      const res = await pollTicket(ticketId, cursor.current);
      if (!res.ok || !res.data) return "quiet";
      const { messages: incoming, status: now } = res.data;
      const last = incoming.at(-1);
      if (last) {
        cursor.current = last.at;
        setReceived((prev) => mergeMessages(prev, incoming));
      }
      if (now) setStatus(now);
      if (now === "CLOSED") return "stop";
      return incoming.some((m) => m.authorId !== viewerId) ? "news" : "quiet";
    }, POLL);
    poller.current = current;
    if (reopened.current) current.now();
    else if (initialStatus !== "CLOSED") current.wake();
    reopened.current = true;
    return () => current.end();
  }, [ticketId, viewerId, initialStatus]);

  useEffect(() => {
    const el = input.current;
    if (writer.writing && el) el.scrollTop = el.scrollHeight;
  }, [draft, writer.writing]);

  useEffect(() => {
    if (writer.writing) input.current?.scrollIntoView({ block: "nearest" });
  }, [writer.writing]);

  const blocked = sending || files.busy || writer.writing;

  const send = async () => {
    const body = draft.trim();
    if ((!body && !files.items.length) || blocked) return;
    if (staffView && hasBlank(body))
      return toast("Preencha o trecho [completar: …] antes de enviar.");
    setSending(true);
    const res = await sendSupportMessage(ticketId, body, files.toForm()).catch(
      () => null,
    );
    setSending(false);
    if (!res) return toast("Não deu pra enviar. Confira sua conexão.");
    if (!res.ok) return toast(res.error);
    setDraft("");
    files.clear();
    writer.reset();
    setWriterOpen(false);
    stick.current = true;
    setReceived((prev) => mergeMessages(prev, [res.data!.message]));
    setStatus(res.data!.status as TicketStatusId);
    poller.current?.wake();
    if (staffView) router.refresh();
  };

  const toggleClosed = (closed: boolean) =>
    closing.run(
      () => setTicketClosed(ticketId, closed),
      () => {
        setStatus(closed ? "CLOSED" : staffView ? "OPEN" : status);
        if (!closed) poller.current?.wake();
        toast(closed ? "Ticket fechado." : "Ticket reaberto.");
        if (staffView) router.refresh();
      },
      toast,
    );

  return (
    <div className="flex flex-col rounded-[22px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card) overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[rgba(var(--ink-rgb),0.08)]">
        <StatusBadge status={status} staffView={staffView} />
        {status === "CLOSED" ? (
          staffView && (
            <Button
              variant="ghost"
              className="h-8 px-3 text-[13px]"
              loading={closing.pending}
              onClick={() => toggleClosed(false)}
            >
              Reabrir
            </Button>
          )
        ) : (
          <Button
            variant="ghost"
            className="h-8 px-3 text-[13px]"
            loading={closing.pending}
            onClick={() => {
              if (
                staffView ||
                window.confirm(
                  "Fechar esse ticket? Você pode reabrir respondendo.",
                )
              )
                toggleClosed(true);
            }}
          >
            {staffView ? "Fechar ticket" : "Resolvido, pode fechar"}
          </Button>
        )}
      </div>

      <div
        ref={list}
        className="flex flex-col gap-4 px-4 sm:px-6 py-5 max-h-[60vh] min-h-64 overflow-y-auto"
        aria-live="polite"
      >
        {messages.map((m, i) => {
          const mine = m.authorId === viewerId;
          const grouped =
            i > 0 &&
            messages[i - 1].authorId === m.authorId &&
            new Date(m.at).getTime() - new Date(messages[i - 1].at).getTime() <
              5 * 60_000;
          return (
            <div
              key={m.id}
              className={cn(
                "flex gap-2.5 max-w-[88%] sm:max-w-[75%]",
                mine ? "self-end flex-row-reverse" : "self-start",
                grouped && "-mt-2.5",
              )}
            >
              <div className="w-8 shrink-0">
                {!grouped && (
                  <Avatar
                    name={m.staff && !staffView ? "Trapiche" : m.author}
                    image={m.staff && !staffView ? null : m.image}
                    size={32}
                    className="border"
                  />
                )}
              </div>
              <div className={cn("min-w-0", mine && "text-right")}>
                {!grouped && (
                  <div className="mb-1 flex items-baseline gap-2 text-[12px] text-(--ink-4) flex-wrap justify-[inherit]">
                    <span className="font-semibold text-(--ink-2)">
                      {mine
                        ? "Você"
                        : m.staff
                          ? staffView
                            ? m.author
                            : "Suporte do Trapiche"
                          : m.author}
                    </span>
                    {m.staff && (
                      <span className="tabular-nums text-[12px] bg-(--ink-2) text-(--yellow) px-1.5 py-px rounded">
                        equipe
                      </span>
                    )}
                    <span className="tabular-nums text-[12px]">{m.time}</span>
                  </div>
                )}
                {m.body && (
                  <div
                    className={cn(
                      "inline-block text-left px-3.5 py-2.5 rounded-2xl text-[14px] leading-[1.5] whitespace-pre-wrap wrap-break-word",
                      mine
                        ? "bg-(--ink-2) text-(--cream) rounded-tr-md"
                        : "bg-(--cream) border border-[rgba(var(--ink-rgb),0.1)] text-(--ink-2) rounded-tl-md",
                    )}
                  >
                    {m.body}
                  </div>
                )}
                <MessageImages items={m.attachments} mine={mine} />
              </div>
            </div>
          );
        })}
      </div>

      <form
        className="border-t border-[rgba(var(--ink-rgb),0.08)] p-3 sm:p-4 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {status === "CLOSED" && !staffView && (
          <p className="m-0 text-[13px] text-(--ink-4)">
            Esse ticket está fechado. Se mandar uma mensagem, ele é reaberto.
          </p>
        )}
        <PendingList
          items={files.items}
          onRemove={files.remove}
          busy={files.busy}
        />
        {canWrite && (
          <button
            type="button"
            aria-expanded={writerOpen}
            disabled={writer.writing}
            onClick={() => setWriterOpen(!writerOpen)}
            className={cn(
              "inline-flex h-9 cursor-pointer items-center gap-2 self-start rounded-full px-3.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed",
              writerOpen
                ? "bg-(--sea-soft) text-(--ink)"
                : "bg-(--sea-deep) text-[#fff8d5] hover:bg-[#0f6476]",
            )}
          >
            <WandSparkles size={15} aria-hidden />
            {writerOpen ? "Fechar IA" : "Escrever com IA"}
          </button>
        )}
        {writerOpen && (
          <ReplyWriter writer={writer} hasDraft={draft.trim() !== ""} />
        )}
        <div className="flex flex-wrap items-end justify-between gap-2 sm:flex-nowrap">
          <AttachButton
            onPick={files.add}
            disabled={files.busy}
            count={files.items.length}
          />
          <textarea
            ref={input}
            value={draft}
            maxLength={MESSAGE_MAX}
            rows={staffView ? 4 : 2}
            readOnly={writer.writing}
            aria-busy={writer.writing}
            placeholder={
              writer.writing ? "A IA está escrevendo…" : "Escreva uma mensagem…"
            }
            aria-label="Mensagem"
            onChange={(e) => setDraft(e.target.value)}
            onPaste={(e) => {
              const pasted = Array.from(e.clipboardData.files);
              if (pasted.length) {
                e.preventDefault();
                files.add(pasted);
              }
            }}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send();
              }
            }}
            className="flex-1 scroll-mb-28 max-sm:order-first max-sm:basis-full min-h-11 max-h-72 resize-y rounded-xl border-[1.5px] border-[rgba(var(--ink-rgb),0.14)] bg-(--cream) px-3.5 py-2.5 text-[14px] text-(--ink-2) leading-normal outline-none focus:border-(--ink-3) focus:bg-(--cream-card) placeholder:text-(--ink-4)"
          />
          <Button
            type="submit"
            loading={sending}
            disabled={
              (!draft.trim() && !files.items.length) ||
              files.busy ||
              writer.writing
            }
            className="h-11"
          >
            Enviar
          </Button>
        </div>
        <span className="text-[12px] text-(--ink-5)">
          Enter envia, Shift+Enter quebra a linha, cole ou anexe até 3 imagens
        </span>
      </form>
    </div>
  );
}
