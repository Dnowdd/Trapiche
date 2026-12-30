import { describe, expect, it } from "vitest";
import { isFounder } from "@/lib/founder";

describe("isFounder", () => {
  it("includes everyone while it is open", () => {
    expect(isFounder(new Date("2099-01-01"), null)).toBe(true);
  });

  it("keeps who joined before it closed and leaves out who came later", () => {
    const closed = new Date("2027-06-01T00:00:00Z");
    expect(isFounder(new Date("2027-05-31T23:59:59Z"), closed)).toBe(true);
    expect(isFounder(closed, closed)).toBe(false);
  });
});
