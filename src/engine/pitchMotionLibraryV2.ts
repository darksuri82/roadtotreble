/**
 * v13.0 the second motion library: which of its bodies belongs to a moment.
 *
 * Pure pickers. The engine has already decided what happens (the touch, the pass, the shot, the tackle,
 * the save); each picker lists the bodies that really fit the situation, weighs them and lets one
 * deterministic cosmetic roll choose. A moment none of them fits keeps the body it had.
 */
import type { V13MotionId } from './pitchMotionActionIdsV2';
import type { PitchSpriteAction } from './pitchSimTypes';

export interface V13Candidate {
  readonly id: V13MotionId;
  readonly w: number;
}

/** One roll `u` in [0, 1): `share` of the moments take a body, spread over the candidates by weight. */
export function pickV13Candidate(cands: readonly V13Candidate[], u: number, share: number): V13MotionId | null {
  if (cands.length === 0 || share <= 0 || u >= share) return null;
  let total = 0;
  for (let i = 0; i < cands.length; i += 1) total += cands[i].w;
  let t = (u / share) * total;
  for (let i = 0; i < cands.length; i += 1) {
    t -= cands[i].w;
    if (t < 0) return cands[i].id;
  }
  return cands[cands.length - 1].id;
}

// ============================================================================
// First touch
// ============================================================================

export interface V13TouchContext {
  readonly base: PitchSpriteAction;
  /** The ball just before the touch: its pace (m/s), its height (sim z), and where it came from. */
  readonly ballMs: number;
  readonly ballZ: number;
  /** cos between the ball's flight and his run (+1: it runs on with him, -1: he comes to meet it). */
  readonly alongRun: number;
  /** cos between his facing and the way to the ball (-1: it is behind him). */
  readonly ballAheadCos: number;
  /** How far the ball was off him (m). */
  readonly reachM: number;
  readonly speedMs: number;
  readonly oppM: number;
  readonly oppOnBack: boolean;
  readonly dri: number;
  readonly u: number;
}

const TURN_TOUCH_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'turn_sole_drag_spin',
  'turn_hook_inside_out',
  'turn_infront_lift',
]);
const DEAD_TOUCH_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'receive_trap',
  'trap_sole_kill',
  'side_trap_cushion',
]);
const RUN_TOUCH_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'trap_directional_inside',
  'trap_outside_speed',
]);
const HIGH_TOUCH_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'chest_trap',
  'trap_thigh',
  'trap_aerial_dead_kill',
]);
/** The engine poses a first touch is read from. */
export const V13_TOUCH_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  ...TURN_TOUCH_BASES,
  ...DEAD_TOUCH_BASES,
  ...RUN_TOUCH_BASES,
  ...HIGH_TOUCH_BASES,
  'lateral_stretch_reach',
]);

