/**
 * Stage Renderer: 2-frame boiling-line sunburst sky, geometric parallax mountains,
 * cracked cartoon ground, and start/checkpoint/finish flags.
 */

import type { ImageLookup } from "../puppet/rig";
import type { Facing, RealmTheme } from "../types";

export interface StageRenderParams {
  width: number;
  height: number;
  groundY: number;
  cameraX: number;
  journey: number;
  direction: Facing;
  boilFrame: 0 | 1;
  checkpointProgress: number;
  realm: RealmTheme;
  getImage?: ImageLookup;
}

export function renderStage(
  ctx: CanvasRenderingContext2D,
  p: StageRenderParams,
): void {
  const { width, height, groundY, cameraX, realm, boilFrame } = p;

  // 1. Sky gradient + classic Pokking 2-frame boiling sunburst rays
  const grad = ctx.createLinearGradient(0, 0, 0, groundY);
  grad.addColorStop(0, realm.skyTop);
  grad.addColorStop(1, realm.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const sunX = width * 0.5;
  const sunY = groundY + 18;
  const rayCount = 12;
  const angleOffset = boilFrame === 0 ? 0 : Math.PI / (rayCount * 2.5);
  const maxR = Math.hypot(width, height) * 1.1;

  ctx.save();
  ctx.fillStyle = realm.rayColor;
  for (let i = 0; i < rayCount; i++) {
    const a0 = -Math.PI + (i * Math.PI) / rayCount + angleOffset;
    const a1 = a0 + Math.PI / (rayCount * 2);
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.arc(sunX, sunY, maxR, a0, a1);
    ctx.closePath();
    ctx.fill();
  }

  // Soft horizon sun disc
  ctx.fillStyle = realm.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, Math.min(width, height) * 0.24, Math.PI, 0);
  ctx.fill();
  ctx.restore();

  // 2. Parallax geometric alpine mountains (far + near layers)
  drawMountainLayer(ctx, width, groundY, cameraX * 0.22, 168, realm.mountainFar, 420);
  drawMountainLayer(ctx, width, groundY, cameraX * 0.48, 108, realm.mountainNear, 310);

  // Tiny geometric pines along foothills
  drawPineFoothills(ctx, width, groundY, cameraX * 0.65, realm.treeColor);

  // 3. Ground crust + deep dark underground soil tiled downward with tiny bones & mini skeletons
  const groundH = Math.max(36, height - groundY);
  const crustH = Math.min(20, groundH);

  // Top surface crust
  ctx.fillStyle = realm.groundColor;
  ctx.fillRect(0, groundY, width, crustH);

  ctx.fillStyle = realm.accentColor;
  ctx.fillRect(0, groundY, width, 4);

  // Scrolling surface crust cracks
  const tileW = 48;
  const offset = -((cameraX % tileW) + tileW) % tileW;
  ctx.strokeStyle = realm.groundCrackColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = offset - tileW; x < width + tileW; x += tileW) {
    ctx.moveTo(x + 14, groundY + 4);
    ctx.lineTo(x + 22, groundY + 12);
    ctx.lineTo(x + 17, groundY + crustH);
  }
  ctx.stroke();

  // Deep dark underground soil repeating downward with tiny bones & skeletons
  const subY = groundY + crustH;
  const subH = Math.max(0, height - subY);
  if (subH > 0) {
    drawUndergroundSoil(ctx, width, subY, subH, cameraX);
  }

  // 4. Flags (Start, Checkpoint, Finish) in world coordinates
  const startWorldX = p.direction === 1 ? 0 : p.journey;
  const finishWorldX = p.direction === 1 ? p.journey : 0;

  drawFlag(ctx, startWorldX - cameraX, groundY, width, "#dc2626", "START");
  if (p.checkpointProgress > 8) {
    const cpWorldX =
      p.direction === 1
        ? p.checkpointProgress
        : p.journey - p.checkpointProgress;
    drawFlag(ctx, cpWorldX - cameraX, groundY, width, "#f59e0b", "");
  }
  drawFlag(ctx, finishWorldX - cameraX, groundY, width, "#fffdf7", "GOAL");
}

