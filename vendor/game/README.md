<a href="https://goker.dev">
  <img align="right" src="https://raw.githubusercontent.com/gokerDEV/game/master/assets/logo-animation.svg" width="44" alt="goker" />
</a>

[![License: MIT](https://img.shields.io/badge/license-MIT-111113.svg)](./LICENSE)
[![AI Entry: llms.txt](https://img.shields.io/badge/AI-llms.txt-111113.svg)](./llms.txt)

# @goker/game

Zero-dependency TypeScript 2D modular puppet, bidirectional side-scrolling world, plain-text cartoon story director (`POKSCRIPT v1`), and browser WebM video recorder powering **[pokking.com](https://pokking.com)**.

## Architecture

- **Modular 4-Part + Prop Rig (`src/puppet/`):** Every Hero, Enemy, Boss, and NPC shares the exact same `head / torso / legs / arm` (+ optional `prop`) socket rig supporting `1`-frame static or `8`-frame horizontal strips, automatic mouth animation during speech, and 1-click flood-fill background keying for uploaded PNG strips.
- **Deterministic Bidirectional World (`src/world/`):** Fixed 30fps simulation supporting left-to-right (`dir: +1`) and right-to-left (`dir: -1`) multi-realm chapters, signature forward **poke** combat with knockback, stompable obstacles with chapter carryover, intro/outro cutscenes, and built-in Auto-Actor Cartoon Mode.
- **Story Director & WebM Exporter (`src/director/`, `src/recorder/`):** Plain-text `POKSCRIPT v1` parser + deterministic timeline runner + Web Audio procedural cartoon SFX + browser-native 16:9 / 9:16 WebM capture.

## Verification

```bash
bun install
bun run verify
```

---

If you love free and open source software, [support me on GitHub](https://github.com/sponsors/gokerDEV).

---
<p>
  <a href="https://goker.dev">
    <img src="https://raw.githubusercontent.com/gokerDEV/game/master/assets/logo.svg" height="28" alt="goker" align="right" />
  </a>
</p>
