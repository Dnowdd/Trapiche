import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ApiError } from "../api/http";
import { SUSPENDED_MESSAGE } from "../actions/result";
import { ActionError, UnavailableError } from "../action-error";
import { db } from "../db";
import { clientIp, rateLimited } from "../rate-limit";
import { getSession } from "../session";
import { catalogMethods } from "./catalog";
import { listMethods, quoteMethods, reviewMethods } from "./community";
import { callContext, type Method } from "./context";
import { Entities } from "./entities";
import { inboxMethods } from "./inbox";
import {
  assistantMethods,
  challengeMethods,
  importMethods,
  loanMethods,
  tagMethods,
} from "./library";
import { Params } from "./params";
import { profileMethods } from "./profile";
import { diaryMethods, shelfMethods } from "./shelf";

const METHODS = new Map<string, Method>(
  Object.entries({
    ...profileMethods,
    ...catalogMethods,
    ...shelfMethods,
    ...diaryMethods,
    ...reviewMethods,
    ...listMethods,
    ...quoteMethods,
    ...inboxMethods,
    ...tagMethods,
    ...challengeMethods,
    ...loanMethods,
    ...assistantMethods,
    ...importMethods,
  }),
);

const VISITOR_METHODS = new Set([
  "books.popular",
  "books.featured",
  "lists.community",
  "reviews.latest",
]);

const VISITOR = "";
const MAX_CALLS = 20;
const MAX_BODY_BYTES = 64 * 1024;
const REQUESTS_PER_MINUTE = 240;
const VISITOR_REQUESTS_PER_MINUTE = 60;

interface Call {
  method: string;
  params: Record<string, unknown>;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function parseCalls(text: string): Call[] {
  if (text.length > MAX_BODY_BYTES)
    throw new ApiError(413, "payload_too_large", "Mensagem grande demais.");
  let body: unknown;
  try {
    body = JSON.parse(text, (_, value) => {
      if (typeof value === "string" && value.includes("\0"))
        throw new Error("null character");
      return value;
    });
  } catch {
    throw new ApiError(400, "invalid_json", "Envie um JSON válido.");
  }
  const calls = isObject(body) ? body.calls : null;
  if (
    !Array.isArray(calls) ||
    !calls.length ||
    calls.length > MAX_CALLS ||
    !calls.every((c) => isObject(c) && typeof c.method === "string")
  )
    throw new ApiError(400, "invalid_request", "Chamada inválida.");
  return calls.map((c) => ({
    method: c.method,
    params: isObject(c.params) ? c.params : {},
  }));
}

const isMultipart = (request: Request) =>
  request.headers.get("content-type")?.startsWith("multipart/form-data") ??
  false;

async function readCalls(request: Request) {
  if (!isMultipart(request))
    return { calls: parseCalls(await request.text()), form: null };
  const form = await request.formData().catch(() => null);
  const calls = parseCalls(String(form?.get("calls") ?? ""));
  if (calls.length !== 1)
    throw new ApiError(400, "invalid_request", "Envie um arquivo por vez.");
  return { calls, form };
}

function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const hosts = [
    request.headers.get("x-forwarded-host"),
    request.headers.get("host"),
    new URL(request.url).host,
  ];
  if (!origin || !hosts.includes(URL.parse(origin)?.host ?? "invalid"))
    throw new ApiError(403, "forbidden", "Origem não permitida.");
}

const tooFast = () =>
  new ApiError(
    429,
    "rate_limited",
    "Você está indo rápido demais. Espere um pouco e tente de novo.",
  );

const signInFirst = () =>
  new ApiError(401, "unauthenticated", "Entre na sua conta.");

async function identify(request: Request) {
  const userId = (await getSession())?.user.id;
  const [user, limited] = userId
    ? await Promise.all([
        db.user.findUnique({
          where: { id: userId },
          select: { suspendedAt: true },
        }),
        rateLimited(`app:${userId}`, REQUESTS_PER_MINUTE, 60_000),
      ])
    : [null, false];
  if (!userId || !user) {
    if (isMultipart(request)) throw signInFirst();
    const ip = clientIp(request.headers);
    if (
      await rateLimited(
        `app-visitor:${ip}`,
        VISITOR_REQUESTS_PER_MINUTE,
        60_000,
      )
    )
      throw tooFast();
    return VISITOR;
  }
  if (user.suspendedAt)
    throw new ApiError(403, "account_suspended", SUSPENDED_MESSAGE);
  if (limited) throw tooFast();
  return userId;
}

function toError(err: unknown) {
  unstable_rethrow(err);
  if (err instanceof ApiError) return err;
  if (err instanceof ActionError)
    return new ApiError(422, err.code ?? "invalid_request", err.message);
  if (err instanceof UnavailableError)
    return new ApiError(
      503,
      "catalog_unavailable",
      "O catálogo de livros está fora do ar. Tente de novo em alguns minutos.",
    );
  console.error("[app-api]", err);
  return new ApiError(500, "internal_error", "Algo deu errado. Tente de novo.");
}

const errorBody = ({ code, message }: ApiError) => ({ code, message });

const HEADERS = { "Cache-Control": "no-store" };

export async function handleAppRequest(request: Request) {
  try {
    assertSameOrigin(request);
    const userId = await identify(request);
    const { calls, form } = await readCalls(request);
    if (
      userId === VISITOR &&
      !calls.every((c) => VISITOR_METHODS.has(c.method))
    )
      throw signInFirst();
    const out = new Entities(userId);
    const results = await Promise.all(
      calls.map(async ({ method, params }) => {
        try {
          const run = METHODS.get(method);
          if (!run)
            throw new ApiError(
              404,
              "unknown_method",
              "Atualize o app para usar esta função.",
            );
          const ctx = callContext(userId, new Params(params), form, out);
          return { ok: true, data: (await run(ctx)) ?? null };
        } catch (err) {
          return { ok: false, error: errorBody(toError(err)) };
        }
      }),
    );
    return NextResponse.json(
      { results, ...(await out.load()) },
      { headers: HEADERS },
    );
  } catch (err) {
    const error = toError(err);
    return NextResponse.json(
      { error: errorBody(error) },
      { status: error.status, headers: HEADERS },
    );
  }
}
