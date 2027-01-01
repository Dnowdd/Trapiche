import {
  C,
  clipLines,
  clipText,
  fit,
  fitBox,
  renderPng,
  Wordmark,
} from "@/lib/og";
import { CordelCover, SailingBoat, StorySea } from "@/lib/og-cordel";
import { canSeeQuote, getPublicQuote } from "@/lib/queries/quotes";
import { tooManyImages } from "@/lib/rate-limit";
import { siteHost } from "@/lib/seo";
import { getViewerId } from "@/lib/session";

const SIZE = { width: 1080, height: 1920 };
const TEXT = { width: 900, height: 800, lineHeight: 1.24, max: 520 };

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (await tooManyImages(req.headers))
    return Response.json(
      { error: "Muitas imagens seguidas. Espere um minuto." },
      { status: 429 },
    );
  const [quote, viewerId] = await Promise.all([
    getPublicQuote(id),
    getViewerId(),
  ]);
  if (!quote || (viewerId && !(await canSeeQuote(id, viewerId))))
    return Response.json(
      { error: "Esta citação não está disponível." },
      { status: 404 },
    );

  const { book } = quote;
  const text = clipLines(quote.text, TEXT.max);
  const size = fitBox(
    text,
    TEXT.width,
    TEXT.height,
    TEXT.lineHeight,
    [140, 116, 96, 84, 74, 66, 58, 51, 45, 40, 35],
  );
  const image = await renderPng(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: C.yellow,
        fontFamily: "Franklin",
        color: C.ink,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 170,
          left: 90,
          width: TEXT.width,
          height: TEXT.height + 180,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            height: 180,
            marginLeft: -16,
            fontFamily: "Bricolage",
            fontWeight: 800,
            fontSize: 420,
            lineHeight: 1,
            color: C.cream,
          }}
        >
          “
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: "Bricolage",
            fontWeight: 600,
            fontSize: size,
            lineHeight: TEXT.lineHeight,
            letterSpacing: -size * 0.02,
            whiteSpace: "pre-wrap",
          }}
        >
          {text}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 1200,
          left: 90,
          right: 90,
          display: "flex",
          alignItems: "center",
          gap: 36,
        }}
      >
        <CordelCover
          id={book.id}
          title={book.title}
          author={book.author}
          palette={book.palette}
          width={150}
          style={{ transform: "rotate(-3deg)" }}
        />
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Bricolage",
              fontWeight: 800,
              fontSize: fit(book.title, [
                [24, 56],
                [44, 46],
                [999, 40],
              ]),
              lineHeight: 1.08,
              letterSpacing: -1,
            }}
          >
            {clipText(book.title, 70)}
          </div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 36 }}>
            {[
              clipText(book.author, 40),
              quote.page ? `página ${quote.page}` : null,
            ]
              .filter(Boolean)
              .join(", ")}
          </div>
        </div>
      </div>
      <div
        style={{ position: "absolute", top: 1420, right: 110, display: "flex" }}
      >
        <SailingBoat width={190} />
      </div>
      <div
        style={{ position: "absolute", left: 0, bottom: 0, display: "flex" }}
      >
        <StorySea width={SIZE.width} height={360} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 90,
          right: 90,
          bottom: 120,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Wordmark size={56} />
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
      </div>
    </div>,
    SIZE,
  );
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
