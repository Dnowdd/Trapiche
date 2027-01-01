export const ASSISTANT_NAME = "Prático";

export const DAILY_MESSAGE_LIMIT = 40;
export const NEW_ACCOUNT_HOURS = 24;
export const NEW_ACCOUNT_MESSAGE_LIMIT = 20;
export const NEW_ACCOUNT_TOKENS = 250_000;
export const BURST_LIMIT = 8;
export const MAX_TOOL_ROUNDS = 6;
export const MAX_MESSAGE_CHARS = 2000;
export const HISTORY_MESSAGES = 14;
export const MAX_CALLS_PER_ROUND = 8;
export const MAX_TOOL_OUTPUT_CHARS = 12_000;
export const MAX_MESSAGE_TOKENS = 80_000;
export const MAX_OUTPUT_TOKENS = 8000;
export const RUN_TIMEOUT_MS = 100_000;
export const IDLE_TIMEOUT_MS = 20_000;
export const ANSWER_WINDOW_MS = 120_000;

const DEFAULT_DAILY_TOKEN_BUDGET = 5_000_000;
const DAILY_READER_TOKENS = 800_000;
const READER_SHARE = 0.2;

export function dailyTokenBudget() {
  const raw = process.env.ASSISTANT_DAILY_TOKEN_BUDGET;
  if (!raw) return DEFAULT_DAILY_TOKEN_BUDGET;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0
    ? value
    : DEFAULT_DAILY_TOKEN_BUDGET;
}

export const isNewAccount = (createdAt: Date) =>
  createdAt.getTime() > Date.now() - NEW_ACCOUNT_HOURS * 3_600_000;

export const dailyMessagesFor = (createdAt: Date) =>
  isNewAccount(createdAt) ? NEW_ACCOUNT_MESSAGE_LIMIT : DAILY_MESSAGE_LIMIT;

export function dailyReaderTokens() {
  const budget = dailyTokenBudget();
  return budget
    ? Math.min(DAILY_READER_TOKENS, Math.floor(budget * READER_SHARE))
    : DAILY_READER_TOKENS;
}

export function assistantEnabled() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export function assistantModel() {
  return process.env.OPENAI_MODEL || "gpt-6-luna";
}

export function reasoningEffort() {
  const raw = process.env.OPENAI_REASONING_EFFORT || "low";
  return raw === "off" ? null : raw;
}
