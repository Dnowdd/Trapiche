import { describe, expect, it, vi } from "vitest";
import { handleAppRequest } from "@/lib/app-api/handle";
import { todayISO } from "@/lib/dates";
import { testDb, viewer } from "./setup";

const URL_ = "http://localhost:3100/api/app/v1";
const ORIGIN = "http://localhost:3100";

interface Reply {
  status: number;
  body: {
    error?: { code: string; message: string };
    results: {
      ok: boolean;
      data?: unknown;
      error?: { code: string; message: string };
    }[];
    books: Record<string, unknown>[];
    users: Record<string, unknown>[];
  };
}

async function send(
  calls: { method: string; params?: Record<string, unknown> }[],
  { origin = ORIGIN as string | null, files = null as FormData | null } = {},
): Promise<Reply> {
  const headers: Record<string, string> = origin ? { Origin: origin } : {};
  let body: BodyInit;
  if (files) {
    files.set("calls", JSON.stringify({ calls }));
    body = files;
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({ calls });
  }
  const res = await handleAppRequest(
    new Request(URL_, { method: "POST", headers, body }),
  );
  return { status: res.status, body: await res.json() };
}

async function call<T = Record<string, unknown>>(
  method: string,
  params: Record<string, unknown> = {},
  files: FormData | null = null,
) {
  const { status, body } = await send([{ method, params }], { files });
  if (status !== 200) throw new Error(body.error?.message);
  const [result] = body.results;
  if (!result.ok) throw new Error(result.error?.message);
  return { data: result.data as T, books: body.books, users: body.users };
}

async function addReader(id: string, extra: Record<string, unknown> = {}) {
  const now = new Date();
  await testDb.user.create({
    data: {
      id,
      name: `Pessoa ${id}`,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      bio: "bio",
      city: "Recife",
      createdAt: now,
      updatedAt: now,
      ...extra,
    },
  });
  return id;
}

const as = async <T>(id: string, fn: () => Promise<T>) => {
  const before = viewer.id;
  viewer.id = id;
  try {
    return await fn();
  } finally {
    viewer.id = before;
  }
};

describe("who can call the app API", () => {
  it("asks for a session", async () => {
    viewer.id = null;
    const { status, body } = await send([{ method: "me.get" }]);
    expect([status, body.error?.code]).toEqual([401, "unauthenticated"]);
  });

  it("gives a visitor the curated books of the landing page", async () => {
    viewer.id = null;
    const { data, books } = await call<string[]>("books.featured");
    expect(data).toHaveLength(24);
    expect(books.map((b) => b.id)).toEqual(data);
    expect(books.every((b) => b.title && b.coverUrl)).toBe(true);
  });

  it("lists the books of a category and refuses an unknown one", async () => {
    const asked = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      Response.json({
        docs: [
          {
            key: "/works/OL900W",
            title: "Farol do norte",
            author_name: ["Autora Dali"],
            editions: {
              docs: [
                {
                  key: "/books/OL900M",
                  title: "Farol do norte",
                  language: ["por"],
                  cover_i: 1,
                },
              ],
            },
          },
        ],
      }),
    );
    const { data } = await call<string[]>("books.byCategory", {
      category: "horror",
    });
    expect(data).toEqual(["OL900M"]);
    const [url] = asked.mock.calls[0];
    expect(new URL(String(url)).searchParams.get("q")).toContain("horror");
    asked.mockRestore();
    await expect(
      call("books.byCategory", { category: "outra" }),
    ).rejects.toThrow();
  });

  it("shows a visitor only what the landing page shows", async () => {
    await addReader("socio", { profileVisibility: "MEMBERS" });
    await testDb.list.create({
      data: {
        title: "Do sócio",
        visibility: "PUBLIC",
        ownerId: "socio",
        members: { create: { userId: "socio", role: "OWNER" } },
        items: { create: { bookId: "book-1", addedById: "socio" } },
      },
    });
    viewer.id = null;
    const { data, users } = await call<unknown[]>("lists.community");
    expect(data).toHaveLength(1);
    expect(users[0]).toMatchObject({ id: "socio", canView: false, bio: null });

    const mixed = await send([
      { method: "lists.community" },
      { method: "shelf.list", params: { userId: "socio" } },
    ]);
    expect(mixed.status).toBe(401);
    const upload = await send([{ method: "lists.community" }], {
      files: new FormData(),
    });
    expect(upload.status).toBe(401);
  });

  it("refuses other origins and requests without one", async () => {
    for (const origin of [null, "https://evil.example", "null"]) {
      const { status } = await send([{ method: "me.get" }], { origin });
      expect(status).toBe(403);
    }
  });

  it("refuses a suspended account", async () => {
    await testDb.user.update({
      where: { id: "user-test" },
      data: { suspendedAt: new Date() },
    });
    const { status, body } = await send([{ method: "me.get" }]);
    expect([status, body.error?.code]).toEqual([403, "account_suspended"]);
  });

  it("refuses malformed and oversized batches", async () => {
    expect((await send([])).status).toBe(400);
    expect((await send(Array(21).fill({ method: "me.get" }))).status).toBe(400);
  });
});

