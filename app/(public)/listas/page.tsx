import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ListCard from "@/components/lists/list-card";
import Pager from "@/components/shared/pager";
import { EmptyShelf } from "@/components/shared/shelf";
import { loginHref } from "@/lib/links";
import { parsePageNumber } from "@/lib/page-number";
import { getPublicLists } from "@/lib/queries/lists";
import { breadcrumbJsonLd, JsonLd, SITE_NAME } from "@/lib/seo";
import { getViewerId } from "@/lib/session";

interface Props {
  searchParams: Promise<{ pagina?: string }>;
}

const MY_LISTS = "/profile?tab=listas";
const title = "Listas de livros dos leitores";
const description =
  "Livros juntados por tema, clima ou ocasião por quem lê no Trapiche. Siga uma lista ou monte a sua.";

async function load({ searchParams }: Props) {
  const page = parsePageNumber((await searchParams).pagina) ?? 1;
  const viewerId = await getViewerId();
  return { page, viewerId, lists: await getPublicLists(viewerId, page) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { page, lists } = await load(props);
  const path = `/listas${page > 1 ? `?pagina=${page}` : ""}`;
  return {
    title: `${title}${page > 1 ? ` · página ${page}` : ""}`,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path },
    ...(lists.total === 0 && { robots: { index: false, follow: true } }),
  };
}

export default async function ListsPage(props: Props) {
  const { page, viewerId, lists } = await load(props);
  if (page > lists.pages) notFound();

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <JsonLd
        data={breadcrumbJsonLd([
          { name: SITE_NAME, path: "/" },
          { name: "Listas", path: "/listas" },
        ])}
      />
      <div className="px-4 pt-7 pb-12 sm:px-8 md:pt-10 md:pb-16 lg:px-18.75">
        <nav className="hidden md:flex items-center gap-2 text-[12px] text-(--ink-4) mb-7">
          <Link prefetch={false} href="/" className="hover:text-(--ink-2)">
            Trapiche
          </Link>
          <span className="text-(--ink-5)">/</span>
          <span className="text-(--ink-2)">Listas</span>
        </nav>
        <header className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div>
            <h1 className="m-0 max-w-[16ch] text-[40px] sm:text-[56px] font-extrabold leading-[1.02] tracking-[-0.03em] text-(--ink) text-balance">
              {title}
            </h1>
            <p className="m-0 mt-4 max-w-[52ch] text-[16px] sm:text-[18px] leading-[1.55] text-(--ink-3) text-pretty">
              {description}
            </p>
          </div>
          {lists.total > 0 && <CreateList loggedIn={viewerId != null} />}
        </header>

        {lists.total === 0 ? (
          <div className="mt-8">
            <EmptyShelf title="Ainda não tem lista pública por aqui">
              Junte livros para uma viagem, para uma tarde de chuva ou para dar
              de presente, e deixe a lista pública para aparecer nesta página.
              <span className="mt-5 flex justify-center">
                <CreateList loggedIn={viewerId != null} />
              </span>
            </EmptyShelf>
          </div>
        ) : (
          <div className="mt-9 grid gap-4.5 sm:grid-cols-2 md:mt-12 lg:grid-cols-4">
            {lists.items.map((list) => (
              <ListCard key={list.id} list={list} />
            ))}
          </div>
        )}
        <Pager page={page} pages={lists.pages} path="/listas" />
      </div>
    </div>
  );
}

function CreateList({ loggedIn }: { loggedIn: boolean }) {
  return (
    <Link
      prefetch={false}
      href={loggedIn ? MY_LISTS : loginHref(MY_LISTS, "register")}
      className="cta inline-flex h-12 shrink-0 items-center rounded-full px-6 text-[16px] font-semibold"
    >
      Montar minha lista
    </Link>
  );
}
