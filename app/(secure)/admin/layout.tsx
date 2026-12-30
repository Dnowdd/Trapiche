import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { getAdminQueues } from "@/lib/queries/admin";
import { isAdmin } from "@/lib/queries/reports";
import AdminNav from "@/components/admin/admin-nav";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const queues = await getAdminQueues();
  return (
    <div
      data-responsive
      className="px-2 pb-2 md:px-5 md:pb-5 lg:flex lg:gap-5 lg:px-7.5"
    >
      <AdminNav queues={queues} />
      <div className="min-w-0 flex-1 rounded-[22px] bg-(--cream) md:rounded-[30px]">
        <div className="mx-auto max-w-270 px-4 pt-6 pb-12 sm:px-8 md:pt-9 md:pb-15">
          {children}
        </div>
      </div>
    </div>
  );
}
