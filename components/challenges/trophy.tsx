import { TIERS, TROPHIES, type Tier, type TrophyId } from "@/lib/challenges";
import { cn } from "@/lib/utils";

const COLUMNS = 6;
const ROWS = Math.ceil(TROPHIES.length / COLUMNS);
const PIECE_TOP = 8;
const PIECE_HEIGHT = 84;

export const TIER_COLOR: Record<Tier, string> = {
  bronze: "#c9743f",
  silver: "#93a7b5",
  gold: "#eaa800",
};

const BLUE = "#3b8df2";
const GREEN = "#2fa866";
const ORANGE = "#f98a1f";
const PINK = "#ef5a93";
const INDIGO = "#7063ea";
const TEAL = "#17a2ae";

export const TINT: Record<TrophyId, string> = {
  books: INDIGO,
  phones: PINK,
  machado: GREEN,
  calendar: BLUE,
  boat: ORANGE,
  mug: ORANGE,
  hourglass: PINK,
  backpack: BLUE,
  stopwatch: TEAL,
  parasol: TEAL,
  bicycle: BLUE,
  globe: PINK,
  ereader: GREEN,
  quill: BLUE,
  moon: INDIGO,
  mountain: GREEN,
  plane: PINK,
  speech: BLUE,
  phonebooth: BLUE,
  windmill: GREEN,
  eiffel: PINK,
  typewriter: ORANGE,
  cocoa: GREEN,
  cactus: INDIGO,
  hat: TEAL,
  magnifier: BLUE,
  eye: ORANGE,
  notebook: INDIGO,
  helm: TEAL,
  tag: BLUE,
  pier: ORANGE,
};

function sprite(id: TrophyId, sheet: "color" | "ghost") {
  const index = TROPHIES.indexOf(id);
  const x = ((index % COLUMNS) / (COLUMNS - 1)) * 100;
  const y = (Math.floor(index / COLUMNS) / (ROWS - 1)) * 100;
  return {
    backgroundImage: `url(/trophies/${sheet}.svg)`,
    backgroundSize: `${COLUMNS * 100}% ${ROWS * 100}%`,
    backgroundPosition: `${x}% ${y}%`,
  };
}

export default function Trophy({
  id,
  tier,
  percent = 100,
  className,
}: {
  id: TrophyId;
  tier?: Tier;
  percent?: number;
  className?: string;
}) {
  const won = percent >= 100;
  const hidden = PIECE_TOP + PIECE_HEIGHT * (1 - Math.max(0, percent) / 100);
  return (
    <span aria-hidden="true" className={cn("block w-20 shrink-0", className)}>
      <span className="relative block aspect-square">
        {!won && (
          <span className="absolute inset-0" style={sprite(id, "ghost")} />
        )}
        {percent > 0 && (
          <span
            className="absolute inset-0 transition-[clip-path] duration-700 ease-out"
            style={{
              ...sprite(id, "color"),
              clipPath: `inset(${won ? 0 : hidden}% 0 0 0)`,
            }}
          />
        )}
      </span>
      {tier && (
        <span className="mt-[4%] flex justify-center gap-[5%]">
          {TIERS.map((t, i) => (
            <span
              key={t}
              className={cn(
                "w-[9%] aspect-square rounded-full",
                i > TIERS.indexOf(tier) && "bg-current opacity-20",
              )}
              style={
                i <= TIERS.indexOf(tier)
                  ? { backgroundColor: TIER_COLOR[tier] }
                  : undefined
              }
            />
          ))}
        </span>
      )}
    </span>
  );
}
