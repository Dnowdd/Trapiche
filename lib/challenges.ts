export const CHALLENGE_KINDS = [
  "ANY",
  "TAG",
  "AUTHOR",
  "LANGUAGE",
  "FORMAT",
  "LONG",
  "SHORT",
] as const;
export type ChallengeKindId = (typeof CHALLENGE_KINDS)[number];

export const LONG_PAGES = 400;
export const SHORT_PAGES = 200;
export const MAX_CHALLENGES = 100;

export const LANGUAGES: Record<string, string> = {
  pt: "português",
  en: "inglês",
  es: "espanhol",
  fr: "francês",
};

export const FORMATS: Record<string, string> = {
  PRINT: "livro físico",
  EBOOK: "e-book",
  AUDIO: "audiolivro",
};

export function describeChallenge(
  kind: ChallengeKindId,
  value: string | null,
  tagName?: string | null,
) {
  switch (kind) {
    case "TAG":
      return `com a tag “${tagName ?? "removida"}”`;
    case "AUTHOR":
      return `de ${value}`;
    case "LANGUAGE":
      return `em ${LANGUAGES[value ?? ""] ?? value}`;
    case "FORMAT":
      return `em ${FORMATS[value ?? ""] ?? value}`;
    case "LONG":
      return `com ${LONG_PAGES}+ páginas`;
    case "SHORT":
      return `de até ${SHORT_PAGES} páginas`;
    default:
      return "de qualquer tipo";
  }
}

export const TROPHIES = [
  "books",
  "phones",
  "machado",
  "calendar",
  "boat",
  "mug",
  "hourglass",
  "backpack",
  "stopwatch",
  "parasol",
  "bicycle",
  "globe",
  "ereader",
  "quill",
  "moon",
  "mountain",
  "plane",
  "speech",
  "phonebooth",
  "windmill",
  "eiffel",
  "typewriter",
  "cocoa",
  "cactus",
  "hat",
  "magnifier",
  "eye",
  "notebook",
  "helm",
  "tag",
] as const;
export type TrophyId = (typeof TROPHIES)[number];

export const TIERS = ["bronze", "silver", "gold"] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_LABEL: Record<Tier, string> = {
  bronze: "bronze",
  silver: "prata",
  gold: "ouro",
};

export const PERIODS = {
  week: { label: "1 semana", days: 7, months: 0 },
  month: { label: "1 mês", days: 0, months: 1 },
  quarter: { label: "3 meses", days: 0, months: 3 },
  half: { label: "6 meses", days: 0, months: 6 },
  year: { label: "1 ano", days: 0, months: 12 },
} as const;
export type PeriodId = keyof typeof PERIODS;

export function periodEndISO(startISO: string, period: PeriodId) {
  const { days, months } = PERIODS[period];
  const [y, m, d] = startISO.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  const end = new Date(
    Date.UTC(y, m - 1 + months, Math.min(d, lastDay) + days - 1),
  );
  return end.toISOString().slice(0, 10);
}

export const LEVELS = ["Leve", "Médio", "Puxado"] as const;

interface Goal {
  target: number;
  period: PeriodId;
}

export interface ChallengeTemplate {
  id: string;
  trophy: TrophyId;
  title: string;
  blurb: string;
  kind: ChallengeKindId;
  value: string | null;
  levels: readonly [Goal, Goal, Goal];
}

const goals = (
  a: [number, PeriodId],
  b: [number, PeriodId],
  c: [number, PeriodId],
): ChallengeTemplate["levels"] => [
  { target: a[0], period: a[1] },
  { target: b[0], period: b[1] },
  { target: c[0], period: c[1] },
];

const author = (
  id: string,
  trophy: TrophyId,
  name: string,
  blurb: string,
  value = name,
): ChallengeTemplate => ({
  id,
  trophy,
  title: `Temporada ${name}`,
  blurb,
  kind: "AUTHOR",
  value,
  levels: goals([2, "quarter"], [4, "half"], [6, "year"]),
});

