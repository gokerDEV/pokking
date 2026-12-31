import { describe, expect, test } from "bun:test";
import {
  ARM_FRAMES,
  CHARACTER_V1_JSON_SCHEMA,
  HEAD_FRAMES,
  LEGS_FRAMES,
  PUPPET_LAYER_ORDER,
  buildAssemblyGuideSvg,
  buildPartGuideSvg,
  buildZipBytes,
  createBuiltinPuppets,
  createPuppetRuntime,
  detectStripFrameCount,
  importCharacterPackZip,
  renderAnimationSheetSvg,
  renderPuppet,
  renderPuppetToSvg,
  resolvePuppetPose,
  validatePuppetSpec,
} from "../src";

describe("@goker/game puppet rig & validator", () => {
  const roster = createBuiltinPuppets();
  const king = roster.king_classic;

  test("resolves canonical 8-frame idle, walk, jump, poke, and mouth-flap poses", () => {
    const actor = createPuppetRuntime({
      id: "hero",
      specId: "king_classic",
      role: "hero",
      x: 200,
      y: 400,
      facing: 1,
    });

    // Idle
    const idlePose = resolvePuppetPose(actor, king);
    expect(idlePose.legsFrame).toBe(LEGS_FRAMES.idle);
    expect(idlePose.armFrame).toBe(ARM_FRAMES.idle);
    expect(idlePose.pokeActive).toBe(false);

    // Walking
    actor.activity = "walk";
    actor.walkPhase = 2.1;
    const walkPose = resolvePuppetPose(actor, king);
    expect(walkPose.legsFrame).toBe(LEGS_FRAMES.walkStart + 2);

    // Jumping
    actor.grounded = false;
    actor.activity = "jump";
    const jumpPose = resolvePuppetPose(actor, king);
    expect(jumpPose.legsFrame).toBe(LEGS_FRAMES.jump);

    // Poke active thrust window
    actor.grounded = true;
    actor.activity = "poke";
    actor.pokeDuration = 12;
    actor.pokeTicks = 6; // progress = 0.5 -> pokeExtend!
    const pokePose = resolvePuppetPose(actor, king);
    expect(pokePose.armFrame).toBe(ARM_FRAMES.pokeExtend);
    expect(pokePose.pokeActive).toBe(true);
    expect(pokePose.headFrame).toBe(HEAD_FRAMES.grin);

    // Talking mouth-flap rhythm
    actor.pokeTicks = 0;
    actor.activity = "idle";
    actor.speech = { text: "Hello realm!", remainingTicks: 10, totalTicks: 60 };
    const talkPose = resolvePuppetPose(actor, king);
    expect([HEAD_FRAMES.talkHalf, HEAD_FRAMES.talkWide]).toContain(
      talkPose.headFrame,
    );
  });

  test("1-frame head falls back cleanly with syntheticMouthOpen while talking", () => {
    const oneFrameKing = structuredClone(king);
    oneFrameKing.parts.head.frames = 1;
    const actor = createPuppetRuntime({
      id: "hero",
      specId: "king_classic",
      role: "hero",
      x: 200,
      y: 400,
      facing: 1,
    });
    actor.speech = { text: "Testing mouth!", remainingTicks: 10, totalTicks: 40 };
    const pose = resolvePuppetPose(actor, oneFrameKing);
    expect(pose.headFrame).toBe(0);
    expect(pose.syntheticMouthOpen).toBeGreaterThan(0);
  });

  test("detectStripFrameCount distinguishes 1-frame and 8-frame strips", () => {
    expect(detectStripFrameCount(80, 76, 80, 76)).toBe(1);
    expect(detectStripFrameCount(640, 76, 80, 76)).toBe(8);
    expect(detectStripFrameCount(600, 33, 75, 33)).toBe(8);
  });

  test("validatePuppetSpec accepts valid JSON & markdown-fenced AI JSON and rejects broken packs", () => {
    const fenced = "```json\n" + JSON.stringify(king) + "\n```";
    const ok = validatePuppetSpec(fenced);
    expect(ok.ok).toBe(true);
    expect(ok.value?.id).toBe("king_classic");

    const bad = validatePuppetSpec('{"id": "broken"}');
    expect(bad.ok).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);

    // Stage 2 geometric bounds check: out-of-bounds pivot or socket must be rejected!
    const badBounds = structuredClone(king);
    badBounds.parts.head.pivot.y = 999;
    badBounds.sockets.neck.x = -5;
    const boundsRes = validatePuppetSpec(badBounds);
    expect(boundsRes.ok).toBe(false);
    expect(boundsRes.errors.some((e) => e.includes("parts.head.pivot"))).toBe(true);
    expect(boundsRes.errors.some((e) => e.includes("sockets.neck"))).toBe(true);
  });

  test("buildPartGuideSvg generates valid 8-cell alignment guide SVGs", () => {
    const svg = buildPartGuideSvg("arm");
    expect(svg).toContain("2:POKE!");
    expect(svg).toContain('width="736"');
  });

  test("portable .pok.zip roundtrip packs relative sheets and imports back into valid PuppetSpec", async () => {
    const enc = new TextEncoder();
    const tinySvg = enc.encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="76"><rect width="80" height="76" fill="#fbbf24"/></svg>',
    );
    const manifest = structuredClone(king);
    manifest.id = "zip_hero";
    manifest.name = "Zip Hero";
    manifest.parts.head.src = "sheets/head.svg";
    manifest.parts.torso.src = "sheets/torso.svg";
    manifest.parts.legs.src = "sheets/legs.svg";
    manifest.parts.arm.src = "sheets/arm.svg";
    delete manifest.parts.prop;

    const zip = buildZipBytes([
      { name: "zip_hero/character.json", bytes: enc.encode(JSON.stringify(manifest)) },
      { name: "zip_hero/sheets/head.svg", bytes: tinySvg },
      { name: "zip_hero/sheets/torso.svg", bytes: tinySvg },
      { name: "zip_hero/sheets/legs.svg", bytes: tinySvg },
      { name: "zip_hero/sheets/arm.svg", bytes: tinySvg },
    ]);

    const imported = await importCharacterPackZip(zip);
    expect(imported.ok).toBe(true);
    expect(imported.value?.id).toBe("zip_hero");
    expect(imported.value?.parts.head.src.startsWith("data:image/svg+xml;base64,")).toBe(true);
  });

  test("renders arm and prop BEHIND torso (canonical Z-order) and supports crouch pose", () => {
    expect([...PUPPET_LAYER_ORDER]).toEqual([
      "legs",
      "prop",
      "arm",
      "head",
      "torso",
      "crown",
    ]);

    const actor = createPuppetRuntime({
      id: "hero",
      specId: "king_classic",
      role: "hero",
      x: 200,
      y: 400,
      facing: 1,
      propVisible: true,
      crownVisible: true,
    });
    actor.activity = "crouch";
    const crouchPose = resolvePuppetPose(actor, king);
    expect(crouchPose.crouchOffsetY).toBeGreaterThan(0);

    // Mock minimal 2D context to verify exact draw order (crown frontmost!)
    const layers: string[] = [];
    const noop = () => {};
    const mockCtx = {
      save: noop,
      restore: noop,
      beginPath: noop,
      closePath: noop,
      moveTo: noop,
      lineTo: noop,
      ellipse: noop,
      fill: noop,
      stroke: noop,
      translate: noop,
      scale: noop,
      rotate: noop,
      drawImage: noop,
      arc: noop,
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;

    renderPuppet(mockCtx, actor, king, () => undefined, {
      onDrawLayer: (l) => layers.push(l),
    });
    expect(layers).toEqual(["legs", "prop", "arm", "head", "torso", "crown"]);

    // Verify deterministic SVG compositor & schema
    const previewSvg = renderPuppetToSvg(king, { activity: "poke", showSockets: true });
    expect(previewSvg).toContain("<svg");
    const animSvg = renderAnimationSheetSvg(king);
    expect(animSvg).toContain("CROUCH");
    expect(animSvg).toContain("POKE!");
    const guideSvg = buildAssemblyGuideSvg(king);
    expect(guideSvg).toContain("BEHIND torso");
    expect(CHARACTER_V1_JSON_SCHEMA.$id).toBe(
      "https://pokking.com/schemas/character.v1.schema.json",
    );
  });
});
