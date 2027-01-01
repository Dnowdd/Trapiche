import { bookSummarySelect, toCover, volumeToRow } from "../books";
import { bestCover } from "../cover-probe";
import { hiddenAmong, withoutHiddenVolumes } from "../hidden-books";
import { db } from "../db";
import type { Prisma } from "../generated/prisma/client";
import { isByDesign } from "../reach";
import {
  cleanAuthor,
  groupWorks,
  normalize,
  withoutPromo,
  workKey,
} from "../editions";
import { searchPages } from "../google-books";
import {
  authorQuery,
  findPublisherWorks,
  getAuthorProfile,
  publisherCore,
  searchOpenLibraryAuthors,
  searchOpenLibraryPt,
  underOneName,
  withoutOpenLibraryDuplicates,
} from "../open-library";
import type { GoogleBooksVolume } from "../types/book";

const MAX_WORKS = 60;

const squash = (s: string) => normalize(cleanAuthor(s)).replace(/ /g, "");

async function toWorks(volumes: GoogleBooksVolume[]) {
  const shown = await withoutHiddenVolumes(volumes);
  const works = groupWorks(shown, "").slice(0, MAX_WORKS);
  return Promise.all(
    works.map(async ({ main, editions }) => {
      const row = volumeToRow(main);
      const years = editions
        .map((e) => e.volumeInfo.publishedDate?.slice(0, 4))
        .filter((y): y is string => Boolean(y))
        .sort();
      return {
        cover: toCover({ ...row, coverUrl: await bestCover(row.coverUrl) }),
        year: years.length ? years[0] : null,
        editions: editions.length,
      };
    }),
  );
}

export type PersonWork = Awaited<ReturnType<typeof toWorks>>[number];

const GOOGLE_FILL_BELOW = 12;
const FOREIGN_FILL_BELOW = 6;

const inPortuguese = (v: GoogleBooksVolume) =>
  v.volumeInfo.language?.startsWith("pt") ?? true;

async function googleExtras(
  google: GoogleBooksVolume[],
  shown: PersonWork[],
  author?: string,
) {
  if (shown.length >= GOOGLE_FILL_BELOW) return [];
  const seen = new Set(shown.map((w) => workKey(w.cover.title, author)));
  const extras: GoogleBooksVolume[] = [];
  for (const v of await withoutHiddenVolumes(google)) {
    const k = workKey(withoutPromo(v.volumeInfo.title), author);
    if (seen.has(k) || !v.volumeInfo.imageLinks) continue;
    seen.add(k);
    extras.push(v);
  }
  const own = extras.filter(inPortuguese);
  const picked =
    shown.length + own.length >= FOREIGN_FILL_BELOW
      ? own
      : [...own, ...extras.filter((v) => !inPortuguese(v))];
  return Promise.all(
    picked.slice(0, GOOGLE_FILL_BELOW).map(async (v) => {
      const row = volumeToRow(v);
      return {
        cover: toCover({ ...row, coverUrl: await bestCover(row.coverUrl) }),
        year: row.publishedDate?.slice(0, 4) ?? null,
        editions: 1,
      };
    }),
  );
}

function sources() {
  let failure: unknown = null;
  return {
    failed: () => failure != null,
    optional: <T, F>(source: Promise<T>, fallback: F) =>
      source.catch((err: unknown): F => {
        if (!isByDesign(err)) failure = err ?? new Error("source failed");
        return fallback;
      }),
    notFound: () => {
      if (failure) throw failure;
      return null;
    },
  };
}

async function savedWorks(where: Prisma.BookWhereInput): Promise<PersonWork[]> {
  const rows = await db.book.findMany({
    where: {
      hiddenAt: null,
      AND: [where, { OR: [{ addedById: null }, { curatedAt: { not: null } }] }],
    },
    orderBy: [{ shelf: { _count: "desc" } }, { id: "asc" }],
    take: 200,
    select: { ...bookSummarySelect, publishedDate: true },
  });
  const works = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = row.workId ?? workKey(row.title, row.authors[0]);
    works.set(key, [...(works.get(key) ?? []), row]);
  }
  return [...works.values()].slice(0, MAX_WORKS).map((editions) => ({
    cover: toCover(editions.find((e) => e.coverUrl) ?? editions[0]),
    year:
      editions
        .flatMap((e) => e.publishedDate?.slice(0, 4) ?? [])
        .sort()
        .at(0) ?? null,
    editions: editions.length,
  }));
}

