# Source

- Repository: https://github.com/educlopez/ui-craft
- Commit: `7899ade2076bb3e2adbfc6be051f1f55c4ab6987`
- License: MIT (see `LICENSE` in this folder, Copyright (c) 2026 Eduardo Calvo)
- Installed: 2026-12-20 for Road To Treble `v12.88.0`

Copied unmodified: `skills/ui-craft/SKILL.md` → `SKILL.md`, `LICENSE`, and nine files from
`skills/ui-craft/references/`: `motion.md`, `copy.md`, `finish-bar.md`, `personas.md`,
`state-design.md`, `heuristics.md`, `responsive.md`, `accessibility.md`, `review.md`.
Nothing else was copied (no `cli/`, `mcp/`, `hooks/`, `plugins/`, `e2e/` or the other references).

## Scope in Road To Treble

- Reference only. The game does not import, bundle or run ui-craft code and adds no npm dependency.
- `SKILL.md` mentions a `ui-craft install` command and a `.ui-craft/` folder. Neither is used here: never run it and never
  commit a `.ui-craft/` folder. References the skill links to but that are not in this folder simply do not apply.
- Its web-app personas (sign-up funnels, command palettes, bulk select) are read through the game's own persona set
  (newcomer, 100-hour veteran, critic, picky player, easily bored player, one-hand mobile, completionist).
- Where a rule clashes with `CLAUDE.md`, `CLAUDE.md` wins: calm dark navy tone, no `backdrop-blur`, no CSS `zoom`, no
  `transition-all`, no explanatory banners in game screens (details go in the guide modal or a small `?` tooltip).

## What Road To Treble takes from it

| ui-craft rule | Road To Treble use |
|---|---|
| Duration scale: ~120 ms hover/press, ~200 ms small UI, ~280 ms modal, exits faster than entries (`motion.md`) | Modal / sheet / tab transitions use transform + opacity only, within that scale; press feedback is a short `active:` scale or translate. |
| `transition: all` is a finding; animate `transform` / `opacity` only (`motion.md`) | Already a project guardrail (`transition-all` banned); new transitions list their properties. |
| `prefers-reduced-motion` must be honoured (`motion.md`, `accessibility.md`) | Global reduced-motion rule in `src/index.css` collapses UI animation. |
| Ten finishing passes: hierarchy, type, surfaces, spacing, icons, states, motion, copy, pixels, numbers (`finish-bar.md`) | Screen-by-screen audit checklist for the all-mode UI review; tabular numerals on scores, tables and stats. |
| Empty / loading / error states designed, never defaulted (`state-design.md`) | Empty lists (news, transfers, HoF, ranking) show one line and at most one action. |
| Copy: say what happens, one verb per action, no filler (`copy.md`) | Korean UI copy keeps button verbs consistent and uses `josa()` for particles; no AI / bot / file names in game text. |
| Persona walkthroughs (`personas.md`) | Mapped onto the game's seven personas above for every mode. |
