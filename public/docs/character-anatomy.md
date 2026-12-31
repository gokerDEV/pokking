# POKKING Character Anatomy & Assembly Specification (v1.0)

Specification version: 1.0 | Revision: 2026-12-31.2

Visual Reference:
- Assembly Blueprint PNG: https://pokking.com/guides/assembly.png
- Assembled Character Preview PNG: https://pokking.com/packs/king_classic/preview.png
- Animation Contact Sheet PNG: https://pokking.com/packs/king_classic/animation-sheet.png

## 1. Coordinate Systems & Ground Line
- **Per-Frame Coordinates:** Every `parts.<slot>.pivot` and root-level `sockets.<name>` uses **top-left `(0, 0)`** inside a **single frame cell** (NOT the full 8-frame strip width). `+X` goes right, `+Y` goes down.
- **Puppet World Origin & Exact Ground Line:** The assembled puppet's world origin is **feet-center `(0, 0)`** on the ground line.
  - Engine formula: `legsBottomFromHip = (parts.legs.frameHeight - parts.legs.pivot.y) * (parts.legs.scale ?? 1)`.
  - With canonical `legs` (`frameHeight = 36`, `pivot.y = 4`), `y = 36` (bottom edge of the `76x36` frame, `32px` below hip) sits **exactly on world ground `y = 0`**.
  - Draw standing boot soles along `y = 32..35` (so the outer ~`2.5px` cream sticker border reaches `y = 36` cleanly without clipping or floating).
- **Torso Pivot vs Upper-Body Hip Rotation:**
  - `parts.torso.pivot = { x: 39, y: 28 }` is the local image draw anchor of the torso sprite itself.
  - The entire upper-body group (`prop`, `arm`, `head`, `torso`, `crown`) is translated to `sockets.hip = { x: 38, y: 46 }` and rotates gently around that hip pivot (`torsoTiltRad`) during walk, poke, crouch, and hurt.
- **Left-Facing Flip Transform:** Every sprite sheet MUST face **RIGHT (`+X`)**. When moving left, the engine mirrors the entire rig horizontally around feet-center using `ctx.scale(-1, 1)`.

## 2. Canonical Z-Order (Back to Front)
Exact render order in `@goker/game` (`PUPPET_LAYER_ORDER`):

| Layer | Part | Attachment & Reason |
| --- | --- | --- |
| 1 (Back) | `legs` | Grounded at world `y = 0`; smooth 8-frame walk cycle; stays planted on crouch (NO ground shadow). |
| 2 | `prop` | Handle-free weapon mounted right at fist knuckles (`sockets.hand` + per-frame arm angle) — BEHIND arm & torso! |
| 3 | `arm` | **DRAWN BEHIND TORSO!** Represents the far/left poking arm mounted at `sockets.shoulder`, so the foreground pocketed right arm on `torso` never creates a double-right-arm overlap. |
| 4 | `head` | **DRAWN BEHIND TORSO!** Mounted to `sockets.neck` so the foreground jacket V-collar sits cleanly in front of the chin with zero gap. |
| 5 | `torso` | Core body root sitting IN FRONT OF legs, arm, and head; slides cleanly DOWN (`+20px`) overlapping IN FRONT OF `legs` during crouch! |
| 6 (Front) | `crown` | **Engine-managed campaign equipment layer** (NOT a user-defined character pack part). Do NOT generate `sheets/crown.svg` or `parts.crown`; the engine draws the tilted Royal Crown automatically when equipped. |

## 3. Exact Numeric Manifest Properties, Pivots & Sockets

Note the distinction between **JSON property path** (all `sockets.*` live at manifest root!) and **coordinate space** (which part's single-frame pixel space the coordinate is measured in):

| Part / Socket | JSON Property Path | Coordinate Space | Canonical Value |
| --- | --- | --- | --- |
| Head pivot | `parts.head.pivot` | `head` frame (`80x76`) | `{ "x": 34, "y": 59 }` |
| Torso pivot | `parts.torso.pivot` | `torso` frame (`78x56`) | `{ "x": 39, "y": 28 }` |
| Legs pivot | `parts.legs.pivot` | `legs` frame (`76x36`) | `{ "x": 32, "y": 4 }` |
| Arm pivot | `parts.arm.pivot` | `arm` frame (`92x52`) | `{ "x": 12, "y": 28 }` |
| Prop pivot | `parts.prop.pivot` | `prop` frame (`64x28`) | `{ "x": 2, "y": 14 }` |
| Neck socket | `sockets.neck` | `torso` frame (`78x56`) | `{ "x": 40, "y": 13.5 }` |
| Shoulder socket | `sockets.shoulder` | `torso` frame (`78x56`) | `{ "x": 64, "y": 28 }` |
| Hip socket | `sockets.hip` | `torso` frame (`78x56`) | `{ "x": 38, "y": 46 }` |
| Hand socket | `sockets.hand` | `arm` frame (`92x52`) | `{ "x": 60, "y": 27 }` |

## 4. Handle-Free Hand Socket Semantics (`sockets.hand`)
- `sockets.hand = { x: 60, y: 27 }` sits right in front of the closed fist knuckles in `arm` frame space.
- Because weapons mount at the **front of the closed fist** (`prop.pivot = { x: 2, y: 14 }`), **no weapon ever needs a palm handle** — the guard/base starts flush at the knuckles and automatically tracks per-frame fist position and rotation across `idle`, `windup`, `poke`, `wave`, and `cheer`!

## 5. Physics Collider & Crouch Transform
- Standing collider: `{ "width": 72, "height": 122 }` (measured upward from feet-center `y = 0`).
- Pixel proportions (interlocking seamlessly at neck & hip joints to total `122px` tall):
  - Head: ~`60px` visible height (`80x76` cell)
  - Torso: ~`46px` visible height (`78x56` cell)
  - Legs + boots: `32px` hip-to-ground (`76x36` cell, boot soles at `y = 35..36`)
- During **Crouch (`S` / `ArrowDown`)**: `legs` stay planted cleanly while the upper body (`prop + arm + head + torso + crown`) slides straight down by `+20px` overlapping IN FRONT of `legs`, lowering collider height to `50%` so BOTH high projectiles AND horizontal enemy/boss pokes sail safely overhead!
