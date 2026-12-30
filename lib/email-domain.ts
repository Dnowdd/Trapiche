import { Resolver } from "node:dns/promises";
import { distance } from "./spelling";

const PROVIDERS = [
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com",
  "yahoo.com.br",
  "icloud.com",
  "live.com",
  "hotmail.com.br",
  "outlook.com.br",
  "uol.com.br",
  "bol.com.br",
  "terra.com.br",
  "proton.me",
];
const MOST_TYPOS = 2;

const hasNoRecord = (err: NodeJS.ErrnoException) =>
  err.code === "ENOTFOUND" || err.code === "ENODATA";

const recordsOf = <T>(query: Promise<T[]>) =>
  query.catch((err) => (hasNoRecord(err) ? [] : null));

async function refusesMail(domain: string) {
  const dns = new Resolver({ timeout: 1_000, tries: 2 });
  const mx = await recordsOf(dns.resolveMx(domain));
  if (!mx) return false;
  if (mx.length) return mx.every((r) => !r.exchange || r.exchange === ".");
  const hosts = await Promise.all([
    recordsOf(dns.resolve4(domain)),
    recordsOf(dns.resolve6(domain)),
  ]);
  return hosts.every((found) => found?.length === 0);
}

function closestProvider(domain: string) {
  const [best] = PROVIDERS.map((provider) => ({
    provider,
    typos: distance(domain, provider),
  })).sort((a, b) => a.typos - b.typos);
  return best.typos <= MOST_TYPOS ? best.provider : null;
}

export async function deadDomain(email: string) {
  const domain = email.trim().split("@").pop()!.toLowerCase();
  if (domain.length > 253 || !/^[^\s.]+(\.[^\s.]+)+$/.test(domain)) return null;
  if (PROVIDERS.includes(domain) || !(await refusesMail(domain))) return null;
  return { domain, suggestion: closestProvider(domain) };
}
