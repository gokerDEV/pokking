/**
 * Machine-readable JSON Schema (Draft 2020-12) for POKKING Character Packs (.pok.json v1)
 * and canonical blank character template generator.
 *
 * Single source of truth shared by `@goker/game`, `@goker/game/mcp`, and
 * `https://pokking.com/schemas/character.v1.schema.json`.
 */

import type { PartSlot, PuppetSpec } from "../types";
import { PUPPET_LAYER_ORDER } from "./rig";
import { PART_FRAME_LABELS, buildPartGuideSvg } from "./svg-builder";

export const CHARACTER_V1_SCHEMA_ID =
  "https://pokking.com/schemas/character.v1.schema.json";

export const CANONICAL_SOCKETS = {
  neck: { x: 40, y: 13.5 },
  shoulder: { x: 64, y: 28 },
  hip: { x: 38, y: 46 },
  hand: { x: 60, y: 27 },
} as const;

export const CANONICAL_PART_DIMS: Record<
  PartSlot,
  { frames: number; frameWidth: number; frameHeight: number; pivot: { x: number; y: number } }
> = {
  head: { frames: 8, frameWidth: 80, frameHeight: 76, pivot: { x: 34, y: 59 } },
  torso: { frames: 8, frameWidth: 78, frameHeight: 56, pivot: { x: 39, y: 28 } },
  legs: { frames: 8, frameWidth: 76, frameHeight: 36, pivot: { x: 32, y: 4 } },
  arm: { frames: 8, frameWidth: 92, frameHeight: 52, pivot: { x: 12, y: 28 } },
  prop: { frames: 1, frameWidth: 64, frameHeight: 28, pivot: { x: 2, y: 14 } },
};

const point2DSchema = {
  type: "object",
  required: ["x", "y"],
  additionalProperties: false,
  properties: {
    x: { type: "number", description: "Horizontal coordinate in logical design pixels (origin: top-left)." },
    y: { type: "number", description: "Vertical coordinate in logical design pixels (origin: top-left)." },
  },
} as const;

function buildPartSchema(slot: PartSlot) {
  const def = CANONICAL_PART_DIMS[slot];
  return {
    type: "object",
    required: ["src", "frames", "frameWidth", "frameHeight", "pivot"],
    additionalProperties: false,
    description: `Modular ${slot} strip (${PART_FRAME_LABELS[slot].join(", ")}).`,
    properties: {
      src: {
        type: "string",
        minLength: 1,
        description:
          "Inside .pok.zip: relative path such as 'sheets/" +
          slot +
          ".svg' or 'sheets/" +
          slot +
          ".png'. Inside standalone .pok.json: inline 'data:image/svg+xml;utf8,...', 'data:image/png;base64,...', or absolute HTTPS URL.",
      },
      frames:
        slot === "prop"
          ? {
              const: 1,
              default: 1,
              description: "Props are static single-frame assets (frames must be 1).",
            }
          : {
              type: "integer",
              enum: [1, 8],
              default: def.frames,
              description:
                "Number of equal-width horizontal cells in the strip. 1 = static frame (engine applies procedural bob/tilt + synthetic mouth on head), 8 = full animated strip (naturalWidth / frames : naturalHeight must match frameWidth : frameHeight).",
            },
      frameWidth: {
        type: "number",
        minimum: 8,
        maximum: 512,
        default: def.frameWidth,
        description: "Logical width of a single frame cell in puppet design pixels.",
      },
      frameHeight: {
        type: "number",
        minimum: 8,
        maximum: 512,
        default: def.frameHeight,
        description: "Logical height of a single frame cell in puppet design pixels.",
      },
      pivot: {
        ...point2DSchema,
        default: def.pivot,
        description:
          "Anchor pivot inside a single frame (top-left origin) that locks onto the parent socket.",
      },
      offset: {
        ...point2DSchema,
        default: { x: 0, y: 0 },
        description: "Optional fine-tuning pixel nudge applied after socket mounting.",
      },
      scale: {
        type: "number",
        minimum: 0.4,
        maximum: 2.5,
        default: 1,
        description: "Optional per-part scale multiplier.",
      },
    },
  };
}