export const TEMPLATE_GROUPS: {
  title: string;
  templates: ChallengeTemplate[];
}[] = [
  {
    title: "Ritmo",
    templates: [
      {
        id: "mes",
        trophy: "hourglass",
        title: "Mês de leitura",
        blurb: "Um mês para terminar o que você quiser.",
        kind: "ANY",
        value: null,
        levels: goals([1, "month"], [2, "month"], [4, "month"]),
      },
      {
        id: "mensal",
        trophy: "calendar",
        title: "Um livro por mês",
        blurb: "Constância vale mais do que pressa.",
        kind: "ANY",
        value: null,
        levels: goals([3, "quarter"], [6, "half"], [12, "year"]),
      },
      {
        id: "semanal",
        trophy: "backpack",
        title: "Um livro por semana",
        blurb: "Para quem sempre tem um livro na mochila.",
        kind: "ANY",
        value: null,
        levels: goals([4, "month"], [13, "quarter"], [52, "year"]),
      },
      {
        id: "cem",
        trophy: "boat",
        title: "Rumo aos cem",
        blurb: "Um ano inteiro de estante cheia.",
        kind: "ANY",
        value: null,
        levels: goals([50, "year"], [75, "year"], [100, "year"]),
      },
      {
        id: "maratona",
        trophy: "stopwatch",
        title: "Semana de maratona",
        blurb: "Sete dias, celular longe, livro na mão.",
        kind: "ANY",
        value: null,
        levels: goals([1, "week"], [2, "week"], [3, "week"]),
      },
      {
        id: "ferias",
        trophy: "parasol",
        title: "Férias de leitura",
        blurb: "Um mês de rede, sombra e página virada.",
        kind: "ANY",
        value: null,
        levels: goals([3, "month"], [5, "month"], [8, "month"]),
      },
      {
        id: "dois",
        trophy: "bicycle",
        title: "Dois por mês",
        blurb: "Um atrás do outro, sem parar de pedalar.",
        kind: "ANY",
        value: null,
        levels: goals([6, "quarter"], [12, "half"], [24, "year"]),
      },
      {
        id: "mundo",
        trophy: "globe",
        title: "Volta ao mundo em 80 livros",
        blurb: "Escolha o roteiro. O prazo é de um ano.",
        kind: "ANY",
        value: null,
        levels: goals([20, "year"], [40, "year"], [80, "year"]),
      },
    ],
  },
  {
    title: "Tamanho e formato",
    templates: [
      {
        id: "calhamacos",
        trophy: "books",
        title: "Encarar os calhamaços",
        blurb: `Só contam livros com ${LONG_PAGES} páginas ou mais.`,
        kind: "LONG",
        value: null,
        levels: goals([1, "quarter"], [3, "half"], [6, "year"]),
      },
      {
        id: "curtos",
        trophy: "mug",
        title: "Leituras de uma tarde",
        blurb: `Livros curtos, de até ${SHORT_PAGES} páginas.`,
        kind: "SHORT",
        value: null,
        levels: goals([2, "month"], [6, "quarter"], [12, "half"]),
      },
      {
        id: "audio",
        trophy: "phones",
        title: "Ouvir audiolivros",
        blurb: "No ônibus, na cozinha, na caminhada.",
        kind: "FORMAT",
        value: "AUDIO",
        levels: goals([1, "month"], [4, "half"], [10, "year"]),
      },
      {
        id: "ebook",
        trophy: "ereader",
        title: "Zerar os e-books",
        blurb: "Aqueles que você baixou e esqueceu.",
        kind: "FORMAT",
        value: "EBOOK",
        levels: goals([2, "quarter"], [5, "half"], [12, "year"]),
      },
      {
        id: "papel",
        trophy: "quill",
        title: "De volta ao papel",
        blurb: "Só livro físico, daqueles que têm cheiro.",
        kind: "FORMAT",
        value: "PRINT",
        levels: goals([2, "quarter"], [6, "half"], [12, "year"]),
      },
      {
        id: "dormir",
        trophy: "moon",
        title: "Um livro antes de dormir",
        blurb: "Curtinhos, para trocar pela tela à noite.",
        kind: "SHORT",
        value: null,
        levels: goals([1, "week"], [3, "month"], [9, "quarter"]),
      },
      {
        id: "montanha",
        trophy: "mountain",
        title: "Subir a montanha",
        blurb: "Um ano só para os livros grandes.",
        kind: "LONG",
        value: null,
        levels: goals([8, "year"], [12, "year"], [20, "year"]),
      },
      {
        id: "leve",
        trophy: "plane",
        title: "Viajar leve",
        blurb: "Livros finos, um ano inteiro.",
        kind: "SHORT",
        value: null,
        levels: goals([15, "year"], [25, "year"], [40, "year"]),
      },
    ],
  },
  {
    title: "Idioma",
    templates: [
      {
        id: "pt",
        trophy: "speech",
        title: "Ler mais em português",
        blurb: "Vale autor daqui e vale tradução.",
        kind: "LANGUAGE",
        value: "pt",
        levels: goals([3, "quarter"], [6, "half"], [12, "year"]),
      },
      {
        id: "en",
        trophy: "phonebooth",
        title: "Ler em inglês",
        blurb: "No original, no seu tempo.",
        kind: "LANGUAGE",
        value: "en",
        levels: goals([1, "quarter"], [3, "half"], [6, "year"]),
      },
      {
        id: "es",
        trophy: "windmill",
        title: "Ler em espanhol",
        blurb: "Boa parte da América Latina no original.",
        kind: "LANGUAGE",
        value: "es",
        levels: goals([1, "quarter"], [3, "half"], [6, "year"]),
      },
      {
        id: "fr",
        trophy: "eiffel",
        title: "Ler em francês",
        blurb: "Para tirar a poeira do que você aprendeu.",
        kind: "LANGUAGE",
        value: "fr",
        levels: goals([1, "quarter"], [2, "half"], [4, "year"]),
      },
    ],
  },
  {
    title: "Autor",
    templates: [
      author(
        "machado",
        "machado",
        "Machado de Assis",
        "Dos contos a Dom Casmurro.",
      ),
      author(
        "clarice",
        "typewriter",
        "Clarice Lispector",
        "Romances, contos e crônicas.",
      ),
      author("jorge", "cocoa", "Jorge Amado", "A Bahia inteira em livro."),
      author(
        "graciliano",
        "cactus",
        "Graciliano Ramos",
        "Frase seca, livro que fica.",
      ),
      author(
        "rosa",
        "hat",
        "Guimarães Rosa",
        "O sertão é do tamanho do mundo.",
        "João Guimarães Rosa",
      ),
      author(
        "agatha",
        "magnifier",
        "Agatha Christie",
        "Descubra o culpado antes do Poirot.",
      ),
      author(
        "conceicao",
        "eye",
        "Conceição Evaristo",
        "De Olhos d’água a Ponciá Vicêncio.",
      ),
      author(
        "carolina",
        "notebook",
        "Carolina Maria de Jesus",
        "Quarto de despejo e os outros diários.",
      ),
    ],
  },
];

