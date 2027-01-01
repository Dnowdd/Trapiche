import { dayOf, partialToISO, periodEnd, type Precision } from "./dates";
import { pageFromFraction, type ReadingFormat } from "./progress";

export interface SessionSlot {
  id: string;
  date: Date;
  datePrecision: Precision;
  createdAt: Date;
  pageEnd: number;
}

type CountedSession = SessionSlot & { pages: number };

function lastPossibleDay(s: SessionSlot) {
  if (s.datePrecision === "DAY") return s.date.getTime();
  const end = periodEnd({ date: s.date, precision: s.datePrecision });
  const logged = Math.max(s.date.getTime(), dayOf(s.createdAt).getTime());
  return Math.min(end.getTime(), logged);
}

export function sortSessions<T extends SessionSlot>(sessions: T[]) {
  return [...sessions].sort(
    (a, b) =>
      lastPossibleDay(a) - lastPossibleDay(b) ||
      a.createdAt.getTime() - b.createdAt.getTime(),
  );
}

export function startPageOf(
  pageEnd: number,
  previousEnd: number,
  currentPage: number,
) {
  return [currentPage, previousEnd].find((p) => p <= pageEnd) ?? pageEnd;
}

const slotKey = (s: SessionSlot | null) => (s ? `${s.id}:${s.pageEnd}` : "");

export function recountPages(
  before: CountedSession[],
  after: (SessionSlot & { startPage?: number })[],
) {
  const jumps = new Map<string, number>();
  const followed = new Map<string, string>();
  let previous: SessionSlot | null = null;
  for (const s of sortSessions(before)) {
    const start = s.pageEnd - s.pages;
    if (s.pages > 0 && start !== (previous?.pageEnd ?? 0))
      jumps.set(s.id, start);
    followed.set(s.id, slotKey(previous));
    previous = s;
  }

  const pages = new Map<string, number>();
  previous = null;
  for (const s of sortSessions(after)) {
    const end: number = previous?.pageEnd ?? 0;
    const jump = s.startPage ?? jumps.get(s.id);
    const samePrevious = followed.get(s.id) === slotKey(previous);
    const from =
      s.startPage ??
      (jump == null ? end : samePrevious ? jump : Math.max(jump, end));
    pages.set(s.id, Math.max(0, s.pageEnd - from));
    previous = s;
  }
  return pages;
}

export function rescalePages(
  sessions: (CountedSession & { progressEnd: number | null })[],
  from: number,
  to: number,
) {
  const scaled = new Map<string, { pageEnd: number; pages: number }>();
  let previous = { was: 0, is: 0 };
  for (const s of sortSessions(sessions)) {
    const start = s.pageEnd - s.pages;
    const pageEnd =
      s.progressEnd == null ? s.pageEnd : pageFromFraction(s.progressEnd, to);
    const startsAt =
      start === previous.was
        ? previous.is
        : s.progressEnd == null
          ? start
          : Math.round((start * to) / from);
    scaled.set(s.id, { pageEnd, pages: Math.max(0, pageEnd - startsAt) });
    previous = { was: s.pageEnd, is: pageEnd };
  }
  return scaled;
}

export interface EditableSession {
  id: string;
  date: string;
  format: ReadingFormat;
  pageEnd: number;
  percent: number | null;
  audioPosition: number | null;
  minutes: number;
  note: string | null;
}

export function editableSession(
  s: {
    id: string;
    date: Date;
    datePrecision: Precision;
    format: ReadingFormat;
    pageEnd: number;
    progressEnd: number | null;
    minutes: number;
    note: string | null;
  },
  audioLength: number | null,
): EditableSession {
  return {
    id: s.id,
    date: partialToISO(s.date, s.datePrecision),
    format: s.format,
    pageEnd: s.pageEnd,
    percent:
      s.progressEnd != null ? Math.round(s.progressEnd * 1000) / 10 : null,
    audioPosition:
      s.progressEnd != null && audioLength
        ? Math.round(s.progressEnd * audioLength)
        : null,
    minutes: s.minutes,
    note: s.note,
  };
}
