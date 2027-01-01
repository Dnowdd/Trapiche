import { randomUUID } from "node:crypto";
import { UnavailableError } from "../action-error";
import { db } from "../db";
import { Prisma } from "../generated/prisma/client";
import { cleanAuthors, loadBook, toCover } from "../books";
import { workKey } from "../editions";
import { masked } from "../hidden-books";
import { searchCatalog } from "../queries/curated";
import { editionIds } from "../works";
import { dayFromISO, daysBetween, today, toISODay } from "../dates";
import { getEstante, getReadingNow, SHELF_LABEL } from "../queries/profile";
import { getGoal, getRetrospective } from "../queries/stats";
import { getRetroStats } from "../queries/retro-stats";
import { getChallenges } from "../queries/challenges";
import { getOpenLoans } from "../queries/loans";
import { getRecommendations } from "../queries/recommendations";
import { FORMAT_LABEL, pagesOf } from "../progress";
import {
  CHALLENGE_KINDS,
  FORMATS,
  LANGUAGES,
  describeChallenge,
  isTimeless,
} from "../challenges";
import { ACCOUNT_TOOLS, SHELF_STATUSES } from "./tool-defs";
import type {
  ActionCard,
  ActionKind,
  Block,
  BookCard,
  ShelfStatusId,
} from "./types";

export interface ToolContext {
  userId: string;
  shareData: boolean;
  emit: (block: Block) => void;
  memo?: { shelf?: ReturnType<typeof shelfIndex> };
}

const clip = (s: string | null | undefined, n: number) =>
  s ? (s.length > n ? `${s.slice(0, n - 1)}…` : s) : null;

function keyOf(title: string, authors: string[]) {
  const author = cleanAuthors(authors)[0];
  if (!author) return null;
  const key = workKey(title, author);
  return key.startsWith("|") ? null : key;
}

interface ShelfRow {
  bookId: string;
  status: ShelfStatusId;
  workId: string | null;
  key: string | null;
  title: string | null;
  authors: string[] | null;
}

async function shelfIndex(userId: string) {
  const rows = await db.$queryRaw<ShelfRow[]>`
    SELECT ub."bookId", ub."status"::text AS "status", b."workId", w."key",
      CASE WHEN w."id" IS NULL THEN b."title" END AS "title",
      CASE WHEN w."id" IS NULL THEN b."authors" END AS "authors"
    FROM "UserBook" ub
    JOIN "Book" b ON b."id" = ub."bookId"
    LEFT JOIN "Work" w ON w."id" = b."workId"
    WHERE ub."userId" = ${userId} AND ub."status" IS NOT NULL
    ORDER BY ub."updatedAt" DESC`;
  const byId = new Map<string, ShelfStatusId>();
  const byWork = new Map<string, ShelfStatusId>();
  const byKey = new Map<string, ShelfStatusId>();
  for (const r of rows) {
    byId.set(r.bookId, r.status);
    if (r.workId && !byWork.has(r.workId)) byWork.set(r.workId, r.status);
    const key = r.key ?? (r.title ? keyOf(r.title, r.authors ?? []) : null);
    if (key && !byKey.has(key)) byKey.set(key, r.status);
  }
  return { byId, byWork, byKey };
}

function sharedShelf(ctx: ToolContext) {
  const memo = (ctx.memo ??= {});
  return (memo.shelf ??= shelfIndex(ctx.userId));
}

async function loadForCard(id: string) {
  const book = await loadBook(id).catch((err) => {
    if (err instanceof UnavailableError) throw err;
    return null;
  });
  if (!book) return null;
  const cover = toCover(book);
  const card: BookCard = {
    id,
    title: book.title,
    author: cover.author,
    year: book.publishedDate?.slice(0, 4) ?? null,
    pages: book.pageCount ?? null,
    status: null,
    rating: null,
    cover,
  };
  return {
    card,
    workId: (book as { workId?: string | null }).workId ?? null,
  };
}

async function loadCards(ids: string[]) {
  const loaded = await Promise.all(
    ids.map((id) => loadForCard(id).catch(() => null)),
  );
  return loaded.filter((c) => c != null);
}

