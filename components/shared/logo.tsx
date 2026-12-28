import { cn } from "@/lib/utils";

export default function Logo({ className }: { className: string }) {
  return (
    <span className={cn("inline-flex shrink-0 leading-none", className)}>
      <span className="sr-only">Trapiche</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 592 128"
        fill="currentColor"
        className="block h-[1.3em] w-auto"
      >
        <use href="/trapiche.svg#logo" />
      </svg>
    </span>
  );
}
