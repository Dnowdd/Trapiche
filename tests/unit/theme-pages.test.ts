import { describe, expect, it } from "vitest";
import { getCatalog } from "@/app/catalog";
import { clipLines, fitBox } from "@/lib/og";
import {
  findThemePage,
  neighborThemes,
  THEME_INK,
  THEME_PAGES,
  themePaper,
} from "@/lib/theme-pages";
import { THEME_SCENES } from "@/lib/theme-scenes";

const SMALLEST_PAGE = 8;

describe("theme pages", () => {
  it("have enough books to be worth opening", () => {
    for (const theme of THEME_PAGES)
      expect(
        getCatalog().filter(theme.has).length,
        theme.slug,
      ).toBeGreaterThanOrEqual(SMALLEST_PAGE);
  });

  it("have their own name, title, intro and drawing", () => {
    for (const key of ["name", "title", "intro"] as const)
      expect(new Set(THEME_PAGES.map((t) => t[key])).size).toBe(
        THEME_PAGES.length,
      );
    const scenes = THEME_PAGES.map((t) =>
      THEME_SCENES[t.slug]("#fff", THEME_INK),
    );
    expect(new Set(scenes).size).toBe(THEME_PAGES.length);
    for (const scene of scenes) expect(scene).not.toMatch(/NaN|undefined/);
  });

  it("call a book short only when its page count says so", () => {
    const short = getCatalog().filter(findThemePage("livros-curtos")!.has);
    expect(short.every((b) => b.pages > 0 && b.pages <= 150)).toBe(true);
  });

  it("suggest other themes, going around the end of the list", () => {
    const last = THEME_PAGES.at(-1)!;
    const next = neighborThemes(last.slug, 6);
    expect(next).toHaveLength(6);
    expect(next[0]).toBe(THEME_PAGES[0]);
    expect(next).not.toContain(last);
  });

  it("never put two booklets of the same color side by side", () => {
    THEME_PAGES.slice(1).forEach((theme, i) =>
      expect(themePaper(theme.slug)).not.toBe(themePaper(THEME_PAGES[i].slug)),
    );
  });
});

describe("the text of a quote image", () => {
  const SIZES = [140, 96, 66, 45, 35];

  it("keeps line breaks and ends a cut text at a word", () => {
    expect(clipLines("um  verso \n outro\n\n\n\nfim", 100)).toBe(
      "um verso\noutro\n\nfim",
    );
    expect(clipLines("mais galante, e mais novo", 16)).toBe("mais galante…");
  });

  it("shrinks long texts and never breaks a verse that can fit whole", () => {
    const size = (text: string) => fitBox(text, 900, 800, 1.24, SIZES);
    expect(size("Viver é muito perigoso.")).toBe(140);
    expect(size("palavra ".repeat(60))).toBeLessThan(66);
    const verse = "Que a brisa do Brasil beija e balança,";
    expect(size(`${verse}\n${verse}`)).toBe(45);
  });
});
