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
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="28" viewBox="0 0 64 28"> <rect x="4" y="11" width="42" height="6" fill="#fbbf24" stroke="#fff8eb" stroke-width="3"/> <polygon points="44,14 54,4 62,14 54,24" fill="#38bdf8" stroke="#fff8eb" stroke-width="3"/> </svg>
```

### Example B: 8-Frame Horizontal Strip `sheets/legs.svg` (`608 x 36`, boots grounded at `y = 32`)
```xml
<svg xmlns="http://www.w3.org/2000/svg" width="608" height="36" viewBox="0 0 608 36"> <g transform="translate(0,0)"> <polygon points="18,4 58,4 54,18 56,26 46,26 38,16 22,26 12,26" fill="#a91d22" stroke="#fff8eb" stroke-width="4" stroke-linejoin="miter"/> <polygon points="8,25 26,25 28,32 8,32" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> <polygon points="50,25 68,25 70,32 50,32" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> </g> <g transform="translate(76,0)"> <polygon points="18,4 58,4 54,18 62,23 52,23 38,16 16,26 6,26" fill="#a91d22" stroke="#fff8eb" stroke-width="4" stroke-linejoin="miter"/> <polygon points="2,25 20,25 22,32 2,32" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> <polygon points="56,22 74,22 76,29 56,29" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> </g> <g transform="translate(152,0)"> <polygon points="18,4 58,4 54,18 52,26 42,26 38,16 26,22 16,22" fill="#a91d22" stroke="#fff8eb" stroke-width="4" stroke-linejoin="miter"/> <polygon points="12,21 30,21 32,28 12,28" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> <polygon points="46,25 64,25 66,32 46,32" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> </g> <g transform="translate(228,0)"> <polygon points="18,4 58,4 54,18 42,21 32,21 38,16 38,26 28,26" fill="#a91d22" stroke="#fff8eb" stroke-width="4" stroke-linejoin="miter"/> <polygon points="24,25 42,25 44,32 24,32" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> <polygon points="36,20 54,20 56,27 36,27" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> </g> <g transform="translate(304,0)"> <polygon points="18,4 58,4 54,18 12,23 2,23 38,16 64,26 54,26" fill="#a91d22" stroke="#fff8eb" stroke-width="4" stroke-linejoin="miter"/> <polygon points="50,25 68,25 70,32 50,32" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> <polygon points="6,22 24,22 26,29 6,29" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> </g> <g transform="translate(380,0)"> <polygon points="18,4 58,4 54,18 8,26 -2,26 38,16 72,24 62,24" fill="#a91d22" stroke="#fff8eb" stroke-width="4" stroke-linejoin="miter"/> <polygon points="58,23 76,23 78,30 58,30" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> <polygon points="2,25 20,25 22,32 2,32" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> </g> <g transform="translate(456,0)"> <polygon points="18,4 58,4 54,18 24,26 14,26 38,16 50,22 40,22" fill="#a91d22" stroke="#fff8eb" stroke-width="4" stroke-linejoin="miter"/> <polygon points="36,21 54,21 56,28 36,28" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> <polygon points="18,25 36,25 38,32 18,32" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> </g> <g transform="translate(532,0)"> <polygon points="18,4 58,4 54,18 58,15 48,15 38,16 24,17 14,17" fill="#a91d22" stroke="#fff8eb" stroke-width="4" stroke-linejoin="miter"/> <polygon points="10,16 28,16 30,23 10,23" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> <polygon points="52,14 70,14 72,21 52,21" fill="#18181b" stroke="#fff8eb" stroke-width="3"/> </g> </svg>
```
