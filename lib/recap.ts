import { today } from "./dates";

export function parsePeriod(year: number, month?: number) {
  const now = today();
  const thisYear = now.getUTCFullYear();
  if (!Number.isInteger(year) || year < 1900 || year > thisYear) return null;
  if (month !== undefined) {
    if (!Number.isInteger(month) || month < 1 || month > 12) return null;
    if (year === thisYear && month > now.getUTCMonth() + 1) return null;
  }
  return { year, month };
}

export type RetroPeriod = NonNullable<ReturnType<typeof parsePeriod>>;

const periodQuery = (year: number, month?: number | null) =>
  `ano=${year}${month ? `&mes=${month}` : ""}`;

export const retroHref = (
  handle: string,
  year: number,
  month?: number | null,
) => `/u/${handle}/retrospectiva?${periodQuery(year, month)}`;

export const retroPreviewSrc = (
  handle: string,
  year: number,
  month?: number | null,
) => `/u/${handle}/retrospectiva/previa?${periodQuery(year, month)}`;

export function recapSeason(now = today()) {
  const year = now.getUTCFullYear();
  if (now.getUTCMonth() === 0) return year - 1;
  return now.getUTCMonth() === 11 && now.getUTCDate() >= 15 ? year : null;
}
