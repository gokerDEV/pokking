/**
 * Single-Source-of-Truth AI Docs, JSON Schema, Visual Guides & Canonical Pack Generator.
 *
 * Pulls live coordinates, Z-order, schema, presets, and SVG compositors directly
 * from `@goker/game` and rasterizes crisp transparent PNGs via `rsvg-convert` so
 * ChatGPT, Gemini, Claude, and Image AI models can inspect every asset reliably.
 *
 * Run: `bun run sync:ai`
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  AI_STORY_SCRIPT_PROMPT,
  CHARACTER_V1_JSON_SCHEMA,
  PART_FRAME_LABELS,
  PUPPET_LAYER_ORDER,
  REALM_ORDER,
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

/**
 * Overlays a part's actual SVG artwork onto the labeled 8-cell reference grid
 * so Image AI models see both the cell boxes/labels AND exact reference proportions.
 */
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

// 1. Canonical King Classic Puppet (pure vector SVG strips)
const builtins = createBuiltinPuppets();
const king = builtins.king_classic;
const canonicalManifest = structuredClone(king);
const slots: PartSlot[] = ["head", "torso", "legs", "arm", "prop"];

const zipEntries: Array<{ name: string; bytes: Uint8Array }> = [];
const enc = new TextEncoder();

for (const slot of slots) {
  const part = king.parts[slot];
  if (!part) continue;
  const rawSvg = decodeSvgDataUrl(part.src);
  if (!rawSvg) {
    throw new Error(`Expected inline SVG for canonical king_classic.${slot}`);
  }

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
  scale: 1.65,
  propVisible: true,
  background: "#faf4e8",
  label: "king_classic (assembled)",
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

// 5. Modular Markdown Documentation (under public/docs/)
const docAnatomy = `# POKKING Character Anatomy & Assembly Specification (v1)

Visual Reference:
- Assembly Blueprint PNG: ${BASE_URL}/guides/assembly.png
- Assembled Character Preview PNG: ${BASE_URL}/packs/king_classic/preview.png
- Animation Contact Sheet PNG: ${BASE_URL}/packs/king_classic/animation-sheet.png

## 1. Coordinate Systems
- **Per-Frame Coordinates:** Every sprite part's \`pivot\` and \`sockets\` use **top-left \`(0, 0)\`** inside a **single frame cell** (NOT the full 8-frame strip width!). \`+X\` goes right, \`+Y\` goes down.
- **Puppet World Origin:** The assembled character's origin is **feet-center \`(0, 0)\`** on the ground line.
- **Left-Facing Flip Transform:** Every sprite sheet MUST be drawn **facing RIGHT (\`+X\`)**. When walking or facing left, the engine mirrors the entire rig horizontally around feet-center using \`ctx.scale(-1, 1)\`.

## 2. Canonical Z-Order (Back to Front)
Exact render order in \`@goker/game\` (\`PUPPET_LAYER_ORDER\`):

| Layer | Part | Attachment & Reason |
| --- | --- | --- |
| 1 (Back) | \`legs\` | Grounded at \`y = 0\`, \`legs.pivot\` locks to \`torso.sockets.hip\`. |
| 2 | \`prop\` | Mounted at \`arm.sockets.hand\` (also holds picked-up realm weapons). |
| 3 | \`arm\` | **DRAWN BEHIND TORSO!** Represents the far/left poking arm mounted at \`torso.sockets.shoulder\`, so the foreground pocketed right arm on \`torso\` never creates a double-right-arm overlap. |
| 4 | \`torso\` | Core body root; its near shoulder cleanly hides the seam of \`arm\`. |
| 5 (Front) | \`head\` | Mounted at \`torso.sockets.neck\` in front of the collar. |

## 3. Exact Numeric Socket & Pivot Coordinates

| Part | Strip Frames | Single Frame Size | Full 8-Frame Sheet | Pivot (Local Frame) | Parent Socket |
| --- | --- | --- | --- | --- | --- |
| \`head\` | \`1\` or \`8\` | \`80 x 76\` | \`640 x 76\` | \`{ x: 40, y: 66 }\` | \`torso.sockets.neck = { x: 40, y: 8 }\` |
| \`torso\` | \`1\` or \`8\` | \`78 x 56\` | \`624 x 56\` | \`{ x: 39, y: 28 }\` | Root (pivots around \`hip\`) |
| \`legs\` | \`1\` or \`8\` | \`76 x 36\` | \`608 x 36\` | \`{ x: 38, y: 6 }\` | \`torso.sockets.hip = { x: 38, y: 46 }\` |
| \`arm\` | \`1\` or \`8\` | \`92 x 52\` | \`736 x 52\` | \`{ x: 14, y: 28 }\` | \`torso.sockets.shoulder = { x: 52, y: 20 }\` |
| \`prop\` | \`1\` (optional) | \`64 x 28\` | \`64 x 28\` | \`{ x: 10, y: 14 }\` | \`arm.sockets.hand = { x: 64, y: 24 }\` |

## 4. Physics Collider & Crouch Transform
- Standard standing collider: \`{ width: 72, height: 122 }\` (measured upward from feet-center).
- During **Crouch (\`S\` / \`ArrowDown\`)**: upper body shifts down by \`+18px\`, torso leans \`+0.14 rad\`, legs squash vertically to \`0.72x\`, and active collider height drops to \`56%\` so high projectiles pass safely overhead.
- Anchor Locking Rule: Every frame of a part MUST keep its joint pixel (\`neck\`, \`shoulder\`, \`hip\`, \`hand\`) at the exact same pixel coordinate across all 8 cells so the head never detaches during walk or talk!
`;

const docSpriteSheets = `# POKKING Sprite Sheet Specification (v1)

Visual Reference Guides (PNG):
- Head Guide: ${BASE_URL}/packs/king_classic/guides/head-guide.png
- Torso Guide: ${BASE_URL}/packs/king_classic/guides/torso-guide.png
- Legs Guide: ${BASE_URL}/packs/king_classic/guides/legs-guide.png
- Arm Guide: ${BASE_URL}/packs/king_classic/guides/arm-guide.png
- Prop Guide: ${BASE_URL}/packs/king_classic/guides/prop-guide.png

## 1. Strip Layout Rules
- Strips are **single-row horizontal sheets** with \`frames: 1\` or \`frames: 8\`.
- Total image width MUST equal \`frameWidth * frames\`, and height MUST equal \`frameHeight\`.
- Example: an 8-frame \`head\` strip is \`640 x 76\` (each cell is \`80 x 76\`, cell \`i\` occupies \`x = [i * 80, (i + 1) * 80]\`).
- **Transparent Background Required:** No solid backdrop boxes, no grid lines, no cell labels, and no drop shadows inside final \`sheets/*\` assets.
- **No Cell Bleed:** Artwork in cell \`i\` MUST stay strictly inside \`[i * frameWidth, (i + 1) * frameWidth]\`. Crossing cell boundaries causes clipped edges during frame slicing.

## 2. Canonical Frame Maps

| Part | Frame 0 | Frame 1 | Frame 2 | Frame 3 | Frame 4 | Frame 5 | Frame 6 | Frame 7 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| \`head\` | \`0:idle\` | \`1:blink\` | \`2:talk1\` (half) | \`3:talk2\` (wide) | \`4:grin\` | \`5:shock\` | \`6:angry\` | \`7:dizzy\` |
| \`torso\` | \`0:idle\` | \`1:walk1\` | \`2:walk2\` | \`3:walk3\` | \`4:walk4\` | \`5:walk5\` | \`6:walk6\` | \`7:hurt\` |
| \`legs\` | \`0:idle\` | \`1:walk1\` | \`2:walk2\` | \`3:walk3\` | \`4:walk4\` | \`5:walk5\` | \`6:walk6\` | \`7:jump\` |
| \`arm\` | \`0:idle\` | \`1:windup\` | \`2:POKE!\` | \`3:recoil\` | \`4:point\` | \`5:wave\` | \`6:hurt\` | \`7:cheer\` |
| \`prop\` | \`0:prop\` | — | — | — | — | — | — | — |

## 3. Primary Format Recommendation
- **SVG (\`sheets/*.svg\`) is the primary recommended format for AI generation.** Because POKKING uses geometric flat-polygon Bauhaus art, generating deterministic SVG strips guarantees pixel-perfect cell bounds, locked anchor joints, zero background artifacts, and tiny file sizes.
- **PNG (\`sheets/*.png\`)** is fully supported (2x resolution recommended, e.g., \`1280 x 152\` for head) with genuine alpha transparency.
`;

const docArtDirection = `# POKKING Art Direction Specification

Visual Reference Cards:
- Art Direction Sheet: ${BASE_URL}/guides/art-direction.png
- DO Reference: ${BASE_URL}/guides/do.png
- DON'T Reference: ${BASE_URL}/guides/dont.png

## Strict Visual Rules
1. **Geometric Form:** Bold angular Bauhaus paper-cutout polygons. Prefer sharp straight edges, faceted silhouettes, and iconic readable shapes over organic brushwork.
2. **Sticker Outline:** Wrap outer anatomical silhouettes in a warm cream sticker stroke \`#fff8eb\`, \`stroke-width="3"\` to \`"4"\`, \`stroke-linejoin="miter"\`.
3. **Shading Technique:** Flat 2-tone cel shading built from crisp polygon color blocks (e.g., \`jacket\` + \`jacketShadow\`).
4. **No Gradients / No Blur / No Cold White:**
   - **Gradients:** Forbidden.
   - **Soft drop shadows / Gaussian blur:** Forbidden.
   - **Cold pure \`#ffffff\`:** Avoid; use warm cream \`#fff8eb\` for outlines and highlights.
5. **Perspective & Camera Angle:** Pure flat 2D orthographic side-profile, facing **RIGHT (\`+X\`)**. Never draw 3/4 view or front-facing poses.
6. **Body Proportions:** Total standing height ~\`122px\`, width ~\`72px\`. Oversized expressive head (~\`60%\` visual focus), compact boxy torso (~\`44%\`), stubby graphic boots (~\`28%\`), and a strong reaching poke arm.
7. **Palette Discipline:** Pick 5-7 high-contrast flat colors per character (skin, hair, primary outfit, shadow outfit, pants, boots, gloves/accents) and keep those exact hex colors identical across every frame.
8. **Silhouette Identity:** Keep the character's hair, hat, glasses, or signature silhouette geometry consistent across all 8 frames so animations read as one cohesive puppet.
`;

const docAnimation = `# POKKING Animation Continuity & Combat Rules

Reference Contact Sheet: ${BASE_URL}/packs/king_classic/animation-sheet.png

## 1. Frame Continuity Rules
- **Frames are NOT independent character illustrations.** Every cell in a strip is a controlled pose delta of the exact same puppet.
- **Head (frames 0-7):** Keep head contour, hair, and neck bottom locked around \`pivot (40, 66)\`. Change ONLY eyes, eyebrows, and mouth (plus subtle \`-10 deg\` tilt on \`7:dizzy\`).
- **Torso & Legs Walk Sync (frames 1-6):** \`torso\` frames \`1..6\` and \`legs\` frames \`1..6\` advance on the **same \`walkPhase\` counter**. Keep torso sway subtle (\`+-2.5px\`) while legs complete a clean alternating stride loop where feet stay near \`y = 30..32\` in the \`76x36\` frame.
- **Jump & Crouch:** \`legs\` frame \`7:jump\` tucks boots up cleanly. During crouch, the engine also compresses \`legs\` vertically (\`0.72x\`) and drops the upper body by \`+18px\`.

## 2. Single-Frame (\`frames: 1\`) Fallback Behavior
When a part declares \`frames: 1\`:
- Engine always renders frame \`0\` and applies procedural life automatically:
  - Subtle breathing bob (\`idle\`), rhythmic bounce + sway (\`walk\`), and recoil tilt (\`hurt\`).
  - On a 1-frame \`head\`, talking automatically draws a crisp animated cartoon mouth overlay near the front jaw (\`syntheticMouthOpen\`).
- For maximum polish, provide 8 frames for \`head\`, \`legs\`, and \`arm\` (and 1 or 8 frames for \`torso\`).

## 3. POKE Attack Timing & Reach
- Total poke duration: \`12 ticks\` at \`30 FPS\` (\`0.40s\`).
  - \`progress 0.00..0.25\`: Frame \`1:windup\` (\`armThrustX = -6px\`).
  - \`progress 0.25..0.72\`: Frame \`2:POKE!\` (\`armThrustX = +18px\`, **active hitbox window**!).
  - \`progress 0.72..1.00\`: Frame \`3:recoil\` (\`armThrustX = +5px\`).
- Maximum finger extension on \`arm\` frame \`2\` should reach near \`x = 84..90\` inside the \`92x52\` cell without clipping past \`x = 92\`.
- Base active poke hitbox extends \`pokeReach\` (\`56px\`) forward from the front collider edge, plus any picked-up realm weapon's \`bonusReach\` (\`+8px\` to \`+24px\`).
`;

const docCanonicalManifest = `# POKKING Canonical Character Manifest (\`king_classic\`)

Machine-readable JSON Schema: ${BASE_URL}/schemas/character.v1.schema.json
Direct Manifest JSON: ${BASE_URL}/packs/king_classic/character.json
Downloadable Pack (.pok.zip): ${BASE_URL}/packs/king_classic/king_classic.pok.zip

## \`.pok.zip\` vs \`.pok.json\` Format Difference

| Format | Best For | How Assets Are Stored |
| --- | --- | --- |
| **\`.pok.zip\`** (Recommended Deliverable) | AI chats, sharing, Character Lab drag-and-drop | Standard ZIP containing \`character.json\` (with relative paths \`sheets/head.svg\` or \`sheets/head.png\`), \`sheets/*\`, \`guides/*\`, \`preview.png\`, and \`AI-INSTRUCTIONS.md\`. |
| **\`.pok.json\`** (Single-File JSON) | Quick copy-paste into Character Lab text box | Single JSON file where every \`parts.{slot}.src\` is an inline \`data:image/svg+xml;utf8,...\` (with \`#\` encoded as \`%23\`) or \`data:image/png;base64,...\` URI. |

## Canonical \`character.json\` (\`king_classic\`)

\`\`\`json
${canonicalJsonStr}
\`\`\`
`;

const docCharacterGeneration = `# POKKING AI Character Generation Workflow

Follow this exact procedure whenever a user asks you to create a new POKKING character.

## Primary Deliverable Rule
**Do NOT return only a character illustration or an image-generation prompt.**
The primary deliverable is a **ready-to-import \`.pok.zip\` archive** (or a validated single-file \`.pok.json\` if your runtime cannot produce downloadable ZIP files).

If your environment cannot fetch remote reference assets or schemas, ask the user to upload the canonical pack (${BASE_URL}/packs/king_classic/king_classic.pok.zip) rather than inventing engine coordinates.

## 10-Step Deterministic Workflow
1. **Read the canonical character specification** (${BASE_URL}/llms-full.txt or ${BASE_URL}/docs/character-anatomy.md).
2. **Inspect the assembly, art direction, and DO/DON'T guides** (${BASE_URL}/guides/assembly.png, ${BASE_URL}/guides/do.png, ${BASE_URL}/guides/dont.png).
3. **Design an original character** matching Bauhaus geometric paper-cutout style with \`#fff8eb\` cream sticker outlines, flat colors, zero gradients, facing RIGHT.
4. **Generate all required modular sprite sheets** (\`head\`, \`torso\`, \`legs\`, \`arm\`, plus optional \`prop\`).
   - **Preferred (SVG Path):** Generate crisp deterministic SVGs at exact cell dimensions (\`640x76\`, \`624x56\`, \`608x36\`, \`736x52\`, \`64x28\`) with \`viewBox="0 0 W H"\` and transparent backgrounds.
   - **Alternative (PNG Path):** Render transparent PNGs at exact aspect ratios (\`8:1\` cells) with zero gridlines/text/shadows.
5. **Preserve anchors and animation continuity:** Lock \`neck (40,8)\`, \`shoulder (52,20)\`, \`hip (38,46)\`, and \`hand (64,24)\`; keep \`arm\` designed to sit BEHIND \`torso\`; keep \`head\` silhouette fixed while animating eyes/mouth.
6. **Create a schema-compliant \`character.json\`** validating strictly against ${BASE_URL}/schemas/character.v1.schema.json.
7. **Render an assembled character preview** (\`preview.svg\` or \`preview.png\`) using Z-order \`legs -> prop -> arm -> torso -> head\` and inspect that head, torso, arm, and legs join cleanly.
8. **Validate dimensions, paths, and manifest properties** (every \`parts.{slot}.src\` resolves inside the ZIP, \`schemaVersion === 1\`, \`frames\` is \`1\` or \`8\`).
9. **Package the character as \`<id>.pok.zip\`** containing \`character.json\`, \`sheets/*\`, \`preview.svg\` (and \`preview.png\` if available).
10. **Return the downloadable \`.pok.zip\` archive to the user** so they can drag-and-drop it straight into POKKING Character Lab (Section 3) with zero manual fixing.
`;

const docPokscript = `# POKKING POKSCRIPT v1 Story & WebM Syntax

${AI_STORY_SCRIPT_PROMPT}

## Voice Audio Sync Extension
Attach any reachable \`.mp3\`, \`.wav\`, or \`.ogg\` file to a \`say\` line and the speech bubble + mouth animation stay synced to the real audio duration (and record into the WebM export!):

\`\`\`text
0.8s hero say "They poked everything!" audio:https://example.com/line1.mp3
\`\`\`

## Available Realms & Signature Weapons
${REALM_ORDER.map((r) => {
  const w = REALM_WEAPONS[Object.keys(REALM_WEAPONS).find((k) => REALM_WEAPONS[k].realmId === r) ?? "oak_stick"];
  return `- \`${r}\` (Realm tool: ${w.name}, +${w.bonusDamage} DMG, +${w.bonusReach}px reach)`;
}).join("\n")}
`;

writeFileSync(join(DOCS_DIR, "character-anatomy.md"), docAnatomy, "utf8");
writeFileSync(join(DOCS_DIR, "sprite-sheets.md"), docSpriteSheets, "utf8");
writeFileSync(join(DOCS_DIR, "art-direction.md"), docArtDirection, "utf8");
writeFileSync(join(DOCS_DIR, "animation.md"), docAnimation, "utf8");
writeFileSync(join(DOCS_DIR, "canonical-manifest.md"), docCanonicalManifest, "utf8");
writeFileSync(join(DOCS_DIR, "character-generation.md"), docCharacterGeneration, "utf8");
writeFileSync(join(DOCS_DIR, "pokscript.md"), docPokscript, "utf8");

// 6. Write public/llms.txt (Entry Point + Absolute Index + Generation Workflow)
const llmsTxt = `# POKKING | AI Character & Story Creation Entry Point (llms.txt)

