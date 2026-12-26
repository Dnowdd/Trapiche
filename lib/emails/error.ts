const BLOCKS_EVERYONE = new Set([
  "missing_api_key",
  "invalid_api_key",
  "restricted_api_key",
  "invalid_from_address",
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
]);

export class EmailError extends Error {
  constructor(
    readonly code: string,
    status: number | null = null,
  ) {
    super(`email not sent: ${code}${status ? ` (${status})` : ""}`);
    this.name = "EmailError";
  }

  get blocksEveryone() {
    return BLOCKS_EVERYONE.has(this.code);
  }
}
