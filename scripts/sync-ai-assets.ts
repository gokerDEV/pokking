/**
 * Single-Source-of-Truth AI Docs, JSON Schema, Visual Guides & Canonical Pack Generator.
 *
 * Pulls live coordinates, Z-order, schema, presets, and SVG compositors directly
 * from `@goker/game` and rasterizes crisp transparent PNGs via `rsvg-convert` so
 * ChatGPT, Gemini, Claude, and Image AI models can build zero-error `.pok.zip` packs.
 *
 * Run: `bun run sync:ai`
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  AI_STORY_SCRIPT_PROMPT,
  CHARACTER_V1_JSON_SCHEMA,
  PART_FRAME_LABELS,
  POKSCRIPT_ACTIONS,
  POKSCRIPT_EMOTES,
  POKSCRIPT_EMOTIONS,
  PUPPET_LAYER_ORDER,
  REALM_ORDER,
  REALM_RELICS,
  REALM_RELIC_ORDER,
  REALM_WEAPONS,
  type PartSlot,
  buildArtDirectionGuideSvg,
  buildAssemblyGuideSvg,
  buildDoDontGuideSvgs,
  buildZipBytes,
  createBuiltinPuppets,
  decodeSvgDataUrl,
  renderAnimationSheetSvg,
  renderPuppetToSvg,
} from "@goker/game";

const SPEC_VERSION = "1.0";
const SPEC_REVISION = "2026-12-31.3";
const BASE_URL = "https://pokking.com";
const PUBLIC_DIR = resolve(import.meta.dir, "../public");
const DOCS_DIR = join(PUBLIC_DIR, "docs");
const SCHEMAS_DIR = join(PUBLIC_DIR, "schemas");
const GUIDES_DIR = join(PUBLIC_DIR, "guides");
const PACK_DIR = join(PUBLIC_DIR, "packs/king_classic");
const PACK_SHEETS_DIR = join(PACK_DIR, "sheets");
const PACK_GUIDES_DIR = join(PACK_DIR, "guides");

for (const dir of [
  DOCS_DIR,
  SCHEMAS_DIR,
  GUIDES_DIR,
  PACK_DIR,
  PACK_SHEETS_DIR,
  PACK_GUIDES_DIR,
]) {
  mkdirSync(dir, { recursive: true });
}

function rasterizeSvgToPng(svgPath: string, pngPath: string, zoom = 2): void {
  const proc = Bun.spawnSync(
    ["rsvg-convert", "-z", String(zoom), "-f", "png", "-o", pngPath, svgPath],
    { stdout: "pipe", stderr: "pipe" },
  );
  if (proc.exitCode !== 0) {
    throw new Error(
      `rsvg-convert failed for ${svgPath}: ${new TextDecoder().decode(proc.stderr)}`,
    );
  }
}

function writeSvgAndPng(svgPath: string, pngPath: string, svg: string, zoom = 2): void {
  writeFileSync(svgPath, svg, "utf8");
  rasterizeSvgToPng(svgPath, pngPath, zoom);
}

function buildCompositePartGuideSvg(
  slot: PartSlot,
  rawPartSvg: string,
  frameW: number,
  frameH: number,
  frames: number,
): string {
  const totalW = frameW * frames;
  const labelBarH = 22;
  const totalH = frameH + labelBarH;
  const labels = PART_FRAME_LABELS[slot];

  const innerArt = rawPartSvg
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "");

  const cells = Array.from({ length: frames })
    .map((_, idx) => {
      const x = idx * frameW;
      const bg = idx % 2 === 0 ? "#faf4e8" : "#f4ecdd";
      const lbl = labels[idx] ?? String(idx);
      return `
        <rect x="${x}" y="0" width="${frameW}" height="${frameH}" fill="${bg}" stroke="#c8b89d" stroke-dasharray="3 3"/>
        <rect x="${x}" y="${frameH}" width="${frameW}" height="${labelBarH}" fill="#1c1917" stroke="#302b27"/>
        <text x="${x + frameW / 2}" y="${frameH + 14}" text-anchor="middle" font-family="monospace" font-size="10" font-weight="700" fill="#fff8eb">${lbl}</text>
      `;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
    ${cells}
    <g>${innerArt}</g>
  </svg>`;
}

// 1. Canonical King Classic Puppet (pure vector SVG strips — matches live app 100%)
const builtins = createBuiltinPuppets();
const king = builtins.king_classic;
const canonicalManifest = structuredClone(king);
const slots: PartSlot[] = ["head", "torso", "legs", "arm", "prop"];

const rawSvgs: Partial<Record<PartSlot, string>> = {};
const zipEntries: Array<{ name: string; bytes: Uint8Array }> = [];
const enc = new TextEncoder();

for (const slot of slots) {
  const part = king.parts[slot];
  if (!part) continue;
  const rawSvg = decodeSvgDataUrl(part.src);
  if (!rawSvg) {
    throw new Error(`Expected inline SVG for canonical king_classic.${slot}`);
  }
  rawSvgs[slot] = rawSvg;

  const sheetSvgPath = join(PACK_SHEETS_DIR, `${slot}.svg`);
  const sheetPngPath = join(PACK_SHEETS_DIR, `${slot}.png`);
  writeSvgAndPng(sheetSvgPath, sheetPngPath, rawSvg, 2);

  const guideSvg = buildCompositePartGuideSvg(
    slot,
    rawSvg,
    part.frameWidth,
    part.frameHeight,
    part.frames,
  );
  const guideSvgPath = join(PACK_GUIDES_DIR, `${slot}-guide.svg`);
  const guidePngPath = join(PACK_GUIDES_DIR, `${slot}-guide.png`);
  writeSvgAndPng(guideSvgPath, guidePngPath, guideSvg, 2);

  if (canonicalManifest.parts[slot]) {
    canonicalManifest.parts[slot]!.src = `sheets/${slot}.svg`;
  }

  zipEntries.push(
    { name: `sheets/${slot}.svg`, bytes: enc.encode(rawSvg) },
    { name: `sheets/${slot}.png`, bytes: new Uint8Array(readFileSync(sheetPngPath)) },
    { name: `guides/${slot}-guide.svg`, bytes: enc.encode(guideSvg) },
    { name: `guides/${slot}-guide.png`, bytes: new Uint8Array(readFileSync(guidePngPath)) },
  );
}

// 2. Assembled Preview + Animation Contact Sheet
const previewSvg = renderPuppetToSvg(king, {
  width: 320,
  height: 300,
  scale: 1.5,
  propVisible: true,
  crownVisible: true,
  background: "#faf4e8",
  label: "king_classic (assembled + crown + sword)",
});
writeSvgAndPng(
  join(PACK_DIR, "preview.svg"),
  join(PACK_DIR, "preview.png"),
  previewSvg,
  2,
);

const animSheetSvg = renderAnimationSheetSvg(king);
writeSvgAndPng(
  join(PACK_DIR, "animation-sheet.svg"),
  join(PACK_DIR, "animation-sheet.png"),
  animSheetSvg,
  2,
);

// 3. Visual Guides (assembly, art-direction, do, dont)
writeSvgAndPng(
  join(GUIDES_DIR, "assembly.svg"),
  join(GUIDES_DIR, "assembly.png"),
  buildAssemblyGuideSvg(king),
  2,
);
writeSvgAndPng(
  join(GUIDES_DIR, "art-direction.svg"),
  join(GUIDES_DIR, "art-direction.png"),
  buildArtDirectionGuideSvg(king),
  2,
);
const { doSvg, dontSvg } = buildDoDontGuideSvgs(king);
writeSvgAndPng(join(GUIDES_DIR, "do.svg"), join(GUIDES_DIR, "do.png"), doSvg, 2);
writeSvgAndPng(join(GUIDES_DIR, "dont.svg"), join(GUIDES_DIR, "dont.png"), dontSvg, 2);

// 4. Write canonical character.json & JSON Schema
const canonicalJsonStr = JSON.stringify(canonicalManifest, null, 2);
writeFileSync(join(PACK_DIR, "character.json"), `${canonicalJsonStr}\n`, "utf8");

const schemaJsonStr = JSON.stringify(CHARACTER_V1_JSON_SCHEMA, null, 2);
writeFileSync(
  join(SCHEMAS_DIR, "character.v1.schema.json"),
  `${schemaJsonStr}\n`,
  "utf8",
);

// Real working SVG examples extracted directly from canonical king_classic
const examplePropSvg = rawSvgs.prop ?? "";
const exampleLegsSvg = rawSvgs.legs ?? "";

const rosterSummaryLines = Object.values(builtins)
  .map((p) => `- \`${p.id}\` (${p.name}, scale \`${p.scale ?? 1}\`): ${p.description ?? ""}`)
  .join("\n");

// 5. Modular Markdown Documentation (under public/docs/)
const docAnatomy = `# POKKING Character Anatomy & Assembly Specification (v${SPEC_VERSION})

Specification version: ${SPEC_VERSION} | Revision: ${SPEC_REVISION}

Visual Reference:
- Assembly Blueprint PNG: ${BASE_URL}/guides/assembly.png
- Assembled Character Preview PNG: ${BASE_URL}/packs/king_classic/preview.png
- Animation Contact Sheet PNG: ${BASE_URL}/packs/king_classic/animation-sheet.png

## 1. Coordinate Systems & Ground Line
- **Per-Frame Coordinates:** Every \`parts.<slot>.pivot\` and root-level \`sockets.<name>\` uses **top-left \`(0, 0)\`** inside a **single frame cell** (NOT the full 8-frame strip width). \`+X\` goes right, \`+Y\` goes down.
- **Puppet World Origin & Exact Ground Line:** The assembled puppet's world origin is **feet-center \`(0, 0)\`** on the ground line.
  - Engine formula: \`legsBottomFromHip = (parts.legs.frameHeight - parts.legs.pivot.y) * (parts.legs.scale ?? 1)\`.
  - With canonical \`legs\` (\`frameHeight = 36\`, \`pivot.y = 4\`), \`y = 36\` (bottom edge of the \`76x36\` frame, \`32px\` below hip) sits **exactly on world ground \`y = 0\`**.
  - Draw standing boot soles along \`y = 32..35\` (so the outer ~\`2.5px\` cream sticker border reaches \`y = 36\` cleanly without clipping or floating).
- **Torso Pivot vs Upper-Body Hip Rotation:**
  - \`parts.torso.pivot = { x: 39, y: 28 }\` is the local image draw anchor of the torso sprite itself.
  - The entire upper-body group (\`prop\`, \`arm\`, \`head\`, \`torso\`, \`crown\`) is translated to \`sockets.hip = { x: 38, y: 46 }\` and rotates gently around that hip pivot (\`torsoTiltRad\`) during walk, poke, crouch, and hurt.
- **Left-Facing Flip Transform:** Every sprite sheet MUST face **RIGHT (\`+X\`)**. When moving left, the engine mirrors the entire rig horizontally around feet-center using \`ctx.scale(-1, 1)\`.

## 2. Canonical Z-Order (Back to Front)
Exact render order in \`@goker/game\` (\`PUPPET_LAYER_ORDER\`):

| Layer | Part | Attachment & Reason |
| --- | --- | --- |
| 1 (Back) | \`legs\` | Grounded at world \`y = 0\`; smooth 8-frame walk cycle; stays planted on crouch (NO ground shadow). |
| 2 | \`prop\` | Handle-free weapon mounted right at fist knuckles (\`sockets.hand\` + per-frame arm angle) — BEHIND arm & torso! |
| 3 | \`arm\` | **DRAWN BEHIND TORSO!** Represents the far/left poking arm mounted at \`sockets.shoulder\`, so the foreground pocketed right arm on \`torso\` never creates a double-right-arm overlap. |
| 4 | \`head\` | **DRAWN BEHIND TORSO!** Mounted to \`sockets.neck\` so the foreground jacket V-collar sits cleanly in front of the chin with zero gap. |
| 5 | \`torso\` | Core body root sitting IN FRONT OF legs, arm, and head; slides cleanly DOWN (\`+20px\`) overlapping IN FRONT OF \`legs\` during crouch! |
| 6 (Front) | \`crown\` | **Engine-managed campaign equipment layer** (NOT a user-defined character pack part). Do NOT generate \`sheets/crown.svg\` or \`parts.crown\`; the engine draws the tilted Royal Crown automatically when equipped. |

## 3. Exact Numeric Manifest Properties, Pivots & Sockets

Note the distinction between **JSON property path** (all \`sockets.*\` live at manifest root!) and **coordinate space** (which part's single-frame pixel space the coordinate is measured in):

| Part / Socket | JSON Property Path | Coordinate Space | Canonical Value |
| --- | --- | --- | --- |
| Head pivot | \`parts.head.pivot\` | \`head\` frame (\`80x76\`) | \`{ "x": 34, "y": 59 }\` |
| Torso pivot | \`parts.torso.pivot\` | \`torso\` frame (\`78x56\`) | \`{ "x": 39, "y": 28 }\` |
| Legs pivot | \`parts.legs.pivot\` | \`legs\` frame (\`76x36\`) | \`{ "x": 32, "y": 4 }\` |
| Arm pivot | \`parts.arm.pivot\` | \`arm\` frame (\`92x52\`) | \`{ "x": 12, "y": 28 }\` |
| Prop pivot | \`parts.prop.pivot\` | \`prop\` frame (\`64x28\`) | \`{ "x": 2, "y": 14 }\` |
| Neck socket | \`sockets.neck\` | \`torso\` frame (\`78x56\`) | \`{ "x": 40, "y": 13.5 }\` |
| Shoulder socket | \`sockets.shoulder\` | \`torso\` frame (\`78x56\`) | \`{ "x": 64, "y": 28 }\` |
| Hip socket | \`sockets.hip\` | \`torso\` frame (\`78x56\`) | \`{ "x": 38, "y": 46 }\` |
| Hand socket | \`sockets.hand\` | \`arm\` frame (\`92x52\`) | \`{ "x": 60, "y": 27 }\` |

## 4. Handle-Free Hand Socket Semantics (\`sockets.hand\`)
- \`sockets.hand = { x: 60, y: 27 }\` sits right in front of the closed fist knuckles in \`arm\` frame space.
- Because weapons mount at the **front of the closed fist** (\`prop.pivot = { x: 2, y: 14 }\`), **no weapon ever needs a palm handle** — the guard/base starts flush at the knuckles and automatically tracks per-frame fist position and rotation across \`idle\`, \`windup\`, \`poke\`, \`wave\`, and \`cheer\`!

## 5. Physics Collider & Crouch Transform
- Standing collider: \`{ "width": 72, "height": 122 }\` (measured upward from feet-center \`y = 0\`).
- Pixel proportions (interlocking seamlessly at neck & hip joints to total \`122px\` tall):
  - Head: ~\`60px\` visible height (\`80x76\` cell)
  - Torso: ~\`46px\` visible height (\`78x56\` cell)
  - Legs + boots: \`32px\` hip-to-ground (\`76x36\` cell, boot soles at \`y = 35..36\`)
- During **Crouch (\`S\` / \`ArrowDown\`)**: \`legs\` stay planted cleanly while the upper body (\`prop + arm + head + torso + crown\`) slides straight down by \`+20px\` overlapping IN FRONT of \`legs\`, lowering collider height to \`50%\` so BOTH high projectiles AND horizontal enemy/boss pokes sail safely overhead!
`;

const docSpriteSheets = `# POKKING Sprite Sheet Specification (v${SPEC_VERSION})

Specification version: ${SPEC_VERSION} | Revision: ${SPEC_REVISION}

Canonical SVG & PNG Reference Sheets:
- Head: ${BASE_URL}/packs/king_classic/sheets/head.svg | ${BASE_URL}/packs/king_classic/sheets/head.png | Guide: ${BASE_URL}/packs/king_classic/guides/head-guide.png
- Torso: ${BASE_URL}/packs/king_classic/sheets/torso.svg | ${BASE_URL}/packs/king_classic/sheets/torso.png | Guide: ${BASE_URL}/packs/king_classic/guides/torso-guide.png
- Legs: ${BASE_URL}/packs/king_classic/sheets/legs.svg | ${BASE_URL}/packs/king_classic/sheets/legs.png | Guide: ${BASE_URL}/packs/king_classic/guides/legs-guide.png
- Arm: ${BASE_URL}/packs/king_classic/sheets/arm.svg | ${BASE_URL}/packs/king_classic/sheets/arm.png | Guide: ${BASE_URL}/packs/king_classic/guides/arm-guide.png
- Prop: ${BASE_URL}/packs/king_classic/sheets/prop.svg | ${BASE_URL}/packs/king_classic/sheets/prop.png | Guide: ${BASE_URL}/packs/king_classic/guides/prop-guide.png

## 1. Logical Frame Size vs Physical Image Resolution (SVG & PNG)
- In \`character.json\`, \`frameWidth\` and \`frameHeight\` are **logical design units** (e.g., \`head: 80 x 76\`).
- At runtime, the engine slices ANY loaded SVG or PNG automatically using:
  \`srcW = naturalWidth / frames\`, \`srcH = naturalHeight\`, then draws each cell scaled cleanly into \`frameWidth x frameHeight\`.
- **Aspect Ratio Invariant (Required):**
  \`(naturalWidth / frames) / naturalHeight === frameWidth / frameHeight\`
  - At **1x** (standard SVG \`viewBox\`): \`head\` = \`640 x 76\`, \`torso\` = \`624 x 56\`, \`legs\` = \`608 x 36\`, \`arm\` = \`736 x 52\`, \`prop\` = \`64 x 28\`.
  - At **2x** (optional Retina PNG): \`head\` = \`1280 x 152\`, \`torso\` = \`1248 x 112\`, \`legs\` = \`1216 x 72\`, \`arm\` = \`1472 x 104\`, \`prop\` = \`128 x 56\`.
  - In BOTH cases, \`character.json\` keeps the **1x logical** \`frameWidth\` / \`frameHeight\` and \`pivot\` values!
- **Transparent Background Required:** No solid boxes, no grid lines, no cell labels, and no drop shadows inside final \`sheets/*\` assets.
- **No Cell Bleed:** Artwork in cell \`i\` MUST stay strictly inside \`x = [i * frameWidth, (i + 1) * frameWidth]\`.

## 2. Canonical Frame Maps

| Part | Allowed \`frames\` | Logical Cell | 1x Full Sheet | Frame 0..7 Sequence |
| --- | --- | --- | --- | --- |
| \`head\` | \`1\` or \`8\` | \`80 x 76\` | \`640 x 76\` | \`0:idle, 1:blink, 2:talk1, 3:talk2, 4:grin, 5:shock, 6:angry, 7:dizzy\` |
| \`torso\` | \`1\` or \`8\` | \`78 x 56\` | \`624 x 56\` | \`0:idle, 1:walk1, 2:walk2, 3:walk3, 4:walk4, 5:walk5, 6:walk6, 7:hurt\` |
| \`legs\` | \`1\` or \`8\` | \`76 x 36\` | \`608 x 36\` | \`0:idle, 1:walk1, 2:walk2, 3:walk3, 4:walk4, 5:walk5, 6:walk6, 7:jump\` |
| \`arm\` | \`1\` or \`8\` | \`92 x 52\` | \`736 x 52\` | \`0:idle, 1:windup, 2:POKE!, 3:recoil, 4:point, 5:wave, 6:hurt, 7:cheer\` |
| \`prop\` | \`1\` (const) | \`64 x 28\` | \`64 x 28\` | \`0:prop\` |

## 3. Real Working SVG Examples (Canonical \`king_classic\`)
**SVG (\`sheets/*.svg\`) is the primary recommended format for AI generation.** Every multi-frame SVG uses a single root \`<svg xmlns="http://www.w3.org/2000/svg" width="W" height="H" viewBox="0 0 W H">\` with 8 equal-width groups \`<g transform="translate(i * frameWidth, 0)">...</g>\`.

### Example A: Single-Frame \`sheets/prop.svg\` (\`64 x 28\`)
\`\`\`xml
${examplePropSvg}
\`\`\`

### Example B: 8-Frame Horizontal Strip \`sheets/legs.svg\` (\`608 x 36\`, boots grounded at \`y = 32\`)
\`\`\`xml
${exampleLegsSvg}
\`\`\`
`;

const docArtDirection = `# POKKING Art Direction Specification (v${SPEC_VERSION})

Visual Reference Cards:
- Art Direction Sheet: ${BASE_URL}/guides/art-direction.png
- DO Reference: ${BASE_URL}/guides/do.png
- DON'T Reference: ${BASE_URL}/guides/dont.png

## Strict Visual Rules
1. **Geometric Form:** Bold angular Bauhaus paper-cutout polygons (\`<polygon>\`, \`<rect>\`, crisp \`<path>\`). Prefer sharp straight edges and faceted silhouettes over organic brushwork.
2. **Sticker Outline (Behind-Fill Technique):** Render the warm-cream outer sticker outline **strictly behind** the flat polygon fills (duplicate silhouette \`<g>\` underneath with \`fill="#fff8eb" stroke="#fff8eb" stroke-width="5" stroke-linejoin="round"\`, or CSS \`paint-order: stroke fill\`). Because the fills cover the inner half of the \`5px\` stroke, the visible outer cream border is consistently **~\`2.5px\`** around the silhouette without eating into interior details.
3. **Shading Technique:** Flat 2-tone cel shading using polygonal color blocks (e.g., \`jacket\` + \`jacketShadow\`).
4. **Forbidden Effects:**
   - **Gradients:** Forbidden.
   - **Soft drop shadows / Gaussian blur:** Forbidden.
   - **Cold pure \`#ffffff\`:** Avoid; use warm cream \`#fff8eb\` for outlines and highlights.
5. **Perspective & Camera Angle:** Pure flat 2D orthographic side-profile, facing **RIGHT (\`+X\`)**. Never draw 3/4 view or front-facing poses.
6. **Pixel Proportions (122px total standing height):**
   - Standing collider: \`72px\` wide x \`122px\` tall.
   - Expressive angular head (~\`60px\` visible), compact boxy torso (~\`46px\` visible), stubby boots (\`32px\` hip-to-ground, \`pivot.y = 4\`, soles resting near \`y = 32..35\` in the \`76x36\` legs frame), and an extended reaching poke arm.
7. **Palette Discipline:** Pick 5-7 high-contrast flat hex colors per character and keep those exact hex values identical across every frame.
8. **Silhouette Identity:** Keep hair, hat, glasses, or signature silhouette geometry locked across all 8 frames so animations read as one cohesive puppet.
`;

const docAnimation = `# POKKING Animation Continuity & Combat Rules (v${SPEC_VERSION})

Reference Contact Sheet: ${BASE_URL}/packs/king_classic/animation-sheet.png

## 1. Frame Continuity Rules
- **Frames are NOT independent character illustrations.** Every cell in a strip is a controlled pose delta of the exact same puppet.
- **Head (frames 0-7):** Keep head contour, hair, and neck bottom locked around \`parts.head.pivot = { x: 34, y: 59 }\`. Change ONLY eyes, eyebrows, and mouth (plus subtle \`-10 deg\` tilt on \`7:dizzy\`).
- **Torso & Legs Walk Sync (frames 0-7):** \`legs\` cycles smoothly through six stride frames (\`1..6\`) while \`torso\` frames \`1..6\` advance on the **same \`walkPhase\` counter**. Keep torso sway subtle (\`+-1.8px\`) while legs complete a clean alternating heel-toe stride loop with grounded soles touching \`y = 32..35\` inside the \`76x36\` cell.
- **Jump & Crouch:**
  - **Jump:** \`legs\` frame \`7:jump\` points both boot toes cleanly downward (engine also tilts \`legs\` \`+0.18 rad\` clockwise and tucks \`legs\` \`-3.5px\` behind torso so there is zero hip gap in mid-air).
  - **Crouch (\`S\` / \`ArrowDown\`):** \`legs\` stay planted cleanly with **no vertical squash** while the upper body (\`prop + arm + head + torso + crown\`) slides straight down by \`+20px\` overlapping IN FRONT OF \`legs\`.

## 2. Single-Frame (\`frames: 1\`) Fallback Behavior
When a part declares \`frames: 1\`:
- Engine always renders frame \`0\` and adds procedural motion automatically:
  - Breathing bob (\`idle\`), bounce + sway (\`walk\`), and recoil tilt (\`hurt\`).
  - On a 1-frame \`head\`, talking automatically draws an animated cartoon mouth overlay near the front jaw (\`syntheticMouthOpen\`).
- For full quality, provide 8 frames for \`head\`, \`legs\`, and \`arm\` (and 1 or 8 frames for \`torso\`). \`prop\` is always 1 frame (\`const: 1\`).

## 3. POKE Attack Timing & Reach
- Total poke duration: \`12 ticks\` at \`30 FPS\` (\`0.40s\`).
  - \`progress 0.00..0.34\`: Frame \`1:windup\` (\`armThrustX = -2px\` on 8-frame arms; \`-6px\` on 1-frame arms).
  - \`progress 0.34..0.72\`: Frame \`2:POKE!\` (\`armThrustX = +3px\` on 8-frame arms so sleeves never detach from shoulder; \`+16px\` on 1-frame arms; **active hitbox window**).
  - \`progress 0.72..1.00\`: Frame \`3:recoil\` (\`armThrustX = 0px\` on 8-frame arms; \`+4px\` on 1-frame arms).
- Maximum finger extension on \`arm\` frame \`2\` should reach \`x = 84..90\` inside the \`92x52\` cell without clipping past \`x = 92\`.
- Base active poke hitbox extends \`pokeReach\` (\`56px\`) forward from the front collider edge, plus any picked-up realm weapon's \`bonusReach\` (\`+8px\` to \`+24px\`).

## 4. Shared THROW & CELEBRATE Poses

- Both bosses and ranged enemies use an explicit throw attack mode, distinct from melee poke.
- Throw ticks 12..8: raised arm frame 5 (windup). A held projectile follows the hand anchor.
- Tick 7: frame 4 (release); spawn one projectile from the world-space hand socket. No melee hitbox is active.
- Ticks 6..4: release; ticks 3..1: frame 3 (recovery), then frame 0 (idle).
- Frame 7: raised celebration pose, held for the emote duration; no projectile is spawned.
- Legs frame 0 is idle; frames 1–6 are looping stride poses; frame 7 is reserved for jump.
- The original 24 realm cast PNGs are the art sources. \`bun run build:cast\` rebuilds their animation strips and measured socket metadata.
`;

const docCanonicalManifest = `# POKKING Canonical Character Manifest (\`king_classic\`)

Specification version: ${SPEC_VERSION} | Revision: ${SPEC_REVISION}
Machine-readable JSON Schema: ${BASE_URL}/schemas/character.v1.schema.json
Direct Manifest JSON: ${BASE_URL}/packs/king_classic/character.json
Downloadable Pack (.pok.zip): ${BASE_URL}/packs/king_classic/king_classic.pok.zip

## \`.pok.zip\` vs \`.pok.json\` Format Difference

| Format | Best For | How Assets Are Stored |
| --- | --- | --- |
| **\`.pok.zip\`** (Primary Deliverable) | AI chats with file export, sharing, Character Lab drag-and-drop | Standard ZIP with **Required:** \`character.json\` at the ZIP root + \`sheets/{head,torso,legs,arm}.{svg\|png}\` (and \`sheets/prop.{svg\|png}\` if \`parts.prop\` is declared). **Optional:** \`preview.svg\` / \`preview.png\`, \`animation-sheet.png\`, \`guides/*\`, \`AI-INSTRUCTIONS.md\`. (Importer also tolerates a single top-level wrapper folder.) |
| **\`.pok.json\`** (Fallback Deliverable) | Chat runtimes without ZIP file creation | Single JSON file where every \`parts.<slot>.src\` is an inline \`data:image/svg+xml;utf8,...\` (with \`#\` encoded as \`%23\`) or \`data:image/png;base64,...\` URI. |

## Two-Stage Validation Model
1. **Stage 1 (Syntax & Schema):** Validate \`character.json\` against \`${BASE_URL}/schemas/character.v1.schema.json\` (required fields, types, enums, scale limits, \`prop.frames === 1\`).
2. **Stage 2 (Geometric & Asset Integrity):** Run \`validate_character\` / \`importCharacterPackZip\` from \`@goker/game\` to verify every \`pivot\` is inside \`[0..frameWidth, 0..frameHeight]\`, every \`sockets.*\` coordinate is inside its host frame bounds, every relative \`sheets/*\` asset exists inside the ZIP, and the assembled \`render_character\` preview aligns visually.

## Canonical \`character.json\` (\`king_classic\`)

\`\`\`json
${canonicalJsonStr}
\`\`\`
`;

const docCharacterGeneration = `# POKKING AI Character Generation Workflow (v${SPEC_VERSION})

Specification version: ${SPEC_VERSION} | Revision: ${SPEC_REVISION}

Follow this exact procedure whenever a user asks you to create a new POKKING character.

## Deliverable Rules (Primary + Fallback)
- **Primary Deliverable:** A ready-to-import **\`<id>.pok.zip\`** archive with \`character.json\` at the ZIP root and \`sheets/{head,torso,legs,arm}.svg\` (or \`.png\`).
- **Fallback Deliverable (when your chat runtime cannot output downloadable ZIP files):** Output a single self-contained **\`<id>.pok.json\`** JSON block where every \`parts.<slot>.src\` uses inline \`data:image/svg+xml;utf8,...\` (with \`#\` encoded as \`%23\`) so the user can paste it directly into Character Lab.
- **Do NOT return only a single whole-body illustration or an image-generation prompt.**
- If reference assets or schemas cannot be accessed, rely on the inline Quick Technical Summary in \`llms.txt\` or ask the user to upload ${BASE_URL}/packs/king_classic/king_classic.pok.zip instead of inventing coordinates.

## 10-Step Deterministic Workflow
1. **Read the canonical specification** (${BASE_URL}/llms-full.txt or the inline summary in ${BASE_URL}/llms.txt).
2. **Inspect the visual guides** (${BASE_URL}/guides/assembly.png, ${BASE_URL}/guides/do.png, ${BASE_URL}/guides/dont.png) if image browsing is available.
3. **Design an original character** matching Bauhaus flat geometric paper-cutout style with a behind-fill \`#fff8eb\` sticker outline (\`stroke-width="5"\`, \`stroke-linejoin="round"\` -> ~\`2.5px\` visible outer border), zero gradients, facing RIGHT.
4. **Generate all required modular sprite sheets** (\`head\`, \`torso\`, \`legs\`, \`arm\`, optional \`prop\` — do NOT generate \`crown\`, which is an engine-managed equipment layer):
   - **Preferred (SVG Path):** Generate deterministic SVGs with \`xmlns="http://www.w3.org/2000/svg"\` and exact \`viewBox="0 0 W H"\` (\`640x76\`, \`624x56\`, \`608x36\`, \`736x52\`, \`64x28\`), transparent background, 8 equal horizontal cells using \`<g transform="translate(i * frameWidth, 0)">\`.
   - **Alternative (PNG Path):** Render transparent alpha PNGs whose aspect ratio matches \`(frameWidth * frames) : frameHeight\` (1x or 2x Retina) with zero gridlines, text, or drop shadows.
5. **Preserve anchors, ground line, and Z-order:** Lock root-level \`sockets.neck (40,13.5)\`, \`sockets.shoulder (64,28)\`, \`sockets.hip (38,46)\`, \`sockets.hand (60,27)\`; keep boot soles along \`y = 32..35\` in \`legs\`; design \`arm\` and \`head\` to sit BEHIND \`torso\`.
6. **Create a schema-compliant \`character.json\`** matching ${BASE_URL}/schemas/character.v1.schema.json.
7. **Render an assembled preview** (\`preview.svg\` / \`preview.png\`) using Z-order \`legs -> prop -> arm -> head -> torso\` and verify joints align cleanly.
8. **Run Stage 1 + Stage 2 validation** (schema check, pivots & sockets within frame bounds, every asset path present, no cell bleed).
9. **Package the character as \`<id>.pok.zip\`** with **required** \`character.json\` at the ZIP root + \`sheets/*\` (plus **optional** \`preview.svg\` / \`preview.png\`).
10. **Return the downloadable \`.pok.zip\` archive** (or fallback self-contained \`.pok.json\`) to the user.
`;

const docPokscript = `# POKKING POKSCRIPT v1 Story & MP4/WebM Syntax

Specification version: ${SPEC_VERSION} | Revision: ${SPEC_REVISION}

## Stage Dimensions, Coordinates & Walk Speed
| Aspect Preset | Canvas Size | Ground Line (\`groundY\`) | Safe Cast \`x\` Range | Walk Speed |
| --- | --- | --- | --- | --- |
| \`16:9\` (Landscape) | \`1280 x 720\` | \`620\` | \`120 .. 1160\` | \`186 px/sec\` (\`6.2 px/tick @ 30fps\`) |
| \`9:16\` (Vertical Shorts/Reels) | \`720 x 1280\` | \`960\` | \`100 .. 620\` | \`186 px/sec\` (auto-scaled to viewport) |

## Built-in Roster Character IDs
${rosterSummaryLines}

## Valid \`react\` Emotions (Head Expressions)
${POKSCRIPT_EMOTIONS.map((e) => `\`${e}\``).join(", ")}

## Valid \`emote\` Actions (Arm/Body Emotes)
${POKSCRIPT_EMOTES.map((e) => `\`${e}\``).join(", ")}

## Valid Timed Beat Actions
${POKSCRIPT_ACTIONS.map((a) => `\`${a}\``).join(", ")}

## Valid Weapon IDs (\`cast\` \`weapon:<id>\`)
${Object.values(REALM_WEAPONS)
  .map((w) => `- \`${w.id}\` — ${w.name} (+${w.bonusDamage} DMG, +${w.bonusReach}px reach)`)
  .join("\n")}

## Valid Boss Relic IDs (\`defeat relic:<id>\`)
${REALM_RELIC_ORDER.map((rid) => `- \`${rid}\` — ${REALM_RELICS[rid].name} (${REALM_RELICS[rid].realmId})`).join("\n")}

## Syntax Reference
${AI_STORY_SCRIPT_PROMPT}

## Voice Audio Sync Extension
Attach any reachable \`.mp3\`, \`.wav\`, or \`.ogg\` file to a \`say\` line so the speech bubble and mouth animation stay synced to the real audio duration (and record into MP4/WebM):

\`\`\`text
0.8s hero say "They poked everything!" audio:https://example.com/line1.mp3
\`\`\`

## Available Realms & Signature Dropped Tools
${REALM_ORDER.map((r) => {
  const key =
    Object.keys(REALM_WEAPONS).find((k) => REALM_WEAPONS[k].realmId === r) ??
    "oak_stick";
  const w = REALM_WEAPONS[key];
  return `- \`${r}\` (Realm tool drop: ${w.name}, +${w.bonusDamage} DMG, +${w.bonusReach}px reach)`;
}).join("\n")}
`;

writeFileSync(join(DOCS_DIR, "character-anatomy.md"), docAnatomy, "utf8");
writeFileSync(join(DOCS_DIR, "sprite-sheets.md"), docSpriteSheets, "utf8");
writeFileSync(join(DOCS_DIR, "art-direction.md"), docArtDirection, "utf8");
writeFileSync(join(DOCS_DIR, "animation.md"), docAnimation, "utf8");
writeFileSync(join(DOCS_DIR, "canonical-manifest.md"), docCanonicalManifest, "utf8");
writeFileSync(join(DOCS_DIR, "character-generation.md"), docCharacterGeneration, "utf8");
writeFileSync(join(DOCS_DIR, "pokscript.md"), docPokscript, "utf8");

// 6. Write public/llms.txt — Entry Point + Self-Sufficient Inline Technical Summary!
const llmsTxt = `# POKKING | AI Character & Story Creation Entry Point (llms.txt)

Specification version: ${SPEC_VERSION} | Revision: ${SPEC_REVISION}

POKKING (${BASE_URL}) is a 2D playable cartoon, modular character lab, and browser WebM story studio powered by \`@goker/game\`.
Give this URL and any character concept to ChatGPT, Gemini, or Claude to generate a ready-to-import \`.pok.zip\` character pack (or fallback inline-SVG \`.pok.json\`) or a \`POKSCRIPT v1\` cartoon skit.

> **Complete single-file specification (includes full JSON Schema + real SVG code examples):**
> ${BASE_URL}/llms-full.txt

---

## Self-Sufficient Quick Technical Summary (Works Even Without Following Sub-Links)

- **Z-Order (Back to Front):** \`${PUPPET_LAYER_ORDER.join(" -> ")}\` (**\`arm\` and \`head\` render BEHIND \`torso\`** so the foreground jacket V-collar sits cleanly in front of the chin and the pocketed arm never overlaps into two right arms; NO ground shadow). **Note:** \`crown\` is an engine-managed campaign equipment layer, NOT a user-defined character pack part (do NOT generate \`sheets/crown.svg\` or \`parts.crown\`).
- **Orientation & Mirroring:** Draw ALL frames facing **RIGHT (\`+X\`)** on a **transparent background**; engine mirrors left with \`ctx.scale(-1, 1)\` around feet-center \`(0, 0)\`.
- **Exact Ground Line:** In \`legs\` (\`76x36\`, \`pivot.y = 4\`), bottom edge \`y = 36\` (\`32px\` below hip) sits directly on world ground \`y = 0\`. Draw standing boot soles along \`y = 32..35\`.
- **Root-Level \`sockets\` (local frame pixels, top-left \`0,0\`):**
  - \`sockets.neck = { x: 40, y: 13.5 }\` (in \`torso\` frame)
  - \`sockets.shoulder = { x: 64, y: 28 }\` (in \`torso\` frame)
  - \`sockets.hip = { x: 38, y: 46 }\` (in \`torso\` frame; upper body rotates around hip & slides \`+20px\` down over stationary legs on crouch!)
  - \`sockets.hand = { x: 60, y: 27 }\` (in \`arm\` frame; handle-free weapons mount right at knuckles and track arm angle!)
- **Part Dimensions, Allowed \`frames\`, and Pivots (1x logical px; 2x Retina PNGs scale automatically if aspect ratio matches):**
  - \`head\`: \`80x76\`, \`frames: 1|8\` (\`640x76\`), \`pivot: { x: 34, y: 59 }\` | \`0:idle, 1:blink, 2:talk1, 3:talk2, 4:grin, 5:shock, 6:angry, 7:dizzy\`
  - \`torso\`: \`78x56\`, \`frames: 1|8\` (\`624x56\`), \`pivot: { x: 39, y: 28 }\` | \`0:idle, 1:walk1, 2:walk2, 3:walk3, 4:walk4, 5:walk5, 6:walk6, 7:hurt\`
  - \`legs\`: \`76x36\`, \`frames: 1|8\` (\`608x36\`), \`pivot: { x: 32, y: 4 }\` | \`0:idle, 1:walk1, 2:walk2, 3:walk3, 4:walk4, 5:walk5, 6:walk6, 7:jump\`
  - \`arm\`: \`92x52\`, \`frames: 1|8\` (\`736x52\`), \`pivot: { x: 12, y: 28 }\` | \`0:idle, 1:windup, 2:POKE!, 3:recoil, 4:point, 5:wave, 6:hurt, 7:cheer\`
  - \`prop\` (optional): \`64x28\`, \`frames: 1\` (const), \`pivot: { x: 2, y: 14 }\` | \`0:prop\` (handle-free knuckle mount!)
- **SVG Art Rules (Primary Format):** \`<svg xmlns="http://www.w3.org/2000/svg" width="W" height="H" viewBox="0 0 W H">\`, flat Bauhaus polygons with a warm-cream sticker border drawn **strictly behind** fills (\`stroke="#fff8eb" stroke-width="5" stroke-linejoin="round"\` -> ~\`2.5px\` visible outer border), NO gradients, NO shadows, NO cell bleed across \`i * frameWidth\`.

### Minimal Valid \`character.json\` (place at ZIP root alongside \`sheets/\`)
\`\`\`json
{
  "schemaVersion": 1,
  "id": "my_character",
  "name": "My Character",
  "scale": 1,
  "collider": { "width": 72, "height": 122 },
  "pokeReach": 56,
  "sockets": { "neck": { "x": 40, "y": 13.5 }, "shoulder": { "x": 64, "y": 28 }, "hip": { "x": 38, "y": 46 }, "hand": { "x": 60, "y": 27 } },
  "parts": {
    "head":  { "src": "sheets/head.svg",  "frames": 8, "frameWidth": 80, "frameHeight": 76, "pivot": { "x": 34, "y": 59 } },
    "torso": { "src": "sheets/torso.svg", "frames": 8, "frameWidth": 78, "frameHeight": 56, "pivot": { "x": 39, "y": 28 } },
    "legs":  { "src": "sheets/legs.svg",  "frames": 8, "frameWidth": 76, "frameHeight": 36, "pivot": { "x": 32, "y": 4 } },
    "arm":   { "src": "sheets/arm.svg",   "frames": 8, "frameWidth": 92, "frameHeight": 52, "pivot": { "x": 12, "y": 28 } }
  }
}
\`\`\`

### POKSCRIPT v1 Story Quick Reference
- **Roster IDs:** ${Object.keys(builtins).map((id) => `\`${id}\``).join(", ")}
- **\`react\` Emotions:** ${POKSCRIPT_EMOTIONS.map((e) => `\`${e}\``).join(", ")}
- **\`emote\` Actions:** ${POKSCRIPT_EMOTES.map((e) => `\`${e}\``).join(", ")}
- **Beat Actions:** ${POKSCRIPT_ACTIONS.map((a) => `\`${a}\``).join(", ")}
- **Cast Flags:** \`x:<px>\`, \`face:left|right\`, \`scale:<num>\`, \`prop:on|off\`, \`crown:on|off\`, \`weapon:<id>\`
- **Realms:** ${REALM_ORDER.map((r) => `\`${r}\``).join(", ")}
- **Weapons:** ${Object.keys(REALM_WEAPONS).map((w) => `\`${w}\``).join(", ")}
- **Relics (\`defeat relic:<id>\`):** ${REALM_RELIC_ORDER.map((r) => `\`${r}\``).join(", ")}

---

## Documentation Index (Absolute URLs)
- Full Self-Contained Spec: ${BASE_URL}/llms-full.txt
- Character Generation Protocol: ${BASE_URL}/docs/character-generation.md
- Anatomy, Coordinates & Z-Order: ${BASE_URL}/docs/character-anatomy.md
- Sprite Sheet Dimensions, Resolution & SVG Examples: ${BASE_URL}/docs/sprite-sheets.md
- Art Direction Rules: ${BASE_URL}/docs/art-direction.md
- Animation Continuity & Combat Rules: ${BASE_URL}/docs/animation.md
- Canonical Manifest & Two-Stage Validation: ${BASE_URL}/docs/canonical-manifest.md
- POKSCRIPT v1 Video Syntax & Built-in Roster: ${BASE_URL}/docs/pokscript.md
- Machine-Readable JSON Schema (Draft 2020-12): ${BASE_URL}/schemas/character.v1.schema.json

## Visual Reference Guides (PNG & SVG)
- Assembly & Socket Blueprint: ${BASE_URL}/guides/assembly.png
- Art Direction Reference: ${BASE_URL}/guides/art-direction.png
- DO Reference Card: ${BASE_URL}/guides/do.png
- DON'T Reference Card: ${BASE_URL}/guides/dont.png

## Canonical Reference Pack (\`king_classic\`)
- Downloadable Full Pack (.pok.zip): ${BASE_URL}/packs/king_classic/king_classic.pok.zip
- Assembled Character Preview (PNG): ${BASE_URL}/packs/king_classic/preview.png
- 6-Pose Animation Contact Sheet (PNG): ${BASE_URL}/packs/king_classic/animation-sheet.png
- Canonical Manifest (JSON): ${BASE_URL}/packs/king_classic/character.json
- Canonical SVG Sheets (Primary Format):
  - Head: ${BASE_URL}/packs/king_classic/sheets/head.svg
  - Torso: ${BASE_URL}/packs/king_classic/sheets/torso.svg
  - Legs: ${BASE_URL}/packs/king_classic/sheets/legs.svg
  - Arm: ${BASE_URL}/packs/king_classic/sheets/arm.svg
  - Prop: ${BASE_URL}/packs/king_classic/sheets/prop.svg
- Transparent PNG Sheets (2x Retina):
  - Head: ${BASE_URL}/packs/king_classic/sheets/head.png
  - Torso: ${BASE_URL}/packs/king_classic/sheets/torso.png
  - Legs: ${BASE_URL}/packs/king_classic/sheets/legs.png
  - Arm: ${BASE_URL}/packs/king_classic/sheets/arm.png
  - Prop: ${BASE_URL}/packs/king_classic/sheets/prop.png
- Labeled Alignment Guides (PNG):
  - Head Guide: ${BASE_URL}/packs/king_classic/guides/head-guide.png
  - Torso Guide: ${BASE_URL}/packs/king_classic/guides/torso-guide.png
  - Legs Guide: ${BASE_URL}/packs/king_classic/guides/legs-guide.png
  - Arm Guide: ${BASE_URL}/packs/king_classic/guides/arm-guide.png
  - Prop Guide: ${BASE_URL}/packs/king_classic/guides/prop-guide.png

## Character Generation Workflow
When a user requests a new POKKING character:
1. Read the canonical character specification (${BASE_URL}/llms-full.txt or the inline summary above).
2. Inspect the assembly and DO/DON'T guides (${BASE_URL}/guides/assembly.png, ${BASE_URL}/guides/do.png, ${BASE_URL}/guides/dont.png).
3. Design an original character matching the Bauhaus flat paper-cutout art direction with \`#fff8eb\` cream outlines and zero gradients.
4. Generate all required modular sprite sheets (\`head\`, \`torso\`, \`legs\`, \`arm\`, optional \`prop\`) — SVG preferred.
5. Preserve anchors, ground line (\`y = 32..36\` in \`legs\`), Z-order (\`arm\` behind \`torso\`), and animation continuity across frames.
6. Create a schema-compliant \`character.json\` matching ${BASE_URL}/schemas/character.v1.schema.json.
7. Render an assembled character preview (\`preview.svg\` / \`preview.png\`) to verify alignment.
8. Validate dimensions, pivot/socket bounds, asset paths, and manifest properties.
9. Package the character as \`<id>.pok.zip\` with \`character.json\` at the ZIP root.
10. Return the downloadable \`.pok.zip\` archive to the user.

**Fallback:** If your chat runtime cannot create downloadable ZIP files, output a single self-contained \`.pok.json\` using inline \`data:image/svg+xml;utf8,...\` URIs (\`#\` encoded as \`%23\`) ready to paste into Character Lab. Do NOT return only an illustration or a prompt.

## MCP Server (\`@goker/game/mcp\`)
- Repository: https://github.com/gokerDEV/game
- Local stdio setup: \`git clone https://github.com/gokerDEV/game && cd game && bun install && bun run mcp\`
- Programmatic HTTP JSON-RPC 2.0 handler: \`import { handleMcpRequest } from "@goker/game/mcp"\` (no public hosted HTTP endpoint is exposed yet).
- Tools: \`get_pokking_specs\`, \`get_character_template\`, \`get_character_schema\`, \`validate_character\`, \`render_character\`, \`render_animation\`, \`export_character_pack\`, \`create_geometric_character\`, \`validate_story_script\`.
`;

writeFileSync(join(PUBLIC_DIR, "llms.txt"), llmsTxt, "utf8");

// 7. Write public/llms-full.txt (100% Self-Contained Single-File Spec)
const llmsFullTxt = `# POKKING | Complete Self-Contained AI Specification (llms-full.txt)

Specification version: ${SPEC_VERSION} | Revision: ${SPEC_REVISION}

This single document contains every coordinate, ground-line formula, Z-order rule, art direction rule, animation rule, real SVG source example, JSON Schema, canonical manifest, POKSCRIPT stage/roster spec, and production workflow needed to create a zero-error, ready-to-import POKKING character pack (\`.pok.zip\` or fallback \`.pok.json\`) or \`POKSCRIPT v1\` cartoon — even if your tool cannot fetch linked sub-files.

Source Entry Point: ${BASE_URL}/llms.txt
Schema URL: ${BASE_URL}/schemas/character.v1.schema.json

---

${docCharacterGeneration}

---

${docAnatomy}

---

${docSpriteSheets}

---

${docArtDirection}

---

${docAnimation}

---

${docCanonicalManifest}

---

## Machine-Readable JSON Schema (\`character.v1.schema.json\`)

\`\`\`json
${schemaJsonStr}
\`\`\`

---

${docPokscript}
`;

writeFileSync(join(PUBLIC_DIR, "llms-full.txt"), llmsFullTxt, "utf8");

// 8. Build Complete Canonical king_classic.pok.zip (character.json at ZIP root!)
zipEntries.unshift(
  { name: "character.json", bytes: enc.encode(`${canonicalJsonStr}\n`) },
  { name: "AI-INSTRUCTIONS.md", bytes: enc.encode(llmsTxt) },
  { name: "preview.svg", bytes: enc.encode(previewSvg) },
  {
    name: "preview.png",
    bytes: new Uint8Array(readFileSync(join(PACK_DIR, "preview.png"))),
  },
  {
    name: "animation-sheet.png",
    bytes: new Uint8Array(readFileSync(join(PACK_DIR, "animation-sheet.png"))),
  },
);

const packZipBytes = buildZipBytes(zipEntries);
writeFileSync(join(PACK_DIR, "king_classic.pok.zip"), packZipBytes);

console.log(
  `Synced POKKING v${SPEC_VERSION} (${SPEC_REVISION}) AI docs, JSON schema, PNG/SVG guides, and king_classic.pok.zip (${packZipBytes.length} bytes).`,
);
