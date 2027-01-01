import type { Metadata } from "next";
import Link from "next/link";
import BellBuoy from "@/components/notifications/bell-buoy";
import NotificationRow from "@/components/notifications/notification-row";
import ReadSignal from "@/components/notifications/read-signal";
import { db } from "@/lib/db";
import { getNotifications } from "@/lib/queries/notifications";
import { requireSession } from "@/lib/session";
import { cn } from "@/lib/utils";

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
      <div
        className={cn(
          "pt-7 md:pt-10 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15",
          items.length > 0 && "max-w-180",
        )}
      >
        <h1 className="m-0 mt-2 mb-6 text-[28px] md:text-[40px] font-extrabold tracking-[-0.025em] text-(--ink)">
          Notificações
        </h1>
        {items.length === 0 ? (
          <div className="py-8 text-center md:py-14">
            <BellBuoy className="mx-auto w-64 sm:w-72" />
            <h2 className="m-0 mt-7 text-[24px] font-bold text-(--ink)">
              Mar calmo por aqui
            </h2>
            <p className="m-0 mt-2 mx-auto max-w-[46ch] text-[16px] leading-[1.55] text-(--ink-3) text-pretty">
              Curtidas e comentários nas suas resenhas, convites para listas e
              lembretes de empréstimo aparecem nesta página.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <Link
                prefetch={false}
                href={`/u/${session.user.handle}?tab=avaliacoes`}
                className="cta h-11 px-5 rounded-full text-[14px] font-semibold inline-flex items-center"
              >
                Minhas resenhas
              </Link>
              <Link
                prefetch={false}
                href={`/u/${session.user.handle}?tab=listas`}
                className="h-11 px-5 rounded-full border border-[rgba(var(--ink-rgb),0.18)] text-[14px] font-medium text-(--ink-2) inline-flex items-center hover:bg-(--yellow-soft)"
              >
                Minhas listas
              </Link>
            </div>
          </div>
        ) : (
          <ul className="m-0 p-1.5 list-none bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.07)] rounded-[22px]">
            {items.map((n) => (
              <NotificationRow key={n.id} n={n} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
