import SeeAll from "@/components/shared/see-all";
import { ThemeLine } from "@/components/themes/theme-booklet";
import { findThemePage, type ThemeSlug } from "@/lib/theme-pages";

const SHOWN: ThemeSlug[] = [
  "suspense-e-terror",
  "historias-de-amor",
  "contos-e-cronicas",
  "livros-curtos",
  "literatura-contemporanea",
  "sertao",
];

export default function ThemesStrip() {
  return (
    <section data-screen-label="Por tema">
      <div className="flex items-baseline justify-between gap-4 px-4 pb-5 sm:px-8 lg:px-20">
        <h2 className="m-0 text-[24px] font-bold text-(--ink-2) tracking-[-0.01em]">
          Escolha pelo tema
        </h2>
        <SeeAll href="/temas">Ver todos</SeeAll>
      </div>
      <ThemeLine themes={SHOWN.map((slug) => findThemePage(slug)!)} />
    </section>
  );
}
