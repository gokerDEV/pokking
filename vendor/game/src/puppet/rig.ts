/**
 * Modular 4-part + prop + Crown Puppet Rig Renderer.
 *
 * Canonical Z-Order (back to front — exact original King.class.ts layering):
 *   1. legs   (grounded at y = 0; smooth 8-frame walk cycle; stays planted on crouch)
 *   2. prop   (handle-free weapon mounted right at fist knuckles — BEHIND arm & torso!)
 *   3. arm    (far/left poking arm mounted to shoulder socket — BEHIND torso!)
 *   4. head   (mounted to neck socket — BEHIND torso so collar sits cleanly in front of chin!)
 *   5. torso  (foreground pocketed arm; slides straight DOWN over legs on crouch!)
 *   6. crown  (frontmost 5-point gold crown worn slightly tilted on top of head!)
 */

import type {
  PartModuleSpec,
  PuppetEmotion,
  PuppetRuntime,
  PuppetSpec,
  WeaponSpec,
} from "../types";
import { getWeaponById } from "../world/weapons";

export const PUPPET_LAYER_ORDER = [
  "legs",
  "prop",
  "arm",
  "head",
  "torso",
  "crown",
] as const;

export const HEAD_FRAMES: Record<PuppetEmotion, number> = {
  neutral: 0,
  blink: 1,
  talkHalf: 2,
  talkWide: 3,
  grin: 4,
  surprised: 5,
  angry: 6,
  dizzy: 7,
};

export const TORSO_FRAMES = {
  idle: 0,
  walkStart: 1,
  walkCount: 6,
  hurt: 7,
} as const;

export const LEGS_FRAMES = {
  idle: 0,
  walkStart: 1,
  walkCount: 6,
  jump: 7,
} as const;

export const ARM_FRAMES = {
  idle: 0,
  pokeWindup: 1,
  pokeExtend: 2,
  pokeRecoil: 3,
  point: 4,
  wave: 5,
  hurt: 6,
  cheer: 7,
} as const;

/**
 * Exact measured per-frame fist knuckle delta & blade rotation (relative to sockets.hand = { x: 60, y: 27 })
 * calibrated directly from goker's real 8-frame king-arm.png (`1472x104` -> `8 x 92x52`).
 */
export const ARM_FRAME_HAND_DELTA: ReadonlyArray<{
  dx: number;
  dy: number;
  rotRad: number;
}> = [
  { dx: -2, dy: -1.5, rotRad: -0.04 }, // 0: idle (flush & straight at fist knuckles 58, 25.5)
  { dx: -13, dy: -7, rotRad: -0.52 }, // 1: windup (pulled back flush at fist 47, 20)
  { dx: 18, dy: -5.5, rotRad: 0 }, // 2: POKE! (dead co-linear along horizontal sleeve/knuckles 78, 21.5)
  { dx: 3.5, dy: -0.5, rotRad: -0.02 }, // 3: recoil (flush at fist knuckles 63.5, 26.5)
  { dx: 15.5, dy: -10.5, rotRad: -0.26 }, // 4: point (co-linear along raised forearm 75.5, 16.5)
  { dx: 0.5, dy: -22.5, rotRad: -0.98 }, // 5: wave (flush atop raised fist 60.5, 4.5)
  { dx: -10, dy: -18.5, rotRad: -1.05 }, // 6: hurt (flush atop recoiled fist 50, 8.5)
  { dx: -1.5, dy: -22.5, rotRad: -1.02 }, // 7: cheer (sword crossguard seated flush atop raised fist 58.5, 4.5!)
];

