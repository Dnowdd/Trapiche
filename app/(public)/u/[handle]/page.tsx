import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getViewerId } from "@/lib/session";
import {
  findHandle,
  getBlockedProfile,
  getDiario,
  getInicio,
  getLikesPage,
  getListas,
  getPile,
  getProfile,
  getProfileCard,
  getProfileQuotesPage,
  getProfileSea,
  getReadingOptions,
  getReviewsPage,
  getShelfPage,
  SHELF_LABEL,
  type ProfileData,
  type ShelfSort,
  type Tab,
} from "@/lib/queries/profile";
import type { ShelfStatus } from "@/lib/generated/prisma/client";
import { profileJsonLd, JsonLd } from "@/lib/seo";
import { getGoalCard } from "@/lib/queries/stats";
import { seaCover } from "@/components/shared/cover-sea";
import ProfileCard from "./_components/profile-card";
import ProfileTabs from "./_components/profile-tabs";
import InicioTab from "./_components/inicio-tab";
import EstanteTab from "./_components/estante-tab";
import DiarioTab from "./_components/diario-tab";
import AvaliacoesTab from "./_components/avaliacoes-tab";
import ListasTab from "./_components/listas-tab";
import CurtidasTab from "./_components/curtidas-tab";
import CitacoesTab from "./_components/citacoes-tab";
import { getUserTags } from "@/lib/queries/tags";
import { getChallenges, type ChallengeItem } from "@/lib/queries/challenges";
import { countBooks, tierOf, TIERS, trophyOf } from "@/lib/challenges";
import { FOUNDER } from "@/lib/founder";
import type { WonTrophy } from "./_components/profile-trophies";
import { TabSkeleton } from "./_components/skeletons";
import BlockedProfile from "./_components/blocked-profile";
import PrivateProfile from "./_components/private-profile";
import VisitorPreviewBar from "./_components/visitor-preview-bar";

