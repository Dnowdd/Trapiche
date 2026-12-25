export default function Logo({ className }: { className: string }) {
  return (
    <>
      <span className="sr-only">Trapiche</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 592 128"
        fill="currentColor"
        className={className}
      >
        <use href="/trapiche.svg#logo" />
      </svg>
    </>
  );
}
