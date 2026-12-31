/**
 * Deterministic Story Director — plays POKSCRIPT v1 cartoon scenes at 30fps
 * in 16:9 (1280x720) or 9:16 (720x1280), with automatic mouth animation,
 * speech bubbles, camera shake/zoom, and WebM recording support.
 */

import { type ImageLookup, renderPuppet } from "../puppet/rig";
import type {
  AspectPreset,
  BeatCommand,
  CameraState,
  Facing,
  FloatingPop,
  PuppetRuntime,
  PuppetSpec,
  RealmTheme,
  StoryScript,
  WeaponPickupRuntime,
  WorldEvent,
} from "../types";
import { FIXED_FPS, GRAVITY, JUMP_VELOCITY, createPuppetRuntime } from "../world/physics";
import { REALMS } from "../world/realms";
import { renderRelicPickup, renderStage } from "../world/stage";
import { getRelicById } from "../world/weapons";

export function getAspectDimensions(aspect: AspectPreset): {
  width: number;
  height: number;
} {
  return aspect === "9:16"
    ? { width: 720, height: 1280 }
    : { width: 1280, height: 720 };
}

interface ActiveWalk {
  actorId: string;
  direction: Facing;
  remainingTicks: number;
  speed: number;
}

export class StoryDirector {
  readonly script: StoryScript;
  readonly realm: RealmTheme;
  readonly width: number;
  readonly height: number;
  readonly groundY: number;
  roster: Record<string, PuppetSpec>;
  onEvent?: (event: WorldEvent) => void;

  tick = 0;
  totalTicks: number;
  finished = false;
  boilFrame: 0 | 1 = 0;
  boilCounter = 0;

  actors: PuppetRuntime[] = [];
  pickups: WeaponPickupRuntime[] = [];
  pops: FloatingPop[] = [];
  relicImageBase = "/images/drops";
  camera: CameraState = {
    x: 0,
    y: 0,
    zoom: 1,
    shakeTicks: 0,
    shakeIntensity: 0,
  };

  private executedBeats = new Set<number>();
  private walks: ActiveWalk[] = [];
  private popSeq = 0;
  private pickupSeq = 0;
  private xScale = 1;

  constructor(opts: {
    script: StoryScript;
    roster: Record<string, PuppetSpec>;
    onEvent?: (event: WorldEvent) => void;
  }) {
    this.script = opts.script;
    this.roster = opts.roster;
    this.onEvent = opts.onEvent;
    this.realm = REALMS[opts.script.realmId] ?? REALMS["skyfall-meadow"];
    const dims = getAspectDimensions(opts.script.aspect);
    this.width = dims.width;
    this.height = dims.height;
    this.groundY = opts.script.aspect === "9:16" ? 960 : 620;
    this.totalTicks = Math.max(
      90,
      Math.ceil(opts.script.totalDurationSec * FIXED_FPS),
    );
    this.reset();
  }

  reset(): void {
    this.tick = 0;
    this.finished = false;
    this.executedBeats.clear();
    this.walks = [];
    this.pickups = [];
    this.pops = [];
    this.camera = { x: 0, y: 0, zoom: 1, shakeTicks: 0, shakeIntensity: 0 };

    // Scale cast X positions gently if script was authored for landscape and played in 9:16
    const maxAuthorX = Math.max(720, ...this.script.cast.map((c) => c.x + 120));
    this.xScale =
      this.script.aspect === "9:16" && maxAuthorX > this.width
        ? (this.width - 120) / maxAuthorX
        : 1;

    this.actors = this.script.cast.map((c) =>
      createPuppetRuntime({
        id: c.alias,
        specId: c.specId,
        role: "npc",
        x: Math.round(c.x * this.xScale),
        y: this.groundY,
        facing: c.facing,
        scale: (c.scale ?? 1) * (this.script.aspect === "9:16" ? 1.35 : 1.25),
        propVisible: c.propVisible ?? Boolean(c.weaponId),
        crownVisible: c.crownVisible ?? false,
        weaponId: c.weaponId,
      }),
    );
  }

