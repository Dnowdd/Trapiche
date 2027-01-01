import { beforeEach, describe, expect, it } from "vitest";
import {
  deleteReadingSession,
  logReadingSession,
  updateReadingSession,
} from "@/lib/actions/sessions";
import {
  finishBook,
  setPageCount,
  setReadingFormat,
  setShelfStatus,
  switchEdition,
  updateProgress,
} from "@/lib/actions/shelf";
import { addDays, today, toISODay, todayISO } from "@/lib/dates";
import { newManualId } from "@/lib/manual-books";
import { getBookPage } from "@/lib/queries/book";
import { getReadingNow, getReadingOptions } from "@/lib/queries/profile";
import { getRetrospective } from "@/lib/queries/stats";
import { testDb } from "./setup";

const USER = "user-test";
const BOOK = "OL1300M";
const day = (offset: number) => toISODay(addDays(today(), offset));

const copy = (bookId = BOOK) =>
  testDb.userBook.findFirstOrThrow({ where: { userId: USER, bookId } });
const record = (id = BOOK) => testDb.book.findUniqueOrThrow({ where: { id } });
const makeAdmin = () =>
  testDb.user.update({ where: { id: USER }, data: { isAdmin: true } });

beforeEach(async () => {
  await testDb.book.create({
    data: {
      id: BOOK,
      title: "Os Miseráveis",
      authors: ["Victor Hugo"],
      pageCount: 200,
      syncedAt: new Date(),
    },
  });
});

