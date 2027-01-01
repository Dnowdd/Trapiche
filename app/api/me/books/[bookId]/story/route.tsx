import { bookSummarySelect, toCover } from "@/lib/books";
import { spanDays } from "@/lib/dates";
import { db } from "@/lib/db";
import { C, fmtNum, renderPng, Stars, Wordmark } from "@/lib/og";
import { CordelCover, HullOnSea, StorySea } from "@/lib/og-cordel";
import { pagesOf } from "@/lib/progress";
import { tooManyImages } from "@/lib/rate-limit";
import { siteHost } from "@/lib/seo";
import { getViewerId } from "@/lib/session";
import { editionIds } from "@/lib/works";

const SIZE = { width: 1080, height: 1920 };

const plural = (n: number, one: string, many: string) =>
  `${fmtNum(n)} ${n === 1 ? one : many}`;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ bookId: string }> },
) {
  const { bookId } = await params;
  const userId = await getViewerId();
  if (!userId)
    return Response.json({ error: "Entre na sua conta." }, { status: 401 });
  if (await tooManyImages(req.headers))
    return Response.json(
      { error: "Muitas imagens seguidas. Espere um minuto." },
      { status: 429 },
    );
  const [entry, reading, review] = await Promise.all([
    db.userBook.findUnique({
      where: { userId_bookId: { userId, bookId } },
      select: {
        status: true,
        pageCount: true,
        book: { select: bookSummarySelect },
        user: { select: { handle: true } },
      },
    }),
    db.reading.findFirst({
      where: { userId, bookId, status: "FINISHED" },
      orderBy: { number: "desc" },
    }),
    db.review.findFirst({
      where: { userId, bookId: { in: await editionIds(bookId) } },
      select: { rating: true },
    }),
  ]);
  if (!entry || (entry.status !== "READ" && !reading))
    return Response.json(
      { error: "Você ainda não terminou este livro." },
      { status: 404 },
    );

  const cover = toCover(entry.book);
  const days = reading ? spanDays(reading) : null;
  const pages = pagesOf(entry, entry.book);
  const facts = [
    pages ? plural(pages, "página", "páginas") : null,
    days ? plural(days, "dia", "dias") : null,
    reading && reading.number > 1 ? `${reading.number}ª leitura` : null,
  ].filter(Boolean);
  const image = await renderPng(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        position: "relative",
        backgroundColor: C.yellow,
        fontFamily: "Franklin",
        color: C.cream,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 430,
          left: 720,
          width: 290,
          height: 290,
          borderRadius: 145,
          backgroundColor: C.cream,
        }}
      />
      <div
        style={{
          display: "flex",
          marginTop: 170,
          fontFamily: "Bricolage",
          fontWeight: 800,
          fontSize: 96,
          letterSpacing: -3,
          color: C.ink,
        }}
      >
        Terminei de ler
      </div>
      <div style={{ display: "flex", marginTop: 56 }}>
        <CordelCover
          id={cover.id}
          title={cover.title}
          author={cover.author}
          palette={cover.palette}
          width={620}
          style={{ transform: "rotate(-3deg)" }}
        />
      </div>
      <div
        style={{ position: "absolute", top: 1130, left: 90, display: "flex" }}
      >
        <HullOnSea width={900} />
      </div>
      <div
        style={{ position: "absolute", left: 0, bottom: 0, display: "flex" }}
      >
        <StorySea width={SIZE.width} height={640} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 90,
          right: 90,
          top: 1450,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {review && <Stars value={review.rating} size={84} />}
        {facts.length > 0 && (
          <div style={{ marginTop: 22, display: "flex", fontSize: 38 }}>
            {facts.join(", ")}
          </div>
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left: 90,
          right: 90,
          bottom: 130,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Wordmark size={56} />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
          }}
        >
          <div
            style={{
              display: "flex",
              fontWeight: 600,
              fontSize: 42,
              color: C.yellow,
            }}
          >
            {siteHost()}
          </div>
          <div style={{ marginTop: 4, display: "flex", fontSize: 32 }}>
            {`@${entry.user.handle}`}
          </div>
        </div>
      </div>
    </div>,
    SIZE,
  );
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
