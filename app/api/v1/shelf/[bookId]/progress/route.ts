import { act, apiRoute } from "@/lib/api/http";
import { num, shelfItem, str } from "@/lib/api/write";
import { updateProgress } from "@/lib/actions/shelf";

export const PUT = apiRoute<{ bookId: string }>(
  async ({ userId, body }, { bookId }) => {
    const b = await body();
    await act(userId, () =>
      updateProgress(bookId, {
        currentPage: num(b, "currentPage"),
        percent: num(b, "percent"),
        audioPosition: num(b, "audioPosition"),
        audioLength:
          b.audioLength === null || b.audioLength === ""
            ? null
            : num(b, "audioLength"),
        startedAt: b.startedAt === null ? null : str(b, "startedAt"),
        pageCount: num(b, "pageCount") ?? null,
      }),
    );
    return shelfItem(userId, bookId);
  },
  { write: true },
);
