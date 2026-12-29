import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleAppRequest } from "@/lib/app-api/handle";
import { getHomePopular } from "@/lib/queries/home";
import { getRecommendations } from "@/lib/queries/recommendations";
import { testDb } from "./setup";

const store = vi.hoisted(() => new Map<string, string>());

vi.mock("next/cache", () => ({
  refresh: () => {},
  revalidatePath: () => {},
  revalidateTag: () => {},
  cacheLife: () => {},
  cacheTag: () => {},
  unstable_cache:
    <T>(load: () => Promise<T>, key: string[]) =>
    async () => {
      const id = JSON.stringify(key);
      if (!store.has(id)) store.set(id, JSON.stringify(await load()));
      return JSON.parse(store.get(id)!) as T;
    },
}));

const ME = "user-test";

const reader = (id: string) =>
  testDb.user.create({
    data: {
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
const book = (id: string, authors = [`Autora ${id}`]) =>
  testDb.book.create({ data: { id, title: `Livro ${id}`, authors } });
const shelve = (userId: string, bookId: string) =>
  testDb.userBook.create({
    data: { userId, bookId, status: "READ", statusChangedAt: new Date() },
  });

beforeEach(async () => {
  store.clear();
  await reader("bia");
});

describe("cached rankings", () => {
  it("keep the popular order but show edits and removals at once", async () => {
    await book("a");
    await book("b");
    await shelve("bia", "a");
    const before = await getHomePopular(1);
    expect(before[0]).toMatchObject({ readers: 1, book: { title: "Livro a" } });

    await testDb.book.update({ where: { id: "a" }, data: { title: "Novo" } });
    expect((await getHomePopular(1))[0].book.title).toBe("Novo");

    await testDb.userBook.deleteMany({ where: { bookId: "a" } });
    await testDb.book.delete({ where: { id: "a" } });
    const titles = (await getHomePopular(8)).map((p) => p.book.title);
    expect(titles).not.toContain("Novo");
  });

  it("recompute recommendations when the shelf changes, not on every visit", async () => {
    const titles = async () =>
      (await getRecommendations(ME, 8, { fallback: false })).map(
        (r) => r.book.title,
      );
    for (const id of ["a", "b", "c", "d"]) await book(id);
    await shelve(ME, "a");
    await shelve("bia", "a");
    await shelve("bia", "b");
    expect(await titles()).toEqual(["Livro b"]);

    await shelve("bia", "c");
    expect(await titles()).toEqual(["Livro b"]);

    await shelve(ME, "b");
    expect(await titles()).toEqual(["Livro c"]);
  });

  it("never serve a community list that went private", async () => {
    await book("a");
    const list = await testDb.list.create({
      data: {
        title: "Cais",
        ownerId: "bia",
        items: { create: { bookId: "a", addedById: "bia" } },
      },
    });
    const community = async () => {
      const response = await handleAppRequest(
        new Request("http://localhost/api/app/v1", {
          method: "POST",
          headers: { origin: "http://localhost", host: "localhost" },
          body: JSON.stringify({ calls: [{ method: "lists.community" }] }),
        }),
      );
      const body = await response.json();
      return body.results[0].data.map((l: { title: string }) => l.title);
    };
    expect(await community()).toEqual(["Cais"]);

    await testDb.list.update({
      where: { id: list.id },
      data: { title: "Porto" },
    });
    expect(await community()).toEqual(["Porto"]);

    await testDb.list.update({
      where: { id: list.id },
      data: { visibility: "PRIVATE" },
    });
    expect(await community()).toEqual([]);

    await testDb.list.create({
      data: {
        title: "Farol",
        ownerId: "bia",
        items: { create: { bookId: "a", addedById: "bia" } },
      },
    });
    expect(await community()).toEqual(["Farol"]);
  });

  it("do not hold an empty ranking", async () => {
    await getHomePopular(1);
    expect(store.size).toBe(0);
  });
});
