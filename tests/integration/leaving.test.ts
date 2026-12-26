import { describe, expect, it } from "vitest";
import {
  addBookToList,
  addCollaborator,
  createList,
} from "@/lib/actions/lists";
import { deleteAccount } from "@/lib/actions/profile";
import { getListPage } from "@/lib/queries/lists";
import { testDb, viewer } from "./setup";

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

describe("what stays when someone leaves", () => {
  it("keeps the books a collaborator added to someone else's list", async () => {
    await reader("ana");
    const list = await createList({ title: "Nossa", visibility: "SHARED" });
    const id = list.ok ? list.data!.id : "";
    await addCollaborator(id, "ana");
    viewer.id = "ana";
    expect((await addBookToList(id, "book-1")).ok).toBe(true);
    expect((await deleteAccount("ana")).ok).toBe(true);

    const page = await getListPage(id, "user-test");
    expect(page?.items.map((i) => [i.book.id, i.addedBy])).toEqual([
      ["book-1", null],
    ]);
  });

  it("keeps support replies and reports after their author leaves", async () => {
    await reader("equipe", true);
    const ticket = await testDb.supportTicket.create({
      data: {
        userId: "user-test",
        subject: "Ajuda",
        category: "OTHER",
        messages: {
          create: [
            { authorId: "user-test", body: "Oi" },
            { authorId: "equipe", body: "Resolvido", staff: true },
          ],
        },
      },
    });
    const review = await testDb.review.create({
      data: { userId: "user-test", bookId: "book-1", rating: 3, text: "Oi" },
    });
    await testDb.report.create({
      data: { reporterId: "equipe", reviewId: review.id, reason: "Spam" },
    });

    await testDb.user.delete({ where: { id: "equipe" } });

    const messages = await testDb.supportMessage.findMany({
      where: { ticketId: ticket.id },
      orderBy: { createdAt: "asc" },
    });
    expect(messages.map((m) => m.body).sort()).toEqual(["Oi", "Resolvido"]);
    expect(await testDb.report.count({ where: { reporterId: null } })).toBe(1);
  });
});
