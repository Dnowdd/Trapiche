import { reportAssistantAnswer } from "../actions/reports";
import type { AssistantReportReason } from "../report-reasons";
import {
  confirmAssistantAction,
  deleteAssistantThread,
  dismissAssistantAction,
  setAssistantDataSharing,
} from "../actions/assistant";
import {
  createChallenge,
  deleteChallenge,
  featureTrophy,
} from "../actions/challenges";
import {
  cancelImport,
  processImport,
  retryNotFound,
  startImport,
} from "../actions/import";
import { deleteLoan, lendBook, returnLoan, updateLoan } from "../actions/loans";
import { createTag, deleteTag, updateTag } from "../actions/tags";
import { ApiError } from "../api/http";
import type { ActionCard, Block } from "../assistant/types";
import { CHALLENGE_KINDS } from "../challenges";
import { toISODay } from "../dates";
import { db } from "../db";
import type { Loan } from "../generated/prisma/client";
import { getAssistantThread, getAssistantThreads } from "../queries/assistant";
import { getChallenges } from "../queries/challenges";
import { getImportHistory, getImportState } from "../queries/import";
import { getUserTags } from "../queries/tags";
import { editionIds } from "../works";
import { canSee, type CallContext, type Method } from "./context";
import type { Entities } from "./entities";

const tagInput = ({ params }: CallContext) => ({
  name: params.requiredText("name"),
  color: params.requiredText("color"),
  private: params.flag("private") ?? false,
});

export const tagMethods = {
  "tags.list": ({ userId }) => getUserTags(userId, true),
  "tags.create": (ctx) => ctx.act(() => createTag(tagInput(ctx))),
  "tags.update": (ctx) =>
    ctx.act(() => updateTag(ctx.params.id("tagId"), tagInput(ctx))),
  "tags.delete": ({ params, act }) => act(() => deleteTag(params.id("tagId"))),
} satisfies Record<string, Method>;

export const challengeMethods = {
  "challenges.list": async ({ userId, params, out }) => {
    const owner = params.text("userId") ?? userId;
    if (!(await canSee(owner, userId, "goal"))) return [];
    const challenges = await getChallenges(owner, {
      isOwner: owner === userId,
      maxBooks: 500,
    });
    return challenges.map((c) => ({
      id: c.id,
      title: c.title,
      kind: c.kind,
      value: c.value,
      detail: c.detail,
      target: c.target,
      featured: c.featured,
      timeless: c.timeless,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      books: c.books.map((b) => out.cover(b)),
    }));
  },
  "challenges.create": ({ params, act }) =>
    act(() =>
      createChallenge({
        title: params.requiredText("title"),
        kind: params.requiredOneOf("kind", CHALLENGE_KINDS),
        value: params.text("value") ?? null,
        target: params.requiredNumber("target"),
        startsAt: params.text("startsAt") ?? undefined,
        endsAt: params.text("endsAt") ?? undefined,
      }),
    ),
  "challenges.feature": ({ params, act }) =>
    act(() => featureTrophy(params.text("challengeId") ?? null)),
  "challenges.delete": ({ params, act }) =>
    act(() => deleteChallenge(params.id("challengeId"))),
} satisfies Record<string, Method>;

const day = (d: Date | null) => (d ? toISODay(d) : null);

const shapeLoan = (l: Loan, out: Entities) => ({
  id: l.id,
  bookId: out.book(l.bookId),
  person: l.person,
  lentAt: day(l.lentAt),
  dueAt: day(l.dueAt),
  returnedAt: day(l.returnedAt),
  note: l.note,
});

