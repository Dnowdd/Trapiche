import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageSpinner } from "@/components/shared/skeleton";
import { requireSession } from "@/lib/session";
import { db } from "@/lib/db";
import { assistantEnabled, ASSISTANT_NAME } from "@/lib/assistant/config";
import {
  getAssistantThread,
  getAssistantThreads,
} from "@/lib/queries/assistant";
import AssistantPage from "./_components/assistant-page";

export const metadata: Metadata = {
  title: `${ASSISTANT_NAME}, seu assistente de leitura`,
};

type Search = Promise<{ c?: string | string[] }>;

async function Assistant({ searchParams }: { searchParams: Search }) {
  const session = await requireSession();
  if (!assistantEnabled()) notFound();
  const { c } = await searchParams;
  const [threads, thread, prefs] = await Promise.all([
    getAssistantThreads(session.user.id),
    typeof c === "string" ? getAssistantThread(session.user.id, c) : null,
    db.user.findUnique({
      where: { id: session.user.id },
      select: { assistantShareData: true },
    }),
  ]);
  const name = session.user.name;

  return (
    <AssistantPage
      firstName={name.split(" ")[0] || name}
      threads={threads}
      thread={thread}
      shareData={prefs?.assistantShareData ?? false}
    />
  );
}

export default function AssistentePage({
  searchParams,
}: {
  searchParams: Search;
}) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Assistant searchParams={searchParams} />
    </Suspense>
  );
}
