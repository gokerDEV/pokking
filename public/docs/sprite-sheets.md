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
<svg xmlns="http://www.w3.org/2000/svg" width="62" height="28" viewBox="0 0 62 28"> <rect x="2" y="4" width="5" height="20" fill="#5E7075"/> <polygon points="9,10 51,10 60,13 9,13" fill="#5E7075"/> <polygon points="9,15 60,15 51,18 9,18" fill="#5E7075"/> </svg>
```

### Example B: 8-Frame Horizontal Strip `sheets/legs.svg` (`608 x 36`, boots grounded at `y = 32`)
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="608" height="36" viewBox="0 0 608 36"> <g transform="translate(0,0)"> <polygon points="10,4 66,4 66,24 64,27 52,24 44,15 30,26 7,23 6,13" fill="#BE1E2D"/> <polygon points="6,26 31,30 31,35 6,35" fill="#111113"/> <polygon points="50,27 70,32 70,35 50,35" fill="#111113"/> </g> <g transform="translate(76,0)"> <polygon points="10,4 66,4 66,24 68,24 56,21 44,15 26,26 3,23 6,13" fill="#BE1E2D"/> <polygon points="2,26 27,30 27,35 2,35" fill="#111113"/> <polygon points="54,24 74,29 74,32 54,32" fill="#111113"/> </g> <g transform="translate(152,0)"> <polygon points="10,4 66,4 66,24 60,27 48,24 44,15 38,22 15,19 6,13" fill="#BE1E2D"/> <polygon points="14,22 39,26 39,31 14,31" fill="#111113"/> <polygon points="46,27 66,32 66,35 46,35" fill="#111113"/> </g> <g transform="translate(228,0)"> <polygon points="10,4 66,4 66,24 50,22 38,19 44,15 50,26 27,23 6,13" fill="#BE1E2D"/> <polygon points="26,26 51,30 51,35 26,35" fill="#111113"/> <polygon points="36,22 56,27 56,30 36,30" fill="#111113"/> </g> <g transform="translate(304,0)"> <polygon points="10,4 66,4 66,24 22,24 10,21 44,15 72,26 49,23 6,13" fill="#BE1E2D"/> <polygon points="48,26 73,30 73,35 48,35" fill="#111113"/> <polygon points="8,24 28,29 28,32 8,32" fill="#111113"/> </g> <g transform="translate(380,0)"> <polygon points="10,4 66,4 66,24 18,27 6,24 44,15 78,24 55,21 6,13" fill="#BE1E2D"/> <polygon points="54,24 79,28 79,33 54,33" fill="#111113"/> <polygon points="4,27 24,32 24,35 4,35" fill="#111113"/> </g> <g transform="translate(456,0)"> <polygon points="10,4 66,4 66,24 34,27 22,24 44,15 60,22 37,19 6,13" fill="#BE1E2D"/> <polygon points="36,22 61,26 61,31 36,31" fill="#111113"/> <polygon points="20,27 40,32 40,35 20,35" fill="#111113"/> </g> <g transform="translate(532,0)"> <polygon points="10,4 66,4 66,24 66,16 54,13 44,15 34,17 11,14 6,13" fill="#BE1E2D"/> <polygon points="10,17 35,21 35,26 10,26" fill="#111113"/> <polygon points="52,16 72,21 72,24 52,24" fill="#111113"/> </g> </svg>
```
