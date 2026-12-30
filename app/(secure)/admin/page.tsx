import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { isAdmin } from "@/lib/queries/reports";
import {
  getAdminOverview,
  getAdminQueues,
  getDailySignups,
  getWeeklyCohorts,
  SIGNUP_DAYS,
  type AdminQueues,
} from "@/lib/queries/admin";
import { getStaffTickets } from "@/lib/queries/support";
import SignupsChart from "@/components/admin/signups-chart";
import StaffTicketRow from "@/components/admin/ticket-row";
import { Panel, PanelLink, plural } from "@/components/admin/ui";
import Avatar from "@/components/shared/avatar";
import Boat from "@/components/shared/boat";
import { SeaBack, SeaFront } from "@/components/shared/sea";

export const metadata: Metadata = { title: "Painel admin" };

function waitingFor({ tickets, reports }: AdminQueues) {
  const parts = [
    tickets && plural(tickets, "ticket", "tickets"),
    reports && plural(reports, "denúncia", "denúncias"),
  ].filter(Boolean);
  if (!parts.length) return "Mar calmo: nada esperando você.";
  const one = tickets + reports === 1;
  return `${parts.join(" e ")} ${one ? "espera" : "esperam"} por você.`;
}

const heroLink =
  "inline-flex h-10.5 items-center rounded-full px-4.5 text-[14px] font-semibold transition-colors";

function Harbor({ queues }: { queues: AdminQueues }) {
  return (
    <section className="deep relative mb-5 overflow-hidden rounded-[22px] px-5 pt-7 pb-24 sm:px-8 sm:pt-9 sm:pb-26">
      <h1 className="relative z-3 m-0 max-w-140 text-[28px] leading-[1.12] font-extrabold tracking-[-0.025em] text-(--cream) text-balance sm:text-[38px]">
        {waitingFor(queues)}
      </h1>
      <div className="relative z-3 mt-5 flex flex-wrap gap-2.5">
        {queues.tickets > 0 && (
          <Link
            prefetch={false}
            href="/admin/suporte?ordem=antigos"
            className={`${heroLink} bg-(--yellow) text-(--ink) hover:bg-(--yellow-deep)`}
          >
            Responder tickets
          </Link>
        )}
        {queues.reports > 0 && (
          <Link
            prefetch={false}
            href="/admin/denuncias"
            className={`${heroLink} border border-[rgba(255,248,213,0.45)] text-(--cream) hover:bg-[rgba(255,248,213,0.12)]`}
          >
            Analisar denúncias
          </Link>
        )}
        {!queues.tickets && !queues.reports && (
          <Link
            prefetch={false}
            href="/admin/curadoria"
            className={`${heroLink} bg-(--yellow) text-(--ink) hover:bg-(--yellow-deep)`}
          >
            Cuidar da home
          </Link>
        )}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <SeaBack far="h-17" near="h-13" />
        <div className="absolute right-[9%] bottom-6 z-1 w-19 text-(--yellow) sm:bottom-7 sm:w-30">
          <Boat />
        </div>
        <SeaFront className="h-8" />
      </div>
    </section>
  );
}

function change(now: number, before: number) {
  if (now === before) return "igual à semana anterior";
  return `${Math.abs(now - before)} ${now > before ? "a mais" : "a menos"} que na semana anterior`;
}

function Share({ part, whole }: { part: number; whole: number }) {
  if (!whole) return <span className="text-(--ink-4)">após 7 dias</span>;
  const percent = Math.round((100 * part) / whole);
  return (
    <span className="flex items-center justify-end gap-2.5">
      <span>
        {part} ({percent}%)
      </span>
      <span
        aria-hidden
        className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[rgba(var(--ink-rgb),0.1)] sm:block"
      >
        <span
          className="block h-full rounded-full bg-(--data-mark)"
          style={{ width: `${percent}%` }}
        />
      </span>
    </span>
  );
}

