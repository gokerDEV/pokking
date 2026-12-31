<a href="https://goker.dev">
  <img align="right" src="https://raw.githubusercontent.com/gokerDEV/pokking/main/assets/logo-animation.svg" width="44" alt="goker" />
</a>

[![License: MIT](https://img.shields.io/badge/license-MIT-111113.svg)](https://github.com/gokerDEV/game/blob/master/LICENSE)
[![Engine: @goker/game](https://img.shields.io/badge/engine-%40goker%2Fgame-111113.svg)](https://github.com/gokerDEV/game)

# POKKING

2D playable cartoon, modular character lab, and browser WebM story studio built on [`@goker/game`](https://github.com/gokerDEV/game).

## What Is Inside

1. **Play Mode (8-Realm Bidirectional Campaigns):**
   - **v1: The Stolen Sacred Scepter** (8 realms East): Drop from the sky, stomp obstacles, poke enemies with comedic knockback, and reclaim the Sacred Scepter from the Citadel Warden.
   - **v2: The Return Home** (8 realms West): March back in reverse across all 8 realms carrying the scepter to rescue Princess Nova.
   - Toggle **Cartoon Auto-Play** to watch chapters unfold automatically or record gameplay straight to **WebM**.
2. **Character Lab (Modular 4+1 Part Rig + AI Chat Import):**
   - Every Hero, Enemy, Boss, and NPC uses the same `head / torso / legs / arm` (+ optional `prop`) modular rig with `1`-frame or `8`-frame horizontal strips.
   - Upload PNG/SVG strips with 1-click solid-background removal, mix-and-match preset parts, or copy the built-in **AI Prompt** into ChatGPT, Gemini, or Claude and paste the generated `.pok.json` directly in.
3. **Story & WebM Studio (`POKSCRIPT v1`):**
   - Write or AI-generate short cartoon skits with speech bubbles, synced minimal mouth animation, camera shake/zoom, and procedural cartoon SFX, then export directly as **16:9** or **9:16 WebM** video in your browser.

## Run Locally

```bash
bun install
bun run dev
```

---

If you love free and open source software, [support me on GitHub](https://github.com/sponsors/gokerDEV).

---
<p>
  <a href="https://goker.dev">
    <img src="https://raw.githubusercontent.com/gokerDEV/pokking/main/assets/logo.svg" height="28" alt="goker" align="right" />
  </a>
</p>


### Cast animation development

- `bun run build:cast` regenerates the 24 realm characters' head, legs and arm SVG strips from their original PNGs (requires ImageMagick).
- `bun run preview:cast public/guides/cast-roster.png` produces the assembled roster; append `--animation` for a representative pose contact sheet (requires librsvg).
- `bun run test` runs cast and engine regression tests.
- The project currently uses a local `vendor/game` engine snapshot based on upstream `7c10033`; it contains the independent throw/poke state and synchronized release. See `vendor/game/POKKING.md` for the integration notes.
