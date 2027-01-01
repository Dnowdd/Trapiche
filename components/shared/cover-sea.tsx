import { sharpCover } from "@/lib/cover-url";
import { cn } from "@/lib/utils";

export interface SeaCover {
  src?: string | null;
  color?: string;
}

export const seaCover = (cover: {
  coverUrl?: string;
  palette: { bg: string };
}): SeaCover => ({ src: cover.coverUrl, color: cover.palette.bg });

export default function CoverSea({
  covers,
  className,
}: {
  covers: SeaCover[];
  className?: string;
}) {
  const colors = covers.map((c) => c.color ?? "var(--cream-deep)");
  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute inset-x-0 top-0 h-46 md:h-56 overflow-hidden bg-(--cream-deep)",
        className,
      )}
      style={
        colors.length
          ? {
              backgroundImage: `linear-gradient(90deg, ${[colors[0], ...colors].join(", ")})`,
            }
          : undefined
      }
    >
      <div className="absolute -inset-x-10 -inset-y-24 md:-inset-x-24 flex blur-[44px] md:blur-[72px] saturate-150">
        {covers.map(({ src, color }, i) => (
          <span
            key={i}
            className={cn("min-w-0 flex-1", !src && "mb-24")}
            style={src ? undefined : { backgroundColor: color }}
          >
            {src && (
              // eslint-disable-next-line @next/next/no-img-element -- Same URL as the cover on the page, so the browser downloads it once.
              <img
                src={sharpCover(src)}
                alt=""
                className="size-full max-w-none object-cover"
              />
            )}
          </span>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-16 origin-bottom scale-y-200">
        <div className="swell absolute left-0 -right-180 bottom-0 h-8 bg-(--cream) opacity-45 [animation-delay:-11s] [animation-duration:31s]" />
        <div className="swell absolute left-0 -right-180 bottom-0 h-5 bg-(--cream) [animation-duration:22s]" />
      </div>
    </div>
  );
}
