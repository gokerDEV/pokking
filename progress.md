Original prompt: Fix character sprite alignment; add walking leg frames, head emotions, and 8-frame shared poke/throw/celebration arms for enemies/bosses. Polish POKKING locally; do not push.

- Original 24 cast PNGs preserved; generated three SVG atlases each from measured landmarks.
- Shared throw/poke clock now explicitly distinguishes attacks; projectiles release from hand at the animation release frame.
- Local engine snapshot based on upstream gokerDEV/game 7c10033 (Bun patch command crashed on Git dependency). No changes to the separate game repository.
- Character Lab includes throw and emotion previews.
- Next: verify browser, inspect cast/poses, and test timing regressions.
- Visual QA: inspected complete cast roster and six pose contact sheets (idle, walk, poke, throw windup, throw release, celebrate); adjusted neck/hip overlap and added open-hand release.
- Saved visual references: public/guides/cast-roster.png and public/guides/cast-animation.png.
- Added six cast regression tests: 24 valid rigs, six-frame stride, all emotions, enemy/boss throw sequencing, interrupted throw, celebration.
- Final: `bun run build` passed; `bun run test` 32 passed, 0 failed. File dependency lockfile updated.
- Browser QA blocked: Vite listen EPERM and Playwright Chromium bootstrap_check_in Permission denied. Full interactive gameplay still needs a local browser smoke test. SVG contact sheets verified offline instead.
- No commit, push, or deployment. No changes to upstream engine repository.
