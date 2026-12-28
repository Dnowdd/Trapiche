import { beforeEach, describe, expect, it } from "vitest";
import { dismissSearchMiss, setAdmin } from "@/lib/actions/admin";
import { deleteOldSearchMisses } from "@/lib/maintenance";
import {
  getAdminOverview,
  getSearchMisses,
  getWeeklyCohorts,
  searchUsers,
} from "@/lib/queries/admin";
import { recordSearchMiss } from "@/lib/search-misses";
import { testDb, viewer } from "./setup";

async function addUser(id: string, handle: string, isAdmin = false) {
  const now = new Date();
  await testDb.user.create({
    data: {
      id,
      name: handle,
      email: `${handle}@example.com`,
      emailVerified: true,
      handle,
      isAdmin,
      createdAt: now,
      updatedAt: now,
    },
  });
}

const admin = (id: string) =>
  testDb.user
    .findUniqueOrThrow({ where: { id }, select: { isAdmin: true } })
    .then((u) => u.isAdmin);

beforeEach(async () => {
  await addUser("user-admin", "chefe", true);
  await addUser("user-other", "outra");
});

describe("admin", () => {
  it("only lets admins change roles and keeps at least one admin", async () => {
    expect((await setAdmin("user-other", true)).ok).toBe(false);
    expect(await admin("user-other")).toBe(false);

    viewer.id = "user-admin";
    expect((await setAdmin("user-admin", false)).ok).toBe(false);
    expect((await setAdmin("user-other", true)).ok).toBe(true);
    expect(await admin("user-other")).toBe(true);
    expect((await setAdmin("user-admin", false)).ok).toBe(true);
    expect(await admin("user-admin")).toBe(false);
  });

  it("counts who shelved a book and who came back", async () => {
    const day = 86_400_000;
    const joined = new Date(Date.now() - 10 * day);
    await testDb.user.updateMany({
      where: { id: { in: ["user-test", "user-other"] } },
      data: { createdAt: joined },
    });
    await testDb.userBook.create({
      data: {
        userId: "user-test",
        bookId: "book-1",
        status: "WANT",
        updatedAt: joined,
      },
    });
    const week = () =>
      getWeeklyCohorts().then(([{ joined, shelved, settled, returned }]) => ({
        joined,
        shelved,
        settled,
        returned,
      }));
    expect(await week()).toEqual({
      joined: 2,
      shelved: 1,
      settled: 2,
      returned: 0,
    });
    await testDb.activity.create({
      data: { userId: "user-test", kind: "STARTED", bookId: "book-1" },
    });
    expect((await week()).returned).toBe(1);
  });

  it("lists the searches that found nothing", async () => {
    await testDb.searchMiss.deleteMany();
    await recordSearchMiss("Livro Raro", "1.1.1.1");
    await recordSearchMiss("outro livro", "1.1.1.1");
    await recordSearchMiss("livro  raro", "2.2.2.2");
    await recordSearchMiss("alguem@example.com", "2.2.2.2");
    expect(await getSearchMisses(0)).toMatchObject({
      total: 2,
      items: [
        { label: "Livro Raro", count: 2 },
        { label: "outro livro", count: 1 },
      ],
    });

    expect((await dismissSearchMiss("livro raro")).ok).toBe(false);
    viewer.id = "user-admin";
    expect((await dismissSearchMiss("livro raro")).ok).toBe(true);
    expect((await getSearchMisses(0)).total).toBe(1);

    expect(await deleteOldSearchMisses()).toEqual({ deleted: 0 });
    const later = new Date(Date.now() + 91 * 86_400_000);
    expect(await deleteOldSearchMisses(later)).toEqual({ deleted: 1 });
  });

  it("searches users and summarizes the product", async () => {
    expect((await searchUsers("@outr", 0)).users.map((u) => u.handle)).toEqual([
      "outra",
    ]);
    expect((await searchUsers("EXAMPLE.COM", 0)).total).toBe(3);
    const overview = await getAdminOverview();
    expect(overview.stats.users).toBe(3);
    expect(overview.recent).toHaveLength(3);
  });
});
