import type { NextRequest } from "next/server";
import { MONTHS_LONG } from "@/lib/dates";
import { db } from "@/lib/db";
import { C, clipText, fit, fmtNum, ogImage, OG_SIZE, Wordmark } from "@/lib/og";
import { CordelCover, HullOnSea, SailingBoat, StorySea } from "@/lib/og-cordel";
import { privacySelect, profileAccess } from "@/lib/privacy";
import { getRetrospective, retroPeriod } from "@/lib/queries/stats";
import { tooManyImages } from "@/lib/rate-limit";
import { siteHost } from "@/lib/seo";

const SEA = 150;

const hours = (minutes: number) =>
  minutes >= 60 ? `${fmtNum(Math.round(minutes / 60))}h` : `${minutes}min`;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  if (await tooManyImages(req.headers))
    return new Response("Muitas imagens seguidas. Espere um minuto.", {
      status: 429,
    });
  const { handle } = await params;
  const user = await db.user.findUnique({
    where: { handle, suspendedAt: null },
    select: { id: true, name: true, ...privacySelect },
  });
  const query = req.nextUrl.searchParams;
  const period =
    user && profileAccess(user, false, false).sections.diary
      ? await retroPeriod(user.id, {
          ano: query.get("ano"),
          mes: query.get("mes"),
        })
      : null;
  if (!user || !period) return new Response("Not found", { status: 404 });

  const { year, month } = period;
  const data = await getRetrospective(user.id, year, month);
  const t = data.totals;
  const books = [...new Map(data.books.map((b) => [b.id, b])).values()].slice(
    0,
    5,
  );
  const n = books.length;
  const mid = (n - 1) / 2;
  const width = n <= 1 ? 262 : n <= 3 ? 220 : 192;
  const overlap = n <= 3 ? 74 : 104;
  const first = clipText(user.name.split(" ")[0], 16);
  const head = month ? MONTHS_LONG[month - 1] : String(year);
  const stats = [
    t.books > 0 && {
      value: fmtNum(t.books),
      label: t.books === 1 ? "livro" : "livros",
    },
    t.pages > 0 && {
      value: fmtNum(t.pages),
      label: t.pages === 1 ? "página" : "páginas",
    },
    t.minutes > 0 && { value: hours(t.minutes), label: "de leitura" },
  ].filter((s) => s !== false);

  return ogImage(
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
          top: 62,
          left: 840,
          width: 250,
          height: 250,
          borderRadius: 125,
          backgroundColor: C.cream,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 50,
          left: 64,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Bricolage",
            fontWeight: 800,
            fontSize: month
              ? fit(head, [
                  [5, 180],
                  [7, 138],
                  [99, 108],
                ])
              : 212,
            lineHeight: 0.92,
            letterSpacing: month ? -5 : -10,
          }}
        >
          {head}
        </div>
        <div
          style={{
            marginTop: month ? 30 : 12,
            display: "flex",
            fontFamily: "Bricolage",
            fontWeight: 600,
            fontSize: month ? 38 : 46,
            letterSpacing: -1,
          }}
        >
          {month
            ? `de ${year} em livros, por ${first}`
            : `de ${first} em livros`}
        </div>
        <div style={{ marginTop: 38, display: "flex", gap: 44 }}>
          {stats.map((s) => (
            <div
              key={s.label}
              style={{ display: "flex", flexDirection: "column" }}
            >
              <div
                style={{
                  display: "flex",
                  fontFamily: "Bricolage",
                  fontWeight: 800,
                  fontSize: 58,
                  lineHeight: 1,
                  letterSpacing: -2,
                }}
              >
                {s.value}
              </div>
              <div
                style={{
                  marginTop: 6,
                  display: "flex",
                  fontSize: 24,
                  color: C.ink2,
                }}
              >
                {s.label}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 0,
          right: 44,
          width: 580,
          height: OG_SIZE.height - 78,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
        }}
      >
        {books.map((b, i) => (
          <div
            key={b.id}
            style={{
              display: "flex",
              marginLeft: i ? -overlap : 0,
              marginBottom: 74 - Math.abs(i - mid) * 20,
            }}
          >
            <CordelCover
              id={b.id}
              title={b.title}
              author={b.author}
              palette={b.palette}
              width={width}
              style={{ transform: `rotate(${(i - mid) * 7}deg)` }}
            />
          </div>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: n ? 586 : 740,
          bottom: n ? 44 : 84,
          display: "flex",
        }}
      >
        {n ? <HullOnSea width={560} /> : <SailingBoat width={380} />}
      </div>
      <div
        style={{ position: "absolute", left: 0, bottom: 0, display: "flex" }}
      >
        <StorySea width={OG_SIZE.width} height={SEA} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          bottom: 28,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Wordmark size={30} />
        <div
          style={{
            display: "flex",
            fontWeight: 600,
            fontSize: 26,
            color: C.yellow,
          }}
        >
          {siteHost()}
        </div>
      </div>
    </div>,
    "recap",
  );
}
