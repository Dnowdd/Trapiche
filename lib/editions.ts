import type { GoogleBooksVolume } from "./types/book";

const STOPWORDS = new Set([
  "a",
  "o",
  "as",
  "os",
  "e",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "um",
  "uma",
  "para",
  "por",
  "com",
  "the",
  "of",
  "and",
  "edicao",
  "edition",
  "ed",
  "portuguese",
]);

const NOTABLE_PUBLISHERS = [
  "boitempo",
  "edipro",
  "companhia das letras",
  "penguin",
  "record",
  "rocco",
  "intrinseca",
  "sextante",
  "arqueiro",
  "zahar",
  "todavia",
  "autentica",
  "aleph",
  "darkside",
  "expressao popular",
  "globo",
  "objetiva",
  "alfaguara",
  "suma",
  "seguinte",
  "planeta",
  "l&pm",
  "antofagica",
  "ubu",
  "editora 34",
  "nova fronteira",
  "jose olympio",
  "civilizacao brasileira",
  "paz e terra",
  "martins fontes",
  "martin claret",
  "vozes",
  "unesp",
  "harpercollins",
  "galera",
  "verus",
  "bertrand",
  "principis",
  "nova cultural",
  "biblioteca azul",
  "carambaia",
  "infinito particular",
  "dublinense",
  "relicario",
  "fosforo",
  "elefante",
  "n-1",
  "cosac",
];

const SELF_PUBLISHERS = [
  "clube de autores",
  "independently published",
  "createspace",
  "kdp",
  "edicao do autor",
  "edicao independente",
  "agbook",
  "perse",
];

export function cleanAuthor(name: string) {
  const cleaned = name
    .replace(/\\?u00([0-9a-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    )
    .replace(/\([^)]*\)/g, "")
    .replace(/,?\s*\d{3,4}\??\s*-\s*(\d{3,4})?\.?\s*$/, "")
    .replace(/,\s*$/, "")
    .trim();
  const parts = cleaned.split(",").map((p) => p.trim());
  const suffix = /^(jr|sr|filho|neto|junior|júnior)\.?$/i;
  return parts.length === 2 && parts[0] && parts[1] && !suffix.test(parts[1])
    ? `${parts[1]} ${parts[0]}`
    : cleaned;
}

export function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^\p{L}\p{N}&]+/gu, " ")
    .trim();
}

const PROMO =
  /^(?:(?:livro|romance|obra|selo|pr[êe]mio) )?(?:altamente recomend|FNLIJ\b|(?:vencedora?|finalista) d[eo] pr[êe]mio|best-?seller (?:d[aeo]|n[ao]|internacional))/iu;

// Some stores type a capital "I" as the bar, so the separators must stay case-sensitive.
const SEPARATOR = /(\s+(?:[|•–—-]|I)\s+)/;

export function withoutPromo(title: string) {
  const [first, ...rest] = title
    .replace(/\s*\(([^()]*)\)/g, (all, inside: string) =>
      PROMO.test(inside.trim()) ? "" : all,
    )
    .split(SEPARATOR);
  let kept = first;
  for (let i = 0; i < rest.length; i += 2)
    if (!PROMO.test(rest[i + 1])) kept += rest[i] + rest[i + 1];
  return kept.trim() || title;
}

const SMALL_WORDS = new Set(
  "a as o os e de da das do dos em no na nos nas um uma para por com ao à".split(
    " ",
  ),
);

export function withoutShouting(text: string) {
  if (/\p{Ll}/u.test(text) || !/\p{Lu}{4}/u.test(text)) return text;
  return text
    .toLowerCase()
    .split(" ")
    .map((w, i) =>
      i && SMALL_WORDS.has(w)
        ? w
        : w.replace(/\p{L}/u, (letter) => letter.toUpperCase()),
    )
    .join(" ");
}

const PRICE = /\s*-?\s*[([]\s*(?:euros?|r\$|us\$|€)\s*[\d.,]+\s*[)\]]/gi;
const STORE_EDITION =
  /\s+(?:reprint |new |first )?edition by .+[([](?:paperback|hardcover)[)\]]\s*$/i;
const FILE_TYPE =
  /\s*[([](?:e-?pub|mobi|pdf|kindle(?: edition)?|e-?book|paperback|hardcover|capa dura|capa comum|brochura)[)\]]/gi;
const BINDING = /\s+[-–]\s+formato convencional$/i;
const ARTICLE_LAST = /^([^,]+), (os?|as?|uma?|the)$/i;

