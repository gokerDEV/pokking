/**
 * @goker/game — Core strict type definitions for modular 2D puppets,
 * bidirectional side-scrolling worlds, weapons, POKSCRIPT story beats, and WebM export.
 */

export type PartSlot = "head" | "torso" | "legs" | "arm" | "prop";

export type Facing = 1 | -1;

export type Difficulty = "easy" | "normal" | "hard";

export type ProjectileKind = "stone" | "arrow" | "egg";

export type AspectPreset = "16:9" | "9:16";

export type PuppetEmotion =
  | "neutral"
  | "blink"
  | "talkHalf"
  | "talkWide"
  | "grin"
  | "surprised"
  | "angry"
  | "dizzy";

export type PuppetEmote = "none" | "point" | "wave" | "hurt" | "cheer";

export type PuppetActivity =
  | "idle"
  | "walk"
  | "jump"
  | "crouch"
  | "poke"
  | "stunned";

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Independent cropped module for one anatomical part.
 * Horizontal strip of either 1 frame (static) or 8 frames (full animation).
 */
export interface PartModuleSpec {
  /** Image URL or data:image/... URI (PNG, WebP, or inline SVG data URI). */
  src: string;
  /** Number of horizontal frames in the strip (1 or 8; engine supports any positive integer). */
  frames: number;
  /** Logical width of one frame in puppet design pixels. */
  frameWidth: number;
  /** Logical height of one frame in puppet design pixels. */
  frameHeight: number;
  /** Anchor pivot inside the frame (in logical pixels) that mounts to its parent socket. */
  pivot: Point2D;
  /** Optional fine-tuning offset relative to the socket. */
  offset?: Point2D;
  /** Optional scale multiplier for this individual part. */
  scale?: number;
}

/**
 * Socket anchor points defined in `torso` local frame coordinates.
 */
export interface PuppetSockets {
  neck: Point2D;
  shoulder: Point2D;
  hip: Point2D;
  /** Hand anchor inside the `arm` frame coordinates for mounting `prop` or equipped weapon. */
  hand: Point2D;
}

/**
 * Complete portable character pack (.pok.json).
 * Every Hero, Enemy, Boss, and NPC uses this exact same schema.
 */
export interface PuppetSpec {
  schemaVersion: 1;
  id: string;
  name: string;
  author?: string;
  description?: string;
  /** Overall scale multiplier (e.g. 1.0 for Hero/Enemy, 1.32 for Boss). */
  scale?: number;
  /** Bounding box dimensions in logical pixels (measured from feet center). */
  collider: {
    width: number;
    height: number;
  };
  /** Active poke reach in logical pixels beyond the front collider edge. */
  pokeReach?: number;
  /** Optional custom Crown image URL (drawn frontmost above head when crownVisible is true). */
  crownSrc?: string;
  sockets: PuppetSockets;
  parts: {
    head: PartModuleSpec;
    torso: PartModuleSpec;
    legs: PartModuleSpec;
    arm: PartModuleSpec;
    prop?: PartModuleSpec;
  };
}

/**
 * Realm tool / poke weapon wielded by enemies and dropped for the hero to pick up.
 */
export interface WeaponSpec {
  id: string;
  name: string;
  realmId: string;
  bonusDamage: number;
  bonusReach: number;
  color: string;
  accent: string;
  src: string;
  frameWidth: number;
  frameHeight: number;
  pivot: Point2D;
}

export interface RelicDropSpec {
  id: string;
  name: string;
  realmId: string;
  realmIndex: number;
  src: string;
  color: string;
}

export interface WeaponPickupRuntime {
  id: string;
  kind: "weapon" | "crown" | "relic";
  weaponId?: string;
  relicId?: string;
  x: number;
  y: number;
  vy: number;
  bobTick: number;
}

