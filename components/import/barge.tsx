import type { ListedBook } from "@/lib/import/list";
import { cn } from "@/lib/utils";

const MAX_SPINES = 14;

const PAINTS = [
  { fill: "#b5452b", ink: "#fff8d5" },
  { fill: "#0f6476", ink: "#fff8d5" },
  { fill: "#fff8d5", ink: "#343600" },
  { fill: "#8f3320", ink: "#fff8d5" },
  { fill: "#b98b45", ink: "#343600" },
  { fill: "#1b7485", ink: "#fff8d5" },
];

const HEIGHTS = [78, 92, 70, 100, 84, 74, 96, 66, 88];

const WAITING = [72, 94, 80];

const weigh = (title: string) =>
  [...title].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7);

export default function Barge({
  books,
  className,
}: {
  books: ListedBook[];
  className?: string;
}) {
  const aboard = books.slice(0, MAX_SPINES);
  const below = books.length - aboard.length;
  return (
    <div aria-hidden="true" className={className}>
      <div className="origin-[50%_90%] animate-[heave_7.5s_ease-in-out_infinite]">
        <div
          className="transition-transform duration-700 ease-out"
          style={{ transform: `translateY(${Math.min(books.length, 12)}px)` }}
        >
          <div className="relative z-1 mx-[9%] -mb-1 flex h-30 items-end justify-center gap-0.75 sm:h-38">
            {aboard.map((book, i) => {
              const weight = weigh(book.title);
              const paint = PAINTS[i % PAINTS.length];
              return (
                <span
                  key={`${book.title}|${book.author}`}
                  className="flex max-w-8 min-w-0 flex-1 animate-[drop_0.5s_cubic-bezier(0.34,1.4,0.64,1)_backwards] items-center justify-center overflow-hidden rounded-t-[3px] border-x border-black/10 py-2"
                  style={{
                    height: `${HEIGHTS[weight % HEIGHTS.length]}%`,
                    backgroundColor: paint.fill,
                    color: paint.ink,
                    animationDelay: `${Math.min(i, 8) * 45}ms`,
                  }}
                >
                  <span className="max-h-full overflow-hidden text-[11px] leading-none font-semibold text-ellipsis whitespace-nowrap [writing-mode:vertical-rl]">
                    {book.title}
                  </span>
                </span>
              );
            })}
            {!aboard.length &&
              WAITING.map((height) => (
                <span
                  key={height}
                  className="w-7 rounded-t-[3px] border-2 border-b-0 border-dashed border-current opacity-45"
                  style={{ height: `${height}%` }}
                />
              ))}
          </div>
          <svg viewBox="0 0 400 62" className="block h-auto w-full">
            <path
              d="M6 6C4 6 2.500 8 3 10.500C8 36 24 58 52 58H348C376 58 392 36 397 10.500C397.500 8 396 6 394 6Z"
              fill="#343600"
            />
            <path
              d="M9 22H391"
              stroke="#b5452b"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
          <span
            className={cn(
              "absolute inset-x-0 bottom-[4%] text-center font-display text-[15px] font-bold text-[#ffe767] tabular-nums transition-opacity duration-200 sm:text-[17px]",
              below > 0 ? "opacity-100" : "opacity-0",
            )}
          >
            e mais {below} no porão
          </span>
        </div>
      </div>
    </div>
  );
}
