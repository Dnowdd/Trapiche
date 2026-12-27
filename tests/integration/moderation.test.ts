import { beforeEach, describe, expect, it } from "vitest";
import { setAdmin, setSuspended } from "@/lib/actions/admin";
import { createList, updateList } from "@/lib/actions/lists";
import {
  reportContent,
  resolveReport,
  restoreContent,
} from "@/lib/actions/reports";
import { generateKey } from "@/lib/api/keys";
import { getHomeLists, getHomeReviews } from "@/lib/queries/home";
import { getListPage } from "@/lib/queries/lists";
import { getProfile } from "@/lib/queries/profile";
import { getReports } from "@/lib/queries/reports";
import { GET as meRoute } from "@/app/api/v1/me/route";
import { sentEmails, testDb, viewer } from "./setup";

const AUTHOR = "user-test";

async function person(id: string, isAdmin = false) {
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

async function publicList() {
  viewer.id = AUTHOR;
  const res = await createList({ title: "Ofensa", visibility: "PUBLIC" });
  if (!res.ok) throw new Error(res.error);
  const id = res.data!.id;
  await testDb.listItem.create({
    data: { listId: id, bookId: "book-1", addedById: AUTHOR },
  });
  return id;
}

const review = (
  text: string,
  hiddenAt: Date | null = null,
  bookId = "book-1",
) =>
  testDb.review.create({
    data: { userId: AUTHOR, bookId, rating: 1, text, hiddenAt },
  });

const openReport = async () => (await getReports("OPEN"))[0];

beforeEach(async () => {
  await person("chefe", true);
  await person("bia");
});

describe("reporting lists and profiles", () => {
  it("hides a list from everyone but its members, and brings it back", async () => {
    const id = await publicList();
    expect((await reportContent({ listId: id, reason: "spam" })).ok).toBe(
      false,
    );
    viewer.id = "bia";
    expect((await reportContent({ listId: id, reason: "spam" })).ok).toBe(true);

    viewer.id = "chefe";
    const report = await openReport();
    expect(report).toMatchObject({ kind: "list", text: "Ofensa" });
    expect((await resolveReport(report.id, "hide")).ok).toBe(true);
    expect(await getHomeLists()).toEqual([]);
    expect(await getListPage(id, null)).toBeNull();
    expect(await getListPage(id, "bia")).toBeNull();
    expect((await getListPage(id, AUTHOR))?.hidden).toBe(true);

    viewer.id = AUTHOR;
    await updateList(id, { title: "Outro nome", visibility: "PUBLIC" });
    expect(await getListPage(id, "bia")).toBeNull();

    viewer.id = "chefe";
    expect((await restoreContent(report.id)).ok).toBe(true);
    expect((await getListPage(id, "bia"))?.title).toBe("Outro nome");
  });

  it("does not reveal a private list through a report", async () => {
    viewer.id = AUTHOR;
    const res = await createList({ title: "Só minha", visibility: "PRIVATE" });
    viewer.id = "bia";
    expect(
      await reportContent({
        listId: res.ok ? res.data!.id : "",
        reason: "spam",
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
  });

  it("clears the photo and bio of a reported profile", async () => {
    await testDb.user.update({
      where: { id: AUTHOR },
      data: { bio: "Ofensa", city: "Ofensa", image: "/x" },
    });
    viewer.id = "bia";
    expect(
      (await reportContent({ profileId: AUTHOR, reason: "impersonation" })).ok,
    ).toBe(true);
    viewer.id = "chefe";
    const report = await openReport();
    expect(report.kind).toBe("profile");
    expect((await resolveReport(report.id, "hide")).ok).toBe(true);
    expect(
      await testDb.user.findUnique({
        where: { id: AUTHOR },
        select: { bio: true, city: true, image: true },
      }),
    ).toEqual({ bio: null, city: null, image: null });
    expect((await restoreContent(report.id)).ok).toBe(false);
  });
});

describe("suspension", () => {
  it("takes the account and its content down, then restores only that", async () => {
    await testDb.book.create({
      data: { id: "book-2", title: "Outro", authors: ["Alguém"] },
    });
    const visible = await review("Visível");
    const moderated = await review("Moderada", new Date(1000), "book-2");
    const listId = await publicList();
    await testDb.session.create({
      data: {
        id: "s1",
        token: "t1",
        userId: AUTHOR,
        expiresAt: new Date(Date.now() + 86_400_000),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    viewer.id = "bia";
    await reportContent({ profileId: AUTHOR, reason: "offensive" });

    viewer.id = "chefe";
    expect((await setSuspended(AUTHOR, true)).ok).toBe(true);
    expect(sentEmails).toEqual([
      { kind: "suspended", to: "teste@example.com" },
    ]);
    expect(await testDb.session.count({ where: { userId: AUTHOR } })).toBe(0);
    expect(await getReports("OPEN")).toEqual([]);
    expect(await getProfile("teste", null)).toBeNull();
    expect(await getHomeReviews()).toEqual([]);
    expect(await getListPage(listId, null)).toBeNull();

    viewer.id = AUTHOR;
    expect(
      await createList({ title: "De volta", visibility: "PUBLIC" }),
    ).toMatchObject({ ok: false, code: "forbidden" });

    viewer.id = "chefe";
    expect((await setAdmin(AUTHOR, true)).ok).toBe(false);
    expect((await setSuspended(AUTHOR, false)).ok).toBe(true);
    expect((await getHomeReviews()).map((r) => r.id)).toEqual([visible.id]);
    expect(
      (await testDb.review.findUnique({ where: { id: moderated.id } }))
        ?.hiddenAt,
    ).toEqual(new Date(1000));
    expect(await getProfile("teste", null)).not.toBeNull();
    expect(await getListPage(listId, null)).not.toBeNull();
    expect(sentEmails).toHaveLength(1);
  });

  it("does not restore a reported item while the account is suspended", async () => {
    const { id } = await review("Ruim");
    viewer.id = "bia";
    await reportContent({ reviewId: id, reason: "offensive" });
    viewer.id = "chefe";
    const report = await openReport();
    await resolveReport(report.id, "hide");
    await setSuspended(AUTHOR, true);
    expect((await restoreContent(report.id)).ok).toBe(false);
  });

  it("is only for admins, and never for admins or yourself", async () => {
    viewer.id = "bia";
    expect((await setSuspended(AUTHOR, true)).ok).toBe(false);
    viewer.id = "chefe";
    expect((await setSuspended("chefe", true)).ok).toBe(false);
    await person("outra-chefe", true);
    expect((await setSuspended("outra-chefe", true)).ok).toBe(false);
  });

  it("stops the API keys", async () => {
    const { key, prefix, hash } = generateKey();
    await testDb.user.update({
      where: { id: AUTHOR },
      data: { developerSince: new Date() },
    });
    await testDb.apiKey.create({
      data: { userId: AUTHOR, name: "x", prefix, hash },
    });
    const call = () =>
      meRoute(
        new Request("http://localhost/api/v1/me", {
          headers: { authorization: `Bearer ${key}` },
        }),
        { params: Promise.resolve({}) },
      );
    expect((await call()).status).toBe(200);
    viewer.id = "chefe";
    await setSuspended(AUTHOR, true);
    const res = await call();
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("account_suspended");
  });
});
