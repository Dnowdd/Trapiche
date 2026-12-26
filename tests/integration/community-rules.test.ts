import { beforeEach, describe, expect, it } from "vitest";
import {
  addCollaborator,
  createList,
  leaveList,
  removeCollaborator,
  toggleListFollow,
  updateList,
} from "@/lib/actions/lists";
import { markNotificationsRead } from "@/lib/actions/notifications";
import { deleteAccount } from "@/lib/actions/profile";
import { setAdmin } from "@/lib/actions/admin";
import {
  addReviewComment,
  getReviewComments,
  toggleReviewLike,
} from "@/lib/actions/reviews";
import { getNotifications } from "@/lib/queries/notifications";
import { getListPage } from "@/lib/queries/lists";
import { searchUsers } from "@/lib/queries/admin";
import { testDb, viewer } from "./setup";

const OWNER = "user-test";

async function reader(id: string, isAdmin = false) {
  const now = new Date();
  await testDb.user.create({
    data: {
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      isAdmin,
      createdAt: now,
      updatedAt: now,
    },
  });
}

async function sharedList() {
  const res = await createList({ title: "Clube", visibility: "SHARED" });
  return res.ok ? res.data!.id : "";
}

async function reviewOf(userId: string, hidden = false) {
  return testDb.review.create({
    data: {
      userId,
      bookId: "book-1",
      rating: 4,
      text: "Bom",
      hiddenAt: hidden ? new Date() : null,
    },
  });
}

const notices = (userId: string) =>
  testDb.notification.count({ where: { userId } });

beforeEach(() => reader("ana"));

describe("list invitations", () => {
  it("accepts the handle in any case", async () => {
    const id = await sharedList();
    expect((await addCollaborator(id, " @AnA ")).ok).toBe(true);
    expect((await getListPage(id, "ana"))?.viewer.isMember).toBe(true);
  });

  it("notifies only when the person actually joins", async () => {
    const id = await sharedList();
    for (let i = 0; i < 3; i++)
      expect((await addCollaborator(id, "ana")).ok).toBe(true);
    expect(await notices("ana")).toBe(1);
  });

  it("limits how many invitations one person can send", async () => {
    await reader("beto");
    viewer.id = "beto";
    const id = await sharedList();
    const results = [];
    for (let i = 0; i < 31; i++) results.push(await addCollaborator(id, "ana"));
    expect(results.filter((r) => r.ok)).toHaveLength(30);
    expect(results.at(-1)).toMatchObject({
      ok: false,
      error: expect.stringContaining("rápido demais"),
    });
  });

  it.each([
    ["leaves", async (id: string) => as("ana", () => leaveList(id))],
    ["is removed", async (id: string) => removeCollaborator(id, "ana")],
    [
      "loses access when the list goes private",
      async (id: string) =>
        updateList(id, { title: "Clube", visibility: "PRIVATE" }),
    ],
  ])("forgets the invitation when the person %s", async (_, act) => {
    const id = await sharedList();
    await addCollaborator(id, "ana");
    expect((await act(id)).ok).toBe(true);
    expect(await notices("ana")).toBe(0);
  });

  it("hides the title of a list the reader can no longer see", async () => {
    const id = await sharedList();
    await addCollaborator(id, "ana");
    expect((await getNotifications("ana")).items[0]).toMatchObject({
      text: "te adicionou na lista Clube",
      href: `/lists/${id}`,
    });

    await testDb.listMember.deleteMany({ where: { userId: "ana" } });
    await testDb.list.update({ where: { id }, data: { title: "Segredo" } });
    const [item] = (await getNotifications("ana")).items;
    expect(item).toMatchObject({
      text: "te adicionou em uma lista",
      href: "/u/teste",
    });
    expect(JSON.stringify(item)).not.toContain("Segredo");
  });

  it("treats a private list as missing for everyone else", async () => {
    const id = await sharedList();
    viewer.id = "ana";
    expect(await toggleListFollow(id)).toMatchObject({ code: "not_found" });
    expect(await removeCollaborator(id, "ana")).toMatchObject({
      code: "not_found",
    });
    expect((await leaveList(id)).ok).toBe(true);
  });
});