describe("batches", () => {
  it("answers each call on its own, in order", async () => {
    const { status, body } = await send([
      { method: "nope" },
      { method: "shelf.entry" },
      { method: "books.get", params: { bookId: "book-1" } },
    ]);
    expect(status).toBe(200);
    expect(body.results.map((r) => r.error?.code ?? "ok")).toEqual([
      "unknown_method",
      "invalid_parameter",
      "ok",
    ]);
    expect(body.books).toHaveLength(1);
    expect(body.books[0]).toMatchObject({
      id: "book-1",
      title: "Tudo é rio",
      authors: ["Carla Madeira"],
      pageCount: 210,
      addedBy: null,
    });
  });
});

describe("reading a book from start to finish", () => {
  it("keeps shelf, diary, goal and review in step", async () => {
    const bookId = "book-1";
    const today = todayISO();
    await call("shelf.start", { bookId, startedAt: today });
    await call("diary.add", {
      bookId,
      date: "2026-01-02",
      pageEnd: 50,
      minutes: 40,
      note: "bom começo",
    });
    const entry = await call("shelf.entry", { bookId });
    expect(entry.data).toMatchObject({ status: "READING", currentPage: 50 });

    await call("shelf.updateProgress", { bookId, page: 80 });
    await call("me.setGoal", { target: 12 });
    await call("shelf.finish", {
      bookId,
      endedAt: today,
      rating: 4.5,
      text: "Lindo.",
      spoiler: false,
    });

    const goal = await call("users.goal", { userId: "user-test" });
    expect(goal.data).toMatchObject({ target: 12, done: 1 });
    const mine = await call("reviews.mine", { bookId });
    expect(mine.data).toMatchObject({ rating: 4.5, text: "Lindo." });
    expect(mine.users[0]).toMatchObject({ id: "user-test", handle: "teste" });

    const readings = await call<Record<string, unknown>[]>("shelf.readings", {
      bookId,
    });
    expect(readings.data).toHaveLength(1);
    expect(readings.data[0]).toMatchObject({ status: "FINISHED", number: 1 });
    expect(readings.data[0].startedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const stats = await call("diary.stats", { userId: "user-test" });
    expect(stats.data).toMatchObject({ totalPages: 50, sessions: 1 });

    const year = new Date().getUTCFullYear();
    const retro = await call("users.retrospective", {
      userId: "user-test",
      year,
    });
    expect(retro.data).toMatchObject({
      totals: { books: 1, sessions: expect.any(Number) },
      shelf: [bookId],
      formats: [["PRINT", 1]],
    });
  });

  it("keeps a finish without a date out of the goal and the retrospective", async () => {
    const bookId = "book-1";
    await call("shelf.start", { bookId, startedAt: null });
    await call("shelf.finish", { bookId, startedAt: null, endedAt: null });

    const readings = await call<Record<string, unknown>[]>("shelf.readings", {
      bookId,
    });
    expect(readings.data[0]).toMatchObject({
      status: "FINISHED",
      startedAt: null,
      endedAt: null,
    });
    const goal = await call("users.goal", { userId: "user-test" });
    expect(goal.data).toMatchObject({ done: 0 });
    const retro = await call("users.retrospective", {
      userId: "user-test",
      year: Number(todayISO().slice(0, 4)),
    });
    expect(retro.data).toMatchObject({ totals: { books: 0 }, shelf: [] });
  });

  it("puts a book read before straight into rereading", async () => {
    const bookId = "book-1";
    await call("shelf.addPastReading", { bookId });
    await call("shelf.start", { bookId, rereading: true });
    const entry = await call("shelf.entry", { bookId });
    expect(entry.data).toMatchObject({ status: "REREADING" });
  });

  it("shows the reason when a rule refuses the change", async () => {
    await expect(
      call("shelf.updateProgress", { bookId: "book-1", page: 10 }),
    ).rejects.toThrow("Esse livro não está em leitura.");
  });

  it("stops at five favorites", async () => {
    for (let i = 0; i < 6; i++)
      await testDb.book.create({
        data: { id: `fav-${i}`, title: `Livro ${i}`, authors: ["A"] },
      });
    for (let i = 0; i < 5; i++)
      expect(
        (await call("shelf.toggleFavorite", { bookId: `fav-${i}` })).data,
      ).toEqual({ ok: true });
    expect(
      (await call("shelf.toggleFavorite", { bookId: "fav-5" })).data,
    ).toEqual({ ok: false });
  });
});

describe("another reader", () => {
  async function fill(id: string) {
    await as(id, async () => {
      const bookId = "book-1";
      await call("shelf.start", { bookId });
      await call("shelf.toggleLike", { bookId });
      await call("diary.add", {
        bookId,
        date: "2026-01-02",
        pageEnd: 9,
        minutes: 5,
      });
      await call("me.setGoal", { target: 3 });
      await call("quotes.save", { bookId, text: "aberta" });
      await call("quotes.save", { bookId, text: "segredo", private: true });
      const tag = await call<{ id: string }>("tags.create", {
        name: "chorei",
        color: "#433e12",
        private: true,
      });
      await call("shelf.setTags", { bookId, tagIds: [tag.data.id] });
      for (const visibility of ["PUBLIC", "PRIVATE"])
        await call("lists.create", { title: visibility, visibility });
    });
  }

  const seen = async (userId: string) => {
    const lists = await call<{ title: string }[]>("lists.forUser", { userId });
    const quotes = await call<{ text: string }[]>("quotes.byUser", { userId });
    const shelf = await call<{ tagIds: string[] }[]>("shelf.list", { userId });
    const [{ data: diary }, { data: liked }, { data: activity }, goal] =
      await Promise.all([
        call<unknown[]>("diary.sessions", { userId }),
        call<unknown[]>("shelf.liked", { userId }),
        call<unknown[]>("users.activity", { userId, limit: 50 }),
        call<{ target: number | null }>("users.goal", { userId }),
      ]);
    return {
      lists: lists.data.map((l) => l.title),
      quotes: quotes.data.map((q) => q.text),
      shelf: shelf.data.map((e) => e.tagIds.length),
      diary: diary.length,
      liked: liked.length,
      activity: activity.length > 0,
      goal: goal.data.target,
    };
  };

  it("shows only what is public", async () => {
    await fill(await addReader("bia"));
    const { users } = await call("users.byId", { userId: "bia" });
    expect(users[0]).toMatchObject({ founder: true, founderFeatured: false });
    expect(await seen("bia")).toEqual({
      lists: ["PUBLIC"],
      quotes: ["aberta"],
      shelf: [0],
      diary: 1,
      liked: 1,
      activity: true,
      goal: 3,
    });
  });

  it("respects each hidden section", async () => {
    await fill(
      await addReader("caio", {
        showShelf: false,
        showDiary: false,
        showActivity: false,
        showLikes: false,
        showGoal: false,
        showCity: false,
      }),
    );
    expect(await seen("caio")).toEqual({
      lists: ["PUBLIC"],
      quotes: ["aberta"],
      shelf: [],
      diary: 0,
      liked: 0,
      activity: false,
      goal: null,
    });
    const { users } = await call("users.byHandle", { handle: "CAIO" });
    expect(users[0]).toMatchObject({
      bio: "bio",
      city: null,
      founder: false,
    });
    expect(JSON.stringify(users)).not.toContain("@example.com");
    await expect(
      call("users.retrospective", { userId: "caio", year: 2026 }),
    ).rejects.toThrow("Este leitor não mostra o diário.");
  });

  it("hides everything from a private or suspended profile", async () => {
    await fill(await addReader("davi", { profileVisibility: "PRIVATE" }));
    expect(await seen("davi")).toEqual({
      lists: [],
      quotes: [],
      shelf: [],
      diary: 0,
      liked: 0,
      activity: false,
      goal: null,
    });
    const { users } = await call("users.byId", { userId: "davi" });
    expect(users[0]).toMatchObject({
      bio: null,
      city: null,
      canView: false,
      founder: false,
    });

    await testDb.user.update({
      where: { id: "davi" },
      data: { suspendedAt: new Date() },
    });
    expect((await call("users.byId", { userId: "davi" })).data).toBeNull();
  });

  it("does not open or change private records", async () => {
    await fill(await addReader("eva"));
    const list = await testDb.list.findFirstOrThrow({
      where: { ownerId: "eva", visibility: "PRIVATE" },
    });
    const quote = await testDb.quote.findFirstOrThrow({
      where: { userId: "eva", private: true },
    });
    expect((await call("lists.get", { listId: list.id })).data).toBeNull();
    expect((await call("quotes.get", { quoteId: quote.id })).data).toBeNull();
    await expect(
      call("lists.toggleBook", { listId: list.id, bookId: "book-1" }),
    ).rejects.toThrow();
    await expect(
      call("quotes.save", { quoteId: quote.id, text: "minha" }),
    ).rejects.toThrow("Essa citação não existe mais.");
  });
});

describe("lists", () => {
  it("adds a book and takes it out again", async () => {
    const { data } = await call<{ id: string }>("lists.create", {
      title: "Rios",
      visibility: "PUBLIC",
    });
    const params = { listId: data.id, bookId: "book-1" };
    const books = async () =>
      (await call<{ bookIds: string[] }>("lists.get", params)).data.bookIds;
    await call("lists.toggleBook", params);
    expect(await books()).toEqual(["book-1"]);
    await call("lists.toggleBook", params);
    expect(await books()).toEqual([]);
  });
});

describe("loans", () => {
  it("keeps the day of the loan when only the note changes", async () => {
    await call("loans.create", {
      bookId: "book-1",
      person: "Ana",
      lentAt: "2026-01-10",
    });
    const [loan] = (await call<{ id: string }[]>("loans.list")).data;
    await call("loans.update", {
      loanId: loan.id,
      person: "Ana",
      note: "capa dura",
    });
    expect((await call<unknown[]>("loans.list")).data[0]).toMatchObject({
      lentAt: "2026-01-10",
      note: "capa dura",
    });
  });
});

describe("support", () => {
  const PNG = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
  ]);

  it("opens a ticket with an image and answers by number", async () => {
    const files = new FormData();
    files.append("file", new File([PNG], "tela.png", { type: "image/png" }));
    files.append("width", "20");
    files.append("height", "10");
    const { data } = await call<{ number: number }>(
      "support.open",
      { subject: "Capa errada", category: "BOOK_DATA", message: "Olha só" },
      files,
    );
    await call("support.send", {
      number: data.number,
      message: "Mais uma coisa",
    });
    const ticket = await call<{ messages: { attachments: unknown[] }[] }>(
      "support.ticket",
      { number: data.number },
    );
    expect(ticket.data.messages.map((m) => m.attachments.length)).toEqual([
      1, 0,
    ]);

    await addReader("fabio");
    await as("fabio", () =>
      expect(call("support.ticket", { number: data.number })).rejects.toThrow(
        "Ticket não encontrado.",
      ),
    );
  });
});

describe("account", () => {
  it("changes one privacy switch without touching the others", async () => {
    await call("me.setPrivacy", { showDiary: false });
    await call("me.setPrivacy", { showLikes: false });
    const { users } = await call("me.get");
    expect(users[0].privacy).toMatchObject({
      showDiary: false,
      showLikes: false,
      showShelf: true,
      profileVisibility: "PUBLIC",
    });
  });

  it("only deletes the account with the right handle", async () => {
    await expect(call("me.delete", { handle: "outra" })).rejects.toThrow(
      "Digite seu @ exatamente",
    );
    await call("me.delete", { handle: "teste" });
    expect(await testDb.user.count({ where: { id: "user-test" } })).toBe(0);
  });
});
