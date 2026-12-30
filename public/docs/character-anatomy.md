# POKKING Character Anatomy & Assembly Specification (v1.0)

Specification version: 1.0 | Revision: 2026-12-31

Visual Reference:
- Assembly Blueprint PNG: https://pokking.com/guides/assembly.png
- Assembled Character Preview PNG: https://pokking.com/packs/king_classic/preview.png
- Animation Contact Sheet PNG: https://pokking.com/packs/king_classic/animation-sheet.png

## 1. Coordinate Systems & Ground Line
- **Per-Frame Coordinates:** Every `parts.<slot>.pivot` and root-level `sockets.<name>` uses **top-left `(0, 0)`** inside a **single frame cell** (NOT the full 8-frame strip width). `+X` goes right, `+Y` goes down.
- **Puppet World Origin & Exact Ground Line:** The assembled puppet's world origin is **feet-center `(0, 0)`** on the ground line.
  - Engine formula: `legsBottomFromHip = (parts.legs.frameHeight - parts.legs.pivot.y) * (parts.legs.scale ?? 1)`.
  - With canonical `legs` (`frameHeight = 36`, `pivot.y = 6`), `y = 36` (bottom edge of the `76x36` frame) sits **exactly on world ground `y = 0`**.
  - Draw standing boot soles along `y = 32..35` (so a 3px cream outline reaches `y = 36` cleanly without clipping or floating).
- **Torso Pivot vs Upper-Body Hip Rotation:**
  - `parts.torso.pivot = { x: 39, y: 28 }` is the local image draw anchor of the torso sprite itself.
  - The entire upper-body group (`prop`, `arm`, `torso`, `head`) is translated to `sockets.hip = { x: 38, y: 46 }` and rotates gently around that hip pivot (`torsoTiltRad`) during walk, poke, crouch, and hurt.
- **Left-Facing Flip Transform:** Every sprite sheet MUST face **RIGHT (`+X`)**. When moving left, the engine mirrors the entire rig horizontally around feet-center using `ctx.scale(-1, 1)`.

## 2. Canonical Z-Order (Back to Front)
Exact render order in `@goker/game` (`PUPPET_LAYER_ORDER`):

| Layer | Part | Attachment & Reason |
| --- | --- | --- |
| 1 (Back) | `legs` | Grounded at world `y = 0`; `parts.legs.pivot` locks onto `sockets.hip`. |
| 2 | `prop` | Mounted at `sockets.hand` (also renders picked-up realm weapons). |
| 3 | `arm` | **DRAWN BEHIND TORSO!** Represents the far/left poking arm mounted at `sockets.shoulder`, so the foreground pocketed right arm on `torso` never creates a double-right-arm overlap. |
| 4 | `torso` | Core body root; its foreground shoulder hides the seam of `arm`. |
| 5 (Front) | `head` | Mounted at `sockets.neck` in front of the collar. (Royal Crown in Campaign v2 draws on top of head.) |

## 3. Exact Numeric Manifest Properties, Pivots & Sockets

Note the distinction between **JSON property path** (all `sockets.*` live at manifest root!) and **coordinate space** (which part's single-frame pixel space the coordinate is measured in):

| Part / Socket | JSON Property Path | Coordinate Space | Canonical Value |
| --- | --- | --- | --- |
| Head pivot | `parts.head.pivot` | `head` frame (`80x76`) | `{ "x": 40, "y": 66 }` |
| Torso pivot | `parts.torso.pivot` | `torso` frame (`78x56`) | `{ "x": 39, "y": 28 }` |
| Legs pivot | `parts.legs.pivot` | `legs` frame (`76x36`) | `{ "x": 38, "y": 6 }` |
| Arm pivot | `parts.arm.pivot` | `arm` frame (`92x52`) | `{ "x": 14, "y": 28 }` |
| Prop pivot | `parts.prop.pivot` | `prop` frame (`64x28`) | `{ "x": 10, "y": 14 }` |
| Neck socket | `sockets.neck` | `torso` frame (`78x56`) | `{ "x": 40, "y": 8 }` |
| Shoulder socket | `sockets.shoulder` | `torso` frame (`78x56`) | `{ "x": 52, "y": 20 }` |
| Hip socket | `sockets.hip` | `torso` frame (`78x56`) | `{ "x": 38, "y": 46 }` |
| Hand socket | `sockets.hand` | `arm` frame (`92x52`) | `{ "x": 64, "y": 24 }` |

## 4. Hand Socket Semantics (`sockets.hand`)
- `sockets.hand = { x: 64, y: 24 }` is the single static hand-grip anchor in `arm` frame space used to mount `prop` or picked-up realm weapons.
- During gameplay, the engine automatically translates any attached weapon by procedural `armThrustX` (`-6px` windup, `+18px` poke extend, `+5px` recoil) and `armLiftY` (`wave` / `cheer`).
- Therefore, in `arm` frames `0..3` (idle, windup, poke, recoil), keep the fist/grip aligned horizontally near `y = 24..30` (with the pointing finger extending to `x = 84..90` on frame `2:POKE!`, strictly `< 92`). In `5:wave` and `7:cheer`, the arm naturally raises inside the `92x52` frame while weapons are hidden or lifted with `armLiftY`.

## 5. Physics Collider & Crouch Transform
- Standing collider: `{ "width": 72, "height": 122 }` (measured upward from feet-center `y = 0`).
- Pixel proportions (overlapping cleanly at neck and hip joints to total `122px` tall):
  - Head: ~`64px` visible height (`80x76` cell)
  - Torso: ~`46px` visible height (`78x56` cell)
  - Legs + boots: `30px` hip-to-ground (`76x36` cell)
- During **Crouch (`S` / `ArrowDown`)**: upper body shifts down by `+18px`, torso leans `+0.14 rad`, legs squash vertically to `0.72x`, and active collider height drops to `56%` so high projectiles pass safely overhead.
