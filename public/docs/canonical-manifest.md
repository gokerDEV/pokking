# POKKING Canonical Character Manifest (`king_classic`)

Specification version: 1.0 | Revision: 2026-12-31.2
Machine-readable JSON Schema: https://pokking.com/schemas/character.v1.schema.json
Direct Manifest JSON: https://pokking.com/packs/king_classic/character.json
Downloadable Pack (.pok.zip): https://pokking.com/packs/king_classic/king_classic.pok.zip

## `.pok.zip` vs `.pok.json` Format Difference

| Format | Best For | How Assets Are Stored |
| --- | --- | --- |
| **`.pok.zip`** (Primary Deliverable) | AI chats with file export, sharing, Character Lab drag-and-drop | Standard ZIP with **Required:** `character.json` at the ZIP root + `sheets/{head,torso,legs,arm}.{svg|png}` (and `sheets/prop.{svg|png}` if `parts.prop` is declared). **Optional:** `preview.svg` / `preview.png`, `animation-sheet.png`, `guides/*`, `AI-INSTRUCTIONS.md`. (Importer also tolerates a single top-level wrapper folder.) |
| **`.pok.json`** (Fallback Deliverable) | Chat runtimes without ZIP file creation | Single JSON file where every `parts.<slot>.src` is an inline `data:image/svg+xml;utf8,...` (with `#` encoded as `%23`) or `data:image/png;base64,...` URI. |

## Two-Stage Validation Model
1. **Stage 1 (Syntax & Schema):** Validate `character.json` against `https://pokking.com/schemas/character.v1.schema.json` (required fields, types, enums, scale limits, `prop.frames === 1`).
2. **Stage 2 (Geometric & Asset Integrity):** Run `validate_character` / `importCharacterPackZip` from `@goker/game` to verify every `pivot` is inside `[0..frameWidth, 0..frameHeight]`, every `sockets.*` coordinate is inside its host frame bounds, every relative `sheets/*` asset exists inside the ZIP, and the assembled `render_character` preview aligns visually.

## Canonical `character.json` (`king_classic`)

```json
{
  "schemaVersion": 1,
  "id": "king_classic",
  "name": "Classic POKKING",
  "author": "goker",
  "description": "The original geometric cutout King using goker's exact 8-frame head, arm, torso, legs & crown artwork.",
  "scale": 1,
  "collider": {
    "width": 72,
    "height": 122
  },
  "pokeReach": 56,
  "sockets": {
    "neck": {
      "x": 40,
      "y": 13.5
    },
    "shoulder": {
      "x": 64,
      "y": 28
    },
    "hip": {
      "x": 38,
      "y": 46
    },
    "hand": {
      "x": 60,
      "y": 27
    }
  },
  "parts": {
    "head": {
      "src": "sheets/head.svg",
      "frames": 8,
      "frameWidth": 80,
      "frameHeight": 76,
      "pivot": {
        "x": 34,
        "y": 59
      }
    },
    "torso": {
      "src": "sheets/torso.svg",
      "frames": 8,
      "frameWidth": 78,
      "frameHeight": 56,
      "pivot": {
        "x": 39,
        "y": 28
      }
    },
    "legs": {
      "src": "sheets/legs.svg",
      "frames": 8,
      "frameWidth": 76,
      "frameHeight": 36,
      "pivot": {
        "x": 32,
        "y": 4
      }
    },
    "arm": {
      "src": "sheets/arm.svg",
      "frames": 8,
      "frameWidth": 92,
      "frameHeight": 52,
      "pivot": {
        "x": 12,
        "y": 28
      }
    },
    "prop": {
      "src": "sheets/prop.svg",
      "frames": 1,
      "frameWidth": 64,
      "frameHeight": 28,
      "pivot": {
        "x": 2,
        "y": 14
      }
    }
  }
}
```
