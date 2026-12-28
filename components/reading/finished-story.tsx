"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Download, Share2 } from "lucide-react";
import Modal from "@/components/shared/modal";
import { Button, FormActions } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { canShareImages, downloadImage, shareImage } from "./share";

const Arrival = dynamic(() => import("./arrival"), { ssr: false });

interface FinishedBook {
  bookId: string;
  title: string;
}

const EVENT = "trapiche-story";

export function offerStory(book: FinishedBook) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: book }));
}

function StoryDialog({
  book,
  handle,
  onClose,
}: {
  book: FinishedBook;
  handle: string;
  onClose: () => void;
}) {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [landed, setLanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const fileName = `trapiche-${handle}-${book.bookId}.png`;
  const native = canShareImages();

  useEffect(() => {
    const controller = new AbortController();
    let url = "";
    fetch(`/api/me/books/${encodeURIComponent(book.bookId)}/story`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setImage({ blob, url });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [book.bookId, attempt]);

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Conte que você terminou"
      description="A imagem já vem no tamanho dos stories, com a sua nota e o seu @."
      width={420}
    >
      <div className="mx-auto w-52 sm:w-60 aspect-9/16 rounded-[22px] overflow-hidden bg-[#2b2710] flex items-center justify-center">
        {image && landed ? (
          // eslint-disable-next-line @next/next/no-img-element -- The preview is a local blob, which next/image cannot load.
          <img
            src={image.url}
            alt={`Imagem para compartilhar: terminei de ler ${book.title}`}
            className="w-full h-full object-cover animate-[rise_0.45s_ease-out]"
          />
        ) : failed && landed ? (
          <div className="px-5 text-center text-[14px] text-[#fff8d5]">
            <p className="m-0">Não deu pra gerar a imagem agora.</p>
            <button
              type="button"
              className="mt-3 font-semibold text-[#ffe767] underline underline-offset-2 cursor-pointer"
              onClick={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            >
              Tentar de novo
            </button>
          </div>
        ) : (
          <div role="status" aria-label="Gerando imagem" className="size-full">
            <Arrival onLanded={() => setLanded(true)} />
          </div>
        )}
      </div>
      <FormActions>
        <Button
          type="button"
          variant={native ? "ghost" : "primary"}
          disabled={!image}
          onClick={() => image && downloadImage(image.blob, fileName)}
        >
          <Download size={15} aria-hidden />
          Baixar imagem
        </Button>
        {native && (
          <Button
            type="button"
            disabled={!image}
            onClick={() =>
              image &&
              shareImage(image.blob, fileName, book.title).catch(() =>
                toast("Não deu pra compartilhar. Baixe a imagem e poste."),
              )
            }
          >
            <Share2 size={15} aria-hidden />
            Compartilhar
          </Button>
        )}
      </FormActions>
    </Modal>
  );
}

export default function FinishedStory({ handle }: { handle: string }) {
  const [book, setBook] = useState<FinishedBook | null>(null);

  useEffect(() => {
    const show = (e: Event) => setBook((e as CustomEvent<FinishedBook>).detail);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);

  return book ? (
    <StoryDialog
      key={book.bookId}
      book={book}
      handle={handle}
      onClose={() => setBook(null)}
    />
  ) : null;
}
