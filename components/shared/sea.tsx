import { cn } from "@/lib/utils";
import Boat from "./boat";

const FULL = "absolute left-0 -right-180 bottom-0";

export function SeaFront({ className }: { className?: string }) {
  return (
    <>
      <div
        className={cn(
          FULL,
          "swell z-2 bg-linear-to-b from-[#0d5162] to-[#0b4353] to-60%",
          className,
        )}
      />
      <div
        className={cn(
          FULL,
          "swell swell-line z-2 bg-[#8fd0d3] opacity-45",
          className,
        )}
      />
    </>
  );
}

export function SeaBack({ far, near }: { far: string; near: string }) {
  return (
    <>
      <div
        className={cn(
          FULL,
          "swell bg-[#3f97a3] [animation-delay:-14s] [animation-duration:38s]",
          far,
        )}
      />
      <div
        className={cn(
          FULL,
          "swell bg-linear-to-b from-[#1b7485] to-[#0f6476] to-50% [animation-delay:-9s] [animation-duration:27s]",
          near,
        )}
      />
    </>
  );
}

export default function Sea({ boat }: { boat: string }) {
  return (
    <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-26">
      <SeaBack far="h-26" near="h-20" />
      <div
        className={cn(
          "absolute z-1 bottom-7.5 md:bottom-6.5 animate-[sail_2.4s_cubic-bezier(0.22,1,0.36,1)]",
          boat,
        )}
      >
        <Boat className="w-26 md:w-38" />
      </div>
      <SeaFront className="h-13" />
    </div>
  );
}
