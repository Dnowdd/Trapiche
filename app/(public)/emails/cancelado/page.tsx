import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSpinner } from "@/components/shared/skeleton";
import {
  EMAIL_LABEL,
  HomeLink,
  InvalidLink,
  Notice,
  NoticeShell,
  PreferencesLink,
} from "../_components/notice";

export const metadata: Metadata = {
  title: "Preferências de e-mail",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ tipo?: string }> };

async function Result({ searchParams }: Props) {
  const { tipo = "" } = await searchParams;
  if (!Object.hasOwn(EMAIL_LABEL, tipo)) return <InvalidLink />;
  return (
    <Notice
      icon="✓"
      title="Pronto, não mandamos mais."
      text={`Você não vai mais receber ${EMAIL_LABEL[tipo]}. E-mails de conta e segurança continuam chegando normalmente.`}
    >
      <PreferencesLink />
      <HomeLink />
    </Notice>
  );
}

export default function UnsubscribedPage({ searchParams }: Props) {
  return (
    <NoticeShell>
      <Suspense fallback={<PageSpinner />}>
        <Result searchParams={searchParams} />
      </Suspense>
    </NoticeShell>
  );
}
