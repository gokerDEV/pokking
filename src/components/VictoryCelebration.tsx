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
  score: number;
  remainingTimeSec: number;
  attemptsLeft: number;
  modalFocus: "primary" | "replay";
  onReplayFinal: () => void;
  onPlayAgain: () => void;
}

const STAGE_W = 360;
const STAGE_H = 228;

/**
 * Centered Coronation & Victory Celebration Screen after collecting all 8 Relics!
 * Places the Hero dead-center, crowns them with the Royal Crown, equips the Royal Sword
 * in a raised cheer pose, plays the Gemini TTS victory monologue, and keeps them celebrating.
 */
export function VictoryCelebration({
  heroSpec,
  assetCache,
  sfx,
  score,
  remainingTimeSec,
  attemptsLeft,
  modalFocus,
  onReplayFinal,
  onPlayAgain,
}: VictoryCelebrationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Play the royal coronation fanfare + Gemini TTS victory monologue on mount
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
      y: STAGE_H - 22,
      facing: 1,
      scale: 1.15,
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
        // At tick 14 (~0.45s): bestow Royal Crown + Royal Sword + hold permanent celebratory pose!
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
          ctx.arc(cx, cy, 240, a0, a1);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Subtle golden pedestal line under Hero's boots
        ctx.fillStyle = "rgba(251, 191, 36, 0.35)";
        ctx.fillRect(STAGE_W * 0.2, STAGE_H - 22, STAGE_W * 0.6, 2);

        // Celebration sparkle stars once Crown & Sword are bestowed
        if (tick >= 14) {
          const burst = Math.min(1, (tick - 14) / 14);
          const stars = [
            [-78, -148],
            [74, -158],
            [-95, -88],
            [102, -104],
            [-42, -182],
            [36, -188],
          ];
          for (let i = 0; i < stars.length; i++) {
            const [ox, oy] = stars[i];
            const pulse = 0.5 + 0.5 * Math.sin(tick * 0.18 + i * 1.3);
            const r = (2.5 + pulse * 3) * burst;
            const sx = cx + ox * burst;
            const sy = STAGE_H - 22 + oy * burst;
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

        // Render centered Hero wearing Royal Crown & raising Royal Sword
        renderPuppet(ctx, actor, heroSpec, (src) => assetCache.get(src));
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [assetCache, heroSpec]);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-amber-400/35 bg-[#141210]/96 px-6 py-6 text-center shadow-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
          <Crown className="h-3.5 w-3.5" />
          All 8 Relics Secured · Coronation Complete
          <Sword className="h-3.5 w-3.5" />
        </div>

        {/* Centered Live Animated Hero Stage (Crown + Sword Equipped!) */}
        <div className="mx-auto mt-3 flex justify-center">
          <canvas
            ref={canvasRef}
            style={{ width: STAGE_W, height: STAGE_H }}
            className="block max-w-full rounded-2xl border border-[#fff8eb]/10 bg-[#1b1815]"
          />
        </div>

        {/* All 8 Collected Relic Trophy Strip */}
        <div className="mx-auto mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-[#fff8eb]/12 bg-[#fff8eb]/5 px-4 py-1.5">
          {REALM_RELIC_ORDER.map((rid) => (
            <img
              key={rid}
              src={`/images/drops/${rid}.png`}
              alt={REALM_RELICS[rid].name}
              title={REALM_RELICS[rid].name}
              className="h-6 w-6 object-contain drop-shadow-[0_0_5px_rgba(251,191,36,0.55)]"
            />
          ))}
        </div>

        {/* Righteous Sarcastic Celebration Headline & Justification Copy */}
        <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-[#fff8eb] sm:text-3xl">
          Crown On. Sword Drawn. Couch Secured.
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#e6ddd0]">
          Somebody had to poke all eight vaults so the rest of us could finally
          sit in peace. Every relic is accounted for, the Royal Crown fits like
          a glove, and the Royal Sword looks great next to the couch. Totally
          justified.
        </p>

        <p className="mt-3 font-mono text-xs text-[#c2b8a8]">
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
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={onReplayFinal}
            className={`inline-flex items-center gap-1.5 rounded-full px-6 py-3 text-sm font-semibold transition ${
              modalFocus === "replay"
                ? "bg-[#fff8eb] text-[#141210] ring-2 ring-amber-400"
                : "border border-[#fff8eb]/40 bg-[#fff8eb]/5 text-[#fff8eb] hover:bg-[#fff8eb]/15"
            }`}
          >
            <RotateCcw className="h-4 w-4" />
            Replay Realm VIII (R)
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className={`rounded-full px-7 py-3 text-sm font-bold transition ${
              modalFocus === "primary"
                ? "bg-amber-400 text-[#141210] ring-2 ring-[#fff8eb]"
                : "border border-amber-400/70 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
            }`}
          >
            Play Again from Realm I (Enter)
          </button>
        </div>
      </div>
    </div>
  );
}
