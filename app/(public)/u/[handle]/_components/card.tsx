import type { ReactNode } from "react";

export default function Card({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <h2 className="m-0 text-[20px] md:text-[24px] font-bold tracking-[-0.01em] text-(--ink)">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
