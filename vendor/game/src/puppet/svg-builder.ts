/**
 * Seamless Geometric Bauhaus Cutout 8-Frame SVG Strip Builder & Built-in Presets.
 *
 * Built directly from goker's original King artwork (`king.svg` + 8-frame head/arm/crown):
 * - Razor-sharp flat polygons with crisp negative-space separation (NO muddy overlapping borders!)
 * - Exact 0.00px interlocking joints (V-chin into torso collar, flat jacket over pants,
 *   far poking arm cleanly behind torso, closed 4-finger fist for handle-free weapons!)
 */

import type { PartSlot, PuppetSpec } from "../types";

export function svgToDataUrl(svg: string): string {
  const compact = svg.replace(/\s+/g, " ").trim();
  return `data:image/svg+xml;utf8,${encodeURIComponent(compact)}`;
}

/**
 * Wraps flat Bauhaus shapes with an authentic outer sticker border (#fff8eb)
 * drawn strictly BEHIND the fills (works identically in Chrome, Safari, Firefox & rsvg-convert).
 */
export function stickerWrap(
  shapes: string,
  outline = "#fff8eb",
  strokeWidth = 5.5,
  lineJoin: "round" | "miter" = "round",
): string {
  // Strip explicit fills on the under-layer so every polygon emits a clean uniform outer halo
  const backing = shapes.replace(/fill="[^"]*"/g, `fill="${outline}"`);
  return `<g stroke="${outline}" stroke-width="${strokeWidth}" stroke-linejoin="${lineJoin}" stroke-linecap="round">${backing}</g><g>${shapes}</g>`;
}

interface CutoutPalette {
  skin: string;
  hair: string;
  hairAccent?: string;
  jacket: string;
  jacketShadow: string; // sleeves (e.g. #00AEEF cyan on King!)
  pants: string;
  boot: string;
  glove: string; // fist / hand color (skin #F6BF9A on King!)
  propMain: string;
  propAccent: string;
  outline: string;
  eye: string;
  style?: "king" | "raider" | "boss" | "princess" | "pigeon";
}

/**
 * Generates an 8-frame horizontal head strip (8 x 80x76 = 640x76):
 * 0: neutral, 1: blink, 2: talkHalf, 3: talkWide, 4: grin, 5: surprised, 6: angry, 7: dizzy
 *
 * Exact coordinates derived from goker's king.svg & 8-frame head strip!
 */
