import { db } from "@/lib/db";
import { act, apiRoute, pageParams, paginated } from "@/lib/api/http";
import { apiSession, apiSessionSelect } from "@/lib/api/sessions";
import { num, shelfItem, str } from "@/lib/api/write";
import { logReadingSession } from "@/lib/actions/sessions";

type P = { bookId: string };

export const GET = apiRoute<P>(async ({ userId, params }, { bookId }) => {
  const page = pageParams(params);
  const where = { userId, bookId };
  const [rows, total] = await Promise.all([
    db.readingSession.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: page.skip,
      take: page.take,
      select: apiSessionSelect,
    }),
    db.readingSession.count({ where }),
  ]);
  return paginated(rows.map(apiSession), total, page);
});

export const POST = apiRoute<P>(
  async ({ userId, body }, { bookId }) => {
    const b = await body();
    await act(userId, () =>
      logReadingSession(bookId, {
        date: str(b, "date", true)!,
        pageEnd: num(b, "pageEnd"),
        percentEnd: num(b, "percentEnd"),
        audioPosition: num(b, "audioPosition"),
        minutes: num(b, "minutes", true)!,
        note: str(b, "note"),
        pageCount: num(b, "pageCount") ?? null,
      }),
    );
    return shelfItem(userId, bookId);
  },
  { write: true, status: 201 },
);