export function tidyTitle(title: string) {
  const tidy = title
    .replace(STORE_EDITION, "")
    .replace(PRICE, "")
    .replace(FILE_TYPE, "")
    .replace(BINDING, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(ARTICLE_LAST, "$2 $1");
  return withoutShouting(tidy) || title;
}

const VOLUME = /\b(?:vol|volume|v) ?0*(\d+)\b|\b(?:vol|volume) ([ivx]+)\b/;
const VOLUME_ONLY =
  /^(?:(vol|volume|v|tomo|parte|part)|n[ºo]?)? ?(?:0*(\d{1,3})|([ivx]+))(?: (?:(?:de|of) )?\d{1,3})?$/;
const VOLUME_WORDS = ["vol", "volume", "v"];

interface ParsedTitle {
  base: string[];
  volume: { word: string; number: string } | null;
  tokens: ReadonlySet<string>;
}

function volumeInParens(title: string): ParsedTitle["volume"] {
  for (const [, inner] of title.matchAll(/\(([^)]*)\)/g)) {
    const m = VOLUME_ONLY.exec(normalize(inner));
    if (!m) continue;
    const word = !m[1] || VOLUME_WORDS.includes(m[1]) ? "vol" : m[1];
    return { word, number: m[2] ?? m[3] };
  }
  return null;
}

function parseTitle(title: string): ParsedTitle {
  const text = normalize(title);
  const m = VOLUME.exec(text);
  const volume = m
    ? { word: "vol", number: m[1] ?? m[2] }
    : volumeInParens(title);
  const words = (m ? text.replace(m[0], " ") : text)
    .split(" ")
    .filter(Boolean)
    .map((t) => (t === "jr" ? "junior" : t));
  const strong = words.filter((t) => !STOPWORDS.has(t) && !/^\d+a?ed$/.test(t));
  const base = strong.length ? strong : words;
  return {
    base,
    volume,
    tokens: new Set(volume ? [...base, volume.word, volume.number] : base),
  };
}

const parsedTitles = new Map<string, ParsedTitle>();

function parsed(title: string) {
  let hit = parsedTitles.get(title);
  if (!hit) {
    if (parsedTitles.size >= 5000) parsedTitles.clear();
    hit = parseTitle(title);
    parsedTitles.set(title, hit);
  }
  return hit;
}

export function titleTokens(title: string) {
  return parsed(title).tokens;
}

export function sameTitle(a: string, b: string) {
  const ta = titleTokens(a);
  const tb = titleTokens(b);
  if (!ta.size || !tb.size) return false;
  const [small, big] = ta.size <= tb.size ? [ta, tb] : [tb, ta];
  return [...small].every((t) => big.has(t));
}

export function authorSurname(author?: string) {
  if (!author) return "";
  const surname = normalize(cleanAuthor(author)).split(" ").at(-1) ?? "";
  return surname === "jr" ? "junior" : surname;
}

const joinKey = (tokens: Iterable<string>, surname: string) =>
  `${[...new Set(tokens)].sort().join(" ")}|${surname}`;

export function workKey(title: string, author?: string) {
  return joinKey(titleTokens(title), authorSurname(author));
}

const SUBTITLE_MARK = /:\s|\s[-–—]\s/;

export function splitSubtitle(title: string) {
  const at = SUBTITLE_MARK.exec(title);
  if (!at) return null;
  const main = title.slice(0, at.index).trim();
  const subtitle = title.slice(at.index + at[0].length).trim();
  if (!main || !subtitle || parsed(title).volume) return null;
  return { main, subtitle };
}

const sameWords = (a: string, b: string) =>
  joinKey(titleTokens(a), "") === joinKey(titleTokens(b), "");

// "Duna: a casa Atreides" is another book, so a subtitle only counts when some record names it as one.
export function isKnownSubtitle(
  subtitle: string,
  recorded: (string | null | undefined)[],
) {
  const named = recorded.filter((s): s is string => Boolean(s));
  return named.length > 0 && named.every((s) => sameWords(s, subtitle));
}

const withJr = (tokens: string[]) =>
  tokens.includes("junior")
    ? [tokens, tokens.map((t) => (t === "junior" ? "jr" : t))]
    : [tokens];

export function legacyWorkKeys(title: string, author?: string) {
  const { base, volume } = parsed(title);
  const volumes = !volume
    ? [[]]
    : volume.word !== "vol"
      ? [[volume.word, volume.number]]
      : VOLUME_WORDS.flatMap((word) =>
          [volume.number, `0${volume.number}`].flatMap((n) => [
            [word, n],
            [`${word}${n}`],
          ]),
        );
  const surnames = withJr([authorSurname(author)]).flat();
  const keys = (extras: string[][]) =>
    withJr(base).flatMap((tokens) =>
      extras.flatMap((extra) =>
        surnames.map((s) => joinKey([...tokens, ...extra], s)),
      ),
    );
  const current = workKey(title, author);
  return {
    same: keys(volumes).filter((k) => k !== current),
    withoutVolume: volume ? keys([[]]) : [],
  };
}

function volumeKey(v: GoogleBooksVolume) {
  return workKey(v.volumeInfo.title, v.volumeInfo.authors?.[0]);
}

function publisherMatches(publisher: string | undefined, list: string[]) {
  if (!publisher) return false;
  const p = normalize(publisher);
  return list.some((name) => p.includes(name));
}

const BRAZILIAN_ISBN = /^978(?:85|65)/;

