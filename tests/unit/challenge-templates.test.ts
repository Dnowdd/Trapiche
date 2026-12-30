import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FORMATS,
  isTimeless,
  LANGUAGES,
  periodEndISO,
  templateOf,
  TEMPLATES,
  TIERS,
  tierOf,
  TROPHIES,
  trophyOf,
} from "@/lib/challenges";

describe("periodEndISO", () => {
  it("includes the first day and clamps short months", () => {
    expect(periodEndISO("2026-12-28", "week")).toBe("2027-01-03");
    expect(periodEndISO("2026-12-28", "month")).toBe("2027-01-27");
    expect(periodEndISO("2027-01-31", "month")).toBe("2027-02-27");
    expect(periodEndISO("2027-01-01", "year")).toBe("2027-12-31");
  });
});

describe("templates", () => {
  it("have unique ids, titles and trophies, and values the server accepts", () => {
    for (const key of ["id", "title", "trophy"] as const)
      expect(new Set(TEMPLATES.map((t) => t[key])).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) {
      expect(t.title.length).toBeLessThanOrEqual(80);
      if (t.kind === "LANGUAGE") expect(LANGUAGES).toHaveProperty(t.value!);
      if (t.kind === "FORMAT") expect(FORMATS).toHaveProperty(t.value!);
    }
  });

  it("are recognized from a saved challenge", () => {
    const [t] = TEMPLATES;
    expect(templateOf({ ...t })?.id).toBe(t.id);
    expect(templateOf({ ...t, title: "Outro nome" })).toBeUndefined();
    expect(trophyOf({ title: "Meu", kind: "ANY", value: null })).toBe("helm");
    expect(trophyOf({ title: "Meu", kind: "FORMAT", value: "EBOOK" })).toBe(
      "ereader",
    );
  });

  it("only have no deadline in the author seasons", () => {
    for (const t of TEMPLATES) {
      expect(isTimeless(t)).toBe(t.kind === "AUTHOR");
      expect(new Set(t.levels.map((l) => l.period === null)).size).toBe(1);
    }
    expect(
      isTimeless({ title: "Meu", kind: "AUTHOR", value: "Jorge Amado" }),
    ).toBe(false);
  });

  it("give bronze, silver and gold in order of difficulty", () => {
    for (const t of TEMPLATES)
      expect(t.levels.map((l) => tierOf({ ...t, target: l.target }))).toEqual([
        ...TIERS,
      ]);
    const custom = { title: "Meu", kind: "ANY", value: null };
    expect(tierOf({ ...custom, target: 1 })).toBe("bronze");
    expect(tierOf({ ...custom, target: 12 })).toBe("gold");
    expect(tierOf({ ...TEMPLATES[1], target: 1 })).toBe("bronze");
  });
});

describe("trophy sheets", () => {
  it.each(["color", "ghost"])("%s keeps the order used by the app", (sheet) => {
    const svg = readFileSync(`public/trophies/${sheet}.svg`, "utf8");
    const ids = [...svg.matchAll(/<g id="(\w+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([...TROPHIES]);
  });
});
