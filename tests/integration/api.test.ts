import { beforeEach, describe, expect, it } from "vitest";
import {
  becomeDeveloper,
  createApiKey,
  revokeApiKey,
} from "@/lib/actions/developer";
import { GET as me } from "@/app/api/v1/me/route";
import { GET as shelf } from "@/app/api/v1/shelf/route";
import { GET as readings } from "@/app/api/v1/readings/route";
import { GET as lists } from "@/app/api/v1/lists/route";
import { GET as list } from "@/app/api/v1/lists/[id]/route";
import { GET as items } from "@/app/api/v1/lists/[id]/items/route";
import { GET as sessions } from "@/app/api/v1/shelf/[bookId]/sessions/route";
import { GET as goal } from "@/app/api/v1/goals/[year]/route";
import * as loansRoute from "@/app/api/v1/loans/route";
import * as missing from "@/app/api/v1/[[...path]]/route";
import { SHELF_EXAMPLE } from "@/components/developer/endpoints";
import { testDb, viewer } from "./setup";

const BASE = "http://localhost/api/v1";

function call(
  handler: (req: Request, ctx: { params: Promise<never> }) => Promise<Response>,
  path: string,
  key?: string,
  params: Record<string, string> = {},
) {
  return handler(
    new Request(`${BASE}${path}`, {
      headers: key ? { Authorization: `Bearer ${key}` } : {},
    }),
    { params: Promise.resolve(params) } as { params: Promise<never> },
  );
}

async function newKey() {
  await becomeDeveloper();
  const res = await createApiKey("teste");
  if (!res.ok) throw new Error(res.error);
  return res.data!.key;
}

beforeEach(async () => {
  const now = new Date();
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
  for (let i = 0; i < 25; i++)
    await testDb.book.create({
      data: {
        id: i % 2 ? `OL${i}M` : `g-${i}`,
        title: `Livro ${String(i).padStart(2, "0")}`,
        authors: ["Autora"],
        pageCount: 100,
        publisher: "Editora",
        coverUrl: "https://covers.example/x.jpg",
      },
    });
  for (let i = 0; i < 25; i++)
    await testDb.userBook.create({
      data: {
        userId: "user-test",
        bookId: i % 2 ? `OL${i}M` : `g-${i}`,
        status: i < 5 ? "READING" : "READ",
        statusChangedAt: new Date(Date.now() - i * 1000),
        liked: i === 3,
      },
    });
});

