# POKKING POKSCRIPT v1 Story & MP4/WebM Syntax

Specification version: 1.0 | Revision: 2026-12-31.3

## Stage Dimensions, Coordinates & Walk Speed
| Aspect Preset | Canvas Size | Ground Line (`groundY`) | Safe Cast `x` Range | Walk Speed |
| --- | --- | --- | --- | --- |
| `16:9` (Landscape) | `1280 x 720` | `620` | `120 .. 1160` | `186 px/sec` (`6.2 px/tick @ 30fps`) |
| `9:16` (Vertical Shorts/Reels) | `720 x 1280` | `960` | `100 .. 620` | `186 px/sec` (auto-scaled to viewport) |

## Built-in Roster Character IDs
- `king_classic` (Classic POKKING, scale `1`): The original geometric cutout King using goker's exact 8-frame head, arm, torso, legs & crown artwork.
- `boss_basin` (The Tracksuit Keeper, scale `1.08`): Realm I Vault Keeper guarding the Black Barrel.
- `boss_dust` (The Olive Warden, scale `1.08`): Realm II Canyon Warden guarding the Iron Derrick.
- `boss_mist` (The Turban Sage, scale `1.08`): Realm III Mist Sage guarding the Strait Key.
- `boss_tropics` (The Gold-Tie Magnate, scale `1.08`): Realm IV Tropics Magnate guarding the Golden Banana.
- `boss_rivers` (The Crimson-Tie Chief, scale `1.08`): Realm V Bridge Chief guarding the Wax Decree.
- `boss_savanna` (The Emerald Elder, scale `1.08`): Realm VI Savanna Elder guarding the Flame Canister.
- `boss_quay` (The Silver-Hair Captain, scale `1.08`): Realm VII Quay Captain guarding the Cobalt Ingot.
- `boss_harbor` (The Harbor Admiral, scale `1.1`): Realm VIII Admiral guarding the final Anchor Charter.
- `foe_basin_a` (Red-Cap Runner, scale `1`): Velvet Basin street runner.
- `foe_basin_b` (Backpack Scout, scale `1`): Velvet Basin gold-tee scout.
- `foe_dust_a` (Scroll Courier, scale `1`): Dustlands hooded courier.
- `foe_dust_b` (Vest Lookout, scale `1`): Dustlands tactical lookout.
- `foe_mist_a` (Tote Scholar, scale `1`): Saffron Mist burgundy scholar.
- `foe_mist_b` (Specs Archivist, scale `1`): Saffron Mist bookish archivist.
- `foe_tropics_a` (Safari Tracker, scale `1`): Golden Tropics khaki tracker.
- `foe_tropics_b` (Raincoat Hiker, scale `1`): Golden Tropics yellow-coat hiker.
- `foe_rivers_a` (Wrench Mechanic, scale `1`): Twin Rivers overalls mechanic.
- `foe_rivers_b` (Blueprint Mason, scale `1`): Twin Rivers drafting mason.
- `foe_savanna_a` (Pattern Weaver, scale `1`): Emerald Savanna diamond-print weaver.
- `foe_savanna_b` (Radio DJ, scale `1`): Emerald Savanna boombox broadcaster.
- `foe_quay_a` (Teal-Shirt Sailor, scale `1`): Coral Quay dockhand sailor.
- `foe_quay_b` (Guitar Busker, scale `1`): Coral Quay strolling busker.
- `foe_harbor_a` (Lilac Traveler, scale `1`): Starlight Harbor coastal traveler.
- `foe_harbor_b` (Green-Badge Clerk, scale `1`): Starlight Harbor manifest clerk.
- `shadow_raider` (Shadow Raider, scale `1`): Rival realm patrol puppet built on the exact same seamless Bauhaus rig.
- `citadel_boss` (Citadel Warden, scale `1.12`): Armored Citadel boss (1.12x scale) wearing the stolen Royal Crown.
- `princess_nova` (Princess Nova, scale `1`): Playable heroine and Campaign v2 rescue target.
- `cyber_pigeon` (Cyber Pigeon, scale `1`): Proof that any wild AI-generated character slots right into POKKING in seconds.

## Valid `react` Emotions (Head Expressions)
`neutral`, `blink`, `talkHalf`, `talkWide`, `grin`, `surprised`, `angry`, `dizzy`

## Valid `emote` Actions (Arm/Body Emotes)
`none`, `point`, `wave`, `hurt`, `cheer`

