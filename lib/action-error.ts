export type ActionErrorCode =
  "forbidden" | "not_found" | "unavailable" | "internal";

export class ActionError extends Error {
  constructor(
    message: string,
    readonly code?: ActionErrorCode,
  ) {
    super(message);
  }
}

export class UnavailableError extends Error {
  constructor(source: string, options?: ErrorOptions) {
    super(`${source} is unavailable`, options);
    this.name = "UnavailableError";
  }
}
