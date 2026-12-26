import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { READS, WRITES, type Method } from "@/components/developer/endpoints";
import { becomeDeveloper, createApiKey } from "@/lib/actions/developer";
import { testDb, viewer } from "./setup";

type Handler = (
  req: Request,
  ctx: { params: Promise<Record<string, string>> },
) => Promise<Response>;

const ROOT = join(__dirname, "../../app/api/v1");

async function call(
  method: Method,
  path: string,
  key: string | null,
  params: Record<string, string> = {},
) {
  const file = path.replace(/\{(\w+)\}/g, "[$1]");
  const route = (await import(
    /* @vite-ignore */ join(ROOT, file, "route.ts")
  )) as Record<Method, Handler>;
  const url = path.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? "x");
  const res = await route[method](
    new Request(`http://localhost/api/v1${url}`, {
      method,
      headers: key ? { Authorization: `Bearer ${key}` } : {},
      body: method === "GET" ? undefined : "{}",
    }),
    { params: Promise.resolve(params) },
  );
  return [`${method} ${path}`, res.status, (await res.json()).error?.code];
}

async function newKey(canWrite: boolean) {
  viewer.id = "user-test";
  await becomeDeveloper();
  const res = await createApiKey("app", canWrite);
  if (!res.ok) throw new Error(res.error);
  viewer.id = null;
  return res.data!.key;
}

const writes = WRITES.flatMap((w) =>
  w.methods.map((m) => [m, w.path] as const),
);

describe("who can use the API", () => {
  it("asks every route for a key", async () => {
    for (const [method, path] of [
      ...READS.map((r) => ["GET", r.path] as const),
      ...writes,
    ])
      expect(await call(method, path, null)).toEqual([
        `${method} ${path}`,
        401,
        "missing_api_key",
      ]);
  });

  it("refuses a read-only key on every write", async () => {
    const key = await newKey(false);
    for (const [method, path] of writes)
      expect(await call(method, path, key)).toEqual([
        `${method} ${path}`,
        403,
        "insufficient_scope",
      ]);
  });
});

describe("another reader's records", () => {
  const ids: Record<string, string> = {};

  beforeEach(async () => {
    const now = new Date();
    const theirs = { userId: "user-other", bookId: "book-1" };
    await testDb.user.create({
      data: {
        id: "user-other",
        name: "Outra",
        email: "outra@example.com",
        emailVerified: true,
        handle: "outra",
        createdAt: now,
        updatedAt: now,
      },
    });
    const reading = await testDb.reading.create({
      data: { ...theirs, number: 1 },
    });
    const rows = {
      sessions: testDb.readingSession.create({
        data: {
          ...theirs,
          readingId: reading.id,
          date: now,
          pages: 1,
          minutes: 1,
          pageEnd: 1,
        },
      }),
      quotes: testDb.quote.create({ data: { ...theirs, text: "Dela" } }),
      loans: testDb.loan.create({
        data: { ...theirs, person: "Ana", lentAt: now },
      }),
      tags: testDb.tag.create({
        data: { userId: "user-other", name: "dela", color: "#433e12" },
      }),
      lists: testDb.list.create({
        data: { ownerId: "user-other", title: "Dela", visibility: "PRIVATE" },
      }),
      challenges: testDb.challenge.create({
        data: {
          userId: "user-other",
          title: "Dela",
          kind: "ANY",
          target: 1,
          startsAt: now,
          endsAt: now,
        },
      }),
    };
    for (const [name, row] of Object.entries(rows)) ids[name] = (await row).id;
  });

  it("answer 404 on every route and stay as they were", async () => {
    const key = await newKey(true);
    const targets = [
      ["PATCH", "/sessions/{id}"],
      ["DELETE", "/sessions/{id}"],
      ["GET", "/quotes/{id}"],
      ["PATCH", "/quotes/{id}"],
      ["DELETE", "/quotes/{id}"],
      ["GET", "/loans/{id}"],
      ["PATCH", "/loans/{id}"],
      ["DELETE", "/loans/{id}"],
      ["POST", "/loans/{id}/return"],
      ["PATCH", "/tags/{id}"],
      ["DELETE", "/tags/{id}"],
      ["GET", "/lists/{id}"],
      ["PATCH", "/lists/{id}"],
      ["DELETE", "/lists/{id}"],
      ["GET", "/lists/{id}/items"],
      ["DELETE", "/challenges/{id}"],
    ] as const;
    for (const [method, path] of targets) {
      const id = ids[path.split("/")[1]];
      expect(await call(method, path, key, { id })).toEqual([
        `${method} ${path}`,
        404,
        "not_found",
      ]);
    }
    expect(
      await Promise.all([
        testDb.readingSession.count(),
        testDb.quote.count(),
        testDb.loan.count({ where: { returnedAt: null } }),
        testDb.tag.count(),
        testDb.list.count(),
        testDb.challenge.count(),
      ]),
    ).toEqual([1, 1, 1, 1, 1, 1]);
  });
});
