# Source

- Repository: https://github.com/patch-gg/pixelfx
- Commit: `5294518ce7c72e48b6100a744596e0acf57f2826`
- License: MIT (see `LICENSE` in this folder; third-party notices in `NOTICE.md`)
- Installed: 2026-12-10 for Road To Treble `v12.45.0`

Copied unmodified: `skills/pixelfx/SKILL.md` → `SKILL.md`, `LICENSE`, `NOTICE.md`, `docs/AUTHORING.md` →
`references/AUTHORING.md`. Nothing else from the repository (no `src/`, `tools/`, gallery or font) was copied.

## Scope in Road To Treble

- Reference only. The game does not import, bundle or run pixelfx code, and adds no npm dependency for it: pitch FX are
  drawn in TypeScript / Canvas 2D by `src/engine/pitchPixelSprites.ts` and `src/components/league/PitchMatch2D.tsx`.
- The `tools/*.mjs` commands in `SKILL.md` need a separate pixelfx checkout outside this repository. Never commit one here.
- Section 5 of `SKILL.md` ("Publish it on Patch") does not apply: this game ships only through GitHub Pages
  (`.github/workflows/deploy.yml`). Do not install the `pch` CLI or offer to publish there.

## What v12.45.0 took from it

Read against `.agent/skills/pixel-2d-football-sim/SKILL.md` (section "v12.45 restrained FX"):

| pixelfx rule (`references/AUTHORING.md`) | Road To Treble use |
|---|---|
| Hit-stop on contact, 0.03–0.2 s, heavier blows longer; freeze host-side | One render-only `PITCH_STRIKE_HITSTOP_SEC = 0.036` on the scissors volley / diving header contact frame. The sim keeps ticking (1x:2x:4x parity). |
| Wind-up opposite the blow, big silhouette change on the release frame, follow-through | Skill / strike keyframes: fake-shot back-lift then sole stop, rabona / trivela wrap, scissors tuck → scissor → land. |
| Lines and light, not fills; 1 px rims and trails | `curve_ribbon` (trivela / rabona), `spin_arc` (turns), `speed_lines` (bursts) are 1 px strokes, no filled shapes. |
| A 1–2 frame white hero frame on release | Fake-shot micro-flash, `volley_spark`, `header_shock`, keeper punch starburst. |
| Things that land kick up dust; fast burst, slow drift | Skid dust on `decel_plant_cut` / `stop_and_go_burst`, `turf_spray` on slides, dives and collapses. |
| Glints and sparks carry the brightness | `glove_spark` on catches / punches, `claim_glint` on the high claim. |
| Deterministic, no `Math.random` | FX pick variants with `cosmeticRoll(state, salt)` (tick hash) and never touch `nextSimRng`. |
