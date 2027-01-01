import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { longestWord } from "@/lib/cover-title";
import { withoutPromo } from "@/lib/editions";
import {
  parsePeriod,
  recapSeason,
  retroHref,
  retroPreviewSrc,
} from "@/lib/recap";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("recapSeason", () => {
  it("covers this year from mid December and last year through January", () => {
    expect(recapSeason(day("2026-12-14"))).toBeNull();
    expect(recapSeason(day("2026-12-15"))).toBe(2026);
    expect(recapSeason(day("2026-12-31"))).toBe(2026);
    expect(recapSeason(day("2027-01-01"))).toBe(2026);
    expect(recapSeason(day("2027-01-31"))).toBe(2026);
    expect(recapSeason(day("2027-02-01"))).toBeNull();
  });
});

describe("parsePeriod", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-03-10T15:00:00.000Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("accepts years and months that already started", () => {
    expect(parsePeriod(2026)).toEqual({ year: 2026, month: undefined });
    expect(parsePeriod(2026, 3)).toEqual({ year: 2026, month: 3 });
    expect(parsePeriod(2025, 12)).toEqual({ year: 2025, month: 12 });
  });

  it("refuses the future and nonsense", () => {
    expect(parsePeriod(2027)).toBeNull();
    expect(parsePeriod(2026, 4)).toBeNull();
    expect(parsePeriod(2026, 0)).toBeNull();
    expect(parsePeriod(2025, 13)).toBeNull();
    expect(parsePeriod(1899)).toBeNull();
    expect(parsePeriod(2025.5)).toBeNull();
  });

  it("changes year at midnight in São Paulo, not in UTC", () => {
    vi.setSystemTime(new Date("2027-01-01T02:59:00.000Z"));
    expect(parsePeriod(2027)).toBeNull();
    vi.setSystemTime(new Date("2027-01-01T03:00:00.000Z"));
    expect(parsePeriod(2027)).toEqual({ year: 2027, month: undefined });
  });
});

describe("recap links", () => {
  it("always name the period, so a shared link keeps its year", () => {
    expect(retroHref("marina", 2026)).toBe("/u/marina/retrospectiva?ano=2026");
    expect(retroPreviewSrc("marina", 2026, 3)).toBe(
      "/u/marina/retrospectiva/previa?ano=2026&mes=3",
    );
  });
});

describe("drawn cover titles", () => {
  it("measure the longest word, breaking at spaces and hyphens", () => {
    expect(longestWord("Torto arado")).toBe(5);
    expect(longestWord("Otorrinolaringologia básica")).toBe(20);
    expect(longestWord("Guarda-chuva")).toBe(6);
    expect(longestWord("")).toBe(1);
  });
});

describe("withoutPromo", () => {
  it("drops the award or best-seller line some stores add to the title", () => {
    expect(
      withoutPromo("Chupim | Altamente recomendável pela FNLIJ 2026"),
    ).toBe("Chupim");
    expect(withoutPromo("Torto arado (vencedor do prêmio Jabuti)")).toBe(
      "Torto arado",
    );
  });

  it("keeps titles without a promo as they are", () => {
    expect(withoutPromo("Torto arado")).toBe("Torto arado");
    expect(withoutPromo("Do autor ao leitor")).toBe("Do autor ao leitor");
  });
});
