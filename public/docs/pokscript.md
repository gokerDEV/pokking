# POKKING POKSCRIPT v1 Story & WebM Syntax

Specification version: 1.0 | Revision: 2026-12-31

## Stage Dimensions, Coordinates & Walk Speed
| Aspect Preset | Canvas Size | Ground Line (`groundY`) | Safe Cast `x` Range | Walk Speed |
| --- | --- | --- | --- | --- |
| `16:9` (Landscape) | `1280 x 720` | `620` | `120 .. 1160` | `186 px/sec` (`6.2 px/tick @ 30fps`) |
| `9:16` (Vertical Shorts/Reels) | `720 x 1280` | `960` | `100 .. 620` | `186 px/sec` (`6.2 px/tick @ 30fps`) |

## Built-in Roster Character IDs
- `king_classic` (Classic POKKING, scale `1`): The original geometric cutout King faithfully built from goker's vector artwork with 8-frame expressions and handle-free sword mount.
- `shadow_raider` (Shadow Raider, scale `1`): Rival realm patrol puppet built on the exact same seamless Bauhaus rig.
- `citadel_boss` (Citadel Warden, scale `1.28`): Armored Citadel boss (1.28x scale) wearing the stolen Royal Crown.
- `princess_nova` (Princess Nova, scale `1`): Playable heroine and Campaign v2 rescue target.
- `cyber_pigeon` (Cyber Pigeon, scale `1`): Proof that any wild AI-generated character slots right into POKKING in seconds.

## Syntax Reference
Write a short 10-to-20 second POKKING 2D cartoon skit using POKSCRIPT v1.
Output ONLY the plain POKSCRIPT text block.

Syntax:
title: Scene Title
aspect: 9:16   (or 16:9)
realm: skyfall-meadow   (options: skyfall-meadow, copper-canyon, foggy-pinewoods, amber-ruins, iron-bridge, crimson-wastes, obsidian-gate, the-citadel)

cast:
  hero: king_classic @ x:200 face:right
  rival: shadow_raider @ x:520 face:left

Timed beats (seconds + actor + command):
  0.0s hero enter sky          (enter: sky | left | right)
  0.8s hero say "Hello!" 1.8s  (speech bubble + automatic mouth animation)
  2.7s hero walk right 1.2s    (walk: left | right + duration)
  4.0s hero poke               (signature forward poke!)
  4.1s rival react surprised 1.0s  (react: neutral|grin|surprised|angry|dizzy)
  4.2s rival jump
  4.5s rival say "HEY!" 1.5s
  6.0s hero emote cheer 1.2s   (emote: point|wave|hurt|cheer)
  6.0s camera shake 0.4s       (camera: shake <dur> | zoom <factor>)

Skit idea: [DESCRIBE YOUR COMEDY SKIT OR STORY HERE]

## Voice Audio Sync Extension
Attach any reachable `.mp3`, `.wav`, or `.ogg` file to a `say` line so the speech bubble and mouth animation stay synced to the real audio duration (and record into WebM):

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
