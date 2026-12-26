import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/me/export/route";
import {
  addBookToList,
  addCollaborator,
  createList,
} from "@/lib/actions/lists";
import { testDb, viewer } from "./setup";

describe("personal data export", () => {
  it("brings activity and list notes, never secrets or lists out of reach", async () => {
    const now = new Date();
    await testDb.user.create({
      data: {
        id: "ana",
        name: "Ana",
        email: "ana@example.com",
        emailVerified: true,
        handle: "ana",
        createdAt: now,
        updatedAt: now,
        accounts: {
          create: {
            id: "acc",
            accountId: "ana",
            providerId: "credential",
            password: "HASH-DA-SENHA",
            accessToken: "TOKEN-DE-ACESSO",
            createdAt: now,
            updatedAt: now,
          },
        },
        sessions: {
          create: {
            id: "ses",
            token: "TOKEN-DE-SESSAO",
            expiresAt: now,
            createdAt: now,
            updatedAt: now,
          },
        },
        apiKeys: {
          create: { name: "app", prefix: "tr_abc", hash: "HASH-DA-CHAVE" },
        },
      },
    });
    const shared = await createList({ title: "Clube", visibility: "SHARED" });
    const id = shared.ok ? shared.data!.id : "";
    await addCollaborator(id, "ana");
    viewer.id = "ana";
    await addBookToList(id, "book-1");
    await createList({ title: "Mar", note: "Só ondas", visibility: "PRIVATE" });

    const load = async () => (await GET()).text();
    const before = JSON.parse(await load());
    expect(before.lists[0]).toMatchObject({ title: "Mar", note: "Só ondas" });
    expect(before.addedToOthersLists).toEqual([
      expect.objectContaining({
        list: "Clube",
        book: expect.objectContaining({ id: "book-1" }),
      }),
    ]);
    expect(before.activity.map((a: { kind: string }) => a.kind)).toEqual([
      "ADDED_TO_LIST",
      "LIST_CREATED",
    ]);

    await testDb.listMember.deleteMany({
      where: { listId: id, userId: "ana" },
    });
    await testDb.list.update({ where: { id }, data: { title: "Segredo" } });
    const after = await load();
    expect(JSON.parse(after).addedToOthersLists[0].list).toBeNull();
    for (const secret of ["Segredo", "HASH-DA", "TOKEN-DE"])
      expect(after).not.toContain(secret);
  });
});
