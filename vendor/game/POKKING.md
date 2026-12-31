# Local POKKING engine snapshot

Upstream: https://github.com/gokerDEV/game (commit 7c10033, MIT).

This local file dependency is intentional: the upstream repository was not modified
or pushed. Bun 1.3.14 crashed while creating a patch against the Git dependency,
so the snapshot keeps the actual engine changes reproducible in POKKING.

Local changes:
- `PuppetRuntime.attackKind` separates ranged and melee animations.
- Throw windup uses frame 5, visible release uses frame 4, recovery uses frame 3.
- Projectile release is synchronized with the frame transition, using the same
  scaled/mirrored hand anchor as rendering. Interrupted throws retain ammo.
- Walking loops only frames 1–6; frame 7 remains jump.
- SVG previews support throw and emote modes and share the hand anchor math.

When upstream is ready, port these changes to the upstream repository and replace
the local file dependency with a pinned upstream commit. For local edits to this
snapshot, reinstall the file dependency (or copy the changed engine source into
the installed package before developing). The source of truth is this directory.
