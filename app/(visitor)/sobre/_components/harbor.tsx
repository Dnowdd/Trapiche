import Boat from "@/components/shared/boat";
import { SeaBack, SeaFront } from "@/components/shared/sea";
import { Pier } from "@/components/shared/voyage";
import { HULL, SCENES } from "@/lib/cordel";
import { cn } from "@/lib/utils";

const SPINES = [
  { x: 17, y: 31, w: 9, fill: "#b5452b" },
  { x: 27, y: 22, w: 11, fill: "#0f6476" },
  { x: 39, y: 34, w: 7, fill: "#fff8d5" },
  { x: 54, y: 27, w: 10, fill: "#8f3320" },
  { x: 65, y: 19, w: 8, fill: "#b98b45" },
  { x: 74, y: 32, w: 10, fill: "#1b7485" },
];

function CargoBoat({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 14 100 82"
      className={cn(
        "block h-auto origin-[50%_85%] animate-[heave_6.5s_ease-in-out_infinite]",
        className,
      )}
    >
      {SPINES.map((s) => (
        <g key={s.x} fill={s.fill}>
          <rect x={s.x} y={s.y} width={s.w} height={84 - s.y} rx="1" />
          <path
            d={`M${s.x} ${s.y + 5}h${s.w}M${s.x} ${s.y + 8}h${s.w}`}
            stroke="#343600"
            strokeOpacity="0.35"
          />
        </g>
      ))}
      <path d={HULL} fill="#343600" />
    </svg>
  );
}

export default function Harbor() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 h-56 sm:h-72 overflow-hidden"
    >
      <div className="absolute right-[22%] top-2 sm:top-0 size-28 sm:size-44 rounded-full bg-(--dawn-sun)" />
      <SeaBack far="h-20 sm:h-24" near="h-14 sm:h-18" />
      <Boat className="absolute left-[46%] bottom-16 w-16 text-[#343600] opacity-80 [animation-delay:-2s] max-sm:hidden" />
      <Pier className="absolute z-1 right-4 sm:right-14 bottom-3 w-36 sm:w-64" />
      <CargoBoat className="absolute z-1 left-[6%] sm:left-[14%] bottom-4 sm:bottom-5 w-36 sm:w-56" />
      <SeaFront className="h-9 sm:h-11" />
    </div>
  );
}

export function Woodcut({ className }: { className?: string }) {
  return (
    <figure
      aria-hidden="true"
      className={cn(
        "m-0 aspect-2/3 rotate-2 rounded-[4px] bg-[#8b4a1f] p-2 text-[#fff8d5] shadow-(--shadow-lift)",
        className,
      )}
    >
      <div className="flex h-full flex-col items-center rounded-[2px] border-2 border-current px-3 pt-4 pb-3 text-center">
        <span className="text-[13px] font-semibold">Folheto de cais</span>
        <span className="flex flex-1 items-center font-display text-[30px] font-extrabold leading-[0.98] tracking-[-0.02em]">
          Aqui atracam livros
        </span>
        <svg
          viewBox="0 0 400 340"
          className="h-auto w-full"
          dangerouslySetInnerHTML={{ __html: SCENES[3]("#8b4a1f", "#fff8d5") }}
        />
      </div>
    </figure>
  );
}
