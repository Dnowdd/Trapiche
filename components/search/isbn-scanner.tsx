"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { CameraOff, ScanBarcode } from "lucide-react";
import Modal from "@/components/shared/modal";
import { Button, FormField, TextInput } from "@/components/shared/form";
import { parseIsbn } from "@/lib/isbn";
import { cn } from "@/lib/utils";

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

const detectorCtor = () =>
  (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

function useScannerSupport() {
  return useSyncExternalStore(
    () => () => {},
    () => Boolean(navigator.mediaDevices?.getUserMedia),
    () => false,
  );
}

type Decode = (video: HTMLVideoElement) => Promise<string[]>;

async function zxingDecoder(): Promise<Decode> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
    await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
  const hints = new Map<number, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  const reader = new BrowserMultiFormatReader(hints);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    if (!ctx || !video.videoWidth) return [];
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);
    try {
      return [reader.decodeFromCanvas(canvas).getText()];
    } catch {
      return [];
    }
  };
}

async function makeDecoder(): Promise<Decode> {
  const Ctor = detectorCtor();
  if (!Ctor) return zxingDecoder();
  const detector = new Ctor({ formats: ["ean_13"] });
  return async (video) =>
    (await detector.detect(video).catch(() => [])).map((c) => c.rawValue);
}

const isIsbn = (v: string) => /^97[89]\d{10}$/.test(v);

const CAMERA_OFF = {
  denied:
    "Sem acesso à câmera. Libere a permissão no navegador e tente de novo, ou digite o ISBN.",
  error: "Não deu pra abrir a câmera neste aparelho. Digite o ISBN do livro.",
};

function IsbnForm({
  searching,
  onSubmit,
}: {
  searching: boolean;
  onSubmit: (isbn: string) => void;
}) {
  const errorId = useId();
  const form = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);

  const focusField = () => form.current?.querySelector("input")?.focus();

  useEffect(focusField, []);

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const isbn = parseIsbn(text);
        setInvalid(!isbn);
        if (isbn) onSubmit(isbn);
        else focusField();
      }}
    >
      <FormField
        label="ISBN"
        hint="O número de 10 ou 13 dígitos perto do código de barras."
        className="mb-0"
      >
        <TextInput
          value={text}
          inputMode="numeric"
          autoComplete="off"
          placeholder="978…"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          className={cn(invalid && "border-(--danger) focus:border-(--danger)")}
          onChange={(e) => {
            setText(e.target.value);
            setInvalid(false);
          }}
        />
      </FormField>
      {invalid && (
        <p
          id={errorId}
          role="alert"
          className="m-0 mt-1.5 text-[12px] text-(--danger) leading-normal"
        >
          Esse ISBN não confere. Veja se faltou ou sobrou algum número.
        </p>
      )}
      <Button type="submit" loading={searching} className="mt-4 w-full">
        Procurar livro
      </Button>
    </form>
  );
}

function Scanner({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const lookup = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<
    "starting" | "scanning" | "found" | "denied" | "error"
  >("starting");
  const [found, setFound] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => () => lookup.current?.abort(), []);

  const resolve = useCallback(
    async (isbn: string) => {
      const controller = new AbortController();
      lookup.current = controller;
      setFound(isbn);
      const id = await fetch(`/api/books/isbn/${isbn}`, {
        signal: controller.signal,
      })
        .then((res) => res.json() as Promise<{ id?: string | null }>)
        .then((data) => data.id)
        .catch(() => null);
      if (controller.signal.aborted) return;
      onClose();
      router.push(id ? `/book/${id}` : `/search?q=${isbn}`);
    },
    [onClose, router],
  );

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;

    const start = async () => {
      const [decode, media] = await Promise.all([
        makeDecoder(),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        }),
      ]);
      if (stopped) return media.getTracks().forEach((t) => t.stop());
      stream = media;
      const el = video.current;
      if (!el) return;
      el.srcObject = media;
      await el.play().catch(() => null);
      setStatus("scanning");
      const tick = async () => {
        if (stopped) return;
        const code = (await decode(el)).find(isIsbn);
        if (code && !stopped) {
          stopped = true;
          setStatus("found");
          navigator.vibrate?.(60);
          void resolve(code);
          return;
        }
        frame = window.setTimeout(tick, 200);
      };
      void tick();
    };

    start().catch((err: unknown) => {
      if (stopped) return;
      setStatus(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "denied"
          : "error",
      );
    });

    return () => {
      stopped = true;
      window.clearTimeout(frame);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [resolve, attempt]);

  if (status === "denied" || status === "error")
    return (
      <div>
        <div className="mb-5 rounded-[14px] border border-[rgba(var(--ink-rgb),0.12)] bg-(--cream-card) px-4 py-3.5 flex items-start gap-3 text-[13px] text-(--ink-3) leading-normal">
          <CameraOff size={17} aria-hidden className="shrink-0 mt-0.5" />
          <div>
            <span role="alert">{CAMERA_OFF[status]}</span>{" "}
            <button
              type="button"
              className="font-semibold text-(--ink-2) border-b border-(--ink-4) cursor-pointer hover:text-(--ink)"
              onClick={() => {
                setStatus("starting");
                setAttempt((n) => n + 1);
              }}
            >
              Tentar a câmera de novo
            </button>
          </div>
        </div>
        <IsbnForm searching={found !== null} onSubmit={resolve} />
      </div>
    );

  return (
    <div>
      <div className="relative aspect-4/3 rounded-[14px] overflow-hidden bg-(--ink)">
        <video
          ref={video}
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className={cn(
              "relative w-[78%] h-[34%] rounded-[12px] border-2 transition-colors",
              status === "found" ? "border-(--yellow)" : "border-white/80",
            )}
          >
            {status === "scanning" && (
              <span className="absolute left-2 right-2 top-1/2 h-0.5 bg-(--yellow) shadow-[0_0_12px_var(--yellow)] animate-pulse" />
            )}
          </div>
        </div>
        {status !== "scanning" && (
          <div
            role="status"
            className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent px-4 pt-10 pb-4 text-center text-[13px] text-white"
          >
            {status === "starting" && "Abrindo a câmera…"}
            {status === "found" && `ISBN ${found} · procurando o livro…`}
          </div>
        )}
      </div>
      {status === "scanning" && (
        <p className="m-0 mt-3 text-[12.5px] text-(--ink-4) text-center">
          Aponte para o código de barras da contracapa (o que começa com 978 ou
          979).
        </p>
      )}
    </div>
  );
}

export default function IsbnScanner({ className }: { className?: string }) {
  const supported = useScannerSupport();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!supported) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Escanear código de barras"
        title="Escanear código de barras"
        onClick={() => setOpen(true)}
        className={cn(
          "shrink-0 text-(--ink-3) hover:text-(--ink) cursor-pointer",
          className,
        )}
      >
        <ScanBarcode size={16} strokeWidth={2} />
      </button>
      {open && (
        <Modal
          open
          onOpenChange={setOpen}
          eyebrow="Busca por ISBN"
          title="Escanear livro"
        >
          <Scanner onClose={close} />
        </Modal>
      )}
    </>
  );
}
