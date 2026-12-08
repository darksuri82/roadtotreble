---
name: pixel-2d-football-sim
description: >
  Project-specific engineering standard for Road To Treble's 2D pixel football simulation:
  tactical/utility AI, Reynolds steering, 2.5D Magnus ball physics, modular PlayerAppearance
  pixel sprites (36x40 prebaked offscreen strips), TV broadcast look-ahead camera, 60fps Canvas 2D
  caching, and strict matchEngine balance/test-guardrail preservation. Use whenever modifying or
  extending pitchSimEngine, pitchTacticalAiEngine, pitchSkillBallPhysics, pitchPixelSprites,
  pitchCameraEngine, PitchMatch2D, or LiveMatchBroadcast.
---

# Pixel 2D Football Simulation Standard (Road To Treble)

This skill defines the non-negotiable engineering, visual, physics, and compatibility rules for Road To Treble's 2D tactical match simulation and pixel broadcast renderer (`src/engine/pitch*.ts`, `src/components/league/PitchMatch2D.tsx`, `src/components/league/LiveMatchBroadcast.tsx`).

Companion discipline skills installed in this workspace:
- `game-ai` (Perceive → Decide → Steer → Animate layering, Steering, Spatial Hash)
- `ai-behavior-trees-utility-ai` (Normalized `[0..1]` curves, `Compensate`, hysteresis, softmax)
- `camera-systems` (`1 - exp(-rate * dt)` damping, deadzone, look-ahead easing, bounds clamping)
- `physics-tuning` (Fixed timestep + render interpolation, speed cap, restitution/drag)
- `game-feel` (Post-follow decaying `trauma^2` camera shake, `1x` render-only hit-stop isolation)
- `create-game-assets` (Zero-drift pixel grid, 3-distance readability, unified `#141016` contour & palette roles)

---

## 1. Pixel-Art Visual Consistency Rules (No Mixels & Chibi DNA Reuse)

1. **Crisp Nearest-Neighbor Only:**
   - Set `ctx.imageSmoothingEnabled = false` on **every** offscreen baking canvas and display context whenever `'tv_pixel'` view mode is active (reset safely if toggling back to vector `'tactical'` mode).
   - Apply CSS `image-rendering: pixelated` on pixel-mode canvases; never apply non-integer CSS `zoom`.
2. **Zero Mixels (Uniform Isotropic Pixel Grid):**
   - All world pixel sprites (`pitchPixelSprites.ts`), `12×12` rotating pixel football (`48×12` 4-frame strip), and field FX share **one uniform logical pixel scale** (`camScale`, isotropic `scaleX === scaleY`).
   - Always snap world-projected sprite draw coordinates with `Math.round(dx)` and `Math.round(dy)`.
   - Never stretch sprites horizontally to match wide desktop canvas aspect ratios (`~2.64:1` at `lg+`); instead, let `camScale` widen/frame the pitch while keeping pixel density `1:1` across X and Y.
3. **1px Contour Standard (`#141016`):**
   - Exact outline color is `OUTLINE = '#141016'` (matching `src/engine/clubhouseCharacterSprites.ts` and `src/components/common/PixelManagerAvatar.tsx`).
   - Build frames using horizontal `span()` scanline sculpting on an integer `PixelGrid` and apply **one single 4-connected `applyOuterOutline('#141016')` pass *after* compositing the body pose and the `headAnchor(x, y)` head**. Never outline body and head separately (causes neck seam cuts and double borders).
4. **3-Tone Palettes, Height Tiers & Contrast Guard:**
   - Reuse existing project appearance sources — never invent parallel appearance schemas:
     - `PLAYER_SKIN_PALETTES` (6 skin tones), `PLAYER_HAIR_COLOR_PALETTES` (8 hair colors incl. `dyed_highlight`), `PLAYER_HAIR_STYLE_IDS` (14 styles), `PLAYER_EYE_STYLE_IDS` (5 styles), and `PLAYER_HEIGHT_PIXEL_METRICS` (`S=31px`, `M=34px`, `L=36px` crown-to-foot anchored at `footY=36`) from `src/types/appearance.ts`.
     - `resolvePlayerAppearance(player)` and `getPlayerAppearanceVisualTokens(appearance)` from `src/engine/playerAppearanceEngine.ts`.
     - `shadeHex(hex, factor)` / `mixHex` from `src/engine/clubhousePixelAtlas.ts`.
     - `guardClubKitContrast(primary, secondary)` from `src/components/common/PixelManagerAvatar.tsx` plus clash-guarded away/GK palettes (`colorDistance < 85`).
