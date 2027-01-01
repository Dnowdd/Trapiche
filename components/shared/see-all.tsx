import type { ReactNode } from "react";
import Link from "next/link";

export default function SeeAll({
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
      className="shrink-0 text-[14px] font-semibold text-(--ink-2) underline decoration-(--ink-5) underline-offset-[3px] hover:decoration-current"
    >
      {children}
    </Link>
  );
}
