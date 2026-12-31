import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import {
  ARM_FRAMES, HEAD_FRAMES, LEGS_FRAMES, GameWorld, CAMPAIGN_V1_SCEPTER,
  createBuiltinPuppets, createPuppetRuntime, resolvePuppetPose, validatePuppetSpec,
} from "@goker/game";
import { animateRealmCast } from "../src/castRig";

const roster = animateRealmCast(createBuiltinPuppets({ classicImageBase: "/images", castImageBase: "/images/cast" }));
const idle = { left: false, right: false, jump: false, poke: false, crouch: false };
const ids = Object.keys(roster).filter(id => id.startsWith("boss_") || id.startsWith("foe_"));

describe("POKKING cast animation", () => {
  test("all 24 calibrated cast rigs have valid, correctly sized local strips", () => {
    expect(ids.length).toBe(24);
    for (const id of ids) {
      const spec = roster[id];
      expect(validatePuppetSpec(spec).ok).toBe(true);
      for (const slot of ["head","legs","arm"] as const) {
        const part = spec.parts[slot];
        expect(part.frames).toBe(8);
        const file = "public" + part.src;
        expect(existsSync(file)).toBe(true);
        const svg = readFileSync(file,"utf8");
        expect(svg).toContain(`width="${8*part.frameWidth}" height="${part.frameHeight}"`);
        expect(part.pivot.x).toBeGreaterThan(0);
        expect(part.pivot.y).toBeGreaterThan(0);
      }
      // Head and hip sockets sit cleanly inside calibrated anatomical torso bounds
      expect(spec.sockets.neck.x).toBeGreaterThanOrEqual(38);
      expect(spec.sockets.neck.x).toBeLessThanOrEqual(48);
      expect(spec.sockets.neck.y).toBeGreaterThanOrEqual(7);
      expect(spec.sockets.neck.y).toBeLessThanOrEqual(16);
      expect(spec.sockets.hip.x).toBeGreaterThanOrEqual(38);
      expect(spec.sockets.hip.x).toBeLessThanOrEqual(49);
      // Arm strip retains original raster sleeve/hand symbols
      const armSvg = readFileSync("public" + spec.parts.arm.src, "utf8");
      expect(armSvg).toContain('id="arm-raw"');
      expect(armSvg).toContain('id="arm-fist"');
      // Head strip uses tight eye-only cover (preserving original eyebrows, never a giant brow-erasing pixel mask)
      const headSvg = readFileSync("public" + spec.parts.head.src, "utf8");
      const glasses = ["boss_harbor", "boss_savanna", "foe_mist_b", "foe_savanna_b"].includes(id);
      if (!glasses) {
        const rects = [...headSvg.matchAll(/<rect x="[^"]+" y="[^"]+" width="([\d.]+)" height="([\d.]+)" rx="1\.6"/g)];
        expect(rects.length).toBeGreaterThanOrEqual(3);
        for (const m of rects) {
          expect(Number(m[1])).toBeLessThanOrEqual(8.5);
          expect(Number(m[2])).toBeLessThanOrEqual(6.5);
        }
      }
    }
  });

  test("walking sync never plays idle or jump and every emotion maps to a frame", () => {
    const spec = roster.foe_basin_a;
    const actor=createPuppetRuntime({ id:"test",specId:spec.id,role:"enemy",x:0,y:0,facing:1 });
    actor.activity="walk";
    for(let i=0;i<48;i++){
      actor.walkPhase=i;
      const pose=resolvePuppetPose(actor,spec);
      expect(pose.legsFrame).toBe(1+i%6);
    }
    actor.grounded=false;
    expect(resolvePuppetPose(actor,spec).legsFrame).toBe(LEGS_FRAMES.jump);
    actor.grounded=true;
    for (const emotion of Object.keys(HEAD_FRAMES) as (keyof typeof HEAD_FRAMES)[]) {
      actor.emotion=emotion;
      actor.emotionTicks=20;
      expect(resolvePuppetPose(actor,spec).headFrame).toBe(HEAD_FRAMES[emotion]);
    }
  });

  function setup(isBoss: boolean) {
    const ch=structuredClone(CAMPAIGN_V1_SCEPTER.chapters[0]);
    ch.introBeats=[];ch.outroBeats=[];ch.obstacles=[];
    const specId=isBoss?"boss_basin":"foe_basin_a";
    ch.enemies=[{id:"thrower",location:450,specId,isBoss,ammo:2,hp:6}];
    const events:string[]=[];
    const world=new GameWorld({chapter:ch,roster,heroSpecId:"king_classic",enemySpecId:"foe_basin_a",bossSpecId:"boss_basin",width:960,height:540,onEvent:e=>events.push(e.type)});
    const enemy=world.enemies[0];
    enemy.fireCooldown=0;
    return {world,enemy,events,spec:roster[specId]};
  }

  for(const isBoss of [false,true]){
    test(`${isBoss?"boss":"enemy"} winds up visibly, releases once, then recovers without melee hitbox`,()=>{
      const {world,enemy,events,spec}=setup(isBoss);
      world.step(idle);
      expect(enemy.attackKind).toBe("throw");
      expect(resolvePuppetPose(enemy,spec).armFrame).toBe(ARM_FRAMES.wave);
      expect(resolvePuppetPose(enemy,spec).throwWindup).toBe(true);
      expect(world.projectiles.length).toBe(0);
      expect(enemy.ammo).toBe(2);
      while(enemy.pokeTicks>7) {
        expect(resolvePuppetPose(enemy,spec).pokeActive).toBe(false);
        world.step(idle);
      }
      expect(resolvePuppetPose(enemy,spec).armFrame).toBe(ARM_FRAMES.point);
      expect(world.projectiles.length).toBe(1);
      expect(enemy.ammo).toBe(1);
      while(enemy.pokeTicks>0){
        expect(resolvePuppetPose(enemy,spec).pokeActive).toBe(false);
        world.step(idle);
      }
      expect(resolvePuppetPose(enemy,spec).armFrame).toBe(ARM_FRAMES.idle);
      expect(events.filter(e=>e==="shoot")).toHaveLength(1);
      expect(events).not.toContain("poke");
    });
  }

  test("interrupting a raised throw does not consume ammunition",()=>{
    const {world,enemy,events}=setup(true);
    world.step(idle);
    enemy.hurtTicks=8;
    for(let i=0;i<10;i++) world.step(idle);
    expect(enemy.ammo).toBe(2);
    expect(events).not.toContain("shoot");
  });
  test("celebration holds its own raised pose without throwing",()=>{
    const spec=roster.boss_basin;
    const actor=createPuppetRuntime({id:"test",specId:spec.id,role:"boss",x:0,y:0,facing:1});
    actor.emote="cheer"; actor.emoteTicks=45;
    const pose=resolvePuppetPose(actor,spec);
    expect(pose.armFrame).toBe(ARM_FRAMES.cheer);
    expect(pose.throwWindup).toBe(false);
    expect(pose.pokeActive).toBe(false);
  });
});
