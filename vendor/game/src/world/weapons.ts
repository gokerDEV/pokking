/**
 * 8 Realm Handle-Free Bauhaus Poke Tools + Iconic 5-Point Royal Crown SVG.
 *
 * Every weapon mounts cleanly right at the knuckles/front of the closed fist
 * (`pivot: { x: 2, y: 14 }`) with NO handle required inside the palm — matching
 * goker's exact geometric sword construction!
 */

import { stickerWrap, svgToDataUrl } from "../puppet/svg-builder";
import type { RelicDropSpec, WeaponSpec } from "../types";

function buildWeaponSvg(body: string, w = 64, h = 28): string {
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${stickerWrap(body, "#fff8eb", 5.2, "round")}</svg>`,
  );
}

/**
 * Exact 5-point asymmetrical geometric gold Crown with crisp sticker outline matching goker's artwork.
 */
export const ROYAL_CROWN_RAW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="76" height="44" viewBox="0 0 76 44">${stickerWrap('<polygon points="8,40 3,12 20,25 25,16 32,25 38,3 46,24 53,16 58,24 72,11 67,38" fill="#FBB040"/>', "#fff8eb", 5.0, "miter")}</svg>`;
export const ROYAL_CROWN_SVG = svgToDataUrl(ROYAL_CROWN_RAW_SVG);

export const REALM_WEAPONS: Record<string, WeaponSpec> = {
  wooden_stick: {
    id: "wooden_stick",
    name: "Wooden Stick",
    realmId: "starter",
    bonusDamage: 0,
    bonusReach: 4,
    color: "#78350f",
    accent: "#a16207",
    frameWidth: 50,
    frameHeight: 22,
    pivot: { x: 2, y: 11 },
    src: buildWeaponSvg(
      `<polygon points="2,8 44,7 48,11 44,15 2,14" fill="#78350f"/>
       <polygon points="14,10 26,9.5 26,12.5 14,12" fill="#a16207"/>
       <polygon points="31,8 37,4 39,8" fill="#92400e"/>`,
      50,
      22,
    ),
  },
  oak_stick: {
    id: "oak_stick",
    name: "Oak Stick",
    realmId: "skyfall-meadow",
    bonusDamage: 1,
    bonusReach: 6,
    color: "#92400e",
    accent: "#65a30d",
    frameWidth: 56,
    frameHeight: 24,
    pivot: { x: 2, y: 12 },
    src: buildWeaponSvg(
      `<polygon points="2,9 50,8 54,12 50,16 2,15" fill="#92400e"/>
       <polygon points="30,8 39,2 42,8" fill="#65a30d"/>`,
      56,
      24,
    ),
  },
  copper_pipe: {
    id: "copper_pipe",
    name: "Copper Pipe",
    realmId: "copper-canyon",
    bonusDamage: 1,
    bonusReach: 10,
    color: "#c26d47",
    accent: "#ea580c",
    frameWidth: 58,
    frameHeight: 24,
    pivot: { x: 2, y: 12 },
    src: buildWeaponSvg(
      `<rect x="2" y="8" width="46" height="8" fill="#c26d47"/>
       <rect x="44" y="5" width="10" height="14" fill="#ea580c"/>`,
      58,
      24,
    ),
  },
  pine_branch: {
    id: "pine_branch",
    name: "Pine Branch",
    realmId: "foggy-pinewoods",
    bonusDamage: 1,
    bonusReach: 12,
    color: "#713f12",
    accent: "#16a34a",
    frameWidth: 60,
    frameHeight: 26,
    pivot: { x: 2, y: 13 },
    src: buildWeaponSvg(
      `<polygon points="2,10 50,9 58,13 50,17 2,16" fill="#713f12"/>
       <polygon points="36,9 46,2 50,9" fill="#16a34a"/>
       <polygon points="40,17 50,24 54,16" fill="#15803d"/>`,
      60,
      26,
    ),
  },
  stone_mace: {
    id: "stone_mace",
    name: "Stone Mace",
    realmId: "amber-ruins",
    bonusDamage: 2,
    bonusReach: 10,
    color: "#78716c",
    accent: "#f59e0b",
    frameWidth: 58,
    frameHeight: 28,
    pivot: { x: 2, y: 14 },
    src: buildWeaponSvg(
      `<rect x="2" y="11" width="32" height="6" fill="#78350f"/>
       <polygon points="32,6 47,3 56,14 47,25 32,22" fill="#78716c"/>
       <rect x="40" y="11" width="6" height="6" fill="#f59e0b"/>`,
      58,
      28,
    ),
  },
  iron_crowbar: {
    id: "iron_crowbar",
    name: "Iron Crowbar",
    realmId: "iron-bridge",
    bonusDamage: 2,
    bonusReach: 14,
    color: "#475569",
    accent: "#be1e2d",
    frameWidth: 62,
    frameHeight: 28,
    pivot: { x: 2, y: 14 },
    src: buildWeaponSvg(
      `<polygon points="2,11 46,11 56,3 60,8 50,17 2,17" fill="#475569"/>
       <rect x="8" y="11" width="14" height="6" fill="#be1e2d"/>`,
      62,
      28,
    ),
  },
  crimson_pike: {
    id: "crimson_pike",
    name: "Crimson Pike",
    realmId: "crimson-wastes",
    bonusDamage: 2,
    bonusReach: 16,
    color: "#be1e2d",
    accent: "#fbb040",
    frameWidth: 64,
    frameHeight: 26,
    pivot: { x: 2, y: 13 },
    src: buildWeaponSvg(
      `<rect x="2" y="10" width="38" height="6" fill="#451a1a"/>
       <rect x="38" y="6" width="4" height="14" fill="#fbb040"/>
       <polygon points="43,6 62,13 43,20" fill="#be1e2d"/>`,
      64,
      26,
    ),
  },
  obsidian_halberd: {
    id: "obsidian_halberd",
    name: "Obsidian Halberd",
    realmId: "obsidian-gate",
    bonusDamage: 3,
    bonusReach: 16,
    color: "#312e81",
    accent: "#a78bfa",
    frameWidth: 64,
    frameHeight: 28,
    pivot: { x: 2, y: 14 },
    src: buildWeaponSvg(
      `<rect x="2" y="11" width="38" height="6" fill="#1e1b4b"/>
       <polygon points="38,3 62,14 38,25 44,14" fill="#4f46e5"/>`,
      64,
      28,
    ),
  },
  sacred_scepter: {
    id: "sacred_scepter",
    name: "Royal Sword",
    realmId: "the-citadel",
    bonusDamage: 3,
    bonusReach: 18,
    color: "#5E7075",
    accent: "#FBB040",
    frameWidth: 62,
    frameHeight: 28,
    pivot: { x: 2, y: 14 },
    // Exact handle-free geometric Bauhaus sword from goker's king.svg!
    src: buildWeaponSvg(
      `<rect x="2" y="4" width="5" height="20" fill="#5E7075"/>
       <polygon points="9,10 51,10 60,13 9,13" fill="#5E7075"/>
       <polygon points="9,15 60,15 51,18 9,18" fill="#5E7075"/>`,
      62,
      28,
    ),
  },
};

export const REALM_WEAPON_BY_REALM: Record<string, WeaponSpec> = Object.values(
  REALM_WEAPONS,
).reduce<Record<string, WeaponSpec>>((acc, w) => {
  acc[w.realmId] = w;
  return acc;
}, {});

export function getWeaponById(id?: string): WeaponSpec | undefined {
  if (!id) return undefined;
  return REALM_WEAPONS[id];
}

export function getRealmWeapon(realmId: string): WeaponSpec {
  return REALM_WEAPON_BY_REALM[realmId] ?? REALM_WEAPONS.oak_stick;
}

function buildRelicSvg(body: string): string {
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${stickerWrap(body, "#fff8eb", 5.5, "round")}</svg>`,
  );
}

/**
 * 8 Final Boss Relic Drops — one collected in each of the 8 Realms.
 * Completing all 8 unlocks the Royal Crown & Royal Sword!
 */
export const REALM_RELICS: Record<string, RelicDropSpec> = {
  relic_barrel: {
    id: "relic_barrel",
    name: "Black Barrel",
    realmId: "skyfall-meadow",
    realmIndex: 0,
    color: "#18181b",
    src: buildRelicSvg(
      `<rect x="16" y="10" width="32" height="44" rx="4" fill="#18181b"/>
       <rect x="14" y="20" width="36" height="4" fill="#27272a"/>
       <rect x="14" y="40" width="36" height="4" fill="#27272a"/>
       <path d="M32 23 C37 30 37 37 32 39 C27 37 27 30 32 23 Z" fill="#fbbf24"/>`,
    ),
  },
  relic_derrick: {
    id: "relic_derrick",
    name: "Iron Derrick",
    realmId: "copper-canyon",
    realmIndex: 1,
    color: "#b94a48",
    src: buildRelicSvg(
      `<rect x="10" y="48" width="44" height="6" fill="#3f3f36"/>
       <polygon points="22,48 31,20 35,20 44,48" fill="#3f3f36"/>
       <polygon points="14,24 46,12 52,24 46,32 42,20 16,30" fill="#c2410c"/>`,
    ),
  },
  relic_key: {
    id: "relic_key",
    name: "Strait Key",
    realmId: "foggy-pinewoods",
    realmIndex: 2,
    color: "#f59e0b",
    src: buildRelicSvg(
      `<polygon points="10,22 22,16 32,24 32,40 22,48 10,42" fill="#f59e0b"/>
       <polygon points="15,26 22,22 27,27 27,37 22,42 15,38" fill="#0d9488"/>
       <rect x="28" y="28" width="26" height="8" fill="#fbbf24"/>
       <rect x="42" y="36" width="5" height="8" fill="#f59e0b"/>
       <rect x="49" y="36" width="5" height="6" fill="#f59e0b"/>`,
    ),
  },
  relic_banana: {
    id: "relic_banana",
    name: "Golden Banana",
    realmId: "amber-ruins",
    realmIndex: 3,
    color: "#facc15",
    src: buildRelicSvg(
      `<path d="M12 42 C24 52 46 44 52 16 L46 14 C40 32 24 36 14 36 Z" fill="#facc15"/>
       <polygon points="46,14 52,16 54,10 48,8" fill="#92400e"/>`,
    ),
  },
  relic_decree: {
    id: "relic_decree",
    name: "Wax Decree",
    realmId: "iron-bridge",
    realmIndex: 4,
    color: "#d97706",
    src: buildRelicSvg(
      `<polygon points="14,12 46,10 50,50 18,52" fill="#fde68a"/>
       <rect x="22" y="22" width="18" height="3" fill="#44403c"/>
       <rect x="22" y="29" width="14" height="3" fill="#44403c"/>
       <circle cx="42" cy="42" r="8" fill="#be1e2d"/>
       <circle cx="42" cy="42" r="3" fill="#fbbf24"/>`,
    ),
  },
  relic_canister: {
    id: "relic_canister",
    name: "Flame Canister",
    realmId: "crimson-wastes",
    realmIndex: 5,
    color: "#0d9488",
    src: buildRelicSvg(
      `<rect x="24" y="10" width="16" height="5" fill="#115e59"/>
       <rect x="29" y="15" width="6" height="6" fill="#115e59"/>
       <polygon points="20,21 44,21 48,28 48,48 42,54 22,54 16,48 16,28" fill="#14b8a6"/>
       <path d="M32 30 C37 36 37 43 32 45 C27 43 27 36 32 30 Z" fill="#fff8eb"/>`,
    ),
  },
  relic_ingot: {
    id: "relic_ingot",
    name: "Cobalt Ingot",
    realmId: "obsidian-gate",
    realmIndex: 6,
    color: "#3b5998",
    src: buildRelicSvg(
      `<polygon points="18,22 48,18 54,42 10,48" fill="#3b5998"/>
       <polygon points="18,22 48,18 44,28 22,31" fill="#60a5fa"/>`,
    ),
  },
  relic_charter: {
    id: "relic_charter",
    name: "Anchor Charter",
    realmId: "the-citadel",
    realmIndex: 7,
    color: "#1e3a5f",
    src: buildRelicSvg(
      `<polygon points="14,12 44,12 52,20 52,52 14,54" fill="#1e3a5f"/>
       <polygon points="44,12 52,20 44,20" fill="#fde68a"/>
       <rect x="30" y="22" width="4" height="22" fill="#fbbf24"/>
       <rect x="24" y="27" width="16" height="4" fill="#fbbf24"/>
       <path d="M22 38 C24 46 40 46 42 38" fill="none" stroke="#fbbf24" stroke-width="4"/>`,
    ),
  },
};

export const REALM_RELIC_ORDER = [
  "relic_barrel",
  "relic_derrick",
  "relic_key",
  "relic_banana",
  "relic_decree",
  "relic_canister",
  "relic_ingot",
  "relic_charter",
] as const;

export const REALM_RELIC_BY_REALM: Record<string, RelicDropSpec> = Object.values(
  REALM_RELICS,
).reduce<Record<string, RelicDropSpec>>((acc, r) => {
  acc[r.realmId] = r;
  return acc;
}, {});

export function getRelicById(id?: string): RelicDropSpec | undefined {
  if (!id) return undefined;
  return REALM_RELICS[id];
}

export function getRealmRelic(realmId: string): RelicDropSpec {
  return REALM_RELIC_BY_REALM[realmId] ?? REALM_RELICS.relic_barrel;
}