export function editionScore(v: GoogleBooksVolume) {
  const info = v.volumeInfo;
  let score = 0;
  score += info.imageLinks ? 4 : -6;
  if (info.imageLinks?.smallThumbnail && !info.imageLinks.thumbnail) score -= 3;
  if (!info.publisher) score -= 2;
  else if (publisherMatches(info.publisher, SELF_PUBLISHERS)) score -= 6;
  else if (publisherMatches(info.publisher, NOTABLE_PUBLISHERS)) score += 5;
  if (info.pageCount) score += 1;
  if (info.description) score += 1;
  if (info.language?.startsWith("pt")) score += 1;
  if (info.industryIdentifiers?.some((x) => BRAZILIAN_ISBN.test(x.identifier)))
    score += 3;
  if (info.ratingsCount)
    score += Math.min(3, Math.log10(info.ratingsCount + 1));
  if (info.workEditions) score += Math.min(6, Math.log2(info.workEditions + 1));
  return score;
}

export function queryMatch(v: GoogleBooksVolume, query: string) {
  const q = normalize(query);
  if (!q) return 0;
  const byAuthor = v.volumeInfo.authors?.some((a) =>
    normalize(cleanAuthor(a)).includes(q),
  );
  const title = normalize(v.volumeInfo.title);
  if (title === q) return byAuthor ? 6 : q.includes(" ") ? 4 : 6;
  if (title.startsWith(q)) return 4;
  const tokens = [...titleTokens(query)];
  const own = titleTokens(v.volumeInfo.title);
  if (tokens.length && tokens.every((t) => own.has(t))) return 2;
  if (byAuthor) return 5;
  const names = normalize(v.volumeInfo.authors?.join(" ") ?? "").split(" ");
  if (
    own.size &&
    [...own].every((t) => tokens.includes(t)) &&
    tokens.every((t) => own.has(t) || names.includes(t))
  )
    return 5;
  const author = normalize(v.volumeInfo.authors?.join(" ") ?? "");
  if (author && q.split(" ").some((t) => t.length > 2 && author.includes(t)))
    return 1;
  return 0;
}

export function sortEditions(volumes: GoogleBooksVolume[]) {
  return [...volumes].sort((a, b) => editionScore(b) - editionScore(a));
}

interface Titled {
  title: string;
  subtitle?: string | null;
}

function namesSubtitleOf(long: Titled, short: Titled) {
  const split = splitSubtitle(long.title);
  return (
    split != null &&
    sameWords(split.main, short.title) &&
    isKnownSubtitle(split.subtitle, [short.subtitle])
  );
}

export function sameBookTitle(a: Titled, b: Titled) {
  return (
    sameWords(a.title, b.title) ||
    namesSubtitleOf(a, b) ||
    namesSubtitleOf(b, a)
  );
}

export function sameWork(v: GoogleBooksVolume, book: Titled, author?: string) {
  const info = v.volumeInfo;
  return (
    authorSurname(info.authors?.[0]) === authorSurname(author) &&
    sameBookTitle(info, book)
  );
}

export interface Work {
  main: GoogleBooksVolume;
  editions: GoogleBooksVolume[];
}

function keysBySubtitle(volumes: GoogleBooksVolume[]) {
  const recorded = new Map<string, (string | undefined)[]>();
  for (const v of volumes) {
    const key = volumeKey(v);
    recorded.set(key, [...(recorded.get(key) ?? []), v.volumeInfo.subtitle]);
  }
  return (v: GoogleBooksVolume) => {
    const own = volumeKey(v);
    const split = splitSubtitle(v.volumeInfo.title);
    if (!split) return own;
    const main = workKey(split.main, v.volumeInfo.authors?.[0]);
    return isKnownSubtitle(split.subtitle, recorded.get(main) ?? [])
      ? main
      : own;
  };
}

export function groupWorks(volumes: GoogleBooksVolume[], query: string) {
  const keyOf = keysBySubtitle(volumes);
  const groups = new Map<
    string,
    { vols: GoogleBooksVolume[]; first: number }
  >();
  const seen = new Set<string>();
  volumes.forEach((v, i) => {
    if (seen.has(v.id)) return;
    seen.add(v.id);
    const key = keyOf(v);
    const g = groups.get(key);
    if (g) g.vols.push(v);
    else groups.set(key, { vols: [v], first: i });
  });

  const ranked = [...groups.values()]
    .map(({ vols, first }) => {
      const sorted = sortEditions(vols);
      const published = sorted.filter((e) => e.volumeInfo.publisher);
      const editions = published.length ? published : sorted.slice(0, 1);
      const main = editions[0];
      const match = Math.max(...editions.map((e) => queryMatch(e, query)));
      const score =
        editionScore(main) +
        Math.log2(editions.length) * 2 +
        match * 1.5 -
        Math.min(first, 40) * 0.1;
      return { main, editions, match, score };
    })
    .sort((a, b) => b.score - a.score);
  const best = Math.max(0, ...ranked.map((w) => w.match));
  const matching = ranked.filter((w) => w.match >= (best >= 4 ? 2 : 1));
  return (matching.length ? matching : ranked).map(
    ({ main, editions }): Work => ({ main, editions }),
  );
}
