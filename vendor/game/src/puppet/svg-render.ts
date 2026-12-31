/**
 * Zero-DOM Deterministic SVG Compositor & Visual Reference Guide Generator.
 *
 * Uses the EXACT same socket math and canonical Z-order (`legs -> prop -> arm -> torso -> head`)
 * as `rig.ts`, so assembled previews, animation sheets, MCP previews, and `pokking.com/guides/*`
 * are 100% faithful to the live game engine!
 */

import type {
  PartModuleSpec,
  PartSlot,
  PuppetActivity,
  PuppetEmotion,
  PuppetSpec,
} from "../types";
import { createPuppetRuntime } from "../world/physics";
import { getWeaponById } from "../world/weapons";
import { buildZipBytes, type ZipEntryInput } from "./pack-zip";
import {
  getArmHand,
  PUPPET_LAYER_ORDER,
  resolvePuppetPose,
} from "./rig";
import {
  AI_CHARACTER_PROMPT_IMAGE,
  AI_CHARACTER_PROMPT_JSON,
  buildPartGuideSvg,
} from "./svg-builder";

export function decodeSvgDataUrl(src: string): string | null {
  if (src.startsWith("data:image/svg+xml;utf8,")) {
    return decodeURIComponent(src.slice("data:image/svg+xml;utf8,".length));
  }
  if (src.startsWith("data:image/svg+xml;base64,")) {
    const b64 = src.slice("data:image/svg+xml;base64,".length);
    if (typeof Buffer !== "undefined") {
      return Buffer.from(b64, "base64").toString("utf8");
    }
    return atob(b64);
  }
  return null;
}

function extractSvgInner(svgMarkup: string): {
  inner: string;
  viewBoxW: number;
  viewBoxH: number;
} {
  const vbMatch = svgMarkup.match(/viewBox="([^"]+)"/i);
  let viewBoxW = 80;
  let viewBoxH = 76;
  if (vbMatch) {
    const nums = vbMatch[1].trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
      viewBoxW = nums[2];
      viewBoxH = nums[3];
    }
  }
  const inner = svgMarkup
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "");
  return { inner, viewBoxW, viewBoxH };
}

function renderPartSvgFragment(
  part: PartModuleSpec,
  frameIndex: number,
  mountX: number,
  mountY: number,
  extraX = 0,
  extraY = 0,
  rotationRad = 0,
): string {
  const frames = Math.max(1, Math.floor(part.frames));
  const safeFrame = Math.max(0, Math.min(frames - 1, frameIndex));
  const scale = part.scale ?? 1;
  const dw = part.frameWidth * scale;
  const dh = part.frameHeight * scale;
  const ox = (part.offset?.x ?? 0) + extraX;
  const oy = (part.offset?.y ?? 0) + extraY;
  const rotDeg = (rotationRad * 180) / Math.PI;
  const rotAttr = rotDeg !== 0 ? ` rotate(${rotDeg.toFixed(2)})` : "";

  const decoded = decodeSvgDataUrl(part.src);
  if (decoded) {
    const { inner, viewBoxW, viewBoxH } = extractSvgInner(decoded);
    const cellW = viewBoxW / frames;
    const vx = safeFrame * cellW;
    return `<g transform="translate(${(mountX + ox).toFixed(2)},${(mountY + oy).toFixed(2)})${rotAttr}">
      <svg x="${(-part.pivot.x * scale).toFixed(2)}" y="${(-part.pivot.y * scale).toFixed(2)}" width="${dw.toFixed(2)}" height="${dh.toFixed(2)}" viewBox="${vx.toFixed(2)} 0 ${cellW.toFixed(2)} ${viewBoxH.toFixed(2)}" overflow="hidden">${inner}</svg>
    </g>`;
  }

  // Fallback for PNG / URL strips via nested SVG viewport crop
  const totalW = dw * frames;
  return `<g transform="translate(${(mountX + ox).toFixed(2)},${(mountY + oy).toFixed(2)})${rotAttr}">
    <svg x="${(-part.pivot.x * scale).toFixed(2)}" y="${(-part.pivot.y * scale).toFixed(2)}" width="${dw.toFixed(2)}" height="${dh.toFixed(2)}" viewBox="${(safeFrame * dw).toFixed(2)} 0 ${dw.toFixed(2)} ${dh.toFixed(2)}" overflow="hidden">
      <image href="${part.src}" x="0" y="0" width="${totalW.toFixed(2)}" height="${dh.toFixed(2)}" preserveAspectRatio="none"/>
    </svg>
  </g>`;
}

