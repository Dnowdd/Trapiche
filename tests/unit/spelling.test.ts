import { describe, expect, it } from "vitest";
import { correctQuery, prefixQuery } from "@/lib/spelling";

const KNOWN = [
  "Dom Casmurro Machado de Assis",
  "Torto Arado Itamar Vieira Junior",
  "Capitães da Areia Jorge Amado",
  "Grande sertão: veredas João Guimarães Rosa",
];

describe("spelling correction", () => {
  it.each([
    ["Dom Casmuro", "dom casmurro"],
    ["tortto arado", "torto arado"],
    ["CAPITAES DA AERIA", "capitães da areia"],
    ["machdo de assis", "machado de assis"],
    ["grande sert", "grande sertão"],
    ["casmuro machado", "casmurro machado"],
  ])("fixes %s", (typed, fixed) => {
    expect(correctQuery(typed, KNOWN)).toBe(fixed);
  });

  it.each(["dom casmurro", "capitaes da areia", "receitas de bolo", "dom", ""])(
    "leaves %j alone",
    (typed) => {
      expect(correctQuery(typed, KNOWN)).toBeNull();
    },
  );

  it("picks the right book among unrelated ones", () => {
    expect(
      correctQuery("harry poter", [
        "Think and Grow Rich Napoleon Hill",
        "Harry Potter and the Chamber of Secrets J. K. Rowling",
        "Othello William Shakespeare",
      ]),
    ).toBe("harry potter");
  });

  it("searches long words by how they begin", () => {
    expect(prefixQuery("Dom Casmuro")).toBe("casm*");
    expect(prefixQuery("tortto arado")).toBe("tort* ara*");
    expect(prefixQuery('a "e" OR *')).toBe("");
  });
});
