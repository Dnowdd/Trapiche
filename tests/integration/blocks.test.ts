import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as exportRoute } from "@/app/api/me/export/route";
import { GET as storyRoute } from "@/app/api/retrospectiva/[handle]/story/route";
import { GET as listItemsRoute } from "@/app/api/v1/lists/[id]/items/route";
import { GET as listRoute } from "@/app/api/v1/lists/[id]/route";
import { blockUser, unblockUser } from "@/lib/actions/blocks";
import { addCollaborator, toggleListFollow } from "@/lib/actions/lists";
import { reportContent } from "@/lib/actions/reports";
import {
  addReviewComment,
  getReviewComments,
  toggleReviewLike,
} from "@/lib/actions/reviews";
import { generateKey } from "@/lib/api/keys";
import { handleAppRequest } from "@/lib/app-api/handle";
import { notify } from "@/lib/notifications";
import { getBookPage, getReviews } from "@/lib/queries/book";
import { getHomeLists, getHomeReviews } from "@/lib/queries/home";
import { getListPage } from "@/lib/queries/lists";
import { getNotifications } from "@/lib/queries/notifications";
import {
  findHandle,
  getBlockedProfile,
  getListas,
  getProfile,
  getProfileCard,
} from "@/lib/queries/profile";
import {
  canSeeQuote,
  getBookQuotes,
  getQuotesPage,
} from "@/lib/queries/quotes";
import { testDb, viewer } from "./setup";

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

const PAIRS = [
  ["ana", "bia"],
  ["bia", "ana"],
] as const;

async function person(id: string) {
  const now = new Date();
  await testDb.user.create({
    data: {
      id,
      name: `Pessoa ${id}`,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      bio: `bio de ${id}`,
      createdAt: now,
      updatedAt: now,
    },
  });
}

const as = async <T>(id: string | null, fn: () => Promise<T>) => {
  const before = viewer.id;
  viewer.id = id;
  try {
    return await fn();
  } finally {
    viewer.id = before;
  }
};

async function list(
  owner: string,
  title: string,
  {
    editors = [],
    visibility = "PUBLIC" as "PUBLIC" | "SHARED",
    addedBy = owner,
  }: {
    editors?: string[];
    visibility?: "PUBLIC" | "SHARED";
    addedBy?: string;
  } = {},
) {
  const { id } = await testDb.list.create({
    data: {
      title,
      visibility,
      ownerId: owner,
      members: {
        create: [
          { userId: owner, role: "OWNER" },
          ...editors.map((userId) => ({ userId, role: "EDITOR" as const })),
        ],
      },
      items: { create: { bookId: "book-1", addedById: addedBy } },
    },
  });
  return id;
}

interface AppReply {
  results: {
    ok: boolean;
    data: unknown;
    error?: { code: string; message: string };
  }[];
  users: Record<string, unknown>[];
}

async function app(
  who: string | null,
  method: string,
  params: Record<string, unknown> = {},
) {
  const res = await as(who, () =>
    handleAppRequest(
      new Request("http://localhost/api/app/v1", {
        method: "POST",
        headers: { origin: "http://localhost", host: "localhost" },
        body: JSON.stringify({ calls: [{ method, params }] }),
      }),
    ),
  );
  const body = (await res.json()) as AppReply;
  return { ...body.results[0], users: body.users };
}

const appData = async <T>(
  who: string | null,
  method: string,
  params: Record<string, unknown> = {},
) => {
  const result = await app(who, method, params);
  if (!result.ok) throw new Error(result.error?.message);
  return result.data as T;
};

const block = (who: string, target: string) => as(who, () => blockUser(target));

const reviewOf: Record<string, string> = {};
const quoteOf: Record<string, string> = {};
const listOf: Record<string, string> = {};

beforeEach(async () => {
  store.clear();
  for (const id of ["ana", "bia", "caio"]) await person(id);
  for (const id of ["ana", "bia", "caio"]) {
    reviewOf[id] = (
      await testDb.review.create({
        data: {
          userId: id,
          bookId: "book-1",
          rating: 4,
          text: `Resenha de ${id}`,
        },
      })
    ).id;
    quoteOf[id] = (
      await testDb.quote.create({
        data: { userId: id, bookId: "book-1", text: `Citação de ${id}` },
      })
    ).id;
    listOf[id] = await list(id, `Lista de ${id}`);
  }
  await testDb.reviewComment.createMany({
    data: ["ana", "bia"].map((userId) => ({
      userId,
      reviewId: reviewOf.caio,
      text: `Comentário de ${userId}`,
    })),
  });
});

