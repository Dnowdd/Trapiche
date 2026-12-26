import {
  act,
  apiRoute,
  boolParam,
  pageParams,
  paginated,
} from "@/lib/api/http";
import { str } from "@/lib/api/write";
import { lendBook } from "@/lib/actions/loans";
import { apiLoan, loanSelect } from "@/lib/api/loans";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

export const GET = apiRoute(async ({ userId, params }) => {
  const page = pageParams(params);
  const open = boolParam(params, "open");
  const where: Prisma.LoanWhereInput = {
    userId,
    ...(open === true ? { returnedAt: null } : {}),
    ...(open === false ? { returnedAt: { not: null } } : {}),
  };
  const [rows, total] = await Promise.all([
    db.loan.findMany({
      where,
      orderBy: [{ lentAt: "desc" }, { id: "asc" }],
      skip: page.skip,
      take: page.take,
      select: loanSelect,
    }),
    db.loan.count({ where }),
  ]);
  return paginated(rows.map(apiLoan), total, page);
});

export const POST = apiRoute(
  async ({ userId, body }) => {
    const b = await body();
    const created = await act(userId, () =>
      lendBook(str(b, "bookId", true)!, {
        person: str(b, "person", true)!,
        lentAt: str(b, "lentAt") ?? null,
        dueAt: str(b, "dueAt") ?? null,
        note: str(b, "note") ?? null,
      }),
    );
    const row = await db.loan.findUniqueOrThrow({
      where: { id: created!.id },
      select: loanSelect,
    });
    return { data: apiLoan(row) };
  },
  { write: true, status: 201 },
);
