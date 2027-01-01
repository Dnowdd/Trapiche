import type { CSSProperties } from "react";
import { boat, HULL, sceneOf, wave } from "./cordel";
import { longestWord } from "./cover-title";
import { C, clipText, fit } from "./og";

export const svgSrc = (svg: string) =>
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
  const art = svgSrc(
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
              Math.min(
                fit(text, [
                  [12, 17],
                  [20, 14.5],
                  [34, 11.5],
                  [52, 9.2],
                  [70, 7.8],
                ]),
                140 / longestWord(text),
              ),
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
      src={svgSrc(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 60 100 35"><path d="${HULL}" fill="${hull}"/></svg>`,
      )}
    />
  );
}

export function SailingBoat({
  color = C.ink,
  width,
}: {
  color?: string;
  width: number;
}) {
  return (
    <img
      alt=""
      width={width}
      height={width}
      src={svgSrc(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${boat(0, 3, 1, color)}</svg>`,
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
      src={svgSrc(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><path d="${body(34, 540, 34)}" fill="#0f6476"/><path d="${body(72, 432, 30)}" fill="#0b4353"/></svg>`,
      )}
    />
  );
}
