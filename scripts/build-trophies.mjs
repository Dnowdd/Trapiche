import { mkdir, writeFile } from "node:fs/promises";

const RED = ["#ff8f73", "#f2553d", "#b93224"];
const ORANGE = ["#ffb866", "#f98a1f", "#c4600e"];
const YELLOW = ["#ffdc66", "#f7b500", "#cb8500"];
const GREEN = ["#74d492", "#2fa866", "#1d7a4c"];
const TEAL = ["#66d6d3", "#17a2ae", "#0f7282"];
const BLUE = ["#85c9ff", "#3b8df2", "#2262c4"];
const INDIGO = ["#aca3ff", "#7063ea", "#4d40bd"];
const PINK = ["#ffa2c5", "#ef5a93", "#b93468"];
const BROWN = ["#dca06d", "#ad6c3d", "#7d4827"];
const SLATE = ["#a9bdd0", "#7089a3", "#4d647d"];
const PALE = ["#f1f8ff", "#d3e6f7", "#a9c8e2"];

const COLUMNS = 6;
const CELL = 100;

let serial = 0;

const box = (x, y, w, h, r) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const disc = (x, y, r) =>
  `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`;
const spark = (x, y, r) => {
  const k = r * 0.22;
  return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}z`;
};

const fill = (d, color) => `<path d="${d}" fill="${color}"/>`;
const line = (d, color, width) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const spin = (angle, x, y, body) =>
  `<g transform="rotate(${angle} ${x} ${y})">${body}</g>`;

function solid(d, [light, mid], inside = "") {
  const id = `c${serial++}`;
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><path d="${d}" fill="${light}"/><path d="${d}" fill="${mid}" transform="translate(3 3.5)"/>${inside}</g>`;
}

const slab = (x, y, w, color) =>
  solid(box(x, y, w, 23, 6), color, fill(box(x + 11, y, 6, 23, 0), color[2])) +
  fill(`M${x + w} ${y + 5.5}h-17a6 6 0 0 0 0 12h17z`, PALE[1]);

