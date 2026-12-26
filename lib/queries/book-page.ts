import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { loadBook } from "../books";
import { bookTag, listTag, readerTag, tagWith, workTag } from "../cache-tags";
import { PAGE_LIFE, RETRY_LIFE } from "../cache-life";
import { db } from "../db";
import { dayOf, fmtDay, todayISO } from "../dates";
import { isOpenLibraryId } from "../open-library";
import { PLACEHOLDER } from "./listed";
import { isManualId } from "../manual-books";
import { getViewerId } from "../session";
import { getBookPage, openLibraryEquivalent } from "./book";
import { getBookLoans } from "./loans";
import { canEditManualBook } from "./manual-books";
import { getBookQuotes } from "./quotes";
import { isAdmin } from "./reports";
import { getBookSeries } from "./series";
import { getBookTags } from "./tags";

async function bundleFor(id: string, viewerId: string | null) {
  const book = await loadBook(id);
  if (!book) return null;
  const [equivalent, link] = await Promise.all([
    openLibraryEquivalent(book),
    db.book.findUnique({ where: { id }, select: { workId: true } }),
  ]);
  const workId = link?.workId ?? id;
  if (equivalent) return { redirect: equivalent, workId } as const;
  const [data, quotes, series, tags, loans, admin, ownEdit] = await Promise.all(
    [
      getBookPage(id, viewerId),
      getBookQuotes(id, viewerId),
      getBookSeries(id, viewerId),
      viewerId ? getBookTags(id, viewerId) : null,
      viewerId ? getBookLoans(id, viewerId) : null,
      viewerId ? isAdmin(viewerId) : false,
      viewerId && isManualId(id) ? canEditManualBook(id, viewerId) : false,
    ],
  );
  if (!data) return null;
  return {
    redirect: null,
    workId,
    loggedIn: viewerId != null,
    today: viewerId ? todayISO() : "",
    synced: fmtDay(dayOf(data.book.syncedAt)),
    data,
    quotes,
    series,
    tags,
    loans,
    admin,
    ownEdit,
  } as const;
}

export type BookBundle = Awaited<ReturnType<typeof bundleFor>>;

function lifeOf(id: string, bundle: BookBundle) {
  if (!bundle) return RETRY_LIFE;
  return isOpenLibraryId(id) || isManualId(id)
    ? PAGE_LIFE
    : { ...PAGE_LIFE, revalidate: 43_200, expire: 86_400 };
}

export async function getPublicBook(id: string) {
  "use cache";
  cacheTag(bookTag(id));
  const bundle = id === PLACEHOLDER ? null : await bundleFor(id, null);
  cacheLife(lifeOf(id, bundle));
  if (bundle) cacheTag(workTag(bundle.workId));
  if (bundle && bundle.redirect === null)
    tagWith([
      ...bundle.data.reviews.items.map((r) => readerTag(r.handle)),
      ...bundle.quotes.community.map((q) => readerTag(q.user.handle)),
      ...bundle.data.lists.community.flatMap((l) => [
        listTag(l.id),
        readerTag(l.byHandle),
      ]),
    ]);
  return bundle;
}

export const getViewerBook = cache(async (id: string) => {
  const viewerId = await getViewerId();
  return viewerId ? bundleFor(id, viewerId) : getPublicBook(id);
});