export default async function AdminHome() {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const [{ stats, recent }, queues, waiting, signups, cohorts] =
    await Promise.all([
      getAdminOverview(),
      getAdminQueues(),
      getStaffTickets("OPEN", { oldest: true, take: 4 }),
      getDailySignups(),
      getWeeklyCohorts(),
    ]);
  const tiles = [
    {
      label: "Leitores",
      value: stats.users,
      note: `${plural(stats.newUsers, "novo", "novos")} em 7 dias`,
    },
    {
      label: "Ativos em 7 dias",
      value: stats.activeReaders,
      note: change(stats.activeReaders, stats.activeBefore),
    },
    {
      label: "Livros nas estantes",
      value: stats.books,
      note: `${plural(stats.newBooks, "novo", "novos")} em 7 dias`,
    },
    {
      label: "Resenhas",
      value: stats.reviews,
      note: `${plural(stats.newReviews, "nova", "novas")} em 7 dias`,
    },
  ];
  const joined = signups.reduce((sum, d) => sum + d.count, 0);
  const cell = "px-3 py-2.5 whitespace-nowrap sm:px-5";

  return (
    <>
      <Harbor queues={queues} />

      <dl className="m-0 mb-5 grid grid-cols-2 gap-y-6 px-1 py-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <div
            key={t.label}
            className="border-l-[3px] border-(--yellow-deep) pr-3 pl-4"
          >
            <dt className="text-[13px] text-(--ink-3)">{t.label}</dt>
            <dd className="m-0">
              <span className="font-display my-1 block text-[34px] leading-none font-extrabold tracking-[-0.03em] text-(--ink)">
                {t.value.toLocaleString("pt-BR")}
              </span>
              <span className="block text-[12px] leading-snug text-(--ink-4)">
                {t.note}
              </span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel
          title="Tickets que esperam há mais tempo"
          aside={<PanelLink href="/admin/suporte">Ver todos</PanelLink>}
        >
          {waiting.length ? (
            <ul className="m-0 list-none border-t border-(--rule) p-0">
              {waiting.map((t) => (
                <StaffTicketRow key={t.id} t={t} compact />
              ))}
            </ul>
          ) : (
            <p className="m-0 px-5 pb-5 text-[14px] text-(--ink-3)">
              Todos os tickets já foram respondidos.
            </p>
          )}
        </Panel>

        <Panel
          title="Quem acabou de chegar"
          aside={<PanelLink href="/admin/usuarios">Ver todos</PanelLink>}
        >
          <ul className="m-0 list-none border-t border-(--rule) p-0">
            {recent.map((u) => (
              <li
                key={u.id}
                className="border-b border-(--rule) last:border-b-0"
              >
                <Link
                  prefetch={false}
                  href={`/u/${u.handle}`}
                  className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-(--yellow-soft) sm:px-5"
                >
                  <Avatar
                    name={u.name}
                    image={u.image}
                    size={36}
                    className="border"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold text-(--ink)">
                      {u.name}
                    </div>
                    <div className="truncate text-[13px] text-(--ink-4) tabular-nums">
                      @{u.handle}, {plural(u.shelf, "livro", "livros")}
                      {!u.emailVerified && ", e-mail não confirmado"}
                    </div>
                  </div>
                  <span className="shrink-0 text-[13px] text-(--ink-4) tabular-nums">
                    {u.joined}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title={`Cadastros nos últimos ${SIGNUP_DAYS} dias`}
          description={plural(joined, "conta nova", "contas novas")}
          className="xl:col-span-2"
        >
          <SignupsChart days={signups} />
        </Panel>

        <Panel
          title="Quem chega e quem fica"
          description="Por semana de cadastro, sem contar admins. “Voltaram” é quem usou o Trapiche 7 dias ou mais depois de criar a conta."
          className="xl:col-span-2"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] text-(--ink-2) tabular-nums">
              <thead>
                <tr className="text-[13px] text-(--ink-4)">
                  {["Semana de", "Contas", "1º livro", "Voltaram"].map(
                    (h, i) => (
                      <th
                        key={h}
                        scope="col"
                        className={`${cell} font-medium whitespace-nowrap ${i ? "text-right" : "text-left"}`}
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {cohorts.map((c) => (
                  <tr key={c.week} className="border-t border-(--rule)">
                    <th
                      scope="row"
                      className={`${cell} text-left font-semibold whitespace-nowrap`}
                    >
                      {c.week}
                    </th>
                    <td className={`${cell} text-right`}>{c.joined}</td>
                    <td className={`${cell} text-right`}>
                      <Share part={c.shelved} whole={c.joined} />
                    </td>
                    <td className={`${cell} text-right`}>
                      <Share part={c.returned} whole={c.settled} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {cohorts.length === 0 && (
              <p className="m-0 px-5 pb-4 text-[14px] text-(--ink-3)">
                Ninguém criou conta ainda.
              </p>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
