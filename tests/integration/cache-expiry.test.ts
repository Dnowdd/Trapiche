import { describe, expect, it } from "vitest";
import { readerTag } from "@/lib/cache-tags";
import {
  addBookToList,
  createList,
  toggleListFollow,
  updateList,
} from "@/lib/actions/lists";
import {
  deleteAccount,
  removeAvatar,
  updatePrivacy,
  updateProfile,
} from "@/lib/actions/profile";
import { reportContent, resolveReport } from "@/lib/actions/reports";
import { deleteReview, saveReview } from "@/lib/actions/reviews";
import { finishBook } from "@/lib/actions/shelf";
import { expiredTags, testDb, viewer } from "./setup";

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

describe("public cache expiry", () => {
  it("drops the pages that show a reader when the profile changes", async () => {
    await updateProfile({ name: "Novo nome", handle: "novo" });
    expect([...expiredTags]).toEqual([readerTag("teste")]);

    expiredTags.clear();
    await removeAvatar();
    expect([...expiredTags]).toEqual([readerTag("novo")]);

    expiredTags.clear();
    await updatePrivacy({
      profileVisibility: "PRIVATE",
      searchIndexing: true,
      showShelf: true,
      showDiary: true,
      showActivity: true,
      showLikes: true,
      showGoal: true,
      showCity: true,
    });
    expect([...expiredTags]).toEqual([readerTag("novo")]);
  });

  it("drops the pages that show a reader when the account is deleted", async () => {
    expect((await deleteAccount("teste")).ok).toBe(true);
    expect([...expiredTags]).toEqual([readerTag("teste")]);
  });

  it("drops an edited, hidden or deleted review wherever it is shown", async () => {
    await saveReview("book-1", { rating: 4, text: "Bom" });
    const { id } = await testDb.review.findFirstOrThrow();
    expect(expiredTags).toContain(`review:${id}`);

    expiredTags.clear();
    await finishBook("book-1", { review: { rating: 5, text: "Ótimo" } });
    expect(expiredTags).toContain(`review:${id}`);

    await reader("admin", true);
    viewer.id = "admin";
    await reportContent({ reviewId: id, reason: "spam" });
    const report = await testDb.report.findFirstOrThrow();
    expiredTags.clear();
    expect((await resolveReport(report.id, "hide")).ok).toBe(true);
    expect(expiredTags).toContain(`review:${id}`);
    expect(expiredTags).toContain("book:book-1");

    viewer.id = "user-test";
    expiredTags.clear();
    await deleteReview("book-1");
    expect(expiredTags).toContain(`review:${id}`);
  });

  it("drops only the list, not every book in it, when someone follows", async () => {
    const list = await createList({ title: "Mar", visibility: "PUBLIC" });
    const id = list.ok ? list.data!.id : "";
    await addBookToList(id, "book-1");

    await reader("outra");
    viewer.id = "outra";
    expiredTags.clear();
    expect((await toggleListFollow(id)).ok).toBe(true);
    expect([...expiredTags]).toEqual([`list:${id}`]);

    viewer.id = "user-test";
    expiredTags.clear();
    await updateList(id, { title: "Mar", visibility: "PRIVATE" });
    expect([...expiredTags]).toEqual([`list:${id}`]);

    expiredTags.clear();
    await updateList(id, { title: "Mar", visibility: "PUBLIC" });
    expect(expiredTags).toContain("book:book-1");
  });
});
