import { describe, expect, it } from "vitest";
import {
  deleteReadingSession,
  logReadingSession,
  updateReadingSession,
} from "@/lib/actions/sessions";
import {
  setReadingFormat,
  setShelfStatus,
  updateProgress,
} from "@/lib/actions/shelf";
import { addDays, today, toISODay } from "@/lib/dates";
import { getDiario } from "@/lib/queries/profile";
import { testDb, viewer } from "./setup";

const BOOK = "book-1";
const USER = "user-test";
const day = (offset: number) => toISODay(addDays(today(), offset));

const entry = () =>
  testDb.userBook.findFirstOrThrow({ where: { userId: USER, bookId: BOOK } });
const active = () =>
  testDb.reading.findFirstOrThrow({
    where: { userId: USER, bookId: BOOK, status: "ACTIVE" },
  });

async function log(date: string, pageEnd: number, minutes = 30) {
  const res = await logReadingSession(BOOK, { date, pageEnd, minutes });
  expect(res).toMatchObject({ ok: true });
}

async function byPage() {
  const rows = await testDb.readingSession.findMany({
    where: { userId: USER },
    orderBy: { pageEnd: "asc" },
  });
  return rows.map((s) => [s.pageEnd, s.pages]);
}

const sessionAt = (pageEnd: number) =>
  testDb.readingSession.findFirstOrThrow({ where: { userId: USER, pageEnd } });

describe("logging out of order", () => {
  it("splits the pages when a forgotten session is added in the middle", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(-3), 40);
    await log(day(-1), 100);
    expect(await byPage()).toEqual([
      [40, 40],
      [100, 60],
    ]);
    await log(day(-2), 70);
    expect(await byPage()).toEqual([
      [40, 40],
      [70, 30],
      [100, 30],
    ]);
    expect((await entry()).currentPage).toBe(100);
  });

  it("starts from the shelf progress when it is ahead of the last session", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(-3), 40);
    await updateProgress(BOOK, { currentPage: 90 });
    await log(day(0), 100);
    expect(await byPage()).toEqual([
      [40, 40],
      [100, 10],
    ]);
  });

  it("keeps an exact start that falls inside a partial session period", async () => {
    const now = today();
    const start = toISODay(now);
    await setShelfStatus(BOOK, "READING", { startedAt: start });
    await log(String(now.getUTCFullYear()), 30);
    expect(toISODay((await active()).startedAt!)).toBe(start);
    expect((await active()).startPrecision).toBe("DAY");
  });
});

describe("editing a session", () => {
  it("recounts the neighbours and moves the shelf progress", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(-2), 40);
    await log(day(-1), 100);

    const first = await sessionAt(40);
    expect(
      await updateReadingSession(first.id, {
        date: day(-2),
        pageEnd: 60,
        minutes: 45,
        note: " Bom ritmo ",
      }),
    ).toMatchObject({ ok: true });
    expect(await byPage()).toEqual([
      [60, 60],
      [100, 40],
    ]);
    expect(await sessionAt(60)).toMatchObject({
      minutes: 45,
      note: "Bom ritmo",
    });
    expect((await entry()).currentPage).toBe(100);

    const last = await sessionAt(100);
    await updateReadingSession(last.id, {
      date: day(-1),
      pageEnd: 80,
      minutes: 30,
    });
    expect((await entry()).currentPage).toBe(80);
  });

  it("leaves a progress updated by hand alone", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(-1), 40);
    await updateProgress(BOOK, { currentPage: 120 });
    const only = await sessionAt(40);
    await updateReadingSession(only.id, {
      date: day(-1),
      pageEnd: 50,
      minutes: 30,
    });
    expect((await entry()).currentPage).toBe(120);
    await deleteReadingSession(only.id);
    expect((await entry()).currentPage).toBe(120);
  });

  it("keeps the format the session was logged with", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(-1), 42);
    await setReadingFormat(BOOK, "EBOOK");
    const session = await sessionAt(42);
    expect(
      await updateReadingSession(session.id, {
        date: day(-1),
        pageEnd: 84,
        minutes: 30,
      }),
    ).toMatchObject({ ok: true });
    expect(await entry()).toMatchObject({
      currentPage: 84,
      progressPercent: 40,
    });
  });

  it("only lets the owner edit or delete", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(0), 10);
    const session = await sessionAt(10);
    const now = new Date();
    await testDb.user.create({
      data: {
        id: "other",
        name: "Outra",
        email: "outra@example.com",
        emailVerified: true,
        handle: "outra",
        createdAt: now,
        updatedAt: now,
      },
    });
    viewer.id = "other";
    expect(
      await updateReadingSession(session.id, {
        date: day(0),
        pageEnd: 20,
        minutes: 5,
      }),
    ).toEqual({ ok: false, error: "Registro de leitura não encontrado." });
    expect((await deleteReadingSession(session.id)).ok).toBe(false);
    expect(await testDb.readingSession.count()).toBe(1);
    expect(await testDb.userBook.count({ where: { userId: "other" } })).toBe(0);
  });
});

describe("deleting a session", () => {
  it("gives the pages back to the next one and rewinds the progress", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(-2), 40);
    await log(day(-1), 70);
    await log(day(0), 100);

    await deleteReadingSession((await sessionAt(70)).id);
    expect(await byPage()).toEqual([
      [40, 40],
      [100, 60],
    ]);
    await deleteReadingSession((await sessionAt(100)).id);
    expect((await entry()).currentPage).toBe(40);
    await deleteReadingSession((await sessionAt(40)).id);
    expect(await entry()).toMatchObject({ status: "READING", currentPage: 0 });
  });

  it("does not touch the shelf when the reading is over", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(0), 40);
    await testDb.reading.updateMany({ data: { status: "FINISHED" } });
    await testDb.userBook.updateMany({
      data: { status: "READ", currentPage: 210 },
    });
    await deleteReadingSession((await sessionAt(40)).id);
    expect(await entry()).toMatchObject({ status: "READ", currentPage: 210 });
  });
});

describe("diary editing", () => {
  it("only sends the editable session to the owner", async () => {
    await setShelfStatus(BOOK, "READING");
    await log(day(0), 40);
    const [mine] = (await getDiario(USER, 10, true)).entries;
    expect(mine.edit).toMatchObject({
      pageCount: 210,
      session: { date: day(0), pageEnd: 40, minutes: 30, format: "PRINT" },
    });
    expect((await getDiario(USER, 10)).entries[0].edit).toBeNull();
  });
});