## Valid Timed Beat Actions
`enter`, `walk`, `jump`, `poke`, `say`, `react`, `emote`, `turn`, `equip`, `defeat`, `collect`, `camera`, `wait`

## Valid Weapon IDs (`cast` `weapon:<id>`)
- `wooden_stick` — Wooden Stick (+0 DMG, +4px reach)
- `oak_stick` — Oak Stick (+1 DMG, +6px reach)
- `copper_pipe` — Copper Pipe (+1 DMG, +10px reach)
- `pine_branch` — Pine Branch (+1 DMG, +12px reach)
- `stone_mace` — Stone Mace (+2 DMG, +10px reach)
- `iron_crowbar` — Iron Crowbar (+2 DMG, +14px reach)
- `crimson_pike` — Crimson Pike (+2 DMG, +16px reach)
- `obsidian_halberd` — Obsidian Halberd (+3 DMG, +16px reach)
- `sacred_scepter` — Royal Sword (+3 DMG, +18px reach)

## Valid Boss Relic IDs (`defeat relic:<id>`)
- `relic_barrel` — Black Barrel (skyfall-meadow)
- `relic_derrick` — Iron Derrick (copper-canyon)
- `relic_key` — Strait Key (foggy-pinewoods)
- `relic_banana` — Golden Banana (amber-ruins)
- `relic_decree` — Wax Decree (iron-bridge)
- `relic_canister` — Flame Canister (crimson-wastes)
- `relic_ingot` — Cobalt Ingot (obsidian-gate)
- `relic_charter` — Anchor Charter (the-citadel)

## Syntax Reference
Write a short 10-to-20 second POKKING 2D cartoon skit using POKSCRIPT v1.
Output ONLY the plain POKSCRIPT text block.

Syntax:
title: Scene Title
aspect: 9:16   (or 16:9)
realm: skyfall-meadow   (options: skyfall-meadow, copper-canyon, foggy-pinewoods, amber-ruins, iron-bridge, crimson-wastes, obsidian-gate, the-citadel)

cast:
  hero: king_classic @ x:240 face:right crown:on weapon:sacred_scepter
  boss: boss_basin @ x:840 face:left
  (optional cast flags: x:<px> face:left|right scale:<num> prop:on|off crown:on|off weapon:<weaponId>)

Timed beats (seconds + actor + command):
  0.0s hero enter sky               (enter: sky | left | right)
  0.8s hero say "Hello!" 1.8s       (speech bubble + automatic mouth animation + optional audio:<url>)
  2.7s hero walk right 1.2s         (walk: left | right + duration)
  4.0s hero poke                    (signature forward poke!)
  4.1s boss react surprised 1.0s    (react emotions: neutral | blink | talkHalf | talkWide | grin | surprised | angry | dizzy)
  4.2s boss jump
  4.5s boss say "HEY!" 1.5s
  5.2s boss turn right              (turn: left | right)
  5.5s hero equip on                (equip: on | off)
  6.0s boss defeat relic:relic_barrel (defeat + optional relic:<relicId> drop)
  7.0s hero collect                 (collect dropped relic)
  7.4s hero emote cheer 1.2s        (emote: none | point | wave | hurt | cheer)
  7.4s camera shake 0.4s            (camera: shake <dur> | zoom <factor>)
  8.0s hero wait 0.5s

Skit idea: [DESCRIBE YOUR COMEDY SKIT OR STORY HERE]

## Voice Audio Sync Extension
Attach any reachable `.mp3`, `.wav`, or `.ogg` file to a `say` line so the speech bubble and mouth animation stay synced to the real audio duration (and record into MP4/WebM):

```text
0.8s hero say "They poked everything!" audio:https://example.com/line1.mp3
```

## Available Realms & Signature Dropped Tools
- `skyfall-meadow` (Realm tool drop: Oak Stick, +1 DMG, +6px reach)
- `copper-canyon` (Realm tool drop: Copper Pipe, +1 DMG, +10px reach)
- `foggy-pinewoods` (Realm tool drop: Pine Branch, +1 DMG, +12px reach)
- `amber-ruins` (Realm tool drop: Stone Mace, +2 DMG, +10px reach)
- `iron-bridge` (Realm tool drop: Iron Crowbar, +2 DMG, +14px reach)
- `crimson-wastes` (Realm tool drop: Crimson Pike, +2 DMG, +16px reach)
- `obsidian-gate` (Realm tool drop: Obsidian Halberd, +3 DMG, +16px reach)
- `the-citadel` (Realm tool drop: Royal Sword, +3 DMG, +18px reach)