async function as<T>(id: string, fn: () => Promise<T>) {
  viewer.id = id;
  try {
    return await fn();
  } finally {
    viewer.id = OWNER;
  }
}

describe("repeated notifications", () => {
  it.each(["read", "unread"])(
    "a like taken back and given again stays one notice when %s",
    async (state) => {
      const review = await reviewOf("ana");
      await toggleReviewLike(review.id);
      if (state === "read")
        await as("ana", () => markNotificationsRead(new Date().toISOString()));
      for (let i = 0; i < 4; i++) await toggleReviewLike(review.id);
      expect(await testDb.reviewLike.count()).toBe(1);
      expect(await notices("ana")).toBe(1);
      expect((await getNotifications("ana")).unread).toBe(
        state === "read" ? 0 : 1,
      );
    },
  );

  it("following a list again does not notify twice", async () => {
    const res = await createList({ title: "Mar", visibility: "PUBLIC" });
    const id = res.ok ? res.data!.id : "";
    viewer.id = "ana";
    await toggleListFollow(id);
    await testDb.notification.updateMany({ data: { readAt: new Date() } });
    await toggleListFollow(id);
    await toggleListFollow(id);
    expect(await notices(OWNER)).toBe(1);
  });

  it("marks as read only what was on screen", async () => {
    const review = await reviewOf("ana");
    await toggleReviewLike(review.id);
    const seen = (await getNotifications("ana")).items[0].at;
    await testDb.notification.create({
      data: {
        userId: "ana",
        actorId: OWNER,
        kind: "REVIEW_COMMENTED",
        reviewId: review.id,
        createdAt: new Date(Date.parse(seen) + 1000),
      },
    });
    await as("ana", () => markNotificationsRead(seen));
    expect((await getNotifications("ana")).unread).toBe(1);
    expect((await markNotificationsRead("ontem")).ok).toBe(false);
  });
});

describe("hidden reviews", () => {
  it("take no likes or comments and show none", async () => {
    const review = await reviewOf("ana", true);
    await testDb.reviewComment.create({
      data: { reviewId: review.id, userId: "ana", text: "Oi" },
    });
    expect(await toggleReviewLike(review.id)).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await addReviewComment(review.id, "Oi")).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(await getReviewComments(review.id)).toEqual([]);
    expect(await notices("ana")).toBe(0);
  });
});

describe("the last admin", () => {
  it("cannot delete the account until someone else is an admin", async () => {
    await reader("chefe", true);
    viewer.id = "chefe";
    expect(await deleteAccount("chefe")).toMatchObject({
      ok: false,
      error: expect.stringContaining("única pessoa que administra"),
    });
    expect(await testDb.user.count({ where: { id: "chefe" } })).toBe(1);

    await setAdmin("ana", true);
    expect((await deleteAccount("chefe")).ok).toBe(true);
  });

  it("stays when two admins leave at the same time", async () => {
    await reader("chefe", true);
    await testDb.user.update({
      where: { id: OWNER },
      data: { isAdmin: true },
    });
    const { runAs } = await import("@/lib/actor");
    const results = await Promise.all([
      runAs("chefe", () => deleteAccount("chefe")),
      runAs(OWNER, () => deleteAccount("teste")),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await testDb.user.count({ where: { isAdmin: true } })).toBe(1);
  });
});

describe("admin user search", () => {
  it("counts shelf, reviews and tickets of each person", async () => {
    await testDb.userBook.create({
      data: { userId: "ana", bookId: "book-1", status: "READ" },
    });
    await reviewOf("ana");
    await testDb.supportTicket.create({
      data: { userId: OWNER, subject: "Ajuda", category: "OTHER" },
    });
    const { users } = await searchUsers("", 0);
    const counts = Object.fromEntries(
      users.map((u) => [u.handle, [u.shelf, u.reviews, u.tickets]]),
    );
    expect(counts).toEqual({ ana: [1, 1, 0], teste: [0, 0, 1] });
  });
});
