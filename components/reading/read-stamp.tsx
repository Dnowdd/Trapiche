import { cn } from "@/lib/utils";

export default function ReadStamp({
  year,
  fresh,
}: {
  year: string | null;
  fresh: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-2 -right-5 -bottom-5 grid size-24 -rotate-12 place-items-center rounded-full bg-[#b5452b] text-[#fff8d5] shadow-[0_10px_20px_-10px_rgba(0,0,0,0.6)]",
        fresh &&
          "animate-[stamp_0.5s_cubic-bezier(0.3,0,0.3,1)_0.75s_backwards]",
      )}
    >
      <span className="grid size-21 place-content-center rounded-full border-2 border-[#fff8d5]/80 text-center font-display leading-none">
        <span className="text-[26px] font-extrabold tracking-[-0.02em]">
          Lido
        </span>
        {year && <span className="mt-1 text-[14px] font-medium">{year}</span>}
      </span>
    </div>
  );
}
