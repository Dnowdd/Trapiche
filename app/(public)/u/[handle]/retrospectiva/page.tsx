import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BookCover from "@/components/shared/book-cover";
import Stars from "@/components/shared/stars";
import { unblocked } from "@/lib/blocks";
import { db } from "@/lib/db";
import { MONTHS_LONG, today } from "@/lib/dates";
import { getViewerId } from "@/lib/session";
import { privacySelect, profileAccess } from "@/lib/privacy";
import {
  fmtHours,
  fmtMinutes,
  getGoal,
  getRetrospective,
  retroPeriod,
  type Retrospective,
} from "@/lib/queries/stats";
import { retroHref, retroPreviewSrc } from "@/lib/recap";
import ShareButton, { StoryButton } from "./_components/share-button";
import RetroStory, {
  type RetroShare,
  type Scene,
} from "./_components/retro-story";
import { LiftCover, ShelfGrid } from "@/components/shared/shelf";
import Voyage from "@/components/shared/voyage";
import RetroCharts from "./_components/retro-charts";
import { getRetroStats } from "@/lib/queries/retro-stats";

interface Props {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ ano?: string; mes?: string }>;
}

const userOf = (handle: string, viewerId: string | null) =>
  db.user.findUnique({
    where: { handle, suspendedAt: null, ...unblocked(viewerId) },
    select: { id: true, name: true, handle: true, ...privacySelect },
  });

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const [{ handle }, sp, viewerId] = await Promise.all([
    params,
    searchParams,
    getViewerId(),
  ]);
  const user = await userOf(handle, viewerId);
  const period = user && (await retroPeriod(user.id, sp));
  if (!user || !period) return {};
  const mayOpen = profileAccess(user, viewerId === user.id, viewerId != null);
  if (!mayOpen.sections.diary) return {};
  const { year, month } = period;
  const access = profileAccess(user, false, false);
  const first = user.name.split(" ")[0];
  const label = month ? `${MONTHS_LONG[month - 1]} de ${year}` : String(year);
  const title = month
    ? `${label} em livros, por ${first}`
    : `O ${label} de ${first} em livros`;
  const url = retroHref(user.handle, year, month);
  const t = access.sections.diary
    ? (await getRetrospective(user.id, year, month)).totals
    : null;
  const description = t?.books
    ? `${[
        plural(t.books, "livro", "livros"),
        t.pages > 0 && plural(t.pages, "página", "páginas"),
        t.minutes > 0 && `${fmtHours(t.minutes)} de leitura`,
      ]
        .filter(Boolean)
        .join(", ")}. Veja a retrospectiva de ${first} no Trapiche.`
    : `O que ${user.name} leu em ${label.toLowerCase()}, no Trapiche.`;
  const images = access.sections.diary
    ? [
        {
          url: retroPreviewSrc(user.handle, year, month),
          width: 1200,
          height: 630,
          type: "image/jpeg",
          alt: `Retrospectiva ${label} de ${user.name} no Trapiche`,
        },
      ]
    : undefined;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots:
      access.indexable && access.sections.diary
        ? undefined
        : { index: false, follow: false },
    openGraph: { title, description, url, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

const fmt = (n: number) => n.toLocaleString("pt-BR");
const plural = (n: number, one: string, many: string) =>
  `${fmt(n)} ${n === 1 ? one : many}`;

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-14">
      <h2 className="m-0 mb-5 text-[24px] font-bold text-(--ink)">{title}</h2>
      {children}
    </section>
  );
}

function Highlights({ h }: { h: Retrospective["highlights"] }) {
  const items = [
    { label: "O favorito", data: h.favorite },
    { label: "O que mais tomou seu tempo", data: h.mostTime },
    { label: "O mais longo", data: h.longest },
    { label: "O mais rápido", data: h.fastest },
  ].filter(
    (x, i, all) =>
      x.data != null &&
      all.findIndex((y) => y.data?.book.id === x.data?.book.id) === i,
  );
  if (!items.length) return null;
  return (
    <Section title="Os livros que marcaram">
      <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
        {items.map(({ label, data }) => (
          <Link
            prefetch={false}
            key={label}
            href={`/book/${data!.book.id}`}
            className="group flex gap-5 items-center"
          >
            <BookCover
              book={data!.book}
              size="sm"
              sizes="96px"
              style={{ width: 96, height: 144, flexShrink: 0 }}
            />
            <div className="min-w-0">
              <div className="text-[14px] text-(--ink-3)">{label}</div>
              <div className="mt-1 font-display text-[20px] font-bold text-(--ink) leading-tight line-clamp-3 text-balance group-hover:underline">
                {data!.book.title}
              </div>
              <div className="mt-1 text-[14px] text-(--ink-4) truncate">
                {data!.book.author}
              </div>
              {label === "O favorito" && data!.rating != null ? (
                <Stars value={data!.rating} className="mt-2 text-[20px]" />
              ) : (
                data!.detail && (
                  <div className="mt-2 text-[14px] font-semibold text-(--ink-2) tabular-nums">
                    {data!.detail}
                  </div>
                )
              )}
            </div>
          </Link>
        ))}
      </div>
    </Section>
  );
}

