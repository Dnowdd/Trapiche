import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnavailableError } from "@/lib/action-error";
import type { GoogleBooksVolume } from "@/lib/types/book";
import { expiredTags, testDb, viewer } from "./setup";

const catalog = {
  down: new Set<string>(),
  isbn: new Map<string, string>(),
  openLibrary: [] as GoogleBooksVolume[],
  cbl: null as GoogleBooksVolume | null,
  google: [] as GoogleBooksVolume[],
};

const guard = (source: string) => {
  if (catalog.down.has(source)) throw new UnavailableError(source);
};

vi.mock("@/lib/open-library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/open-library")>()),
  editionIdByIsbn: async (isbn: string) => {
    guard("open-library");
    return catalog.isbn.get(isbn) ?? null;
  },
  searchOpenLibrary: async () => {
    guard("open-library");
    return catalog.openLibrary;
  },
}));
vi.mock("@/lib/cbl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/cbl")>()),
  findCblBook: async () => {
    guard("cbl");
    return catalog.cbl;
  },
}));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  rateLimited: async () => false,
}));
vi.mock("@/lib/google-books", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/google-books")>()),
  fetchVolumes: async () => {
    guard("google");
    return catalog.google;
  },
}));

const { cancelImport, processImport, retryNotFound, startImport } =
  await import("@/lib/actions/import");
const { applyRow, matchBook } = await import("@/lib/import/process");
const { lockUser } = await import("@/lib/shelf");

const USER = "user-test";

const volume = (
  id: string,
  title: string,
  authors: string[],
  more: Partial<GoogleBooksVolume["volumeInfo"]> = {},
) => ({ id, volumeInfo: { title, authors, ...more } }) as GoogleBooksVolume;

beforeEach(() => {
  catalog.down.clear();
  catalog.isbn = new Map([["9788535908770", "book-1"]]);
  catalog.openLibrary = [];
  catalog.cbl = null;
  catalog.google = [];
});

async function start(content: string | Uint8Array<ArrayBuffer>) {
  const form = new FormData();
  form.set("file", new File([content], "livros.csv"));
  const res = await startImport(form);
  if (!res.ok || !res.data) throw new Error(JSON.stringify(res));
  return res.data.id;
}

async function step(jobId: string, after?: number) {
  const res = await processImport(jobId, after);
  if (!res.ok || !res.data) throw new Error(JSON.stringify(res));
  return res.data;
}

const rowsOf = (jobId: string) =>
  testDb.importRow.findMany({ where: { jobId }, orderBy: { index: "asc" } });

const HEADER = "titulo;autor;isbn;estante;nota;lido em;resenha;tags";
const KNOWN = "Tudo é rio;Carla Madeira;9788535908770";

describe("catalog outage", () => {
  it("keeps rows pending and signals it instead of marking not found", async () => {
    catalog.down.add("open-library").add("google");
    const jobId = await start(`${HEADER}\n${KNOWN};lido;4;;;`);
    const state = await step(jobId);
    expect(state).toMatchObject({
      status: "RUNNING",
      unavailable: true,
      notFound: 0,
      failed: 0,
      done: 0,
    });
    expect((await rowsOf(jobId))[0].status).toBe("PENDING");

    catalog.down.clear();
    expect(await step(jobId)).toMatchObject({ imported: 1 });
    expect(await step(jobId)).toMatchObject({ status: "DONE" });
  });

  it("does not trust an empty answer while Open Library is down", async () => {
    catalog.down.add("open-library");
    await expect(
      matchBook({ title: "Livro raro", author: null, isbn: null }),
    ).rejects.toBeInstanceOf(UnavailableError);
    catalog.down.clear();
    catalog.openLibrary = [volume("OL1M", "Livro raro", ["Alguém"])];
    expect(
      await matchBook({ title: "Livro raro", author: null, isbn: null }),
    ).toBe("OL1M");
  });

  it("finishes without Google and lets the reader retry what was missing", async () => {
    catalog.down.add("google");
    const jobId = await start(`${HEADER}\n${KNOWN};;;;;\nRaro;X;;;;;;`);
    expect(await step(jobId)).toMatchObject({
      unavailable: false,
      imported: 1,
      notFound: 1,
    });
    expect(await step(jobId)).toMatchObject({ status: "DONE" });
    expect((await retryNotFound(jobId)).ok).toBe(true);
  });

  it("moves past rows it could not resolve and comes back to them", async () => {
    catalog.down.add("open-library");
    const missing = Array.from({ length: 6 }, (_, i) => `Raro ${i};X;;;;;;`);
    const jobId = await start([HEADER, ...missing, `${KNOWN};;;;;`].join("\n"));
    const first = await step(jobId);
    expect(first).toMatchObject({ unavailable: true, next: 5 });
    catalog.down.clear();
    const second = await step(jobId, first.next);
    catalog.down.add("open-library");
    expect(second).toMatchObject({ unavailable: false, imported: 1 });
    const third = await step(jobId, second.next);
    expect(third).toMatchObject({
      status: "RUNNING",
      unavailable: true,
      next: -1,
      done: 1,
    });
  });
});