export interface ResolvedPuppetPose {
  headFrame: number;
  torsoFrame: number;
  legsFrame: number;
  armFrame: number;
  /** Subtle procedural transforms (also animate 1-frame static parts gracefully!). */
  torsoBobY: number;
  torsoTiltRad: number;
  legsLiftY: number;
  legsTiltRad: number;
  headBobY: number;
  headTiltRad: number;
  armThrustX: number;
  armLiftY: number;
  /** Optional arm rotation (used by throwing enemies so their hand rests ready & whips overhand on throw!). */
  armRotRad: number;
  /** Downward torso slide overlapping IN FRONT OF legs when crouching. */
  crouchOffsetY: number;
  /** True when talking and head is a 1-frame image (draws crisp minimal cartoon mouth). */
  syntheticMouthOpen: 0 | 1 | 2;
  /** True during the active poke hitbox window. */
  pokeActive: boolean;
  throwWindup: boolean;
}

/**
 * Pure deterministic frame & procedural micro-motion resolver.
 * Zero DOM dependencies — fully testable in Bun/Node.
 */
export function resolvePuppetPose(
  actor: PuppetRuntime,
  spec: PuppetSpec,
): ResolvedPuppetPose {
  const isCrouching = actor.activity === "crouch" && actor.grounded;
  const isWalking = actor.activity === "walk" && actor.grounded;
  const isJumping = !actor.grounded || actor.activity === "jump";
  const isAttacking = actor.pokeTicks > 0;
  const isThrowing = isAttacking && (actor.attackKind === "throw" || (actor.role === "enemy" && actor.attackKind !== "poke"));
  const isPoking = isAttacking && !isThrowing;
  const isHurt = actor.hurtTicks > 0 || actor.stunTicks > 0;
  const isTalking = actor.speech !== null && actor.speech.remainingTicks > 0;

  // --- LEGS (six stride poses; idle and jump are reserved) ---
  let legsFrame: number = LEGS_FRAMES.idle;
  if (isJumping) {
    legsFrame = LEGS_FRAMES.jump;
  } else if (isWalking) {
    legsFrame = LEGS_FRAMES.walkStart + Math.floor(actor.walkPhase) % LEGS_FRAMES.walkCount;
  }

  // --- TORSO ---
  let torsoFrame: number = TORSO_FRAMES.idle;
  if (isHurt) {
    torsoFrame = TORSO_FRAMES.hurt;
  } else if (isWalking) {
    torsoFrame =
      TORSO_FRAMES.walkStart +
      (Math.floor(actor.walkPhase) % TORSO_FRAMES.walkCount);
  }

  // --- ARM + POKE THRUST ---
  // For 8-frame arms, the extension is already drawn inside frame 2, so keep
  // armThrustX tiny (+3px max) so the sleeve NEVER detaches from the torso shoulder!
  const isMultiFrameArm = spec.parts.arm.frames > 1;
  let armFrame: number = ARM_FRAMES.idle;
  let armThrustX = 0;
  let armLiftY = 0;
  let armRotRad = 0;
  let pokeActive = false;

  const throwProgress = (actor.pokeDuration - actor.pokeTicks) / Math.max(1, actor.pokeDuration);
  const throwWindup = isThrowing && !isHurt && throwProgress < 5 / 12;
  if (isHurt) {
    armFrame = ARM_FRAMES.hurt;
    armThrustX = isMultiFrameArm ? 0 : -4;
  } else if (isThrowing) {
    // Frame 5 is the raised/celebration silhouette, 4 the release, 3 recovery.
    armFrame = throwWindup ? ARM_FRAMES.wave : throwProgress < 0.75 ? ARM_FRAMES.point : ARM_FRAMES.pokeRecoil;
    if (!isMultiFrameArm) armRotRad = throwWindup ? -1.05 : throwProgress < 0.75 ? 0.12 : 0.35;
  } else if (isPoking) {
    const elapsed = actor.pokeDuration - actor.pokeTicks;
    const progress = elapsed / Math.max(1, actor.pokeDuration);
    if (progress < 0.34) {
      armFrame = ARM_FRAMES.pokeWindup;
      armThrustX = isMultiFrameArm ? -2 : -6;
    } else if (progress < 0.72) {
      armFrame = ARM_FRAMES.pokeExtend;
      armThrustX = isMultiFrameArm ? 3 : 16;
      pokeActive = true;
    } else {
      armFrame = ARM_FRAMES.pokeRecoil;
      armThrustX = isMultiFrameArm ? 0 : 4;
    }
  } else if (isCrouching) {
    armFrame = ARM_FRAMES.idle;
  } else if (actor.emote === "point") {
    armFrame = ARM_FRAMES.point;
  } else if (actor.emote === "wave") {
    armFrame = ARM_FRAMES.wave;
    armLiftY = Math.sin(actor.idleTicks * 0.45) * 2;
  } else if (actor.emote === "cheer") {
    armFrame = ARM_FRAMES.cheer;
    armLiftY = Math.sin(actor.idleTicks * 0.35) * 1.5;
  } else if (actor.role === "enemy" && !isMultiFrameArm) {
    armRotRad = 0.42;
  }

  // --- HEAD + MINIMAL MOUTH FLAP ---
  let emotion: PuppetEmotion = actor.emotion;
  let syntheticMouthOpen: 0 | 1 | 2 = 0;

  if (isHurt && actor.emotionTicks === 0) {
    emotion = actor.stunTicks > 0 ? "dizzy" : "surprised";
  } else if (isTalking) {
    const phase = Math.floor(actor.speech!.remainingTicks / 4) % 4;
    if (phase === 1) {
      emotion = "talkHalf";
      syntheticMouthOpen = 1;
    } else if (phase === 2) {
      emotion = "talkWide";
      syntheticMouthOpen = 2;
    } else if (phase === 3) {
      emotion = "talkHalf";
      syntheticMouthOpen = 1;
    } else {
      emotion = "neutral";
      syntheticMouthOpen = 0;
    }
  } else if (isThrowing && actor.emotionTicks === 0) {
    emotion = "angry";
  } else if ((isPoking || actor.emote === "cheer") && actor.emotionTicks === 0) {
    emotion = "grin";
  } else if (actor.emotionTicks === 0) {
    const blinkWindow = actor.idleTicks % 120;
    emotion = blinkWindow >= 115 ? "blink" : "neutral";
  }

  const headFrame = clampFrame(HEAD_FRAMES[emotion], spec.parts.head.frames);

  // --- PROCEDURAL MICRO-MOTION ---
  // On crouch, torso + head + arm slide cleanly straight down (+20px) OVER legs!
  const crouchOffsetY = isCrouching ? 20 : 0;

  const torsoBobY = isCrouching
    ? 0
    : isWalking
      ? Math.abs(Math.sin(actor.walkPhase * 0.9)) * -1.8
      : isJumping
        ? -1.5
        : Math.sin(actor.idleTicks * 0.08) * 0.6;

  const torsoTiltRad = isHurt
    ? -0.1
    : isCrouching
      ? 0.04
      : isPoking && pokeActive
        ? 0.04
        : 0;

  const headBobY = isCrouching
    ? 0
    : isTalking
      ? -syntheticMouthOpen * 0.6
      : 0;

  const headTiltRad = isHurt
    ? -0.12
    : isTalking
      ? Math.sin(actor.idleTicks * 0.35) * 0.025
      : 0;

  // Point boot toes cleanly downward when airborne & tuck hip slightly up behind torso!
  const legsLiftY = isJumping ? -3.5 : 0;
  const legsTiltRad = isJumping ? 0.18 : 0;

  return {
    headFrame,
    torsoFrame: clampFrame(torsoFrame, spec.parts.torso.frames),
    legsFrame: clampFrame(legsFrame, spec.parts.legs.frames),
    armFrame: clampFrame(armFrame, spec.parts.arm.frames),
    torsoBobY,
    torsoTiltRad,
    legsLiftY,
    legsTiltRad,
    headBobY,
    headTiltRad,
    armThrustX,
    armLiftY,
    armRotRad,
    crouchOffsetY,
    syntheticMouthOpen: spec.parts.head.frames <= 1 ? syntheticMouthOpen : 0,
    pokeActive,
    throwWindup,
  };
}