async function markedCards(userId: string, ids: string[]) {
  const loaded = await loadCards(ids);
  const workIds = loaded.flatMap((b) => (b.workId ? [b.workId] : []));
  const where = {
    userId,
    OR: [
      { bookId: { in: loaded.map((b) => b.card.id) } },
      { book: { workId: { in: workIds } } },
    ],
  };
  const orderBy = { updatedAt: "desc" as const };
  const book = { select: { workId: true } };
  const [shelf, reviews] = await Promise.all([
    db.userBook.findMany({
      where: { ...where, status: { not: null } },
      orderBy,
      select: { bookId: true, status: true, book },
    }),
    db.review.findMany({
      where,
      orderBy,
      select: { bookId: true, rating: true, book },
    }),
  ]);
  return loaded.map(({ card, workId }): BookCard => {
    const mine = <
      T extends { bookId: string; book: { workId: string | null } },
    >(
      rows: T[],
    ) =>
      rows.find((r) => r.bookId === card.id) ??
      (workId ? rows.find((r) => r.book.workId === workId) : undefined);
    return {
      ...card,
      status: mine(shelf)?.status ?? null,
      rating: mine(reviews)?.rating ?? null,
    };
  });
}

function idList(raw: unknown, max: number) {
  return Array.isArray(raw)
    ? [...new Set(raw.filter((x): x is string => typeof x === "string"))].slice(
        0,
        max,
      )
    : [];
}

function validDay(raw: unknown) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || toISODay(d) !== raw ? null : raw;
}

function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function propose(
  ctx: ToolContext,
  kind: ActionKind,
  title: string,
  detail: string,
  params: Record<string, unknown>,
  book: BookCard | null,
  extras: Pick<ActionCard, "text" | "items" | "notice" | "isPublic"> = {},
) {
  const action: ActionCard = {
    id: randomUUID(),
    kind,
    title,
    detail,
    params,
    book,
    status: "pending",
    result: null,
    href: null,
    ...extras,
  };
  ctx.emit({ type: "action", action });
  return {
    status: "awaiting_user_confirmation",
    summary: ctx.shareData
      ? [title, detail, extras.notice].filter(Boolean).join(" — ")
      : `${kind}${book ? `: ${book.title}` : ""}`,
    note: "Um cartão com botão Confirmar apareceu para o usuário. Nada foi salvo ainda. Diga em uma frase o que vai acontecer quando ele confirmar.",
  };
}

const fail = (message: string) => ({ error: message });

const failFromAccount = (ctx: ToolContext, message: string) =>
  fail(
    ctx.shareData
      ? message
      : "Não deu para preparar esse cartão. Sugira ao leitor fazer isso pela página do livro.",
  );

async function reviewNotice(
  userId: string,
  bookId: string,
  text: string | null,
) {
  const found = await db.review.findMany({
    where: { userId, bookId: { in: await editionIds(bookId) } },
    orderBy: { updatedAt: "desc" },
    select: { bookId: true, rating: true, text: true },
  });
  const existing = found.find((r) => r.bookId === bookId) ?? found[0];
  if (!existing) return null;
  const now = `Sua nota de hoje é ${existing.rating.toLocaleString("pt-BR")} ★.`;
  if (!existing.text) return now;
  return text
    ? `${now} Este texto substitui a resenha que você já escreveu.`
    : `${now} O texto da sua resenha continua como está.`;
}

async function currentEntry(userId: string, bookId: string) {
  return db.userBook.findFirst({
    where: {
      userId,
      bookId: { in: await editionIds(bookId) },
      status: { not: null },
    },
    orderBy: { updatedAt: "desc" },
    select: { bookId: true, status: true, format: true },
  });
}

async function requireBook(id: unknown) {
  if (typeof id !== "string" || !id) return null;
  return (await loadForCard(id))?.card ?? null;
}

type Args = Record<string, unknown>;

