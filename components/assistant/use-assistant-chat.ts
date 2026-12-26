"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAssistantDataSharing,
  loadAssistantThread,
  setAssistantDataSharing,
} from "@/lib/actions/assistant";
import { settle } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { ANSWER_WINDOW_MS } from "@/lib/assistant/config";
import type {
  ActionCard,
  BookCard,
  ChatMessage,
  StreamEvent,
} from "@/lib/assistant/types";

export interface UiMessage extends ChatMessage {
  streaming?: boolean;
  status?: string | null;
  error?: string | null;
  stopped?: boolean;
  truncated?: boolean;
  retry?: string;
  waiting?: boolean;
  rejected?: boolean;
}

interface Options {
  threadId?: string | null;
  messages?: ChatMessage[];
  bookId?: string | null;
  shareData?: boolean;
  onThread?: (thread: { id: string; title: string }) => void;
}

const SHARING_EVENT = "pratico:sharing";
const POLL_MS = [4000, 8000, 16_000, 32_000, 64_000];

const tempId = () => `tmp-${Math.random().toString(36).slice(2)}`;

function unanswered(messages: ChatMessage[]) {
  const last = messages.at(-1);
  return last?.role === "user" ? last : null;
}

function placeholder(question: ChatMessage, waiting: boolean): UiMessage {
  return {
    id: tempId(),
    role: "assistant",
    content: "",
    blocks: [],
    createdAt: question.createdAt,
    ...(waiting
      ? { waiting: true, streaming: true, status: "Respondendo…" }
      : {
          error: "Essa pergunta ficou sem resposta.",
          retry: question.content,
        }),
  };
}

