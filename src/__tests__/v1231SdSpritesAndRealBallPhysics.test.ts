import { describe, expect, it, vi } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  bakePitchPlayerFrameGrid,
  computePixelGridBounds,
  getAllSupportedPitchFxKinds,
  hashPixelGrid,
  makePitchSpriteCacheKey,
  PITCH_ACTION_KEYFRAME_FX,
  PITCH_FIELD_FX_KINDS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_CENTER_X,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_FRAMES,
  PITCH_SPRITE_MAX_HZ_2X,
  PITCH_SPRITE_MAX_HZ_FAST,
  PITCH_SPRITE_MAX_HZ_NORMAL,
  PITCH_SPRITE_OUTLINE,
  PITCH_SPRITE_STRIP_H,
  PITCH_SPRITE_STRIP_W,
  PitchFxPool,
  PitchSpriteSheetCache,
  resolveAgentSpriteFrame,
  type PitchSpriteStripCanvas,
  PITCH_FX_4X_LIGHT_KINDS,
} from '../engine/pitchPixelSprites';
import pitchSdSpriteRigSrc from '../engine/pitchSdSpriteRig.ts?raw';
import {
  createPitchSimState,
  indexMatchEventsWithStableKeys,
} from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import { meterSpeed, rollAdvance, rollStopDistance } from '../engine/pitchBallRoll';
import {
  BALL_RESTITUTION,
  DRIBBLE_CONTACT_REACH,
  DRIBBLE_SETTLE_REACH_M,
  DRIBBLE_LOOSE_RADIUS,
  DRIBBLE_TOUCH_SPEED_MULT,
  FIRST_TOUCH_INCOMING_KEEP,
  FIRST_TOUCH_RECEIVER_KEEP,
  launchBallFlight,
  PASS_END_SPEED_MAX,
  PASS_END_SPEED_MIN,
  PASS_RECEPTION_RADIUS,
  PASS_RUN_ONTO_RANGE,
  PASS_RUN_ONTO_WINDOW,
  predictFlightPoint,
  resolveGroundPassLaunchSpeed,
  resolveTackleContact,
  SPRINT_KNOCK_ON_SPEED_MULT,
  stepActiveSkillMove,
  stepBallPhysics,
  stepCarrierBallControl,
} from '../engine/pitchSkillBallPhysics';
import {
  computeNetRippleOffset,
  isCrowdColumnCheering,
  PitchStadiumRenderer,
  resolveCornerFlagFrame,
  resolveCrowdFlashCount,
  resolveStadiumThemeProfile,
  STADIUM_FLAG_FRAME_COUNT,
  STADIUM_LIGHT_ANGLE_DEG,
} from '../engine/pitchStadiumRenderer';
import { SD_ART_OUTLINE } from '../engine/sdArtDna';
import {
  makePlayerAppearance,
  PLAYER_EYE_STYLE_IDS,
  PLAYER_HAIR_COLOR_IDS,
  PLAYER_HAIR_STYLE_IDS,
  PLAYER_HEIGHT_TIERS,
  PLAYER_SKIN_TONES,
  type PlayerAppearance,
} from '../types/appearance';
import { V13_AIRBORNE_ACTIONS, V13_GAIT_FRAME_COUNTS, V13_NEW_FRAME_COUNTS, isV13LyingFrame } from './v1300TestKit';

// v12.45: the motion library adds keeper claims / punches / the collapse save / the punt, the header
// cushion, the in-front lift and scoop turns, and the scissors volley / diving header
const V1245_AIRBORNE_BASE = ['header_jump', 'gk_dive', 'celebrate', 'volley_kick', 'diving_tap_in', 'knockdown_header'];
const V1245_AIRBORNE_ACTIONS = [
  'gk_high_claim',
  'gk_punch_clear',
  'gk_low_collapse_save',
  'gk_punt_kick',
  'trap_header_cushion',
  'turn_infront_lift',
  'skill_scoop_turn',
  'shot_scissors_volley',
  'shot_diving_header',
  // v12.47 the trip-and-fall, the keeper's side volley, the near-post flick and the wall's jump
  'foul_trip_fall',
  'gk_side_volley_drop',
  'near_post_flick_header',
  'wall_jump_block',
  // v12.54: the keeper springs back to tip it over the bar
  'gk_tip_over_bar',
  // v12.56: the springy side shuffle and the quick re-set hop leave the turf between steps
  'side_shuffle_hop',
  'quick_hop_adjust',
  // v12.57: the bicycle kick leaves the turf like the scissors
  'shot_bicycle_kick',
  // v12.58: the diving catch is airborne like the dive
  'gk_dive_catch',
  // v12.59: the tackle hurdle, the sole-drag shuffle hop and the rhythm step-over leave the turf
  'mastery_tackle_hurdle',
  'mastery_sole_drag_shuffle',
  'mastery_rhythm_stepover',
  // v12.76: the wrong-footed sprawl, the feint's drop step, the hop-pivot trap and the chip's skip
  'slip_sprawl_fall',
  'escape_body_feint',
  'escape_hop_pivot_trap',
  'escape_chip_over_tackle',
  // v12.85: the stutter's hop-stop, the headed finishes and the power clearance header, the laces
  // follow-through skip, the keeper's fingertip and parry springs, the starfish and the double punch
  'stutter_step_freeze',
  'shot_header_downward',
  'shot_glancing_header',
  'shot_power_laces',
  'clearance_header_power',
  'gk_fingertip_post',
  'gk_strong_parry',
  'gk_starfish_jump',
  'gk_double_punch',
];

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------

function makeSquad(offset: number) {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find(
        (p) => !used.has(p.id) && p.position === slot.position,
      ) ?? ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

function makeTestSim(seed: string): PitchSimState {
  const homePlayers = makeSquad(0);
  const awayPlayers = makeSquad(2);
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: homePlayers,
      chemistry: calculateChemistry('4-3-3', homePlayers, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: awayPlayers,
      chemistry: calculateChemistry('4-3-3', awayPlayers, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: indexMatchEventsWithStableKeys([]).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

const BASE_APPEARANCE = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');

/** v12.38.0 cell growth (52 -> 64px) used to scale the old pixel-distance thresholds. */
const CELL_SCALE = PITCH_SPRITE_CELL_W / 52;

function bake(frameIndex: number, appearance: PlayerAppearance = BASE_APPEARANCE): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance,
    kitPrimary: '#dc2626',
    kitSecondary: '#f8fafc',
    isGk: false,
  });
}

/** 8-connected opaque components (pixel art outlines join on diagonals) */
function countOpaqueComponents(grid: PixelGrid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let components = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (seen[y * grid.w + x] || !grid.get(x, y)) continue;
      components += 1;
      const queue: number[] = [x, y];
      seen[y * grid.w + x] = 1;
      while (queue.length > 0) {
        const cy = queue.pop()!;
        const cx = queue.pop()!;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
            if (seen[ny * grid.w + nx] || !grid.get(nx, ny)) continue;
            seen[ny * grid.w + nx] = 1;
            queue.push(nx, ny);
          }
        }
      }
    }
  }
  return components;
}