export const loanMethods = {
  "loans.list": async ({ userId, out }) => {
    const loans = await db.loan.findMany({
      where: { userId },
      orderBy: [
        { returnedAt: { sort: "desc", nulls: "first" } },
        { lentAt: "desc" },
      ],
    });
    return loans.map((l) => shapeLoan(l, out));
  },
  "loans.openFor": async ({ userId, params, out }) => {
    const loan = await db.loan.findFirst({
      where: {
        userId,
        returnedAt: null,
        bookId: { in: await editionIds(params.id("bookId")) },
      },
    });
    return loan && shapeLoan(loan, out);
  },
  "loans.create": ({ params, act }) =>
    act(() =>
      lendBook(params.id("bookId"), {
        person: params.requiredText("person"),
        lentAt: params.text("lentAt"),
        dueAt: params.text("dueAt"),
        note: params.text("note"),
      }),
    ),
  "loans.update": async ({ userId, params, act }) => {
    const id = params.id("loanId");
    const current = await db.loan.findFirst({
      where: { id, userId },
      select: { lentAt: true },
    });
    await act(() =>
      updateLoan(id, {
        person: params.requiredText("person"),
        lentAt: day(current?.lentAt ?? null),
        dueAt: params.text("dueAt"),
        note: params.text("note"),
      }),
    );
  },
  "loans.return": ({ params, act }) =>
    act(() => returnLoan(params.id("loanId"), params.text("returnedAt"))),
  "loans.delete": ({ params, act }) =>
    act(() => deleteLoan(params.id("loanId"))),
} satisfies Record<string, Method>;

const shapeAction = (a: ActionCard, out: Entities) => ({
  id: a.id,
  kind: a.kind,
  title: a.title,
  detail: a.detail,
  bookId: a.book ? out.cover({ ...a.book.cover, id: a.book.id }) : null,
  status: a.status,
  result: a.result,
  text: a.text ?? null,
  items: a.items ?? [],
  notice: a.notice ?? null,
});

const shapeBlock = (b: Block, out: Entities) =>
  b.type === "books"
    ? {
        type: b.type,
        at: b.at ?? 0,
        title: b.title,
        bookIds: b.books.map((x) => out.cover({ ...x.cover, id: x.id })),
      }
    : { type: b.type, at: b.at ?? 0, action: shapeAction(b.action, out) };

export const assistantMethods = {
  "assistant.threads": ({ userId }) => getAssistantThreads(userId),
  "assistant.thread": async ({ userId, params, out }) => {
    const thread = await getAssistantThread(userId, params.id("threadId"));
    if (!thread)
      throw new ApiError(404, "not_found", "Essa conversa não existe mais.");
    return {
      ...thread,
      messages: thread.messages.map((m) => ({
        ...m,
        blocks: m.blocks.map((b) => shapeBlock(b, out)),
      })),
    };
  },
  "assistant.share": ({ params, act }) =>
    act(() => setAssistantDataSharing(params.flag("enabled") ?? false)),
  "assistant.confirm": async ({ params, act, out }) => {
    const action = await act(() =>
      confirmAssistantAction(params.id("messageId"), params.id("actionId")),
    );
    return shapeAction(action!, out);
  },
  "assistant.dismiss": async ({ params, act, out }) => {
    const action = await act(() =>
      dismissAssistantAction(params.id("messageId"), params.id("actionId")),
    );
    return shapeAction(action!, out);
  },
  "assistant.report": ({ params, act }) =>
    act(() =>
      reportAssistantAnswer({
        messageId: params.id("messageId"),
        reason: params.requiredText("reason") as AssistantReportReason,
        details: params.text("details"),
      }),
    ),
  "assistant.delete": ({ params, act }) =>
    act(() => deleteAssistantThread(params.id("threadId"))),
} satisfies Record<string, Method>;

export const importMethods = {
  "import.start": ({ form, act }) =>
    act(() => startImport(form ?? new FormData())),
  "import.last": async ({ userId }) =>
    (await getImportHistory(userId))[0] ?? null,
  "import.state": ({ userId, params }) =>
    getImportState(userId, params.id("jobId")),
  "import.process": ({ params, act }) =>
    act(() => processImport(params.id("jobId"), params.number("after") ?? -1)),
  "import.retry": ({ params, act }) =>
    act(() => retryNotFound(params.id("jobId"))),
  "import.cancel": ({ params, act }) =>
    act(() => cancelImport(params.id("jobId"))),
} satisfies Record<string, Method>;
