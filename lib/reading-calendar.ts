import { addDays, dayFromISO, toISODay } from "./dates";

export interface CalendarDay {
  iso: string;
  date: Date;
  minutes: number;
  future: boolean;
}

export interface CalendarWeek {
  days: (CalendarDay | null)[];
  month: number | null;
}

export type CalendarRange = "recent" | number;

const LABEL_ROOM = 3;

function bounds(range: CalendarRange, today: string): [Date, Date] {
  if (range !== "recent")
    return [new Date(Date.UTC(range, 0, 1)), new Date(Date.UTC(range, 11, 31))];
  const end = dayFromISO(today);
  const start = new Date(end);
  start.setUTCFullYear(start.getUTCFullYear() - 1);
  return [addDays(start, 1), end];
}

export function calendarWeeks(
  range: CalendarRange,
  minutesByDay: Record<string, number>,
  today: string,
): CalendarWeek[] {
  const [start, end] = bounds(range, today);
  const days: (CalendarDay | null)[] = Array.from(
    { length: start.getUTCDay() },
    () => null,
  );
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const iso = toISODay(date);
    days.push({
      iso,
      date,
      minutes: minutesByDay[iso] ?? 0,
      future: iso > today,
    });
  }
  const weeks: CalendarWeek[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const week = days.slice(i, i + 7);
    const first = week.find((d) => d?.date.getUTCDate() === 1);
    weeks.push({
      days: week,
      month: first ? first.date.getUTCMonth() : null,
    });
  }
  const labelled = weeks.findIndex((w) => w.month !== null);
  if (labelled >= LABEL_ROOM) weeks[0].month = start.getUTCMonth();
  return weeks;
}
