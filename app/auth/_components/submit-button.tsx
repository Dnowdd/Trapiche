import type { ReactNode } from "react";
import { Arrow, Loader } from "./icons";

export default function SubmitButton({
  loading,
  children,
}: {
  loading: boolean;
  children: ReactNode;
}) {
  return (
    <button
      className="w-full h-12.5 rounded-[10px] bg-(--ink-2) text-(--yellow) text-[15px] font-semibold tracking-[-0.005em] border border-(--ink-2) flex items-center justify-center gap-2.25 cursor-pointer transition-[transform,box-shadow,opacity] duration-100 hover:enabled:-translate-y-px hover:enabled:shadow-[0_12px_24px_-14px_rgba(var(--shadow-rgb),0.6)] active:enabled:translate-y-0 disabled:opacity-60 disabled:cursor-not-allowed [&_svg]:w-3.75 [&_svg]:h-3.75"
      type="submit"
      disabled={loading}
      aria-busy={loading}
    >
      {children}
      {loading ? <Loader className="animate-spin" /> : <Arrow />}
    </button>
  );
}
