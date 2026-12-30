import { beforeEach, describe, expect, it } from "vitest";
import { setHomePick } from "@/lib/actions/admin";
import { HOME_PICKS_MAX, type PickKind } from "@/lib/home-picks";
import { countPicks, getCandidates } from "@/lib/queries/curation";
import { getHomeBooks, getHomeLists, getHomeReviews } from "@/lib/queries/home";
import { expiredTags, testDb, viewer } from "./setup";

const READERS = 9;

beforeEach(async () => {
  const now = new Date();
  await testDb.user.update({
    where: { id: "user-test" },
    data: { isAdmin: true },
  });
  await testDb.user.createMany({
    data: Array.from({ length: READERS }, (_, i) => ({
      id: `r${i}`,
      name: `Leitor ${i}`,
      email: `r${i}@example.com`,
      emailVerified: true,
      handle: `leitor${i}`,
      createdAt: now,
      updatedAt: now,
    })),
  });
  await testDb.review.createMany({
    data: Array.from({ length: READERS }, (_, i) => ({
      id: `review-${i}`,
      userId: `r${i}`,
      bookId: "book-1",
      rating: 4,
      text: `Texto ${i}`,
      createdAt: new Date(now.getTime() - i * 60_000),
    })),
  });
  await testDb.list.createMany({
    data: Array.from({ length: 4 }, (_, i) => ({
      id: `list-${i}`,
      ownerId: `r${i}`,
      title: `Lista ${i}`,
    })),
  });
  await testDb.listItem.createMany({
    data: Array.from({ length: 4 }, (_, i) => ({
      listId: `list-${i}`,
      bookId: "book-1",
    })),
  });
});

const pick = (kind: PickKind, id: string, on = true) =>
  setHomePick(kind, id, on);
const reviewIds = async () => (await getHomeReviews()).map((r) => r.id);
const listed = (kind: PickKind, picked = false, query = "") =>
  getCandidates({ kind, picked, query, page: 0 });

describe("home curation", () => {
  it("is only for admins", async () => {
    viewer.id = "r1";
    expect((await pick("review", "review-8")).ok).toBe(false);
    viewer.id = null;
    expect((await pick("review", "review-8")).ok).toBe(false);
    expect(await testDb.homePick.count()).toBe(0);
  });

  it("stays automatic until something is selected", async () => {
    expect(await reviewIds()).toEqual(
      [0, 1, 2, 3, 4, 5].map((i) => `review-${i}`),
    );
    expect((await getHomeBooks()).curated).toBe(false);
    expect((await pick("review", "review-8")).ok).toBe(true);
    expect(await reviewIds()).toEqual(["review-8"]);
    expect(expiredTags).toContain("home");
    expect((await pick("review", "review-8", false)).ok).toBe(true);
    expect(await reviewIds()).toHaveLength(6);
  });

  it("draws six of the selected reviews, the same ones in the panel", async () => {
    for (let i = 0; i < READERS; i++) await pick("review", `review-${i}`);
    const home = await reviewIds();
    expect(home).toHaveLength(6);
    expect(await reviewIds()).toEqual(home);
    const today = (await listed("review", true)).items
      .filter((c) => c.today)
      .map((c) => c.id);
    expect(today.toSorted()).toEqual(home.toSorted());
  });

  it("never shows what was hidden or made private, but lets it be removed", async () => {
    await pick("review", "review-1");
    await pick("review", "review-2");
    await pick("list", "list-1");
    await pick("list", "list-2");
    await testDb.review.update({
      where: { id: "review-1" },
      data: { hiddenAt: new Date() },
    });
    await testDb.list.update({
      where: { id: "list-1" },
      data: { visibility: "PRIVATE" },
    });
    expect(await reviewIds()).toEqual(["review-2"]);
    expect((await getHomeLists()).map((l) => l.id)).toEqual(["list-2"]);
    const { items } = await listed("list", true);
    const closed = items.find((c) => c.id === "list-1");
    expect(closed).toMatchObject({ picked: true, available: false });
    expect(closed?.title).not.toContain("Lista 1");
    expect((await listed("list")).items.map((c) => c.id)).not.toContain(
      "list-1",
    );
  });

  it("skips readers the viewer blocked", async () => {
    await pick("review", "review-1");
    await pick("review", "review-2");
    await testDb.userBlock.create({
      data: { blockerId: "user-test", blockedId: "r1" },
    });
    expect((await getHomeReviews(6, "user-test")).map((r) => r.id)).toEqual([
      "review-2",
    ]);
  });

  it("curates books and finds them without accents", async () => {
    expect((await listed("book", false, "tudo e rio")).total).toBe(1);
    expect((await listed("book", false, "carla")).total).toBe(1);
    expect((await listed("review", false, "tudo e rio")).total).toBe(READERS);
    await pick("book", "book-1");
    const { curated, items } = await getHomeBooks();
    expect(curated).toBe(true);
    expect(items.map((i) => i.book.id)).toEqual(["book-1"]);
    expect(await countPicks()).toEqual({ review: 0, list: 0, book: 1 });
  });

  it("refuses unknown items, repeats and more than the limit", async () => {
    expect((await pick("review", "nope")).ok).toBe(false);
    expect((await pick("quote" as PickKind, "review-1")).ok).toBe(false);
    await pick("review", "review-1");
    expect((await pick("review", "review-1")).ok).toBe(true);
    expect((await countPicks()).review).toBe(1);

    await testDb.book.createMany({
      data: Array.from({ length: HOME_PICKS_MAX }, (_, i) => ({
        id: `extra-${i}`,
        title: `Extra ${i}`,
        authors: ["Alguém"],
      })),
    });
    await testDb.homePick.createMany({
      data: Array.from({ length: HOME_PICKS_MAX }, (_, i) => ({
        bookId: `extra-${i}`,
      })),
    });
    const full = await pick("book", "book-1");
    expect(full.ok).toBe(false);
    expect((await getHomeBooks()).items).toHaveLength(8);
  });

  it("drops the selection together with the review", async () => {
    await pick("review", "review-1");
    await testDb.review.delete({ where: { id: "review-1" } });
    expect(await testDb.homePick.count()).toBe(0);
  });
});
