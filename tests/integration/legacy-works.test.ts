import { describe, expect, it } from "vitest";
import { linkWork } from "@/lib/works";
import { testDb } from "./setup";

let n = 0;

async function oldWork(key: string, titles: string[], author: string) {
  return testDb.work.create({
    data: {
      key,
      title: titles[0],
      author,
      books: {
        create: titles.map((title) => ({
          id: `old-${++n}`,
          title,
          authors: [author],
        })),
      },
    },
  });
}

async function link(title: string, author: string) {
  const book = await testDb.book.create({
    data: { id: `new-${++n}`, title, authors: [author] },
  });
  return linkWork(book);
}

const ARAKAWA = "Hiromu Arakawa";
const MIURA = "Kentaro Miura";

describe("works stored with the old keys", () => {
  it("receive new editions written in any volume spelling", async () => {
    const work = await oldWork(
      "1 berserk volume|miura",
      ["Berserk Volume 1"],
      MIURA,
    );
    for (const title of ["Berserk Vol. 1", "Berserk (v. 1)", "Berserk vol 01"])
      expect(await link(title, MIURA)).toBe(work.id);
    expect(await testDb.work.count()).toBe(1);
  });

  it("receive editions signed with Júnior or Jr.", async () => {
    const work = await oldWork(
      "arado torto|jr",
      ["Torto Arado"],
      "Itamar Vieira Jr.",
    );
    expect(await link("Torto arado", "Itamar Vieira Júnior")).toBe(work.id);
    expect(await link("Torto Arado", "Itamar Vieira Jr.")).toBe(work.id);
  });

  it("do not take a volume when they already mixed volumes", async () => {
    const mixed = await oldWork(
      "alchemist fullmetal|arakawa",
      ["Fullmetal Alchemist (Vol. 1)", "Fullmetal Alchemist (Vol. 2)"],
      ARAKAWA,
    );
    const third = await link("Fullmetal Alchemist (Vol. 3)", ARAKAWA);
    const first = await link("Fullmetal Alchemist (Vol. 1)", ARAKAWA);
    expect(new Set([mixed.id, third, first]).size).toBe(3);
    expect(await link("Fullmetal Alchemist, Volume 3", ARAKAWA)).toBe(third);
  });

  it("keep receiving the only volume they hold", async () => {
    const work = await oldWork(
      "alchemist fullmetal|arakawa",
      ["Fullmetal Alchemist (Vol. 1)"],
      ARAKAWA,
    );
    expect(await link("Fullmetal Alchemist (Volume 1)", ARAKAWA)).toBe(work.id);
    expect(await link("Fullmetal Alchemist (Vol. 3)", ARAKAWA)).not.toBe(
      work.id,
    );
  });

  it("do not take a volume into the work of the whole series", async () => {
    const series = await oldWork("berserk|miura", ["Berserk"], MIURA);
    expect(await link("Berserk Vol. 3", MIURA)).not.toBe(series.id);
    expect(await link("Berserk", MIURA)).toBe(series.id);
  });

  it("group titles made only of stopwords, which had no work", async () => {
    const id = await link("Nós", "Ievguêni Zamiátin");
    expect(id).not.toBeNull();
    expect(await link("NÓS", "Ievguêni Zamiátin")).toBe(id);
  });
});