export function pickV13FirstTouch(c: V13TouchContext): V13MotionId | null {
  const k: V13Candidate[] = [];
  if (c.base === 'lateral_stretch_reach') {
    if (c.speedMs > 1.6) k.push({ id: 'trap_sliding_toe_rescue', w: 1 });
    return pickV13Candidate(k, c.u, 0.45);
  }
  if (c.base === 'chest_trap') {
    k.push({ id: 'trap_chest_drop_forward', w: 1 });
    return pickV13Candidate(k, c.u, 0.9);
  }
  if (c.base === 'trap_thigh') {
    k.push({ id: 'trap_thigh_pop_turn', w: 1 }, { id: 'trap_jump_instep_pluck', w: 0.5 });
    return pickV13Candidate(k, c.u, 0.7);
  }
  if (c.base === 'trap_aerial_dead_kill') {
    k.push({ id: 'trap_jump_instep_pluck', w: 1 });
    return pickV13Candidate(k, c.u, 0.7);
  }
  if (TURN_TOUCH_BASES.has(c.base)) {
    if (c.oppM < 9 && (c.oppOnBack || c.oppM < 4)) k.push({ id: 'trap_turn_press_roll', w: 1.4 });
    if (c.dri >= 78) k.push({ id: 'trap_outfront_flick_turn', w: 0.9 });
    if (c.base === 'turn_sole_drag_spin' && c.oppM < 4.5) k.push({ id: 'drib_press_spin_out', w: 0.7 });
    return pickV13Candidate(k, c.u, 0.5);
  }
  if (DEAD_TOUCH_BASES.has(c.base)) {
    if (c.ballMs > 11) k.push({ id: 'trap_shin_cushion_dead', w: 1 });
    if (c.speedMs > 1.8 && c.alongRun < -0.35) k.push({ id: 'trap_check_to_ball', w: 1.3 });
    if (c.ballAheadCos < -0.15 && c.reachM > 0.25) k.push({ id: 'trap_heel_back_control', w: 1.2 });
    if (c.oppM > 1.8 && c.oppM < 6 && c.speedMs < 3) k.push({ id: 'trap_sole_drag_inside', w: 0.8 });
    if (c.oppM > 6 && c.speedMs < 2.6) k.push({ id: 'trap_two_touch_settle', w: 1 });
    if (c.oppOnBack && c.oppM > 2.5 && c.oppM < 9 && c.speedMs < 3) k.push({ id: 'trap_shoulder_check_receive', w: 1 });
    if (c.ballZ > 0.07) k.push({ id: 'trap_jump_instep_pluck', w: 1.6 });
    if (c.ballZ > 0.05 && c.ballZ < 0.12) k.push({ id: 'trap_thigh_pop_turn', w: 1.5 });
    // the dropping ball popped up over the man closing in
    if (c.ballZ > 0.06 && c.oppM < 5.5 && c.dri >= 68) k.push({ id: 'drib_sombrero_pop', w: 1.8 });
    return pickV13Candidate(k, c.u, 0.6);
  }
  if (RUN_TOUCH_BASES.has(c.base)) {
    if (c.speedMs > 4.6) k.push({ id: 'trap_inside_across_sprint', w: 1.2 });
    if (c.speedMs > 2.2 && c.alongRun > 0.45) k.push({ id: 'trap_no_touch_let_run', w: 1 });
    if (c.speedMs < 3.6) k.push({ id: 'trap_backfoot_hip_open', w: 1 });
    return pickV13Candidate(k, c.u, 0.6);
  }
  return null;
}

// ============================================================================
// The carrier
// ============================================================================

export interface V13CarrierContext {
  /**
   * touch: a knock on his run; cut: the engine's own cut / hook; slow: over the ball in front of a man;
   * burst: away from a standing start; turn_new: his facing has just flipped (seen from the new side);
   * line: he knocks it down the flank.
   */
  readonly moment: 'touch' | 'cut' | 'slow' | 'burst' | 'turn_new' | 'line';
  readonly speedMs: number;
  /** The nearest opponent: how far, and where from his run (m ahead / m to the side). */
  readonly oppM: number;
  readonly oppAheadM: number;
  readonly oppSideM: number;
  readonly oppOnBack: boolean;
  /** 0 own goal line .. 1 theirs, and how far off the middle (0 .. 0.5). */
  readonly depth: number;
  readonly wide: number;
  /** His run bends in towards the middle. */
  readonly inward: boolean;
  readonly dri: number;
  readonly u: number;
}

/** Down in the corner of the attacking end. */
export const isCornerPocket = (depth: number, wide: number): boolean => depth > 0.74 && wide > 0.27;

