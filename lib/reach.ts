import { AsyncLocalStorage } from "node:async_hooks";
import { UnavailableError } from "./action-error";
import { consumeRateLimit } from "./rate-limit";

const DAY = 86_400_000;

const KEYED_APIS = {
  "www.googleapis.com": "google",
  "api2.isbndb.com": "isbndb",
} as const;
type KeyedApi = (typeof KEYED_APIS)[keyof typeof KEYED_APIS];

/**
 * How far the current work may go for book data:
 * - `everything`: search, import, shelf actions and the app.
 * - `member`: the extras of a page opened by a signed-in reader.
 * - `opening`: the one book a visitor opened that is not saved yet.
 * - `visitor`: a page without a session; only sources without a daily quota.
 * - `stored`: a crawler; only what is already saved or cached here.
 */
export type Reach = "everything" | "member" | "opening" | "visitor" | "stored";
export type PageReach = Extract<Reach, "member" | "visitor" | "stored">;

const DAILY_CALLS: Record<
  Extract<Reach, "member" | "opening">,
  Record<KeyedApi, number>
> = {
  member: { google: 300, isbndb: 2000 },
  opening: { google: 100, isbndb: 300 },
};

export class OutOfReach extends UnavailableError {
  constructor(
    source: string,
    /** True when the page was never meant to ask, so nothing is missing from it. */
    readonly byDesign: boolean,
  ) {
    super(source);
    this.name = "OutOfReach";
  }
}

export const isByDesign = (err: unknown) =>
  err instanceof OutOfReach && err.byDesign;

const store = new AsyncLocalStorage<Reach>();

export const currentReach = (): Reach => store.getStore() ?? "everything";

export function withinReach<T>(reach: Reach, fn: () => Promise<T>) {
  return store.run(reach, fn);
}

const spentUntil = new Map<string, number>();

async function hasCallsLeft(reach: keyof typeof DAILY_CALLS, api: KeyedApi) {
  const key = `book-pages:${reach}:${api}`;
  if ((spentUntil.get(key) ?? 0) > Date.now()) return false;
  const { limited, resetAt } = await consumeRateLimit(
    key,
    DAILY_CALLS[reach][api],
    DAY,
  );
  if (limited) spentUntil.set(key, resetAt);
  return !limited;
}

export async function assertWithinReach(url: string) {
  const reach = currentReach();
  if (reach === "everything") return;
  const { hostname } = new URL(url);
  if (reach === "stored") throw new OutOfReach(hostname, true);
  const api = (KEYED_APIS as Record<string, KeyedApi>)[hostname];
  if (!api) return;
  if (reach === "visitor") throw new OutOfReach(hostname, true);
  if (!(await hasCallsLeft(reach, api))) throw new OutOfReach(hostname, false);
}
