"use server";

import { revalidate } from "../revalidate";
import { expireBooks, expireSeries, expireSeriesOfWork } from "../cache-tags";
import { db } from "../db";
import { ensureBook } from "../books";
import { linkWork } from "../works";
import { placeInSeries } from "../series";
import { fail, withUser } from "./result";
import { isAdmin } from "../queries/reports";

async function adminWork(userId: string, bookId: string) {
  if (!(await isAdmin(userId))) fail("Sem permissão.", "forbidden");
  const book = await ensureBook(bookId);
  const workId = await linkWork(book);
  if (!workId) fail("Esse livro ainda não tem uma obra vinculada.");
  return workId;
}

async function pagesOfSeries(workId: string) {
  const series = await db.series.findMany({
    where: { works: { some: { workId } } },
    select: {
      slug: true,
      works: {
        select: { work: { select: { books: { select: { id: true } } } } },
      },
    },
  });
  return {
    slugs: series.map((s) => s.slug),
    bookIds: series.flatMap((s) =>
      s.works.flatMap((w) => w.work.books.map((b) => b.id)),
    ),
  };
}

export async function setBookSeries(
  bookId: string,
  input: { name: string; position: number | string; description?: string },
) {
  return withUser(async (userId) => {
    const workId = await adminWork(userId, bookId);
    const name = String(input.name ?? "")
      .replace(/\s+/g, " ")
      .trim();
    if (name.length < 2 || name.length > 120)
      fail("O nome da série precisa ter de 2 a 120 caracteres.");
    const position = Number(String(input.position).replace(",", "."));
    if (!Number.isFinite(position) || position <= 0 || position > 999)
      fail("Informe a posição do livro na série (ex.: 1, 2, 2.5).");
    const description = String(input.description ?? "").trim();
    if (description.length > 1000)
      fail("A descrição pode ter no máximo 1000 caracteres.");
    const before = await pagesOfSeries(workId);
    const series = await placeInSeries(workId, name, position, {
      name,
      ...(input.description !== undefined && {
        description: description || null,
      }),
    });
    expireSeries(before.slugs);
    await expireSeriesOfWork(workId);
    await expireBooks([bookId, ...before.bookIds]);
    revalidate();
    return { slug: series.slug };
  });
}

export async function removeBookFromSeries(bookId: string) {
  return withUser(async (userId) => {
    const workId = await adminWork(userId, bookId);
    const before = await pagesOfSeries(workId);
    await db.$transaction([
      db.seriesWork.deleteMany({ where: { workId } }),
      db.series.deleteMany({ where: { works: { none: {} } } }),
    ]);
    expireSeries(before.slugs);
    await expireBooks([bookId, ...before.bookIds]);
    revalidate();
  });
}