export function useAssistantChat(options: Options = {}) {
  const [threadId, setThreadId] = useState<string | null>(
    options.threadId ?? null,
  );
  const [messages, setMessages] = useState<UiMessage[]>(options.messages ?? []);
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unopened, setUnopened] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [shareData, setShareDataState] = useState(options.shareData ?? false);
  const [savingShare, setSavingShare] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const pendingShare = useRef<Promise<unknown> | null>(null);
  const confirmed = useRef<boolean | null>(options.shareData ?? null);
  const current = useRef(options.threadId ?? null);
  const opening = useRef(0);
  const busy = useRef(false);
  const latest = useRef(messages);
  const poll = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onThread = useRef(options.onThread);
  const bookId = useRef(options.bookId ?? null);

  useEffect(() => {
    onThread.current = options.onThread;
    bookId.current = options.bookId ?? null;
    latest.current = messages;
  });

  useEffect(
    () => () => {
      controller.current?.abort();
      clearTimeout(poll.current);
    },
    [],
  );

  useEffect(() => {
    const onSharing = (e: Event) => {
      confirmed.current = (e as CustomEvent<boolean>).detail;
      setShareDataState(confirmed.current);
    };
    window.addEventListener(SHARING_EVENT, onSharing);
    return () => window.removeEventListener(SHARING_EVENT, onSharing);
  }, []);

  const goTo = useCallback((id: string | null) => {
    current.current = id;
    setThreadId(id);
  }, []);

  const patch = useCallback(
    (id: string, fn: (m: UiMessage) => UiMessage) =>
      setMessages((prev) => prev.map((m) => (m.id === id ? fn(m) : m))),
    [],
  );

  const showThread = useCallback(
    function show(
      thread: { id: string; messages: ChatMessage[] },
      attempt = 0,
    ) {
      clearTimeout(poll.current);
      const question = unanswered(thread.messages);
      goTo(thread.id);
      if (!question) {
        setMessages(thread.messages);
        return;
      }
      const age = Date.now() - new Date(question.createdAt).getTime();
      const waiting = age < ANSWER_WINDOW_MS && attempt < POLL_MS.length;
      setMessages([...thread.messages, placeholder(question, waiting)]);
      if (!waiting) return;
      const token = opening.current;
      const again = async () => {
        const result = await settle(() => loadAssistantThread(thread.id));
        if (token !== opening.current || controller.current) return;
        show(result.ok ? result.data! : thread, attempt + 1);
      };
      poll.current = setTimeout(again, POLL_MS[attempt]);
    },
    [goTo],
  );

  const send = useCallback(
    async (raw: string, again = false): Promise<string | null> => {
      const text = raw.trim();
      if (!text) return null;
      if (controller.current || busy.current) return text;
      clearTimeout(poll.current);
      opening.current++;
      setUnopened(null);
      const now = new Date().toISOString();
      const questionId = tempId();
      let assistantId = tempId();
      setMessages((prev) => [
        ...prev.filter((m) => !m.waiting && !m.rejected),
        {
          id: questionId,
          role: "user",
          content: text,
          blocks: [],
          createdAt: now,
        },
        {
          id: assistantId,
          role: "assistant",
          content: "",
          blocks: [],
          createdAt: now,
          streaming: true,
          status: null,
        },
      ]);
      const abort = new AbortController();
      controller.current = abort;
      setStreaming(true);

      let settled = false;
      const interrupted = (message: string) =>
        patch(assistantId, (m) => ({
          ...m,
          streaming: false,
          status: null,
          error: message,
          retry: text,
        }));
      const handle = (event: StreamEvent) => {
        if (abort.signal.aborted) return;
        switch (event.type) {
          case "thread": {
            const previous = assistantId;
            assistantId = event.messageId;
            patch(previous, (m) => ({ ...m, id: event.messageId }));
            goTo(event.threadId);
            onThread.current?.({ id: event.threadId, title: event.title });
            break;
          }
          case "status":
            patch(assistantId, (m) => ({ ...m, status: event.label }));
            break;
          case "delta":
            patch(assistantId, (m) => ({
              ...m,
              status: null,
              content: m.content + event.text,
            }));
            break;
          case "block":
            patch(assistantId, (m) => ({
              ...m,
              blocks: [...m.blocks, event.block],
            }));
            break;
          case "done":
            settled = true;
            setRemaining(event.remaining);
            patch(assistantId, (m) => ({
              ...m,
              streaming: false,
              status: null,
              truncated: event.truncated,
            }));
            break;
          case "error":
            settled = true;
            interrupted(event.message);
            break;
        }
      };

      try {
        await pendingShare.current;
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            threadId: current.current,
            bookId: bookId.current,
            retry: again,
            shareData: confirmed.current ?? false,
          }),
          signal: abort.signal,
        });
        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          const message = data?.error ?? "Não consegui responder agora.";
          if (res.status >= 500 || res.status === 404) {
            if (res.status === 404) goTo(null);
            interrupted(message);
            return null;
          }
          setMessages((prev) =>
            prev
              .filter((m) => m.id !== questionId)
              .map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      streaming: false,
                      status: null,
                      error: message,
                      rejected: true,
                    }
                  : m,
              ),
          );
          return text;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (line) handle(JSON.parse(line) as StreamEvent);
          }
        }
        if (!settled) throw new Error("stream ended early");
      } catch {
        if (abort.signal.aborted)
          patch(assistantId, (m) => ({
            ...m,
            streaming: false,
            status: null,
            stopped: true,
          }));
        else if (!settled)
          interrupted("A conexão caiu no meio do caminho. Tente de novo.");
      } finally {
        if (controller.current === abort) {
          controller.current = null;
          setStreaming(false);
        }
      }
      return null;
    },
    [goTo, patch],
  );

  const stop = useCallback(() => controller.current?.abort(), []);

  const retry = useCallback(
    (messageId: string) => {
      const index = messages.findIndex((m) => m.id === messageId);
      const text = messages[index]?.retry;
      if (!text || controller.current) return;
      setMessages((prev) => prev.slice(0, Math.max(0, index - 1)));
      void send(text, true);
    },
    [messages, send],
  );

  const clear = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    clearTimeout(poll.current);
    opening.current++;
    busy.current = false;
    setStreaming(false);
    setLoading(false);
    setUnopened(null);
  }, []);

  const reset = useCallback(() => {
    clear();
    goTo(null);
    setMessages([]);
  }, [clear, goTo]);

  const open = useCallback(
    async (id: string): Promise<"ok" | "missing" | "error"> => {
      clear();
      const token = opening.current;
      busy.current = true;
      setLoading(true);
      const result = await settle(() => loadAssistantThread(id));
      if (token !== opening.current) return "ok";
      busy.current = false;
      setLoading(false);
      if (result.ok) {
        showThread(result.data!);
        return "ok";
      }
      goTo(null);
      setMessages([]);
      if (result.code === "not_found") return "missing";
      setUnopened(id);
      return "error";
    },
    [clear, goTo, showThread],
  );

  const sync = useCallback(
    (thread: { id: string; messages: ChatMessage[] }) => {
      if (controller.current || busy.current || current.current !== thread.id)
        return;
      const local = latest.current.filter((m) => !m.waiting);
      if (
        thread.messages.length > local.length ||
        (unanswered(thread.messages) && unanswered(local))
      )
        showThread(thread);
    },
    [showThread],
  );

  const updateAction = useCallback(
    (messageId: string, action: ActionCard) =>
      patch(messageId, (m) => ({
        ...m,
        blocks: m.blocks.map((b) =>
          b.type === "action" && b.action.id === action.id
            ? { ...b, action }
            : b,
        ),
      })),
    [patch],
  );

  const updateBook = useCallback(
    (bookId: string, change: Partial<BookCard>) =>
      setMessages((prev) =>
        prev.map((m) => ({
          ...m,
          blocks: m.blocks.map((b) =>
            b.type === "books"
              ? {
                  ...b,
                  books: b.books.map((x) =>
                    x.id === bookId ? { ...x, ...change } : x,
                  ),
                }
              : b,
          ),
        })),
      ),
    [],
  );

  const loadShareData = useCallback(async () => {
    if (confirmed.current !== null || pendingShare.current) return;
    setSavingShare(true);
    const reading = settle(() => getAssistantDataSharing());
    pendingShare.current = reading;
    const result = await reading;
    if (pendingShare.current !== reading) return;
    pendingShare.current = null;
    setSavingShare(false);
    if (!result.ok) return;
    confirmed.current = result.data!.enabled;
    setShareDataState(result.data!.enabled);
  }, []);

  const setShareData = useCallback(async (enabled: boolean) => {
    setShareDataState(enabled);
    setSavingShare(true);
    const saving = settle(() => setAssistantDataSharing(enabled));
    pendingShare.current = saving;
    const result = await saving;
    if (pendingShare.current === saving) pendingShare.current = null;
    setSavingShare(false);
    if (!result.ok) {
      setShareDataState(confirmed.current ?? false);
      toast(result.error);
      return;
    }
    confirmed.current = enabled;
    window.dispatchEvent(new CustomEvent(SHARING_EVENT, { detail: enabled }));
    toast(
      enabled
        ? "O Prático agora usa os dados da sua conta."
        : "O Prático não usa mais os dados da sua conta.",
    );
  }, []);

  return {
    threadId,
    messages,
    shareData,
    loadShareData,
    savingShare,
    setShareData,
    streaming,
    loading,
    unopened,
    remaining,
    send,
    stop,
    retry,
    reset,
    open,
    sync,
    updateAction,
    updateBook,
  };
}

export type AssistantChat = ReturnType<typeof useAssistantChat>;