const PIECES = {
  books: () =>
    slab(12, 66, 74, TEAL) + slab(20, 41, 68, YELLOW) + slab(10, 16, 66, PINK),
  phones: () =>
    line("M17 60V46a33 33 0 0 1 66 0v14", INDIGO[1], 8) +
    solid(
      box(30, 30, 40, 60, 6),
      ORANGE,
      fill(box(30, 78, 40, 12, 0), PALE[1]),
    ) +
    line("M42 48v12M50 42v24M58 48v12", "#fff3d6", 5) +
    solid(box(8, 52, 18, 32, 8), INDIGO) +
    solid(box(74, 52, 18, 32, 8), INDIGO),
  machado: () =>
    fill("M12 92c2-16 16-22 38-22s36 6 38 22z", SLATE[1]) +
    fill("M39 70h22L50 86z", PALE[0]) +
    fill("M50 80l-9-5v11zM50 80l9-5v11z", RED[1]) +
    fill("M28 36a22 22 0 0 1 44 0v14a22 22 0 0 1-44 0z", "#c08457") +
    fill(
      "M26 42c-5-20 7-34 25-34 17 0 26 13 23 34-2-9-6-14-13-15-10 3-21 2-26 0-5 2-8 7-9 15z",
      "#5d5680",
    ) +
    fill(
      "M28 48c4 6 7 7 12 5 4-2 16-2 20 0 5 2 8 1 12-5 1 19-6 31-22 31S27 67 28 48z",
      "#5d5680",
    ) +
    fill("M42 60q8 4 16 0-2 6-8 6t-8-6z", "#c08457") +
    `<g fill="${PALE[0]}" stroke="#3a3357" stroke-width="2.600"><circle cx="41" cy="42" r="6"/><circle cx="59" cy="42" r="6"/><path d="M47 41q3-2 6 0" fill="none"/></g>` +
    fill(disc(41, 42.5, 2) + disc(59, 42.5, 2), "#3a3357"),
  calendar: () =>
    solid(
      box(12, 16, 76, 76, 13),
      [PALE[1], PALE[1]],
      fill(box(12, 16, 76, 23, 0), RED[1]) +
        fill(box(12, 16, 76, 4, 0), RED[0]) +
        fill(box(12, 86, 76, 6, 0), PALE[2]),
    ) +
    [0, 1, 2]
      .flatMap((row) =>
        [0, 1, 2, 3].map((col) =>
          fill(
            box(20 + col * 16, 45 + row * 13.5, 12, 10, 3),
            row * 4 + col < 7 ? RED[1] : PALE[2],
          ),
        ),
      )
      .join("") +
    fill(box(29, 8, 9, 19, 4.5) + box(62, 8, 9, 19, 4.5), SLATE[2]),
  boat: () =>
    solid("M47 9v51H13C17 36 29 18 47 9z", BLUE) +
    fill("M54 21c15 8 25 22 27 39H54z", BLUE[0]) +
    solid(
      "M9 67h82c-2 14-11 24-24 24H33C20 91 11 81 9 67z",
      RED,
      fill("M66 60h30v34H56c8-6 11-16 10-34z", RED[2]),
    ),
  mug: () =>
    line("M69 47h5a13 13 0 0 1 0 27h-9", TEAL[2], 9) +
    solid(
      "M12 37h58v32a22 22 0 0 1-22 22H34a22 22 0 0 1-22-22z",
      TEAL,
      fill("M57 30h20v64H44c10-6 14-14 13-28z", TEAL[2]),
    ) +
    line("M32 37v17", PALE[0], 3) +
    fill(box(24, 52, 16, 18, 3), YELLOW[0]) +
    line("M31 27c-5-6 5-9 0-17M50 27c-5-6 5-9 0-17", SLATE[0], 6),
  hourglass: () =>
    solid(
      "M27 19h46c0 17-8 24-16 31 8 7 16 14 16 31H27c0-17 8-24 16-31-8-7-16-14-16-31z",
      PALE,
    ) +
    fill("M33 33h34c-3 8-10 12-17 18-7-6-14-10-17-18z", YELLOW[1]) +
    line("M50 48v20", YELLOW[1], 3.5) +
    fill("M31 81c1-10 9-16 19-16s18 6 19 16z", YELLOW[1]) +
    solid(box(18, 8, 64, 14, 6), INDIGO) +
    solid(box(18, 78, 64, 14, 6), INDIGO),
  backpack: () =>
    line("M39 26v-5a11 11 0 0 1 22 0v5", GREEN[2], 7) +
    fill(box(9, 52, 22, 32, 8) + box(69, 52, 22, 32, 8), GREEN[2]) +
    solid(box(18, 22, 64, 70, 20), GREEN) +
    fill("M18 46h64v4c-8 6-20 8-32 8s-24-2-32-8z", GREEN[2]) +
    solid(box(29, 62, 42, 22, 7), [GREEN[0], GREEN[0]]) +
    fill(box(44, 49, 12, 19, 4), YELLOW[1]),
  stopwatch: () =>
    fill(box(44, 14, 12, 14, 0), PINK[2]) +
    solid(box(37, 8, 26, 11, 5), PINK) +
    line("M79 26l5 5", PINK[2], 9) +
    solid(disc(50, 56, 36), PINK) +
    fill(disc(50, 56, 26), PALE[1]) +
    fill("M50 56V30a26 26 0 0 1 22.500 39z", YELLOW[1]) +
    line("M50 56V38", INDIGO[2], 5) +
    fill(disc(50, 56, 5), INDIGO[2]),
  parasol: () =>
    solid("M10 92c4-11 18-15 40-15s36 4 40 15z", YELLOW) +
    spin(
      14,
      50,
      50,
      line("M50 16v68", BROWN[1], 5) +
        solid(
          "M8 52a42 40 0 0 1 84 0q-7-7-14 0-7-7-14 0-7-7-14 0-7-7-14 0-7-7-14 0-7-7-14 0z",
          RED,
          fill("M50 12C38 20 34 36 36 56h28c2-20-2-36-14-44z", "#ffe3cf") +
            fill("M50 12c20 4 30 22 30 44h16V8z", RED[2]),
        ) +
        line("M50 12V9", BROWN[1], 5),
    ),
  bicycle: () =>
    `<g fill="none" stroke="${SLATE[1]}" stroke-width="7"><circle cx="25" cy="68" r="17"/><circle cx="75" cy="68" r="17"/></g>` +
    line("M25 68l13-28h27L49 68zM49 68L35 30M75 68L62 24", ORANGE[1], 6.5) +
    line("M27 29h16", BROWN[2], 8) +
    line("M62 24h12", BROWN[2], 7) +
    fill(disc(49, 68, 6), YELLOW[1]) +
    solid(box(72, 28, 20, 17, 4), TEAL),
  globe: () =>
    line("M74.200 15.800A37 37 0 0 1 21.800 68.200", YELLOW[1], 7) +
    line("M50 80v8", YELLOW[2], 8) +
    solid(box(28, 84, 44, 9, 4.5), YELLOW) +
    solid(
      disc(47, 42, 30),
      BLUE,
      fill(
        "M38 20c9-3 14 0 14 5s7 4 10 9-1 9-6 12-3 11-8 15-9-3-9-10-9-7-10-15 3-13 9-16z",
        GREEN[0],
      ) + fill("M70 22c6 6 9 14 8 22-6-2-10-7-10-12s0-7 2-10z", GREEN[0]),
    ),
  ereader: () =>
    solid(box(18, 8, 64, 84, 11), INDIGO) +
    fill(box(26, 17, 48, 58, 4), PALE[1]) +
    line("M34 29h20", INDIGO[2], 5) +
    line("M34 41h32M34 51h32M34 61h18", PALE[2], 5) +
    fill(box(42, 81, 16, 5, 2.5), INDIGO[0]),
  quill: () =>
    solid(
      "M90 8C60 7 37 22 32 50c-1 7 0 13 1 18 26 0 46-13 53-35 3-9 4-17 4-25z",
      PINK,
      fill("M90 8L33 68c26 2 50-10 60-40z", PINK[2]),
    ) +
    line("M74 25L28 74", "#ffe0ec", 4) +
    fill(box(16, 61, 28, 12, 4), INDIGO[2]) +
    solid(box(9, 69, 42, 23, 8), INDIGO),
  moon: () =>
    solid("M56 10a40 40 0 1 0 34 56A33 33 0 0 1 56 10z", YELLOW) +
    fill(spark(75, 34, 15), INDIGO[1]) +
    fill(spark(58, 47, 6), INDIGO[0]),
  mountain: () =>
    fill("M52 91l20-37a6 6 0 0 1 10 0l13 28a6 6 0 0 1-5 9z", BLUE[2]) +
    line("M42 36V12", SLATE[2], 4) +
    fill("M43 9l22 8-22 8z", RED[1]) +
    solid(
      "M12 91a6 6 0 0 1-5-9l29-48a7 7 0 0 1 12 0l29 48a6 6 0 0 1-5 9z",
      BLUE,
      fill("M20 30h44v26l-9-8-13 11-12-11-10 9z", PALE[1]),
    ),
  plane: () =>
    fill("M91 10L35 57v31l16-18z", BLUE[2]) +
    fill("M91 10L44 63l29 21a3 3 0 0 0 5-2z", BLUE[1]) +
    fill("M91 10L10 42a3 3 0 0 0 0 6l25 10z", BLUE[0]),
  speech: () =>
    solid(
      "M24 10h52a16 16 0 0 1 16 16v34a16 16 0 0 1-16 16H52L33 91a3 3 0 0 1-5-3V76h-4A16 16 0 0 1 8 60V26a16 16 0 0 1 16-16z",
      GREEN,
    ) +
    `<circle cx="46" cy="52" r="10" fill="none" stroke="${YELLOW[0]}" stroke-width="7.500"/>` +
    line("M60 41v21", YELLOW[0], 7.5) +
    line("M37 28c5-7 9-3 13 0s8 5 13-2", YELLOW[0], 6),
  phonebooth: () =>
    solid("M26 20a24 13 0 0 1 48 0z", RED) +
    solid(box(20, 17, 60, 75, 5), RED, fill(box(20, 84, 60, 8, 0), RED[2])) +
    fill(box(29, 23, 42, 9, 2.5), "#fff0d0") +
    [0, 1, 2]
      .flatMap((row) =>
        [0, 1].map((col) =>
          fill(box(29 + col * 22, 37 + row * 15, 20, 12.5, 2.5), PALE[1]),
        ),
      )
      .join(""),
  windmill: () =>
    solid("M31 92l8-50h22l8 50z", ORANGE, fill("M56 40h20v54H58z", ORANGE[2])) +
    fill("M37 42a13 14 0 0 1 26 0z", BROWN[2]) +
    fill("M43 92V78a7 7 0 0 1 14 0v14z", BROWN[2]) +
    [20, 110, 200, 290]
      .map((angle) =>
        spin(
          angle,
          50,
          40,
          fill(box(50, 9, 13, 23, 3), BLUE[0]) + line("M50 40V9", BLUE[2], 4.5),
        ),
      )
      .join("") +
    fill(disc(50, 40, 6), YELLOW[1]),
  eiffel: () =>
    solid(
      "M46 10a4 4 0 0 1 8 0l4 32c3 21 11 36 21 46a2.400 2.400 0 0 1-2 4H65c-2-12-7-18-15-18s-13 6-15 18H23a2.400 2.400 0 0 1-2-4c10-10 18-25 21-46z",
      INDIGO,
      fill("M50 0h40v96H50z", INDIGO[2]),
    ) + fill(box(36, 39, 28, 8, 3) + box(28, 63, 44, 9, 3), INDIGO[0]),
  typewriter: () =>
    solid(box(26, 8, 48, 46, 4), PALE) +
    line("M35 20h30M35 30h18", PALE[2], 5) +
    fill(box(8, 41, 84, 13, 6.5), TEAL[2]) +
    solid(
      "M20 50h60a7 7 0 0 1 7 6l5 28a7 7 0 0 1-7 8H15a7 7 0 0 1-7-8l5-28a7 7 0 0 1 7-6z",
      TEAL,
    ) +
    fill(
      [28, 42.7, 57.3, 72].map((x) => disc(x, 63, 4.8)).join("") +
        [35, 50, 65].map((x) => disc(x, 78, 4.8)).join(""),
      YELLOW[0],
    ),
  cocoa: () =>
    line("M62 26L70 9", BROWN[2], 6) +
    solid(
      "M64 20c4-9 15-12 29-9-1 14-9 23-20 23-6 0-10-6-9-14z",
      GREEN,
      fill("M93 11L64 30v8h32z", GREEN[2]),
    ) +
    spin(
      28,
      46,
      56,
      solid(
        "M46 18c17 6 25 20 25 37S61 88 46 95C31 88 21 72 21 55s8-31 25-37z",
        ORANGE,
        fill("M46 18c4 24 4 52 0 77h30V18z", ORANGE[1]) +
          line(
            "M46 16v82M46 16c-19 20-19 60 0 82M46 16c19 20 19 60 0 82",
            ORANGE[2],
            4,
          ),
      ),
    ),
  cactus: () =>
    line("M50 60H33a8 8 0 0 1-8-8V41", GREEN[2], 11) +
    line("M50 52h17a8 8 0 0 0 8-8V33", GREEN[2], 11) +
    solid("M38 30a12 12 0 0 1 24 0v48H38z", GREEN) +
    line("M50 34v6M50 48v6M50 62v5", GREEN[2], 3.2) +
    fill(
      [0, 72, 144, 216, 288]
        .map((angle) => {
          const t = ((angle - 90) * Math.PI) / 180;
          return disc(
            +(50 + 6 * Math.cos(t)).toFixed(1),
            +(17 + 6 * Math.sin(t)).toFixed(1),
            4.8,
          );
        })
        .join(""),
      PINK[1],
    ) +
    fill(disc(50, 17, 3.6), YELLOW[0]) +
    solid("M30 78h40l-4 11a5 5 0 0 1-5 3H39a5 5 0 0 1-5-3z", ORANGE) +
    solid(box(26, 71, 48, 11, 4), ORANGE),
  hat: () =>
    solid(
      "M6 60c0-5 5-6 9-3 9 6 20 8 35 8s26-2 35-8c4-3 9-2 9 3 0 14-18 25-44 25S6 74 6 60z",
      BROWN,
    ) +
    solid(
      "M22 62c0-27 7-45 18-45 5 0 6 4 10 4s5-4 10-4c11 0 18 18 18 45-8 5-17 7-28 7s-20-2-28-7z",
      BROWN,
      fill(
        "M22 50c8 5 17 7 28 7s20-2 28-7v14c-8 5-17 7-28 7s-20-2-28-7z",
        RED[1],
      ),
    ) +
    fill(spark(50, 40, 9), YELLOW[0]),
  magnifier: () =>
    line("M66 66l19 19", INDIGO[2], 14) +
    line("M63 63l6 6", YELLOW[2], 10) +
    solid(disc(41, 41, 33), YELLOW) +
    fill(disc(41, 41, 24), PALE[1]) +
    fill("M22 34a21 21 0 0 1 16-14l5 0-18 23z", PALE[0]) +
    fill(
      "M41 45c-4-6-13-5-15 1-1 2-3 2-6 1 2 9 16 11 21 4 5 7 19 5 21-4-3 1-5 1-6-1-2-6-11-7-15-1z",
      "#4a3a5e",
    ),
  eye: () =>
    solid(
      "M50 8c5 0 34 34 34 54a34 30 0 0 1-68 0C16 42 45 8 50 8z",
      BLUE,
      fill("M72 30c18 30 10 62-22 64h40V30z", BLUE[2]),
    ) +
    fill("M24 62q26-25 52 0-26 25-52 0z", PALE[0]) +
    fill(disc(50, 62, 10.5), BROWN[1]) +
    fill(disc(50, 62, 5), "#4b2a1c") +
    fill(disc(53.5, 58.5, 2.4), "#ffffff"),
  notebook: () =>
    solid(
      box(16, 8, 68, 84, 9),
      ORANGE,
      fill(box(16, 8, 14, 84, 0), ORANGE[2]),
    ) +
    solid("M57 27l20 17v24H37V44z", PALE) +
    fill("M57 21l25 21-5 6-20-17-20 17-5-6z", RED[1]) +
    fill(box(52, 52, 11, 16, 2), BROWN[1]) +
    line("M41 80h32", ORANGE[0], 5),
  helm: () =>
    [0, 45, 90, 135]
      .map((angle) => spin(angle, 50, 50, line("M50 12v76", BROWN[1], 7.5)))
      .join("") +
    `<circle cx="50" cy="50" r="24" fill="none" stroke="${BROWN[2]}" stroke-width="11"/><circle cx="50" cy="50" r="25.500" fill="none" stroke="${BROWN[0]}" stroke-width="5"/>` +
    solid(disc(50, 50, 10), YELLOW),
  tag: () =>
    spin(
      24,
      50,
      54,
      `<path fill-rule="evenodd" d="M45 20a8 8 0 0 1 10 0l17 14a9 9 0 0 1 3 7v41a9 9 0 0 1-9 9H34a9 9 0 0 1-9-9V41a9 9 0 0 1 3-7zM50 29a6 6 0 1 0 .1 0z" fill="${PINK[1]}"/>` +
        line("M29 82V42a5 5 0 0 1 2-4l15-13", PINK[0], 4) +
        fill(spark(51, 65, 17), "#ffe3ee") +
        line("M50 34c-9-12-3-26 8-22", SLATE[1], 4),
    ),
  pier: () =>
    line("M50 8v7M23 18l5 6M77 18l-5 6", YELLOW[1], 5.5) +
    solid("M23 50a27 27 0 0 1 54 0v6H23z", YELLOW) +
    solid(
      "M8 52h84v20c0 12-8 20-20 20H28C16 92 8 84 8 72z",
      BLUE,
      line("M13 66q5-4 10 0M77 66q5-4 10 0", BLUE[0], 3.5),
    ) +
    solid("M42 52h16l16 40H26z", BROWN) +
    line("M40 60h20M36.500 70h27M32 81h36", BROWN[2], 3) +
    fill(box(33, 44, 7, 20, 3) + box(60, 44, 7, 20, 3), BROWN[2]) +
    fill(box(20, 60, 10, 29, 4) + box(70, 60, 10, 29, 4), BROWN[2]) +
    fill(box(20, 60, 10, 7, 3) + box(70, 60, 10, 7, 3), BROWN[0]),
};

function fade(svg) {
  const from = [140, 134, 92];
  const to = [221, 214, 170];
  return svg.replace(/#[0-9a-f]{6}/g, (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const light = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    return `#${from
      .map((c, i) =>
        Math.round(c + (to[i] - c) * light)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  });
}

const ids = Object.keys(PIECES);
const width = COLUMNS * CELL;
const height = Math.ceil(ids.length / COLUMNS) * CELL;
const cells = ids.map(
  (id, i) =>
    `<g id="${id}" transform="translate(${(i % COLUMNS) * CELL} ${Math.floor(i / COLUMNS) * CELL})">${PIECES[id]()}</g>`,
);
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width * 2}" height="${height * 2}" stroke-linejoin="round" stroke-linecap="round">${cells.join("")}</svg>\n`;

const out = new URL("../public/trophies/", import.meta.url);
await mkdir(out, { recursive: true });
await writeFile(new URL("color.svg", out), sheet);
await writeFile(new URL("ghost.svg", out), fade(sheet));
console.log(`${ids.length} trophies:`, JSON.stringify(ids));
