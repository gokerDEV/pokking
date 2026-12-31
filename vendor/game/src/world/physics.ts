/**
 * Deterministic 30fps Bidirectional GameWorld Engine.
 *
 * - Zero `setTimeout` array mutations (100% deterministic tick timers).
 * - Unified `PuppetRuntime` for Hero, Enemies, Bosses, and NPCs.
 * - Signature POKE combat (windup -> extend hitbox -> knockback + surprised face).
 * - Hero & tactical enemy crouch/duck mechanics (dodge projectiles or force stomp).
 * - Realm poke weapons carried by enemies, dropped on KO, and equipped by hero.
 * - Stompable obstacles (`eggs`) with super-bounce jump boost, hidden +1 attempt eggs,
 *   and chapter carryover -> extra enemies!
 * - Smooth animated cinematic letterbox bars during dialogue & cutscenes!
 */

import {
  type ImageLookup,
  renderPuppet,
  getWorldHand,
  resolvePuppetPose,
} from "../puppet/rig";
import type {
  BeatCommand,
  CameraState,
  ChapterSpec,
  Difficulty,
  Facing,
  FloatingPop,
  GamePhase,
  InputState,
  ObstacleRuntime,
  ProjectileKind,
  ProjectileRuntime,
  PuppetRuntime,
  PuppetSpec,
  RealmTheme,
  WeaponPickupRuntime,
  WorldEvent,
} from "../types";
import { REALMS } from "./realms";
import {
  renderCrownPickup,
  renderObstacle,
  renderRelicPickup,
  renderStage,
  renderWeaponPickup,
} from "./stage";
import { getRelicById, getWeaponById } from "./weapons";

export const FIXED_FPS = 30;
export const GRAVITY = 1.05;
export const JUMP_VELOCITY = -16.5;
export const MOVE_SPEED = 7.2;
export const ATTEMPT_CLEAR_BONUS = 300;
export const LETTERBOX_TARGET_HEIGHT = 56;

export function createPuppetRuntime(params: {
  id: string;
  specId: string;
  role: PuppetRuntime["role"];
  x: number;
  y: number;
  facing: Facing;
  hp?: number;
  scale?: number;
  ammo?: number;
  propVisible?: boolean;
  crownVisible?: boolean;
  projectileKind?: ProjectileKind;
  weaponId?: string;
}): PuppetRuntime {
  const hp = params.hp ?? (params.role === "hero" ? 10 : 3);
  return {
    id: params.id,
    specId: params.specId,
    role: params.role,
    x: params.x,
    y: params.y,
    vx: 0,
    vy: 0,
    facing: params.facing,
    hp,
    maxHp: hp,
    scale: params.scale ?? 1,
    activity: "idle",
    emotion: "neutral",
    emote: "none",
    pokeTicks: 0,
    pokeDuration:
      params.role === "boss" ? 24 : params.role === "enemy" ? 18 : 12,
    pokeCooldown: 0,
    stunTicks: 0,
    hurtTicks: 0,
    ticksSinceHit: 999,
    recovering: false,
    emotionTicks: 0,
    emoteTicks: 0,
    crouchTicks: 0,
    stompBoostTicks: 0,
    walkPhase: 0,
    idleTicks: 0,
    grounded: true,
    speech: null,
    propVisible: params.propVisible ?? false,
    crownVisible: params.crownVisible ?? false,
    weaponId: params.weaponId,
    projectileKind: params.projectileKind ?? "stone",
    hitCounter: 0,
    ammo: params.ammo ?? 0,
    fireCooldown: 45,
    patrolOriginX: params.x,
    patrolRange: 120,
    dying: false,
    dyingTicks: 0,
    pokeHitLanded: false,
  };
}

export const DIFFICULTY_TIME_MULTIPLIER: Record<Difficulty, number> = {
  easy: 1.45,
  normal: 1.0,
  hard: 0.7,
};

export interface WorldOptions {
  chapter: ChapterSpec;
  roster: Record<string, PuppetSpec>;
  heroSpecId: string;
  enemySpecId: string;
  bossSpecId: string;
  width: number;
  height: number;
  difficulty?: Difficulty;
  carryoverEggs?: number;
  autoPlay?: boolean;
  /** When true, realm loads in `"ready"` state waiting for explicit `world.start()`. */
  startPaused?: boolean;
  /** Optional realm poke tool already carried by hero from previous realm. */
  initialWeaponId?: string;
  /** Relic IDs already collected in earlier realms (8/8 unlocks Crown + Royal Sword!). */
  collectedRelics?: string[];
  /** Optional base path for crisp PNG relic drop sprites (e.g. `"/images/drops"`). */
  relicImageBase?: string;
  /** Remaining attempts for end-of-realm bonus calculation. */
  attemptsLeft?: number;
  onEvent?: (event: WorldEvent) => void;
}

export class GameWorld {
  readonly chapter: ChapterSpec;
  readonly realm: RealmTheme;
  readonly difficulty: Difficulty;
  roster: Record<string, PuppetSpec>;
  width: number;
  height: number;
  groundY: number;
  autoPlay: boolean;
  onEvent?: (event: WorldEvent) => void;

  phase: GamePhase = "intro";
  failReason: "time" | "hp" | null = null;
  tick = 0;
  phaseTicks = 0;
  playingTicks = 0;
  timeLimitSec: number;
  remainingTimeSec: number;
  attemptsLeft: number;
  boilFrame: 0 | 1 = 0;
  boilCounter = 0;
  /** Smoothly animated top/bottom cinematic letterbox bar height in logical pixels. */
  letterboxHeight = 0;

  hero: PuppetRuntime;
  enemies: PuppetRuntime[] = [];
  npcs: PuppetRuntime[] = [];
  obstacles: ObstacleRuntime[] = [];
  projectiles: ProjectileRuntime[] = [];
  pickups: WeaponPickupRuntime[] = [];
  pops: FloatingPop[] = [];

  camera: CameraState = {
    x: 0,
    y: 0,
    zoom: 1,
    shakeTicks: 0,
    shakeIntensity: 0,
  };

  /** Furthest forward distance reached along chapter direction (for checkpoint flag). */
  maxProgress = 0;
  /** Remaining unbroken obstacles at chapter clear (carries over into next chapter!). */
  unbrokenCarryover = 0;
  /** Relic IDs collected across the campaign so far (8/8 unlocks Crown + Royal Sword!). */
  collectedRelics: Set<string>;
  relicImageBase?: string;
  score = 0;

  private executedBeats = new Set<number>();
  private popSeq = 0;
  private projSeq = 0;
  private pickupSeq = 0;

