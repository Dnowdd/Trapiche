import { describe, expect, it } from "vitest";
import { createChallenge } from "@/lib/actions/challenges";
import { lendBook, updateLoan } from "@/lib/actions/loans";
import { reportContent } from "@/lib/actions/reports";
import { saveReview } from "@/lib/actions/reviews";
import { loadReadingOptions, logReadingSession } from "@/lib/actions/sessions";
import {
  abandonBook,
  finishBook,
  saveFavorites,
  searchMyShelf,
  setReadingFormat,
  setShelfStatus,
  switchEdition,
  toggleBookLike,
  toggleFavorite,
  updateProgress,
} from "@/lib/actions/shelf";
import { addDays, today, toISODay } from "@/lib/dates";
import { getChallenges } from "@/lib/queries/challenges";
import { getDiario, getEstante, getInicio } from "@/lib/queries/profile";
import { getRetrospective } from "@/lib/queries/stats";
import { testDb, viewer } from "./setup";

const BOOK = "book-1";
const USER = "user-test";
const HOUR = 3_600_000;
const day = (offset: number) => toISODay(addDays(today(), offset));
const year = today().getUTCFullYear();

const entry = (bookId = BOOK) =>
  testDb.userBook.findUniqueOrThrow({
    where: { userId_bookId: { userId: USER, bookId } },
  });
const readings = () =>
  testDb.reading.findMany({
    where: { userId: USER },
    orderBy: { number: "asc" },
  });

async function addBook(id: string, data: object = {}) {
  await testDb.book.create({
    data: { id, title: `Livro ${id}`, authors: ["Carla Madeira"], ...data },
  });
}

async function addUser(id: string) {
  const now = new Date();
  await testDb.user.create({
    data: {
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: true,
      handle: id,
      createdAt: now,
      updatedAt: now,
    },
  });
}

const age = (ms: number) =>
  Promise.all([
    testDb.activity.updateMany({
      data: { createdAt: new Date(Date.now() - ms) },
    }),
    testDb.userBook.updateMany({
      data: { statusChangedAt: new Date(Date.now() - ms) },
    }),
  ]);

describe("undoing a recent finish", () => {
  it("does not erase a finish that happened long ago", async () => {
    await finishBook(BOOK, { finishedAt: "2019-05-10" });
    await setShelfStatus(BOOK, "WANT");
    const [r] = await readings();
    expect(r).toMatchObject({ status: "FINISHED" });
    expect(toISODay(r.endedAt!)).toBe("2019-05-10");
  });

  it("restores the progress of the last session", async () => {
    await setShelfStatus(BOOK, "READING");
    await logReadingSession(BOOK, {
      date: day(-1),
      pageEnd: 80,
      minutes: 30,
    });
    await finishBook(BOOK, {});
    expect((await entry()).currentPage).toBe(210);
    await setShelfStatus(BOOK, "READING");
    expect(await entry()).toMatchObject({ status: "READING", currentPage: 80 });
    expect((await readings()).map((r) => r.status)).toEqual(["ACTIVE"]);
  });

  it("keeps the feed entry of a finished reading when a reread starts", async () => {
    await finishBook(BOOK, {});
    await setShelfStatus(BOOK, "REREADING");
    const feed = await testDb.activity.findMany({
      orderBy: { createdAt: "asc" },
    });
    expect(feed.map((a) => a.kind)).toEqual(["FINISHED", "STARTED"]);
  });
});