function clampFrame(desired: number, totalFrames: number): number {
  const safeTotal = Math.max(1, Math.floor(totalFrames));
  if (safeTotal === 1) return 0;
  return Math.max(0, Math.min(safeTotal - 1, desired));
}

function drawPart(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement | undefined,
  part: PartModuleSpec,
  frameIndex: number,
  mountX: number,
  mountY: number,
  extraX = 0,
  extraY = 0,
  rotationRad = 0,
): void {
  if (!img) return;
  const naturalW = "naturalWidth" in img ? img.naturalWidth : img.width;
  const naturalH = "naturalHeight" in img ? img.naturalHeight : img.height;
  if (!naturalW || !naturalH) return;

  const frames = Math.max(1, Math.floor(part.frames));
  const safeFrame = clampFrame(frameIndex, frames);
  const srcW = naturalW / frames;
  const srcH = naturalH;
  const sx = safeFrame * srcW;

  const scale = part.scale ?? 1;
  const dw = part.frameWidth * scale;
  const dh = part.frameHeight * scale;
  const ox = (part.offset?.x ?? 0) + extraX;
  const oy = (part.offset?.y ?? 0) + extraY;

  ctx.save();
  ctx.translate(mountX + ox, mountY + oy);
  if (rotationRad !== 0) {
    ctx.rotate(rotationRad);
  }
  ctx.drawImage(
    img,
    sx,
    0,
    srcW,
    srcH,
    -part.pivot.x * scale,
    -part.pivot.y * scale,
    dw,
    dh,
  );
  ctx.restore();
}

