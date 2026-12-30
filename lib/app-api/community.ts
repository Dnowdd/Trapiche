import {
  addBookToList,
  addCollaborator,
  createList,
  deleteList,
  leaveList,
  removeBookFromList,
  removeCollaborator,
  toggleListFollow,
  toggleListPin,
  updateList,
} from "../actions/lists";
import { addQuote, deleteQuote, updateQuote } from "../actions/quotes";
import { reportContent } from "../actions/reports";
import {
  addReviewComment,
  deleteReview,
  saveReview,
  toggleReviewLike,
} from "../actions/reviews";
import { cachedRanking } from "../api-cache";
import { blockedAmong, unblocked } from "../blocks";
import { db } from "../db";
import type { Prisma } from "../generated/prisma/client";
import { drawLists, drawReviews, inOrder } from "../home-picks";
import { publicListWhere } from "../privacy";
import { visibleListsWhere } from "../queries/lists";
import { visibleQuotes } from "../queries/quotes";
import type { BookReportReason, ReportReason } from "../report-reasons";
import { editionIds } from "../works";
import { canSee, iso, type CallContext, type Method } from "./context";

const reviewInclude = (viewerId: string) =>
  ({
    _count: { select: { likes: true } },
    likes: { where: { userId: viewerId }, select: { userId: true } },
    comments: {
      where: { hiddenAt: null, user: unblocked(viewerId) },
      orderBy: { createdAt: "asc" },
      take: 100,
      select: { id: true, userId: true, text: true, createdAt: true },
    },
  }) satisfies Prisma.ReviewInclude;

type ReviewRow = Prisma.ReviewGetPayload<{
  include: ReturnType<typeof reviewInclude>;
}>;

function shapeReview(r: ReviewRow, { userId, out }: CallContext) {
  return {
    id: r.id,
    bookId: out.book(r.bookId),
    userId: out.user(r.userId),
    rating: r.rating,
    text: r.hiddenAt && r.userId !== userId ? "" : (r.text ?? ""),
    spoiler: r.spoiler,
    hiddenAt: iso(r.hiddenAt),
    createdAt: iso(r.createdAt),
    likes: r._count.likes,
    likedByMe: r.likes.length > 0,
    comments: r.comments.map((c) => ({
      id: c.id,
      userId: out.user(c.userId),
      text: c.text,
      createdAt: iso(c.createdAt),
    })),
  };
}

async function reviews(
  ctx: CallContext,
  query: Pick<Prisma.ReviewFindManyArgs, "where" | "orderBy" | "take">,
) {
  const rows = await db.review.findMany({
    ...query,
    include: reviewInclude(ctx.userId),
  });
  return rows.map((r) => shapeReview(r, ctx));
}

const mine: Method = async (ctx) => {
  const [review] = await reviews(ctx, {
    where: {
      userId: ctx.userId,
      bookId: { in: await editionIds(ctx.params.id("bookId")) },
    },
    orderBy: { updatedAt: "desc" },
    take: 1,
  });
  return review ?? null;
};

