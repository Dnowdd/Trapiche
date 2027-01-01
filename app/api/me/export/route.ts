import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getViewerId } from "@/lib/session";
import { privacySelect } from "@/lib/privacy";

function visibleTitle(list: {
  title: string;
  visibility: string;
  hiddenAt: Date | null;
  members: { userId: string }[];
}) {
  return (list.visibility === "PUBLIC" && !list.hiddenAt) || list.members.length
    ? list.title
    : null;
}

export async function GET() {
  const userId = await getViewerId();
  if (!userId)
    return NextResponse.json({ error: "Entre na sua conta." }, { status: 401 });

  const book = {
    select: { id: true, title: true, authors: true, isbn13: true },
  };
  const list = {
    select: {
      title: true,
      visibility: true,
      hiddenAt: true,
      members: { where: { userId }, select: { userId: true } },
    },
  };
  const [
    user,
    shelf,
    readings,
    sessions,
    reviews,
    reviewLikes,
    comments,
    lists,
    follows,
    memberships,
    goals,
    notifications,
    reports,
    tickets,
    avatar,
    apiKeys,
    quotes,
    tags,
    imports,
    accounts,
    authSessions,
    loans,
    challenges,
    assistantThreads,
    assistantUsage,
    addedBooks,
    activities,
    listItemsAdded,
    blocks,
  ] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        handle: true,
        bio: true,
        city: true,
        image: true,
        isAdmin: true,
        createdAt: true,
        updatedAt: true,
        developerSince: true,
        suspendedAt: true,
        emailVerified: true,
        inactivityReminder: true,
        monthlyDigest: true,
        assistantShareData: true,
        lastReminderAt: true,
        lastDigestMonth: true,
        founderFeatured: true,
        ...privacySelect,
      },
    }),
    db.userBook.findMany({
      where: { userId },
      select: {
        status: true,
        statusChangedAt: true,
        liked: true,
        likedAt: true,
        favoritePosition: true,
        currentPage: true,
        pageCount: true,
        format: true,
        progressPercent: true,
        audioPosition: true,
        audioLength: true,
        abandonReason: true,
        wantsToReturn: true,
        createdAt: true,
        updatedAt: true,
        book,
      },
    }),
    db.reading.findMany({
      where: { userId },
      orderBy: [{ bookId: "asc" }, { number: "asc" }],
      select: {
        number: true,
        status: true,
        startedAt: true,
        startPrecision: true,
        endedAt: true,
        endPrecision: true,
        endPage: true,
        createdAt: true,
        book,
      },
    }),
    db.readingSession.findMany({
      where: { userId },
      orderBy: { date: "asc" },
      select: {
        date: true,
        datePrecision: true,
        pages: true,
        minutes: true,
        pageEnd: true,
        format: true,
        progressEnd: true,
        note: true,
        createdAt: true,
        book,
      },
    }),
    db.review.findMany({
      where: { userId },
      select: {
        rating: true,
        text: true,
        spoiler: true,
        hiddenAt: true,
        createdAt: true,
        updatedAt: true,
        book,
      },
    }),
    db.reviewLike.findMany({
      where: { userId },
      select: { createdAt: true, review: { select: { id: true, book } } },
    }),
    db.reviewComment.findMany({
      where: { userId },
      select: {
        text: true,
        hiddenAt: true,
        createdAt: true,
        reviewId: true,
      },
    }),
    db.list.findMany({
      where: { ownerId: userId },
      select: {
        title: true,
        note: true,
        visibility: true,
        hiddenAt: true,
        createdAt: true,
        updatedAt: true,
        members: { where: { userId }, select: { pinned: true } },
        items: {
          select: {
            createdAt: true,
            addedBy: { select: { handle: true } },
            book,
          },
        },
      },
    }),
    db.listFollow.findMany({
      where: { userId },
      select: {
        createdAt: true,
        list: { select: { id: true, title: true } },
      },
    }),
    db.listMember.findMany({
      where: { userId, list: { ownerId: { not: userId } } },
      select: {
        role: true,
        pinned: true,
        createdAt: true,
        list: { select: { id: true, title: true } },
      },
    }),
    db.readingGoal.findMany({
      where: { userId },
      orderBy: { year: "asc" },
      select: { year: true, target: true, createdAt: true, updatedAt: true },
    }),
    db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        kind: true,
        createdAt: true,
        readAt: true,
        actor: { select: { handle: true } },
      },
    }),
    db.report.findMany({
      where: { reporterId: userId },
      orderBy: { createdAt: "asc" },
      select: {
        reason: true,
        status: true,
        createdAt: true,
        resolvedAt: true,
        reviewId: true,
        commentId: true,
        quoteId: true,
        bookId: true,
        assistantMessageId: true,
        assistantQuestion: true,
        assistantAnswer: true,
      },
    }),
    db.supportTicket.findMany({
      where: { userId },
      orderBy: { number: "asc" },
      select: {
        number: true,
        subject: true,
        category: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        lastMessageAt: true,
        userReadAt: true,
        closedAt: true,
        messages: {
          orderBy: { createdAt: "asc" },
          select: {
            body: true,
            staff: true,
            createdAt: true,
            attachments: {
              select: {
                mimeType: true,
                width: true,
                height: true,
                size: true,
                createdAt: true,
                data: true,
              },
            },
          },
        },
      },
    }),
    db.userAvatar.findUnique({
      where: { userId },
      select: { mimeType: true, data: true, updatedAt: true },
    }),
    db.apiKey.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        name: true,
        prefix: true,
        canWrite: true,
        createdAt: true,
        lastUsedAt: true,
        revokedAt: true,
      },
    }),
    db.quote.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        text: true,
        page: true,
        note: true,
        private: true,
        hiddenAt: true,
        createdAt: true,
        updatedAt: true,
        book,
      },
    }),
    db.tag.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
        private: true,
        createdAt: true,
        books: {
          select: { createdAt: true, userBook: { select: { book } } },
        },
      },
    }),
    db.importJob.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        source: true,
        fileName: true,
        status: true,
        total: true,
        createdAt: true,
        finishedAt: true,
        rows: {
          orderBy: { index: "asc" },
          select: {
            title: true,
            author: true,
            isbn: true,
            shelf: true,
            rating: true,
            review: true,
            dateRead: true,
            datePrecision: true,
            tags: true,
            status: true,
            error: true,
            bookId: true,
          },
        },
      },
    }),
    db.account.findMany({
      where: { userId },
      select: {
        providerId: true,
        accountId: true,
        scope: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    db.session.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        createdAt: true,
        updatedAt: true,
        expiresAt: true,
        ipAddress: true,
        userAgent: true,
      },
    }),
    db.loan.findMany({
      where: { userId },
      orderBy: { lentAt: "asc" },
      select: {
        person: true,
        lentAt: true,
        dueAt: true,
        returnedAt: true,
        remindedAt: true,
        note: true,
        createdAt: true,
        book,
      },
    }),
    db.challenge.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        title: true,
        kind: true,
        value: true,
        target: true,
        featured: true,
        startsAt: true,
        endsAt: true,
        createdAt: true,
      },
    }),
    db.assistantThread.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        title: true,
        createdAt: true,
        updatedAt: true,
        messages: {
          orderBy: { createdAt: "asc" },
          select: {
            role: true,
            content: true,
            blocks: true,
            withAccountData: true,
            model: true,
            inputTokens: true,
            outputTokens: true,
            createdAt: true,
          },
        },
      },
    }),
    db.assistantUsage.findMany({
      where: { userId },
      orderBy: { day: "asc" },
      select: {
        day: true,
        messages: true,
        inputTokens: true,
        outputTokens: true,
      },
    }),
    db.book.findMany({
      where: { addedById: userId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        title: true,
        subtitle: true,
        authors: true,
        publisher: true,
        publishedDate: true,
        pageCount: true,
        language: true,
        categories: true,
        description: true,
        coverUrl: true,
        dimensions: true,
        isbn10: true,
        isbn13: true,
        seriesName: true,
        seriesPosition: true,
        createdAt: true,
      },
    }),
    db.activity.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        kind: true,
        rating: true,
        text: true,
        days: true,
        createdAt: true,
        book,
        list,
      },
    }),
    db.listItem.findMany({
      where: { addedById: userId, list: { ownerId: { not: userId } } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true, book, list },
    }),
    db.userBlock.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true, blocked: { select: { handle: true } } },
    }),
  ]);

  const dataUri = (mimeType: string, data: Uint8Array) =>
    `data:${mimeType};base64,${Buffer.from(data).toString("base64")}`;

  const body = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      user,
      shelf,
      readings,
      sessions,
      reviews,
      likedReviews: reviewLikes.map((l) => ({
        ...l.review,
        likedAt: l.createdAt,
      })),
      comments,
      lists: lists.map(({ members, items, ...l }) => ({
        ...l,
        pinned: members[0]?.pinned ?? false,
        items: items.map((i) => ({
          createdAt: i.createdAt,
          addedBy: i.addedBy?.handle ?? null,
          book: i.book,
        })),
      })),
      followedLists: follows.map((f) => ({
        ...f.list,
        followedAt: f.createdAt,
      })),
      addedToOthersLists: listItemsAdded.map((i) => ({
        createdAt: i.createdAt,
        list: visibleTitle(i.list),
        book: i.book,
      })),
      sharedLists: memberships,
      activity: activities.map((a) => ({
        ...a,
        list: a.list && visibleTitle(a.list),
      })),
      readingGoals: goals,
      notifications: notifications.map((n) => ({
        kind: n.kind,
        from: n.actor.handle,
        createdAt: n.createdAt,
        readAt: n.readAt,
      })),
      reports,
      blockedReaders: blocks.map((b) => ({
        handle: b.blocked.handle,
        blockedAt: b.createdAt,
      })),
      supportTickets: tickets.map((t) => ({
        ...t,
        messages: t.messages.map((m) => ({
          body: m.body,
          from: m.staff ? "support" : "you",
          createdAt: m.createdAt,
          attachments: m.attachments.map((a) => ({
            width: a.width,
            height: a.height,
            size: a.size,
            createdAt: a.createdAt,
            image: dataUri(a.mimeType, a.data),
          })),
        })),
      })),
      apiKeys,
      quotes,
      tags: tags.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        private: t.private,
        createdAt: t.createdAt,
        books: t.books.map((b) => ({
          ...b.userBook.book,
          taggedAt: b.createdAt,
        })),
      })),
      imports,
      loginMethods: accounts.map((a) => ({
        provider: a.providerId === "credential" ? "email" : a.providerId,
        accountId: a.accountId,
        scope: a.scope,
        linkedAt: a.createdAt,
        updatedAt: a.updatedAt,
      })),
      loginSessions: authSessions,
      loans,
      challenges,
      addedBooks,
      assistant: {
        conversations: assistantThreads.map((t) => ({
          title: t.title,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          messages: t.messages.map((m) => ({
            from: m.role === "USER" ? "you" : "assistant",
            text: m.content,
            cards: m.blocks,
            usedAccountData: m.withAccountData,
            model: m.model,
            inputTokens: m.inputTokens,
            outputTokens: m.outputTokens,
            createdAt: m.createdAt,
          })),
        })),
        messagesPerDay: assistantUsage,
      },
      avatar: avatar
        ? {
            updatedAt: avatar.updatedAt,
            image: dataUri(avatar.mimeType, avatar.data),
          }
        : null,
    },
    null,
    2,
  );
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="trapiche-${user.handle}.json"`,
    },
  });
}
