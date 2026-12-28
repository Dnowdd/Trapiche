import { describe, expect, it } from "vitest";
import { redact, redactEvent, redactLog } from "@/lib/sentry-redact";

describe("reports sent to Sentry", () => {
  it("leave out query arguments and emails", () => {
    expect(
      redact(
        'Invalid `db.review.create()` invocation:\n{ data: { text: "Minha resenha" } }',
      ),
    ).toBe("Invalid `db.review.create()` invocation");
    expect(redact("bounced for ana@example.com")).toBe("bounced for [email]");
  });

  it("clean the message and every logged argument", () => {
    const log = redactLog({
      level: "error",
      message: "failed ana@example.com",
      attributes: {
        "message.parameter.0": { to: "ana@example.com" },
        "sentry.origin": "auto.log.console",
      },
    });
    expect(JSON.stringify(log)).not.toContain("ana@");
    expect(log.attributes?.["sentry.origin"]).toBe("auto.log.console");
  });

  it("clean the message of an error", () => {
    const event = redactEvent({
      type: undefined,
      exception: { values: [{ value: "no reply from ana@example.com" }] },
    });
    expect(event.exception?.values?.[0].value).toBe("no reply from [email]");
  });
});
