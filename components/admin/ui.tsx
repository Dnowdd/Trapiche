import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Search, X } from "lucide-react";
import { control } from "@/components/shared/form";
import { cn } from "@/lib/utils";

export const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

export function AdminPage({
  title,
  description,
  back,
  aside,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      {back && (
        <Link
          prefetch={false}
          href={back.href}
          className="-ml-2 mb-3 inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-[13px] font-medium text-(--ink-3) hover:bg-(--yellow-soft) hover:text-(--ink)"
        >
          <ArrowLeft size={15} aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="m-0 text-[28px] font-extrabold leading-[1.1] tracking-[-0.025em] text-(--ink) wrap-break-word md:text-[34px]">
            {title}
          </h1>
          {description && (
            <p className="m-0 mt-2 max-w-150 text-[14px] leading-[1.6] text-(--ink-3)">
              {description}
            </p>
          )}
        </div>
        {aside}
      </div>
      {children}
    </>
  );
}

export interface Tab {
  href: string;
  label: string;
  active: boolean;
  count?: ReactNode;
}

export function Tabs({ label, items }: { label: string; items: Tab[] }) {
  return (
    <nav
      aria-label={label}
      className="mb-5 flex gap-6 overflow-x-auto border-b border-[rgba(var(--ink-rgb),0.12)] [scrollbar-width:none]"
    >
      {items.map((t) => (
        <Link
          key={t.href}
          prefetch={false}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-[3px] text-[14px] whitespace-nowrap transition-colors",
            t.active
              ? "border-(--ink-2) font-bold text-(--ink)"
              : "border-transparent font-medium text-(--ink-3) hover:border-(--yellow-deep) hover:text-(--ink)",
          )}
        >
          {t.label}
          {t.count !== undefined && (
            <span
              className={cn(
                "rounded-full px-2 py-px text-[12px] font-semibold tabular-nums",
                t.active
                  ? "bg-(--yellow) text-(--ink)"
                  : "bg-[rgba(var(--ink-rgb),0.07)] text-(--ink-3)",
              )}
            >
              {t.count}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

export function SearchBar({
  placeholder,
  query,
  keep = {},
  clearHref,
}: {
  placeholder: string;
  query: string;
  keep?: Record<string, string>;
  clearHref: string;
}) {
  return (
    <form
      key={JSON.stringify([query, keep])}
      role="search"
      aria-label="Buscar nesta página"
      className="mb-4 flex gap-2"
    >
      {Object.entries(keep).map(
        ([name, value]) =>
          value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <div className="relative min-w-0 flex-1">
        <Search
          size={17}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-(--ink-4)"
        />
        <input
          name="q"
          defaultValue={query}
          placeholder={placeholder}
          aria-label={placeholder}
          enterKeyHint="search"
          className={cn(control, "h-11 pr-10 pl-10.5")}
        />
        {query && (
          <Link
            prefetch={false}
            href={clearHref}
            aria-label="Limpar busca"
            className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-(--ink-4) hover:bg-(--yellow-soft) hover:text-(--ink)"
          >
            <X size={15} aria-hidden />
          </Link>
        )}
      </div>
      <button
        type="submit"
        className="cta h-11 cursor-pointer rounded-full px-5 text-[14px] font-semibold"
      >
        Buscar
      </button>
    </form>
  );
}

export function ResultCount({
  children,
  query,
  aside,
}: {
  children: ReactNode;
  query?: string;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-(--ink-4) tabular-nums">
      <span>
        {children}
        {query && ` para “${query}”`}
      </span>
      {aside}
    </div>
  );
}

const panel =
  "rounded-[18px] border border-[rgba(var(--ink-rgb),0.1)] bg-(--cream-card)";

export function Panel({
  title,
  description,
  aside,
  className,
  children,
}: {
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn(panel, "min-w-0 overflow-hidden", className)}>
      <div className="flex items-start justify-between gap-4 px-5 pt-4.5 pb-3">
        <div className="min-w-0">
          <h2 className="m-0 text-[17px] font-bold text-(--ink)">{title}</h2>
          {description && (
            <p className="m-0 mt-1 max-w-140 text-[13px] leading-normal text-(--ink-3)">
              {description}
            </p>
          )}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function PanelLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      prefetch={false}
      href={href}
      className="shrink-0 pt-0.5 text-[13px] font-semibold text-(--sea) underline-offset-3 hover:underline"
    >
      {children}
    </Link>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return (
    <ul className={cn(panel, "m-0 list-none overflow-hidden p-0")}>
      {children}
    </ul>
  );
}

export const row = "border-b border-(--rule) last:border-b-0 px-4 sm:px-5 py-4";

const TAG = {
  neutral: "bg-[rgba(var(--ink-rgb),0.07)] text-(--ink-3)",
  yellow: "bg-(--yellow) text-(--on-accent)",
  ink: "bg-(--ink-2) text-(--yellow)",
  sea: "bg-(--sea-soft) text-(--ink)",
  danger: "bg-red-700 text-white",
} as const;

export function Tag({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof TAG;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-px text-[12px] font-medium whitespace-nowrap",
        TAG[tone],
      )}
    >
      {children}
    </span>
  );
}
