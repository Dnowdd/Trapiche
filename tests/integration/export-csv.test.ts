import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/me/export.csv/route";
import { mapRows, parseCsv } from "@/lib/import/csv";
import { testDb, viewer } from "./setup";

const userId = "user-test";

async function exported() {
  const table = parseCsv(await (await GET()).text());
  return { table, rows: mapRows(table).rows };
}

async function editions() {
  const work = await testDb.work.create({
    data: { key: "rio tudo|madeira", title: "Tudo é rio" },
  });
  await testDb.book.update({
    where: { id: "book-1" },
    data: { workId: work.id },
  });
  await testDb.book.create({
    data: {
      id: "book-2",
      title: "Tudo é rio (bolso)",
      authors: ["Carla Madeira"],
      workId: work.id,
    },
  });
}

describe("csv export", () => {
  it("requires a session", async () => {
    viewer.id = null;
    expect((await GET()).status).toBe(401);
  });

  it("finds the review written on another edition, once", async () => {
    await editions();
    await testDb.userBook.create({
      data: { userId, bookId: "book-2", status: "READ" },
    });
    await testDb.review.create({
      data: { userId, bookId: "book-1", rating: 4, text: "Lindo" },
    });
    const { rows } = await exported();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "Tudo é rio (bolso)",
      rating: 4,
      review: "Lindo",
    });
  });

  it("includes rated books that are not on the shelf", async () => {
    await testDb.userBook.create({ data: { userId, bookId: "book-1" } });
    await testDb.review.create({
      data: { userId, bookId: "book-1", rating: 5, text: "=1+1" },
    });
    const { table, rows } = await exported();
    expect(table[1]).toContain("'=1+1");
    expect(rows[0]).toMatchObject({ shelf: "READ", rating: 5, review: "=1+1" });
  });

  it("exports the latest reading with its precision", async () => {
    await testDb.userBook.create({
      data: { userId, bookId: "book-1", status: "READ" },
    });
    const reading = { userId, bookId: "book-1", status: "FINISHED" as const };
    await testDb.reading.createMany({
      data: [
        { ...reading, number: 1, endedAt: new Date("2019-05-02") },
        {
          ...reading,
          number: 2,
          endedAt: new Date("2021-01-01"),
          endPrecision: "YEAR",
        },
      ],
    });
    const { table, rows } = await exported();
    expect(rows[0].dateRead).toBe("2021");
    expect(table[1].at(-1)).toBe("2");
  });
});
