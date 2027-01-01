import { describe, expect, it } from "vitest";
import { calendarWeeks } from "@/lib/reading-calendar";

const TODAY = "2027-01-01";
const daysOf = (...args: Parameters<typeof calendarWeeks>) =>
  calendarWeeks(...args)
    .flatMap((w) => w.days)
    .filter((d) => d !== null);

describe("the reading calendar", () => {
  it("looks back twelve months, so January is not an empty page", () => {
    const days = daysOf("recent", { "2026-06-10": 40 }, TODAY);
    expect(days).toHaveLength(365);
    expect(days[0].iso).toBe("2026-01-02");
    expect(days.at(-1)!.iso).toBe(TODAY);
    expect(days.some((d) => d.future)).toBe(false);
    expect(days.find((d) => d.iso === "2026-06-10")!.minutes).toBe(40);
  });

  it("shows a whole year, with the days to come marked", () => {
    const days = daysOf(2027, {}, TODAY);
    expect(days).toHaveLength(365);
    expect(days.filter((d) => !d.future).map((d) => d.iso)).toEqual([TODAY]);
  });

  it("starts every column on a Sunday and survives a leap day", () => {
    const weeks = calendarWeeks("recent", {}, "2028-02-29");
    for (const { days } of weeks.slice(1))
      expect(days[0]!.date.getUTCDay()).toBe(0);
    expect(weeks.at(-1)!.days.at(-1)!.iso).toBe("2028-02-29");
  });

  it("names a month in the column where it begins", () => {
    const named = (range: "recent" | number, today: string) =>
      calendarWeeks(range, {}, today).flatMap((w) =>
        w.month === null ? [] : [w.month],
      );
    expect(named(2026, TODAY)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(named("recent", TODAY)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0,
    ]);
  });
});
