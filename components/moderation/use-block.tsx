"use client";

import { usePathname, useRouter } from "next/navigation";
import { toast } from "@/components/shared/toast";
import { useConfirm } from "@/components/shared/use-confirm";
import { useAction } from "@/components/reading/use-action";
import { blockUser } from "@/lib/actions/blocks";
import { loginHref } from "@/lib/links";

export interface Person {
  id: string;
  handle: string;
}

export function useBlock(loggedIn: boolean, onBlocked?: () => void) {
  const router = useRouter();
  const pathname = usePathname();
  const { pending, run } = useAction();
  const { confirm, confirmDialog } = useConfirm();

  const block = async ({ id, handle }: Person) => {
    if (!loggedIn) return router.push(loginHref(pathname));
    const sure = await confirm({
      title: `Bloquear @${handle}?`,
      description:
        "Vocês deixam de ver o perfil, as resenhas, os comentários, as citações e as listas um do outro, e saem das listas compartilhadas um do outro. A pessoa não é avisada. Dá para desfazer em Editar perfil → Privacidade.",
      confirmLabel: "Bloquear",
    });
    if (!sure) return;
    run(
      () => blockUser(id),
      () => {
        toast(`Você bloqueou @${handle}.`);
        onBlocked?.();
      },
      toast,
    );
  };

  return { block, blocking: pending, blockDialog: confirmDialog };
}