  getProgress(): number {
    return Math.min(1, this.tick / Math.max(1, this.totalTicks));
  }

  getSpec(specId: string): PuppetSpec {
    return (
      this.roster[specId] ??
      this.roster.king_classic ??
      Object.values(this.roster)[0]
    );
  }

  step(): void {
    if (this.finished) return;
    const elapsedSec = this.tick / FIXED_FPS;

    this.script.beats.forEach((beat, idx) => {
      if (!this.executedBeats.has(idx) && elapsedSec >= beat.atSec) {
        this.executedBeats.add(idx);
        this.applyBeat(beat);
      }
    });

    // Step active walks
    let anyMoving = false;
    for (const w of this.walks) {
      const actor = this.actors.find((a) => a.id === w.actorId);
      if (actor) {
        actor.facing = w.direction;
        actor.x += w.direction * w.speed;
        actor.walkPhase += 0.42;
        if (actor.grounded && actor.pokeTicks === 0) actor.activity = "walk";
        anyMoving = true;
      }
      w.remainingTicks--;
    }
    this.walks = this.walks.filter((w) => w.remainingTicks > 0);

    if (anyMoving) {
      this.boilCounter = (this.boilCounter + 1) % 4;
      if (this.boilCounter === 0) {
        this.boilFrame = this.boilFrame === 0 ? 1 : 0;
      }
    }

    // Step actors physics & timers
    for (const actor of this.actors) {
      actor.idleTicks++;
      if (actor.dying && actor.dyingTicks > 0) actor.dyingTicks--;
      if (actor.pokeTicks > 0) actor.pokeTicks--;
      if (actor.emotionTicks > 0) {
        actor.emotionTicks--;
        if (actor.emotionTicks === 0) actor.emotion = "neutral";
      }
      if (actor.emoteTicks > 0) {
        actor.emoteTicks--;
        if (actor.emoteTicks === 0) actor.emote = "none";
      }
      if (actor.speech) {
        actor.speech.remainingTicks--;
        if (actor.speech.remainingTicks <= 0) actor.speech = null;
      }

      if (!actor.grounded || actor.vy < 0) {
        actor.y += actor.vy;
        actor.vy += GRAVITY;
        if (actor.y >= this.groundY) {
          actor.y = this.groundY;
          actor.vy = 0;
          actor.grounded = true;
          actor.activity = "idle";
        }
      } else if (
        actor.pokeTicks === 0 &&
        !this.walks.some((w) => w.actorId === actor.id)
      ) {
        actor.activity = "idle";
      }
    }

    for (const pk of this.pickups) {
      pk.bobTick++;
      if (pk.y < this.groundY - 26 || pk.vy < 0) {
        pk.y += pk.vy;
        pk.vy += GRAVITY * 0.6;
        if (pk.y >= this.groundY - 26) {
          pk.y = this.groundY - 26;
          pk.vy = 0;
        }
      }
    }

    for (const p of this.pops) {
      p.y += p.vy;
      p.remainingTicks--;
    }
    this.pops = this.pops.filter((p) => p.remainingTicks > 0);
    if (this.camera.shakeTicks > 0) this.camera.shakeTicks--;

    this.tick++;
    if (this.tick >= this.totalTicks) {
      this.finished = true;
    }
  }

