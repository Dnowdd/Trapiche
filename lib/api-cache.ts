import { unstable_cache } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { UnavailableError } from "./action-error";
import { assertWithinReach, OutOfReach } from "./reach";

export const OPEN_DATA_TTL = 60 * 60 * 24 * 30;
export const GOOGLE_TTL = 60 * 60 * 24;
const EMPTY_TTL_MS = 30 * 60_000;
const FAILURE_TTL_MS = 2 * 60_000;
const FETCH_TIMEOUT_MS = 8_000;
const NOT_THERE = new Set([400, 404, 410, 414, 422]);

const misses = new Map<string, { until: number; unavailable: boolean }>();

function cacheKey(url: string) {
  const key = new URL(url);
  key.searchParams.delete("key");
  return key.toString();
}

function remember(key: string, unavailable: boolean) {
  if (misses.size > 5000) misses.clear();
  const ttl = unavailable ? FAILURE_TTL_MS : EMPTY_TTL_MS;
  misses.set(key, { until: Date.now() + ttl, unavailable });
}

class Uncacheable extends Error {}

type Request = (url: string, init: RequestInit) => Promise<Response>;

async function fetchJson(
  url: string,
  init: RequestInit,
  attempts: number,
  request: Request,
) {
  for (let attempt = 1; ; attempt++) {
    const res = await request(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      ...init,
      cache: "no-store",
    });
    if (res.ok) return res.json();
    // Google answers 400 to a rejected key, which would read as "no such book".
    if (res.status === 400 && /api key/i.test(await res.text()))
      throw new Error("API key rejected");
    if (NOT_THERE.has(res.status)) throw new Uncacheable(`${res.status}`);
    if (res.status < 500 || attempt >= attempts)
      throw new Error(`HTTP ${res.status}`);
    await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
  }
}

async function runCached<T>(
  key: string[],
  load: () => Promise<T>,
  ttl: number,
) {
  try {
    return await unstable_cache(load, ["external-api", String(ttl), ...key], {
      revalidate: ttl,
    })();
  } catch (err) {
    if (err instanceof Error && /incrementalCache/i.test(err.message))
      return load();
    throw err;
  }
}

export async function cachedJson<T>(
  url: string,
  init: RequestInit = {},
  accept: (data: T) => boolean = () => true,
  ttl = OPEN_DATA_TTL,
  attempts = 1,
  request: Request = (target, options) => fetch(target, options),
): Promise<T | null> {
  const key = cacheKey(url);
  if (process.env.NEXT_PHASE === "phase-production-build")
    throw new UnavailableError(key);
  const miss = misses.get(key);
  if (miss && miss.until > Date.now()) {
    if (miss.unavailable) throw new UnavailableError(key);
    return null;
  }
  try {
    return await runCached(
      [key],
      async () => {
        await assertWithinReach(url);
        const data = (await fetchJson(url, init, attempts, request)) as T;
        if (!accept(data)) throw new Uncacheable(key);
        return data;
      },
      ttl,
    );
  } catch (err) {
    unstable_rethrow(err);
    if (err instanceof OutOfReach) throw err;
    const empty = err instanceof Uncacheable;
    remember(key, !empty);
    if (empty) return null;
    throw new UnavailableError(key, { cause: err });
  }
}

export async function cachedValue<T>(
  key: string,
  load: () => Promise<T | null>,
  ttl = OPEN_DATA_TTL,
): Promise<T | null> {
  try {
    return await runCached(
      [key],
      async () => {
        const value = await load();
        if (value == null) throw new Uncacheable(key);
        return value;
      },
      ttl,
    );
  } catch (err) {
    if (err instanceof Uncacheable) return null;
    throw err;
  }
}

export const RANKING_TTL = 60 * 60;

// Nested unstable_cache calls skip the inner cache, so `load` must only query the database.
// Keep ids and counts here and read the content fresh: edits, removals and privacy then apply at once.
export async function cachedRanking<T>(
  name: string,
  key: string[],
  load: () => Promise<T[]>,
  ttl = RANKING_TTL,
): Promise<T[]> {
  const rows = await cachedValue(
    ["ranking", name, ...key].join(":"),
    async () => {
      const found = await load();
      return found.length ? found : null;
    },
    ttl,
  );
  return rows ?? [];
}