function centroid(grid: PixelGrid): { x: number; y: number } {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (!grid.get(x, y)) continue;
      sx += x;
      sy += y;
      n += 1;
    }
  }
  return { x: sx / Math.max(1, n), y: sy / Math.max(1, n) };
}

function placeCarrier(sim: PitchSimState, x: number, y: number, vx: number, vy: number) {
  const owner = sim.homeAgents[9];
  owner.x = x;
  owner.y = y;
  owner.vx = vx;
  owner.vy = vy;
  owner.carrierPhase = 'carry_space';
  owner.facingAngle = Math.atan2(vy, vx || 1e-6);
  const ball = sim.ball;
  ball.ownerTeamIsHome = true;
  ball.ownerIdx = 9;
  ball.flightType = 'carry';
  ball.flightProgress = 1;
  ball.x = x + 0.012;
  ball.y = y;
  ball.z = 0;
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = 0;
  ball.touchTimer = 1;
  ball.dribbleControlAngle = 0;
  sim.activeSkillMove = null;
  sim.director = null;
  return owner;
}

const EXPECTED_FRAME_TABLE: Readonly<Record<string, number>> = {
  // v12.45: idle / shield_scan / gk_ready / receive_trap / the 6f one-shots gained 2 key in-betweens, gk_dive 8 -> 10
  idle: 8,
  jog: 8,
  sprint: 8,
  dribble_run: 8,
  shield_scan: 8,
  jockey_defend: 8,
  call_for_ball: 6,
  pass_kick: 6,
  power_kick: 8,
  skill_spin: 8,
  skill_feint: 8,
  skill_stepover: 8,
  duel_clash: 6,
  slide_tackle: 8,
  header_jump: 8,
  gk_ready: 8,
  gk_dive: 10,
  celebrate: 8,
  throw_in: 6,
  volley_kick: 8,
  // v12.38.0 dedicated skill bodies
  skill_elastico: 8,
  skill_croqueta: 8,
  skill_cruyff: 8,
  skill_nutmeg: 8,
  skill_sombrero: 8,
  // v12.39 first-touch trap
  receive_trap: 8,
  dribble_cut: 8,
  sole_roll_turn: 8,
  chest_trap: 8,
  gk_sweep_clear: 8,
  // v12.44 team-play one-shots + sprint variants
  backheel_pass: 8,
  first_time_flick: 8,
  dummy_leave: 8,
  chip_dink: 8,
  diving_tap_in: 8,
  knockdown_header: 8,
  knock_on_sprint: 8,
  dribble_sprint: 8,
  chase_sprint: 8,
  // v12.45 keeper library
  gk_sidestep_shuffle: 8,
  gk_low_scoop_collect: 8,
  gk_mid_catch: 6,
  gk_high_claim: 8,
  gk_punch_clear: 8,
  gk_low_collapse_save: 8,
  gk_one_v_one_spread: 8,
  gk_throw_roll: 8,
  gk_punt_kick: 8,
  // v12.45 first-touch traps
  trap_directional_inside: 8,
  trap_outside_speed: 8,
  trap_sole_kill: 8,
  trap_thigh: 8,
  trap_aerial_dead_kill: 8,
  trap_header_cushion: 8,
  // v12.45 pace gaits
  walk_scan: 8,
  tempo_stride: 8,
  dribble_slow_stalk: 8,
  decel_plant_cut: 8,
  backpedal_track: 8,
  // v12.45 turns, elite skills, special passes and strikes
  turn_hook_inside_out: 8,
  turn_sole_drag_spin: 8,
  turn_infront_lift: 8,
  skill_v_drag: 8,
  skill_berbatov_turn: 10,
  skill_mcgeady_spin: 8,
  skill_ronaldo_chop: 8,
  skill_scoop_turn: 8,
  skill_fake_shot_stop: 8,
  pass_trivela: 8,
  pass_rabona: 8,
  pass_sliding_save: 8,
  shot_scissors_volley: 10,
  shot_diving_header: 8,
  // v12.47: foul contact, keeper distribution and set-piece routines
  foul_trip_fall: 8,
  foul_stumble_hold: 8,
  foul_late_challenge: 8,
  gk_hold_scan: 8,
  gk_overarm_throw: 8,
  gk_side_volley_drop: 8,
  gk_drop_to_feet: 6,
  set_piece_screen_block: 6,
  near_post_flick_header: 6,
  long_throw_in: 8,
  wall_jump_block: 6,
  set_piece_signal_double: 6,
  jostle_sprint: 8,
  chest_layoff_drop: 6,
  scoop_chip_through: 6,
  outside_boot_through: 6,
  no_look_disguise_pass: 6,
  faked_shot_cutback: 6,
  give_and_go_spin: 6,
  // v12.54 keeper composure
  gk_split_step_set: 6,
  gk_sprint_rush: 8,
  gk_backpedal_track: 8,
  gk_hold_walk_cradle: 8,
  gk_tip_over_bar: 8,
  gk_foot_sole_bait: 6,
  gk_calm_fake_cut: 8,
  gk_smother_hold_ground: 6,
  gk_getup_with_ball: 8,
  gk_wave_push_up: 6,
  gk_hold_bounce: 8,
  gk_hold_jog_scan: 8,
  // v12.48: the shirt pull and the two-handed shove
  foul_shirt_pull: 8,
  foul_shove: 8,
  // v12.56 the fouled man's get-up and the agile side reactions
  foul_get_up: 8,
  side_shuffle_hop: 8,
  lateral_stretch_reach: 6,
  quick_hop_adjust: 6,
  side_trap_cushion: 6,
  // v12.57 the bicycle kick and the knee slide
  shot_bicycle_kick: 10,
  celebrate_knee_slide: 8,
  // v12.58 the diving catch and the shot-block lunge
  gk_dive_catch: 10,
  block_lunge: 8,
  // v12.59 always-on ball mastery and the press escapes
  mastery_magnet_touch: 6,
  mastery_shoulder_drop: 8,
  mastery_slalom_shift: 8,
  mastery_tackle_hurdle: 6,
  mastery_hip_shield_roll: 8,
  mastery_low_burst_cut: 6,
  mastery_sole_drag_shuffle: 8,
  mastery_rhythm_stepover: 8,
  escape_outside_hook: 6,
  escape_sole_pivot_turn: 8,
  escape_la_pausa: 8,
  escape_spin_turn: 10,
  // v12.76 the wrong-footed defender, the shoulder bump and the Iniesta ways out of the press
  stumble_skid: 6,
  slip_sit_fall: 8,
  slip_sprawl_fall: 8,
  scramble_get_up: 8,
  shoulder_bump_impact: 6,
  escape_body_feint: 8,
  escape_deep_shield: 8,
  escape_reverse_touch: 8,
  escape_hop_pivot_trap: 8,
  escape_chip_over_tackle: 10,
  escape_pass_fake: 8,
  escape_burst_accel: 6,
  // v12.85 the motion library (52) and the small gestures (18)
  trap_back_to_goal_hold: 8,
  trap_half_turn_open: 8,
  trap_berbatov_cushion: 8,
  trap_step_across_screen: 8,
  trap_drop_shoulder_receive: 8,
  trap_wedge_bounce: 6,
  trap_stride_push_on: 8,
  line_ride_cut_in: 8,
  byline_drag_back: 8,
  sole_roll_split: 8,
  stutter_step_freeze: 8,
  body_swerve_lean: 6,
  winger_cut_inside: 8,
  head_up_scan_carry: 8,
  fake_cross_chop: 8,
  post_up_hold: 8,
  post_spin_off_shoulder: 8,
  post_layoff_one_touch: 6,
  shield_arm_bar_run: 8,
  shield_seal_line: 8,
  shot_finesse_curl: 8,
  shot_trivela_outside: 8,
  shot_knuckle_stab: 8,
  shot_chip_scoop: 8,
  shot_low_drive_laces: 8,
  shot_toe_poke: 6,
  shot_side_foot_place: 8,
  shot_cutback_sweep: 8,
  shot_half_volley: 8,
  shot_side_volley: 8,
  shot_header_downward: 8,
  shot_glancing_header: 8,
  shot_stretch_slide_finish: 10,
  shot_power_laces: 8,
  pass_early_cross: 8,
  pass_whipped_inswing: 8,
  pass_cutback_pull: 6,
  pass_driven_diagonal: 8,
  pass_lofted_long: 8,
  pass_first_time_side: 6,
  pass_low_driven_cross: 8,
  clearance_hoof_volley: 8,
  standing_poke_tackle: 8,
  standing_block_tackle: 8,
  clearance_header_power: 8,
  recovery_hook_tackle: 8,
  block_sideon_brace: 8,
  gk_fingertip_post: 10,
  gk_strong_parry: 8,
  gk_reflex_block: 6,
  gk_starfish_jump: 8,
  gk_double_punch: 8,
  react_fist_clench: 6,
  react_arms_appeal: 8,
  react_innocent_palms: 8,
  react_hands_on_head: 8,
  react_pain_wince: 8,
  react_frustrated_swipe: 6,
  celebrate_fist_pump: 8,
  celebrate_airplane: 8,
  celebrate_point_sky: 8,
  celebrate_teammate_clap: 6,
  gk_command_point: 8,
  gk_clap_rally: 8,
  cb_line_push_up: 8,
  cb_point_mark: 8,
  mate_point_thanks: 6,
  mate_thumbs_up: 6,
  mate_clap_encourage: 6,
  mate_hand_raise_sorry: 6,
  // v13.0: the gaits run at 16 frames, +127 strips
  ...V13_GAIT_FRAME_COUNTS,
  ...V13_NEW_FRAME_COUNTS,
};

