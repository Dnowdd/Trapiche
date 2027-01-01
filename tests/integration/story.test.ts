import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/me/books/[bookId]/story/route";
import { GET as trophyStory } from "@/app/api/me/challenges/[id]/story/route";
import { createChallenge } from "@/lib/actions/challenges";
import { finishBook, setShelfStatus } from "@/lib/actions/shelf";
import { todayISO } from "@/lib/dates";
import { testDb, viewer } from "./setup";

const story = (bookId: string) =>
  GET(new Request("http://localhost/"), {
    params: Promise.resolve({ bookId }),
  });

describe("the image of a finished book", () => {
  it("exists only for books the reader finished", async () => {
    expect((await story("book-1")).status).toBe(404);
    await setShelfStatus("book-1", "READING");
    expect((await story("book-1")).status).toBe(404);
    await finishBook("book-1", {
      review: { rating: 4.5, text: "", spoiler: false },
    });
    const res = await story("book-1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("no-store");

    viewer.id = null;
    expect((await story("book-1")).status).toBe(401);
  });
});

describe("the image of a trophy", () => {
  const trophy = (id: string) =>
    trophyStory(new Request("http://localhost/"), {
      params: Promise.resolve({ id }),
    });

  it("exists only for the trophies the reader won", async () => {
    await createChallenge({
      title: "Um livro qualquer",
      kind: "ANY",
      target: 1,
      startsAt: todayISO(),
      endsAt: todayISO(),
    });
    const { id } = await testDb.challenge.findFirstOrThrow();
    expect((await trophy(id)).status).toBe(404);

    await setShelfStatus("book-1", "READING");
    await finishBook("book-1", { finishedAt: todayISO() });
    const res = await trophy(id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await trophy("founder")).status).toBe(200);

    await testDb.user.create({
      data: {
        id: "outra",
        name: "Outra",
        email: "outra@example.com",
        emailVerified: true,
        handle: "outra",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    viewer.id = "outra";
    expect((await trophy(id)).status).toBe(404);
    viewer.id = null;
    expect((await trophy(id)).status).toBe(401);
  });
});
