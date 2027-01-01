import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CSSProperties, ReactNode } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { sharpCover } from "./cover-url";
import { db } from "./db";
import { ISBNDB_COVERS_HOST } from "./isbndb";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/jpeg";

export const C = {
  yellow: "#ffe767",
  yellowDeep: "#f5dd5c",
  yellowSoft: "#fff1a8",
  cream: "#fff8d5",
  creamCard: "#fffddf",
  creamDeep: "#f8e99d",
  ink: "#343600",
  ink2: "#433e12",
  ink3: "#66623d",
  ink4: "#7c7d58",
  dark: "#0b4353",
  darker: "#083440",
};

const FONT_FILES = [
  ["Bricolage", "bricolage-grotesque-latin-600-normal.ttf", 600, "normal"],
  ["Bricolage", "bricolage-grotesque-latin-800-normal.ttf", 800, "normal"],
  ["Bricolage", "bricolage-grotesque-latin-500-normal.ttf", 500, "normal"],
  ["Franklin", "libre-franklin-latin-400-normal.ttf", 400, "normal"],
  ["Franklin", "libre-franklin-latin-600-normal.ttf", 600, "normal"],
  ["Franklin", "libre-franklin-latin-800-normal.ttf", 800, "normal"],
] as const;

let loadedFonts:
  | {
      name: string;
      data: Buffer;
      weight: 400 | 500 | 600 | 800;
      style: "normal";
    }[]
  | null = null;

function fonts() {
  loadedFonts ??= FONT_FILES.map(([name, file, weight, style]) => ({
    name,
    data: readFileSync(join(process.cwd(), "assets/fonts", file)),
    weight,
    style,
  }));
  return loadedFonts;
}

const OG_CACHE = {
  catalog:
    "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
  reader: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
  recap: "public, max-age=600, s-maxage=3600",
};

export async function renderPng(
  node: ReactNode,
  size: { width: number; height: number } = OG_SIZE,
) {
  await prepareCoverShadow();
  const res = new ImageResponse(node as React.ReactElement, {
    ...size,
    fonts: fonts(),
    renderer: "sharp",
  });
  return Buffer.from(await res.arrayBuffer());
}

export async function renderJpeg(node: ReactNode) {
  return sharp(await renderPng(node))
    .jpeg({ quality: 86, chromaSubsampling: "4:4:4" })
    .toBuffer();
}

export function jpegResponse(
  image: Uint8Array,
  cache: keyof typeof OG_CACHE = "catalog",
) {
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": OG_TYPE, "Cache-Control": OG_CACHE[cache] },
  });
}

export async function ogImage(
  node: ReactNode,
  cache: keyof typeof OG_CACHE = "catalog",
) {
  const image = await renderJpeg(node).catch((err) => {
    console.error("[og]", err);
    return renderJpeg(<BrandCard />);
  });
  return jpegResponse(image, cache);
}

const SHADOW = { width: 440, height: 540, x: 120, y: 120, cover: 200 };
let shadowSrc: string | null = null;

async function prepareCoverShadow() {
  if (shadowSrc) return;
  const { width, height, x, y, cover } = SHADOW;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><filter id="far" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="26"/></filter><filter id="near" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2"/></filter></defs><g fill="#141204"><rect x="${x + 18}" y="${y + 48}" width="${cover - 36}" height="${cover * 1.5 - 36}" rx="5" fill-opacity="0.65" filter="url(#far)"/><rect x="${x}" y="${y + 2}" width="${cover}" height="${cover * 1.5}" rx="5" fill-opacity="0.25" filter="url(#near)"/></g></svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  shadowSrc = `data:image/png;base64,${png.toString("base64")}`;
}

const MAX_INPUT_PIXELS = 40_000_000;

async function toDataUrl(
  buf: ArrayBuffer | Uint8Array,
  width: number,
  height: number,
) {
  const jpeg = await sharp(buf, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize({ width, height, fit: "cover" })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 84 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

const IMAGE_HOSTS = new Set([
  "books.google.com",
  "covers.openlibrary.org",
  ISBNDB_COVERS_HOST,
  "lh3.googleusercontent.com",
]);
const FETCH_TIMEOUTS_MS = [4000, 3000];
const FAILED_IMAGE_TTL_MS = 10 * 60_000;
const CACHE_LIMIT = 300;
const imageCache = new Map<
  string,
  { image: Promise<string | null>; retryAt: number }
>();

function isAllowedImage(url: string) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && IMAGE_HOSTS.has(hostname);
  } catch {
    return false;
  }
}

async function fetchImage(url: string, width: number, height: number) {
  for (const timeout of FETCH_TIMEOUTS_MS) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(timeout),
        headers: { "User-Agent": "Trapiche/1.0 (og-image)" },
      });
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 1200) return null;
      return await toDataUrl(buf, width, height);
    } catch {
      continue;
    }
  }
  return null;
}

export function remoteImage(
  url: string | null | undefined,
  width = 360,
  height = width,
) {
  if (!url || !isAllowedImage(url)) return Promise.resolve(null);
  const key = `${width}x${height}:${url}`;
  const hit = imageCache.get(key);
  if (hit && hit.retryAt > Date.now()) return hit.image;
  if (imageCache.size >= CACHE_LIMIT)
    imageCache.delete(imageCache.keys().next().value!);
  const entry = {
    image: fetchImage(url, width, height),
    retryAt: Number.POSITIVE_INFINITY,
  };
  imageCache.set(key, entry);
  void entry.image.then((r) => {
    if (!r) entry.retryAt = Date.now() + FAILED_IMAGE_TTL_MS;
  });
  return entry.image;
}

