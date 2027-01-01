"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

const StoryDialog = dynamic(() => import("@/components/reading/story-dialog"), {
  ssr: false,
});

export default function QuoteStory({
  id,
  title,
  className,
}: {
  id: string;
  title: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        Criar imagem
      </button>
      {open && (
        <StoryDialog
          title="Poste esta citação"
          description="A imagem já vem no tamanho dos stories, com o livro e o autor."
          src={`/api/quotes/${encodeURIComponent(id)}/story`}
          fileName={`trapiche-citacao-${id}.png`}
          alt={`Imagem para compartilhar: citação de ${title}`}
          shareTitle={`Citação de ${title}`}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
