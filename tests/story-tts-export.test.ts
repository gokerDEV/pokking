import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  CartoonSfx,
  POKSCRIPT_ACTIONS,
  POKSCRIPT_EMOTES,
  POKSCRIPT_EMOTIONS,
  SAMPLE_POKSCRIPTS,
  parsePokScript,
  pickSupportedVideoFormat,
} from "@goker/game";
import { pcm16ToWav, resolveActorVoice, synthesizeScriptVoices } from "../src/tts";

describe("Story Studio docs, TTS BYOK, and MP4 export", () => {
  test("llms.txt, llms-full.txt, and docs/pokscript.md include all POKSCRIPT emotions, emotes, and actions", () => {
    for (const file of [
      "public/llms.txt",
      "public/llms-full.txt",
      "public/docs/pokscript.md",
    ]) {
      const content = readFileSync(file, "utf8");
      for (const emo of POKSCRIPT_EMOTIONS) {
        expect(content, `${file} missing emotion ${emo}`).toContain(emo);
      }
      for (const emote of POKSCRIPT_EMOTES) {
        expect(content, `${file} missing emote ${emote}`).toContain(emote);
      }
      for (const action of POKSCRIPT_ACTIONS) {
        expect(content, `${file} missing action ${action}`).toContain(action);
      }
    }
  });

  test("BYOK TTS makes zero requests and stays silent when API key is empty", async () => {
    const parsed = parsePokScript(SAMPLE_POKSCRIPTS.realm_1_boss.source);
    const sfx = new CartoonSfx();
    const map = await synthesizeScriptVoices(
      parsed.script,
      { provider: "elevenlabs", apiKey: "   ", actorVoices: {} },
      sfx,
    );
    expect(map.size).toBe(0);
  });

  test("resolveActorVoice assigns distinct voices per cast actor and respects per-actor overrides", () => {
    const aliases = ["hero", "boss", "rival"];
    for (const provider of ["elevenlabs", "openai", "gemini"] as const) {
      const v0 = resolveActorVoice(provider, "hero", aliases, {});
      const v1 = resolveActorVoice(provider, "boss", aliases, {});
      expect(v0).not.toBe(v1);
      const customMap = { hero: "voice_hero_1", boss: "voice_boss_2" };
      expect(resolveActorVoice(provider, "hero", aliases, customMap)).toBe("voice_hero_1");
      expect(resolveActorVoice(provider, "boss", aliases, customMap)).toBe("voice_boss_2");
    }
  });

  test("pcm16ToWav writes valid 44-byte RIFF/WAVE header around PCM payload", () => {
    const pcm = new Uint8Array([0, 0, 127, 0, 0, 128, 255, 127]);
    const wav = pcm16ToWav(pcm, 24000);
    expect(wav.byteLength).toBe(44 + pcm.byteLength);
    const header = new TextDecoder().decode(new Uint8Array(wav, 0, 12));
    expect(header.slice(0, 4)).toBe("RIFF");
    expect(header.slice(8, 12)).toBe("WAVE");
    const view = new DataView(wav);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(40, true)).toBe(pcm.byteLength);
  });

  test("pickSupportedVideoFormat defaults to MP4 when preferMp4 is true", () => {
    const fmt = pickSupportedVideoFormat(true);
    expect(fmt.extension).toBe("mp4");
    expect(fmt.label).toBe("MP4");
    expect(fmt.mimeType).toContain("video/mp4");
  });
});
