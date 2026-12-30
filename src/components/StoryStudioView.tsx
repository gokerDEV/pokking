import {
  AI_STORY_SCRIPT_PROMPT,
  type AspectPreset,
  type CartoonSfx,
  FIXED_FPS,
  type PuppetSpec,
  REALMS,
  SAMPLE_POKSCRIPTS,
  type SpriteAssetCache,
  StoryDirector,
  getAspectDimensions,
  parsePokScript,
  startCanvasWebMRecording,
} from "@goker/game";
import {
  Check,
  Copy,
  Film,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface StoryStudioViewProps {
  roster: Record<string, PuppetSpec>;
  activeHeroId: string;
  assetCache: SpriteAssetCache;
  sfx: CartoonSfx;
}

export function StoryStudioView({
  roster,
  activeHeroId,
  assetCache,
  sfx,
}: StoryStudioViewProps) {
  const [source, setSource] = useState<string>(SAMPLE_POKSCRIPTS.royal_poke.source);
  const [playing, setPlaying] = useState<boolean>(true);
  const [progress, setProgress] = useState<number>(0);
  const [exporting, setExporting] = useState<boolean>(false);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  const parsed = useMemo(() => parsePokScript(source), [source]);
  const dims = getAspectDimensions(parsed.script.aspect);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const directorRef = useRef<StoryDirector | null>(null);

  const rebuildDirector = useCallback(() => {
    const dir = new StoryDirector({
      script: parsed.script,
      roster,
      onEvent: (ev) => sfx.play(ev.type),
    });
    directorRef.current = dir;
    setProgress(0);
  }, [parsed.script, roster, sfx]);

  useEffect(() => {
    rebuildDirector();
    setPlaying(true);
  }, [rebuildDirector]);

  // Fixed 30fps live playback loop (pauses while dedicated WebM export drives frames)
  useEffect(() => {
    if (exporting) return;
    let raf = 0;
    let last = 0;
    let acc = 0;
    const stepMs = 1000 / FIXED_FPS;

    const frame = (now: number) => {
      if (!last) last = now;
      acc += Math.min(100, now - last);
      last = now;

      const dir = directorRef.current;
      const ctx = canvasRef.current?.getContext("2d");

      if (dir && ctx) {
        if (playing) {
          while (acc >= stepMs) {
            if (dir.finished) {
              dir.reset();
            } else {
              dir.step();
            }
            acc -= stepMs;
          }
          setProgress(dir.getProgress());
        } else {
          acc = 0;
        }
        dir.render(ctx, (s) => assetCache.get(s));
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, exporting, assetCache]);

  const setHeaderValue = (key: "aspect" | "realm", value: string) => {
    setSource((prev) => {
      const rx = new RegExp(`^${key}:.*$`, "mi");
      if (rx.test(prev)) return prev.replace(rx, `${key}: ${value}`);
      return `${key}: ${value}\n${prev}`;
    });
  };

  const handleInjectActiveHero = () => {
    setSource((prev) =>
      prev.replace(
        /^(\s+[a-zA-Z0-9_-]+\s*:\s*)([a-zA-Z0-9_-]+)/m,
        `$1${activeHeroId}`,
      ),
    );
  };

  const handleCopyPrompt = async () => {
    const castHint = `\nAvailable roster IDs: ${Object.keys(roster).join(", ")}`;
    await navigator.clipboard.writeText(AI_STORY_SCRIPT_PROMPT + castHint);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  /**
   * Deterministically plays the entire skit from 0.0s to end and exports a clean WebM video!
   */
  const handleExportWebM = async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting) return;
    setExporting(true);
    setPlaying(false);

    const dir = new StoryDirector({
      script: parsed.script,
      roster,
      onEvent: (ev) => sfx.play(ev.type),
    });
    directorRef.current = dir;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setExporting(false);
      return;
    }

    const handle = startCanvasWebMRecording(canvas, {
      fps: FIXED_FPS,
      audioStream: sfx.getRecordingStream(),
    });

    const stepMs = 1000 / FIXED_FPS;
    await new Promise<void>((resolve) => {
      const interval = window.setInterval(() => {
        dir.step();
        dir.render(ctx, (s) => assetCache.get(s));
        setProgress(dir.getProgress());
        if (dir.finished) {
          window.clearInterval(interval);
          resolve();
        }
      }, stepMs);
    });

    const blob = await handle.stop();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = parsed.script.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    a.href = url;
    a.download = `pokking-${slug || "skit"}-${parsed.script.aspect.replace(":", "x")}.webm`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    setExporting(false);
    setPlaying(true);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
      {/* Left: POKSCRIPT v1 Editor */}
      <div className="flex flex-col space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-100">
            POKSCRIPT v1 Scenario
          </h3>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={handleInjectActiveHero}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-700 px-3 py-1 text-zinc-200 hover:bg-zinc-800"
              title="Swap your currently selected Hero into the lead cast slot"
            >
              <UserPlus className="h-3.5 w-3.5" /> Use Active Hero ({activeHeroId})
            </button>
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-700 px-3 py-1 text-zinc-200 hover:bg-zinc-800"
            >
              {copiedPrompt ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy AI Script Prompt
            </button>
          </div>
        </div>

        {/* Sample Skits & Aspect / Realm Quick Controls */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value=""
            onChange={(e) => {
              const s = SAMPLE_POKSCRIPTS[e.target.value];
              if (s) setSource(s.source);
            }}
            className="rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 text-zinc-200 outline-none"
          >
            <option value="">Load sample skit...</option>
            {Object.entries(SAMPLE_POKSCRIPTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          {(["16:9", "9:16"] as AspectPreset[]).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setHeaderValue("aspect", a)}
              className={`rounded-full px-3 py-1 font-mono ${
                parsed.script.aspect === a
                  ? "bg-amber-400 font-semibold text-zinc-950"
                  : "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {a}
            </button>
          ))}

          <select
            value={parsed.script.realmId}
            onChange={(e) => setHeaderValue("realm", e.target.value)}
            className="rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 text-zinc-300 outline-none"
          >
            {Object.values(REALMS).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          spellCheck={false}
          rows={18}
          className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-100 outline-none focus:border-zinc-600"
        />

        {parsed.issues.length > 0 ? (
          <div className="space-y-1 rounded-xl border border-red-800/70 bg-red-950/40 p-2.5 font-mono text-[11px] text-red-300">
            {parsed.issues.map((iss) => (
              <div key={`${iss.line}-${iss.message}`}>
                Line {iss.line}: {iss.message}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              Valid POKSCRIPT ({parsed.script.cast.length} actors, {parsed.script.beats.length} beats, ~{parsed.script.totalDurationSec.toFixed(1)}s)
            </span>
            <span>Roster IDs: {Object.keys(roster).join(", ")}</span>
          </div>
        )}
      </div>

      {/* Right: Live Cartoon Stage + WebM Exporter */}
      <div className="flex flex-col space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/50 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3.5 py-1.5 font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => {
                directorRef.current?.reset();
                setPlaying(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Replay
            </button>
          </div>

          <button
            type="button"
            disabled={exporting || !parsed.ok}
            onClick={handleExportWebM}
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-1.5 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
          >
            <Film className="h-3.5 w-3.5" />
            {exporting
              ? `Recording WebM (${Math.round(progress * 100)}%)...`
              : `Export ${parsed.script.aspect} WebM`}
          </button>
        </div>

        {/* Stage Frame */}
        <div className="studio-dot-grid flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4">
          <canvas
            ref={canvasRef}
            width={dims.width}
            height={dims.height}
            className={`rounded-xl border border-zinc-800 bg-black shadow-2xl ${
              parsed.script.aspect === "9:16"
                ? "max-h-[560px] w-auto aspect-[9/16]"
                : "w-full aspect-video"
            }`}
          />
          <div className="mt-3 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-amber-400 transition-all duration-75"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
