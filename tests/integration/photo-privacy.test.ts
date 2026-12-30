import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/avatars/[id]/route";
import { updatePrivacy } from "@/lib/actions/profile";
import { handleAppRequest } from "@/lib/app-api/handle";
import type { ProfileVisibility } from "@/lib/generated/prisma/client";
import { ANY_MEMBER, uploadedPhoto } from "@/lib/photos";
import { getHomeReviews } from "@/lib/queries/home";
import { getProfile } from "@/lib/queries/profile";
import { testDb, viewer } from "./setup";

let photo = "";

beforeEach(async () => {
  const now = new Date();
  await testDb.user.createMany({
    data: ["other", "boss"].map((id) => ({
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      isAdmin: id === "boss",
      createdAt: now,
      updatedAt: now,
    })),
  });
  const avatar = await testDb.userAvatar.create({
    data: {
      userId: "user-test",
      data: new Uint8Array([1, 2, 3]),
      mimeType: "image/png",
    },
  });
  photo = uploadedPhoto("user-test", avatar.updatedAt);
  await testDb.user.update({
    where: { id: "user-test" },
    data: { image: photo },
  });
  await testDb.review.create({
    data: {
      userId: "user-test",
      bookId: "book-1",
      rating: 5,
      text: "Ótimo",
    },
  });
});

const setPhoto = (photoVisibility: ProfileVisibility) =>
  testDb.user.update({
    where: { id: "user-test" },
    data: { photoVisibility },
  });

const load = (url: string) =>
  GET(new Request(`http://localhost${url}`), {
    params: Promise.resolve({ id: "user-test" }),
  });

async function statusFor(viewerId: string | null, url = photo) {
  viewer.id = viewerId;
  return (await load(url)).status;
}

async function seenBy(viewerId: string | null) {
  const profile = await getProfile("teste", viewerId);
  return profile!.user.image;
}

describe("photo privacy", () => {
  it("shows a public photo to everyone, with the plain link", async () => {
    for (const id of [null, "other", "user-test"])
      expect(await seenBy(id)).toBe(photo);
    const res = await load(photo);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("public");
  });

  it("keeps a members photo from visitors, on pages and on its own link", async () => {
    await setPhoto("MEMBERS");
    expect(await seenBy(null)).toBeNull();
    const signed = await seenBy("other");
    expect(signed).toMatch(/&s=/);
    expect(await statusFor(null)).toBe(404);
    expect(await statusFor(null, `${photo}&s=forged`)).toBe(404);
    expect(await statusFor("other")).toBe(200);
    viewer.id = null;
    const res = await load(signed!);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("private");

    await setPhoto("PRIVATE");
    expect((await load(signed!)).status).toBe(404);
  });

  it("keeps a private photo to its owner and the team", async () => {
    await setPhoto("PRIVATE");
    expect(await seenBy("other")).toBeNull();
    expect(await seenBy("user-test")).toMatch(/&s=/);
    expect(await statusFor("other")).toBe(404);
    expect(await statusFor("user-test")).toBe(200);
    expect(await statusFor("boss")).toBe(200);
  });

  it("splits the cached home between visitors and members", async () => {
    await setPhoto("MEMBERS");
    expect((await getHomeReviews(6, null))[0].image).toBeNull();
    expect((await getHomeReviews(6, null, ANY_MEMBER))[0].image).toMatch(/&s=/);
    await setPhoto("PRIVATE");
    expect((await getHomeReviews(6, null, ANY_MEMBER))[0].image).toBeNull();
  });

  it("is saved from the settings and ignores unknown values", async () => {
    const flags = {
      showShelf: true,
      showDiary: true,
      showActivity: true,
      showGoal: true,
      showLikes: true,
      showCity: true,
      searchIndexing: true,
    };
    const saved = () =>
      testDb.user
        .findUniqueOrThrow({ where: { id: "user-test" } })
        .then((u) => u.photoVisibility);
    const save = (photoVisibility?: ProfileVisibility) =>
      updatePrivacy({ profileVisibility: "PUBLIC", photoVisibility, ...flags });
    expect((await save("MEMBERS")).ok).toBe(true);
    expect(await saved()).toBe("MEMBERS");
    expect((await save()).ok).toBe(true);
    expect(await saved()).toBe("MEMBERS");
    expect((await save("FRIENDS" as ProfileVisibility)).ok).toBe(false);
  });

  it("follows the app api, which can also change it", async () => {
    const call = async (method: string, params = {}) => {
      const res = await handleAppRequest(
        new Request("http://localhost:3100/api/app/v1", {
          method: "POST",
          headers: {
            Origin: "http://localhost:3100",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ calls: [{ method, params }] }),
        }),
      );
      return res.json();
    };
    const { results } = await call("me.setPrivacy", {
      photoVisibility: "PRIVATE",
    });
    expect(results[0].ok).toBe(true);
    viewer.id = "other";
    const seen = await call("users.byHandle", { handle: "teste" });
    expect(
      seen.users.find((u: { id: string }) => u.id === "user-test"),
    ).toEqual(expect.objectContaining({ image: null }));
    const cities = await call("cities.search", { q: "recife" });
    expect(cities.results[0].data.cities[0]).toBe("Recife, PE");
  });
});
