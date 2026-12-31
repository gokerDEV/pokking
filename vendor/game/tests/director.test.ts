import { describe, expect, test } from "bun:test";
import {
  SAMPLE_POKSCRIPTS,
  StoryDirector,
  createBuiltinPuppets,
  parsePokScript,
} from "../src";

describe("@goker/game POKSCRIPT parser & StoryDirector", () => {
  const roster = createBuiltinPuppets();

  test("parses all built-in sample scripts with 0 issues", () => {
    expect(Object.keys(SAMPLE_POKSCRIPTS).length).toBeGreaterThanOrEqual(11);
    expect(SAMPLE_POKSCRIPTS.realm_1_boss).toBeDefined();
    for (const [key, sample] of Object.entries(SAMPLE_POKSCRIPTS)) {
      const parsed = parsePokScript(sample.source);
      expect(parsed.ok, `Sample ${key} failed: ${JSON.stringify(parsed.issues)}`).toBe(true);
      expect(parsed.script.cast.length).toBeGreaterThanOrEqual(2);
      expect(parsed.script.beats.length).toBeGreaterThan(3);
    }
  });

  test("StoryDirector executes realm_1_boss showdown (defeat, relic drop, collect) in 16:9 and 9:16", () => {
    for (const aspect of ["16:9", "9:16"] as const) {
      const src = SAMPLE_POKSCRIPTS.realm_1_boss.source.replace(
        /^aspect:.*$/m,
        `aspect: ${aspect}`,
      );
      const parsed = parsePokScript(src);
      expect(parsed.ok).toBe(true);
      const events: string[] = [];
      const director = new StoryDirector({
        script: parsed.script,
        roster,
        onEvent: (e) => events.push(e.type),
      });
      const hero = director.actors.find((a) => a.id === "hero");
      expect(hero?.crownVisible).toBe(true);
      expect(hero?.weaponId).toBe("sacred_scepter");
      while (!director.finished) {
        director.step();
      }
      expect(events).toContain("enemy_down");
      expect(events).toContain("relic_pickup");
      expect(director.pickups.length).toBe(0);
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