export function pickV13Carrier(c: V13CarrierContext): V13MotionId | null {
  const k: V13Candidate[] = [];
  const manAhead = c.oppM < 5.5 && c.oppAheadM > 0.4;
  const inBox = c.depth > 0.84 && c.wide < 0.3;
  switch (c.moment) {
    case 'touch': {
      if (manAhead && c.dri >= 72) k.push({ id: 'drib_double_touch_push', w: 1 });
      if (manAhead && c.dri >= 80) k.push({ id: 'drib_inout_elastic_run', w: 1 });
      if (manAhead) k.push({ id: 'drib_shoulder_feint_go', w: 1 });
      if (manAhead && c.dri >= 76 && c.speedMs < 6.4) k.push({ id: 'drib_double_stepover_run', w: c.wide > 0.22 ? 1.2 : 0.6 });
      if (manAhead && c.wide > 0.24 && !c.inward) k.push({ id: 'drib_scissors_cut_out', w: 1.2 });
      if (c.speedMs > 5 && Math.abs(c.oppAheadM) < 1.6 && c.oppM < 3) k.push({ id: 'drib_outside_push_lean', w: 1.4 });
      if (c.wide > 0.36 && c.speedMs > 5) k.push({ id: 'drib_touchline_knock_run', w: 1 });
      return pickV13Candidate(k, c.u, 0.62);
    }
    case 'cut': {
      if (inBox) k.push({ id: 'drib_box_short_cut', w: 1.8 });
      if (c.wide > 0.2 && c.inward) k.push({ id: 'drib_heel_chop_inside', w: 1.2 });
      if (c.speedMs > 4.4) k.push({ id: 'drib_cut_back_hard', w: 1 });
      if (c.speedMs < 3.4 && c.oppM < 4) k.push({ id: 'drib_sole_stop_go', w: 0.7 });
      return pickV13Candidate(k, c.u, 0.6);
    }
    case 'slow': {
      if (manAhead) k.push({ id: 'drib_stepover_freeze_burst', w: c.dri >= 76 ? 1.2 : 0.4 });
      k.push({ id: 'drib_sole_stop_go', w: 0.9 });
      return pickV13Candidate(k, c.u, 0.5);
    }
    case 'burst':
      k.push({ id: 'drib_inverted_slow_fast', w: c.wide > 0.14 ? 1.2 : 0.6 });
      if (c.oppM < 4) k.push({ id: 'drib_sole_stop_go', w: 0.5 });
      return pickV13Candidate(k, c.u, 0.6);
    case 'turn_new': {
      if (isCornerPocket(c.depth, c.wide)) k.push({ id: 'drib_corner_shield_turn', w: 2.6 });
      if (c.oppM < 3.4 && c.dri >= 80) k.push({ id: 'drib_marseille_drag', w: 1.2 });
      if (c.oppM < 3.4 && c.oppOnBack) k.push({ id: 'drib_press_spin_out', w: 1 });
      if (c.oppM < 7 && c.dri >= 74) k.push({ id: 'drib_cruyff_tuck_behind', w: 1.2 });
      return pickV13Candidate(k, c.u, 0.7);
    }
    case 'line':
      if (c.wide > 0.3) k.push({ id: 'drib_touchline_knock_run', w: 1 });
      return pickV13Candidate(k, c.u, 0.7);
  }
}

/** The ball flicked up over a man (the engine's sombrero, its scooped turn): it really leaves the turf. */
export function pickV13LiftedSkill(base: PitchSpriteAction, dri: number, u: number): V13MotionId | null {
  if (base === 'skill_sombrero') return dri >= 86 && u < 0.45 ? 'drib_rainbow_flick' : 'drib_sombrero_pop';
  if (base === 'skill_scoop_turn') return u < 0.5 ? 'drib_rainbow_flick' : u < 0.75 ? 'drib_sombrero_pop' : null;
  return null;
}

// ============================================================================
// Passes, crosses
// ============================================================================

export interface V13PassContext {
  readonly base: PitchSpriteAction;
  readonly flight: 'ground_pass' | 'through_ball' | 'long_switch' | 'cross' | 'other';
  readonly distM: number;
  /** Apex of the flight (sim z), and the height it was struck at. */
  readonly arcZ: number;
  readonly fromZ: number;
  readonly speedMs: number;
  readonly depth: number;
  readonly wide: number;
  readonly firstTime: boolean;
  /** Where it is meant to land. */
  readonly destDepth: number;
  readonly destWide: number;
  readonly pas: number;
  readonly u: number;
}

/** The engine poses a pass / cross is struck in. */
export const V13_PASS_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'pass_kick',
  'power_kick',
  'backheel_pass',
  'first_time_flick',
  'pass_trivela',
  'no_look_disguise_pass',
  'pass_sliding_save',
  'chip_dink',
  'volley_kick',
]);