export interface RenderPuppetSvgOptions {
  width?: number;
  height?: number;
  activity?: PuppetActivity;
  emotion?: PuppetEmotion;
  facing?: 1 | -1;
  propVisible?: boolean;
  crownVisible?: boolean;
  weaponId?: string;
  showSockets?: boolean;
  showGround?: boolean;
  background?: string;
  scale?: number;
  label?: string;
  walkPhase?: number;
  pokeTicks?: number;
  attackKind?: "poke" | "throw";
  emote?: "none" | "point" | "wave" | "cheer";
  speechText?: string;
}

/**
 * Deterministically renders an assembled PuppetSpec as a standalone SVG string
 * matching `rig.ts` socket coordinates and Z-order (`legs -> prop -> arm -> head -> torso -> crown`).
 */
export function renderPuppetToSvg(
  spec: PuppetSpec,
  opts?: RenderPuppetSvgOptions,
): string {
  const w = opts?.width ?? 260;
  const h = opts?.height ?? 240;
  const scale = opts?.scale ?? 1.35;
  const reachesFar = opts?.activity === "poke" || opts?.propVisible;
  const footX = w * (reachesFar ? 0.34 : 0.44);
  const footY = h - 38;
  const facing = opts?.facing ?? 1;

  const actor = createPuppetRuntime({
    id: spec.id,
    specId: spec.id,
    role: "hero",
    x: footX,
    y: footY,
    facing,
    propVisible: opts?.propVisible ?? false,
    crownVisible: opts?.crownVisible ?? false,
    weaponId: opts?.weaponId,
  });

  actor.activity = opts?.activity ?? "idle";
  actor.emotion = opts?.emotion ?? "neutral";
  actor.emotionTicks = opts?.emotion && opts.emotion !== "neutral" ? 30 : 0;
  actor.grounded = actor.activity !== "jump";
  actor.walkPhase = opts?.walkPhase ?? (actor.activity === "walk" ? 2 : 0);
  if (actor.activity === "poke" || opts?.attackKind === "throw") {
    actor.attackKind = opts?.attackKind ?? "poke";
    actor.pokeTicks = opts?.pokeTicks ?? 6;
  }
  if (opts?.emote) actor.emote = opts.emote;
  if (opts?.speechText) {
    actor.speech = {
      text: opts.speechText,
      remainingTicks: 10,
      totalTicks: 30,
    };
  }

  const pose = resolvePuppetPose(actor, spec);
  const effectiveScale = (spec.scale ?? 1) * scale;
  const { parts, sockets } = spec;

  const legsBottomFromHip =
    (parts.legs.frameHeight - parts.legs.pivot.y) * (parts.legs.scale ?? 1);
  const torsoTopY = -(legsBottomFromHip + sockets.hip.y);
  const torsoOriginX = -parts.torso.frameWidth / 2;
  const hipX = torsoOriginX + sockets.hip.x;
  const hipY = torsoTopY + sockets.hip.y;

  const relTorsoX = -sockets.hip.x + parts.torso.pivot.x;
  const relTorsoY = -sockets.hip.y + parts.torso.pivot.y;
  const relShoulderX = sockets.shoulder.x - sockets.hip.x;
  const relShoulderY = sockets.shoulder.y - sockets.hip.y;
  const relNeckX = sockets.neck.x - sockets.hip.x;
  const relNeckY = sockets.neck.y - sockets.hip.y + pose.headBobY;

  const weapon = getWeaponById(actor.weaponId);
  const activeProp: PartModuleSpec | undefined = weapon
    ? {
        src: weapon.src,
        frames: 1,
        frameWidth: weapon.frameWidth,
        frameHeight: weapon.frameHeight,
        pivot: weapon.pivot,
      }
    : actor.propVisible
      ? parts.prop
      : undefined;

  const { x: handX, y: handY, rotation: handRotation } = getArmHand(spec, pose);

  // Legs stay planted cleanly (toes tilt down on jump; torso slides DOWN in front of legs on crouch!)
  const legsSvg = renderPartSvgFragment(
    parts.legs,
    pose.legsFrame,
    hipX,
    hipY,
    0,
    pose.legsLiftY,
    pose.legsTiltRad,
  );

  const propSvg = activeProp
    ? renderPartSvgFragment(
        activeProp,
        0,
        handX,
        handY,
        0,
        0,
        handRotation,
      )
    : "";

  const armSvg = renderPartSvgFragment(
    parts.arm,
    pose.armFrame,
    relShoulderX,
    relShoulderY,
    pose.armThrustX,
    pose.armLiftY,
    pose.armRotRad,
  );

  const heldSvg = pose.throwWindup
    ? `<circle cx="${handX}" cy="${handY}" r="5.5" fill="#71717a" stroke="#fff8eb" stroke-width="2.5"/>`
    : "";

  const torsoSvg = renderPartSvgFragment(
    parts.torso,
    pose.torsoFrame,
    relTorsoX,
    relTorsoY,
  );

  const headSvg = renderPartSvgFragment(
    parts.head,
    pose.headFrame,
    relNeckX,
    relNeckY,
    0,
    0,
    pose.headTiltRad,
  );

  const hs = parts.head.scale ?? 1;
  const hasCrownImg = Boolean(spec.crownSrc);
  const crownBaseX = relNeckX + ((hasCrownImg ? 39.5 : 40) - parts.head.pivot.x) * hs;
  const crownBaseY = relNeckY + ((hasCrownImg ? 14.5 : 8.5) - parts.head.pivot.y) * hs;
  const crownPoly =
    "-33,2.5 -39,-25 -20,-11 -14,-20 -6,-11 1,-34 10,-12 18,-20 23,-12 38,-26 33,0";
  const crownSvg = actor.crownVisible
    ? hasCrownImg
      ? `<g transform="translate(${crownBaseX.toFixed(2)},${crownBaseY.toFixed(2)}) rotate(-2.6)">
          <image href="${spec.crownSrc}" x="${(-40 * hs).toFixed(2)}" y="${(-47 * hs).toFixed(2)}" width="${(80 * hs).toFixed(2)}" height="${(50 * hs).toFixed(2)}"/>
        </g>`
      : `<g transform="translate(${crownBaseX.toFixed(2)},${crownBaseY.toFixed(2)}) rotate(-3.5)">
          <polygon points="${crownPoly}" fill="#fff8eb" stroke="#fff8eb" stroke-width="5.2" stroke-linejoin="miter" stroke-miterlimit="6"/>
          <polygon points="${crownPoly}" fill="#FBB040"/>
        </g>`
    : "";

  const socketsOverlay = opts?.showSockets
    ? `
      <circle cx="0" cy="0" r="4" fill="#ef4444" stroke="#fff8eb" stroke-width="1.5"/>
      <circle cx="${relNeckX}" cy="${relNeckY}" r="4" fill="#3b82f6" stroke="#fff8eb" stroke-width="1.5"/>
      <circle cx="${relShoulderX}" cy="${relShoulderY}" r="4" fill="#10b981" stroke="#fff8eb" stroke-width="1.5"/>
      <circle cx="${handX}" cy="${handY}" r="4" fill="#f59e0b" stroke="#fff8eb" stroke-width="1.5"/>
    `
    : "";

  const torsoTiltDeg = ((pose.torsoTiltRad * 180) / Math.PI).toFixed(2);
  const bgRect = opts?.background
    ? `<rect width="${w}" height="${h}" fill="${opts.background}"/>`
    : "";
  const groundEl =
    opts?.showGround !== false
      ? `<line x1="20" y1="${footY}" x2="${w - 20}" y2="${footY}" stroke="#c8b89d" stroke-width="2" stroke-dasharray="4 4"/>`
      : "";
  const labelEl = opts?.label
    ? `<text x="${w / 2}" y="${h - 10}" text-anchor="middle" font-family="monospace" font-size="11" font-weight="700" fill="#645c52">${opts.label}</text>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    ${bgRect}
    ${groundEl}
    <g transform="translate(${footX.toFixed(1)},${footY.toFixed(1)}) scale(${(facing * effectiveScale).toFixed(3)},${effectiveScale.toFixed(3)})">
      ${legsSvg}
      <g transform="translate(${hipX.toFixed(2)},${(hipY + pose.torsoBobY + pose.crouchOffsetY).toFixed(2)}) rotate(${torsoTiltDeg})">
        ${propSvg}
        ${armSvg}
        ${heldSvg}
        ${headSvg}
        ${torsoSvg}
        ${crownSvg}
        ${socketsOverlay}
      </g>
    </g>
    ${labelEl}
  </svg>`;
}

