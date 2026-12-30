# POKKING Sprite Sheet Specification (v1)

Visual Reference Guides (PNG):
- Head Guide: https://pokking.com/packs/king_classic/guides/head-guide.png
- Torso Guide: https://pokking.com/packs/king_classic/guides/torso-guide.png
- Legs Guide: https://pokking.com/packs/king_classic/guides/legs-guide.png
- Arm Guide: https://pokking.com/packs/king_classic/guides/arm-guide.png
- Prop Guide: https://pokking.com/packs/king_classic/guides/prop-guide.png

## 1. Strip Layout Rules
- Strips are **single-row horizontal sheets** with `frames: 1` or `frames: 8`.
- Total image width MUST equal `frameWidth * frames`, and height MUST equal `frameHeight`.
- Example: an 8-frame `head` strip is `640 x 76` (each cell is `80 x 76`, cell `i` occupies `x = [i * 80, (i + 1) * 80]`).
- **Transparent Background Required:** No solid backdrop boxes, no grid lines, no cell labels, and no drop shadows inside final `sheets/*` assets.
- **No Cell Bleed:** Artwork in cell `i` MUST stay strictly inside `[i * frameWidth, (i + 1) * frameWidth]`. Crossing cell boundaries causes clipped edges during frame slicing.

## 2. Canonical Frame Maps

| Part | Frame 0 | Frame 1 | Frame 2 | Frame 3 | Frame 4 | Frame 5 | Frame 6 | Frame 7 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `head` | `0:idle` | `1:blink` | `2:talk1` (half) | `3:talk2` (wide) | `4:grin` | `5:shock` | `6:angry` | `7:dizzy` |
| `torso` | `0:idle` | `1:walk1` | `2:walk2` | `3:walk3` | `4:walk4` | `5:walk5` | `6:walk6` | `7:hurt` |
| `legs` | `0:idle` | `1:walk1` | `2:walk2` | `3:walk3` | `4:walk4` | `5:walk5` | `6:walk6` | `7:jump` |
| `arm` | `0:idle` | `1:windup` | `2:POKE!` | `3:recoil` | `4:point` | `5:wave` | `6:hurt` | `7:cheer` |
| `prop` | `0:prop` | — | — | — | — | — | — | — |

## 3. Primary Format Recommendation
- **SVG (`sheets/*.svg`) is the primary recommended format for AI generation.** Because POKKING uses geometric flat-polygon Bauhaus art, generating deterministic SVG strips guarantees pixel-perfect cell bounds, locked anchor joints, zero background artifacts, and tiny file sizes.
- **PNG (`sheets/*.png`)** is fully supported (2x resolution recommended, e.g., `1280 x 152` for head) with genuine alpha transparency.