  constructor(opts: WorldOptions) {
    this.chapter = opts.chapter;
    this.realm = REALMS[opts.chapter.realmId] ?? REALMS["skyfall-meadow"];
    this.difficulty = opts.difficulty ?? "normal";
    this.roster = opts.roster;
    this.width = opts.width;
    this.height = opts.height;
    this.groundY = opts.height - 42;
    this.autoPlay = opts.autoPlay ?? false;
    this.attemptsLeft = opts.attemptsLeft ?? 3;
    this.collectedRelics = new Set(opts.collectedRelics ?? []);
    this.relicImageBase = opts.relicImageBase;
    this.onEvent = opts.onEvent;

    // Base realistic speedrun par time per realm (~35-48s on Normal), scaled by difficulty
    const baseSec = Math.max(28, Math.round(opts.chapter.journey / 62));
    this.timeLimitSec = Math.round(
      baseSec * DIFFICULTY_TIME_MULTIPLIER[this.difficulty],
    );
    this.remainingTimeSec = this.timeLimitSec;

    const dir = opts.chapter.direction;
    const startX = dir === 1 ? 140 : opts.chapter.journey - 140;
    const allRelicsComplete = this.collectedRelics.size >= 8;

    this.hero = createPuppetRuntime({
      id: "hero",
      specId: opts.heroSpecId,
      role: "hero",
      x: startX,
      y: this.groundY,
      facing: dir,
      hp: 10,
      propVisible: allRelicsComplete || (opts.chapter.heroPropVisible ?? false),
      crownVisible:
        allRelicsComplete || (opts.chapter.heroCrownVisible ?? false),
      weaponId: allRelicsComplete
        ? "sacred_scepter"
        : (opts.initialWeaponId ?? "wooden_stick"),
    });

    // Spawn obstacles along chapter direction
    this.obstacles = opts.chapter.obstacles.map((o, idx) => {
      const worldX =
        dir === 1 ? o.location : Math.max(120, opts.chapter.journey - o.location);
      return {
        id: o.id ?? `obs-${idx}`,
        x: worldX,
        y: this.groundY - 46,
        w: 48,
        h: 46,
        kind: o.kind ?? "egg",
        hiddenBonus: o.hiddenBonus,
        frame: idx * 3,
        dying: false,
        dyingTicks: 0,
      };
    });

    // Spawn enemies + boss (each enemy gets a single fixed projectile type!)
    const defaultProjOrder: ProjectileKind[] = ["stone", "egg", "arrow"];
    this.enemies = opts.chapter.enemies.map((e, idx) => {
      const worldX =
        dir === 1 ? e.location : Math.max(160, opts.chapter.journey - e.location);
      const isBoss = Boolean(e.isBoss);
      const specId = e.specId ?? (isBoss ? opts.bossSpecId : opts.enemySpecId);
      return createPuppetRuntime({
        id: e.id ?? `enemy-${idx}`,
        specId,
        role: isBoss ? "boss" : "enemy",
        x: worldX,
        y: this.groundY,
        facing: (dir * -1) as Facing,
        hp: e.hp ?? (isBoss ? 8 : 3),
        scale: e.scale ?? 1,
        ammo: e.ammo,
        crownVisible: false,
        projectileKind:
          e.projectileKind ??
          defaultProjOrder[(opts.chapter.index + idx) % defaultProjOrder.length],
        weaponId: e.weaponId,
      });
    });

    // Classic Pokking carryover: unbroken eggs from previous chapter hatch near the finish!
    const extraCount = Math.min(4, opts.carryoverEggs ?? 0);
    for (let i = 0; i < extraCount; i++) {
      const loc = Math.max(200, opts.chapter.journey - 260 - i * 85);
      const worldX = dir === 1 ? loc : opts.chapter.journey - loc;
      this.enemies.push(
        createPuppetRuntime({
          id: `carryover-enemy-${i}`,
          specId: opts.enemySpecId,
          role: "enemy",
          x: worldX,
          y: this.groundY,
          facing: (dir * -1) as Facing,
          hp: 2,
          ammo: 1,
          projectileKind: "egg",
        }),
      );
    }

    // Optional goal NPC (e.g. Princess Nova at Realm VIII return!)
    if (opts.chapter.goalNpc) {
      const goalX = dir === 1 ? opts.chapter.journey - 40 : 60;
      this.npcs.push(
        createPuppetRuntime({
          id: opts.chapter.goalNpc.alias,
          specId: opts.chapter.goalNpc.specId,
          role: "npc",
          x: goalX,
          y: this.groundY,
          facing: opts.chapter.goalNpc.facing,
          hp: 99,
        }),
      );
    }

    // Start in ready gate if requested; otherwise start intro cutscene or playing
    if (opts.startPaused) {
      this.phase = "ready";
      this.phaseTicks = 0;
    } else if (opts.chapter.introBeats && opts.chapter.introBeats.length > 0) {
      this.phase = "intro";
      this.phaseTicks = 0;
      this.letterboxHeight = LETTERBOX_TARGET_HEIGHT;
    } else {
      this.phase = "playing";
    }

    this.snapCamera();
  }

  /**
   * Releases the `"ready"` start gate so cutscenes and the countdown timer begin.
   */
  start(): void {
    if (this.phase !== "ready") return;
    this.phaseTicks = 0;
    this.executedBeats.clear();
    if (this.chapter.introBeats && this.chapter.introBeats.length > 0) {
      this.phase = "intro";
    } else {
      this.phase = "playing";
    }
  }

  getSpec(specId: string): PuppetSpec {
    return (
      this.roster[specId] ??
      this.roster.king_classic ??
      Object.values(this.roster)[0]
    );
  }

  getProgress(): number {
    const dir = this.chapter.direction;
    const raw = dir === 1 ? this.hero.x : this.chapter.journey - this.hero.x;
    return Math.max(0, Math.min(this.chapter.journey, raw));
  }

  getProgressRatio(): number {
    return Math.min(1, this.getProgress() / Math.max(1, this.chapter.journey));
  }

  /**
   * Returns the retreat boundary progress (where the yellow flag stands).
   * Trails behind the hero's furthest forward progress so the player clearly sees
   * how far back they are allowed to walk.
   */
  getRetreatBoundaryProgress(): number {
    return Math.max(0, this.maxProgress - this.width * 0.45);
  }

  /**
   * Resizes the viewport cleanly (e.g. entering/exiting fullscreen) while keeping
   * all grounded entities anchored to the new ground line.
   */
  resize(width: number, height: number): void {
    const oldGroundY = this.groundY;
    this.width = Math.max(320, Math.round(width));
    this.height = Math.max(240, Math.round(height));
    this.groundY = this.height - 42;
    const dy = this.groundY - oldGroundY;
    if (dy !== 0) {
      this.hero.y += dy;
      for (const e of this.enemies) e.y += dy;
      for (const n of this.npcs) n.y += dy;
      for (const o of this.obstacles) o.y += dy;
      for (const p of this.projectiles) p.y += dy;
      for (const pk of this.pickups) pk.y += dy;
      for (const pop of this.pops) pop.y += dy;
    }
    this.snapCamera();
  }

  /**
   * Advances simulation by 1 deterministic tick (1/30s).
   */
  step(rawInput: InputState): void {
    this.tick++;
    this.phaseTicks++;

    if (this.phase === "ready") {
      // Gently breathe in place without starting timer or spawning attacks!
      this.hero.idleTicks++;
      this.updateLetterbox();
      return;
    }

    if (this.phase === "intro") {
      this.stepCutscene(this.chapter.introBeats ?? [], "playing");
    } else if (this.phase === "outro") {
      this.stepCutscene(this.chapter.outroBeats ?? [], "chapter_complete");
    } else if (this.phase === "playing") {
      const input = this.autoPlay ? this.computeAutoActorInput() : rawInput;
      this.stepPlaying(input);
    }

    this.stepActorTimers(this.hero);
    for (const e of this.enemies) this.stepActorTimers(e);
    for (const n of this.npcs) this.stepActorTimers(n);
    this.stepPops();
    this.updateCamera();
    this.updateLetterbox();
  }

