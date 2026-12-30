import { db } from "../db";
import { fmtAgo } from "../dates";
import { bookSummarySelect, toCover } from "../books";
import { isbnLabel } from "../isbn";
import type { ReportStatus } from "../generated/prisma/client";

export async function isAdmin(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });
  return user?.isAdmin ?? false;
}

const author = {
  id: true,
  name: true,
  handle: true,
  isAdmin: true,
  suspendedAt: true,
} as const;

function bookText(book: {
  title: string;
  authors: string[];
  publisher: string | null;
  publishedDate: string | null;
  isbn13: string | null;
  isbn10: string | null;
}) {
  return [
    book.title,
    book.authors.join(", "),
    [book.publisher, book.publishedDate?.slice(0, 4)]
      .filter(Boolean)
      .join(", "),
    isbnLabel(book),
  ]
    .filter(Boolean)
    .join("\n");
}

export async function getReports(status: ReportStatus) {
  const rows = await db.report.findMany({
    where: { status },
    orderBy: { createdAt: status === "OPEN" ? "asc" : "desc" },
    take: 200,
    include: {
      reporter: { select: { name: true, handle: true } },
      review: {
        select: {
          id: true,
          text: true,
          spoiler: true,
          user: { select: author },
          book: { select: { id: true, title: true } },
        },
      },
      comment: {
        select: {
          id: true,
          text: true,
          user: { select: author },
          review: { select: { book: { select: { id: true, title: true } } } },
        },
      },
      quote: {
        select: {
          id: true,
          text: true,
          user: { select: author },
          book: { select: { id: true, title: true } },
        },
      },
      list: {
        select: {
          id: true,
          title: true,
          note: true,
          owner: { select: author },
        },
      },
      profile: { select: { ...author, bio: true, city: true, image: true } },
      book: {
        select: {
          ...bookSummarySelect,
          publishedDate: true,
          isbn13: true,
          isbn10: true,
          addedBy: { select: author },
        },
      },
    },
  });
  const seen = new Map<string, (typeof items)[number]>();
  const items = rows.map((r) => {
    const target = r.review ?? r.comment ?? r.quote;
    const text = r.list
      ? [r.list.title, r.list.note].filter(Boolean).join("\n")
      : r.profile
        ? [r.profile.name, r.profile.city, r.profile.bio]
            .filter(Boolean)
            .join("\n")
        : r.book
          ? bookText(r.book)
          : (target?.text ?? r.assistantAnswer ?? "");
    const book =
      r.review?.book ??
      r.comment?.review.book ??
      r.quote?.book ??
      r.book ??
      null;
    return {
      id: r.id,
      key:
        r.reviewId ??
        r.commentId ??
        r.quoteId ??
        r.listId ??
        r.profileId ??
        r.bookId ??
        r.id,
      kind: r.assistantMessageId
        ? ("assistant" as const)
        : r.reviewId
          ? ("review" as const)
          : r.commentId
            ? ("comment" as const)
            : r.quoteId
              ? ("quote" as const)
              : r.listId
                ? ("list" as const)
                : r.bookId
                  ? ("book" as const)
                  : ("profile" as const),
      text,
      question: r.assistantQuestion,
      image: r.profile?.image ?? null,
      list: r.list ? { id: r.list.id, title: r.list.title } : null,
      spoiler: r.review?.spoiler ?? false,
      author:
        target?.user ?? r.list?.owner ?? r.profile ?? r.book?.addedBy ?? null,
      book: book && { id: book.id, title: book.title },
      cover: r.book ? toCover({ ...r.book, hiddenAt: null }) : null,
      reasons: [
        { reason: r.reason, by: r.reporter, when: fmtAgo(r.createdAt) },
      ],
    };
  });
  for (const item of items) {
    const prev = seen.get(item.key);
    if (prev) prev.reasons.push(...item.reasons);
    else seen.set(item.key, item);
  }
  return [...seen.values()];
}

export type ReportItem = Awaited<ReturnType<typeof getReports>>[number];
