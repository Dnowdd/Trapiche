import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testDb } from "./setup";

const broken = vi.hoisted(() => new Set<string>());
const checkIns = vi.hoisted(() => [] as string[]);
const reported = vi.hoisted(() => [] as string[]);

vi.mock("@sentry/nextjs", () => ({
  captureCheckIn: ({ status }: { status: string }) => {
    checkIns.push(status);
    return "check-in";
  },
  captureException: (err: Error) => {
    reported.push(err.message);
  },
  flush: async () => true,
}));

vi.mock("@/lib/emails/send", (importOriginal) => importOriginal());
vi.mock("@/lib/queries/stats", async (importOriginal) => {
  const stats = await importOriginal<typeof import("@/lib/queries/stats")>();
  return {
    ...stats,
    getRetrospective: (...args: Parameters<typeof stats.getRetrospective>) => {
      if (broken.has(args[0])) throw new Error("broken reader");
      return stats.getRetrospective(...args);
    },
  };
});

const { GET } = await import("@/app/api/cron/daily/route");
const { sendMonthlyDigests, sendReadingReminders } =
  await import("@/lib/reminders");
const { remindOverdueLoans } = await import("@/lib/queries/loans");
const { refreshGoogleBooks } = await import("@/lib/maintenance");

const DAY = 86_400_000;
const FIRST_WEEK = new Date(Date.UTC(2026, 10, 2));
const ago = (days: number) => new Date(Date.now() - days * DAY);

const calls: {
  host: string;
  path: string;
  key: string | null;
  text?: string;
}[] = [];
let resend: (to: string) => Response;
let google: (id: string) => Response;
const logged = vi.spyOn(console, "error").mockImplementation(() => {});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });
const refuse = (statusCode: number, name: string) =>
  json(statusCode, { statusCode, name, message: "no" });

const mailed = () => calls.filter((c) => c.host === "api.resend.com");
const asked = () => calls.filter((c) => c.host === "www.googleapis.com");

