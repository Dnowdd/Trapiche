import { beforeEach, describe, expect, it, vi } from "vitest";
import { authErrorMessage } from "@/app/auth/_components/errors";
import { deadDomain } from "@/lib/email-domain";

const dns = vi.hoisted(() => ({
  resolveMx: vi.fn(),
  resolve4: vi.fn(),
  resolve6: vi.fn(),
}));
vi.mock("node:dns/promises", () => ({
  Resolver: class {
    resolveMx = dns.resolveMx;
    resolve4 = dns.resolve4;
    resolve6 = dns.resolve6;
  },
}));

const fails = (code: string) => () =>
  Promise.reject(Object.assign(new Error(code), { code }));

beforeEach(() => {
  for (const query of Object.values(dns))
    query.mockReset().mockImplementation(fails("ENOTFOUND"));
});

describe("e-mail domains", () => {
  it("refuses a domain that does not exist and suggests the closest one", async () => {
    expect(await deadDomain("a@gmail.coml")).toEqual({
      domain: "gmail.coml",
      suggestion: "gmail.com",
    });
    expect(await deadDomain(" a@Hotmial.com ")).toMatchObject({
      suggestion: "hotmail.com",
    });
    expect(await deadDomain("a@editora-inexistente.com.br")).toEqual({
      domain: "editora-inexistente.com.br",
      suggestion: null,
    });
  });

  it("refuses a domain that declares it gets no e-mail", async () => {
    dns.resolveMx.mockResolvedValue([{ exchange: "", priority: 0 }]);
    expect(await deadDomain("a@example.com")).not.toBeNull();
  });

  it("accepts a domain with MX, or with only an address", async () => {
    dns.resolveMx.mockResolvedValue([{ exchange: "mx.test", priority: 1 }]);
    expect(await deadDomain("a@empresa.com.br")).toBeNull();
    dns.resolveMx.mockImplementation(fails("ENODATA"));
    dns.resolve4.mockResolvedValue(["203.0.113.1"]);
    expect(await deadDomain("a@empresa.com.br")).toBeNull();
  });

  it("does not block anyone when the DNS fails", async () => {
    dns.resolveMx.mockImplementation(fails("ESERVFAIL"));
    expect(await deadDomain("a@empresa.com.br")).toBeNull();
    dns.resolveMx.mockImplementation(fails("ENODATA"));
    dns.resolve6.mockImplementation(fails("ETIMEOUT"));
    expect(await deadDomain("a@empresa.com.br")).toBeNull();
  });

  it("never asks about a known provider or a malformed address", async () => {
    for (const email of ["a@gmail.com", "sem-arroba", "a@", "a@localhost"])
      expect(await deadDomain(email)).toBeNull();
    expect(dns.resolveMx).not.toHaveBeenCalled();
  });

  it("shows the server message only for a dead domain", () => {
    const message = "O domínio “gmail.coml” não recebe e-mails.";
    const error = { code: "INVALID_EMAIL", message };
    expect(authErrorMessage({ ...error, domain: "gmail.coml" }, "")).toBe(
      message,
    );
    expect(authErrorMessage({ ...error, message: "Invalid email" }, "")).toBe(
      "Esse e-mail não parece válido.",
    );
  });
});
