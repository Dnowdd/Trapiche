"use server";

import { expireBooks } from "../cache-tags";
import { parsePartialISO } from "../dates";
import { db } from "../db";
import { fail, withUser } from "./result";
import { decodeCsv, mapRows, parseCsv } from "../import/csv";
import { BATCH_SIZE, processRow, SPOILER_MARK } from "../import/process";
import { getImportState } from "../queries/import";
import { rateLimited } from "../rate-limit";
import { lockUser } from "../shelf";

const MAX_FILE_BYTES = 3.5 * 1024 * 1024;

export async function startImport(form: FormData) {
  return withUser(async (userId) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0)
      fail("Escolha o arquivo CSV exportado.");
    if (file.size > MAX_FILE_BYTES)
      fail("O arquivo passou de 3,5 MB. Divida em partes menores.");
    const running = await db.importJob.findFirst({
      where: { userId, status: "RUNNING" },
      select: { id: true },
    });
    if (running)
      fail(
        "Você já tem uma importação em andamento. Recarregue a página para acompanhar.",
      );
    if (await rateLimited(`import:${userId}`, 5, 3600_000))
      fail("Muitas importações seguidas. Tente de novo em uma hora.");

    const { source, rows, missingTitle } = mapRows(
      parseCsv(decodeCsv(new Uint8Array(await file.arrayBuffer()))),
      file.name,
    );
    if (missingTitle)
      fail(
        "Não achamos a coluna de título. Use o modelo ou um export do Goodreads.",
      );
    if (!rows.length) fail("O arquivo não tem nenhum livro.");

    const job = await db.importJob.create({
      data: {
        userId,
        source,
        fileName: file.name.slice(0, 120),
        total: rows.length,
        rows: {
          createMany: {
            data: rows.map(({ dateRead, spoiler, ...row }, index) => {
              const read = dateRead ? parsePartialISO(dateRead) : null;
              return {
                ...row,
                index,
                error: spoiler ? SPOILER_MARK : null,
                dateRead: read?.date,
                datePrecision: read?.precision,
              };
            }),
          },
        },
      },
      select: { id: true },
    });
    return getImportState(userId, job.id);
  });
}

export async function processImport(jobId: string, after = -1) {
  return withUser(async (userId) => {
    const job = await db.importJob.findFirst({
      where: { id: jobId, userId },
      select: { id: true, status: true },
    });
    if (!job) fail("Importação não encontrada.", "not_found");
    let next = -1;
    let unavailable = false;
    if (job.status === "RUNNING") {
      const from = Number.isInteger(after) ? after : -1;
      const pending = { jobId, status: "PENDING" as const };
      const rows = await db.importRow.findMany({
        where: { ...pending, index: { gt: from } },
        orderBy: { index: "asc" },
        take: BATCH_SIZE,
      });
      if (rows.length) {
        const outcomes = await Promise.all(
          rows.map((row) => processRow(userId, row)),
        );
        next = rows.at(-1)!.index;
        unavailable = outcomes.every((o) => o.unavailable);
        await expireBooks(outcomes.map((o) => o.reviewedBookId));
      } else if (await db.importRow.count({ where: pending }))
        unavailable = true;
      else
        await db.importJob.updateMany({
          where: { id: jobId, status: "RUNNING" },
          data: { status: "DONE", finishedAt: new Date() },
        });
    }
    const state = await getImportState(userId, jobId);
    return state && { ...state, next, unavailable };
  });
}

export async function retryNotFound(jobId: string) {
  return withUser(async (userId) => {
    if (await rateLimited(`import-retry:${userId}`, 20, 3600_000))
      fail("Muitas tentativas seguidas. Tente de novo em uma hora.");
    await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const running = await tx.importJob.count({
        where: { userId, status: "RUNNING" },
      });
      if (running) fail("Você já tem uma importação em andamento.");
      const rows = await tx.importRow.updateMany({
        where: {
          jobId,
          status: "NOT_FOUND",
          job: { userId, status: "DONE" },
        },
        data: { status: "PENDING" },
      });
      if (!rows.count) fail("Não há livros para tentar de novo.");
      await tx.importJob.update({
        where: { id: jobId },
        data: { status: "RUNNING", finishedAt: null },
      });
    });
    return getImportState(userId, jobId);
  });
}

export async function cancelImport(jobId: string) {
  return withUser(async (userId) => {
    await db.importJob.updateMany({
      where: { id: jobId, userId, status: "RUNNING" },
      data: { status: "CANCELED", finishedAt: new Date() },
    });
    return getImportState(userId, jobId);
  });
}
