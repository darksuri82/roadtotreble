# Source

- Repository: https://github.com/dickwu/apple-design-skill (fork with web additions, see `NOTICE.md`)
- Commit: `eb3fb3a0dccdd957c53a48a28c258cd9163d942b`
- License: MIT (see `LICENSE` in this folder, Copyright (c) 2026 Peilin Wu)
- Installed: 2026-12-20 for Road To Treble `v12.88.0`

Copied unmodified: `SKILL.md`, `LICENSE`, `NOTICE.md`, `references/code-audit.md`.

Not copied on purpose: `references/hig/` (Apple's own guideline text, which the MIT License does not cover — see
`NOTICE.md`), `scripts/`, `assets/`, `evals/`, `plugin/` and the other references. Paths that `SKILL.md` or
`code-audit.md` point to under `references/hig/` are therefore absent here; read them on developer.apple.com if needed.

## Scope in Road To Treble

- Reference only. Nothing is imported, bundled or run, and no npm dependency is added.
- The game is a web app (React + Vite on GitHub Pages), so only the platform-neutral parts apply: the eight principles,
  Lens 1 (accessibility), Lens 3 (visual craft), Lens 4 (interaction) and Lens 5 (writing). Lens 2's iOS / macOS
  conventions (menu bar, Liquid Glass, settings windows) do not apply.
- `CLAUDE.md` overrides it: dark navy only (no light-mode work), no blur materials, no CSS `zoom`.

## What Road To Treble takes from it

| Rule | Road To Treble use |
|---|---|
| Touch targets: 44 × 44 pt default, 28 × 28 pt minimum; spacing between controls counts (Lens 1) | One-hand mobile pass at 360 px: icon buttons and close buttons checked against the 28 px floor. |
| Contrast 4.5 : 1 for body text, 3 : 1 for large / bold (Lens 1) | Muted slate text on navy panels sampled from the real Tailwind values, not guessed from screenshots. |
| Nothing conveyed by colour alone; icon-only controls carry a label (Lens 1) | Audit check: icon buttons carry an `aria-label` (`닫기` on every modal close); results shown by colour also carry text (승 / 무 / 패, W / D / L). |
| Modal views have an obvious way out and one short task (Lens 4) | Audit check: `.modal-backdrop > .modal-panel` with a labelled close button; Esc closes where closing is safe. |
| Every label says what happens; one action keeps one name through a flow (Lens 5) | Audit check: match-flow buttons keep the same verbs across the 2D broadcast, the stream mode and the summary. |
| "Is the boldness spent in one place?" (craft lens) | One accent per screen (the primary action); the rest stays slate / navy. |
