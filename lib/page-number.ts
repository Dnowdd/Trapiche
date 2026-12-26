export const MAX_PAGE = 100_000;

export function parsePageNumber(raw: unknown, max = MAX_PAGE) {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return null;
  const page = Number(raw);
  return page >= 1 && page <= max ? page : null;
}
