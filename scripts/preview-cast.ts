/** Offline QA contact sheet: bun scripts/preview-cast.ts /tmp/pokking-cast.png */
import { createBuiltinPuppets, renderPuppetToSvg, type PuppetSpec } from "@goker/game";
import { animateRealmCast } from "../src/castRig";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const roster=animateRealmCast(createBuiltinPuppets({classicImageBase:"/images",castImageBase:"/images/cast"}));
const animation=process.argv.includes("--animation");
const ids=animation ? ["king_classic","boss_basin","boss_savanna","foe_basin_a","foe_mist_b","foe_savanna_b"] : Object.keys(roster).filter(id => id.startsWith("boss_") || id.startsWith("foe_"));
const w=220,h=230;
const loaded = (spec:PuppetSpec)=>{
  const copy=structuredClone(spec);
  for(const part of Object.values(copy.parts)){
    if(!part?.src.startsWith("/images/")) continue;
    const file=join("public",part.src);
    const bytes=part.src.endsWith(".svg") ? Bun.spawnSync(["rsvg-convert","-z","2",file]).stdout : readFileSync(file);
    part.src="data:image/png;base64,"+Buffer.from(bytes).toString("base64");
  }
  return copy;
};
const modes = [
  {label:"idle",activity:"idle"},
  {label:"walk",activity:"walk",walkPhase:1},
  {label:"poke",activity:"poke",pokeTicks:6},
  {label:"throw windup",activity:"idle",attackKind:"throw",pokeTicks:11},
  {label:"throw release",activity:"idle",attackKind:"throw",pokeTicks:7},
  {label:"celebrate",activity:"idle",emote:"cheer"},
] as const;
const cells=ids.flatMap(id => (animation ? modes : [modes[0]]).map(mode=>({id,mode})));
const loadedSpecs = new Map(ids.map(id=>[id,loaded(roster[id])]));
const children=cells.map(({id,mode},i)=>{
  const spec=loadedSpecs.get(id)!;
  const svg=renderPuppetToSvg(spec,{width:w,height:h,scale:0.95,background:"#b5aaa0",showGround:true,...mode,label:animation?`${id} · ${mode.label}`:id});
  return `<g transform="translate(${i%6*w} ${Math.floor(i/6)*h})">${svg}</g>`;
}).join("");
const out=process.argv[2]??"/tmp/pokking-cast.png";
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${6*w}" height="${Math.ceil(cells.length/6)*h}">${children}</svg>`;
const res=Bun.spawnSync(["rsvg-convert"],{stdin:Buffer.from(svg)});
if(res.exitCode) throw Error(res.stderr.toString());
writeFileSync(out,res.stdout);