function drawUndergroundSoil(
  ctx: CanvasRenderingContext2D,
  width: number,
  subY: number,
  subH: number,
  cameraX: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, subY, width, subH);
  ctx.clip();

  // Rich dark soil gradient
  const soilGrad = ctx.createLinearGradient(0, subY, 0, subY + Math.max(120, subH));
  soilGrad.addColorStop(0, "#231a16");
  soilGrad.addColorStop(0.45, "#19120f");
  soilGrad.addColorStop(1, "#100b09");
  ctx.fillStyle = soilGrad;
  ctx.fillRect(0, subY, width, subH);

  // Subtle top lip shadow under crust
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fillRect(0, subY, width, 4);

  // Repeating horizontal sedimentary strata bands
  const bandH = 44;
  for (let y = subY + 18, row = 0; y < subY + subH; y += bandH, row++) {
    ctx.fillStyle =
      row % 2 === 0 ? "rgba(62, 46, 37, 0.22)" : "rgba(10, 7, 5, 0.26)";
    ctx.fillRect(0, y, width, 16);
  }

  // Deterministic world-space grid of soil pebbles + tiny bones & mini skeletons
  const cellW = 112;
  const cellH = 54;
  const startCol = Math.floor(cameraX / cellW) - 1;
  const endCol = Math.ceil((cameraX + width) / cellW) + 1;
  const rowCount = Math.ceil(subH / cellH) + 1;

  for (let row = 0; row < rowCount; row++) {
    const cyBase = subY + 14 + row * cellH;
    for (let col = startCol; col <= endCol; col++) {
      // Deterministic hash per (col, row)
      const h = Math.abs(Math.imul(col * 374761393 + row * 668265263, 1274126177));
      const screenX = col * cellW - cameraX + (row % 2 === 1 ? cellW * 0.5 : 0);
      const jitterX = (h % 34) - 17;
      const jitterY = ((h >> 6) % 18) - 6;
      const px = screenX + cellW * 0.5 + jitterX;
      const py = cyBase + jitterY;

      // Soil clods / pebbles
      ctx.fillStyle = "rgba(74, 56, 46, 0.45)";
      ctx.fillRect(px - 24, py - 4, 6 + (h % 5), 3);
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fillRect(px + 18, py + 5, 5 + ((h >> 3) % 5), 2.5);

      const kind = h % 5;
      const angle = (((h >> 10) % 70) - 35) * (Math.PI / 180);

      if (kind === 0 || kind === 3) {
        // Tiny cartoon bone
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.fillStyle = "rgba(222, 211, 192, 0.42)";
        ctx.fillRect(-7, -1.6, 14, 3.2);
        ctx.beginPath();
        ctx.arc(-7.5, -2.2, 2.2, 0, Math.PI * 2);
        ctx.arc(-7.5, 2.2, 2.2, 0, Math.PI * 2);
        ctx.arc(7.5, -2.2, 2.2, 0, Math.PI * 2);
        ctx.arc(7.5, 2.2, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (kind === 1) {
        // Tiny geometric skull
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle * 0.55);
        ctx.fillStyle = "rgba(222, 211, 192, 0.46)";
        ctx.beginPath();
        ctx.arc(0, -1, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-3.2, 2.5, 6.4, 3.5);
        // Tiny dark eye sockets & tooth notches
        ctx.fillStyle = "#16100d";
        ctx.fillRect(-3, -2, 2, 2);
        ctx.fillRect(1, -2, 2, 2);
        ctx.fillRect(-1.2, 4.2, 1, 1.8);
        ctx.fillRect(0.8, 4.2, 1, 1.8);
        ctx.restore();
      } else if (kind === 2) {
        // Tiny fossil ribcage / mini skeleton fragment
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle * 0.6);
        ctx.strokeStyle = "rgba(218, 206, 186, 0.38)";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        // Spine
        ctx.moveTo(-9, 0);
        ctx.lineTo(9, 0);
        // 3 tiny rib pairs
        for (const rx of [-5, 0, 5]) {
          ctx.moveTo(rx, -4.5);
          ctx.lineTo(rx + 1.2, 4.5);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

function drawMountainLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  scrollX: number,
  peakH: number,
  color: string,
  span: number,
): void {
  const startTile = Math.floor(scrollX / span) - 1;
  const endTile = Math.ceil((scrollX + width) / span) + 1;

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(17, 17, 19, 0.25)";
  ctx.lineWidth = 1.5;

  for (let t = startTile; t <= endTile; t++) {
    const bx = t * span - scrollX;
    const hVar = ((Math.abs(t * 73) % 35) / 100) * peakH;
    const h = peakH - hVar;
    ctx.beginPath();
    ctx.moveTo(bx - 20, groundY);
    ctx.lineTo(bx + span * 0.24, groundY - h * 0.52);
    ctx.lineTo(bx + span * 0.48, groundY - h);
    ctx.lineTo(bx + span * 0.76, groundY - h * 0.44);
    ctx.lineTo(bx + span + 20, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Faceted shadow ridge (Bauhaus geometric look)
    ctx.fillStyle = "rgba(0, 0, 0, 0.11)";
    ctx.beginPath();
    ctx.moveTo(bx + span * 0.48, groundY - h);
    ctx.lineTo(bx + span * 0.58, groundY - h * 0.48);
    ctx.lineTo(bx + span * 0.76, groundY - h * 0.44);
    ctx.lineTo(bx + span + 20, groundY);
    ctx.lineTo(bx + span * 0.46, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = color;
  }
  ctx.restore();
}

function drawPineFoothills(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  scrollX: number,
  treeColor: string,
): void {
  const span = 220;
  const startTile = Math.floor(scrollX / span) - 1;
  const endTile = Math.ceil((scrollX + width) / span) + 1;
  ctx.save();
  ctx.fillStyle = treeColor;
  for (let t = startTile; t <= endTile; t++) {
    const base = t * span - scrollX + 40;
    for (let k = 0; k < 3; k++) {
      const tx = base + k * 14;
      const th = 22 + ((Math.abs(t + k) * 7) % 14);
      ctx.beginPath();
      ctx.moveTo(tx, groundY - th);
      ctx.lineTo(tx - 8, groundY);
      ctx.lineTo(tx + 8, groundY);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFlag(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  groundY: number,
  stageWidth: number,
  flagColor: string,
  label: string,
): void {
  if (screenX < -100 || screenX > stageWidth + 100) return;
  ctx.save();
  // Pole
  ctx.fillStyle = "#18181b";
  ctx.fillRect(screenX - 2, groundY - 76, 4, 76);
  // Base
  ctx.fillRect(screenX - 8, groundY - 6, 16, 6);
  // Triangular pennant
  ctx.fillStyle = flagColor;
  ctx.strokeStyle = "#18181b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(screenX + 2, groundY - 74);
  ctx.lineTo(screenX + 42, groundY - 60);
  ctx.lineTo(screenX + 2, groundY - 46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (label) {
    ctx.font = '700 10px "Paper Mono", ui-monospace, monospace';
    ctx.fillStyle = "#18181b";
    ctx.textAlign = "center";
    ctx.fillText(label, screenX, groundY - 82);
  }
  ctx.restore();
}

/**
 * Renders a cute Bauhaus geometric swaddled baby ("kundakli bebek") obstacle!
 * Gently rocks in place; bouncing on top launches the hero with a cheerful star puff.
 * Swaddles hiding an extra attempt wear a golden shimmer ribbon.
 */
export function renderObstacle(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  groundY: number,
  w: number,
  _h: number,
  frame: number,
  dying: boolean,
  hiddenBonus?: "attempt",
): void {
  const dprScale = ctx.getTransform().a || 1;
  const logicalW = (ctx.canvas.width || 1200) / dprScale;
  if (screenX < -80 || screenX > logicalW + 80) return;

  const cx = screenX + w / 2;
  ctx.save();

  if (dying) {
    // Cheerful cartoon bounce puff + tiny stars & floating pacifier
    const rise = Math.min(18, (frame % 12) * 1.4);
    ctx.fillStyle = hiddenBonus === "attempt" ? "#fbbf24" : "#fff8eb";
    for (const [dx, dy, r] of [
      [-14, -14 - rise, 5],
      [0, -22 - rise, 6],
      [14, -12 - rise, 5],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + dx, groundY + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const rock = Math.sin(frame * 0.22) * 0.08;
  const isBonus = hiddenBonus === "attempt";
  const clothColor = isBonus ? "#fef08a" : "#f5efe6";
  const ribbonColor = isBonus ? "#f59e0b" : "#38bdf8";
  const ribbonDark = isBonus ? "#d97706" : "#0284c7";

  ctx.translate(cx, groundY - 4);
  ctx.rotate(rock);

  // Subtle golden halo for hidden +1 LIFE swaddle
  if (isBonus) {
    ctx.fillStyle = "rgba(251, 191, 36, 0.28)";
    ctx.beginPath();
    ctx.arc(0, -18, 26 + Math.sin(frame * 0.25) * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer warm-cream Bauhaus sticker outline (drawn behind fills!)
  const traceBundle = () => {
    ctx.beginPath();
    // Swaddle body + head silhouette (upright tilted cocoon)
    ctx.moveTo(-16, 2);
    ctx.lineTo(-19, -15);
    ctx.lineTo(-12, -30);
    ctx.lineTo(-6, -39);
    ctx.lineTo(8, -40);
    ctx.lineTo(15, -31);
    ctx.lineTo(18, -14);
    ctx.lineTo(14, 2);
    ctx.closePath();
  };
  ctx.strokeStyle = "#fff8eb";
  ctx.lineWidth = 6;
  ctx.lineJoin = "round";
  traceBundle();
  ctx.stroke();

  // Swaddle wrap body (geometric cloth cocoon)
  ctx.fillStyle = clothColor;
  ctx.beginPath();
  ctx.moveTo(-15, 2);
  ctx.lineTo(-18, -14);
  ctx.lineTo(-11, -26);
  ctx.lineTo(12, -26);
  ctx.lineTo(17, -14);
  ctx.lineTo(13, 2);
  ctx.closePath();
  ctx.fill();

  // Crisscross swaddle bands (classic kundak ribbons!)
  ctx.fillStyle = ribbonColor;
  ctx.beginPath();
  ctx.moveTo(-15, -18);
  ctx.lineTo(14, -8);
  ctx.lineTo(13, -3);
  ctx.lineTo(-16, -13);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = ribbonDark;
  ctx.beginPath();
  ctx.moveTo(14, -18);
  ctx.lineTo(-15, -7);
  ctx.lineTo(-14, -2);
  ctx.lineTo(15, -13);
  ctx.closePath();
  ctx.fill();

  // Tiny center bow knot
  ctx.fillStyle = isBonus ? "#ea433e" : "#fb7185";
  ctx.fillRect(-3.5, -14, 7, 5);

  // Hood fold framing the baby's face
  ctx.fillStyle = ribbonColor;
  ctx.beginPath();
  ctx.moveTo(-11, -24);
  ctx.lineTo(-9, -37);
  ctx.lineTo(9, -38);
  ctx.lineTo(13, -24);
  ctx.closePath();
  ctx.fill();

  // Peeking geometric baby face
  ctx.fillStyle = "#F6C0A5";
  ctx.beginPath();
  ctx.moveTo(-7, -24);
  ctx.lineTo(-6, -34);
  ctx.lineTo(8, -34);
  ctx.lineTo(10, -24);
  ctx.closePath();
  ctx.fill();

  // Tiny tuft of hair
  ctx.fillStyle = "#FBB040";
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(3, -38);
  ctx.lineTo(6, -34);
  ctx.closePath();
  ctx.fill();

  // Cute sleepy eyes + tiny rosy cheeks + pacifier dot
  ctx.fillStyle = "#414042";
  ctx.fillRect(-3, -30, 3.5, 1.6);
  ctx.fillRect(3.5, -30, 3.5, 1.6);

  ctx.fillStyle = "#fda4af";
  ctx.fillRect(-5, -27.5, 2.5, 2);
  ctx.fillRect(6.5, -27.5, 2.5, 2);

  // Tiny pacifier
  ctx.fillStyle = isBonus ? "#f59e0b" : "#38bdf8";
  ctx.beginPath();
  ctx.arc(2, -25.5, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Renders a glowing dropped realm poke tool waiting to be picked up by the hero.
 */
export function renderWeaponPickup(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  y: number,
  bobTick: number,
  name: string,
  bonusDamage: number,
  color: string,
  img?: HTMLImageElement | HTMLCanvasElement,
): void {
  const bobY = Math.sin(bobTick * 0.16) * 5;
  ctx.save();
  ctx.translate(screenX, y + bobY);

  // Soft warm glow halo
  ctx.fillStyle = "rgba(251, 191, 36, 0.24)";
  ctx.beginPath();
  ctx.arc(0, 0, 26 + Math.sin(bobTick * 0.2) * 3, 0, Math.PI * 2);
  ctx.fill();

  if (img) {
    ctx.drawImage(img, -30, -13, 60, 26);
  } else {
    ctx.fillStyle = color;
    ctx.strokeStyle = "#fff8eb";
    ctx.lineWidth = 2.5;
    ctx.fillRect(-22, -5, 44, 10);
    ctx.strokeRect(-22, -5, 44, 10);
  }

  ctx.font = '700 10px "Paper Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.fillStyle = "#18181b";
  ctx.fillRect(-44, -34, 88, 16);
  ctx.fillStyle = "#fff8eb";
  ctx.fillText(`${name} +${bonusDamage}`, 0, -22);
  ctx.restore();
}

/**
 * Renders a glowing Final Boss Relic Drop (1 per realm, 8 total -> unlocks Crown & Sword!).
 */
export function renderRelicPickup(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  y: number,
  bobTick: number,
  name: string,
  relicNumber: number,
  img?: HTMLImageElement | HTMLCanvasElement,
): void {
  const bobY = Math.sin(bobTick * 0.14) * 6;
  ctx.save();
  ctx.translate(screenX, y + bobY);

  // Golden radiant beacon
  ctx.fillStyle = "rgba(251, 176, 64, 0.3)";
  ctx.beginPath();
  ctx.arc(0, -4, 34 + Math.sin(bobTick * 0.18) * 4, 0, Math.PI * 2);
  ctx.fill();

  if (img) {
    ctx.drawImage(img, -28, -32, 56, 56);
  } else {
    ctx.fillStyle = "#fbbf24";
    ctx.strokeStyle = "#fff8eb";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -4, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.font = '700 10px "Paper Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  const label = `RELIC ${relicNumber}/8 · ${name.toUpperCase()}`;
  const tw = Math.max(108, ctx.measureText(label).width + 16);
  ctx.fillStyle = "#18181b";
  ctx.fillRect(-tw / 2, -52, tw, 17);
  ctx.fillStyle = "#FBB040";
  ctx.fillText(label, 0, -40);
  ctx.restore();
}

/**
 * Renders the gleaming 5-point Royal Crown pickup dropped by the Citadel Boss!
 */
export function renderCrownPickup(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  y: number,
  bobTick: number,
): void {
  const bobY = Math.sin(bobTick * 0.14) * 6;
  ctx.save();
  ctx.translate(screenX, y + bobY);

  // Golden radiant beacon
  ctx.fillStyle = "rgba(251, 176, 64, 0.28)";
  ctx.beginPath();
  ctx.arc(0, -4, 34 + Math.sin(bobTick * 0.18) * 4, 0, Math.PI * 2);
  ctx.fill();

  // Exact 5-point asymmetrical gold Crown silhouette with outer #fff8eb sticker border
  const traceCrown = () => {
    ctx.beginPath();
    ctx.moveTo(-26, 10);
    ctx.lineTo(-31, -15);
    ctx.lineTo(-15, -3);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-3, -3);
    ctx.lineTo(2, -24);
    ctx.lineTo(10, -4);
    ctx.lineTo(16, -11);
    ctx.lineTo(20, -4);
    ctx.lineTo(31, -16);
    ctx.lineTo(27, 8);
    ctx.closePath();
  };
  ctx.strokeStyle = "#fff8eb";
  ctx.lineWidth = 5;
  ctx.lineJoin = "miter";
  traceCrown();
  ctx.stroke();
  ctx.fillStyle = "#FBB040";
  traceCrown();
  ctx.fill();

  ctx.font = '700 10px "Paper Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.fillStyle = "#18181b";
  ctx.fillRect(-46, -42, 92, 16);
  ctx.fillStyle = "#FBB040";
  ctx.fillText("ROYAL CROWN", 0, -30);
  ctx.restore();
}