export type ImageLookup = (
  src: string,
) => HTMLImageElement | HTMLCanvasElement | undefined;

function weaponToPartModule(weapon: WeaponSpec): PartModuleSpec {
  return {
    src: weapon.src,
    frames: 1,
    frameWidth: weapon.frameWidth,
    frameHeight: weapon.frameHeight,
    pivot: weapon.pivot,
  };
}

/**
 * Hand coordinates relative to the rotated upper-body hip group. */
export function getArmHand(spec: PuppetSpec, pose: ResolvedPuppetPose) {
  const { parts, sockets } = spec;
  const arm = parts.arm;
  const delta = ARM_FRAME_HAND_DELTA[pose.armFrame] ?? ARM_FRAME_HAND_DELTA[0];
  const scale = arm.scale ?? 1;
  const dx = (sockets.hand.x - arm.pivot.x + delta.dx) * scale;
  const dy = (sockets.hand.y - arm.pivot.y + delta.dy) * scale;
  const cos = Math.cos(pose.armRotRad);
  const sin = Math.sin(pose.armRotRad);
  return {
    x: sockets.shoulder.x - sockets.hip.x + pose.armThrustX + (arm.offset?.x ?? 0) + dx * cos - dy * sin,
    y: sockets.shoulder.y - sockets.hip.y + pose.armLiftY + (arm.offset?.y ?? 0) + dx * sin + dy * cos,
    rotation: delta.rotRad + pose.armRotRad,
  };
}

/** Shared by combat projectile spawning and the renderer, including facing and scale. */
export function getWorldHand(actor: PuppetRuntime, spec: PuppetSpec, pose = resolvePuppetPose(actor, spec)) {
  const hand = getArmHand(spec, pose);
  const { parts, sockets } = spec;
  const scale = (spec.scale ?? 1) * actor.scale;
  const cos = Math.cos(pose.torsoTiltRad), sin = Math.sin(pose.torsoTiltRad);
  return {
    x: actor.x + actor.facing * scale * (sockets.hip.x - parts.torso.frameWidth / 2 + hand.x * cos - hand.y * sin),
    y: actor.y + scale * (-(parts.legs.frameHeight - parts.legs.pivot.y) * (parts.legs.scale ?? 1) + pose.torsoBobY + pose.crouchOffsetY + hand.x * sin + hand.y * cos),
  };
}

