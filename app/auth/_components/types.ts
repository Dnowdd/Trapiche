export type AuthMode = "login" | "register" | "forgot" | "reset" | "sent";
export type SentContext = "forgot" | "reset" | "verify";

export const FIELDS = [
  "agree",
  "name",
  "handle",
  "email",
  "password",
  "confirm",
] as const;
export type FieldName = (typeof FIELDS)[number];
export type AuthErrors = Partial<Record<FieldName | "form", string>>;
