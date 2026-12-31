import type { PuppetSpec } from "@goker/game";
import calibration from "./cast-rig.generated.json";

/** Apply the measured native raster anchors and newly authored animation strips. */
export function animateRealmCast(roster: Record<string, PuppetSpec>) {
  for (const [id, rig] of Object.entries(calibration)) {
    const spec = roster[id];
    if (!spec) continue;
    const dir = `/images/cast/${id}`;
    roster[id] = {
      ...spec,
      sockets: rig.sockets,
      parts: {
        ...spec.parts,
        head: { ...spec.parts.head, src: `${dir}/head-anim.svg`, frames: 8, pivot: rig.headPivot },
        torso: { ...spec.parts.torso, frameWidth: 78, frameHeight: 56 },
        legs: { ...spec.parts.legs, src: `${dir}/legs-anim.svg`, frames: 8, frameWidth: 76, frameHeight: 36, pivot: rig.legsPivot },
        arm: { ...spec.parts.arm, src: `${dir}/arm-anim.svg`, frames: 8, frameWidth: 92, frameHeight: 52, pivot: { x: 12, y: 28 } },
      },
    };
  }
  return roster;
}
