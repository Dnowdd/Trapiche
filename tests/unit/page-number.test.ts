import { describe, expect, it } from "vitest";
import { MAX_PAGE, parsePageNumber } from "@/lib/page-number";

describe("page numbers", () => {
  it("accepts whole numbers up to the limit", () => {
    expect(parsePageNumber("1")).toBe(1);
    expect(parsePageNumber(String(MAX_PAGE))).toBe(MAX_PAGE);
    expect(parsePageNumber("100", 100)).toBe(100);
  });

  it("refuses anything a query cannot use", () => {
    for (const raw of [
      "0",
      "-1",
      "1.5",
      "1e300",
      "abc",
      "",
      "99999999999999999999",
      String(MAX_PAGE + 1),
      undefined,
      ["1", "2"],
    ])
      expect(parsePageNumber(raw)).toBeNull();
    expect(parsePageNumber("101", 100)).toBeNull();
  });
});