/** Renders the complete puppet at its feet-center, in canonical layer order. */
export function renderPuppet(
  ctx: CanvasRenderingContext2D,
  actor: PuppetRuntime,
  spec: PuppetSpec,
  getImage: ImageLookup,
  options?: { showSockets?: boolean; onDrawLayer?: (layer: string) => void },
): ResolvedPuppetPose {
  const pose = resolvePuppetPose(actor, spec);
  const scale = (spec.scale ?? 1) * actor.scale;

  ctx.save();

  // Blink opacity when stunned, hurt, or dying
  if (
    (actor.stunTicks > 0 || actor.dying || actor.hurtTicks > 0) &&
    Math.floor((actor.idleTicks + actor.dyingTicks) / 3) % 2 === 0
  ) {
    ctx.globalAlpha = actor.dying ? 0.35 : 0.6;
  }

  // Transform to puppet feet-center origin & horizontal facing flip
  ctx.translate(actor.x, actor.y);
  ctx.scale(actor.facing * scale, scale);

  const { parts, sockets } = spec;

  // Compute torso root position so legs bottom sits cleanly at world y = 0
  const legsBottomFromHip =
    (parts.legs.frameHeight - parts.legs.pivot.y) * (parts.legs.scale ?? 1);
  const torsoTopY = -(legsBottomFromHip + sockets.hip.y);
  const torsoOriginX = -parts.torso.frameWidth / 2;

  const hipX = torsoOriginX + sockets.hip.x;
  const hipY = torsoTopY + sockets.hip.y;

  // 1. LEGS (grounded cleanly at y = 0; toes tilt down on jump; torso slides down OVER legs on crouch!)
  options?.onDrawLayer?.("legs");
  drawPart(
    ctx,
    getImage(parts.legs.src),
    parts.legs,
    pose.legsFrame,
    hipX,
    hipY,
    0,
    pose.legsLiftY,
    pose.legsTiltRad,
  );

  // Upper body group (slides down overlapping IN FRONT OF legs when crouching!)
  ctx.save();
  ctx.translate(hipX, hipY + pose.torsoBobY + pose.crouchOffsetY);
  if (pose.torsoTiltRad !== 0) {
    ctx.rotate(pose.torsoTiltRad);
  }

  const relTorsoX = -sockets.hip.x + parts.torso.pivot.x;
  const relTorsoY = -sockets.hip.y + parts.torso.pivot.y;
  const relShoulderX = sockets.shoulder.x - sockets.hip.x;
  const relShoulderY = sockets.shoulder.y - sockets.hip.y;
  const relNeckX = sockets.neck.x - sockets.hip.x;
  const relNeckY = sockets.neck.y - sockets.hip.y + pose.headBobY;

  const { x: handX, y: handY, rotation: handRotation } = getArmHand(spec, pose);

  // 2. PROP / EQUIPPED WEAPON
  // Regular enemies strap their droppable tool diagonally across their BACK (BEHIND torso!)
  // while Hero & Boss hold equipped weapons right at their knuckles!
  const equippedWeapon = getWeaponById(actor.weaponId);
  const activeProp: PartModuleSpec | undefined = equippedWeapon
    ? weaponToPartModule(equippedWeapon)
    : actor.propVisible
      ? parts.prop
      : undefined;

  if (activeProp) {
    options?.onDrawLayer?.("prop");
    if (actor.role === "enemy" && equippedWeapon) {
      drawPart(
        ctx,
        getImage(activeProp.src),
        activeProp,
        0,
        relTorsoX - 10,
        relTorsoY + 12,
        0,
        0,
        -2.25, // Strapped diagonally across enemy's back, protruding clearly over back shoulder!
      );
    } else {
      drawPart(
        ctx,
        getImage(activeProp.src),
        activeProp,
        0,
        handX,
        handY,
        0,
        0,
        handRotation,
      );
    }
  }

  // 3. ARM mounted to far/left shoulder socket — BEHIND TORSO!
  options?.onDrawLayer?.("arm");
  drawPart(
    ctx,
    getImage(parts.arm.src),
    parts.arm,
    pose.armFrame,
    relShoulderX,
    relShoulderY,
    pose.armThrustX,
    pose.armLiftY,
    pose.armRotRad,
  );

  // When a throwing enemy winds up, show their held stone/egg/arrow in their raised hand!
  if (pose.throwWindup) {
    ctx.save();
    ctx.translate(handX, handY);
    ctx.strokeStyle = "#fff8eb";
    ctx.lineWidth = 2.5;
    if (actor.projectileKind === "egg") {
      ctx.fillStyle = "#00a2e8";
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (actor.projectileKind === "arrow") {
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-8, -3);
      ctx.lineTo(-8, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = "#71717a";
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. HEAD mounted to neck socket — BEHIND TORSO so jacket V-collar sits cleanly in front of chin!
  options?.onDrawLayer?.("head");
  drawPart(
    ctx,
    getImage(parts.head.src),
    parts.head,
    pose.headFrame,
    relNeckX,
    relNeckY,
    0,
    0,
    pose.headTiltRad,
  );

  // Minimal cartoon mouth overlay for 1-frame static heads
  if (pose.syntheticMouthOpen > 0) {
    const hs = parts.head.scale ?? 1;
    const mouthX =
      relNeckX + (parts.head.frameWidth - parts.head.pivot.x) * hs - 14 * hs;
    const mouthY = relNeckY - 14 * hs;
    ctx.save();
    ctx.fillStyle = "#414042";
    ctx.beginPath();
    ctx.ellipse(
      mouthX,
      mouthY,
      5.2 * hs,
      (pose.syntheticMouthOpen === 2 ? 6.2 : 3.0) * hs,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  // 5. TORSO (sits IN FRONT OF legs, arm, AND head!)
  options?.onDrawLayer?.("torso");
  drawPart(
    ctx,
    getImage(parts.torso.src),
    parts.torso,
    pose.torsoFrame,
    relTorsoX,
    relTorsoY,
  );

  // 6. ROYAL CROWN (FRONTMOST, full-width slightly tilted flush above pompadour — matches goker's reference!)
  if (actor.crownVisible) {
    options?.onDrawLayer?.("crown");
    const hs = parts.head.scale ?? 1;
    const crownImg = spec.crownSrc ? getImage(spec.crownSrc) : undefined;
    const crownBaseX = relNeckX + ((crownImg ? 39.5 : 40) - parts.head.pivot.x) * hs;
    const crownBaseY = relNeckY + ((crownImg ? 14.5 : 8.5) - parts.head.pivot.y) * hs;
    ctx.save();
    ctx.translate(relNeckX, relNeckY);
    if (pose.headTiltRad !== 0) ctx.rotate(pose.headTiltRad);
    ctx.translate(crownBaseX - relNeckX, crownBaseY - relNeckY);

    if (crownImg) {
      // Exact full-width counter-clockwise tilt matching goker's crowned King reference!
      ctx.rotate(-0.045);
      const cw = 80 * hs;
      const ch = 50 * hs;
      ctx.drawImage(crownImg, -cw * 0.5, -ch + 3 * hs, cw, ch);
    } else {
      ctx.rotate(-0.06);
      const traceCrown = () => {
        ctx.beginPath();
        ctx.moveTo(-33 * hs, 2.5 * hs);
        ctx.lineTo(-39 * hs, -25 * hs);
        ctx.lineTo(-20 * hs, -11 * hs);
        ctx.lineTo(-14 * hs, -20 * hs);
        ctx.lineTo(-6 * hs, -11 * hs);
        ctx.lineTo(1 * hs, -34 * hs);
        ctx.lineTo(10 * hs, -12 * hs);
        ctx.lineTo(18 * hs, -20 * hs);
        ctx.lineTo(23 * hs, -12 * hs);
        ctx.lineTo(38 * hs, -26 * hs);
        ctx.lineTo(33 * hs, 0);
        ctx.closePath();
      };
      ctx.strokeStyle = "#fff8eb";
      ctx.lineWidth = 5.2 * hs;
      ctx.lineJoin = "miter";
      ctx.miterLimit = 6;
      traceCrown();
      ctx.stroke();
      ctx.fillStyle = "#FBB040";
      traceCrown();
      ctx.fill();
    }
    ctx.restore();
  }

  // Optional Character Lab debug socket overlay
  if (options?.showSockets) {
    const pts: Array<[number, number, string]> = [
      [0, 0, "#ef4444"], // hip
      [relNeckX, relNeckY, "#3b82f6"], // neck
      [relShoulderX, relShoulderY, "#10b981"], // shoulder
      [handX, handY, "#f59e0b"], // hand
    ];
    for (const [px, py, col] of pts) {
      ctx.fillStyle = col;
      ctx.strokeStyle = "#fff8eb";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore(); // end upper body
  ctx.restore(); // end puppet

  // Render comic speech bubble above puppet in unflipped screen coordinates
  if (actor.speech && actor.speech.remainingTicks > 0) {
    const crownBump = actor.crownVisible ? 26 : 0;
    const bubbleY =
      actor.y -
      (spec.collider.height - pose.crouchOffsetY + crownBump) * scale -
      20;
    renderSpeechBubble(ctx, actor.x, bubbleY, actor.speech.text, actor.facing);
  }

  return pose;
}

/**
 * Clean flat-editorial comic speech bubble with word wrap & canvas-edge clamping.
 */
export function renderSpeechBubble(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  text: string,
  facing: 1 | -1,
): void {
  ctx.save();
  ctx.font = '600 15px "Outfit", system-ui, -apple-system, sans-serif';
  const maxLineWidth = 220;
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxLineWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);

  const lineHeight = 20;
  const padX = 14;
  const padY = 10;
  const contentW = Math.max(
    44,
    ...lines.map((l) => ctx.measureText(l).width),
  );
  const boxW = contentW + padX * 2;
  const boxH = lines.length * lineHeight + padY * 2;

  const dprScale = ctx.getTransform().a || 1;
  const canvasW = (ctx.canvas.width || 960) / dprScale;
  let bx = anchorX - boxW / 2 + facing * 14;
  bx = Math.max(16, Math.min(canvasW - boxW - 16, bx));
  const by = Math.max(16, anchorY - boxH - 12);

  // Subtle drop shadow
  ctx.fillStyle = "rgba(17, 17, 19, 0.16)";
  roundRectPath(ctx, bx + 3, by + 3, boxW, boxH, 12);
  ctx.fill();

  // Bubble body (warm cream, zero cold white)
  ctx.fillStyle = "#fff8eb";
  ctx.strokeStyle = "#18181b";
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, bx, by, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  // Pointer tail
  const tailX = Math.max(bx + 18, Math.min(bx + boxW - 18, anchorX));
  ctx.fillStyle = "#fff8eb";
  ctx.beginPath();
  ctx.moveTo(tailX - 7, by + boxH - 1);
  ctx.lineTo(tailX + facing * 4, by + boxH + 11);
  ctx.lineTo(tailX + 7, by + boxH - 1);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(tailX - 7, by + boxH);
  ctx.lineTo(tailX + facing * 4, by + boxH + 11);
  ctx.lineTo(tailX + 7, by + boxH);
  ctx.stroke();

  // Text lines
  ctx.fillStyle = "#18181b";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  lines.forEach((line, idx) => {
    ctx.fillText(line, bx + padX, by + padY + idx * lineHeight);
  });
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
