"use server";

import { isGoogleBook } from "../book-source";
import { ensureBook } from "../books";
import { db } from "../db";
import { HIDDEN_BOOK } from "../hidden-books";
import { findIsbndbBook, isIsbndbId } from "../isbndb";
import { cleanAuthor, legacyWorkKeys, sameTitle, workKey } from "../editions";
import {
  MANUAL_DAILY_LIMIT,
  isManualId,
  newManualId,
  parseBookFields,
  parseIsbn,
  textField,
} from "../manual-books";
import { editionIdByIsbn } from "../open-library";
import { canEditManualBook } from "../queries/manual-books";
import { isAdmin } from "../queries/reports";
import { revalidate } from "../revalidate";
import { expireBooks } from "../cache-tags";
import { linkWork } from "../works";
import { fail, throttle, withUser } from "./result";

export interface BookEdit {
  title: string;
  subtitle?: string;
  authors: string;
  publisher?: string;
  publishedDate?: string;
  pageCount?: number | string | null;
  language?: string;
  description?: string;
  coverUrl?: string;
}

export interface ManualBookInput {
  title: string;
  subtitle?: string;
  authors: string;
  publisher?: string;
  publishedDate?: string;
  pageCount?: number | string | null;
  language?: string;
  isbn?: string;
}

async function relinkWork(bookId: string) {
  if (!isManualId(bookId)) return;
  const book = await db.book.update({
    where: { id: bookId },
    data: { workId: null },
  });
  await linkWork(book).catch(() => null);
}

export async function updateBookData(bookId: string, input: BookEdit) {
  return withUser(async (userId) => {
    if (!(await isAdmin(userId))) fail("Sem permissão.", "forbidden");
    if (isGoogleBook(bookId))
      fail(
        "Livros do Google Books não podem ser editados. Troque para a edição do Open Library.",
      );
    const exists =
      (await db.book.findUnique({
        where: { id: bookId },
        select: { coverUrl: true },
      })) ?? (isIsbndbId(bookId) ? await ensureBook(bookId) : null);
    if (!exists) fail("Livro não encontrado.");

    const fields = parseBookFields(input);
    const coverUrl = textField(input.coverUrl, 500, "Capa");
    if (
      coverUrl &&
      coverUrl !== exists.coverUrl &&
      !/^https:\/\/covers\.openlibrary\.org\/b\//.test(coverUrl)
    )
      fail(
        "Use uma capa do Open Library (https://covers.openlibrary.org/b/…).",
      );
    const description = String(input.description ?? "").trim() || null;
    if (description && description.length > 8000)
      fail("Sinopse: no máximo 8000 caracteres.");

    await db.book.update({
      where: { id: bookId },
      data: {
        ...fields,
        description,
        coverUrl,
        curatedAt: new Date(),
        curatedById: userId,
      },
    });
    await expireBooks([bookId]);
    await relinkWork(bookId);
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function releaseBookCuration(bookId: string) {
  return withUser(async (userId) => {
    if (!(await isAdmin(userId))) fail("Sem permissão.", "forbidden");
    await db.book.update({
      where: { id: bookId },
      data: { curatedAt: null, curatedById: null, syncedAt: new Date(0) },
    });
    await expireBooks([bookId]);
    revalidate();
  });
}

export async function createManualBook(input: ManualBookInput) {
  return withUser(async (userId) => {
    const fields = parseBookFields(input);
    const { isbn13, isbn10 } = parseIsbn(input.isbn);

    if (isbn13) {
      const stored = await db.book.findFirst({
        where: { OR: [{ isbn13 }, ...(isbn10 ? [{ isbn10 }] : [])] },
        orderBy: [
          { hiddenAt: { sort: "asc", nulls: "first" } },
          { createdAt: "asc" },
        ],
        select: { id: true, hiddenAt: true },
      });
      if (stored?.hiddenAt) fail(HIDDEN_BOOK, "not_found");
      if (stored) return { id: stored.id, existing: true };
      const isbndb = await findIsbndbBook(isbn13).catch(() => null);
      const knownId =
        isbndb && sameTitle(isbndb.volumeInfo.title, fields.title)
          ? isbndb.id
          : await editionIdByIsbn(isbn13, fields.title).catch(() => null);
      const known = knownId
        ? await ensureBook(knownId).catch(() => null)
        : null;
      if (known) return { id: known.id, existing: true };
    }

    const author = cleanAuthor(fields.authors[0]);
    const keys = [
      workKey(fields.title, author),
      ...legacyWorkKeys(fields.title, author).same,
    ];
    const mine = await db.book.findFirst({
      where: { addedById: userId, work: { key: { in: keys } } },
      select: { id: true, hiddenAt: true },
    });
    if (mine?.hiddenAt) fail(HIDDEN_BOOK, "not_found");
    if (mine) return { id: mine.id, existing: true };

    await throttle(userId, "manual-book", MANUAL_DAILY_LIMIT, 86_400_000);
    const book = await db.book.create({
      data: { id: newManualId(), ...fields, isbn13, isbn10, addedById: userId },
    });
    await linkWork(book).catch(() => null);
    revalidate();
    return { id: book.id, existing: false };
  });
}

export async function updateManualBook(bookId: string, input: ManualBookInput) {
  return withUser(async (userId) => {
    if (!(await canEditManualBook(bookId, userId)))
      fail(
        "Outros leitores já usam este livro. Peça a correção pelo link “Dados errados?”.",
      );
    const fields = parseBookFields(input);
    const { isbn13, isbn10 } = parseIsbn(input.isbn);
    if (isbn13) {
      const clash = await db.book.count({
        where: { isbn13, id: { not: bookId } },
      });
      if (clash) fail("Já existe um livro com esse ISBN no Trapiche.");
    }
    await db.book.update({
      where: { id: bookId },
      data: { ...fields, isbn13, isbn10 },
    });
    await expireBooks([bookId]);
    await relinkWork(bookId);
    await expireBooks([bookId]);
    revalidate();
  });
}