describe("starting over", () => {
  it("clears every kind of progress in a new reading and on removal", async () => {
    await setShelfStatus(BOOK, "READING");
    await setReadingFormat(BOOK, "EBOOK");
    await finishBook(BOOK, {});
    expect((await entry()).progressPercent).toBe(100);
    await setShelfStatus(BOOK, "REREADING");
    expect(await entry()).toMatchObject({
      currentPage: 0,
      progressPercent: null,
      audioPosition: null,
    });
    await updateProgress(BOOK, { percent: 30 });
    await setShelfStatus(BOOK, null);
    expect(await entry()).toMatchObject({
      status: null,
      currentPage: 0,
      progressPercent: null,
    });
  });

  it("does not invent a start for a book abandoned without a reading", async () => {
    await abandonBook(BOOK, { page: 12, wantsToReturn: true });
    const [r] = await readings();
    expect(r).toMatchObject({ status: "ABANDONED", startedAt: null });
  });

  it("updates the abandonment instead of adding another one", async () => {
    await setShelfStatus(BOOK, "READING");
    await abandonBook(BOOK, { page: 12, wantsToReturn: true });
    await abandonBook(BOOK, {
      page: 20,
      reason: "Não engatou",
      wantsToReturn: false,
    });
    const rs = await readings();
    expect(rs).toHaveLength(1);
    expect(rs[0].endPage).toBe(20);
    expect(await entry()).toMatchObject({
      currentPage: 20,
      abandonReason: "Não engatou",
      wantsToReturn: false,
    });
    const feed = await testDb.activity.findMany();
    expect(feed.map((a) => [a.kind, a.text])).toEqual([
      ["ABANDONED", "Não engatou"],
    ]);
  });

  it("keeps the start date when the progress update does not mention it", async () => {
    await setShelfStatus(BOOK, "READING", { startedAt: "2025-03" });
    await updateProgress(BOOK, { currentPage: 30 });
    expect(toISODay((await readings())[0].startedAt!)).toBe("2025-03-01");
    await updateProgress(BOOK, { currentPage: 30, startedAt: null });
    expect((await readings())[0].startedAt).toBeNull();
  });
});

describe("format and edition", () => {
  it("does not overwrite the position when the fraction is unknown", async () => {
    await testDb.book.update({
      where: { id: BOOK },
      data: { pageCount: null },
    });
    await setShelfStatus(BOOK, "READING");
    await setReadingFormat(BOOK, "AUDIO", { audioLength: "10h" });
    await updateProgress(BOOK, { audioPosition: "2h" });
    await setReadingFormat(BOOK, "PRINT");
    await setReadingFormat(BOOK, "AUDIO");
    expect(await entry()).toMatchObject({
      audioPosition: 120,
      audioLength: 600,
    });
  });

  it("merges what was already saved on the other edition", async () => {
    await testDb.work.create({
      data: { id: "work-1", key: "obra", title: "Obra" },
    });
    await testDb.book.update({
      where: { id: BOOK },
      data: { workId: "work-1" },
    });
    await addBook("book-2", { workId: "work-1", pageCount: 420 });
    await setShelfStatus(BOOK, "READING");
    await updateProgress(BOOK, { currentPage: 105 });
    await toggleBookLike("book-2");
    await toggleFavorite("book-2");
    const tag = await testDb.tag.create({
      data: { userId: USER, name: "Rio", color: "yellow" },
    });
    await testDb.userBookTag.create({
      data: { userBookId: (await entry("book-2")).id, tagId: tag.id },
    });
    await lendBook(BOOK, { person: "Ana" });

    expect(await switchEdition(BOOK, "book-2")).toMatchObject({ ok: true });
    expect(await entry("book-2")).toMatchObject({
      status: "READING",
      currentPage: 210,
      liked: true,
      favoritePosition: 1,
    });
    expect(await testDb.userBook.count({ where: { userId: USER } })).toBe(1);
    expect(await testDb.userBookTag.count()).toBe(1);
    expect((await testDb.loan.findFirstOrThrow()).bookId).toBe("book-2");
  });

  it("keeps the rating until the last edition leaves the shelf", async () => {
    await testDb.work.create({
      data: { id: "work-1", key: "obra", title: "Obra" },
    });
    await testDb.book.update({
      where: { id: BOOK },
      data: { workId: "work-1" },
    });
    await addBook("book-2", { workId: "work-1" });
    await finishBook(BOOK, { review: { rating: 4 } });
    await setShelfStatus("book-2", "WANT");

    await setShelfStatus(BOOK, null);
    expect(await testDb.review.count()).toBe(1);
    await setShelfStatus("book-2", null);
    expect(await testDb.review.count()).toBe(0);
  });

  it("keeps the page the reader confirms, within the new edition", async () => {
    await testDb.work.create({
      data: { id: "work-1", key: "obra", title: "Obra" },
    });
    await testDb.book.update({
      where: { id: BOOK },
      data: { workId: "work-1" },
    });
    await addBook("book-2", { workId: "work-1", pageCount: 150 });
    await setShelfStatus(BOOK, "READING");
    await updateProgress(BOOK, { currentPage: 105 });

    expect(
      await switchEdition(BOOK, "book-2", { currentPage: 151 }),
    ).toMatchObject({ ok: false });
    expect((await entry()).currentPage).toBe(105);
    expect(
      await switchEdition(BOOK, "book-2", { currentPage: 105 }),
    ).toMatchObject({ ok: true });
    expect((await entry("book-2")).currentPage).toBe(105);
  });

  it("moves a review and quotes of a book that is not on the shelf", async () => {
    await testDb.work.create({
      data: { id: "work-1", key: "obra", title: "Obra" },
    });
    await testDb.book.update({
      where: { id: BOOK },
      data: { workId: "work-1" },
    });
    await addBook("book-2", { workId: "work-1" });
    expect(await switchEdition(BOOK, "book-2")).toMatchObject({ ok: false });
    await saveReview(BOOK, { rating: 4 });
    await testDb.quote.create({
      data: { userId: USER, bookId: BOOK, text: "Trecho" },
    });

    expect(await switchEdition(BOOK, "book-2")).toMatchObject({ ok: true });
    expect((await testDb.review.findFirstOrThrow()).bookId).toBe("book-2");
    expect((await testDb.quote.findFirstOrThrow()).bookId).toBe("book-2");
  });
});

