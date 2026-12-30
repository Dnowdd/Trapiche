import type { Metadata } from "next";
import SoftImage from "@/components/shared/soft-image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cacheLife } from "next/cache";
import { getAuthorPage } from "@/lib/queries/people";
import { PLACEHOLDER } from "@/lib/queries/listed";
import { CATALOG_TAG, tagWith } from "@/lib/cache-tags";
import { withinReach, type PageReach } from "@/lib/reach";
import { CATALOG_LIFE, RETRY_LIFE } from "@/lib/cache-life";
import { authorHref, decodeParam } from "@/lib/links";
import {
  breadcrumbJsonLd,
  clip,
  JsonLd,
  personJsonLd,
  SITE_NAME,
} from "@/lib/seo";
import { initialsOf } from "@/lib/queries/book";
import Synopsis from "@/app/(public)/book/[id]/_components/synopsis";
import WorksGrid, { GoogleWorks } from "./works-grid";

type Params = Promise<{ name: string }>;

async function loadAuthor(name: string, reach: PageReach) {
  "use cache";
  tagWith([CATALOG_TAG]);
  const page =
    name === PLACEHOLDER
      ? null
      : await withinReach(reach, () => getAuthorPage(name));
  cacheLife(page && !page.partial ? CATALOG_LIFE : RETRY_LIFE);
  return page;
}

export async function authorMetadata(
  params: Params,
  reach: PageReach,
): Promise<Metadata> {
  const name = decodeParam((await params).name);
  const data = await loadAuthor(name, reach);
  if (!data) return { title: name };
  const total = data.works.length + data.googleWorks.length;
  const top = data.works
    .slice(0, 3)
    .map((w) => w.cover.title)
    .join(", ");
  const description = data.profile?.bio
    ? clip(data.profile.bio, 158)
    : `${total} ${total === 1 ? "livro" : "livros"} de ${data.name}${top ? `, como ${top}` : ""}. Resenhas, notas e citações de leitores no Trapiche.`;
  const title = `${data.name}: livros e obras`;
  return {
    title,
    description,
    alternates: { canonical: authorHref(data.name) },
    openGraph: {
      type: "profile",
      title,
      description,
      url: authorHref(data.name),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function AuthorView({
  params,
  reach,
}: {
  params: Params;
  reach: PageReach;
}) {
  const name = decodeParam((await params).name);
  const data = await loadAuthor(name, reach);
  if (!data) notFound();
  const { profile, works } = data;
  const life =
    profile?.born || profile?.died
      ? [profile.born ?? "?", profile.died].filter(Boolean).join("–")
      : null;

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <JsonLd
        data={[
          personJsonLd({
            name: data.name,
            path: authorHref(data.name),
            bio: profile?.bio,
            image: profile?.photoUrl,
            works: works.map((w) => ({ id: w.cover.id, title: w.cover.title })),
          }),
          breadcrumbJsonLd([
            { name: SITE_NAME, path: "/" },
            { name: "Autores" },
            { name: data.name, path: authorHref(data.name) },
          ]),
        ]}
      />
      <div className="pt-7 md:pt-10 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15">
        <nav className="hidden md:flex items-center gap-2 tabular-nums text-[12px] text-(--ink-4) mb-7 ">
          <Link prefetch={false} href="/" className="hover:text-(--ink-2)">
            Trapiche
          </Link>
          <span className="text-(--ink-5)">/</span>
          <span>Autores</span>
          <span className="text-(--ink-5)">/</span>
          <span className="text-(--ink-2)">{data.name}</span>
        </nav>

        <section className="flex flex-col sm:flex-row gap-6 sm:gap-8 sm:items-start pb-8 border-b border-(--rule)">
          <div className="w-28 h-28 sm:w-36 sm:h-36 shrink-0 rounded-full overflow-hidden bg-(--yellow) border-[1.5px] border-(--ink-2) flex items-center justify-center text-[40px] sm:text-[44px] font-extrabold text-(--ink-2) relative">
            {profile?.photoUrl ? (
              <SoftImage
                src={profile.photoUrl}
                alt={`Foto de ${data.name}`}
                fill
                sizes="144px"
                className="object-cover"
              />
            ) : (
              initialsOf(data.name)
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="tabular-nums text-[12px] text-(--ink-4) ">
              Autor{life ? `, ${life}` : ""}
            </div>
            <h1 className="m-0 mt-2 text-[32px] md:text-[44px] font-extrabold tracking-[-0.025em] leading-[1.02] text-(--ink)">
              {data.name}
            </h1>
            <div className="mt-2 text-[14px] text-(--ink-3)">
              {works.length + data.googleWorks.length}{" "}
              {works.length + data.googleWorks.length === 1 ? "obra" : "obras"}{" "}
              no catálogo
            </div>
            {profile?.bio && (
              <div className="mt-5">
                <Synopsis description={profile.bio} />
              </div>
            )}
          </div>
        </section>

        {works.length > 0 && (
          <section className="mt-10">
            <WorksGrid works={works} />
          </section>
        )}
        <GoogleWorks works={data.googleWorks} />
      </div>
    </div>
  );
}
