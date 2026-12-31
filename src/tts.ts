/**
 * Client-side Bring-Your-Own-Key (BYOK) Text-to-Speech helper for Story Studio.
 *
 * Supported browser-direct CORS providers:
 * - ElevenLabs (`eleven_flash_v2_5` — fast, low-cost, 32 languages, free tier)
 * - OpenAI (`tts-1` — simple, low-cost, crisp voices)
 * - Gemini (`gemini-2.5-flash-preview-tts` — Google AI Studio free tier, 24kHz PCM->WAV)
 *
 * Supports independent per-actor voice selection (e.g. distinct voices for Actor 1 & Actor 2).
 * When `apiKey` is empty, zero requests are made and speech remains completely silent.
 */

import type { CartoonSfx, StoryScript } from "@goker/game";

export type TtsProvider = "elevenlabs" | "openai" | "gemini";

export interface VoicePreset {
  id: string;
  label: string;
}

export interface TtsConfig {
  provider: TtsProvider;
  apiKey: string;
  /** Per-actor voice selection keyed by cast alias (e.g. { hero: "...", boss: "..." }). */
  actorVoices: Record<string, string>;
}

export const TTS_PROVIDERS: ReadonlyArray<{
  id: TtsProvider;
  label: string;
  hint: string;
  keyPlaceholder: string;
  voices: ReadonlyArray<VoicePreset>;
}> = [
  {
    id: "elevenlabs",
    label: "ElevenLabs (Flash v2.5)",
    hint: "Fast & low-cost (0.5 credit/char, free tier, TR/EN)",
    keyPlaceholder: "sk_... (ElevenLabs API key)",
    voices: [
      { id: "CwhRBWXzGAHq8TQ4Fs17", label: "Roger — Confident Hero" },
      { id: "JBFqnCBsd6RMkjVDRZzb", label: "George — Deep Boss" },
      { id: "IKne3meq5aSn9XLyUdCD", label: "Charlie — Energetic" },
      { id: "EXAVITQu4vr4xnSDxMaL", label: "Sarah — Clear" },
      { id: "N2lVS1w4EtoT3dr4eOWO", label: "Callum — Raspy Rival" },
      { id: "FGY2WhTYpPnrIDTdsKH5", label: "Laura — Warm" },
    ],
  },
  {
    id: "openai",
    label: "OpenAI TTS (tts-1)",
    hint: "Simple & cheap (~$0.015 / 1K chars)",
    keyPlaceholder: "sk-... (OpenAI API key)",
    voices: [
      { id: "onyx", label: "Onyx — Deep Hero" },
      { id: "echo", label: "Echo — Crisp Boss" },
      { id: "fable", label: "Fable — Expressive" },
      { id: "nova", label: "Nova — Bright" },
      { id: "alloy", label: "Alloy — Balanced" },
      { id: "shimmer", label: "Shimmer — Soft" },
    ],
  },
  {
    id: "gemini",
    label: "Gemini TTS (2.5 Flash)",
    hint: "Google AI Studio (free tier available)",
    keyPlaceholder: "AIza... (Gemini API key)",
    voices: [
      { id: "Puck", label: "Puck — Playful Hero" },
      { id: "Charon", label: "Charon — Deep Boss" },
      { id: "Fenrir", label: "Fenrir — Bold" },
      { id: "Kore", label: "Kore — Crisp" },
      { id: "Aoede", label: "Aoede — Smooth" },
      { id: "Orus", label: "Orus — Firm" },
    ],
  },
];

export function getProviderMeta(provider: TtsProvider) {
  return TTS_PROVIDERS.find((p) => p.id === provider) ?? TTS_PROVIDERS[0];
}

const STORAGE_KEY = "pokking.story-tts.v2";

export function loadTtsConfig(): TtsConfig {
  if (typeof window === "undefined") {
    return { provider: "elevenlabs", apiKey: "", actorVoices: {} };
  }
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem("pokking.story-tts.v1");
    if (!raw) return { provider: "elevenlabs", apiKey: "", actorVoices: {} };
    const parsed = JSON.parse(raw) as Partial<TtsConfig>;
    const provider: TtsProvider =
      parsed.provider === "openai" || parsed.provider === "gemini"
        ? parsed.provider
        : "elevenlabs";
    const actorVoices: Record<string, string> = {};
    if (parsed.actorVoices && typeof parsed.actorVoices === "object") {
      for (const [k, v] of Object.entries(parsed.actorVoices)) {
        if (typeof v === "string" && v.trim()) actorVoices[k] = v.trim();
      }
    }
    return {
      provider,
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      actorVoices,
    };
  } catch {
    return { provider: "elevenlabs", apiKey: "", actorVoices: {} };
  }
}