export function pickV13Pass(c: V13PassContext): V13MotionId | null {
  const k: V13Candidate[] = [];
  const lofted = c.arcZ > 0.12;
  if (c.base === 'backheel_pass') {
    k.push({ id: 'pass_heel_flick_onetouch', w: 1 });
    return pickV13Candidate(k, c.u, c.firstTime ? 0.7 : 0.4);
  }
  if (c.base === 'no_look_disguise_pass') return pickV13Candidate([{ id: 'pass_no_look_slip', w: 1 }], c.u, 0.65);
  if (c.base === 'pass_trivela') {
    return pickV13Candidate([{ id: 'pass_outfront_slide_through', w: 1 }], c.u, 0.6);
  }
  if (c.base === 'pass_sliding_save') {
    return c.depth > 0.5 ? pickV13Candidate([{ id: 'pass_slide_cross_byline', w: 1 }], c.u, 0.8) : null;
  }
  if (c.flight === 'cross') {
    if (c.speedMs > 4 && c.depth > 0.8) k.push({ id: 'pass_slide_cross_byline', w: 1 });
    if (c.depth < 0.86 && c.wide > 0.18) k.push({ id: 'pass_early_curl_cross', w: 1.3 });
    if (lofted && c.wide < 0.3) k.push({ id: 'pass_box_lob_float', w: 1.2 });
    return pickV13Candidate(k, c.u, 0.55);
  }
  if (c.fromZ > 0.05 && c.distM > 16) k.push({ id: 'pass_half_volley_long', w: 2 });
  if (lofted) {
    if (c.destDepth > 0.82 && c.destWide < 0.24 && c.distM < 34) k.push({ id: 'pass_box_lob_float', w: 1.4 });
    if (c.distM < 25) k.push({ id: 'pass_scoop_dink_over', w: 1.4 });
    if (c.firstTime && c.distM > 18) k.push({ id: 'pass_half_volley_long', w: 1.2 });
    return pickV13Candidate(k, c.u, 0.6);
  }
  if (c.speedMs > 3.6) k.push({ id: 'pass_run_stride_side', w: 1.3 });
  if (c.flight === 'through_ball') {
    k.push({ id: 'pass_outfront_slide_through', w: 1 });
    if (c.pas >= 84) k.push({ id: 'pass_no_look_slip', w: 0.5 });
  }
  if (c.distM < 10 && c.speedMs < 3.2) k.push({ id: 'pass_push_short_set', w: 1 });
  if (c.distM > 19) k.push({ id: 'pass_instep_zip_line', w: 1.4 });
  return pickV13Candidate(k, c.u, 0.46);
}

// ============================================================================
// Shots
// ============================================================================

export interface V13ShotContext {
  readonly base: PitchSpriteAction;
  readonly shotStyle: string | null;
  /** Height the ball was struck at (sim z), and where it is going: metres off the middle of the goal. */
  readonly strikeZ: number;
  readonly endZ: number;
  readonly distM: number;
  /** Lateral metres from the shooter to the point he aims at, along the goal line (+ = the far side). */
  readonly farSideM: number;
  /** Degrees between his facing before the strike and the goal. */
  readonly offGoalDeg: number;
  readonly speedMs: number;
  readonly ownedSec: number;
  readonly defM: number;
  readonly keeperM: number;
  /** cos between the ball he met and the shot (first-time finishes). */
  readonly firstTime: boolean;
  readonly headed: boolean;
  readonly scramble: boolean;
  /** Squared across for him: an open goal. */
  readonly tapIn: boolean;
  readonly penalty: boolean;
  readonly penaltyCentre: boolean;
  readonly sho: number;
  readonly dri: number;
  readonly u: number;
}