  private applyBeat(beat: BeatCommand): void {
    if (beat.action === "camera") {
      if (beat.shake) {
        this.camera.shakeTicks = Math.round(beat.shake * FIXED_FPS);
        this.camera.shakeIntensity = 7;
      }
      if (beat.zoom) {
        this.camera.zoom = beat.zoom;
      }
      return;
    }

    const actor = this.actors.find((a) => a.id === beat.actor);
    if (!actor) return;

    switch (beat.action) {
      case "enter": {
        if (beat.entryMode === "sky") {
          actor.y = this.groundY - 340;
          actor.vy = 2;
          actor.grounded = false;
          actor.activity = "jump";
        } else if (beat.entryMode === "left") {
          const targetX = actor.x;
          actor.x = -80;
          this.walks.push({
            actorId: actor.id,
            direction: 1,
            remainingTicks: 24,
            speed: (targetX + 80) / 24,
          });
        } else if (beat.entryMode === "right") {
          const targetX = actor.x;
          actor.x = this.width + 80;
          this.walks.push({
            actorId: actor.id,
            direction: -1,
            remainingTicks: 24,
            speed: (this.width + 80 - targetX) / 24,
          });
        }
        break;
      }
      case "walk": {
        const ticks = Math.max(6, Math.round((beat.durationSec ?? 1.2) * FIXED_FPS));
        this.walks.push({
          actorId: actor.id,
          direction: beat.direction ?? actor.facing,
          remainingTicks: ticks,
          speed: 6.2 * this.xScale,
        });
        break;
      }
      case "jump": {
        actor.vy = JUMP_VELOCITY * 0.9;
        actor.grounded = false;
        actor.activity = "jump";
        this.onEvent?.({ type: "jump", actorId: actor.id });
        break;
      }
      case "poke": {
        actor.pokeTicks = actor.pokeDuration;
        actor.activity = "poke";
        this.pops.push({
          id: `pop-${++this.popSeq}`,
          x: actor.x + actor.facing * 92,
          y: actor.y - 125,
          vy: -1.4,
          text: "POKE!",
          color: "#fbbf24",
          remainingTicks: 24,
          totalTicks: 24,
        });
        this.onEvent?.({ type: "poke", actorId: actor.id });
        break;
      }
      case "say": {
        const ticks = Math.max(18, Math.round((beat.durationSec ?? 1.8) * FIXED_FPS));
        actor.speech = {
          text: beat.text ?? "...",
          remainingTicks: beat.audioUrl ? Math.max(ticks, FIXED_FPS * 12) : ticks,
          totalTicks: ticks,
          audioUrl: beat.audioUrl,
          awaitingAudio: Boolean(beat.audioUrl),
        };
        this.onEvent?.({
          type: "talk",
          actorId: actor.id,
          text: beat.text,
          audioUrl: beat.audioUrl,
          onAudioLoadedDurationSec: (durSec) => {
            if (actor.speech && actor.speech.text === (beat.text ?? "...")) {
              const syncedTicks = Math.max(15, Math.ceil(durSec * FIXED_FPS) + 4);
              actor.speech.remainingTicks = syncedTicks;
              actor.speech.totalTicks = syncedTicks;
              // Extend total scene duration if voice clip runs past default end
              const neededEnd = this.tick + syncedTicks + 15;
              if (neededEnd > this.totalTicks) this.totalTicks = neededEnd;
            }
          },
          onAudioEnded: () => {
            if (actor.speech && actor.speech.text === (beat.text ?? "...")) {
              actor.speech.remainingTicks = 2;
              actor.speech.awaitingAudio = false;
            }
          },
        });
        break;
      }
      case "react": {
        actor.emotion = beat.emotion ?? "surprised";
        actor.emotionTicks = Math.round((beat.durationSec ?? 1.0) * FIXED_FPS);
        break;
      }
      case "emote": {
        actor.emote = beat.emote ?? "cheer";
        actor.emoteTicks = Math.round((beat.durationSec ?? 1.2) * FIXED_FPS);
        break;
      }
      case "turn": {
        if (beat.direction) actor.facing = beat.direction;
        break;
      }
      case "equip": {
        actor.propVisible = beat.visible ?? true;
        break;
      }
      case "defeat": {
        actor.dying = true;
        actor.dyingTicks = 24;
        actor.emotion = "dizzy";
        actor.emotionTicks = 30;
        actor.vy = -8.5;
        actor.grounded = false;
        this.pops.push({
          id: `pop-${++this.popSeq}`,
          x: actor.x,
          y: actor.y - 155,
          vy: -1.5,
          text: "KO!",
          color: "#ef4444",
          remainingTicks: 28,
          totalTicks: 28,
        });
        this.onEvent?.({ type: "enemy_down", actorId: actor.id });
        if (beat.relicId) {
          this.pickups.push({
            id: `story-relic-${++this.pickupSeq}`,
            kind: "relic",
            relicId: beat.relicId,
            x: actor.x,
            y: this.groundY - 46,
            vy: -10.5,
            bobTick: 0,
          });
        }
        break;
      }
      case "collect": {
        const picked = this.pickups.shift();
        const relic = picked?.relicId ? getRelicById(picked.relicId) : undefined;
        this.pops.push({
          id: `pop-${++this.popSeq}`,
          x: actor.x,
          y: actor.y - 165,
          vy: -1.4,
          text: relic ? `${relic.name.toUpperCase()}!` : "RELIC SECURED!",
          color: "#FBB040",
          remainingTicks: 34,
          totalTicks: 34,
        });
        this.onEvent?.({
          type: "relic_pickup",
          actorId: actor.id,
          relicId: picked?.relicId,
        });
        break;
      }
      default:
        break;
    }
  }