function buildHeadStrip(p: CutoutPalette): string {
  const fw = 80;
  const fh = 76;
  const frames: string[] = [];

  for (let i = 0; i < 8; i++) {
    const x0 = i * fw;
    let faceFeatures = "";

    // Iconic minimal Pokking eye & brow per frame (matching goker's 8-frame head!)
    if (i === 1) {
      // 1: blink (flat horizontal line)
      faceFeatures += `<line x1="53" y1="31" x2="66" y2="31" stroke="${p.eye}" stroke-width="2.2" stroke-linecap="round"/>`;
    } else if (i === 6) {
      // 6: angry (sharp angled brow)
      faceFeatures += `<line x1="53" y1="30" x2="66" y2="32" stroke="${p.eye}" stroke-width="2.4" stroke-linecap="round"/>`;
    } else if (i === 7) {
      // 7: dizzy (crisp X eye)
      faceFeatures += `<path d="M55 27 L64 34 M64 27 L55 34" stroke="${p.eye}" stroke-width="2.2" stroke-linecap="round"/>`;
    } else {
      // 0,2,3,4,5: iconic slight upward slant line (goker's exact king.svg brow!)
      faceFeatures += `<line x1="55" y1="32" x2="66" y2="29.5" stroke="${p.eye}" stroke-width="2.2" stroke-linecap="round"/>`;
    }

    // Mouth per frame (exact match to goker's 8-frame head strip!)
    if (i === 2) {
      // talk1 (small dark half-open polygon)
      faceFeatures += `<polygon points="56,50 67,49 66,54 57,54" fill="${p.eye}"/>`;
    } else if (i === 3) {
      // talk2 (open mouth with red tongue dot)
      faceFeatures += `<polygon points="55,49 68,47 66,57 56,56" fill="${p.eye}"/><polygon points="59,53 64,53 63,56 59,56" fill="#ef4444"/>`;
    } else if (i === 4) {
      // grin (crisp white-cream toothy grin with dark outline)
      faceFeatures += `<polygon points="54,50 68,48 66,55 56,54" fill="#fff8eb" stroke="${p.eye}" stroke-width="2.2" stroke-linejoin="round"/>`;
    } else if (i === 5) {
      // shock (small O mouth)
      faceFeatures += `<ellipse cx="63" cy="52" rx="3.8" ry="4.8" fill="#fff8eb" stroke="${p.eye}" stroke-width="2.4"/>`;
    } else if (i === 6) {
      // angry (sharp zigzag grumble)
      faceFeatures += `<polyline points="54,54 59,51 64,54 68,51" fill="none" stroke="${p.eye}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (i === 7) {
      // dizzy (flat slanted grimace)
      faceFeatures += `<line x1="55" y1="56" x2="67" y2="52" stroke="${p.eye}" stroke-width="2.2" stroke-linecap="round"/>`;
    }

    let headShape = "";
    if (p.style === "pigeon") {
      // Bauhaus geometric Cyber Pigeon on identical V-chin socket!
      headShape = `
        <polygon points="16,49 26,22 65,22 69,34 69,56 58,66 16,49" fill="${p.skin}"/>
        <polygon points="16,20 26,9 68,9 62,19 16,19" fill="${p.hair}"/>
        <polygon points="69,33 79,38 69,43" fill="${p.hairAccent ?? "#f59e0b"}"/>
        <polygon points="48,25 69,25 69,33 48,33" fill="#06b6d4"/>
      `;
    } else if (p.style === "raider") {
      // Sleek Shadow Raider helmeted head on identical V-chin socket!
      headShape = `
        <polygon points="16,49 27,23 68,23 72,33 69,35 69,56 58,66 16,49" fill="${p.skin}"/>
        <polygon points="6,11 32,11 24,33 13,49 6,49" fill="${p.hair}"/>
        <polygon points="35,10 75,8 68,20 27,20" fill="${p.hair}"/>
        <polygon points="48,26 70,26 69,34 48,33" fill="${p.hairAccent ?? "#ef4444"}"/>
      `;
    } else if (p.style === "boss") {
      // Heavy Citadel Warden angular armored helm on identical V-chin socket!
      headShape = `
        <polygon points="15,49 26,23 69,23 72,35 69,37 69,57 58,66 15,49" fill="${p.skin}"/>
        <polygon points="6,12 31,12 24,34 12,50 6,50" fill="${p.hair}"/>
        <polygon points="34,11 75,9 68,21 26,21" fill="${p.hair}"/>
        <polygon points="46,27 71,27 69,35 46,34" fill="${p.hairAccent ?? "#fbbf24"}"/>
      `;
    } else if (p.style === "princess") {
      // Geometric Princess Nova on identical V-chin socket!
      headShape = `
        <polygon points="6,11 31,11 24,35 13,56 6,56" fill="${p.hair}"/>
        <polygon points="34,11 73,9 67,20 27,20" fill="${p.hair}"/>
        <polygon points="26,23 67,23 71,33 68,35 68,56 58,66 18,50 26,38" fill="${p.skin}"/>
        <polygon points="28,9 34,2 41,8 48,2 55,8 62,2 64,9" fill="${p.hairAccent ?? "#FBB040"}"/>
      `;
    } else {
      // EXACT goker King head geometry from king.svg (mirrored right into 80x76)!
      // Clean 3-piece negative-space Bauhaus cutout: back hair, top hair, angular face + nose notch + V-chin!
      headShape = `
        <polygon points="6,10 34,10 23,21 23,33 6,50" fill="${p.hair}"/>
        <polygon points="38,10 75,8 68,20 28,20" fill="${p.hair}"/>
        <polygon points="26,23 67,23 72,33 72,37 69,37 69,56 58,66 16,49 26,38" fill="${p.skin}"/>
      `;
    }

    const tilt = i === 7 ? ` transform="rotate(-4 42 42)"` : "";
    frames.push(
      `<g transform="translate(${x0},0)"><g${tilt}>${stickerWrap(headShape, p.outline, 5.5, "round")}${faceFeatures}</g></g>`,
    );
  }

  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fw * 8}" height="${fh}" viewBox="0 0 ${fw * 8} ${fh}">${frames.join("")}</svg>`,
  );
}

/**
 * Generates an 8-frame horizontal torso strip (8 x 78x56 = 624x56):
 * 0: idle, 1-6: subtle walk sway, 7: hurt recoil
 *
 * Exact interlocking geometry from goker's king.svg:
 * - Sloped V-collar locking directly underneath head's V-chin (2.5px crisp paper gap!)
 * - Foreground bent cyan sleeve with hand tucked neatly at hip
 * - Front lapel strip + 3 crisp cream buttons
 */
function buildTorsoStrip(p: CutoutPalette): string {
  const fw = 78;
  const fh = 56;
  const frames: string[] = [];
  const sways = [0, -1, -1.8, -0.8, 1, 1.8, 0.8, -4];

  for (let i = 0; i < 8; i++) {
    const x0 = i * fw;
    const s = sways[i];
    const bodyShapes = `
      <polygon points="11,5 20,10 11,26 17,40 8,44 2,27" fill="${p.jacketShadow}"/>
      <polygon points="10,46 21,42 22,45 17,50 11,49" fill="${p.skin}"/>
      <polygon points="24,10 62,24 62,45 22,45 18,30" fill="${p.jacket}"/>
      <polygon points="65,24 74,16 74,45 65,45" fill="${p.jacket}"/>
    `;
    const buttons = `
      <circle cx="56" cy="29" r="1.6" fill="#fff8eb"/>
      <circle cx="56" cy="35" r="1.6" fill="#fff8eb"/>
      <circle cx="56" cy="41" r="1.6" fill="#fff8eb"/>
    `;
    frames.push(`
      <g transform="translate(${x0},0)">
        <g transform="translate(${s},0)">
          ${stickerWrap(bodyShapes, p.outline, 5.5, "round")}
          ${buttons}
        </g>
      </g>
    `);
  }
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fw * 8}" height="${fh}" viewBox="0 0 ${fw * 8} ${fh}">${frames.join("")}</svg>`,
  );
}

/**
 * Generates an 8-frame horizontal legs strip (8 x 76x36 = 608x36):
 * Smooth heel-toe stride cycle matching goker's original legs.png (zero crossed bowtie legs!).
 */
