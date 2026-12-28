import { cn } from "@/lib/utils";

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