5. **Y-Depth Sorting:**
   - In `'tv_pixel'` mode, sort all 22 players AND the ball (using ground `by` before Z-lift) in ascending foot-Y order every frame so foreground boots/legs cleanly occlude background torsos.

---

## 2. 60fps Offscreen Prebaking & Speed-Tier Rules

1. **Single-Strip Offscreen Prebaking (`612×80` per player, plus `48×12` ball strip):**
   - Bake each match player **once** on appearance/kit init into a single `612×80` offscreen `HTMLCanvasElement` strip:
     - 17 frames across 10 action poses × `36×40` cells (`cx = 18`, `footY = 36`): `idle(2)`, `run(4)`, `kick(2)`, `slide_tackle(1)`, `header_jump(1)`, `gk_dive(1)`, `skill_spin(2)`, `skill_feint(1)`, `celebrate(1)`, `duel_clash(2)`.
     - Row `0` (`y = 0`): facing right; Row `1` (`y = 40`): pre-mirrored facing left -> **zero runtime `ctx.scale(-1, 1)` transform overhead**.
   - Prebake the classic `12×12` 4-frame rotating pixel football once into a `48×12` offscreen strip (`bakePixelBallStrip`).
   - All 8 skill moves, 8+1 shot styles, and physical body-clash duels MUST map cleanly onto these 10 poses paired with unified `fxCue`, `ball.spinZ/spinY/wobbleAmp/z`, and `activeCallout` metadata (zero sprite explosion).
   - Target budget: **zero per-frame `PixelGrid` allocations**.
2. **Live-Substitution Cache Key Invariant:**
   - Key sprite caches strictly by `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}` — **NEVER** by static lineup slot index (`0..10`).
   - Reason: `syncPitchSimConfig` hot-swaps `agent.profile.playerId` in place during 2nd-half live substitutions without changing `simSessionKey`.
3. **Lifecycle Disposal:**
   - On `PitchMatch2D` unmount or session teardown, explicitly release every offscreen canvas (`canvas.width = 0; canvas.height = 0`) and clear `Map` caches (matching `pitchCacheCanvas` cleanup).
4. **Fixed-Size FX Ring Buffer:**
   - Preallocate a bounded ring buffer (`max <= 48` particles) and bounded silhouette ghost slots (`12` slots, single `36×40` scratch tint canvas) for grass dust, skid marks, sparks, and skill/curler afterimages — zero per-frame array/object churn.
5. **1x / 2x / 4x Speed Eye-Comfort & Hit-Stop Isolation Rules:**
   - Keep Glenn Fiedler's fixed-timestep simulation (`FIXED_DT = 1/60`, `safetySteps < 20`) completely invariant across `1x`, `2x`, and `4x`.
   - **`1x` Render-Only Impact Hit-Stop (`35–55ms`):** Only pause accumulation of `frameDelta` into `accumulatorRef` in `PitchMatch2D.tsx` at `1x` speed during heavy shot/woodwork/goal impacts while camera trauma continues decaying in real time. Never alter `stepPitchSim` ticks or hit-stop at `2x`/`4x`.
   - Throttle **visual FX only** by `curSpeed`:
     - `1x`: Native animation cadence, hit-stop, all pixel FX, silhouette ghosts, shot vignette, trauma shake active.
     - `2x`: 50% particle spawn rate, 50% shake trauma, no hit-stop, tighter camera `followRate` (`10.5`), sprite stride cadence capped at `<= 12 Hz`.
     - `4x`: Skip dust particles, skid marks, afterimages, shot radial vignette, hit-stop, and camera shake; widen `camScale` slightly (`1.80`) with fast follow (`14.0`); cap visual stride cadence at `<= 10 Hz` to prevent flicker/strobing.

---

## 3. Tactical AI, Data-Driven Catalogs, Steering & 2.5D Ball Physics Rules