describe("finishes without a date", () => {
  it("stay out of challenges, the diary and the retrospective", async () => {
    await createChallenge({
      title: "Ler um",
      kind: "ANY",
      target: 1,
      startsAt: `${year}-01-01`,
      endsAt: `${year}-12-31`,
    });
    await finishBook(BOOK, {});
    const [challenge] = await getChallenges(USER);
    expect(challenge).toMatchObject({ done: 0, complete: false });
    expect((await getDiario(USER, 5)).thisYear.books).toBe(0);
    expect((await getRetrospective(USER, year)).totals.books).toBe(0);
  });
});

describe("private tags", () => {
  it("hide the challenge from visitors", async () => {
    const tag = await testDb.tag.create({
      data: { userId: USER, name: "Segredo", color: "yellow", private: true },
    });
    await testDb.challenge.create({
      data: {
        userId: USER,
        title: "Segredos",
        kind: "TAG",
        value: tag.id,
        target: 3,
        startsAt: new Date(`${year}-01-01`),
        endsAt: new Date(`${year}-12-31`),
      },
    });
    expect(await getChallenges(USER, { isOwner: false })).toHaveLength(0);
    expect(await getChallenges(USER)).toHaveLength(1);
  });
});

describe("ratings and rereads", () => {
  it("finds the rating given to another edition of the same book", async () => {
    await testDb.work.create({
      data: { id: "work-1", key: "obra", title: "Obra" },
    });
    await testDb.book.update({
      where: { id: BOOK },
      data: { workId: "work-1" },
    });
    await addBook("book-2", { workId: "work-1" });
    await saveReview(BOOK, { rating: 4.5 });
    await finishBook("book-2", { finishedAt: day(0) });
    const [shelf] = await getEstante(USER, true);
    expect(shelf.rating).toBe(4.5);
    const retro = await getRetrospective(USER, year);
    expect(retro.books[0].rating).toBe(4.5);
  });

  it("only counts a reread after a finished reading", async () => {
    await setShelfStatus(BOOK, "READING");
    await abandonBook(BOOK, { page: 10, wantsToReturn: true });
    await age(2 * HOUR);
    await setShelfStatus(BOOK, "READING");
    await finishBook(BOOK, { finishedAt: day(0) });
    expect((await getRetrospective(USER, year)).totals.rereads).toBe(0);
    await age(2 * HOUR);
    await setShelfStatus(BOOK, "REREADING");
    await finishBook(BOOK, { finishedAt: day(0) });
    expect((await getRetrospective(USER, year)).totals.rereads).toBe(1);
  });

  it("shows the feed days of the reading as it is now", async () => {
    await finishBook(BOOK, { startedAt: day(-9), finishedAt: day(0) });
    const sections = { shelf: true, activity: true };
    const [before] = (await getInicio(USER, USER, 5, sections)).activity;
    expect(before.days).toBe(10);
    await testDb.reading.updateMany({
      data: { startedAt: addDays(today(), -4) },
    });
    const [after] = (await getInicio(USER, USER, 5, sections)).activity;
    expect(after.days).toBe(5);
  });

  it("keeps the review text when only the rating changes", async () => {
    await saveReview(BOOK, { rating: 3, text: "Longa", spoiler: true });
    await saveReview(BOOK, { rating: 5 });
    expect(await testDb.review.findFirstOrThrow()).toMatchObject({
      rating: 5,
      text: "Longa",
      spoiler: true,
    });
    await saveReview(BOOK, { rating: 5, text: "", spoiler: false });
    expect(await testDb.review.findFirstOrThrow()).toMatchObject({
      text: null,
      spoiler: false,
    });
  });
});

