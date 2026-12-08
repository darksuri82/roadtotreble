---
name: pixel-2d-football-sim
description: >
  Project-specific engineering standard for Road To Treble's 2D pixel football simulation:
  tactical/utility AI, Reynolds steering, 2.5D Magnus ball physics, modular PlayerAppearance
  athletic pixel sprites (44x52 prebaked offscreen strips, 18 dedicated animations, 4-tone
  hue-shifted shading), 1280x624 multi-pass stadium shader compositor (pitchStadiumRenderer),
  TV broadcast look-ahead camera, 60fps Canvas 2D caching, and strict matchEngine
  balance/test-guardrail preservation. Use whenever modifying or extending pitchSimEngine,
  pitchTacticalAiEngine, pitchSkillBallPhysics, pitchPixelSprites, pitchStadiumRenderer,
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

## 1. Pixel-Art Visual Consistency, Hue-Shifted Shading & Shader Lighting Rules

1. **Crisp Nearest-Neighbor Only:**
   - Set `ctx.imageSmoothingEnabled = false` on **every** offscreen baking canvas (sprites, ball, stadium base & lightmaps) and display context whenever `'wide_tv'` or `'action_zoom'` pixel broadcast mode is active (reset safely if toggling back to vector `'tactical'` mode).
   - Apply CSS `image-rendering: pixelated` on pixel-mode canvases; never apply non-integer CSS `zoom`.
2. **Zero Mixels (Uniform Isotropic Pixel Grid):**
   - All world pixel sprites (`pitchPixelSprites.ts`), `14×14` rotating pixel football (`56×14` 4-frame strip), `1280×624` stadium layers (`pitchStadiumRenderer.ts`), and field FX share **one uniform logical pixel scale** (`camScale`, isotropic `scaleX === scaleY`).
   - Always snap world-projected sprite draw coordinates with `Math.round(dx)` and `Math.round(dy)`.
   - Never stretch sprites horizontally to match wide desktop canvas aspect ratios (`~2.64:1` at `lg+`); instead, let `camScale` widen/frame the pitch while keeping pixel density `1:1` across X and Y.
3. **Athletic `44×52` Proportions (`cx = 22`, `footY = 47`) & 1px Contour (`#141016`):**
   - Keep `clubhouseCharacterSprites.ts` (`28×36` chibi) completely untouched. Pitch athletes use `44×52` logical cells (~3.2–3.5 heads tall) with sculpted head/neck/shoulders, V-tapered torso, and separated upper-arm/forearm & thigh/knee/calf/boot joints.
   - Exact outer contour color is `OUTLINE = '#141016'`. Build frames on `PixelGrid(44, 52)` with selective dark internal limb-overlap seams and apply **one single 4-connected `applyOuterOutline('#141016')` pass *after* compositing body + head**. Never bake flat horizontal foot shadows inside sprite cells (handled by the unified 42° shadow pass).
4. **4-Tone Hue-Shifted Shading & Unified 42° Top-Left Key Light:**
   - Avoid muddy gray shade multiplication; construct 4-tone hue-shifted ramps for kits, skin, hair, and the `14×14` ball:
     - **Rim Highlight:** brightened and hue-shifted toward warm ivory/yellow (`#fff7d6`) along 42° top-left edges.
     - **Base Main:** club/appearance main albedo.
     - **Mid Shade:** darkened and shifted toward cool indigo (`#201c4a`) on lower-right limbs and far limbs.
     - **Deep Cool Shade:** deep navy-violet (`#151332`) for torso creases, neck undercuts, and selective internal limb borders.
   - Reuse 100% of existing appearance data (`resolvePlayerAppearance` / `getPlayerAppearanceVisualTokens`, `S/M/L` `topY` ordering `L < M < S` anchored at `footY = 47`, 6 skin tones, 14 hairstyles, 8 hair colors, 5 eye styles, `guardClubKitContrast`, GK clash guard `< 85`).
5. **Canvas 2D Multi-Pass Stadium Shading, Bayer Dithering & 2-Layer 3D Goals (`pitchStadiumRenderer.ts`):**
   - **Bayer 4×4 Ordered Dithering (`BAYER_4X4`):** Render deterministic crisp pixel turf wear around goalmouths, penalty spots, center spot, and touchlines without soft muddy gradients.
   - **Prebaked `1280×624` Static Base (`1200×560` turf, 16 mowed stripes, `2.14:1` FIFA `105×68m` ratios):** Includes outer apron, LED ad boards, home/away technical areas & dugouts, elliptical center circle/D-arcs, and wind-swept corner flags.
   - **Unified 42° Cast Shadows + Contact AO Pass:** Draw goal shadows, height/pose-aware 42° player cast shadows + tight foot contact AO ellipses (`rgba(8,16,12,0.42)`), and height-coupled Z-offset ball shadows on the turf before Y-Sorting.
   - **2-Layer 3D Pixel Goals:** Split rendering into `drawPixelGoalsBackLayer` (recess + rear net + ripple, drawn *before* Y-Sort) and `drawPixelGoalsFrontLayer` (front posts + crossbar + overhang, drawn *after* Y-Sort) so players/balls physically enter inside the net.
   - **Prebaked Multi-Pass Lighting Compositor:** Apply prebaked `1280×624` `multiply` edge/stand shading vignette + `screen` 4-corner floodlight glow cones (themed for `'none'`, `'cup_final'`, `'ucl_final'`, and `isBigMatch`; skipped at `4x` speed).
6. **Y-Depth Sorting:**
   - In `'wide_tv'` and `'action_zoom'` modes, sort all 22 players AND the ball (using ground `by` before Z-lift) in ascending foot-Y order every frame so foreground boots/legs cleanly occlude background torsos.

