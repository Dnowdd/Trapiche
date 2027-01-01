import { beforeEach, describe, expect, it } from "vitest";
import { getCatalog } from "@/app/catalog";
import { GET as quoteStory } from "@/app/api/quotes/[id]/story/route";
import sitemap from "@/app/sitemap";
import { blockUser } from "@/lib/actions/blocks";
import { getPublicLists } from "@/lib/queries/lists";
import { getThemeBooks } from "@/lib/queries/themes";
import { findThemePage } from "@/lib/theme-pages";
import { testDb, viewer } from "./setup";

async function person(id: string) {
  const now = new Date();
  await testDb.user.create({
    data: {
      id,
      name: `Pessoa ${id}`,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      createdAt: now,
      updatedAt: now,
    },
  });
}

beforeEach(() => person("outra"));

describe("books of a theme", () => {
  const poems = getCatalog().filter(findThemePage("poesia")!.has);

  it("leave hidden books out and tell which ones are saved", async () => {
    const [kept, hidden] = poems;
    await testDb.book.createMany({
      data: [
        { id: kept.id, title: kept.title },
        { id: hidden.id, title: hidden.title, hiddenAt: new Date() },
      ],
    });
    const books = await getThemeBooks("poesia");
    expect(books).toHaveLength(poems.length - 1);
    expect(books.filter((b) => b.saved).map((b) => b.book.id)).toEqual([
      kept.id,
    ]);
  });

  it("do not start with many books of the same author", async () => {
    const first = (await getThemeBooks("classicos")).slice(0, 12);
    expect(new Set(first.map((b) => b.book.author)).size).toBe(12);
  });
});

describe("the page of public lists", () => {
  const list = (
    title: string,
    data: {
      visibility?: "PUBLIC" | "PRIVATE" | "SHARED";
      hiddenAt?: Date;
      empty?: boolean;
    } = {},
  ) =>
    testDb.list.create({
      data: {
        title,
        ownerId: "outra",
        visibility: data.visibility ?? "PUBLIC",
        hiddenAt: data.hiddenAt,
        items: data.empty ? undefined : { create: { bookId: "book-1" } },
      },
    });
  const titles = async (viewerId: string | null, page = 1) =>
    (await getPublicLists(viewerId, page)).items.map((l) => l.title);

  it("shows only public lists that have a visible book", async () => {
    await list("Pública");
    await list("Vazia", { empty: true });
    await list("Minha", { visibility: "PRIVATE" });
    await list("Dividida", { visibility: "SHARED" });
    await list("Moderada", { hiddenAt: new Date() });
    expect(await titles(null)).toEqual(["Pública"]);

    await testDb.book.update({
      where: { id: "book-1" },
      data: { hiddenAt: new Date() },
    });
    expect(await titles(null)).toEqual([]);
  });

  it("starts with the most followed and hides who the reader blocked", async () => {
    await list("Nova");
    const followed = await list("Seguida");
    await testDb.list.update({
      where: { id: followed.id },
      data: {
        updatedAt: new Date(0),
        followers: { create: { userId: "user-test" } },
      },
    });
    expect(await titles("user-test")).toEqual(["Seguida", "Nova"]);
    await blockUser("outra");
    expect(await titles("user-test")).toEqual([]);
    expect(await titles(null)).toHaveLength(2);
  });

  it("splits into pages without repeating a list", async () => {
    for (let i = 0; i < 26; i++) await list(`Lista ${i}`);
    const { total, pages } = await getPublicLists(null, 1);
    expect([total, pages]).toEqual([26, 2]);
    const all = [...(await titles(null, 1)), ...(await titles(null, 2))];
    expect(new Set(all).size).toBe(26);
  });
});

describe("the image of a quote", () => {
  const quote = (data: { private?: boolean; hiddenAt?: Date } = {}) =>
    testDb.quote.create({
      data: {
        text: "Um trecho\nem dois versos",
        bookId: "book-1",
        userId: "outra",
        ...data,
      },
    });
  let ip = 0;
  const story = (id: string, from = `10.1.0.${++ip}`) =>
    quoteStory(
      new Request("http://localhost/", {
        headers: { "x-forwarded-for": from },
      }),
      { params: Promise.resolve({ id }) },
    );

  it("is open to visitors, and never for private or hidden quotes", async () => {
    viewer.id = null;
    const res = await story((await quote()).id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await story((await quote({ private: true })).id)).status).toBe(404);
    expect(
      (await story((await quote({ hiddenAt: new Date() })).id)).status,
    ).toBe(404);
  });

  it("does not open between people who blocked each other", async () => {
    const { id } = await quote();
    await blockUser("outra");
    expect((await story(id)).status).toBe(404);
  });

  it("stops a script asking for one image after another", async () => {
    const answers = [];
    for (let i = 0; i < 31; i++)
      answers.push((await story("nenhuma", "10.9.9.9")).status);
    expect(answers.slice(0, 30)).toEqual(Array(30).fill(404));
    expect(answers[30]).toBe(429);
  });
});

describe("the sitemap", () => {
  it("lists every theme, and the lists page only when there is one", async () => {
    const paths = async () =>
      (await sitemap()).map((e) => new URL(e.url).pathname);
    expect(await paths()).toEqual(
      expect.arrayContaining([
        "/skoob",
        "/desafios",
        "/temas",
        "/temas/poesia",
        "/temas/sertao",
      ]),
    );
    expect(await paths()).not.toContain("/listas");
    await testDb.list.create({
      data: {
        title: "Pública",
        ownerId: "outra",
        visibility: "PUBLIC",
        items: { create: { bookId: "book-1" } },
      },
    });
    expect(await paths()).toContain("/listas");
  });
});
