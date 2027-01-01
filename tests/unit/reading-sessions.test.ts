import { describe, expect, it } from "vitest";
import {
  recountPages,
  rescalePages,
  sortSessions,
  startPageOf,
} from "@/lib/reading-sessions";
import { dayFromISO } from "@/lib/dates";

type Precision = "DAY" | "MONTH" | "YEAR";

const session = (
  id: string,
  day: string,
  pageEnd: number,
  pages: number,
  options: { logged?: string; precision?: Precision } = {},
) => ({
  id,
  date: dayFromISO(day),
  datePrecision: options.precision ?? ("DAY" as Precision),
  createdAt: new Date(`${options.logged ?? day}T15:00:00Z`),
  pageEnd,
  pages,
});

const count = (
  before: ReturnType<typeof session>[],
  after: Parameters<typeof recountPages>[1],
) => Object.fromEntries(recountPages(before, after));

describe("sortSessions", () => {
  it("puts partial dates at the end of their period, never after they were logged", () => {
    const ordered = sortSessions([
      session("year", "2026-01-01", 200, 0, {
        precision: "YEAR",
        logged: "2026-12-14",
      }),
      session("dec-20", "2026-12-20", 260, 0),
      session("dec-10", "2026-12-10", 50, 0),
      session("nov", "2026-11-01", 20, 0, {
        precision: "MONTH",
        logged: "2026-12-12",
      }),
    ]);
    expect(ordered.map((s) => s.id)).toEqual([
      "nov",
      "dec-10",
      "year",
      "dec-20",
    ]);
  });
});

describe("startPageOf", () => {
  it("starts from the current progress and falls back to the last session", () => {
    expect(startPageOf(160, 300, 130)).toBe(130);
    expect(startPageOf(120, 100, 150)).toBe(100);
    expect(startPageOf(80, 100, 150)).toBe(80);
    expect(startPageOf(80, 0, 100)).toBe(0);
  });
});

describe("recountPages", () => {
  const dec10 = session("a", "2026-12-10", 50, 50);
  const dec14 = session("c", "2026-12-14", 150, 100);

  it("splits the pages of the next session when one is logged in between", () => {
    const dec12 = session("b", "2026-12-12", 100, 0, { logged: "2026-12-15" });
    expect(count([dec10, dec14], [dec10, dec14, dec12])).toEqual({
      a: 50,
      b: 50,
      c: 50,
    });
  });

  it("gives the pages back when a session in the middle is deleted", () => {
    const dec12 = session("b", "2026-12-12", 100, 50);
    const next = { ...dec14, pages: 50 };
    expect(count([dec10, dec12, next], [dec10, next])).toEqual({
      a: 50,
      c: 100,
    });
  });

  it("follows a corrected page even when the next session was stuck at zero", () => {
    const wrong = session("a", "2026-12-10", 300, 300);
    const stuck = session("b", "2026-12-11", 160, 0);
    expect(count([wrong, stuck], [{ ...wrong, pageEnd: 130 }, stuck])).toEqual({
      a: 130,
      b: 30,
    });
  });

  it("keeps the start chosen by a manual progress change", () => {
    const first = session("a", "2026-12-10", 120, 20);
    const second = session("b", "2026-12-12", 150, 30);
    expect(
      count([first, second], [{ ...first, pageEnd: 130 }, second]),
    ).toEqual({ a: 30, b: 20 });

    const wrong = session("a", "2026-12-10", 300, 300);
    const corrected = session("b", "2026-12-11", 160, 30);
    const later = session("c", "2026-12-12", 200, 40);
    expect(count([wrong, corrected, later], [corrected, later])).toEqual({
      b: 30,
      c: 40,
    });
  });

  it("uses the given start page for a new session", () => {
    const next = {
      ...session("b", "2026-12-16", 220, 0),
      startPage: 200,
    };
    expect(count([dec10], [dec10, next])).toEqual({ a: 50, b: 20 });
  });
});

describe("a new total of pages", () => {
  const at = (
    id: string,
    day: string,
    pageEnd: number,
    pages: number,
    progressEnd: number | null,
  ) => ({ ...session(id, day, pageEnd, pages), progressEnd });

  it("moves the sessions kept as a share of the book and leaves pages alone", () => {
    const scaled = rescalePages(
      [
        at("a", "2026-01-01", 67, 67, 1 / 3),
        at("b", "2026-01-02", 100, 33, 0.5),
        at("c", "2026-01-03", 140, 20, null),
      ],
      200,
      1300,
    );
    expect(scaled.get("a")).toEqual({ pageEnd: 433, pages: 433 });
    expect(scaled.get("b")).toEqual({ pageEnd: 650, pages: 217 });
    expect(scaled.get("c")).toEqual({ pageEnd: 140, pages: 20 });
  });
});
