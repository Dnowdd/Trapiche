import { beforeEach, describe, expect, it } from "vitest";
import { reportContent } from "@/lib/actions/reports";
import { openTicket, sendSupportMessage } from "@/lib/actions/support";
import { ATTACHMENTS_MAX_PER_DAY } from "@/lib/support";
import { sentEmails, testDb, viewer } from "./setup";

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

const addUser = (id: string, isAdmin = false) =>
  testDb.user.create({
    data: {
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      isAdmin,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

const ticket = (files?: FormData) =>
  openTicket(
    { subject: "Não abre", category: "BUG", body: "A página não abre." },
    files,
  );

function images(count: number) {
  const form = new FormData();
  for (let i = 0; i < count; i++) {
    form.append("file", new File([PNG], `${i}.png`, { type: "image/png" }));
    form.append("width", "10");
    form.append("height", "10");
  }
  return form;
}

beforeEach(async () => {
  await addUser("chefe", true);
  await addUser("bia");
});

describe("e-mails to who runs the site", () => {
  it("go out once for each new report", async () => {
    viewer.id = "bia";
    for (let i = 0; i < 2; i++)
      expect(
        (await reportContent({ profileId: "user-test", reason: "offensive" }))
          .ok,
      ).toBe(true);
    expect(sentEmails).toEqual([
      { kind: "admin-alert", to: "chefe@example.com" },
    ]);
  });

  it("go out once an hour for each ticket, and never to the sender", async () => {
    const opened = await ticket();
    const id = opened.ok ? opened.data!.id : "";
    await sendSupportMessage(id, "Mais um detalhe.");
    expect(sentEmails).toHaveLength(1);

    viewer.id = "chefe";
    await ticket();
    expect(sentEmails).toHaveLength(1);
  });
});

describe("images sent to support", () => {
  it("have a daily limit for each reader, but not for the team", async () => {
    const opened = await ticket(images(3));
    const id = opened.ok ? opened.data!.id : "";
    for (let sent = 3; sent < ATTACHMENTS_MAX_PER_DAY; sent += 3)
      expect((await sendSupportMessage(id, "", images(3))).ok).toBe(true);
    const refused = await sendSupportMessage(id, "", images(1));
    expect(refused).toMatchObject({ ok: false });
    expect((await sendSupportMessage(id, "Só texto")).ok).toBe(true);

    viewer.id = "chefe";
    expect((await sendSupportMessage(id, "", images(1))).ok).toBe(true);
    expect(await testDb.supportAttachment.count()).toBe(
      ATTACHMENTS_MAX_PER_DAY + 1,
    );
  });
});
