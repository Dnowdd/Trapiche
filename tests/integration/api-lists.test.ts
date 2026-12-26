import { beforeEach, describe, expect, it } from "vitest";
import { becomeDeveloper, createApiKey } from "@/lib/actions/developer";
import { DELETE as deleteList } from "@/app/api/v1/lists/[id]/route";
import { POST as addItem } from "@/app/api/v1/lists/[id]/items/route";
import { DELETE as removeItem } from "@/app/api/v1/lists/[id]/items/[bookId]/route";
import { testDb, viewer } from "./setup";

let key = "";

const request = (method: string, body?: unknown) =>
  new Request("http://localhost/api/v1/lists", {
    method,
    headers: { Authorization: `Bearer ${key}` },
    body: body ? JSON.stringify(body) : undefined,
  });

async function outcome(res: Response) {
  return [res.status, (await res.json()).error?.code];
}

beforeEach(async () => {
  await becomeDeveloper();
  const res = await createApiKey("app", true);
  key = res.ok ? res.data!.key : "";
  viewer.id = null;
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
    },
  });
  await testDb.list.createMany({
    data: [
      { id: "publica", ownerId: "ana", title: "Dela", visibility: "PUBLIC" },
      {
        id: "privada",
        ownerId: "ana",
        title: "Só dela",
        visibility: "PRIVATE",
      },
    ],
  });
});

describe("api lists of someone else", () => {
  it.each([
    ["sumiu", 404, "not_found"],
    ["privada", 404, "not_found"],
    ["publica", 403, "forbidden"],
  ])("answers writes to %s with %i", async (id, status, code) => {
    const list = { params: Promise.resolve({ id }) };
    const item = { params: Promise.resolve({ id, bookId: "book-1" }) };
    expect(await outcome(await deleteList(request("DELETE"), list))).toEqual([
      status,
      code,
    ]);
    expect(
      await outcome(await addItem(request("POST", { bookId: "book-1" }), list)),
    ).toEqual([status, code]);
    expect(await outcome(await removeItem(request("DELETE"), item))).toEqual([
      status,
      code,
    ]);
    expect(await testDb.list.count()).toBe(2);
  });
});
