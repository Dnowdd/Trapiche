import { db } from "./db";
import { normalize } from "./editions";
import { asIsbn } from "./google-books";
import { rateLimited } from "./rate-limit";

export const SEARCH_MISS_DAYS = 90;
const LONGEST_TERM = 80;
const MISSES_PER_HOUR = 20;
const HOUR = 3_600_000;

export function missTerm(query: string) {
  const isbn = asIsbn(query);
  if (isbn) return isbn;
  const term = normalize(query);
  // The search box also receives e-mails, phones and documents, which must never be stored.
  const personal = query.includes("@") || query.replace(/\D/g, "").length >= 8;
  if (personal || term.length < 3 || query.trim().length > LONGEST_TERM)
    return null;
  return term;
}

export async function recordSearchMiss(query: string, ip: string) {
  const term = missTerm(query);
  if (!term || (await rateLimited(`miss:${ip}`, MISSES_PER_HOUR, HOUR))) return;
  await db.searchMiss
    .upsert({
      where: { term },
      create: { term, label: query.replace(/\s+/g, " ").trim() },
      update: { count: { increment: 1 }, lastAt: new Date() },
    })
    .catch((err) => console.error("[search] miss not recorded", err));
}
