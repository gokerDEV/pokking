import {
  type CartoonSfx,
  FIXED_FPS,
  type PuppetSpec,
  REALM_RELICS,
  REALM_RELIC_ORDER,
  type SpriteAssetCache,
  createPuppetRuntime,
  renderPuppet,
} from "@goker/game";
import { Crown, RotateCcw, Sword } from "lucide-react";
import { useEffect, useRef } from "react";

interface VictoryCelebrationProps {
  heroSpec: PuppetSpec;
  assetCache: SpriteAssetCache;
  sfx: CartoonSfx;
  collectedRelics: string[];
  score: number;
  remainingTimeSec: number;
  attemptsLeft: number;
  modalFocus: "primary" | "replay";
  onReplayFinal: () => void;
  onPlayAgain: () => void;
}

const STAGE_W = 280;
const STAGE_H = 190;

/**
 * Compact, zero-scroll Coronation & Victory Celebration modal after clearing Realm VIII.
 * Places the Hero dead-center inside the stage card with the 8 Relics flanked on both sides
 * (4 left, 4 right). Accurately reflects full 8/8 OR partial relic runs without feeling like an error.
 */
export function VictoryCelebration({
  heroSpec,
  assetCache,
  sfx,
  collectedRelics,
  score,
  remainingTimeSec,
  attemptsLeft,
  modalFocus,
  onReplayFinal,
  onPlayAgain,
}: VictoryCelebrationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const collectedSet = new Set(collectedRelics);
  const collectedCount = REALM_RELIC_ORDER.filter((id) =>
    collectedSet.has(id),
  ).length;
  const totalRelics = REALM_RELIC_ORDER.length;
  const missingCount = Math.max(0, totalRelics - collectedCount);
  const isComplete = missingCount === 0;

  const leftRelics = REALM_RELIC_ORDER.slice(0, 4);
  const rightRelics = REALM_RELIC_ORDER.slice(4, 8);

  // Play royal coronation fanfare + victory monologue on mount
  useEffect(() => {
    sfx.play("crown_pickup");
    const timer = window.setTimeout(() => {
      sfx.playVoice("/audio/voices/victory.mp3");
    }, 450);
    return () => {
      window.clearTimeout(timer);
      sfx.stopVoice();
    };
  }, [sfx]);

  // Live 30fps Retina HiDPI coronation stage (Hero centered, Crown + Sword bestowed & held!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(STAGE_W * dpr);
    canvas.height = Math.round(STAGE_H * dpr);

    const actor = createPuppetRuntime({
      id: "victory-hero",
      specId: heroSpec.id,
      role: "hero",
      x: STAGE_W * 0.44,
      y: STAGE_H - 18,
      facing: 1,
      scale: 0.96,
      propVisible: false,
      crownVisible: false,
    });

    let tick = 0;
    let raf = 0;
    let last = 0;
    let acc = 0;
    const stepMs = 1000 / FIXED_FPS;

    const loop = (now: number) => {
      if (!last) last = now;
      acc += Math.min(100, now - last);
      last = now;

      while (acc >= stepMs) {
        tick++;
        actor.idleTicks++;
        if (tick >= 14) {
          actor.crownVisible = true;
          actor.weaponId = "sacred_scepter";
          actor.propVisible = true;
          actor.emote = "cheer";
          actor.emotion = "grin";
          actor.emotionTicks = 999;
        }
        acc -= stepMs;
      }

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, STAGE_W, STAGE_H);

        // Warm royal golden sunburst backdrop behind centered Hero
        const cx = STAGE_W * 0.5;
        const cy = STAGE_H * 0.62;
        const rot = tick * 0.008;
        ctx.save();
        ctx.fillStyle = "rgba(251, 176, 64, 0.12)";
        const rays = 12;
        for (let i = 0; i < rays; i++) {
          const a0 = rot + (i * Math.PI * 2) / rays;
          const a1 = a0 + Math.PI / rays;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, 200, a0, a1);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Subtle golden pedestal line under Hero's boots
        ctx.fillStyle = "rgba(251, 191, 36, 0.35)";
        ctx.fillRect(STAGE_W * 0.18, STAGE_H - 18, STAGE_W * 0.64, 2);

        // Celebration sparkle stars once Crown & Sword are bestowed
        if (tick >= 14) {
          const burst = Math.min(1, (tick - 14) / 14);
          const stars = [
            [-68, -124],
            [68, -132],
            [-82, -74],
            [86, -86],
            [-34, -152],
            [32, -156],
          ];
          for (let i = 0; i < stars.length; i++) {
            const [ox, oy] = stars[i];
            const pulse = 0.5 + 0.5 * Math.sin(tick * 0.18 + i * 1.3);
            const r = (2.2 + pulse * 2.6) * burst;
            const sx = cx + ox * burst;
            const sy = STAGE_H - 18 + oy * burst;
            ctx.fillStyle = i % 2 === 0 ? "#FBB040" : "#fff8eb";
            ctx.beginPath();
            ctx.moveTo(sx, sy - r);
            ctx.lineTo(sx + r * 0.4, sy - r * 0.4);
            ctx.lineTo(sx + r, sy);
            ctx.lineTo(sx + r * 0.4, sy + r * 0.4);
            ctx.lineTo(sx, sy + r);
            ctx.lineTo(sx - r * 0.4, sy + r * 0.4);
            ctx.lineTo(sx - r, sy);
            ctx.lineTo(sx - r * 0.4, sy - r * 0.4);
            ctx.closePath();
            ctx.fill();
          }
        }

        renderPuppet(ctx, actor, heroSpec, (src) => assetCache.get(src));
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [assetCache, heroSpec]);

  const renderRelicSlot = (rid: (typeof REALM_RELIC_ORDER)[number]) => {
    const owned = collectedSet.has(rid);
    const spec = REALM_RELICS[rid];
    return (
      <div
        key={rid}
        title={
          owned
            ? `${spec.name} (Secured)`
            : `${spec.name} (Missing — start from Realm I to collect)`
        }
        className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
          owned
            ? "border-amber-400/50 bg-amber-400/12 shadow-[0_0_10px_rgba(251,191,36,0.22)]"
            : "border-dashed border-[#fff8eb]/18 bg-black/25 opacity-40"
        }`}
      >
        <img
          src={`/images/drops/${rid}.png`}
          alt={spec.name}
          className={`h-6 w-6 object-contain ${
            owned
              ? "drop-shadow-[0_0_5px_rgba(251,191,36,0.55)]"
              : "grayscale opacity-60"
          }`}
        />
      </div>
    );
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-amber-400/35 bg-[#141210]/96 px-5 py-4 text-center shadow-2xl">
        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
          <Crown className="h-3.5 w-3.5" />
          {isComplete
            ? "All 8 Relics Secured · Coronation Complete"
            : `${collectedCount}/8 Relics Secured · Coronation (${missingCount} Missing)`}
          <Sword className="h-3.5 w-3.5" />
        </div>

        {/* Hero Card with 8 Relics Flanked Inside (4 Left · Hero Center · 4 Right) */}
        <div className="mx-auto mt-2.5 flex max-w-md items-center justify-between gap-2 rounded-2xl border border-[#fff8eb]/12 bg-[#1b1815] px-3 py-2">
          <div className="grid grid-cols-1 gap-1.5">
            {leftRelics.map(renderRelicSlot)}
          </div>

          <div className="flex flex-1 justify-center overflow-hidden">
            <canvas
              ref={canvasRef}
              style={{ width: STAGE_W, height: STAGE_H }}
              className="block max-w-full"
            />
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {rightRelics.map(renderRelicSlot)}
          </div>
        </div>

        {/* Headline & Playful Copy */}
        <h2 className="mt-3 text-xl font-extrabold tracking-tight text-[#fff8eb] sm:text-2xl">
          {isComplete
            ? "Crown On. Sword Drawn. Couch Secured."
            : `Crown On! (${collectedCount} of 8 Relics Claimed)`}
        </h2>
        <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-[#e6ddd0] sm:text-sm">
          {isComplete
            ? "Somebody had to poke all eight vaults so the rest of us could finally sit in peace. Every relic is accounted for, the Royal Crown fits like a glove, and the Royal Sword looks great next to the couch."
            : `You skipped ahead and conquered Starlight Harbor with ${collectedCount} of 8 relics! The Royal Crown still fits great — though ${missingCount} vault${missingCount > 1 ? "s" : ""} back east ${missingCount > 1 ? "are" : "is"} still waiting to be poked for a full 8/8 sweep.`}
        </p>

        <p className="mt-2 font-mono text-[11px] text-[#c2b8a8]">
          Final Score:{" "}
          <span className="font-bold text-[#fff8eb]">{score}</span> | Time left:{" "}
          <span className="font-semibold text-emerald-300">
            {remainingTimeSec.toFixed(1)}s
          </span>{" "}
          | Lives bonus:{" "}
          <span className="font-semibold text-amber-300">
            +{attemptsLeft * 300}
          </span>
        </p>

        {/* Action Buttons Underneath */}
        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReplayFinal}
            className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold transition sm:text-sm ${
              modalFocus === "replay"
                ? "bg-[#fff8eb] text-[#141210] ring-2 ring-amber-400"
                : "border border-[#fff8eb]/40 bg-[#fff8eb]/5 text-[#fff8eb] hover:bg-[#fff8eb]/15"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay Realm VIII (R)
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className={`rounded-full px-6 py-2.5 text-xs font-bold transition sm:text-sm ${
              modalFocus === "primary"
                ? "bg-amber-400 text-[#141210] ring-2 ring-[#fff8eb]"
                : "border border-amber-400/70 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
            }`}
          >
            {isComplete
              ? "Play Again from Realm I (Enter)"
              : "Collect All 8 from Realm I (Enter)"}
          </button>
        </div>
      </div>
    </div>
  );
}