describe("blocking on the site", () => {
  it.each(PAIRS)("hides everything between them, seen by %s", async (a, b) => {
    const seen = async () => ({
      book: (await getReviews("book-1", a, { take: 10 })).items.map(
        (r) => r.handle,
      ),
      home: (await getHomeReviews(6, a)).map((r) => r.handle),
      homeLists: (await getHomeLists(9, a)).map((l) => l.byHandle),
      bookLists: (await getBookPage("book-1", a))!.lists.community.map(
        (l) => l.byHandle,
      ),
      quotes: (await getBookQuotes("book-1", a)).community.map(
        (q) => q.user.handle,
      ),
      allQuotes: (await getQuotesPage("book-1", 1, a)).items.map(
        (q) => q.user.handle,
      ),
      comments: (await as(a, () => getReviewComments(reviewOf.caio))).map(
        (c) => c.handle,
      ),
    });
    for (const names of Object.values(await seen())) expect(names).toContain(b);
    expect((await block("ana", "bia")).ok).toBe(true);
    for (const [surface, names] of Object.entries(await seen()))
      expect([surface, names.includes(b)]).toEqual([surface, false]);
    expect((await seen()).book).toContain("caio");

    expect((await getReviews("book-1", a, { take: 10 })).total).toBe(2);
    expect((await getQuotesPage("book-1", 1, a)).total).toBe(2);
    expect(await getProfile(b, a)).toBeNull();
    expect(await getProfileCard(b, a)).toBeNull();
    expect(await getListPage(listOf[b], a)).toBeNull();
    expect(await canSeeQuote(quoteOf[b], a)).toBe(false);
    expect(await canSeeQuote(quoteOf.caio, a)).toBe(true);
    expect(await as(a, () => getReviewComments(reviewOf[b]))).toEqual([]);
    const story = await as(a, () =>
      storyRoute(
        Object.assign(new Request(`http://localhost/x`), {
          nextUrl: new URL("http://localhost/x"),
        }) as never,
        { params: Promise.resolve({ handle: b }) },
      ),
    );
    expect(story.status).toBe(404);
  });

  it("keeps ratings and counts for everyone", async () => {
    const before = (await getBookPage("book-1", "ana"))!.rating;
    await block("ana", "bia");
    expect((await getBookPage("book-1", "ana"))!.rating).toEqual(before);
    expect(before.count).toBe(3);
    expect(before.publicListsCount).toBe(3);
    expect((await getHomeReviews(6)).map((r) => r.handle)).toContain("bia");
  });

  it("looks like a missing account to the blocked one, and can be undone by the other", async () => {
    await block("ana", "bia");
    expect(await findHandle("ANA", "bia")).toBeNull();
    expect(await getBlockedProfile("ana", "bia")).toBeNull();
    expect(await getBlockedProfile("bia", "ana")).toMatchObject({ id: "bia" });
    expect(await testDb.notification.count()).toBe(0);
    expect((await getProfile("ana", "ana"))!.blocked).toMatchObject([
      { handle: "bia" },
    ]);
    expect((await getProfile("bia", "bia"))!.blocked).toEqual([]);

    await as("bia", () => unblockUser("ana"));
    expect(await getProfile("ana", "bia")).toBeNull();
    await as("ana", () => unblockUser("bia"));
    expect(await getProfile("ana", "bia")).not.toBeNull();
    expect(
      (await getReviews("book-1", "bia", { take: 10 })).items.map(
        (r) => r.handle,
      ),
    ).toContain("ana");
  });

  it.each(PAIRS)("refuses interactions from %s", async (a, b) => {
    const shared = await list(a, "Nossa", { visibility: "SHARED" });
    await block("ana", "bia");
    await as(a, async () => {
      expect(await toggleReviewLike(reviewOf[b])).toMatchObject({
        ok: false,
        code: "not_found",
      });
      expect(await addReviewComment(reviewOf[b], "oi")).toMatchObject({
        ok: false,
        code: "not_found",
      });
      expect(await toggleListFollow(listOf[b])).toMatchObject({
        ok: false,
        code: "not_found",
      });
      expect((await addCollaborator(shared, b)).ok).toBe(false);
    });
    await notify({ userId: b, actorId: a, kind: "LIST_FOLLOWED" });
    expect(await testDb.notification.count()).toBe(0);
    expect(await testDb.listMember.count({ where: { listId: shared } })).toBe(
      1,
    );
  });

  it("does not tell the blocked one through an invite or a report", async () => {
    const shared = await list("bia", "Da Bia", { visibility: "SHARED" });
    await block("ana", "bia");
    const missing = await as("bia", () => addCollaborator(shared, "ninguem"));
    const hidden = await as("bia", () => addCollaborator(shared, "ana"));
    expect(!hidden.ok && hidden.error).toBe(
      !missing.ok && missing.error.replace("ninguem", "ana"),
    );
    expect(
      await as("bia", () =>
        reportContent({ profileId: "ana", reason: "spam" }),
      ),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(
      (
        await as("ana", () =>
          reportContent({ profileId: "bia", reason: "spam" }),
        )
      ).ok,
    ).toBe(true);
  });
});

describe("what a block undoes", () => {
  it("cuts follows, shared lists and notices between them only", async () => {
    const ofAna = await list("ana", "Ana e Bia", {
      visibility: "SHARED",
      editors: ["bia", "caio"],
      addedBy: "bia",
    });
    const ofBia = await list("bia", "Bia e Ana", {
      visibility: "SHARED",
      editors: ["ana"],
    });
    const ofCaio = await list("caio", "Os três", {
      visibility: "SHARED",
      editors: ["ana", "bia"],
      addedBy: "bia",
    });
    await testDb.listFollow.createMany({
      data: [
        { listId: listOf.ana, userId: "bia" },
        { listId: listOf.bia, userId: "ana" },
        { listId: listOf.caio, userId: "ana" },
      ],
    });
    await testDb.notification.createMany({
      data: [
        { userId: "ana", actorId: "bia", kind: "LIST_FOLLOWED" },
        { userId: "bia", actorId: "ana", kind: "LIST_FOLLOWED" },
        { userId: "ana", actorId: "caio", kind: "LIST_FOLLOWED" },
        { userId: "ana", actorId: "bia", kind: "SUPPORT_REPLIED" },
      ],
    });

    await block("ana", "bia");

    const members = async (listId: string) =>
      (
        await testDb.listMember.findMany({
          where: { listId },
          orderBy: { userId: "asc" },
        })
      ).map((m) => m.userId);
    expect(await members(ofAna)).toEqual(["ana", "caio"]);
    expect(await members(ofBia)).toEqual(["bia"]);
    expect(await members(ofCaio)).toEqual(["ana", "bia", "caio"]);
    expect(await testDb.listFollow.findMany()).toMatchObject([
      { listId: listOf.caio, userId: "ana" },
    ]);
    const { items, unread } = await getNotifications("ana");
    expect(unread).toBe(2);
    expect(items.map((n) => n.actor).sort()).toEqual([
      "Pessoa caio",
      "Suporte do Trapiche",
    ]);
    expect(await testDb.notification.count({ where: { userId: "bia" } })).toBe(
      0,
    );

    expect((await getListPage(ofCaio, "ana"))!.items[0].addedBy).toBeNull();
    expect((await getListPage(ofCaio, "caio"))!.items[0].addedBy).toBe(
      "Pessoa bia",
    );
    const third = await appData<{ members: { id: string }[] }>(
      "ana",
      "lists.get",
      { listId: ofCaio },
    );
    expect(third.members.map((m) => m.id).sort()).toEqual(["ana", "caio"]);
    expect((await getListas("ana", "ana")).map((l) => l.title)).not.toContain(
      "Bia e Ana",
    );
  });

  it("refuses yourself, accepts twice and strangers get not found", async () => {
    expect((await block("ana", "ana")).ok).toBe(false);
    expect((await block("ana", "bia")).ok).toBe(true);
    expect((await block("ana", "bia")).ok).toBe(true);
    expect(await testDb.userBlock.count()).toBe(1);
    expect(await block("ana", "ninguem")).toMatchObject({ code: "not_found" });
    expect(await block("bia", "ana")).toMatchObject({ code: "not_found" });
    expect((await as("ana", () => unblockUser("caio"))).ok).toBe(true);
  });

  it("goes in the export of who blocked, never of who was blocked", async () => {
    await block("ana", "bia");
    const read = async (id: string) =>
      (await as(id, () => exportRoute())).json();
    expect((await read("ana")).blockedReaders).toMatchObject([
      { handle: "bia" },
    ]);
    expect((await read("bia")).blockedReaders).toEqual([]);
  });

  it("limits how often someone can block", async () => {
    let refused = 0;
    for (let i = 0; i < 70; i++)
      if (!(await block("caio", "caio-inexistente")).ok) refused++;
    expect(refused).toBe(70);
    expect(await block("caio", "bia")).toMatchObject({
      ok: false,
      error: expect.stringContaining("rápido demais"),
    });
  });
});

describe("blocking in the app API", () => {
  it.each(PAIRS)("hides everything between them, seen by %s", async (a, b) => {
    await testDb.activity.create({
      data: { userId: b, listId: listOf[b], kind: "LIST_CREATED" },
    });
    await block("ana", "bia");
    const calls: [string, Record<string, unknown>][] = [
      ["reviews.forBook", { bookId: "book-1" }],
      ["reviews.latest", {}],
      ["reviews.byUser", { userId: b }],
      ["lists.community", { limit: 9 }],
      ["lists.containing", { bookId: "book-1" }],
      ["lists.forUser", { userId: b }],
      ["lists.get", { listId: listOf[b] }],
      ["quotes.forBook", { bookId: "book-1" }],
      ["quotes.byUser", { userId: b }],
      ["quotes.get", { quoteId: quoteOf[b] }],
      ["users.activity", { userId: b }],
      ["shelf.list", { userId: b }],
      ["notifications.list", {}],
    ];
    for (const [method, params] of calls) {
      const { ok, data, users } = await app(a, method, params);
      expect([method, ok]).toEqual([method, true]);
      const text = JSON.stringify([data, users]);
      expect([method, text.includes(`"${b}"`)]).toEqual([method, false]);
      expect([method, text.includes(`de ${b}`)]).toEqual([method, false]);
    }
    const latest = JSON.stringify(await appData(a, "reviews.latest"));
    expect(latest).toContain("Resenha de caio");
  });

  it("answers the blocked one as if the reader did not exist", async () => {
    await block("ana", "bia");
    for (const [method, params] of [
      ["users.byId", { userId: "ana" }],
      ["users.byHandle", { handle: "ana" }],
    ] as const)
      expect(await app("bia", method, params)).toMatchObject({
        ok: true,
        data: null,
        users: [],
      });
  });

  it("blocks, lists and unblocks", async () => {
    expect(await app("ana", "users.block", { userId: "ana" })).toMatchObject({
      ok: false,
      error: { code: "invalid_request" },
    });
    expect(await app("ana", "users.block", { userId: "x" })).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
    expect(await app("ana", "users.block", { userId: "bia" })).toMatchObject({
      ok: true,
      data: null,
    });
    const { data, users } = await app("ana", "users.blocked");
    expect(data).toEqual([{ userId: "bia", createdAt: expect.any(String) }]);
    expect(users).toMatchObject([
      {
        id: "bia",
        handle: "bia",
        blockedByMe: true,
        canView: false,
        bio: null,
      },
    ]);
    expect(await app("ana", "users.byHandle", { handle: "bia" })).toMatchObject(
      { data: "bia", users: [{ blockedByMe: true, canView: false }] },
    );
    expect(await appData("bia", "users.blocked")).toEqual([]);

    expect((await app("ana", "users.unblock", { userId: "bia" })).ok).toBe(
      true,
    );
    expect(await appData("ana", "users.blocked")).toEqual([]);
    expect((await app("bia", "users.byId", { userId: "ana" })).users).toEqual([
      expect.objectContaining({ id: "ana", blockedByMe: false }),
    ]);
  });

  it("filters a ranking that was cached before the block", async () => {
    const owners = async (who: string | null) =>
      (
        await appData<{ ownerId: string }[]>(who, "lists.community", {
          limit: 1,
        })
      ).map((l) => l.ownerId);
    const lists = async (who: string) =>
      (
        await appData<{ ownerId: string }[]>(who, "lists.community", {
          limit: 9,
        })
      )
        .map((l) => l.ownerId)
        .sort();
    expect(await lists("ana")).toEqual(["bia", "caio"]);
    const cached = [...store.values()].join();
    expect(cached).toContain(listOf.bia);

    await block("ana", "bia");
    expect(await lists("ana")).toEqual(["caio"]);
    expect(await lists("bia")).toEqual(["caio"]);
    expect(await lists("caio")).toEqual(["ana", "bia"]);
    expect(await owners(null)).toHaveLength(1);
    expect([...store.values()].join()).toBe(cached);
  });
});

describe("blocking in the public API", () => {
  it("hides a list from its key holder", async () => {
    const { key, prefix, hash } = generateKey();
    await testDb.user.update({
      where: { id: "ana" },
      data: { developerSince: new Date() },
    });
    await testDb.apiKey.create({
      data: { userId: "ana", name: "x", prefix, hash },
    });
    const call = (route: typeof listRoute, id: string) =>
      route(
        new Request("http://localhost/api/v1/lists/x", {
          headers: { authorization: `Bearer ${key}` },
        }),
        { params: Promise.resolve({ id }) },
      );
    const shared = await list("caio", "De todos", { addedBy: "bia" });
    expect((await call(listRoute, listOf.bia)).status).toBe(200);
    await block("ana", "bia");
    expect((await call(listRoute, listOf.bia)).status).toBe(404);
    expect((await call(listItemsRoute, listOf.bia)).status).toBe(404);
    const items = await (await call(listItemsRoute, shared)).json();
    expect(items.data).toMatchObject([{ addedBy: null }]);
  });
});