function Ranking({
  title,
  items,
}: {
  title: string;
  items: { name: string; count: number }[];
}) {
  return (
    <section>
      <h2 className="m-0 mb-3 text-[24px] font-bold text-(--ink)">{title}</h2>
      <ol className="m-0 p-0 list-none">
        {items.map((x) => (
          <li
            key={x.name}
            className="py-3 border-b border-[rgba(var(--ink-rgb),0.12)] last:border-b-0 flex items-baseline justify-between gap-4"
          >
            <span className="min-w-0 truncate text-[16px] font-semibold text-(--ink-2)">
              {x.name}
            </span>
            <span className="shrink-0 text-[14px] text-(--ink-4) tabular-nums">
              {plural(x.count, "livro", "livros")}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Months({ data, handle }: { data: Retrospective; handle: string }) {
  const months = data.months!.filter((m) => m.books || m.pages || m.minutes);
  if (!months.length) return null;
  return (
    <Section title="Mês a mês">
      <ul className="m-0 p-0 list-none grid sm:grid-cols-2 gap-x-12">
        {months.map((m) => (
          <li
            key={m.month}
            className="border-b border-[rgba(var(--ink-rgb),0.12)]"
          >
            <Link
              prefetch={false}
              href={retroHref(handle, data.year, m.month)}
              className="group py-4 min-h-24 flex items-center justify-between gap-4"
            >
              <div>
                <div className="font-display text-[20px] font-bold text-(--ink) group-hover:underline">
                  {m.name}
                </div>
                <div className="mt-0.5 text-[14px] text-(--ink-3) tabular-nums">
                  {[
                    m.books > 0 && plural(m.books, "livro", "livros"),
                    m.pages > 0 && plural(m.pages, "página", "páginas"),
                    m.minutes > 0 && fmtMinutes(m.minutes),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              </div>
              <div className="shrink-0 flex -space-x-4">
                {m.covers.map((c) => (
                  <BookCover
                    key={c.id}
                    book={c}
                    size="sm"
                    sizes="42px"
                    style={{ width: 42, height: 63, padding: 4 }}
                  />
                ))}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function scenesOf(data: Retrospective, title: string): Scene[] {
  const t = data.totals;
  const h = data.highlights;
  const peak = data.months?.reduce((a, b) => (b.pages > a.pages ? b : a));
  const author = data.authors[0];
  const seen = new Map(data.books.map((b) => [b.id, b]));
  return [
    { kind: "open", title },
    t.books > 0 && {
      kind: "books",
      count: t.books,
      rereads: t.rereads,
      covers: [...seen.values()].slice(0, 9),
    },
    t.pages > 0 && {
      kind: "pages",
      pages: t.pages,
      hours: Math.round(t.minutes / 60),
      days: t.readingDays,
    },
    h.favorite && {
      kind: "book",
      line: "O favorito",
      book: h.favorite.book,
      rating: h.favorite.rating,
    },
    peak &&
      peak.pages > 0 && {
        kind: "month",
        name: peak.name,
        pages: peak.pages,
        covers: peak.covers,
      },
    author &&
      author.count > 1 && {
        kind: "author",
        name: author.name,
        count: author.count,
      },
    t.streak > 1 && { kind: "streak", days: t.streak },
    { kind: "end", label: data.label },
  ].filter(Boolean) as Scene[];
}

function PeriodNav({ data, handle }: { data: Retrospective; handle: string }) {
  const chip =
    "h-8 px-3.5 inline-flex items-center rounded-full border text-[13px] font-semibold transition-colors duration-150";
  const idle = `${chip} border-[rgba(var(--ink-rgb),0.15)] text-(--ink-3) hover:bg-(--yellow-soft)`;
  const active = `${chip} border-(--ink-2) bg-(--ink-2) text-(--yellow)`;
  const m = data.month;
  const prev = m
    ? m === 1
      ? { y: data.year - 1, m: 12 }
      : { y: data.year, m: m - 1 }
    : null;
  const next = m
    ? m === 12
      ? { y: data.year + 1, m: 1 }
      : { y: data.year, m: m + 1 }
    : null;
  const hasPrev = prev && data.years.includes(prev.y);
  const now = today();
  const hasNext =
    next &&
    (next.y < now.getUTCFullYear() ||
      (next.y === now.getUTCFullYear() && next.m <= now.getUTCMonth() + 1));

  return (
    <nav className="flex flex-wrap items-center gap-2">
      {m ? (
        <>
          <Link
            prefetch={false}
            href={retroHref(handle, data.year)}
            className={idle}
          >
            {data.year} inteiro
          </Link>
          {hasPrev && (
            <Link
              prefetch={false}
              href={retroHref(handle, prev!.y, prev!.m)}
              className={idle}
            >
              {MONTHS_LONG[prev!.m - 1]}
            </Link>
          )}
          <span className={active}>{MONTHS_LONG[m - 1]}</span>
          {hasNext && (
            <Link
              prefetch={false}
              href={retroHref(handle, next!.y, next!.m)}
              className={idle}
            >
              {MONTHS_LONG[next!.m - 1]}
            </Link>
          )}
        </>
      ) : (
        data.years.map((y) =>
          y === data.year ? (
            <span key={y} className={active}>
              {y}
            </span>
          ) : (
            <Link
              prefetch={false}
              key={y}
              href={retroHref(handle, y)}
              className={idle}
            >
              {y}
            </Link>
          ),
        )
      )}
    </nav>
  );
}

export default async function RetrospectivePage({
  params,
  searchParams,
}: Props) {
  const [{ handle }, sp, viewerId] = await Promise.all([
    params,
    searchParams,
    getViewerId(),
  ]);
  const user = await userOf(handle, viewerId);
  const period = user && (await retroPeriod(user.id, sp));
  if (!user || !period) notFound();
  const owner = viewerId === user.id;
  if (!profileAccess(user, owner, viewerId != null).sections.diary) notFound();
  const [data, stats, goal] = await Promise.all([
    getRetrospective(user.id, period.year, period.month),
    getRetroStats(user.id, period.year, period.month),
    period.month ? null : getGoal(user.id, period.year),
  ]);
  const first = user.name.split(" ")[0];
  const t = data.totals;
  const empty = t.books === 0 && t.pages === 0 && t.minutes === 0;
  const title = period.month
    ? owner
      ? `Seu ${MONTHS_LONG[period.month - 1].toLowerCase()} em livros`
      : `O ${MONTHS_LONG[period.month - 1].toLowerCase()} de ${first} em livros`
    : owner
      ? `Seu ${data.year} em livros`
      : `O ${data.year} de ${first} em livros`;

  const showAuthors = (data.authors[0]?.count ?? 0) > 1;
  const share: RetroShare = {
    image: {
      src: `/api/retrospectiva/${user.handle}/story?ano=${data.year}${data.month ? `&mes=${data.month}` : ""}`,
      fileName: `trapiche-${data.year}${data.month ? `-${data.month}` : ""}.png`,
      title: `Retrospectiva ${data.label}`,
    },
    link: {
      path: retroHref(user.handle, data.year, data.month),
      title: `Retrospectiva ${data.label} de ${user.name}`,
    },
  };

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <div className="pt-7 md:pt-10 px-4 sm:px-8 lg:px-15 pb-12 md:pb-15">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <Link
            prefetch={false}
            href={`/u/${user.handle}`}
            className="text-[13px] text-(--ink-3) border-b border-(--ink-4) pb-px hover:text-(--ink)"
          >
            {user.name}
          </Link>
          <PeriodNav data={data} handle={user.handle} />
        </div>

        <section className="deep relative overflow-hidden rounded-[22px] md:rounded-[30px] text-(--cream) px-6 sm:px-10 pt-9 sm:pt-12 pb-24 sm:pb-28">
          <h1 className="m-0 max-w-[14ch] text-[40px] sm:text-[64px] font-extrabold leading-[1.02] tracking-[-0.02em] text-(--cream) text-balance">
            {title}
          </h1>
          {empty ? (
            <p className="mt-5 mb-0 max-w-[46ch] text-[16px] leading-normal text-(--cream-deep)">
              {owner
                ? "Nenhuma leitura terminada nem sessão registrada neste período. Marque livros como lidos e anote suas leituras no diário para encher a retrospectiva."
                : "Nenhuma leitura registrada neste período."}
            </p>
          ) : (
            <>
              <p className="mt-5 mb-0 max-w-[52ch] text-[18px] sm:text-[20px] leading-normal text-(--cream-deep) tabular-nums text-pretty">
                {[
                  plural(t.books, "livro", "livros"),
                  plural(t.pages, "página", "páginas"),
                  t.minutes > 0 && `${fmtHours(t.minutes)} de leitura`,
                ]
                  .filter(Boolean)
                  .join(", ")}
                .
                {t.readingDays > 0 &&
                  ` ${plural(t.readingDays, "dia", "dias")} com um livro na mão${t.streak > 1 ? `, ${t.streak} deles seguidos` : ""}.`}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <RetroStory scenes={scenesOf(data, title)} share={share} />
                <StoryButton {...share.image} />
                <ShareButton {...share.link} />
              </div>
            </>
          )}
          <div className="absolute inset-x-0 bottom-0">
            <Voyage
              percent={goal?.target != null ? goal.pct : empty ? 4 : 100}
              label={
                goal?.target != null
                  ? `Meta de ${data.year}`
                  : `Leituras de ${data.label}`
              }
              tone="deep"
              size="lg"
            />
          </div>
        </section>

        {goal?.target != null && (
          <p className="m-0 mt-4 text-[16px] text-(--ink-3) tabular-nums">
            Meta de {data.year}:{" "}
            <strong className="text-(--ink)">
              {goal.done} de {plural(goal.target, "livro", "livros")}
            </strong>
            , {goal.pct}%.
          </p>
        )}

        {!empty && (
          <>
            <Highlights h={data.highlights} />

            {data.months && <Months data={data} handle={user.handle} />}

            {(showAuthors || data.genres.length > 0) && (
              <div className="mt-14 grid gap-x-12 gap-y-10 sm:grid-cols-2">
                {showAuthors && (
                  <Ranking
                    title={owner ? "Quem você mais leu" : "Autores mais lidos"}
                    items={data.authors}
                  />
                )}
                {data.genres.length > 0 && (
                  <Ranking title="O que mais apareceu" items={data.genres} />
                )}
              </div>
            )}

            <RetroCharts stats={stats} />

            {(t.reviews > 0 || t.abandoned > 0) && (
              <p className="m-0 mt-8 text-[16px] text-(--ink-3)">
                {[
                  t.reviews > 0 &&
                    plural(t.reviews, "resenha escrita", "resenhas escritas"),
                  t.abandoned > 0 &&
                    plural(
                      t.abandoned,
                      "livro abandonado",
                      "livros abandonados",
                    ),
                ]
                  .filter(Boolean)
                  .join(" e ")}
                .
              </p>
            )}

            {data.books.length > 0 && (
              <Section
                title={plural(
                  data.books.length,
                  "leitura terminada",
                  "leituras terminadas",
                )}
              >
                <ShelfGrid>
                  {data.books.map((b, i) => (
                    <Link
                      prefetch={false}
                      key={`${b.id}-${i}`}
                      href={`/book/${b.id}`}
                      className="group flex flex-col min-w-0"
                    >
                      <LiftCover>
                        <BookCover
                          book={b}
                          size="sm"
                          sizes="(max-width: 640px) 30vw, 200px"
                          style={{ width: "100%", aspectRatio: "2/3" }}
                        />
                      </LiftCover>
                      <div className="text-[14px] font-semibold text-(--ink-2) leading-tight line-clamp-2">
                        {b.title}
                      </div>
                      {b.rating != null && (
                        <Stars value={b.rating} className="mt-1 text-[14px]" />
                      )}
                      <div className="mt-1 text-[12px] text-(--ink-4) tabular-nums">
                        {[b.when, b.reread && "releitura"]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    </Link>
                  ))}
                </ShelfGrid>
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
