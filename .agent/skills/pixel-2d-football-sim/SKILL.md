---
name: pixel-2d-football-sim
description: >
  Project-specific engineering standard for Road To Treble's 2D pixel football simulation:
  tactical/utility AI, Reynolds steering, touch-impulse 2.5D ball physics (no magnet lerp),
  modular PlayerAppearance 52x52 2.2-head SD sprites drawn by a 3D-lite capsule-limb rig
  (pitchSdSpriteRig, 107 prebaked frames, 19 dedicated animations incl. throw_in, bright-kit cool-slate shading,
  match kit clash guard), contact-only saves/blocks/interceptions, earned set pieces and line restarts (pitchRestartEngine),
  1280x624 sunlit stadium compositor with live crowd/flags/net spring (pitchStadiumRenderer),
  TV broadcast look-ahead camera, 60fps Canvas 2D caching, and strict
  matchEngine balance/test-guardrail preservation. Use whenever modifying or extending
  pitchSimEngine, pitchTacticalAiEngine, pitchSkillBallPhysics, pitchPixelSprites,
  pitchSdSpriteRig, pitchStadiumRenderer, pitchCameraEngine, PitchMatch2D, or LiveMatchBroadcast.
---

# Pixel 2D Football Simulation Standard (Road To Treble)

This skill defines the non-negotiable engineering, visual, physics, and compatibility rules for Road To Treble's 2D tactical match simulation and pixel broadcast renderer (`src/engine/pitch*.ts`, `src/components/league/PitchMatch2D.tsx`, `src/components/league/LiveMatchBroadcast.tsx`).

Companion discipline skills installed in this workspace (`.agents/skills/`):
- `game-ai` (Perceive → Decide → Steer → Animate layering, Steering, Spatial Hash)
- `ai-behavior-trees-utility-ai` (Normalized `[0..1]` curves, `Compensate`, hysteresis, softmax)
- `camera-systems` (`1 - exp(-rate * dt)` damping, deadzone, look-ahead easing, bounds clamping)
- `physics-tuning` (Fixed timestep + render interpolation, speed cap, restitution/drag)
- `game-feel` (Post-follow decaying `trauma^2` camera shake, `1x` render-only hit-stop isolation)
- `create-game-assets` (Zero-drift pixel grid, 3-distance readability, unified `#1e1a26` contour & palette roles)

---

## 1. Pixel-Art Visual Consistency, Hue-Shifted Shading & Shader Lighting Rules

1. **Crisp Nearest-Neighbor Only:**
   - Set `ctx.imageSmoothingEnabled = false` on **every** offscreen baking canvas (sprites, ball, stadium base & lightmaps) and display context whenever `'wide_tv'` or `'action_zoom'` pixel broadcast mode is active (reset safely if toggling back to vector `'tactical'` mode).
   - Apply CSS `image-rendering: pixelated` on pixel-mode canvases; never apply non-integer CSS `zoom`.
2. **Zero Mixels (Uniform Isotropic Pixel Grid):**
   - All world pixel sprites (`pitchPixelSprites.ts`), `14×14` rotating pixel football (`56×14` 4-frame strip), `1280×624` stadium layers (`pitchStadiumRenderer.ts`), and field FX share **one uniform logical pixel scale** (`camScale`, isotropic `scaleX === scaleY`).
   - Always snap world-projected sprite draw coordinates with `Math.round(dx)` and `Math.round(dy)`.
   - Never stretch sprites horizontally to match wide desktop canvas aspect ratios (`~2.64:1` at `lg+`); instead, let `camScale` widen/frame the pitch while keeping pixel density `1:1` across X and Y.
