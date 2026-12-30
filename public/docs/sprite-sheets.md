# POKKING Sprite Sheet Specification (v1.0)

Specification version: 1.0 | Revision: 2026-12-31

Canonical SVG & PNG Reference Sheets:
- Head: https://pokking.com/packs/king_classic/sheets/head.svg | https://pokking.com/packs/king_classic/sheets/head.png | Guide: https://pokking.com/packs/king_classic/guides/head-guide.png
- Torso: https://pokking.com/packs/king_classic/sheets/torso.svg | https://pokking.com/packs/king_classic/sheets/torso.png | Guide: https://pokking.com/packs/king_classic/guides/torso-guide.png
- Legs: https://pokking.com/packs/king_classic/sheets/legs.svg | https://pokking.com/packs/king_classic/sheets/legs.png | Guide: https://pokking.com/packs/king_classic/guides/legs-guide.png
- Arm: https://pokking.com/packs/king_classic/sheets/arm.svg | https://pokking.com/packs/king_classic/sheets/arm.png | Guide: https://pokking.com/packs/king_classic/guides/arm-guide.png
- Prop: https://pokking.com/packs/king_classic/sheets/prop.svg | https://pokking.com/packs/king_classic/sheets/prop.png | Guide: https://pokking.com/packs/king_classic/guides/prop-guide.png

## 1. Logical Frame Size vs Physical Image Resolution (SVG & PNG)
- In `character.json`, `frameWidth` and `frameHeight` are **logical design units** (e.g., `head: 80 x 76`).
- At runtime, the engine slices ANY loaded SVG or PNG automatically using:
  `srcW = naturalWidth / frames`, `srcH = naturalHeight`, then draws each cell scaled cleanly into `frameWidth x frameHeight`.
- **Aspect Ratio Invariant (Required):**
  `(naturalWidth / frames) / naturalHeight === frameWidth / frameHeight`
  - At **1x** (standard SVG `viewBox`): `head` = `640 x 76`, `torso` = `624 x 56`, `legs` = `608 x 36`, `arm` = `736 x 52`, `prop` = `64 x 28`.
  - At **2x** (optional Retina PNG): `head` = `1280 x 152`, `torso` = `1248 x 112`, `legs` = `1216 x 72`, `arm` = `1472 x 104`, `prop` = `128 x 56`.
  - In BOTH cases, `character.json` keeps the **1x logical** `frameWidth` / `frameHeight` and `pivot` values!
- **Transparent Background Required:** No solid boxes, no grid lines, no cell labels, and no drop shadows inside final `sheets/*` assets.
- **No Cell Bleed:** Artwork in cell `i` MUST stay strictly inside `x = [i * frameWidth, (i + 1) * frameWidth]`.

## 2. Canonical Frame Maps

| Part | Allowed `frames` | Logical Cell | 1x Full Sheet | Frame 0..7 Sequence |
| --- | --- | --- | --- | --- |
| `head` | `1` or `8` | `80 x 76` | `640 x 76` | `0:idle, 1:blink, 2:talk1, 3:talk2, 4:grin, 5:shock, 6:angry, 7:dizzy` |
| `torso` | `1` or `8` | `78 x 56` | `624 x 56` | `0:idle, 1:walk1, 2:walk2, 3:walk3, 4:walk4, 5:walk5, 6:walk6, 7:hurt` |
| `legs` | `1` or `8` | `76 x 36` | `608 x 36` | `0:idle, 1:walk1, 2:walk2, 3:walk3, 4:walk4, 5:walk5, 6:walk6, 7:jump` |
| `arm` | `1` or `8` | `92 x 52` | `736 x 52` | `0:idle, 1:windup, 2:POKE!, 3:recoil, 4:point, 5:wave, 6:hurt, 7:cheer` |
| `prop` | `1` (const) | `64 x 28` | `64 x 28` | `0:prop` |

## 3. Real Working SVG Examples (Canonical `king_classic`)
**SVG (`sheets/*.svg`) is the primary recommended format for AI generation.** Every multi-frame SVG uses a single root `<svg xmlns="http://www.w3.org/2000/svg" width="W" height="H" viewBox="0 0 W H">` with 8 equal-width groups `<g transform="translate(i * frameWidth, 0)">...</g>`.