  private updateLetterbox(): void {
    const anySpeaking =
      (this.hero.speech !== null && this.hero.speech.remainingTicks > 0) ||
      this.npcs.some((n) => n.speech !== null && n.speech.remainingTicks > 0) ||
      this.enemies.some((e) => e.speech !== null && e.speech.remainingTicks > 0);
    const target =
      this.phase === "intro" || this.phase === "outro" || anySpeaking
        ? LETTERBOX_TARGET_HEIGHT
        : 0;
    this.letterboxHeight += (target - this.letterboxHeight) * 0.14;
    if (Math.abs(target - this.letterboxHeight) < 0.35) {
      this.letterboxHeight = target;
    }
  }

  private emit(ev: WorldEvent): void {
    this.onEvent?.(ev);
  }

  private spawnPop(x: number, y: number, text: string, color = "#fbbf24"): void {
    this.pops.push({
      id: `pop-${++this.popSeq}`,
      x,
      y,
      vy: -1.6,
      text,
      color,
      remainingTicks: 26,
      totalTicks: 26,
    });
  }

  private stepPops(): void {
    for (const p of this.pops) {
      p.y += p.vy;
      p.remainingTicks--;
    }
    this.pops = this.pops.filter((p) => p.remainingTicks > 0);
  }

  private stepActorTimers(actor: PuppetRuntime): void {
    actor.idleTicks++;
    if (actor.pokeTicks > 0) actor.pokeTicks--;
    if (actor.pokeCooldown > 0) actor.pokeCooldown--;
    if (actor.stunTicks > 0) actor.stunTicks--;
    if (actor.hurtTicks > 0) actor.hurtTicks--;
    if (actor.crouchTicks > 0) actor.crouchTicks--;
    if (actor.stompBoostTicks > 0) actor.stompBoostTicks--;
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
  }

  private stepCutscene(beats: BeatCommand[], nextPhase: GamePhase): void {
    const elapsedSec = this.phaseTicks / FIXED_FPS;
    let latestEndSec = 0.6;

    beats.forEach((b, idx) => {
      const endSec = b.atSec + (b.durationSec ?? 0.8);
      if (endSec > latestEndSec) latestEndSec = endSec;

      if (!this.executedBeats.has(idx) && elapsedSec >= b.atSec) {
        this.executedBeats.add(idx);
        this.applyBeat(b);
      }
    });

    this.applyVerticalPhysics(this.hero);
    for (const npc of this.npcs) this.applyVerticalPhysics(npc);

    const anySpeechActive =
      this.hero.speech !== null || this.npcs.some((n) => n.speech !== null);

    if (
      elapsedSec >= latestEndSec + 0.25 &&
      this.hero.grounded &&
      !anySpeechActive
    ) {
      this.executedBeats.clear();
      this.phase = nextPhase;
      this.phaseTicks = 0;
      if (nextPhase === "chapter_complete") {
        this.emit({ type: "chapter_clear" });
      }
    }
  }

  private findCutsceneActor(alias: string): PuppetRuntime | undefined {
    if (alias === "hero" || alias === "king") return this.hero;
    return (
      this.npcs.find((n) => n.id === alias) ??
      this.enemies.find((e) => e.id === alias)
    );
  }

  private applyBeat(beat: BeatCommand): void {
    if (beat.action === "camera") {
      if (beat.shake) {
        this.camera.shakeTicks = Math.round(beat.shake * FIXED_FPS);
        this.camera.shakeIntensity = 6;
      }
      if (beat.zoom) {
        this.camera.zoom = beat.zoom;
      }
      return;
    }
    const actor = this.findCutsceneActor(beat.actor);
    if (!actor) return;

    switch (beat.action) {
      case "enter": {
        if (beat.entryMode === "sky") {
          actor.y = this.groundY - 260;
          actor.vy = 2;
          actor.grounded = false;
          actor.activity = "jump";
        }
        break;
      }
      case "say": {
        const ticks = Math.max(18, Math.round((beat.durationSec ?? 1.8) * FIXED_FPS));
        actor.speech = {
          text: beat.text ?? "...",
          remainingTicks: ticks,
          totalTicks: ticks,
          audioUrl: beat.audioUrl,
          awaitingAudio: Boolean(beat.audioUrl),
        };
        this.emit({
          type: "talk",
          actorId: actor.id,
          audioUrl: beat.audioUrl,
          onAudioLoadedDurationSec: (durSec) => {
            if (actor.speech && actor.speech.audioUrl === beat.audioUrl) {
              const syncedTicks = Math.max(15, Math.ceil(durSec * FIXED_FPS) + 4);
              actor.speech.remainingTicks = syncedTicks;
              actor.speech.totalTicks = syncedTicks;
            }
          },
          onAudioEnded: () => {
            if (actor.speech && actor.speech.audioUrl === beat.audioUrl) {
              actor.speech.remainingTicks = 2;
              actor.speech.awaitingAudio = false;
            }
          },
        });
        break;
      }
      case "emote": {
        actor.emote = beat.emote ?? "cheer";
        actor.emoteTicks = Math.round((beat.durationSec ?? 1.2) * FIXED_FPS);
        break;
      }
      case "react": {
        actor.emotion = beat.emotion ?? "surprised";
        actor.emotionTicks = Math.round((beat.durationSec ?? 1.0) * FIXED_FPS);
        break;
      }
      case "poke": {
        this.triggerPoke(actor);
        break;
      }
      case "jump": {
        if (actor.grounded) {
          actor.vy = JUMP_VELOCITY * 0.85;
          actor.grounded = false;
          this.emit({ type: "jump", actorId: actor.id });
        }
        break;
      }
      case "turn": {
        if (beat.direction) actor.facing = beat.direction;
        break;
      }
      case "equip": {
        actor.crownVisible = beat.visible ?? true;
        if (beat.visible ?? true) {
          actor.weaponId = "sacred_scepter";
          actor.propVisible = true;
        }
        break;
      }
      default:
        break;
    }
  }

