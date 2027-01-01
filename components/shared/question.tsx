export default function Question({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-x-12 gap-y-2 border-t border-[rgba(var(--ink-rgb),0.14)] py-7 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <h2 className="m-0 text-[20px] font-bold leading-tight text-(--ink) text-balance">
        {title}
      </h2>
      <p className="m-0 max-w-[62ch] text-[16px] leading-[1.7] text-(--ink-2) [&_a]:underline [&_a]:underline-offset-2">
        {children}
      </p>
    </section>
  );
}