export const CHARACTER_V1_JSON_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: CHARACTER_V1_SCHEMA_ID,
  title: "POKKING Character Manifest (v1)",
  description:
    "Canonical character manifest used by @goker/game and POKKING. Works both as a standalone .pok.json (with inline data:image/* URIs) and as character.json inside a .pok.zip archive (with relative sheets/*.svg or sheets/*.png paths). Canonical Z-order back-to-front: " +
    PUPPET_LAYER_ORDER.join(" -> ") +
    ".",
  type: "object",
  required: ["schemaVersion", "id", "name", "collider", "sockets", "parts"],
  additionalProperties: false,
  properties: {
    schemaVersion: {
      const: 1,
      description: "Must be integer 1 for POKKING v1 manifests.",
    },
    id: {
      type: "string",
      pattern: "^[a-zA-Z0-9_-]{1,64}$",
      description: "Unique slug used in POKSCRIPT casts and roster storage (e.g. 'chef_pigeon').",
    },
    name: {
      type: "string",
      minLength: 1,
      maxLength: 80,
      description: "Human-readable display name.",
    },
    author: {
      type: "string",
      maxLength: 80,
      description: "Optional creator handle.",
    },
    description: {
      type: "string",
      maxLength: 280,
      description: "Optional short character pitch.",
    },
    scale: {
      type: "number",
      minimum: 0.35,
      maximum: 3.0,
      default: 1,
      description: "Overall puppet scale multiplier (1.0 standard hero/enemy, ~1.32 boss).",
    },
    collider: {
      type: "object",
      required: ["width", "height"],
      additionalProperties: false,
      default: { width: 72, height: 122 },
      description: "Logical physics bounding box centered horizontally at feet (0, 0).",
      properties: {
        width: { type: "number", minimum: 24, maximum: 220, default: 72 },
        height: { type: "number", minimum: 48, maximum: 280, default: 122 },
      },
    },
    pokeReach: {
      type: "number",
      minimum: 20,
      maximum: 160,
      default: 56,
      description: "Active horizontal poke hitbox extension beyond the front collider edge.",
    },
    sockets: {
      type: "object",
      required: ["neck", "shoulder", "hip", "hand"],
      additionalProperties: false,
      default: CANONICAL_SOCKETS,
      description:
        "Attachment coordinates. neck, shoulder, and hip are in TORSO single-frame coordinates (top-left 0,0). hand is in ARM single-frame coordinates (top-left 0,0).",
      properties: {
        neck: {
          ...point2DSchema,
          default: CANONICAL_SOCKETS.neck,
          description: "Torso-local anchor where head.pivot attaches.",
        },
        shoulder: {
          ...point2DSchema,
          default: CANONICAL_SOCKETS.shoulder,
          description: "Torso-local anchor where arm.pivot attaches (arm renders BEHIND torso).",
        },
        hip: {
          ...point2DSchema,
          default: CANONICAL_SOCKETS.hip,
          description: "Torso-local anchor where legs.pivot attaches.",
        },
        hand: {
          ...point2DSchema,
          default: CANONICAL_SOCKETS.hand,
          description: "Arm-local anchor where prop.pivot (or picked-up realm weapon) attaches.",
        },
      },
    },
    parts: {
      type: "object",
      required: ["head", "torso", "legs", "arm"],
      additionalProperties: false,
      properties: {
        head: buildPartSchema("head"),
        torso: buildPartSchema("torso"),
        legs: buildPartSchema("legs"),
        arm: buildPartSchema("arm"),
        prop: buildPartSchema("prop"),
      },
    },
  },
} as const;

/**
 * Returns a clean, ready-to-fill character template manifest plus guide SVGs
 * for every anatomical part.
 */
export function getCharacterTemplate(options?: {
  id?: string;
  name?: string;
  format?: "svg" | "png";
}): {
  manifest: PuppetSpec;
  layerOrder: readonly string[];
  frameLabels: Record<PartSlot, string[]>;
  guides: Record<PartSlot, string>;
} {
  const ext = options?.format ?? "svg";
  const manifest: PuppetSpec = {
    schemaVersion: 1,
    id: options?.id ?? "my_character",
    name: options?.name ?? "My Character",
    author: "creator",
    description: "Custom POKKING character built on the canonical 4+1 modular rig.",
    scale: 1,
    collider: { width: 72, height: 122 },
    pokeReach: 56,
    sockets: {
      neck: { ...CANONICAL_SOCKETS.neck },
      shoulder: { ...CANONICAL_SOCKETS.shoulder },
      hip: { ...CANONICAL_SOCKETS.hip },
      hand: { ...CANONICAL_SOCKETS.hand },
    },
    parts: {
      head: { src: `sheets/head.${ext}`, ...CANONICAL_PART_DIMS.head },
      torso: { src: `sheets/torso.${ext}`, ...CANONICAL_PART_DIMS.torso },
      legs: { src: `sheets/legs.${ext}`, ...CANONICAL_PART_DIMS.legs },
      arm: { src: `sheets/arm.${ext}`, ...CANONICAL_PART_DIMS.arm },
      prop: { src: `sheets/prop.${ext}`, ...CANONICAL_PART_DIMS.prop },
    },
  };

  return {
    manifest,
    layerOrder: PUPPET_LAYER_ORDER,
    frameLabels: PART_FRAME_LABELS,
    guides: {
      head: buildPartGuideSvg("head"),
      torso: buildPartGuideSvg("torso"),
      legs: buildPartGuideSvg("legs"),
      arm: buildPartGuideSvg("arm"),
      prop: buildPartGuideSvg("prop"),
    },
  };
}
