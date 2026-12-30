# POKKING POKSCRIPT v1 Story & WebM Syntax

Write a short 10-to-20 second Pokking 2D cartoon skit using POKSCRIPT v1.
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
Attach any reachable `.mp3`, `.wav`, or `.ogg` file to a `say` line and the speech bubble + mouth animation stay synced to the real audio duration (and record into the WebM export!):

```text
0.8s hero say "They poked everything!" audio:https://example.com/line1.mp3
```

## Available Realms & Signature Weapons
- `skyfall-meadow` (Realm tool: Oak Stick, +1 DMG, +8px reach)
- `copper-canyon` (Realm tool: Copper Pipe, +1 DMG, +12px reach)
- `foggy-pinewoods` (Realm tool: Pine Branch, +1 DMG, +14px reach)
- `amber-ruins` (Realm tool: Stone Mace, +2 DMG, +12px reach)
- `iron-bridge` (Realm tool: Iron Crowbar, +2 DMG, +16px reach)
- `crimson-wastes` (Realm tool: Crimson Pike, +2 DMG, +20px reach)
- `obsidian-gate` (Realm tool: Obsidian Halberd, +3 DMG, +20px reach)
- `the-citadel` (Realm tool: Sacred Scepter, +3 DMG, +24px reach)
