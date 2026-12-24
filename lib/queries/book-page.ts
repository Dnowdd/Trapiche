import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { loadBook } from "../books";
import { bookTag, workTag } from "../cache-tags";
import { db } from "../db";
import { fmtAgo, todayISO } from "../dates";
import { isManualId } from "../manual-books";
import { getViewerId } from "../session";
import { getBookPage, openLibraryEquivalent } from "./book";
import { getBookLoans } from "./loans";
import { canEditManualBook } from "./manual-books";
import { getBookQuotes } from "./quotes";
import { isAdmin } from "./reports";
import { getBookSeries } from "./series";
import { getBookTags } from "./tags";

export const BOOK_PLACEHOLDER = "__placeholder__";

export async function getPublicBook(id: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(bookTag(id));
  if (id === BOOK_PLACEHOLDER) return null;
  const book = await loadBook(id);
  if (!book) return null;
  const link = await db.book.findUnique({
    where: { id },
    select: { workId: true },
  });
  cacheTag(workTag(link?.workId ?? id));
  const equivalent = await openLibraryEquivalent(book);
  if (equivalent) return { redirect: equivalent } as const;
  const [data, quotes, series] = await Promise.all([
    getBookPage(id, null),
    getBookQuotes(id, null),
    getBookSeries(id, null),
  ]);
  if (!data) return null;
  return {
    redirect: null,
    data,
    quotes,
    series,
    syncedAgo: fmtAgo(data.book.syncedAt),
  } as const;
}

type PublicBook = Extract<
  NonNullable<Awaited<ReturnType<typeof getPublicBook>>>,
  { redirect: null }
>;

export type BookBundle = {
  loggedIn: boolean;
  today: string;
  syncedAgo: string;
  data: PublicBook["data"];
  quotes: PublicBook["quotes"];
  series: PublicBook["series"];
  tags: Awaited<ReturnType<typeof getBookTags>>;
  loans: Awaited<ReturnType<typeof getBookLoans>>;
  admin: boolean;
  ownEdit: boolean;
};

export function anonymousBundle(pub: PublicBook): BookBundle {
  return {
    loggedIn: false,
    today: "",
    syncedAgo: pub.syncedAgo,
    data: pub.data,
    quotes: pub.quotes,
    series: pub.series,
    tags: null,
    loans: null,
    admin: false,
    ownEdit: false,
  };
}

export const getViewerBook = cache(
  async (id: string): Promise<BookBundle | null> => {
    const viewerId = await getViewerId();
    if (!viewerId) return null;
    const [data, quotes, series, tags, admin, loans, ownEdit] =
      await Promise.all([
        getBookPage(id, viewerId),
        getBookQuotes(id, viewerId),
        getBookSeries(id, viewerId),
        getBookTags(id, viewerId),
        isAdmin(viewerId),
        getBookLoans(id, viewerId),
        isManualId(id) ? canEditManualBook(id, viewerId) : false,
      ]);
    if (!data) return null;
    return {
      loggedIn: true,
      today: todayISO(),
      syncedAgo: fmtAgo(data.book.syncedAt),
      data,
      quotes,
      series,
      tags,
      loans,
      admin,
      ownEdit,
    };
  },
);