function buildLegsStrip(p: CutoutPalette): string {
  const fw = 76;
  const fh = 36;
  // [backBootX, backBootLiftY, backBootTiltDeg, frontBootX, frontBootLiftY, frontBootTiltDeg]
  const poses: Array<[number, number, number, number, number, number]> = [
    [6, 0, 0, 50, 0, 0], // 0: neutral stance
    [5, -1, 4, 51, -1, -4], // 1: heel lift
    [6, -2, 8, 50, 0, 0], // 2: back step
    [8, -3, 10, 48, 0, 3], // 3: mid stride
    [10, -2, 6, 46, -2, -6], // 4: pass
    [8, 0, 0, 49, -3, -10], // 5: front lift
    [6, 0, -2, 51, -2, -6], // 6: reach
    [8, -3, 12, 48, -3, 14], // 7: jump (both toes pointing cleanly downward!)
  ];

  const frames = poses.map(([bx, bLift, bRot, fx, fLift, fRot], i) => {
    const x0 = i * fw;
    const by = 33 + bLift;
    const fy = 33 + fLift;
    const legShapes = `
      <polygon points="10,4 66,4 66,22 ${fx + 14},${fy - 8} ${fx + 2},${fy - 10} 44,15 ${bx + 24},${by - 8} ${bx + 1},${by - 10} 6,13" fill="${p.pants}"/>
      <g transform="translate(${bx + 12},${by - 4}) rotate(${bRot})">
        <polygon points="-12,-5 13,-1 13,4 -12,4" fill="${p.boot}"/>
      </g>
      <g transform="translate(${fx + 10},${fy - 4}) rotate(${fRot})">
        <polygon points="-10,-4 10,1 10,4 -10,4" fill="${p.boot}"/>
      </g>
    `;
    return `<g transform="translate(${x0},0)">${stickerWrap(legShapes, p.outline, 5.0, "round")}</g>`;
  });

  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fw * 8}" height="${fh}" viewBox="0 0 ${fw * 8} ${fh}">${frames.join("")}</svg>`,
  );
}

/**
 * Generates an 8-frame horizontal POKE arm strip (8 x 92x52 = 736x52):
 * 0: idle, 1: windup, 2: POKE! (extended pointing finger!), 3: recoil,
 * 4: point, 5: wave, 6: hurt, 7: cheer (raised sword salute!)
 *
 * Matches goker's exact cyan sleeve + 4-finger peach closed fist (media_1798668513551_622a8608.png)
 * so handle-free weapons mount right at the front of the knuckles with zero palm-handle needed!
 */
function buildPokeArmStrip(p: CutoutPalette): string {
  const fw = 92;
  const fh = 52;

  function drawFist(cx: number, cy: number, rotDeg: number, pointing = false): string {
    const pointer = pointing
      ? `<polygon points="10,-3 22,-3 22,1 10,1" fill="${p.glove}"/>`
      : "";
    return `
      <g transform="translate(${cx},${cy}) rotate(${rotDeg})">
        <!-- Back of hand & thumb knuckle -->
        <polygon points="0,-6 11,-7 12,1 6,1 5,-3 0,-2" fill="${p.glove}"/>
        <!-- 4 crisp geometric fingers with negative-space gaps -->
        <rect x="0" y="1" width="3" height="6" rx="0.6" fill="${p.glove}"/>
        <rect x="4" y="1" width="3" height="6" rx="0.6" fill="${p.glove}"/>
        <rect x="8" y="1" width="3" height="5.5" rx="0.6" fill="${p.glove}"/>
        ${pointer}
      </g>
    `;
  }

  const rawFrames: string[] = [
    // 0: idle (fist front at 60, 27 — exact match to goker's king-arm.png!)
    `<polygon points="7,22 28,28 45,26 46,33 27,36 7,31" fill="${p.jacketShadow}"/>${drawFist(48, 27, -10, false)}`,
    // 1: windup (fist front at 43, 21)
    `<polygon points="4,22 18,34 30,22 35,28 18,41 4,30" fill="${p.jacketShadow}"/>${drawFist(32, 21, -24, false)}`,
    // 2: POKE! (full reach — fist front at 80, 22 + pointing finger!)
    `<polygon points="6,21 66,21 66,28 6,30" fill="${p.jacketShadow}"/>${drawFist(68, 22, -4, true)}`,
    // 3: recoil (fist front at 65, 28)
    `<polygon points="10,22 30,29 50,27 51,34 29,37 10,31" fill="${p.jacketShadow}"/>${drawFist(53, 28, -12, false)}`,
    // 4: point (fist front at 77, 17)
    `<polygon points="8,23 36,26 62,16 64,23 36,33 8,32" fill="${p.jacketShadow}"/>${drawFist(65, 17, -22, false)}`,
    // 5: wave (fist top-front at 61, 6)
    `<polygon points="8,24 30,21 50,8 54,15 32,29 8,33" fill="${p.jacketShadow}"/>${drawFist(51, 8, -42, false)}`,
    // 6: hurt (fist top-front at 50, 9)
    `<polygon points="10,22 24,25 38,11 43,17 26,33 10,30" fill="${p.jacketShadow}"/>${drawFist(40, 11, -50, false)}`,
    // 7: cheer (fist top-front at 60, 6 — raised sword salute!)
    `<polygon points="6,24 30,20 50,8 54,15 32,28 6,33" fill="${p.jacketShadow}"/>${drawFist(50, 8, -46, false)}`,
  ];

  const frames = rawFrames.map(
    (shapes, idx) =>
      `<g transform="translate(${fw * idx},0)">${stickerWrap(shapes, p.outline, 5.0, "round")}</g>`,
  );

  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fw * 8}" height="${fh}" viewBox="0 0 ${fw * 8} ${fh}">${frames.join("")}</svg>`,
  );
}

