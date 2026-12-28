import { toCover } from "@/lib/books";
import { spanDays } from "@/lib/dates";
import { db } from "@/lib/db";
import {
  C,
  clipText,
  Cover,
  fit,
  fmtNum,
  renderPng,
  Stars,
  Wordmark,
} from "@/lib/og";
import { getViewerId } from "@/lib/session";
import { editionIds } from "@/lib/works";

const SIZE = { width: 1080, height: 1920 };

const plural = (n: number, one: string, many: string) =>
  `${fmtNum(n)} ${n === 1 ? one : many}`;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ bookId: string }> },
) {
  const { bookId } = await params;
  const userId = await getViewerId();
  if (!userId)
    return Response.json({ error: "Entre na sua conta." }, { status: 401 });
  const [entry, reading, review] = await Promise.all([
    db.userBook.findUnique({
      where: { userId_bookId: { userId, bookId } },
      select: {
        status: true,
        book: true,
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
  const facts = [
    entry.book.pageCount
      ? plural(entry.book.pageCount, "página", "páginas")
      : null,
    days ? plural(days, "dia", "dias") : null,
    reading && reading.number > 1 ? `${reading.number}ª leitura` : null,
  ].filter(Boolean);
  const title = clipText(cover.title, 90);

  const image = await renderPng(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        backgroundColor: C.dark,
        backgroundImage:
          "radial-gradient(ellipse 1100px 900px at 50% 45%, rgba(255,231,103,0.22), rgba(43,39,16,0) 70%)",
        fontFamily: "Inter",
        padding: "150px 90px 150px",
      }}
    >
      <div
        style={{
          display: "flex",
          fontFamily: "Mono",
          fontSize: 34,
          letterSpacing: 5,
          textTransform: "uppercase",
          color: C.yellow,
        }}
      >
        Terminei de ler
      </div>
      <div style={{ display: "flex", marginTop: 80 }}>
        <Cover
          src={null}
          title={cover.title}
          author={cover.author}
          width={520}
          palette={cover.palette}
          shadow={false}
          style={{
            transform: "rotate(-3deg)",
            borderRadius: 13,
            boxShadow: "0 40px 90px rgba(0,0,0,0.45)",
          }}
        />
      </div>
      <div
        style={{
          marginTop: 90,
          display: "flex",
          justifyContent: "center",
          textAlign: "center",
          fontFamily: "Fraunces",
          fontWeight: 800,
          fontSize: fit(title, [
            [18, 104],
            [36, 84],
            [60, 66],
            [90, 54],
          ]),
          lineHeight: 1.05,
          letterSpacing: -2,
          color: C.cream,
        }}
      >
        {title}
      </div>
      <div
        style={{
          marginTop: 22,
          display: "flex",
          textAlign: "center",
          fontSize: 38,
          color: C.creamDeep,
        }}
      >
        {clipText(cover.author, 44)}
      </div>
      {review && (
        <div style={{ marginTop: 48, display: "flex" }}>
          <Stars value={review.rating} size={76} />
        </div>
      )}
      {facts.length > 0 && (
        <div
          style={{
            marginTop: 40,
            display: "flex",
            fontFamily: "Mono",
            fontSize: 30,
            color: C.creamDeep,
            opacity: 0.85,
          }}
        >
          {facts.join(" · ")}
        </div>
      )}
      <div
        style={{
          marginTop: "auto",
          width: "100%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Wordmark size={48} />
        <div
          style={{
            display: "flex",
            fontFamily: "Mono",
            fontSize: 30,
            color: C.creamDeep,
          }}
        >
          {`@${entry.user.handle}`}
        </div>
      </div>
    </div>,
    SIZE,
  );
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