1. **4-Layer Separation of Concerns:**
   - Keep **Perceive** (pressures, lane safety, xT, backline X) → **Decide** (Dave Mark Utility AI + data-driven catalogs) → **Steer** (Craig Reynolds Arrive/Pursuit/Interpose + 22-player Separation) → **Animate** (9 sprite poses + `fxCue` + `facingAngle`) strictly decoupled across modules.
2. **Data-Driven Registries & Strict Gating (Zero Arcade Spam / Zero `if-else` Sprawl):**
   - **`SKILL_MOVE_CATALOG` (8 moves):** `marseille_turn` (`dri>=84`), `phantom_dribble` (`dri>=83`), `elastico` (`dri>=87`), `stepover_burst` (`dri>=80 && phy>=78`), `body_feint_drop` (`dri>=82 && pas>=80`), `cruyff_turn` (`dri>=82`), `nutmeg_poke` (`dri>=85`), `sombrero_flick` (`dri>=88`). Every move enforces stat/playstyle/zone gates, personal (`>=6s`) & team (`>=2.5s`) cooldowns, defender `def`/`phy` duel check, and maps to `skill_spin` or `skill_feint` + `fxCue`.
   - **`SHOT_STYLE_CATALOG` (8+1 shots):** `finesse_curler`, `trivela_curler` (`sho>=82 && pas>=82`), `power_drive`, `knuckleball` (22m+, `sho>=85`, late drop + wobble), `chip_lob`, `low_driven`, `first_time_volley`, `power_header` (`aer>=82`), plus `gk_round_dribble` (`dri>=85`, 1v1 GK round). Map cleanly onto `kick` / `header_jump` / `skill_feint` + ball spin/wobble/z.
   - **`PASS_PATTERN_CATALOG` (7 patterns):** `one_two_wall`, `third_man_run`, `la_pausa` (`pas>=85`/Regista, hold `0.50–0.90s`), `rondo_triangle` (rhythmic `0.22–0.38s` circulation — never 1x ping-pong), `diagonal_switch`, `through_ball_lead`, `cutback_and_early_cross`.
   - **IP / OOP Off-Ball Intentions:** IP (`overlap_run` vs `underlap_run`, `dummy_run`, `late_box_crash`, `lavolpiana_drop` `3-2 / 2-3`); OOP (`gegenpress_swarm` 3s counterpress, `cover_shadow`, `flank_double_team`, `offside_trap_step` unified CB line step).
3. **Utility AI Normalization & Hysteresis:**
   - Every consideration curve (`Linear`, `Quadratic`, `Sigmoid`, `Smoothstep`, `InverseLerp01`) MUST clamp outputs to `[0, 1]`. Mixing `[0..100]` with `[0..1]` breaks action weights.
   - Multiply factors using Dave Mark's compensation factor `Compensate(product, count)` so an exact `0` still vetoes while multi-factor actions are not penalized toward zero.
   - Add hysteresis inertia (`+0.05`) ONLY to strictly positive raw scores (never revive a vetoed action). For temperature-scaled softmax (`T ≈ 0.16`), subtract `maxScore` before `Math.exp()` to prevent float overflow.
4. **Steering, Support Persistence & Anti-Moonwalk:**
   - **Support Spot Persistence:** NEVER decay chosen Buckland support spots toward static `anchor` on non-evaluation frames (fixes the `lerp(target, anchor, 0.14)` collapse bug). Hold the chosen spot with `+0.08` score hysteresis until anchor drift or staggered re-evaluation.
   - **Real Backline Alignment:** Enforce CB `lineDiscipline` and `offside_trap_step` against the shared `teamBacklineX` rather than `anchor.x` (no-op bug).
   - **22-Player Separation:** Apply teammate separation (`r = 0.062`) AND opponent soft body-block separation (`r = 0.036`, weighted by `attrs.phy`, relaxed during active tackle contact).
   - **Anti-Moonwalk:** Never let velocity oppose `heading` at 84% speed. Project/align velocity toward `heading` while running, maintain decoupled `facingAngle` vs `moveAngle` (jockey faces the ball within `0.14`), and enforce a `±18°` hysteresis deadband (`|cos(facingAngle)| > 0.30`) for left/right sprite flipping.
