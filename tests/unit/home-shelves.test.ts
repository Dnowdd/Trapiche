import { describe, expect, it } from "vitest";
import { getCatalog } from "@/app/catalog";
import { shelvesOfDay } from "@/lib/home-shelves";

const DAY = "2026-12-30";
const headings = (day: string, author?: string) =>
  shelvesOfDay(
    author ? [{ title: "Qualquer", author, categories: [], weight: 1 }] : [],
    getCatalog(),
    day,
  ).map((s) => s.heading);

describe("theme shelves of the home", () => {
  it("have enough authors to fill a row with at most two books each", () => {
    for (const { heading, books } of shelvesOfDay([], getCatalog(), DAY)) {
      const perAuthor = Map.groupBy(books, (b) => b.author);
      const usable = [...perAuthor.values()].reduce(
        (sum, list) => sum + Math.min(2, list.length),
        0,
      );
      expect(usable, heading).toBeGreaterThanOrEqual(8);
    }
  });

  it("stay the same through the day and change on the next ones", () => {
    expect(headings(DAY)).toEqual(headings(DAY));
    const firsts = Array.from({ length: 10 }, (_, i) =>
      headings(`2027-01-${10 + i}`)
        .slice(0, 4)
        .join(),
    );
    expect(new Set(firsts).size).toBeGreaterThan(5);
  });

  it("bring the reader's own themes to the front", () => {
    for (let i = 0; i < 10; i++)
      expect(
        headings(`2027-01-${10 + i}`, "Raphael Montes").slice(0, 4),
      ).toContain("Suspense, crime e terror");
  });
});
