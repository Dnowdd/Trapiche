import { describe, expect, it } from "vitest";
import { becomeDeveloper, createApiKey } from "@/lib/actions/developer";
import * as shelfItem from "@/app/api/v1/shelf/[bookId]/route";
import { POST as finish } from "@/app/api/v1/shelf/[bookId]/finish/route";
import { POST as abandon } from "@/app/api/v1/shelf/[bookId]/abandon/route";
import { POST as session } from "@/app/api/v1/shelf/[bookId]/sessions/route";
import { PUT as like } from "@/app/api/v1/shelf/[bookId]/like/route";
import { PUT as bookTags } from "@/app/api/v1/shelf/[bookId]/tags/route";
import { POST as newQuote } from "@/app/api/v1/quotes/route";
import * as quote from "@/app/api/v1/quotes/[id]/route";
import { POST as newTag } from "@/app/api/v1/tags/route";
import { POST as newList } from "@/app/api/v1/lists/route";
import { POST as addItem } from "@/app/api/v1/lists/[id]/items/route";
import * as review from "@/app/api/v1/reviews/[bookId]/route";
import { PUT as setGoal } from "@/app/api/v1/goals/[year]/route";
import { PATCH as patchMe } from "@/app/api/v1/me/route";
import * as loansRoute from "@/app/api/v1/loans/route";
import { POST as returnLoanRoute } from "@/app/api/v1/loans/[id]/return/route";
import * as challengesRoute from "@/app/api/v1/challenges/route";
import { PUT as formatRoute } from "@/app/api/v1/shelf/[bookId]/format/route";
import * as tagRoute from "@/app/api/v1/tags/[id]/route";
import * as listRoute from "@/app/api/v1/lists/[id]/route";
import { PUT as progressRoute } from "@/app/api/v1/shelf/[bookId]/progress/route";
import { todayISO } from "@/lib/dates";
import { testDb, viewer } from "./setup";

const BASE = "http://localhost/api/v1";
const BOOK = "book-1";

type Handler = (
  req: Request,
  ctx: { params: Promise<never> },
) => Promise<Response>;

