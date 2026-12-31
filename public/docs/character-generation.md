# POKKING AI Character Generation Workflow (v1.0)

Specification version: 1.0 | Revision: 2026-12-31.3

Follow this exact procedure whenever a user asks you to create a new POKKING character.

## Deliverable Rules (Primary + Fallback)
- **Primary Deliverable:** A ready-to-import **`<id>.pok.zip`** archive with `character.json` at the ZIP root and `sheets/{head,torso,legs,arm}.svg` (or `.png`).
- **Fallback Deliverable (when your chat runtime cannot output downloadable ZIP files):** Output a single self-contained **`<id>.pok.json`** JSON block where every `parts.<slot>.src` uses inline `data:image/svg+xml;utf8,...` (with `#` encoded as `%23`) so the user can paste it directly into Character Lab.
- **Do NOT return only a single whole-body illustration or an image-generation prompt.**
- If reference assets or schemas cannot be accessed, rely on the inline Quick Technical Summary in `llms.txt` or ask the user to upload https://pokking.com/packs/king_classic/king_classic.pok.zip instead of inventing coordinates.

## 10-Step Deterministic Workflow
1. **Read the canonical specification** (https://pokking.com/llms-full.txt or the inline summary in https://pokking.com/llms.txt).
2. **Inspect the visual guides** (https://pokking.com/guides/assembly.png, https://pokking.com/guides/do.png, https://pokking.com/guides/dont.png) if image browsing is available.
3. **Design an original character** matching Bauhaus flat geometric paper-cutout style with a behind-fill `#fff8eb` sticker outline (`stroke-width="5"`, `stroke-linejoin="round"` -> ~`2.5px` visible outer border), zero gradients, facing RIGHT.
4. **Generate all required modular sprite sheets** (`head`, `torso`, `legs`, `arm`, optional `prop` — do NOT generate `crown`, which is an engine-managed equipment layer):
   - **Preferred (SVG Path):** Generate deterministic SVGs with `xmlns="http://www.w3.org/2000/svg"` and exact `viewBox="0 0 W H"` (`640x76`, `624x56`, `608x36`, `736x52`, `64x28`), transparent background, 8 equal horizontal cells using `<g transform="translate(i * frameWidth, 0)">`.
   - **Alternative (PNG Path):** Render transparent alpha PNGs whose aspect ratio matches `(frameWidth * frames) : frameHeight` (1x or 2x Retina) with zero gridlines, text, or drop shadows.
5. **Preserve anchors, ground line, and Z-order:** Lock root-level `sockets.neck (40,13.5)`, `sockets.shoulder (64,28)`, `sockets.hip (38,46)`, `sockets.hand (60,27)`; keep boot soles along `y = 32..35` in `legs`; design `arm` and `head` to sit BEHIND `torso`.
6. **Create a schema-compliant `character.json`** matching https://pokking.com/schemas/character.v1.schema.json.
7. **Render an assembled preview** (`preview.svg` / `preview.png`) using Z-order `legs -> prop -> arm -> head -> torso` and verify joints align cleanly.
8. **Run Stage 1 + Stage 2 validation** (schema check, pivots & sockets within frame bounds, every asset path present, no cell bleed).
9. **Package the character as `<id>.pok.zip`** with **required** `character.json` at the ZIP root + `sheets/*` (plus **optional** `preview.svg` / `preview.png`).
10. **Return the downloadable `.pok.zip` archive** (or fallback self-contained `.pok.json`) to the user.
