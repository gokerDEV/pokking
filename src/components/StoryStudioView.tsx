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
  ExternalLink,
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
  const defaultSampleKey =
    "realm_1_boss" in SAMPLE_POKSCRIPTS
      ? "realm_1_boss"
      : (Object.keys(SAMPLE_POKSCRIPTS)[0] ?? "");
  const [selectedSample, setSelectedSample] = useState<string>(defaultSampleKey);
  const [source, setSource] = useState<string>(
    SAMPLE_POKSCRIPTS[defaultSampleKey]?.source ?? "",
  );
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
      onEvent: (ev) => sfx.playEvent(ev),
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
      onEvent: (ev) => sfx.playEvent(ev),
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
      <div className="flex flex-col space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--text-strong)]">
            POKSCRIPT v1 Scenario
          </h3>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={handleInjectActiveHero}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--text)] hover:border-[var(--border-strong)]"
              title="Swap your currently selected Hero into the lead cast slot"
            >
              <UserPlus className="h-3.5 w-3.5" /> Use Active Hero ({activeHeroId})
            </button>
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--text)] hover:border-[var(--border-strong)]"
            >
              {copiedPrompt ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy AI Script Prompt
            </button>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 font-mono text-[var(--text)] hover:border-[var(--border-strong)]"
            >
              llms.txt <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Sample Skits & Aspect / Realm Quick Controls */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedSample}
            onChange={(e) => {
              const key = e.target.value;
              const s = SAMPLE_POKSCRIPTS[key];
              if (s) {
                setSelectedSample(key);
                setSource(s.source);
              }
            }}
            className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--text)] outline-none"
          >
            <option value="">Custom script...</option>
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
              className={`rounded-full px-3 py-1 font-mono transition ${
                parsed.script.aspect === a
                  ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]"
                  : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
              }`}
            >
              {a}
            </button>
          ))}

          <select
            value={parsed.script.realmId}
            onChange={(e) => setHeaderValue("realm", e.target.value)}
            className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--text)] outline-none"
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
          onChange={(e) => {
            setSelectedSample("");
            setSource(e.target.value);
          }}
          spellCheck={false}
          rows={18}
          className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5 font-mono text-xs leading-relaxed text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
        />

        {parsed.issues.length > 0 ? (
          <div className="space-y-1 rounded-xl border border-red-700/40 bg-red-500/10 p-2.5 font-mono text-[11px] text-red-700 dark:text-red-300">
            {parsed.issues.map((iss) => (
              <div key={`${iss.line}-${iss.message}`}>
                Line {iss.line}: {iss.message}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-between font-mono text-[11px] text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              Valid POKSCRIPT ({parsed.script.cast.length} actors, {parsed.script.beats.length} beats, ~{parsed.script.totalDurationSec.toFixed(1)}s)
            </span>
            <span>Roster IDs: {Object.keys(roster).join(", ")}</span>
          </div>
        )}
      </div>

      {/* Right: Live Cartoon Stage + WebM Exporter */}
      <div className="flex flex-col space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-3.5 py-1.5 font-semibold text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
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
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[var(--text)] hover:border-[var(--border-strong)] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Replay
            </button>
          </div>

          <button
            type="button"
            disabled={exporting || !parsed.ok}
            onClick={handleExportWebM}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <Film className="h-3.5 w-3.5" />
            {exporting
              ? `Recording WebM (${Math.round(progress * 100)}%)...`
              : `Export ${parsed.script.aspect} WebM`}
          </button>
        </div>

        {/* Stage Frame */}
        <div className="studio-dot-grid flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-inset)] p-4">
          <canvas
            ref={canvasRef}
            width={dims.width}
            height={dims.height}
            className={`rounded-xl border border-[var(--border)] bg-[#111113] shadow-xl ${
              parsed.script.aspect === "9:16"
                ? "max-h-[560px] w-auto aspect-[9/16]"
                : "w-full aspect-video"
            }`}
          />
          <div className="mt-3 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-[var(--border)]">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-75"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
