export function mergeMessages<T extends { id: string; at: string }>(
  known: T[],
  incoming: T[],
) {
  const seen = new Set(known.map((m) => m.id));
  const fresh = incoming.filter((m) => !seen.has(m.id));
  if (!fresh.length) return known;
  return [...known, ...fresh].sort((a, b) => a.at.localeCompare(b.at));
}
