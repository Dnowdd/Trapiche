"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { loginHref } from "@/lib/links";

function Links({ login, register }: { login: string; register: string }) {
  return (
    <div className="flex items-center gap-1 sm:gap-2 whitespace-nowrap">
      <Link
        href={login}
        className="h-9 px-1 sm:px-4 rounded-lg text-[13px] font-medium text-(--ink-3) hover:text-(--ink-2) transition-colors duration-150 flex items-center"
      >
        Entrar
      </Link>
      <Link
        href={register}
        className="h-9 px-3 sm:px-4 rounded-lg bg-(--ink-2) text-(--cream) text-[13px] font-semibold flex items-center transition-[transform,box-shadow] duration-120 hover:-translate-y-px hover:shadow-[0_6px_16px_-8px_rgba(var(--shadow-rgb),0.4)]"
      >
        Criar conta
      </Link>
    </div>
  );
}

export function LoginLinksFallback() {
  return <Links login="/auth" register="/auth?mode=register" />;
}

export default function LoginLinks() {
  const pathname = usePathname();
  return (
    <Links
      login={loginHref(pathname)}
      register={loginHref(pathname, "register")}
    />
  );
}
