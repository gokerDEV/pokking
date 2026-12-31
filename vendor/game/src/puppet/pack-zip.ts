/**
 * Zero-dependency Portable Character Pack (.pok.zip) Builder & Reader.
 *
 * Uses uncompressed ZIP STORE entries (CRC32 + local/central headers) so it works
 * identically in Browser & Bun with zero external dependencies.
 *
 * Pack layout:
 *   character.json        (clean PuppetSpec manifest with relative sheet paths)
 *   AI-INSTRUCTIONS.md    (drop-in instructions for Gemini / ChatGPT / Claude)
 *   sheets/{part}.png     (transparent 1-frame or 8-frame strips)
 *   guides/{part}-guide.png (labeled 8-cell reference sheets for Image AI / artists)
 */

import type { PartSlot, PuppetSpec } from "../types";
import { exportPartStripPng } from "./strip-loader";
import {
  AI_CHARACTER_PROMPT_IMAGE,
  AI_CHARACTER_PROMPT_JSON,
  PART_FRAME_LABELS,
} from "./svg-builder";
import { validatePuppetSpec } from "./validator";

export interface ZipEntryInput {
  name: string;
  bytes: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Creates a standard uncompressed (STORE) ZIP archive from named byte entries.
 */
export function buildZipBytes(entries: ZipEntryInput[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.bytes;
    const crc = crc32(data);
    const size = data.length;

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // compression: STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra len
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra
    cv.setUint16(32, 0, true); // comment
    cv.setUint16(34, 0, true); // disk start
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // relative offset
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

/**
 * Reads a standard ZIP archive (supports STORE and DEFLATE via DecompressionStream!).
 */
export async function parseZipBytes(
  zipBytes: Uint8Array,
): Promise<Map<string, Uint8Array>> {
  const dec = new TextDecoder();
  const view = new DataView(
    zipBytes.buffer,
    zipBytes.byteOffset,
    zipBytes.byteLength,
  );
  const files = new Map<string, Uint8Array>();

  // Locate End of Central Directory (scan backwards from end)
  let eocdOffset = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Invalid ZIP file: EOCD signature not found");
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  let cdPos = view.getUint32(eocdOffset + 16, true);

  for (let i = 0; i < entryCount; i++) {
    if (view.getUint32(cdPos, true) !== 0x02014b50) break;
    const method = view.getUint16(cdPos + 10, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localHeaderOffset = view.getUint32(cdPos + 42, true);

    const name = dec.decode(zipBytes.subarray(cdPos + 46, cdPos + 46 + nameLen));
    cdPos += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith("/")) continue;

    const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const compBytes = zipBytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      files.set(name, new Uint8Array(compBytes));
    } else if (method === 8 && typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      const writePromise = writer.write(new Uint8Array(compBytes)).then(() => writer.close());
      const outBuf = await new Response(ds.readable).arrayBuffer();
      await writePromise;
      files.set(name, new Uint8Array(outBuf));
    }
  }

  return files;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function guessImageMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "image/png";
}

function buildPackInstructions(spec: PuppetSpec): string {
  return `# Pokking Character Pack: ${spec.name} (${spec.id})

Drop this pack (or the images in \`guides/\`) into Gemini, ChatGPT, or Claude and ask it to redesign this character while keeping the exact 8-frame cell positions and \`character.json\` structure.

## Files Inside This Pack
- \`character.json\` — Modular rig manifest (sockets, collider, part frame dimensions, relative \`sheets/*.png\` paths).
- \`sheets/*.png\` — Clean transparent 1-frame or 8-frame strips loaded by Pokking.
- \`guides/*-guide.png\` — Numbered & labeled 8-cell reference sheets (best visual reference for Image AI models like Nano Banana / Gemini Image / ChatGPT Image).

## Option A: Ask an AI Chat to Redesign as Image Strips
1. Attach \`guides/head-guide.png\` (and/or \`torso\`, \`legs\`, \`arm\`) to your Image AI chat.
2. Prompt:
${AI_CHARACTER_PROMPT_IMAGE}
3. Replace \`sheets/head.png\` in this folder (or drag-and-drop directly onto Pokking Character Lab) and zip/upload back!

## Option B: Ask a Text/Code AI to Output a Self-Contained \`.pok.json\`
${AI_CHARACTER_PROMPT_JSON}
`;
}

/**
 * Packages ANY PuppetSpec (default or custom) into a portable `.pok.zip` Blob
 * containing `character.json`, `AI-INSTRUCTIONS.md`, `sheets/*.png`, and `guides/*-guide.png`.
 */
export async function exportCharacterPackZip(spec: PuppetSpec): Promise<Blob> {
  const enc = new TextEncoder();
  const entries: ZipEntryInput[] = [];
  const manifest = structuredClone(spec);

  const slots: PartSlot[] = ["head", "torso", "legs", "arm", "prop"];
  for (const slot of slots) {
    const part = spec.parts[slot];
    if (!part) continue;

    const sheetBlob = await exportPartStripPng({
      src: part.src,
      frames: part.frames,
      frameWidth: part.frameWidth,
      frameHeight: part.frameHeight,
      includeGuide: false,
      scale: 2,
    });
    const sheetBytes = new Uint8Array(await sheetBlob.arrayBuffer());
    entries.push({ name: `sheets/${slot}.png`, bytes: sheetBytes });

    const guideBlob = await exportPartStripPng({
      src: part.src,
      frames: part.frames,
      frameWidth: part.frameWidth,
      frameHeight: part.frameHeight,
      labels: PART_FRAME_LABELS[slot],
      includeGuide: true,
      scale: 2,
    });
    const guideBytes = new Uint8Array(await guideBlob.arrayBuffer());
    entries.push({ name: `guides/${slot}-guide.png`, bytes: guideBytes });

    // Manifest points cleanly to relative pack paths!
    if (manifest.parts[slot]) {
      manifest.parts[slot]!.src = `sheets/${slot}.png`;
    }
  }

  entries.unshift({
    name: "AI-INSTRUCTIONS.md",
    bytes: enc.encode(buildPackInstructions(spec)),
  });
  entries.unshift({
    name: "character.json",
    bytes: enc.encode(JSON.stringify(manifest, null, 2)),
  });

  const zipBytes = buildZipBytes(entries);
  return new Blob([zipBytes.buffer as ArrayBuffer], { type: "application/zip" });
}

/**
 * Imports a `.pok.zip` archive (handles both root-level and single-nested folder ZIPs!)
 * and resolves relative `sheets/*` references into inline data URLs ready for immediate play.
 */
export async function importCharacterPackZip(
  zipBytes: Uint8Array,
): Promise<{ ok: boolean; value?: PuppetSpec; errors: string[] }> {
  let files: Map<string, Uint8Array>;
  try {
    files = await parseZipBytes(zipBytes);
  } catch (err) {
    return {
      ok: false,
      errors: [err instanceof Error ? err.message : "Could not read ZIP file"],
    };
  }

  // Find character.json (at root or inside a single top-level folder)
  let manifestPath: string | null = null;
  for (const name of files.keys()) {
    const base = name.split("/").pop();
    if (
      !name.startsWith("__MACOSX/") &&
      (base === "character.json" || base?.endsWith(".pok.json"))
    ) {
      manifestPath = name;
      break;
    }
  }

  if (!manifestPath) {
    return {
      ok: false,
      errors: ["ZIP archive is missing character.json (or *.pok.json)"],
    };
  }

  const prefix = manifestPath.includes("/")
    ? manifestPath.slice(0, manifestPath.lastIndexOf("/") + 1)
    : "";

  const rawJson = new TextDecoder().decode(files.get(manifestPath)!);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON in ${manifestPath}: ${String(err)}`],
    };
  }

  // Resolve any relative sheet paths inside parts.{slot}.src to data URLs
  const parts = parsed.parts as Record<string, Record<string, unknown>> | undefined;
  if (parts && typeof parts === "object") {
    for (const slot of ["head", "torso", "legs", "arm", "prop"]) {
      const part = parts[slot];
      if (!part || typeof part.src !== "string") continue;
      const src = part.src.trim();
      if (src.startsWith("data:") || src.startsWith("http://") || src.startsWith("https://")) {
        continue;
      }
      const cleanRel = src.replace(/^\.\//, "").replace(/^\//, "");
      const candidate =
        files.get(prefix + cleanRel) ??
        files.get(cleanRel) ??
        [...files.entries()].find(([k]) => k.endsWith(`/${cleanRel}`))?.[1];
      if (candidate) {
        const mime = guessImageMime(cleanRel);
        part.src = `data:${mime};base64,${bytesToBase64(candidate)}`;
      }
    }
  }

  return validatePuppetSpec(parsed);
}
