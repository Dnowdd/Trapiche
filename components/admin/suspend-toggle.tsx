"use client";

import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useConfirm } from "@/components/shared/use-confirm";
import { useAction } from "@/components/reading/use-action";
import { setSuspended } from "@/lib/actions/admin";

interface Account {
  userId: string;
  handle: string;
  suspended: boolean;
}

export function useSuspension({ userId, handle, suspended }: Account) {
  const { pending, run } = useAction();
  const { confirm, confirmDialog } = useConfirm();

  const toggle = async () => {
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
  };

  return { pending, toggle, confirmDialog };
}

export default function SuspendToggle({
  className,
  ...account
}: Account & { className?: string }) {
  const { pending, toggle, confirmDialog } = useSuspension(account);
  return (
    <>
      <Button
        variant={account.suspended ? "ghost" : "danger"}
        className={className}
        loading={pending}
        onClick={toggle}
      >
        {account.suspended ? "Reativar conta" : "Suspender conta"}
      </Button>
      {confirmDialog}
    </>
  );
}
