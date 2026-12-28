import Link from "next/link";

const link = "font-semibold text-(--ink-2) hover:underline";

export function pageIndex(raw: string | undefined) {
  const n = Math.trunc(Number(raw));
  return n > 0 && n < 100_000 ? n : 0;
}

export default function Pager({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  if (pages <= 1) return null;
  return (
    <nav
      aria-label="Páginas"
      className="mt-5 flex items-center justify-between text-[14px]"
    >
      {page > 0 ? (
        <Link prefetch={false} href={href(page - 1)} className={link}>
          ← Anteriores
        </Link>
      ) : (
        <span />
      )}
      <span className="tabular-nums text-[12px] text-(--ink-4)">
        {page + 1} de {pages}
      </span>
      {page + 1 < pages ? (
        <Link prefetch={false} href={href(page + 1)} className={link}>
          Próximos →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
