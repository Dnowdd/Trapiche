import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TIER_COLOR } from "@/components/challenges/trophy";
import {
  countBooks,
  TIER_LABEL,
  tierOf,
  TIERS,
  TROPHIES,
  trophyOf,
  type TrophyId,
} from "@/lib/challenges";
import { db } from "@/lib/db";
import { FOUNDER, founderSince } from "@/lib/founder";
import { C, clipText, fitBox, renderPng, Wordmark } from "@/lib/og";
import { CordelCover, SailingBoat, StorySea, svgSrc } from "@/lib/og-cordel";
import { getChallenges } from "@/lib/queries/challenges";
import { tooManyImages } from "@/lib/rate-limit";
import { siteHost } from "@/lib/seo";
import { getViewerId } from "@/lib/session";

const SIZE = { width: 1080, height: 1920 };
const TITLE = { width: 900, height: 280, lineHeight: 1.02 };
const MEDAL = 640;
const COLUMNS = 6;
const PIECE = 100;

let sheet: string | null = null;

function trophyArt(id: TrophyId) {
  sheet ??= readFileSync(
    join(process.cwd(), "public/trophies/color.svg"),
    "utf8",
  );
  const index = TROPHIES.indexOf(id);
  const x = (index % COLUMNS) * PIECE;
  const y = Math.floor(index / COLUMNS) * PIECE;
  return svgSrc(
    sheet.replace(
      /viewBox="[^"]+" width="\d+" height="\d+"/,
      `viewBox="${x} ${y} ${PIECE} ${PIECE}" width="600" height="600"`,
    ),
  );
}

async function wonTrophy(id: string, userId: string, joinedAt: Date) {
  if (id === FOUNDER.id) {
    const since = founderSince(joinedAt);
    return since
      ? { ...FOUNDER, goal: `No Trapiche ${since}`, books: [] }
      : null;
  }
  const c = (await getChallenges(userId, { maxBooks: 5 })).find(
    (c) => c.id === id && c.complete,
  );
  if (!c) return null;
  return {
    title: c.title,
    trophy: trophyOf(c),
    tier: tierOf(c),
    goal:
      c.kind === "ANY"
        ? countBooks(c.target)
        : `${countBooks(c.target)} ${c.detail}`,
    books: c.books,
  };
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = await getViewerId();
  if (!userId)
    return Response.json({ error: "Entre na sua conta." }, { status: 401 });
  if (await tooManyImages(req.headers))
    return Response.json(
      { error: "Muitas imagens seguidas. Espere um minuto." },
      { status: 429 },
    );
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { handle: true, createdAt: true },
  });
  const won = await wonTrophy(id, userId, user.createdAt);
  if (!won)
    return Response.json(
      { error: "Você ainda não ganhou este troféu." },
      { status: 404 },
    );

  const metal = TIER_COLOR[won.tier];
  const title = clipText(won.title, 80);
  const size = fitBox(
    title,
    TITLE.width,
    TITLE.height,
    TITLE.lineHeight,
    [132, 116, 102, 90, 78, 68, 58],
  );
  const mid = (won.books.length - 1) / 2;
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
        color: C.ink,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          marginTop: 150,
          fontWeight: 600,
          fontSize: 46,
        }}
      >
        Ganhei um troféu de {TIER_LABEL[won.tier]}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: TITLE.width,
          height: TITLE.height,
          marginTop: 20,
          textAlign: "center",
          textWrap: "balance",
          fontFamily: "Bricolage",
          fontWeight: 800,
          fontSize: size,
          lineHeight: TITLE.lineHeight,
          letterSpacing: -size * 0.03,
        }}
      >
        {title}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginTop: 30,
          width: MEDAL,
          height: MEDAL,
          borderRadius: MEDAL / 2,
          border: `26px solid ${metal}`,
          backgroundColor: C.cream,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori only draws <img>. */}
        <img
          alt=""
          src={trophyArt(won.trophy)}
          width={MEDAL * 0.7}
          height={MEDAL * 0.7}
        />
      </div>
      <div style={{ display: "flex", gap: 20, marginTop: 34 }}>
        {TIERS.map((t, i) => (
          <div
            key={t}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: metal,
              opacity: i <= TIERS.indexOf(won.tier) ? 1 : 0.25,
            }}
          />
        ))}
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 30,
          fontWeight: 600,
          fontSize: 42,
        }}
      >
        {clipText(won.goal, 46)}
      </div>
      <div
        style={{
          position: "absolute",
          top: 1390,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
        }}
      >
        {!won.books.length && (
          <div style={{ display: "flex", marginTop: -40 }}>
            <SailingBoat width={270} />
          </div>
        )}
        {won.books.map((b, i) => (
          <div
            key={b.id}
            style={{
              display: "flex",
              marginLeft: i ? -14 : 0,
              marginTop: Math.abs(i - mid) * 16,
            }}
          >
            <CordelCover
              id={b.id}
              title={b.title}
              author={b.author}
              palette={b.palette}
              width={190}
              style={{ transform: `rotate(${(i - mid) * 5}deg)` }}
            />
          </div>
        ))}
      </div>
      <div
        style={{ position: "absolute", left: 0, bottom: 0, display: "flex" }}
      >
        <StorySea width={SIZE.width} height={340} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 90,
          right: 90,
          bottom: 90,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          color: C.cream,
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
            {`@${user.handle}`}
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
