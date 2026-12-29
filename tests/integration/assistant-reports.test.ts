import { beforeEach, describe, expect, it } from "vitest";
import { GET as exportRoute } from "@/app/api/me/export/route";
import { deleteAccount } from "@/lib/actions/profile";
import {
  reportAssistantAnswer,
  resolveReport,
  restoreContent,
} from "@/lib/actions/reports";
import { handleAppRequest } from "@/lib/app-api/handle";
import { getReports } from "@/lib/queries/reports";
import { testDb, viewer } from "./setup";

const ME = "user-test";

async function person(id: string, isAdmin = false) {
  await testDb.user.create({
    data: {
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      isAdmin,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
}

async function thread(userId: string) {
  const messages = [
    ["USER", "Primeira pergunta"],
    ["ASSISTANT", "Primeira resposta"],
    ["USER", "Segunda pergunta"],
    ["ASSISTANT", "Segunda resposta"],
  ] as const;
  const created = await testDb.assistantThread.create({
    data: {
      userId,
      title: "Conversa",
      messages: {
        create: messages.map(([role, content], i) => ({
          role,
          content,
          createdAt: new Date(1_000 * (i + 1)),
        })),
      },
    },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  return { id: created.id, ids: created.messages.map((m) => m.id) };
}

const report = (messageId: string, reason = "dangerous", details?: string) =>
  reportAssistantAnswer({ messageId, reason: reason as "other", details });

beforeEach(async () => {
  await person("chefe", true);
  await person("bia");
});

describe("reporting a Prático answer", () => {
  it("keeps a copy of the answer and its question, even without the chat", async () => {
    const chat = await thread(ME);
    expect((await report(chat.ids[3], "other", " estranho ")).ok).toBe(true);
    await testDb.assistantThread.delete({ where: { id: chat.id } });
    const [saved] = await getReports("OPEN");
    expect(saved).toMatchObject({
      kind: "assistant",
      text: "Segunda resposta",
      question: "Segunda pergunta",
      author: null,
      reasons: [{ reason: "Outro motivo: estranho", by: { handle: "teste" } }],
    });
    expect(JSON.stringify(saved)).not.toContain("Primeira");
    expect(await report(chat.ids[3])).toMatchObject({ code: "not_found" });
  });

  it("only takes an answer from the reader's own chat", async () => {
    const mine = await thread(ME);
    const other = await thread("bia");
    expect(await report(other.ids[1])).toMatchObject({ code: "not_found" });
    expect(await report(mine.ids[0])).toMatchObject({ code: "not_found" });
    expect((await report(mine.ids[1], "spoiler")).ok).toBe(false);
    expect((await report(mine.ids[1], "constructor")).ok).toBe(false);
    expect((await report(mine.ids[1], "other", "x".repeat(501))).ok).toBe(
      false,
    );
    viewer.id = null;
    expect((await report(mine.ids[1])).ok).toBe(false);
    expect(await testDb.report.count()).toBe(0);
  });

  it("does not repeat an open report, and accepts a new one later", async () => {
    const chat = await thread(ME);
    await Promise.all([report(chat.ids[1]), report(chat.ids[1], "sexual")]);
    expect(await testDb.report.count()).toBe(1);
    await testDb.report.updateMany({ data: { status: "RESOLVED" } });
    await report(chat.ids[1]);
    expect(await testDb.report.count()).toBe(2);
  });

  it("is resolved or dismissed one at a time, never hidden", async () => {
    const chat = await thread(ME);
    await report(chat.ids[1]);
    await report(chat.ids[3]);
    viewer.id = "chefe";
    const [first, second] = await getReports("OPEN");
    expect((await resolveReport(first.id, "hide")).ok).toBe(false);
    expect((await resolveReport(first.id, "resolve")).ok).toBe(true);
    expect((await getReports("OPEN")).map((r) => r.id)).toEqual([second.id]);
    expect((await getReports("RESOLVED")).map((r) => r.id)).toEqual([first.id]);
    expect((await restoreContent(first.id)).ok).toBe(false);
    expect((await resolveReport(second.id, "dismiss")).ok).toBe(true);
    expect((await getReports("DISMISSED")).map((r) => r.id)).toEqual([
      second.id,
    ]);
    viewer.id = "bia";
    expect(await resolveReport(second.id, "resolve")).toMatchObject({
      code: "forbidden",
    });
  });

  it("goes in the export and leaves with the account", async () => {
    const chat = await thread(ME);
    await report(chat.ids[1]);
    const data = await (await exportRoute()).json();
    expect(data.reports).toMatchObject([
      {
        assistantAnswer: "Primeira resposta",
        assistantQuestion: "Primeira pergunta",
      },
    ]);
    expect((await deleteAccount("@teste")).ok).toBe(true);
    expect(await testDb.report.count()).toBe(0);
  });

  it("works through the app API", async () => {
    const chat = await thread(ME);
    const call = async (params: object) => {
      const res = await handleAppRequest(
        new Request("http://localhost/api/app/v1", {
          method: "POST",
          headers: { origin: "http://localhost", host: "localhost" },
          body: JSON.stringify({
            calls: [{ method: "assistant.report", params }],
          }),
        }),
      );
      return (await res.json()).results[0];
    };
    expect(
      await call({ messageId: chat.ids[1], reason: "misinformation" }),
    ).toEqual({ ok: true, data: null });
    expect(await call({ messageId: "x", reason: "other" })).toMatchObject({
      error: { code: "not_found" },
    });
    expect(
      await call({ messageId: chat.ids[1], reason: "spam" }),
    ).toMatchObject({ error: { code: "invalid_request" } });
    expect(await testDb.report.findMany()).toMatchObject([
      { reason: "Informação errada" },
    ]);
  });
});
