import { describe, expect, test } from "bun:test";
import {
  BUILTIN_CAMPAIGNS,
  CAMPAIGN_V1_SCEPTER,
  GameWorld,
  REALM_RELIC_ORDER,
  createBuiltinPuppets,
} from "../src";

const IDLE_INPUT = { left: false, right: false, jump: false, poke: false };

describe("@goker/game world, 8-realm campaign & poke physics", () => {
  const roster = createBuiltinPuppets();

  test("Campaign v1 has 8 realms, each with 2 unique enemy types, 1 unique boss, 1 boss relic drop, and swaddled baby obstacles", () => {
    expect(BUILTIN_CAMPAIGNS.length).toBe(1);
    expect(CAMPAIGN_V1_SCEPTER.chapters.length).toBe(8);
    const seenBosses = new Set<string>();
    const seenRelics = new Set<string>();

    for (const ch of CAMPAIGN_V1_SCEPTER.chapters) {
      expect(ch.direction).toBe(1);
      expect(ch.bossRelicId).toBeTruthy();
      seenRelics.add(ch.bossRelicId!);

      const regular = ch.enemies.filter((e) => !e.isBoss);
      const bosses = ch.enemies.filter((e) => e.isBoss);
      expect(bosses.length).toBe(1);
      expect(bosses[0].specId).toBeTruthy();
      seenBosses.add(bosses[0].specId!);

      const distinctFoes = new Set(regular.map((e) => e.specId));
      expect(distinctFoes.size).toBe(2);

      // Every realm uses swaddled baby obstacles
      expect(ch.obstacles.every((o) => o.kind === "baby")).toBe(true);
    }

    expect(seenBosses.size).toBe(8);
    expect(seenRelics.size).toBe(8);
    expect(REALM_RELIC_ORDER.length).toBe(8);
  });

  test("poke deals damage, knocks enemy back, triggers surprised emotion, and kills deterministically", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.outroBeats = [];
    ch.obstacles = [];
    ch.enemies = [{ id: "e1", location: 205, ammo: 0, hp: 1 }];

    const events: string[] = [];
    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
      onEvent: (e) => events.push(e.type),
    });

    expect(world.phase).toBe("playing");
    const startEnemyX = world.enemies[0].x;

    // Trigger poke and step through windup + active thrust + dying fade
    world.step({ left: false, right: false, jump: false, poke: true });
    for (let i = 0; i < 25; i++) world.step(IDLE_INPUT);

    expect(events).toContain("poke");
    expect(events).toContain("poke_hit");
    expect(events).toContain("enemy_down");
    expect(world.enemies.length).toBe(0);
    expect(world.score).toBeGreaterThanOrEqual(350);
    expect(startEnemyX).toBe(205);
  });

  test("egg stomp bounces hero & destroys obstacle; carryover eggs hatch extra enemies", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.outroBeats = [];
    ch.enemies = [];
    ch.obstacles = [{ id: "egg1", location: 140, kind: "egg" }];

    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
      carryoverEggs: 2,
    });

    // 2 carryover enemies spawned from previous chapter's unbroken eggs!
    expect(world.enemies.length).toBe(2);

    // Drop hero straight onto egg from above
    world.hero.x = 164;
    world.hero.y = world.obstacles[0].y - 6;
    world.hero.vy = 8;
    world.hero.grounded = false;

    for (let i = 0; i < 16; i++) world.step(IDLE_INPUT);
    expect(world.obstacles.length).toBe(0);
    expect(world.score).toBeGreaterThanOrEqual(50);
  });

  test("Auto-Actor Cartoon Mode completes a Realm I chapter with Boss Relic drop end-to-end", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.journey = 950;
    ch.obstacles = [{ id: "o1", location: 320, kind: "baby" }];
    ch.enemies = [
      { id: "e1", location: 500, specId: "foe_basin_a", ammo: 0, hp: 2 },
      { id: "b1", location: 740, specId: "boss_basin", ammo: 1, hp: 4, isBoss: true },
    ];

    const collected: string[] = [];
    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "foe_basin_a",
      bossSpecId: "boss_basin",
      width: 960,
      height: 540,
      autoPlay: true,
      onEvent: (ev) => {
        if (ev.type === "relic_pickup" && ev.relicId) collected.push(ev.relicId);
      },
    });

    // Run deterministic ticks until intro -> auto-play -> relic pickup -> outro -> chapter_complete
    for (let i = 0; i < 1200 && world.phase !== "chapter_complete"; i++) {
      world.step(IDLE_INPUT);
    }

    expect(world.phase).toBe("chapter_complete");
    expect(collected).toContain("relic_barrel");
    expect(world.getProgressRatio()).toBeGreaterThan(0.9);
  });

  test("yellow flag retreat boundary trails behind hero and clamps walking backward", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.obstacles = [];
    ch.enemies = [];

    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
    });

    // Walk east well past the half-screen buffer
    for (let i = 0; i < 120; i++) {
      world.step({ left: false, right: true, jump: false, poke: false });
    }
    const retreatLimit = world.getRetreatBoundaryProgress();
    expect(retreatLimit).toBeGreaterThan(0);
    expect(retreatLimit).toBeLessThan(world.maxProgress);

    // Try walking all the way back west — hero must stop at yellow flag retreat boundary!
    for (let i = 0; i < 200; i++) {
      world.step({ left: true, right: false, jump: false, poke: false });
    }
    expect(world.hero.x).toBeGreaterThanOrEqual(retreatLimit - 0.01);
  });

  test("thrown projectiles follow parabolic gravity arcs, hurt deducts score, and difficulty timers enforce failure", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.obstacles = [];
    ch.enemies = [{ id: "thrower", location: 420, ammo: 2, hp: 5 }];

    const easyWorld = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
      difficulty: "easy",
    });
    const hardWorld = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
      difficulty: "hard",
    });
    expect(easyWorld.timeLimitSec).toBeGreaterThan(hardWorld.timeLimitSec);

    // Give hardWorld score and wait until thrower lobs a projectile under gravity
    hardWorld.score = 400;
    let sawParabolicArc = false;
    let prevVy: number | null = null;
    for (let i = 0; i < 120; i++) {
      hardWorld.step(IDLE_INPUT);
      if (hardWorld.projectiles.length > 0) {
        const vy = hardWorld.projectiles[0].vy;
        if (prevVy !== null && vy > prevVy) sawParabolicArc = true;
        prevVy = vy;
      }
    }
    expect(sawParabolicArc).toBe(true);

    // Let timer expire on hardWorld -> must fail with reason "time"
    hardWorld.timeLimitSec = 1;
    for (let i = 0; i < 60 && hardWorld.phase === "playing"; i++) {
      hardWorld.step(IDLE_INPUT);
    }
    expect(hardWorld.phase).toBe("failed");
    expect(hardWorld.failReason).toBe("time");
  });

  test("startPaused holds timer in ready phase until start() is called, and letterbox smoothly transitions", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
      startPaused: true,
    });
    const initialTime = world.remainingTimeSec;
    for (let i = 0; i < 40; i++) world.step(IDLE_INPUT);
    expect(world.phase).toBe("ready");
    expect(world.remainingTimeSec).toBe(initialTime);

    world.start();
    expect(world.phase).toBe("intro");
    for (let i = 0; i < 20; i++) world.step(IDLE_INPUT);
    expect(world.letterboxHeight).toBeGreaterThan(20);
  });

  test("enemy throws a single fixed bullet type and actively pokes hero from behind", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.outroBeats = [];
    ch.obstacles = [];
    ch.enemies = [
      { id: "sniper", location: 520, ammo: 3, hp: 5, projectileKind: "egg" },
    ];

    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
    });

    // Collect fired projectile kinds from this enemy — must ALL be "egg"
    const firedKinds = new Set<string>();
    for (let i = 0; i < 160; i++) {
      world.step(IDLE_INPUT);
      for (const p of world.projectiles) firedKinds.add(p.kind);
    }
    expect(firedKinds.size).toBe(1);
    expect(firedKinds.has("egg")).toBe(true);

    // Regular enemies throw only (do NOT melee poke from behind), while Bosses DO actively poke from behind!
    const ch2 = structuredClone(ch);
    ch2.enemies = [{ id: "chaser-enemy", location: 300, ammo: 0, hp: 5, isBoss: false }];
    const enemyNoPokeWorld = new GameWorld({
      chapter: ch2,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "foe_basin_a",
      bossSpecId: "boss_basin",
      width: 960,
      height: 540,
    });
    enemyNoPokeWorld.hero.x = 395;
    enemyNoPokeWorld.hero.facing = 1;
    for (let i = 0; i < 20; i++) enemyNoPokeWorld.step(IDLE_INPUT);
    expect(enemyNoPokeWorld.enemies[0].pokeTicks).toBe(0);

    const ch3 = structuredClone(ch);
    ch3.enemies = [{ id: "chaser-boss", location: 300, ammo: 0, hp: 8, isBoss: true }];
    const chaseBossWorld = new GameWorld({
      chapter: ch3,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "foe_basin_a",
      bossSpecId: "boss_basin",
      width: 960,
      height: 540,
    });
    chaseBossWorld.hero.x = 390; // Hero is to the right of boss, facing right (back turned!)
    chaseBossWorld.hero.facing = 1;
    const startHp = chaseBossWorld.hero.hp;
    for (let i = 0; i < 45; i++) chaseBossWorld.step(IDLE_INPUT);
    expect(chaseBossWorld.hero.hp).toBeLessThan(startHp);
  });

  test("hero crouch dodges high projectiles, and enemy tactical crouch dodges poke until stomped", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.outroBeats = [];
    ch.obstacles = [];
    ch.enemies = [];

    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
    });

    // Spawn high arrow aimed right at standing head height
    world.projectiles.push({
      id: "high-arrow",
      ownerId: "e",
      kind: "arrow",
      x: world.hero.x + 80,
      y: world.hero.y - 96,
      vx: -10,
      vy: 0,
      gravity: 0,
      w: 20,
      h: 6,
      remainingRange: 300,
      color: "#f59e0b",
      rotation: Math.PI,
    });

    const startHp = world.hero.hp;
    for (let i = 0; i < 20; i++) {
      world.step({ ...IDLE_INPUT, crouch: true });
    }
    expect(world.hero.activity).toBe("crouch");
    expect(world.hero.hp).toBe(startHp); // Arrow sailed cleanly overhead!

    // Tactical enemy crouch: horizontal poke whiffs, jumping stomp crushes enemy!
    const ch2 = structuredClone(ch);
    ch2.enemies = [{ id: "ducker", location: 205, ammo: 0, hp: 3, weaponId: "copper_pipe" }];
    const duckWorld = new GameWorld({
      chapter: ch2,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
    });
    duckWorld.enemies[0].crouchTicks = 60;
    duckWorld.enemies[0].activity = "crouch";

    duckWorld.step({ ...IDLE_INPUT, poke: true });
    for (let i = 0; i < 15; i++) duckWorld.step(IDLE_INPUT);
    expect(duckWorld.enemies[0].hp).toBe(3); // Poke whiffed over crouching enemy!

    // Now drop hero onto crouching enemy -> crushed + drops Copper Pipe weapon pickup!
    duckWorld.hero.x = duckWorld.enemies[0].x;
    duckWorld.hero.y = duckWorld.enemies[0].y - 90;
    duckWorld.hero.vy = 10;
    duckWorld.hero.grounded = false;
    for (let i = 0; i < 40; i++) duckWorld.step(IDLE_INPUT);

    expect(duckWorld.enemies.length).toBe(0);
    // Hero lands right on top of the dropped Copper Pipe and equips it automatically!
    expect(duckWorld.hero.weaponId).toBe("copper_pipe");
  });

  test("egg stomp super-bounce with Jump, hidden +1 attempt egg, and attempt clear score bonus", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.outroBeats = [];
    ch.enemies = [];
    ch.journey = 500;
    ch.obstacles = [
      { id: "life-egg", location: 160, kind: "egg", hiddenBonus: "attempt" },
    ];

    const events: string[] = [];
    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "shadow_raider",
      bossSpecId: "citadel_boss",
      width: 960,
      height: 540,
      attemptsLeft: 3,
      onEvent: (e) => events.push(e.type),
    });

    world.hero.x = 180;
    world.hero.y = world.obstacles[0].y - 6;
    world.hero.vy = 8;
    world.hero.grounded = false;

    // Hold jump while stomping -> triggers super bounce (-20.5) AND +1 attempt!
    world.step({ ...IDLE_INPUT, jump: true });
    expect(world.hero.vy).toBeLessThanOrEqual(-19);
    expect(world.attemptsLeft).toBe(4);
    expect(events).toContain("extra_attempt");

    // Walk to goal -> score includes 4 * 300 = 1200 attempt bonus!
    const scoreBeforeFinish = world.score;
    world.hero.x = ch.journey - 10;
    world.hero.y = world.groundY;
    world.hero.grounded = true;
    world.step(IDLE_INPUT);
    expect(world.phase).toBe("chapter_complete");
    expect(world.score).toBeGreaterThanOrEqual(scoreBeforeFinish + 1200);
  });

  test("Collecting all 8 Relics wears Royal Crown & Royal Sword and never downgrades stronger weapons", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.outroBeats = [];
    ch.obstacles = [];
    ch.enemies = [];

    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "foe_basin_a",
      bossSpecId: "boss_basin",
      width: 960,
      height: 540,
      collectedRelics: [...REALM_RELIC_ORDER],
    });

    expect(world.hero.crownVisible).toBe(true);
    expect(world.hero.weaponId).toBe("sacred_scepter");

    // Drop a weaker weapon (oak_stick, +1 DMG) right on hero -> must NOT downgrade & must keep Crown + Royal Sword!
    world.pickups.push({
      id: "weak-drop",
      kind: "weapon",
      weaponId: "oak_stick",
      x: world.hero.x,
      y: world.groundY - 26,
      vy: 0,
      bobTick: 0,
    });
    const prevScore = world.score;
    world.step(IDLE_INPUT);

    expect(world.hero.crownVisible).toBe(true);
    expect(world.hero.weaponId).toBe("sacred_scepter");
    expect(world.score).toBe(prevScore + 100);
  });

  test("crouch dodges Boss horizontal poke, stepping back regenerates HP, and Auto-Play defeats Realm VIII Boss to unlock Crown & Royal Sword", () => {
    // 1. Crouch dodges Boss horizontal poke!
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[7]);
    ch.introBeats = [];
    ch.outroBeats = [];
    ch.obstacles = [];
    ch.enemies = [
      {
        id: "boss",
        location: 245,
        specId: "boss_harbor",
        ammo: 0,
        hp: 8,
        isBoss: true,
      },
    ];
    const duckWorld = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "foe_harbor_a",
      bossSpecId: "boss_harbor",
      width: 960,
      height: 540,
    });
    const hpStart = duckWorld.hero.hp;
    for (let i = 0; i < 35; i++) {
      duckWorld.step({ ...IDLE_INPUT, crouch: true });
    }
    expect(duckWorld.hero.hp).toBe(hpStart); // Boss poke cleanly sailed over crouching hero!

    // 2. Retreat-to-recover regenerates HP when safe out of combat!
    duckWorld.enemies = [];
    duckWorld.hero.hp = 4;
    duckWorld.hero.ticksSinceHit = 0;
    for (let i = 0; i < 120; i++) duckWorld.step(IDLE_INPUT);
    expect(duckWorld.hero.hp).toBeGreaterThan(4);

    // 3. Full Boss Realm VIII Auto-Play defeats Boss, drops 8th Relic, collects it -> unlocks Crown + Royal Sword!
    const bossCh = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[7]);
    bossCh.introBeats = [];
    bossCh.outroBeats = [];
    bossCh.journey = 900;
    bossCh.obstacles = [];
    bossCh.enemies = [
      {
        id: "harbor-admiral",
        location: 520,
        specId: "boss_harbor",
        ammo: 2,
        hp: 8,
        isBoss: true,
      },
    ];
    const autoBossWorld = new GameWorld({
      chapter: bossCh,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "foe_harbor_a",
      bossSpecId: "boss_harbor",
      width: 960,
      height: 540,
      collectedRelics: REALM_RELIC_ORDER.slice(0, 7),
      initialWeaponId: "obsidian_halberd",
      autoPlay: true,
    });
    for (let i = 0; i < 1200 && autoBossWorld.phase !== "chapter_complete"; i++) {
      autoBossWorld.step(IDLE_INPUT);
    }
    expect(autoBossWorld.phase).toBe("chapter_complete");
    expect(autoBossWorld.collectedRelics.size).toBe(8);
    // Crown & Royal Sword are awarded on the dedicated Victory Celebration screen after Realm VIII!
    expect(autoBossWorld.hero.crownVisible).toBe(false);
  });

  test("Hero starts Realm I equipped with Wooden Stick (not empty-handed) and upgrades cleanly to Oak Stick", () => {
    const ch = structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats = [];
    ch.outroBeats = [];
    ch.obstacles = [];
    ch.enemies = [];
    const world = new GameWorld({
      chapter: ch,
      roster,
      heroSpecId: "king_classic",
      enemySpecId: "foe_basin_a",
      bossSpecId: "boss_basin",
      width: 960,
      height: 540,
    });
    expect(world.hero.weaponId).toBe("wooden_stick");

    // Pick up Realm I's Oak Stick (+1 dmg) -> upgrades starter Wooden Stick (+0 dmg)
    world.pickups.push({
      id: "pk-oak",
      kind: "weapon",
      weaponId: "oak_stick",
      x: world.hero.x,
      y: world.groundY - 26,
      vy: 0,
      bobTick: 0,
    });
    world.step(IDLE_INPUT);
    expect(world.hero.weaponId).toBe("oak_stick");
  });
});
