import { describe, expect, it } from "vitest";
import { searchCities } from "@/lib/cities";

describe("city suggestions", () => {
  it("finds Brazilian towns without accents, biggest first", async () => {
    expect((await searchCities("sao pau"))[0]).toBe("São Paulo, SP");
    expect((await searchCities("recife"))[0]).toBe("Recife, PE");
    expect(await searchCities("RECIFE pe")).toContain("Recife, PE");
  });

  it("knows the world by its Portuguese and its local name", async () => {
    expect((await searchCities("lisboa"))[0]).toBe("Lisboa, Portugal");
    expect(await searchCities("london")).toContain("Londres, Reino Unido");
    expect((await searchCities("nova york"))[0]).toBe(
      "Nova York, Estados Unidos",
    );
    expect(await searchCities("nova iorque")).toContain(
      "Nova York, Estados Unidos",
    );
  });

  it("matches a later word after the names that start with it", async () => {
    const found = await searchCities("janeiro");
    expect(found).toContain("Rio de Janeiro, RJ");
  });

  it("returns few names that fit the profile, and nothing for noise", async () => {
    const found = await searchCities("sa");
    expect(found).toHaveLength(8);
    expect(new Set(found).size).toBe(8);
    expect(found.every((c) => c.length <= 60 && !c.includes("|"))).toBe(true);
    expect(await searchCities("a")).toEqual([]);
    expect(await searchCities("||")).toEqual([]);
    expect(await searchCities("zzzzqq")).toEqual([]);
  });
});
