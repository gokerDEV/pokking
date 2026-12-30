import {
  BUILTIN_CAMPAIGNS,
  type CampaignSpec,
  type CartoonSfx,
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
  FastForward,
  Film,
  Gamepad2,
  Hand,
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

const CANVAS_W = 960;
const CANVAS_H = 540;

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
  const [carryoverEggs, setCarryoverEggs] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [recording, setRecording] = useState(false);
  const [hud, setHud] = useState<{
    phase: GamePhase;
    progress: number;
    score: number;
    eggs: number;
    enemies: number;
  }>({
    phase: "intro",
    progress: 0,
    score: 0,
    eggs: 0,
    enemies: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<GameWorld | null>(null);
  const recorderRef = useRef<WebMRecordingHandle | null>(null);
  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    jump: false,
    poke: false,
  });

  const campaign: CampaignSpec = BUILTIN_CAMPAIGNS[campaignIdx];
  const chapter = campaign.chapters[chapterIdx] ?? campaign.chapters[0];

  const mountChapter = useCallback(
    (cIdx: number, chIdx: number, carry: number, auto: boolean) => {
      const camp = BUILTIN_CAMPAIGNS[cIdx];
      const ch = camp.chapters[chIdx] ?? camp.chapters[0];
      const world = new GameWorld({
        chapter: ch,
        roster,
        heroSpecId: heroId,
        enemySpecId: enemyId,
        bossSpecId: bossId,
        width: CANVAS_W,
        height: CANVAS_H,
        carryoverEggs: carry,
        autoPlay: auto,
        onEvent: (ev) => sfx.play(ev.type),
      });
      worldRef.current = world;
      setHud({
        phase: world.phase,
        progress: 0,
        score: 0,
        eggs: world.obstacles.length,
        enemies: world.enemies.length,
      });
    },
    [roster, heroId, enemyId, bossId, sfx],
  );

  // Recreate chapter when campaign, chapter, hero, or enemy changes
  useEffect(() => {
    mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay);
  }, [campaignIdx, chapterIdx, carryoverEggs, mountChapter]);

  // Toggle autoPlay live without resetting chapter
  useEffect(() => {
    if (worldRef.current) {
      worldRef.current.autoPlay = autoPlay;
    }
  }, [autoPlay]);

  // Keyboard controls
  useEffect(() => {
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputRef.current.left = down;
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = down;
      } else if (e.code === "ArrowUp" || e.code === "KeyW") {
        if (down) e.preventDefault();
        inputRef.current.jump = down;
      } else if (e.code === "Space" || e.code === "KeyJ" || e.code === "KeyF") {
        if (down) e.preventDefault();
        inputRef.current.poke = down;
      }
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  }, []);

  // Fixed 30fps loop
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
      const ctx = canvasRef.current?.getContext("2d");

      if (world && ctx) {
        while (accumulator >= stepMs) {
          world.step(inputRef.current);
          accumulator -= stepMs;
        }
        world.render(ctx, (src) => assetCache.get(src));

        hudThrottle++;
        if (hudThrottle % 4 === 0) {
          setHud({
            phase: world.phase,
            progress: world.getProgressRatio(),
            score: world.score,
            eggs: world.obstacles.filter((o) => !o.dying).length,
            enemies: world.enemies.filter((e) => !e.dying).length,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [assetCache]);

  const handleNextChapter = () => {
    const world = worldRef.current;
    const nextCarry = world?.unbrokenCarryover ?? 0;
    if (chapterIdx + 1 < campaign.chapters.length) {
      setCarryoverEggs(nextCarry);
      setChapterIdx(chapterIdx + 1);
    } else if (campaignIdx === 0) {
      // Transition cleanly from v1 (east) into v2 (west return!)
      setCampaignIdx(1);
      setChapterIdx(0);
      setCarryoverEggs(0);
    } else {
      setChapterIdx(0);
      setCarryoverEggs(0);
    }
  };

  const handleSkipCutscene = () => {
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
  };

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

  return (
    <div className="space-y-4">
      {/* Campaign & Cast Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3">
        <div className="flex flex-wrap items-center gap-2">
          {BUILTIN_CAMPAIGNS.map((camp, idx) => (
            <button
              key={camp.id}
              type="button"
              onClick={() => {
                setCampaignIdx(idx);
                setChapterIdx(0);
                setCarryoverEggs(0);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                campaignIdx === idx
                  ? "bg-zinc-100 text-zinc-950"
                  : "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {camp.title}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-zinc-400">
            Hero
            <select
              value={heroId}
              onChange={(e) => onChangeHero(e.target.value)}
              className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-zinc-100 outline-none"
            >
              {rosterList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-zinc-400">
            Enemy
            <select
              value={enemyId}
              onChange={(e) => onChangeEnemy(e.target.value)}
              className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-zinc-100 outline-none"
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
                ? "bg-amber-400 text-zinc-950"
                : "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
            }`}
            title="Auto-Actor watches and plays the chapter like a minimal cartoon"
          >
            {autoPlay ? <Bot className="h-3.5 w-3.5" /> : <Gamepad2 className="h-3.5 w-3.5" />}
            {autoPlay ? "Cartoon Auto-Play" : "Playable"}
          </button>

          <button
            type="button"
            onClick={handleToggleRecord}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
              recording
                ? "bg-red-500 text-white"
                : "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            {recording ? <Square className="h-3.5 w-3.5" /> : <Film className="h-3.5 w-3.5" />}
            {recording ? "Stop & Save WebM" : "Rec WebM"}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay)}
            aria-label="Restart chapter"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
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
            }}
            className={`rounded-full px-3 py-1 font-mono text-[11px] transition ${
              idx === chapterIdx
                ? "bg-zinc-100 text-zinc-950 font-semibold"
                : "border border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            }`}
          >
            {idx + 1}. {ch.title.replace(/^[^:]+:\s*/, "")}
          </button>
        ))}
      </div>

      {/* Game Stage */}
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl">
        {/* Top HUD */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-4 bg-gradient-to-b from-black/60 to-transparent px-4 py-2.5 text-xs text-white">
          <div className="flex items-center gap-3">
            <span className="font-semibold">{chapter.title}</span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] uppercase">
              {chapter.direction === 1 ? "East ->" : "<- West"}
            </span>
          </div>
          <div className="flex items-center gap-4 font-mono text-[11px]">
            <span>Eggs: {hud.eggs}</span>
            <span>Foes: {hud.enemies}</span>
            <span>Score: {hud.score}</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1 bg-black/40">
          <div
            className="h-full bg-amber-400 transition-all duration-150"
            style={{ width: `${Math.round(hud.progress * 100)}%` }}
          />
        </div>

        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="block aspect-video w-full"
        />

        {/* Cutscene Skip Pill */}
        {(hud.phase === "intro" || hud.phase === "outro") && (
          <button
            type="button"
            onClick={handleSkipCutscene}
            className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/75 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-black"
          >
            <FastForward className="h-3.5 w-3.5" />
            Skip Cutscene
          </button>
        )}

        {/* Chapter Complete Overlay */}
        {hud.phase === "chapter_complete" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/65 p-6 text-center backdrop-blur-sm">
            <p className="font-mono text-xs uppercase tracking-widest text-amber-400">
              Realm Cleared
            </p>
            <h2 className="mt-1 text-2xl font-bold text-white">
              {chapter.title}
            </h2>
            <p className="mt-2 max-w-md text-sm text-zinc-300">
              Score: <span className="font-mono font-semibold text-white">{hud.score}</span>
              {hud.eggs > 0
                ? ` | ${hud.eggs} unbroken egg(s) will hatch as extra enemies in the next realm.`
                : " | Zero eggs left behind!"}
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => mountChapter(campaignIdx, chapterIdx, carryoverEggs, autoPlay)}
                className="rounded-full border border-zinc-600 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Replay
              </button>
              <button
                type="button"
                onClick={handleNextChapter}
                className="rounded-full bg-amber-400 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
              >
                {chapterIdx + 1 < campaign.chapters.length
                  ? `Next: Realm ${chapterIdx + 2}`
                  : campaignIdx === 0
                    ? "Start Campaign v2 (Return Home)"
                    : "Play Again"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls Bar + Touch Pad */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 px-4 py-3 text-xs text-zinc-400">
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <span>Move: A / D or Arrows</span>
          <span>Jump: W / Up</span>
          <span className="text-amber-300">POKE: Space / J</span>
        </div>

        {/* Touch / Click Quick Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => { inputRef.current.left = true; }}
            onPointerUp={() => { inputRef.current.left = false; }}
            onPointerLeave={() => { inputRef.current.left = false; }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950 text-zinc-200 active:bg-zinc-700"
            aria-label="Move Left"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => { inputRef.current.right = true; }}
            onPointerUp={() => { inputRef.current.right = false; }}
            onPointerLeave={() => { inputRef.current.right = false; }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950 text-zinc-200 active:bg-zinc-700"
            aria-label="Move Right"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => { inputRef.current.jump = true; }}
            onPointerUp={() => { inputRef.current.jump = false; }}
            onPointerLeave={() => { inputRef.current.jump = false; }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950 text-zinc-200 active:bg-zinc-700"
            aria-label="Jump"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => { inputRef.current.poke = true; }}
            onPointerUp={() => { inputRef.current.poke = false; }}
            onPointerLeave={() => { inputRef.current.poke = false; }}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-amber-400 px-4 font-semibold text-zinc-950 active:bg-amber-300"
          >
            <Hand className="h-4 w-4" />
            POKE
          </button>
        </div>
      </div>
    </div>
  );
}