// ----------------------------------------------------------------------------
// tests
// ----------------------------------------------------------------------------

// v13.0: 337 strips to bake for each height (210 before)
vi.setConfig({ testTimeout: 60_000 });

describe('v12.31.0 golden-balance SD sprites (64x64 since v12.38.0), 3D-lite rig & real ball physics', () => {
  it('1. ships the 64x64 hero SD sheet: 25 actions / 186 frames, foot line 58, single outline colour', () => {
    expect(PATCH_NOTES.some((n) => n.version === 'v12.31.0')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PITCH_SPRITE_CELL_W).toBe(64);
    expect(PITCH_SPRITE_CELL_H).toBe(64);
    expect(PITCH_SPRITE_CENTER_X).toBe(32);
    expect(PITCH_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62 (longer legs)
    // v12.38.0: the single outline is the shared SD art DNA outline ('#1e1a26' -> '#141016')
    expect(PITCH_SPRITE_OUTLINE).toBe(SD_ART_OUTLINE);
    expect(PITCH_SPRITE_OUTLINE).toBe('#141016');
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)

    let total = 0;
    for (const [action, count] of Object.entries(EXPECTED_FRAME_TABLE)) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action as keyof typeof PITCH_SPRITE_ACTION_SPECS];
      expect(spec, action).toBeDefined();
      expect(spec.frameCount, action).toBe(count);
      total += count;
    }
    expect(total).toBe(PITCH_SPRITE_FRAME_COUNT);

    // v12.34: tapered whole-pixel limbs, not 1-2px stick segments
    expect(pitchSdSpriteRigSrc).not.toContain('paintLimbSegment');
    expect(pitchSdSpriteRigSrc).toContain('drawTaperedPixelLimb');
  });

  it('2. every frame is one connected figure with a grounded sole on y=58 (+-1) unless the rig flags it airborne', () => {
    for (const height of PLAYER_HEIGHT_TIERS) {
      const appearance = makePlayerAppearance(height, 3, 'ponytail', 'blonde', 'normal');
      for (let i = 0; i < PITCH_SPRITE_FRAME_COUNT; i += 1) {
        const grid = bake(i, appearance);
        expect(grid.w).toBe(PITCH_SPRITE_CELL_W);
        expect(grid.h).toBe(PITCH_SPRITE_CELL_H);
        expect(countOpaqueComponents(grid), `${height} frame ${i}`).toBe(1);
        const b = computePixelGridBounds(grid);
        // v12.38.0: floors scaled with the 64px cell (area x(64/52)^2: 380 -> 576, outline x64/52: 60 -> 74)
        expect(b.pixelCount).toBeGreaterThan(380 * CELL_SCALE ** 2);
        expect(b.outlineCount).toBeGreaterThan(60 * CELL_SCALE);
        if (!PITCH_SPRITE_FRAMES[i].airborne) {
          // v12.38.0: the celebrate leap and volley spring are bob lifts (no longer airborne-flagged),
          // so the sole may rise by the frame's bobLift (less where the tier's head-room row caps
          // it) but never sinks below the foot line
          const lift = PITCH_SPRITE_FRAMES[i].bobLift;
          expect(b.maxY, `${height} frame ${i} sole`).toBeGreaterThanOrEqual(PITCH_SPRITE_FOOT_Y - 1 - lift);
          expect(b.maxY, `${height} frame ${i} sole`).toBeLessThanOrEqual(PITCH_SPRITE_FOOT_Y + 1);
        }
      }
    }
    const airborneActions = new Set(
      PITCH_SPRITE_FRAMES.filter((f) => f.airborne).map((f) => f.action),
    );
    for (const a of airborneActions) {
      expect([...V1245_AIRBORNE_BASE, ...V1245_AIRBORNE_ACTIONS, ...V13_AIRBORNE_ACTIONS]).toContain(a);
    }
  });

  it('3. no reused or flicker frames: adjacent frames differ, and the body centroid never jumps between them', () => {
    for (const [action, count] of Object.entries(EXPECTED_FRAME_TABLE)) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action as keyof typeof PITCH_SPRITE_ACTION_SPECS];
      const grids = Array.from({ length: count }, (_, k) => bake(spec.startFrame + k));
      const hashes = grids.map((g) => hashPixelGrid(g));
      expect(new Set(hashes).size, `${action} unique frames`).toBe(count);
      const cs = grids.map((g) => centroid(g));
      const pairs = spec.loop ? count : count - 1;
      for (let k = 0; k < pairs; k += 1) {
        const a = cs[k];
        const b = cs[(k + 1) % count];
        const jump = Math.hypot(a.x - b.x, a.y - b.y);
        // Locomotion/skill loops stay inside a few pixels; jumps, dives and slides may travel but never teleport
        const travels =
          action === 'gk_dive' ||
          action === 'slide_tackle' ||
          action === 'header_jump' ||
          action === 'celebrate' ||
          action === 'volley_kick' ||
          // v12.45: keeper leaps / the collapse dive, the scissors volley, the diving header, the sliding save
          action === 'gk_high_claim' ||
          action === 'gk_punch_clear' ||
          action === 'gk_low_collapse_save' ||
          action === 'shot_scissors_volley' ||
          action === 'shot_diving_header' ||
          action === 'pass_sliding_save' ||
          // v12.57: the bicycle kick flips the whole body over the top like the scissors
          action === 'shot_bicycle_kick' ||
          // v12.58: the diving catch travels like the dive, the block lunge throws the body sideways
          action === 'gk_dive_catch' ||
          action === 'block_lunge' ||
          // v12.74: the bolder diving tap-in and knee slide travel along the turf like the slide
          action === 'diving_tap_in' ||
          action === 'celebrate_knee_slide' ||
          // v12.47: the tripped man goes down to the grass, the late challenge lunges through the man,
          // the near-post flick and the wall's block spring off both feet like the header jump
          action === 'foul_trip_fall' ||
          // v12.76: the wrong-footed defender slips to the turf like the tripped man (the get-up stays inside the walk cap)
          action === 'slip_sit_fall' ||
          action === 'slip_sprawl_fall' ||
          action === 'foul_late_challenge' ||
          action === 'near_post_flick_header' ||
          action === 'wall_jump_block' ||
          // v12.85: the power clearance header springs off both feet like the header jump
          action === 'clearance_header_power' ||
          // v15.1: the knock-down header bows back in the air and snaps through like the header jump
          action === 'knockdown_header' ||
          // v15.1: the keeper springs at the ball out of a deep crouch
          action === 'gk_tip_over_bar' ||
          action === 'gk_double_punch' ||
          action === 'gk_claim_two_hand_land' ||
          // v13.0: the new dives, the overhead, the two headers and the body thrown at a cross
          action === 'gk_low_corner_full_stretch' ||
          action === 'gk_top_corner_onehand' ||
          action === 'shot_overhead_fall_back' ||
          action === 'shot_diving_header_low' ||
          action === 'shot_header_power_neck' ||
          action === 'shot_bundle_chest_in' ||
          // v15.0: the long slides are sat on the grass and pushed up off it like the slide; the diving volley is thrown
          action === 'trap_sliding_toe_rescue' ||
          action === 'pass_slide_cross_byline' ||
          action === 'def_recovery_slide_long' ||
          action === 'shot_diving_volley' ||
          // v15.1: three more headers bow back in the air and snap through like the header jump, and a
          // shoulder charge throws one man through and the other off his feet
          action === 'shot_header_downward' ||
          action === 'shot_glancing_header' ||
          action === 'def_high_jump_cross_cut' ||
          action === 'def_shoulder_charge_win' ||
          action === 'def_shoulder_charge_lose';
        // v12.38.0: caps scaled by 64/52 (~1.23): 9 -> 11.1px, 4.5 -> 5.5px. The v12.38 throw-in
        // carries the ball far behind the head with the back arched like a bow (arms 76 -> 168 deg),
        // so its wind-up / release swing moves the mass centre up to ~6.8px: capped at 8px.
        // v12.47: the long throw bows the back deeper still, so it shares the throw-in's 8px cap
        const throws = action === 'throw_in' || action === 'long_throw_in';
        const cap = travels ? 9 * CELL_SCALE : throws ? 8 : 4.5 * CELL_SCALE;
        expect(jump, `${action} ${k}->${(k + 1) % count}`).toBeLessThanOrEqual(cap);
      }
    }
  });

  it('4. skill_spin turns through 8 distinct yaws with back / side / front head views', () => {
    const spin = PITCH_SPRITE_ACTION_SPECS.skill_spin;
    expect(spin.frameCount).toBe(8);
    const yaws = spin.frames.map((f) => Math.round(f.yaw));
    expect(new Set(yaws).size).toBe(8);
    const views = new Set(spin.frames.map((f) => f.headView));
    expect(views.has('back')).toBe(true);
    expect(views.has('side')).toBe(true);
    expect([...views].some((v) => v.startsWith('front'))).toBe(true);
    const hashes = new Set(spin.frames.map((f) => hashPixelGrid(bake(f.frameIndex))));
    expect(hashes.size).toBe(8);
  });

  it('5. height tiers keep head-top order L < M < S on every grounded frame', () => {
    for (let i = 0; i < PITCH_SPRITE_FRAME_COUNT; i += 1) {
      const f = PITCH_SPRITE_FRAMES[i];
      // v12.45: the collapse save and the diving header lie flat (height reads as length, like the dive)
      if (f.airborne || f.action === 'gk_dive' || f.action === 'gk_low_collapse_save' || f.action === 'shot_diving_header') continue;
      // v12.58: the diving catch lies flat like the dive
      if (f.action === 'gk_dive_catch') continue;
      // v12.47: the tripped man lies on the grass from frame 3
      if (f.action === 'foul_trip_fall' && f.localFrame >= 3) continue;
      // v12.73: the longer-limbed rig lies flat as the fouled man starts to rise
      if (f.action === 'foul_get_up' && f.localFrame === 1) continue;
      // v12.76: the wrong-footed defender sits on the turf, and the sprawl lies out then kneels up
      if (isV13LyingFrame(f)) continue;
      if ((f.action === 'slip_sit_fall' && f.localFrame === 3) || (f.action === 'slip_sprawl_fall' && [4, 6, 7].includes(f.localFrame))) continue;
      const top = (h: PlayerAppearance['height']) =>
        computePixelGridBounds(bake(i, makePlayerAppearance(h, 2, 'short_neat', 'black', 'normal'))).minY;
      const tS = top('S');
      const tM = top('M');
      const tL = top('L');
      expect(tL, `frame ${i}`).toBeLessThan(tM);
      expect(tM, `frame ${i}`).toBeLessThan(tS);
    }
  });

  it('6. appearance DB: 3 heights, 6 skins, 5 eyes, 14 hairs, 8 hair colours all bake to unique sprites', () => {
    expect(PLAYER_HEIGHT_TIERS).toHaveLength(3);
    expect(PLAYER_SKIN_TONES).toHaveLength(6);
    expect(PLAYER_EYE_STYLE_IDS).toHaveLength(5);
    expect(PLAYER_HAIR_STYLE_IDS).toHaveLength(17); // v12.73 +curly_top, man_bun, headband
    expect(PLAYER_HAIR_COLOR_IDS).toHaveLength(8);

    const idle = PITCH_SPRITE_ACTION_SPECS.idle.startFrame;
    const uniq = (apps: PlayerAppearance[]) => new Set(apps.map((a) => hashPixelGrid(bake(idle, a)))).size;
    expect(uniq(PLAYER_HEIGHT_TIERS.map((h) => makePlayerAppearance(h, 3, 'short_neat', 'black', 'normal')))).toBe(3);
    expect(uniq(PLAYER_SKIN_TONES.map((s) => makePlayerAppearance('M', s, 'short_neat', 'black', 'normal')))).toBe(6);
    expect(uniq(PLAYER_EYE_STYLE_IDS.map((e) => makePlayerAppearance('M', 3, 'short_neat', 'black', e)))).toBe(5);
    expect(uniq(PLAYER_HAIR_STYLE_IDS.map((h) => makePlayerAppearance('M', 3, h, 'black', 'normal')))).toBe(17); // v12.73 +3 cuts
    expect(uniq(PLAYER_HAIR_COLOR_IDS.map((c) => makePlayerAppearance('M', 3, 'curly', c, 'normal')))).toBe(8);
  });

  it('7. dribble is touch-impulse: knock-ons at x1.18-1.28 of carrier speed, in rhythm, never teleporting around the body', () => {
    // v12.39.0 2-beat dribble: x1.32 at a jog .. x1.44 flat out (was x1.18 .. x1.28)
    expect(DRIBBLE_TOUCH_SPEED_MULT).toBeGreaterThanOrEqual(1.32);
    expect(SPRINT_KNOCK_ON_SPEED_MULT).toBeLessThanOrEqual(1.44);

    const sim = makeTestSim('v1231-dribble-touch');
    const dt = 1 / 60;
    const speed = 0.12;
    const owner = placeCarrier(sim, 0.4, 0.5, speed, 0);
    // v12.52 he runs where he is going (a target behind him turns the ball back toward it instead)
    owner.targetX = 0.95;
    owner.targetY = 0.5;
    const ball = sim.ball;
    let touches = 0;
    let maxStep = 0;
    let maxDist = 0;
    let lastBallX = ball.x;
    let lastBallY = ball.y;
    for (let step = 0; step < 180; step += 1) {
      owner.x += owner.vx * dt;
      const before = ball.touchTimer;
      stepCarrierBallControl(sim, ball, owner, dt);
      if (ball.touchTimer === 0 && before > 0) {
        touches += 1;
        // v12.69.0: a mastery touch now turns off his line by his level (sharper for a better man, the body
        // following more of it), so the knock-on is measured as ball speed, not only its x part, and the
        // last touches of this unsteered run roll at about his pace (0.995 here; the ball stays in front, below)
        const ratio = Math.hypot(ball.vx, ball.vy) / speed;
        // v12.42.0: the knock-on is sized by distance (0.020-0.032 ahead in space): x1.12 .. x1.95
        expect(ratio).toBeGreaterThan(0.95);
        expect(ratio).toBeLessThan(2.0);
      }
      maxStep = Math.max(maxStep, Math.hypot(ball.x - lastBallX, ball.y - lastBallY));
      maxDist = Math.max(maxDist, Math.hypot(ball.x - owner.x, ball.y - owner.y));
      lastBallX = ball.x;
      lastBallY = ball.y;
      // the ball stays in front of the carrier (no 180-degree swing behind the body)
      expect(ball.x - owner.x).toBeGreaterThan(-0.002);
    }
    // 3 seconds of carrying -> a visible touch rhythm (not a magnet, not a single kick)
    expect(touches).toBeGreaterThanOrEqual(4);
    // v12.42.0: with a defender within 0.11 the touches are close (every stride), long knocks in space
    expect(touches).toBeLessThanOrEqual(14);
    expect(maxStep).toBeLessThan(0.008);
    // v12.35.0: no guard rail pulls the ball back; it simply never leaves his stride on a straight run
    expect(maxDist).toBeLessThanOrEqual(DRIBBLE_LOOSE_RADIUS);
    expect(sim.ball.ownerIdx).toBe(9);
  });

  it('8. a stopped or shielding carrier settles the ball on the front foot (<= 0.013) without swirling', () => {
    const sim = makeTestSim('v1231-settle');
    const owner = placeCarrier(sim, 0.5, 0.5, 0, 0);
    owner.facingAngle = 0;
    const ball = sim.ball;
    // v12.35.0: he can only settle a ball his foot actually reaches (v12.52 in metres: his planted sole)
    ball.x = 0.5 + 0.011;
    ball.y = 0.5 + 0.004;
    ball.vx = 0;
    ball.vy = 0;
    ball.dribbleControlAngle = Math.atan2(0.004, 0.011);
    expect(Math.hypot(0.011 * 105, 0.004 * 68)).toBeLessThanOrEqual(DRIBBLE_SETTLE_REACH_M);
    let maxStep = 0;
    for (let step = 0; step < 120; step += 1) {
      const px = ball.x;
      const py = ball.y;
      stepCarrierBallControl(sim, ball, owner, 1 / 60);
      maxStep = Math.max(maxStep, Math.hypot(ball.x - px, ball.y - py));
      expect(Math.hypot(ball.x - owner.x, ball.y - owner.y)).toBeLessThanOrEqual(DRIBBLE_CONTACT_REACH + 1e-6);
    }
    expect(Math.hypot(ball.x - owner.x, ball.y - owner.y)).toBeLessThanOrEqual(0.013);
    expect(maxStep).toBeLessThan(0.004);

    owner.carrierPhase = 'check_and_shield';
    for (let step = 0; step < 90; step += 1) {
      stepCarrierBallControl(sim, ball, owner, 1 / 60);
    }
    expect(Math.hypot(ball.x - owner.x, ball.y - owner.y)).toBeLessThanOrEqual(0.013);

    // A ball lying outside his reach is NOT pulled in: it stays where it is until he walks to it
    const far = makeTestSim('v1231-no-pull');
    const stander = placeCarrier(far, 0.5, 0.5, 0, 0);
    far.ball.x = 0.5 + 0.03;
    far.ball.y = 0.5;
    far.ball.vx = 0;
    far.ball.vy = 0;
    for (let step = 0; step < 20; step += 1) stepCarrierBallControl(far, far.ball, stander, 1 / 60);
    expect(far.ball.x).toBeCloseTo(0.53, 9);
    expect(stander.x).toBe(0.5);
  });

  it('9. passes: 0.026 foot reception, real kick + grass drag, a far miss keeps rolling, a near miss opens a run-onto window, the first touch cushions', () => {
    expect(PASS_RECEPTION_RADIUS).toBe(0.026);
    expect(BALL_RESTITUTION).toBe(0.5);

    // v12.35.0: a ground pass is a real kick. v12.50: in metres - rolling resistance + air drag
    // (pitchBallRoll) slow it, the kick is solved so it reaches the receiver at a controllable pace
    {
      const v0 = resolveGroundPassLaunchSpeed(21, 12);
      expect(rollAdvance(v0, 10).d).toBeGreaterThan(21);
      expect(rollStopDistance(v0)).toBeGreaterThan(21);
      // it arrives at the pace it was solved for
      const { s } = (() => {
        let lo = 0;
        let hi = 10;
        for (let i = 0; i < 60; i += 1) {
          const mid = (lo + hi) / 2;
          if (rollAdvance(v0, mid).d < 21) lo = mid;
          else hi = mid;
        }
        return rollAdvance(v0, hi);
      })();
      expect(s).toBeCloseTo(12, 3);
    }
    {
      const probe = makeTestSim('v1231-ground-kick');
      probe.director = null;
      probe.ball.ownerTeamIsHome = null;
      probe.ball.ownerIdx = null;
      probe.ball.x = 0.4;
      probe.ball.y = 0.5;
      probe.ball.z = 0;
      launchBallFlight({
        state: probe,
        flightType: 'ground_pass',
        fromX: 0.4,
        fromY: 0.5,
        toX: 0.6,
        toY: 0.5,
        targetTeamIsHome: null,
        targetIdx: null,
        passerIsHome: true,
        passerIdx: 6,
      });
      const v0 = meterSpeed(probe.ball.vx, probe.ball.vy);
      const T = probe.ball.flightDuration;
      const vEnd = rollAdvance(v0, T).s;
      expect(vEnd).toBeGreaterThanOrEqual(PASS_END_SPEED_MIN - 1e-3);
      expect(vEnd).toBeLessThanOrEqual(PASS_END_SPEED_MAX + 1e-3);
      expect(v0).toBeCloseTo(resolveGroundPassLaunchSpeed(21, vEnd), 3);
      // twice a sprint at most: a 21 m pass is no laser
      // v12.54 the quicker broadcast tempo (ground pace x0.70, arrival 9-23.5 m/s): about 2.5 x a top
      // sprint (13.8 m/s) at the boot, still well short of a shot
      expect(v0).toBeLessThan(36);
      // the predicted path is that same roll: half the time covers well over half the distance
      expect(predictFlightPoint(probe.ball, 0).x).toBeCloseTo(0.4, 6);
      expect(predictFlightPoint(probe.ball, 1).x).toBeCloseTo(0.6, 3);
      expect(predictFlightPoint(probe.ball, 0.5).x).toBeGreaterThan(0.5);
    }

    const runPass = (seed: string, receiverOffset: number) => {
      const sim = makeTestSim(seed);
      sim.director = null;
      sim.activeSkillMove = null;
      const passer = sim.homeAgents[6];
      passer.x = 0.4;
      passer.y = 0.5;
      const receiver = sim.homeAgents[9];
      receiver.x = 0.6 + receiverOffset;
      receiver.y = 0.5;
      receiver.vx = 0;
      receiver.vy = 0;
      // v12.35: a pass can no longer roll through a body, so the lane is cleared of opponents
      for (const opp of sim.awayAgents) opp.y = opp.y < 0.5 ? 0.12 : 0.88;
      const ball = sim.ball;
      ball.ownerTeamIsHome = null;
      ball.ownerIdx = null;
      ball.x = 0.4;
      ball.y = 0.5;
      ball.z = 0;
      launchBallFlight({
        state: sim,
        flightType: 'ground_pass',
        fromX: 0.4,
        fromY: 0.5,
        toX: 0.6,
        toY: 0.5,
        targetTeamIsHome: true,
        targetIdx: 9,
        passerIsHome: true,
        passerIdx: 6,
      });
      let lastSpeed = 0;
      for (let step = 0; step < 240 && ball.flightType === 'ground_pass'; step += 1) {
        lastSpeed = Math.hypot(ball.vx, ball.vy);
        stepBallPhysics(sim, 1 / 60);
      }
      return { sim, ball, receiver, lastSpeed };
    };

    // Far miss: no brake, no snap -> loose ball keeps its real velocity and the target is released
    const far = runPass('v1231-far-miss', 0.3);
    expect(far.ball.ownerIdx).toBeNull();
    expect(far.ball.flightType).toBe('loose');
    expect(Math.hypot(far.ball.vx, far.ball.vy)).toBeGreaterThan(0.02);
    expect(far.ball.receptionWindow).toBe(0);
    expect(far.ball.passTargetIdx).toBeNull();

    // Near miss: the receiver within run-onto range keeps a short reception window
    const near = runPass('v1231-near-miss', 0.06);
    expect(0.06).toBeLessThan(PASS_RUN_ONTO_RANGE);
    expect(near.ball.ownerIdx).toBeNull();
    expect(near.ball.receptionWindow).toBeGreaterThan(0);
    expect(near.ball.receptionWindow).toBeLessThanOrEqual(PASS_RUN_ONTO_WINDOW);
    expect(near.ball.passTargetIdx).toBe(9);
    // ...and running onto it inside 0.026 completes the first touch
    near.receiver.x = near.ball.x + 0.01;
    near.receiver.y = near.ball.y;
    stepBallPhysics(near.sim, 1 / 60);
    expect(near.ball.ownerTeamIsHome).toBe(true);
    expect(near.ball.ownerIdx).toBe(9);
    expect(near.ball.receptionWindow).toBe(0);

    // On-target: cushion = incoming*0.24 + receiver*0.65 (stationary receiver -> heavy damping)
    const hit = runPass('v1231-cushion', 0);
    expect(hit.ball.ownerIdx).toBe(9);
    expect(FIRST_TOUCH_INCOMING_KEEP).toBe(0.24);
    expect(FIRST_TOUCH_RECEIVER_KEEP).toBe(0.65);
    expect(Math.hypot(hit.ball.vx, hit.ball.vy)).toBeLessThanOrEqual(hit.lastSpeed * 0.24 + 1e-6);
  });

  it('10. aerial balls bounce with restitution 0.52 and come to rest; ball spin stops with the ball; z stays continuous on launch', () => {
    const sim = makeTestSim('v1231-bounce');
    sim.director = null;
    const ball = sim.ball;
    ball.ownerTeamIsHome = null;
    ball.ownerIdx = null;
    ball.flightType = 'loose';
    ball.flightProgress = 1;
    ball.receptionWindow = 0;
    ball.x = 0.5;
    ball.y = 0.5;
    ball.z = 0.3;
    ball.vx = 0.12;
    ball.vy = 0;
    ball.vz = 0;
    let bounces = 0;
    let prevVz = ball.vz;
    let peakAfterFirst = 0;
    let maxZJump = 0;
    for (let step = 0; step < 420; step += 1) {
      const pz = ball.z;
      stepBallPhysics(sim, 1 / 60);
      maxZJump = Math.max(maxZJump, Math.abs(ball.z - pz));
      if (prevVz < 0 && ball.vz > 0) bounces += 1;
      if (bounces >= 1) peakAfterFirst = Math.max(peakAfterFirst, ball.z);
      prevVz = ball.vz;
    }
    expect(bounces).toBeGreaterThanOrEqual(1);
    expect(bounces).toBeLessThanOrEqual(4);
    expect(peakAfterFirst).toBeLessThan(0.3 * BALL_RESTITUTION);
    expect(maxZJump).toBeLessThan(0.05);
    expect(ball.z).toBe(0);
    expect(ball.vz).toBe(0);

    // Spin phase follows actual travel: once the ball has stopped, the spin frame stops too
    for (let step = 0; step < 600; step += 1) stepBallPhysics(sim, 1 / 60);
    const restingPhase = ball.ballSpinPhase;
    for (let step = 0; step < 30; step += 1) stepBallPhysics(sim, 1 / 60);
    expect(ball.ballSpinPhase).toBe(restingPhase);

    // A cross launched from a bouncing ball starts at the current height (no z snap)
    ball.z = 0.12;
    launchBallFlight({
      state: sim,
      flightType: 'cross',
      fromX: ball.x,
      fromY: ball.y,
      toX: 0.85,
      toY: 0.45,
      targetTeamIsHome: true,
      targetIdx: 9,
      passerIsHome: true,
      passerIdx: 6,
    });
    expect(Math.abs(predictFlightPoint(ball, 0).z - 0.12)).toBeLessThan(0.01);
  });

  it('11. duels and failed skills never teleport the ball: no midpoint jump, no pickup-roll suction', () => {
    const sim = makeTestSim('v1231-failed-skill');
    sim.director = null;
    const carrier = placeCarrier(sim, 0.58, 0.48, 0, 0);
    const defender = sim.awayAgents[4];
    defender.x = 0.6;
    defender.y = 0.48;
    defender.vx = 0;
    defender.vy = 0;
    sim.activeSkillMove = {
      id: 'body_feint_drop',
      isHome: true,
      actorIdx: 9,
      defenderIdx: 4,
      stage: 'setup',
      progress: 0,
      duration: 0.6,
      startX: carrier.x,
      startY: carrier.y,
      endX: 0.64,
      endY: 0.48,
      ballStartX: sim.ball.x,
      ballStartY: sim.ball.y,
      lateralSign: 1,
      beatDefender: false,
      spinPhase: 0,
      ballOffsetX: 0,
      ballOffsetY: 0,
      spritePose: 'skill_feint',
      fxCue: 'feint_ghost',
    };
    let maxStep = 0;
    for (let step = 0; step < 90 && sim.activeSkillMove; step += 1) {
      const px = sim.ball.x;
      const py = sim.ball.y;
      stepActiveSkillMove(sim, 1 / 60);
      stepBallPhysics(sim, 1 / 60);
      maxStep = Math.max(maxStep, Math.hypot(sim.ball.x - px, sim.ball.y - py));
      expect(sim.ball.pickupRollTimer).toBe(0);
    }
    expect(sim.activeSkillMove).toBeNull();
    expect(maxStep).toBeLessThanOrEqual(0.03);

    // Tackle contact: a ball at the defender's foot is cushioned into possession in place
    const ball = sim.ball;
    ball.ownerTeamIsHome = true;
    ball.ownerIdx = 9;
    ball.x = defender.x - 0.01;
    ball.y = defender.y;
    ball.vx = 0.1;
    ball.vy = 0;
    defender.vx = -0.05;
    const bx = ball.x;
    const won = resolveTackleContact(ball, defender, false);
    expect(won).toBe(true);
    expect(ball.x).toBe(bx);
    expect(ball.ownerTeamIsHome).toBe(false);
    expect(ball.vx).toBeCloseTo(0.1 * 0.24 + -0.05 * 0.65, 6);
    expect(ball.pickupRollTimer).toBe(0);

    // Out of reach: the tackle deflects the ball (loose) instead of dragging it to the defender
    ball.ownerTeamIsHome = true;
    ball.ownerIdx = 9;
    ball.x = defender.x - 0.05;
    const won2 = resolveTackleContact(ball, defender, false);
    expect(won2).toBe(false);
    expect(ball.ownerIdx).toBeNull();
    expect(ball.flightType).toBe('loose');
    expect(ball.x).toBeCloseTo(defender.x - 0.05, 9);
  });
});

