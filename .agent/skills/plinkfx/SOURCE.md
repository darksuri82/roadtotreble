# Source

- Repository: https://github.com/maximilianfeix/plinkfx
- Commit: `0ddad9d12aefa6a892c9089eeb1c3d7325c3fdf3`
- License: engine and tooling code MIT (`LICENSE`, © 2026 Maximilian Feix); sound definitions and rendered audio
  CC0 1.0 (`LICENSE-SOUNDS`)
- Installed: 2026-12-14 for Road To Treble `v12.57.0`

## Files

| Here | From the repository | Changes |
|---|---|---|
| `SKILL.md` | `skills/plinkfx/SKILL.md` | A Road To Treble adaptation note under the front matter; section 0 (npx / MCP setup) replaced by "not used here". The rest is unmodified. |
| `reference.md` | `skills/plinkfx/reference.md` | Unmodified. |
| `references/sports-recipes.md` | `library/sports.ts` | Unmodified code inside a Markdown wrapper (CC0 sound definitions). |
| `LICENSE`, `LICENSE-SOUNDS` | same names | Unmodified. |

No plinkfx engine code (`src/`), CLI, gallery or rendered audio was copied.

## Scope in Road To Treble

- Reference only. The game does not import, bundle or run plinkfx and adds no npm dependency for it. The match sounds
  are rendered in plain TypeScript by `src/engine/pitchMatchSfxSynth.ts` (our own renderer of the same layer model) and
  played by `src/engine/pitchMatchSfx.ts` (Web Audio, render-only, silent without Web Audio).
- Do not run `npx plinkfx` or connect the plinkfx MCP server from this repository.

## What v12.57.0 took from it

| plinkfx rule / recipe | Road To Treble use |
|---|---|
| Layers: transient (1-30 ms) + body + tail; one layer with a linear decay sounds cheap | Every recipe in `PITCH_SFX_RECIPES` has a click / thump / tail split (pass, shot, save, woodwork, net). |
| Negative `shape` = exponential decay for impacts; `curve` > 1 for a falling thump | Implemented in `renderSfxTake` (`shape < 0`, `curve`); used on every foot / glove / body contact. |
| `ball-kick` (CC0) | Ported as `shot` (same layers); `pass`, `pass_long`, `shot_power` are lighter / heavier variations of it. |
| `net-swish` (CC0) | Ported as `net`, plus a slow rustle layer for the mesh. |
| `bounce` (CC0) | One bounce of it as `bounce` (a feed event is one landing). |
| `whistle` (CC0): ~2.75-3 kHz with a fast vibrato | `whistleBlast`: a pea trill at 31 Hz, used for the kick-off, the foul, two blasts at half-time, short-short-long at full time. |
| Four takes, never the same take twice, 30 ms cool-down, a few voices with the oldest giving way | `PitchMatchSfxPlayer`: 4 takes per sound, take rotation, per-sound cool-downs (`PITCH_SFX_COOLDOWN`), `PITCH_SFX_MAX_VOICES = 6` with priority stealing. |
| Peak under full scale, no clicks at either end | Peak normalisation + 1.5 ms / 8 ms edge fades; checked by the v12.57 unit test. |
| Loops crossfade into themselves | `renderCrowdBed`: a 4 s crowd murmur crossfaded over 0.5 s so the loop has no seam. |
