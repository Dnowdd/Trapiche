import * as Sentry from "@sentry/nextjs";
import { redactLog, reportEvent } from "./lib/sentry-redact";

Sentry.init({
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(
    process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
  ),
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  // Tracing in production adds over half to the CPU of every server call.
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1 : undefined,
  enableRuntimeChannelInjection: process.env.NODE_ENV === "development",
  integrations: [
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
  beforeSend: reportEvent,
  beforeSendLog: redactLog,
});