beforeEach(() => {
  broken.clear();
  checkIns.length = 0;
  reported.length = 0;
  calls.length = 0;
  logged.mockClear();
  resend = () => json(200, { id: "1" });
  google = () => json(404, {});
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("GOOGLE_BOOKS_API_KEY", "test");
  vi.stubEnv("CRON_SECRET", "cron");
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const { hostname: host, pathname: path } = new URL(String(input));
    const { to, text } = init?.body ? JSON.parse(String(init.body)) : {};
    const key = new Headers(init?.headers).get("Idempotency-Key");
    calls.push({ host, path, key, text });
    return host === "api.resend.com"
      ? resend(to)
      : google(path.split("/").at(-1)!);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function reader(id: string, data: object = {}) {
  await testDb.user.create({
    data: {
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      createdAt: new Date(Date.UTC(2026, 0, 1)),
      updatedAt: new Date(),
      ...data,
    },
  });
}

async function finishedInOctober(userId: string) {
  await reader(userId, { monthlyDigest: true });
  await testDb.reading.create({
    data: {
      userId,
      bookId: "book-1",
      number: 1,
      status: "FINISHED",
      endedAt: new Date(Date.UTC(2026, 9, 12)),
    },
  });
}

const digestMonths = async () =>
  Object.fromEntries(
    (
      await testDb.user.findMany({
        where: { monthlyDigest: true },
        select: { id: true, lastDigestMonth: true },
      })
    ).map((u) => [u.id, u.lastDigestMonth]),
  );

describe("monthly digests", () => {
  it("marks only who received it and reaches everyone else", async () => {
    for (const id of ["a", "b", "c", "d"]) await finishedInOctober(id);
    broken.add("a");
    resend = (to) =>
      to === "b@example.com"
        ? refuse(422, "validation_error")
        : json(200, { id: "1" });

    expect(await sendMonthlyDigests(FIRST_WEEK)).toEqual({
      checked: 4,
      sent: 2,
      failed: 2,
      stopped: null,
    });
    expect(await digestMonths()).toEqual({
      a: null,
      b: null,
      c: "2026-10",
      d: "2026-10",
    });
    expect(JSON.stringify(logged.mock.calls)).not.toContain("@example.com");

    broken.clear();
    calls.length = 0;
    resend = () => json(200, { id: "1" });
    expect(await sendMonthlyDigests(FIRST_WEEK)).toMatchObject({ sent: 2 });
    expect(mailed().map((c) => c.key)).toEqual([
      "digest:a:2026-10",
      "digest:b:2026-10",
    ]);
  });

  it("stops when the provider will refuse everyone", async () => {
    for (const id of ["a", "b", "c"]) await finishedInOctober(id);
    resend = () => refuse(429, "daily_quota_exceeded");
    expect(await sendMonthlyDigests(FIRST_WEEK)).toEqual({
      checked: 1,
      sent: 0,
      failed: 1,
      stopped: "daily_quota_exceeded",
    });
    expect(mailed()).toHaveLength(1);
  });

  it("goes past the first page and respects the time budget", async () => {
    const now = new Date();
    await testDb.user.createMany({
      data: Array.from({ length: 205 }, (_, i) => ({
        id: `idle-${i}`,
        name: "Sem leitura",
        email: `idle-${i}@example.com`,
        emailVerified: true,
        handle: `idle-${i}`,
        monthlyDigest: true,
        createdAt: new Date(Date.UTC(2026, 0, 1)),
        updatedAt: now,
      })),
    });
    expect(await sendMonthlyDigests(FIRST_WEEK, 0)).toMatchObject({
      checked: 0,
      stopped: "time",
    });
    expect(await sendMonthlyDigests(FIRST_WEEK)).toMatchObject({
      checked: 205,
      sent: 0,
    });
    expect(await sendMonthlyDigests(FIRST_WEEK)).toMatchObject({ checked: 0 });
  });
});

describe("daily cap", () => {
  it("leaves room in the quota for account e-mails", async () => {
    for (const id of ["a", "b", "c"]) await finishedInOctober(id);
    vi.stubEnv("EMAIL_BULK_PER_DAY", "2");
    expect(await sendMonthlyDigests(FIRST_WEEK)).toMatchObject({
      sent: 2,
      stopped: "cap",
    });
    expect(await sendMonthlyDigests(FIRST_WEEK)).toMatchObject({ sent: 1 });
  });
});

describe("reading reminders", () => {
  it("gives up on someone who has been away for months", async () => {
    for (const [userId, days] of [
      ["a", 100],
      ["b", 30],
    ] as const) {
      await reader(userId, { inactivityReminder: true });
      await testDb.userBook.create({
        data: {
          userId,
          bookId: "book-1",
          status: "READING",
          statusChangedAt: ago(days),
          updatedAt: ago(days),
        },
      });
    }
    await sendReadingReminders();
    expect(mailed().map((c) => c.key)).toEqual(["reminder:b:first"]);
  });

  it("does not mark a reminder that failed", async () => {
    for (const userId of ["a", "b"]) {
      await reader(userId, { inactivityReminder: true });
      await testDb.userBook.create({
        data: {
          userId,
          bookId: "book-1",
          status: "READING",
          statusChangedAt: ago(20),
          updatedAt: ago(20),
        },
      });
    }
    resend = (to) =>
      to === "a@example.com"
        ? refuse(422, "validation_error")
        : json(200, { id: "1" });
    expect(await sendReadingReminders()).toMatchObject({ sent: 1, failed: 1 });
    resend = () => json(200, { id: "1" });
    calls.length = 0;
    expect(await sendReadingReminders()).toMatchObject({ sent: 1, failed: 0 });
    expect(mailed().map((c) => c.key)).toEqual(["reminder:a:first"]);
  });
});

describe("days without reading", () => {
  it("counts from the last progress, not from the last session", async () => {
    await reader("a", { inactivityReminder: true });
    await testDb.userBook.create({
      data: {
        userId: "a",
        bookId: "book-1",
        status: "READING",
        statusChangedAt: ago(40),
        updatedAt: ago(12),
      },
    });
    await sendReadingReminders();
    expect(mailed()[0].text).toContain("faz 12 dias");
  });
});

describe("overdue loans", () => {
  const lend = (count: number) =>
    testDb.loan.createMany({
      data: Array.from({ length: count }, () => ({
        userId: "user-test",
        bookId: "book-1",
        person: "Ana",
        lentAt: ago(40),
        dueAt: ago(10),
        returnedAt: null,
      })),
    });

  it("reminds every loan once, past the batch size", async () => {
    await lend(505);
    expect(await remindOverdueLoans()).toEqual({ reminded: 505 });
    expect(await testDb.notification.count()).toBe(505);
    expect(await remindOverdueLoans()).toEqual({ reminded: 0 });
  });

  it("does not mark a loan when the notification fails", async () => {
    await lend(2);
    await testDb.$executeRawUnsafe(
      `ALTER TABLE "Notification" ADD CONSTRAINT "no_loans" CHECK ("loanId" IS NULL) NOT VALID`,
    );
    try {
      await expect(remindOverdueLoans()).rejects.toThrow();
    } finally {
      await testDb.$executeRawUnsafe(
        `ALTER TABLE "Notification" DROP CONSTRAINT "no_loans"`,
      );
    }
    expect(await testDb.loan.count({ where: { remindedAt: null } })).toBe(2);
    expect(await remindOverdueLoans()).toEqual({ reminded: 2 });
  });
});

const staleBook = (id: string, data: object = {}) =>
  testDb.book.create({
    data: { id, title: id, authors: ["A"], syncedAt: ago(30), ...data },
  });

describe("renewing Google books", () => {
  it("skips books it cannot renew", async () => {
    await staleBook("gRENEWED0001");
    await staleBook("gCURATED0001", { curatedAt: new Date() });
    await staleBook("TR0123456789ABCD");
    await staleBook("OL7353617M");
    google = (id) =>
      json(200, { id, volumeInfo: { title: "Novo", authors: ["A"] } });
    expect(await refreshGoogleBooks()).toEqual({
      stale: 1,
      refreshed: 1,
      failed: 0,
      stopped: null,
    });
    expect(asked().map((c) => c.path)).toEqual([
      "/books/v1/volumes/gRENEWED0001",
    ]);
  });

  it("stops at the first outage and starts elsewhere the next day", async () => {
    for (let i = 0; i < 12; i++)
      await staleBook(`gOUTAGE000${String(i).padStart(2, "0")}`);
    google = () => json(429, {});
    expect(await refreshGoogleBooks()).toMatchObject({
      stale: 12,
      refreshed: 0,
      stopped: "unavailable",
    });
    const first = asked().map((c) => c.path);
    expect(first).toHaveLength(5);
    calls.length = 0;
    await refreshGoogleBooks();
    const second = asked().map((c) => c.path);
    expect(second).toHaveLength(5);
    expect(second.some((path) => first.includes(path))).toBe(false);
  });

  it("gives up when the time is over", async () => {
    await staleBook("gSLOW0000001");
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    expect(await refreshGoogleBooks(50)).toMatchObject({
      refreshed: 0,
      stopped: "time",
    });
  });
});

describe("daily cron", () => {
  const run = (secret = "cron") =>
    GET(
      new NextRequest("http://localhost/api/cron/daily", {
        headers: { authorization: `Bearer ${secret}` },
      }),
    );

  it("refuses callers without the secret", async () => {
    expect((await run("outro")).status).toBe(401);
    const bare = new NextRequest("http://localhost/api/cron/daily");
    expect((await GET(bare)).status).toBe(401);
    vi.stubEnv("CRON_SECRET", undefined);
    expect((await run("undefined")).status).toBe(401);
    expect((await run("")).status).toBe(401);
    expect(calls).toEqual([]);
    expect(checkIns).toEqual([]);
  });

  it("e-mails first, renews books last and reports each step", async () => {
    await reader("a", { inactivityReminder: true });
    await testDb.userBook.create({
      data: {
        userId: "a",
        bookId: "book-1",
        status: "READING",
        statusChangedAt: ago(20),
        updatedAt: ago(20),
      },
    });
    await staleBook("gORDER000001");
    const session = (id: string, expiresAt: Date) => ({
      id,
      token: id,
      expiresAt,
      userId: "a",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await testDb.session.createMany({
      data: [session("old", ago(1)), session("live", ago(-1))],
    });
    await testDb.verification.deleteMany();
    await testDb.verification.createMany({
      data: [
        { id: "old", identifier: "x", value: "x", expiresAt: ago(1) },
        { id: "live", identifier: "x", value: "x", expiresAt: ago(-1) },
      ],
    });

    const body = await (await run()).json();
    expect(body).toMatchObject({
      digests: { ok: true },
      reminders: { ok: true, sent: 1 },
      sessions: { ok: true, deleted: 1 },
      verifications: { ok: true, deleted: 1 },
      imports: { ok: true, canceled: 0 },
      books: { ok: true, stale: 1 },
    });
    expect(calls.map((c) => c.host)).toEqual([
      "api.resend.com",
      "www.googleapis.com",
    ]);
    expect((await testDb.session.findMany()).map((s) => s.id)).toEqual([
      "live",
    ]);
    expect((await testDb.verification.findMany()).map((v) => v.id)).toEqual([
      "live",
    ]);
    expect(checkIns).toEqual(["in_progress", "ok"]);
  });

  it("keeps going when one step breaks", async () => {
    vi.stubEnv("GOOGLE_BOOKS_API_KEY", "");
    const body = await (await run()).json();
    expect(body).toMatchObject({
      reminders: { ok: true },
      sessions: { ok: true },
      books: { ok: false },
    });
    expect(checkIns).toEqual(["in_progress", "error"]);
    expect(reported).toEqual(["GOOGLE_BOOKS_API_KEY not set"]);
  });

  it("does not call it a good day when no e-mail left", async () => {
    await reader("a", { inactivityReminder: true });
    await testDb.userBook.create({
      data: {
        userId: "a",
        bookId: "book-1",
        status: "READING",
        statusChangedAt: ago(20),
        updatedAt: ago(20),
      },
    });
    resend = () => refuse(429, "daily_quota_exceeded");
    const body = await (await run()).json();
    expect(body.reminders).toMatchObject({
      ok: false,
      stopped: "daily_quota_exceeded",
    });
    expect(checkIns).toEqual(["in_progress", "error"]);
    expect(reported).toContain("cron reminders: daily_quota_exceeded");
  });

  it("deletes old imports and accounts that were never confirmed", async () => {
    const account = (id: string, days: number, emailVerified = false) => ({
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified,
      handle: id,
      createdAt: ago(days),
      updatedAt: ago(days),
    });
    await testDb.user.createMany({
      data: [
        account("forgotten", 31),
        account("recent", 29),
        account("confirmed", 400, true),
        account("reading", 400),
      ],
    });
    await testDb.userBook.create({
      data: { userId: "reading", bookId: "book-1", status: "WANT" },
    });
    const job = (id: string, days: number, status: "DONE" | "RUNNING") => ({
      id,
      userId: "user-test",
      source: "GOODREADS" as const,
      total: 1,
      status,
      createdAt: ago(days),
    });
    await testDb.importJob.createMany({
      data: [job("old", 91, "DONE"), job("new", 89, "DONE")],
    });
    await testDb.importRow.create({
      data: { jobId: "old", index: 0, title: "Duna" },
    });

    const body = await (await run()).json();
    expect(body).toMatchObject({
      oldImports: { ok: true, deleted: 1 },
      unconfirmed: { ok: true, deleted: 1 },
    });
    expect((await testDb.importJob.findMany()).map((j) => j.id)).toEqual([
      "new",
    ]);
    expect(await testDb.importRow.count()).toBe(0);
    expect(
      (await testDb.user.findMany({ orderBy: { id: "asc" } })).map((u) => u.id),
    ).toEqual(["confirmed", "reading", "recent", "user-test"]);
  });
});
