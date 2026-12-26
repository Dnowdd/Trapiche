"use client";

import { useOptimistic, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { profileHref, type ProfileParams } from "./filters";

export function useFilters(handle: string, current: ProfileParams) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, show] = useOptimistic(current);
  const listRef = useRef<HTMLDivElement>(null);

  const hrefWith = (next: ProfileParams) =>
    profileHref(handle, { ...shown, pagina: undefined, ...next });

  const apply = (next: ProfileParams, mode: "push" | "replace" = "push") =>
    start(() => {
      show({ ...shown, pagina: undefined, ...next });
      router[mode](hrefWith(next), { scroll: false });
    });

  const goToPage = (pagina: number) => {
    apply({ pagina });
    listRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  return {
    shown,
    pending,
    apply,
    pager: {
      hrefOf: (pagina: number) => hrefWith({ pagina }),
      onGo: goToPage,
    },
    list: {
      ref: listRef,
      "aria-busy": pending,
      className: `scroll-mt-6 transition-opacity duration-200 ${pending ? "opacity-55" : ""}`,
    },
  };
}
