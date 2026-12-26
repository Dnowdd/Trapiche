import { beforeEach, describe, expect, it } from "vitest";
import { removeBookFromSeries, setBookSeries } from "@/lib/actions/series";
import { getBookSeries, getSeriesPage } from "@/lib/queries/series";
import { autoLinkSeries } from "@/lib/series";
import { expiredTags, testDb } from "./setup";

async function book(id: string) {
  const work = await testDb.work.create({ data: { key: id, title: id } });
  await testDb.book.create({
    data: { id, title: id, authors: ["Ana"], workId: work.id },
  });
  return work.id;
}

const put = (id: string, name: string, position = 1) =>
  setBookSeries(id, { name, position });

const names = async () =>
  (await testDb.series.findMany({ orderBy: { slug: "asc" } })).map(
    (s) => s.name,
  );

beforeEach(async () => {
  await testDb.user.update({
    where: { id: "user-test" },
    data: { isAdmin: true },
  });
  await Promise.all(["um", "dois", "tres"].map(book));
});

describe("moving a book between series", () => {
  it("expires both series and the books that show them", async () => {
    await put("um", "Beta", 1);
    await put("dois", "Beta", 2);
    await put("tres", "Alfa", 1);
    expiredTags.clear();
    expect((await put("um", "Alfa", 2)).ok).toBe(true);
    for (const tag of [
      "series:alfa",
      "series:beta",
      "book:um",
      "book:dois",
      "book:tres",
    ])
      expect(expiredTags).toContain(tag);
    expect((await getSeriesPage("beta", null))?.total).toBe(1);
  });

  it("drops a series left without books", async () => {
    await put("um", "Alfa");
    expiredTags.clear();
    await put("um", "Beta");
    expect(await names()).toEqual(["Beta"]);
    expect(expiredTags).toContain("series:alfa");

    expiredTags.clear();
    await removeBookFromSeries("um");
    expect(await names()).toEqual([]);
    expect(expiredTags).toContain("series:beta");
  });

  it("lets an admin fix accents and case, but never the automatic link", async () => {
    const workId = await book("quatro");
    await put("um", "auditoria serie", 1);
    await put("um", "Auditória Série", 1);
    expect(await names()).toEqual(["Auditória Série"]);

    await autoLinkSeries({
      workId,
      seriesName: "AUDITORIA SERIE",
      seriesPosition: 2,
    });
    expect(await names()).toEqual(["Auditória Série"]);
    expect((await getSeriesPage("auditoria-serie", null))?.total).toBe(2);
  });

  it("saves nothing when the description is too long", async () => {
    await put("um", "Alfa");
    const res = await setBookSeries("um", {
      name: "Beta",
      position: 1,
      description: "x".repeat(1001),
    });
    expect(res.ok).toBe(false);
    expect(await names()).toEqual(["Alfa"]);
  });

  it("still prefers the edition on more shelves", async () => {
    const workId = await book("quatro");
    await testDb.book.create({
      data: { id: "popular", title: "Popular", authors: ["Ana"], workId },
    });
    await put("popular", "Alfa");
    await testDb.userBook.create({
      data: { userId: "user-test", bookId: "popular", status: "READ" },
    });
    const page = await getSeriesPage("alfa", null);
    expect(page?.items[0].book.id).toBe("popular");
    const card = await getBookSeries("quatro", null);
    expect(card?.empty === false && card.current?.book.id).toBe("quatro");
  });
});
