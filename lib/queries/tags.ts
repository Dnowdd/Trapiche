import { db } from "../db";
import { editionIds } from "../works";

export const tagSelect = {
  id: true,
  name: true,
  color: true,
  private: true,
} as const;

export type TagItem = {
  id: string;
  name: string;
  color: string;
  private: boolean;
};

export async function getUserTags(userId: string, includePrivate: boolean) {
  const tags = await db.tag.findMany({
    where: { userId, ...(includePrivate ? {} : { private: false }) },
    orderBy: { name: "asc" },
    select: tagSelect,
  });
  if (!tags.length) return [];
  const rows = await db.userBookTag.groupBy({
    by: ["tagId"],
    where: {
      tagId: { in: tags.map((t) => t.id) },
      userBook: { userId, status: { not: null } },
    },
    _count: true,
  });
  const counts = new Map(rows.map((r) => [r.tagId, r._count]));
  return tags.map((t) => ({ ...t, count: counts.get(t.id) ?? 0 }));
}

export async function getBookTags(bookId: string, viewerId: string | null) {
  if (!viewerId) return null;
  const ids = await editionIds(bookId);
  const [tags, entry] = await Promise.all([
    db.tag.findMany({
      where: { userId: viewerId },
      orderBy: { name: "asc" },
      select: tagSelect,
    }),
    db.userBook.findFirst({
      where: { userId: viewerId, bookId: { in: ids } },
      orderBy: { updatedAt: "desc" },
      select: { bookId: true, status: true, tags: { select: { tagId: true } } },
    }),
  ]);
  return {
    tags,
    selected: entry?.tags.map((t) => t.tagId) ?? [],
    onShelf: entry?.status != null,
    shelfBookId: entry?.bookId ?? bookId,
  };
}

export type BookTags = NonNullable<Awaited<ReturnType<typeof getBookTags>>>;
