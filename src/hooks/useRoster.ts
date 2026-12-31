import {
  CartoonSfx,
  type PuppetSpec,
  REALM_RELIC_ORDER,
  REALM_WEAPONS,
  SpriteAssetCache,
  createBuiltinPuppets,
  validatePuppetSpec,
} from "@goker/game";
import { animateRealmCast } from "../castRig";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "pokking.custom-roster.v2";

function loadSavedCustomPuppets(): Record<string, PuppetSpec> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const valid: Record<string, PuppetSpec> = {};
    for (const [key, val] of Object.entries(parsed)) {
      const res = validatePuppetSpec(val);
      if (res.ok && res.value) {
        valid[key] = res.value;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

export function useRoster() {
  // Use goker's exact real PNG artwork for king_classic + all 24 realm cast characters
  // (8 Realm Bosses + 16 Realm Enemies) while keeping Character Lab presets available!
  const builtins = useMemo(
    () =>
      animateRealmCast(createBuiltinPuppets({
        classicImageBase: "/images",
        castImageBase: "/images/cast",
      })),
    [],
  );
  const [customPuppets, setCustomPuppets] = useState<
    Record<string, PuppetSpec>
  >(() => loadSavedCustomPuppets());

  const [activeHeroId, setActiveHeroId] = useState<string>("king_classic");
  const [activeEnemyId, setActiveEnemyId] = useState<string>("foe_basin_a");
  const [activeBossId, setActiveBossId] = useState<string>("boss_basin");
  const [muted, setMuted] = useState<boolean>(false);

  const assetCacheRef = useRef<SpriteAssetCache>(new SpriteAssetCache());
  const sfxRef = useRef<CartoonSfx>(new CartoonSfx());

  const roster = useMemo<Record<string, PuppetSpec>>(
    () => ({ ...builtins, ...customPuppets }),
    [builtins, customPuppets],
  );

  // Preload all sprite URLs and realm weapon tools whenever roster updates
  useEffect(() => {
    const urls: string[] = [];
    for (const spec of Object.values(roster)) {
      urls.push(
        spec.parts.head.src,
        spec.parts.torso.src,
        spec.parts.legs.src,
        spec.parts.arm.src,
      );
      if (spec.parts.prop) urls.push(spec.parts.prop.src);
      if (spec.crownSrc) urls.push(spec.crownSrc);
    }
    for (const weapon of Object.values(REALM_WEAPONS)) {
      urls.push(weapon.src);
    }
    for (const relicId of REALM_RELIC_ORDER) {
      urls.push(`/images/drops/${relicId}.png`);
    }
    void assetCacheRef.current.preloadAll(urls);
  }, [roster]);

  useEffect(() => {
    sfxRef.current.muted = muted;
  }, [muted]);

  const saveCustomPuppet = useCallback((spec: PuppetSpec) => {
    setCustomPuppets((prev) => {
      const next = { ...prev, [spec.id]: spec };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota overflow
      }
      return next;
    });
  }, []);

  const deleteCustomPuppet = useCallback(
    (id: string) => {
      setCustomPuppets((prev) => {
        const next = { ...prev };
        delete next[id];
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (activeHeroId === id) setActiveHeroId("king_classic");
      if (activeEnemyId === id) setActiveEnemyId("shadow_raider");
      if (activeBossId === id) setActiveBossId("citadel_boss");
    },
    [activeHeroId, activeEnemyId, activeBossId],
  );

  return {
    builtins,
    customPuppets,
    roster,
    activeHeroId,
    setActiveHeroId,
    activeEnemyId,
    setActiveEnemyId,
    activeBossId,
    setActiveBossId,
    saveCustomPuppet,
    deleteCustomPuppet,
    assetCache: assetCacheRef.current,
    sfx: sfxRef.current,
    muted,
    setMuted,
  };
}
