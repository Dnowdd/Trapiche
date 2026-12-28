export default function Logo({ className }: { className: string }) {
  return (
    <span
      className={`inline-flex items-center gap-[0.3em] whitespace-nowrap font-display font-extrabold leading-none tracking-[-0.02em] ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        fill="currentColor"
        className="size-[1.25em] shrink-0"
      >
        <use href="/trapiche-mark.svg#mark" />
      </svg>
      Trapiche
    </span>
  );
}
