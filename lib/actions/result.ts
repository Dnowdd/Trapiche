import { getViewerId } from "../session";
import {
  ActionError,
  UnavailableError,
  type ActionErrorCode,
} from "../action-error";
import { rateLimited } from "../rate-limit";

export { ActionError };

interface ActionFailure {
  ok: false;
  error: string;
  code?: ActionErrorCode;
}

export type ActionResult<T = void> = { ok: true; data?: T } | ActionFailure;

export function fail(message: string, code?: ActionErrorCode): never {
  throw new ActionError(message, code);
}

function toFailure(err: unknown): ActionFailure {
  if (err instanceof ActionError)
    return {
      ok: false,
      error: err.message,
      ...(err.code && { code: err.code }),
    };
  if (err instanceof UnavailableError)
    return {
      ok: false,
      error:
        "O catálogo de livros está fora do ar. Tente de novo em alguns minutos.",
      code: "unavailable",
    };
  console.error(err);
  return {
    ok: false,
    error: "Algo deu errado. Tente de novo.",
    code: "internal",
  };
}

export async function withUser<T>(
  fn: (userId: string) => Promise<T>,
): Promise<ActionResult<T>> {
  const userId = await getViewerId();
  if (!userId)
    return { ok: false, error: "Entre na sua conta para continuar." };
  try {
    const data = await fn(userId);
    return { ok: true, data };
  } catch (err) {
    return toFailure(err);
  }
}

export async function throttle(
  userId: string,
  action: string,
  max: number,
  windowMs: number,
) {
  if (await rateLimited(`action:${action}:${userId}`, max, windowMs))
    fail(
      "Você está indo rápido demais. Espere alguns minutos e tente de novo.",
    );
}