3. **`52×52` Golden-Balance 2.2-Head SD Proportions (`cx = 26`, `footY = 47`), 3D-lite Rig & 1px Contour (`#1e1a26`) (`v12.31.0`):**
   - Keep `clubhouseCharacterSprites.ts` (`28×36` chibi) completely untouched. Pitch players are drawn by `pitchSdSpriteRig.ts`: an FK pose (`SdPose`: yaw, hip/knee, shoulder/elbow, head yaw/tilt, `air`) → `computePoseAnchors` → **rounded capsule limbs** (interpolated radius, bulged z, cel-shaded) + sphere-mapped head (14 hair styles × 5 eye styles) rasterized through a z-buffer. NEVER fall back to 1–2px stick limbs (`paintLimbSegment` was removed).
   - Height tiers `SD_TIER_METRICS` `S ≈ 36 / M ≈ 39 / L ≈ 42px` keep head-top order `L < M < S`. Grounded frames keep the sole on `footY = 47 ± 1`; only `header_jump`, `gk_dive` and `celebrate` frames may be airborne (`PitchSpriteFrameSpec.airborne`).
   - Exact outer contour color is `SD_SPRITE_OUTLINE = '#1e1a26'`, applied once with `applyOuterOutline` *after* compositing body + head + selective inner contours. Every frame must remain one connected figure (8-connected BFS) and never bake flat foot shadows inside sprite cells (handled by the unified 42° shadow pass).
4. **4-Tone Hue-Shifted Shading, Cool Slate Bright-Kit Ramp & Unified 42° Key Light:**
   - Avoid muddy gray shade multiplication; construct 4-tone hue-shifted ramps for kits, skin, hair, and the `14×14` ball:
     - **Standard Kits:** Warm ivory 42° rim highlight (`#fff7d6`) → base → cool indigo mid-shade → deep navy-violet deep shade.
     - **High-Luminance / White Kits (`computeHexLuminance >= 0.72`):** Pure white rim highlight → kit albedo → **cool slate-blue shade/deep ramp** (`resolvePitchKitPalette` `topShade`/`topDeep`) so bright kits never wash out.
   - Reuse 100% of existing appearance data (`resolvePlayerAppearance` / `getPlayerAppearanceVisualTokens`, `S/M/L` `topY` ordering `L < M < S` anchored at `footY = 47`, 6 skin tones, 14 hairstyles, 8 hair colors, 5 eye styles, `guardClubKitContrast`, GK clash guard `< 85`); `buildSdPaintPalette` bridges the tokens to rig ramps.
