import { afterEach, describe, expect, it } from "vitest";
import { dailyReaderTokens, dailyTokenBudget } from "@/lib/assistant/config";
import { fitOutput, inOrder } from "@/lib/assistant/limits";

describe("tool output size", () => {
  it("keeps small outputs untouched", () => {
    expect(fitOutput({ books: [1, 2] }, 100)).toBe('{"books":[1,2]}');
  });

  it("drops items from the longest list and says so", () => {
    const json = fitOutput(
      { total: 90, reviews: Array(90).fill("a".repeat(100)), quotes: ["b"] },
      2000,
    );
    expect(json.length).toBeLessThanOrEqual(2000);
    const output = JSON.parse(json);
    expect(output).toMatchObject({ total: 90, truncated: true, quotes: ["b"] });
    expect(output.reviews.length).toBeGreaterThan(5);
  });

  it("still returns valid JSON when there is no list to cut", () => {
    const json = fitOutput({ synopsis: '"'.repeat(5000) }, 1000);
    expect(json.length).toBeLessThanOrEqual(1000);
    expect(JSON.parse(json).truncated).toBe(true);
  });
});

describe("parallel tools", () => {
  it("keeps the order and respects the concurrency", async () => {
    let running = 0;
    let peak = 0;
    const results = await inOrder([30, 5, 20, 1, 10, 2], 4, async (ms, i) => {
      peak = Math.max(peak, ++running);
      await new Promise((resolve) => setTimeout(resolve, ms));
      running--;
      return i;
    });
    expect(results).toEqual([0, 1, 2, 3, 4, 5]);
    expect(peak).toBe(4);
  });
});

describe("daily limit for one reader", () => {
  afterEach(() => {
    delete process.env.ASSISTANT_DAILY_TOKEN_BUDGET;
  });

  it("fits a full day of typical messages and a fraction of the site", () => {
    expect(dailyReaderTokens()).toBeGreaterThanOrEqual(40 * 15_000);
    expect(dailyReaderTokens()).toBeLessThanOrEqual(dailyTokenBudget() / 5);
  });

  it("shrinks with the site budget and survives an unlimited one", () => {
    process.env.ASSISTANT_DAILY_TOKEN_BUDGET = "1000000";
    expect(dailyReaderTokens()).toBe(200_000);
    process.env.ASSISTANT_DAILY_TOKEN_BUDGET = "0";
    expect(dailyReaderTokens()).toBe(800_000);
  });
});
