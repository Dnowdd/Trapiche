import { bookSummarySelect, toCover } from "../books";
import { fmtAgo } from "../dates";
import { db } from "../db";
import type { Prisma } from "../generated/prisma/client";
import {
  drawBooks,
  drawLists,
  drawReviews,
  HOME_SHOWS,
  type PickKind,
} from "../home-picks";
import { publicListWhere } from "../privacy";
import type { Book as CoverBook } from "../types/book";
import { knownBookIds } from "./manual-books";

export const CURATION_PAGE = 20;

const PICK_FIELD = {
  review: "reviewId",
  list: "listId",
  book: "bookId",
} as const;

const homeReview = {
  text: { not: null },
  hiddenAt: null,
  book: { hiddenAt: null },
};
const homeList = {
  ...publicListWhere,
  items: { some: { book: { hiddenAt: null } } },
};

export interface Candidate {
  id: string;
  href: string;
  cover: CoverBook | null;
  title: string;
  detail: string;
  text: string | null;
  spoiler: boolean;
  picked: boolean;
  today: boolean;
  available: boolean;
}

interface Search {
  kind: PickKind;
  query: string;
  picked: boolean;
  page: number;
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

const like = (q: string) => ({ contains: q, mode: "insensitive" as const });

const person = (q: string) => ({
  OR: [
    { name: like(q) },
    { handle: { contains: q.replace(/^@/, "").toLowerCase() } },
  ],
});

const pageOf = (page: number) => ({
  skip: page * CURATION_PAGE,
  take: CURATION_PAGE,
});

async function reviewCandidates({ query, picked, page }: Search) {
  const where: Prisma.ReviewWhereInput = {
    ...(picked ? { homePick: { isNot: null } } : homeReview),
    ...(query && {
      OR: [
        { text: like(query) },
        { bookId: { in: await knownBookIds(query) } },
        { user: person(query) },
      ],
    }),
  };
  const [rows, total, today] = await Promise.all([
    db.review.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...pageOf(page),
      select: {
        id: true,
        text: true,
        rating: true,
        spoiler: true,
        hiddenAt: true,
        createdAt: true,
        homePick: { select: { id: true } },
        user: { select: { name: true, handle: true } },
        book: { select: bookSummarySelect },
        _count: { select: { likes: true } },
      },
    }),
    db.review.count({ where }),
    drawReviews(homeReview, HOME_SHOWS.review),
  ]);
  const items = rows.map((r): Candidate => ({
    id: r.id,
    href: `/book/${r.book.id}`,
    cover: toCover(r.book),
    title: r.book.title,
    detail: `${r.user.name} (@${r.user.handle}), nota ${r.rating.toLocaleString("pt-BR")}, ${plural(r._count.likes, "curtida", "curtidas")}, ${fmtAgo(r.createdAt)}`,
    text: r.text,
    spoiler: r.spoiler,
    picked: r.homePick !== null,
    today: today?.includes(r.id) ?? false,
    available:
      r.text !== null && r.hiddenAt === null && r.book.hiddenAt === null,
  }));
  return { items, total };
}

async function listCandidates({ query, picked, page }: Search) {
  const where: Prisma.ListWhereInput = {
    ...(picked ? { homePick: { isNot: null } } : homeList),
    ...(query && {
      OR: [
        { title: like(query) },
        { note: like(query) },
        { owner: person(query) },
      ],
    }),
  };
  const [rows, total, today] = await Promise.all([
    db.list.findMany({
      where,
      orderBy: [
        { followers: { _count: "desc" } },
        { updatedAt: "desc" },
        { id: "asc" },
      ],
      ...pageOf(page),
      select: {
        id: true,
        title: true,
        note: true,
        visibility: true,
        hiddenAt: true,
        homePick: { select: { id: true } },
        owner: { select: { name: true, handle: true } },
        _count: { select: { items: true, followers: true } },
        items: {
          orderBy: { createdAt: "asc" },
          take: 1,
          select: { book: { select: bookSummarySelect } },
        },
      },
    }),
    db.list.count({ where }),
    drawLists(homeList, HOME_SHOWS.list),
  ]);
  const items = rows.map((l): Candidate => {
    const available =
      l.visibility === "PUBLIC" && l.hiddenAt === null && l._count.items > 0;
    return {
      id: l.id,
      href: `/lists/${l.id}`,
      cover: available ? toCover(l.items[0].book) : null,
      title: available ? l.title : "Lista que não está mais pública",
      detail: `${l.owner.name} (@${l.owner.handle}), ${plural(l._count.items, "livro", "livros")}, ${plural(l._count.followers, "seguidor", "seguidores")}`,
      text: available ? l.note : null,
      spoiler: false,
      picked: l.homePick !== null,
      today: today?.includes(l.id) ?? false,
      available,
    };
  });
  return { items, total };
}

async function bookCandidates({ query, picked, page }: Search) {
  const where: Prisma.BookWhereInput = {
    ...(picked ? { homePick: { isNot: null } } : { hiddenAt: null }),
    ...(query && { id: { in: await knownBookIds(query) } }),
  };
  const [rows, total, today] = await Promise.all([
    db.book.findMany({
      where,
      orderBy: [{ shelf: { _count: "desc" } }, { title: "asc" }, { id: "asc" }],
      ...pageOf(page),
      select: {
        ...bookSummarySelect,
        publishedDate: true,
        homePick: { select: { id: true } },
        _count: { select: { shelf: { where: { status: { not: null } } } } },
      },
    }),
    db.book.count({ where }),
    drawBooks(HOME_SHOWS.book),
  ]);
  const items = rows.map((b): Candidate => {
    const cover = toCover(b);
    const edition = [b.publisher, b.publishedDate?.slice(0, 4)]
      .filter(Boolean)
      .join(", ");
    return {
      id: b.id,
      href: `/book/${b.id}`,
      cover,
      title: b.title,
      detail: [
        cover.author,
        edition,
        `na estante de ${plural(b._count.shelf, "leitor", "leitores")}`,
      ]
        .filter(Boolean)
        .join(", "),
      text: null,
      spoiler: false,
      picked: b.homePick !== null,
      today: today?.includes(b.id) ?? false,
      available: b.hiddenAt === null,
    };
  });
  return { items, total };
}

const CANDIDATES = {
  review: reviewCandidates,
  list: listCandidates,
  book: bookCandidates,
} satisfies Record<PickKind, unknown>;

export const getCandidates = (search: Search) =>
  CANDIDATES[search.kind]({
    ...search,
    query: search.query.trim().slice(0, 100),
  });

export async function countPicks() {
  const count = (kind: PickKind) =>
    db.homePick.count({ where: { [PICK_FIELD[kind]]: { not: null } } });
  const [review, list, book] = await Promise.all([
    count("review"),
    count("list"),
    count("book"),
  ]);
  return { review, list, book };
}
