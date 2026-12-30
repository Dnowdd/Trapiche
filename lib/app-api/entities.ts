import { isGoogleBook } from "../book-source";
import { blockedAmong } from "../blocks";
import { cleanAuthors, type BookData } from "../books";
import { categoryLabels } from "../categories";
import { db } from "../db";
import { isFounder } from "../founder";
import type { Prisma } from "../generated/prisma/client";
import { masked } from "../hidden-books";
import { photoOf } from "../photos";
import { privacySelect, profileAccess } from "../privacy";
import type { Book as CoverBook } from "../types/book";

const bookSelect = {
  id: true,
  title: true,
  subtitle: true,
  authors: true,
  publisher: true,
  publishedDate: true,
  pageCount: true,
  language: true,
  categories: true,
  coverUrl: true,
  isbn10: true,
  isbn13: true,
  dimensions: true,
  googleRating: true,
  googleRatingsCount: true,
  workId: true,
  curatedAt: true,
  addedById: true,
  hiddenAt: true,
} satisfies Prisma.BookSelect;

const userSelect = {
  id: true,
  name: true,
  handle: true,
  image: true,
  bio: true,
  city: true,
  createdAt: true,
  founderFeatured: true,
  ...privacySelect,
} satisfies Prisma.UserSelect;

type BookRow = Omit<
  BookData,
  "syncedAt" | "description" | "seriesName" | "seriesPosition"
> & { description?: string | null };

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function shapeBook(row: BookRow, viewerId: string) {
  const b = masked(row);
  return {
    id: b.id,
    workId: b.workId ?? b.id,
    title: b.title,
    subtitle: b.subtitle,
    authors: cleanAuthors(b.authors),
    publisher: b.publisher,
    publishedDate: b.publishedDate,
    pageCount: b.pageCount,
    language: b.language,
    categories: categoryLabels(b.categories),
    coverUrl: b.coverUrl,
    isbn10: b.isbn10,
    isbn13: b.isbn13,
    dimensions: b.dimensions,
    googleRating: b.googleRating,
    googleRatingsCount: b.googleRatingsCount,
    fromGoogle: isGoogleBook(b.id),
    // Only the viewer may learn who registered a book: themselves.
    addedBy: b.addedById ? (b.addedById === viewerId ? viewerId : "") : null,
    curated: b.curatedAt != null,
    hidden: b.hiddenAt != null,
    ...(b.description !== undefined ? { description: b.description } : {}),
  };
}

function shapeUser(u: UserRow, viewerId: string, blockedByMe: boolean) {
  const isOwner = u.id === viewerId;
  const access = profileAccess(
    blockedByMe ? { ...u, profileVisibility: "PRIVATE" } : u,
    isOwner,
    viewerId !== "",
  );
  const founder = access.sections.goal && isFounder(u.createdAt);
  return {
    id: u.id,
    name: u.name,
    handle: u.handle,
    image: photoOf(u, viewerId || null),
    bio: access.canView ? u.bio : null,
    city: access.showCity ? u.city : null,
    createdAt: u.createdAt.toISOString(),
    founder,
    founderFeatured: founder && u.founderFeatured,
    canView: access.canView,
    blockedByMe,
    privacy: {
      profileVisibility: u.profileVisibility,
      searchIndexing: isOwner && u.searchIndexing,
      showShelf: access.sections.shelf,
      showDiary: access.sections.diary,
      showActivity: access.sections.activity,
      showLikes: access.sections.likes,
      showGoal: access.sections.goal,
      showCity: access.showCity,
      ...(isOwner
        ? Object.fromEntries(
            (Object.keys(privacySelect) as (keyof typeof privacySelect)[]).map(
              (key) => [key, u[key]],
            ),
          )
        : {}),
    },
  };
}

function rowFromCover(id: string, c: CoverBook): BookRow {
  return {
    id,
    title: c.title,
    subtitle: null,
    authors: [c.author],
    publisher: c.palette.pub ?? null,
    publishedDate: null,
    pageCount: c.pages || null,
    language: null,
    categories: [],
    coverUrl: c.coverUrl ?? null,
    isbn10: null,
    isbn13: null,
    dimensions: null,
    googleRating: null,
    googleRatingsCount: null,
  };
}

export class Entities {
  private bookIds = new Set<string>();
  private userIds = new Set<string>();
  private blockedIds = new Set<string>();
  private rows = new Map<string, BookRow>();
  private complete = new Set<string>();

  constructor(private viewerId: string) {}

  book(id: string) {
    this.bookIds.add(id);
    return id;
  }

  user(id: string) {
    this.userIds.add(id);
    return id;
  }

  blockedUser(id: string) {
    this.blockedIds.add(id);
    return this.user(id);
  }

  cover(cover: CoverBook & { googleId?: string }) {
    const id = cover.googleId ?? cover.id;
    if (!this.rows.has(id)) this.rows.set(id, rowFromCover(id, cover));
    return this.book(id);
  }

  /** Sent as is: the curated catalog carries its own cover and needs no query. */
  fixed(cover: CoverBook) {
    return this.row(rowFromCover(cover.id, cover), { complete: true });
  }

  row(row: BookRow, { complete = false } = {}) {
    this.rows.set(row.id, row);
    if (complete) this.complete.add(row.id);
    return this.book(row.id);
  }

  async load() {
    const bookIds = [...this.bookIds].filter((id) => !this.complete.has(id));
    const [stored, users, hidden] = await Promise.all([
      bookIds.length
        ? db.book.findMany({
            where: { id: { in: bookIds } },
            select: bookSelect,
          })
        : [],
      this.userIds.size
        ? db.user.findMany({
            where: { id: { in: [...this.userIds] } },
            select: userSelect,
          })
        : [],
      blockedAmong(this.viewerId, [...this.userIds]),
    ]);
    const books = new Map([
      ...this.rows,
      ...stored.map((b) => [b.id, b] as const),
    ]);
    return {
      books: [...this.bookIds].flatMap((id) => {
        const row = books.get(id);
        return row ? [shapeBook(row, this.viewerId)] : [];
      }),
      users: users
        .filter((u) => !hidden.has(u.id) || this.blockedIds.has(u.id))
        .map((u) => shapeUser(u, this.viewerId, this.blockedIds.has(u.id))),
    };
  }
}
