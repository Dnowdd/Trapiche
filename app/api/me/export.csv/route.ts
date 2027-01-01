import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getViewerId } from "@/lib/session";
import { toGoodreadsCsv } from "@/lib/import/export";
import { pagesOf } from "@/lib/progress";
import { periodEnd } from "@/lib/dates";
import { workOf } from "@/lib/queries/ratings";

const book = {
  select: {
    id: true,
    workId: true,
    title: true,
    authors: true,
    isbn10: true,
    isbn13: true,
    publisher: true,
    publishedDate: true,
    pageCount: true,
  },
} as const;

export async function GET() {
  const userId = await getViewerId();
  if (!userId)
    return NextResponse.json({ error: "Entre na sua conta." }, { status: 401 });

  const [user, shelf, readings, reviews] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { handle: true },
    }),
    db.userBook.findMany({
      where: { userId, status: { not: null } },
      orderBy: { createdAt: "asc" },
      select: {
        bookId: true,
        status: true,
        createdAt: true,
        pageCount: true,
        book,
        tags: { select: { tag: { select: { name: true } } } },
      },
    }),
    db.reading.findMany({
      where: { userId, status: "FINISHED" },
      select: { bookId: true, endedAt: true, endPrecision: true },
    }),
    db.review.findMany({
      where: { userId },
      orderBy: { updatedAt: "asc" },
      select: {
        createdAt: true,
        rating: true,
        text: true,
        spoiler: true,
        book,
      },
    }),
  ]);

  const readingsOf = Map.groupBy(readings, (r) => r.bookId);
  const reviewOf = new Map(reviews.map((r) => [workOf(r.book), r]));
  const onShelf = new Set(shelf.map((s) => workOf(s.book)));

  const toRow = (entry: Pick<(typeof shelf)[number], "book" | "createdAt">) => {
    const info = entry.book;
    const review = reviewOf.get(workOf(entry.book));
    const done = readingsOf.get(info.id) ?? [];
    const last = done
      .flatMap((r) =>
        r.endedAt ? [{ date: r.endedAt, precision: r.endPrecision }] : [],
      )
      .sort((a, b) => periodEnd(b).getTime() - periodEnd(a).getTime())[0];
    return {
      ...info,
      addedAt: entry.createdAt,
      readAt: last?.date ?? null,
      readPrecision: last?.precision ?? ("DAY" as const),
      readCount: done.length,
      rating: review?.rating ?? null,
      review: review?.text ?? null,
      spoiler: review?.spoiler ?? false,
    };
  };

  const csv = toGoodreadsCsv([
    ...shelf.map((s) => ({
      ...toRow(s),
      pageCount: pagesOf(s, s.book),
      status: s.status!,
      tags: s.tags.map((t) => t.tag.name),
    })),
    ...[...reviewOf]
      .filter(([work]) => !onShelf.has(work))
      .map(([, r]) => ({ ...toRow(r), status: "READ" as const, tags: [] })),
  ]);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="trapiche-${user.handle}-goodreads.csv"`,
    },
  });
}