/**
 * Renders a 6-panel animation continuity contact sheet SVG
 * (IDLE | WALK | JUMP | CROUCH | POKE! | TALK).
 */
export function renderAnimationSheetSvg(spec: PuppetSpec): string {
  const panels: Array<{ title: string; opts: RenderPuppetSvgOptions }> = [
    { title: "IDLE", opts: { activity: "idle", emotion: "neutral" } },
    { title: "WALK", opts: { activity: "walk", walkPhase: 1 } },
    { title: "JUMP", opts: { activity: "jump" } },
    { title: "CROUCH", opts: { activity: "crouch" } },
    { title: "POKE!", opts: { activity: "poke", pokeTicks: 6, propVisible: false } },
    { title: "TALK", opts: { activity: "idle", emotion: "talkWide" } },
  ];
  const cellW = 210;
  const cellH = 215;
  const totalW = cellW * panels.length;

  const cells = panels
    .map((p, idx) => {
      const panelSvg = renderPuppetToSvg(spec, {
        width: cellW,
        height: cellH,
        scale: 1.0,
        background: idx % 2 === 0 ? "#faf4e8" : "#f4ecdd",
        label: p.title,
        ...p.opts,
      });
      const { inner } = extractSvgInner(panelSvg);
      return `<g transform="translate(${idx * cellW},0)">
        ${inner}
        <rect x="0.5" y="0.5" width="${cellW - 1}" height="${cellH - 1}" fill="none" stroke="#dfd3bd"/>
      </g>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${cellH}" viewBox="0 0 ${totalW} ${cellH}">
    ${cells}
  </svg>`;
}

/**
 * Renders the canonical Anatomy & Assembly Coordinate Blueprint Guide SVG.
 * Pulls exact socket & pivot numbers directly from the PuppetSpec!
 */
export function buildAssemblyGuideSvg(spec: PuppetSpec): string {
  const w = 920;
  const h = 440;
  const assembled = extractSvgInner(
    renderPuppetToSvg(spec, {
      width: 340,
      height: 332,
      scale: 1.38,
      propVisible: true,
      crownVisible: true,
      showSockets: true,
      background: "#fff9ee",
      label: "Z: legs -> prop -> arm -> head -> torso -> crown",
    }),
  ).inner;

  const s = spec.sockets;
  const p = spec.parts;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="#faf4e8"/>
    <rect x="12" y="12" width="${w - 24}" height="${h - 24}" rx="12" fill="#f4ecdd" stroke="#c8b89d" stroke-width="1.5"/>

    <text x="32" y="42" font-family="sans-serif" font-size="18" font-weight="800" fill="#1c1917">POKKING ANATOMY &amp; SOCKET ASSEMBLY GUIDE (v1)</text>
    <text x="32" y="61" font-family="monospace" font-size="11" fill="#645c52">Frame origin: top-left (0,0) | Puppet origin: feet-center (0,0) | Flip left: ctx.scale(-1, 1) around feet-center</text>

    <!-- Left: Live Assembled Rig with Sockets -->
    <g transform="translate(32,76)">
      <rect width="340" height="332" rx="10" fill="#fff9ee" stroke="#dfd3bd"/>
      ${assembled}
    </g>

    <!-- Right: Exact Engine Coordinates & Layer Order -->
    <g transform="translate(396,76)" font-family="monospace" font-size="12" fill="#1c1917">
      <rect width="492" height="332" rx="10" fill="#fff9ee" stroke="#dfd3bd"/>

      <text x="18" y="28" font-weight="700" font-size="13">1. Z-ORDER (BACK TO FRONT)</text>
      <text x="18" y="49" fill="#645c52">Layer 1 (Back):  legs  -> grounded at feet y=0</text>
      <text x="18" y="67" fill="#645c52">Layer 2:         prop  -> weapon at knuckles (behind arm)</text>
      <text x="18" y="85" fill="#c2302b" font-weight="700">Layer 3:         arm   -> BEHIND torso! (far/left poke arm)</text>
      <text x="18" y="103" fill="#c2302b" font-weight="700">Layer 4:         head  -> BEHIND torso! (collar overlaps chin)</text>
      <text x="18" y="121" fill="#645c52">Layer 5:         torso -> slides down OVER legs on crouch</text>
      <text x="18" y="137" fill="#b45309" font-weight="700">Layer 6 (Front): crown -> tilted slightly on top of head</text>

      <line x1="18" y1="148" x2="474" y2="148" stroke="#dfd3bd"/>

      <text x="18" y="168" font-weight="700" font-size="13">2. EXACT ENGINE SOCKETS (LOCAL FRAME PX)</text>
      <circle cx="24" cy="187" r="5" fill="#3b82f6"/><text x="36" y="191">neck     (in torso): x=${s.neck.x}, y=${s.neck.y}  &lt;- head.pivot (${p.head.pivot.x},${p.head.pivot.y})</text>
      <circle cx="24" cy="209" r="5" fill="#10b981"/><text x="36" y="213">shoulder (in torso): x=${s.shoulder.x}, y=${s.shoulder.y}  &lt;- arm.pivot  (${p.arm.pivot.x},${p.arm.pivot.y})</text>
      <circle cx="24" cy="231" r="5" fill="#ef4444"/><text x="36" y="235">hip      (in torso): x=${s.hip.x}, y=${s.hip.y}  &lt;- legs.pivot (${p.legs.pivot.x},${p.legs.pivot.y})</text>
      <circle cx="24" cy="253" r="5" fill="#f59e0b"/><text x="36" y="257">hand     (in arm):   x=${s.hand.x}, y=${s.hand.y}  &lt;- prop.pivot (${p.prop?.pivot.x ?? 2},${p.prop?.pivot.y ?? 14})</text>

      <line x1="18" y1="270" x2="474" y2="270" stroke="#dfd3bd"/>

      <text x="18" y="290" font-weight="700" font-size="13">3. STRIP DIMENSIONS (1 OR 8 HORIZONTAL FRAMES)</text>
      <text x="18" y="308" font-size="11" fill="#645c52">head: 80x76 (640x76) | torso: 78x56 (624x56)</text>
      <text x="18" y="324" font-size="11" fill="#645c52">legs: 76x36 (608x36) | arm:   92x52 (736x52) | prop: 62x28</text>
    </g>
  </svg>`;
}

/**
 * Renders the Art Direction visual spec card SVG.
 */
export function buildArtDirectionGuideSvg(spec: PuppetSpec): string {
  const w = 860;
  const h = 360;
  const hero = extractSvgInner(
    renderPuppetToSvg(spec, {
      width: 280,
      height: 270,
      scale: 1.5,
      activity: "poke",
      pokeTicks: 6,
      background: "#ea433e",
      showGround: false,
    }),
  ).inner;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="#faf4e8"/>
    <rect x="12" y="12" width="${w - 24}" height="${h - 24}" rx="12" fill="#f4ecdd" stroke="#c8b89d" stroke-width="1.5"/>
    <text x="32" y="42" font-family="sans-serif" font-size="18" font-weight="800" fill="#1c1917">POKKING ART DIRECTION: BAUHAUS PAPER-CUTOUT</text>
    <g transform="translate(32,64)">
      <rect width="280" height="270" rx="10" fill="#ea433e"/>
      ${hero}
    </g>
    <g transform="translate(336,64)" font-family="monospace" font-size="12" fill="#1c1917">
      <rect width="492" height="270" rx="10" fill="#fff9ee" stroke="#dfd3bd"/>
      <text x="18" y="30" font-weight="700">1. SILHOUETTE &amp; GEOMETRY</text>
      <text x="18" y="49" fill="#645c52">- Angular flat polygons (sharp miter joins, bold blocks)</text>
      <text x="18" y="66" fill="#645c52">- Pure side-profile facing RIGHT (+X), orthographic 2D</text>

      <text x="18" y="96" font-weight="700">2. STICKER OUTLINE &amp; COLOR</text>
      <text x="18" y="115" fill="#645c52">- Warm cream sticker stroke: #fff8eb (3px to 4px miter)</text>
      <text x="18" y="132" fill="#645c52">- NO gradients, NO blur, NO soft drop shadows, NO #ffffff</text>
      <text x="18" y="149" fill="#645c52">- Flat 2-tone cel shading using polygonal color blocks</text>

      <text x="18" y="179" font-weight="700">3. CANVAS &amp; TRANSPARENCY</text>
      <text x="18" y="198" fill="#645c52">- Transparent alpha background required for every sheet</text>
      <text x="18" y="215" fill="#645c52">- NEVER bleed artwork across frame cell boundaries</text>
      <text x="18" y="232" fill="#645c52">- Keep neck/shoulder/hip anchor pixels fixed across frames</text>
      <text x="18" y="252" fill="#c2302b" font-weight="700">- Prefer deterministic SVG strips over raster guesses</text>
    </g>
  </svg>`;
}

/**
 * Generates visual `do.svg` and `dont.svg` reference cards for AI & artists.
 */
export function buildDoDontGuideSvgs(spec: PuppetSpec): {
  doSvg: string;
  dontSvg: string;
} {
  const w = 680;
  const h = 290;
  const goodPuppet = extractSvgInner(
    renderPuppetToSvg(spec, {
      width: 220,
      height: 210,
      scale: 0.98,
      activity: "poke",
      pokeTicks: 6,
      background: "#fff9ee",
      showSockets: true,
    }),
  ).inner;

  const doSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="#faf4e8"/>
    <rect x="10" y="10" width="${w - 20}" height="${h - 20}" rx="12" fill="#ecfdf5" stroke="#16a34a" stroke-width="2.5"/>
    <rect x="24" y="22" width="64" height="24" rx="12" fill="#16a34a"/>
    <text x="56" y="39" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="800" fill="#fff8eb">DO</text>
    <text x="102" y="39" font-family="sans-serif" font-size="15" font-weight="700" fill="#14532d">Clean Modular Cutout, Locked Anchors, Arm Behind Torso</text>

    <g transform="translate(26,58)">
      <rect width="220" height="210" rx="8" fill="#fff9ee" stroke="#86efac"/>
      ${goodPuppet}
    </g>

    <g transform="translate(266,68)" font-family="monospace" font-size="12" fill="#14532d">
      <text x="0" y="18">+ Pure transparent background (no solid box)</text>
      <text x="0" y="42">+ Flat Bauhaus polygons + #fff8eb 3-4px stroke</text>
      <text x="0" y="66">+ Character facing RIGHT in every single frame</text>
      <text x="0" y="90">+ Head silhouette &amp; neck pivot stay locked</text>
      <text x="0" y="114">+ Only eyes/mouth change across head frames 0-7</text>
      <text x="0" y="138">+ Torso &amp; legs stay synced on walk frames 1-6</text>
      <text x="0" y="162">+ Arm renders BEHIND torso at shoulder (52,20)</text>
      <text x="0" y="186">+ Every part fits strictly inside its cell box</text>
    </g>
  </svg>`;

  const dontSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="#faf4e8"/>
    <rect x="10" y="10" width="${w - 20}" height="${h - 20}" rx="12" fill="#fef2f2" stroke="#dc2626" stroke-width="2.5"/>
    <rect x="24" y="22" width="82" height="24" rx="12" fill="#dc2626"/>
    <text x="65" y="39" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="800" fill="#fff8eb">DON'T</text>
    <text x="120" y="39" font-family="sans-serif" font-size="15" font-weight="700" fill="#7f1d1d">Common AI Mistakes That Break Rigging</text>

    <!-- Visual broken rig diagram -->
    <g transform="translate(26,58)">
      <defs>
        <linearGradient id="badGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#93c5fd"/>
          <stop offset="100%" stop-color="#1e3a8a"/>
        </linearGradient>
      </defs>
      <rect width="220" height="210" rx="8" fill="#d4d4d8" stroke="#fca5a5"/>
      <!-- Detached floating head -->
      <circle cx="135" cy="48" r="24" fill="url(#badGrad)" stroke="#18181b" stroke-width="1"/>
      <line x1="100" y1="88" x2="128" y2="68" stroke="#dc2626" stroke-width="2" stroke-dasharray="3 3"/>
      <text x="150" y="84" font-family="monospace" font-size="9" fill="#b91c1c">detached!</text>
      <!-- Body + arm drawn wrongly ON TOP of torso -->
      <rect x="74" y="92" width="52" height="58" rx="14" fill="url(#badGrad)"/>
      <rect x="86" y="102" width="90" height="16" rx="8" fill="#f97316" stroke="#18181b"/>
      <text x="88" y="132" font-family="monospace" font-size="9" fill="#fff8eb">2 right arms!</text>
      <!-- Solid grey bg + cropped cell -->
      <rect x="76" y="154" width="48" height="36" fill="#475569"/>
      <text x="110" y="202" text-anchor="middle" font-family="monospace" font-size="9" fill="#7f1d1d">opaque bg + gradient + misaligned</text>
    </g>

    <g transform="translate(266,68)" font-family="monospace" font-size="12" fill="#7f1d1d">
      <text x="0" y="18">x Drawing a single whole-body PNG illustration</text>
      <text x="0" y="42">x Using gradients, 3D shading, or soft shadows</text>
      <text x="0" y="66">x Leaving opaque grey/white box backgrounds</text>
      <text x="0" y="90">x Drifting head/neck position between frames</text>
      <text x="0" y="114">x Facing LEFT or 3/4 view instead of RIGHT</text>
      <text x="0" y="138">x Letting poke finger bleed into the next cell</text>
      <text x="0" y="162">x Inventing custom socket coords without testing</text>
      <text x="0" y="186">x Returning only a prompt instead of .pok.zip</text>
    </g>
  </svg>`;

  return { doSvg, dontSvg };
}

/**
 * Pure zero-DOM `.pok.zip` builder for Node/Bun/MCP servers.
 * Packages `character.json` (with relative `sheets/*.svg` paths), `preview.svg`,
 * `sheets/*.svg`, `guides/*-guide.svg`, and `AI-INSTRUCTIONS.md`.
 */
export function exportCharacterPackZipBytesServer(spec: PuppetSpec): Uint8Array {
  const enc = new TextEncoder();
  const entries: ZipEntryInput[] = [];
  const manifest = structuredClone(spec);

  const slots: PartSlot[] = ["head", "torso", "legs", "arm", "prop"];
  for (const slot of slots) {
    const part = spec.parts[slot];
    if (!part) continue;
    const decodedSvg = decodeSvgDataUrl(part.src);
    if (decodedSvg) {
      entries.push({ name: `sheets/${slot}.svg`, bytes: enc.encode(decodedSvg) });
      if (manifest.parts[slot]) {
        manifest.parts[slot]!.src = `sheets/${slot}.svg`;
      }
    }
    entries.push({
      name: `guides/${slot}-guide.svg`,
      bytes: enc.encode(buildPartGuideSvg(slot)),
    });
  }

  entries.push({
    name: "preview.svg",
    bytes: enc.encode(
      renderPuppetToSvg(spec, {
        background: "#faf4e8",
        propVisible: true,
        showSockets: false,
      }),
    ),
  });

  entries.unshift({
    name: "AI-INSTRUCTIONS.md",
    bytes: enc.encode(
      `# POKKING Character Pack: ${spec.name} (${spec.id})\n\nCanonical Z-order: ${PUPPET_LAYER_ORDER.join(" -> ")}.\nDocs & JSON Schema: https://pokking.com/llms.txt\n\n## Image Prompt\n${AI_CHARACTER_PROMPT_IMAGE}\n\n## JSON Spec\n${AI_CHARACTER_PROMPT_JSON}\n`,
    ),
  });

  entries.unshift({
    name: "character.json",
    bytes: enc.encode(JSON.stringify(manifest, null, 2)),
  });

  return buildZipBytes(entries);
}
