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

export const CATALOG_DOWN = "CATALOG_DOWN";

export class UnavailableError extends Error {
  // Next keeps a digest that is already set, so the error page can tell an outage from a bug.
  readonly digest = CATALOG_DOWN;

  constructor(source: string, options?: ErrorOptions) {
    super(`${source} is unavailable`, options);
    this.name = "UnavailableError";
  }
}

export const isOutage = (err: unknown) =>
  (err as { digest?: unknown } | null)?.digest === CATALOG_DOWN;