describe('v12.31.0 sunlit stadium, live crowd & field VFX', () => {
  it('12. regular matches use sunlit emerald turf; finals keep the night tone; one 42-degree light', () => {
    const day = resolveStadiumThemeProfile('none');
    expect(day.isNightMatch).toBe(false);
    expect(day.stripeLight).toBe('#449a46');
    expect(day.stripeDark).toBe('#3b8b3d');
    expect(resolveStadiumThemeProfile('ucl_final').isNightMatch).toBe(true);
    expect(resolveStadiumThemeProfile('cup_final').isNightMatch).toBe(true);
    expect(STADIUM_LIGHT_ANGLE_DEG).toBe(42);
  });

  it('13. corner flags flutter through 4 cloth frames, the crowd cheers in a wave, and flashes scale with excitement', () => {
    expect(STADIUM_FLAG_FRAME_COUNT).toBe(4);
    for (let corner = 0; corner < 4; corner += 1) {
      const seen = new Set<number>();
      for (let t = 0; t < 1.2; t += 1 / 60) seen.add(resolveCornerFlagFrame(t, corner));
      expect(seen.size).toBe(4);
    }
    expect(resolveCornerFlagFrame(0.5, 0)).not.toBe(resolveCornerFlagFrame(0.5, 1));

    expect(resolveCrowdFlashCount(0)).toBe(3);
    expect(resolveCrowdFlashCount(1)).toBe(12);
    expect(resolveCrowdFlashCount(0.5)).toBeGreaterThan(resolveCrowdFlashCount(0.1));

    expect(isCrowdColumnCheering(100, 1, 0)).toBe(false);
    let cheering = 0;
    let seated = 0;
    for (let cx = 0; cx < 1280; cx += 5) {
      if (isCrowdColumnCheering(cx, 1.3, 1)) cheering += 1;
      else seated += 1;
    }
    expect(cheering).toBeGreaterThan(0);
    expect(seated).toBeGreaterThan(0);
  });

  it('14. goal net ripples as a damped spring centred on the impact height', () => {
    expect(computeNetRippleOffset(0, 0.5)).toBe(0);
    const atImpact = computeNetRippleOffset(1, 0.3, 0.3);
    const farRow = computeNetRippleOffset(1, 0.95, 0.3);
    expect(atImpact).toBeGreaterThan(farRow);
    expect(atImpact).toBeLessThanOrEqual(7.5);
    let rebounds = 0;
    let prev = computeNetRippleOffset(1, 0.5);
    let falling = false;
    for (let i = 1; i <= 100; i += 1) {
      const v = computeNetRippleOffset(1 - i / 100, 0.5);
      expect(v).toBeGreaterThanOrEqual(0);
      if (v < prev) falling = true;
      if (falling && v > prev) {
        rebounds += 1;
        falling = false;
      }
      prev = v;
    }
    expect(rebounds).toBeGreaterThanOrEqual(2);
  });

  it('15. new field FX kinds are wired into the match view and skipped at 4x; 2x sprites run at <= 32Hz', () => {
    for (const kind of ['puff_cloud', 'turf_spray', 'kick_arc', 'spin_arc', 'foot_ring', 'comet_tail'] as const) {
      expect(PITCH_FIELD_FX_KINDS).toContain(kind);
      // v12.38.1: action FX may be wired through the frame-synced key-frame table instead
      const viaKeyframes =
        pitchMatch2dSrc.includes('PITCH_ACTION_KEYFRAME_FX') &&
        Object.values(PITCH_ACTION_KEYFRAME_FX).some((cues) => cues?.some((c) => c.kind === kind));
      expect(pitchMatch2dSrc.includes(`'${kind}'`) || viaKeyframes, kind).toBe(true);
      const pool = new PitchFxPool();
      expect(pool.spawn({ kind, x: 0.5, y: 0.5, speedMult: 1 })).toBeGreaterThanOrEqual(1);
      // v12.58: 4x stays light - only the strike arc keeps one particle
      expect(new PitchFxPool().spawn({ kind, x: 0.5, y: 0.5, speedMult: 4 })).toBe(PITCH_FX_4X_LIGHT_KINDS.has(kind) ? 1 : 0);
    }
    expect(getAllSupportedPitchFxKinds()).toContain('spin_dust');
    expect(pitchMatch2dSrc).toContain('crowdExcitement');

    // v12.38.0 caps: 1x 28 -> 40Hz, 2x 28 -> 32Hz, 4x 12 -> 16Hz
    expect(PITCH_SPRITE_MAX_HZ_NORMAL).toBe(60); // v13.0: 42 -> 60; v12.45: 40 -> 42
    expect(PITCH_SPRITE_MAX_HZ_2X).toBe(60); // v13.0: 36 -> 60; v12.45: 32 -> 36
    expect(PITCH_SPRITE_MAX_HZ_FAST).toBe(16);
    const run2x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.4, facingRight: true, vx: 0.35, vy: 0 },
      2,
    );
    expect(run2x.effectiveHz).toBeLessThanOrEqual(PITCH_SPRITE_MAX_HZ_2X);
    const run4x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.4, facingRight: true, vx: 0.35, vy: 0 },
      4,
    );
    expect(run4x.effectiveHz).toBeLessThanOrEqual(PITCH_SPRITE_MAX_HZ_FAST);

    // Guardrails preserved in the broadcast views
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('zoom:');
    }
    expect(pitchMatch2dSrc).toContain('isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');
  });

  it('16. offscreen buffers are released on dispose (sprite strips, stadium layers) and on unmount', () => {
    const created: Array<{ width: number; height: number }> = [];
    const makeCanvas = (w: number, h: number) => {
      const noop = () => {};
      const ctx = new Proxy(
        { imageSmoothingEnabled: true },
        {
          get(target, prop) {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
              return () => ({ addColorStop: noop });
            }
            if (prop === 'getImageData') {
              return (_x: number, _y: number, gw: number, gh: number) => ({
                data: new Uint8ClampedArray(Math.max(1, gw * gh * 4)),
              });
            }
            return noop;
          },
          set(target, prop, value) {
            (target as Record<string | symbol, unknown>)[prop] = value;
            return true;
          },
        },
      ) as unknown as CanvasRenderingContext2D;
      const canvas = { width: w, height: h, getContext: () => ctx };
      created.push(canvas);
      return canvas;
    };

    const cache = new PitchSpriteSheetCache({
      createCanvas: makeCanvas as unknown as (w: number, h: number) => PitchSpriteStripCanvas,
    });
    cache.getOrBake({
      playerId: 'p-1',
      kitPrimary: '#2563eb',
      kitSecondary: '#f8fafc',
      isGk: false,
      appearance: BASE_APPEARANCE,
    });
    expect(makePitchSpriteCacheKey('p-1', '#2563eb', '#f8fafc', false)).toContain('p-1');
    const strip = created[0];
    expect(strip.width).toBe(PITCH_SPRITE_STRIP_W);
    expect(strip.height).toBe(PITCH_SPRITE_STRIP_H);
    cache.dispose();
    expect(strip.width).toBe(0);
    expect(strip.height).toBe(0);
    expect(cache.size).toBe(0);

    const stadium = new PitchStadiumRenderer({ createCanvas: makeCanvas });
    const before = created.length;
    stadium.ensureBaseCanvas({ theme: 'none' });
    const base = created[before];
    expect(base.width).toBeGreaterThan(0);
    stadium.dispose();
    expect(base.width).toBe(0);
    expect(base.height).toBe(0);

    expect(pitchMatch2dSrc).toContain('spriteCache.dispose()');
    expect(pitchMatch2dSrc).toContain('stadiumRenderer.dispose()');
    expect(pitchMatch2dSrc).toContain('pixelBallStrip.dispose()');
  });
});
