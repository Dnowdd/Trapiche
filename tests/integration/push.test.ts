import { generateKeyPairSync } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testDb, viewer } from "./setup";

const jobs = vi.hoisted(() => [] as (() => Promise<void>)[]);
const signedIn = vi.hoisted(() => ({ session: "s-ana" }));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (job: () => Promise<void>) => {
    jobs.push(job);
  },
}));
vi.mock("@/lib/session", async () => {
  const { actingUserId } = await import("@/lib/actor");
  const current = () => actingUserId() ?? viewer.id;
  return {
    getViewerId: async () => current(),
    getSession: async () => ({
      user: { id: current() },
      session: { id: signedIn.session },
    }),
  };
});

const { handleAppRequest } = await import("@/lib/app-api/handle");
const { openTicket, sendSupportMessage } =
  await import("@/lib/actions/support");
const { addReviewComment, toggleReviewLike } =
  await import("@/lib/actions/reviews");
const { addCollaborator } = await import("@/lib/actions/lists");
const { GET: loansCron } = await import("@/app/api/cron/loans/route");

interface Sent {
  fid: string;
  notification: { title: string; body: string };
  data: Record<string, string>;
}

const sent: Sent[] = [];
let answer: (token: string) => number;
const logged = vi.spyOn(console, "error").mockImplementation(() => {});

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const ACCOUNT = JSON.stringify({
  project_id: "trapiche-test",
  client_email: "push@trapiche-test.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
});

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY);

async function reader(id: string, extra: object = {}) {
  await testDb.user.create({
    data: {
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...extra,
    },
  });
}

const session = (id: string, userId: string, expiresAt = at(5)) =>
  testDb.session.create({
    data: {
      id,
      userId,
      token: `token-${id}`,
      expiresAt,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

async function as<T>(id: string, sessionId: string, run: () => Promise<T>) {
  viewer.id = id;
  signedIn.session = sessionId;
  try {
    return await run();
  } finally {
    viewer.id = "ana";
    signedIn.session = "s-ana";
  }
}

async function call(method: string, params: object = {}) {
  const res = await handleAppRequest(
    new Request("http://localhost:3000/api/app/v1", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ calls: [{ method, params }] }),
    }),
  );
  return (await res.json()).results[0] as { ok: boolean };
}

async function flush() {
  for (const job of jobs.splice(0)) await job();
}

const devices = async () =>
  (await testDb.pushDevice.findMany({ orderBy: { fid: "asc" } })).map(
    (d) => `${d.fid}@${d.sessionId}`,
  );

beforeEach(async () => {
  jobs.length = 0;
  sent.length = 0;
  logged.mockClear();
  answer = () => 200;
  vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", ACCOUNT);
  vi.stubEnv("CRON_SECRET", "cron");
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const { hostname, pathname } = new URL(String(input));
    if (hostname === "oauth2.googleapis.com")
      return Response.json({ access_token: "bearer", expires_in: 3600 });
    expect(hostname + pathname).toBe(
      "fcm.googleapis.com/v1/projects/trapiche-test/messages:send",
    );
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer bearer",
    );
    const { message } = JSON.parse(String(init?.body)) as { message: Sent };
    const status = answer(message.fid);
    if (status === 200) sent.push(message);
    return new Response("{}", { status });
  });
  await reader("ana");
  await reader("bia");
  await reader("chefe", { isAdmin: true });
  await session("s-ana", "ana");
  await session("s-bia", "bia");
  await session("s-chefe", "chefe");
  viewer.id = "ana";
  signedIn.session = "s-ana";
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("devices", () => {
  it("belong to the session and leave with it", async () => {
    await call("push.register", { installationId: "phone" });
    await call("push.register", { installationId: "phone-new" });
    expect(await devices()).toEqual(["phone-new@s-ana"]);

    await as("bia", "s-bia", () =>
      call("push.register", { installationId: "phone-new" }),
    );
    expect(await devices()).toEqual(["phone-new@s-bia"]);

    await testDb.session.delete({ where: { id: "s-bia" } });
    expect(await devices()).toEqual([]);
  });

  it("can be turned off and reject a bad code", async () => {
    await call("push.register", { installationId: "phone" });
    await call("push.unregister");
    expect(await devices()).toEqual([]);
    expect((await call("push.register", { installationId: "" })).ok).toBe(
      false,
    );
    expect(
      (await call("push.register", { installationId: "x".repeat(1001) })).ok,
    ).toBe(false);
  });
});

