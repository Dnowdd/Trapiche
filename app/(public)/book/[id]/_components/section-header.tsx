import type { ReactNode } from "react";

export function SectionHeader({
  title,
  action,
  small,
}: {
  title: string;
  action?: ReactNode;
  small?: boolean;
}) {
  return (
    <div className="flex items-end justify-between gap-4 mb-4">
      <div>
        <h2
          className={[
            "m-0 font-bold tracking-[-0.015em] text-(--ink)",
            small ? "text-[18px]" : "text-[20px] md:text-[24px]",
          ].join(" ")}
        >
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}