describe("loan reminders", () => {
  it("are only reset when the due date changes", async () => {
    const res = await lendBook(BOOK, { person: "Ana", dueAt: day(5) });
    const id = res.ok ? res.data!.id : "";
    await testDb.loan.update({
      where: { id },
      data: { remindedAt: new Date() },
    });
    await updateLoan(id, { person: "Ana Paula", dueAt: day(5) });
    expect((await testDb.loan.findFirstOrThrow()).remindedAt).not.toBeNull();
    await updateLoan(id, { person: "Ana Paula", dueAt: day(9) });
    expect((await testDb.loan.findFirstOrThrow()).remindedAt).toBeNull();
  });
});

describe("the same request twice at once", () => {
  const twice = <T>(fn: () => Promise<T>) => Promise.all([fn(), fn()]);

  it("starts a single reading", async () => {
    const results = await twice(() => setShelfStatus(BOOK, "READING"));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await readings()).toHaveLength(1);
  });

  it("finishes once, with or without an open reading", async () => {
    await twice(() => finishBook(BOOK, { finishedAt: day(0) }));
    expect(await readings()).toHaveLength(1);
    await age(2 * HOUR);
    await setShelfStatus(BOOK, "REREADING");
    const results = await twice(() =>
      finishBook(BOOK, { finishedAt: day(0), review: { rating: 4 } }),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect((await readings()).map((r) => r.status)).toEqual([
      "FINISHED",
      "FINISHED",
    ]);
    expect(await testDb.activity.count({ where: { kind: "FINISHED" } })).toBe(
      2,
    );
    expect(await testDb.review.count()).toBe(1);
  });

  it("keeps five favorites at most", async () => {
    for (let i = 2; i <= 7; i++) await addBook(`book-${i}`);
    for (let i = 2; i <= 5; i++) await toggleFavorite(`book-${i}`);
    await Promise.all([toggleFavorite("book-6"), toggleFavorite("book-7")]);
    const positions = (
      await testDb.userBook.findMany({
        where: { userId: USER, favoritePosition: { not: null } },
      })
    ).map((b) => b.favoritePosition);
    expect(positions.sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("opens one loan, one review per work and one report", async () => {
    await twice(() => lendBook(BOOK, { person: "Ana" }));
    expect(await testDb.loan.count()).toBe(1);

    await testDb.work.create({
      data: { id: "work-1", key: "obra", title: "Obra" },
    });
    await testDb.book.update({
      where: { id: BOOK },
      data: { workId: "work-1" },
    });
    await addBook("book-2", { workId: "work-1" });
    await Promise.all([
      saveReview(BOOK, { rating: 4 }),
      saveReview("book-2", { rating: 5 }),
    ]);
    expect(await testDb.review.count()).toBe(1);

    await addUser("visitor");
    const review = await testDb.review.findFirstOrThrow();
    viewer.id = "visitor";
    await twice(() => reportContent({ reviewId: review.id, reason: "spam" }));
    expect(await testDb.report.count()).toBe(1);
  });
});

describe("quick picks", () => {
  it("only accepts favorites that are on the reader's own shelf", async () => {
    await addBook("book-2");
    await setShelfStatus(BOOK, "WANT");
    expect(await saveFavorites([BOOK])).toMatchObject({ ok: true });
    expect((await entry()).favoritePosition).toBe(1);
    expect(await saveFavorites([BOOK, "book-2"])).toMatchObject({ ok: false });
    expect((await entry()).favoritePosition).toBe(1);
  });

  it("searches the shelf and lists what is being read", async () => {
    await addBook("book-2");
    await setShelfStatus(BOOK, "WANT");
    await setShelfStatus("book-2", "READING");
    expect(await searchMyShelf("livro book-2")).toMatchObject({
      ok: true,
      data: [{ id: "book-2" }],
    });
    expect(await loadReadingOptions()).toMatchObject({
      ok: true,
      data: { books: [{ id: "book-2" }] },
    });
  });
});
