import type { ErrorEvent, EventHint, Log } from "@sentry/nextjs";
import { isOutage } from "./action-error";

const EMAIL = /[^\s@"'<>()/:]+@[^\s@"'<>()/:]+\.[a-z]{2,}/gi;

// Prisma errors print the arguments of the query, which can hold what a reader wrote.
const QUERY_ARGUMENTS = /(Invalid `[^`]*` invocation)[\s\S]*/;

export function redact(text: string) {
  return text.replace(QUERY_ARGUMENTS, "$1").replace(EMAIL, "[email]");
}

export function redactLog(log: Log): Log {
  const attributes = Object.fromEntries(
    Object.entries(log.attributes ?? {}).map(([key, value]) => {
      if (!key.startsWith("message.")) return [key, value];
      return [
        key,
        redact(
          typeof value === "string" ? value : (JSON.stringify(value) ?? ""),
        ),
      ];
    }),
  );
  return { ...log, message: redact(String(log.message)), attributes };
}

export function redactEvent(event: ErrorEvent): ErrorEvent {
  for (const error of event.exception?.values ?? [])
    if (error.value) error.value = redact(error.value);
  return event;
}

export function reportEvent(event: ErrorEvent, hint: EventHint) {
  return isOutage(hint.originalException) ? null : redactEvent(event);
}
