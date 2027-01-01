"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";
import { isOutage } from "@/lib/action-error";
import StatusPage, {
  ghostBtn,
  primaryBtn,
} from "@/components/shared/status-page";

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const outage = isOutage(error);
  useEffect(() => {
    if (!outage) Sentry.captureException(error);
  }, [error, outage]);

  return (
    <StatusPage
      code={outage ? "Catálogo fora do ar" : "Erro"}
      title={
        outage ? "O catálogo não respondeu agora" : "Algo deu errado por aqui"
      }
      actions={
        <>
          <button type="button" onClick={retry} className={primaryBtn}>
            Tentar de novo
          </button>
          <Link prefetch={false} href="/" className={ghostBtn}>
            Voltar ao início
          </Link>
        </>
      }
    >
      {outage
        ? "Esta página depende de um catálogo externo que está fora do ar. Espere alguns minutos e tente de novo. Os livros da sua estante continuam abrindo."
        : "Já fomos avisados do erro. Tente de novo em instantes."}
    </StatusPage>
  );
}