/** Runtime state of any Puppet actor (Hero, Enemy, Boss, or Cutscene Cast). */
export interface PuppetRuntime {
  id: string;
  specId: string;
  role: "hero" | "enemy" | "boss" | "npc";
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Facing;
  hp: number;
  maxHp: number;
  scale: number;
  activity: PuppetActivity;
  emotion: PuppetEmotion;
  emote: PuppetEmote;
  /** Remaining ticks for current poke animation (0 = not poking). */
  pokeTicks: number;
  /** Distinguishes a ranged throw from a melee poke while sharing one animation clock. */
  attackKind?: "poke" | "throw";
  /** Total duration of a poke cycle in ticks (default 12 ticks @ 30fps = 0.4s). */
  pokeDuration: number;
  /** Cooldown ticks before next poke allowed. */
  pokeCooldown: number;
  /** Remaining stun ticks (from obstacle/enemy collision). */
  stunTicks: number;
  /** Remaining hit flash / knockback ticks. */
  hurtTicks: number;
  /** Ticks elapsed since last damage (enables retreat-to-recover HP regen). */
  ticksSinceHit: number;
  /** True while actively regenerating HP out of danger. */
  recovering: boolean;
  /** Remaining emotion override ticks (0 = return to neutral). */
  emotionTicks: number;
  /** Remaining emote override ticks (0 = return to none). */
  emoteTicks: number;
  /** Remaining tactical crouch ticks (used by enemies dodging horizontal pokes). */
  crouchTicks: number;
  /** Short window after egg stomp where pressing Jump triggers a super-bounce. */
  stompBoostTicks: number;
  /** Walk cycle phase counter (advances while moving on ground). */
  walkPhase: number;
  /** Idle tick counter (drives subtle breathing & blinking). */
  idleTicks: number;
  /** Whether standing on ground. */
  grounded: boolean;
  /** Active speech bubble if talking. */
  speech: {
    text: string;
    remainingTicks: number;
    totalTicks: number;
    audioUrl?: string;
    awaitingAudio?: boolean;
  } | null;
  /** Whether currently equipped with the character's default prop (e.g. scepter). */
  propVisible: boolean;
  /** Whether wearing the reclaimed Royal Crown on top of the head (never overwritten by weapon drops!). */
  crownVisible: boolean;
  /** Equipped realm poke tool / weapon ID (adds bonus damage & reach). */
  weaponId?: string;
  /** Single fixed projectile type thrown by this enemy. */
  projectileKind: ProjectileKind;
  /** Deterministic hit counter (used for enemy tactical crouch dodging). */
  hitCounter: number;
  /** Enemy-specific AI metadata. */
  ammo: number;
  fireCooldown: number;
  patrolOriginX: number;
  patrolRange: number;
  /** Entity death fade ticks (0 = alive, >0 = dying, removed once 0 after dying). */
  dying: boolean;
  dyingTicks: number;
  /** Whether this poke swing has already landed a hit (prevents multi-hit per poke). */
  pokeHitLanded: boolean;
}

export interface RealmTheme {
  id: string;
  name: string;
  skyTop: string;
  skyBottom: string;
  rayColor: string;
  sunColor: string;
  mountainFar: string;
  mountainNear: string;
  treeColor: string;
  groundColor: string;
  groundCrackColor: string;
  accentColor: string;
  /** Optional custom boiling-line sky images (2 frames). */
  skyImages?: [string, string];
  /** Optional custom landscape image. */
  landscapeImage?: string;
  /** Optional custom ground tile image. */
  groundImage?: string;
}

export interface ObstacleSpawnSpec {
  id?: string;
  location: number;
  kind?: "baby" | "egg" | "crate" | "spike";
  /** Optional hidden reward revealed when bounced cleanly. */
  hiddenBonus?: "attempt";
}

export interface EnemySpawnSpec {
  id?: string;
  location: number;
  specId?: string;
  ammo: number;
  hp?: number;
  isBoss?: boolean;
  scale?: number;
  /** Fixed single projectile type thrown by this enemy. */
  projectileKind?: ProjectileKind;
  /** Optional realm tool wielded and dropped upon defeat. */
  weaponId?: string;
}

