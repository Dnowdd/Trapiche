"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  House,
  LibraryBig,
  Plus,
  ShipWheel,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { openPratico } from "@/components/assistant/assistant-launcher";
import LogSessionModal, {
  type ReadingOption,
} from "@/components/reading/log-session-modal";
import { useAction } from "@/components/reading/use-action";
import { toast } from "@/components/shared/toast";
import { loadReadingOptions } from "@/lib/actions/sessions";
import { ASSISTANT_NAME } from "@/lib/assistant/config";
import { cn } from "@/lib/utils";

const itemCls =
  "flex-1 min-w-0 h-15 flex flex-col items-center justify-center gap-1 text-[10.5px] font-medium cursor-pointer";

function Item({
  icon: Icon,
  label,
  active = false,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
}) {
  return (
    <>
      <span
        className={cn(
          "h-6.5 w-12 rounded-full flex items-center justify-center",
          active && "bg-[rgba(var(--ink-rgb),0.12)]",
        )}
      >
        <Icon size={19} strokeWidth={active ? 2.3 : 1.9} aria-hidden />
      </span>
      {label}
    </>
  );
}

function Nav({ handle, assistant }: { handle: string; assistant: boolean }) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const router = useRouter();
  const { pending, run } = useAction();
  const [logging, setLogging] = useState<{
    books: ReadingOption[];
    today: string;
  } | null>(null);

  if (pathname.startsWith("/assistente")) return null;

  const profile = `/u/${handle}`;
  const onShelf = pathname === profile && tab === "estante";
  const links = [
    { href: "/", label: "Início", icon: House, active: pathname === "/" },
    {
      href: `${profile}?tab=estante`,
      label: "Estante",
      icon: LibraryBig,
      active: onShelf,
    },
  ];
  const link = ({ href, label, icon, active }: (typeof links)[number]) => (
    <Link
      key={href}
      prefetch={false}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(itemCls, active ? "text-(--ink)" : "text-(--ink-3)")}
    >
      <Item icon={icon} label={label} active={active} />
    </Link>
  );

  const startLogging = () =>
    run(
      loadReadingOptions,
      (data) => {
        if (!data) return;
        const here = /^\/book\/([^/]+)/.exec(pathname)?.[1];
        setLogging({
          ...data,
          books: [...data.books].sort(
            (a, b) => Number(b.id === here) - Number(a.id === here),
          ),
        });
      },
      toast,
    );

  return (
    <>
      <nav
        aria-label="Navegação rápida"
        className="bottom-nav sm:hidden fixed inset-x-0 bottom-0 z-40 flex px-1 pb-[env(safe-area-inset-bottom)] bg-(--cream) border-t border-[rgba(var(--ink-rgb),0.12)] shadow-[0_-10px_30px_-18px_rgba(var(--shadow-rgb),0.5)]"
      >
        {links.map(link)}
        <button
          type="button"
          onClick={startLogging}
          disabled={pending}
          className={cn(itemCls, "text-(--ink-2) disabled:cursor-wait")}
        >
          <span className="h-6.5 w-12 rounded-full flex items-center justify-center bg-[#ffe767] text-[#343600] shadow-[inset_0_0_0_1px_rgba(67,62,18,0.18)]">
            {pending ? (
              <span className="size-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
            ) : (
              <Plus size={18} strokeWidth={2.6} aria-hidden />
            )}
          </span>
          Registrar
        </button>
        {assistant && (
          <button
            type="button"
            onClick={() => openPratico()}
            aria-haspopup="dialog"
            aria-label={`Abrir o ${ASSISTANT_NAME}, assistente de leitura com IA`}
            className={cn(itemCls, "text-(--ink-3)")}
          >
            <Item icon={ShipWheel} label={ASSISTANT_NAME} />
          </button>
        )}
        {link({
          href: profile,
          label: "Perfil",
          icon: UserRound,
          active: pathname === profile && !onShelf,
        })}
      </nav>
      {logging && (
        <LogSessionModal
          open
          onOpenChange={(o) => !o && setLogging(null)}
          books={logging.books}
          today={logging.today}
          onReachedEnd={(bookId) => router.push(`/book/${bookId}`)}
        />
      )}
    </>
  );
}

export default function BottomNav(props: {
  handle: string;
  assistant: boolean;
}) {
  return (
    <Suspense>
      <Nav {...props} />
    </Suspense>
  );
}
