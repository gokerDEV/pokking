import { describe, expect, test } from "bun:test";
import {
  SAMPLE_POKSCRIPTS,
  StoryDirector,
  createBuiltinPuppets,
  parsePokScript,
} from "../src";

describe("@goker/game POKSCRIPT parser & StoryDirector", () => {
  const roster = createBuiltinPuppets();

  test("parses all 3 built-in sample scripts with 0 issues", () => {
    for (const [key, sample] of Object.entries(SAMPLE_POKSCRIPTS)) {
      const parsed = parsePokScript(sample.source);
      expect(parsed.ok, `Sample ${key} failed: ${JSON.stringify(parsed.issues)}`).toBe(true);
      expect(parsed.script.cast.length).toBeGreaterThanOrEqual(2);
      expect(parsed.script.beats.length).toBeGreaterThan(3);
    }
  });

  test("reports exact line numbers on malformed POKSCRIPT lines", () => {
    const res = parsePokScript(`title: Broken
aspect: 4:3
1.0s hero say unquoted text`);
    expect(res.ok).toBe(false);
    expect(res.issues.map((i) => i.line)).toEqual([2, 3]);
  });

  test("StoryDirector executes sky entry, speech, walk, poke, and finishes cleanly", () => {
    const parsed = parsePokScript(SAMPLE_POKSCRIPTS.royal_poke.source);
    const events: string[] = [];
    const director = new StoryDirector({
      script: parsed.script,
      roster,
      onEvent: (e) => events.push(e.type),
    });

    expect(director.width).toBe(720);
    expect(director.height).toBe(1280);

    let sawSpeech = false;
    while (!director.finished) {
      director.step();
      if (director.actors.some((a) => a.speech !== null)) sawSpeech = true;
    }

    expect(sawSpeech).toBe(true);
    expect(events).toContain("talk");
    expect(events).toContain("poke");
    expect(events).toContain("jump");
    expect(director.getProgress()).toBe(1);
  });

  test("parses voice-synced say audio URLs in POKSCRIPT v1", () => {
    const parsed = parsePokScript(`title: Voice Test
aspect: 16:9
realm: skyfall-meadow
cast:
  king: king_classic @ x:200 face:right
0.5s king say "They poke everything!" audio:/audio/intro-1.mp3`);
    expect(parsed.ok).toBe(true);
    expect(parsed.script.beats[0].audioUrl).toBe("/audio/intro-1.mp3");
  });
});