  /**
   * Built-in Auto-Actor controller for Cartoon / Watch Mode!
   * Walks forward, leaps eggs, DUCKS under incoming projectiles & telegraphed enemy/boss pokes,
   * retreats briefly to recover HP if low, stomps crouching enemies, picks up the Crown, and wins!
   */
  private computeAutoActorInput(): InputState {
    const dir = this.chapter.direction;
    const input: InputState = {
      left: dir === -1,
      right: dir === 1,
      jump: false,
      poke: false,
      crouch: false,
    };

    // If a physical Boss Relic or Crown pickup is on the ground, walk straight to it!
    const keyPickup = this.pickups.find(
      (p) => p.kind === "relic" || p.kind === "crown",
    );
    if (keyPickup) {
      const dx = keyPickup.x - this.hero.x;
      input.left = dx < -10;
      input.right = dx > 10;
      return input;
    }

    for (const obs of this.obstacles) {
      if (obs.dying) continue;
      const ahead = (obs.x + obs.w / 2 - this.hero.x) * dir;
      if (ahead > 28 && ahead < 115 && this.hero.grounded) {
        input.jump = true;
        break;
      }
    }

    for (const proj of this.projectiles) {
      const ahead = (proj.x - this.hero.x) * dir;
      if (ahead > 12 && ahead < 115 && this.hero.grounded) {
        if (proj.y < this.hero.y - 68) {
          input.crouch = true;
          input.left = false;
          input.right = false;
        } else {
          input.jump = true;
        }
        break;
      }
    }

    const heroSpec = this.getSpec(this.hero.specId);
    const weapon = getWeaponById(this.hero.weaponId);
    const reach = (heroSpec.pokeReach ?? 56) + (weapon?.bonusReach ?? 0) + 38;
    for (const enemy of this.enemies) {
      if (enemy.dying) continue;
      const ahead = (enemy.x - this.hero.x) * dir;
      const absDist = Math.abs(enemy.x - this.hero.x);

      // Retreat safely to recover HP if critically hurt!
      if (this.hero.hp <= 3 && absDist < 190) {
        input.left = dir === 1;
        input.right = dir === -1;
        return input;
      }

      // Duck cleanly underneath telegraphed enemy/boss pokes!
      if (enemy.pokeTicks > 0 && absDist < 145 && this.hero.grounded) {
        input.crouch = true;
        input.left = false;
        input.right = false;
        input.poke = false;
        break;
      }

      if (ahead > 10 && ahead < reach) {
        if (enemy.crouchTicks > 0 && this.hero.grounded) {
          input.jump = true;
        } else {
          input.poke = true;
          if (ahead < 82) {
            input.left = false;
            input.right = false;
          }
        }
        break;
      }
    }

    return input;
  }

  private triggerPoke(actor: PuppetRuntime): boolean {
    if (
      actor.pokeTicks > 0 ||
      actor.pokeCooldown > 0 ||
      actor.stunTicks > 0 ||
      actor.dying ||
      actor.activity === "crouch"
    ) {
      return false;
    }
    actor.attackKind = "poke";
    actor.pokeTicks = actor.pokeDuration;
    // Fair telegraphed recovery windows so players can duck & counter-poke Bosses!
    actor.pokeCooldown =
      actor.pokeDuration +
      (actor.role === "hero" ? 3 : actor.role === "boss" ? 42 : 30);
    actor.pokeHitLanded = false;
    actor.activity = "poke";
    this.emit({ type: "poke", actorId: actor.id });
    return true;
  }

  private defeatEnemy(enemy: PuppetRuntime, label?: string): void {
    enemy.dying = true;
    enemy.dyingTicks = 14;
    enemy.crouchTicks = 0;
    enemy.emotion = "dizzy";
    enemy.emotionTicks = 20;
    this.score += enemy.role === "boss" ? 1000 : 250;
    this.spawnPop(
      enemy.x,
      enemy.y - 135,
      label ?? (enemy.role === "boss" ? "KO!" : "POKED!"),
      "#ef4444",
    );
    this.emit({ type: "enemy_down", actorId: enemy.id });

    // Realm Boss drops that realm's Grand Relic (1 per realm, 8 total -> Crown & Royal Sword!)
    if (enemy.role === "boss" && this.chapter.bossRelicId) {
      this.pickups.push({
        id: `pickup-relic-${++this.pickupSeq}`,
        kind: "relic",
        relicId: this.chapter.bossRelicId,
        x: enemy.x,
        y: this.groundY - 46,
        vy: -10.5,
        bobTick: 0,
      });
    } else if (enemy.crownVisible) {
      enemy.crownVisible = false;
      this.pickups.push({
        id: `pickup-crown-${++this.pickupSeq}`,
        kind: "crown",
        x: enemy.x,
        y: this.groundY - 46,
        vy: -10.5,
        bobTick: 0,
      });
    }

    // Drop enemy's equipped realm poke tool for hero to pick up!
    if (enemy.weaponId) {
      this.pickups.push({
        id: `pickup-${++this.pickupSeq}`,
        kind: "weapon",
        weaponId: enemy.weaponId,
        x: enemy.x + (enemy.role === "boss" ? -42 : 0),
        y: this.groundY - 26,
        vy: -7.5,
        bobTick: 0,
      });
      enemy.weaponId = undefined;
    }
  }

  private applyHeroHurt(label: string, stunTicks: number): void {
    const hero = this.hero;
    hero.stunTicks = stunTicks;
    hero.hurtTicks = 16;
    hero.ticksSinceHit = 0;
    hero.recovering = false;
    hero.hp = Math.max(0, hero.hp - 1);
    hero.emotion = stunTicks >= 30 ? "dizzy" : "surprised";
    hero.emotionTicks = stunTicks;
    this.score = Math.max(0, this.score - 150);
    this.camera.shakeTicks = 8;
    this.camera.shakeIntensity = 5;
    this.spawnPop(hero.x, hero.y - 125, `${label} -150`, "#ef4444");
    this.emit({ type: "hurt", actorId: hero.id });

    if (hero.hp <= 0) {
      this.failReason = "hp";
      this.phase = "failed";
      this.phaseTicks = 0;
      this.emit({ type: "chapter_fail" });
    }
  }

