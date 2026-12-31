import {
  BUILTIN_CAMPAIGNS,
  type CampaignSpec,
  type CartoonSfx,
  type Difficulty,
  FIXED_FPS,
  type GamePhase,
  GameWorld,
  type InputState,
  type PuppetSpec,
  REALM_RELICS,
  REALM_RELIC_ORDER,
  type SpriteAssetCache,
  type WebMRecordingHandle,
  getRealmRelic,
  resolvePuppetPose,
  getRealmWeapon,
  getWeaponById,
  startCanvasWebMRecording,
} from "@goker/game";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  Clock,
  Crown,
  FastForward,
  Film,
  Gamepad2,
  Hand,
  Heart,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Square,
  Sword,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { VictoryCelebration } from "./VictoryCelebration";

interface PlayViewProps {
  roster: Record<string, PuppetSpec>;
  heroId: string;
  enemyId: string;
  bossId: string;
  onChangeHero: (id: string) => void;
  onChangeEnemy: (id: string) => void;
  assetCache: SpriteAssetCache;
  sfx: CartoonSfx;
  muted: boolean;
  onToggleMute: () => void;
  introOpen?: boolean;
}

const MAX_ATTEMPTS = 3;

export function PlayView({
  roster,
  heroId,
  enemyId,
  bossId,
  onChangeHero,
  assetCache,
  sfx,
  muted,
  onToggleMute,
  introOpen = false,
}: PlayViewProps) {
  const [chapterIdx, setChapterIdx] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [attemptsLeft, setAttemptsLeft] = useState<number>(MAX_ATTEMPTS);
  const [equippedWeaponId, setEquippedWeaponId] = useState<string | undefined>(
    "wooden_stick",
  );
  const [collectedRelics, setCollectedRelics] = useState<string[]>([]);
  const [carryoverBabies, setCarryoverBabies] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [recording, setRecording] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [modalFocus, setModalFocus] = useState<"primary" | "replay">("primary");
  const [hud, setHud] = useState<{
    phase: GamePhase;
    failReason: "time" | "hp" | null;
    progress: number;
    score: number;
    babies: number;
    enemies: number;
    remainingTimeSec: number;
    hp: number;
    maxHp: number;
    recovering: boolean;
    weaponId?: string;
    crownVisible: boolean;
    relicCount: number;
  }>({
    phase: "ready",
    failReason: null,
    progress: 0,
    score: 0,
    babies: 0,
    enemies: 0,
    remainingTimeSec: 40,
    hp: 10,
    maxHp: 10,
    recovering: false,
    weaponId: "wooden_stick",
    crownVisible: false,
    relicCount: 0,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<GameWorld | null>(null);
  const recorderRef = useRef<WebMRecordingHandle | null>(null);
  const failCountedRef = useRef<boolean>(false);
  const attemptsRef = useRef<number>(MAX_ATTEMPTS);
  const weaponRef = useRef<string | undefined>("wooden_stick");
  const relicsRef = useRef<string[]>([]);
  const logicalSizeRef = useRef<{ w: number; h: number }>({ w: 1120, h: 600 });
  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    jump: false,
    poke: false,
    crouch: false,
  });

  useEffect(() => {
    attemptsRef.current = attemptsLeft;
  }, [attemptsLeft]);

  useEffect(() => {
    weaponRef.current = equippedWeaponId;
  }, [equippedWeaponId]);

  useEffect(() => {
    relicsRef.current = collectedRelics;
  }, [collectedRelics]);

  const campaign: CampaignSpec = BUILTIN_CAMPAIGNS[0];
  const chapter = campaign.chapters[chapterIdx] ?? campaign.chapters[0];
  const realmTool = getRealmWeapon(chapter.realmId);
  const realmRelic = getRealmRelic(chapter.realmId);
  const activeWeapon = getWeaponById(hud.weaponId ?? equippedWeaponId);

  const syncCanvasDpr = useCallback((logicalW: number, logicalH: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const backingW = Math.max(1, Math.round(logicalW * dpr));
    const backingH = Math.max(1, Math.round(logicalH * dpr));
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }
    logicalSizeRef.current = { w: logicalW, h: logicalH };
    worldRef.current?.resize(logicalW, logicalH);
  }, []);

  const mountChapter = useCallback(
    (
      chIdx: number,
      carry: number,
      auto: boolean,
      diff: Difficulty,
      startPaused = true,
    ) => {
      const camp = BUILTIN_CAMPAIGNS[0];
      const ch = camp.chapters[chIdx] ?? camp.chapters[0];
      const { w, h } = logicalSizeRef.current;
      failCountedRef.current = false;
      setModalFocus("primary");
      const world = new GameWorld({
        chapter: ch,
        roster,
        heroSpecId: heroId,
        enemySpecId: enemyId,
        bossSpecId: bossId,
        width: w,
        height: h,
        difficulty: diff,
        carryoverEggs: carry,
        autoPlay: auto,
        startPaused,
        initialWeaponId: weaponRef.current,
        collectedRelics: relicsRef.current,
        relicImageBase: "/images/drops",
        attemptsLeft: attemptsRef.current,
        onEvent: (ev) => {
          sfx.playEvent(ev);
          if (ev.type === "pickup" && ev.weaponId) {
            setEquippedWeaponId(ev.weaponId);
          } else if (ev.type === "relic_pickup" && ev.relicId) {
            const rid = ev.relicId;
            setCollectedRelics((prev) =>
              prev.includes(rid) ? prev : [...prev, rid],
            );
          } else if (ev.type === "extra_attempt") {
            setAttemptsLeft((prev) => prev + 1);
          } else if (ev.type === "chapter_fail" && !failCountedRef.current) {
            failCountedRef.current = true;
            setAttemptsLeft((prev) => Math.max(0, prev - 1));
          }
        },
      });
      worldRef.current = world;
      setHud({
        phase: world.phase,
        failReason: null,
        progress: 0,
        score: 0,
        babies: world.obstacles.length,
        enemies: world.enemies.length,
        remainingTimeSec: world.remainingTimeSec,
        hp: world.hero.hp,
        maxHp: world.hero.maxHp,
        recovering: false,
        weaponId: world.hero.weaponId,
        crownVisible: world.hero.crownVisible,
        relicCount: world.collectedRelics.size,
      });
    },
    [roster, heroId, enemyId, bossId, sfx],
  );

  // Observe container size for razor-sharp HiDPI Retina + Fullscreen responsiveness
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        syncCanvasDpr(Math.round(rect.width), Math.round(rect.height));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncCanvasDpr]);

  useEffect(() => {
    const onFs = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    // Always blur active button so pressing Enter inside the game NEVER re-triggers fullscreen toggle!
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      await document.exitFullscreen();
    } else if (el.requestFullscreen) {
      await el.requestFullscreen();
    }
  }, []);

  useEffect(() => {
    mountChapter(chapterIdx, carryoverBabies, autoPlay, difficulty, true);
  }, [chapterIdx, carryoverBabies, difficulty, mountChapter]);

  const handleStartRealm = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    world.start();
    setHud((prev) => ({ ...prev, phase: world.phase }));
  }, []);

  useEffect(() => {
    if (worldRef.current) {
      worldRef.current.autoPlay = autoPlay;
    }
  }, [autoPlay]);

  const handleNextChapter = useCallback(() => {
    const world = worldRef.current;
    const nextCarry = world?.unbrokenCarryover ?? 0;
    setAttemptsLeft(MAX_ATTEMPTS);
    if (chapterIdx + 1 < campaign.chapters.length) {
      setCarryoverBabies(nextCarry);
      setChapterIdx(chapterIdx + 1);
    } else {
      // Starting fresh from Realm I after finishing the 8-realm coronation!
      setCollectedRelics([]);
      relicsRef.current = [];
      setEquippedWeaponId("wooden_stick");
      weaponRef.current = "wooden_stick";
      setChapterIdx(0);
      setCarryoverBabies(0);
    }
  }, [campaign.chapters.length, chapterIdx]);

  const handleRetryOrReset = useCallback(() => {
    if (attemptsLeft <= 0) {
      // All realm attempts exhausted -> back to Realm I!
      setAttemptsLeft(MAX_ATTEMPTS);
      setEquippedWeaponId("wooden_stick");
      setCollectedRelics([]);
      weaponRef.current = "wooden_stick";
      relicsRef.current = [];
      attemptsRef.current = MAX_ATTEMPTS;
      setCarryoverBabies(0);
      setChapterIdx(0);
      mountChapter(0, 0, autoPlay, difficulty, false);
    } else {
      mountChapter(chapterIdx, carryoverBabies, autoPlay, difficulty, false);
    }
  }, [
    attemptsLeft,
    autoPlay,
    carryoverBabies,
    chapterIdx,
    difficulty,
    mountChapter,
  ]);

  const handleSkipCutscene = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    sfx.stopVoice();
    if (world.phase === "intro") {
      world.hero.y = world.groundY;
      world.hero.vy = 0;
      world.hero.grounded = true;
      world.hero.speech = null;
      world.phase = "playing";
    } else if (world.phase === "outro") {
      world.hero.speech = null;
      world.phase = "chapter_complete";
    }
  }, [sfx]);

  // 100% Keyboard-First Controls across Start Gate, Gameplay, Cutscenes, Chapter Clear & Realm Failed!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (introOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const phase = worldRef.current?.phase;

      // Start gate: Enter or Space releases the timer & starts the realm!
      if (phase === "ready") {
        if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          handleStartRealm();
          return;
        }
        if (e.code === "KeyF") {
          e.preventDefault();
          void toggleFullscreen();
          return;
        }
        return;
      }

      // Cutscene skip via Enter or Space
      if (phase === "intro" || phase === "outro") {
        if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          handleSkipCutscene();
          return;
        }
      }

      // Chapter complete overlay: Left/Right switches Replay vs Next Realm; Enter activates; R replays!
      if (phase === "chapter_complete") {
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          setModalFocus("replay");
          return;
        }
        if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          setModalFocus("primary");
          return;
        }
        if (e.code === "KeyR") {
          e.preventDefault();
          mountChapter(chapterIdx, carryoverBabies, autoPlay, difficulty, false);
          return;
        }
        if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          if (modalFocus === "replay") {
            mountChapter(chapterIdx, carryoverBabies, autoPlay, difficulty, false);
          } else {
            handleNextChapter();
          }
          return;
        }
      }

      // Failed overlay: Enter / Space / R retries (or restarts from Realm 1 if 0 lives)
      if (phase === "failed") {
        if (e.code === "Enter" || e.code === "Space" || e.code === "KeyR") {
          e.preventDefault();
          handleRetryOrReset();
          return;
        }
      }

      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputRef.current.left = true;
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = true;
      } else if (e.code === "ArrowUp" || e.code === "KeyW") {
        e.preventDefault();
        inputRef.current.jump = true;
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        e.preventDefault();
        inputRef.current.crouch = true;
      } else if (e.code === "Space" || e.code === "KeyJ") {
        e.preventDefault();
        inputRef.current.poke = true;
      } else if (e.code === "KeyF") {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.code === "KeyR" && phase === "playing") {
        e.preventDefault();
        mountChapter(chapterIdx, carryoverBabies, autoPlay, difficulty, false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputRef.current.left = false;
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = false;
      } else if (e.code === "ArrowUp" || e.code === "KeyW") {
        inputRef.current.jump = false;
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        inputRef.current.crouch = false;
      } else if (e.code === "Space" || e.code === "KeyJ") {
        inputRef.current.poke = false;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    autoPlay,
    carryoverBabies,
    chapterIdx,
    difficulty,
    handleNextChapter,
    handleRetryOrReset,
    handleSkipCutscene,
    handleStartRealm,
    introOpen,
    modalFocus,
    mountChapter,
    toggleFullscreen,
  ]);

  // Fixed 30fps HiDPI render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = 0;
    let accumulator = 0;
    const stepMs = 1000 / FIXED_FPS;
    let hudThrottle = 0;
    let manualStep = false;
    let manualAccumulator = 0;

    const frame = (now: number) => {
      if (!lastTime) lastTime = now;
      const dt = Math.min(100, now - lastTime);
      lastTime = now;
      accumulator += dt;

      const world = worldRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");

      if (world && canvas && ctx) {
        if (manualStep) accumulator = 0;
        while (accumulator >= stepMs) {
          world.step(inputRef.current);
          accumulator -= stepMs;
        }
        const dpr = canvas.width / Math.max(1, logicalSizeRef.current.w);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        world.render(ctx, (src) => assetCache.get(src));

        hudThrottle++;
        if (hudThrottle % 3 === 0) {
          setHud({
            phase: world.phase,
            failReason: world.failReason,
            progress: world.getProgressRatio(),
            score: world.score,
            babies: world.obstacles.filter((o) => !o.dying).length,
            enemies: world.enemies.filter((e) => !e.dying).length,
            remainingTimeSec: world.remainingTimeSec,
            hp: world.hero.hp,
            maxHp: world.hero.maxHp,
            recovering: world.hero.recovering,
            weaponId: world.hero.weaponId,
            crownVisible: world.hero.crownVisible,
            relicCount: world.collectedRelics.size,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    // Deterministic development/test controls. No debug globals in production.
    const debug = window as Window & {
      advanceTime?: (ms: number) => void;
      render_game_to_text?: () => string;
    };
    if (import.meta.env.DEV) {
      debug.advanceTime = (ms) => {
        manualStep = true;
        const world = worldRef.current;
        if (!world) return;
        manualAccumulator += Math.max(0, Math.min(ms, 10000));
        while (manualAccumulator + 0.0001 >= stepMs) {
          world.step(inputRef.current);
          manualAccumulator -= stepMs;
        }
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (canvas && ctx) {
          const dpr = canvas.width / Math.max(1, logicalSizeRef.current.w);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          world.render(ctx, (src) => assetCache.get(src));
        }
      };
      debug.render_game_to_text = () => {
        const world = worldRef.current;
        if (!world) return JSON.stringify({ mode: "loading" });
        const describe = (actor: typeof world.hero) => ({
          id: actor.id, spec: actor.specId, x: Math.round(actor.x),
          y: Math.round(actor.y), facing: actor.facing, hp: actor.hp,
          activity: actor.activity, attack: actor.pokeTicks ? actor.attackKind ?? "poke" : null,
          attackTicks: actor.pokeTicks, ammo: actor.ammo, pose: resolvePuppetPose(actor, world.getSpec(actor.specId)),
        });
        return JSON.stringify({ mode: world.phase, coordinates: "world px, right/down",
          hero: describe(world.hero), enemies: world.enemies.filter(e => !e.dying).map(describe),
          projectiles: world.projectiles.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), kind: p.kind })),
          score: world.score, time: world.remainingTimeSec });
      };
    }
    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      if (import.meta.env.DEV) {
        delete debug.advanceTime;
        delete debug.render_game_to_text;
      }
    };
  }, [assetCache]);

  const handleToggleRecord = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!recording) {
      recorderRef.current = startCanvasWebMRecording(canvas, {
        fps: FIXED_FPS,
        audioStream: sfx.getRecordingStream(),
      });
      setRecording(true);
    } else if (recorderRef.current) {
      const blob = await recorderRef.current.stop();
      recorderRef.current = null;
      setRecording(false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pokking-${chapter.id}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  };

  // Playable Heroes: Classic POKKING + the 8 Realm Bosses (plus any user-created custom characters)
  const heroRosterList = Object.values(roster).filter(
    (p) =>
      p.id === "king_classic" ||
      p.id.startsWith("boss_") ||
      (!p.id.startsWith("foe_") &&
        p.id !== "shadow_raider" &&
        p.id !== "citadel_boss" &&
        p.id !== "princess_nova" &&
        p.id !== "cyber_pigeon"),
  );
  const lowTime = hud.phase === "playing" && hud.remainingTimeSec <= 8;

  return (
    <div className="space-y-4">
      {/* Campaign, Difficulty, 8-Relic Progress & Cast Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Easy / Normal / Hard Time-Limit Difficulty */}
          <div className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-inset)] p-0.5 text-[11px] font-mono">
            {(["easy", "normal", "hard"] as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDifficulty(d);
                  setAttemptsLeft(MAX_ATTEMPTS);
                }}
                className={`rounded-full px-2.5 py-1 uppercase transition ${
                  difficulty === d
                    ? d === "hard"
                      ? "bg-[#ea433e] text-[#fff8eb] font-semibold"
                      : "bg-[var(--accent)] text-[var(--accent-fg)] font-semibold"
                    : "text-[var(--muted)] hover:text-[var(--text-strong)]"
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          {/* 8-Relic Collection Progress Bar (8/8 unlocks Crown + Royal Sword!) */}
          <div
            className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-inset)] px-2.5 py-1"
            title="Collect all 8 Boss Relics to unlock the Royal Crown & Royal Sword"
          >
            <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Relics {collectedRelics.length}/8
            </span>
            {REALM_RELIC_ORDER.map((rid) => {
              const collected = collectedRelics.includes(rid);
              const rSpec = REALM_RELICS[rid];
              return (
                <img
                  key={rid}
                  src={`/images/drops/${rid}.png`}
                  alt={rSpec.name}
                  title={`${rSpec.name}${collected ? " (Collected)" : " (Locked)"}`}
                  className={`h-5 w-5 object-contain transition ${
                    collected
                      ? "scale-110 opacity-100 drop-shadow-[0_0_4px_rgba(251,191,36,0.7)]"
                      : "opacity-25 grayscale"
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-[var(--muted)]">
            Hero
            <select
              value={heroId}
              onChange={(e) => onChangeHero(e.target.value)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
            >
              {heroRosterList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
              autoPlay
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
            }`}
          >
            {autoPlay ? <Bot className="h-3.5 w-3.5" /> : <Gamepad2 className="h-3.5 w-3.5" />}
            {autoPlay ? "Cartoon Auto-Play" : "Playable"}
          </button>

          <button
            type="button"
            onClick={handleToggleRecord}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
              recording
                ? "bg-[#ea433e] text-[#fff8eb]"
                : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
            }`}
          >
            {recording ? <Square className="h-3.5 w-3.5" /> : <Film className="h-3.5 w-3.5" />}
            {recording ? "Stop WebM" : "Rec WebM"}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() =>
              mountChapter(chapterIdx, carryoverBabies, autoPlay, difficulty)
            }
            aria-label="Restart chapter (R)"
            title="Restart chapter (R)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              void toggleFullscreen();
            }}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen (F)"}
            title="Fullscreen (F)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 8-Realm Selector Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {campaign.chapters.map((ch, idx) => {
          const rId = ch.bossRelicId;
          const gotRelic = rId ? collectedRelics.includes(rId) : false;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setChapterIdx(idx);
                setCarryoverBabies(0);
                setAttemptsLeft(MAX_ATTEMPTS);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] transition ${
                idx === chapterIdx
                  ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-strong)]"
              }`}
            >
              {rId && (
                <img
                  src={`/images/drops/${rId}.png`}
                  alt=""
                  className={`h-3.5 w-3.5 object-contain ${gotRelic ? "opacity-100" : "opacity-45 grayscale"}`}
                />
              )}
              {idx + 1}. {ch.title.replace(/^[^:]+:\s*/, "")}
            </button>
          );
        })}
      </div>

      {/* Fullscreen-Capable Retina HiDPI Game Stage */}
      <div
        ref={stageRef}
        className={`relative overflow-hidden bg-[#111113] shadow-xl ${
          isFullscreen
            ? "h-screen w-screen rounded-none border-0"
            : "h-[62vh] min-h-[400px] max-h-[680px] w-full rounded-2xl border border-[var(--border)]"
        }`}
      >
        {/* Top HUD */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-b from-black/65 to-transparent px-4 py-3 text-xs text-[#fff8eb]">
          <div className="flex items-center gap-3">
            <span className="font-semibold tracking-tight">{chapter.title}</span>
            <span className="rounded-full bg-[#fff8eb]/15 px-2 py-0.5 font-mono text-[10px] uppercase">
              {chapter.direction === 1 ? "East ->" : "<- West"}
            </span>
            <span className="inline-flex items-center gap-1" title="Realm attempts remaining">
              {Array.from({ length: Math.max(MAX_ATTEMPTS, attemptsLeft) }).map((_, i) => (
                <Heart
                  key={i}
                  className={`h-3.5 w-3.5 ${
                    i < attemptsLeft
                      ? "fill-[#ea433e] text-[#ea433e]"
                      : "text-zinc-600"
                  }`}
                />
              ))}
            </span>
            {hud.crownVisible && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-200 ring-1 ring-amber-400/50">
                <Crown className="h-3 w-3" />
                CROWN
              </span>
            )}
            {activeWeapon && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                <Sword className="h-3 w-3" />
                {activeWeapon.bonusDamage > 0
                  ? `${activeWeapon.name} (+${activeWeapon.bonusDamage})`
                  : activeWeapon.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 font-mono text-[11px]">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                lowTime
                  ? "animate-pulse bg-[#ea433e] text-[#fff8eb]"
                  : "bg-black/50 text-amber-300"
              }`}
            >
              <Clock className="h-3 w-3" />
              {hud.remainingTimeSec.toFixed(1)}s
            </span>
            {/* Clear Visual Hero Health Bar + Retreat-to-Recover Indicator */}
            <div className="flex items-center gap-2 rounded-full bg-black/55 px-2.5 py-1">
              <span className="text-[10px] font-bold tracking-wide text-[#fff8eb]/80">
                HP
              </span>
              <div className="h-2.5 w-20 overflow-hidden rounded-full bg-[#fff8eb]/20">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.recovering
                      ? "bg-emerald-400"
                      : hud.hp <= 3
                        ? "animate-pulse bg-[#ea433e]"
                        : hud.hp <= 6
                          ? "bg-amber-400"
                          : "bg-emerald-400"
                  }`}
                  style={{
                    width: `${Math.round((hud.hp / Math.max(1, hud.maxHp)) * 100)}%`,
                  }}
                />
              </div>
              <span className="text-[10px] font-bold text-[#fff8eb]">
                {hud.hp}/{hud.maxHp}
              </span>
              {hud.recovering && (
                <span className="animate-pulse font-mono text-[10px] font-bold text-emerald-300">
                  +HEAL
                </span>
              )}
              {!hud.recovering && hud.hp <= 3 && hud.phase === "playing" && (
                <span className="animate-pulse font-mono text-[10px] font-bold text-red-300">
                  STEP BACK!
                </span>
              )}
            </div>
            <span>BABIES: {hud.babies}</span>
            <span>FOES: {hud.enemies}</span>
            <span>RELICS: {hud.relicCount}/8</span>
            <span className="font-semibold text-[#fff8eb]">SCORE: {hud.score}</span>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                void toggleFullscreen();
              }}
              className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-[#fff8eb] hover:bg-black/80"
              title="Toggle Fullscreen (F)"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1 bg-black/40">
          <div
            className="h-full bg-amber-400 transition-all duration-150"
            style={{ width: `${Math.round(hud.progress * 100)}%` }}
          />
        </div>

        <canvas ref={canvasRef} className="block h-full w-full" />

        {/* Start Gate Overlay — High-Contrast Card (AAA legibility over ANY bright sky!) */}
        {hud.phase === "ready" && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-xl rounded-3xl border border-[#fff8eb]/20 bg-[#141210]/95 px-7 py-7 text-center shadow-2xl">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-amber-300">
                {campaign.title} · {difficulty}
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#fff8eb] sm:text-4xl">
                {chapter.title}
              </h2>
              <div className="mt-4 inline-flex items-center gap-3 rounded-2xl border border-[#fff8eb]/15 bg-[#fff8eb]/5 px-4 py-2.5 text-left">
                <img
                  src={`/images/drops/${realmRelic.id}.png`}
                  alt={realmRelic.name}
                  className="h-10 w-10 object-contain"
                />
                <div className="text-xs leading-relaxed text-[#e6ddd0]">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-amber-300">
                    Boss Relic Drop ({chapterIdx + 1}/8)
                  </p>
                  <p className="font-semibold text-[#fff8eb]">
                    {realmRelic.name}{" "}
                    <span className="font-normal text-[#c2b8a8]">
                      · Time: {hud.remainingTimeSec.toFixed(0)}s · Tool:{" "}
                      {realmTool.name}
                    </span>
                  </p>
                </div>
              </div>
              <div>
                <button
                  type="button"
                  onClick={handleStartRealm}
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-amber-400 px-8 py-3.5 text-sm font-extrabold tracking-wide text-[#141210] shadow-lg ring-2 ring-[#fff8eb] transition hover:bg-amber-300 active:scale-[0.98]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Realm (Enter)
                </button>
              </div>
              <p className="mt-4 font-mono text-xs text-[#c2b8a8]">
                Duck attacks with S / Down · Hold Jump on Swaddled Babies for Super-Bounce
              </p>
            </div>
          </div>
        )}

        {/* Cutscene Skip Pill */}
        {(hud.phase === "intro" || hud.phase === "outro") && (
          <button
            type="button"
            onClick={handleSkipCutscene}
            className="absolute bottom-6 right-6 z-20 inline-flex items-center gap-2 rounded-full border border-[#fff8eb]/35 bg-[#141210]/90 px-4 py-2 text-xs font-semibold text-[#fff8eb] shadow-lg backdrop-blur hover:bg-[#141210]"
          >
            <FastForward className="h-3.5 w-3.5" />
            Skip Cutscene (Enter)
          </button>
        )}

        {/* Grand Finale Victory Celebration (Realm VIII) OR Standard Realm Cleared Card */}
        {hud.phase === "chapter_complete" &&
          chapterIdx === campaign.chapters.length - 1 && (
            <VictoryCelebration
              heroSpec={roster[heroId] ?? roster.king_classic}
              assetCache={assetCache}
              sfx={sfx}
              collectedRelics={collectedRelics}
              score={hud.score}
              remainingTimeSec={hud.remainingTimeSec}
              attemptsLeft={attemptsLeft}
              modalFocus={modalFocus}
              onReplayFinal={() =>
                mountChapter(chapterIdx, carryoverBabies, autoPlay, difficulty, false)
              }
              onPlayAgain={handleNextChapter}
            />
          )}

        {hud.phase === "chapter_complete" &&
          chapterIdx < campaign.chapters.length - 1 && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
            <div className="w-full max-w-xl rounded-3xl border border-[#fff8eb]/20 bg-[#141210]/95 px-7 py-7 text-center shadow-2xl">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-amber-300">
                Realm Cleared ({difficulty})
              </p>
              <h2 className="mt-2 text-3xl font-extrabold text-[#fff8eb] sm:text-4xl">
                {chapter.title}
              </h2>
              <p className="mt-3 text-base text-[#e6ddd0]">
                Score:{" "}
                <span className="font-mono font-bold text-[#fff8eb]">
                  {hud.score}
                </span>{" "}
                | Time left:{" "}
                <span className="font-mono font-semibold text-emerald-300">
                  {hud.remainingTimeSec.toFixed(1)}s
                </span>{" "}
                | Lives bonus:{" "}
                <span className="font-mono font-semibold text-amber-300">
                  +{attemptsLeft * 300}
                </span>
              </p>
              <p className="mt-1.5 text-sm text-[#c2b8a8]">
                {chapterIdx === campaign.chapters.length - 1
                  ? "All 8 Relics collected! Royal Crown & Royal Sword unlocked!"
                  : hud.babies > 0
                    ? `${hud.babies} unbounced baby(ies) woke up extra foes in the next realm.`
                    : "Clean sweep! Every swaddled baby bounced."}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={() =>
                    mountChapter(chapterIdx, carryoverBabies, autoPlay, difficulty, false)
                  }
                  className={`rounded-full px-6 py-3 text-sm font-semibold transition ${
                    modalFocus === "replay"
                      ? "bg-[#fff8eb] text-[#141210] ring-2 ring-amber-400"
                      : "border border-[#fff8eb]/40 bg-[#fff8eb]/5 text-[#fff8eb] hover:bg-[#fff8eb]/15"
                  }`}
                >
                  Replay (R)
                </button>
                <button
                  type="button"
                  onClick={handleNextChapter}
                  className={`rounded-full px-7 py-3 text-sm font-bold transition ${
                    modalFocus === "primary"
                      ? "bg-amber-400 text-[#141210] ring-2 ring-[#fff8eb]"
                      : "border border-amber-400/70 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
                  }`}
                >
                  {chapterIdx + 1 < campaign.chapters.length
                    ? `Next: Realm ${chapterIdx + 2} (Enter)`
                    : "Play Again (Enter)"}
                </button>
              </div>
              <p className="mt-4 font-mono text-xs text-[#a89f91]">
                Use Left / Right + Enter to continue without leaving fullscreen
              </p>
            </div>
          </div>
        )}

        {/* Realm Failed Overlay — Solid High-Contrast Card + Circular Attempt Badge */}
        {hud.phase === "failed" && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-xl rounded-3xl border border-[#ea433e]/40 bg-[#141210]/95 px-7 py-7 text-center shadow-2xl">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-red-400">
                {hud.failReason === "time" ? "Time Up | PERKELE!" : "Knocked Out!"}
              </p>
              <h2 className="mt-2 text-3xl font-extrabold text-[#fff8eb] sm:text-4xl">
                {attemptsLeft > 0 ? "Realm Failed" : "Out of Attempts!"}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#e6ddd0]">
                {attemptsLeft > 0 ? (
                  <>
                    You have{" "}
                    <span className="mx-1 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#ea433e] align-middle font-mono text-base font-extrabold text-[#fff8eb] shadow ring-2 ring-[#fff8eb]/80">
                      {attemptsLeft}
                    </span>{" "}
                    attempt{attemptsLeft > 1 ? "s" : ""} left for{" "}
                    <span className="font-semibold text-[#fff8eb]">
                      {chapter.title}
                    </span>
                    .
                  </>
                ) : (
                  "All attempts spent. Returning to Realm 1!"
                )}
              </p>
              <button
                type="button"
                onClick={handleRetryOrReset}
                className="mt-6 rounded-full bg-[#ea433e] px-8 py-3.5 text-sm font-bold text-[#fff8eb] shadow-lg ring-2 ring-[#fff8eb] transition hover:bg-[#d83732]"
              >
                {attemptsLeft > 0
                  ? "Retry Realm (Enter)"
                  : "Restart from Realm 1 (Enter)"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls Bar + Touch Pad */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--muted)]">
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <span>Move: A / D</span>
          <span>Jump: W / Up</span>
          <span>Duck: S / Down</span>
          <span className="font-semibold text-[var(--accent-text)]">POKE: Space / J</span>
          <span>Start/Skip: Enter</span>
          <span>Retry: R</span>
          <span>Fullscreen: F</span>
        </div>

        {/* Touch / Click Quick Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => { inputRef.current.left = true; }}
            onPointerUp={() => { inputRef.current.left = false; }}
            onPointerLeave={() => { inputRef.current.left = false; }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] active:opacity-80"
            aria-label="Move Left"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => { inputRef.current.right = true; }}
            onPointerUp={() => { inputRef.current.right = false; }}
            onPointerLeave={() => { inputRef.current.right = false; }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] active:opacity-80"
            aria-label="Move Right"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => { inputRef.current.crouch = true; }}
            onPointerUp={() => { inputRef.current.crouch = false; }}
            onPointerLeave={() => { inputRef.current.crouch = false; }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] active:opacity-80"
            aria-label="Duck / Crouch"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => { inputRef.current.jump = true; }}
            onPointerUp={() => { inputRef.current.jump = false; }}
            onPointerLeave={() => { inputRef.current.jump = false; }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] active:opacity-80"
            aria-label="Jump"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => { inputRef.current.poke = true; }}
            onPointerUp={() => { inputRef.current.poke = false; }}
            onPointerLeave={() => { inputRef.current.poke = false; }}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <Hand className="h-4 w-4" />
            POKE
          </button>
        </div>
      </div>
    </div>
  );
}
