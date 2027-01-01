import type { Theme } from "./themes";
import type { CatalogBook } from "./types/book";

const SHORT_PAGES = 150;
const LONG_FORMS: Theme[] = ["infantil", "hq", "teatro", "poesia"];

const about =
  (...themes: Theme[]) =>
  (book: CatalogBook) =>
    book.themes.some((t) => themes.includes(t));

const isShort = (book: CatalogBook) =>
  book.pages > 0 && book.pages <= SHORT_PAGES && !about(...LONG_FORMS)(book);

const PAGES = {
  classicos: {
    name: "Clássicos",
    title: "Clássicos da literatura brasileira",
    intro:
      "Machado, Clarice, Graciliano, Guimarães Rosa, Jorge Amado. Os livros da escola que pedem outra leitura, e os que a escola não pediu.",
    has: about("classico"),
  },
  "literatura-contemporanea": {
    name: "Autores de hoje",
    title: "Literatura brasileira contemporânea",
    intro:
      "O que se escreve no Brasil de hoje: Itamar Vieira Junior, Carla Madeira, Jeferson Tenório, Conceição Evaristo e muita gente para descobrir.",
    has: about("contemporaneo"),
  },
  "suspense-e-terror": {
    name: "Suspense e terror",
    title: "Livros brasileiros de suspense e terror",
    intro:
      "Vampiros que chegam de caravela, um jantar que dá muito errado e famílias com segredo. Para ler de luz acesa.",
    has: about("suspense", "terror"),
  },
  "romances-policiais": {
    name: "Policial",
    title: "Romances policiais brasileiros",
    intro:
      "Um delegado em Copacabana, um matador de aluguel e os mistérios juvenis que formaram muito leitor.",
    has: about("policial"),
  },
  "fantasia-e-ficcao-cientifica": {
    name: "Fantasia e ficção científica",
    title: "Fantasia e ficção científica brasileiras",
    intro:
      "Anjos em guerra, dragões, vampiros e alguns futuros possíveis para o Brasil.",
    has: about("fantasia", "ficcao-cientifica"),
  },
  "historias-de-amor": {
    name: "Histórias de amor",
    title: "Romances de amor brasileiros",
    intro:
      "Da comédia romântica ao amor que virou clássico. Nem todos terminam bem.",
    has: about("romance"),
  },
  "literatura-jovem": {
    name: "Literatura jovem",
    title: "Livros jovens brasileiros",
    intro:
      "Primeiro amor, escola, amizade e um pouco de magia, em histórias que se passam por aqui.",
    has: about("jovem"),
  },
  poesia: {
    name: "Poesia",
    title: "Livros de poesia brasileira",
    intro:
      "Drummond, Cecília, Leminski, Hilda Hilst, Adélia Prado, Ryane Leão. Para abrir em qualquer página.",
    has: about("poesia"),
  },
  "contos-e-cronicas": {
    name: "Contos e crônicas",
    title: "Livros de contos e crônicas brasileiros",
    intro:
      "Histórias que cabem numa viagem de ônibus ou num café, de Machado de Assis a Geovani Martins.",
    has: about("contos", "cronicas"),
  },
  "livros-curtos": {
    name: "Livros curtos",
    title: "Livros brasileiros curtos",
    intro: `Todos com até ${SHORT_PAGES} páginas na edição do nosso catálogo. Dá para começar e terminar no fim de semana.`,
    has: isShort,
  },
  sertao: {
    name: "Sertão",
    title: "Livros sobre o sertão",
    intro:
      "A seca, a travessia, a fé e os causos, de Graciliano Ramos e Rachel de Queiroz a Itamar Vieira Junior.",
    has: about("sertao"),
  },
  "negritude-e-racismo": {
    name: "Negritude e racismo",
    title: "Livros sobre negritude e racismo no Brasil",
    intro:
      "Romances, poemas, quadrinhos e ensaios sobre ser negro no Brasil, da escravidão até hoje.",
    has: about("raca"),
  },
  "povos-indigenas": {
    name: "Povos indígenas",
    title: "Livros sobre os povos indígenas do Brasil",
    intro:
      "O pensamento de Ailton Krenak e Davi Kopenawa, e romances, reportagens e estudos que passam pela floresta.",
    has: about("indigena"),
  },
  "livros-lgbt": {
    name: "LGBT+",
    title: "Livros brasileiros LGBT+",
    intro:
      "De Bom-Crioulo, publicado em 1895, aos romances de Vitor Martins, Clara Alves e Pedro Rhuas.",
    has: about("lgbt"),
  },
  familia: {
    name: "Família",
    title: "Livros brasileiros sobre família",
    intro: "Mães, pais, irmãos e o que ninguém diz na mesa do almoço.",
    has: about("familia"),
  },
  "entender-o-brasil": {
    name: "Para entender o Brasil",
    title: "Livros para entender o Brasil",
    intro:
      "Ensaios, reportagens e romances sobre desigualdade, trabalho, racismo e poder.",
    has: about("ensaio", "sociedade"),
  },
  "historia-do-brasil": {
    name: "História do Brasil",
    title: "Livros de história do Brasil",
    intro:
      "Da corte portuguesa que chegou em 1808 às reportagens sobre o país de agora.",
    has: about("historia", "reportagem"),
  },
  ditadura: {
    name: "Ditadura",
    title: "Livros sobre a ditadura no Brasil",
    intro:
      "Memórias, romances e reportagens de quem viveu e de quem investigou.",
    has: about("ditadura"),
  },
  "ficcao-historica": {
    name: "Ficção histórica",
    title: "Livros brasileiros de ficção histórica",
    intro:
      "Quilombos, a corte no Rio, as guerras do Sul. Histórias inventadas dentro da história de verdade.",
    has: about("historico"),
  },
  "biografias-e-memorias": {
    name: "Biografias e memórias",
    title: "Biografias e memórias brasileiras",
    intro:
      "Vidas contadas por quem viveu e por quem pesquisou: Carolina Maria de Jesus, Rita Lee, Tim Maia, Olga Benario, Marighella.",
    has: about("biografia", "memorias"),
  },
  humor: {
    name: "Humor",
    title: "Livros brasileiros para dar risada",
    intro:
      "Do defunto que conta a própria vida ao analista de Bagé, passando pelo Auto da Compadecida.",
    has: about("humor"),
  },
  teatro: {
    name: "Teatro",
    title: "Peças de teatro brasileiras",
    intro:
      "Nelson Rodrigues, Ariano Suassuna, Dias Gomes e Gianfrancesco Guarnieri, que também funcionam lidos no sofá.",
    has: about("teatro"),
  },
  quadrinhos: {
    name: "Quadrinhos",
    title: "Quadrinhos brasileiros",
    intro:
      "De Ziraldo a Marcelo D'Salete, com Fábio Moon, Marcello Quintanilha e a Turma da Mônica de outro jeito.",
    has: about("hq"),
  },
  "livros-infantis": {
    name: "Para crianças",
    title: "Livros infantis brasileiros",
    intro:
      "Para ler junto antes de dormir ou deixar na mão da criança: Ruth Rocha, Ziraldo, Ana Maria Machado, Lygia Bojunga.",
    has: about("infantil"),
  },
} satisfies Record<
  string,
  {
    name: string;
    title: string;
    intro: string;
    has: (book: CatalogBook) => boolean;
  }
>;

export type ThemeSlug = keyof typeof PAGES;

export const THEME_SLUGS = Object.keys(PAGES) as ThemeSlug[];

export const THEME_PAGES = THEME_SLUGS.map((slug) => ({
  slug,
  ...PAGES[slug],
}));

export type ThemePage = (typeof THEME_PAGES)[number];

export const findThemePage = (slug: string) =>
  THEME_PAGES.find((page) => page.slug === slug);

export const themeHref = (slug: ThemeSlug) => `/temas/${slug}`;

export const THEME_INK = "#2b2710";
const PAPERS = ["#f5dd5c", "#f0a58c", "#a9c98b", "#9cc9cf", "#e9b765"];

export const themePaper = (slug: ThemeSlug) =>
  PAPERS[THEME_SLUGS.indexOf(slug) % PAPERS.length];

export function neighborThemes(slug: ThemeSlug, count: number) {
  const from = THEME_SLUGS.indexOf(slug);
  return Array.from(
    { length: count },
    (_, i) => THEME_PAGES[(from + 1 + i) % THEME_PAGES.length],
  );
}