/**
 * Generates a 1-frame handle-free Bauhaus Royal Sword prop SVG (62x28).
 */
function buildScepterProp(p: CutoutPalette): string {
  const shapes = `
    <rect x="4" y="4" width="4.5" height="20" fill="${p.propMain}"/>
    <polygon points="10.5,10 51,10 59,13 10.5,13" fill="${p.propMain}"/>
    <polygon points="10.5,15 59,15 51,18 10.5,18" fill="${p.propMain}"/>
  `;
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="28" viewBox="0 0 64 28">${stickerWrap(shapes, p.outline, 5.2, "round")}</svg>`,
  );
}

export function createGeometricPuppetSpec(
  id: string,
  name: string,
  description: string,
  palette: CutoutPalette,
  options?: {
    scale?: number;
    useClassicImages?: {
      head?: string;
      headFrames?: number;
      torso?: string;
      legs?: string;
      arm?: string;
      crown?: string;
    };
  },
): PuppetSpec {
  const classic = options?.useClassicImages;
  const usingClassicKing = Boolean(classic?.torso && classic?.legs);
  return {
    schemaVersion: 1,
    id,
    name,
    author: "goker",
    description,
    scale: options?.scale ?? 1,
    collider: { width: 72, height: 122 },
    pokeReach: 56,
    ...(classic?.crown ? { crownSrc: classic.crown } : {}),
    // Exact zero-gap interlocking sockets calibrated from King.class.ts & king-arm.png!
    sockets: usingClassicKing
      ? {
          neck: { x: 40, y: 14 },
          shoulder: { x: 64, y: 28 },
          hip: { x: 44, y: 46 },
          hand: { x: 60, y: 27 },
        }
      : {
          neck: { x: 40, y: 13.5 },
          shoulder: { x: 64, y: 28 },
          hip: { x: 38, y: 46 },
          hand: { x: 60, y: 27 },
        },
    parts: {
      head: classic?.head
        ? {
            src: classic.head,
            frames: classic.headFrames ?? 8,
            frameWidth: 80,
            frameHeight: 76,
            pivot: { x: 35, y: 60 },
            scale: 1.12,
          }
        : {
            src: buildHeadStrip(palette),
            frames: 8,
            frameWidth: 80,
            frameHeight: 76,
            pivot: { x: 34, y: 59 },
          },
      torso: classic?.torso
        ? {
            src: classic.torso,
            frames: 1,
            frameWidth: 76,
            frameHeight: 52,
            pivot: { x: 38, y: 26 },
          }
        : {
            src: buildTorsoStrip(palette),
            frames: 8,
            frameWidth: 78,
            frameHeight: 56,
            pivot: { x: 39, y: 28 },
          },
      legs: classic?.legs
        ? {
            src: classic.legs,
            frames: 8,
            frameWidth: 75,
            frameHeight: 33,
            pivot: { x: 37, y: 3 },
          }
        : {
            src: buildLegsStrip(palette),
            frames: 8,
            frameWidth: 76,
            frameHeight: 36,
            pivot: { x: 32, y: 4 },
          },
      arm: classic?.arm
        ? {
            src: classic.arm,
            frames: 8,
            frameWidth: 92,
            frameHeight: 52,
            pivot: { x: 12, y: 28 },
          }
        : {
            src: buildPokeArmStrip(palette),
            frames: 8,
            frameWidth: 92,
            frameHeight: 52,
            pivot: { x: 12, y: 28 },
          },
      prop: {
        src: buildScepterProp(palette),
        frames: 1,
        frameWidth: 64,
        frameHeight: 28,
        pivot: { x: 2, y: 14 },
      },
    },
  };
}

/**
 * Built-in ready-to-play & mix-and-match character roster:
 * - Hero + classic presets (`king_classic`, `shadow_raider`, `citadel_boss`, `princess_nova`, `cyber_pigeon`)
 * - 8 Realm Bosses (`boss_basin`..`boss_harbor`) + 16 Realm Enemies (`foe_basin_a`..`foe_harbor_b`)
 *   using goker's extracted transparent Bauhaus PNG parts when `castImageBase` is provided.
 */
export const REALM_CAST_DEFINITIONS: ReadonlyArray<{
  id: string;
  name: string;
  description: string;
  role: "boss" | "enemy";
  scale: number;
  robeBoss?: boolean;
  jacket: string;
  jacketShadow: string;
  pants: string;
  hair: string;
  skin: string;
}> = [
  // 8 Realm Bosses (100% apolitical whimsical titles!)
  { id: "boss_basin", name: "The Tracksuit Keeper", description: "Realm I Vault Keeper guarding the Black Barrel.", role: "boss", scale: 1.08, jacket: "#be1e2d", jacketShadow: "#ef4444", pants: "#3f2e21", hair: "#18181b", skin: "#f6c0a5" },
  { id: "boss_dust", name: "The Olive Warden", description: "Realm II Canyon Warden guarding the Iron Derrick.", role: "boss", scale: 1.08, jacket: "#4d5533", jacketShadow: "#657144", pants: "#363c24", hair: "#2c221e", skin: "#f2bfa0" },
  { id: "boss_mist", name: "The Turban Sage", description: "Realm III Mist Sage guarding the Strait Key.", role: "boss", scale: 1.08, jacket: "#264642", jacketShadow: "#3b6660", pants: "#d8ceb8", hair: "#18181b", skin: "#f0c2a4" },
  { id: "boss_tropics", name: "The Gold-Tie Magnate", description: "Realm IV Tropics Magnate guarding the Golden Banana.", role: "boss", scale: 1.08, jacket: "#1e3a6d", jacketShadow: "#2b4e8c", pants: "#182d54", hair: "#3d2618", skin: "#f6c0a5" },
  { id: "boss_rivers", name: "The Crimson-Tie Chief", description: "Realm V Bridge Chief guarding the Wax Decree.", role: "boss", scale: 1.08, jacket: "#4a3225", jacketShadow: "#6b4735", pants: "#38261c", hair: "#27272a", skin: "#f2bfa0" },
  { id: "boss_savanna", name: "The Emerald Elder", description: "Realm VI Savanna Elder guarding the Flame Canister.", role: "boss", scale: 1.08, robeBoss: true, jacket: "#9cc08a", jacketShadow: "#5b8c5a", pants: "#18181b", hair: "#14532d", skin: "#9c6342" },
  { id: "boss_quay", name: "The Silver-Hair Captain", description: "Realm VII Quay Captain guarding the Cobalt Ingot.", role: "boss", scale: 1.08, jacket: "#7a8c57", jacketShadow: "#94a66d", pants: "#a67c46", hair: "#cbd5e1", skin: "#f6c0a5" },
  { id: "boss_harbor", name: "The Harbor Admiral", description: "Realm VIII Admiral guarding the final Anchor Charter.", role: "boss", scale: 1.1, jacket: "#233966", jacketShadow: "#3b5998", pants: "#1a2a4c", hair: "#33302e", skin: "#8c573c" },
  // 16 Realm Enemies (2 distinct types per realm!)
  { id: "foe_basin_a", name: "Red-Cap Runner", description: "Velvet Basin street runner.", role: "enemy", scale: 1.0, jacket: "#1d3557", jacketShadow: "#be1e2d", pants: "#1d3557", hair: "#18181b", skin: "#f6c0a5" },
  { id: "foe_basin_b", name: "Backpack Scout", description: "Velvet Basin gold-tee scout.", role: "enemy", scale: 1.0, jacket: "#facc15", jacketShadow: "#6d28d9", pants: "#1e40af", hair: "#3b2314", skin: "#f0b892" },
  { id: "foe_dust_a", name: "Scroll Courier", description: "Dustlands hooded courier.", role: "enemy", scale: 1.0, jacket: "#26406b", jacketShadow: "#3b5b8c", pants: "#1f2937", hair: "#1e3a5f", skin: "#f6c0a5" },
  { id: "foe_dust_b", name: "Vest Lookout", description: "Dustlands tactical lookout.", role: "enemy", scale: 1.0, jacket: "#52525b", jacketShadow: "#a1a1aa", pants: "#4d5533", hair: "#18181b", skin: "#f2bfa0" },
  { id: "foe_mist_a", name: "Tote Scholar", description: "Saffron Mist burgundy scholar.", role: "enemy", scale: 1.0, jacket: "#6b2131", jacketShadow: "#9f3148", pants: "#1f2937", hair: "#18181b", skin: "#f6c0a5" },
  { id: "foe_mist_b", name: "Specs Archivist", description: "Saffron Mist bookish archivist.", role: "enemy", scale: 1.0, jacket: "#64646b", jacketShadow: "#82828a", pants: "#573d2c", hair: "#18181b", skin: "#f6c0a5" },
  { id: "foe_tropics_a", name: "Safari Tracker", description: "Golden Tropics khaki tracker.", role: "enemy", scale: 1.0, jacket: "#115e59", jacketShadow: "#d6c5a3", pants: "#1e293b", hair: "#18181b", skin: "#f0b892" },
  { id: "foe_tropics_b", name: "Raincoat Hiker", description: "Golden Tropics yellow-coat hiker.", role: "enemy", scale: 1.0, jacket: "#facc15", jacketShadow: "#eab308", pants: "#1e293b", hair: "#1d4ed8", skin: "#f6c0a5" },
  { id: "foe_rivers_a", name: "Wrench Mechanic", description: "Twin Rivers overalls mechanic.", role: "enemy", scale: 1.0, jacket: "#7c4a2d", jacketShadow: "#9ca3af", pants: "#18181b", hair: "#27272a", skin: "#f2bfa0" },
  { id: "foe_rivers_b", name: "Blueprint Mason", description: "Twin Rivers drafting mason.", role: "enemy", scale: 1.0, jacket: "#283c6b", jacketShadow: "#e5dccb", pants: "#18181b", hair: "#e5dccb", skin: "#f6c0a5" },
  { id: "foe_savanna_a", name: "Pattern Weaver", description: "Emerald Savanna diamond-print weaver.", role: "enemy", scale: 1.0, jacket: "#4d7c3f", jacketShadow: "#facc15", pants: "#4d6436", hair: "#2c1e16", skin: "#9c6342" },
  { id: "foe_savanna_b", name: "Radio DJ", description: "Emerald Savanna boombox broadcaster.", role: "enemy", scale: 1.0, jacket: "#f97316", jacketShadow: "#fb923c", pants: "#1f2937", hair: "#18181b", skin: "#8c573c" },
  { id: "foe_quay_a", name: "Teal-Shirt Sailor", description: "Coral Quay dockhand sailor.", role: "enemy", scale: 1.0, jacket: "#45b3b8", jacketShadow: "#67d1d6", pants: "#1e293b", hair: "#71717a", skin: "#f0b892" },
  { id: "foe_quay_b", name: "Guitar Busker", description: "Coral Quay strolling busker.", role: "enemy", scale: 1.0, jacket: "#e06d53", jacketShadow: "#f4a28c", pants: "#18181b", hair: "#18181b", skin: "#f0b892" },
  { id: "foe_harbor_a", name: "Lilac Traveler", description: "Starlight Harbor coastal traveler.", role: "enemy", scale: 1.0, jacket: "#6495c4", jacketShadow: "#b992ba", pants: "#1e3a5f", hair: "#b992ba", skin: "#a66c48" },
  { id: "foe_harbor_b", name: "Green-Badge Clerk", description: "Starlight Harbor manifest clerk.", role: "enemy", scale: 1.0, jacket: "#4d7c4f", jacketShadow: "#6ba36d", pants: "#1f2937", hair: "#18181b", skin: "#8c573c" },
];

function createRasterCastPuppet(
  def: (typeof REALM_CAST_DEFINITIONS)[number],
  castImageBase: string,
): PuppetSpec {
  const dir = `${castImageBase}/${def.id}`;
  const isRobe = Boolean(def.robeBoss);
  return {
    schemaVersion: 1,
    id: def.id,
    name: def.name,
    author: "goker",
    description: def.description,
    scale: def.scale,
    collider: { width: 72, height: 122 },
    pokeReach: def.role === "boss" ? 56 : 52,
    sockets: {
      neck: { x: 40, y: 10 },
      shoulder: { x: 52, y: 27 },
      hip: { x: 39, y: isRobe ? 54 : 44 },
      hand: { x: 58, y: 19 },
    },
    parts: {
      head: {
        src: `${dir}/head.png`,
        frames: 1,
        frameWidth: 80,
        frameHeight: 76,
        pivot: { x: 40, y: 72 },
      },
      torso: {
        src: `${dir}/torso.png`,
        frames: 1,
        frameWidth: 78,
        frameHeight: isRobe ? 68 : 56,
        pivot: { x: 39, y: 28 },
      },
      legs: {
        src: `${dir}/legs.png`,
        frames: 1,
        frameWidth: 76,
        frameHeight: isRobe ? 20 : 36,
        pivot: { x: 38, y: isRobe ? 2 : 6 },
      },
      arm: {
        src: `${dir}/arm.png`,
        frames: 1,
        frameWidth: 68,
        frameHeight: 38,
        pivot: { x: 8, y: 19 },
      },
    },
  };
}

export function createBuiltinPuppets(options?: {
  classicImageBase?: string;
  castImageBase?: string;
}): Record<string, PuppetSpec> {
  const base = options?.classicImageBase;
  const castBase = options?.castImageBase;

  const kingClassic = createGeometricPuppetSpec(
    "king_classic",
    "Classic POKKING",
    "The original geometric cutout King using goker's exact 8-frame head, arm, torso, legs & crown artwork.",
    {
      skin: "#F6C0A5",
      hair: "#FBB040",
      jacket: "#1B75BC",
      jacketShadow: "#00AEEF",
      pants: "#BE1E2D",
      boot: "#111113",
      glove: "#F6BF9A",
      propMain: "#5E7075",
      propAccent: "#FBB040",
      outline: "#fff8eb",
      eye: "#414042",
      style: "king",
    },
    base
      ? {
          useClassicImages: {
            head: `${base}/king-head.png`,
            headFrames: 8,
            torso: `${base}/torso.png`,
            legs: `${base}/legs.png`,
            arm: `${base}/king-arm.png`,
            crown: `${base}/king-crown.png`,
          },
        }
      : undefined,
  );

  const shadowRaider = createGeometricPuppetSpec(
    "shadow_raider",
    "Shadow Raider",
    "Rival realm patrol puppet built on the exact same seamless Bauhaus rig.",
    {
      skin: "#CBD5E1",
      hair: "#1E1B4B",
      hairAccent: "#EA433E",
      jacket: "#27272A",
      jacketShadow: "#4338CA",
      pants: "#18181B",
      boot: "#EA433E",
      glove: "#CBD5E1",
      propMain: "#64748B",
      propAccent: "#EA433E",
      outline: "#fff8eb",
      eye: "#0F172A",
      style: "raider",
    },
  );

  const citadelBoss = createGeometricPuppetSpec(
    "citadel_boss",
    "Citadel Warden",
    "Armored Citadel boss (1.12x scale) wearing the stolen Royal Crown.",
    {
      skin: "#D6D3D1",
      hair: "#451A1A",
      hairAccent: "#FBB040",
      jacket: "#7F1D1D",
      jacketShadow: "#B91C1C",
      pants: "#292524",
      boot: "#111113",
      glove: "#D6D3D1",
      propMain: "#5E7075",
      propAccent: "#FBB040",
      outline: "#fff8eb",
      eye: "#1C1917",
      style: "boss",
    },
    { scale: 1.12 },
  );

  const princessNova = createGeometricPuppetSpec(
    "princess_nova",
    "Princess Nova",
    "Playable heroine and Campaign v2 rescue target.",
    {
      skin: "#FBD3B6",
      hair: "#7C2D12",
      hairAccent: "#FBB040",
      jacket: "#047857",
      jacketShadow: "#10B981",
      pants: "#065F46",
      boot: "#1C1917",
      glove: "#FBD3B6",
      propMain: "#5E7075",
      propAccent: "#34D399",
      outline: "#fff8eb",
      eye: "#414042",
      style: "princess",
    },
  );

  const cyberPigeon = createGeometricPuppetSpec(
    "cyber_pigeon",
    "Cyber Pigeon",
    "Proof that any wild AI-generated character slots right into POKKING in seconds.",
    {
      skin: "#94A3B8",
      hair: "#334155",
      hairAccent: "#FBB040",
      jacket: "#0F766E",
      jacketShadow: "#14B8A6",
      pants: "#F59E0B",
      boot: "#EA580C",
      glove: "#94A3B8",
      propMain: "#5E7075",
      propAccent: "#22D3EE",
      outline: "#fff8eb",
      eye: "#0F172A",
      style: "pigeon",
    },
  );

  const castEntries: Record<string, PuppetSpec> = {};
  for (const def of REALM_CAST_DEFINITIONS) {
    castEntries[def.id] = castBase
      ? createRasterCastPuppet(def, castBase)
      : createGeometricPuppetSpec(
          def.id,
          def.name,
          def.description,
          {
            skin: def.skin,
            hair: def.hair,
            hairAccent: "#FBB040",
            jacket: def.jacket,
            jacketShadow: def.jacketShadow,
            pants: def.pants,
            boot: "#111113",
            glove: def.skin,
            propMain: "#5E7075",
            propAccent: "#FBB040",
            outline: "#fff8eb",
            eye: "#18181b",
            style: def.role === "boss" ? "boss" : "raider",
          },
          { scale: def.scale },
        );
  }

  return {
    king_classic: kingClassic,
    ...castEntries,
    shadow_raider: shadowRaider,
    citadel_boss: citadelBoss,
    princess_nova: princessNova,
    cyber_pigeon: cyberPigeon,
  };
}

/**
 * Canonical frame labels for every anatomical part module.
 */
export const PART_FRAME_LABELS: Record<PartSlot, string[]> = {
  head: [
    "0:idle",
    "1:blink",
    "2:talk1",
    "3:talk2",
    "4:grin",
    "5:shock",
    "6:angry",
    "7:dizzy",
  ],
  torso: [
    "0:idle",
    "1:walk1",
    "2:walk2",
    "3:walk3",
    "4:walk4",
    "5:walk5",
    "6:walk6",
    "7:hurt",
  ],
  legs: [
    "0:idle",
    "1:walk1",
    "2:walk2",
    "3:walk3",
    "4:walk4",
    "5:walk5",
    "6:walk6",
    "7:jump",
  ],
  arm: [
    "0:idle",
    "1:windup",
    "2:POKE!",
    "3:recoil",
    "4:point",
    "5:wave",
    "6:hurt",
    "7:cheer",
  ],
  prop: ["0:prop"],
};

/**
 * Downloadable 8-cell guide SVG for artists & AI image generators.
 */
export function buildPartGuideSvg(slot: PartSlot): string {
  const dims: Record<PartSlot, { w: number; h: number }> = {
    head: { w: 80, h: 76 },
    torso: { w: 78, h: 56 },
    legs: { w: 76, h: 36 },
    arm: { w: 92, h: 52 },
    prop: { w: 62, h: 28 },
  };

  const info = dims[slot];
  const labels = PART_FRAME_LABELS[slot];
  const count = labels.length;
  const cells = labels
    .map((label, idx) => {
      const x = idx * info.w;
      return `
        <rect x="${x + 1}" y="1" width="${info.w - 2}" height="${info.h - 2}" fill="${idx % 2 === 0 ? "#faf4e8" : "#f4ecdd"}" stroke="#c8b89d" stroke-dasharray="3 3"/>
        <text x="${x + info.w / 2}" y="${info.h - 6}" text-anchor="middle" font-family="monospace" font-size="9" fill="#645c52">${label}</text>
      `;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${info.w * count}" height="${info.h}" viewBox="0 0 ${info.w * count} ${info.h}">${cells}</svg>`;
}

