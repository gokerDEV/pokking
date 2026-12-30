import {
  AI_CHARACTER_PROMPT_IMAGE,
  AI_CHARACTER_PROMPT_JSON,
  type CartoonSfx,
  FIXED_FPS,
  type PartSlot,
  type PuppetSpec,
  type SpriteAssetCache,
  buildPartGuideSvg,
  createPuppetRuntime,
  detectStripFrameCount,
  removeSolidBackgroundToDataUrl,
  renderPuppet,
  validatePuppetSpec,
} from "@goker/game";
import {
  Check,
  Copy,
  Download,
  Eraser,
  FlipHorizontal,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";
import { type ChangeEvent, useEffect, useRef, useState } from "react";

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
  { id: "head", label: "Head", hint: "1 or 8 frames (idle, blink, talk x2, grin, shock, angry, dizzy)" },
  { id: "torso", label: "Torso", hint: "1 or 8 frames (root body + neck/shoulder/hip sockets)" },
  { id: "legs", label: "Legs", hint: "8 frames (0:idle, 1-6:walk, 7:jump)" },
  { id: "arm", label: "Poke Arm", hint: "8 frames (0:idle, 1:windup, 2:POKE!, 3:recoil, 4:point, 5:wave, 6:hurt, 7:cheer)" },
  { id: "prop", label: "Prop (Optional)", hint: "1 frame scepter/item mounted to arm hand socket" },
];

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
  const [speechText, setSpeechText] = useState("Poke first, ask questions later!");
  const [aiJsonInput, setAiJsonInput] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const actorRef = useRef(
    createPuppetRuntime({
      id: "preview",
      specId: draft.id,
      role: "hero",
      x: 240,
      y: 255,
      facing: 1,
      scale: 1.5,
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
    ];
    void assetCache.preloadAll(urls);
  }, [draft, assetCache]);

  // Live 30fps preview stage
  useEffect(() => {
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

      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 480, 310);
        // Ground line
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

  const handleUploadPart = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const current = draft.parts[selectedSlot] ?? {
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
        setDraft((prev) => ({
          ...prev,
          parts: {
            ...prev.parts,
            [selectedSlot]: {
              ...current,
              src: dataUrl,
              frames: detected,
            },
          },
        }));
        setStatusMsg({
          ok: true,
          text: `Uploaded ${selectedSlot} (${img.naturalWidth}x${img.naturalHeight}, detected ${detected} frame${detected > 1 ? "s" : ""}).`,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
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

  const handleDownloadGuide = () => {
    const svg = buildPartGuideSvg(selectedSlot);
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pokking-guide-${selectedSlot}.svg`;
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

  const currentPart = draft.parts[selectedSlot];
  const rosterList = Object.values(roster);

  return (
    <div className="grid gap-6 lg:grid-cols-[480px_1fr]">
      {/* Left: Live Puppet Preview & Action Tester */}
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5 text-xs">
            <span className="font-mono text-zinc-400">
              {draft.name} ({draft.id})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  actorRef.current.facing = actorRef.current.facing === 1 ? -1 : 1;
                }}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
              >
                <FlipHorizontal className="h-3 w-3" /> Flip
              </button>
              <button
                type="button"
                onClick={() => setShowSockets((v) => !v)}
                className={`rounded-full px-2.5 py-1 text-[11px] ${
                  showSockets
                    ? "bg-amber-400 text-zinc-950 font-semibold"
                    : "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                Sockets
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={480}
            height={310}
            className="studio-dot-grid block w-full bg-[#e8e4da]"
          />

          {/* Live Test Triggers */}
          <div className="space-y-3 border-t border-zinc-800 p-3.5">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                {
                  label: "Idle",
                  run: () => {
                    actorRef.current.activity = "idle";
                    actorRef.current.emote = "none";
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
                  label: "POKE!",
                  accent: true,
                  run: () => {
                    actorRef.current.pokeTicks = 12;
                    actorRef.current.activity = "poke";
                    sfx.play("poke");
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
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={btn.run}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    btn.accent
                      ? "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                      : "border border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800"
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
                className="flex-1 rounded-full border border-zinc-700 bg-zinc-950 px-3.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-zinc-500"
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
                className="rounded-full bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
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
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            <Save className="h-3.5 w-3.5" /> Save & Use as Hero
          </button>
          <button
            type="button"
            onClick={() => handleSave("enemy")}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            Save & Use as Enemy
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-3.5 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" /> .pok.json
          </button>
        </div>

        {statusMsg && (
          <p
            className={`rounded-xl border px-3 py-2 text-xs ${
              statusMsg.ok
                ? "border-emerald-800/70 bg-emerald-950/50 text-emerald-300"
                : "border-red-800/70 bg-red-950/50 text-red-300"
            }`}
          >
            {statusMsg.text}
          </p>
        )}
      </div>

      {/* Right: Modular Parts + Viral AI Importer */}
      <div className="space-y-5">
        {/* Load Existing Character + Identity */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-zinc-100">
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
                      ? "bg-zinc-100 text-zinc-950 font-semibold"
                      : "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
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
            <label className="block text-xs text-zinc-400">
              Name
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100 outline-none"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              ID (used in POKSCRIPT)
              <input
                type="text"
                value={draft.id}
                onChange={(e) => setDraft((d) => ({ ...d, id: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 font-mono text-zinc-100 outline-none"
              />
            </label>
          </div>
        </div>

        {/* Modular 4+1 Part Slot Editor */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-zinc-100">
              2. Modular Part Strips (1 or 8 Frames)
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {SLOTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSlot(s.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    selectedSlot === s.id
                      ? "bg-amber-400 text-zinc-950"
                      : "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <p className="font-mono text-[11px] text-zinc-400">
            {SLOTS.find((s) => s.id === selectedSlot)?.hint}
          </p>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-zinc-100 px-3.5 py-1.5 font-semibold text-zinc-950 hover:bg-white">
              <Upload className="h-3.5 w-3.5" />
              Upload PNG / SVG
              <input
                type="file"
                accept="image/png,image/svg+xml,image/webp,image/jpeg"
                onChange={handleUploadPart}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleRemoveBackground}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:bg-zinc-800"
              title="Flood-fill remove solid white/colored outer background from AI PNGs"
            >
              <Eraser className="h-3.5 w-3.5" /> Remove Solid BG
            </button>

            <button
              type="button"
              onClick={handleDownloadGuide}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-3 py-1.5 text-zinc-300 hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> 8-Cell Guide SVG
            </button>

            <select
              value=""
              onChange={(e) => {
                if (e.target.value) handleSwapPartFromPreset(selectedSlot, e.target.value);
              }}
              className="rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-300 outline-none"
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
            <div className="grid gap-3 pt-1 sm:grid-cols-4 text-xs text-zinc-400">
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
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100"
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
                  className="mt-2 w-full accent-amber-400"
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
                  className="mt-2 w-full accent-amber-400"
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
                  className="mt-2 w-full accent-amber-400"
                />
              </label>
            </div>
          )}
        </div>

        {/* Viral AI Character Creation Panel */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-100">
              <Sparkles className="h-4 w-4 text-amber-400" />
              3. Make Your Character with Any AI Chat
            </h3>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => copyPrompt("json", AI_CHARACTER_PROMPT_JSON)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-3 py-1 text-zinc-200 hover:bg-zinc-800"
              >
                {copiedKey === "json" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy AI JSON Prompt
              </button>
              <button
                type="button"
                onClick={() => copyPrompt("img", AI_CHARACTER_PROMPT_IMAGE)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 px-3 py-1 text-zinc-200 hover:bg-zinc-800"
              >
                {copiedKey === "img" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copy Image-AI Strip Prompt
              </button>
            </div>
          </div>

          <p className="text-xs text-zinc-400">
            Copy the prompt into ChatGPT, Gemini, or Claude, describe your character, and paste the returned <code className="font-mono text-zinc-200">.pok.json</code> below.
          </p>

          <textarea
            rows={4}
            value={aiJsonInput}
            onChange={(e) => setAiJsonInput(e.target.value)}
            placeholder='Paste AI-generated .pok.json here...'
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs text-zinc-200 outline-none focus:border-zinc-500"
          />
          <button
            type="button"
            onClick={handleImportAiJson}
            disabled={!aiJsonInput.trim()}
            className="rounded-full bg-amber-400 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-40"
          >
            Validate & Import Character
          </button>
        </div>
      </div>
    </div>
  );
}
