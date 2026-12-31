import {
  AI_STORY_SCRIPT_PROMPT,
  type AspectPreset,
  type CartoonSfx,
  FIXED_FPS,
  POKSCRIPT_ACTIONS,
  POKSCRIPT_EMOTES,
  POKSCRIPT_EMOTIONS,
  type PuppetSpec,
  REALMS,
  SAMPLE_POKSCRIPTS,
  type SpriteAssetCache,
  StoryDirector,
  type WorldEvent,
  getAspectDimensions,
  parsePokScript,
  pickSupportedVideoFormat,
  startCanvasVideoRecording,
} from "@goker/game";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  KeyRound,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  TTS_PROVIDERS,
  type TtsConfig,
  type TtsProvider,
  getProviderMeta,
  loadTtsConfig,
  resolveActorVoice,
  saveTtsConfig,
  synthesizeScriptVoices,
  ttsLineKey,
} from "../tts";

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
  const [exportPhase, setExportPhase] = useState<string>("");
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  // BYOK Text-to-Speech configuration (stored only in user's browser localStorage; empty key = silent)
  const [ttsConfig, setTtsConfig] = useState<TtsConfig>(() => loadTtsConfig());
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [ttsBusy, setTtsBusy] = useState<boolean>(false);
  const [ttsProgress, setTtsProgress] = useState<string>("");
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [cachedVoiceCount, setCachedVoiceCount] = useState<number>(0);

  const parsed = useMemo(() => parsePokScript(source), [source]);
  const dims = getAspectDimensions(parsed.script.aspect);
  const videoFormat = useMemo(() => pickSupportedVideoFormat(true), []);
  const hasTtsKey = ttsConfig.apiKey.trim().length > 0;
  const activeProviderMeta = getProviderMeta(ttsConfig.provider);
  const castAliases = useMemo(
    () => parsed.script.cast.map((c) => c.alias),
    [parsed.script.cast],
  );
  // Track which actor slots are in custom voice ID entry mode
  const [customVoiceMode, setCustomVoiceMode] = useState<Record<string, boolean>>({});

  const setActorVoice = (alias: string, voiceId: string) => {
    voiceBuffersRef.current.clear();
    setCachedVoiceCount(0);
    setTtsError(null);
    setTtsConfig((prev) => ({
      ...prev,
      actorVoices: {
        ...prev.actorVoices,
        [alias]: voiceId,
      },
    }));
  };

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const directorRef = useRef<StoryDirector | null>(null);
  const voiceBuffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const hasTtsKeyRef = useRef<boolean>(hasTtsKey);
  const ttsAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    hasTtsKeyRef.current = hasTtsKey;
    if (!hasTtsKey) {
      voiceBuffersRef.current.clear();
      setCachedVoiceCount(0);
      setTtsError(null);
      setTtsProgress("");
      sfx.stopVoice();
    }
  }, [hasTtsKey, sfx]);

  useEffect(() => {
    saveTtsConfig(ttsConfig);
  }, [ttsConfig]);

  useEffect(() => {
    return () => {
      ttsAbortRef.current?.abort();
      sfx.stopVoice();
    };
  }, [sfx]);

  const handleDirectorEvent = useCallback(
    (ev: WorldEvent) => {
      if (ev.type === "talk") {
        // Explicit static audio:<url> in script still plays if provided
        if (ev.audioUrl) {
          sfx.playEvent(ev);
          return;
        }
        // When API key is empty, speech stays completely silent (no voice, no synth chatter)
        if (!hasTtsKeyRef.current) {
          return;
        }
        if (ev.actorId && ev.text) {
          const buf = voiceBuffersRef.current.get(ttsLineKey(ev.actorId, ev.text));
          if (buf) {
            ev.onAudioLoadedDurationSec?.(buf.duration);
            sfx.playAudioBuffer(buf, ev.onAudioEnded);
            return;
          }
        }
        // Key is set but voice clip not yet generated -> stay silent rather than playing random blips
        return;
      }
      sfx.playEvent(ev);
    },
    [sfx],
  );

  const rebuildDirector = useCallback(() => {
    sfx.stopVoice();
    const dir = new StoryDirector({
      script: parsed.script,
      roster,
      onEvent: handleDirectorEvent,
    });
    directorRef.current = dir;
    setProgress(0);
  }, [parsed.script, roster, handleDirectorEvent, sfx]);

  useEffect(() => {
    rebuildDirector();
    setPlaying(true);
  }, [rebuildDirector]);

  /** Synthesizes all `say` lines for the active script (no-op when API key is blank). */
  const prepareVoicesForScript = useCallback(async (): Promise<boolean> => {
    if (!ttsConfig.apiKey.trim()) {
      voiceBuffersRef.current.clear();
      setCachedVoiceCount(0);
      setTtsError(null);
      return true;
    }
    ttsAbortRef.current?.abort();
    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setTtsBusy(true);
    setTtsError(null);
    setTtsProgress("Preparing voices...");
    try {
      const map = await synthesizeScriptVoices(parsed.script, ttsConfig, sfx, {
        signal: controller.signal,
        onProgress: (done, total) => {
          setTtsProgress(`Synthesizing voice ${done}/${total}...`);
        },
      });
      if (controller.signal.aborted) return false;
      voiceBuffersRef.current = map;
      setCachedVoiceCount(map.size);
      setTtsProgress("");
      return true;
    } catch (err) {
      if (controller.signal.aborted) return false;
      setTtsError(err instanceof Error ? err.message : "TTS request failed");
      setTtsProgress("");
      return false;
    } finally {
      if (!controller.signal.aborted) {
        setTtsBusy(false);
      }
    }
  }, [parsed.script, ttsConfig, sfx]);

  const handleGenerateAndReplay = async () => {
    if (exporting || ttsBusy) return;
    setPlaying(false);
    sfx.stopVoice();
    const ok = await prepareVoicesForScript();
    if (!ok) return;
    rebuildDirector();
    setPlaying(true);
  };

  // Fixed 30fps live playback loop (pauses while dedicated MP4/WebM export drives frames)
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
              sfx.stopVoice();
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
  }, [playing, exporting, assetCache, sfx]);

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
    const castHint =
      `\nAvailable roster IDs: ${Object.keys(roster).join(", ")}` +
      `\nValid react emotions: ${POKSCRIPT_EMOTIONS.join(", ")}` +
      `\nValid emotes: ${POKSCRIPT_EMOTES.join(", ")}`;
    await navigator.clipboard.writeText(AI_STORY_SCRIPT_PROMPT + castHint);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  /**
   * Pre-synthesizes any BYOK TTS lines, then plays the skit in real-time wall-clock sync
   * from 0.0s to end and exports an MP4 (H.264 + AAC) video with synced voice & SFX!
   */
  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting || ttsBusy) return;
    setExporting(true);
    setPlaying(false);
    sfx.stopVoice();

    if (ttsConfig.apiKey.trim()) {
      setExportPhase("Synthesizing voices...");
      const ok = await prepareVoicesForScript();
      if (!ok) {
        setExporting(false);
        setExportPhase("");
        return;
      }
    }

    const dir = new StoryDirector({
      script: parsed.script,
      roster,
      onEvent: handleDirectorEvent,
    });
    directorRef.current = dir;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setExporting(false);
      setExportPhase("");
      return;
    }

    // Draw initial frame before starting recorder so first video frame is crisp
    dir.render(ctx, (s) => assetCache.get(s));

    const audioStream = sfx.getRecordingStream();
    const handle = startCanvasVideoRecording(canvas, {
      fps: FIXED_FPS,
      audioStream,
      preferMp4: true,
    });
    setExportPhase(`Recording ${handle.label}...`);

    const stepMs = 1000 / FIXED_FPS;
    await new Promise<void>((resolve) => {
      let last = performance.now();
      let acc = 0;
      let tailFrames = 0;
      const tick = (now: number) => {
        acc += Math.min(100, now - last);
        last = now;
        while (acc >= stepMs) {
          if (!dir.finished) {
            dir.step();
          } else {
            tailFrames++;
          }
          acc -= stepMs;
        }
        dir.render(ctx, (s) => assetCache.get(s));
        setProgress(dir.getProgress());
        // Keep ~300ms tail after final tick so the last spoken syllable / SFX finishes cleanly
        if (dir.finished && tailFrames >= 9) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    sfx.stopVoice();
    const blob = await handle.stop();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = parsed.script.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    a.href = url;
    a.download = `pokking-${slug || "skit"}-${parsed.script.aspect.replace(":", "x")}.${handle.extension}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    setExporting(false);
    setExportPhase("");
    setPlaying(true);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
      {/* Left: POKSCRIPT v1 Editor + BYOK Voice TTS + Reference Cheatsheet */}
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
          rows={15}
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
          <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-inset)] p-2.5 font-mono text-[11px] text-[var(--muted)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" />
                Valid POKSCRIPT ({parsed.script.cast.length} actors, {parsed.script.beats.length} beats, ~{parsed.script.totalDurationSec.toFixed(1)}s)
              </span>
            </div>
            <div className="leading-relaxed">
              <span className="font-semibold text-[var(--text)]">Roster IDs:</span>{" "}
              {Object.keys(roster).join(", ")}
            </div>
            <div className="leading-relaxed">
              <span className="font-semibold text-[var(--text)]">Emotions (react):</span>{" "}
              {POKSCRIPT_EMOTIONS.join(", ")}
            </div>
            <div className="leading-relaxed">
              <span className="font-semibold text-[var(--text)]">Emotes (emote):</span>{" "}
              {POKSCRIPT_EMOTES.join(", ")}
            </div>
            <div className="leading-relaxed">
              <span className="font-semibold text-[var(--text)]">Actions:</span>{" "}
              {POKSCRIPT_ACTIONS.join(", ")}
            </div>
          </div>
        )}

        {/* Optional BYOK Text-to-Speech Voice Synthesis Panel */}
        <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-strong)]">
              {hasTtsKey ? (
                <Mic className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <MicOff className="h-3.5 w-3.5 text-[var(--muted)]" />
              )}
              Voice Narration (Optional BYOK TTS)
            </div>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                hasTtsKey
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                  : "bg-[var(--surface-inset)] text-[var(--muted)]"
              }`}
            >
              {ttsBusy
                ? ttsProgress || "Synthesizing..."
                : hasTtsKey
                  ? cachedVoiceCount > 0
                    ? `Active (${cachedVoiceCount} lines ready)`
                    : "Key set · click Voice Replay or Export"
                  : "Silent (no API key)"}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
            <select
              value={ttsConfig.provider}
              onChange={(e) => {
                voiceBuffersRef.current.clear();
                setCachedVoiceCount(0);
                setTtsError(null);
                setCustomVoiceMode({});
                setTtsConfig((prev) => ({
                  ...prev,
                  provider: e.target.value as TtsProvider,
                  // Reset actor voices when switching providers so valid provider voices are auto-assigned
                  actorVoices: {},
                }));
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
            >
              {TTS_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <div className="relative flex items-center">
              <KeyRound className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--muted)]" />
              <input
                type={showApiKey ? "text" : "password"}
                value={ttsConfig.apiKey}
                onChange={(e) => {
                  setTtsError(null);
                  setTtsConfig((prev) => ({ ...prev, apiKey: e.target.value }));
                }}
                placeholder={`${activeProviderMeta.keyPlaceholder} (empty = silent)`}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] py-1.5 pl-8 pr-14 font-mono text-[11px] text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
              />
              <div className="absolute right-1.5 flex items-center gap-0.5">
                {ttsConfig.apiKey && (
                  <button
                    type="button"
                    onClick={() =>
                      setTtsConfig((prev) => ({ ...prev, apiKey: "" }))
                    }
                    title="Clear API key (mute speech)"
                    className="rounded p-1 text-[var(--muted)] hover:text-[var(--text-strong)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  title={showApiKey ? "Hide API key" : "Show API key"}
                  className="rounded p-1 text-[var(--muted)] hover:text-[var(--text-strong)]"
                >
                  {showApiKey ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Per-Actor Voice Selectors (1 picker per cast member — e.g. Actor 1 & Actor 2!) */}
          <div className="grid gap-2 sm:grid-cols-2">
            {parsed.script.cast.map((actor, idx) => {
              const currentVoice = resolveActorVoice(
                ttsConfig.provider,
                actor.alias,
                castAliases,
                ttsConfig.actorVoices,
              );
              const isPreset = activeProviderMeta.voices.some(
                (v) => v.id === currentVoice,
              );
              const isCustom = Boolean(customVoiceMode[actor.alias]) || !isPreset;
              const charName = roster[actor.specId]?.name ?? actor.specId;
              return (
                <div
                  key={actor.alias}
                  className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2"
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-[var(--muted)]">
                    <span className="font-semibold text-[var(--text-strong)]">
                      Actor {idx + 1}: {actor.alias}
                    </span>
                    <span className="truncate">{charName}</span>
                  </div>
                  <select
                    value={isCustom ? "__custom__" : currentVoice}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "__custom__") {
                        setCustomVoiceMode((prev) => ({
                          ...prev,
                          [actor.alias]: true,
                        }));
                      } else {
                        setCustomVoiceMode((prev) => ({
                          ...prev,
                          [actor.alias]: false,
                        }));
                        setActorVoice(actor.alias, val);
                      }
                    }}
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 text-[11px] text-[var(--text)] outline-none"
                  >
                    {activeProviderMeta.voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                    <option value="__custom__">Custom voice ID...</option>
                  </select>
                  {isCustom && (
                    <input
                      type="text"
                      value={ttsConfig.actorVoices[actor.alias] ?? ""}
                      onChange={(e) => setActorVoice(actor.alias, e.target.value)}
                      placeholder="Paste custom voice ID..."
                      spellCheck={false}
                      className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 font-mono text-[10px] text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex-1 text-[11px] text-[var(--muted)]">
              {activeProviderMeta.hint}. Key stays only in your browser localStorage; leave empty for silent bubbles.
            </p>
            <button
              type="button"
              disabled={!hasTtsKey || ttsBusy || exporting || !parsed.ok}
              onClick={handleGenerateAndReplay}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-semibold text-[var(--text)] transition hover:border-[var(--border-strong)] disabled:opacity-45"
            >
              <Mic className="h-3 w-3" />
              {ttsBusy ? "Synthesizing..." : "Synthesize & Replay"}
            </button>
          </div>

          {ttsError && (
            <div className="rounded-lg border border-red-700/40 bg-red-500/10 px-2.5 py-1.5 font-mono text-[11px] text-red-700 dark:text-red-300">
              {ttsError}
            </div>
          )}
        </div>
      </div>

      {/* Right: Live Cartoon Stage + MP4/WebM Audio-Synced Exporter */}
      <div className="flex flex-col space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting || ttsBusy}
              onClick={() => {
                if (playing) sfx.stopVoice();
                setPlaying((p) => !p);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-3.5 py-1.5 font-semibold text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              disabled={exporting || ttsBusy}
              onClick={() => {
                if (hasTtsKey && cachedVoiceCount === 0) {
                  void handleGenerateAndReplay();
                } else {
                  sfx.stopVoice();
                  directorRef.current?.reset();
                  setPlaying(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[var(--text)] hover:border-[var(--border-strong)] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Replay
            </button>
          </div>

          <button
            type="button"
            disabled={exporting || ttsBusy || !parsed.ok}
            onClick={handleExportVideo}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <Film className="h-3.5 w-3.5" />
            {exporting
              ? `${exportPhase || `Recording ${videoFormat.label}`} (${Math.round(progress * 100)}%)...`
              : `Export ${parsed.script.aspect} ${videoFormat.label}${hasTtsKey ? " + Voice" : ""}`}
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
