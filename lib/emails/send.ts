import * as Sentry from "@sentry/nextjs";
import { Resend } from "resend";
import { EmailError } from "./error";
import { markEmailDown } from "./outage";
import { renderEmail, renderText, type EmailContent } from "./layout";
import {
  accountSuspendedEmail,
  adminAlertEmail,
  monthlyDigestEmail,
  readingReminderEmail,
  changeEmailConfirmation,
  newEmailVerification,
  passwordChangedEmail,
  passwordResetEmail,
  supportReplyEmail,
  verificationEmail,
} from "./templates";

const SEND_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 2;
const MAX_WAIT_MS = 5_000;

let client: Resend | null = null;

function from() {
  return process.env.RESEND_FROM_EMAIL ?? "Trapiche <onboarding@resend.dev>";
}

function waitFor(headers: Record<string, string> | null) {
  const seconds = Number(headers?.["retry-after"]);
  const ms = seconds > 0 ? seconds * 1000 : 1000;
  return new Promise((resolve) =>
    setTimeout(resolve, Math.min(ms, MAX_WAIT_MS)),
  );
}

async function deliver(
  to: string,
  content: EmailContent,
  {
    headers,
    idempotencyKey,
  }: { headers?: Record<string, string>; idempotencyKey?: string } = {},
) {
  if (!process.env.RESEND_API_KEY) throw new EmailError("missing_api_key");
  client ??= new Resend(process.env.RESEND_API_KEY);
  const message = {
    from: from(),
    to,
    subject: content.subject,
    html: renderEmail(content),
    text: renderText(content),
    headers,
  };
  for (let attempt = 1; ; attempt++) {
    const options = {
      idempotencyKey,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    };
    const { error, headers: reply } = await client.emails.send(
      message,
      options,
    );
    // Resend only stores the key of a delivered e-mail, so this conflict means it was already sent.
    if (!error || error.name === "invalid_idempotent_request") return;
    const { name, statusCode } = error;
    const retry =
      name === "rate_limit_exceeded" ||
      (idempotencyKey && (!statusCode || statusCode >= 500));
    if (!retry || attempt === MAX_ATTEMPTS)
      throw new EmailError(name, statusCode);
    await waitFor(reply);
  }
}

async function send(...message: Parameters<typeof deliver>) {
  try {
    await deliver(...message);
  } catch (err) {
    if (err instanceof EmailError && err.blocksEveryone) {
      Sentry.captureException(err);
      await markEmailDown();
    }
    throw err;
  }
}

async function sendOrLog(to: string, content: EmailContent) {
  try {
    await send(to, content);
  } catch (err) {
    console.error(
      `[email failed] ${content.subject}`,
      err instanceof EmailError ? err.message : err,
    );
  }
}

type Who = { to: string; name: string };

export const sendVerificationEmail = (
  v: Who & { handle: string; url: string },
) => sendOrLog(v.to, verificationEmail(v));

export const sendNewEmailVerification = (v: Who & { url: string }) =>
  sendOrLog(v.to, newEmailVerification({ ...v, email: v.to }));

export const sendChangeEmailConfirmation = (
  v: Who & { newEmail: string; url: string },
) => sendOrLog(v.to, changeEmailConfirmation(v));

export const sendPasswordReset = (v: Who & { handle: string; url: string }) =>
  sendOrLog(v.to, passwordResetEmail(v));

export const sendPasswordChanged = (v: Who) =>
  sendOrLog(v.to, passwordChangedEmail(v));

export const sendAccountSuspended = (v: Who) =>
  sendOrLog(v.to, accountSuspendedEmail(v));

export const sendSupportReply = (
  v: Who & { number: number; subject: string; excerpt: string; url: string },
) => sendOrLog(v.to, supportReplyEmail(v));

export const sendAdminAlert = (
  v: Who & Parameters<typeof adminAlertEmail>[0],
) => sendOrLog(v.to, adminAlertEmail(v));

const unsubscribeHeaders = (url: string) => ({
  "List-Unsubscribe": `<${url}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});

type Bulk = Who & { idempotencyKey: string };

export const sendMonthlyDigest = ({
  to,
  idempotencyKey,
  ...v
}: Bulk & Parameters<typeof monthlyDigestEmail>[0]) =>
  send(to, monthlyDigestEmail(v), {
    headers: unsubscribeHeaders(v.unsubscribeUrl),
    idempotencyKey,
  });

export const sendReadingReminder = ({
  to,
  idempotencyKey,
  ...v
}: Bulk & Parameters<typeof readingReminderEmail>[0]) =>
  send(to, readingReminderEmail(v), {
    headers: unsubscribeHeaders(v.unsubscribeUrl),
    idempotencyKey,
  });
