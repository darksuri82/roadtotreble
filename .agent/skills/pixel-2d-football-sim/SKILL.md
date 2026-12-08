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

1. **Single-Strip Offscreen Prebaking (`612×80` per player, plus `48×12` ball strip) & 18-State Action Contract:**
   - Bake each match player **once** on appearance/kit init into a single `612×80` offscreen `HTMLCanvasElement` strip (17 base frames × `36×40` cells, `cx = 18`, `footY = 36`; Row `0`: right, Row `1`: pre-mirrored left -> zero runtime `ctx.scale(-1, 1)` overhead).
   - **18-State Action Contract (`PITCH_SPRITE_ACTIONS`):** `idle`, `jog`, `sprint`, `dribble_run`, `shield_scan`, `jockey_defend`, `call_for_ball`, `pass_kick`, `power_kick`, `skill_spin`, `skill_feint`, `skill_stepover`, `duel_clash`, `slide_tackle`, `header_jump`, `gk_ready`, `gk_dive`, `celebrate`.
   - In `v12.28.0`, all 18 actions map cleanly via `PITCH_ACTION_TO_BASE_POSE` onto the 17-frame `612×80` strip with differentiated `effectiveHz` / stride cadence (readying a clean seam for `v12.29.0` full proportions/art redesign).
   - Prebake the classic `12×12` 4-frame rotating pixel football once into a `48×12` offscreen strip (`bakePixelBallStrip`).
   - All 8 skill moves, 8+1 shot styles, and physical body-clash duels map cleanly onto the 18-state contract paired with `fxCue`, `ball.spinZ/spinY/wobbleAmp/z`, and `activeCallout` metadata (zero per-frame `PixelGrid` allocations).
2. **Live-Substitution Cache Key Invariant:**
   - Key sprite caches strictly by `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}` — **NEVER** by static lineup slot index (`0..10`).
   - Reason: `syncPitchSimConfig` hot-swaps `agent.profile.playerId` in place during 2nd-half live substitutions without changing `simSessionKey`.
3. **Lifecycle Disposal:**
   - On `PitchMatch2D` unmount or session teardown, explicitly release every offscreen canvas (`canvas.width = 0; canvas.height = 0`) and clear `Map` caches (matching `pitchCacheCanvas` / `worldPitchCacheCanvas` cleanup).
4. **Fixed-Size FX Ring Buffer:**
   - Preallocate a bounded ring buffer (`max <= 48` particles) and bounded silhouette ghost slots (`12` slots, single `36×40` scratch tint canvas) for grass dust, skid marks, sparks, and skill/curler afterimages — zero per-frame array/object churn.
5. **1x / 2x / 4x Speed Eye-Comfort, World Scale (`960×624`), 3-Mode Camera & Hit-Stop Isolation:**
   - **11v11 Logical World (`960×624`, `880×560` turf + `40/32` apron padding):** Player height sits at `~6.5–7.2%` of turf height (`PLAYER_SPRITE_SCALE_MULT = 1.12` on `34px` M-tier over `560px` turf).
   - **3-Mode Broadcast Toggle (`wide_tv` default · `action_zoom` · `tactical`):**
     - `wide_tv` (default): `camScale` `1.42–1.52` (`1x`), widening to `1.30` on `long_switch`, tightening gently to `~1.68` (`<= 1.74`) on box/skill/set-piece actions.
     - `action_zoom`: `camScale` `1.95–2.10` (capped `<= 2.20`, eliminating over-zoom), `1.74` on `long_switch`.
     - `tactical`: full-pitch 22-disc classic view.
   - Keep Glenn Fiedler's fixed-timestep simulation (`FIXED_DT = 1/60`, `safetySteps < 20`) completely invariant across `1x`, `2x`, and `4x`.
   - **`1x` Render-Only Impact Hit-Stop (`35–55ms`) & Visual Skill Slow-Mo (`0.86x`):** Only modulate `frameDelta` accumulation at `1x` pixel views during heavy impacts (`hitStopRemaining`) or `activeSkillMove`/`shot_flight` (`0.86x` visual pace). Never alter `stepPitchSim` ticks at `2x`/`4x`.
   - Throttle **visual FX only** by `curSpeed`:
     - `1x`: Native animation cadence, hit-stop, pixel FX, silhouette ghosts, shot vignette, trauma shake active.
     - `2x`: 50% particle spawn rate, 50% shake trauma, no hit-stop, tighter camera `followRate` (`10.5`), sprite stride cadence capped at `<= 12 Hz`.
     - `4x`: Skip dust particles, skid marks, afterimages, shot radial vignette, hit-stop, and camera shake; widen `camScale` slightly (`1.32` in `wide_tv`, `1.68` in `action_zoom`) with fast follow (`14.0`); cap visual stride cadence at `<= 10 Hz`.