async function call(
  handler: Handler,
  method: string,
  path: string,
  key: string,
  params: Record<string, string> = {},
  body?: unknown,
) {
  const res = await handler(
    new Request(`${BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve(params) } as { params: Promise<never> },
  );
  return { status: res.status, json: await res.json() };
}

async function key(canWrite: boolean) {
  await becomeDeveloper();
  const res = await createApiKey("app", canWrite);
  if (!res.ok) throw new Error(res.error);
  viewer.id = null;
  return res.data!.key;
}

describe("api writes", () => {
  it("refuses read-only keys", async () => {
    const k = await key(false);
    const res = await call(
      shelfItem.PUT as Handler,
      "PUT",
      `/shelf/${BOOK}`,
      k,
      { bookId: BOOK },
      { status: "WANT" },
    );
    expect(res.status).toBe(403);
    expect(res.json.error.code).toBe("insufficient_scope");
    expect(await testDb.userBook.count()).toBe(0);
  });

  it("drives the reading flow as the key owner", async () => {
    const k = await key(true);
    const p = { bookId: BOOK };
    let res = await call(
      shelfItem.PUT as Handler,
      "PUT",
      `/shelf/${BOOK}`,
      k,
      p,
      { status: "READING", startedAt: "2026-10-01" },
    );
    expect(res.status).toBe(200);
    expect(res.json.data.status).toBe("READING");

    res = await call(
      session as Handler,
      "POST",
      `/shelf/${BOOK}/sessions`,
      k,
      p,
      { date: "2026-10-02", pageEnd: 40, minutes: 30 },
    );
    expect(res.status).toBe(201);
    expect(res.json.data.currentPage).toBe(40);

    res = await call(like as Handler, "PUT", `/shelf/${BOOK}/like`, k, p, {
      liked: true,
    });
    expect(res.json.data.liked).toBe(true);
    res = await call(like as Handler, "PUT", `/shelf/${BOOK}/like`, k, p, {
      liked: true,
    });
    expect(res.json.data.liked).toBe(true);

    res = await call(finish as Handler, "POST", `/shelf/${BOOK}/finish`, k, p, {
      startedAt: "2026-10-01",
      finishedAt: "2026-10-05",
      rating: 4.5,
      review: "Bonito.",
    });
    expect(res.json.data).toMatchObject({ status: "READ", days: 5 });
    res = await call(review.GET as Handler, "GET", `/reviews/${BOOK}`, k, p);
    expect(res.json.data).toMatchObject({ rating: 4.5, text: "Bonito." });

    res = await call(
      shelfItem.DELETE as Handler,
      "DELETE",
      `/shelf/${BOOK}`,
      k,
      p,
    );
    expect(res.json).toEqual({ ok: true });
    expect((await testDb.userBook.findFirst())?.status).toBeNull();
  });

  it("returns validation errors from the shared rules", async () => {
    const k = await key(true);
    const bad = await call(
      shelfItem.PUT as Handler,
      "PUT",
      `/shelf/${BOOK}`,
      k,
      { bookId: BOOK },
      { status: "LIDO" },
    );
    expect(bad.status).toBe(400);
    const rule = await call(
      review.PUT as Handler,
      "PUT",
      `/reviews/${BOOK}`,
      k,
      { bookId: BOOK },
      { rating: 7 },
    );
    expect(rule.status).toBe(422);
    expect(rule.json.error.code).toBe("invalid_request");
    const json = await shelfItem.PUT(
      new Request(`${BASE}/shelf/${BOOK}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${k}` },
        body: "{oops",
      }),
      { params: Promise.resolve({ bookId: BOOK }) },
    );
    expect(json.status).toBe(400);
  });

  it("manages quotes, tags, lists, goals and the profile", async () => {
    const k = await key(true);
    let res = await call(
      newQuote as Handler,
      "POST",
      "/quotes",
      k,
      {},
      { bookId: BOOK, text: "Tudo é rio.", page: 3 },
    );
    expect(res.status).toBe(201);
    const id = res.json.data.id;
    res = await call(
      quote.PATCH as Handler,
      "PATCH",
      `/quotes/${id}`,
      k,
      { id },
      { private: true },
    );
    expect(res.json.data).toMatchObject({
      text: "Tudo é rio.",
      page: 3,
      private: true,
    });

    res = await call(
      newTag as Handler,
      "POST",
      "/tags",
      k,
      {},
      { name: "clube" },
    );
    const tagId = res.json.data.id;
    await call(
      shelfItem.PUT as Handler,
      "PUT",
      `/shelf/${BOOK}`,
      k,
      { bookId: BOOK },
      { status: "WANT" },
    );
    res = await call(
      bookTags as Handler,
      "PUT",
      `/shelf/${BOOK}/tags`,
      k,
      { bookId: BOOK },
      { tagIds: [tagId] },
    );
    expect(res.json.data.tags.map((t: { name: string }) => t.name)).toEqual([
      "clube",
    ]);

    res = await call(
      newList as Handler,
      "POST",
      "/lists",
      k,
      {},
      { title: "Para o verão" },
    );
    expect(res.json.data.visibility).toBe("PUBLIC");
    const listId = res.json.data.id;
    res = await call(
      addItem as Handler,
      "POST",
      `/lists/${listId}/items`,
      k,
      { id: listId },
      { bookId: BOOK },
    );
    expect(res.status).toBe(201);
    expect(await testDb.listItem.count({ where: { listId } })).toBe(1);

    const year = todayISO().slice(0, 4);
    res = await call(
      setGoal as Handler,
      "PUT",
      `/goals/${year}`,
      k,
      { year },
      { target: 12 },
    );
    expect(res.json.data.target).toBe(12);

    res = await call(
      patchMe as Handler,
      "PATCH",
      "/me",
      k,
      {},
      {
        bio: "Leio no ônibus.",
        privacy: { profileVisibility: "MEMBERS" },
        notifications: { monthlyDigest: true },
      },
    );
    expect(res.json.data).toMatchObject({
      name: "Leitora Teste",
      bio: "Leio no ônibus.",
      privacy: { profileVisibility: "MEMBERS", showShelf: true },
      notifications: { monthlyDigest: true, inactivityReminder: false },
    });

    res = await call(quote.DELETE as Handler, "DELETE", `/quotes/${id}`, k, {
      id,
    });
    expect(res.json).toEqual({ ok: true });
  });

  it("cannot touch another reader's quote", async () => {
    const now = new Date();
    await testDb.user.create({
      data: {
        id: "u2",
        name: "Outra",
        email: "o@x.com",
        emailVerified: true,
        handle: "outra2",
        createdAt: now,
        updatedAt: now,
      },
    });
    const q = await testDb.quote.create({
      data: { userId: "u2", bookId: BOOK, text: "Dela" },
    });
    const k = await key(true);
    const res = await call(
      quote.DELETE as Handler,
      "DELETE",
      `/quotes/${q.id}`,
      k,
      { id: q.id },
    );
    expect(res.status).toBe(404);
    expect(await testDb.quote.count()).toBe(1);
  });

  it("handles loans, challenges and reading formats", async () => {
    const k = await key(true);
    let res = await call(
      loansRoute.POST as Handler,
      "POST",
      "/loans",
      k,
      {},
      { bookId: BOOK, person: "Ana", dueAt: "2099-01-01" },
    );
    expect(res.status).toBe(201);
    expect(res.json.data).toMatchObject({
      person: "Ana",
      overdue: false,
      returnedAt: null,
    });
    const loanId = res.json.data.id;
    res = await call(
      returnLoanRoute as Handler,
      "POST",
      `/loans/${loanId}/return`,
      k,
      { id: loanId },
      {},
    );
    expect(res.json.data.returnedAt).not.toBeNull();
    res = await call(loansRoute.GET as Handler, "GET", "/loans?open=true", k);
    expect(res.json.data).toEqual([]);

    res = await call(
      challengesRoute.POST as Handler,
      "POST",
      "/challenges",
      k,
      {},
      {
        title: "Longos",
        kind: "LONG",
        target: 2,
        startsAt: "2026-01-01",
        endsAt: "2026-12-31",
      },
    );
    expect(res.status).toBe(201);
    expect(res.json.data).toMatchObject({
      title: "Longos",
      done: 0,
      description: "com 400+ páginas",
    });
    res = await call(
      challengesRoute.POST as Handler,
      "POST",
      "/challenges",
      k,
      {},
      {
        title: "Temporada Jorge Amado",
        kind: "AUTHOR",
        value: "Jorge Amado",
        target: 2,
      },
    );
    expect(res.status).toBe(201);
    expect(res.json.data).toMatchObject({ endsAt: null, ended: false });

    await call(
      shelfItem.PUT as Handler,
      "PUT",
      `/shelf/${BOOK}`,
      k,
      { bookId: BOOK },
      { status: "READING" },
    );
    res = await call(
      formatRoute as Handler,
      "PUT",
      `/shelf/${BOOK}/format`,
      k,
      { bookId: BOOK },
      { format: "AUDIO", audioLength: 300 },
    );
    expect(res.json.data).toMatchObject({
      format: "AUDIO",
      audioLength: 300,
      progress: 0,
    });
  });

  it("refuses a review without a rating instead of dropping the text", async () => {
    const k = await key(true);
    const p = { bookId: BOOK };
    for (const [handler, method, path, body] of [
      [finish, "POST", `/shelf/${BOOK}/finish`, { review: "Bonito." }],
      [review.PUT, "PUT", `/reviews/${BOOK}`, { text: "Bonito." }],
    ] as const) {
      const res = await call(handler as Handler, method, path, k, p, body);
      expect(res.status).toBe(400);
      expect(res.json.error.message).toContain("rating");
    }
    expect(await testDb.reading.count()).toBe(0);
    const ok = await call(
      finish as Handler,
      "POST",
      `/shelf/${BOOK}/finish`,
      k,
      p,
      { review: "" },
    );
    expect(ok.status).toBe(200);
  });

  it("keeps the review text that is not sent and clears it with null", async () => {
    const k = await key(true);
    const save = (body: object) =>
      call(
        review.PUT as Handler,
        "PUT",
        `/reviews/${BOOK}`,
        k,
        { bookId: BOOK },
        body,
      );
    await save({ rating: 4, text: "Bonito." });
    expect((await save({ rating: 5 })).json.data).toMatchObject({
      rating: 5,
      text: "Bonito.",
    });
    expect((await save({ rating: 5, text: null })).json.data.text).toBeNull();
  });

  it("keeps the audiobook length that is not sent and clears it on demand", async () => {
    const k = await key(true);
    const p = { bookId: BOOK };
    const put = (handler: unknown, path: string, body: object) =>
      call(handler as Handler, "PUT", `/shelf/${BOOK}${path}`, k, p, body);
    await put(shelfItem.PUT, "", { status: "READING" });
    await put(formatRoute, "/format", { format: "AUDIO", audioLength: 300 });
    const kept = await put(progressRoute, "/progress", { audioPosition: 30 });
    expect(kept.json.data.audioLength).toBe(300);
    for (const audioLength of [null, ""]) {
      await put(formatRoute, "/format", { format: "AUDIO", audioLength: 300 });
      const cleared = await put(progressRoute, "/progress", {
        audioPosition: 30,
        audioLength,
      });
      expect(cleared.json.data.audioLength).toBeNull();
    }
  });

  it("refuses null characters, huge numbers and colors outside the palette", async () => {
    const k = await key(true);
    const tag = await testDb.tag.create({
      data: { userId: "user-test", name: "clube", color: "#433e12" },
    });
    const huge = { page: 9_999_999_999 };
    await testDb.book.update({
      where: { id: BOOK },
      data: { pageCount: null },
    });
    for (const [handler, method, path, params, body] of [
      [newQuote, "POST", "/quotes", {}, { bookId: BOOK, text: "a\0b" }],
      [newTag, "POST", "/tags", {}, { name: "nova", color: "#ff0000" }],
      [
        tagRoute.PATCH,
        "PATCH",
        `/tags/${tag.id}`,
        { id: tag.id },
        { color: "toString" },
      ],
      [abandon, "POST", `/shelf/${BOOK}/abandon`, { bookId: BOOK }, huge],
    ] as const) {
      const res = await call(handler as Handler, method, path, k, params, body);
      expect([path, res.status]).toEqual([path, 400]);
      expect(res.json.error.code).toBe("invalid_parameter");
    }
    expect(await testDb.tag.count()).toBe(1);
  });

  it("refuses to delete a list that is not the reader's", async () => {
    const now = new Date();
    await testDb.user.create({
      data: {
        id: "u2",
        name: "Outra",
        email: "o@x.com",
        emailVerified: true,
        handle: "outra2",
        createdAt: now,
        updatedAt: now,
      },
    });
    const theirs = await testDb.list.create({
      data: { ownerId: "u2", title: "Dela" },
    });
    const mine = await testDb.list.create({
      data: { ownerId: "user-test", title: "Minha" },
    });
    const k = await key(true);
    const remove = (id: string) =>
      call(listRoute.DELETE as Handler, "DELETE", `/lists/${id}`, k, { id });
    expect((await remove("nada")).status).toBe(404);
    expect((await remove(theirs.id)).status).toBe(403);
    expect((await remove(mine.id)).status).toBe(200);
    expect(await testDb.list.count()).toBe(1);
  });
});
