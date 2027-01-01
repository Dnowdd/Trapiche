import { sharpCover } from "@/lib/cover-url";

export default function CoverSea({
  src,
  color,
}: {
  src?: string | null;
  color?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 top-0 h-46 md:h-56 overflow-hidden bg-(--cream-deep)"
      style={{ backgroundColor: color }}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- Same URL as the cover on the page, so the browser downloads it once.
        <img
          src={sharpCover(src)}
          alt=""
          className="absolute -inset-[25%] size-[150%] max-w-none object-cover blur-[72px] saturate-150"
        />
      )}
      <div className="absolute inset-x-0 bottom-0 h-16 origin-bottom scale-y-200">
        <div className="swell absolute left-0 -right-180 bottom-0 h-8 bg-(--cream) opacity-45 [animation-delay:-11s] [animation-duration:31s]" />
        <div className="swell absolute left-0 -right-180 bottom-0 h-5 bg-(--cream) [animation-duration:22s]" />
      </div>
    </div>
  );
}
