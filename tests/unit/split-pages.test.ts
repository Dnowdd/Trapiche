import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPLIT_PAGES } from "@/lib/split-pages";

const pagesIn = (root: string) =>
  readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith("page.tsx"))
    .map((f) =>
      `/${f.replace(/\/?page\.tsx$/, "")}`.replace(/\[(\w+)\]/g, ":$1"),
    )
    .sort();

describe("split pages", () => {
  it("has a visitor and a logged-in version of each page", () => {
    const expected = [...SPLIT_PAGES].sort();
    expect(pagesIn("app/(visitor)")).toEqual(expected);
    expect(pagesIn("app/(public)/logado")).toEqual(expected);
  });
});
