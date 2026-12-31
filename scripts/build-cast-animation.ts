/**
 * Generate eight-frame cutout atlases from the original 24 cast PNGs.
 * Run: bun scripts/build-cast-animation.ts (ImageMagick for alpha bounds/palette).
 * Source PNGs remain untouched. SVG strips retain the source pixels as symbols.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { REALM_CAST_DEFINITIONS } from "@goker/game";

const base = "public/images/cast";
type XY = [number, number];
// Measured single-cell facial landmarks: [eye, mouth] in logical 80x76 head coordinates.
const faceLandmarks: Record<string, [XY, XY]> = {
  boss_basin: [[58, 43], [63, 57]],
  boss_dust: [[60, 41], [64, 57]],
  boss_harbor: [[60, 40], [65, 58]],
  boss_mist: [[59, 44], [62, 58]],
  boss_quay: [[61, 43], [62, 57]],
  boss_rivers: [[61, 41], [64, 55]],
  boss_savanna: [[60, 40], [65, 55]],
  boss_tropics: [[59, 41], [65, 55]],
  foe_basin_a: [[57, 47], [62, 59]],
  foe_basin_b: [[59, 47], [63, 58]],
  foe_dust_a: [[64, 48], [66, 59]],
  foe_dust_b: [[62, 47], [64, 58]],
  foe_harbor_a: [[63, 48], [66, 58]],
  foe_harbor_b: [[63, 47], [65, 58]],
  foe_mist_a: [[64, 47], [67, 58]],
  foe_mist_b: [[63, 47], [66, 57]],
  foe_quay_a: [[64, 47], [67, 58]],
  foe_quay_b: [[64, 48], [68, 58]],
  foe_rivers_a: [[59, 47], [61, 58]],
  foe_rivers_b: [[60, 48], [64, 59]],
  foe_savanna_a: [[63, 48], [66, 59]],
  foe_savanna_b: [[63, 46], [65, 57]],
  foe_tropics_a: [[63, 48], [66, 59]],
  foe_tropics_b: [[63, 48], [66, 58]],
};

function magick(args: string[]) {
  const p = Bun.spawnSync(["magick", ...args]);
  if (p.exitCode) throw new Error(p.stderr.toString());
  return p.stdout.toString().trim();
}
function bounds(file: string) {
  const [w, h, x, y] = magick([file, "-format", "%@", "info:"]).match(/\d+/g)!.map(Number);
  return { left: x / 2, top: y / 2, right: (x + w) / 2, bottom: (y + h) / 2 };
}
function rowRightEdge(file: string, yLogical: number) {
  const y = Math.round(yLogical * 2);
  const out = magick([file, "-crop", `1000x1+0+${y}`, "+repage", "-channel", "A", "-separate", "txt:-"]);
  let maxX = 66;
  for (const line of out.split("\n")) {
    const m = line.match(/^(\d+),0:\s*\((\d+)/);
    if (m && Number(m[2]) > 128) maxX = Math.max(maxX, Number(m[1]) / 2);
  }
  return maxX;
}
function color(file: string, x: number, y: number) {
  return magick([file, "-format", `#%[hex:p{${Math.round(x * 2)},${Math.round(y * 2)}}]`, "info:"]).slice(0, 7);
}
function raster(id: string, path: string, w: number, h: number) {
  return `<image id="${id}" width="${w}" height="${h}" href="data:image/png;base64,${readFileSync(path).toString("base64")}"/>`;
}
function strip(dir: string, slot: string, w: number, h: number, defs: string, cells: string[]) {
  const clips = cells.map((_, i) => `<clipPath id="c${i}"><rect width="${w}" height="${h}"/></clipPath>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w * 8}" height="${h}" viewBox="0 0 ${w * 8} ${h}"><defs>${defs}${clips}</defs>${cells.map((s, i) => `<g transform="translate(${i * w} 0)" clip-path="url(#c${i})">${s}</g>`).join("")}</svg>`;
  writeFileSync(join(dir, slot + "-anim.svg"), svg);
}
const use = (id: string) => `<use href="#${id}" xlink:href="#${id}"/>`;
const path = (d: string, fill: string, stroke = "none", sw = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;

const configs: Record<string, unknown> = {};
for (const def of REALM_CAST_DEFINITIONS) {
  const id = def.id, dir = join(base, id);
  mkdirSync(dir, { recursive: true });
  const [eye, mouth] = faceLandmarks[id];
  const headFile = join(dir, "head.png"), legsFile = join(dir, "legs.png"), torsoFile = join(dir, "torso.png"), armFile = join(dir, "arm.png");
  const hb = bounds(headFile), lb = bounds(legsFile), tb = bounds(torsoFile);
  const chestRight = rowRightEdge(torsoFile, 26);

  // --- 1. HEAD (8 expression frames over untouched head.png) ---
  const [ex, ey] = eye, [mx, my] = mouth;
  const skin = color(headFile, ex - 5, ey + 5);
  const eyeInk = "#262321", mouthInk = "#482b25";
  const glasses = ["boss_harbor", "boss_savanna", "foe_mist_b", "foe_savanna_b"].includes(id);
  const beard = ["boss_basin", "boss_dust", "boss_harbor", "boss_mist", "boss_rivers", "foe_dust_b", "foe_mist_b", "foe_rivers_a", "foe_savanna_b"].includes(id);
  const eyeCover = glasses ? "" : path(`M${ex - 3.2} ${ey - 2.3}h6v6h-6z`, skin);
  const cheek = beard ? "" : path(`M${mx - 5} ${my - 2}h9v4h-9z`, color(headFile, mx - 5, my - 3));
  const eyeLine = (d: string) => path(d, "none", eyeInk, 1.5);
  const mouthShape = (d: string) => path(d, mouthInk);
  const head = use("head");
  const expressions = [
    "",
    eyeCover + eyeLine(`M${ex - 3} ${ey + 1}l6 -1`),
    cheek + mouthShape(`M${mx - 4} ${my}l7 -1 -1 3 -5 0z`),
    cheek + mouthShape(`M${mx - 4} ${my - 2}l7 0 -1 6 -5 -1z`),
    cheek + mouthShape(`M${mx - 5} ${my - 1}l9 -2 -2 5 -4 0z`) + path(`M${mx - 4} ${my - 1}l7 -1 -1 1.6 -5 1z`, "#fff8eb"),
    eyeCover + path(`M${ex - 2.6} ${ey - 3}l5 0 1 5 -5 1z`, eyeInk) + cheek + mouthShape(`M${mx - 3} ${my - 3}l5 1 0 5 -5 -1z`),
    eyeCover + eyeLine(`M${ex - 2.5} ${ey + 1}l5 -1`) + cheek + mouthShape(`M${mx - 5} ${my + 1}l7 -3 1 2 -7 2z`),
    eyeCover + eyeLine(`M${ex - 3} ${ey - 2}l6 5 M${ex + 3} ${ey - 2}l-6 5`) + cheek + mouthShape(`M${mx - 4} ${my + 1}l7 -2 0 2 -6 1z`),
  ];
  strip(dir, "head", 80, 76, raster("head", headFile, 80, 76), expressions.map((e) => head + e));

  // --- 2. LEGS (8 frames: 0 idle, 1..6 stride loop, 7 jump; preserves original legs.png texture) ---
  const split = (lb.left + lb.right) / 2;
  const bottom = 36 - lb.bottom;
  const pivotY = def.robeBoss ? lb.top + 2 : lb.top + 3;
  const legDefs = raster("legs", legsFile, 76, 36) +
    `<clipPath id="back"><rect x="0" y="0" width="${split + 1}" height="36"/></clipPath>` +
    `<clipPath id="front"><rect x="${split - 1}" y="0" width="${77 - split}" height="36"/></clipPath>`;
  const legCell = (a: number, b: number, la: number, lbOff: number) =>
    `<g transform="translate(0 ${bottom})"><g transform="translate(0 ${la}) rotate(${a} ${split - 8} ${pivotY})"><g clip-path="url(#back)">${use("legs")}</g></g><g transform="translate(0 ${lbOff}) rotate(${b} ${split + 8} ${pivotY})"><g clip-path="url(#front)">${use("legs")}</g></g></g>`;
  strip(dir, "legs", 76, 36, legDefs, [
    legCell(0, 0, 0, 0), legCell(-12, 12, -2, 0), legCell(-17, 9, -3, 0),
    legCell(-6, 2, -1, 0), legCell(12, -12, 0, -2), legCell(9, -17, 0, -3),
    legCell(2, -6, 0, -1), legCell(12, -10, -4, -4),
  ]);

  // --- 3. ARM (8 frames preserving original arm.png sleeve, cuffs, stripes & hand art) ---
  // Original arm.png is 92x52 logical (184x104 px): sleeve x=5..50, palm/knuckles x=50..71,
  // pointing finger x=70..84. We keep original artwork intact across every pose:
  // - #arm-raw: full pointing thrust (frame 2: pokeExtend)
  // - #arm-fist: clips away only the protruding index finger (x > 70) and backs the knuckle edge
  //   with a matching #fff8eb outer sticker border so cuffs/stripes/shading remain 100% authentic.
  // - #arm-release: keeps the original clipped sleeve (x <= 50) + flat-shaded open release hand.
  const handLight = color(armFile, 60, 17);
  const handShade = color(armFile, 62, 28);
  const outline = "#fff8eb";
  const armDefs =
    raster("arm-raw", armFile, 92, 52) +
    `<clipPath id="clip-fist"><path d="M0 0 H70 L72.5 19 L71.5 36 H0 Z"/></clipPath>` +
    `<clipPath id="clip-sleeve"><rect x="0" y="0" width="51" height="52"/></clipPath>` +
    `<g id="arm-fist">` +
      `<path d="M60 12.8 L68.5 12.8 L70.8 19 L69.5 29.8 L60 30.2 Z" fill="${outline}" stroke="${outline}" stroke-width="5.8" stroke-linejoin="round"/>` +
      `<g clip-path="url(#clip-fist)">${use("arm-raw")}</g>` +
      `<path d="M66.5 12.5 L69.8 13.4 L70.6 19 L66.5 19 Z" fill="${handLight}"/>` +
      `<path d="M64 19 L70.2 19 L69.7 21.2 L64 21 Z" fill="${handShade}"/>` +
    `</g>` +
    `<g id="arm-release">` +
      `<path d="M49 16 L60 11.5 L65 6.5 L68 8.5 L63.5 14.5 L78 11.5 L79.5 15 L72 17.5 L80.5 20.5 L78.5 24 L71 24.5 L73.5 28.5 L69 31.5 L53 31.5 L49 30.5 Z" fill="${outline}" stroke="${outline}" stroke-width="6.2" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<g clip-path="url(#clip-sleeve)">${use("arm-raw")}</g>` +
      `<path d="M49 16 L60 11.5 L65 6.5 L68 8.5 L63.5 14.5 L78 11.5 L79.5 15 L72 17.5 L80.5 20.5 L78.5 24 L71 24.5 L73.5 28.5 L69 31.5 L53 31.5 L49 30.5 Z" fill="${handLight}"/>` +
      `<path d="M49 26 L68 25.5 L73 28.5 L69 31.5 L53 31.5 L49 30.5 Z" fill="${handShade}"/>` +
    `</g>`;

  // Anchor shoulder center (12, 24) of arm.png to pivot (12, 28) with per-pose offset/angle/scale.
  // Raised poses (5, 6, 7) keep top margin >= 1.5px inside the 92x52 cell so zero border clips.
  const placeArm = (ref: string, dx: number, dy: number, rot: number, sx: number, sy: number) =>
    `<g transform="translate(${12 + dx} ${28 + dy}) rotate(${rot}) scale(${sx} ${sy}) translate(-12 -24)">${use(ref)}</g>`;

  strip(dir, "arm", 92, 52, armDefs, [
    placeArm("arm-fist",     0,  0,   6, 0.76, 0.74), // 0: idle
    placeArm("arm-fist",    -2, -2, -12, 0.64, 0.74), // 1: pokeWindup (pulled back inside cell bounds)
    placeArm("arm-raw",      2, -2,   0, 0.94, 0.76), // 2: pokeExtend (full original finger!)
    placeArm("arm-fist",     4,  1,   4, 0.78, 0.74), // 3: pokeRecoil
    placeArm("arm-release",  2,  0, -14, 0.84, 0.74), // 4: point / throw release
    placeArm("arm-fist",     4,  3, -26, 0.76, 0.72), // 5: wave / throw windup
    placeArm("arm-fist",     0,  3, -30, 0.64, 0.72), // 6: hurt (recoiled up inside cell bounds)
    placeArm("arm-fist",     4,  4, -27, 0.77, 0.72), // 7: cheer
  ]);

  // --- 4. CALIBRATED RIG SOCKETS ---
  // All 24 source head/torso/legs PNGs share a centered horizontal axis (head x=40, torso x=40, legs x=38).
  // Keeping neck.x = headPivot.x = 40 preserves exact horizontal head alignment for every boss & enemy.
  // For shorter enemy torsos (tb.top up to 7.5), nudge neck.y down gently (+0..1px) so there is neither a gap nor a buried chin.
  const neckY = Math.round(10 + Math.max(0, tb.top - 5) * 0.5);
  const hipY = def.robeBoss ? 48 : Math.min(45, Math.round(tb.bottom - 5));
  const shoulderX = Math.max(50, Math.min(60, Math.round(chestRight - 13)));
  configs[id] = {
    sockets: {
      neck: { x: 40, y: neckY },
      shoulder: { x: shoulderX, y: 26 },
      hip: { x: 39, y: hipY },
      hand: { x: 57, y: 29 },
    },
    headPivot: { x: 40, y: hb.bottom },
    legsPivot: { x: split, y: pivotY + bottom },
  };
}
writeFileSync("src/cast-rig.generated.json", JSON.stringify(configs, null, 2) + "\n");
