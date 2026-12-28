"use client";

import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useConfirm } from "@/components/shared/use-confirm";
import { useAction } from "@/components/reading/use-action";
import { setSuspended } from "@/lib/actions/admin";

export default function SuspendToggle({
  userId,
  handle,
  suspended,
  className = "h-8 px-3 text-[13px]",
}: {
  userId: string;
  handle: string;
  suspended: boolean;
  className?: string;
}) {
  const { pending, run } = useAction();
  const { confirm, confirmDialog } = useConfirm();
  return (
    <>
      <Button
        variant={suspended ? "ghost" : "danger"}
        className={className}
        loading={pending}
        onClick={async () => {
          const sure = await confirm(
            suspended
              ? {
                  title: `Reativar @${handle}?`,
                  description:
                    "A pessoa volta a entrar, e o que saiu do ar com a suspensão reaparece.",
                  confirmLabel: "Reativar conta",
                  tone: "default",
                }
              : {
                  title: `Suspender @${handle}?`,
                  description:
                    "A pessoa sai de todos os aparelhos e recebe um e-mail. O perfil, as resenhas, os comentários, as citações e as listas somem do site até você reativar.",
                  confirmLabel: "Suspender conta",
                },
          );
          if (!sure) return;
          run(
            () => setSuspended(userId, !suspended),
            () => toast(suspended ? "Conta reativada." : "Conta suspensa."),
            toast,
          );
        }}
      >
        {suspended ? "Reativar" : "Suspender"}
      </Button>
      {confirmDialog}
    </>
  );
}
