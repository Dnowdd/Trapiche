import { normalize } from "./editions";

const SHORTEST = 4;
const MOST_WORDS = 8;
const PREFIX_WORDS = 4;

const wordsOf = (text: string) => normalize(text).split(" ").filter(Boolean);

export function distance(a: string, b: string) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + change,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        best = Math.min(best, rows[i - 2][j - 2] + 1);
      rows[i][j] = best;
    }
  }
  return rows[a.length][b.length];
}

function costOf(typed: string, real: string) {
  if (typed === real) return 0;
  if (typed.length < SHORTEST || real.length < SHORTEST) return Infinity;
  if (real.startsWith(typed)) return 0.5;
  const allowed = typed.length < 6 ? 1 : 2;
  if (Math.abs(typed.length - real.length) > allowed) return Infinity;
  const cost = distance(typed, real);
  return cost <= allowed ? cost : Infinity;
}

/** Swaps each mistyped word for the closest one of a single known phrase. */
export function correctQuery(query: string, phrases: string[]) {
  const typed = wordsOf(query);
  if (!typed.length || typed.length > MOST_WORDS) return null;
  let best: { words: string[]; cost: number } | null = null;
  for (const phrase of phrases) {
    const known = phrase
      .toLowerCase()
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter(Boolean)
      .map((word) => ({ word, plain: normalize(word) }));
    let cost = 0;
    const words = typed.map((t) => {
      let pick = { word: t, cost: t.length < SHORTEST ? 1 : Infinity };
      for (const { word, plain } of known) {
        const own = costOf(t, plain);
        if (own < pick.cost) pick = { word, cost: own };
      }
      cost += pick.cost;
      return pick.word;
    });
    if (cost < (best?.cost ?? Infinity)) best = { words, cost };
  }
  if (!best) return null;
  const corrected = best.words.join(" ");
  return normalize(corrected) === typed.join(" ") ? null : corrected;
}

/** Open Library has no fuzzy search, but it finds words by how they begin. */
export function prefixQuery(query: string) {
  return wordsOf(query)
    .filter((w) => /^[\p{L}\p{N}]+$/u.test(w) && w.length >= SHORTEST)
    .slice(0, PREFIX_WORDS)
    .map((w) => `${w.slice(0, w.length < 6 ? 3 : 4)}*`)
    .join(" ");
}