### Example A: Single-Frame `sheets/prop.svg` (`64 x 28`)
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="28" viewBox="0 0 64 28"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <rect x="4" y="4" width="4.5" height="20" fill="#fff8eb"/> <polygon points="10.5,10 51,10 59,13 10.5,13" fill="#fff8eb"/> <polygon points="10.5,15 59,15 51,18 10.5,18" fill="#fff8eb"/> </g><g> <rect x="4" y="4" width="4.5" height="20" fill="#5E7075"/> <polygon points="10.5,10 51,10 59,13 10.5,13" fill="#5E7075"/> <polygon points="10.5,15 59,15 51,18 10.5,18" fill="#5E7075"/> </g></svg>
```

### Example B: 8-Frame Horizontal Strip `sheets/legs.svg` (`608 x 36`, boots grounded at `y = 32`)
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="608" height="36" viewBox="0 0 608 36"><g transform="translate(0,0)"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <polygon points="10,4 66,4 66,24 64,25 52,22 44,15 30,24 7,21 6,13" fill="#fff8eb"/> <polygon points="6,24 31,28 31,33 6,33" fill="#fff8eb"/> <polygon points="50,25 70,30 70,33 50,33" fill="#fff8eb"/> </g><g> <polygon points="10,4 66,4 66,24 64,25 52,22 44,15 30,24 7,21 6,13" fill="#BE1E2D"/> <polygon points="6,24 31,28 31,33 6,33" fill="#111113"/> <polygon points="50,25 70,30 70,33 50,33" fill="#111113"/> </g></g><g transform="translate(76,0)"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <polygon points="10,4 66,4 66,24 67,22 55,19 44,15 28,24 5,21 6,13" fill="#fff8eb"/> <polygon points="4,24 29,28 29,33 4,33" fill="#fff8eb"/> <polygon points="53,22 73,27 73,30 53,30" fill="#fff8eb"/> </g><g> <polygon points="10,4 66,4 66,24 67,22 55,19 44,15 28,24 5,21 6,13" fill="#BE1E2D"/> <polygon points="4,24 29,28 29,33 4,33" fill="#111113"/> <polygon points="53,22 73,27 73,30 53,30" fill="#111113"/> </g></g><g transform="translate(152,0)"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <polygon points="10,4 66,4 66,24 60,25 48,22 44,15 38,20 15,17 6,13" fill="#fff8eb"/> <polygon points="14,20 39,24 39,29 14,29" fill="#fff8eb"/> <polygon points="46,25 66,30 66,33 46,33" fill="#fff8eb"/> </g><g> <polygon points="10,4 66,4 66,24 60,25 48,22 44,15 38,20 15,17 6,13" fill="#BE1E2D"/> <polygon points="14,20 39,24 39,29 14,29" fill="#111113"/> <polygon points="46,25 66,30 66,33 46,33" fill="#111113"/> </g></g><g transform="translate(228,0)"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <polygon points="10,4 66,4 66,24 50,20 38,17 44,15 50,24 27,21 6,13" fill="#fff8eb"/> <polygon points="26,24 51,28 51,33 26,33" fill="#fff8eb"/> <polygon points="36,20 56,25 56,28 36,28" fill="#fff8eb"/> </g><g> <polygon points="10,4 66,4 66,24 50,20 38,17 44,15 50,24 27,21 6,13" fill="#BE1E2D"/> <polygon points="26,24 51,28 51,33 26,33" fill="#111113"/> <polygon points="36,20 56,25 56,28 36,28" fill="#111113"/> </g></g><g transform="translate(304,0)"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <polygon points="10,4 66,4 66,24 22,22 10,19 44,15 72,24 49,21 6,13" fill="#fff8eb"/> <polygon points="48,24 73,28 73,33 48,33" fill="#fff8eb"/> <polygon points="8,22 28,27 28,30 8,30" fill="#fff8eb"/> </g><g> <polygon points="10,4 66,4 66,24 22,22 10,19 44,15 72,24 49,21 6,13" fill="#BE1E2D"/> <polygon points="48,24 73,28 73,33 48,33" fill="#111113"/> <polygon points="8,22 28,27 28,30 8,30" fill="#111113"/> </g></g><g transform="translate(380,0)"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <polygon points="10,4 66,4 66,24 19,25 7,22 44,15 76,22 53,19 6,13" fill="#fff8eb"/> <polygon points="52,22 77,26 77,31 52,31" fill="#fff8eb"/> <polygon points="5,25 25,30 25,33 5,33" fill="#fff8eb"/> </g><g> <polygon points="10,4 66,4 66,24 19,25 7,22 44,15 76,22 53,19 6,13" fill="#BE1E2D"/> <polygon points="52,22 77,26 77,31 52,31" fill="#111113"/> <polygon points="5,25 25,30 25,33 5,33" fill="#111113"/> </g></g><g transform="translate(456,0)"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <polygon points="10,4 66,4 66,24 34,25 22,22 44,15 60,20 37,17 6,13" fill="#fff8eb"/> <polygon points="36,20 61,24 61,29 36,29" fill="#fff8eb"/> <polygon points="20,25 40,30 40,33 20,33" fill="#fff8eb"/> </g><g> <polygon points="10,4 66,4 66,24 34,25 22,22 44,15 60,20 37,17 6,13" fill="#BE1E2D"/> <polygon points="36,20 61,24 61,29 36,29" fill="#111113"/> <polygon points="20,25 40,30 40,33 20,33" fill="#111113"/> </g></g><g transform="translate(532,0)"><g stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"> <polygon points="10,4 66,4 66,24 65,15 53,12 44,15 34,16 11,13 6,13" fill="#fff8eb"/> <polygon points="10,16 35,20 35,25 10,25" fill="#fff8eb"/> <polygon points="51,15 71,20 71,23 51,23" fill="#fff8eb"/> </g><g> <polygon points="10,4 66,4 66,24 65,15 53,12 44,15 34,16 11,13 6,13" fill="#BE1E2D"/> <polygon points="10,16 35,20 35,25 10,25" fill="#111113"/> <polygon points="51,15 71,20 71,23 51,23" fill="#111113"/> </g></g></svg>
```
