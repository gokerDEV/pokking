import {
  AI_CHARACTER_PROMPT_IMAGE,
  AI_CHARACTER_PROMPT_JSON,
  type CartoonSfx,
  FIXED_FPS,
  PART_FRAME_LABELS,
  type PartSlot,
  type PuppetSpec,
  type SpriteAssetCache,
  buildPartGuideSvg,
  createPuppetRuntime,
  detectStripFrameCount,
  exportCharacterPackZip,
  exportPartStripPng,
  importCharacterPackZip,
  removeSolidBackgroundToDataUrl,
  renderPuppet,
  validatePuppetSpec,
} from "@goker/game";
import {
  Archive,
  Check,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  FlipHorizontal,
  FolderUp,
  ImageDown,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

interface CharacterLabViewProps {
  roster: Record<string, PuppetSpec>;
  activeHeroId: string;
  activeEnemyId: string;
  onSavePuppet: (spec: PuppetSpec) => void;
  onSetHero: (id: string) => void;
  onSetEnemy: (id: string) => void;
  assetCache: SpriteAssetCache;
  sfx: CartoonSfx;
}

const SLOTS: Array<{ id: PartSlot; label: string; hint: string }> = [
  {
    id: "head",
    label: "Head",
    hint: "1 or 8 frames (0:idle, 1:blink, 2:talk1, 3:talk2, 4:grin, 5:shock, 6:angry, 7:dizzy)",
  },
  {
    id: "torso",
    label: "Torso",
    hint: "1 or 8 frames (root body + neck/shoulder/hip sockets)",
  },
  {
    id: "legs",
    label: "Legs",
    hint: "8 frames (0:idle, 1-6:walk, 7:jump)",
  },
  {
    id: "arm",
    label: "Attack Arm",
    hint: "8 frames (0:idle, 1:windup, 2:POKE!, 3:recoil, 4:throw release/point, 5:throw windup/wave, 6:hurt, 7:cheer)",
  },
  {
    id: "prop",
    label: "Prop (Optional)",
    hint: "1 frame scepter/item mounted to arm hand socket",
  },
];

const PREVIEW_W = 480;
const PREVIEW_H = 310;

export function CharacterLabView({
  roster,
  activeHeroId,
  activeEnemyId,
  onSavePuppet,
  onSetHero,
  onSetEnemy,
  assetCache,
  sfx,
}: CharacterLabViewProps) {
  const [draft, setDraft] = useState<PuppetSpec>(() =>
    structuredClone(roster[activeHeroId] ?? roster.king_classic),
  );
  const [selectedSlot, setSelectedSlot] = useState<PartSlot>("head");
  const [showSockets, setShowSockets] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [speechText, setSpeechText] = useState("Poke first, ask questions later!");
  const [aiJsonInput, setAiJsonInput] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);
  const [packDragActive, setPackDragActive] = useState(false);
  const [exportingPack, setExportingPack] = useState(false);
  const actorRef = useRef(
    createPuppetRuntime({
      id: "preview",
      specId: draft.id,
      role: "hero",
      x: 240,
      y: 274,
      facing: 1,
      scale: 1.4,
      propVisible: false,
    }),
  );

  // Preload draft images whenever edited
  useEffect(() => {
    const urls = [
      draft.parts.head.src,
      draft.parts.torso.src,
      draft.parts.legs.src,
      draft.parts.arm.src,
      ...(draft.parts.prop ? [draft.parts.prop.src] : []),
      ...(draft.crownSrc ? [draft.crownSrc] : []),
    ];
    void assetCache.preloadAll(urls);
  }, [draft, assetCache]);

  // Live 30fps Retina HiDPI preview stage
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(PREVIEW_W * dpr);
      canvas.height = Math.round(PREVIEW_H * dpr);
    }

    let raf = 0;
    let last = 0;
    let acc = 0;
    const stepMs = 1000 / FIXED_FPS;

    const tick = (now: number) => {
      if (!last) last = now;
      acc += Math.min(100, now - last);
      last = now;

      const actor = actorRef.current;
      while (acc >= stepMs) {
        actor.idleTicks++;
        if (actor.activity === "walk") actor.walkPhase += 0.42;
        if (actor.pokeTicks > 0) {
          actor.pokeTicks--;
          if (actor.pokeTicks === 0) actor.activity = "idle";
        }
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
        if (!actor.grounded || actor.vy < 0) {
          actor.y += actor.vy;
          actor.vy += 1.05;
          if (actor.y >= 255) {
            actor.y = 255;
            actor.vy = 0;
            actor.grounded = true;
            if (actor.activity === "jump") actor.activity = "idle";
          }
        }
        acc -= stepMs;
      }

      const c = canvasRef.current;
      const ctx = c?.getContext("2d");
      if (c && ctx) {
        const dpr = c.width / PREVIEW_W;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
        ctx.fillStyle = "rgba(161, 161, 170, 0.25)";
        ctx.fillRect(36, 255, 408, 2);
        renderPuppet(ctx, actor, draft, (s) => assetCache.get(s), {
          showSockets,
        });
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [draft, assetCache, showSockets]);

  const copyPrompt = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleLoadPreset = (id: string) => {
    const found = roster[id];
    if (!found) return;
    setDraft(structuredClone(found));
    setStatusMsg({ ok: true, text: `Loaded "${found.name}" into editor.` });
  };

  const handleSwapPartFromPreset = (slot: PartSlot, sourceId: string) => {
    const source = roster[sourceId];
    if (!source) return;
    const part = source.parts[slot];
    if (!part) return;
    setDraft((prev) => ({
      ...prev,
      parts: { ...prev.parts, [slot]: structuredClone(part) },
    }));
  };

  const applyUploadedFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) {
        setStatusMsg({ ok: false, text: "Please drop a PNG, SVG, WebP, or JPG image." });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        const img = new Image();
        img.onload = () => {
          setDraft((prev) => {
            const current = prev.parts[selectedSlot] ?? {
              src: dataUrl,
              frames: 1,
              frameWidth: 80,
              frameHeight: 76,
              pivot: { x: 40, y: 38 },
            };
            const detected = detectStripFrameCount(
              img.naturalWidth,
              img.naturalHeight,
              current.frameWidth,
              current.frameHeight,
            );
            setStatusMsg({
              ok: true,
              text: `Loaded ${selectedSlot} (${img.naturalWidth}x${img.naturalHeight}, detected ${detected} frame${detected > 1 ? "s" : ""}).`,
            });
            return {
              ...prev,
              parts: {
                ...prev.parts,
                [selectedSlot]: {
                  ...current,
                  src: dataUrl,
                  frames: detected,
                },
              },
            };
          });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [selectedSlot],
  );

  const handleUploadPart = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) applyUploadedFile(file);
    e.target.value = "";
  };

  const handleDropOnStrip = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) applyUploadedFile(file);
  };

  const handleRemoveBackground = async () => {
    const part = draft.parts[selectedSlot];
    if (!part) return;
    try {
      const res = await removeSolidBackgroundToDataUrl(part.src, 38);
      setDraft((prev) => ({
        ...prev,
        parts: {
          ...prev.parts,
          [selectedSlot]: { ...part, src: res.dataUrl },
        },
      }));
      setStatusMsg({
        ok: true,
        text: `Removed solid outer background on "${selectedSlot}".`,
      });
    } catch {
      setStatusMsg({
        ok: false,
        text: "Could not key background on this image.",
      });
    }
  };

  const handleDownloadCurrentSheet = async (includeGuide: boolean) => {
    const part = draft.parts[selectedSlot];
    if (!part) return;
    try {
      const blob = await exportPartStripPng({
        src: part.src,
        frames: part.frames,
        frameWidth: part.frameWidth,
        frameHeight: part.frameHeight,
        labels: PART_FRAME_LABELS[selectedSlot],
        includeGuide,
        scale: 2,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${draft.id}-${selectedSlot}${includeGuide ? "-with-guide" : "-sheet"}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch {
      setStatusMsg({ ok: false, text: "Failed to export PNG sheet." });
    }
  };

  const handleDownloadBlankGuide = () => {
    const svg = buildPartGuideSvg(selectedSlot);
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pokking-blank-guide-${selectedSlot}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleImportAiJson = () => {
    const res = validatePuppetSpec(aiJsonInput);
    if (!res.ok || !res.value) {
      setStatusMsg({ ok: false, text: res.errors.join(" | ") });
      return;
    }
    setDraft(res.value);
    onSavePuppet(res.value);
    setStatusMsg({
      ok: true,
      text: `Imported "${res.value.name}"! Ready to play or star in a video.`,
    });
  };

  const handleSave = (assign?: "hero" | "enemy") => {
    const cleanId =
      draft.id.trim().replace(/[^a-zA-Z0-9_-]/g, "_") || "custom_hero";
    const toSave: PuppetSpec = { ...draft, id: cleanId };
    onSavePuppet(toSave);
    if (assign === "hero") onSetHero(cleanId);
    if (assign === "enemy") onSetEnemy(cleanId);
    setStatusMsg({
      ok: true,
      text:
        assign === "hero"
          ? `Saved "${toSave.name}" & set as active Hero!`
          : assign === "enemy"
            ? `Saved "${toSave.name}" & set as active Enemy!`
            : `Saved "${toSave.name}" to your local roster.`,
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draft.id}.pok.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleDownloadPackZip = async (specToPack: PuppetSpec) => {
    setExportingPack(true);
    try {
      const blob = await exportCharacterPackZip(specToPack);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${specToPack.id}.pok.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatusMsg({
        ok: true,
        text: `Downloaded "${specToPack.id}.pok.zip" (character.json + sheets + labeled guides + AI instructions).`,
      });
    } catch {
      setStatusMsg({ ok: false, text: "Could not package character ZIP." });
    } finally {
      setExportingPack(false);
    }
  };

  const applyUploadedPackFile = async (file: File) => {
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".zip") || file.type === "application/zip") {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const res = await importCharacterPackZip(bytes);
        if (!res.ok || !res.value) {
          setStatusMsg({ ok: false, text: res.errors.join(" | ") });
          return;
        }
        setDraft(res.value);
        onSavePuppet(res.value);
        setStatusMsg({
          ok: true,
          text: `Imported pack "${res.value.name}" (.pok.zip)! Fine-tune parts above or play right away.`,
        });
      } else {
        const text = await file.text();
        const res = validatePuppetSpec(text);
        if (!res.ok || !res.value) {
          setStatusMsg({ ok: false, text: res.errors.join(" | ") });
          return;
        }
        setDraft(res.value);
        onSavePuppet(res.value);
        setStatusMsg({
          ok: true,
          text: `Imported "${res.value.name}" (.pok.json)! Fine-tune parts above or play right away.`,
        });
      }
    } catch {
      setStatusMsg({ ok: false, text: "Failed to read character pack file." });
    }
  };

  const currentPart = draft.parts[selectedSlot];
  const slotLabels = PART_FRAME_LABELS[selectedSlot];
  const cellCount = currentPart ? Math.max(1, currentPart.frames) : 1;
  const rosterList = Object.values(roster);

  return (
    <div className="grid gap-6 lg:grid-cols-[460px_1fr]">
      {/* Left: Live Puppet Preview & Action Tester */}
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5 text-xs">
            <span className="font-mono text-[var(--muted)]">
              {draft.name} ({draft.id})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  actorRef.current.facing = actorRef.current.facing === 1 ? -1 : 1;
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] text-[var(--text)] hover:border-[var(--border-strong)]"
              >
                <FlipHorizontal className="h-3 w-3" /> Flip
              </button>
              <button
                type="button"
                onClick={() => setShowSockets((v) => !v)}
                className={`rounded-full px-2.5 py-1 text-[11px] transition ${
                  showSockets
                    ? "bg-[var(--accent)] text-[var(--accent-fg)] font-semibold"
                    : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
                }`}
              >
                Sockets
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            style={{ width: "100%", height: "auto", aspectRatio: `${PREVIEW_W}/${PREVIEW_H}` }}
            className="studio-dot-grid block bg-[#efe7d7]"
          />

          {/* Live Test Triggers */}
          <div className="space-y-3 border-t border-[var(--border)] p-3.5">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                {
                  label: "Idle",
                  run: () => {
                    actorRef.current.activity = "idle";
                    actorRef.current.emote = "none";
                    actorRef.current.pokeTicks = 0;
                    actorRef.current.emotionTicks = 0;
                  },
                },
                {
                  label: "Walk",
                  run: () => {
                    actorRef.current.activity = "walk";
                  },
                },
                {
                  label: "Jump",
                  run: () => {
                    actorRef.current.vy = -14;
                    actorRef.current.grounded = false;
                    actorRef.current.activity = "jump";
                    sfx.play("jump");
                  },
                },
                {
                  label: "Crouch",
                  run: () => {
                    actorRef.current.grounded = true;
                    actorRef.current.activity = "crouch";
                  },
                },
                {
                  label: "POKE!",
                  accent: true,
                  run: () => {
                    actorRef.current.attackKind = "poke";
                    actorRef.current.pokeTicks = 12;
                    actorRef.current.activity = "poke";
                    sfx.play("poke");
                  },
                },
                {
                  label: "Throw",
                  accent: true,
                  run: () => {
                    actorRef.current.attackKind = "throw";
                    actorRef.current.pokeTicks = 12;
                    actorRef.current.pokeDuration = 12;
                    actorRef.current.activity = "idle";
                  },
                },
                {
                  label: "Blink",
                  run: () => {
                    actorRef.current.emotion = "blink";
                    actorRef.current.emotionTicks = 20;
                  },
                },
                {
                  label: "Grin",
                  run: () => {
                    actorRef.current.emotion = "grin";
                    actorRef.current.emotionTicks = 45;
                  },
                },
                {
                  label: "Dizzy",
                  run: () => {
                    actorRef.current.emotion = "dizzy";
                    actorRef.current.emotionTicks = 45;
                  },
                },
                {
                  label: "Surprised",
                  run: () => {
                    actorRef.current.emotion = "surprised";
                    actorRef.current.emotionTicks = 45;
                  },
                },
                {
                  label: "Angry",
                  run: () => {
                    actorRef.current.emotion = "angry";
                    actorRef.current.emotionTicks = 45;
                  },
                },
                {
                  label: "Cheer",
                  run: () => {
                    actorRef.current.emote = "cheer";
                    actorRef.current.emoteTicks = 45;
                  },
                },
                {
                  label: "Toggle Prop",
                  run: () => {
                    actorRef.current.propVisible = !actorRef.current.propVisible;
                  },
                },
                {
                  label: "Toggle Crown",
                  run: () => {
                    actorRef.current.crownVisible = !actorRef.current.crownVisible;
                  },
                },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={btn.run}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    btn.accent
                      ? "bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
                      : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* Speech & Mouth Flap Tester */}
            <div className="flex gap-2">
              <input
                type="text"
                value={speechText}
                onChange={(e) => setSpeechText(e.target.value)}
                placeholder="Type dialogue line..."
                className="flex-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
              />
              <button
                type="button"
                onClick={() => {
                  actorRef.current.speech = {
                    text: speechText || "Hello!",
                    remainingTicks: 70,
                    totalTicks: 70,
                  };
                  sfx.play("talk");
                }}
                className="rounded-full bg-[var(--btn-primary-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)]"
              >
                Say
              </button>
            </div>
          </div>
        </div>

        {/* Save / Assign Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSave("hero")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-4 py-2 text-xs font-semibold text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)]"
          >
            <Save className="h-3.5 w-3.5" /> Save & Use as Hero
          </button>
          <button
            type="button"
            onClick={() => handleSave("enemy")}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            Save & Use as Enemy
          </button>
          <button
            type="button"
            disabled={exportingPack}
            onClick={() => void handleDownloadPackZip(draft)}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition disabled:opacity-50"
            style={{
              borderColor: "var(--accent-border)",
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent-text)",
            }}
            title="Download complete .pok.zip pack (character.json + transparent sheets + labeled guides + AI instructions)"
          >
            <Archive className="h-3.5 w-3.5" />
            {exportingPack ? "Packing..." : "Download Pack (.pok.zip)"}
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs text-[var(--text)] hover:border-[var(--border-strong)]"
          >
            <Download className="h-3.5 w-3.5" /> .pok.json
          </button>
        </div>

        {statusMsg && (
          <p
            className={`rounded-xl border px-3 py-2 text-xs ${
              statusMsg.ok
                ? "border-emerald-700/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-red-700/40 bg-red-500/10 text-red-700 dark:text-red-300"
            }`}
          >
            {statusMsg.text}
          </p>
        )}
      </div>

      {/* Right: Modular Parts Stripboard + Viral AI Importer */}
      <div className="space-y-5">
        {/* 1. Load Existing Character + Identity */}
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-strong)]">
              1. Character Base & Roster
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {rosterList.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleLoadPreset(p.id)}
                  className={`rounded-full px-3 py-1 text-xs transition ${
                    draft.id === p.id
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold"
                      : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {p.name}
                  {p.id === activeHeroId ? " (H)" : ""}
                  {p.id === activeEnemyId ? " (E)" : ""}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-[var(--muted)]">
              Name
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
              />
            </label>
            <label className="block text-xs text-[var(--muted)]">
              ID (used in POKSCRIPT)
              <input
                type="text"
                value={draft.id}
                onChange={(e) => setDraft((d) => ({ ...d, id: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 font-mono text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
              />
            </label>
          </div>
        </div>

        {/* 2. Live Visual Stripboard + Direct Drag & Drop */}
        <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-strong)]">
              2. Modular Part Stripboard (1 or 8 Frames)
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {SLOTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSlot(s.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    selectedSlot === s.id
                      ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <p className="font-mono text-[11px] text-[var(--muted)]">
            {SLOTS.find((s) => s.id === selectedSlot)?.hint}
          </p>

          {/* Visual Strip Preview + Direct Drag/Drop Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDropOnStrip}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`group relative cursor-pointer overflow-hidden rounded-xl border-2 border-dashed transition ${
              dragActive
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--border-strong)] bg-[#f4ecdd] hover:border-[var(--accent)]"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/svg+xml,image/webp,image/jpeg"
              onChange={handleUploadPart}
              className="hidden"
            />

            {currentPart ? (
              <div className="space-y-0">
                <div className="relative overflow-x-auto p-3">
                  <div
                    className="relative mx-auto"
                    style={{
                      maxWidth: cellCount === 1 ? 160 : "100%",
                    }}
                  >
                    <img
                      src={currentPart.src}
                      alt={`${draft.name} ${selectedSlot} strip`}
                      className="block h-auto w-full select-none"
                    />
                    {/* Labeled Cell Grid Overlay */}
                    <div
                      className="pointer-events-none absolute inset-0 grid"
                      style={{
                        gridTemplateColumns: `repeat(${cellCount}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: cellCount }).map((_, idx) => (
                        <div
                          key={idx}
                          className="border-r border-dashed border-stone-500/45 last:border-r-0"
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Cell Labels Bar */}
                <div
                  className="grid bg-[#1c1917] px-3 py-1.5 font-mono text-[10px] text-[#f5eedf]"
                  style={{
                    gridTemplateColumns: `repeat(${cellCount}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: cellCount }).map((_, idx) => (
                    <span key={idx} className="truncate text-center">
                      {slotLabels[idx] ?? `${idx}`}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-[var(--muted)]">
                Drop a PNG or SVG strip here (or click to browse)
              </div>
            )}

            <div className="pointer-events-none absolute right-2 top-2 rounded-full bg-[#1c1917]/85 px-2.5 py-1 font-mono text-[10px] text-[#fff8eb] opacity-90 transition group-hover:opacity-100">
              {dragActive ? "Drop image to replace" : "Drop PNG/SVG or click"}
            </div>
          </div>

          {/* Strip Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-3.5 py-1.5 font-semibold text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)]"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Strip
            </button>

            <button
              type="button"
              onClick={handleRemoveBackground}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[var(--text)] hover:border-[var(--border-strong)]"
              title="Flood-fill remove solid white/colored outer background from AI PNGs"
            >
              <Eraser className="h-3.5 w-3.5" /> Remove Solid BG
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadCurrentSheet(false)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[var(--text)] hover:border-[var(--border-strong)]"
              title="Download this part's current transparent PNG sheet"
            >
              <Download className="h-3.5 w-3.5" /> Current Sheet (PNG)
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadCurrentSheet(true)}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium transition"
              style={{
                borderColor: "var(--accent-border)",
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent-text)",
              }}
              title="Download current 8-frame sheet WITH cell boxes & labels — ideal image reference for Nano Banana / Gemini / ChatGPT Image"
            >
              <ImageDown className="h-3.5 w-3.5" /> Sheet + Guide (PNG)
            </button>

            <button
              type="button"
              onClick={handleDownloadBlankGuide}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            >
              Blank Guide (SVG)
            </button>

            <select
              value=""
              onChange={(e) => {
                if (e.target.value) handleSwapPartFromPreset(selectedSlot, e.target.value);
              }}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[var(--text)] outline-none"
            >
              <option value="">Mix part from preset...</option>
              {rosterList.map((p) => (
                <option key={p.id} value={p.id}>
                  Use {p.name}'s {selectedSlot}
                </option>
              ))}
            </select>
          </div>

          {currentPart && (
            <div className="grid gap-3 pt-1 text-xs text-[var(--muted)] sm:grid-cols-4">
              <label>
                Frames ({currentPart.frames})
                <select
                  value={currentPart.frames}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      parts: {
                        ...d.parts,
                        [selectedSlot]: {
                          ...currentPart,
                          frames: Number(e.target.value),
                        },
                      },
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 text-[var(--text)]"
                >
                  <option value={1}>1 (Static)</option>
                  <option value={8}>8 (Strip)</option>
                </select>
              </label>
              <label>
                Offset X ({currentPart.offset?.x ?? 0})
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={currentPart.offset?.x ?? 0}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      parts: {
                        ...d.parts,
                        [selectedSlot]: {
                          ...currentPart,
                          offset: {
                            x: Number(e.target.value),
                            y: currentPart.offset?.y ?? 0,
                          },
                        },
                      },
                    }))
                  }
                  className="mt-2 w-full accent-[var(--accent)]"
                />
              </label>
              <label>
                Offset Y ({currentPart.offset?.y ?? 0})
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={currentPart.offset?.y ?? 0}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      parts: {
                        ...d.parts,
                        [selectedSlot]: {
                          ...currentPart,
                          offset: {
                            x: currentPart.offset?.x ?? 0,
                            y: Number(e.target.value),
                          },
                        },
                      },
                    }))
                  }
                  className="mt-2 w-full accent-[var(--accent)]"
                />
              </label>
              <label>
                Scale ({(currentPart.scale ?? 1).toFixed(2)}x)
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.05}
                  value={currentPart.scale ?? 1}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      parts: {
                        ...d.parts,
                        [selectedSlot]: {
                          ...currentPart,
                          scale: Number(e.target.value),
                        },
                      },
                    }))
                  }
                  className="mt-2 w-full accent-[var(--accent)]"
                />
              </label>
            </div>
          )}
        </div>

        {/* 3. Portable Pack (.pok.zip) & AI Character Workflow */}
        <div className="space-y-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-strong)]">
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              3. Portable Character Pack (.pok.zip) & AI Workflow
            </h3>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                disabled={exportingPack}
                onClick={() => void handleDownloadPackZip(roster.king_classic)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-1 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                <Archive className="h-3.5 w-3.5" />
                Default Pack + Guides (.pok.zip)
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

          <p className="text-xs leading-relaxed text-[var(--muted)]">
            Download the{" "}
            <span className="font-medium text-[var(--accent-text)]">
              Default Pack (.pok.zip)
            </span>{" "}
            (includes{" "}
            <code className="font-mono text-[var(--text)]">character.json</code>,
            all transparent{" "}
            <code className="font-mono text-[var(--text)]">sheets/*.png</code>,
            labeled{" "}
            <code className="font-mono text-[var(--text)]">
              guides/*-guide.png
            </code>
            , and{" "}
            <code className="font-mono text-[var(--text)]">
              AI-INSTRUCTIONS.md
            </code>
            ), drop it into{" "}
            <span className="font-medium text-[var(--text)]">
              Gemini / ChatGPT / Claude
            </span>{" "}
            with your sketch or prompt, then upload the returned{" "}
            <code className="font-mono text-[var(--text)]">.pok.zip</code> or{" "}
            <code className="font-mono text-[var(--text)]">.pok.json</code>{" "}
            below and fine-tune it in Section 2.
          </p>

          {/* Dropzone for .pok.zip or .pok.json */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setPackDragActive(true);
            }}
            onDragLeave={() => setPackDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setPackDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void applyUploadedPackFile(f);
            }}
            onClick={() => packInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                packInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 text-xs transition ${
              packDragActive
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-strong)]"
                : "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--accent)]"
            }`}
          >
            <input
              ref={packInputRef}
              type="file"
              accept=".zip,.json,application/zip,application/json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void applyUploadedPackFile(f);
                e.target.value = "";
              }}
              className="hidden"
            />
            <span className="inline-flex items-center gap-2">
              <FolderUp className="h-4 w-4 text-[var(--accent-text)]" />
              Drop a{" "}
              <code className="font-mono text-[var(--text-strong)]">
                .pok.zip
              </code>{" "}
              or{" "}
              <code className="font-mono text-[var(--text-strong)]">
                .pok.json
              </code>{" "}
              character pack here (or click to upload)
            </span>
            <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
              ZIP / JSON
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => copyPrompt("json", AI_CHARACTER_PROMPT_JSON)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--text)] hover:border-[var(--border-strong)]"
            >
              {copiedKey === "json" ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy AI JSON Prompt
            </button>
            <button
              type="button"
              onClick={() => copyPrompt("img", AI_CHARACTER_PROMPT_IMAGE)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-[var(--text)] hover:border-[var(--border-strong)]"
            >
              {copiedKey === "img" ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy Image-AI Prompt
            </button>
          </div>

          <textarea
            rows={3}
            value={aiJsonInput}
            onChange={(e) => setAiJsonInput(e.target.value)}
            placeholder="Or paste raw .pok.json text from an AI chat here..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 font-mono text-xs text-[var(--text)] outline-none focus:border-[var(--border-strong)]"
          />
          <button
            type="button"
            onClick={handleImportAiJson}
            disabled={!aiJsonInput.trim()}
            className="rounded-full bg-[var(--btn-primary-bg)] px-4 py-1.5 text-xs font-semibold text-[var(--btn-primary-fg)] transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-40"
          >
            Validate & Import Pasted JSON
          </button>
        </div>
      </div>
    </div>
  );
}