---

## 2. 60fps Offscreen Prebaking, 18 Dedicated Animations & Speed-Tier Rules

1. **Single-Strip Offscreen Prebaking (`1980×104` per player, plus `56×14` ball strip) & 18 Dedicated Action Ranges:**
   - Bake each match player **once** on appearance/kit init into a single `1980×104` offscreen `HTMLCanvasElement` strip (`45` dedicated frames × `44×52` cells, `cx = 22`, `footY = 47`; Row `0`: right, Row `1`: pre-mirrored left -> zero runtime `ctx.scale(-1, 1)` transform overhead).
   - **18 Disjoint Dedicated Actions (`PITCH_SPRITE_ACTIONS`, ZERO shared base-pose reuse):**
     - `idle` (2f: `0..1`), `jog` (4f: `2..5`), `sprint` (4f: `6..9`, 20° forward lean), `dribble_run` (4f: `10..13`, low COG + ball-touch sync via `dribbleTouchPhase`), `shield_scan` (2f: `14..15`, arm-bar shield + scan), `jockey_defend` (2f: `16..17`, low wide crouch), `call_for_ball` (2f: `18..19`, pointing off-ball call), `pass_kick` (2f: `20..21`), `power_kick` (3f: `22..24`), `skill_spin` (4f: `25..28`, 4-angle `side → back → side_left → front` synced to `activeSkillMove.spinPhase`), `skill_feint` (2f: `29..30`, drop → counter burst), `skill_stepover` (2f: `31..32`, alternating leg sweep), `duel_clash` (2f: `33..34`), `slide_tackle` (2f: `35..36`), `header_jump` (2f: `37..38`, airborne), `gk_ready` (2f: `39..40`), `gk_dive` (2f: `41..42`, launch → horizontal stretch), `celebrate` (2f: `43..44`, front roar → victory spread).
   - Prebake the `14×14` 4-frame rotating pixel football (4-tone spherical hue-shift + pentagon panels + `#141016` outline) into a `56×14` offscreen strip (`bakePixelBallStrip`).
2. **Live-Substitution Cache Key Invariant:**
   - Key sprite caches strictly by `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}` — **NEVER** by static lineup slot index (`0..10`).
   - Reason: `syncPitchSimConfig` hot-swaps `agent.profile.playerId` in place during 2nd-half live substitutions without changing `simSessionKey`.
3. **Lifecycle Disposal:**
   - On `PitchMatch2D` unmount or session teardown, explicitly release every offscreen canvas (`canvas.width = 0; canvas.height = 0`) across `spriteCache.dispose()`, `pixelBallStrip.dispose()`, `stadiumRenderer.dispose()`, `tintScratchCanvas`, and `pitchCacheCanvas`.
4. **Fixed-Size FX Ring Buffer, `44×52` Silhouette Afterimages & `1x` Skill Guides:**
   - Preallocate a bounded `48`-slot `PitchFxPool` (all 12 active `PITCH_FX_CUE_IDS` + `skid_mark`/`dust_burst`; no blurry rectangle `ghost` boxes) plus a `12`-slot `44×52` `source-in` silhouette afterimage buffer (`tintScratchCanvas` `44×52`) and restrained `1x`-only `0.45s` ground skill trajectory guides.
5. **1x / 2x / 4x Speed Eye-Comfort, World Scale (`1280×624`), 3-Mode Camera & Hit-Stop Isolation:**
   - **11v11 Logical World (`1280×624`, `1200×560` turf = `2.14:1` + `40/32` apron padding):** `PLAYER_SPRITE_SCALE_MULT = 0.98` renders `S/M/L` players at `~37–43` world px (`6.8–7.6%` of `560px` turf height) with zero crowding.
   - **3-Mode Broadcast Toggle (`wide_tv` default · `action_zoom` · `tactical`):**
     - `wide_tv` (default): `camScale` `1.16` (`1x`), `1.02` (`long_switch`), `1.28` (`isBoxAction`), `1.10` (`2x`), `1.06` (`4x`).
     - `action_zoom`: `camScale` `1.64` (`1x`), `1.48` (`long_switch`), `1.72` (`isBoxAction`), `1.56` (`2x`), `1.42` (`4x`).
     - `tactical`: full-pitch 22-disc classic view.
   - Keep Glenn Fiedler's fixed-timestep simulation (`FIXED_DT = 1/60`, `safetySteps < 20`) completely invariant across `1x`, `2x`, and `4x`.
   - **`1x` Render-Only Impact Hit-Stop (`35–55ms`) & Visual Skill Slow-Mo (`0.86x`):** Only modulate `frameDelta` accumulation at `1x` pixel views during heavy impacts (`hitStopRemaining`) or `activeSkillMove`/`shot_flight` (`0.86x` visual pace). Never alter `stepPitchSim` ticks at `2x`/`4x`.
   - Throttle **visual FX only** by `curSpeed`:
     - `1x`: Native animation cadence, hit-stop, pixel FX, skill trajectory guides, `44×52` silhouette ghosts, full shadows & lightmap compositor, shot vignette, trauma shake active.
     - `2x`: 50% particle spawn rate, reduced silhouette ghosts & lightmap screen intensity, 50% shake trauma, no hit-stop or skill guides, tighter camera `followRate` (`10.5`), sprite stride cadence capped at `<= 12 Hz`.
     - `4x`: Skip dust particles, skid marks, afterimages, skill guides, directional cast shadows, lightmap compositor, shot radial vignette, hit-stop, and camera shake; widen `camScale` (`1.06` in `wide_tv`, `1.42` in `action_zoom`) with fast follow (`14.0`); cap visual stride cadence at `<= 10 Hz`.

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
