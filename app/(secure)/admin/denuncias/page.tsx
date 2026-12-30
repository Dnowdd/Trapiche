import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { getReports, isAdmin } from "@/lib/queries/reports";
import { AdminPage, Tabs } from "@/components/admin/ui";
import { EmptyShelf } from "@/components/shared/shelf";
import ReportCard from "./report-card";

export const metadata: Metadata = { title: "Denúncias" };

const TABS = [
  {
    status: "OPEN",
    label: "Abertas",
    empty: "Nenhuma denúncia aberta. Tudo em paz.",
  },
  {
    status: "HIDDEN",
    label: "Aceitas",
    empty: "O que você tirar do ar aparece aqui, e dá para restaurar.",
  },
  {
    status: "RESOLVED",
    label: "Resolvidas",
    empty: "Aqui ficam as denúncias do Prático que você resolver.",
  },
  {
    status: "DISMISSED",
    label: "Descartadas",
    empty: "Nenhuma denúncia foi descartada.",
  },
] as const;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const { status: raw } = await searchParams;
  const { status, empty } = TABS.find((t) => t.status === raw) ?? TABS[0];
  const items = await getReports(status);

  return (
    <AdminPage title="Denúncias">
      <Tabs
        label="Situação das denúncias"
        items={TABS.map((t) => ({
          href: `/admin/denuncias?status=${t.status}`,
          label: t.label,
          active: t.status === status,
        }))}
      />
      {items.length === 0 ? (
        <EmptyShelf title="Nada por aqui">{empty}</EmptyShelf>
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((r) => (
            <ReportCard key={r.id} report={r} status={status} />
          ))}
        </div>
      )}
    </AdminPage>
  );
}
