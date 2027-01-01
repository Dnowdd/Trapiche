"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="pt-br">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#ffe767",
          color: "#343600",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 28, margin: "0 0 8px" }}>Algo deu errado</h1>
          <p style={{ fontSize: 15, lineHeight: 1.5, margin: "0 0 20px" }}>
            Já fomos avisados do erro. Tente de novo em instantes.
          </p>
          <button
            type="button"
            onClick={retry}
            style={{
              height: 44,
              padding: "0 20px",
              borderRadius: 999,
              border: "1px solid #343600",
              background: "#343600",
              color: "#ffe767",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Tentar de novo
          </button>
        </div>
      </body>
    </html>
  );
}