export interface BeatCommand {
  /** Start time in seconds relative to scene start. */
  atSec: number;
  actor: string;
  action:
    | "enter"
    | "walk"
    | "jump"
    | "poke"
    | "say"
    | "react"
    | "emote"
    | "turn"
    | "equip"
    | "defeat"
    | "collect"
    | "camera"
    | "wait";
  /** Action-specific parameters. */
  direction?: Facing;
  entryMode?: "sky" | "left" | "right";
  durationSec?: number;
  distance?: number;
  text?: string;
  /** Optional voice audio URL (.mp3/.wav/.ogg). Bubble stays open while audio plays! */
  audioUrl?: string;
  emotion?: PuppetEmotion;
  emote?: PuppetEmote;
  visible?: boolean;
  relicId?: string;
  zoom?: number;
  shake?: number;
}

export interface StoryActorSpec {
  alias: string;
  specId: string;
  x: number;
  facing: Facing;
  scale?: number;
  propVisible?: boolean;
  crownVisible?: boolean;
  weaponId?: string;
}

export interface StoryScript {
  title: string;
  aspect: AspectPreset;
  realmId: string;
  cast: StoryActorSpec[];
  beats: BeatCommand[];
  totalDurationSec: number;
}

export interface ChapterSpec {
  id: string;
  index: number;
  title: string;
  subtitle?: string;
  realmId: string;
  /** +1 = left-to-right (Campaign v1), -1 = right-to-left (Campaign v2). */
  direction: Facing;
  journey: number;
  timeLimitSec: number;
  stakesCount?: number;
  stakesLabel?: string;
  obstacles: ObstacleSpawnSpec[];
  enemies: EnemySpawnSpec[];
  introBeats?: BeatCommand[];
  outroBeats?: BeatCommand[];
  /** Whether hero holds their equipped prop during this chapter. */
  heroPropVisible?: boolean;
  /** Whether hero wears the reclaimed Royal Crown on their head during this chapter. */
  heroCrownVisible?: boolean;
  /** Final Boss Relic Drop ID awarded upon defeating this realm's boss. */
  bossRelicId?: string;
  /** Optional NPC waiting at the end of the chapter (e.g. Princess or Scepter pedestal). */
  goalNpc?: {
    alias: string;
    specId: string;
    facing: Facing;
  };
}

export interface CampaignSpec {
  id: string;
  title: string;
  subtitle: string;
  direction: Facing;
  defaultHeroId: string;
  defaultEnemyId: string;
  defaultBossId: string;
  chapters: ChapterSpec[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  poke: boolean;
  crouch?: boolean;
}

export interface ObstacleRuntime {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "baby" | "egg" | "crate" | "spike";
  hiddenBonus?: "attempt";
  frame: number;
  dying: boolean;
  dyingTicks: number;
}

export interface ProjectileRuntime {
  id: string;
  ownerId: string;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  w: number;
  h: number;
  remainingRange: number;
  color: string;
  rotation: number;
}

export interface FloatingPop {
  id: string;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  remainingTicks: number;
  totalTicks: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  shakeTicks: number;
  shakeIntensity: number;
}

export type GamePhase =
  | "ready"
  | "intro"
  | "playing"
  | "outro"
  | "chapter_complete"
  | "campaign_complete"
  | "failed";

export interface WorldEvent {
  type:
    | "jump"
    | "poke"
    | "poke_hit"
    | "stomp"
    | "hurt"
    | "enemy_down"
    | "talk"
    | "chapter_clear"
    | "chapter_fail"
    | "shoot"
    | "pickup"
    | "relic_pickup"
    | "crown_pickup"
    | "heal"
    | "extra_attempt";
  actorId?: string;
  weaponId?: string;
  relicId?: string;
  text?: string;
  audioUrl?: string;
  onAudioLoadedDurationSec?: (durationSec: number) => void;
  onAudioEnded?: () => void;
}
