/**
 * 8 Atmospheric Realms + Single Unified Campaign v1 ("The Eight Relics"):
 * - 100% apolitical whimsical Bauhaus adventure across 8 distinct realms.
 * - Each realm features 2 unique local enemy types, tiny swaddled baby obstacles,
 *   and 1 unique Realm Boss who drops 1 of the 8 Grand Relics!
 * - Collecting all 8 Boss Relics crowns the King & draws the Royal Sword!
 */

import type { CampaignSpec, ChapterSpec, ProjectileKind, RealmTheme } from "../types";
import { getRealmRelic, getRealmWeapon } from "./weapons";

export const REALMS: Record<string, RealmTheme> = {
  "skyfall-meadow": {
    id: "skyfall-meadow",
    name: "Velvet Basin",
    skyTop: "#7ed3ec",
    skyBottom: "#c5eef9",
    rayColor: "rgba(255, 255, 255, 0.24)",
    sunColor: "#e6f8fd",
    mountainFar: "#9ca3af",
    mountainNear: "#71717a",
    treeColor: "#2d7a4f",
    groundColor: "#52525b",
    groundCrackColor: "#27272a",
    accentColor: "#f59e0b",
  },
  "copper-canyon": {
    id: "copper-canyon",
    name: "Dustlands",
    skyTop: "#f59e6c",
    skyBottom: "#fde1c3",
    rayColor: "rgba(255, 248, 225, 0.26)",
    sunColor: "#fff4d6",
    mountainFar: "#c26d47",
    mountainNear: "#92402b",
    treeColor: "#657c3b",
    groundColor: "#78350f",
    groundCrackColor: "#451a03",
    accentColor: "#fbbf24",
  },
  "foggy-pinewoods": {
    id: "foggy-pinewoods",
    name: "Saffron Mist",
    skyTop: "#94b8b0",
    skyBottom: "#d8ece6",
    rayColor: "rgba(255, 255, 255, 0.22)",
    sunColor: "#f0faf7",
    mountainFar: "#5f7d75",
    mountainNear: "#3d5a52",
    treeColor: "#14532d",
    groundColor: "#3f4e45",
    groundCrackColor: "#1e2923",
    accentColor: "#34d399",
  },
  "amber-ruins": {
    id: "amber-ruins",
    name: "Golden Tropics",
    skyTop: "#eab354",
    skyBottom: "#fef3c7",
    rayColor: "rgba(255, 251, 235, 0.28)",
    sunColor: "#fffbeb",
    mountainFar: "#b48a4e",
    mountainNear: "#856230",
    treeColor: "#7c7a38",
    groundColor: "#6b5435",
    groundCrackColor: "#3b2c19",
    accentColor: "#f97316",
  },
  "iron-bridge": {
    id: "iron-bridge",
    name: "Twin Rivers",
    skyTop: "#64748b",
    skyBottom: "#cbd5e1",
    rayColor: "rgba(241, 245, 249, 0.2)",
    sunColor: "#e2e8f0",
    mountainFar: "#475569",
    mountainNear: "#334155",
    treeColor: "#2f4f4f",
    groundColor: "#334155",
    groundCrackColor: "#0f172a",
    accentColor: "#38bdf8",
  },
  "crimson-wastes": {
    id: "crimson-wastes",
    name: "Emerald Savanna",
    skyTop: "#b94a48",
    skyBottom: "#f5b7a5",
    rayColor: "rgba(255, 235, 225, 0.22)",
    sunColor: "#ffe4d6",
    mountainFar: "#7f2d2c",
    mountainNear: "#5c1d1c",
    treeColor: "#2d6a4f",
    groundColor: "#451a1a",
    groundCrackColor: "#210a0a",
    accentColor: "#34d399",
  },
  "obsidian-gate": {
    id: "obsidian-gate",
    name: "Coral Quay",
    skyTop: "#312e59",
    skyBottom: "#7c6fa6",
    rayColor: "rgba(224, 215, 255, 0.18)",
    sunColor: "#ddd6fe",
    mountainFar: "#272343",
    mountainNear: "#181529",
    treeColor: "#1f2937",
    groundColor: "#27272a",
    groundCrackColor: "#09090b",
    accentColor: "#38bdf8",
  },
  "the-citadel": {
    id: "the-citadel",
    name: "Starlight Harbor",
    skyTop: "#1f1d2e",
    skyBottom: "#6b2d3e",
    rayColor: "rgba(253, 224, 71, 0.15)",
    sunColor: "#fef08a",
    mountainFar: "#291b25",
    mountainNear: "#160e14",
    treeColor: "#27272a",
    groundColor: "#1c1917",
    groundCrackColor: "#09090b",
    accentColor: "#fbbf24",
  },
};

export const REALM_ORDER = [
  "skyfall-meadow",
  "copper-canyon",
  "foggy-pinewoods",
  "amber-ruins",
  "iron-bridge",
  "crimson-wastes",
  "obsidian-gate",
  "the-citadel",
] as const;

