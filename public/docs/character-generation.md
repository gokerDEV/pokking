# POKKING AI Character Generation Workflow

Follow this exact procedure whenever a user asks you to create a new POKKING character.

## Primary Deliverable Rule
**Do NOT return only a character illustration or an image-generation prompt.**
The primary deliverable is a **ready-to-import `.pok.zip` archive** (or a validated single-file `.pok.json` if your runtime cannot produce downloadable ZIP files).

If your environment cannot fetch remote reference assets or schemas, ask the user to upload the canonical pack (https://pokking.com/packs/king_classic/king_classic.pok.zip) rather than inventing engine coordinates.

## 10-Step Deterministic Workflow
1. **Read the canonical character specification** (https://pokking.com/llms-full.txt or https://pokking.com/docs/character-anatomy.md).
2. **Inspect the assembly, art direction, and DO/DON'T guides** (https://pokking.com/guides/assembly.png, https://pokking.com/guides/do.png, https://pokking.com/guides/dont.png).
3. **Design an original character** matching Bauhaus geometric paper-cutout style with `#fff8eb` cream sticker outlines, flat colors, zero gradients, facing RIGHT.
4. **Generate all required modular sprite sheets** (`head`, `torso`, `legs`, `arm`, plus optional `prop`).
   - **Preferred (SVG Path):** Generate crisp deterministic SVGs at exact cell dimensions (`640x76`, `624x56`, `608x36`, `736x52`, `64x28`) with `viewBox="0 0 W H"` and transparent backgrounds.
   - **Alternative (PNG Path):** Render transparent PNGs at exact aspect ratios (`8:1` cells) with zero gridlines/text/shadows.
5. **Preserve anchors and animation continuity:** Lock `neck (40,8)`, `shoulder (52,20)`, `hip (38,46)`, and `hand (64,24)`; keep `arm` designed to sit BEHIND `torso`; keep `head` silhouette fixed while animating eyes/mouth.
6. **Create a schema-compliant `character.json`** validating strictly against https://pokking.com/schemas/character.v1.schema.json.
7. **Render an assembled character preview** (`preview.svg` or `preview.png`) using Z-order `legs -> prop -> arm -> torso -> head` and inspect that head, torso, arm, and legs join cleanly.
8. **Validate dimensions, paths, and manifest properties** (every `parts.{slot}.src` resolves inside the ZIP, `schemaVersion === 1`, `frames` is `1` or `8`).
9. **Package the character as `<id>.pok.zip`** containing `character.json`, `sheets/*`, `preview.svg` (and `preview.png` if available).
10. **Return the downloadable `.pok.zip` archive to the user** so they can drag-and-drop it straight into POKKING Character Lab (Section 3) with zero manual fixing.
