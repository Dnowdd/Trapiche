import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { db } from "../db";
import { consumeRateLimit, type RateLimitResult } from "../rate-limit";
import { MAX_PAGE, parsePageNumber } from "../page-number";
import { hashKey, looksLikeKey } from "./keys";
import { runAs } from "../actor";
import type { ActionResult } from "../actions/result";

import {
  DEFAULT_PER_PAGE,
  MAX_PER_PAGE,
  RATE_PER_DAY,
  RATE_PER_MINUTE,
} from "./limits";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const badParam = (name: string, message: string) =>
  new ApiError(400, "invalid_parameter", `${name}: ${message}`);

export interface ApiContext {
  userId: string;
  keyId: string;
  params: URLSearchParams;
  body: () => Promise<Record<string, unknown>>;
}

const NULL_CHAR = "\0";
const nullChar = (name: string) =>
  badParam(name, "não pode ter o caractere nulo.");

const MAX_BODY_BYTES = 64 * 1024;

async function readBody(req: Request) {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES)
    throw new ApiError(
      413,
      "payload_too_large",
      "Corpo da requisição grande demais.",
    );
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text, (key, value) => {
      if (typeof value === "string" && value.includes(NULL_CHAR))
        throw nullChar(key);
      return value;
    });
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, "invalid_json", "Envie um JSON válido.");
  }
  throw new ApiError(
    400,
    "invalid_json",
    "O corpo precisa ser um objeto JSON.",
  );
}

const FAILURES = {
  forbidden: { status: 403, code: "forbidden" },
  not_found: { status: 404, code: "not_found" },
  unavailable: { status: 503, code: "catalog_unavailable" },
  internal: { status: 500, code: "internal_error" },
} as const;

export async function act<T>(
  userId: string,
  fn: () => Promise<ActionResult<T>>,
): Promise<T | undefined> {
  const result = await runAs(userId, fn);
  if (!result.ok) {
    const { status, code } = result.code
      ? FAILURES[result.code]
      : { status: 422, code: "invalid_request" };
    throw new ApiError(status, code, result.error);
  }
  return result.data;
}

function readKey(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(.+)$/i.exec(auth)?.[1]?.trim();
  return bearer ?? req.headers.get("x-api-key")?.trim() ?? null;
}

function rateHeaders(r: RateLimitResult) {
  return {
    "X-RateLimit-Limit": String(r.limit),
    "X-RateLimit-Remaining": String(r.remaining),
    "X-RateLimit-Reset": String(Math.ceil(r.resetAt / 1000)),
  };
}

function errorResponse(err: ApiError, headers: Record<string, string> = {}) {
  return NextResponse.json(
    { error: { code: err.code, message: err.message } },
    {
      status: err.status,
      headers: { "Cache-Control": "no-store", ...headers },
    },
  );
}

async function authenticate(req: Request) {
  const key = readKey(req);
  if (!key)
    throw new ApiError(
      401,
      "missing_api_key",
      "Envie a chave no cabeçalho Authorization: Bearer <chave>.",
    );
  if (!looksLikeKey(key))
    throw new ApiError(401, "invalid_api_key", "Chave de API inválida.");
  const row = await db.apiKey.findUnique({
    where: { hash: hashKey(key) },
    select: {
      id: true,
      userId: true,
      revokedAt: true,
      lastUsedAt: true,
      canWrite: true,
      user: { select: { developerSince: true, suspendedAt: true } },
    },
  });
  if (!row || row.revokedAt || !row.user.developerSince)
    throw new ApiError(
      401,
      "invalid_api_key",
      "Chave de API inválida ou revogada.",
    );
  if (row.user.suspendedAt)
    throw new ApiError(403, "account_suspended", "Essa conta está suspensa.");
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000)
    await db.apiKey
      .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
      .catch(() => null);
  return row;
}

export const routeNotFound = (req: Request) =>
  errorResponse(
    new ApiError(
      404,
      "not_found",
      `A rota ${req.method} ${new URL(req.url).pathname} não existe.`,
    ),
  );

export function apiRoute<P>(
  handler: (ctx: ApiContext, params: P) => Promise<unknown>,
  options: { write?: boolean; status?: number } = {},
) {
  return async (req: Request, route: { params: Promise<P> }) => {
    let rate: RateLimitResult | null = null;
    try {
      const key = await authenticate(req);
      if (options.write && !key.canWrite)
        throw new ApiError(
          403,
          "insufficient_scope",
          "Essa chave é só de leitura. Crie uma chave com permissão de escrita.",
        );
      const [minute, day] = await Promise.all([
        consumeRateLimit(`api:m:${key.id}`, RATE_PER_MINUTE, 60_000),
        consumeRateLimit(`api:d:${key.id}`, RATE_PER_DAY, 86_400_000),
      ]);
      rate = day.limited ? day : minute;
      if (minute.limited || day.limited)
        return errorResponse(
          new ApiError(
            429,
            "rate_limited",
            day.limited
              ? `Limite de ${RATE_PER_DAY} requisições por dia atingido.`
              : `Limite de ${RATE_PER_MINUTE} requisições por minuto atingido.`,
          ),
          {
            ...rateHeaders(rate),
            "Retry-After": String(
              Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000)),
            ),
          },
        );
      const query = new URL(req.url).searchParams;
      const path = await route.params;
      for (const [name, value] of [...query, ...Object.entries(path ?? {})])
        if (String(value).includes(NULL_CHAR)) throw nullChar(name);
      const body = await handler(
        {
          userId: key.userId,
          keyId: key.id,
          params: query,
          body: () => readBody(req),
        },
        path,
      );
      return NextResponse.json(body ?? { ok: true }, {
        status: options.status ?? 200,
        headers: { "Cache-Control": "no-store", ...rateHeaders(rate) },
      });
    } catch (err) {
      unstable_rethrow(err);
      if (err instanceof ApiError)
        return errorResponse(err, rate ? rateHeaders(rate) : {});
      console.error("[api] unexpected error", err);
      return errorResponse(
        new ApiError(500, "internal_error", "Algo deu errado. Tente de novo."),
      );
    }
  };
}

export function pageParams(params: URLSearchParams) {
  const read = (name: string, fallback: number, max: number) => {
    const raw = params.get(name);
    if (!raw) return fallback;
    const value = parsePageNumber(raw, max);
    if (!value) throw badParam(name, `use de 1 a ${max}.`);
    return value;
  };
  const page = read("page", 1, MAX_PAGE);
  const perPage = read("per_page", DEFAULT_PER_PAGE, MAX_PER_PAGE);
  return { page, perPage, skip: (page - 1) * perPage, take: perPage };
}

export function paginated<T>(
  data: T[],
  total: number,
  { page, perPage }: { page: number; perPage: number },
) {
  return {
    data,
    pagination: {
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil(total / perPage)),
      totalItems: total,
    },
  };
}

export function enumParam<T extends string>(
  params: URLSearchParams,
  name: string,
  allowed: readonly T[],
): T[] | undefined {
  const raw = params.get(name);
  if (!raw) return undefined;
  const values = raw.split(",").map((v) => v.trim().toUpperCase());
  for (const v of values)
    if (!allowed.includes(v as T))
      throw badParam(name, `valores aceitos: ${allowed.join(", ")}.`);
  return values as T[];
}

export function boolParam(params: URLSearchParams, name: string) {
  const raw = params.get(name);
  if (raw == null || raw === "") return undefined;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw badParam(name, "use true ou false.");
}