export function saveTtsConfig(config: TtsConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function ttsLineKey(actorId: string, text: string): string {
  return `${actorId}::${text}`;
}

/**
 * Resolves the voice ID for a given cast actor:
 * 1. Uses the user's explicit per-actor selection in `actorVoices[actorAlias]` if valid/set.
 * 2. Otherwise deterministically assigns a distinct built-in voice by cast index so Actor 1 != Actor 2.
 */
export function resolveActorVoice(
  provider: TtsProvider,
  actorAlias: string,
  castAliases: string[],
  actorVoices: Record<string, string> = {},
): string {
  const chosen = actorVoices[actorAlias]?.trim();
  if (chosen) return chosen;
  const pool = getProviderMeta(provider).voices;
  const idx = Math.max(0, castAliases.indexOf(actorAlias));
  return pool[idx % pool.length].id;
}

/** Wraps raw 16-bit signed mono PCM bytes into a standard RIFF/WAV ArrayBuffer. */
export function pcm16ToWav(pcmBytes: Uint8Array, sampleRate = 24000): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.byteLength;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  new Uint8Array(buf, 44).set(pcmBytes);
  return buf;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// In-memory byte cache prevents duplicate API billing on replays or MP4 exports!
const rawAudioCache = new Map<string, ArrayBuffer>();

async function fetchTtsBytes(
  provider: TtsProvider,
  apiKey: string,
  voice: string,
  text: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const cacheKey = `${provider}::${voice}::${text}`;
  const hit = rawAudioCache.get(cacheKey);
  if (hit) return hit;

  let bytes: ArrayBuffer;

  if (provider === "elevenlabs") {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_flash_v2_5",
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.75,
          },
        }),
        signal,
      },
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`ElevenLabs ${res.status}: ${errText.slice(0, 140) || res.statusText}`);
    }
    bytes = await res.arrayBuffer();
  } else if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "tts-1",
        voice,
        input: text,
        response_format: "mp3",
      }),
      signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`OpenAI TTS ${res.status}: ${errText.slice(0, 140) || res.statusText}`);
    }
    bytes = await res.arrayBuffer();
  } else {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voice },
              },
            },
          },
        }),
        signal,
      },
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini TTS ${res.status}: ${errText.slice(0, 140) || res.statusText}`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { data?: string; mimeType?: string };
          }>;
        };
      }>;
    };
    const inline = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
    if (!inline?.data) {
      throw new Error("Gemini TTS returned no audio data");
    }
    const raw = base64ToBytes(inline.data);
    const mime = inline.mimeType ?? "";
    if (mime.includes("pcm") || mime.includes("L16") || !mime.includes("wav")) {
      const rateMatch = mime.match(/rate=(\d+)/i);
      const rate = rateMatch ? Number(rateMatch[1]) : 24000;
      bytes = pcm16ToWav(raw, rate);
    } else {
      bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
    }
  }

  rawAudioCache.set(cacheKey, bytes);
  return bytes;
}

/**
 * Pre-synthesizes and decodes all `say` lines in a POKSCRIPT that do not already
 * have a static `audio:` URL. Returns an empty map immediately if `apiKey` is blank.
 */
export async function synthesizeScriptVoices(
  script: StoryScript,
  config: TtsConfig,
  sfx: CartoonSfx,
  opts?: {
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<Map<string, AudioBuffer>> {
  const result = new Map<string, AudioBuffer>();
  const apiKey = config.apiKey.trim();
  if (!apiKey) return result;

  const castAliases = script.cast.map((c) => c.alias);
  const uniqueLines: Array<{ actor: string; text: string; key: string }> = [];
  const seen = new Set<string>();

  for (const beat of script.beats) {
    if (beat.action !== "say" || !beat.text || beat.audioUrl) continue;
    const key = ttsLineKey(beat.actor, beat.text);
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueLines.push({ actor: beat.actor, text: beat.text, key });
  }

  if (uniqueLines.length === 0) return result;

  let done = 0;
  opts?.onProgress?.(0, uniqueLines.length);

  for (const item of uniqueLines) {
    if (opts?.signal?.aborted) break;
    const voice = resolveActorVoice(
      config.provider,
      item.actor,
      castAliases,
      config.actorVoices,
    );
    const rawBytes = await fetchTtsBytes(
      config.provider,
      apiKey,
      voice,
      item.text,
      opts?.signal,
    );
    const decoded = await sfx.decodeAudioBuffer(rawBytes);
    if (decoded) {
      result.set(item.key, decoded);
    }
    done++;
    opts?.onProgress?.(done, uniqueLines.length);
  }

  return result;
}
