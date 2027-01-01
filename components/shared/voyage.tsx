import { cn } from "@/lib/utils";
import Boat from "./boat";

const TONES = {
  day: { sea: "bg-(--sea)", ahead: "bg-(--sea)/20", boat: "text-(--ink)" },
  deep: { sea: "bg-[#5fb4c1]", ahead: "bg-white/14", boat: "text-[#ffe767]" },
} as const;

const SIZES = {
  sm: { box: "h-8", boat: "w-7.5 bottom-0.5", water: "h-2", hull: 15 },
  md: { box: "h-13", boat: "w-13 bottom-1", water: "h-3", hull: 26 },
  lg: { box: "h-20", boat: "w-20 bottom-1.5", water: "h-4.5", hull: 40 },
} as const;

const DOCK = {
  sm: { cls: "w-9", reach: 40 },
  md: { cls: "w-16", reach: 72 },
  lg: { cls: "w-26", reach: 114 },
} as const;

export function Pier({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 104 72"
      fill="none"
      className={cn("h-auto", className)}
    >
      <path
        d="M10 50v22M34 50v22M58 50v22M82 50v22"
        stroke="#7a5526"
        strokeWidth="5"
      />
      <path d="M0 45h104v6H0z" fill="#b98b45" />
      <path d="M0 51h104v2.500H0z" fill="#7a5526" />
      <path d="M44 22h54v23H44z" fill="#ffe9a0" />
      <path d="M84 22h14v23H84z" fill="#e8cb74" />
      <path d="M38 24 52 6h40l12 18Z" fill="#b5452b" />
      <path d="M38 24h66v2.500H38z" fill="#8f3320" />
      <path d="M50 45V33a5 5 0 0 1 10 0v12z" fill="#0f6476" />
      <path d="M67 31h10v7H67z" fill="#0f6476" />
      <path d="M22 45v-7M19 38h6" stroke="#7a5526" strokeWidth="3" />
    </svg>
  );
}

export default function Voyage({
  percent,
  label,
  tone = "day",
  size = "md",
  pier = true,
}: {
  percent: number;
  label: string;
  tone?: keyof typeof TONES;
  size?: keyof typeof SIZES;
  pier?: boolean;
}) {
  const p = Math.min(100, Math.max(0, percent));
  const c = TONES[tone];
  const s = SIZES[size];
  const reach = pier ? DOCK[size].reach : 0;
  const boatEnd = pier ? s.hull * 0.4 : s.hull;
  const at = `clamp(${s.hull}px, ${p}%, calc(100% - ${boatEnd}px))`;
  const full = `calc(100% + ${reach}px)`;
  const wake = p >= 100 ? full : `min(${at} + ${s.hull + 14}px, ${full})`;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(p)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("relative w-full", s.box)}
    >
      {pier && (
        <Pier className={cn("absolute bottom-0 right-0", DOCK[size].cls)} />
      )}
      <div className="absolute inset-y-0 left-0" style={{ right: reach }}>
        <div
          className={cn(
            "absolute z-1 -translate-x-1/2 transition-[left] duration-1600 delay-200 ease-[cubic-bezier(0.45,0,0.2,1)] animate-[sail_1.2s_cubic-bezier(0.22,1,0.36,1)]",
            s.boat,
            c.boat,
          )}
          style={{ left: at }}
        >
          <Boat className="w-full" />
        </div>
        <div
          className={cn(
            "absolute z-3 left-0 bottom-0 overflow-hidden transition-[width] duration-1600 delay-200 ease-[cubic-bezier(0.45,0,0.2,1)] animate-[fill_1.2s_cubic-bezier(0.22,1,0.36,1)]",
            p < 100 &&
              "[mask-image:linear-gradient(to_left,transparent,#000_14px)]",
            s.water,
          )}
          style={{ width: wake }}
        >
          <div
            className={cn("ripple absolute inset-y-0 left-0 -right-60", c.sea)}
          />
        </div>
      </div>
      <div
        className={cn(
          "absolute z-2 inset-x-0 bottom-0 overflow-hidden",
          s.water,
        )}
      >
        <div
          className={cn("ripple absolute inset-y-0 left-0 -right-60", c.ahead)}
        />
      </div>
    </div>
  );
}
