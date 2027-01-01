import { generateKeyPairSync, createSign } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { HANDLE_RULE } from "@/lib/handle-rule";
import { raiseFlag } from "@/lib/rate-limit";
import { sentEmails, testDb, viewer } from "./setup";

const BASE = "http://localhost:3000";
const PASSWORD = "Senha-forte-123";

vi.hoisted(() => {
  process.env.BETTER_AUTH_SECRET = "integration-secret-0123456789abcdef";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  process.env.SKIP_EMAIL_VERIFICATION = "";
  process.env.GOOGLE_CLIENT_ID = "test-client";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
});

vi.mock("node:dns/promises", () => {
  const refuse = async (code: string) => {
    throw Object.assign(new Error(code), { code });
  };
  return {
    Resolver: class {
      async resolveMx(domain: string) {
        if (domain === "gmail.coml") return refuse("ENOTFOUND");
        if (domain === "dns-down.test") return refuse("ETIMEOUT");
        return [{ exchange: "mx.example.test", priority: 1 }];
      }
      resolve4 = () => refuse("ENOTFOUND");
      resolve6 = () => refuse("ENOTFOUND");
    },
  };
});

let auth: typeof import("@/lib/auth").auth;
let updateProfile: typeof import("@/lib/actions/profile").updateProfile;
beforeAll(async () => {
  ({ auth } = await import("@/lib/auth"));
  ({ updateProfile } = await import("@/lib/actions/profile"));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await testDb.verification.deleteMany();
});

let visitor = 0;
class Browser {
  private cookies = new Map<string, string>();
  private ip = `198.51.100.${++visitor}`;

