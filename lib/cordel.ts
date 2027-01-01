export const HULL =
  "M5 62C21 61 38 65 50 74C62 65 79 61 95 62C97.5 62.2 98.2 63.9 97 66L89 80C87 83 85 84 81 84C71 84 61 87 53 92Q50 94 47 92C39 87 29 84 19 84C15 84 13 83 11 80L3 66C1.8 63.9 2.5 62.2 5 62Z";
const SAILS =
  "M10 54C8 54 7 53 7.5 50.5C11 31 30 13 48 5C50 4 52 5 51 8C45 26 44 47 46 64C36 58 24 54 10 54ZM54 64C53 55 52 39 54 24C54.4 21.3 56 20.8 58 22C72 30 83 41 91 51C92.6 53 91.5 54 89 54C75 54 63 58 54 64Z";

export const wave = (y: number, width: number, step: number, rise: number) => {
  let d = `M0 ${y}`;
  for (let x = 0; x < width; x += step)
    d += `q${step / 4} ${-rise} ${step / 2} 0t${step / 2} 0`;
  return d;
};

export const rays = (
  cx: number,
  cy: number,
  from: number,
  to: number,
  floor = 1,
) =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    if (Math.sin(a) > floor) return "";
    const at = (r: number) =>
      `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
    return `M${at(from)}L${at(i % 2 ? to : to * 0.88)}`;
  }).join("");

export const STARS = [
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

export const boat = (x: number, y: number, scale: number, fg: string) =>
  `<g transform="translate(${x} ${y}) scale(${scale})" fill="${fg}"><path d="${SAILS}"/><path d="${HULL}"/></g>`;

export const SCENES: ((bg: string, fg: string) => string)[] = [
  (bg, fg) =>
    `<circle cx="296" cy="88" r="34" fill="${fg}"/><path d="${rays(296, 88, 46, 74)}" stroke="${fg}" stroke-width="6" stroke-linecap="round"/>${boat(52, 62, 2.15, fg)}${sea(fg)}`,
  (bg, fg) =>
    `<circle cx="300" cy="74" r="40" fill="${fg}"/><circle cx="318" cy="62" r="36" fill="${bg}"/><path d="${STARS}" fill="${fg}"/>${boat(100, 78, 2, fg)}${sea(fg)}`,
  (bg, fg) =>
    `<circle cx="200" cy="160" r="94" fill="${fg}"/><path d="${rays(200, 160, 108, 142, 0.3)}" stroke="${fg}" stroke-width="7" stroke-linecap="round"/>${boat(125, 92, 1.5, bg)}${sea(fg)}`,
  (bg, fg) =>
    `<circle cx="92" cy="80" r="30" fill="${fg}"/><path d="${rays(92, 80, 41, 62)}" stroke="${fg}" stroke-width="5" stroke-linecap="round"/><path d="M196 128L222 84H334L360 128Z" fill="${fg}"/><path d="M208 136H348V200H208Z" fill="${fg}"/><path d="M234 200V166a14 14 0 0 1 28 0V200ZM286 156H324V180H286Z" fill="${bg}"/><path d="M170 206H400V220H170Z" fill="${fg}"/><path d="M190 220V270M246 220V270M302 220V270M358 220V270" stroke="${fg}" stroke-width="11"/>${boat(22, 148, 1.28, fg)}${sea(fg)}`,
];

export function sceneOf(key: string) {
  let h = 0;
  for (const c of key) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0;
  return SCENES[Math.imul(h, 0x9e3779b1) >>> 30];
}