  private stepPlaying(input: InputState): void {
    const hero = this.hero;
    const heroSpec = this.getSpec(hero.specId);
    const heroWeapon = getWeaponById(hero.weaponId);

    // 0. Real countdown timer (speed matters; running out of time fails the realm!)
    this.playingTicks++;
    this.remainingTimeSec = Math.max(
      0,
      this.timeLimitSec - this.playingTicks / FIXED_FPS,
    );
    if (this.remainingTimeSec <= 0 && !this.autoPlay) {
      this.failReason = "time";
      this.phase = "failed";
      this.phaseTicks = 0;
      hero.activity = "stunned";
      hero.emotion = "dizzy";
      hero.emotionTicks = 90;
      this.emit({ type: "chapter_fail" });
      return;
    }

    // 0b. Retreat-to-Recover HP regeneration!
    // Stepping back safely out of combat (>= 145px from enemies for 2.2s) restores HP over time.
    hero.ticksSinceHit++;
    const closestEnemyDist = this.enemies.reduce(
      (min, e) => (e.dying ? min : Math.min(min, Math.abs(e.x - hero.x))),
      Infinity,
    );
    if (
      hero.hp < hero.maxHp &&
      hero.ticksSinceHit >= 66 &&
      closestEnemyDist >= 145 &&
      hero.stunTicks === 0
    ) {
      hero.recovering = true;
      if ((hero.ticksSinceHit - 66) % 36 === 0) {
        hero.hp = Math.min(hero.maxHp, hero.hp + 1);
        this.spawnPop(hero.x, hero.y - 130, "+1 HP", "#34d399");
        this.emit({ type: "heal", actorId: hero.id });
      }
    } else {
      hero.recovering = false;
    }

    // 1. Hero crouch (`ArrowDown` / `S`) vs horizontal movement
    const wantsCrouch =
      Boolean(input.crouch) &&
      hero.grounded &&
      hero.stunTicks === 0 &&
      !hero.dying &&
      hero.pokeTicks === 0;

    let moveDir = 0;
    if (!wantsCrouch && hero.stunTicks === 0 && !hero.dying) {
      if (input.right && !input.left) moveDir = 1;
      else if (input.left && !input.right) moveDir = -1;
    }

    if (wantsCrouch) {
      hero.activity = "crouch";
    } else if (moveDir !== 0) {
      hero.facing = moveDir as Facing;
      hero.x += moveDir * MOVE_SPEED;
      hero.walkPhase += 0.42;
      if (hero.grounded && hero.pokeTicks === 0) hero.activity = "walk";

      // Boiling-line sky animation while moving
      this.boilCounter = (this.boilCounter + 1) % 4;
      if (this.boilCounter === 0) {
        this.boilFrame = this.boilFrame === 0 ? 1 : 0;
      }
    } else if (hero.grounded && hero.pokeTicks === 0) {
      hero.activity = hero.stunTicks > 0 ? "stunned" : "idle";
    }

    // Clamp to chapter world bounds (respecting yellow-flag retreat boundary)
    const dir = this.chapter.direction;
    const progress = this.getProgress();
    if (progress > this.maxProgress) this.maxProgress = progress;
    const minBackProgress = this.getRetreatBoundaryProgress();

    if (dir === 1) {
      hero.x = Math.max(
        Math.max(40, minBackProgress),
        Math.min(this.chapter.journey, hero.x),
      );
    } else {
      const maxRight = this.chapter.journey - minBackProgress;
      hero.x = Math.max(
        0,
        Math.min(Math.min(this.chapter.journey - 40, maxRight), hero.x),
      );
    }

    // 2. Hero jump (including post-stomp super-bounce boost!)
    if (input.jump && hero.stunTicks === 0) {
      if (hero.stompBoostTicks > 0 && hero.vy < 0) {
        hero.vy = -20.5;
        hero.stompBoostTicks = 0;
        this.spawnPop(hero.x, hero.y - 90, "BOING!", "#38bdf8");
        this.emit({ type: "jump", actorId: hero.id });
      } else if (hero.grounded) {
        hero.vy = JUMP_VELOCITY;
        hero.grounded = false;
        hero.activity = "jump";
        this.emit({ type: "jump", actorId: hero.id });
      }
    }

    // 3. Hero POKE
    if (input.poke && !wantsCrouch) {
      this.triggerPoke(hero);
    }

    // 4. Vertical physics
    this.applyVerticalPhysics(hero);

    // Effective collider height shrinks cleanly while crouching so projectiles AND enemy pokes pass overhead!
    const hHalfW = (heroSpec.collider.width * hero.scale) / 2;
    const fullHeroHeight = heroSpec.collider.height * hero.scale;
    const hHeight =
      hero.activity === "crouch" ? fullHeroHeight * 0.5 : fullHeroHeight;

    // 5. Active Hero POKE hitbox resolution (with weapon damage + reach + enemy crouch dodge!)
    const heroPose = resolvePuppetPose(hero, heroSpec);
    if (heroPose.pokeActive && !hero.pokeHitLanded) {
      const reach =
        ((heroSpec.pokeReach ?? 56) + (heroWeapon?.bonusReach ?? 0)) * hero.scale;
      const damage = 1 + (heroWeapon?.bonusDamage ?? 0);
      const pokeMinX =
        hero.facing === 1 ? hero.x + hHalfW - 10 : hero.x - hHalfW - reach;
      const pokeMaxX =
        hero.facing === 1 ? hero.x + hHalfW + reach : hero.x - hHalfW + 10;

      for (const enemy of this.enemies) {
        if (enemy.dying) continue;
        const eSpec = this.getSpec(enemy.specId);
        const eHalfW =
          (eSpec.collider.width * (eSpec.scale ?? 1) * enemy.scale) / 2;
        const overlapsX =
          enemy.x + eHalfW >= pokeMinX && enemy.x - eHalfW <= pokeMaxX;
        const overlapsY = Math.abs(enemy.y - hero.y) < 95;

        if (overlapsX && overlapsY) {
          hero.pokeHitLanded = true;

          // Tactical enemy crouch dodges straight horizontal poke!
          if (enemy.crouchTicks > 0 && enemy.grounded) {
            this.spawnPop(enemy.x, enemy.y - 88, "DUCKED!", "#a78bfa");
            this.emit({ type: "poke", actorId: enemy.id });
            break;
          }

          enemy.hp = Math.max(0, enemy.hp - damage);
          enemy.hitCounter++;
          enemy.hurtTicks = 12;
          enemy.emotion = "surprised";
          enemy.emotionTicks = 22;
          enemy.x += hero.facing * (enemy.role === "boss" ? 36 : 64);
          enemy.vy = -5.5;
          enemy.grounded = false;
          this.score += 100 * damage;
          this.camera.shakeTicks = 6;
          this.camera.shakeIntensity = 4;
          this.spawnPop(
            enemy.x,
            enemy.y - 115,
            damage > 1 ? `POKE x${damage}!` : "POKE!",
            "#fbbf24",
          );
          this.emit({ type: "poke_hit", actorId: enemy.id });

          if (enemy.hp <= 0) {
            this.defeatEnemy(enemy);
          } else {
            // Deterministic tactical crouch dodge after taking poke hits!
            const shouldDuck =
              enemy.role === "boss"
                ? enemy.hitCounter % 3 === 0
                : enemy.hitCounter % 2 === 1;
            if (shouldDuck) {
              enemy.crouchTicks = 44;
              enemy.activity = "crouch";
            }
          }
          break;
        }
      }

      // Bonus: poke can also deflect incoming enemy projectiles!
      for (const proj of this.projectiles) {
        if (
          proj.x >= pokeMinX &&
          proj.x <= pokeMaxX &&
          Math.abs(proj.y - (hero.y - 68)) < 48
        ) {
          proj.remainingRange = 0;
          this.spawnPop(proj.x, proj.y - 12, "PING!", "#38bdf8");
          this.emit({ type: "poke_hit" });
        }
      }
    }

    // 6. Obstacles (Eggs) — stomp from top bounces (+ jump super-boost + hidden +1 attempt!)
    for (const obs of this.obstacles) {
      if (obs.dying) {
        obs.dyingTicks--;
        continue;
      }
      obs.frame++;
      const overlapX =
        hero.x + hHalfW - 8 > obs.x && hero.x - hHalfW + 8 < obs.x + obs.w;
      const overlapY = hero.y > obs.y && hero.y - hHeight < obs.y + obs.h;

      if (overlapX && overlapY) {
        const stomping = hero.vy > 0 && hero.y - hero.vy <= obs.y + 18;
        if (stomping) {
          const superJump = Boolean(input.jump);
          hero.vy = superJump ? -20.5 : -14.8;
          hero.stompBoostTicks = superJump ? 0 : 6;
          hero.grounded = false;
          obs.dying = true;
          obs.dyingTicks = 12;
          this.score += 50;
          if (obs.hiddenBonus === "attempt") {
            this.attemptsLeft++;
            this.spawnPop(obs.x + obs.w / 2, obs.y - 16, "+1 LIFE!", "#34d399");
            this.emit({ type: "extra_attempt" });
          } else {
            this.spawnPop(
              obs.x + obs.w / 2,
              obs.y - 10,
              superJump ? "SUPER BOING!" : "BOING!",
              "#38bdf8",
            );
            this.emit({ type: "stomp" });
          }
        } else if (hero.stunTicks === 0) {
          obs.dying = true;
          obs.dyingTicks = 12;
          this.applyHeroHurt("OUCH!", 34);
          if (this.phase === "failed") return;
        }
      }
    }
    this.obstacles = this.obstacles.filter((o) => !o.dying || o.dyingTicks > 0);

    // 7. Dropped Realm Weapon Pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.bobTick++;
      if (pk.y < this.groundY - 26 || pk.vy < 0) {
        pk.y += pk.vy;
        pk.vy += GRAVITY * 0.6;
        if (pk.y >= this.groundY - 26) {
          pk.y = this.groundY - 26;
          pk.vy = 0;
        }
      }
      if (Math.abs(hero.x - pk.x) < hHalfW + 30 && Math.abs(hero.y - this.groundY) < 75) {
        this.pickups.splice(i, 1);

        if (pk.kind === "relic" && pk.relicId) {
          this.collectedRelics.add(pk.relicId);
          this.score += 500;
          const relic = getRelicById(pk.relicId);
          const count = this.collectedRelics.size;
          this.emit({
            type: "relic_pickup",
            actorId: hero.id,
            relicId: pk.relicId,
          });
          // Crown & Royal Sword are awarded on the centered Victory Celebration screen after Realm VIII!
          if (count >= 8) {
            this.spawnPop(
              hero.x,
              hero.y - 155,
              "ALL 8 RELICS (8/8)!",
              "#FBB040",
            );
            this.emit({
              type: "crown_pickup",
              actorId: hero.id,
            });
          } else if (this.chapter.index === 7) {
            this.spawnPop(
              hero.x,
              hero.y - 155,
              `FINAL REALM RELIC (${count}/8)!`,
              "#FBB040",
            );
            this.emit({
              type: "crown_pickup",
              actorId: hero.id,
            });
          } else {
            this.spawnPop(
              hero.x,
              hero.y - 145,
              `${relic?.name ?? "RELIC"} (${count}/8)!`,
              "#FBB040",
            );
          }
          continue;
        }

        if (pk.kind === "crown") {
          hero.crownVisible = true;
          this.score += 500;
          this.spawnPop(hero.x, hero.y - 150, "CROWN RECLAIMED!", "#FBB040");
          this.emit({ type: "crown_pickup", actorId: hero.id });
          continue;
        }

        const nextW = getWeaponById(pk.weaponId);
        const curW = getWeaponById(hero.weaponId);

        // Never downgrade a stronger equipped tool! Weaker drops grant +100 bonus score.
        const isUpgrade =
          !curW ||
          !nextW ||
          nextW.bonusDamage > curW.bonusDamage ||
          (nextW.bonusDamage === curW.bonusDamage &&
            nextW.bonusReach > curW.bonusReach);

        if (isUpgrade) {
          hero.weaponId = pk.weaponId;
          this.spawnPop(
            hero.x,
            hero.y - 135,
            nextW ? `${nextW.name} +${nextW.bonusDamage} DMG` : "TOOL EQUIPPED!",
            "#fbbf24",
          );
          this.emit({ type: "pickup", actorId: hero.id, weaponId: pk.weaponId });
        } else {
          this.score += 100;
          this.spawnPop(hero.x, hero.y - 135, "+100 BONUS", "#34d399");
          this.emit({ type: "pickup", actorId: hero.id, weaponId: hero.weaponId });
        }
      }
    }

