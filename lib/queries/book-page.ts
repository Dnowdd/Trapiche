import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { bookSummarySelect, loadBook, loadSavedBook, toCover } from "../books";
import { bookTag, listTag, readerTag, tagWith, workTag } from "../cache-tags";
import { PAGE_LIFE, RETRY_LIFE } from "../cache-life";
import { db } from "../db";
import { dayOf, fmtDay, todayISO } from "../dates";
import { isGoogleBook } from "../book-source";
import { isbnLabel } from "../isbn";
import { PLACEHOLDER } from "./listed";
import { isManualId } from "../manual-books";
import { withinReach, type PageReach } from "../reach";
import { getViewerId } from "../session";
import { getBookPage, openLibraryEquivalent } from "./book";
import { getBookLoans } from "./loans";
import { canEditManualBook } from "./manual-books";
import { getBookQuotes } from "./quotes";
import { isAdmin } from "./reports";
import { getBookSeries } from "./series";
import { getBookTags } from "./tags";

async function bundleFor(
  id: string,
  viewerId: string | null,
  reach: PageReach,
) {
  const book = await (reach === "stored" ? loadSavedBook(id) : loadBook(id));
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
    reach,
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
  return isGoogleBook(id)
    ? { ...PAGE_LIFE, revalidate: 43_200, expire: 86_400 }
    : PAGE_LIFE;
}

export async function getPublicBook(
  id: string,
  reach: Exclude<PageReach, "member"> = "visitor",
) {
  "use cache";
  cacheTag(bookTag(id));
  const bundle =
    id === PLACEHOLDER
      ? null
      : await withinReach(reach, () => bundleFor(id, null, reach));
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
  return viewerId
    ? withinReach("member", () => bundleFor(id, viewerId, "member"))
    : getPublicBook(id);
});

/** Who still reaches a hidden book: admins, and readers who have it on their shelf. */
export async function getHiddenBook(id: string) {
  const viewerId = await getViewerId();
  if (!viewerId) return null;
  const book = await db.book.findUnique({
    where: { id, hiddenAt: { not: null } },
    select: {
      ...bookSummarySelect,
      isbn13: true,
      isbn10: true,
      shelf: {
        where: { userId: viewerId, status: { not: null } },
        select: { id: true },
      },
    },
  });
  if (!book) return null;
  const admin = await isAdmin(viewerId);
  const onShelf = book.shelf.length > 0;
  if (!admin && !onShelf) return null;
  return {
    id,
    admin,
    onShelf,
    cover: toCover(admin ? { ...book, hiddenAt: null } : book),
    isbn: admin ? isbnLabel(book) : null,
  };
}

export type HiddenBookData = NonNullable<
  Awaited<ReturnType<typeof getHiddenBook>>
>;