export async function runTool(
  name: string,
  args: Args,
  ctx: ToolContext,
): Promise<unknown> {
  const { userId } = ctx;
  if (!ctx.shareData && ACCOUNT_TOOLS.has(name))
    return fail("O leitor não autorizou o uso dos dados da conta.");
  switch (name) {
    case "search_books": {
      const query = String(args.query ?? "").trim();
      if (query.length < 2) return fail("Busca curta demais.");
      const { works, google, degraded } = await searchCatalog(query, 6);
      if (degraded)
        return fail(
          "O catálogo de livros está fora do ar agora. Avise o leitor e sugira tentar mais tarde.",
        );
      const volumes = [
        ...works.map((w) => ({ v: w.main, editions: w.editions.length })),
        ...google.map((v) => ({ v, editions: 1 })),
      ]
        .slice(0, 6)
        .map(({ v, editions }) => {
          const authors = v.volumeInfo.authors ?? [];
          const keys = [v.volumeInfo.title, v.volumeInfo.olWorkTitle].flatMap(
            (t) => (t ? (keyOf(t, authors) ?? []) : []),
          );
          return { v, editions, keys };
        });
      const [known, shelf] = await Promise.all([
        db.book.findMany({
          where: {
            OR: [
              { id: { in: volumes.map((x) => x.v.id) } },
              {
                pageCount: { not: null },
                work: { key: { in: volumes.flatMap((x) => x.keys) } },
              },
            ],
          },
          take: 60,
          select: {
            id: true,
            pageCount: true,
            workId: true,
            work: { select: { key: true } },
          },
        }),
        ctx.shareData ? sharedShelf(ctx) : null,
      ]);
      return {
        results: volumes.map(({ v, editions, keys }) => {
          const own = known.find((b) => b.id === v.id);
          const sibling = known.find(
            (b) => b.pageCount && b.work && keys.includes(b.work.key),
          );
          return {
            id: v.id,
            title: v.volumeInfo.title,
            authors: cleanAuthors(v.volumeInfo.authors ?? []).slice(0, 3),
            year: v.volumeInfo.publishedDate?.slice(0, 4) ?? null,
            pages:
              v.volumeInfo.pageCount ??
              own?.pageCount ??
              sibling?.pageCount ??
              null,
            editions,
            ...(shelf
              ? {
                  my_status:
                    shelf.byId.get(v.id) ??
                    (own?.workId ? shelf.byWork.get(own.workId) : undefined) ??
                    keys
                      .map((k) => shelf.byKey.get(k))
                      .find((status) => status) ??
                    null,
                }
              : {}),
          };
        }),
      };
    }
    case "discover_books": {
      const max = typeof args.max_pages === "number" ? args.max_pages : null;
      const min = typeof args.min_pages === "number" ? args.min_pages : null;
      const language = typeof args.language === "string" ? args.language : null;
      const subject =
        typeof args.subject === "string"
          ? args.subject.trim().toLowerCase()
          : "";
      const like = `%${subject.replace(/[\\%_]/g, "\\$&")}%`;
      const filters = [
        Prisma.sql`b."hiddenAt" IS NULL`,
        max || min ? Prisma.sql`b."pageCount" >= ${min ?? 1}` : null,
        max ? Prisma.sql`b."pageCount" <= ${max}` : null,
        language ? Prisma.sql`b."language" LIKE ${`${language}%`}` : null,
        subject
          ? Prisma.sql`(array_to_string(b."categories", ' ') ILIKE ${like} OR b."description" ILIKE ${like})`
          : null,
      ].filter((f) => f != null);
      const rows = await db.$queryRaw<
        {
          id: string;
          title: string;
          authors: string[];
          pageCount: number | null;
          publishedDate: string | null;
          categories: string[] | null;
          workId: string | null;
        }[]
      >`
        SELECT b."id", b."title", b."authors", b."pageCount",
          b."publishedDate", b."categories", b."workId"
        FROM "Book" b
        LEFT JOIN (
          SELECT "bookId", count(*) AS readers FROM "UserBook" GROUP BY "bookId"
        ) s ON s."bookId" = b."id"
        WHERE ${Prisma.join(filters, " AND ")}
        ORDER BY s.readers DESC NULLS LAST, b."id"
        LIMIT 60`;
      const seen = new Set<string>();
      const picked = rows.filter((b) => {
        const key = b.workId ?? b.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return {
        books: picked.slice(0, 15).map((b) => ({
          id: b.id,
          title: b.title,
          authors: cleanAuthors(b.authors).slice(0, 2),
          pages: b.pageCount,
          year: b.publishedDate?.slice(0, 4) ?? null,
          categories: (b.categories ?? []).slice(0, 3),
        })),
        truncated: picked.length > 15,
        note: picked.length
          ? "Livros do catálogo do Trapiche. Você também pode sugerir outros e buscá-los por título."
          : subject
            ? "Nenhum livro com esse assunto anotado. Muitos livros do catálogo não têm assunto, então não diga que ele não existe aqui: sugira títulos pelo seu conhecimento e busque cada um com search_books."
            : "Nada no catálogo com esses filtros. Sugira títulos pelo seu conhecimento e busque cada um com search_books.",
      };
    }
    case "get_book": {
      const id = String(args.book_id ?? "");
      const book = await loadBook(id).catch((err) => {
        if (err instanceof UnavailableError) throw err;
        return null;
      });
      if (!book)
        return fail(
          "Livro não encontrado. Use search_books para achar o id certo.",
        );
      const ids = await editionIds(id);
      const [community, entry, quotes, review] = await Promise.all([
        db.review.aggregate({
          where: { bookId: { in: ids }, hiddenAt: null },
          _avg: { rating: true },
          _count: { rating: true },
        }),
        ctx.shareData
          ? db.userBook.findFirst({
              where: { userId, bookId: { in: ids } },
              orderBy: { updatedAt: "desc" },
              select: {
                status: true,
                currentPage: true,
                pageCount: true,
                format: true,
                progressPercent: true,
                liked: true,
                book: { select: { pageCount: true } },
              },
            })
          : null,
        ctx.shareData
          ? db.quote.count({ where: { userId, bookId: { in: ids } } })
          : 0,
        ctx.shareData
          ? db.review.findFirst({
              where: { userId, bookId: { in: ids } },
              select: { rating: true, text: true },
            })
          : null,
      ]);
      return {
        id,
        title: book.title,
        subtitle: book.subtitle,
        authors: cleanAuthors(book.authors),
        year: book.publishedDate?.slice(0, 4) ?? null,
        pages: book.pageCount,
        language: book.language,
        publisher: book.publisher,
        categories: book.categories.slice(0, 5),
        synopsis: clip(book.description, 1400),
        community: {
          average_rating: community._avg.rating
            ? Math.round(community._avg.rating * 10) / 10
            : null,
          ratings: community._count.rating,
        },
        me: entry
          ? {
              status: entry.status ? SHELF_LABEL[entry.status] : null,
              format: FORMAT_LABEL[entry.format],
              current_page: entry.currentPage,
              total_pages: pagesOf(entry, entry.book),
              percent: entry.progressPercent,
              liked: entry.liked,
              my_rating: review?.rating ?? null,
              my_review: clip(review?.text, 400),
              quotes_saved: quotes,
            }
          : null,
        url: `/book/${id}`,
      };
    }
    case "get_my_shelf": {
      const status = typeof args.status === "string" ? args.status : null;
      const query =
        typeof args.query === "string" ? args.query.toLowerCase() : null;
      const limit = Math.min(60, Math.max(1, Number(args.limit) || 30));
      const [items, tags] = await Promise.all([
        getEstante(userId, true),
        db.tag.findMany({
          where: { userId },
          select: { id: true, name: true },
        }),
      ]);
      const filtered = items.filter(
        (i) =>
          (!status || i.status === status) &&
          (!query ||
            `${i.book.title} ${i.book.author}`.toLowerCase().includes(query)),
      );
      const counts = Object.fromEntries(
        SHELF_STATUSES.map((s) => [
          s,
          items.filter((i) => i.status === s).length,
        ]),
      );
      return {
        totals: counts,
        matched: filtered.length,
        books: filtered.slice(0, limit).map((i) => ({
          id: i.book.id,
          title: i.book.title,
          author: i.book.author,
          pages: i.book.pages || null,
          status: SHELF_LABEL[i.status],
          rating: i.rating,
          progress_percent: i.progress,
          finished: i.finishedAt ? toISODay(new Date(i.finishedAt)) : null,
          tags: i.tags
            .map((t) => tags.find((x) => x.id === t)?.name)
            .filter(Boolean),
          lent_to: i.lentTo,
        })),
        truncated: filtered.length > limit,
      };
    }
    case "get_reading_now": {
      const rows = await getReadingNow(userId);
      return {
        reading: rows.map((r) => ({
          id: r.book.id,
          title: r.book.title,
          author: r.book.author,
          format: FORMAT_LABEL[r.format],
          progress: r.known ? `${r.progress}%` : r.short,
          started: r.started,
          expected_finish: r.expected,
        })),
      };
    }
    case "get_reading_stats": {
      const now = today();
      const year = Number(args.year) || now.getUTCFullYear();
      const month =
        typeof args.month === "number" && args.month >= 1 && args.month <= 12
          ? args.month
          : undefined;
      if (year < 1900 || year > now.getUTCFullYear())
        return fail("Ano inválido.");
      const [retro, stats, goal] = await Promise.all([
        getRetrospective(userId, year, month),
        getRetroStats(userId, year, month),
        getGoal(userId, year),
      ]);
      return {
        period: retro.label,
        totals: retro.totals,
        top_authors: retro.authors,
        top_genres: retro.genres,
        books: retro.books.slice(0, 40).map((b) => ({
          id: b.id,
          title: b.title,
          author: b.author,
          rating: b.rating,
        })),
        truncated: retro.books.length > 40,
        average_rating: stats.average,
        languages: stats.languages,
        formats: stats.formats,
        decades: stats.decades,
        average_pages: stats.averagePages,
        pages_by_month: stats.byMonth?.map((m) => ({
          month: m.month,
          pages: m.pages,
        })),
        goal: goal.target
          ? { target: goal.target, done: goal.done, pace: goal.pace }
          : null,
      };
    }
    case "get_my_reviews_and_quotes": {
      const bookId = typeof args.book_id === "string" ? args.book_id : null;
      const ids = bookId ? await editionIds(bookId) : null;
      const where = { userId, ...(ids ? { bookId: { in: ids } } : {}) };
      const [totalReviews, written, totalQuotes, reviews, quotes] =
        await Promise.all([
          db.review.count({ where }),
          db.review.count({ where: { ...where, text: { not: null } } }),
          db.quote.count({ where }),
          db.review.findMany({
            where,
            orderBy: { updatedAt: "desc" },
            take: 40,
            select: {
              rating: true,
              text: true,
              book: { select: { id: true, title: true, hiddenAt: true } },
            },
          }),
          db.quote.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 40,
            select: {
              text: true,
              page: true,
              book: { select: { id: true, title: true, hiddenAt: true } },
            },
          }),
        ]);
      return {
        total_ratings: totalReviews,
        total_with_text: written,
        total_quotes: totalQuotes,
        truncated: totalReviews > reviews.length || totalQuotes > quotes.length,
        reviews: reviews.map((r) => ({
          book_id: r.book.id,
          book: masked(r.book).title,
          rating: r.rating,
          text: clip(r.text, 500),
        })),
        quotes: quotes.map((q) => ({
          book_id: q.book.id,
          book: masked(q.book).title,
          page: q.page,
          text: clip(q.text, 400),
        })),
      };
    }
    case "get_recommendations": {
      const recs = await getRecommendations(userId, 10);
      return {
        recommendations: recs.map((r) => ({
          id: r.book.id,
          title: r.book.title,
          author: r.book.author,
          pages: r.book.pages || null,
          reason: r.reason,
        })),
      };
    }
    case "get_goals_challenges_loans": {
      const year = today().getUTCFullYear();
      const [goal, challenges, loans, lists] = await Promise.all([
        getGoal(userId, year),
        getChallenges(userId),
        getOpenLoans(userId),
        db.list.findMany({
          where: { members: { some: { userId } } },
          orderBy: { updatedAt: "desc" },
          take: 30,
          select: {
            id: true,
            title: true,
            visibility: true,
            ownerId: true,
            _count: { select: { items: true } },
          },
        }),
      ]);
      return {
        goal: { year, target: goal.target, done: goal.done, pace: goal.pace },
        challenges: challenges.map((c) => ({
          title: c.title,
          rule: `${c.target} livros ${c.detail}`,
          done: c.done,
          target: c.target,
          until: c.timeless ? null : c.endsAt,
          complete: c.complete,
        })),
        loans: loans.map((l) => ({
          book: l.book.title,
          person: l.person,
          since: l.lentAt,
          due: l.dueAt,
          overdue: l.overdue,
        })),
        lists: lists.map((l) => ({
          id: l.id,
          title: l.title,
          visibility: l.visibility,
          books: l._count.items,
          mine: l.ownerId === userId,
        })),
        truncated: lists.length === 30,
      };
    }
    case "show_books": {
      const ids = idList(args.book_ids, 8);
      if (!ids.length) return fail("Informe ids de livros.");
      const cards = await markedCards(userId, ids);
      if (!cards.length)
        return fail("Nenhum desses ids existe. Busque os livros antes.");
      ctx.emit({
        type: "books",
        title: typeof args.title === "string" ? clip(args.title, 60) : null,
        books: cards,
      });
      return {
        shown: cards.map((c) => ({
          id: c.id,
          title: c.title,
          author: c.author,
          pages: c.pages,
          year: c.year,
        })),
        missing: ids.length - cards.length,
      };
    }
    case "propose_shelf_status": {
      const book = await requireBook(args.book_id);
      if (!book) return fail("Livro não encontrado.");
      const status = args.status === "READING" ? "READING" : "WANT";
      const entry = await currentEntry(userId, book.id);
      if (entry?.status === status)
        return failFromAccount(
          ctx,
          `Esse livro já está como “${SHELF_LABEL[status]}”. Não precisa mudar nada.`,
        );
      return propose(
        ctx,
        "shelf_status",
        status === "READING" ? "Começar a ler" : "Colocar em “Quero ler”",
        entry?.status
          ? `${book.title} · hoje está como “${SHELF_LABEL[entry.status]}”`
          : book.title,
        { bookId: entry?.bookId ?? book.id, status },
        book,
      );
    }
    case "propose_finish_book": {
      const book = await requireBook(args.book_id);
      if (!book) return fail("Livro não encontrado.");
      const rating =
        typeof args.rating === "number"
          ? Math.round(args.rating * 2) / 2
          : null;
      if (rating != null && (rating < 0.5 || rating > 5))
        return fail("Nota inválida.");
      const finishedOn = validDay(args.finished_on) ?? toISODay(today());
      if (finishedOn > toISODay(today()))
        return fail("A data de término não pode ser no futuro.");
      const review =
        typeof args.review === "string"
          ? args.review.trim().slice(0, 5000) || null
          : null;
      if (review && rating == null)
        return fail(
          "Para guardar a resenha junto, preciso da nota (0,5 a 5). Pergunte ao leitor.",
        );
      const entry = await currentEntry(userId, book.id);
      return propose(
        ctx,
        "finish_book",
        entry?.status === "READ" ? "Registrar releitura" : "Marcar como lido",
        [
          book.title,
          `terminado em ${fmtDate(finishedOn)}`,
          rating ? `nota ${rating.toLocaleString("pt-BR")} ★` : null,
        ]
          .filter(Boolean)
          .join(" · "),
        { bookId: entry?.bookId ?? book.id, rating, review, finishedOn },
        book,
        rating
          ? {
              text: review,
              isPublic: true,
              notice: await reviewNotice(userId, book.id, review),
            }
          : {},
      );
    }
    case "propose_log_session": {
      const book = await requireBook(args.book_id);
      if (!book) return fail("Livro não encontrado.");
      const minutes = Number(args.minutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
        return fail("Minutos inválidos.");
      const date = validDay(args.date) ?? toISODay(today());
      if (date > toISODay(today()))
        return fail("A data não pode ser no futuro.");
      const entry = await currentEntry(userId, book.id);
      if (entry?.status !== "READING" && entry?.status !== "REREADING")
        return failFromAccount(
          ctx,
          "O livro não está como “Lendo”. Proponha antes propose_shelf_status com READING.",
        );
      const needs = {
        PRINT: "page_end",
        EBOOK: "percent_end",
        AUDIO: "audio_position_minutes",
      }[entry.format];
      if (typeof args[needs] !== "number")
        return failFromAccount(
          ctx,
          `Este livro está no formato ${FORMAT_LABEL[entry.format]}. Informe ${needs}.`,
        );
      const where =
        typeof args.percent_end === "number"
          ? `até ${args.percent_end}%`
          : typeof args.audio_position_minutes === "number"
            ? `até ${args.audio_position_minutes} min ouvidos`
            : typeof args.page_end === "number"
              ? `até a página ${args.page_end}`
              : null;
      if (!where)
        return fail("Informe page_end, percent_end ou audio_position_minutes.");
      return propose(
        ctx,
        "log_session",
        "Registrar leitura",
        `${book.title} · ${minutes} min · ${where} · ${fmtDate(date)}`,
        {
          bookId: entry.bookId,
          minutes,
          date,
          pageEnd: typeof args.page_end === "number" ? args.page_end : null,
          percentEnd:
            typeof args.percent_end === "number" ? args.percent_end : null,
          audioPosition:
            typeof args.audio_position_minutes === "number"
              ? args.audio_position_minutes
              : null,
        },
        book,
      );
    }
    case "propose_review": {
      const book = await requireBook(args.book_id);
      if (!book) return fail("Livro não encontrado.");
      const rating = Math.round(Number(args.rating) * 2) / 2;
      if (!(rating >= 0.5 && rating <= 5)) return fail("Nota inválida.");
      const text =
        typeof args.text === "string"
          ? args.text.trim().slice(0, 5000) || null
          : null;
      return propose(
        ctx,
        "review",
        "Salvar avaliação",
        `${book.title} · ${rating.toLocaleString("pt-BR")} ★`,
        { bookId: book.id, rating, text },
        book,
        {
          text,
          isPublic: true,
          notice: await reviewNotice(userId, book.id, text),
        },
      );
    }
    case "propose_quote": {
      const book = await requireBook(args.book_id);
      if (!book) return fail("Livro não encontrado.");
      const text = String(args.text ?? "").trim();
      if (!text) return fail("Trecho vazio.");
      if (text.length > 1200)
        return fail("Trecho longo demais para uma citação.");
      const page = typeof args.page === "number" ? args.page : null;
      if (page != null && (!Number.isInteger(page) || page < 1 || page > 20000))
        return fail("Página inválida.");
      return propose(
        ctx,
        "quote",
        "Guardar citação",
        `${book.title}${page ? `, p. ${page}` : ""}`,
        { bookId: book.id, text, page },
        book,
        { text, isPublic: true },
      );
    }
    case "propose_create_list": {
      const title = String(args.title ?? "")
        .trim()
        .slice(0, 100);
      if (!title) return fail("Dê um nome para a lista.");
      const cards = (await loadCards(idList(args.book_ids, 30))).map(
        (b) => b.card,
      );
      const visibility = args.visibility === "PRIVATE" ? "PRIVATE" : "PUBLIC";
      const note =
        typeof args.note === "string" ? args.note.trim().slice(0, 500) : "";
      return propose(
        ctx,
        "create_list",
        "Criar lista",
        `“${title}” · ${cards.length} ${cards.length === 1 ? "livro" : "livros"} · ${visibility === "PUBLIC" ? "pública" : "privada"}`,
        {
          title,
          note: note || null,
          visibility,
          bookIds: cards.map((c) => c.id),
        },
        cards[0] ?? null,
        {
          text: note || null,
          items: cards.map((c) => c.title),
          isPublic: visibility === "PUBLIC",
        },
      );
    }
    case "propose_add_to_list": {
      const list = await db.list.findFirst({
        where: {
          id: String(args.list_id ?? ""),
          members: { some: { userId } },
        },
        select: { id: true, title: true, visibility: true },
      });
      if (!list) return fail("Lista não encontrada entre as do usuário.");
      const cards = (await loadCards(idList(args.book_ids, 30))).map(
        (b) => b.card,
      );
      if (!cards.length) return fail("Nenhum livro válido.");
      return propose(
        ctx,
        "add_to_list",
        `Adicionar à lista “${list.title}”`,
        `${cards.length} ${cards.length === 1 ? "livro" : "livros"}`,
        { listId: list.id, bookIds: cards.map((c) => c.id) },
        cards[0],
        {
          items: cards.map((c) => c.title),
          isPublic: list.visibility === "PUBLIC",
        },
      );
    }
    case "propose_goal": {
      const year = Number(args.year);
      const target = Number(args.target);
      if (!Number.isInteger(target) || target < 1 || target > 1000)
        return fail("Meta inválida. Use de 1 a 1000 livros.");
      const thisYear = today().getUTCFullYear();
      if (!Number.isInteger(year) || Math.abs(year - thisYear) > 1)
        return fail(
          `Só dá para definir a meta de ${thisYear - 1} a ${thisYear + 1}.`,
        );
      return propose(
        ctx,
        "goal",
        "Definir meta anual",
        `${target} livros em ${year}`,
        { year, target },
        null,
      );
    }
    case "propose_challenge": {
      const kind = String(
        args.kind ?? "ANY",
      ) as (typeof CHALLENGE_KINDS)[number];
      if (!CHALLENGE_KINDS.includes(kind) || kind === "TAG")
        return fail("Tipo inválido.");
      const target = Number(args.target);
      const startsOn = validDay(args.starts_on);
      const endsOn = validDay(args.ends_on);
      if (!startsOn || !endsOn) return fail("Datas inválidas.");
      const length = daysBetween(dayFromISO(startsOn), dayFromISO(endsOn));
      if (length < 0) return fail("O fim precisa ser depois do início.");
      if (length > 3 * 366)
        return fail("O desafio pode durar no máximo 3 anos.");
      if (!Number.isInteger(target) || target < 1 || target > 500)
        return fail("A meta precisa ser de 1 a 500 livros.");
      const title = String(args.title ?? "")
        .trim()
        .slice(0, 80);
      if (!title) return fail("Dê um nome para o desafio.");
      const value =
        ["AUTHOR", "LANGUAGE", "FORMAT"].includes(kind) &&
        typeof args.value === "string"
          ? args.value.trim()
          : null;
      if (kind === "AUTHOR" && (!value || value.length > 120))
        return fail("Informe o nome do autor em value.");
      if (kind === "LANGUAGE" && !(value && Object.hasOwn(LANGUAGES, value)))
        return fail("Em value, use pt, en, es ou fr.");
      if (kind === "FORMAT" && !(value && Object.hasOwn(FORMATS, value)))
        return fail("Em value, use PRINT, EBOOK ou AUDIO.");
      return propose(
        ctx,
        "challenge",
        "Criar desafio",
        `“${title}” · ${target} livros ${describeChallenge(kind, value)} · ${isTimeless({ title, kind, value }) ? "sem prazo" : `de ${fmtDate(startsOn)} a ${fmtDate(endsOn)}`}`,
        { title, kind, value, target, startsAt: startsOn, endsAt: endsOn },
        null,
      );
    }
    case "propose_loan": {
      const book = await requireBook(args.book_id);
      if (!book) return fail("Livro não encontrado.");
      const person = String(args.person ?? "")
        .trim()
        .slice(0, 80);
      if (!person) return fail("Diga com quem está.");
      const open = await db.loan.findFirst({
        where: {
          userId,
          bookId: { in: await editionIds(book.id) },
          returnedAt: null,
        },
        select: { person: true },
      });
      if (open)
        return failFromAccount(
          ctx,
          `Esse livro já está emprestado para ${open.person}.`,
        );
      const dueOn = validDay(args.due_on);
      if (dueOn && dueOn < toISODay(today()))
        return fail("A devolução não pode ser no passado.");
      return propose(
        ctx,
        "loan",
        "Anotar empréstimo",
        `${book.title} com ${person}${dueOn ? ` · devolver até ${fmtDate(dueOn)}` : ""}`,
        { bookId: book.id, person, dueAt: dueOn },
        book,
      );
    }
    default:
      return fail(`Ferramenta desconhecida: ${name}`);
  }
}
