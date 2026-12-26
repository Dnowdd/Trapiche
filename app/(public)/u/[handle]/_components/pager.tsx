import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

function pagesAround(page: number, pages: number) {
  return [...new Set([1, page - 1, page, page + 1, pages])].filter(
    (n) => n >= 1 && n <= pages,
  );
}

const cell =
  "h-10 min-w-10 px-3 inline-flex items-center justify-center rounded-[10px] text-[13px] font-semibold tabular-nums transition-colors duration-150";

export default function Pager({
  page,
  pages,
  hrefOf,
  onGo,
}: {
  page: number;
  pages: number;
  hrefOf: (page: number) => string;
  onGo?: (page: number) => void;
}) {
  if (pages <= 1) return null;
  const link = (to: number, label: string, children: ReactNode, cls = "") => (
    <Link
      prefetch={false}
      href={hrefOf(to)}
      scroll={!onGo}
      onNavigate={
        onGo &&
        ((e) => {
          e.preventDefault();
          onGo(to);
        })
      }
      aria-label={label}
      className={cn(cell, "text-(--ink-3) hover:bg-(--yellow-soft)", cls)}
    >
      {children}
    </Link>
  );
  const shown = pagesAround(page, pages);

  return (
    <nav
      aria-label="Páginas"
      className="mt-9 flex items-center justify-center gap-1 sm:gap-1.5"
    >
      {page > 1 &&
        link(
          page - 1,
          "Página anterior",
          <>
            ←<span className="hidden sm:inline ml-1.5">Anterior</span>
          </>,
          "border border-[rgba(var(--ink-rgb),0.18)]",
        )}
      <ul className="m-0 p-0 list-none flex items-center gap-1">
        {shown.map((n, i) => (
          <li key={n} className="flex items-center gap-1">
            {i > 0 && n - shown[i - 1] > 1 && (
              <span aria-hidden className="px-1 text-(--ink-4)">
                …
              </span>
            )}
            {n === page ? (
              <span
                aria-current="page"
                aria-label={`Página ${n} de ${pages}`}
                className={cn(cell, "bg-(--ink-2) text-(--yellow)")}
              >
                {n}
              </span>
            ) : (
              link(n, `Página ${n}`, n)
            )}
          </li>
        ))}
      </ul>
      {page < pages &&
        link(
          page + 1,
          "Próxima página",
          <>
            <span className="hidden sm:inline mr-1.5">Próxima</span>→
          </>,
          "border border-[rgba(var(--ink-rgb),0.18)]",
        )}
    </nav>
  );
}