---

## 3. Tactical AI (*Juego de Posición* & *Delay–Cover–Balance*), Steering & Zero-Teleport 2.5D Physics

1. **4-Layer Separation of Concerns:**
   - Keep **Perceive** (pressures, lane safety, xT, backline X, front-blocked checks) → **Decide** (Dave Mark Utility AI + 4-stage Carrier FSM + data-driven catalogs) → **Steer** (Craig Reynolds Arrive/Pursuit/Interpose + Buckland Support + 22-player Separation) → **Animate** (18-state `PitchSpriteAction` + `fxCue` + `facingAngle`) strictly decoupled across modules.
2. **Real-Football Tactical Principles (*Juego de Posición*, *Delay–Cover–Balance*, Buckland *Simple Soccer*, Reynolds *Steering*):**
   - ***Juego de Posición* (5-Lane Occupation & Draw-and-Release):** Attackers occupy distinct 5 vertical lanes (Left Wing `y<0.14`, Left Half-Space `0.24..0.36`, Central `0.44..0.56`, Right Half-Space `0.64..0.76`, Right Wing `y>0.86`). Carriers use a 4-stage `carrierPhase` FSM (`carry_space` → `check_and_shield` pause/scan `0.45–0.85s` when forward lane is blocked → `draw_and_release` to the freed teammate or calm U-shape backpass circulation → `engage_1v1` for `dri >= 82` / `iso_crack` isolation).
   - ***Delay–Cover–Balance* 3-Layer Defense:** Strictly `1` primary presser (`Delay / Jockey` holding goal-side at `0.052–0.068`, closing to `0.032` tackle only on triggers/gegenpress/1v1; max `2` pressers ONLY during 3s `gegenpress_swarm` or flank double-team), 2nd defender (`Cover` diagonally behind primary presser), 3rd defender (`Cover Shadow` blocking the primary forward pass lane), and remaining defenders (`Balance` weak-side compactness & CB `offside_trap_step`).
   - **Mat Buckland & Craig Reynolds Anti-Swarm Spacing:** `teamSepRadius = 0.088` for clean passing triangles; `oppSepRadius = 0.048` (relaxed to `0.032` during active tackle/duel contact).
3. **Data-Driven Registries & Strict Gating (Zero Arcade Spam / Zero `if-else` Sprawl):**
   - **`SKILL_MOVE_CATALOG` (8 moves, 3-Beat `0.56–0.76s` Ball-Foot Choreography):** `marseille_turn` (`0.68s`, `dri>=84`), `phantom_dribble` (`0.58s`, `dri>=83`), `elastico` (`0.62s`, `dri>=87`), `stepover_burst` (`0.66s`, `dri>=80 && phy>=78`, `skill_stepover`), `body_feint_drop` (`0.56s`, `dri>=82 && pas>=80`), `cruyff_turn` (`0.66s`, `dri>=82`, fake `power_kick` -> `skill_spin`), `nutmeg_poke` (`0.60s`, `dri>=85`, ball passes through defender ahead of curved run), `sombrero_flick` (`0.76s`, `dri>=88`, `z=0.68` parabola over defender). Every move executes Setup (`0–22%`) → Independent Ball-Foot Choreography (`22–74%`) → Acceleration Exit (`74–100%`) plus wrong-footed defender stumble (`wrongFootedTimer`).
   - **`SHOT_STYLE_CATALOG` (8+1 shots):** `finesse_curler`, `trivela_curler` (`sho>=82 && pas>=82`), `power_drive`, `knuckleball` (22m+, `sho>=85`, late drop + wobble), `chip_lob`, `low_driven`, `first_time_volley`, `power_header` (`aer>=82`), plus `gk_round_dribble` (`dri>=85`, 1v1 GK round). Map cleanly onto `power_kick` / `header_jump` / `skill_feint` + ball spin/wobble/z.
   - **`PASS_PATTERN_CATALOG` (7 patterns):** `one_two_wall`, `third_man_run`, `la_pausa` (`pas>=85`/Regista, hold `0.50–0.90s`), `rondo_triangle` (rhythmic `0.22–0.38s` circulation — never 1x ping-pong), `diagonal_switch`, `through_ball_lead`, `cutback_and_early_cross`.
   - **IP / OOP Off-Ball Intentions:** IP (`overlap_run` vs `underlap_run`, `dummy_run`, `late_box_crash`, `lavolpiana_drop` `3-2 / 2-3`); OOP (`gegenpress_swarm` 3s counterpress, `cover_shadow`, `flank_double_team`, `offside_trap_step` unified CB line step).