interface RealmChapterConfig {
  realmId: string;
  title: string;
  journey: number;
  introLine: string;
  outroLine: string;
  enemyPair: [string, string];
  bossId: string;
  bossHp: number;
  obstacles: number[];
  enemySpots: Array<{ loc: number; ammo: number; hp: number }>;
  bossLoc: number;
}

const REALM_CHAPTER_CONFIGS: RealmChapterConfig[] = [
  {
    realmId: "skyfall-meadow",
    title: "Realm I: Velvet Basin",
    journey: 2300,
    introLine: "Eight realms, eight relics, and zero peace on my couch. Eastward!",
    outroLine: "Relic 1 of 8: The Black Barrel! Seven vaults to go.",
    enemyPair: ["foe_basin_a", "foe_basin_b"],
    bossId: "boss_basin",
    bossHp: 6,
    obstacles: [360, 740, 1220, 1580],
    enemySpots: [
      { loc: 920, ammo: 1, hp: 3 },
      { loc: 1460, ammo: 2, hp: 3 },
    ],
    bossLoc: 1960,
  },
  {
    realmId: "copper-canyon",
    title: "Realm II: Dustlands",
    journey: 2450,
    introLine: "Hot dust, noisy pumps, and stubborn lookouts. Keep poking!",
    outroLine: "Relic 2 of 8: The Iron Derrick! Six vaults left.",
    enemyPair: ["foe_dust_a", "foe_dust_b"],
    bossId: "boss_dust",
    bossHp: 6,
    obstacles: [350, 780, 1180, 1620],
    enemySpots: [
      { loc: 940, ammo: 2, hp: 3 },
      { loc: 1440, ammo: 2, hp: 3 },
      { loc: 1760, ammo: 2, hp: 4 },
    ],
    bossLoc: 2120,
  },
  {
    realmId: "foggy-pinewoods",
    title: "Realm III: Saffron Mist",
    journey: 2500,
    introLine: "Mist thick as tea and every single gate is locked.",
    outroLine: "Relic 3 of 8: The Strait Key! Doors fly wide open.",
    enemyPair: ["foe_mist_a", "foe_mist_b"],
    bossId: "boss_mist",
    bossHp: 7,
    obstacles: [400, 820, 1240, 1660],
    enemySpots: [
      { loc: 960, ammo: 2, hp: 4 },
      { loc: 1480, ammo: 2, hp: 4 },
      { loc: 1840, ammo: 3, hp: 4 },
    ],
    bossLoc: 2180,
  },
  {
    realmId: "amber-ruins",
    title: "Realm IV: Golden Tropics",
    journey: 2550,
    introLine: "Warm stone arches, bright fruit, and far too many scouts.",
    outroLine: "Relic 4 of 8: The Golden Banana! Halfway across the map.",
    enemyPair: ["foe_tropics_a", "foe_tropics_b"],
    bossId: "boss_tropics",
    bossHp: 7,
    obstacles: [360, 760, 1160, 1560, 1860],
    enemySpots: [
      { loc: 920, ammo: 2, hp: 4 },
      { loc: 1420, ammo: 3, hp: 4 },
      { loc: 1740, ammo: 3, hp: 4 },
    ],
    bossLoc: 2220,
  },
  {
    realmId: "iron-bridge",
    title: "Realm V: Twin Rivers",
    journey: 2600,
    introLine: "Iron bridges and stacks of red-stamped paperwork. Stamp it!",
    outroLine: "Relic 5 of 8: The Wax Decree! Signed, sealed, and poked.",
    enemyPair: ["foe_rivers_a", "foe_rivers_b"],
    bossId: "boss_rivers",
    bossHp: 8,
    obstacles: [420, 860, 1280, 1680],
    enemySpots: [
      { loc: 1000, ammo: 3, hp: 4 },
      { loc: 1480, ammo: 3, hp: 4 },
      { loc: 1860, ammo: 3, hp: 5 },
    ],
    bossLoc: 2260,
  },
  {
    realmId: "crimson-wastes",
    title: "Realm VI: Emerald Savanna",
    journey: 2650,
    introLine: "Crimson twilight, loud radios, and a gleaming green robe ahead.",
    outroLine: "Relic 6 of 8: The Flame Canister! Only two vaults remain.",
    enemyPair: ["foe_savanna_a", "foe_savanna_b"],
    bossId: "boss_savanna",
    bossHp: 8,
    obstacles: [380, 780, 1200, 1620, 1920],
    enemySpots: [
      { loc: 960, ammo: 3, hp: 5 },
      { loc: 1460, ammo: 3, hp: 5 },
      { loc: 1820, ammo: 3, hp: 5 },
    ],
    bossLoc: 2300,
  },
  {
    realmId: "obsidian-gate",
    title: "Realm VII: Coral Quay",
    journey: 2700,
    introLine: "Salt air, acoustic guitars, and a vault full of blue metal.",
    outroLine: "Relic 7 of 8: The Cobalt Ingot! One final harbor to clear.",
    enemyPair: ["foe_quay_a", "foe_quay_b"],
    bossId: "boss_quay",
    bossHp: 9,
    obstacles: [400, 820, 1240, 1660, 1980],
    enemySpots: [
      { loc: 980, ammo: 3, hp: 5 },
      { loc: 1480, ammo: 3, hp: 5 },
      { loc: 1880, ammo: 4, hp: 5 },
    ],
    bossLoc: 2340,
  },
  {
    realmId: "the-citadel",
    title: "Realm VIII: Starlight Harbor",
    journey: 2500,
    introLine: "Hand over the final relic, Admiral! My Crown and Sword await!",
    outroLine: "All eight relics secured! Now... it is coronation time.",
    enemyPair: ["foe_harbor_a", "foe_harbor_b"],
    bossId: "boss_harbor",
    bossHp: 10,
    obstacles: [440, 920, 1400],
    enemySpots: [
      { loc: 1080, ammo: 3, hp: 5 },
      { loc: 1580, ammo: 3, hp: 5 },
    ],
    bossLoc: 2120,
  },
];