    // 8. Enemies AI + Active Pursuit POKE + Stomp-on-Crouch + Single-Type Projectiles
    for (const enemy of this.enemies) {
      if (enemy.dying) {
        enemy.dyingTicks--;
        continue;
      }
      this.applyVerticalPhysics(enemy);
      const eSpec = this.getSpec(enemy.specId);
      const eScale = (eSpec.scale ?? 1) * enemy.scale;
      const eHalfW = (eSpec.collider.width * eScale) / 2;
      const eFullH = eSpec.collider.height * eScale;
      const eHeight = enemy.crouchTicks > 0 ? eFullH * 0.56 : eFullH;

      const distToHero = hero.x - enemy.x;
      const absDist = Math.abs(distToHero);

      // Face toward hero when near
      if (absDist < this.width * 0.85 && enemy.pokeTicks === 0) {
        enemy.facing = distToHero >= 0 ? 1 : -1;
      }

      // Crouching enemy holds guard; bosses close to melee POKE distance (54px),
      // while ranged throwing enemies keep smart throwing spacing (105px)!
      const minPursuitDist = enemy.role === "boss" ? 54 : 105;
      if (enemy.crouchTicks > 0 && enemy.grounded) {
        enemy.activity = "crouch";
      } else if (
        absDist < this.width * 0.78 &&
        absDist > minPursuitDist &&
        enemy.hurtTicks === 0 &&
        enemy.pokeTicks === 0
      ) {
        const spd = enemy.role === "boss" ? 2.1 : 2.5;
        enemy.x += enemy.facing * spd;
        enemy.walkPhase += 0.28;
        enemy.activity = "walk";
      } else if (enemy.pokeTicks === 0) {
        enemy.activity = "idle";
      }

      // ONLY Bosses actively POKE! Regular enemies throw projectiles only.
      const enemyPokeReach = 58;
      if (
        enemy.role === "boss" &&
        enemy.crouchTicks === 0 &&
        enemy.hurtTicks === 0 &&
        absDist <= eHalfW + hHalfW + enemyPokeReach * 0.72 &&
        Math.abs(hero.y - enemy.y) < 75
      ) {
        this.triggerPoke(enemy);
      }

      // Resolve Boss active POKE hitbox against hero (horizontal chest-height strike — DUCKABLE!)
      const enemyPose = resolvePuppetPose(enemy, eSpec);
      if (
        enemy.role === "boss" &&
        enemyPose.pokeActive &&
        !enemy.pokeHitLanded &&
        hero.stunTicks === 0
      ) {
        const ePokeMinX =
          enemy.facing === 1
            ? enemy.x + eHalfW - 14
            : enemy.x - eHalfW - enemyPokeReach;
        const ePokeMaxX =
          enemy.facing === 1
            ? enemy.x + eHalfW + enemyPokeReach
            : enemy.x - eHalfW + 14;
        const hitX = hero.x + hHalfW >= ePokeMinX && hero.x - hHalfW <= ePokeMaxX;
        // Strike band sits at chest/shoulder height (enemy.y - 68 .. enemy.y - 105)
        // Standing hero top is hero.y - 122 -> hit! Crouching hero top is hero.y - 61 -> CLEANLY DUCKS UNDER!
        const pokeBottomY = enemy.y - Math.max(66, eFullH * 0.54);
        const pokeTopY = enemy.y - eFullH * 0.88;
        const heroTopY = hero.y - hHeight;
        const hitY = hero.y >= pokeTopY && heroTopY <= pokeBottomY;
        if (hitX && hitY) {
          enemy.pokeHitLanded = true;
          hero.vy = -7.5;
          hero.grounded = false;
          hero.x += enemy.facing * 42;
          this.applyHeroHurt("POKED!", 26);
          if (this.phase === "failed") return;
        } else if (hitX && hero.activity === "crouch") {
          enemy.pokeHitLanded = true;
          this.spawnPop(hero.x, hero.y - 82, "DUCKED!", "#38bdf8");
        }
      }

      // Throw is a separate attack mode: telegraph, release on frame 4, recover.
      if (enemy.fireCooldown > 0) enemy.fireCooldown--;
      if (enemy.attackKind === "throw" && enemy.pokeTicks >= 8 && (enemy.hurtTicks > 0 || enemy.stunTicks > 0 || enemy.crouchTicks > 0)) {
        enemy.pokeTicks = 0;
        enemy.attackKind = undefined;
      }
      const minThrowDist = enemy.role === "boss" ? 120 : 85;
      if (
        enemy.crouchTicks === 0 && enemy.pokeTicks === 0 &&
        absDist < this.width * 0.75 && absDist > minThrowDist &&
        enemy.ammo > 0 && enemy.fireCooldown === 0 &&
        enemy.hurtTicks === 0 && enemy.stunTicks === 0
      ) {
        enemy.fireCooldown = enemy.role === "boss" ? 54 : 64;
        enemy.attackKind = "throw";
        enemy.pokeDuration = 12;
        enemy.pokeTicks = 12;
        enemy.pokeHitLanded = false;
        enemy.activity = "idle";
      }
      if (enemy.attackKind === "throw" && enemy.pokeTicks === 8 && !enemy.pokeHitLanded) {
        enemy.pokeHitLanded = true;
        enemy.ammo--;
        const hand = getWorldHand({...enemy, pokeTicks: 7}, eSpec);
        const kind = enemy.projectileKind;
        const vx =
          enemy.facing *
          (kind === "arrow" ? 11.2 : kind === "stone" ? 8.8 : 8.2);
        const vy = kind === "arrow" ? -4.0 : kind === "stone" ? -11.6 : -12.4;
        const gravity =
          kind === "arrow" ? 0.16 : kind === "stone" ? 0.42 : 0.38;
        this.projectiles.push({
          id: `proj-${++this.projSeq}`,
          ownerId: enemy.id,
          kind,
          x: hand.x,
          y: hand.y,
          vx,
          vy,
          gravity,
          w: kind === "arrow" ? 20 : 14,
          h: kind === "arrow" ? 6 : 14,
          remainingRange: 1050,
          color:
            kind === "egg"
              ? "#00a2e8"
              : kind === "arrow"
                ? "#f59e0b"
                : "#71717a",
          rotation: Math.atan2(vy, vx),
        });
        this.emit({ type: "shoot", actorId: enemy.id });
      }

      // Stomp-on-head (especially lethal against crouching enemies!) vs body collision
      const collideX = Math.abs(hero.x - enemy.x) < hHalfW + eHalfW - 16;
      const enemyTopY = enemy.y - eHeight;
      const collideY = hero.y > enemyTopY && hero.y - hHeight < enemy.y;
      if (collideX && collideY && enemy.hurtTicks === 0) {
        const heroStomping =
          hero.vy > 0 && hero.y - hero.vy <= enemyTopY + 28;
        if (heroStomping) {
          const stompDmg =
            (enemy.crouchTicks > 0 ? 3 : 1) + (heroWeapon?.bonusDamage ?? 0);
          hero.vy = input.jump ? -19 : -15.2;
          hero.grounded = false;
          enemy.hp = Math.max(0, enemy.hp - stompDmg);
          enemy.hurtTicks = 14;
          enemy.crouchTicks = 0;
          enemy.emotion = "dizzy";
          enemy.emotionTicks = 26;
          this.score += 150;
          this.camera.shakeTicks = 6;
          this.camera.shakeIntensity = 4;
          if (enemy.hp <= 0) {
            this.defeatEnemy(enemy, "CRUSH!");
          } else {
            this.spawnPop(enemy.x, enemyTopY - 12, "STOMP!", "#38bdf8");
            this.emit({ type: "stomp", actorId: enemy.id });
          }
        } else if (hero.stunTicks === 0) {
          hero.vy = -8;
          hero.grounded = false;
          hero.x += hero.x < enemy.x ? -32 : 32;
          enemy.x += hero.x < enemy.x ? 56 : -56;
          this.applyHeroHurt("BONK!", 32);
          if (this.phase === "failed") return;
        }
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dying || e.dyingTicks > 0);

    // 9. Parabolic Gravity Projectiles (stones, arrows, lobbed eggs — crouch ducks under high ones!)
    for (const proj of this.projectiles) {
      proj.x += proj.vx;
      proj.y += proj.vy;
      proj.vy += proj.gravity;
      proj.rotation = Math.atan2(proj.vy, proj.vx);
      proj.remainingRange -= Math.abs(proj.vx);

      if (proj.y >= this.groundY - 4) {
        proj.remainingRange = 0;
        continue;
      }

      const hitHero =
        Math.abs(proj.x - hero.x) < hHalfW - 4 &&
        proj.y >= hero.y - hHeight &&
        proj.y <= hero.y - 8;
      if (hitHero) {
        proj.remainingRange = 0;
        if (hero.stunTicks === 0) {
          this.applyHeroHurt("HIT!", 28);
          if (this.phase === "failed") return;
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.remainingRange > 0);

    // 10. Check chapter finish (reached goal flag, boss defeated, AND dropped Relic/Crown collected!)
    const aliveBoss = this.enemies.some((e) => e.role === "boss" && !e.dying);
    const uncollectedKeyDrop = this.pickups.some(
      (p) => p.kind === "relic" || p.kind === "crown",
    );
    const reachedGoal = this.getProgress() >= this.chapter.journey - 48;

    if (reachedGoal && !aliveBoss && !uncollectedKeyDrop) {
      this.unbrokenCarryover = this.obstacles.filter((o) => !o.dying).length;
      const timeBonus = Math.round(this.remainingTimeSec * 40);
      const attemptBonus = Math.max(0, this.attemptsLeft) * ATTEMPT_CLEAR_BONUS;
      this.score += timeBonus + attemptBonus;
      if (timeBonus > 0) {
        this.spawnPop(hero.x, hero.y - 140, `TIME +${timeBonus}`, "#34d399");
      }
      if (attemptBonus > 0) {
        this.spawnPop(
          hero.x,
          hero.y - 168,
          `LIVES +${attemptBonus}`,
          "#fbbf24",
        );
      }
      this.hero.activity = "idle";
      if (this.chapter.outroBeats && this.chapter.outroBeats.length > 0) {
        this.phase = "outro";
        this.phaseTicks = 0;
        this.executedBeats.clear();
      } else {
        this.phase = "chapter_complete";
        this.emit({ type: "chapter_clear" });
      }
    }
  }

  private applyVerticalPhysics(actor: PuppetRuntime): void {
    if (!actor.grounded || actor.vy < 0) {
      actor.y += actor.vy;
      actor.vy += GRAVITY;
      if (actor.y >= this.groundY) {
        actor.y = this.groundY;
        actor.vy = 0;
        actor.grounded = true;
        if (actor.activity === "jump") actor.activity = "idle";
      }
    }
  }

  private snapCamera(): void {
    const target =
      this.hero.x - this.width * (this.chapter.direction === 1 ? 0.36 : 0.64);
    this.camera.x = Math.max(
      -80,
      Math.min(this.chapter.journey - this.width + 120, target),
    );
  }

  private updateCamera(): void {
    const lead = this.chapter.direction === 1 ? 0.36 : 0.64;
    const desired = this.hero.x - this.width * lead;
    const clamped = Math.max(
      -80,
      Math.min(Math.max(0, this.chapter.journey - this.width + 120), desired),
    );
    this.camera.x += (clamped - this.camera.x) * 0.16;
    if (this.camera.shakeTicks > 0) this.camera.shakeTicks--;
  }

  /**
   * Renders the entire world frame onto a 2D canvas context.
   */
  render(ctx: CanvasRenderingContext2D, getImage: ImageLookup): void {
    const shakeX =
      this.camera.shakeTicks > 0
        ? Math.sin(this.tick * 2.7) * this.camera.shakeIntensity
        : 0;
    const shakeY =
      this.camera.shakeTicks > 0
        ? Math.cos(this.tick * 3.3) * this.camera.shakeIntensity * 0.6
        : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Stage background, mountains, ground & flags
    renderStage(ctx, {
      width: this.width,
      height: this.height,
      groundY: this.groundY,
      cameraX: this.camera.x,
      journey: this.chapter.journey,
      direction: this.chapter.direction,
      boilFrame: this.boilFrame,
      checkpointProgress: this.getRetreatBoundaryProgress(),
      realm: this.realm,
      getImage,
    });

    // 2. Obstacles (eggs)
    for (const obs of this.obstacles) {
      renderObstacle(
        ctx,
        obs.x - this.camera.x,
        this.groundY,
        obs.w,
        obs.h,
        obs.frame,
        obs.dying,
        obs.hiddenBonus,
      );
    }

    // 3. Dropped realm weapon pickups, Boss Relics & Royal Crown trophy
    for (const pk of this.pickups) {
      if (pk.kind === "relic") {
        const relic = getRelicById(pk.relicId);
        if (!relic) continue;
        const relicImg =
          (this.relicImageBase
            ? getImage(`${this.relicImageBase}/${relic.id}.png`)
            : undefined) ?? getImage(relic.src);
        renderRelicPickup(
          ctx,
          pk.x - this.camera.x,
          pk.y,
          pk.bobTick,
          relic.name,
          relic.realmIndex + 1,
          relicImg,
        );
        continue;
      }
      if (pk.kind === "crown") {
        renderCrownPickup(ctx, pk.x - this.camera.x, pk.y, pk.bobTick);
        continue;
      }
      const wSpec = getWeaponById(pk.weaponId);
      if (!wSpec) continue;
      renderWeaponPickup(
        ctx,
        pk.x - this.camera.x,
        pk.y,
        pk.bobTick,
        wSpec.name,
        wSpec.bonusDamage,
        wSpec.color,
        getImage(wSpec.src),
      );
    }

    // 4. Goal NPCs
    for (const npc of this.npcs) {
      const screenActor: PuppetRuntime = { ...npc, x: npc.x - this.camera.x };
      renderPuppet(ctx, screenActor, this.getSpec(npc.specId), getImage);
    }

    // 5. Enemies (with tiny HP bar above boss/damaged enemy)
    for (const enemy of this.enemies) {
      const sx = enemy.x - this.camera.x;
      if (sx < -140 || sx > this.width + 140) continue;
      const spec = this.getSpec(enemy.specId);
      renderPuppet(ctx, { ...enemy, x: sx }, spec, getImage);
      if (enemy.hp < enemy.maxHp || enemy.role === "boss") {
        const bw = enemy.role === "boss" ? 72 : 44;
        const barY =
          enemy.y -
          spec.collider.height * (spec.scale ?? 1) * enemy.scale -
          14;
        ctx.fillStyle = "rgba(24,24,27,0.75)";
        ctx.fillRect(sx - bw / 2, barY, bw, 6);
        ctx.fillStyle = enemy.role === "boss" ? "#f59e0b" : "#ef4444";
        ctx.fillRect(
          sx - bw / 2 + 1,
          barY + 1,
          ((bw - 2) * enemy.hp) / Math.max(1, enemy.maxHp),
          4,
        );
      }
    }

    // 6. Thrown Parabolic Projectiles (geometric stones, arrows, eggs)
    for (const proj of this.projectiles) {
      const sx = proj.x - this.camera.x;
      ctx.save();
      ctx.translate(sx, proj.y);
      ctx.rotate(proj.rotation);
      ctx.strokeStyle = "#18181b";
      ctx.lineWidth = 2;
      if (proj.kind === "arrow") {
        ctx.fillStyle = "#fff8eb";
        ctx.fillRect(-12, -2, 20, 4);
        ctx.fillStyle = proj.color;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(4, -5);
        ctx.lineTo(4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (proj.kind === "egg") {
        ctx.fillStyle = proj.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = proj.color;
        ctx.beginPath();
        ctx.moveTo(-7, -3);
        ctx.lineTo(-1, -8);
        ctx.lineTo(7, -4);
        ctx.lineTo(6, 5);
        ctx.lineTo(-4, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Hero Puppet + live overhead HP bar whenever damaged or recovering
    const heroScreenX = this.hero.x - this.camera.x;
    const heroSpec = this.getSpec(this.hero.specId);
    renderPuppet(
      ctx,
      { ...this.hero, x: heroScreenX },
      heroSpec,
      getImage,
    );
    if (this.hero.hp < this.hero.maxHp && this.phase === "playing") {
      const bw = 54;
      const crownExtra = this.hero.crownVisible ? 26 : 0;
      const barY =
        this.hero.y -
        heroSpec.collider.height * this.hero.scale -
        crownExtra -
        14;
      ctx.fillStyle = "rgba(20, 18, 16, 0.85)";
      ctx.fillRect(heroScreenX - bw / 2, barY, bw, 7);
      ctx.fillStyle = this.hero.recovering
        ? "#34d399"
        : this.hero.hp <= 3
          ? "#ea433e"
          : "#fbbf24";
      ctx.fillRect(
        heroScreenX - bw / 2 + 1,
        barY + 1,
        ((bw - 2) * this.hero.hp) / Math.max(1, this.hero.maxHp),
        5,
      );
    }

    // 8. Comic floating pops ("POKE!", "CRACK!", "BOING!", "DUCKED!", "+1 LIFE!")
    for (const pop of this.pops) {
      const alpha = Math.min(1, pop.remainingTicks / 10);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 18px "Outfit", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#18181b";
      ctx.strokeText(pop.text, pop.x - this.camera.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x - this.camera.x, pop.y);
      ctx.restore();
    }

    // 9. Smoothly animated cinematic letterbox bars during dialogue & cutscenes!
    if (this.letterboxHeight > 0.5) {
      const barH = Math.round(this.letterboxHeight);
      ctx.fillStyle = "#111113";
      ctx.fillRect(0, 0, this.width, barH);
      ctx.fillRect(0, this.height - barH, this.width, barH);
    }

    ctx.restore();
  }
}
