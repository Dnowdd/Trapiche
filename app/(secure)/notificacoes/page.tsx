import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import NotificationRow from "@/components/notifications/notification-row";
import ReadSignal from "@/components/notifications/read-signal";
import { db } from "@/lib/db";
import { getNotifications } from "@/lib/queries/notifications";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Notificações" };

export default async function NotificationsPage() {
  const session = await requireSession();
  const { items } = await getNotifications(session.user.id, 100);
  if (items.length)
    await db.notification.updateMany({
      where: {
        userId: session.user.id,
        readAt: null,
        createdAt: { lte: new Date(items[0].at) },
      },
      data: { readAt: new Date() },
    });

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <ReadSignal />
      <div className="max-w-180 pt-7 md:pt-10 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15">
        <div className="font-mono text-[11px] text-(--ink-4) tracking-[0.06em] uppercase">
          Sua conta
        </div>
        <h1 className="m-0 mt-2 mb-6 text-[28px] md:text-[36px] font-extrabold tracking-[-0.025em] text-(--ink)">
          Notificações
        </h1>
        {items.length === 0 ? (
          <div className="rounded-[18px] border border-dashed border-[rgba(var(--ink-rgb),0.2)] py-12 px-6 text-center">
            <span className="mx-auto size-12 rounded-full bg-(--yellow-soft) border border-(--yellow-deep) flex items-center justify-center text-(--ink-2)">
              <Bell size={20} aria-hidden />
            </span>
            <h2 className="m-0 mt-4 text-[18px] font-bold tracking-[-0.01em] text-(--ink)">
              Mar calmo por aqui
            </h2>
            <p className="m-0 mt-1.5 mx-auto max-w-100 text-[14px] leading-[1.55] text-(--ink-3)">
              Curtidas e comentários nas suas resenhas, convites para listas e
              lembretes de empréstimo aparecem nesta página.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Link
                prefetch={false}
                href={`/u/${session.user.handle}?tab=avaliacoes`}
                className="h-10 px-4 rounded-[10px] bg-(--ink-2) text-(--yellow) text-[13px] font-semibold inline-flex items-center"
              >
                Minhas resenhas
              </Link>
              <Link
                prefetch={false}
                href={`/u/${session.user.handle}?tab=listas`}
                className="h-10 px-4 rounded-[10px] border border-[rgba(var(--ink-rgb),0.18)] text-[13px] font-medium text-(--ink-2) inline-flex items-center hover:bg-(--yellow-soft)"
              >
                Minhas listas
              </Link>
            </div>
          </div>
        ) : (
          <ul className="m-0 p-1.5 list-none bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.07)] rounded-[14px]">
            {items.map((n) => (
              <NotificationRow key={n.id} n={n} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