function buildV1Chapters(): ChapterSpec[] {
  const projTypes: ProjectileKind[] = ["stone", "egg", "arrow"];

  return REALM_CHAPTER_CONFIGS.map((c, idx) => {
    const realmWeapon = getRealmWeapon(c.realmId);
    const realmRelic = getRealmRelic(c.realmId);
    const bonusObsIdx = Math.min(
      c.obstacles.length - 1,
      Math.max(0, (idx + 1) % c.obstacles.length),
    );

    const regularEnemies = c.enemySpots.map((e, i) => ({
      id: `v1-${idx}-enemy-${i}`,
      location: e.loc,
      specId: c.enemyPair[i % 2],
      // Regular enemies are dedicated throwers (no melee poke), so give them extra throws!
      ammo: e.ammo + 3,
      hp: e.hp,
      isBoss: false,
      projectileKind: projTypes[(idx + i) % projTypes.length],
      // First local enemy in Realms 1..7 carries that realm's progressive poke tool strapped on their back!
      weaponId: idx < 7 && i === 0 ? realmWeapon.id : undefined,
    }));

    const bossEnemy = {
      id: `v1-${idx}-boss`,
      location: c.bossLoc,
      specId: c.bossId,
      ammo: 4 + Math.floor(idx / 2),
      hp: c.bossHp,
      isBoss: true,
      projectileKind: projTypes[(idx + 2) % projTypes.length],
    };

    return {
      id: `v1-ch-${idx + 1}`,
      index: idx,
      title: c.title,
      realmId: c.realmId,
      direction: 1,
      journey: c.journey,
      timeLimitSec: 90,
      heroPropVisible: false,
      bossRelicId: realmRelic.id,
      obstacles: c.obstacles.map((loc, i) => ({
        id: `v1-${idx}-baby-${i}`,
        location: loc,
        kind: "baby" as const,
        hiddenBonus: i === bonusObsIdx ? ("attempt" as const) : undefined,
      })),
      enemies: [...regularEnemies, bossEnemy],
      introBeats:
        idx === 0
          ? [
              { atSec: 0, actor: "hero", action: "enter", entryMode: "sky" },
              {
                atSec: 0.9,
                actor: "hero",
                action: "say",
                text: c.introLine,
                audioUrl: `/audio/voices/r${idx + 1}-intro.mp3`,
                durationSec: 2.8,
              },
              {
                atSec: 3.8,
                actor: "hero",
                action: "emote",
                emote: "point",
                durationSec: 0.7,
              },
            ]
          : [
              {
                atSec: 0.1,
                actor: "hero",
                action: "say",
                text: c.introLine,
                audioUrl: `/audio/voices/r${idx + 1}-intro.mp3`,
                durationSec: 2.4,
              },
            ],
      outroBeats: [
        {
          atSec: 0.2,
          actor: "hero",
          action: "emote",
          emote: "cheer",
          durationSec: 1.8,
        },
        {
          atSec: 0.3,
          actor: "hero",
          action: "say",
          text: c.outroLine,
          audioUrl: `/audio/voices/r${idx + 1}-outro.mp3`,
          durationSec: 2.6,
        },
      ],
    };
  });
}

export const CAMPAIGN_V1_SCEPTER: CampaignSpec = {
  id: "v1-eight-relics",
  title: "POKKING · The Eight Relics",
  subtitle:
    "8 Realms East | Outsmart 2 local foes & 1 Boss per realm, collect all 8 Relics, and unlock the Royal Crown & Sword.",
  direction: 1,
  defaultHeroId: "king_classic",
  defaultEnemyId: "foe_basin_a",
  defaultBossId: "boss_basin",
  chapters: buildV1Chapters(),
};

export const BUILTIN_CAMPAIGNS: CampaignSpec[] = [CAMPAIGN_V1_SCEPTER];
