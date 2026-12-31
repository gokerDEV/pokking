/**
 * Strict .pok.json Character Pack Validator & Normalizer (Stage 2 Geometric & Semantic Validation).
 * Gives clear, actionable diagnostics for both humans and AI chats.
 */

import type { PartModuleSpec, Point2D, PuppetSpec } from "../types";

export interface ValidationResult<T> {
  ok: boolean;
  value?: T;
  errors: string[];
  warnings?: string[];
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parsePoint(v: unknown, label: string, errors: string[]): Point2D {
  if (!isObject(v)) {
    errors.push(`${label} must be an object { x, y }`);
    return { x: 0, y: 0 };
  }
  const x = Number(v.x);
  const y = Number(v.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    errors.push(`${label}.x and ${label}.y must be finite numbers`);
    return { x: 0, y: 0 };
  }
  return { x, y };
}

function checkPointInBounds(
  pt: Point2D,
  maxW: number,
  maxH: number,
  label: string,
  errors: string[],
): void {
  if (pt.x < 0 || pt.x > maxW || pt.y < 0 || pt.y > maxH) {
    errors.push(
      `${label} (${pt.x}, ${pt.y}) is outside frame bounds [0..${maxW}, 0..${maxH}]`,
    );
  }
}

function parsePart(
  v: unknown,
  slot: string,
  errors: string[],
  warnings: string[],
): PartModuleSpec | null {
  if (!isObject(v)) {
    errors.push(`parts.${slot} must be an object`);
    return null;
  }
  const src = typeof v.src === "string" ? v.src.trim() : "";
  if (
    !src ||
    !(
      src.startsWith("data:image/") ||
      src.startsWith("/") ||
      src.startsWith("https://") ||
      src.startsWith("http://")
    )
  ) {
    errors.push(
      `parts.${slot}.src must be a data:image/... URI, relative path (/...), or http(s) URL`,
    );
  }
  const frames = Math.max(1, Math.round(Number(v.frames ?? 1)));
  if (slot === "prop" && frames !== 1) {
    warnings.push(`parts.prop.frames should be 1 (received ${frames})`);
  } else if (slot !== "prop" && frames !== 1 && frames !== 8) {
    warnings.push(
      `parts.${slot}.frames is ${frames}; canonical engine strips use 1 or 8 frames`,
    );
  }

  const frameWidth = Number(v.frameWidth);
  const frameHeight = Number(v.frameHeight);
  if (!Number.isFinite(frameWidth) || frameWidth < 8 || frameWidth > 1024) {
    errors.push(`parts.${slot}.frameWidth must be between 8 and 1024`);
  }
  if (!Number.isFinite(frameHeight) || frameHeight < 8 || frameHeight > 1024) {
    errors.push(`parts.${slot}.frameHeight must be between 8 and 1024`);
  }
  const pivot = parsePoint(v.pivot, `parts.${slot}.pivot`, errors);
  if (Number.isFinite(frameWidth) && Number.isFinite(frameHeight)) {
    checkPointInBounds(
      pivot,
      frameWidth,
      frameHeight,
      `parts.${slot}.pivot`,
      errors,
    );
  }

  const offset =
    v.offset !== undefined
      ? parsePoint(v.offset, `parts.${slot}.offset`, errors)
      : undefined;
  const scale =
    v.scale !== undefined
      ? Math.max(0.2, Math.min(4, Number(v.scale)))
      : undefined;

  return {
    src,
    frames,
    frameWidth,
    frameHeight,
    pivot,
    ...(offset ? { offset } : {}),
    ...(scale && Number.isFinite(scale) ? { scale } : {}),
  };
}

/**
 * Validates raw JSON string or parsed object against the POKKING PuppetSpec v1 contract,
 * including Stage 2 geometric bounds checks for pivots and sockets.
 */
export function validatePuppetSpec(
  input: string | unknown,
): ValidationResult<PuppetSpec> {
  const errors: string[] = [];
  const warnings: string[] = [];
  let raw: unknown = input;

  if (typeof input === "string") {
    const trimmed = input
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    try {
      raw = JSON.parse(trimmed);
    } catch (err) {
      return {
        ok: false,
        errors: [
          `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
        ],
      };
    }
  }

  if (!isObject(raw)) {
    return { ok: false, errors: ["Root value must be a JSON object"] };
  }

  const id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim().replace(/[^a-zA-Z0-9_-]/g, "_")
      : "custom_puppet";
  const name =
    typeof raw.name === "string" && raw.name.trim()
      ? raw.name.trim().slice(0, 64)
      : "Custom Character";

  if (!isObject(raw.parts)) {
    return { ok: false, errors: ["Missing required `parts` object"] };
  }

  const head = parsePart(raw.parts.head, "head", errors, warnings);
  const torso = parsePart(raw.parts.torso, "torso", errors, warnings);
  const legs = parsePart(raw.parts.legs, "legs", errors, warnings);
  const arm = parsePart(raw.parts.arm, "arm", errors, warnings);
  const prop =
    raw.parts.prop !== undefined
      ? (parsePart(raw.parts.prop, "prop", errors, warnings) ?? undefined)
      : undefined;

  const socketsObj = isObject(raw.sockets) ? raw.sockets : {};
  const sockets = {
    neck: socketsObj.neck
      ? parsePoint(socketsObj.neck, "sockets.neck", errors)
      : { x: 40, y: 8 },
    shoulder: socketsObj.shoulder
      ? parsePoint(socketsObj.shoulder, "sockets.shoulder", errors)
      : { x: 52, y: 20 },
    hip: socketsObj.hip
      ? parsePoint(socketsObj.hip, "sockets.hip", errors)
      : { x: 38, y: 46 },
    hand: socketsObj.hand
      ? parsePoint(socketsObj.hand, "sockets.hand", errors)
      : { x: 64, y: 24 },
  };

  if (torso) {
    checkPointInBounds(
      sockets.neck,
      torso.frameWidth,
      torso.frameHeight,
      "sockets.neck",
      errors,
    );
    checkPointInBounds(
      sockets.shoulder,
      torso.frameWidth,
      torso.frameHeight,
      "sockets.shoulder",
      errors,
    );
    checkPointInBounds(
      sockets.hip,
      torso.frameWidth,
      torso.frameHeight,
      "sockets.hip",
      errors,
    );
  }
  if (arm) {
    checkPointInBounds(
      sockets.hand,
      arm.frameWidth,
      arm.frameHeight,
      "sockets.hand",
      errors,
    );
  }

  const colliderObj = isObject(raw.collider) ? raw.collider : {};
  const collider = {
    width: Math.max(24, Math.min(240, Number(colliderObj.width ?? 72))),
    height: Math.max(40, Math.min(320, Number(colliderObj.height ?? 122))),
  };

  if (errors.length > 0 || !head || !torso || !legs || !arm) {
    return { ok: false, errors, ...(warnings.length ? { warnings } : {}) };
  }

  return {
    ok: true,
    errors: [],
    ...(warnings.length ? { warnings } : {}),
    value: {
      schemaVersion: 1,
      id,
      name,
      author: typeof raw.author === "string" ? raw.author.slice(0, 64) : undefined,
      description:
        typeof raw.description === "string"
          ? raw.description.slice(0, 200)
          : undefined,
      scale: Math.max(0.35, Math.min(3.0, Number(raw.scale ?? 1))),
      collider,
      pokeReach: Math.max(20, Math.min(160, Number(raw.pokeReach ?? 56))),
      sockets,
      parts: { head, torso, legs, arm, ...(prop ? { prop } : {}) },
    },
  };
}