  async call(path: string, body?: unknown) {
    const res = await auth.handler(
      new Request(path.startsWith("http") ? path : `${BASE}/api/auth${path}`, {
        method: body === undefined ? "GET" : "POST",
        redirect: "manual",
        headers: {
          origin: BASE,
          "x-forwarded-for": this.ip,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(this.cookies.size
            ? {
                cookie: [...this.cookies]
                  .map(([k, v]) => `${k}=${v}`)
                  .join("; "),
              }
            : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    for (const cookie of res.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const at = pair.indexOf("=");
      this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await res.text();
    return {
      status: res.status,
      location: res.headers.get("location"),
      json: text.startsWith("{") ? JSON.parse(text) : null,
    };
  }

  signUp(handle: unknown, extra: object = {}) {
    return this.call("/sign-up/email", {
      name: "Joana",
      email: `reader${visitor}@example.test`,
      password: PASSWORD,
      handle,
      ...extra,
    });
  }
}

const handles = async () =>
  (await testDb.user.findMany({ orderBy: { handle: "asc" } })).map(
    (u) => u.handle,
  );

async function signedIn(handle: string) {
  const email = `${handle}@example.test`;
  const browser = new Browser();
  expect((await browser.signUp(handle, { email })).status).toBe(200);
  await testDb.user.update({ where: { email }, data: { emailVerified: true } });
  const res = await browser.call("/sign-in/email", {
    email,
    password: PASSWORD,
  });
  expect(res.status).toBe(200);
  return browser;
}

describe("handles on sign up", () => {
  it("refuses anything the profile would refuse", async () => {
    for (const bad of [
      "Joana Lima",
      "x/../y",
      "x?tab=1",
      "joão",
      "ab",
      "",
      "z".repeat(5000),
      42,
      null,
    ]) {
      const res = await new Browser().signUp(bad);
      expect([bad, res.status, res.json]).toEqual([
        bad,
        400,
        { code: "INVALID_HANDLE", message: HANDLE_RULE },
      ]);
    }
    expect(await handles()).toEqual(["teste"]);
  });

  it("stores the handle in lowercase and without the @", async () => {
    const res = await new Browser().signUp("@Joana.Lima_1");
    expect(res.status).toBe(200);
    expect(res.json.user.handle).toBe("joana.lima_1");
    expect(await handles()).toEqual(["joana.lima_1", "teste"]);
  });

  it("treats handles that differ only in case as the same", async () => {
    await testDb.user.update({
      where: { id: "user-test" },
      data: { handle: "Joana" },
    });
    for (const same of ["joana", "Joana", "JOANA", "@joana"]) {
      const res = await new Browser().signUp(same);
      expect(res.status).toBe(400);
      expect(res.json).toEqual({
        code: "HANDLE_TAKEN",
        message: "O usuário @joana já está em uso.",
      });
    }
    expect(await handles()).toEqual(["Joana"]);
  });

  it("does not take _ for a wildcard", async () => {
    await testDb.user.update({
      where: { id: "user-test" },
      data: { handle: "joanaxlima" },
    });
    expect((await new Browser().signUp("joana_lima")).status).toBe(200);
  });
});

describe("handles on update", () => {
  it("applies the same rule and ignores the reader's own handle", async () => {
    const browser = await signedIn("joana");
    for (const [handle, code] of [
      ["Joana Lima", "INVALID_HANDLE"],
      ["", "INVALID_HANDLE"],
      [null, "INVALID_HANDLE"],
      ["TESTE", "HANDLE_TAKEN"],
    ]) {
      const res = await browser.call("/update-user", { handle });
      expect([handle, res.status, res.json?.code]).toEqual([handle, 400, code]);
    }
    expect(await handles()).toEqual(["joana", "teste"]);

    expect(
      (await browser.call("/update-user", { handle: "@JOANA" })).status,
    ).toBe(200);
    expect(
      (await browser.call("/update-user", { name: "Joana Lima" })).status,
    ).toBe(200);
    expect(await handles()).toEqual(["joana", "teste"]);
    expect(
      (await browser.call("/update-user", { handle: "Joana.Nova" })).status,
    ).toBe(200);
    expect(await handles()).toEqual(["joana.nova", "teste"]);
  });

  it("keeps the profile form on the same rule", async () => {
    await new Browser().signUp("joana");
    await testDb.user.updateMany({
      where: { handle: "joana" },
      data: { handle: "Joana" },
    });
    viewer.id = "user-test";
    expect(await updateProfile({ name: "T", handle: "joana" })).toMatchObject({
      ok: false,
      error: "O usuário @joana já está em uso.",
    });
    expect(
      await updateProfile({ name: "T", handle: "não vale" }),
    ).toMatchObject({ ok: false, error: HANDLE_RULE });
    expect(await updateProfile({ name: "T", handle: "@Teste" })).toMatchObject({
      ok: true,
      data: { handle: "teste" },
    });
  });
});

describe("name and photo", () => {
  const joana = () =>
    testDb.user.findUniqueOrThrow({
      where: { handle: "joana" },
      select: { name: true, image: true },
    });

  it("never take an outside picture on sign up", async () => {
    await new Browser().signUp("joana", {
      name: `  ${"Jô".repeat(60)}  `,
      image: "https://tracker.example.test/pixel.gif",
    });
    const user = await joana();
    expect(user.image).toBeNull();
    expect(user.name).toHaveLength(60);
  });

  it("refuse the same on update", async () => {
    const browser = await signedIn("joana");
    for (const image of [
      "https://tracker.example.test/pixel.gif",
      "http://lh3.googleusercontent.com/a",
      "https://lh3.googleusercontent.com.example.test/a",
      "/api/avatars/user-test",
    ])
      expect((await browser.call("/update-user", { image })).json?.code).toBe(
        "INVALID_IMAGE",
      );
    expect((await browser.call("/update-user", { name: " " })).json?.code).toBe(
      "INVALID_NAME",
    );
    const photo = "https://lh3.googleusercontent.com/a/foto";
    expect(
      (await browser.call("/update-user", { image: photo, name: " Jô " }))
        .status,
    ).toBe(200);
    expect(await joana()).toEqual({ name: "Jô", image: photo });
  });
});

describe("when no e-mail can leave", () => {
  it("says so to everyone alike instead of promising a link", async () => {
    await new Browser().signUp("joana", { email: "joana@example.test" });
    await raiseFlag("email-down", 60_000);
    try {
      for (const email of ["joana@example.test", "ninguem@example.test"]) {
        const res = await new Browser().call("/request-password-reset", {
          email,
        });
        expect([res.status, res.json?.code]).toEqual([503, "EMAIL_DOWN"]);
      }
      const res = await new Browser().signUp("maria", {
        email: "maria@example.test",
      });
      expect(res.json?.code).toBe("EMAIL_DOWN");
      expect(await handles()).toEqual(["joana", "teste"]);
    } finally {
      await raiseFlag("email-down", -1);
    }
    expect(await testDb.verification.count()).toBe(0);
    expect(
      (
        await new Browser().call("/request-password-reset", {
          email: "joana@example.test",
        })
      ).status,
    ).toBe(200);
  });
});

describe("accounts", () => {
  it("ignores isAdmin sent on sign up", async () => {
    const res = await new Browser().signUp("joana", { isAdmin: true });
    expect(res.status).toBe(200);
    const user = await testDb.user.findUniqueOrThrow({
      where: { handle: "joana" },
    });
    expect(user.isAdmin).toBe(false);
  });

  it("keeps an unverified account out until the e-mail is confirmed", async () => {
    const browser = new Browser();
    const email = "joana@example.test";
    const created = await browser.signUp("joana", { email });
    expect(created.json.token).toBeNull();
    const res = await browser.call("/sign-in/email", {
      email,
      password: PASSWORD,
    });
    expect(res.status).toBe(403);
    expect(res.json.code).toBe("EMAIL_NOT_VERIFIED");
    expect(await testDb.session.count()).toBe(0);
  });

  it("refuses an e-mail whose domain does not exist", async () => {
    const email = "joana@gmail.coml";
    const refused = {
      status: 400,
      json: {
        code: "INVALID_EMAIL",
        message:
          "O domínio “gmail.coml” não recebe e-mails. Você quis dizer gmail.com?",
        domain: "gmail.coml",
        suggestion: "gmail.com",
      },
    };
    for (const handle of ["joana", undefined])
      expect(await new Browser().signUp(handle, { email })).toMatchObject(
        refused,
      );
    expect(await handles()).toEqual(["teste"]);
    expect(sentEmails).toEqual([]);

    const browser = await signedIn("joana");
    sentEmails.length = 0;
    expect(
      await browser.call("/change-email", { newEmail: email }),
    ).toMatchObject(refused);
    expect(sentEmails).toEqual([]);
  });

  it("accepts the e-mail when the DNS does not answer", async () => {
    const email = "maria@dns-down.test";
    expect((await new Browser().signUp("maria", { email })).status).toBe(200);
  });

  it("answers a repeated e-mail exactly like a new one", async () => {
    const shape = (res: Awaited<ReturnType<Browser["signUp"]>>) => ({
      status: res.status,
      code: res.json.code,
      token: res.json.token,
      keys: Object.keys(res.json.user ?? {}).sort(),
      handle: res.json.user?.handle,
    });
    const fresh = shape(
      await new Browser().signUp("Joana", { email: "new@example.test" }),
    );
    await testDb.user.delete({ where: { email: "new@example.test" } });
    sentEmails.length = 0;
    const repeated = shape(
      await new Browser().signUp("Joana", { email: "teste@example.com" }),
    );
    expect(repeated).toEqual(fresh);
    expect(fresh).toMatchObject({ status: 200, handle: "joana" });
    expect(sentEmails).toEqual([]);

    for (const handle of ["não vale", "TESTE"]) {
      const [known, unknown] = await Promise.all(
        ["teste@example.com", "other@example.test"].map((email) =>
          new Browser().signUp(handle, { email }),
        ),
      );
      expect(known).toEqual(unknown);
      expect(known.status).toBe(400);
    }
  });

  it("creates a Google account only after the terms, and lets it add a password", async () => {
    await testDb.user.update({
      where: { id: "user-test" },
      data: { handle: "Gil.Souza" },
    });
    const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const encode = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${encode({ alg: "RS256", kid: "k1", typ: "JWT" })}.${encode(
      {
        iss: "https://accounts.google.com",
        aud: "test-client",
        iat: now,
        exp: now + 3600,
        sub: "google-1",
        email: "gil.souza@example.test",
        email_verified: true,
        name: "Gil Souza",
      },
    )}`;
    const idToken = `${unsigned}.${createSign("RSA-SHA256")
      .update(unsigned)
      .sign(keys.privateKey)
      .toString("base64url")}`;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://oauth2.googleapis.com/token"))
        return Response.json({
          access_token: "at",
          expires_in: 3600,
          token_type: "Bearer",
          scope: "openid email profile",
          id_token: idToken,
        });
      throw new Error(`network blocked: ${url}`);
    });

    const viaGoogle = async (browser: Browser, extra: object = {}) => {
      const start = await browser.call("/sign-in/social", {
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/auth?next=%2Flivro",
        ...extra,
      });
      const state = new URL(start.json.url).searchParams.get("state");
      return browser.call(`/callback/google?code=abc&state=${state}`);
    };
    const refusedSignUp = await viaGoogle(new Browser());
    expect(refusedSignUp.location).toBe(
      "/auth?next=%2Flivro&error=signup_disabled",
    );
    expect(await testDb.user.count()).toBe(1);

    const browser = new Browser();
    const back = await viaGoogle(browser, { requestSignUp: true });
    expect(back.location).toBe("/");
    const user = await testDb.user.findUniqueOrThrow({
      where: { email: "gil.souza@example.test" },
    });
    expect(user.handle).toMatch(/^gil\.souza\d{3,4}$/);

    expect((await viaGoogle(new Browser())).location).toBe("/");

    const forgot = await new Browser().call("/request-password-reset", {
      email: user.email,
      redirectTo: "/auth",
    });
    expect(forgot.status).toBe(200);
    expect(sentEmails).toContainEqual({ kind: "reset", to: user.email });
    const { identifier } = await testDb.verification.findFirstOrThrow({
      where: { identifier: { startsWith: "reset-password:" } },
    });
    const link = await new Browser().call(
      `/reset-password/${identifier.split(":")[1]}?callbackURL=%2Fauth`,
    );
    const token = new URL(link.location!, BASE).searchParams.get("token");
    const reset = await new Browser().call("/reset-password", {
      newPassword: PASSWORD,
      token,
    });
    expect(reset.status).toBe(200);
    const withPassword = await new Browser().call("/sign-in/email", {
      email: user.email,
      password: PASSWORD,
    });
    expect(withPassword.status).toBe(200);
    await testDb.session.deleteMany({ where: { userId: user.id } });
    expect((await viaGoogle(new Browser())).location).toBe("/");

    await testDb.user.update({
      where: { id: user.id },
      data: { suspendedAt: new Date() },
    });
    const again = new Browser();
    const retry = await again.call("/sign-in/social", {
      provider: "google",
      callbackURL: "/",
      errorCallbackURL: "/auth",
    });
    const second = new URL(retry.json.url).searchParams.get("state");
    const refused = await again.call(
      `/callback/google?code=abc&state=${second}`,
    );
    expect(refused.location).toContain("/auth?error=ACCOUNT_SUSPENDED");
    expect(await testDb.session.count({ where: { userId: user.id } })).toBe(1);
  });
});