5. **Canvas 2D Luxury Stadium Compositor, Live Details & 3D Diamond-Mesh Goals (`pitchStadiumRenderer.ts`):**
   - **Prebaked `1280×624` Luxury Base (`1200×560` turf: sunlit emerald `#449a46`/`#3b8b3d` for regular matches, night floodlit tone kept for `ucl_final`/`cup_final`, 16 mowed stripes + 1px seam blend + cross-mow sheen, `2.14:1` FIFA `105×68m` ratios):** Includes top/bottom terraced pixel spectator crowd bands, chevron LED ad boards + 3px apron light spill, home/away dugouts with glass canopy/subs/standing manager/water tray, midline camera tripod, corner stewards, spare footballs, **3-tone Bayer 4×4 wear** (`wearDirtColor` / `wearMidColor` / `wearScuffColor`), chalk speckles, elliptical center circle/D-arcs, and corner flag bases.
   - **Live Stadium Details (`drawStadiumLiveDetails`, `1x`/`2x` active, `4x` static):** 4-frame corner flags (`resolveCornerFlagFrame`, `6.5Hz`, staggered per corner), a raised-arms crowd cheer wave (`isCrowdColumnCheering`) and `3..12` camera flashes (`resolveCrowdFlashCount`) driven by the caller's decaying `crowdExcitement` (goal `1.0`, save `0.8`, chance `0.6`), plus an LED board shimmer sweep.
   - **Unified 42° Cast Shadows + Contact AO Pass:** Draw goal shadows, height/pose-aware 42° player cast shadows + tight foot contact AO ellipses (`rgba(8,16,12,0.42)`), and height-coupled Z-offset ball shadows on the turf before Y-Sorting.
   - **2-Layer 3D Goals:** `drawPixelGoalsBackLayer` (recess + diagonal diamond-mesh lattice in 22 slices that bulge with a damped-spring `computeNetRippleOffset` centred on the shot's `goalRipple.impactY` + rear guy-ropes + ground anchor bar, drawn *before* Y-Sort) and `drawPixelGoalsFrontLayer` (2-tone metallic posts/crossbar + net drape overhang, drawn *after* Y-Sort).
   - **Prebaked Multi-Pass Lighting Compositor:** Balanced `1280×624` `multiply` edge/stand shading vignette + `screen` 4-corner floodlight glow cones (`1.0` at `1x`, `0.72` at `2x`, skipped at `4x`).
6. **Y-Depth Sorting & Real-Name Role Pill Badges (`PitchMatch2D.tsx`):**
   - Sort all 22 players AND the ball (using ground `by` before Z-lift) in ascending foot-Y order every frame.
   - Eliminate cryptic Korean micro-labels (`PITCH_ROLE_MICRO_LABELS` removed completely). Render dark pill real-name badges (`formatPitchPlayerShortName`, `resolvePitchRoleBadgeStyle`, `rgba(9, 13, 22, 0.76)` — zero `backdrop-blur`) below feet for ball carrier, `isFocalPoint` (gold `★`), and explicit `assignedRole` (3px role diamond dot + role border at `1x`/`2x`) with `+14px` Y-staggering overlap avoidance + subtle foot role ring and `PITCH_ROLE_FX_KINDS` micro-FX (`1.8s` per-agent cooldown).

---

## 2. 60fps Offscreen Prebaking, 19 Dedicated Animations (107 Frames) & Speed-Tier Rules

1. **Single-Strip Offscreen Prebaking (`5564×104` per player, plus `56×14` ball strip) & 19 Dedicated Action Ranges:**
   - Bake each match player **once** on appearance/kit init into a single `5564×104` offscreen `HTMLCanvasElement` strip (`107` dedicated frames × `52×52` cells, `cx = 26`, `footY = 47`; Row `0`: right, Row `1`: pre-mirrored left -> zero runtime `ctx.scale(-1, 1)` transform overhead).
   - **19 Disjoint Dedicated Actions (`PITCH_SPRITE_ACTIONS`, 107 Frames Total, poses in `SD_ACTION_POSES`):**
     - `idle` (4f: `0..3`), `jog` (8f: `4..11`), `sprint` (8f: `12..19`), `dribble_run` (8f: `20..27`, frame `0` = touch contact, synced via `dribbleTouchPhase`), `shield_scan` (4f: `28..31`, one stable head view — no head snap), `jockey_defend` (6f: `32..37`), `call_for_ball` (4f: `38..41`), `pass_kick` (4f: `42..45`), `power_kick` (6f: `46..51`), `skill_spin` (8f: `52..59`, 8 distinct yaws with back / side / front head views via `resolveSkillSpinFrame`), `skill_feint` (6f: `60..65`, plant → transfer/counter-lean → burst), `skill_stepover` (6f: `66..71`), `duel_clash` (4f: `72..75`), `slide_tackle` (5f: `76..80`), `header_jump` (5f: `81..85`, airborne), `gk_ready` (4f: `86..89`), `gk_dive` (6f: `90..95`, airborne then lying), `celebrate` (6f: `96..101`, jump), `throw_in` (5f: `102..106`, grounded two-handed overhead throw — a one-shot pose, never a kick pose).
   - No reused or 2-frame flicker frames: adjacent frames of an action must hash differently and the body centroid must not jump (`v1231SdSpritesAndRealBallPhysics.test.ts`).
   - Prebake the `14×14` 4-frame rotating pixel football into a `56×14` offscreen strip (`bakePixelBallStrip`).
2. **Live-Substitution Cache Key Invariant:**
   - Key sprite caches strictly by `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}` (plus `|${kitShorts}` when the match kit guard sets shorts) — **NEVER** by static lineup slot index (`0..10`).
   - **Match Kit Clash Guard (`v12.32.0`):** resolve kits once per match with `resolveMatchKitColors` (home keeps its primary). Away switches when the shirt distance is `< KIT_CLASH_MIN_PRIMARY_DISTANCE (125)` or both shirts are bright / both dark; a switched shirt keeps `>= 145` from the home shirt and `>= 115` from the grass reference `#449a46`, and the two teams' shorts must differ. The user side (`userSide`) is marked with a foot ring, a `▼` over the user's carrier, a kit bar on name pills and a HUD `MY` badge; name pills are placed carrier → focal → others with one Y-offset retry, then hidden on overlap.
3. **Lifecycle Disposal:**
   - On `PitchMatch2D` unmount or session teardown, explicitly release every offscreen canvas (`canvas.width = 0; canvas.height = 0`) across `spriteCache.dispose()`, `pixelBallStrip.dispose()`, `stadiumRenderer.dispose()`, `tintScratchCanvas`, and `pitchCacheCanvas`.
4. **Fixed-Size FX Ring Buffer (`48` Slots), `52×52` Silhouette Afterimages & `1x`/`2x` Skill Guides:**
   - Preallocate a bounded `48`-slot `PitchFxPool` (12 active `PITCH_FX_CUE_IDS` + `PITCH_FIELD_FX_KINDS` `skid_mark`/`dust_burst`/`puff_cloud`/`turf_spray`/`kick_arc`/`spin_arc`/`foot_ring`/`comet_tail` (optional `sizeMult`, `0.3..3`) + 4 `PITCH_ROLE_FX_KINDS`: `role_radar_ring`, `role_shield_pulse`, `role_speed_chevron`, `role_star_flare`) plus a `12`-slot `52×52` `source-in` silhouette afterimage buffer and `0.45s` ground skill trajectory guides (`1x` and `2x`, skipped at `4x`).
5. **1x / 2x / 4x Speed Eye-Comfort, World Scale (`1280×624`), 3-Mode Camera & Hit-Stop Isolation:**
   - **11v11 Logical World (`1280×624`, `1200×560` turf = `2.14:1` + `40/32` apron padding):** `PLAYER_SPRITE_SCALE_MULT = 1.06` keeps 22 SD `52×52` players crisp and uncrowded.
   - **3-Mode Broadcast Toggle (`wide_tv` default · `action_zoom` · `tactical`):**
     - `wide_tv` (default): `camScale` `1.16` (`1x`), `1.02` (`long_switch`), `1.28` (`isBoxAction`), `1.10` (`2x`), `1.06` (`4x`).
     - `action_zoom`: `camScale` `1.64` (`1x`), `1.48` (`long_switch`), `1.72` (`isBoxAction`), `1.56` (`2x`), `1.42` (`4x`).
     - `tactical`: full-pitch 22-disc classic view.
   - Keep Glenn Fiedler's fixed-timestep simulation (`FIXED_DT = 1/60`, `safetySteps < 20`) completely invariant across `1x`, `2x`, and `4x`.
   - Throttle **visual FX only** by `curSpeed`:
     - `1x`: Native animation cadence (`<= 18Hz`), `1x`-only hit-stop & `0.86x` skill slow-mo, full FX, skill guides, silhouette ghosts, live stadium details, full shadows & lightmap compositor, trauma shake.
     - `2x`: `<= 18Hz` sprite cadence (`PITCH_SPRITE_MAX_HZ_NORMAL`), `0.72` floodlight screen alpha, crisp reduced afterimages (`sampleInterval = 0.085`, shorter TTL), 50% non-role FX throttle + full `PITCH_ROLE_FX_KINDS`, live stadium corner flags/camera flashes, skill trajectory guides, tighter camera `followRate` (`10.5`), no hit-stop.
     - `4x`: Skip dust/skid/role FX, afterimages, skill guides, live stadium details, directional cast shadows, lightmap compositor, shot radial vignette, hit-stop, and camera shake; widen `camScale` with fast follow (`14.0`); cap stride cadence at `<= 10Hz` (`PITCH_SPRITE_MAX_HZ_FAST`), stadium live layer static.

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
   - **Support Spot Persistence:** NEVER decay chosen Buckland support spots toward static `anchor` on non-evaluation frames. Hold the chosen spot with `+0.08` score hysteresis until anchor drift or staggered re-evaluation. Also enforce an open-play **penalty box attacker cap (`<= 4`)** so 2nd-line midfielders hold Zone 14 and cutback pockets rather than crowding inside the 18-yard box.
   - **Real Backline Alignment:** Enforce CB `lineDiscipline` and `offside_trap_step` against the shared `teamBacklineX` rather than `anchor.x`.
   - **Anti-Moonwalk & Motion Smoothing (`v12.30.0`):** Never let velocity oppose `heading` at 84% speed. Project/align velocity toward `heading` while running, maintain decoupled `facingAngle` vs `moveAngle`, widen defender facing deadband (`DEFENDER_FACING_DEADBAND_COS = 0.27`) and outfield deadband (`0.309`) with `FACING_FLIP_COOLDOWN_SEC = 0.22s`, hold normal locomotion transitions for `ACTION_HOLD_HYSTERESIS_SEC = 0.16s` via `actionHoldTimer`, and unify `applyAgentSteering` / `resolveAgentSpriteFrame` animation speed through `computeAgentAnimTimerRate`.
6. **Real (Magnet-Free) Ball Physics (`v12.31.0`), Anti-Surge Caps, `1/60` Micro-Substepping & Director Sync:**
   - **Anti-Surge & Zero Teleport Invariant:** Cap all movement `speedBoost <= MAX_AGENT_SPEED_BOOST (1.32)`, start Director cue buildup early at `DIRECTOR_LEAD_MINUTES = 1.75` minutes before highlight impact, cap forced pass/rebound `speedOverride <= MAX_PASS_SPEED_OVERRIDE (0.56)`, preserve aerial `ball.z` continuity via `originZ` on `launchBallFlight` / `launchBallisticShot`. Outside `resetBallToSpot`, NEVER snap `ball.x/y` or `scorer.x`, and never `lerp` the ball toward a foot (no magnet).
   - **Touch-Impulse Dribble (`stepCarrierBallControl`):** the owned ball keeps its own velocity with exponential grass drag (`GRASS_DRAG`); the carrier only changes it with discrete touches (`DRIBBLE_TOUCH_SPEED_MULT 1.2`, `SPRINT_KNOCK_ON_SPEED_MULT 1.27`) synced to `dribbleTouchPhase`. Stopped / `check_and_shield` carriers settle the ball on the front foot (`<= 0.013`, control angle turns at `<= 2.2 rad/s`) with a sole trap; `DRIBBLE_SOFT_CLAMP 0.026`; beyond `DRIBBLE_HARD_GUARD 0.034` roll it back at `DRIBBLE_RECOVER_ROLL_SPEED` (never project).
   - **Reception:** `PASS_RECEPTION_RADIUS = 0.026`; receivers pursue the earliest reachable point of the remaining path (`predictFlightPoint`, `easeFlightProgress` — exponential ground easing `GROUND_PASS_EASE_K 1.45`) without arrive slowdown. First touch cushions `incoming × FIRST_TOUCH_INCOMING_KEEP (0.24) + owner × FIRST_TOUCH_RECEIVER_KEEP (0.65)` (`completePassReception`). A miss keeps its real velocity; a receiver within `PASS_RUN_ONTO_RANGE 0.12` gets a `PASS_RUN_ONTO_WINDOW 0.7s` `receptionWindow`. Loose balls are only collected on contact (`LOOSE_BALL_CONTROL_RADIUS 0.03`).
   - **Duels / failed skills:** no midpoint jump and no `pickupRollTimer` suction — the defender lunges (`FAILED_DUEL_LUNGE_SPEED`) and blocks the ball at the foot (`FAILED_DUEL_FOOT_OFFSET`), then `resolveTackleContact` cushions possession in place or deflects a loose ball (`TACKLE_DEFLECT_SPEED`). The skill ball moves 1:1 with the foot. `ballSpinPhase` advances by distance actually travelled (`advanceBallSpin`), so a stopped ball stops spinning.
   - **Director strike readiness:** highlight shot cues fire only when the ball has reached the scorer as well (`isShotStrikeReady`), and third-man / one-two zone rules use the deeper of carrier and ball depth.
   - Integrate ball motion in fixed `SUBSTEP = 1/60` micro-substeps inside `stepBallPhysics` so coarse `dt` calls (`0.05s`, `0.25s`) stay numerically identical and never diverge: horizontal velocity, `vz`, gravity `G`, bounce restitution (`e = 0.52`), grass friction, knuckleball wobble, and clamped Magnus acceleration (`ax = -k_M * spinZ * vy`, `ay = k_M * spinZ * vx`, `az = k_L * spinY * speedXY`; `|spin| <= MAX_SPIN`).
   - Separate side-spin (`spinZ` for `finesse_curler`/`trivela_curler`) from top/back-spin (`spinY` for `chip_lob` vs `power_drive`/`low_driven`).
   - During `state.director.stage === 'shot_flight'`, run iterative analytical guided ballistic solving so the ball hits `dirCue.shotEnd` within `< 0.002` at the exact `reveal` frame (and 1v1 `gk_round_dribble` converges cleanly to the goal cue).
7. **Contact-Only Ball Events, Earned Set Pieces & Line Restarts (`v12.32.0`):**
   - **Shots:** open-play shots aim at the real goal (`atkX(isHome, 0.965)`, y `0.41..0.59`, `launchOpenPlayShotOnGoal`). A block needs an outfield defender within `OPEN_PLAY_SHOT_LINE_BLOCK_RADIUS 0.042` of the shot line; on-target shots go to a point the keeper can physically reach. `resolveShotBodyContact` raises `impactRing` and counts `gkContactSaves` / `shotBlocksOnContact` only on contact (`GK_DIVE_CONTACT_RADIUS 0.036`, `SHOT_BLOCK_CONTACT_RADIUS 0.03`); keepers / blockers use `applyContactLunge` (`GK_DIVE_LUNGE_SPEED 0.42`, `BLOCK_LUNGE_SPEED 0.36`, `CONTACT_LUNGE_WINDOW_SEC 0.24`). Director saves / blocks end on the body (`maxDirectorContactGap ≈ 0`); a `near_miss` leaves at `atkX(isH, 1.005)` and becomes a goal kick.
   - **No ghost kicks / no boomerang:** a kick needs the kicker within `GHOST_KICK_RADIUS 0.045` (`ghostKicks` stays `0`); ricochets use `physicalBounce: true` (no kicker pose); nobody gains the ball farther than `0.042` from his body.
   - **Interception:** no probability interceptions. One defender within `PASS_LANE_STEP_IN_RADIUS 0.11` of a live pass steps into the lane (`roleAction 'cover'`, never `press`); a pass is only won mid-flight by a foot (`0.028`) at flight progress `0.18..0.95` and `z < 0.09` (`tryInterceptPassInFlight`), and a contested reception within `0.042` resolves as `duel_clash` / `header_jump`. A defender locked in a physical duel counts as his team's presser (Delay–Cover–Balance 1-presser rule).
   - **`earn_set_piece` (`1.1..1.7s`, sized to the actor's run):** corner = defender deflects the ball over his own byline (real flight, `physicalBounce`), penalty = slide-tackle foul inside the box, free kick = foul on the mark; then whistle + callout (`코너킥!` / `페널티킥 선언!` / `프리킥!`) and a `0.25s` transition into `set_piece_setup`. Without a clean challenge the referee's whistle fallback runs (no silent cut). The loose-ball Director clamp is off during this stage.
   - **Line restarts (`pitchRestartEngine.ts`, never during a Director cue):** lines at `0.008 / 0.992`, the goal mouth (y `0.405..0.595`) excluded on the end line. Side line → throw-in for the other team (`16s` showcase cooldown, taker walks in `0.55..0.85s`, two team-mates offer, 5-frame `throw_in`, overhead arc `z 0.22..0.32`, `스로인` callout `0.7s`); end line → goal kick by the keeper (`0.6s`) when the attacker touched last, corner (`20s` cooldown) when the defender did. The dead ball is fetched at `0.55/s` (never teleported). Restart actors are skipped by the tactical update (`isRestartActor`).
   - **6-yard box:** keep the GK plus at most 2 (3 with the ball inside) defenders at own depth `< SIX_YARD_OWN_DEPTH 0.085`; the rest hold bands `0.11..0.14` / `0.16..0.20`; defenders keep `0.064` separation inside the box.
8. **100% Determinism:**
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
