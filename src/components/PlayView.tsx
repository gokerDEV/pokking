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
  type SpriteAssetCache,
  type WebMRecordingHandle,
  startCanvasWebMRecording,
} from "@goker/game";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  Clock,
  FastForward,
  Film,
  Gamepad2,
  Hand,
  Heart,
  Maximize2,
  Minimize2,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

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
}

const MAX_ATTEMPTS = 3;

export function PlayView({
  roster,
  heroId,
  enemyId,
  bossId,
  onChangeHero,
  onChangeEnemy,
  assetCache,
  sfx,
  muted,
  onToggleMute,
}: PlayViewProps) {
  const [campaignIdx, setCampaignIdx] = useState(0);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [attemptsLeft, setAttemptsLeft] = useState<number>(MAX_ATTEMPTS);
  const [carryoverEggs, setCarryoverEggs] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [recording, setRecording] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [modalFocus, setModalFocus] = useState<"primary" | "replay">("primary");
  const [hud, setHud] = useState<{
    phase: GamePhase;
    failReason: "time" | "hp" | null;
    progress: number;
    score: number;
    eggs: number;
    enemies: number;
    remainingTimeSec: number;
    hp: number;
    maxHp: number;
  }>({
    phase: "intro",
    failReason: null,
    progress: 0,
    score: 0,
    eggs: 0,
    enemies: 0,
    remainingTimeSec: 40,
    hp: 10,
    maxHp: 10,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<GameWorld | null>(null);
  const recorderRef = useRef<WebMRecordingHandle | null>(null);
  const failCountedRef = useRef<boolean>(false);
  const logicalSizeRef = useRef<{ w: number; h: number }>({ w: 1120, h: 600 });
  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    jump: false,
    poke: false,
  });

  const campaign: CampaignSpec = BUILTIN_CAMPAIGNS[campaignIdx];
  const chapter = campaign.chapters[chapterIdx] ?? campaign.chapters[0];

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
      cIdx: number,
      chIdx: number,
      carry: number,
      auto: boolean,
      diff: Difficulty,
    ) => {
      const camp = BUILTIN_CAMPAIGNS[cIdx];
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
        onEvent: (ev) => {
          sfx.playEvent(ev);
          if (ev.type === "chapter_fail" && !failCountedRef.current) {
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
        eggs: world.obstacles.length,
        enemies: world.enemies.length,
        remainingTimeSec: world.remainingTimeSec,
        hp: world.hero.hp,
        maxHp: world.hero.maxHp,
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
    mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay, difficulty);
  }, [campaignIdx, chapterIdx, carryoverEggs, difficulty, mountChapter]);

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
      setCarryoverEggs(nextCarry);
      setChapterIdx(chapterIdx + 1);
    } else if (campaignIdx === 0) {
      setCampaignIdx(1);
      setChapterIdx(0);
      setCarryoverEggs(0);
    } else {
      setChapterIdx(0);
      setCarryoverEggs(0);
    }
  }, [campaign.chapters.length, campaignIdx, chapterIdx]);

  const handleRetryOrReset = useCallback(() => {
    if (attemptsLeft <= 0) {
      // All 3 realm attempts exhausted -> back to Realm 1!
      setAttemptsLeft(MAX_ATTEMPTS);
      setCarryoverEggs(0);
      setChapterIdx(0);
      mountChapter(campaignIdx, 0, 0, autoPlay, difficulty);
    } else {
      mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay, difficulty);
    }
  }, [
    attemptsLeft,
    autoPlay,
    campaignIdx,
    carryoverEggs,
    chapterIdx,
    difficulty,
    mountChapter,
  ]);

  const handleSkipCutscene = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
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
  }, []);

  // 100% Keyboard-First Controls across Gameplay, Cutscenes, Chapter Clear & Realm Failed!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const phase = worldRef.current?.phase;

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
          mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay, difficulty);
          return;
        }
        if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          if (modalFocus === "replay") {
            mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay, difficulty);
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
      } else if (e.code === "Space" || e.code === "KeyJ") {
        e.preventDefault();
        inputRef.current.poke = true;
      } else if (e.code === "KeyF") {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.code === "KeyR" && phase === "playing") {
        e.preventDefault();
        mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay, difficulty);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputRef.current.left = false;
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = false;
      } else if (e.code === "ArrowUp" || e.code === "KeyW") {
        inputRef.current.jump = false;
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
    campaignIdx,
    carryoverEggs,
    chapterIdx,
    difficulty,
    handleNextChapter,
    handleRetryOrReset,
    handleSkipCutscene,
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

    const frame = (now: number) => {
      if (!lastTime) lastTime = now;
      const dt = Math.min(100, now - lastTime);
      lastTime = now;
      accumulator += dt;

      const world = worldRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");

      if (world && canvas && ctx) {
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
            eggs: world.obstacles.filter((o) => !o.dying).length,
            enemies: world.enemies.filter((e) => !e.dying).length,
            remainingTimeSec: world.remainingTimeSec,
            hp: world.hero.hp,
            maxHp: world.hero.maxHp,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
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

  const rosterList = Object.values(roster);
  const lowTime = hud.phase === "playing" && hud.remainingTimeSec <= 8;

  return (
    <div className="space-y-4">
      {/* Campaign, Difficulty & Cast Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          {BUILTIN_CAMPAIGNS.map((camp, idx) => (
            <button
              key={camp.id}
              type="button"
              onClick={() => {
                setCampaignIdx(idx);
                setChapterIdx(0);
                setCarryoverEggs(0);
                setAttemptsLeft(MAX_ATTEMPTS);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                campaignIdx === idx
                  ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                  : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
              }`}
            >
              {camp.title}
            </button>
          ))}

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
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-[var(--muted)]">
            Hero
            <select
              value={heroId}
              onChange={(e) => onChangeHero(e.target.value)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
            >
              {rosterList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-[var(--muted)]">
            Enemy
            <select
              value={enemyId}
              onChange={(e) => onChangeEnemy(e.target.value)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
            >
              {rosterList.map((p) => (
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
              mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay, difficulty)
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
        {campaign.chapters.map((ch, idx) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => {
              setChapterIdx(idx);
              setCarryoverEggs(0);
              setAttemptsLeft(MAX_ATTEMPTS);
            }}
            className={`rounded-full px-3 py-1 font-mono text-[11px] transition ${
              idx === chapterIdx
                ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-strong)]"
            }`}
          >
            {idx + 1}. {ch.title.replace(/^[^:]+:\s*/, "")}
          </button>
        ))}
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
              {Array.from({ length: MAX_ATTEMPTS }).map((_, i) => (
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
            <span>HP: {hud.hp}/{hud.maxHp}</span>
            <span>EGGS: {hud.eggs}</span>
            <span>FOES: {hud.enemies}</span>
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

        {/* Cutscene Skip Pill */}
        {(hud.phase === "intro" || hud.phase === "outro") && (
          <button
            type="button"
            onClick={handleSkipCutscene}
            className="absolute bottom-5 right-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#fff8eb]/25 bg-black/75 px-3.5 py-1.5 text-xs font-medium text-[#fff8eb] backdrop-blur hover:bg-black"
          >
            <FastForward className="h-3.5 w-3.5" />
            Skip Cutscene (Enter)
          </button>
        )}

        {/* Chapter Complete Overlay (100% Keyboard Controlled!) */}
        {hud.phase === "chapter_complete" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/70 p-6 text-center backdrop-blur-sm">
            <p className="font-mono text-xs uppercase tracking-widest text-amber-400">
              Realm Cleared ({difficulty})
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#fff8eb]">
              {chapter.title}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#e8dfd1]">
              Score:{" "}
              <span className="font-mono font-semibold text-[#fff8eb]">
                {hud.score}
              </span>{" "}
              | Time left:{" "}
              <span className="font-mono text-emerald-300">
                {hud.remainingTimeSec.toFixed(1)}s
              </span>
              {hud.eggs > 0
                ? ` | ${hud.eggs} unbroken egg(s) hatch next realm.`
                : " | Clean sweep!"}
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay, difficulty)
                }
                className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                  modalFocus === "replay"
                    ? "bg-[#fff8eb] text-[#141210] ring-2 ring-amber-400"
                    : "border border-[#fff8eb]/30 text-[#fff8eb] hover:bg-[#fff8eb]/10"
                }`}
              >
                Replay (R)
              </button>
              <button
                type="button"
                onClick={handleNextChapter}
                className={`rounded-full px-5 py-2 text-xs font-semibold transition ${
                  modalFocus === "primary"
                    ? "bg-amber-400 text-[#141210] ring-2 ring-[#fff8eb]"
                    : "border border-amber-500/60 text-amber-300 hover:bg-amber-500/20"
                }`}
              >
                {chapterIdx + 1 < campaign.chapters.length
                  ? `Next: Realm ${chapterIdx + 2} (Enter)`
                  : campaignIdx === 0
                    ? "Start Campaign v2 (Enter)"
                    : "Play Again (Enter)"}
              </button>
            </div>
            <p className="mt-3 font-mono text-[11px] text-[#c7beb0]">
              Use Left / Right + Enter to continue without leaving fullscreen
            </p>
          </div>
        )}

        {/* Realm Failed Overlay (3 Attempts Per Realm -> Back to Realm 1!) */}
        {hud.phase === "failed" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/75 p-6 text-center backdrop-blur-sm">
            <p className="font-mono text-xs uppercase tracking-widest text-red-400">
              {hud.failReason === "time" ? "Time Up | PERKELE!" : "Knocked Out!"}
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#fff8eb]">
              {attemptsLeft > 0 ? "Realm Failed" : "Out of Attempts!"}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#e8dfd1]">
              {attemptsLeft > 0
                ? `You have ${attemptsLeft} attempt${attemptsLeft > 1 ? "s" : ""} left for ${chapter.title}.`
                : "All 3 attempts spent. Returning to Realm 1!"}
            </p>
            <button
              type="button"
              onClick={handleRetryOrReset}
              className="mt-5 rounded-full bg-[#ea433e] px-6 py-2.5 text-xs font-semibold text-[#fff8eb] ring-2 ring-[#fff8eb] hover:bg-[#d83732]"
            >
              {attemptsLeft > 0
                ? "Retry Realm (Enter)"
                : "Restart from Realm 1 (Enter)"}
            </button>
          </div>
        )}
      </div>

      {/* Controls Bar + Touch Pad */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--muted)]">
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <span>Move: A / D or Arrows</span>
          <span>Jump: W / Up</span>
          <span className="font-semibold text-[var(--accent-text)]">POKE: Space / J</span>
          <span>Continue/Skip: Enter</span>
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
