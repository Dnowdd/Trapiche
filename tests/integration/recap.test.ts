import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/(public)/u/[handle]/retrospectiva/previa/route";
import { getDashboard } from "@/lib/queries/dashboard";
import { getGoalCard, recapYear, retroPeriod } from "@/lib/queries/stats";
import { testDb } from "./setup";

const at = (iso: string) =>
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${iso}T15:00:00.000Z`) });

const finish = (iso: string) =>
  testDb.reading.create({
    data: {
      userId: "user-test",
      bookId: "book-1",
      number: 1,
      status: "FINISHED",
      endedAt: new Date(`${iso}T00:00:00.000Z`),
    },
  });

const preview = (query = "", handle = "teste") =>
  GET(
    new NextRequest(
      `http://localhost/u/${handle}/retrospectiva/previa${query}`,
    ),
    { params: Promise.resolve({ handle }) },
  );

afterEach(() => {
  vi.useRealTimers();
});

describe("the year of the recap", () => {
  it("stays on the year that ended during January", async () => {
    await finish("2026-11-20");
    at("2027-01-01");
    expect(await recapYear("user-test")).toBe(2026);
    expect(await retroPeriod("user-test", {})).toEqual({ year: 2026 });
    await testDb.reading.updateMany({ data: { number: 2 } });
    await finish("2027-01-03");
    at("2027-01-10");
    expect(await recapYear("user-test")).toBe(2026);
    at("2027-02-01");
    expect(await recapYear("user-test")).toBe(2027);
  });

  it("goes back to the last year with readings", async () => {
    await finish("2024-05-02");
    at("2026-06-01");
    expect(await recapYear("user-test")).toBe(2024);
  });

  it("offers no recap to someone who never finished a book", async () => {
    at("2026-06-01");
    expect((await getGoalCard("user-test")).recap).toBeNull();
    expect(await recapYear("user-test")).toBe(2026);
  });
});

describe("the home at the turn of the year", () => {
  it("shows last year's recap and asks for a new goal without restarting the first steps", async () => {
    await finish("2026-11-20");
    await testDb.readingGoal.create({
      data: { userId: "user-test", year: 2026, target: 12 },
    });
    at("2027-01-01");
    const home = await getDashboard("user-test");
    expect(home.recap).toMatchObject({ year: 2026, books: 1 });
    expect(home.goal).toMatchObject({ recap: 2026, before: 1 });
    expect(home.steps.goal).toBe(true);
  });

  it("has no recap card outside the season", async () => {
    await finish("2026-05-20");
    at("2026-06-01");
    expect((await getDashboard("user-test")).recap).toBeNull();
  });
});

describe("the recap preview image", () => {
  it("answers for the asked period and refuses an invalid one", async () => {
    await finish("2025-11-20");
    at("2026-06-01");
    const res = await preview("?ano=2025");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect((await preview("?ano=2027")).status).toBe(404);
    expect((await preview("?ano=2026&mes=7")).status).toBe(404);
  });

  it("slows down who asks for too many images", async () => {
    at("2026-06-01");
    const ask = () =>
      GET(
        new NextRequest("http://localhost/u/ninguem/retrospectiva/previa", {
          headers: { "x-forwarded-for": "203.0.113.9" },
        }),
        { params: Promise.resolve({ handle: "ninguem" }) },
      );
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await ask()).status);
    expect(statuses.slice(0, 30).every((s) => s === 404)).toBe(true);
    expect(statuses[30]).toBe(429);
  });

  it("never leaks a diary the reader hides", async () => {
    await finish("2025-11-20");
    at("2026-06-01");
    expect((await preview("?ano=2025", "ninguem")).status).toBe(404);
    await testDb.user.update({
      where: { id: "user-test" },
      data: { showDiary: false },
    });
    expect((await preview("?ano=2025")).status).toBe(404);
    await testDb.user.update({
      where: { id: "user-test" },
      data: { showDiary: true, profileVisibility: "PRIVATE" },
    });
    expect((await preview("?ano=2025")).status).toBe(404);
  });
});
