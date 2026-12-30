"use client";

import { useRouter } from "next/navigation";
import {
  Ban,
  Ellipsis,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  UserRound,
} from "lucide-react";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { useConfirm } from "@/components/shared/use-confirm";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setAdmin } from "@/lib/actions/admin";
import { useSuspension } from "./suspend-toggle";

const item =
  "gap-2.5 cursor-pointer px-3 py-2 text-[14px] text-(--ink-2) rounded-[8px] focus:bg-[rgba(var(--ink-rgb),0.06)] focus:text-(--ink-2)";
const risky =
  "gap-2.5 cursor-pointer px-3 py-2 text-[14px] rounded-[8px] data-[variant=destructive]:text-(--danger) data-[variant=destructive]:*:[svg]:text-(--danger)";

export default function UserMenu({
  userId,
  handle,
  isAdmin,
  suspended,
  self,
}: {
  userId: string;
  handle: string;
  isAdmin: boolean;
  suspended: boolean;
  self: boolean;
}) {
  const router = useRouter();
  const role = useAction();
  const { confirm, confirmDialog } = useConfirm();
  const suspension = useSuspension({ userId, handle, suspended });
  const pending = role.pending || suspension.pending;

  const toggleAdmin = async () => {
    const sure = await confirm(
      isAdmin
        ? {
            title: self
              ? "Remover seu próprio acesso?"
              : `Remover o acesso de @${handle}?`,
            description: self
              ? "Você perde o acesso a este painel na hora."
              : "A pessoa deixa de ver o painel, mas a conta continua.",
            confirmLabel: "Remover admin",
          }
        : {
            title: `Tornar @${handle} admin?`,
            description:
              "A pessoa passa a ver e responder tickets, analisar denúncias e gerenciar livros e usuários.",
            confirmLabel: "Tornar admin",
            tone: "default",
          },
    );
    if (!sure) return;
    role.run(
      () => setAdmin(userId, !isAdmin),
      () => toast(isAdmin ? "Acesso de admin removido." : "Agora é admin."),
      toast,
    );
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={pending}
          aria-label={`Ações para @${handle}`}
          className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-(--ink-3) transition-colors hover:bg-(--yellow-soft) hover:text-(--ink) disabled:cursor-wait disabled:opacity-50 data-[popup-open]:bg-(--yellow-soft)"
        >
          <Ellipsis size={19} aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="min-w-50 rounded-[14px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream) p-1.5"
        >
          <DropdownMenuItem
            className={item}
            onClick={() => router.push(`/u/${handle}`)}
          >
            <UserRound size={15} aria-hidden />
            Ver perfil
          </DropdownMenuItem>
          {!suspended && (
            <DropdownMenuItem
              variant={isAdmin ? "destructive" : "default"}
              className={isAdmin ? risky : item}
              onClick={toggleAdmin}
            >
              {isAdmin ? (
                <ShieldOff size={15} aria-hidden />
              ) : (
                <ShieldCheck size={15} aria-hidden />
              )}
              {isAdmin ? "Remover admin" : "Tornar admin"}
            </DropdownMenuItem>
          )}
          {!isAdmin && (
            <DropdownMenuItem
              variant={suspended ? "default" : "destructive"}
              className={suspended ? item : risky}
              onClick={suspension.toggle}
            >
              {suspended ? (
                <RotateCcw size={15} aria-hidden />
              ) : (
                <Ban size={15} aria-hidden />
              )}
              {suspended ? "Reativar conta" : "Suspender conta"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {confirmDialog}
      {suspension.confirmDialog}
    </>
  );
}
