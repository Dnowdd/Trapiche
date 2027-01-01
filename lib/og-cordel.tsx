import type { CSSProperties } from "react";
import { C, clipText, fit } from "./og";

const HULL =
  "M5 62C21 61 38 65 50 74C62 65 79 61 95 62C97.5 62.2 98.2 63.9 97 66L89 80C87 83 85 84 81 84C71 84 61 87 53 92Q50 94 47 92C39 87 29 84 19 84C15 84 13 83 11 80L3 66C1.8 63.9 2.5 62.2 5 62Z";
const SAILS =
  "M10 54C8 54 7 53 7.5 50.5C11 31 30 13 48 5C50 4 52 5 51 8C45 26 44 47 46 64C36 58 24 54 10 54ZM54 64C53 55 52 39 54 24C54.4 21.3 56 20.8 58 22C72 30 83 41 91 51C92.6 53 91.5 54 89 54C75 54 63 58 54 64Z";

const wave = (y: number, width: number, step: number, rise: number) => {
  let d = `M0 ${y}`;
  for (let x = 0; x < width; x += step)
    d += `q${step / 4} ${-rise} ${step / 2} 0t${step / 2} 0`;
  return d;
};

const rays = (cx: number, cy: number, from: number, to: number, floor = 1) =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    if (Math.sin(a) > floor) return "";
    const at = (r: number) =>
      `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
    return `M${at(from)}L${at(i % 2 ? to : to * 0.88)}`;
  }).join("");

const STARS = [
  [48, 42],
  [96, 84],
  [148, 30],
  [262, 118],
  [44, 136],
  [352, 134],
]
  .map(
    ([x, y]) =>
      `M${x} ${y - 9}L${x + 2.6} ${y - 2.6}L${x + 9} ${y}L${x + 2.6} ${y + 2.6}L${x} ${y + 9}L${x - 2.6} ${y + 2.6}L${x - 9} ${y}L${x - 2.6} ${y - 2.6}Z`,
  )
  .join("");

const sea = (fg: string) =>
  [262, 282, 302, 322]
    .map(
      (y, i) =>
        `<path d="${wave(y, 400, 50 + i * 10, 7)}" fill="none" stroke="${fg}" stroke-width="${5 - i * 0.6}" stroke-linecap="round"/>`,
    )
    .join("");

const boat = (x: number, y: number, scale: number, fg: string) =>
  `<g transform="translate(${x} ${y}) scale(${scale})" fill="${fg}"><path d="${SAILS}"/><path d="${HULL}"/></g>`;

const SCENES: ((bg: string, fg: string) => string)[] = [
  (bg, fg) =>
    `<circle cx="296" cy="88" r="34" fill="${fg}"/><path d="${rays(296, 88, 46, 74)}" stroke="${fg}" stroke-width="6" stroke-linecap="round"/>${boat(52, 62, 2.15, fg)}${sea(fg)}`,
  (bg, fg) =>
    `<circle cx="300" cy="74" r="40" fill="${fg}"/><circle cx="318" cy="62" r="36" fill="${bg}"/><path d="${STARS}" fill="${fg}"/>${boat(100, 78, 2, fg)}${sea(fg)}`,
  (bg, fg) =>
    `<circle cx="200" cy="160" r="94" fill="${fg}"/><path d="${rays(200, 160, 108, 142, 0.3)}" stroke="${fg}" stroke-width="7" stroke-linecap="round"/>${boat(125, 92, 1.5, bg)}${sea(fg)}`,
  (bg, fg) =>
    `<circle cx="92" cy="80" r="30" fill="${fg}"/><path d="${rays(92, 80, 41, 62)}" stroke="${fg}" stroke-width="5" stroke-linecap="round"/><path d="M196 128L222 84H334L360 128Z" fill="${fg}"/><path d="M208 136H348V200H208Z" fill="${fg}"/><path d="M234 200V166a14 14 0 0 1 28 0V200ZM286 156H324V180H286Z" fill="${bg}"/><path d="M170 206H400V220H170Z" fill="${fg}"/><path d="M190 220V270M246 220V270M302 220V270M358 220V270" stroke="${fg}" stroke-width="11"/>${boat(22, 148, 1.28, fg)}${sea(fg)}`,
];

function sceneOf(key: string) {
  let h = 0;
  for (const c of key) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0;
  return SCENES[Math.imul(h, 0x9e3779b1) >>> 30];
}

const src = (svg: string) =>
  `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

export function CordelCover({
  id,
  title,
  author,
  palette,
  width,
  style,
}: {
  id: string;
  title: string;
  author: string;
  palette: { bg: string; fg: string };
  width: number;
  style?: CSSProperties;
}) {
  const u = width / 100;
  const { bg, fg } = palette;
  const text = clipText(title, 70);
  const art = src(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 340" width="400" height="340">${sceneOf(id)(bg, fg)}</svg>`,
  );
  return (
    <div
      style={{
        display: "flex",
        flexShrink: 0,
        width,
        height: width * 1.5,
        padding: 4 * u,
        backgroundColor: bg,
        borderRadius: 2 * u,
        boxShadow: `0 ${4 * u}px ${9 * u}px rgba(52,54,0,0.35)`,
        ...style,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          height: "100%",
          padding: `${6 * u}px ${5 * u}px ${5 * u}px`,
          border: `${0.9 * u}px solid ${fg}`,
          borderRadius: 1.2 * u,
          color: fg,
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Franklin",
            fontWeight: 600,
            fontSize: 4.6 * u,
            textAlign: "center",
          }}
        >
          {clipText(author, 34)}
        </div>
        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            fontFamily: "Bricolage",
            fontWeight: 800,
            fontSize:
              u *
              fit(text, [
                [12, 17],
                [20, 14.5],
                [34, 11.5],
                [52, 9.2],
                [70, 7.8],
              ]),
            lineHeight: 0.98,
            letterSpacing: -0.35 * u,
          }}
        >
          {text}
        </div>
        <img alt="" src={art} width={80 * u} height={68 * u} />
      </div>
    </div>
  );
}

export function HullOnSea({
  hull = C.ink,
  width,
}: {
  hull?: string;
  width: number;
}) {
  return (
    <img
      alt=""
      width={width}
      height={width * 0.35}
      src={src(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 60 100 35"><path d="${HULL}" fill="${hull}"/></svg>`,
      )}
    />
  );
}

export function StorySea({ width, height }: { width: number; height: number }) {
  const body = (y: number, step: number, rise: number) =>
    `${wave(y, width, step, rise)}V${height}H0Z`;
  return (
    <img
      alt=""
      width={width}
      height={height}
      src={src(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><path d="${body(34, 540, 34)}" fill="#0f6476"/><path d="${body(72, 432, 30)}" fill="#0b4353"/></svg>`,
      )}
    />
  );
}
