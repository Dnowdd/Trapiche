import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { CATALOG_TAG, tagWith } from "@/lib/cache-tags";
import { db } from "@/lib/db";
import { authorHref } from "@/lib/links";
import { indexableProfileWhere, publicListWhere } from "@/lib/privacy";
import { THEME_SLUGS, themeHref } from "@/lib/theme-pages";

const base = () => process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  tagWith([CATALOG_TAG]);
  cacheLife("days");
  const url = (path: string) => new URL(path, base()).toString();
  const [books, lists, users, series, quotes, reviewed] = await Promise.all([
    db.book.findMany({
      where: {
        hiddenAt: null,
        AND: [
          { OR: [{ addedById: null }, { curatedAt: { not: null } }] },
          {
            OR: [
              { shelf: { some: {} } },
              { reviews: { some: { hiddenAt: null } } },
              { quotes: { some: { private: false, hiddenAt: null } } },
              { listItems: { some: { list: publicListWhere } } },
            ],
          },
        ],
      },
      orderBy: { syncedAt: "desc" },
      take: 20000,
      select: { id: true, authors: true, syncedAt: true },
    }),
    db.list.findMany({
      where: { ...publicListWhere, items: { some: {} } },
      select: { id: true, updatedAt: true },
    }),
    db.user.findMany({
      where: indexableProfileWhere,
      select: { handle: true, updatedAt: true },
    }),
    db.series.findMany({
      where: {
        works: {
          some: {
            work: {
              books: {
                some: {
                  hiddenAt: null,
                  OR: [
                    { shelf: { some: {} } },
                    { reviews: { some: { hiddenAt: null } } },
                  ],
                },
              },
            },
          },
        },
      },
      select: { slug: true, updatedAt: true },
    }),
    db.quote.findMany({
      where: { private: false, hiddenAt: null, book: { hiddenAt: null } },
      orderBy: { createdAt: "desc" },
      take: 10000,
      select: { id: true, updatedAt: true },
    }),
    db.review.groupBy({
      by: ["bookId"],
      where: {
        hiddenAt: null,
        text: { not: null },
        book: { hiddenAt: null },
      },
      _max: { updatedAt: true },
    }),
  ]);
  const authors = [
    ...new Set(
      books
        .map((b) => b.authors[0])
        .filter((a) => a && !/^\[|not identified|desconhecid/i.test(a)),
    ),
  ];

  return [
    { url: url("/"), changeFrequency: "daily", priority: 1 },
    { url: url("/sobre"), changeFrequency: "monthly", priority: 0.7 },
    { url: url("/skoob"), changeFrequency: "monthly", priority: 0.8 },
    { url: url("/desafios"), changeFrequency: "monthly", priority: 0.7 },
    { url: url("/temas"), changeFrequency: "weekly", priority: 0.8 },
    ...THEME_SLUGS.map((slug) => ({
      url: url(themeHref(slug)),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...(lists.length
      ? [
          {
            url: url("/listas"),
            changeFrequency: "daily" as const,
            priority: 0.6,
          },
        ]
      : []),
    { url: url("/search"), changeFrequency: "monthly", priority: 0.3 },
    { url: url("/termos"), changeFrequency: "yearly", priority: 0.2 },
    { url: url("/privacidade"), changeFrequency: "yearly", priority: 0.2 },
    { url: url("/excluir-conta"), changeFrequency: "yearly", priority: 0.2 },
    ...books.map((b) => ({
      url: url(`/book/${b.id}`),
      lastModified: b.syncedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...reviewed.map((r) => ({
      url: url(`/book/${r.bookId}/resenhas`),
      lastModified: r._max.updatedAt ?? undefined,
      priority: 0.5,
    })),
    ...authors.map((a) => ({ url: url(authorHref(a)), priority: 0.6 })),
    ...series.map((s) => ({
      url: url(`/serie/${s.slug}`),
      lastModified: s.updatedAt,
      priority: 0.6,
    })),
    ...lists.map((l) => ({
      url: url(`/lists/${l.id}`),
      lastModified: l.updatedAt,
      priority: 0.5,
    })),
    ...quotes.map((q) => ({
      url: url(`/citacao/${q.id}`),
      lastModified: q.updatedAt,
      priority: 0.4,
    })),
    ...users.map((u) => ({
      url: url(`/u/${u.handle}`),
      lastModified: u.updatedAt,
      priority: 0.4,
    })),
  ];
}
