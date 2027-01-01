import { db } from "../db";
import { bookSummarySelect, toCover } from "../books";
import { cleanAuthor, normalize } from "../editions";
import { daysBetween, fmtDay, today } from "../dates";
import { pagesOf } from "../progress";
import {
  describeChallenge,
  isTimeless,
  LONG_PAGES,
  SHORT_PAGES,
  type ChallengeKindId,
} from "../challenges";

const FROM_THE_COPY = new Set<string>(["TAG", "FORMAT", "LONG", "SHORT"]);

export async function getChallenges(
  userId: string,
  {
    isOwner = true,
    maxBooks = 6,
  }: { isOwner?: boolean; maxBooks?: number } = {},
) {
  const [all, tags] = await Promise.all([
    db.challenge.findMany({
      where: { userId },
      orderBy: [{ endsAt: "asc" }, { createdAt: "asc" }],
    }),
    db.tag.findMany({
      where: { userId },
      select: { id: true, name: true, private: true },
    }),
  ]);
  const privateTags = new Set(tags.flatMap((t) => (t.private ? [t.id] : [])));
  const visible = isOwner
    ? all
    : all.filter((c) => c.kind !== "TAG" || !privateTags.has(c.value ?? ""));
  if (!visible.length) return [];
  const timed = visible.filter((c) => !isTimeless(c));
  const timeless = visible.filter(isTimeless);
  const challenges = [...timed, ...timeless];
  const from = new Date(Math.min(...timed.map((c) => c.startsAt.getTime())));
  const rows = await db.reading.findMany({
    where: {
      userId,
      status: "FINISHED",
      ...(timeless.length ? {} : { endedAt: { gte: from } }),
    },
    select: {
      endedAt: true,
      bookId: true,
      book: { select: { ...bookSummarySelect, language: true } },
    },
  });
  const readings = rows.sort(
    (a, b) => (b.endedAt?.getTime() ?? 0) - (a.endedAt?.getTime() ?? 0),
  );
  const entries = challenges.some((c) => FROM_THE_COPY.has(c.kind))
    ? await db.userBook.findMany({
        where: { userId, bookId: { in: readings.map((r) => r.bookId) } },
        select: {
          bookId: true,
          format: true,
          pageCount: true,
          tags: { select: { tagId: true } },
        },
      })
    : [];
  const entryOf = new Map(entries.map((e) => [e.bookId, e]));
  const now = today();

  return challenges.map((c) => {
    const openEnded = isTimeless(c);
    const end = new Date(c.endsAt.getTime() + 86_400_000);
    const matches = readings.filter((r) => {
      if (
        !openEnded &&
        (!r.endedAt || r.endedAt < c.startsAt || r.endedAt >= end)
      )
        return false;
      const e = entryOf.get(r.bookId);
      const pages = pagesOf(e, r.book) ?? 0;
      switch (c.kind as ChallengeKindId) {
        case "TAG":
          return e?.tags.some((t) => t.tagId === c.value) ?? false;
        case "AUTHOR":
          return r.book.authors.some(
            (a) => normalize(cleanAuthor(a)) === normalize(c.value ?? ""),
          );
        case "LANGUAGE":
          return (r.book.language ?? "").startsWith(c.value ?? "-");
        case "FORMAT":
          return (e?.format ?? "PRINT") === c.value;
        case "LONG":
          return pages >= LONG_PAGES;
        case "SHORT":
          return pages > 0 && pages <= SHORT_PAGES;
        default:
          return true;
      }
    });
    const seen = new Set<string>();
    const unique = matches.filter((m) =>
      seen.has(m.bookId) ? false : (seen.add(m.bookId), true),
    );
    const done = unique.length;
    const tagName = tags.find((t) => t.id === c.value)?.name ?? null;
    return {
      id: c.id,
      title: c.title,
      kind: c.kind,
      value: c.value,
      detail: describeChallenge(c.kind as ChallengeKindId, c.value, tagName),
      target: c.target,
      done,
      percent: Math.min(100, Math.round((done / c.target) * 100)),
      complete: done >= c.target,
      featured: c.featured,
      timeless: openEnded,
      ended: !openEnded && c.endsAt < now,
      startsAt: c.startsAt.toISOString().slice(0, 10),
      endsAt: c.endsAt.toISOString().slice(0, 10),
      until: fmtDay(c.endsAt),
      from: fmtDay(c.startsAt),
      upcoming: c.startsAt > now,
      daysLeft: Math.max(0, daysBetween(now, c.endsAt)),
      books: unique.slice(0, maxBooks).map((m) => toCover(m.book)),
    };
  });
}

export type ChallengeItem = Awaited<ReturnType<typeof getChallenges>>[number];