export const coverImage = (url: string | null | undefined, width = 360) =>
  remoteImage(url ? sharpCover(url) : null, width, Math.round(width * 1.5));

export async function avatarImage(
  user: { id: string; image: string | null },
  width = 240,
) {
  if (!user.image) return null;
  if (user.image.startsWith("/api/avatars/")) {
    const avatar = await db.userAvatar.findUnique({
      where: { userId: user.id },
      select: { data: true },
    });
    if (!avatar) return null;
    return toDataUrl(avatar.data, width, width).catch(() => null);
  }
  return remoteImage(user.image, width);
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.at(-1)?.[0] ?? "")).toUpperCase();
}

export function fit(text: string, sizes: [number, number][]) {
  for (const [max, size] of sizes) if (text.length <= max) return size;
  return sizes.at(-1)![1];
}

export function clipLines(text: string, max: number) {
  const tidy = text
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (tidy.length <= max) return tidy;
  const cut = tidy.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.search(/\s\S*$/), max / 2)).replace(/[\s,;:.]+$/, "")}…`;
}

const AVERAGE_LETTER = 0.44;

export function fitBox(
  text: string,
  width: number,
  height: number,
  lineHeight: number,
  sizes: number[],
) {
  const tall = (size: number) =>
    text
      .split("\n")
      .reduce(
        (sum, l) =>
          sum +
          Math.max(1, Math.ceil((l.length * size * AVERAGE_LETTER) / width)),
        0,
      ) *
    size *
    lineHeight;
  const lines = text.split("\n");
  const longest = Math.max(...lines.map((l) => l.length));
  const wholeVerses =
    lines.length > 1
      ? sizes.filter((size) => longest * size * AVERAGE_LETTER <= width)
      : [];
  return (
    (wholeVerses.length ? wholeVerses : sizes).find(
      (size) => tall(size) <= height,
    ) ?? sizes.at(-1)!
  );
}

export function clipText(text: string, max: number) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

const logo = readFileSync(join(process.cwd(), "public/trapiche.svg"), "utf8");

export function Wordmark({
  color = C.yellow,
  size = 30,
}: {
  color?: string;
  size?: number;
}) {
  const svg = Buffer.from(logo.replace("#2b2710", color)).toString("base64");
  const height = Math.round(size * 1.3);
  return (
    <img
      alt="Trapiche"
      src={`data:image/svg+xml;base64,${svg}`}
      width={Math.round((height * 592) / 128)}
      height={height}
    />
  );
}

export function BrandCard() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: C.dark,
      }}
    >
      <Wordmark size={72} />
    </div>
  );
}

export function Eyebrow({
  children,
  color = C.ink4,
  style,
}: {
  children: ReactNode;
  color?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        display: "flex",
        fontFamily: "Franklin",
        fontSize: 24,
        color,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Cover({
  src,
  title,
  author,
  width,
  palette,
  shadow = true,
  style,
}: {
  src: string | null;
  title: string;
  author?: string;
  width: number;
  palette?: { bg: string; fg: string };
  shadow?: boolean;
  style?: CSSProperties;
}) {
  const height = Math.round(width * 1.5);
  const scale = width / SHADOW.cover;
  const radius = Math.max(4, width * 0.025);
  const p = palette ?? { bg: C.ink2, fg: C.yellow };
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        flexShrink: 0,
        width,
        height,
        ...style,
      }}
    >
      {shadow && shadowSrc && (
        <img
          src={shadowSrc}
          alt=""
          width={SHADOW.width * scale}
          height={SHADOW.height * scale}
          style={{
            position: "absolute",
            left: -SHADOW.x * scale,
            top: -SHADOW.y * scale,
          }}
        />
      )}
      {src ? (
        <img
          src={src}
          alt=""
          width={width}
          height={height}
          style={{ borderRadius: radius }}
        />
      ) : (
        <div
          style={{
            width,
            height,
            borderRadius: radius,
            padding: width * 0.1,
            background: p.bg,
            color: p.fg,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              fontFamily: "Bricolage",
              fontWeight: 600,
              fontSize: Math.max(12, width * 0.13),
              lineHeight: 1.1,
              display: "flex",
            }}
          >
            {clipText(title, 60)}
          </div>
          {author && (
            <div
              style={{
                fontFamily: "Franklin",
                fontSize: Math.max(8, width * 0.055),
                opacity: 0.8,
                display: "flex",
              }}
            >
              {clipText(author, 30)}
            </div>
          )}
        </div>
      )}
      {src && (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: Math.max(6, width * 0.05),
            height,
            borderRadius: `${radius}px 0 0 ${radius}px`,
            background:
              "linear-gradient(90deg, rgba(0,0,0,0.25), rgba(255,255,255,0.12) 45%, rgba(0,0,0,0))",
          }}
        />
      )}
    </div>
  );
}

export function Stars({
  value,
  size = 26,
  color = C.yellow,
  empty = "rgba(255,248,213,0.22)",
}: {
  value: number;
  size?: number;
  color?: string;
  empty?: string;
}) {
  return (
    <div style={{ display: "flex", gap: 4 }}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <div
            key={i}
            style={{
              position: "relative",
              display: "flex",
              width: size,
              height: size,
            }}
          >
            <svg width={size} height={size} viewBox="0 0 24 24">
              <path
                d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"
                fill={empty}
              />
            </svg>
            {fill > 0 && (
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: size * fill,
                  height: size,
                  overflow: "hidden",
                  display: "flex",
                }}
              >
                <svg width={size} height={size} viewBox="0 0 24 24">
                  <path
                    d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"
                    fill={color}
                  />
                </svg>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export const fmtNum = (n: number) => n.toLocaleString("pt-BR");
export const fmtRating = (n: number) =>
  n.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