  render(ctx: CanvasRenderingContext2D, getImage: ImageLookup): void {
    const shakeX =
      this.camera.shakeTicks > 0
        ? Math.sin(this.tick * 2.8) * this.camera.shakeIntensity
        : 0;
    const shakeY =
      this.camera.shakeTicks > 0
        ? Math.cos(this.tick * 3.4) * this.camera.shakeIntensity * 0.6
        : 0;

    ctx.save();
    if (this.camera.zoom !== 1) {
      ctx.translate(this.width / 2, this.height / 2);
      ctx.scale(this.camera.zoom, this.camera.zoom);
      ctx.translate(-this.width / 2, -this.height / 2);
    }
    ctx.translate(shakeX, shakeY);

    renderStage(ctx, {
      width: this.width,
      height: this.height,
      groundY: this.groundY,
      cameraX: this.camera.x,
      journey: this.width * 2,
      direction: 1,
      boilFrame: this.boilFrame,
      checkpointProgress: 0,
      realm: this.realm,
      getImage,
    });

    for (const pk of this.pickups) {
      if (pk.kind !== "relic") continue;
      const relic = getRelicById(pk.relicId);
      if (!relic) continue;
      const relicImg =
        getImage(`${this.relicImageBase}/${relic.id}.png`) ?? getImage(relic.src);
      renderRelicPickup(
        ctx,
        pk.x - this.camera.x,
        pk.y,
        pk.bobTick,
        relic.name,
        relic.realmIndex + 1,
        relicImg,
      );
    }

    for (const actor of this.actors) {
      if (actor.dying && actor.dyingTicks <= 0) continue;
      renderPuppet(ctx, actor, this.getSpec(actor.specId), getImage);
    }

    for (const pop of this.pops) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, pop.remainingTicks / 10);
      ctx.font = '800 26px "Outfit", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#18181b";
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // Minimal editorial title badge in first 2.2s
    if (this.tick < 66) {
      const alpha = this.tick > 48 ? (66 - this.tick) / 18 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(17, 17, 19, 0.82)";
      ctx.fillRect(28, 28, Math.min(this.width - 56, 380), 42);
      ctx.font = '600 16px "Outfit", system-ui, sans-serif';
      ctx.fillStyle = "#fffdf7";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(this.script.title, 44, 49);
      ctx.restore();
    }

    // Subtle Pokking watermark corner
    ctx.save();
    ctx.font = '600 13px "Paper Mono", ui-monospace, monospace';
    ctx.fillStyle = "rgba(24, 24, 27, 0.55)";
    ctx.textAlign = "right";
    ctx.fillText("pokking.com", this.width - 24, this.height - 18);
    ctx.restore();

    ctx.restore();
  }
}