export const reviewMethods = {
  "reviews.forBook": async (ctx) =>
    reviews(ctx, {
      where: {
        bookId: { in: await editionIds(ctx.params.id("bookId")) },
        text: { not: null },
        hiddenAt: null,
        userId: { not: ctx.userId },
        user: unblocked(ctx.userId),
      },
      orderBy: [{ likes: { _count: "desc" } }, { createdAt: "desc" }],
      take: ctx.params.limit(100),
    }),
  "reviews.mine": mine,
  "reviews.byUser": async (ctx) => {
    const owner = ctx.params.id("userId");
    if (!(await canSee(owner, ctx.userId))) return [];
    return reviews(ctx, {
      where: { userId: owner },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  },
  "reviews.latest": async (ctx) => {
    const take = ctx.params.limit(6, 30);
    const where = {
      text: { not: null },
      hiddenAt: null,
      user: unblocked(ctx.userId),
    };
    const picks = await drawReviews(where, take);
    const shown = await reviews(ctx, {
      where: picks ? { id: { in: picks } } : where,
      orderBy: { createdAt: "desc" },
      take,
    });
    return inOrder(shown, picks);
  },
  "reviews.save": ({ params, act }) =>
    act(() =>
      saveReview(params.id("bookId"), {
        rating: params.requiredNumber("rating"),
        text: params.text("text"),
        spoiler: params.flag("spoiler"),
      }),
    ),
  "reviews.delete": ({ params, act }) =>
    act(() => deleteReview(params.id("bookId"))),
  "reviews.toggleLike": ({ params, act }) =>
    act(() => toggleReviewLike(params.id("reviewId"))),
  "reviews.comment": ({ params, act }) =>
    act(() =>
      addReviewComment(params.id("reviewId"), params.requiredText("text")),
    ),
  "reports.create": ({ params, act }) =>
    act(() =>
      reportContent({
        [params.requiredOneOf("target", [
          "reviewId",
          "commentId",
          "quoteId",
          "listId",
          "profileId",
          "bookId",
        ])]: params.id("targetId"),
        reason: params.requiredText("reason") as
          ReportReason | BookReportReason,
        details: params.text("details"),
      }),
    ),
} satisfies Record<string, Method>;

const listInclude = (viewerId: string) =>
  ({
    members: {
      orderBy: { createdAt: "asc" },
      select: { userId: true, role: true, pinned: true },
    },
    items: { orderBy: { createdAt: "desc" }, select: { bookId: true } },
    followers: { where: { userId: viewerId }, select: { userId: true } },
    _count: { select: { followers: true } },
  }) satisfies Prisma.ListInclude;

type ListRow = Prisma.ListGetPayload<{
  include: ReturnType<typeof listInclude>;
}>;

function shapeList(
  l: ListRow,
  { userId, out }: CallContext,
  blocked: Set<string>,
) {
  return {
    id: l.id,
    title: l.title,
    note: l.note,
    visibility: l.visibility,
    ownerId: out.user(l.ownerId),
    members: l.members
      .filter((m) => !blocked.has(m.userId))
      .map((m) => ({ id: out.user(m.userId), role: m.role })),
    bookIds: l.items.map((i) => out.book(i.bookId)),
    followers: l._count.followers,
    followedByMe: l.followers.length > 0,
    pinned: l.members.find((m) => m.userId === userId)?.pinned ?? false,
    hidden: l.hiddenAt != null,
    updatedAt: iso(l.updatedAt),
  };
}

async function lists(
  ctx: CallContext,
  query: Pick<Prisma.ListFindManyArgs, "where" | "orderBy" | "take">,
) {
  const rows = await db.list.findMany({
    ...query,
    include: listInclude(ctx.userId),
  });
  const blocked = await blockedAmong(
    ctx.userId,
    rows.flatMap((l) => l.members.map((m) => m.userId)),
  );
  return rows.map((l) => shapeList(l, ctx, blocked));
}

const POPULAR = [
  { followers: { _count: "desc" } },
  { updatedAt: "desc" },
] satisfies Prisma.ListOrderByWithRelationInput[];

const COMMUNITY_POOL = 100;

const community: Method = async (ctx) => {
  const limit = ctx.params.limit(3, 30);
  const where = {
    ...publicListWhere,
    items: { some: {} },
    ownerId: { not: ctx.userId },
    owner: unblocked(ctx.userId),
  };
  const picks = await drawLists(where, limit);
  if (picks)
    return inOrder(await lists(ctx, { where: { id: { in: picks } } }), picks);
  const ranked = await cachedRanking("community-lists", [], async () => {
    const top = await db.list.findMany({
      where: { ...publicListWhere, items: { some: {} } },
      orderBy: POPULAR,
      take: COMMUNITY_POOL,
      select: { id: true },
    });
    return top.map((l) => l.id);
  });
  const visible = await db.list.findMany({
    where: { ...where, id: { in: ranked } },
    select: { id: true },
  });
  const allowed = new Set(visible.map((l) => l.id));
  const ids = ranked.filter((id) => allowed.has(id)).slice(0, limit);
  if (ids.length < limit)
    return lists(ctx, { where, orderBy: POPULAR, take: limit });
  const shown = await lists(ctx, { where: { id: { in: ids } } });
  return shown.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
};

const listsOf: Method = async (ctx) => {
  const owner = ctx.params.id("userId");
  const member = { members: { some: { userId: owner } } };
  if (owner === ctx.userId)
    return lists(ctx, {
      where: {
        owner: unblocked(owner),
        OR: [
          member,
          { followers: { some: { userId: owner } }, ...publicListWhere },
        ],
      },
      orderBy: { updatedAt: "desc" },
    });
  if (!(await canSee(owner, ctx.userId))) return [];
  return lists(ctx, {
    where: { AND: [member, visibleListsWhere(ctx.userId)] },
    orderBy: { updatedAt: "desc" },
  });
};

const toggleBook: Method = async ({ userId, params, act }) => {
  const listId = params.id("listId");
  const bookId = params.id("bookId");
  const items = await db.listItem.findMany({
    where: {
      listId,
      bookId: { in: await editionIds(bookId) },
      list: { members: { some: { userId } } },
    },
    select: { bookId: true },
  });
  if (!items.length) return act(() => addBookToList(listId, bookId));
  for (const item of items)
    await act(() => removeBookFromList(listId, item.bookId));
};

const listInput = ({ params }: CallContext) => ({
  title: params.requiredText("title"),
  note: params.text("note"),
  visibility: params.requiredOneOf("visibility", [
    "PUBLIC",
    "PRIVATE",
    "SHARED",
  ]),
});

export const listMethods = {
  "lists.forUser": listsOf,
  "lists.get": async (ctx) => {
    const [list] = await lists(ctx, {
      where: {
        AND: [{ id: ctx.params.id("listId") }, visibleListsWhere(ctx.userId)],
      },
      take: 1,
    });
    return list ?? null;
  },
  "lists.community": community,
  "lists.containing": async (ctx) =>
    lists(ctx, {
      where: {
        ...publicListWhere,
        owner: unblocked(ctx.userId),
        items: {
          some: { bookId: { in: await editionIds(ctx.params.id("bookId")) } },
        },
      },
      orderBy: POPULAR,
      take: 50,
    }),
  "lists.editable": (ctx) =>
    lists(ctx, {
      where: {
        owner: unblocked(ctx.userId),
        members: { some: { userId: ctx.userId } },
      },
      orderBy: { updatedAt: "desc" },
    }),
  "lists.create": (ctx) => ctx.act(() => createList(listInput(ctx))),
  "lists.update": (ctx) =>
    ctx.act(() => updateList(ctx.params.id("listId"), listInput(ctx))),
  "lists.delete": ({ params, act }) =>
    act(() => deleteList(params.id("listId"))),
  "lists.toggleFollow": ({ params, act }) =>
    act(() => toggleListFollow(params.id("listId"))),
  "lists.togglePin": ({ params, act }) =>
    act(() => toggleListPin(params.id("listId"))),
  "lists.toggleBook": toggleBook,
  "lists.invite": ({ params, act }) =>
    act(() => addCollaborator(params.id("listId"), params.id("handle"))),
  "lists.removeMember": ({ params, act }) =>
    act(() => removeCollaborator(params.id("listId"), params.id("userId"))),
  "lists.leave": ({ params, act }) => act(() => leaveList(params.id("listId"))),
} satisfies Record<string, Method>;

type QuoteRow = Prisma.QuoteGetPayload<object>;

const shapeQuote = (q: QuoteRow, { out }: CallContext) => ({
  id: q.id,
  bookId: out.book(q.bookId),
  userId: out.user(q.userId),
  text: q.text,
  page: q.page,
  note: q.note,
  private: q.private,
  createdAt: iso(q.createdAt),
});

const quoteInput = ({ params }: CallContext) => ({
  text: params.requiredText("text"),
  page: params.number("page") ?? null,
  note: params.text("note"),
  private: params.flag("private"),
});

const visibleTo = (userId: string): Prisma.QuoteWhereInput => ({
  user: unblocked(userId),
  OR: [{ userId }, { private: false, hiddenAt: null }],
});

export const quoteMethods = {
  "quotes.forBook": async (ctx) => {
    const bookId = { in: await editionIds(ctx.params.id("bookId")) };
    const [own, others] = await Promise.all([
      db.quote.findMany({
        where: { bookId, userId: ctx.userId },
        orderBy: { createdAt: "desc" },
      }),
      db.quote.findMany({
        where: {
          bookId,
          private: false,
          hiddenAt: null,
          userId: { not: ctx.userId },
          user: unblocked(ctx.userId),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);
    return [...own, ...others].map((q) => shapeQuote(q, ctx));
  },
  "quotes.byUser": async (ctx) => {
    const owner = ctx.params.id("userId");
    if (!(await canSee(owner, ctx.userId))) return [];
    const rows = await db.quote.findMany({
      where: visibleQuotes(owner, owner === ctx.userId),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map((q) => shapeQuote(q, ctx));
  },
  "quotes.get": async (ctx) => {
    const quote = await db.quote.findFirst({
      where: { AND: [{ id: ctx.params.id("quoteId") }, visibleTo(ctx.userId)] },
    });
    return quote && shapeQuote(quote, ctx);
  },
  "quotes.save": async (ctx) => {
    const { params, act } = ctx;
    if (params.has("quoteId"))
      await act(() => updateQuote(params.id("quoteId"), quoteInput(ctx)));
    else await act(() => addQuote(params.id("bookId"), quoteInput(ctx)));
  },
  "quotes.delete": ({ params, act }) =>
    act(() => deleteQuote(params.id("quoteId"))),
} satisfies Record<string, Method>;
