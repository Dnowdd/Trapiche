import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookTile } from "@/components/shared/book-row";
import SeeAll from "@/components/shared/see-all";
import { ShelfGrid } from "@/components/shared/shelf";
import {
  Booklet,
  LongRope,
  ThemeLine,
} from "@/components/themes/theme-booklet";
import { loginHref } from "@/lib/links";
import { getThemeBooks } from "@/lib/queries/themes";
import { breadcrumbJsonLd, itemListJsonLd, JsonLd, SITE_NAME } from "@/lib/seo";
import {
  findThemePage,
  neighborThemes,
  THEME_SLUGS,
  themeHref,
} from "@/lib/theme-pages";

const OTHER_THEMES = 6;

export const themeParams = () => THEME_SLUGS.map((slug) => ({ slug }));

export async function themeMetadata(slug: string): Promise<Metadata> {
  const theme = findThemePage(slug);
  if (!theme) return {};
  const books = await getThemeBooks(theme.slug);
  const title = `${theme.title}: ${books.length} indicações`;
  const some = books.slice(0, 3).map(({ book }) => book.title);
  const description = `${theme.intro} Comece por ${some.slice(0, -1).join(", ")} ou ${some.at(-1)}.`;
  return {
    title,
    description,
    alternates: { canonical: themeHref(theme.slug) },
    openGraph: { title, description, url: themeHref(theme.slug) },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ThemeView({
  slug,
  loggedIn,
}: {
  slug: string;
  loggedIn: boolean;
}) {
  const theme = findThemePage(slug);
  if (!theme) notFound();
  const books = await getThemeBooks(theme.slug);
  const showPages = theme.slug === "livros-curtos";

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <JsonLd
        data={[
          itemListJsonLd({
            name: theme.title,
            description: theme.intro,
            path: themeHref(theme.slug),
            books: books.map(({ book }) => book),
          }),
          breadcrumbJsonLd([
            { name: SITE_NAME, path: "/" },
            { name: "Temas", path: "/temas" },
            { name: theme.name, path: themeHref(theme.slug) },
          ]),
        ]}
      />
      <header className="relative grid items-end gap-x-14 gap-y-7 px-4 pb-10 sm:px-8 md:grid-cols-[minmax(0,1fr)_auto] md:pb-12 lg:px-18.75">
        <div className="relative w-36 pt-5 sm:w-44 md:order-last md:w-52 md:mr-6">
          <LongRope />
          <Booklet theme={theme} />
        </div>
        <div className="min-w-0">
          <nav className="flex items-center gap-2 text-[12px] text-(--ink-4) mb-4">
            <Link prefetch={false} href="/" className="hover:text-(--ink-2)">
              Trapiche
            </Link>
            <span className="text-(--ink-5)">/</span>
            <Link
              prefetch={false}
              href="/temas"
              className="hover:text-(--ink-2)"
            >
              Temas
            </Link>
            <span className="text-(--ink-5)">/</span>
            <span className="text-(--ink-2)">{theme.name}</span>
          </nav>
          <h1 className="m-0 max-w-[18ch] text-[36px] sm:text-[52px] font-extrabold leading-[1.02] tracking-[-0.03em] text-(--ink) text-balance">
            {theme.title}
          </h1>
          <p className="m-0 mt-4 max-w-[56ch] text-[16px] sm:text-[18px] leading-[1.55] text-(--ink-3) text-pretty">
            {theme.intro}
          </p>
          <p className="m-0 mt-4 text-[14px] tabular-nums text-(--ink-4)">
            {books.length} livros
          </p>
        </div>
      </header>

      <div className="px-4 sm:px-8 lg:px-18.75">
        <ShelfGrid>
          {books.map(({ book, saved }) => (
            <BookTile
              key={book.id}
              book={book}
              morph={book.id}
              note={
                showPages
                  ? `${book.author}, ${book.pages} páginas`
                  : book.author
              }
              rel={saved ? undefined : "nofollow"}
              className="w-auto sm:w-auto"
            />
          ))}
        </ShelfGrid>

        {!loggedIn && (
          <section className="mt-14 flex flex-col items-start justify-between gap-5 rounded-[22px] bg-(--yellow-soft) px-5 py-6 sm:flex-row sm:items-center sm:px-8">
            <div>
              <h2 className="m-0 text-[20px] font-bold leading-tight text-(--ink)">
                Já leu algum destes?
              </h2>
              <p className="m-0 mt-1.5 max-w-[52ch] text-[16px] leading-normal text-(--ink-3)">
                Marque os que leu e os que quer ler na sua estante. O Trapiche é
                gratuito.
              </p>
            </div>
            <Link
              prefetch={false}
              href={loginHref(themeHref(theme.slug), "register")}
              className="cta inline-flex h-12 shrink-0 items-center rounded-full px-6 text-[16px] font-semibold"
            >
              Criar minha conta
            </Link>
          </section>
        )}
      </div>

      <section aria-labelledby="outros-temas" className="mt-14 pb-12 md:pb-16">
        <div className="flex items-baseline justify-between gap-4 px-4 pb-5 sm:px-8 lg:px-18.75">
          <h2
            id="outros-temas"
            className="m-0 text-[24px] font-bold tracking-[-0.01em] text-(--ink-2)"
          >
            Outros temas
          </h2>
          <SeeAll href="/temas">Ver todos</SeeAll>
        </div>
        <ThemeLine themes={neighborThemes(theme.slug, OTHER_THEMES)} />
      </section>
    </div>
  );
}
