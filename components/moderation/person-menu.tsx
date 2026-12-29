"use client";

import { Ban, Ellipsis, Flag } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useBlock, type Person } from "./use-block";

const itemCls =
  "gap-2.5 cursor-pointer px-3 py-2 text-[14px] rounded-[8px] text-(--ink-2) focus:bg-(--yellow-soft) focus:text-(--ink)";

export default function PersonMenu({
  person,
  loggedIn,
  label,
  reportLabel,
  onReport,
  onBlocked,
  className,
}: {
  person: Person;
  loggedIn: boolean;
  label: string;
  reportLabel: string;
  onReport: () => void;
  onBlocked?: () => void;
  className?: string;
}) {
  const { block, blocking, blockDialog } = useBlock(loggedIn, onBlocked);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={label}
          title={label}
          disabled={blocking}
          className={cn(
            "relative inline-flex size-7 shrink-0 items-center justify-center rounded-full text-(--ink-4) cursor-pointer outline-none after:absolute after:-inset-1.5 hover:bg-[rgba(var(--ink-rgb),0.06)] hover:text-(--ink-2) focus-visible:ring-2 focus-visible:ring-(--ink-3)",
            className,
          )}
        >
          <Ellipsis className="size-4" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-auto min-w-52 p-1.5 rounded-[14px] bg-(--cream) border border-[rgba(var(--ink-rgb),0.10)] shadow-[0_16px_40px_-8px_rgba(var(--shadow-rgb),0.22)]"
        >
          <DropdownMenuItem className={itemCls} onClick={onReport}>
            <Flag className="size-3.5" aria-hidden />
            {reportLabel}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="bg-[rgba(var(--ink-rgb),0.08)] -mx-1.5 my-1" />
          <DropdownMenuItem className={itemCls} onClick={() => block(person)}>
            <Ban className="size-3.5" aria-hidden />
            Bloquear @{person.handle}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {blockDialog}
    </>
  );
}
