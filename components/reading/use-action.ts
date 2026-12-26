"use client";

import { useState, useTransition } from "react";
import {
  unstable_isUnrecognizedActionError,
  unstable_rethrow,
} from "next/navigation";
import type { ActionResult } from "@/lib/actions/result";

export async function settle<T>(
  fn: () => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (err) {
    unstable_rethrow(err);
    return {
      ok: false,
      error: unstable_isUnrecognizedActionError(err)
        ? "O Trapiche foi atualizado. Recarregue a página e tente de novo."
        : "Não deu para falar com o Trapiche. Confira sua conexão e tente de novo.",
    };
  }
}

export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  const run = <T>(
    fn: () => Promise<ActionResult<T>>,
    onOk?: (data: T | undefined) => void,
    onError?: (message: string) => void,
  ) =>
    start(async () => {
      setError("");
      const result = await settle(fn);
      if (result.ok) onOk?.(result.data);
      else if (onError) onError(result.error);
      else setError(result.error);
    });

  return { pending, error, setError, run };
}
