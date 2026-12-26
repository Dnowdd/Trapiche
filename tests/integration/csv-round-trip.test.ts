import { expect, it, vi } from "vitest";
import { testDb } from "./setup";

vi.mock("@/lib/open-library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/open-library")>()),
  editionIdByIsbn: async (isbn: string) =>
    (await testDb.book.findFirst({ where: { isbn13: isbn } }))?.id ?? null,
  searchOpenLibrary: async () => [],
}));
vi.mock("@/lib/google-books", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/google-books")>()),
  fetchVolumes: async () => [],
}));

const { GET } = await import("@/app/api/me/export.csv/route");
const { processImport, startImport } = await import("@/lib/actions/import");

const userId = "user-test";

async function snapshot() {
  const [shelf, readings, reviews] = await Promise.all([
    testDb.userBook.findMany({
      orderBy: { bookId: "asc" },
      select: {
        bookId: true,
        status: true,
        tags: {
          select: { tag: { select: { name: true } } },
          orderBy: { tag: { name: "asc" } },
        },
      },
    }),
    testDb.reading.findMany({
      orderBy: { bookId: "asc" },
      select: {
        bookId: true,
        status: true,
        endedAt: true,
        endPrecision: true,
      },
    }),
    testDb.review.findMany({
      orderBy: { bookId: "asc" },
      select: { bookId: true, rating: true, text: true, spoiler: true },
    }),
  ]);
  return { shelf, readings, reviews };
}

it("brings back the same shelf after exporting, clearing and importing", async () => {
  const books = [
    { title: "=Fórmula", at: "2021-01-01", precision: "YEAR" },
    { title: "Mês só", at: "2022-05-01", precision: "MONTH" },
    { title: "Dia certo", at: "2024-03-10", precision: "DAY" },
  ] as const;
  const tag = await testDb.tag.create({
    data: { userId, name: "clube do livro", color: "#433e12" },
  });
  for (const [i, { title, at, precision }] of books.entries()) {
    const bookId = `b${i}`;
    await testDb.book.create({
      data: {
        id: bookId,
        title,
        authors: ["-Autora"],
        isbn13: `978000000000${i}`,
      },
    });
    await testDb.userBook.create({
      data: {
        userId,
        bookId,
        status: "READ",
        tags: { create: { tagId: tag.id } },
      },
    });
    await testDb.reading.create({
      data: {
        userId,
        bookId,
        number: 1,
        status: "FINISHED",
        endedAt: new Date(at),
        endPrecision: precision,
      },
    });
    await testDb.review.create({
      data: {
        userId,
        bookId,
        rating: 5 - i,
        text: i ? "+ do que eu esperava\nmesmo" : "@ela morre no fim",
        spoiler: i === 0,
      },
    });
  }
  const before = await snapshot();

  const form = new FormData();
  form.set("file", new File([await (await GET()).text()], "trapiche.csv"));
  await testDb.review.deleteMany();
  await testDb.reading.deleteMany();
  await testDb.userBook.deleteMany();

  const started = await startImport(form);
  if (!started.ok) throw new Error(started.error);
  await processImport(started.data!.id);
  const end = await processImport(started.data!.id);
  expect(end.ok && end.data).toMatchObject({ status: "DONE", imported: 3 });
  expect(await snapshot()).toEqual(before);
  expect(await testDb.tag.count()).toBe(1);
});
