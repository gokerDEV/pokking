# POKKING Animation Continuity & Combat Rules (v1.0)

Reference Contact Sheet: https://pokking.com/packs/king_classic/animation-sheet.png

## 1. Frame Continuity Rules
- **Frames are NOT independent character illustrations.** Every cell in a strip is a controlled pose delta of the exact same puppet.
- **Head (frames 0-7):** Keep head contour, hair, and neck bottom locked around `parts.head.pivot = { x: 40, y: 66 }`. Change ONLY eyes, eyebrows, and mouth (plus subtle `-10 deg` tilt on `7:dizzy`).
- **Torso & Legs Walk Sync (frames 1-6):** `torso` frames `1..6` and `legs` frames `1..6` advance on the **exact same `walkPhase` counter**. Keep torso sway subtle (`+-2.5px`) while legs complete a clean alternating stride loop with grounded feet touching `y = 32..35` inside the `76x36` cell.
- **Jump & Crouch:** `legs` frame `7:jump` tucks boots up cleanly. During crouch (`S` / `ArrowDown`), the engine squashes `legs` vertically (`0.72x`) and drops the upper body by `+18px`.

## 2. Single-Frame (`frames: 1`) Fallback Behavior
When a part declares `frames: 1`:
- Engine always renders frame `0` and adds procedural motion automatically:
  - Breathing bob (`idle`), bounce + sway (`walk`), and recoil tilt (`hurt`).
  - On a 1-frame `head`, talking automatically draws an animated cartoon mouth overlay near the front jaw (`syntheticMouthOpen`).
- For full quality, provide 8 frames for `head`, `legs`, and `arm` (and 1 or 8 frames for `torso`). `prop` is always 1 frame (`const: 1`).

## 3. POKE Attack Timing & Reach
- Total poke duration: `12 ticks` at `30 FPS` (`0.40s`).
  - `progress 0.00..0.25`: Frame `1:windup` (`armThrustX = -6px`).
  - `progress 0.25..0.72`: Frame `2:POKE!` (`armThrustX = +18px`, **active hitbox window**).
  - `progress 0.72..1.00`: Frame `3:recoil` (`armThrustX = +5px`).
- Maximum finger extension on `arm` frame `2` should reach `x = 84..90` inside the `92x52` cell without clipping past `x = 92`.
- Base active poke hitbox extends `pokeReach` (`56px`) forward from the front collider edge, plus any picked-up realm weapon's `bonusReach` (`+8px` to `+24px`).