5. **2.5D Magnus Ball Physics, `1/60` Micro-Substepping & Director Sync:**
   - Integrate ball motion in fixed `SUBSTEP = 1/60` micro-substeps inside `stepBallPhysics` so coarse `dt` calls (`0.05s`, `0.25s`) stay numerically identical and never diverge: horizontal velocity, `vz`, gravity `G`, bounce restitution (`e = 0.52`), grass friction, knuckleball wobble, and clamped Magnus acceleration (`ax = -k_M * spinZ * vy`, `ay = k_M * spinZ * vx`, `az = k_L * spinY * speedXY`; `|spin| <= MAX_SPIN`).
   - Separate side-spin (`spinZ` for `finesse_curler`/`trivela_curler`) from top/back-spin (`spinY` for `chip_lob` vs `power_drive`/`low_driven`).
   - During `state.director.stage === 'shot_flight'`, run iterative analytical guided ballistic solving so the ball hits `dirCue.shotEnd` within `< 0.002` at the exact `reveal` frame (and 1v1 `gk_round_dribble` converges cleanly to the goal cue).
6. **100% Determinism:**
   - Every random choice MUST call `nextSimRng(state)` (Mulberry32). Never call `Math.random()` anywhere in simulation or physics code.

---

## 4. `matchEngine` Win-Rate & Goal Balance Preservation Rules

1. **One-Way Authority Boundary:**
   - `src/engine/matchEngine.ts` has zero dependency on `pitchSimEngine.ts` and remains the sole authority for match results, goal counts, win rates, possession/shot/xG targets, and `MatchEvent[]` timelines.
2. **No Unscheduled Official Goals:**
   - All open-play shots (`finesse_curler`, `trivela_curler`, `power_drive`, `knuckleball`, `chip_lob`, `low_driven`, `first_time_volley`, `power_header`, box finishes) and all 8 1v1 skill moves + `gk_round_dribble` outside an official Director goal cue MUST always resolve with `isGoal: false` (GK save / defender block / woodwork / near-miss) and respect `recordLiveShotEvent` caps & `v1143Pitch2dGoalSync.test.ts`.
   - `homeGoalsLive` / `awayGoalsLive` mutate **only** at `stepDirectorCue` `shot_flight -> reveal` when `dirCue.outcome === 'goal'`.
3. **Parity & Telemetry Preservation:**
   - Preserve exact `1x : 2x : 4x` state parity (`stepPitchSim` ticks identically regardless of render speed).
   - Preserve all `PitchSimState.stats` counters (`passesAttempted`, `passesCompleted`, `recycles`, `switches`, `thirdManRuns`, `interceptions`, `dribbles`, `longRangeBackpassesBlocked`, `returnPasses*`, `crosses*`, `touchesBySlot*`, `passesBySlot*`, `holdTime*`) asserted by existing regression tests.

---

## 5. Repository TypeScript, React & Test Guardrails

1. **TypeScript Compiler Strictness (`tsconfig.app.json`):**
   - `verbatimModuleSyntax`: always use `import type` for type-only imports.
   - `erasableSyntaxOnly`: NO TypeScript `enum` or constructor parameter properties; use `as const` unions.
   - `noUnusedLocals` & `noUnusedParameters`: zero unused symbols.
2. **CRITICAL SOURCE-SCAN TEST GUARDRAIL (`src/__tests__/v1213PlayerTacticsUi.test.ts`):**
   - Automated tests scan raw source text of `PitchMatch2D.tsx` and `LiveMatchBroadcast.tsx` and **FAIL** if either file contains the literal substrings `backdrop-blur` OR `zoom:` (even inside comments or JS object keys such as `{ zoom: 2 }`).
   - **Rule:** Never write `backdrop-blur` or `zoom:` in `PitchMatch2D.tsx` or `LiveMatchBroadcast.tsx`. Name camera scale properties `camScale` or `zoomFactor`, and use solid/translucent RGBA backgrounds (`rgba(9, 13, 22, 0.72)`) for the tactical radar minimap.
3. **Preserved Broadcast Symbols & Isolation:**
   - Keep `agent.profile.isFocalPoint` (ground gold ring) and `resolveDisplayPhaseLabel` intact inside `PitchMatch2D.tsx`.
   - Respect `mandatoryLive2D` spotlight lock, `override` multiplayer broadcast isolation, `360px` mobile single-screen layout (`no nested 100vh`), and concise UI minimalism (no verbose banners/hints).
