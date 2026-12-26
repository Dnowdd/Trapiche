import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import Logo from "@/components/shared/logo";
import HeaderSearch from "./header-search";
import LoginLinks, { LoginLinksFallback } from "./login-links";
import ThemeToggle from "./theme-toggle";

export default function HeaderFrame({
  children,
  after,
}: {
  children: ReactNode;
  after?: ReactNode;
}) {
  return (
    <header
      className="flex flex-wrap md:flex-nowrap items-center justify-between gap-x-2 sm:gap-x-6 gap-y-3 px-4 py-3 sm:px-8 md:h-19 md:py-0 lg:px-18.75 bg-(--yellow)"
      data-screen-label="00 Header"
    >
      <Link
        href="/"
        className="min-w-0 flex-1 max-w-35 md:flex-none md:max-w-none md:w-36 lg:w-43 text-(--ink-2)"
      >
        <Logo className="w-full" />
      </Link>
      <HeaderSearch />
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 md:order-last">
        <ThemeToggle />
        {children}
      </div>
      {after}
    </header>
  );
}

export function HeaderPlaceholder() {
  return (
    <HeaderFrame>
      <div aria-hidden className="h-9 w-36 sm:w-47" />
    </HeaderFrame>
  );
}

export function VisitorHeader() {
  return (
    <HeaderFrame>
      <Suspense fallback={<LoginLinksFallback />}>
        <LoginLinks />
      </Suspense>
    </HeaderFrame>
  );
}
