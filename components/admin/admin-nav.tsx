"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Anchor,
  BookOpen,
  Flag,
  MessagesSquare,
  SearchX,
  Sparkles,
  UsersRound,
} from "lucide-react";
import type { AdminQueues } from "@/lib/queries/admin";
import { cn } from "@/lib/utils";

const GROUPS = [
  {
    label: null,
    items: [{ href: "/admin", label: "Visão geral", icon: Anchor }],
  },
  {
    label: "Atendimento",
    items: [
      {
        href: "/admin/suporte",
        label: "Tickets",
        icon: MessagesSquare,
        queue: "tickets",
      },
      {
        href: "/admin/denuncias",
        label: "Denúncias",
        icon: Flag,
        queue: "reports",
      },
    ],
  },
  {
    label: "Conteúdo",
    items: [
      { href: "/admin/livros", label: "Livros", icon: BookOpen },
      {
        href: "/admin/curadoria",
        label: "Curadoria da home",
        icon: Sparkles,
      },
      {
        href: "/admin/buscas",
        label: "Buscas sem resultado",
        icon: SearchX,
      },
    ],
  },
  {
    label: "Pessoas",
    items: [{ href: "/admin/usuarios", label: "Usuários", icon: UsersRound }],
  },
] as const;

export default function AdminNav({ queues }: { queues: AdminQueues }) {
  const pathname = usePathname();
  const strip = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = strip.current;
    const active = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && active)
      el.scrollLeft =
        active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav
      ref={strip}
      aria-label="Administração"
      className="relative flex items-center gap-1 overflow-x-auto px-2 pb-2.5 [scrollbar-width:none] lg:sticky lg:top-0 lg:w-59 lg:shrink-0 lg:flex-col lg:items-stretch lg:gap-0 lg:self-start lg:overflow-visible lg:px-0 lg:py-3"
    >
      {GROUPS.map((group) => (
        <div
          key={group.label}
          role={group.label ? "group" : undefined}
          aria-label={group.label ?? undefined}
          className="contents lg:mb-5 lg:block"
        >
          {group.label && (
            <div
              aria-hidden
              className="mb-1.5 hidden px-3.5 text-[13px] text-(--ink-3) lg:block"
            >
              {group.label}
            </div>
          )}
          {group.items.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === item.href
                : pathname.startsWith(item.href);
            const waiting = "queue" in item ? queues[item.queue] : 0;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-2.5 rounded-full px-3.5 text-[14px] font-semibold whitespace-nowrap transition-colors lg:mb-0.5 lg:flex",
                  active
                    ? "bg-(--ink-2) text-(--yellow)"
                    : "text-(--ink-2) hover:bg-[rgba(var(--ink-rgb),0.08)]",
                )}
              >
                <Icon size={17} aria-hidden className="shrink-0" />
                <span className="lg:flex-1">{item.label}</span>
                {waiting > 0 && (
                  <span
                    className={cn(
                      "min-w-5.5 rounded-full px-1.5 py-px text-center text-[12px] font-bold tabular-nums",
                      active
                        ? "bg-(--yellow) text-(--ink)"
                        : "bg-(--sea-deep) text-[#fff8d5]",
                    )}
                  >
                    {waiting}
                    <span className="sr-only"> em aberto</span>
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
