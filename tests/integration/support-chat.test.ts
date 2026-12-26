import { beforeEach, describe, expect, it } from "vitest";
import {
  openTicket,
  pollTicket,
  sendSupportMessage,
  setTicketClosed,
} from "@/lib/actions/support";
import {
  getMyTickets,
  getStaffTickets,
  getTicket,
  markTicketRead,
  TICKETS_PAGE,
} from "@/lib/queries/support";
import { testDb, viewer } from "./setup";

const READER = "user-test";
const STAFF = "user-admin";

async function as<T>(id: string, fn: () => Promise<T>) {
  viewer.id = id;
  try {
    return await fn();
  } finally {
    viewer.id = READER;
  }
}

const say = (id: string, from: string, body: string) =>
  as(from, async () => {
    const res = await sendSupportMessage(id, body);
    if (!res.ok) throw new Error(res.error);
    return res.data!.message;
  });

async function poll(id: string, who: string, after: string) {
  const res = await as(who, () => pollTicket(id, after));
  if (!res.ok) throw new Error(res.error);
  return res.data!.messages.map((m) => m.body);
}

async function ticket() {
  const res = await openTicket({
    subject: "Não consigo entrar",
    category: "ACCOUNT",
    body: "Oi",
  });
  const id = res.ok ? res.data!.id : "";
  return { id, messages: (await getTicket(id))!.messages };
}

const seed = (
  count: number,
  status: "OPEN" | "CLOSED" = "OPEN",
  userId = READER,
) =>
  testDb.supportTicket.createManyAndReturn({
    data: Array.from({ length: count }, (_, i) => ({
      userId,
      subject: `Ticket ${i + 1}`,
      category: "BUG" as const,
      status,
      lastMessageAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    })),
    select: { id: true },
  });

const unreadNotices = (userId: string) =>
  testDb.notification.count({ where: { userId, readAt: null } });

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

beforeEach(() => person(STAFF, true));

describe("messages that cross each other", () => {
  it("keeps a staff reply unread until the reader's chat receives it", async () => {
    const { id, messages } = await ticket();
    await say(id, STAFF, "Qual navegador?");
    await say(id, READER, "Continua acontecendo");

    expect((await getMyTickets(READER))[0].unread).toBe(true);
    expect(await unreadNotices(READER)).toBe(1);
    expect(await poll(id, READER, messages.at(-1)!.at)).toEqual([
      "Qual navegador?",
      "Continua acontecendo",
    ]);
    expect((await getMyTickets(READER))[0].unread).toBe(false);
    expect(await unreadNotices(READER)).toBe(0);
  });

  it("keeps a reader's message unread until the staff chat receives it", async () => {
    const { id, messages } = await ticket();
    await as(STAFF, () => pollTicket(id, new Date(0).toISOString()));
    expect((await getStaffTickets("OPEN"))[0].unread).toBe(false);

    await say(id, READER, "Mais um detalhe");
    await say(id, STAFF, "Qual navegador?");
    expect((await getStaffTickets("ANSWERED"))[0].unread).toBe(true);
    expect(await unreadNotices(STAFF)).toBe(1);

    expect(await poll(id, STAFF, messages.at(-1)!.at)).toEqual([
      "Mais um detalhe",
      "Qual navegador?",
    ]);
    expect((await getStaffTickets("ANSWERED"))[0].unread).toBe(false);
    expect(await unreadNotices(STAFF)).toBe(0);
  });

  it("does not mark as read what arrived after the page was built", async () => {
    const { id } = await ticket();
    await say(id, STAFF, "Primeira");
    const page = (await getTicket(id))!.messages;
    await say(id, STAFF, "Segunda");
    await markTicketRead(id, READER, false, page);
    expect((await getMyTickets(READER))[0].unread).toBe(true);
    expect(await unreadNotices(READER)).toBe(1);
  });

  it("gives simultaneous messages distinct, growing times", async () => {
    const { id } = await ticket();
    await testDb.supportTicket.update({
      where: { id },
      data: { lastMessageAt: new Date(Date.now() + 60_000) },
    });
    await Promise.all(
      Array.from({ length: 8 }, (_, i) => sendSupportMessage(id, `m${i}`)),
    );
    const sent = await testDb.supportMessage.findMany({
      where: { ticketId: id },
      orderBy: { createdAt: "asc" },
    });
    expect(new Set(sent.map((m) => m.createdAt.getTime())).size).toBe(9);
    expect(
      (await testDb.supportTicket.findUniqueOrThrow({ where: { id } }))
        .lastMessageAt,
    ).toEqual(sent.at(-1)!.createdAt);
  });
});

describe("open ticket limit", () => {
  it("holds when tickets are sent at the same time", async () => {
    await person("fresh");
    await seed(4, "OPEN", "fresh");
    viewer.id = "fresh";
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        openTicket({ subject: "Mais um", category: "BUG", body: "Oi" }),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await testDb.supportTicket.count()).toBe(5);
  });

  it("holds when a message would reopen a closed ticket", async () => {
    const [closed] = await seed(1, "CLOSED");
    const open = await seed(5);
    const refused = await sendSupportMessage(closed.id, "Voltou");
    expect(refused).toMatchObject({
      ok: false,
      error: expect.stringContaining("5 tickets em aberto"),
    });
    expect(await testDb.supportMessage.count()).toBe(0);
    expect((await sendSupportMessage(open[0].id, "Alô?")).ok).toBe(true);

    await setTicketClosed(open[1].id, true);
    expect((await sendSupportMessage(closed.id, "Voltou")).ok).toBe(true);
  });

  it("lets the staff answer a closed ticket anyway", async () => {
    const [closed] = await seed(1, "CLOSED");
    await seed(5);
    await say(closed.id, STAFF, "Conseguimos corrigir");
    expect(
      (
        await testDb.supportTicket.findUniqueOrThrow({
          where: { id: closed.id },
        })
      ).status,
    ).toBe("ANSWERED");
  });
});

describe("staff queue", () => {
  it("shows the newest ticket first and reaches the oldest ones", async () => {
    await seed(TICKETS_PAGE + 5);
    const subjects = async (page: number, oldest = false) =>
      (await getStaffTickets("OPEN", { page, oldest })).map((t) => t.subject);

    const first = await subjects(0);
    const second = await subjects(1);
    expect(first).toHaveLength(TICKETS_PAGE);
    expect(first[0]).toBe(`Ticket ${TICKETS_PAGE + 5}`);
    expect(second).toEqual([5, 4, 3, 2, 1].map((n) => `Ticket ${n}`));
    expect((await subjects(0, true))[0]).toBe("Ticket 1");
  });

  it("counts the messages of each ticket", async () => {
    const [{ id }] = await seed(2);
    await say(id, READER, "Oi");
    await say(id, STAFF, "Oi!");
    const mine = await getMyTickets(READER);
    expect(mine.map((t) => t.messages).sort()).toEqual([0, 2]);
  });
});
