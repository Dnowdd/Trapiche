import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSpinner } from "@/components/shared/skeleton";
import { verifyUnsubscribe } from "@/lib/unsubscribe";
import {
  EMAIL_LABEL,
  HomeLink,
  InvalidLink,
  Notice,
  NoticeShell,
} from "../_components/notice";
import { confirmUnsubscribe } from "./actions";
import SubmitButton from "./submit-button";

export const metadata: Metadata = {
  title: "Parar de receber e-mails",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[]>> };

async function Confirm({ searchParams }: Props) {
  const { u, k, t } = await searchParams;
  const link = new URLSearchParams({ u: `${u}`, k: `${k}`, t: `${t}` });
  const target = verifyUnsubscribe(link);
  if (!target) return <InvalidLink />;
  return (
    <Notice
      icon="?"
      title="Quer parar de receber?"
      text={`Se confirmar, você não vai mais receber ${EMAIL_LABEL[target.kind]}. Dá pra ligar de novo quando quiser, no seu perfil.`}
    >
      <form action={confirmUnsubscribe.bind(null, link.toString())}>
        <SubmitButton />
      </form>
      <HomeLink label="Continuar recebendo" />
    </Notice>
  );
}

export default function UnsubscribePage({ searchParams }: Props) {
  return (
    <NoticeShell>
      <Suspense fallback={<PageSpinner />}>
        <Confirm searchParams={searchParams} />
      </Suspense>
    </NoticeShell>
  );
}