describe("retry of rows not found", () => {
  it("puts them back in the queue", async () => {
    const jobId = await start(
      `${HEADER}\nOutro nome;;9780000000002;lido;;;;\n${KNOWN};lido;;;;`,
    );
    await step(jobId);
    expect(await step(jobId)).toMatchObject({ status: "DONE", notFound: 1 });

    catalog.isbn.set("9780000000002", "book-2");
    await testDb.book.create({
      data: { id: "book-2", title: "Outro nome", authors: ["Alguém"] },
    });
    viewer.id = "someone-else";
    expect((await retryNotFound(jobId)).ok).toBe(false);
    viewer.id = USER;
    const retried = await retryNotFound(jobId);
    expect(retried.ok && retried.data).toMatchObject({
      status: "RUNNING",
      notFound: 0,
      done: 1,
    });
    await step(jobId);
    expect(await step(jobId)).toMatchObject({
      status: "DONE",
      imported: 2,
      notFound: 0,
    });
    expect((await retryNotFound(jobId)).ok).toBe(false);
  });

  it("waits for the running import to end", async () => {
    const jobId = await start(`${HEADER}\nSumido;;;;;;;`);
    await step(jobId);
    await step(jobId);
    await start(`${HEADER}\n${KNOWN};lido;;;;`);
    const res = await retryNotFound(jobId);
    expect(res).toMatchObject({ ok: false });
    expect((await rowsOf(jobId))[0].status).toBe("NOT_FOUND");
  });
});

describe("concurrent imports", () => {
  const counts = async () => ({
    readings: await testDb.reading.count(),
    reviews: await testDb.review.count(),
    shelf: await testDb.userBook.count(),
    tags: await testDb.tag.count(),
  });
  const ONE = { readings: 1, reviews: 1, shelf: 1, tags: 1 };

  it("applies the same row once when two tabs process it", async () => {
    const jobId = await start(`${HEADER}\n${KNOWN};lido;4;2024;Lindo;ficção`);
    const [row] = await rowsOf(jobId);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => applyRow(USER, row, "book-1")),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await counts()).toEqual(ONE);
    expect((await rowsOf(jobId))[0].status).toBe("IMPORTED");
  });

  it("does not shelve two editions of one work from the same batch", async () => {
    const work = await testDb.work.create({
      data: { key: "rio tudo|madeira", title: "Tudo é rio" },
    });
    await testDb.book.update({
      where: { id: "book-1" },
      data: { workId: work.id },
    });
    await testDb.book.create({
      data: {
        id: "book-2",
        title: "Tudo é rio",
        authors: ["Carla Madeira"],
        workId: work.id,
      },
    });
    catalog.isbn.set("9780000000002", "book-2");
    const jobId = await start(
      `${HEADER}\n${KNOWN};lido;4;2024;;ficção\nTudo é rio;Carla Madeira;9780000000002;lido;5;2023;;ficção`,
    );
    expect(await step(jobId)).toMatchObject({ imported: 1, skipped: 1 });
    expect(await counts()).toEqual(ONE);
  });

  it("does not let a late tab overwrite an imported row or a canceled job", async () => {
    const jobId = await start(`${HEADER}\n${KNOWN};lido;4;2024;;`);
    const [row] = await rowsOf(jobId);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const blocker = testDb.$transaction(async (tx) => {
      await lockUser(tx, USER);
      await held;
    });
    const applying = applyRow(USER, row, "book-1");
    await cancelImport(jobId);
    release();
    await blocker;
    expect(await applying).toBeNull();
    expect((await counts()).shelf).toBe(0);
    expect((await rowsOf(jobId))[0].status).toBe("PENDING");
  });
});

describe("what a row carries", () => {
  it("keeps the precision of the reading date", async () => {
    for (const [id, isbn] of [
      ["book-2", "9780000000002"],
      ["book-3", "9780000000003"],
    ]) {
      catalog.isbn.set(isbn, id);
      await testDb.book.create({ data: { id, title: id, authors: ["A"] } });
    }
    const jobId = await start(
      `${HEADER}\n${KNOWN};lido;;2020;;\nbook-2;;9780000000002;lido;;03/2021;;\nbook-3;;9780000000003;lido;;31/12/2099;;`,
    );
    await step(jobId);
    const readings = await testDb.reading.findMany({
      orderBy: { bookId: "asc" },
    });
    expect(
      readings.map((r) => [
        r.endedAt?.toISOString().slice(0, 10) ?? null,
        r.endPrecision,
      ]),
    ).toEqual([
      ["2020-01-01", "YEAR"],
      ["2021-03-01", "MONTH"],
      [null, "DAY"],
    ]);
  });

  it("reads a Windows-1252 file", async () => {
    const bytes = Buffer.from(
      `Título;Autor;ISBN;Situação\n${KNOWN};Concluído`,
      "latin1",
    );
    const jobId = await start(new Uint8Array(bytes));
    expect((await rowsOf(jobId))[0]).toMatchObject({
      title: "Tudo é rio",
      shelf: "READ",
    });
  });

  it("counts the reviews left out for having no rating", async () => {
    const jobId = await start(`${HEADER}\n${KNOWN};lido;;;Belo livro;`);
    await step(jobId);
    expect(await step(jobId)).toMatchObject({
      status: "DONE",
      imported: 1,
      unratedReviews: 1,
    });
    expect(await testDb.review.count()).toBe(0);
  });

  it("accepts a full file of 5,000 rows", async () => {
    const jobId = await start(
      `${HEADER}\n${"Livro;Autora;;lido;5;2024;Bom;ficção\n".repeat(5001)}`,
    );
    expect(await testDb.importRow.count({ where: { jobId } })).toBe(5000);
  });

  it("expires the public page only of books that got a rating", async () => {
    await testDb.book.create({
      data: { id: "book-2", title: "Outro", authors: ["Alguém"] },
    });
    catalog.isbn.set("9780000000002", "book-2");
    const jobId = await start(
      `${HEADER}\n${KNOWN};lido;4;;;\nOutro;;9780000000002;lido;;;;`,
    );
    await step(jobId);
    expect(expiredTags).toContain("book:book-1");
    expect(expiredTags).not.toContain("book:book-2");
  });
});

