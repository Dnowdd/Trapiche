import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { drawOfDay } = await import("@/lib/home-picks");

const ids = Array.from({ length: 100 }, (_, i) => `pick-${i}`);

describe("draw of the day", () => {
  it("stays the same all day, whatever the order of the picks", () => {
    const today = drawOfDay(ids, 6, "2026-12-30");
    expect(today).toHaveLength(6);
    expect(new Set(today).size).toBe(6);
    expect(drawOfDay(ids.toReversed(), 6, "2026-12-30")).toEqual(today);
  });

  it("changes from one day to the next and reaches every pick", () => {
    const seen = new Set<string>();
    for (let day = 0; day < 365; day++) {
      const date = new Date(Date.UTC(2027, 0, 1 + day))
        .toISOString()
        .slice(0, 10);
      drawOfDay(ids, 6, date).forEach((id) => seen.add(id));
    }
    expect(drawOfDay(ids, 6, "2026-12-31")).not.toEqual(
      drawOfDay(ids, 6, "2026-12-30"),
    );
    expect(seen.size).toBe(100);
  });

  it("shows everything when there are few picks", () => {
    expect(drawOfDay(["a", "b"], 6, "2026-12-30").toSorted()).toEqual([
      "a",
      "b",
    ]);
  });
});
