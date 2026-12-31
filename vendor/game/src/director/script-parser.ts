/**
 * POKSCRIPT v1 — Human & AI-friendly plain-text cartoon script parser.
 */

import type {
  AspectPreset,
  BeatCommand,
  Facing,
  PuppetEmote,
  PuppetEmotion,
  StoryActorSpec,
  StoryScript,
} from "../types";

export interface ScriptParseIssue {
  line: number;
  message: string;
}

export interface ScriptParseResult {
  ok: boolean;
  script: StoryScript;
  issues: ScriptParseIssue[];
}

const VALID_EMOTIONS = new Set<PuppetEmotion>([
  "neutral",
  "blink",
  "talkHalf",
  "talkWide",
  "grin",
  "surprised",
  "angry",
  "dizzy",
]);

const VALID_EMOTES = new Set<PuppetEmote>([
  "none",
  "point",
  "wave",
  "hurt",
  "cheer",
]);

function parseSec(token: string | undefined, fallback: number): number {
  if (!token) return fallback;
  const cleaned = token.endsWith("s") ? token.slice(0, -1) : token;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

export function parsePokScript(source: string): ScriptParseResult {
  const issues: ScriptParseIssue[] = [];
  let title = "Untitled Skit";
  let aspect: AspectPreset = "16:9";
  let realmId = "skyfall-meadow";
  const cast: StoryActorSpec[] = [];
  const beats: BeatCommand[] = [];

  let inCast = false;
  const lines = source.split(/\r?\n/);

  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) return;

    if (/^cast:\s*$/i.test(trimmed)) {
      inCast = true;
      return;
    }

    if (inCast && /^\s+/.test(rawLine)) {
      // alias: specId @ x:200 face:right [scale:1.2] [prop:on]
      const m = trimmed.match(
        /^([a-zA-Z0-9_-]+)\s*:\s*([a-zA-Z0-9_-]+)(?:\s*@\s*(.*))?$/,
      );
      if (!m) {
        issues.push({ line: lineNo, message: `Invalid cast entry: "${trimmed}"` });
        return;
      }
      const alias = m[1];
      const specId = m[2];
      const rest = m[3] ?? "";
      const xm = rest.match(/x:(-?\d+(?:\.\d+)?)/i);
      const fm = rest.match(/face:(left|right)/i);
      const sm = rest.match(/scale:(\d+(?:\.\d+)?)/i);
      const pm = rest.match(/prop:(on|off|true|false)/i);
      cast.push({
        alias,
        specId,
        x: xm ? Number(xm[1]) : 220 + cast.length * 240,
        facing: (fm?.[1].toLowerCase() === "left" ? -1 : 1) as Facing,
        scale: sm ? Number(sm[1]) : 1,
        propVisible: pm ? pm[1] === "on" || pm[1] === "true" : false,
      });
      return;
    }

    inCast = false;

    // Header key: value
    const headerMatch = trimmed.match(/^(title|aspect|realm)\s*:\s*(.+)$/i);
    if (headerMatch) {
      const key = headerMatch[1].toLowerCase();
      const val = headerMatch[2].trim();
      if (key === "title") title = val;
      else if (key === "aspect") {
        if (val === "9:16" || val === "16:9") aspect = val;
        else issues.push({ line: lineNo, message: `Aspect must be 16:9 or 9:16 (got "${val}")` });
      } else if (key === "realm") {
        realmId = val;
      }
      return;
    }

    // Timed beat: "1.5s actor action [args...]"
    const beatMatch = trimmed.match(
      /^(\d+(?:\.\d+)?)s?\s+([a-zA-Z0-9_-]+)\s+([a-zA-Z]+)(?:\s+(.*))?$/,
    );
    if (!beatMatch) {
      issues.push({ line: lineNo, message: `Unrecognized line: "${trimmed}"` });
      return;
    }

    const atSec = Number(beatMatch[1]);
    const actor = beatMatch[2];
    const action = beatMatch[3].toLowerCase();
    const args = (beatMatch[4] ?? "").trim();

    if (actor.toLowerCase() === "camera") {
      if (action === "shake") {
        beats.push({
          atSec,
          actor: "camera",
          action: "camera",
          shake: parseSec(args.split(/\s+/)[0], 0.4),
          durationSec: parseSec(args.split(/\s+/)[0], 0.4),
        });
      } else if (action === "zoom") {
        beats.push({
          atSec,
          actor: "camera",
          action: "camera",
          zoom: Math.max(0.7, Math.min(2.0, Number(args.split(/\s+/)[0]) || 1)),
          durationSec: 0.4,
        });
      } else {
        issues.push({ line: lineNo, message: `Unknown camera command "${action}"` });
      }
      return;
    }

    switch (action) {
      case "enter": {
        const mode = args.toLowerCase();
        const entryMode =
          mode === "sky" || mode === "left" || mode === "right" ? mode : "sky";
        beats.push({ atSec, actor, action: "enter", entryMode, durationSec: 0.8 });
        break;
      }
      case "walk": {
        const parts = args.split(/\s+/);
        const dir: Facing = parts[0]?.toLowerCase() === "left" ? -1 : 1;
        const durationSec = parseSec(parts[1], 1.2);
        beats.push({ atSec, actor, action: "walk", direction: dir, durationSec });
        break;
      }
      case "jump": {
        beats.push({ atSec, actor, action: "jump", durationSec: 0.7 });
        break;
      }
      case "poke": {
        beats.push({ atSec, actor, action: "poke", durationSec: 0.45 });
        break;
      }
      case "say": {
        // Supports: say "Hello!" [1.8s] [audio:/audio/hello.mp3]
        const m = args.match(
          /^"([^"]+)"(?:\s+(\d+(?:\.\d+)?)s?)?(?:\s+audio:(\S+))?$/i,
        );
        if (!m) {
          issues.push({
            line: lineNo,
            message: `say requires quoted text, e.g. 1.0s hero say "Hello!" 1.8s [audio:/voice/line1.mp3]`,
          });
          return;
        }
        beats.push({
          atSec,
          actor,
          action: "say",
          text: m[1],
          durationSec: parseSec(
            m[2],
            Math.max(1.4, Math.min(3.5, m[1].length * 0.065)),
          ),
          ...(m[3] ? { audioUrl: m[3] } : {}),
        });
        break;
      }
      case "react": {
        const parts = args.split(/\s+/);
        const emo = (parts[0] ?? "surprised") as PuppetEmotion;
        if (!VALID_EMOTIONS.has(emo)) {
          issues.push({ line: lineNo, message: `Unknown emotion "${emo}"` });
          return;
        }
        beats.push({
          atSec,
          actor,
          action: "react",
          emotion: emo,
          durationSec: parseSec(parts[1], 1.0),
        });
        break;
      }
      case "emote": {
        const parts = args.split(/\s+/);
        const emote = (parts[0] ?? "cheer") as PuppetEmote;
        if (!VALID_EMOTES.has(emote)) {
          issues.push({ line: lineNo, message: `Unknown emote "${emote}"` });
          return;
        }
        beats.push({
          atSec,
          actor,
          action: "emote",
          emote,
          durationSec: parseSec(parts[1], 1.2),
        });
        break;
      }
      case "turn": {
        const dir: Facing = args.toLowerCase() === "left" ? -1 : 1;
        beats.push({ atSec, actor, action: "turn", direction: dir, durationSec: 0.1 });
        break;
      }
      case "equip": {
        const visible = args.toLowerCase() !== "off" && args.toLowerCase() !== "false";
        beats.push({ atSec, actor, action: "equip", visible, durationSec: 0.1 });
        break;
      }
      case "wait": {
        beats.push({ atSec, actor, action: "wait", durationSec: parseSec(args, 1.0) });
        break;
      }
      default:
        issues.push({ line: lineNo, message: `Unknown action "${action}"` });
    }
  });

  if (cast.length === 0) {
    cast.push({ alias: "hero", specId: "king_classic", x: 240, facing: 1 });
  }

  beats.sort((a, b) => a.atSec - b.atSec);
  const totalDurationSec = Math.max(
    3,
    ...beats.map((b) => b.atSec + (b.durationSec ?? 0.6) + 0.6),
  );

  return {
    ok: issues.length === 0,
    script: {
      title,
      aspect,
      realmId,
      cast,
      beats,
      totalDurationSec,
    },
    issues,
  };
}

