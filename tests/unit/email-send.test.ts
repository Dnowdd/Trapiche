import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emailDown } from "@/lib/emails/outage";
import { raiseFlag } from "@/lib/rate-limit";
import {
  sendMonthlyDigest,
  sendReadingReminder,
  sendVerificationEmail,
} from "@/lib/emails/send";

const fetchMock = vi.fn<typeof fetch>();
const logged = vi.spyOn(console, "error").mockImplementation(() => {});
const reply = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) => new Response(JSON.stringify(body), { status, headers });
const failure = (statusCode: number, name: string) =>
  reply(
    statusCode,
    { statusCode, name, message: "Can't send to ana@x.test" },
    { "retry-after": "0.01" },
  );

const digest = {
  to: "ana@x.test",
  name: "Ana",
  idempotencyKey: "digest:u1:2026-10",
  label: "outubro",
  books: [],
  pages: 10,
  hours: 1,
  readingDays: 2,
  retroUrl: "https://x.test/r",
  unsubscribeUrl: "https://x.test/u",
};
const account = {
  to: "ana@x.test",
  name: "Ana",
  handle: "ana",
  url: "https://x.test/v",
};

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  logged.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sending e-mail", () => {
  it("sends the idempotency key and the one-click headers", async () => {
    fetchMock.mockResolvedValue(reply(200, { id: "1" }));
    await sendMonthlyDigest(digest);
    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init!.headers).get("Idempotency-Key")).toBe(
      digest.idempotencyKey,
    );
    const body = JSON.parse(String(init!.body));
    expect(body.to).toBe("ana@x.test");
    expect(body.headers["List-Unsubscribe"]).toBe("<https://x.test/u>");
    expect(body.html).not.toContain(digest.idempotencyKey);
  });

  it("tells the caller when a bulk e-mail fails, without the address", async () => {
    fetchMock.mockImplementation(async () => failure(422, "validation_error"));
    const error = await sendMonthlyDigest(digest).catch((err) => err);
    expect(error).toMatchObject({
      name: "EmailError",
      code: "validation_error",
      blocksEveryone: false,
    });
    expect(error.message).not.toContain("@");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("waits and tries again when the provider asks to slow down", async () => {
    fetchMock
      .mockResolvedValueOnce(failure(429, "rate_limit_exceeded"))
      .mockResolvedValueOnce(reply(200, { id: "1" }));
    await sendMonthlyDigest(digest);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("treats a used key as already sent", async () => {
    fetchMock.mockImplementation(async () =>
      failure(409, "invalid_idempotent_request"),
    );
    await expect(sendMonthlyDigest(digest)).resolves.toBeUndefined();
  });

  it("never counts as sent without a provider key", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(
      sendReadingReminder({
        to: "ana@x.test",
        name: "Ana",
        idempotencyKey: "reminder:u1:first",
        days: 12,
        books: [{ title: "Duna", progress: 3, url: "https://x.test/b" }],
        unsubscribeUrl: "https://x.test/u",
      }),
    ).rejects.toMatchObject({ blocksEveryone: true });
  });

  it("warns the sign-up form only when the provider refuses everyone", async () => {
    await raiseFlag("email-down", -1);
    fetchMock.mockImplementation(async () => failure(422, "validation_error"));
    await sendVerificationEmail(account);
    expect(await emailDown()).toBe(false);
    fetchMock.mockImplementation(async () =>
      failure(429, "daily_quota_exceeded"),
    );
    await sendVerificationEmail(account);
    expect(await emailDown()).toBe(true);
  });

  it("keeps account flows alive and the address out of the log", async () => {
    fetchMock.mockImplementation(async () =>
      failure(500, "internal_server_error"),
    );
    await expect(sendVerificationEmail(account)).resolves.toBeUndefined();
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(sendVerificationEmail(account)).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalled();
    expect(JSON.stringify(logged.mock.calls)).not.toContain("ana@x.test");
  });
});
