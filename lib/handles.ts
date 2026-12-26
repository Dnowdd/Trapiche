import { db } from "./db";
import { normalize } from "./editions";

export function handleBase(seed: string) {
  const base = normalize(seed.split("@")[0])
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.{2,}/g, ".")
    .slice(0, 24);
  return base.length >= 3 ? base : `leitor${base}`.slice(0, 24);
}

export async function handleTaken(handle: string, exceptUserId = "") {
  const rows = await db.$queryRaw<unknown[]>`
    SELECT 1 FROM "User"
    WHERE lower("handle") = ${handle.toLowerCase()} AND "id" <> ${exceptUserId}
    LIMIT 1`;
  return rows.length > 0;
}

export async function uniqueHandle(...seeds: (string | null | undefined)[]) {
  const bases = seeds.filter((s): s is string => Boolean(s)).map(handleBase);
  for (const base of bases.length ? bases : ["leitor"]) {
    if (!(await handleTaken(base))) return base;
  }
  const base = bases[0] ?? "leitor";
  for (let i = 0; i < 20; i++) {
    const candidate = `${base.slice(0, 24)}${Math.floor(100 + Math.random() * 9900)}`;
    if (!(await handleTaken(candidate))) return candidate;
  }
  return `${base.slice(0, 20)}${Date.now().toString(36)}`;
}
