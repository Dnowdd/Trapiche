"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

const StoryDialog = dynamic(() => import("@/components/reading/story-dialog"), {
  ssr: false,
});

export default function TrophyStory({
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
      <button
        type="button"
        aria-label={`Criar imagem do troféu ${title}`}
        className={className}
        onClick={() => setOpen(true)}
      >
        Criar imagem
      </button>
      {open && (
        <StoryDialog
          title="Mostre o seu troféu"
          description="A imagem já vem no tamanho dos stories, com o seu @."
          src={`/api/me/challenges/${encodeURIComponent(id)}/story`}
          fileName={`trapiche-trofeu-${id}.png`}
          alt={`Imagem para compartilhar: troféu ${title}`}
          shareTitle={`Meu troféu: ${title}`}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
