import type { CSSProperties } from "react";
import type { TrophyId } from "@/lib/challenges";
import { cn } from "@/lib/utils";
import Trophy, { TINT } from "./trophy";

export default function Medal({
  trophy,
  ring,
  className,
}: {
  trophy: TrophyId;
  ring?: { color: string; percent: number };
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("insignia-chip", className)}
      style={
        {
          "--tint": TINT[trophy],
          "--ring": ring?.color,
          "--done": `${ring?.percent ?? 0}%`,
        } as CSSProperties
      }
      data-ring={ring ? "" : undefined}
    >
      <span className="insignia-face">
        <Trophy id={trophy} className="w-[72%]" />
      </span>
    </span>
  );
}