/**
 * Copy-paste prompt for ANY text AI chat (ChatGPT / Gemini / Claude)
 * to output an instant playable .pok.json character pack.
 */
export const AI_CHARACTER_PROMPT_JSON = `Create a playable POKKING character as a single valid JSON object (schemaVersion: 1).
Art style: bold flat-shaded Bauhaus geometric paper-cutout polygons with crisp negative-space separation (no gradients, no shadows), facing RIGHT.
Return ONLY valid JSON (no markdown commentary outside the JSON block).

Schema:
{
  "schemaVersion": 1,
  "id": "my_character",
  "name": "My Character Name",
  "description": "One-line character pitch",
  "scale": 1,
  "collider": { "width": 72, "height": 122 },
  "pokeReach": 56,
  "sockets": {
    "neck": { "x": 40, "y": 12 },
    "shoulder": { "x": 64, "y": 24 },
    "hip": { "x": 38, "y": 46 },
    "hand": { "x": 66, "y": 25 }
  },
  "parts": {
    "head":  { "src": "data:image/svg+xml;utf8,...", "frames": 8, "frameWidth": 80, "frameHeight": 76, "pivot": { "x": 34, "y": 59 } },
    "torso": { "src": "data:image/svg+xml;utf8,...", "frames": 8, "frameWidth": 78, "frameHeight": 56, "pivot": { "x": 39, "y": 28 } },
    "legs":  { "src": "data:image/svg+xml;utf8,...", "frames": 8, "frameWidth": 76, "frameHeight": 36, "pivot": { "x": 32, "y": 4 } },
    "arm":   { "src": "data:image/svg+xml;utf8,...", "frames": 8, "frameWidth": 92, "frameHeight": 52, "pivot": { "x": 10, "y": 28 } }
  }
}

Frame rules:
- Use frames: 1 (single frame) OR frames: 8 (horizontal strip width = frameWidth * 8).
- Z-order: legs -> prop -> arm (behind torso) -> torso -> head -> crown.
- legs (8 frames): 0=idle, 1..6=walk cycle, 7=jump (boot soles at y=35..36).
- arm (8 frames): 0=idle, 1=windup, 2=poke extend (pointing finger!), 3=recoil, 4=point, 5=wave, 6=hurt, 7=cheer (closed fist mounts handle-free weapons!).
- head (1 or 8 frames): 0=idle, 1=blink, 2=talk1, 3=talk2, 4=grin, 5=shock, 6=angry, 7=dizzy.
- URL-encode # as %23 inside data:image/svg+xml;utf8,... strings.

Character concept I want you to design: [DESCRIBE YOUR CHARACTER HERE]`;