describe("matchBook", () => {
  const tolkien = ["J. R. R. Tolkien"];
  const king = {
    title: "O Senhor dos Anéis: O Retorno do Rei",
    author: "J.R.R. Tolkien",
    isbn: null,
  };

  it("prefers the exact title over a shorter one that comes first", async () => {
    catalog.openLibrary = [
      volume("OL1M", "O Senhor dos Anéis", tolkien),
      volume("OL2M", "O Senhor dos Anéis - O Retorno do Rei", tolkien),
    ];
    expect(await matchBook(king)).toBe("OL2M");
  });

  it("prefers the exact title over a longer one", async () => {
    catalog.openLibrary = [
      volume("OL1M", "Duna: a casa Atreides", ["Frank Herbert"]),
      volume("OL2M", "Duna", ["Frank Herbert"]),
    ];
    expect(
      await matchBook({ title: "Duna", author: "Frank Herbert", isbn: null }),
    ).toBe("OL2M");
  });

  it("never settles for the series title", async () => {
    catalog.openLibrary = [volume("OL1M", "O Senhor dos Anéis", tolkien)];
    catalog.google = [volume("g1", "O Senhor dos Anéis", tolkien)];
    expect(await matchBook(king)).toBeNull();
  });

  it("does not mix volumes", async () => {
    catalog.openLibrary = [
      volume("OL1M", "Berserk (Vol. 2)", ["Kentaro Miura"]),
      volume("OL2M", "Berserk", ["Kentaro Miura"]),
    ];
    const row = { author: "Kentaro Miura", isbn: null };
    expect(await matchBook({ ...row, title: "Berserk, Vol. 1" })).toBeNull();
    expect(await matchBook({ ...row, title: "Berserk" })).toBe("OL2M");
  });

  it("accepts subtitles and generic words", async () => {
    catalog.openLibrary = [
      volume("OL1M", "Menino de engenho", ["José Lins do Rego"]),
    ];
    const row = { author: null, isbn: null };
    expect(
      await matchBook({ ...row, title: "MENINO DE ENGENHO: romance" }),
    ).toBe("OL1M");
    catalog.openLibrary = [];
    catalog.google = [
      volume("g1", "Sapiens", ["Yuval Noah Harari"], {
        subtitle: "Uma breve história da humanidade",
      }),
    ];
    expect(
      await matchBook({
        ...row,
        title: "Sapiens: uma breve história da humanidade",
      }),
    ).toBe("g1");
  });

  it("uses the CBL for the ISBN and survives when it is down", async () => {
    const row = {
      title: "Torto arado",
      author: "Itamar Vieira Junior",
      isbn: "9786580309313",
    };
    const authors = ["Itamar Vieira Junior"];
    catalog.cbl = volume("CBL9786580309313", "Torto arado", authors);
    catalog.google = [volume("g1", "Torto arado", authors)];
    expect(await matchBook(row)).toBe("CBL9786580309313");
    expect(await matchBook({ ...row, title: "Outro livro" })).toBeNull();
    catalog.down.add("cbl");
    expect(await matchBook(row)).toBe("g1");
  });

  it("finds the books of our own catalog without asking anyone", async () => {
    for (const source of ["open-library", "google", "cbl"])
      catalog.down.add(source);
    const isbn = null;
    const author = "Itamar Vieira Junior";
    expect(await matchBook({ title: "torto arado", author, isbn })).toBe(
      "IDB9786580309313",
    );
    await expect(
      matchBook({ title: "Torto arado", author: "Jorge Amado", isbn }),
    ).rejects.toThrow(UnavailableError);
  });

  it("finds titles made only of stopwords", async () => {
    catalog.openLibrary = [volume("OL1M", "Nós", ["Ievguêni Zamiátin"])];
    expect(
      await matchBook({ title: "Nós", author: "Zamiátin", isbn: null }),
    ).toBe("OL1M");
  });
});