export const SAMPLE_POKSCRIPTS: Record<
  string,
  { label: string; source: string }
> = {
  royal_poke: {
    label: "The Royal Poke (9:16 Short)",
    source: `title: The Royal Poke
aspect: 9:16
realm: skyfall-meadow

cast:
  king: king_classic @ x:190 face:right
  rival: shadow_raider @ x:520 face:left

0.0s king enter sky
0.8s king say "Excuse me. Have you seen my scepter?" 2.0s
2.9s rival say "Never heard of it." 1.4s
4.3s king walk right 1.0s
5.4s king poke
5.5s camera shake 0.35s
5.5s rival react surprised 1.1s
5.5s rival jump
5.8s rival say "HEY! Watch the royal finger!" 1.8s
7.7s king emote cheer 1.3s`,
  },
  scepter_trailer: {
    label: "v1 Trailer: Stolen Sacred Scepter (16:9)",
    source: `title: The Stolen Sacred Scepter
aspect: 16:9
realm: the-citadel

cast:
  hero: king_classic @ x:240 face:right
  boss: citadel_boss @ x:760 face:left scale:1.3

0.0s hero enter sky
0.9s hero say "Eight realms crossed. Hand over the Sacred Scepter!" 2.3s
3.3s boss say "Come and poke me for it!" 1.8s
5.2s hero walk right 1.4s
6.7s hero poke
6.8s camera shake 0.4s
6.8s boss react dizzy 1.5s
6.8s boss jump
7.4s hero equip on
7.6s hero emote cheer 1.6s
7.7s hero say "Reclaimed! Now... back home." 2.0s`,
  },
  return_home: {
    label: "v2 Trailer: The Return Home (16:9)",
    source: `title: The Return Home
aspect: 16:9
realm: copper-canyon

cast:
  princess: princess_nova @ x:260 face:right
  hero: king_classic @ x:820 face:left prop:on

0.0s hero say "My homeland was raided! Hang on, Princess!" 2.2s
2.3s hero walk left 1.7s
4.1s princess emote wave 1.4s
4.2s princess say "You marched all eight realms in reverse?" 2.2s
6.5s hero emote cheer 1.5s
6.6s hero say "Never underestimate a good poke." 2.0s`,
  },
};
