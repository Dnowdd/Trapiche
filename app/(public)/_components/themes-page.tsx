import type { Metadata } from "next";
import Link from "next/link";
import { HangingBooklet } from "@/components/themes/theme-booklet";
import { breadcrumbJsonLd, JsonLd, SITE_NAME } from "@/lib/seo";
import { THEME_PAGES } from "@/lib/theme-pages";

const title = "Livros brasileiros por tema";
const description =
  "Poesia, suspense, clássicos, quadrinhos, sertão, livros curtos e mais: escolha um tema e encontre o próximo livro brasileiro para ler.";

export const themesMetadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/temas" },
  openGraph: { title, description, url: "/temas" },
};

export default function ThemesView() {
  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <JsonLd
        data={breadcrumbJsonLd([
          { name: SITE_NAME, path: "/" },
          { name: "Temas", path: "/temas" },
        ])}
      />
      <div className="px-4 pt-7 sm:px-8 md:pt-10 lg:px-18.75">
        <nav className="hidden md:flex items-center gap-2 text-[12px] text-(--ink-4) mb-7">
          <Link prefetch={false} href="/" className="hover:text-(--ink-2)">
            Trapiche
          </Link>
          <span className="text-(--ink-5)">/</span>
          <span className="text-(--ink-2)">Temas</span>
        </nav>
        <h1 className="m-0 max-w-[16ch] text-[40px] sm:text-[56px] font-extrabold leading-[1.02] tracking-[-0.03em] text-(--ink) text-balance">
          {title}
        </h1>
        <p className="m-0 mt-4 max-w-[52ch] text-[16px] sm:text-[18px] leading-[1.55] text-(--ink-3) text-pretty">
          Pendurados no varal, como os folhetos de cordel na feira. Escolha um
          para ver os livros.
        </p>
      </div>
      <ul className="m-0 mt-9 md:mt-12 grid list-none grid-cols-2 gap-y-7 px-0 pb-12 sm:grid-cols-3 md:grid-cols-4 md:gap-y-10 md:pb-16 lg:grid-cols-6">
        {THEME_PAGES.map((theme) => (
          <HangingBooklet key={theme.slug} theme={theme} />
        ))}
      </ul>
    </div>
  );
}
