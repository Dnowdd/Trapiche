"use client";

import { Eye, EyeOff } from "lucide-react";
import { useAction } from "@/components/reading/use-action";
import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useConfirm } from "@/components/shared/use-confirm";
import { setBookHidden } from "@/lib/actions/reports";

export default function HideBookToggle({
  bookId,
  title,
  hidden,
  className = "h-9",
}: {
  bookId: string;
  title: string;
  hidden: boolean;
  className?: string;
}) {
  const { pending, run } = useAction();
  const { confirm, confirmDialog } = useConfirm();
  const Icon = hidden ? Eye : EyeOff;
  return (
    <>
      <Button
        variant="ghost"
        className={className}
        loading={pending}
        aria-label={`${hidden ? "Mostrar" : "Ocultar"} livro “${title}”`}
        onClick={async () => {
          const sure = await confirm(
            hidden
              ? {
                  title: `Mostrar “${title}” de novo?`,
                  description:
                    "O livro volta para a busca, as listas e as estantes.",
                  confirmLabel: "Mostrar livro",
                  tone: "default",
                }
              : {
                  title: `Ocultar “${title}”?`,
                  description:
                    "Ninguém mais consegue abrir ou encontrar o livro. Quem já tem na estante passa a ver “Livro indisponível”. As denúncias abertas dele são encerradas.",
                  confirmLabel: "Ocultar livro",
                },
          );
          if (!sure) return;
          run(
            () => setBookHidden(bookId, !hidden),
            () => toast(hidden ? "Livro visível de novo." : "Livro ocultado."),
            toast,
          );
        }}
      >
        <Icon size={15} aria-hidden />
        {hidden ? "Mostrar livro" : "Ocultar livro"}
      </Button>
      {confirmDialog}
    </>
  );
}
