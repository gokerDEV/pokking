# POKKING Character Anatomy & Assembly Specification (v1)

Visual Reference:
- Assembly Blueprint PNG: https://pokking.com/guides/assembly.png
- Assembled Character Preview PNG: https://pokking.com/packs/king_classic/preview.png
- Animation Contact Sheet PNG: https://pokking.com/packs/king_classic/animation-sheet.png

## 1. Coordinate Systems
- **Per-Frame Coordinates:** Every sprite part's `pivot` and `sockets` use **top-left `(0, 0)`** inside a **single frame cell** (NOT the full 8-frame strip width!). `+X` goes right, `+Y` goes down.
- **Puppet World Origin:** The assembled character's origin is **feet-center `(0, 0)`** on the ground line.
- **Left-Facing Flip Transform:** Every sprite sheet MUST be drawn **facing RIGHT (`+X`)**. When walking or facing left, the engine mirrors the entire rig horizontally around feet-center using `ctx.scale(-1, 1)`.

## 2. Canonical Z-Order (Back to Front)
Exact render order in `@goker/game` (`PUPPET_LAYER_ORDER`):

| Layer | Part | Attachment & Reason |
| --- | --- | --- |
| 1 (Back) | `legs` | Grounded at `y = 0`, `legs.pivot` locks to `torso.sockets.hip`. |
| 2 | `prop` | Mounted at `arm.sockets.hand` (also holds picked-up realm weapons). |
| 3 | `arm` | **DRAWN BEHIND TORSO!** Represents the far/left poking arm mounted at `torso.sockets.shoulder`, so the foreground pocketed right arm on `torso` never creates a double-right-arm overlap. |
| 4 | `torso` | Core body root; its near shoulder cleanly hides the seam of `arm`. |
| 5 (Front) | `head` | Mounted at `torso.sockets.neck` in front of the collar. |

## 3. Exact Numeric Socket & Pivot Coordinates

| Part | Strip Frames | Single Frame Size | Full 8-Frame Sheet | Pivot (Local Frame) | Parent Socket |
| --- | --- | --- | --- | --- | --- |
| `head` | `1` or `8` | `80 x 76` | `640 x 76` | `{ x: 40, y: 66 }` | `torso.sockets.neck = { x: 40, y: 8 }` |
| `torso` | `1` or `8` | `78 x 56` | `624 x 56` | `{ x: 39, y: 28 }` | Root (pivots around `hip`) |
| `legs` | `1` or `8` | `76 x 36` | `608 x 36` | `{ x: 38, y: 6 }` | `torso.sockets.hip = { x: 38, y: 46 }` |
| `arm` | `1` or `8` | `92 x 52` | `736 x 52` | `{ x: 14, y: 28 }` | `torso.sockets.shoulder = { x: 52, y: 20 }` |
| `prop` | `1` (optional) | `64 x 28` | `64 x 28` | `{ x: 10, y: 14 }` | `arm.sockets.hand = { x: 64, y: 24 }` |

## 4. Physics Collider & Crouch Transform
- Standard standing collider: `{ width: 72, height: 122 }` (measured upward from feet-center).
- During **Crouch (`S` / `ArrowDown`)**: upper body shifts down by `+18px`, torso leans `+0.14 rad`, legs squash vertically to `0.72x`, and active collider height drops to `56%` so high projectiles pass safely overhead.
- Anchor Locking Rule: Every frame of a part MUST keep its joint pixel (`neck`, `shoulder`, `hip`, `hand`) at the exact same pixel coordinate across all 8 cells so the head never detaches during walk or talk!