POKKING (${BASE_URL}) is a 2D playable cartoon, modular character lab, and browser WebM story studio powered by \`@goker/game\`.
Give this URL and any character concept to ChatGPT, Gemini, or Claude to generate a ready-to-import \`.pok.zip\` character pack or \`POKSCRIPT v1\` cartoon skit.

> **Need everything in one file?** Read the self-contained single-file specification:
> ${BASE_URL}/llms-full.txt

---

## Documentation Index (Absolute URLs)
- Full Self-Contained Spec: ${BASE_URL}/llms-full.txt
- Character Generation Protocol: ${BASE_URL}/docs/character-generation.md
- Anatomy, Coordinates & Z-Order: ${BASE_URL}/docs/character-anatomy.md
- Sprite Sheet Dimensions & Frame Maps: ${BASE_URL}/docs/sprite-sheets.md
- Art Direction Rules: ${BASE_URL}/docs/art-direction.md
- Animation Continuity & Combat Rules: ${BASE_URL}/docs/animation.md
- Canonical Manifest (Markdown): ${BASE_URL}/docs/canonical-manifest.md
- POKSCRIPT v1 Video Syntax: ${BASE_URL}/docs/pokscript.md
- Machine-Readable JSON Schema: ${BASE_URL}/schemas/character.v1.schema.json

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
- Transparent Sheets (PNG):
  - Head (8 frames): ${BASE_URL}/packs/king_classic/sheets/head.png
  - Torso (8 frames): ${BASE_URL}/packs/king_classic/sheets/torso.png
  - Legs (8 frames): ${BASE_URL}/packs/king_classic/sheets/legs.png
  - Arm (8 frames): ${BASE_URL}/packs/king_classic/sheets/arm.png
  - Prop (1 frame): ${BASE_URL}/packs/king_classic/sheets/prop.png
- Labeled Alignment Guides (PNG):
  - Head Guide: ${BASE_URL}/packs/king_classic/guides/head-guide.png
  - Torso Guide: ${BASE_URL}/packs/king_classic/guides/torso-guide.png
  - Legs Guide: ${BASE_URL}/packs/king_classic/guides/legs-guide.png
  - Arm Guide: ${BASE_URL}/packs/king_classic/guides/arm-guide.png
  - Prop Guide: ${BASE_URL}/packs/king_classic/guides/prop-guide.png

## Quick Technical Summary
- **Z-Order (Back to Front):** \`${PUPPET_LAYER_ORDER.join(" -> ")}\` (**\`arm\` renders BEHIND \`torso\`**).
- **Orientation:** All sheets face **RIGHT (\`+X\`)** on transparent backgrounds; engine mirrors left with \`ctx.scale(-1, 1)\`.
- **Canonical Sockets:** \`neck (40,8)\`, \`shoulder (52,20)\`, \`hip (38,46)\` in torso local px; \`hand (64,24)\` in arm local px.
- **Canonical Frame Sizes:** \`head 80x76 (640x76)\`, \`torso 78x56 (624x56)\`, \`legs 76x36 (608x36)\`, \`arm 92x52 (736x52)\`, \`prop 64x28\`.
- **Primary Asset Format:** Deterministic SVG strips (\`sheets/*.svg\`) are preferred for POKKING's Bauhaus paper-cutout style; transparent PNG strips (\`sheets/*.png\`) are equally supported.

## Character Generation Workflow
When a user requests a new POKKING character:
1. Read the canonical character specification (${BASE_URL}/llms-full.txt).
2. Inspect the assembly and sprite alignment guides (${BASE_URL}/guides/assembly.png, ${BASE_URL}/guides/do.png, ${BASE_URL}/guides/dont.png).
3. Design an original character matching the Bauhaus flat paper-cutout art direction with \`#fff8eb\` cream outlines and zero gradients.
4. Generate all required modular sprite sheets (\`head\`, \`torso\`, \`legs\`, \`arm\`, optional \`prop\`).
5. Preserve anchors (\`neck\`, \`shoulder\`, \`hip\`, \`hand\`), Z-order (\`arm\` behind \`torso\`), and animation continuity across frames.
6. Create a schema-compliant \`character.json\` matching ${BASE_URL}/schemas/character.v1.schema.json.
7. Render an assembled character preview (\`preview.svg\` / \`preview.png\`) to verify alignment.
8. Validate dimensions, cell bounds, asset paths, and manifest properties.
9. Package the character as a \`<id>.pok.zip\` archive.
10. Return the downloadable \`.pok.zip\` archive to the user.

Do not return only a character illustration or an image-generation prompt. The primary deliverable is an importable character pack. If reference assets or schemas cannot be accessed, request the canonical pack (${BASE_URL}/packs/king_classic/king_classic.pok.zip) from the user instead of inventing engine-specific coordinates.

## MCP Server (\`@goker/game/mcp\`)
Tools exposed over stdio (\`bun run mcp\`) and HTTP JSON-RPC 2.0:
- \`get_pokking_specs\`
- \`get_character_template\`
- \`get_character_schema\`
- \`validate_character\`
- \`render_character\`
- \`render_animation\`
- \`export_character_pack\`
- \`create_geometric_character\`
- \`validate_story_script\`
`;

writeFileSync(join(PUBLIC_DIR, "llms.txt"), llmsTxt, "utf8");

// 7. Write public/llms-full.txt (100% Self-Contained Single-File Spec)
const llmsFullTxt = `# POKKING | Complete Self-Contained AI Specification (llms-full.txt)

This single document contains every coordinate, Z-order rule, art direction rule, animation rule, JSON Schema, canonical manifest, and production workflow needed to create a zero-error, ready-to-import POKKING character pack (\`.pok.zip\` or \`.pok.json\`) or \`POKSCRIPT v1\` cartoon — even if your tool cannot fetch linked sub-files.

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

// 8. Build Complete Canonical king_classic.pok.zip (includes PNG + SVG sheets, guides, preview, manifest, instructions!)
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
  `Synced POKKING AI-first docs, JSON schema, PNG/SVG guides, and king_classic.pok.zip (${packZipBytes.length} bytes).`,
);
