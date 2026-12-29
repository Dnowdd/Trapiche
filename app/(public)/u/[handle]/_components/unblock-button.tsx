"use client";

import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import { unblockUser } from "@/lib/actions/blocks";

export default function UnblockButton({
  id,
  handle,
  className,
}: {
  id: string;
  handle: string;
  className?: string;
}) {
  const { pending, run } = useAction();
  return (
    <Button
      type="button"
      variant="ghost"
      className={className}
      loading={pending}
      aria-label={`Desbloquear @${handle}`}
      onClick={() =>
        run(
          () => unblockUser(id),
          () => toast(`Você desbloqueou @${handle}.`),
          toast,
        )
      }
    >
      Desbloquear
    </Button>
  );
}
