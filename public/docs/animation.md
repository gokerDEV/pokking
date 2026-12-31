# POKKING Animation Continuity & Combat Rules (v1.0)

Reference Contact Sheet: https://pokking.com/packs/king_classic/animation-sheet.png

## 1. Frame Continuity Rules
- **Frames are NOT independent character illustrations.** Every cell in a strip is a controlled pose delta of the exact same puppet.
- **Head (frames 0-7):** Keep head contour, hair, and neck bottom locked around `parts.head.pivot = { x: 34, y: 59 }`. Change ONLY eyes, eyebrows, and mouth (plus subtle `-10 deg` tilt on `7:dizzy`).
- **Torso & Legs Walk Sync (frames 0-7):** `legs` cycles smoothly through six stride frames (`1..6`) while `torso` frames `1..6` advance on the **same `walkPhase` counter**. Keep torso sway subtle (`+-1.8px`) while legs complete a clean alternating heel-toe stride loop with grounded soles touching `y = 32..35` inside the `76x36` cell.
- **Jump & Crouch:**
  - **Jump:** `legs` frame `7:jump` points both boot toes cleanly downward (engine also tilts `legs` `+0.18 rad` clockwise and tucks `legs` `-3.5px` behind torso so there is zero hip gap in mid-air).
  - **Crouch (`S` / `ArrowDown`):** `legs` stay planted cleanly with **no vertical squash** while the upper body (`prop + arm + head + torso + crown`) slides straight down by `+20px` overlapping IN FRONT OF `legs`.

## 2. Single-Frame (`frames: 1`) Fallback Behavior
When a part declares `frames: 1`:
- Engine always renders frame `0` and adds procedural motion automatically:
  - Breathing bob (`idle`), bounce + sway (`walk`), and recoil tilt (`hurt`).
  - On a 1-frame `head`, talking automatically draws an animated cartoon mouth overlay near the front jaw (`syntheticMouthOpen`).
- For full quality, provide 8 frames for `head`, `legs`, and `arm` (and 1 or 8 frames for `torso`). `prop` is always 1 frame (`const: 1`).

## 3. POKE Attack Timing & Reach
- Total poke duration: `12 ticks` at `30 FPS` (`0.40s`).
  - `progress 0.00..0.34`: Frame `1:windup` (`armThrustX = -2px` on 8-frame arms; `-6px` on 1-frame arms).
  - `progress 0.34..0.72`: Frame `2:POKE!` (`armThrustX = +3px` on 8-frame arms so sleeves never detach from shoulder; `+16px` on 1-frame arms; **active hitbox window**).
  - `progress 0.72..1.00`: Frame `3:recoil` (`armThrustX = 0px` on 8-frame arms; `+4px` on 1-frame arms).
- Maximum finger extension on `arm` frame `2` should reach `x = 84..90` inside the `92x52` cell without clipping past `x = 92`.
- Base active poke hitbox extends `pokeReach` (`56px`) forward from the front collider edge, plus any picked-up realm weapon's `bonusReach` (`+8px` to `+24px`).

## 4. Shared THROW & CELEBRATE Poses

- Both bosses and ranged enemies use an explicit throw attack mode, distinct from melee poke.
- Throw ticks 12..8: raised arm frame 5 (windup). A held projectile follows the hand anchor.
- Tick 7: frame 4 (release); spawn one projectile from the world-space hand socket. No melee hitbox is active.
- Ticks 6..4: release; ticks 3..1: frame 3 (recovery), then frame 0 (idle).
- Frame 7: raised celebration pose, held for the emote duration; no projectile is spawned.
- Legs frame 0 is idle; frames 1–6 are looping stride poses; frame 7 is reserved for jump.
- The original 24 realm cast PNGs are the art sources. `bun run build:cast` rebuilds their animation strips and measured socket metadata.
