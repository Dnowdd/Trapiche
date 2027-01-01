"use client";

import { useEffect, useState } from "react";
import StoryDialog from "./story-dialog";

interface FinishedBook {
  bookId: string;
  title: string;
}

const EVENT = "trapiche-story";

export function offerStory(book: FinishedBook) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: book }));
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
      title="Conte que você terminou"
      description="A imagem já vem no tamanho dos stories, com a sua nota e o seu @."
      src={`/api/me/books/${encodeURIComponent(book.bookId)}/story`}
      fileName={`trapiche-${handle}-${book.bookId}.png`}
      alt={`Imagem para compartilhar: terminei de ler ${book.title}`}
      shareTitle={book.title}
      onClose={() => setBook(null)}
    />
  ) : null;
}
