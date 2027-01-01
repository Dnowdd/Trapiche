import Link from "next/link";

const link = "border-b border-(--ink-4) hover:text-(--ink)";

export default function Pager({
  page,
  pages,
  path,
}: {
  page: number;
  pages: number;
  path: string;
}) {
  if (pages <= 1) return null;
  return (
    <nav
      aria-label="Páginas"
      className="mt-8 flex items-center justify-between tabular-nums text-[12px] text-(--ink-3)"
    >
      {page > 1 ? (
        <Link
          prefetch={false}
          href={page === 2 ? path : `${path}?pagina=${page - 1}`}
          className={link}
        >
          ← Anteriores
        </Link>
      ) : (
        <span />
      )}
      <span>
        Página {page} de {pages}
      </span>
      {page < pages ? (
        <Link
          prefetch={false}
          href={`${path}?pagina=${page + 1}`}
          className={link}
        >
          Próximas →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
