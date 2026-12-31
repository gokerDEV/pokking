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
  boss_quay: [[61, 43], [65, 57.5]],
  boss_rivers: [[61, 41], [64, 55]],
  boss_savanna: [[60, 40], [64, 59]],
  boss_tropics: [[59, 41], [65, 58.5]],
  foe_basin_a: [[57, 47], [59.5, 61.5]],
  foe_basin_b: [[59, 47], [63, 58]],
  foe_dust_a: [[64, 48], [66, 59]],
  foe_dust_b: [[62, 47], [64, 58]],
  foe_harbor_a: [[63, 48], [66, 58]],
  foe_harbor_b: [[63, 47], [65.5, 60.5]],
  foe_mist_a: [[64, 47], [66, 61]],
  foe_mist_b: [[63, 47], [66, 57]],
  foe_quay_a: [[64, 47], [66, 61]],
  foe_quay_b: [[64, 48], [67, 62.5]],
  foe_rivers_a: [[59, 47], [62, 60.5]],
  foe_rivers_b: [[60, 48], [64, 59]],
  foe_savanna_a: [[63, 48], [66, 59]],
  foe_savanna_b: [[63, 46], [65, 57]],
  foe_tropics_a: [[63, 48], [66, 59]],
  foe_tropics_b: [[63, 48], [65.5, 60.5]],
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
  // Surgical eye-only mask: walks bottom-up from the eye dot and stops cleanly at the
  // seam where the angled eyebrow widens, so EVERY character's iconic eyebrow stays 100% intact!
  const [ex, ey] = eye, [mx, my] = mouth;
  const eyeInk = "#262321", mouthInk = "#482b25";
  const glasses = ["boss_harbor", "boss_savanna", "foe_mist_b", "foe_savanna_b"].includes(id);
  const beard = ["boss_basin", "boss_dust", "boss_harbor", "boss_mist", "boss_rivers", "foe_dust_b", "foe_mist_b", "foe_rivers_a", "foe_savanna_b"].includes(id);

  let eyeCover = "";
  let eyeSquintCover = "";
  let eyeCenterX = ex;
  let eyeCenterY = ey;
  let skin = color(headFile, ex - 4, ey + 5);

  if (!glasses) {
    const wx0 = Math.max(0, Math.round((ex - 10) * 2));
    const wy0 = Math.max(0, Math.round((ey - 10) * 2));
    const ww = 34;
    const wh = 34;
    const txt = magick([headFile, "-crop", `${ww}x${wh}+${wx0}+${wy0}`, "+repage", "txt:-"]);
    const pxMap = new Map<string, [number, number, number, number]>();
    for (const line of txt.split("\n")) {
      const m = line.match(/^(\d+),(\d+):\s*\((\d+),(\d+),(\d+),(\d+)\)/);
      if (!m) continue;
      pxMap.set(`${m[1]},${m[2]}`, [+m[3], +m[4], +m[5], +m[6]]);
    }
    const isDark = (x: number, y: number) => {
      const v = pxMap.get(`${x},${y}`);
      return !!v && v[3] > 128 && (v[0] + v[1] + v[2]) / 3 < 115;
    };
    const isSkin = (x: number, y: number) => {
      const v = pxMap.get(`${x},${y}`);
      if (!v || v[3] < 200) return false;
      const lum = (v[0] + v[1] + v[2]) / 3;
      // Exclude dark ink/hair/brow and bright white #fff8eb outer sticker border
      return lum >= 120 && lum <= 242;
    };

    const tx = Math.round(ex * 2 - wx0);
    const ty = Math.round(ey * 2 - wy0);

    // Collect horizontal dark runs intersecting [tx-6, tx+6]
    const rowRuns: Array<{ y: number; x0: number; x1: number; w: number }> = [];
    for (let y = 0; y < wh; y++) {
      let x = 0;
      while (x < ww) {
        if (!isDark(x, y)) { x++; continue; }
        const x0 = x;
        while (x < ww && isDark(x, y)) x++;
        const x1 = x - 1;
        if (x1 >= tx - 6 && x0 <= tx + 6) {
          rowRuns.push({ y, x0, x1, w: x1 - x0 + 1 });
        }
      }
    }

    // Find the true eye-dot bottom: a narrow dark run (width <= 12) near ty that has
    // at least 3 consecutive narrow dark rows directly above it (ignores stray mustache tips!)
    let eyeBottom = -1;
    let eyeCenterPx = tx;
    for (let i = rowRuns.length - 1; i >= 0; i--) {
      const r = rowRuns[i];
      if (r.y > ty + 14 || r.y < ty - 4 || r.w > 12) continue;
      const cx = Math.round((r.x0 + r.x1) / 2);
      let stack = 1;
      for (let dy = 1; dy <= 3; dy++) {
        const above = rowRuns.find(
          (rr) => rr.y === r.y - dy && rr.w <= 12 && rr.x0 <= cx + 4 && rr.x1 >= cx - 4,
        );
        if (above) stack++;
      }
      if (stack >= 3) {
        eyeBottom = r.y;
        eyeCenterPx = cx;
        break;
      }
    }

    if (eyeBottom >= 0) {
      // Walk strictly upward through the compact eye dot and stop the instant the eyebrow widens!
      const eyeRows: Array<{ y: number; x0: number; x1: number }> = [];
      let minX = 999, maxX = -1;
      for (let y = eyeBottom; y >= 0; y--) {
        const r = rowRuns.find(
          (rr) => rr.y === y && rr.x0 <= eyeCenterPx + 4 && rr.x1 >= eyeCenterPx - 4,
        );
        if (!r) break;
        const rowsSoFar = eyeRows.length;
        // Eyebrow widens sharply (>10px) or its left edge steps left into the brow bar
        if (r.w > 10 || (rowsSoFar >= 2 && (r.x0 < minX - 1 || r.x1 > maxX + 1))) break;
        eyeRows.push({ y, x0: r.x0, x1: r.x1 });
        minX = Math.min(minX, r.x0);
        maxX = Math.max(maxX, r.x1);
      }

      if (eyeRows.length >= 3) {
        const eyeTop = eyeRows[eyeRows.length - 1].y;
        // Sample exact adjacent cheek/socket skin tone right beside & below the eye dot
        const skinSamples: Array<[number, number, number]> = [];
        const midY = Math.round((eyeTop + eyeBottom) / 2);
        for (const [sx, sy] of [
          [minX - 4, midY],
          [minX - 3, midY + 1],
          [minX - 3, eyeBottom + 1],
          [eyeCenterPx, eyeBottom + 3],
          [eyeCenterPx - 2, eyeBottom + 3],
          [maxX + 3, midY + 1],
        ]) {
          if (isSkin(sx, sy)) {
            const v = pxMap.get(`${sx},${sy}`)!;
            skinSamples.push([v[0], v[1], v[2]]);
          }
        }
        if (skinSamples.length > 0) {
          skinSamples.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
          const med = skinSamples[Math.floor(skinSamples.length / 2)];
          skin = "#" + med.map((c) => c.toString(16).padStart(2, "0")).join("");
        }

        const lx0 = (wx0 + minX - 1.2) / 2;
        const lx1 = (wx0 + maxX + 1.4) / 2;
        const ly0 = (wy0 + eyeTop - 0.6) / 2;
        const ly1 = (wy0 + eyeBottom + 1.6) / 2;
        const lw = lx1 - lx0;
        const lh = ly1 - ly0;

        eyeCenterX = (lx0 + lx1) / 2;
        eyeCenterY = (ly0 + ly1) / 2;

        // Clean rounded skin-matched patch covering ONLY the eye dot (0px intrusion into eyebrow!)
        eyeCover = `<rect x="${lx0.toFixed(2)}" y="${ly0.toFixed(2)}" width="${lw.toFixed(2)}" height="${lh.toFixed(2)}" rx="1.6" fill="${skin}"/>`;
        // Lower-eye squint patch for angry glare (keeps eyebrow + top slit of eye fierce!)
        const sqY = ly0 + lh * 0.42;
        const sqH = lh * 0.62;
        eyeSquintCover = `<rect x="${lx0.toFixed(2)}" y="${sqY.toFixed(2)}" width="${lw.toFixed(2)}" height="${sqH.toFixed(2)}" rx="1.1" fill="${skin}"/>`;
      }
    }

    if (!eyeCover) {
      // Safe tight eye-only fallback
      eyeCover = `<rect x="${(ex - 2.6).toFixed(2)}" y="${(ey - 1.8).toFixed(2)}" width="5.4" height="4.6" rx="1.5" fill="${skin}"/>`;
      eyeSquintCover = `<rect x="${(ex - 2.6).toFixed(2)}" y="${(ey + 0.2).toFixed(2)}" width="5.4" height="2.6" rx="1.0" fill="${skin}"/>`;
    }
  }

  const cheek = beard ? "" : `<rect x="${(mx - 4.5).toFixed(1)}" y="${(my - 2.2).toFixed(1)}" width="7.8" height="4.6" rx="1.2" fill="${color(headFile, mx - 5.5, my - 1.5)}"/>`;
  const eyeLine = (d: string, sw = 1.45) => path(d, "none", eyeInk, sw);
  const mouthShape = (d: string) => path(d, mouthInk);
  const head = use("head");
  const ecx = eyeCenterX, ecy = eyeCenterY;
  const expressions = [
    // 0: neutral (100% untouched original head)
    "",
    // 1: blink (original eyebrow intact + crisp closed eyelid line)
    glasses
      ? ""
      : eyeCover +
        eyeLine(
          `M ${(ecx - 2.5).toFixed(1)} ${(ecy + 0.5).toFixed(1)} L ${(ecx + 2.6).toFixed(1)} ${(ecy + 0.2).toFixed(1)}`,
        ),
    // 2: talkHalf
    cheek + mouthShape(`M ${mx - 4} ${my} L ${mx + 3} ${my - 1} L ${mx + 2} ${my + 2} L ${mx - 3} ${my + 2} Z`),
    // 3: talkWide
    cheek + mouthShape(`M ${mx - 4} ${my - 2} L ${mx + 3} ${my - 2} L ${mx + 2} ${my + 4} L ${mx - 3} ${my + 3} Z`),
    // 4: grin
    cheek +
      mouthShape(`M ${mx - 5} ${my - 1} L ${mx + 4} ${my - 3} L ${mx + 2} ${my + 2} L ${mx - 2} ${my + 2} Z`) +
      path(`M ${mx - 4} ${my - 1} L ${mx + 3} ${my - 2} L ${mx + 2} ${my - 0.4} L ${mx - 3} ${my + 0.6} Z`, "#fff8eb"),
    // 5: surprised (original eyebrow intact + wide white cartoon eye + open O mouth)
    (glasses
      ? ""
      : eyeCover +
        `<circle cx="${ecx.toFixed(1)}" cy="${(ecy + 0.3).toFixed(1)}" r="2.3" fill="#fff8eb" stroke="${eyeInk}" stroke-width="1.2"/><circle cx="${(ecx + 0.4).toFixed(1)}" cy="${(ecy + 0.3).toFixed(1)}" r="0.95" fill="${eyeInk}"/>`) +
      cheek +
      mouthShape(`M ${mx - 3} ${my - 3} L ${mx + 2} ${my - 2} L ${mx + 2} ${my + 3} L ${mx - 3} ${my + 2} Z`),
    // 6: angry (original fierce eyebrow intact + narrowed glaring squint + gritted frown)
    (glasses
      ? ""
      : eyeSquintCover +
        eyeLine(
          `M ${(ecx - 2.3).toFixed(1)} ${(ecy - 0.1).toFixed(1)} L ${(ecx + 2.4).toFixed(1)} ${(ecy + 0.2).toFixed(1)}`,
          1.35,
        )) +
      cheek +
      mouthShape(`M ${mx - 5} ${my + 1} L ${mx + 2} ${my - 2} L ${mx + 3} ${my} L ${mx - 4} ${my + 2} Z`),
    // 7: dizzy (original eyebrow intact + crisp compact X eye + dazed mouth)
    (glasses
      ? ""
      : eyeCover +
        eyeLine(
          `M ${(ecx - 2.1).toFixed(1)} ${(ecy - 1.6).toFixed(1)} L ${(ecx + 2.1).toFixed(1)} ${(ecy + 2.2).toFixed(1)} M ${(ecx + 2.1).toFixed(1)} ${(ecy - 1.6).toFixed(1)} L ${(ecx - 2.1).toFixed(1)} ${(ecy + 2.2).toFixed(1)}`,
          1.45,
        )) +
      cheek +
      mouthShape(`M ${mx - 4} ${my + 1} L ${mx + 3} ${my - 1} L ${mx + 3} ${my + 1} L ${mx - 3} ${my + 2} Z`),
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
  // Characters with backpacks, radios, guitars, cap visors, or shorter jackets have shifted
  // collar/waist axes on their source PNGs. Per-character [neckDx, neckDy, hipDx] fine-tunes
  // align every head directly onto its collar and every pair of legs directly under the torso waist.
  const rigTune: Record<string, [number, number, number]> = {
    // [neckDx, neckDy, hipDx] relative to baseline (neckX=40, neckY=baseNeckY, hipX=39)
    boss_basin:    [1,   0,   1],
    boss_dust:     [0,   0,   1],
    boss_mist:     [0,   0,   0.5],
    boss_tropics:  [4.5, 2,   1.5],
    boss_rivers:   [1.5, 0,   1],
    boss_savanna:  [0.5, 0,   1],
    boss_quay:     [0.5, 0,   1],
    boss_harbor:   [0.5, 0,   1],
    foe_basin_a:   [5,   2,   2.5],
    foe_basin_b:   [2.5, 1,   3.5],
    foe_dust_a:    [1,   0.5, 2],
    foe_dust_b:    [0.5, 0,   1],
    foe_mist_a:    [2,   1.5, 1.5],
    foe_mist_b:    [5,  -1.5, 1],
    foe_tropics_a: [2,   1,   1.5],
    foe_tropics_b: [6.5, 4,   8],
    foe_rivers_a:  [0.5, 0,   1],
    foe_rivers_b:  [3,   1.5, 2],
    foe_savanna_a: [1,   0.5, 0.5],
    foe_savanna_b: [5.5, 1.5, 3.5],
    foe_quay_a:    [1,   0.5, 0.5],
    foe_quay_b:    [3.5, 3,   2.5],
    foe_harbor_a:  [2.5, 1,   2],
    foe_harbor_b:  [2.5, 1,   2],
  };
  const [neckDx, neckDy, hipDx] = rigTune[id] ?? [0, 0, 0];
  const baseNeckY = Math.round(10 + Math.max(0, tb.top - 5) * 0.5);
  const neckY = +(baseNeckY + neckDy).toFixed(1);
  const hipY = def.robeBoss ? 48 : Math.min(45, Math.round(tb.bottom - 5));
  const shoulderX = Math.max(50, Math.min(60, Math.round(chestRight - 13)));
  configs[id] = {
    sockets: {
      neck: { x: +(40 + neckDx).toFixed(1), y: neckY },
      shoulder: { x: shoulderX, y: 26 },
      hip: { x: +(39 + hipDx).toFixed(1), y: hipY },
      hand: { x: 57, y: 29 },
    },
    headPivot: { x: 40, y: hb.bottom },
    legsPivot: { x: split, y: pivotY + bottom },
  };
}
writeFileSync("src/cast-rig.generated.json", JSON.stringify(configs, null, 2) + "\n");
