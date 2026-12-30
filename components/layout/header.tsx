"use client";

import { signOut } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import {
  CodeXml,
  Flag,
  Import,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MessagesSquare,
  ShipWheel,
  Sparkles,
  Trophy,
  UserRound,
} from "lucide-react";
import BottomNav from "./bottom-nav";
import HeaderFrame from "./header-frame";
import { toast } from "@/components/shared/toast";
import FinishedStory from "@/components/reading/finished-story";
import AssistantLauncher from "@/components/assistant/assistant-launcher";
import Avatar from "@/components/shared/avatar";
import NotificationBell from "@/components/notifications/notification-bell";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const itemCls =
  "gap-2.5 cursor-pointer px-3 py-2 text-[14px] text-(--ink-2) rounded-[8px] focus:bg-[rgba(var(--ink-rgb),0.06)] focus:text-(--ink-2)";

const sepCls = "bg-[rgba(var(--ink-rgb),0.08)] -mx-1.5 my-1.5";
const labelCls = "px-3 pt-1 pb-1 tabular-nums text-[12px] text-(--ink-4)";

export interface HeaderUser {
  name: string;
  email: string;
  handle: string;
  image?: string | null;
  isAdmin?: boolean | null;
}

export default function Header({
  user,
  assistant = false,
}: {
  user: HeaderUser;
  assistant?: boolean;
}) {
  const router = useRouter();
  const profileHref = user.handle ? `/u/${user.handle}` : "/profile";

  const handleLogout = async () => {
    const failed = await signOut().then(
      (r) => r.error != null,
      () => true,
    );
    if (failed) {
      toast("Não deu para sair agora. Tente de novo.");
      return;
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- drops the logged-in pages kept by the client router
    window.location.assign("/auth");
  };

  return (
    <HeaderFrame
      after={
        <>
          <BottomNav handle={user.handle} assistant={assistant} />
          <FinishedStory handle={user.handle} />
          {assistant && (
            <AssistantLauncher
              firstName={user.name.split(" ")[0] || user.name}
            />
          )}
        </>
      }
    >
      <NotificationBell />
      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2.5 cursor-pointer outline-none group/trigger">
          <Avatar
            name={user.name}
            image={user.image}
            size={36}
            className="transition-opacity duration-150 group-data-[popup-open]/trigger:opacity-70"
          />
          <div className="hidden sm:flex flex-col items-start">
            <div className="text-[14px] font-semibold text-(--ink-2) leading-[1.2]">
              {user.name}
            </div>
            <div className="text-[12px] text-(--ink-3) tabular-nums">
              @{user.handle}
            </div>
          </div>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          sideOffset={10}
          className="min-w-60 p-1.5 rounded-[14px] bg-(--cream) border border-[rgba(var(--ink-rgb),0.10)] shadow-[0_16px_40px_-8px_rgba(var(--shadow-rgb),0.22),0_2px_8px_-2px_rgba(var(--shadow-rgb),0.10)]"
        >
          <div className="px-3 py-2.5 flex items-center gap-3">
            <Avatar name={user.name} image={user.image} size={40} />
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-(--ink-2) leading-[1.2] truncate">
                {user.name}
              </div>
              <div className="text-[12px] text-(--ink-4) truncate mt-0.5">
                {user.email}
              </div>
            </div>
          </div>

          <DropdownMenuSeparator className={sepCls} />
          <DropdownMenuGroup>
            <DropdownMenuItem
              className={itemCls}
              onClick={() => router.push(profileHref)}
            >
              <UserRound size={15} aria-hidden />
              Meu perfil
            </DropdownMenuItem>
            <DropdownMenuItem
              className={itemCls}
              onClick={() => router.push("/desafios")}
            >
              <Trophy size={15} aria-hidden />
              Desafios
            </DropdownMenuItem>
            {assistant && (
              <DropdownMenuItem
                className={itemCls}
                onClick={() => router.push("/assistente")}
              >
                <ShipWheel size={15} aria-hidden />
                <span className="flex-1">Prático</span>
                <span className="rounded-full bg-(--yellow) px-1.5 py-px tabular-nums text-[12px] font-semibold text-(--on-accent)">
                  IA
                </span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              className={itemCls}
              onClick={() => router.push("/importar")}
            >
              <Import size={15} aria-hidden />
              Importar livros
            </DropdownMenuItem>
          </DropdownMenuGroup>

          <DropdownMenuSeparator className={sepCls} />
          <DropdownMenuGroup>
            <DropdownMenuLabel className={labelCls}>
              Ajuda e ferramentas
            </DropdownMenuLabel>
            <DropdownMenuItem
              className={itemCls}
              onClick={() => router.push("/suporte")}
            >
              <LifeBuoy size={15} aria-hidden />
              Suporte
            </DropdownMenuItem>
            <DropdownMenuItem
              className={itemCls}
              onClick={() => router.push("/desenvolvedores")}
            >
              <CodeXml size={15} aria-hidden />
              Desenvolvedores
            </DropdownMenuItem>
          </DropdownMenuGroup>

          {user.isAdmin && (
            <>
              <DropdownMenuSeparator className={sepCls} />
              <DropdownMenuGroup>
                <DropdownMenuLabel className={labelCls}>
                  Administração
                </DropdownMenuLabel>
                <DropdownMenuItem
                  className={itemCls}
                  onClick={() => router.push("/admin")}
                >
                  <LayoutDashboard size={15} aria-hidden />
                  Painel
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={itemCls}
                  onClick={() => router.push("/admin/curadoria")}
                >
                  <Sparkles size={15} aria-hidden />
                  Curadoria da home
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={itemCls}
                  onClick={() => router.push("/admin/denuncias")}
                >
                  <Flag size={15} aria-hidden />
                  Denúncias
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={itemCls}
                  onClick={() => router.push("/admin/suporte")}
                >
                  <MessagesSquare size={15} aria-hidden />
                  Tickets de suporte
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          )}

          <DropdownMenuSeparator className={sepCls} />
          <DropdownMenuItem
            variant="destructive"
            className="gap-2.5 cursor-pointer px-3 py-2 text-[14px] rounded-[8px]"
            onClick={handleLogout}
          >
            <LogOut size={15} aria-hidden />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </HeaderFrame>
  );
}