describe("developer api", () => {
  it("requires a valid, active key from a developer", async () => {
    expect((await call(me, "/me")).status).toBe(401);
    expect((await call(me, "/me", "trp_live_" + "x".repeat(32))).status).toBe(
      401,
    );
    expect((await createApiKey("antes")).ok).toBe(false);

    const key = await newKey();
    const ok = await call(me, "/me", key);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("X-RateLimit-Limit")).toBe("60");
    const body = await ok.json();
    expect(body.data).toMatchObject({ handle: "teste" });
    expect(body.data.shelf).toEqual({ READING: 5, READ: 20 });
    expect(JSON.stringify(body)).not.toContain("email");

    const stored = await testDb.apiKey.findFirstOrThrow({});
    expect(stored.hash).not.toBe(key);
    expect(stored.lastUsedAt).not.toBeNull();

    viewer.id = "user-other";
    expect((await revokeApiKey(stored.id)).ok).toBe(false);
    viewer.id = "user-test";
    expect((await revokeApiKey(stored.id)).ok).toBe(true);
    expect((await call(me, "/me", key)).status).toBe(401);
  });

  it("paginates and filters the shelf", async () => {
    const key = await newKey();
    const res = await call(shelf, "/shelf?per_page=10&page=3", key);
    const body = await res.json();
    expect(body.pagination).toEqual({
      page: 3,
      perPage: 10,
      totalPages: 3,
      totalItems: 25,
    });
    expect(body.data).toHaveLength(5);

    const reading = await (
      await call(shelf, "/shelf?status=reading", key)
    ).json();
    expect(reading.pagination.totalItems).toBe(5);
    const liked = await (await call(shelf, "/shelf?liked=true", key)).json();
    expect(liked.data.map((d: { book: { id: string } }) => d.book.id)).toEqual([
      "OL3M",
    ]);
    const search = await (await call(shelf, "/shelf?q=livro 07", key)).json();
    expect(search.pagination.totalItems).toBe(1);

    const google = body.data.find(
      (d: { book: { source: string } }) => d.book.source === "google_books",
    ).book;
    expect(google).not.toHaveProperty("coverUrl");
    expect(google).not.toHaveProperty("publisher");
    const open = body.data.find(
      (d: { book: { source: string } }) => d.book.source === "open_library",
    ).book;
    expect(open.coverUrl).toBe("https://covers.example/x.jpg");

    for (const bad of [
      "/shelf?per_page=500",
      "/shelf?page=0",
      "/shelf?page=abc",
      "/shelf?status=LIDO",
      "/shelf?liked=sim",
      "/shelf?sort=random",
    ]) {
      const r = await call(shelf, bad, key);
      expect(r.status).toBe(400);
      expect((await r.json()).error.code).toBe("invalid_parameter");
    }
  });

  it("returns readings with partial dates and filters by year", async () => {
    const key = await newKey();
    await testDb.reading.create({
      data: {
        userId: "user-test",
        bookId: "OL1M",
        number: 1,
        status: "FINISHED",
        startedAt: new Date(Date.UTC(2025, 4, 1)),
        startPrecision: "MONTH",
        endedAt: new Date(Date.UTC(2025, 11, 20)),
      },
    });
    const body = await (
      await call(readings, "/readings?status=FINISHED&year=2025", key)
    ).json();
    expect(body.pagination.totalItems).toBe(1);
    expect(body.data[0]).toMatchObject({
      startedAt: "2025-05",
      endedAt: "2025-12-20",
    });
    expect(
      (await (await call(readings, "/readings?year=2024", key)).json())
        .pagination.totalItems,
    ).toBe(0);
  });

  it("only shows lists the key owner can see", async () => {
    const key = await newKey();
    const mine = await testDb.list.create({
      data: {
        ownerId: "user-test",
        title: "Minha privada",
        visibility: "PRIVATE",
        members: { create: { userId: "user-test", role: "OWNER" } },
        items: { create: { bookId: "OL1M", addedById: "user-test" } },
      },
    });
    const hidden = await testDb.list.create({
      data: {
        ownerId: "user-other",
        title: "Secreta",
        visibility: "PRIVATE",
        members: { create: { userId: "user-other", role: "OWNER" } },
      },
    });
    const open = await testDb.list.create({
      data: {
        ownerId: "user-other",
        title: "Pública",
        visibility: "PUBLIC",
        members: { create: { userId: "user-other", role: "OWNER" } },
      },
    });

    const all = await (await call(lists, "/lists", key)).json();
    expect(all.data.map((l: { id: string }) => l.id)).toEqual([mine.id]);
    expect(
      (await call(list, `/lists/${open.id}`, key, { id: open.id })).status,
    ).toBe(200);
    expect(
      (await call(list, `/lists/${hidden.id}`, key, { id: hidden.id })).status,
    ).toBe(404);
    expect(
      (await call(items, `/lists/${hidden.id}/items`, key, { id: hidden.id }))
        .status,
    ).toBe(404);
    const its = await (
      await call(items, `/lists/${mine.id}/items`, key, { id: mine.id })
    ).json();
    expect(its.pagination.totalItems).toBe(1);
    expect(its.data[0]).toMatchObject({ addedBy: "teste" });
  });

  it("rate limits each key", async () => {
    const key = await newKey();
    let last: Response | null = null;
    for (let i = 0; i < 61; i++) last = await call(me, "/me", key);
    expect(last!.status).toBe(429);
    expect(last!.headers.get("Retry-After")).not.toBeNull();
    expect((await last!.json()).error.code).toBe("rate_limited");
  });

  it("answers 400, not 500, to input it cannot use", async () => {
    const key = await newKey();
    for (const path of [
      "/shelf?sort=toString",
      "/shelf?page=99999999999999999999",
      "/shelf?q=a%00b",
      "/shelf?tag=%00",
    ]) {
      const res = await call(shelf, path, key);
      expect([path, res.status]).toEqual([path, 400]);
      expect((await res.json()).error.code).toBe("invalid_parameter");
    }
    for (const year of ["99999999", "1e3"])
      expect((await call(goal, `/goals/${year}`, key, { year })).status).toBe(
        400,
      );
    expect(
      (await call(sessions, "/shelf/x/sessions", key, { bookId: "a\0b" }))
        .status,
    ).toBe(400);
  });

  it("paginates loans like the other lists", async () => {
    const key = await newKey();
    await testDb.loan.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({
        userId: "user-test",
        bookId: "OL1M",
        person: `Pessoa ${i}`,
        lentAt: new Date(Date.UTC(2026, 0, 1)),
        returnedAt: i < 22 ? new Date(Date.UTC(2026, 1, 1)) : null,
      })),
    });
    await testDb.loan.create({
      data: {
        userId: "user-other",
        bookId: "OL1M",
        person: "Alheia",
        lentAt: new Date(),
      },
    });
    const seen = new Set<string>();
    for (const page of [1, 2]) {
      const body = await (
        await call(loansRoute.GET, `/loans?page=${page}`, key)
      ).json();
      expect(body.pagination).toEqual({
        page,
        perPage: 20,
        totalPages: 2,
        totalItems: 25,
      });
      for (const loan of body.data) seen.add(loan.id);
    }
    expect(seen.size).toBe(25);
    const open = await (
      await call(loansRoute.GET, "/loans?open=true", key)
    ).json();
    expect(open.pagination.totalItems).toBe(3);
  });

  it("answers unknown routes in the API format, for any method", async () => {
    for (const [method, handler] of Object.entries(missing)) {
      const res = handler(new Request(`${BASE}/nada`, { method }));
      expect(res.status).toBe(404);
      expect((await res.json()).error.code).toBe("not_found");
    }
    expect(Object.keys(missing).sort()).toEqual([
      "DELETE",
      "GET",
      "OPTIONS",
      "PATCH",
      "POST",
      "PUT",
    ]);
  });

  it("documents the shelf with the fields it really returns", async () => {
    const key = await newKey();
    const tag = await testDb.tag.create({
      data: { userId: "user-test", name: "clube", color: "#433e12" },
    });
    const entry = await testDb.userBook.findFirstOrThrow({
      where: { userId: "user-test", bookId: "OL1M" },
    });
    await testDb.userBookTag.create({
      data: { userBookId: entry.id, tagId: tag.id },
    });
    const body = await (await call(shelf, `/shelf?tag=${tag.id}`, key)).json();
    const shape = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.slice(0, 1).map(shape)
        : value && typeof value === "object"
          ? Object.fromEntries(
              Object.entries(value).map(([k, v]) => [k, shape(v)]),
            )
          : "value";
    expect(shape(body)).toEqual(shape(SHELF_EXAMPLE));
  });
});
