import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cacheLife } from "next/cache";
import { getPublisherPage } from "@/lib/queries/people";
import { PLACEHOLDER } from "@/lib/queries/listed";
import { CATALOG_TAG, tagWith } from "@/lib/cache-tags";
import { withinReach, type PageReach } from "@/lib/reach";
import { CATALOG_LIFE, RETRY_LIFE } from "@/lib/cache-life";
import { decodeParam, publisherHref } from "@/lib/links";
import WorksGrid, { GoogleWorks } from "./works-grid";

async function loadPublisher(name: string, reach: PageReach) {
  "use cache";
  tagWith([CATALOG_TAG]);
  const page =
    name === PLACEHOLDER
      ? null
      : await withinReach(reach, () => getPublisherPage(name));
  cacheLife(page && !page.partial ? CATALOG_LIFE : RETRY_LIFE);
  return page;
}

type Params = Promise<{ name: string }>;

export async function publisherMetadata(params: Params): Promise<Metadata> {
  const name = decodeParam((await params).name);
  const title = `${name}: livros da editora`;
  const description = `Catálogo de livros publicados por ${name}, com notas, resenhas e citações de leitores no Trapiche.`;
  return {
    title,
    description,
    alternates: { canonical: publisherHref(name) },
    openGraph: { title, description, url: publisherHref(name) },
  };
}

export default async function PublisherView({
  params,
  reach,
}: {
  params: Params;
  reach: PageReach;
}) {
  const name = decodeParam((await params).name);
  const data = await loadPublisher(name, reach);
  if (!data) notFound();

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <div className="pt-7 md:pt-10 px-4 sm:px-8 lg:px-18.75 pb-12 md:pb-15">
        <nav className="hidden md:flex items-center gap-2 tabular-nums text-[12px] text-(--ink-4) mb-7 ">
          <Link prefetch={false} href="/" className="hover:text-(--ink-2)">
            Trapiche
          </Link>
          <span className="text-(--ink-5)">/</span>
          <span>Editoras</span>
          <span className="text-(--ink-5)">/</span>
          <span className="text-(--ink-2)">{data.name}</span>
        </nav>

        <section className="pb-8 border-b border-(--rule)">
          <h1 className="m-0 mt-2 text-[32px] md:text-[44px] font-extrabold tracking-[-0.025em] leading-[1.02] text-(--ink)">
            {data.name}
          </h1>
          <div className="mt-2 text-[14px] text-(--ink-3)">
            {data.works.length + data.googleWorks.length}{" "}
            {data.works.length + data.googleWorks.length === 1
              ? "obra"
              : "obras"}{" "}
            no catálogo
          </div>
        </section>

        {data.works.length > 0 && (
          <section className="mt-10">
            <WorksGrid works={data.works} showAuthor />
          </section>
        )}
        <GoogleWorks works={data.googleWorks} showAuthor />
      </div>
    </div>
  );
}
