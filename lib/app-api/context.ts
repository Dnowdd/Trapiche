import type { ActionResult } from "../actions/result";
import { act, ApiError } from "../api/http";
import { partialToISO, type Precision } from "../dates";
import { unblocked } from "../blocks";
import { db } from "../db";
import { privacySelect, profileAccess, type Section } from "../privacy";
import { rateLimited } from "../rate-limit";
import type { Entities } from "./entities";
import type { Params } from "./params";

export interface CallContext {
  userId: string;
  params: Params;
  form: FormData | null;
  out: Entities;
  act: <T>(fn: () => Promise<ActionResult<T>>) => Promise<T | undefined>;
}

export type Method = (ctx: CallContext) => Promise<unknown>;

export function callContext(
  userId: string,
  params: Params,
  form: FormData | null,
  out: Entities,
): CallContext {
  return { userId, params, form, out, act: (fn) => act(userId, fn) };
}

export const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;

export const partial = (date: Date | null, precision: Precision) =>
  partialToISO(date, precision) || null;

export async function readerAccess(userId: string, viewerId: string) {
  const user = await db.user.findFirst({
    where: { id: userId, suspendedAt: null, ...unblocked(viewerId) },
    select: privacySelect,
  });
  if (!user) return null;
  return profileAccess(user, userId === viewerId, true);
}

export async function canSee(
  userId: string,
  viewerId: string,
  section?: Section,
) {
  const access = await readerAccess(userId, viewerId);
  if (!access?.canView) return false;
  return section ? access.sections[section] : true;
}

const CATALOG_PER_MINUTE = 40;

export async function limitCatalog(userId: string) {
  if (await rateLimited(`app-catalog:${userId}`, CATALOG_PER_MINUTE, 60_000))
    throw new ApiError(
      429,
      "rate_limited",
      "Muitas buscas seguidas. Espere um pouco.",
    );
}