4. **Utility AI Normalization & Hysteresis:**
   - Every consideration curve (`Linear`, `Quadratic`, `Sigmoid`, `Smoothstep`, `InverseLerp01`) MUST clamp outputs to `[0, 1]`. Mixing `[0..100]` with `[0..1]` breaks action weights.
   - Multiply factors using Dave Mark's compensation factor `Compensate(product, count)` so an exact `0` still vetoes while multi-factor actions are not penalized toward zero.
   - Add hysteresis inertia (`+0.05`) ONLY to strictly positive raw scores (never revive a vetoed action). For temperature-scaled softmax (`T ≈ 0.16`), subtract `maxScore` before `Math.exp()` to prevent float overflow.
5. **Steering, Support Persistence & Anti-Moonwalk:**
   - **Support Spot Persistence:** NEVER decay chosen Buckland support spots toward static `anchor` on non-evaluation frames. Hold the chosen spot with `+0.08` score hysteresis until anchor drift or staggered re-evaluation.
   - **Real Backline Alignment:** Enforce CB `lineDiscipline` and `offside_trap_step` against the shared `teamBacklineX` rather than `anchor.x`.
   - **Anti-Moonwalk:** Never let velocity oppose `heading` at 84% speed. Project/align velocity toward `heading` while running, maintain decoupled `facingAngle` vs `moveAngle` (jockey faces the ball within `0.14`), and enforce a `±18°` hysteresis deadband (`|cos(facingAngle)| > 0.309`) for left/right sprite flipping.
6. **Zero-Teleport Ball Physics, `1/60` Micro-Substepping & Director Sync:**
   - **Zero Teleport Invariant:** Outside `resetBallToSpot` (set-piece whistle staging and post-goal kickoff resets), NEVER snap `ball.x/y` in `launchBallFlight`, NEVER snap remote ownership on pass arrival (`recDist > 0.055` converts to loose ball) or loose-ball timeout (`dist < 0.035` required for touch pickup), NEVER force `ownerIdx` during Director `approach` (recover via press/steal or misplaced pass, then fly pass to actor), and NEVER snap `scorer.x = safeX` inside `triggerDirectorShot` (always carry/penetrate physically into `minShotDepth`).
   - Integrate ball motion in fixed `SUBSTEP = 1/60` micro-substeps inside `stepBallPhysics` so coarse `dt` calls (`0.05s`, `0.25s`) stay numerically identical and never diverge: horizontal velocity, `vz`, gravity `G`, bounce restitution (`e = 0.52`), grass friction, knuckleball wobble, and clamped Magnus acceleration (`ax = -k_M * spinZ * vy`, `ay = k_M * spinZ * vx`, `az = k_L * spinY * speedXY`; `|spin| <= MAX_SPIN`).
   - Separate side-spin (`spinZ` for `finesse_curler`/`trivela_curler`) from top/back-spin (`spinY` for `chip_lob` vs `power_drive`/`low_driven`).
   - During `state.director.stage === 'shot_flight'`, run iterative analytical guided ballistic solving so the ball hits `dirCue.shotEnd` within `< 0.002` at the exact `reveal` frame (and 1v1 `gk_round_dribble` converges cleanly to the goal cue).
7. **100% Determinism:**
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
