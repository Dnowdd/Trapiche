import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { isAdmin } from "@/lib/queries/reports";
import { searchUsers, USERS_PAGE, type UserFilter } from "@/lib/queries/admin";
import {
  AdminPage,
  plural,
  ResultCount,
  row,
  Rows,
  SearchBar,
  Tabs,
  Tag,
} from "@/components/admin/ui";
import UserMenu from "@/components/admin/user-menu";
import Avatar from "@/components/shared/avatar";
import Pager, { pageIndex } from "@/components/support/pager";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Usuários" };

const FILTERS: Record<string, { filter: UserFilter; label: string }> = {
  todos: { filter: "all", label: "Todos" },
  admins: { filter: "admins", label: "Admins" },
  suspensos: { filter: "suspended", label: "Suspensos" },
  pendentes: { filter: "unverified", label: "E-mail não confirmado" },
};

export default async function AdminUsers({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string; q?: string; p?: string }>;
}) {
  const session = await requireSession();
  if (!(await isAdmin(session.user.id))) notFound();
  const sp = await searchParams;
  const tab = sp.ver && Object.hasOwn(FILTERS, sp.ver) ? sp.ver : "todos";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = pageIndex(sp.p);
  const href = (to: { ver?: string; q?: string; p?: number }) => {
    const params = Object.entries({ ver: tab, q, p: 0, ...to }).filter(
      ([, value]) => value,
    );
    return `/admin/usuarios?${new URLSearchParams(params.map(([k, v]) => [k, String(v)]))}`;
  };
  const { users, total } = await searchUsers(q, page, FILTERS[tab].filter);
  if (!users.length && page > 0) redirect(href({}));

  return (
    <AdminPage title="Usuários">
      <Tabs
        label="Quais usuários"
        items={Object.entries(FILTERS).map(([id, f]) => ({
          href: href({ ver: id }),
          label: f.label,
          active: id === tab,
        }))}
      />
      <SearchBar
        placeholder="Buscar por nome, @usuário ou e-mail"
        query={q}
        keep={{ ver: tab }}
        clearHref={href({ q: "" })}
      />
      <ResultCount query={q}>
        {plural(total, "usuário", "usuários")}
      </ResultCount>
      {users.length === 0 ? (
        <p className="text-[14px] text-(--ink-3)">Ninguém encontrado.</p>
      ) : (
        <Rows>
          {users.map((u) => (
            <li key={u.id} className={cn(row, "flex items-center gap-3 py-3")}>
              <Avatar
                name={u.name}
                image={u.image}
                size={42}
                className="border max-sm:self-start"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-x-6 gap-y-2 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link
                      prefetch={false}
                      href={`/u/${u.handle}`}
                      className="truncate text-[15px] font-semibold text-(--ink) hover:underline"
                    >
                      {u.name}
                    </Link>
                    {u.isAdmin && <Tag tone="ink">admin</Tag>}
                    {u.suspendedAt && <Tag tone="danger">suspensa</Tag>}
                    {!u.emailVerified && <Tag>e-mail não confirmado</Tag>}
                  </div>
                  <div className="mt-0.5 truncate text-[13px] text-(--ink-4)">
                    @{u.handle}, {u.email}, desde {u.joined}
                  </div>
                </div>
                <dl className="m-0 grid shrink-0 grid-cols-[repeat(3,auto)] gap-x-5 text-[13px] text-(--ink-4) tabular-nums max-md:justify-start md:w-60 md:grid-cols-3 md:gap-x-2 md:text-right">
                  {[
                    { label: "na estante", value: u.shelf },
                    {
                      label: u.reviews === 1 ? "resenha" : "resenhas",
                      value: u.reviews,
                    },
                    {
                      label: u.tickets === 1 ? "ticket" : "tickets",
                      value: u.tickets,
                    },
                  ].map((s, i) => (
                    <div
                      key={i}
                      className="flex flex-row-reverse items-baseline gap-1 md:block"
                    >
                      <dt className="text-[12px]">{s.label}</dt>
                      <dd
                        className={cn(
                          "m-0 text-[15px] md:-order-1",
                          s.value
                            ? "font-bold text-(--ink-2)"
                            : "text-(--ink-4)",
                        )}
                      >
                        {s.value.toLocaleString("pt-BR")}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
              <UserMenu
                userId={u.id}
                handle={u.handle}
                isAdmin={u.isAdmin}
                suspended={u.suspendedAt !== null}
                self={u.id === session.user.id}
              />
            </li>
          ))}
        </Rows>
      )}
      <Pager
        page={page}
        pages={Math.ceil(total / USERS_PAGE)}
        href={(n) => href({ p: n })}
      />
    </AdminPage>
  );
}