describe("a reader fixes the page count of their own copy", () => {
  it("changes only what that reader sees", async () => {
    await setShelfStatus(BOOK, "READING");
    expect(await updateProgress(BOOK, { currentPage: 650 })).toMatchObject({
      ok: false,
      error: "Esse livro tem 200 páginas.",
    });
    expect(await setPageCount(BOOK, { pageCount: 1300 })).toMatchObject({
      ok: true,
    });
    expect(await updateProgress(BOOK, { currentPage: 650 })).toMatchObject({
      ok: true,
    });

    expect((await copy()).pageCount).toBe(1300);
    expect((await record()).pageCount).toBe(200);
    expect((await record()).curatedAt).toBeNull();

    const mine = await getBookPage(BOOK, USER);
    expect(mine?.viewer).toMatchObject({ pageCount: 1300, ownPageCount: 1300 });
    expect(mine?.viewer?.reading).toMatchObject({
      progress: 50,
      label: "página 650 de 1300",
    });
    expect(mine?.book.pageCount).toBe(200);
    expect((await getReadingNow(USER))[0]).toMatchObject({
      pageCount: 1300,
      progress: 50,
    });
    expect((await getReadingOptions(USER))[0].pageCount).toBe(1300);

    await testDb.user.create({
      data: {
        id: "other",
        name: "Outra",
        email: "outra@example.com",
        emailVerified: true,
        handle: "outra",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    await testDb.userBook.create({
      data: { userId: "other", bookId: BOOK, status: "READING" },
    });
    expect((await getBookPage(BOOK, "other"))?.viewer).toMatchObject({
      pageCount: 200,
      ownPageCount: null,
    });
  });

  it("fixes it while logging a page past the old total", async () => {
    await setShelfStatus(BOOK, "READING");
    expect(
      await logReadingSession(BOOK, {
        date: todayISO(),
        pageEnd: 900,
        minutes: 30,
        pageCount: 1300,
      }),
    ).toMatchObject({ ok: true, data: { reachedEnd: false } });
    expect(await copy()).toMatchObject({ pageCount: 1300, currentPage: 900 });
  });

  it("fixes it while editing an old session", async () => {
    await setShelfStatus(BOOK, "READING");
    await logReadingSession(BOOK, {
      date: day(-1),
      pageEnd: 190,
      minutes: 30,
    });
    const session = await testDb.readingSession.findFirstOrThrow({
      where: { userId: USER },
    });
    expect(
      await updateReadingSession(session.id, {
        date: day(-1),
        pageEnd: 910,
        minutes: 30,
        pageCount: 1300,
      }),
    ).toMatchObject({ ok: true });
    expect(await copy()).toMatchObject({ pageCount: 1300, currentPage: 910 });
    await deleteReadingSession(session.id);
    expect(await copy()).toMatchObject({ pageCount: 1300, currentPage: 0 });
  });

  it("goes back to the record", async () => {
    await setShelfStatus(BOOK, "READING");
    await setPageCount(BOOK, { pageCount: 1300 });
    await updateProgress(BOOK, { currentPage: 650 });
    expect(await setPageCount(BOOK, { pageCount: null })).toMatchObject({
      ok: false,
      error: expect.stringContaining("página 650"),
    });
    await updateProgress(BOOK, { currentPage: 100 });
    expect(await setPageCount(BOOK, { pageCount: null })).toMatchObject({
      ok: true,
    });
    expect((await copy()).pageCount).toBeNull();
    await setPageCount(BOOK, { pageCount: 200 });
    expect((await copy()).pageCount).toBeNull();
  });

  it("recounts the pages of e-book sessions", async () => {
    await setShelfStatus(BOOK, "READING");
    await setReadingFormat(BOOK, "EBOOK");
    for (const [offset, percentEnd] of [
      [-2, 10],
      [-1, 50],
    ])
      await logReadingSession(BOOK, {
        date: day(offset),
        percentEnd,
        minutes: 30,
      });
    await setPageCount(BOOK, { pageCount: 1300 });
    const sessions = await testDb.readingSession.findMany({
      where: { userId: USER },
      orderBy: { date: "asc" },
    });
    expect(sessions.map((s) => [s.pageEnd, s.pages])).toEqual([
      [130, 130],
      [650, 520],
    ]);
    expect(await copy()).toMatchObject({
      currentPage: 650,
      progressPercent: 50,
    });
  });

  it("counts the real size in the yearly review", async () => {
    await setShelfStatus(BOOK, "READING");
    await setPageCount(BOOK, { pageCount: 1300 });
    await finishBook(BOOK, { finishedAt: todayISO() });
    expect((await copy()).currentPage).toBe(1300);
    const retro = await getRetrospective(USER, today().getUTCFullYear());
    expect(retro.highlights.longest?.detail).toBe("1.300 páginas");
  });

  it("does not follow the reader to another edition", async () => {
    await testDb.work.create({
      data: {
        id: "w1",
        key: "miseraveis|hugo",
        title: "Os Miseráveis",
        books: { connect: { id: BOOK } },
      },
    });
    await testDb.book.create({
      data: {
        id: "OL1400M",
        title: "Os Miseráveis",
        authors: ["Victor Hugo"],
        pageCount: 1000,
        workId: "w1",
        syncedAt: new Date(),
      },
    });
    await setShelfStatus(BOOK, "READING");
    await setPageCount(BOOK, { pageCount: 1300 });
    await updateProgress(BOOK, { currentPage: 650 });
    expect(await switchEdition(BOOK, "OL1400M")).toMatchObject({ ok: true });
    expect(await copy("OL1400M")).toMatchObject({
      pageCount: null,
      currentPage: 500,
    });
  });

  it("fills the record when it has no number", async () => {
    await testDb.book.update({ where: { id: BOOK }, data: { pageCount: 0 } });
    await setShelfStatus(BOOK, "READING");
    await updateProgress(BOOK, { currentPage: 30, pageCount: 1300 });
    expect((await record()).pageCount).toBe(1300);
    expect((await copy()).pageCount).toBeNull();
  });

  it("asks for the book on the shelf and a sane number", async () => {
    expect((await setPageCount(BOOK, { pageCount: 1300 })).ok).toBe(false);
    await setShelfStatus(BOOK, "WANT");
    for (const pageCount of [0, -5, 1.5, 10001, "muitas"])
      expect((await setPageCount(BOOK, { pageCount })).ok).toBe(false);
  });
});

describe("the team fixes the page count for everybody", () => {
  it("is refused to other readers", async () => {
    await setShelfStatus(BOOK, "READING");
    expect(
      await setPageCount(BOOK, { pageCount: 1300, everyone: true }),
    ).toMatchObject({ ok: false, code: "forbidden" });
    expect((await record()).pageCount).toBe(200);
  });

  it("changes the record, keeps it from the next sync and drops the own number", async () => {
    await setShelfStatus(BOOK, "READING");
    await setPageCount(BOOK, { pageCount: 1200 });
    await makeAdmin();
    expect(
      await setPageCount(BOOK, { pageCount: 1300, everyone: true }),
    ).toMatchObject({ ok: true });
    expect(await record()).toMatchObject({
      pageCount: 1300,
      curatedById: USER,
      curatedAt: expect.any(Date),
    });
    expect((await copy()).pageCount).toBeNull();
  });

  it("works without the book on the shelf", async () => {
    await makeAdmin();
    expect(
      await setPageCount(BOOK, { pageCount: 1300, everyone: true }),
    ).toMatchObject({ ok: true });
    expect(await testDb.userBook.count({ where: { bookId: BOOK } })).toBe(0);
  });

  it("leaves google books alone, but not the reader", async () => {
    await makeAdmin();
    await setShelfStatus("book-1", "READING");
    const before = await record("book-1");
    expect(
      (await setPageCount("book-1", { pageCount: 1300, everyone: true })).ok,
    ).toBe(false);
    expect((await record("book-1")).pageCount).toBe(before.pageCount);
    expect((await setPageCount("book-1", { pageCount: 1300 })).ok).toBe(true);
    expect((await copy("book-1")).pageCount).toBe(1300);
  });

  it("does not mark a reader's own book as checked", async () => {
    const id = newManualId();
    await testDb.book.create({
      data: { id, title: "Zine", authors: ["Eu"], pageCount: 20 },
    });
    await makeAdmin();
    expect(
      await setPageCount(id, { pageCount: 48, everyone: true }),
    ).toMatchObject({ ok: true });
    expect(await record(id)).toMatchObject({ pageCount: 48, curatedAt: null });
  });
});
