import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResponseCreateParamsStreaming } from "openai/resources/responses/responses";
import { openTicket } from "@/lib/actions/support";
import { getDailySignups, searchUsers, SIGNUP_DAYS } from "@/lib/queries/admin";
import { getStaffCounts, getStaffTickets } from "@/lib/queries/support";
import type { DraftEvent } from "@/lib/support-draft";
import { testDb, viewer } from "./setup";

const openai = vi.hoisted(() => ({
  bodies: [] as unknown[],
  events: [] as unknown[],
}));

vi.mock("openai", () => {
  class APIError extends Error {}
  return {
    APIError,
    default: class {
      static APIError = APIError;
      responses = {
        create: async (body: unknown) => {
          openai.bodies.push(body);
          return (async function* () {
            yield* openai.events;
          })();
        },
      };
    },
  };
});
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: () => {},
}));

const { POST } = await import("@/app/api/support/draft/route");

const reply = [
  { type: "response.output_text.delta", delta: "A capa já " },
  { type: "response.output_text.delta", delta: "foi trocada." },
  {
    type: "response.completed",
    response: { usage: { input_tokens: 300, output_tokens: 20 } },
  },
];

const ask = (body: object, headers: Record<string, string> = {}) =>
  POST(
    new Request("http://localhost:3000/api/support/draft", {
      method: "POST",
      headers: { origin: "http://localhost:3000", ...headers },
      body: JSON.stringify(body),
    }),
  );

const events = async (res: Response) =>
  (await res.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as DraftEvent);

let ticketId = "";

beforeEach(async () => {
  vi.stubEnv("OPENAI_API_KEY", "test");
  openai.bodies.length = 0;
  openai.events = reply;
  const now = new Date();
  await testDb.user.create({
    data: {
      id: "user-admin",
      name: "Chefe",
      email: "chefe@example.com",
      emailVerified: false,
      handle: "chefe",
      isAdmin: true,
      createdAt: now,
      updatedAt: now,
    },
  });
  const res = await openTicket({
    subject: "Capa errada",
    category: "BOOK_DATA",
    body: "A capa é de outra edição.",
  });
  ticketId = res.ok ? res.data!.id : "";
});

describe("support reply drafts", () => {
  it("only answers admins, from the site itself", async () => {
    expect((await ask({ ticketId })).status).toBe(403);
    viewer.id = null;
    expect((await ask({ ticketId })).status).toBe(401);
    viewer.id = "user-admin";
    expect(
      (await ask({ ticketId }, { origin: "https://outro.com" })).status,
    ).toBe(403);
    expect((await ask({ ticketId: "nope" })).status).toBe(404);
    await testDb.user.update({
      where: { id: "user-admin" },
      data: { suspendedAt: new Date() },
    });
    expect((await ask({ ticketId })).status).toBe(403);
    expect(openai.bodies).toHaveLength(0);
  });

  it("drafts without sending anything to the reader", async () => {
    viewer.id = "user-admin";
    const res = await ask({
      ticketId,
      outcome: "accepted",
      context: "Capa trocada hoje",
    });
    const sent = await events(res);
    const text = sent.map((e) => (e.type === "delta" ? e.text : "")).join("");
    expect(text).toBe("Oi, Leitora!\n\nA capa já foi trocada.");
    expect(sent.at(-1)).toEqual({ type: "done", truncated: false });

    const [body] = openai.bodies as ResponseCreateParamsStreaming[];
    expect(body.store).toBe(false);
    const input = JSON.stringify(body);
    expect(input).toContain("Capa trocada hoje");
    expect(input).not.toContain("Leitora");
    expect(input).not.toContain("teste@example.com");

    expect(await testDb.supportMessage.count()).toBe(1);
    expect(
      await testDb.supportTicket.findUnique({ where: { id: ticketId } }),
    ).toMatchObject({ status: "OPEN" });
    await vi.waitFor(async () =>
      expect(
        await testDb.assistantUsage.findFirst({
          where: { userId: "user-admin" },
        }),
      ).toMatchObject({ inputTokens: 300, outputTokens: 20, messages: 0 }),
    );
  });

  it("reports a reply that stopped in the middle", async () => {
    viewer.id = "user-admin";
    vi.spyOn(console, "error").mockImplementation(() => {});
    openai.events = reply.slice(0, 1);
    expect((await events(await ask({ ticketId }))).at(-1)?.type).toBe("error");
  });
});

describe("admin lists", () => {
  it("searches tickets by subject, message, person and number", async () => {
    const { number } = await testDb.supportTicket.findUniqueOrThrow({
      where: { id: ticketId },
    });
    for (const query of [
      "capa",
      "outra EDIÇÃO",
      "@teste",
      "Leitora",
      `#${number}`,
    ]) {
      expect(await getStaffTickets("OPEN", { query }), query).toHaveLength(1);
      expect((await getStaffCounts(query)).OPEN, query).toBe(1);
    }
    expect(await getStaffTickets("OPEN", { query: "goodreads" })).toEqual([]);
  });

  it("filters users", async () => {
    const handles = async (...args: Parameters<typeof searchUsers>) =>
      (await searchUsers(...args)).users.map((u) => u.handle);
    expect(await handles("", 0, "admins")).toEqual(["chefe"]);
    expect(await handles("", 0, "unverified")).toEqual(["chefe"]);
    expect(await handles("teste", 0, "admins")).toEqual([]);
    expect(await handles("", 0, "suspended")).toEqual([]);
  });

  it("counts signups per day in São Paulo time", async () => {
    const days = await getDailySignups();
    expect(days).toHaveLength(SIGNUP_DAYS);
    expect(days.at(-1)!.count).toBe(2);
    expect(days.reduce((sum, d) => sum + d.count, 0)).toBe(2);
  });
});