/**
 * Copy-paste prompt for Image AI generators (Nano Banana / Midjourney / DALL-E)
 * to generate a clean 8-frame horizontal PNG strip for one part.
 */
export const AI_CHARACTER_PROMPT_IMAGE = `Use the attached POKKING Reference Sheet + Guide image as your exact spatial template.
Redraw the sprite strip in flat-shaded Bauhaus geometric paper-cutout style with clean negative-space gaps, facing RIGHT, on a PURE SOLID #FFFFFF WHITE background (or transparent PNG).
Keep EVERY frame centered in its exact same horizontal slot (equal spacing left to right, NO drop shadows, NO gradients, NO grid lines, NO text labels in the final output image):
- HEAD (8 frames): 0:idle, 1:blink, 2:talk half-open mouth, 3:talk wide mouth, 4:mischievous poke grin, 5:surprised, 6:angry, 7:dizzy.
- LEGS (8 frames): 0:idle, 1..6:walking stride cycle, 7:jump tuck.
- ARM (8 frames): 0:idle (closed fist), 1:poke windup, 2:pointing finger poking straight right, 3:recoil, 4:point, 5:wave, 6:hurt, 7:cheer.
- TORSO (8 frames): 0:idle, 1..6:walk sway, 7:hurt recoil.

Character concept to draw: [DESCRIBE YOUR CHARACTER HERE]`;

