import { act } from "@/lib/api/http";
import { str } from "@/lib/api/write";
import { addBookToList } from "@/lib/actions/lists";
import { blockedAmong } from "@/lib/blocks";
import { db } from "@/lib/db";
import { ApiError, apiRoute, pageParams, paginated } from "@/lib/api/http";
import { visibleListsWhere } from "@/lib/queries/lists";
import { apiBook, apiBookSelect, iso } from "@/lib/api/serialize";

export const GET = apiRoute<{ id: string }>(
  async ({ userId, params }, { id }) => {
    const page = pageParams(params);
    const list = await db.list.findFirst({
      where: { id, ...visibleListsWhere(userId) },
      select: { id: true },
    });
    if (!list) throw new ApiError(404, "not_found", "Lista não encontrada.");
    const [rows, total] = await Promise.all([
      db.listItem.findMany({
        where: { listId: id },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: page.skip,
        take: page.take,
        select: {
          createdAt: true,
          addedBy: { select: { id: true, handle: true } },
          book: { select: apiBookSelect },
        },
      }),
      db.listItem.count({ where: { listId: id } }),
    ]);
    const blocked = await blockedAmong(
      userId,
      rows.flatMap((r) => r.addedBy?.id ?? []),
    );
    return paginated(
      rows.map((r) => ({
        addedAt: iso(r.createdAt),
        addedBy:
          r.addedBy && !blocked.has(r.addedBy.id) ? r.addedBy.handle : null,
        book: apiBook(r.book),
      })),
      total,
      page,
    );
  },
);

export const POST = apiRoute<{ id: string }>(
  async ({ userId, body }, { id }) => {
    const bookId = str(await body(), "bookId", true)!;
    await act(userId, () => addBookToList(id, bookId));
    return { ok: true };
  },
  { write: true, status: 201 },
);
