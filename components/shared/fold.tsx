"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Fold({
  id,
  title,
  small,
  action,
  children,
}: {
  id?: string;
  title: string;
  small?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();

  useEffect(() => {
    if (!id) return;
    const sync = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [id]);

  return (
    <section
      id={id}
      className="min-w-0 scroll-mt-6 max-lg:border-t max-lg:border-[rgba(var(--ink-rgb),0.14)]"
    >
      <div className="flex items-center justify-between gap-4 lg:mb-4">
        <h2
          className={cn(
            "m-0 min-w-0 flex-1 font-bold tracking-[-0.015em] text-(--ink) text-[18px]",
            small ? "lg:text-[18px]" : "lg:text-[24px]",
          )}
        >
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panel}
            onClick={() => setOpen(!open)}
            className="lg:hidden w-full py-4.5 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            {title}
            <ChevronDown
              aria-hidden
              className={cn(
                "size-5 shrink-0 text-(--ink-4) transition-transform duration-250",
                open && "rotate-180",
              )}
            />
          </button>
          <span className="hidden lg:inline">{title}</span>
        </h2>
        {action && <div className="hidden lg:block">{action}</div>}
      </div>
      <div
        id={panel}
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out lg:block",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div
          className={cn(
            "min-h-0 min-w-0 max-lg:overflow-hidden transition-[visibility] duration-300 lg:visible",
            open ? "max-lg:visible" : "max-lg:invisible",
          )}
        >
          {action && open && <div className="lg:hidden mb-4">{action}</div>}
          <div className="max-lg:pb-6">{children}</div>
        </div>
      </div>
    </section>
  );
}