export const TEMPLATES = TEMPLATE_GROUPS.flatMap((g) => g.templates);

interface Identity {
  title: string;
  kind: string;
  value: string | null;
}

export function templateOf(c: Identity) {
  return TEMPLATES.find(
    (t) => t.title === c.title && t.kind === c.kind && t.value === c.value,
  );
}

const KIND_TROPHIES: Record<ChallengeKindId, TrophyId> = {
  ANY: "helm",
  TAG: "tag",
  AUTHOR: "quill",
  LANGUAGE: "speech",
  FORMAT: "phones",
  LONG: "books",
  SHORT: "mug",
};
const FORMAT_TROPHIES: Record<string, TrophyId> = {
  PRINT: "quill",
  EBOOK: "ereader",
  AUDIO: "phones",
};

export function trophyOf(c: Identity): TrophyId {
  return (
    templateOf(c)?.trophy ??
    (c.kind === "FORMAT" ? FORMAT_TROPHIES[c.value ?? ""] : undefined) ??
    KIND_TROPHIES[c.kind as ChallengeKindId]
  );
}

const CUSTOM_LEVELS = [1, 5, 12];

export function tierOf(c: Identity & { target: number }): Tier {
  const targets = templateOf(c)?.levels.map((l) => l.target) ?? CUSTOM_LEVELS;
  const level = targets.findLastIndex((target) => c.target >= target);
  return TIERS[Math.max(0, level)];
}

export const countBooks = (n: number) => `${n} ${n === 1 ? "livro" : "livros"}`;

const HOME_SUGGESTIONS = ["mensal", "calhamacos", "machado", "curtos"];

export function suggestTemplates(current: Identity[], count: number) {
  const taken = new Set(current.map((c) => templateOf(c)?.id));
  const first = HOME_SUGGESTIONS.map((id) =>
    TEMPLATES.find((t) => t.id === id)!,
  );
  return [...new Set([...first, ...TEMPLATES])]
    .filter((t) => !taken.has(t.id))
    .slice(0, Math.max(0, count));
}