interface Props {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{
    tab?: string;
    status?: string;
    historico?: string;
    entradas?: string;
    editar?: string;
    meta?: string;
    visitante?: string;
    tag?: string;
    sortear?: string;
    busca?: string;
    ordem?: string;
    livro?: string;
    ano?: string;
    nota?: string;
    pagina?: string;
  }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const card = await getProfileCard(handle, await getViewerId());
  if (!card) return {};
  const title = `${card.name} (@${card.handle})`;
  const description = cardDescription(card);
  return {
    title,
    description,
    alternates: { canonical: `/u/${card.handle}` },
    robots: card.indexable ? undefined : { index: false, follow: false },
    openGraph: {
      type: "profile",
      title,
      description,
      url: `/u/${card.handle}`,
      username: card.handle,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

function cardDescription(
  card: NonNullable<Awaited<ReturnType<typeof getProfileCard>>>,
) {
  if (!card.canView)
    return `${card.name} está no Trapiche, o diário de leituras.`;
  if (card.bio) return card.bio.slice(0, 200);
  return card.read
    ? `${card.name} já leu ${card.read} ${card.read === 1 ? "livro" : "livros"}. Veja a estante, as resenhas e as listas no Trapiche.`
    : `Leituras, resenhas e listas de ${card.name} no Trapiche.`;
}

const shell =
  "bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden";

const MAX_PAGE = 10_000;

const SHELF_SORTS: ShelfSort[] = [
  "recent",
  "added",
  "finished",
  "rating",
  "title",
  "author",
];

const whole = (value: unknown, max: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= max ? n : undefined;
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

function shelfStatus(wanted: unknown, shelf: Record<ShelfStatus, number>) {
  const statuses = Object.keys(SHELF_LABEL) as ShelfStatus[];
  return (
    statuses.find((s) => s === wanted) ??
    (shelf.READ > 0 ? "READ" : null) ??
    statuses.find((s) => shelf[s] > 0) ??
    "READ"
  );
}

const LEGACY_TABS: Record<string, string> = {
  abandonos: "estante&status=ABANDONED",
  releituras: "estante&status=REREADING",
};

type SearchParams = Awaited<Props["searchParams"]>;

async function TabContent({
  tab,
  sp,
  handle,
  profile,
  viewerId,
  preview,
  challenges,
}: {
  challenges: ChallengeItem[];
  tab: Tab;
  sp: SearchParams;
  handle: string;
  profile: ProfileData;
  viewerId: string | null;
  preview: boolean;
}) {
  const uid = profile.user.id;
  const owner = profile.isOwner;
  const sections = profile.access.sections;

  switch (tab) {
    case "inicio": {
      const pages = whole(sp.historico, 20) ?? 0;
      const full = pages > 0;
      const [data, goal] = await Promise.all([
        getInicio(uid, viewerId, full ? pages * 30 : 8, sections),
        full || !sections.goal ? Promise.resolve(null) : getGoalCard(uid),
      ]);
      return (
        <InicioTab
          data={data}
          goal={goal && { ...goal, recap: sections.diary ? goal.recap : null }}
          sections={sections}
          challenges={full ? [] : challenges}
          shelf={profile.shelf!}
          handle={handle}
          isOwner={owner}
          page={pages}
          openGoal={owner && sp.meta === "1"}
          preview={preview}
        />
      );
    }
    case "estante": {
      const tags = await getUserTags(uid, owner);
      const tag = tags.find((t) => t.id === sp.tag)?.id ?? null;
      const status = shelfStatus(sp.status, profile.shelf!);
      const search = text(sp.busca).trim().slice(0, 100);
      const sort = SHELF_SORTS.find((s) => s === sp.ordem) ?? "recent";
      const [data, pile] = await Promise.all([
        getShelfPage(uid, owner, {
          status,
          tag,
          search,
          sort,
          page: whole(sp.pagina, MAX_PAGE),
        }),
        owner && sp.sortear === "1" ? getPile(uid) : null,
      ]);
      return (
        <EstanteTab
          data={data}
          shelf={profile.shelf!}
          tags={tags}
          status={status}
          tag={tag}
          search={search}
          sort={sort}
          handle={handle}
          isOwner={owner}
          preview={preview}
          pile={pile}
        />
      );
    }
    case "diario": {
      const limit = Math.max(20, whole(sp.entradas, 500) ?? 20);
      const [data, reading] = await Promise.all([
        getDiario(uid, limit, owner),
        owner ? getReadingOptions(uid) : Promise.resolve([]),
      ]);
      return (
        <DiarioTab
          data={data}
          isOwner={owner}
          handle={handle}
          limit={limit}
          readingBooks={reading}
          preview={preview}
        />
      );
    }
    case "avaliacoes":
      return (
        <AvaliacoesTab
          data={await getReviewsPage(
            uid,
            { isOwner: owner, showDays: sections.diary },
            {
              year: whole(sp.ano, 9999),
              rating: Number(sp.nota) || undefined,
              page: whole(sp.pagina, MAX_PAGE),
            },
          )}
          handle={handle}
          isOwner={owner}
          preview={preview}
        />
      );
    case "listas":
      return (
        <ListasTab items={await getListas(uid, viewerId)} isOwner={owner} />
      );
    case "curtidas":
      return (
        <CurtidasTab
          data={await getLikesPage(uid, {
            year: whole(sp.ano, 9999),
            page: whole(sp.pagina, MAX_PAGE),
          })}
          handle={handle}
          isOwner={owner}
          preview={preview}
        />
      );
    case "citacoes":
      return (
        <CitacoesTab
          data={await getProfileQuotesPage(uid, owner, {
            bookId: text(sp.livro) || undefined,
            page: whole(sp.pagina, MAX_PAGE),
          })}
          handle={handle}
          isOwner={owner}
          preview={preview}
          loggedIn={viewerId != null}
        />
      );
  }
}

const wonTrophies = (
  challenges: ChallengeItem[],
  founder: ProfileData["founder"],
): WonTrophy[] =>
  [
    ...challenges
      .filter((c) => c.complete)
      .map((c) => ({
        id: c.id,
        title: c.title,
        trophy: trophyOf(c),
        tier: tierOf(c),
        note: countBooks(c.target),
        featured: c.featured,
      })),
    ...(founder?.since
      ? [{ ...FOUNDER, note: founder.since, featured: founder.featured }]
      : []),
  ].sort(
    (a, b) =>
      Number(b.featured) - Number(a.featured) ||
      TIERS.indexOf(b.tier) - TIERS.indexOf(a.tier),
  );

export default async function ProfilePage({ params, searchParams }: Props) {
  const { handle } = await params;
  const sp = await searchParams;
  if (sp.tab && LEGACY_TABS[sp.tab])
    redirect(`/u/${handle}?tab=${LEGACY_TABS[sp.tab]}`);
  const realViewerId = await getViewerId();
  const own = await getProfile(handle, realViewerId);
  if (!own) {
    const match = await findHandle(handle, realViewerId);
    const blocked =
      match === handle &&
      realViewerId &&
      (await getBlockedProfile(handle, realViewerId));
    if (blocked)
      return (
        <div data-responsive className={shell}>
          <BlockedProfile user={blocked} />
        </div>
      );
    if (!match || match === handle) notFound();
    const query = new URLSearchParams(
      Object.entries(sp).filter((e): e is [string, string] => {
        return typeof e[1] === "string";
      }),
    ).toString();
    redirect(`/u/${match}${query && `?${query}`}`);
  }
  const preview = own.isOwner && sp.visitante === "1";
  const viewerId = preview ? null : realViewerId;
  const profile = preview ? (await getProfile(handle, null))! : own;

  if (!profile.access.canView || !profile.counts)
    return (
      <div data-responsive className={shell}>
        {preview && <VisitorPreviewBar handle={handle} />}
        <PrivateProfile profile={profile} preview={preview} />
      </div>
    );

  const sections = profile.access.sections;
  const [challenges, sea] = await Promise.all([
    sections.goal
      ? getChallenges(profile.user.id, { isOwner: profile.isOwner })
      : [],
    getProfileSea(profile.user.id, sections.shelf),
  ]);
  const tab: Tab = profile.tabs.includes(sp.tab as Tab)
    ? (sp.tab as Tab)
    : "inicio";

  return (
    <div data-responsive className={shell}>
      {profile.access.indexable && <JsonLd data={profileJsonLd(profile)} />}
      {preview && <VisitorPreviewBar handle={handle} />}
      <ProfileCard
        profile={profile}
        trophies={wonTrophies(challenges, profile.founder)}
        sea={sea.map(seaCover)}
        autoEdit={profile.isOwner ? sp.editar : undefined}
        preview={preview}
      />
      <ProfileTabs
        handle={handle}
        active={tab}
        counts={profile.counts}
        tabs={profile.tabs}
        suffix={preview ? "&visitante=1" : ""}
      />
      <div
        className="pt-7 md:pt-9 px-4 sm:px-8 lg:px-15 pb-12 md:pb-15"
        data-screen-label={`Tab: ${tab}`}
      >
        <Suspense key={tab} fallback={<TabSkeleton tab={tab} />}>
          <TabContent
            tab={tab}
            sp={sp}
            handle={handle}
            profile={profile}
            viewerId={viewerId}
            preview={preview}
            challenges={challenges}
          />
        </Suspense>
      </div>
    </div>
  );
}