describe("support", () => {
  const ticket = async () => {
    const res = await openTicket({
      subject: "Capa errada",
      category: "BOOK_DATA",
      body: "A capa é de outra edição.",
    });
    return res.ok ? res.data!.id : "";
  };

  it("tells the admin about the ticket and the reader about the reply", async () => {
    await call("push.register", { installationId: "ana-phone" });
    await as("chefe", "s-chefe", () =>
      call("push.register", { installationId: "admin-phone" }),
    );
    const id = await ticket();
    await flush();
    expect(sent.map((m) => m.fid)).toEqual(["admin-phone"]);
    expect(sent[0].data.url).toMatch(new RegExp(`/admin/suporte/${id}$`));

    sent.length = 0;
    await as("chefe", "s-chefe", () => sendSupportMessage(id, "Trocamos!"));
    await flush();
    const { number } = await testDb.supportTicket.findUniqueOrThrow({
      where: { id },
    });
    expect(sent).toMatchObject([
      {
        fid: "ana-phone",
        notification: {
          title: "O suporte respondeu você",
          body: `Ticket #${number}: Capa errada`,
        },
        data: { kind: "SUPPORT_REPLIED", ticket: String(number) },
      },
    ]);
  });

  it("skips expired sessions and drops devices that are gone", async () => {
    await session("s-old", "ana", at(-1));
    await testDb.pushDevice.createMany({
      data: [
        { fid: "gone", sessionId: "s-ana" },
        { fid: "old", sessionId: "s-old" },
      ],
    });
    answer = () => 404;
    const id = await ticket();
    await as("chefe", "s-chefe", () => sendSupportMessage(id, "Oi"));
    await flush();
    expect(sent).toEqual([]);
    expect(await devices()).toEqual(["old@s-old"]);
  });

  it("answers normally when Firebase is down or not configured", async () => {
    await call("push.register", { installationId: "ana-phone" });
    const id = await ticket();
    answer = () => 500;
    const down = await as("chefe", "s-chefe", () =>
      sendSupportMessage(id, "1"),
    );
    await flush();
    expect(down.ok).toBe(true);
    expect(logged).toHaveBeenCalled();
    expect(await devices()).toEqual(["ana-phone@s-ana"]);

    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "");
    const off = await as("chefe", "s-chefe", () => sendSupportMessage(id, "2"));
    expect(off.ok).toBe(true);
    expect(jobs).toEqual([]);
  });
});

describe("community", () => {
  it("pushes comments and list invitations, not likes", async () => {
    await call("push.register", { installationId: "ana-phone" });
    const review = await testDb.review.create({
      data: { userId: "ana", bookId: "book-1", rating: 4, text: "Lindo." },
    });
    const list = await testDb.list.create({
      data: {
        ownerId: "bia",
        title: "Do mar",
        visibility: "SHARED",
        members: { create: { userId: "bia", role: "OWNER" } },
      },
    });
    await as("bia", "s-bia", async () => {
      expect((await toggleReviewLike(review.id)).ok).toBe(true);
      expect((await addReviewComment(review.id, "Também amei")).ok).toBe(true);
      expect((await addCollaborator(list.id, "ana")).ok).toBe(true);
    });
    await flush();
    expect(sent.map((m) => [m.notification, m.data.kind])).toEqual([
      [
        { title: "bia comentou na sua resenha", body: "Tudo é rio" },
        "REVIEW_COMMENTED",
      ],
      [
        { title: "bia convidou você para uma lista", body: "Do mar" },
        "LIST_MEMBER_ADDED",
      ],
    ]);
    expect(sent[0].data.book).toBe("book-1");
    expect(sent[1].data.list).toBe(list.id);
    expect(
      await testDb.notification.count({
        where: { id: { in: sent.map((m) => m.data.notification) } },
      }),
    ).toBe(2);
  });
});

describe("overdue loans", () => {
  const cron = (secret = "cron") =>
    loansCron(
      new NextRequest("http://localhost/api/cron/loans", {
        headers: { authorization: `Bearer ${secret}` },
      }),
    );
  const lend = (userId: string, person: string) =>
    testDb.loan.create({
      data: {
        userId,
        bookId: "book-1",
        person,
        lentAt: at(-40),
        dueAt: at(-10),
      },
    });

  it("sends one push per reader and only to the cron secret", async () => {
    await call("push.register", { installationId: "ana-phone" });
    await as("bia", "s-bia", () =>
      call("push.register", { installationId: "bia-phone" }),
    );
    await lend("ana", "Caio");
    await lend("bia", "Davi");
    await lend("bia", "Eva");
    expect((await cron("wrong")).status).toBe(401);
    expect(await (await cron()).json()).toEqual({ reminded: 3 });
    await flush();
    expect(
      Object.fromEntries(sent.map((m) => [m.fid, m.notification.body])),
    ).toEqual({
      "ana-phone": "Tudo é rio está com Caio e passou da data de devolução.",
      "bia-phone": "2 livros emprestados passaram da data de devolução.",
    });
  });
});