export function pickV13Shot(c: V13ShotContext): V13MotionId | null {
  const k: V13Candidate[] = [];
  if (c.penalty) {
    if (c.penaltyCentre && c.dri >= 80) k.push({ id: 'pk_panenka_dink', w: 2 });
    k.push({ id: 'pk_power_runup', w: 1 });
    return pickV13Candidate(k, c.u, 0.9);
  }
  if (c.headed) {
    if (c.strikeZ < 0.2) k.push({ id: 'shot_diving_header_low', w: 1.2 });
    if (c.base !== 'shot_diving_header') k.push({ id: 'shot_header_power_neck', w: 1 });
    if (c.distM < 9) k.push({ id: 'shot_bundle_chest_in', w: 1.4 });
    return pickV13Candidate(k, c.u, 0.62);
  }
  if (c.distM < 10.5 && (c.keeperM > 4.6 || c.tapIn)) k.push({ id: 'shot_empty_net_tap', w: 2.4 });
  if (c.distM < 11.5 && (c.scramble || c.defM < 2)) k.push({ id: 'shot_scramble_stab', w: 1.6 });
  if (c.distM < 9 && c.firstTime && c.strikeZ > 0.07) k.push({ id: 'shot_bundle_chest_in', w: 0.8 });
  if (c.strikeZ > 0.05) {
    if (c.strikeZ > 0.17 && c.offGoalDeg > 70) k.push({ id: 'shot_overhead_fall_back', w: 2.4 });
    if (c.strikeZ > 0.12) k.push({ id: 'shot_overhead_fall_back', w: 0.7 });
    k.push({ id: 'shot_diving_volley', w: 1.1 }, { id: 'shot_half_volley_cannon', w: c.distM > 13 ? 1.8 : 0.8 });
    return pickV13Candidate(k, c.u, 0.62);
  }
  if (c.offGoalDeg > 80 || (c.firstTime && c.distM < 12 && c.dri >= 76)) k.push({ id: 'shot_heel_flick_goal', w: c.dri >= 78 ? 1.4 : 0.7 });
  if (c.offGoalDeg > 48 && c.ownedSec > 0.25) k.push({ id: 'shot_turn_and_hit', w: 1.6 });
  if (c.dri >= 78 && c.distM < 27 && c.speedMs < 7) k.push({ id: 'shot_rabona_strike', w: 1.1 });
  if (c.dri >= 80 && c.distM < 16 && c.keeperM < 12) k.push({ id: 'shot_no_look_touch', w: 0.8 });
  if (c.shotStyle === 'trivela_curler' || (c.sho >= 80 && c.farSideM < -1)) k.push({ id: 'shot_outfront_power', w: 1 });
  if (c.speedMs > 4.4) k.push({ id: 'shot_run_through_stride', w: 1.3 });
  if (c.distM < 19 && c.farSideM < -1) k.push({ id: 'shot_near_post_smash', w: 1.1 });
  if (c.farSideM > 1.2 && c.endZ < 0.16) k.push({ id: 'shot_far_post_low_inside', w: 1.2 });
  return pickV13Candidate(k, c.u, 0.72);
}

// ============================================================================
// Defending
// ============================================================================

export interface V13TackleContext {
  /** A man on the ball he went in on (false: a pass / shot he threw himself at). */
  readonly onMan: boolean;
  readonly speedMs: number;
  readonly fromBehind: boolean;
  /** Metres to the ball as he goes. */
  readonly reachM: number;
  readonly depth: number;
  readonly u: number;
}

export function pickV13Tackle(c: V13TackleContext): V13MotionId | null {
  const k: V13Candidate[] = [];
  if (!c.onMan) k.push({ id: 'def_lane_stretch_cut', w: 1.6 });
  if (c.speedMs > 4.6 && (c.fromBehind || c.depth < 0.34)) k.push({ id: 'def_recovery_slide_long', w: 1.3 });
  if (c.speedMs > 2.6) k.push({ id: 'def_slide_hook_sweep', w: 0.9 });
  if (c.onMan && c.speedMs < 4.6 && c.reachM < 2.4) k.push({ id: 'def_poke_lunge_step', w: 1.5 });
  return pickV13Candidate(k, c.u, 0.52);
}

export function pickV13Block(speedMs: number, distToShooterM: number, u: number): V13MotionId | null {
  const k: V13Candidate[] = [];
  if (speedMs < 4.2) k.push({ id: 'def_block_hands_behind', w: 1.2 });
  if (distToShooterM < 9 || speedMs >= 3) k.push({ id: 'def_block_full_body', w: 1 });
  return pickV13Candidate(k, u, 0.72);
}

export function pickV13DefendingHeader(depth: number, fromWide: boolean, u: number): V13MotionId | null {
  if (depth > 0.46) return null;
  return pickV13Candidate([{ id: 'def_high_jump_cross_cut', w: 1 }], u, fromWide || depth < 0.2 ? 0.8 : 0.45);
}

// ============================================================================
// The keeper
// ============================================================================

