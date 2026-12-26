import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { confirmUnsubscribe } from "@/app/(public)/emails/cancelar/actions";
import { GET, POST } from "@/app/api/email/unsubscribe/route";
import { unsubscribeUrl } from "@/lib/unsubscribe";
import { testDb } from "./setup";

const preferences = () =>
  testDb.user.findUniqueOrThrow({
    where: { id: "user-test" },
    select: { monthlyDigest: true, inactivityReminder: true },
  });

const link = () => unsubscribeUrl("user-test", "digest");
const destination = (query: string) =>
  confirmUnsubscribe(query).then(
    () => null,
    (err: { digest: string }) => err.digest,
  );

beforeEach(async () => {
  await testDb.user.update({
    where: { id: "user-test" },
    data: { monthlyDigest: true, inactivityReminder: true },
  });
});

describe("unsubscribing", () => {
  it("only opens the confirmation when the link is visited", async () => {
    const res = GET(new NextRequest(link()));
    const target = new URL(res.headers.get("location")!);
    expect(target.pathname).toBe("/emails/cancelar");
    expect(target.search).toBe(new URL(link()).search);
    expect(await preferences()).toEqual({
      monthlyDigest: true,
      inactivityReminder: true,
    });
  });

  it("turns off one kind of e-mail with the one-click POST", async () => {
    const res = await POST(
      new NextRequest(link(), {
        method: "POST",
        body: "List-Unsubscribe=One-Click",
      }),
    );
    expect(await res.json()).toEqual({ ok: true });
    expect(await preferences()).toEqual({
      monthlyDigest: false,
      inactivityReminder: true,
    });
  });

  it("refuses a token made for another reader or another e-mail", async () => {
    const now = new Date();
    await testDb.user.create({
      data: {
        id: "user-other",
        name: "Outra",
        email: "outra@example.com",
        emailVerified: true,
        handle: "outra",
        monthlyDigest: true,
        createdAt: now,
        updatedAt: now,
      },
    });
    for (const [name, value] of [
      ["u", "user-other"],
      ["k", "reminder"],
      ["t", ""],
    ]) {
      const url = new URL(link());
      url.searchParams.set(name, value);
      const res = await POST(new NextRequest(url, { method: "POST" }));
      expect([name, res.status]).toEqual([name, 400]);
      expect(await destination(url.search)).toContain("tipo=invalido");
    }
    expect(
      await testDb.user.count({
        where: { monthlyDigest: true },
      }),
    ).toBe(2);
    expect((await preferences()).inactivityReminder).toBe(true);
  });

  it("turns it off when the reader confirms, and only with a valid link", async () => {
    const { search } = new URL(link());
    expect(await destination(`${search}x`)).toContain("tipo=invalido");
    expect((await preferences()).monthlyDigest).toBe(true);
    expect(await destination(search)).toContain("tipo=digest");
    expect((await preferences()).monthlyDigest).toBe(false);
  });
});
