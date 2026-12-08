# Source

- Repository: https://github.com/Gamezxz/pixel-art-studio
- Commit: `f8c246635c4621a6c2b427833149afdc3dc3c719`
- License: MIT (see `LICENSE` in this folder)
- Installed: 2026-12-08 for Road To Treble `v12.34.0`

Copied unmodified: `SKILL.md`, `LICENSE`, `references/`, `scripts/`.

The Python scripts (`scripts/*.py`, Pillow-based) are reference tooling for authoring sprites offline.
They are not imported, built or executed by the game, its tests or its CI. Road To Treble draws its
sprites in TypeScript (`src/engine/pitchSdSpriteRig.ts`); the craft rules taken from this skill are
summarised in section 6 of `.agent/skills/pixel-2d-football-sim/SKILL.md`.