export interface V13SaveContext {
  readonly base: PitchSpriteAction;
  /** The ball's height (sim z) as he goes for it / meets it, its pace, and metres to the nearer post. */
  readonly z: number;
  readonly ballMs: number;
  readonly postM: number;
  /** Metres he has to cover sideways, and how far out it was struck. */
  readonly sideM: number;
  readonly rangeM: number;
  /** He made another save inside the last few seconds. */
  readonly second: boolean;
  readonly u: number;
}

const FEET_SAVES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_one_v_one_spread',
  'gk_smother_hold_ground',
  'gk_foot_sole_bait',
]);
const SET_SAVES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_low_collapse_save',
  'gk_low_scoop_collect',
  'gk_split_step_set',
  'gk_strong_parry',
]);
export const V13_SAVE_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_dive',
  'gk_tip_over_bar',
  'gk_mid_catch',
  'gk_high_claim',
  ...FEET_SAVES,
  'gk_low_collapse_save',
  'gk_strong_parry',
]);

export function pickV13Save(c: V13SaveContext): V13MotionId | null {
  const k: V13Candidate[] = [];
  if (c.base === 'gk_high_claim' || c.base === 'gk_mid_catch') {
    if (c.z > 0.14) k.push({ id: 'gk_claim_two_hand_land', w: 1 });
    return pickV13Candidate(k, c.u, 0.8);
  }
  if (c.base === 'gk_tip_over_bar') return pickV13Candidate([{ id: 'gk_top_corner_onehand', w: 1 }], c.u, 0.6);
  if (FEET_SAVES.has(c.base)) {
    k.push({ id: 'gk_spread_kneel_block', w: 1.2 }, { id: 'gk_foot_save_kick', w: 0.6 });
    return pickV13Candidate(k, c.u, 0.7);
  }
  if (c.base === 'gk_dive') {
    if (c.second) k.push({ id: 'gk_double_save_scramble', w: 3 });
    if (c.z > 0.19) k.push({ id: 'gk_top_corner_onehand', w: 1.6 });
    if (c.z < 0.14 && c.sideM > 1.2) k.push({ id: 'gk_low_corner_full_stretch', w: 1.2 });
    if (c.sideM < 1.2 && c.z < 0.14) k.push({ id: 'gk_foot_save_kick', w: 1.4 });
    if (c.rangeM < 9 && c.sideM < 2) k.push({ id: 'gk_spread_kneel_block', w: 1.4 });
    if (c.postM < 1.7 && c.sideM < 2.4) k.push({ id: 'gk_near_post_body_block', w: 2 });
    return pickV13Candidate(k, c.u, 0.66);
  }
  if (SET_SAVES.has(c.base)) {
    k.push({ id: 'gk_foot_save_kick', w: 1 });
    if (c.postM < 2) k.push({ id: 'gk_near_post_body_block', w: 1.6 });
    if (c.rangeM < 9) k.push({ id: 'gk_spread_kneel_block', w: 0.9 });
    return pickV13Candidate(k, c.u, 0.6);
  }
  return null;
}

export function pickV13KeeperDelivery(base: PitchSpriteAction, u: number): V13MotionId | null {
  if (base === 'gk_throw_roll') return pickV13Candidate([{ id: 'gk_bowl_roll_long', w: 1 }], u, 0.75);
  if (base === 'gk_side_volley_drop' || base === 'gk_punt_kick') {
    return pickV13Candidate([{ id: 'gk_drop_kick_half_volley', w: 1 }], u, 0.55);
  }
  return null;
}

// ============================================================================
// Goals
// ============================================================================

export interface V13CelebrationContext {
  readonly role: 'scorer' | 'mate';
  readonly minute: number;
  /** Goals for - against, just after this one. */
  readonly lead: number;
  readonly u: number;
}

export function pickV13Celebration(c: V13CelebrationContext): V13MotionId | null {
  if (c.role === 'mate') {
    return pickV13Candidate([{ id: 'story_team_hug', w: 1 }, { id: 'story_high_five', w: 0.8 }], c.u, 0.66);
  }
  // a late one that wins or saves the match: down on his knees in front of them
  if (c.minute >= 76 && (c.lead === 1 || c.lead === 0)) return c.u < 0.72 ? 'story_late_winner_slide' : 'story_run_to_fans';
  return pickV13Candidate([{ id: 'story_run_to_fans', w: 1 }, { id: 'story_badge_kiss', w: 0.8 }], c.u, 0.44);
}