export async function getAuthorPage(name: string) {
  const { optional, failed, notFound } = sources();
  const key = squash(name);
  const byName = (v: GoogleBooksVolume) =>
    v.volumeInfo.authors?.some((a) => squash(a) === key) ?? false;
  const known = (await optional(searchOpenLibraryAuthors(name), [])).find(
    (a) => squash(a.name) === key,
  );
  const openLibrary = await optional(
    known
      ? searchOpenLibraryPt(authorQuery(known), 100).then((vols) =>
          underOneName(vols, known),
        )
      : searchOpenLibraryPt(`author:"${name}"`, 100),
    [],
  );
  const ownOpen = openLibrary.filter(byName);
  const works = await toWorks(ownOpen);
  const google =
    works.length >= GOOGLE_FILL_BELOW
      ? []
      : await optional(
          searchPages(`inauthor:"${name}"`, 1).then((vols) =>
            vols.length ? vols : searchPages(name, 1),
          ),
          [],
        );
  const ownGoogle = withoutOpenLibraryDuplicates(
    ownOpen,
    google.filter(byName),
    name,
  );
  if (!ownOpen.length && !ownGoogle.length) {
    const saved = await savedWorks({ authors: { has: name } });
    if (!saved.length) return notFound();
    return {
      name: cleanAuthor(name),
      profile: await optional(getAuthorProfile(cleanAuthor(name)), null),
      works: saved,
      googleWorks: [],
      partial: failed(),
    };
  }

  const canonical = cleanAuthor(
    (ownOpen[0] ?? ownGoogle[0]).volumeInfo.authors?.find(
      (a) => squash(a) === key,
    ) ?? name,
  );
  const [googleWorks, profile] = await Promise.all([
    googleExtras(ownGoogle, works, canonical),
    optional(getAuthorProfile(canonical), null),
  ]);
  return { name: canonical, profile, works, googleWorks, partial: failed() };
}

export async function getPublisherPage(name: string) {
  const { optional, failed, notFound } = sources();
  const key = normalize(publisherCore(name));
  const matches = (publisher?: string) => {
    if (!publisher) return false;
    const n = normalize(publisher);
    return n.includes(key) || key.includes(n);
  };
  const [google, openLibrary] = await Promise.all([
    optional(searchPages(name, 1), []).then((vols) =>
      vols.filter((v) => matches(v.volumeInfo.publisher)),
    ),
    optional(findPublisherWorks(name), []),
  ]);
  const works: PersonWork[] = [];
  const seen = new Set<string>();
  const hidden = await hiddenAmong(openLibrary);
  for (const d of openLibrary) {
    if (works.length >= MAX_WORKS) break;
    if (hidden.has(d.id)) continue;
    const k = workKey(d.title, d.author ?? undefined);
    if (seen.has(k)) continue;
    seen.add(k);
    works.push({
      cover: toCover({
        id: d.id,
        title: d.title,
        authors: d.author ? [d.author] : [],
        pageCount: null,
        coverUrl: d.coverUrl,
        publisher: name,
      }),
      year: d.year,
      editions: 1,
    });
  }
  const covered = works.filter((w) => w.cover.coverUrl);
  const shown = covered.length >= 12 ? covered : works;
  shown.sort(
    (a, b) =>
      Number(Boolean(b.cover.coverUrl)) - Number(Boolean(a.cover.coverUrl)),
  );
  const googleWorks = await googleExtras(google, shown);
  if (!shown.length && !googleWorks.length) {
    const saved = await savedWorks({
      publisher: { equals: name, mode: "insensitive" },
    });
    if (!saved.length) return notFound();
    return { name, works: saved, googleWorks: [], partial: failed() };
  }
  const canonical = google[0]?.volumeInfo.publisher ?? name;
  return { name: canonical, works: shown, googleWorks, partial: failed() };
}

export async function getAuthorCard(name: string) {
  const key = squash(name);
  const [openLibrary, profile] = await Promise.all([
    searchOpenLibraryPt(`author:"${name}"`, 30).catch(() => []),
    getAuthorProfile(name).catch(() => null),
  ]);
  const own = openLibrary.filter(
    (v) => v.volumeInfo.authors?.some((a) => squash(a) === key) ?? false,
  );
  const works = groupWorks(await withoutHiddenVolumes(own), "").map(
    ({ main }) => {
      const row = volumeToRow(main);
      return { cover: toCover(row) };
    },
  );
  const canonical = own[0]?.volumeInfo.authors?.find((a) => squash(a) === key);
  return {
    name: canonical ? cleanAuthor(canonical) : name,
    profile,
    works,
  };
}
