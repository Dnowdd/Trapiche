import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/me/books/[bookId]/story/route";
import { finishBook, setShelfStatus } from "@/lib/actions/shelf";
import { viewer } from "./setup";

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
