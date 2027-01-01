import { rays, STARS, wave } from "./cordel";
import type { ThemeSlug } from "./theme-pages";

type Scene = (bg: string, fg: string) => string;

const fill = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`;

const line = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const disc = (x: number, y: number, r: number, color: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;

const ring = (x: number, y: number, r: number, color: string, width: number) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"/>`;

const box = (x: number, y: number, w: number, h: number, color: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;

const turned = (angle: number, x: number, y: number, body: string) =>
  `<g transform="rotate(${angle} ${x} ${y})">${body}</g>`;

const at = (x: number, y: number, scale: number, body: string) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${body}</g>`;

const repeat = <T>(items: T[], draw: (item: T, i: number) => string) =>
  items.map(draw).join("");

const heart = (color: string) =>
  fill(
    "M0 92C-118 20-96-76-40-76C-16-76 0-56 0-40C0-56 16-76 40-76C96-76 118 20 0 92Z",
    color,
  );

const house = (x: number, y: number, size: number, bg: string, fg: string) =>
  at(
    x,
    y,
    size,
    `${fill("M-8 0L30-32L68 0V8H-8Z", fg)}${box(0, 10, 60, 46, fg)}${box(10, 20, 16, 14, bg)}${box(36, 24, 14, 32, bg)}`,
  );

const palm = (x: number, y: number, lean: number, fg: string) =>
  `${line(`M${x} ${y}q${lean} -80 ${lean * 0.6} -170`, fg, 13)}${repeat(
    [-165, -135, -100, -70, -38, -8],
    (a) =>
      turned(
        a,
        x + lean * 0.6,
        y - 170,
        fill(`M${x + lean * 0.6} ${y - 170}q28 -19 62 4q-34 -2 -62 -4Z`, fg),
      ),
  )}`;

const ground = (y: number, fg: string) =>
  `${line(`M20 ${y}H380`, fg, 7)}${line(`M60 ${y + 20}H150M190 ${y + 20}H340`, fg, 5)}`;

export const THEME_SCENES: Record<ThemeSlug, Scene> = {
  "suspense-e-terror": (bg, fg) =>
    `${disc(200, 138, 116, fg)}${at(
      200,
      136,
      0.98,
      fill(
        "M0-8L9-26L17-10C44-38 78-40 108-26C90-16 82-2 82 18C66 6 50 8 42 24C32 12 20 14 12 26L0 50L-12 26C-20 14-32 12-42 24C-50 8-66 6-82 18C-82-2-90-16-108-26C-78-40-44-38-17-10L-9-26Z",
        bg,
      ),
    )}${fill("M0 340V288L46 262L84 290L138 244L190 292L236 264L288 300L336 252L400 296V340Z", fg)}`,

  "romances-policiais": (bg, fg) =>
    `${turned(42, 190, 140, `${box(176, 250, 28, 104, fg)}${box(182, 236, 16, 20, fg)}`)}${disc(190, 140, 104, fg)}${disc(190, 140, 86, bg)}${repeat(
      [14, 28, 42, 56, 70],
      (r, i) =>
        line(
          `M${190 - r} ${150 + i * 5}V${140 + i * 2}a${r} ${r} 0 0 1 ${r * 2} 0V${158 + i * 6}`,
          fg,
          6,
        ),
    )}${line("M190 148V186", fg, 6)}`,

  "fantasia-e-ficcao-cientifica": (bg, fg) =>
    `${fill(STARS, fg)}${fill("M200 24L220 62V216H180V62Z", fg)}${line("M200 62V206", bg, 5)}${fill("M132 208Q200 228 268 208V230Q200 248 132 230Z", fg)}${box(188, 236, 24, 30, fg)}${fill("M70 340L104 282L150 262L182 282H224L262 256L306 280L336 340Z", fg)}${line("M126 318L152 292M246 316L268 288", bg, 5)}${disc(318, 60, 26, fg)}${turned(-20, 318, 60, `<ellipse cx="318" cy="60" rx="46" ry="11" fill="none" stroke="${fg}" stroke-width="6"/>`)}`,

  "historias-de-amor": (bg, fg) =>
    `${line(rays(200, 162, 134, 166), fg, 7)}${at(200, 166, 1.1, heart(fg))}${line("M138 128q10 -26 34 -30", bg, 7)}${line("M150 196q20 26 48 48", bg, 5)}`,

  "literatura-jovem": (bg, fg) =>
    `${turned(24, 210, 120, `${fill("M210 20L284 112L210 226L136 112Z", fg)}${line("M210 34V210M150 112H270", bg, 6)}`)}${line("M164 212Q120 250 160 276T128 332", fg, 5)}${repeat(
      [
        [146, 238, 20],
        [148, 284, -30],
        [132, 322, 16],
      ],
      ([x, y, a]) =>
        turned(
          a,
          x,
          y,
          fill(`M${x} ${y}l-20 -11v22ZM${x} ${y}l20 -11v22Z`, fg),
        ),
    )}${fill("M282 272a22 22 0 0 1 40 -12a18 18 0 0 1 32 12a14 14 0 0 1 0 26H286a14 14 0 0 1 -4 -26Z", fg)}${fill("M44 92a18 18 0 0 1 33 -10a15 15 0 0 1 26 10a12 12 0 0 1 0 22H48a12 12 0 0 1 -4 -22Z", fg)}`,

  classicos: (bg, fg) =>
    `${fill("M196 236C196 150 232 62 332 18C330 74 318 104 296 128L322 122C300 168 262 190 232 196C216 210 210 222 206 238Z", fg)}${line("M204 232C218 160 254 96 310 46", bg, 5)}${fill("M142 226H258V244L284 268V318Q284 330 272 330H128Q116 330 116 318V268L142 244Z", fg)}${box(136, 276, 128, 30, bg)}${line("M152 291H248", fg, 5)}`,

  "literatura-contemporanea": (bg, fg) =>
    `${disc(306, 74, 32, fg)}${box(34, 128, 70, 190, fg)}${box(116, 62, 76, 256, fg)}${box(204, 156, 62, 162, fg)}${box(278, 126, 86, 192, fg)}${fill("M116 62L154 30L192 62Z", fg)}${repeat(
      [
        [48, 146],
        [74, 146],
        [48, 178],
        [48, 210],
        [74, 210],
        [74, 242],
        [132, 82],
        [162, 82],
        [132, 116],
        [162, 150],
        [132, 184],
        [162, 184],
        [162, 218],
        [132, 252],
        [218, 176],
        [242, 208],
        [218, 240],
        [292, 146],
        [318, 146],
        [318, 178],
        [292, 210],
        [344, 210],
        [318, 242],
        [344, 178],
      ],
      ([x, y]) => box(x, y, 12, 18, bg),
    )}${line("M14 320H386", fg, 8)}`,

  poesia: (bg, fg) =>
    `${fill("M84 210C84 130 142 84 208 92C220 62 262 58 280 82L320 98L282 112C282 176 236 218 172 216L72 268L96 222Z", fg)}${disc(256, 90, 7, bg)}${fill("M122 190C132 146 172 130 212 140C206 178 168 202 122 190Z", bg)}${line("M140 182C154 162 176 152 200 150", fg, 5)}${line("M176 214V250M206 210V248", fg, 6)}${line("M24 270Q200 226 378 262", fg, 11)}${fill("M316 254q14 -36 46 -34q-6 32 -46 34ZM66 260q-22 -24 -50 -14q16 26 50 14ZM250 246q22 34 54 26q-14 -32 -54 -26Z", fg)}`,

  "contos-e-cronicas": (bg, fg) =>
    `${fill("M96 150H284V214C284 266 250 290 190 290S96 266 96 214Z", fg)}${line("M284 172H312Q338 172 338 200T300 238H282", fg, 14)}${line("M118 176V212Q120 244 142 258", bg, 7)}<ellipse cx="190" cy="306" rx="148" ry="15" fill="${fg}"/>${line("M140 126q-18 -22 0 -44t0 -44M190 126q-18 -22 0 -44t0 -44M240 126q-18 -22 0 -44t0 -44", fg, 8)}`,

  sertao: (bg, fg) =>
    `${disc(288, 92, 42, fg)}${line(rays(288, 92, 56, 84), fg, 7)}${line("M150 300V84M150 236H92V150M150 196H206V122", fg, 34)}${line("M150 290V96M92 226V160M206 186V132", bg, 4)}${fill("M0 340V300Q90 272 190 296T400 286V340Z", fg)}${line("M40 318H120M220 316H330", bg, 5)}`,

  "negritude-e-racismo": (bg, fg) =>
    `${repeat(
      [
        [96, 108, 40],
        [146, 70, 46],
        [204, 56, 48],
        [262, 74, 44],
        [308, 112, 38],
      ],
      ([x, y, r]) => disc(x, y, r, fg),
    )}${fill("M162 302C174 236 168 190 110 128L124 118C160 148 178 156 186 92H204C206 152 214 160 240 104L256 110C240 152 240 160 292 128L302 142C244 180 236 236 246 302Z", fg)}${line("M110 128C160 176 176 200 180 262M292 138C250 168 230 200 226 264M200 116V276", bg, 5)}${fill("M162 296Q138 318 92 322H316Q270 318 246 296Z", fg)}${ground(322, fg)}`,

  "povos-indigenas": (bg, fg) =>
    `${disc(200, 128, 50, fg)}${repeat(
      [
        [44, 1],
        [98, 0.78],
        [318, 0.84],
        [362, 1.02],
      ],
      ([x, s]) =>
        at(
          x,
          214,
          s,
          `${line("M0 0V-96", fg, 9)}${fill("M0-182C34-154 42-116 34-84Q18-62 0-60Q-18-62-34-84C-42-116-34-154 0-182Z", fg)}${line("M0-64V-150M0-90L18-112M0-90L-18-112M0-118L14-136M0-118L-14-136", bg, 4)}`,
        ),
    )}${fill("M62 232Q200 268 338 232Q322 284 262 284H138Q78 284 62 232Z", fg)}${line("M96 254Q200 274 304 254", bg, 5)}${line("M246 168L196 300", fg, 8)}${fill("M200 288l-18 42q-16 2 -12 -14l16 -36Z", fg)}${line(wave(302, 170, 54, 7), fg, 5)}${at(214, 0, 1, line(wave(302, 180, 54, 7), fg, 5))}${line(wave(324, 400, 60, 7), fg, 4)}`,

  "livros-lgbt": (bg, fg) =>
    `${repeat([150, 122, 94, 66], (r) =>
      line(`M${200 - r} 258V238a${r} ${r} 0 0 1 ${r * 2} 0V258`, fg, 14),
    )}${at(200, 232, 0.34, heart(fg))}${repeat([30, 242], (x) =>
      fill(
        `M${x + 8} 300a24 24 0 0 1 4 -46a32 32 0 0 1 58 -10a26 26 0 0 1 48 14a22 22 0 0 1 2 42Z`,
        fg,
      ),
    )}${ground(312, bg)}`,

  "historia-do-brasil": (bg, fg) =>
    `${box(0, 112, 400, 198, fg)}${box(0, 126, 400, 6, bg)}${repeat(
      [14, 92, 170, 248, 326],
      (x) =>
        fill(
          `M${x} 204V174a30 30 0 0 1 60 0V204ZM${x} 310V252a30 30 0 0 1 60 0V310Z`,
          bg,
        ),
    )}${box(144, 60, 116, 44, fg)}${fill("M134 60Q202 36 270 60Z", fg)}${repeat([154, 182, 210, 238], (x) => box(x, 68, 14, 18, bg))}${disc(168, 106, 8, fg)}${disc(236, 106, 8, fg)}${line("M10 322H390", fg, 7)}`,

  ditadura: (bg, fg) =>
    `${box(86, 40, 228, 258, fg)}${box(108, 62, 184, 214, bg)}${disc(232, 132, 32, fg)}${line(rays(232, 132, 42, 62), fg, 5)}${repeat([138, 176, 214, 252], (x) => box(x, 56, 13, 226, fg))}${box(100, 158, 200, 13, fg)}${box(64, 292, 272, 22, fg)}${line("M26 110q16 -18 30 2q14 -20 30 -4M338 70q12 -14 22 2q12 -16 24 -4M344 196q12 -14 22 2q12 -16 24 -4", fg, 6)}`,

  "biografias-e-memorias": (bg, fg) =>
    `${line("M200 18L128 74M200 18L272 74", fg, 5)}${disc(200, 18, 8, fg)}<ellipse cx="200" cy="186" rx="118" ry="140" fill="${fg}"/><ellipse cx="200" cy="186" rx="98" ry="120" fill="${bg}"/><ellipse cx="200" cy="186" rx="88" ry="110" fill="none" stroke="${fg}" stroke-width="4"/>${disc(200, 152, 42, fg)}${fill("M128 250Q138 206 184 202H216Q262 206 272 250Q240 290 200 290T128 250Z", fg)}${fill("M160 138Q168 96 212 102Q250 108 242 152Q226 126 204 128Q176 130 160 138Z", fg)}${line("M184 206L200 236L216 206", bg, 5)}`,

  quadrinhos: (bg, fg) =>
    `${fill("M200 22L226 74L278 40L276 98L342 86L304 138L368 162L306 186L340 240L278 226L274 286L228 246L196 302L168 246L118 282L122 224L58 236L96 184L32 158L98 138L62 84L124 98L126 40L174 76Z", fg)}${fill("M186 86H218L212 180H192Z", bg)}${disc(202, 208, 14, bg)}`,

  "livros-infantis": (bg, fg) =>
    `${turned(14, 200, 170, `${box(190, 28, 20, 40, fg)}${fill("M120 92Q122 62 200 62T280 92C288 160 238 214 210 252H190C162 214 112 160 120 92Z", fg)}${line("M128 112Q200 138 272 112M140 148Q200 172 260 148", bg, 7)}${fill("M192 250H208L200 292Z", fg)}`)}${line("M120 300Q184 322 262 302M88 318Q180 340 300 318", fg, 5)}${line("M76 104Q58 140 76 176M328 90Q350 130 332 172", fg, 6)}`,

  humor: (bg, fg) =>
    `${line(rays(200, 166, 116, 154), fg, 9)}${disc(200, 166, 100, fg)}${line("M140 148q18 -24 38 0M222 148q20 -24 38 0", bg, 8)}${fill("M136 180H264Q256 240 200 240T136 180Z", bg)}${fill("M166 226Q200 200 234 226Q220 236 200 236T166 226Z", fg)}${disc(128, 176, 7, bg)}${disc(272, 176, 7, bg)}`,

  teatro: (bg, fg) =>
    `${box(20, 26, 360, 30, fg)}${fill("M28 56H150C148 130 120 180 60 214L70 300H28ZM372 56H250C252 130 280 180 340 214L330 300H372Z", fg)}${line("M58 60C58 120 52 170 44 204M92 60C90 114 78 156 62 190M124 60C120 104 108 138 90 164M342 60C342 120 348 170 356 204M308 60C310 114 322 156 338 190M276 60C280 104 292 138 310 164", bg, 5)}${fill("M20 56q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0q15 22 30 0Z", fg)}${box(20, 302, 360, 22, fg)}${fill("M200 130L216 176L264 178L226 208L240 254L200 226L160 254L174 208L136 178L184 176Z", fg)}${line("M104 292H296", fg, 5)}`,

  "ficcao-historica": (bg, fg) =>
    `${box(108, 24, 184, 24, fg)}${box(108, 292, 184, 24, fg)}${line("M126 48V292M274 48V292", fg, 9)}${fill("M144 48H256C256 112 216 140 208 170C216 200 256 228 256 292H144C144 228 184 200 192 170C184 140 144 112 144 48Z", fg)}${fill("M156 58H244C240 74 236 86 228 98H172C164 86 160 74 156 58Z", bg)}${line("M200 172V236", bg, 5)}${fill("M164 284Q170 252 200 240Q230 252 236 284Z", bg)}`,

  familia: (bg, fg) =>
    `${fill("M52 168L200 62L348 168V186H52Z", fg)}${box(256, 66, 34, 64, fg)}${line("M272 52q-16 -14 2 -26t0 -24", fg, 7)}${box(76, 192, 248, 112, fg)}${box(104, 214, 46, 40, bg)}${box(250, 214, 46, 40, bg)}${line("M127 214V254M104 234H150M273 214V254M250 234H296", fg, 5)}${fill("M176 304V238a24 24 0 0 1 48 0V304Z", bg)}${disc(214, 274, 4, fg)}${ring(200, 140, 15, bg, 6)}${ground(308, fg)}`,

  "entender-o-brasil": (bg, fg) =>
    `${disc(324, 62, 30, fg)}${house(168, 62, 1, bg, fg)}${line("M214 30V2M200 10H228", fg, 5)}${house(112, 130, 1.06, bg, fg)}${house(196, 130, 1.08, bg, fg)}${house(44, 202, 1.12, bg, fg)}${house(134, 202, 1.1, bg, fg)}${house(222, 202, 1.12, bg, fg)}${house(312, 212, 1, bg, fg)}${house(-22, 280, 1.16, bg, fg)}${house(70, 280, 1.14, bg, fg)}${house(162, 280, 1.16, bg, fg)}${house(254, 280, 1.14, bg, fg)}${house(346, 280, 1.14, bg, fg)}`,

  "livros-curtos": (bg, fg) =>
    `${disc(200, 86, 34, fg)}${line(rays(200, 86, 46, 68), fg, 6)}${palm(84, 312, -14, fg)}${palm(316, 312, 14, fg)}${line("M76 196L108 226M324 196L292 226", fg, 5)}${fill("M104 222Q200 262 296 222Q276 292 200 292T104 222Z", fg)}${line("M140 250Q150 276 168 286M176 260Q182 282 192 290M224 260Q218 282 208 290M260 250Q250 276 232 286", bg, 4)}${fill("M168 232L196 214L200 222L204 214L236 232L204 240L200 246L196 240Z", fg)}${ground(312, fg)}`,
};