/**
 * Copy-paste prompt for ANY AI chat to write a playable/recordable POKSCRIPT cartoon.
 */
export const AI_STORY_SCRIPT_PROMPT = `Write a short 10-to-20 second POKKING 2D cartoon skit using POKSCRIPT v1.
Output ONLY the plain POKSCRIPT text block.

Syntax:
title: Scene Title
aspect: 9:16   (or 16:9)
realm: skyfall-meadow   (options: skyfall-meadow, copper-canyon, foggy-pinewoods, amber-ruins, iron-bridge, crimson-wastes, obsidian-gate, the-citadel)

cast:
  hero: king_classic @ x:240 face:right crown:on weapon:sacred_scepter
  boss: boss_basin @ x:840 face:left
  (optional cast flags: x:<px> face:left|right scale:<num> prop:on|off crown:on|off weapon:<weaponId>)

Timed beats (seconds + actor + command):
  0.0s hero enter sky               (enter: sky | left | right)
  0.8s hero say "Hello!" 1.8s       (speech bubble + automatic mouth animation + optional audio:<url>)
  2.7s hero walk right 1.2s         (walk: left | right + duration)
  4.0s hero poke                    (signature forward poke!)
  4.1s boss react surprised 1.0s    (react emotions: neutral | blink | talkHalf | talkWide | grin | surprised | angry | dizzy)
  4.2s boss jump
  4.5s boss say "HEY!" 1.5s
  5.2s boss turn right              (turn: left | right)
  5.5s hero equip on                (equip: on | off)
  6.0s boss defeat relic:relic_barrel (defeat + optional relic:<relicId> drop)
  7.0s hero collect                 (collect dropped relic)
  7.4s hero emote cheer 1.2s        (emote: none | point | wave | hurt | cheer)
  7.4s camera shake 0.4s            (camera: shake <dur> | zoom <factor>)
  8.0s hero wait 0.5s

Skit idea: [DESCRIBE YOUR COMEDY SKIT OR STORY HERE]`;
