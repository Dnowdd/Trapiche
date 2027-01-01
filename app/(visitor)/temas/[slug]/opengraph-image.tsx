import { longestWord } from "@/lib/cover-title";
import {
  BrandCard,
  C,
  fit,
  ogImage,
  OG_SIZE,
  OG_TYPE,
  Wordmark,
} from "@/lib/og";
import { svgSrc } from "@/lib/og-cordel";
import { findThemePage, THEME_INK, themePaper } from "@/lib/theme-pages";
import { THEME_SCENES } from "@/lib/theme-scenes";

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Livros brasileiros por tema no Trapiche";

const BOOKLET = { width: 340, height: 510, left: 780, top: 76 };
const ROPE = svgSrc(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 90"><path d="M0 8Q560 12 ${BOOKLET.left + BOOKLET.width / 2} 64Q1060 20 1200 12" fill="none" stroke="#b98b45" stroke-width="6"/></svg>`,
);

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const theme = findThemePage((await params).slug);
  if (!theme) return ogImage(<BrandCard />);
  const paper = themePaper(theme.slug);
  const scene = svgSrc(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 340" width="400" height="340">${THEME_SCENES[theme.slug](paper, THEME_INK)}</svg>`,
  );

  return ogImage(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: C.cream,
        fontFamily: "Franklin",
        color: C.ink,
      }}
    >
      <img
        alt=""
        src={ROPE}
        width={1200}
        height={90}
        style={{ position: "absolute", top: 0, left: 0 }}
      />
      <div
        style={{
          position: "absolute",
          left: BOOKLET.left,
          top: BOOKLET.top,
          width: BOOKLET.width,
          height: BOOKLET.height,
          display: "flex",
          padding: 14,
          backgroundColor: paper,
          color: THEME_INK,
          borderRadius: 6,
          boxShadow: "0 18px 36px rgba(52,54,0,0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            width: "100%",
            height: "100%",
            padding: "26px 12px 12px",
            border: `3px solid ${THEME_INK}`,
            borderRadius: 4,
          }}
        >
          <div
            style={{
              display: "flex",
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              fontFamily: "Bricolage",
              fontWeight: 800,
              fontSize: Math.min(50, 330 / longestWord(theme.name)),
              lineHeight: 1.02,
              letterSpacing: -1.2,
            }}
          >
            {theme.name}
          </div>
          <img alt="" src={scene} width={280} height={238} />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: BOOKLET.left + BOOKLET.width / 2 - 12,
          top: 48,
          width: 24,
          height: 58,
          display: "flex",
          borderRadius: 4,
          backgroundColor: "#b98b45",
          boxShadow: "0 2px 4px rgba(52,54,0,0.4)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 72,
          top: 120,
          bottom: 64,
          width: 640,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Bricolage",
            fontWeight: 800,
            fontSize: fit(theme.title, [
              [26, 88],
              [36, 76],
              [999, 66],
            ]),
            lineHeight: 1,
            letterSpacing: -2.5,
          }}
        >
          {theme.title}
        </div>
        <Wordmark size={40} color={C.ink} />
      </div>
    </div>,
  );
}
