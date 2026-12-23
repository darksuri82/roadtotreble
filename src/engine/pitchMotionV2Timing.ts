/**
 * v13.0 when each body of the second motion library plays: its length, its touch / strike frames, the
 * leap drawn over the turf and the small effects of its key frames. Spread into the tables of
 * pitchPixelSprites (frame numbers are the strip's own frames; the test keeps them in range).
 */
import {
  V13_DEFEND_IDS,
  V13_DRIBBLE_IDS,
  V13_FIRST_TOUCH_IDS,
  V13_GESTURE_IDS,
  V13_KEEPER_IDS,
  V13_MOTION_IDS,
  V13_PASS_IDS,
  V13_SHOT_IDS,
  V13_STORY_IDS,
} from './pitchMotionActionIdsV2';
import type { V13BodyId, V13GestureId, V13MotionId } from './pitchMotionActionIdsV2';
import type { PitchActionKeyframeFx } from './pitchPixelSprites';
import type { PitchSpriteAction, PlayerAgentState } from './pitchSimTypes';

export const V13_MOTION_FAMILIES = {
  first_touch: V13_FIRST_TOUCH_IDS,
  dribble: V13_DRIBBLE_IDS,
  passing: V13_PASS_IDS,
  shooting: V13_SHOT_IDS,
  defending: V13_DEFEND_IDS,
  keeper: V13_KEEPER_IDS,
  story: V13_STORY_IDS,
} as const satisfies Record<string, readonly V13MotionId[]>;
export type V13MotionFamily = keyof typeof V13_MOTION_FAMILIES;

/** [frames, seconds] of each strip. */
const STRIP: Readonly<Record<V13MotionId, readonly [number, number]>> = {
  // first touch
  trap_turn_press_roll: [10, 0.56],
  trap_backfoot_hip_open: [8, 0.44],
  trap_chest_drop_forward: [10, 0.56],
  trap_shin_cushion_dead: [8, 0.44],
  trap_thigh_pop_turn: [10, 0.56],
  trap_outfront_flick_turn: [8, 0.42],
  trap_sole_drag_inside: [8, 0.46],
  trap_no_touch_let_run: [8, 0.44],
  trap_heel_back_control: [8, 0.46],
  trap_sliding_toe_rescue: [10, 0.62],
  trap_check_to_ball: [8, 0.46],
  trap_jump_instep_pluck: [8, 0.48],
  trap_two_touch_settle: [10, 0.66],
  trap_inside_across_sprint: [8, 0.38],
  trap_shoulder_check_receive: [8, 0.52],
  // dribble
  drib_double_touch_push: [10, 0.5],
  drib_inout_elastic_run: [8, 0.42],
  drib_shoulder_feint_go: [8, 0.46],
  drib_double_stepover_run: [12, 0.66],
  drib_marseille_drag: [12, 0.66],
  drib_scissors_cut_out: [10, 0.54],
  drib_heel_chop_inside: [8, 0.44],
  drib_stepover_freeze_burst: [12, 0.76],
  drib_touchline_knock_run: [10, 0.52],
  drib_corner_shield_turn: [12, 0.76],
  drib_box_short_cut: [8, 0.4],
  drib_inverted_slow_fast: [12, 0.78],
  drib_sombrero_pop: [10, 0.56],
  drib_rainbow_flick: [10, 0.6],
  drib_press_spin_out: [10, 0.54],
  drib_sole_stop_go: [10, 0.6],
  drib_outside_push_lean: [10, 0.52],
  drib_cruyff_tuck_behind: [10, 0.56],
  drib_cut_back_hard: [10, 0.54],
  // passing and set pieces
  pass_run_stride_side: [10, 0.46],
  pass_heel_flick_onetouch: [8, 0.4],
  pass_outfront_slide_through: [10, 0.48],
  pass_half_volley_long: [10, 0.5],
  pass_scoop_dink_over: [8, 0.42],
  pass_no_look_slip: [8, 0.42],
  pass_slide_cross_byline: [12, 0.76],
  pass_early_curl_cross: [10, 0.5],
  pass_box_lob_float: [8, 0.44],
  pass_push_short_set: [8, 0.4],
  pass_instep_zip_line: [10, 0.46],
  throw_in_quick_release: [8, 0.46],
  throw_in_runup_hurl: [12, 0.8],
  corner_inswing_runup: [12, 0.76],
  corner_arm_raise_signal: [10, 1.1],
  fk_curl_strike_runup: [12, 0.74],
  fk_wait_stance_breath: [12, 1.6],
  // shooting and in the air
  shot_rabona_strike: [10, 0.54],
  shot_outfront_power: [10, 0.52],
  shot_near_post_smash: [10, 0.5],
  shot_far_post_low_inside: [10, 0.5],
  shot_diving_volley: [12, 0.76],
  shot_half_volley_cannon: [12, 0.64],
  shot_overhead_fall_back: [12, 0.8],
  shot_no_look_touch: [8, 0.46],
  shot_empty_net_tap: [10, 0.6],
  shot_scramble_stab: [8, 0.42],
  shot_turn_and_hit: [12, 0.66],
  shot_heel_flick_goal: [10, 0.52],
  shot_diving_header_low: [12, 0.76],
  shot_bundle_chest_in: [10, 0.62],
  shot_header_power_neck: [12, 0.7],
  shot_run_through_stride: [10, 0.48],
  pk_panenka_dink: [12, 0.76],
  pk_power_runup: [12, 0.72],
  pk_breath_wait: [12, 1.7],
  // defending
  def_sidestep_delay_low: [10, 0.62],
  def_back_check_hold: [10, 0.66],
  def_shoulder_charge_win: [8, 0.46],
  def_shoulder_charge_lose: [10, 0.6],
  def_beaten_chase_turn: [10, 0.52],
  def_recovery_slide_long: [12, 0.8],
  def_block_hands_behind: [8, 0.5],
  def_block_full_body: [10, 0.64],
  def_lane_stretch_cut: [8, 0.46],
  def_high_jump_cross_cut: [12, 0.7],
  def_overhead_hook_clear: [10, 0.54],
  def_offside_arm_up: [8, 1.0],
  def_scramble_up_rush: [10, 0.58],
  def_slide_hook_sweep: [10, 0.64],
  def_poke_lunge_step: [8, 0.42],
  // the keeper
  gk_top_corner_onehand: [12, 0.76],
  gk_low_corner_full_stretch: [10, 0.6],
  gk_spread_kneel_block: [10, 0.6],
  gk_foot_save_kick: [8, 0.42],
  gk_claim_two_hand_land: [12, 0.76],
  gk_near_post_body_block: [8, 0.46],
  gk_double_save_scramble: [12, 0.74],
  gk_bowl_roll_long: [12, 0.72],
  gk_drop_kick_half_volley: [12, 0.66],
  gk_wall_organise_shout: [12, 1.5],
  gk_concede_turf_slap: [12, 1.9],
  gk_bounce_on_toes: [12, 1.2],
  gk_goal_kick_drive: [12, 0.7],
  // the story
  story_late_winner_slide: [12, 1.5],
  story_badge_kiss: [8, 0.92],
  story_run_to_fans: [8, 0.72],
  story_team_hug: [12, 1.5],
  story_high_five: [8, 0.8],
  story_console_pat: [12, 1.5],
  story_captain_rally_clap: [12, 1.35],
  story_protest_then_calm: [12, 1.6],
  story_var_square_gesture: [12, 1.4],
  story_sub_on_ready_hop: [12, 1.2],
  story_applause_overhead: [12, 1.7],
  story_booking_regret: [12, 1.7],
  story_woodwork_head_hold: [12, 1.8],
  story_injury_limp: [8, 0.94],
  story_hands_on_knees: [12, 2.0],
  story_sock_pull_up: [10, 1.4],
  story_shirt_wipe_face: [12, 1.5],
};

/** The gestures that run on as a cycle (a run to the fans, the badge, a limp). */
export const V13_LOOP_GESTURES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'story_run_to_fans',
  'story_badge_kiss',
  'story_injury_limp',
]);

export const V13_ACTION_TIMING = Object.fromEntries(
  V13_MOTION_IDS.map((id) => {
    const [n, sec] = STRIP[id];
    return [id, { loop: V13_LOOP_GESTURES.has(id), baseHz: Math.round((n / sec) * 10) / 10, durationSec: sec }];
  }),
) as Readonly<Record<V13MotionId, { readonly loop: boolean; readonly baseHz: number; readonly durationSec: number }>>;

export function resolveV13StripSec(action: V13MotionId): number {
  return STRIP[action][1];
}

const MOTION_SET: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(V13_MOTION_IDS);
const GESTURE_SET: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(V13_GESTURE_IDS);

/** One of the 115 (a play body or a gesture). */
export function isV13Motion(action: PitchSpriteAction): action is V13MotionId {
  return MOTION_SET.has(action);
}
/** A body that dresses a play action. */
export function isV13Body(action: PitchSpriteAction): action is V13BodyId {
  return MOTION_SET.has(action) && !GESTURE_SET.has(action);
}
/** A gesture over a man standing, walking or running in to a goal. */
export function isV13Gesture(action: PitchSpriteAction): action is V13GestureId {
  return GESTURE_SET.has(action);
}

/**
 * v13.0 looped poses: their clock is the gait's own running one, not the time since the pose began. A body
 * put on over one of them starts from its own beginning (it was past its end, and gone, after one step).
 */
export const LOOPED_DRESS_BASES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'idle',
  'jog',
  'sprint',
  'dribble_run',
  'shield_scan',
  'jockey_defend',
  'call_for_ball',
  'duel_clash',
  'gk_ready',
  'knock_on_sprint',
  'dribble_sprint',
  'chase_sprint',
  'gk_sidestep_shuffle',
  'walk_scan',
  'tempo_stride',
  'dribble_slow_stalk',
  'stop_and_go_burst',
  'decel_plant_cut',
  'backpedal_track',
  'gk_hold_scan',
  'set_piece_screen_block',
  'jostle_sprint',
  'gk_sprint_rush',
  'gk_backpedal_track',
  'gk_hold_walk_cradle',
  'gk_foot_sole_bait',
  'gk_smother_hold_ground',
  'gk_hold_bounce',
  'gk_hold_jog_scan',
  'side_shuffle_hop',
]);

/** Where the clock of a body put on over `base` starts: with the base strip, or its own start over a looped pose. */
export function dressStartTimer(agent: Pick<PlayerAgentState, 'spriteAnimTimer'>, base: PitchSpriteAction | null): number {
  return base && !LOOPED_DRESS_BASES.has(base) ? Math.max(0, agent.spriteAnimTimer) : 0;
}

/** The one-shots (everything but the running cycles): each plays out once from its first frame. */
export const V13_ONE_SHOT_IDS: readonly V13MotionId[] = V13_MOTION_IDS.filter((id) => !V13_LOOP_GESTURES.has(id));

/** The touch frames of the bodies with no strike effect (the strikes take theirs from the effect cue). */
export const V13_CONTACT_FRAMES: Readonly<Partial<Record<V13MotionId, readonly number[]>>> = {
  trap_turn_press_roll: [2],
  trap_backfoot_hip_open: [3],
  trap_chest_drop_forward: [3],
  trap_shin_cushion_dead: [2],
  trap_thigh_pop_turn: [3],
  trap_outfront_flick_turn: [3],
  trap_sole_drag_inside: [2],
  trap_no_touch_let_run: [2],
  trap_heel_back_control: [3],
  trap_sliding_toe_rescue: [4],
  trap_check_to_ball: [4],
  trap_jump_instep_pluck: [2],
  trap_two_touch_settle: [2, 6],
  trap_inside_across_sprint: [2],
  trap_shoulder_check_receive: [3],
  drib_double_touch_push: [2, 5],
  drib_inout_elastic_run: [2, 4],
  drib_shoulder_feint_go: [3],
  drib_double_stepover_run: [3, 8],
  drib_marseille_drag: [2, 6],
  drib_scissors_cut_out: [2, 5],
  drib_heel_chop_inside: [3],
  drib_stepover_freeze_burst: [4, 9],
  drib_touchline_knock_run: [3],
  drib_corner_shield_turn: [2, 8],
  drib_box_short_cut: [3],
  drib_inverted_slow_fast: [4, 8],
  drib_sombrero_pop: [3],
  drib_rainbow_flick: [4],
  drib_press_spin_out: [2],
  drib_sole_stop_go: [2],
  drib_outside_push_lean: [2],
  drib_cruyff_tuck_behind: [5],
  drib_cut_back_hard: [4],
  def_sidestep_delay_low: [4],
  def_back_check_hold: [2],
  def_shoulder_charge_win: [3],
  def_shoulder_charge_lose: [2],
  def_beaten_chase_turn: [4],
  def_recovery_slide_long: [4],
  def_block_hands_behind: [3],
  def_block_full_body: [3],
  def_lane_stretch_cut: [3],
  def_scramble_up_rush: [2],
  def_slide_hook_sweep: [3],
  def_poke_lunge_step: [3],
  throw_in_quick_release: [4],
  throw_in_runup_hurl: [6],
  gk_bowl_roll_long: [7],
};

/** Extra lift of a real leap (sprite px a frame), over the lift the 64 px cell has room for. */
export const V13_SCREEN_LIFT: Readonly<Partial<Record<V13MotionId, readonly number[]>>> = {
  shot_header_power_neck: [0, 1, 3, 5, 6, 6, 5, 3, 1, 0, 0, 0],
  def_high_jump_cross_cut: [0, 1, 3, 5, 6, 6, 5, 3, 1, 0, 0, 0],
  shot_overhead_fall_back: [0, 1, 3, 5, 7, 7, 5, 2, 0, 0, 0, 0],
  gk_claim_two_hand_land: [0, 1, 3, 4, 5, 4, 3, 1, 0, 0, 0, 0],
  trap_jump_instep_pluck: [0, 1, 2, 2, 1, 0, 0, 0],
};

const BACK = Math.PI;
const step = (frame: number, count = 2): PitchActionKeyframeFx => ({ frame, kind: 'dust_burst', count, turn: BACK });
const plant = (frame: number, count = 2, ahead = 0.004): PitchActionKeyframeFx => ({ frame, kind: 'dust_burst', count, ahead });
const turf = (frame: number, count = 3, ahead = 0.005): PitchActionKeyframeFx => ({ frame, kind: 'turf_spray', count, ahead });
const kicked = (frame: number, count = 3): PitchActionKeyframeFx => ({ frame, kind: 'turf_spray', count, turn: BACK });
const land = (frame: number, count = 3): PitchActionKeyframeFx => ({ frame, kind: 'puff_cloud', count });
const arc = (frame: number, sizeMult: number, z = 0.08): PitchActionKeyframeFx => ({ frame, kind: 'kick_arc', sizeMult, ahead: 0.008, z, skipOnShot: true });
const volley = (frame: number, z: number): PitchActionKeyframeFx => ({ frame, kind: 'volley_spark', count: 3, ahead: 0.008, z, skipOnShot: true });
const thud = (frame: number, z: number): PitchActionKeyframeFx => ({ frame, kind: 'air_ring', sizeMult: 0.6, ahead: 0.004, z, color: '#f1f5f9' });
const lines = (frame: number, count = 2): PitchActionKeyframeFx => ({ frame, kind: 'speed_lines', count, minSpeed: 7, only1x: true });

export const V13_KEYFRAME_FX: Readonly<Partial<Record<V13MotionId, readonly PitchActionKeyframeFx[]>>> = {
  // first touch: a scuff where the boot plants, nothing more
  trap_turn_press_roll: [plant(2, 1), kicked(7, 2)],
  trap_backfoot_hip_open: [plant(3, 1)],
  trap_chest_drop_forward: [thud(3, 0.5), plant(5, 1)],
  trap_thigh_pop_turn: [plant(5, 1), kicked(8, 2)],
  trap_outfront_flick_turn: [kicked(5, 2)],
  trap_sole_drag_inside: [plant(3, 1)],
  trap_heel_back_control: [plant(3, 1, -0.003)],
  trap_sliding_toe_rescue: [turf(3, 4), { frame: 4, kind: 'skid_mark' }, step(8, 1)],
  trap_jump_instep_pluck: [step(0, 1), land(5, 2)],
  trap_inside_across_sprint: [kicked(3, 2)],
  // dribble
  drib_double_touch_push: [plant(2, 1), plant(5, 1), kicked(8, 2)],
  drib_inout_elastic_run: [plant(4, 1), kicked(6, 2)],
  drib_shoulder_feint_go: [plant(3, 2), kicked(5, 3), lines(7, 1)],
  drib_double_stepover_run: [plant(3, 1), plant(8, 1), kicked(10, 2)],
  drib_marseille_drag: [plant(2, 1), plant(6, 1), kicked(10, 3)],
  drib_scissors_cut_out: [plant(4, 1), kicked(6, 3)],
  drib_heel_chop_inside: [land(5, 1), kicked(6, 2)],
  drib_stepover_freeze_burst: [plant(4, 2), kicked(9, 4), lines(11, 2)],
  drib_touchline_knock_run: [kicked(4, 3), lines(6, 2), lines(9, 2)],
  drib_corner_shield_turn: [plant(2, 1), plant(8, 1), kicked(10, 3)],
  drib_box_short_cut: [plant(1, 1), plant(4, 1)],
  drib_inverted_slow_fast: [plant(6, 1), kicked(9, 3), lines(11, 1)],
  drib_sombrero_pop: [plant(2, 1), kicked(8, 2)],
  drib_rainbow_flick: [step(3, 1), land(7, 1), kicked(9, 2)],
  drib_press_spin_out: [plant(2, 2), kicked(6, 4), lines(8, 1)],
  drib_sole_stop_go: [turf(2, 3), plant(2, 2), kicked(8, 3)],
  drib_outside_push_lean: [kicked(4, 2)],
  drib_cruyff_tuck_behind: [plant(4, 1), kicked(8, 2)],
  drib_cut_back_hard: [turf(2, 4), { frame: 3, kind: 'skid_mark' }, kicked(7, 3)],
  // passing: a small arc off the boot (a shot draws its own burst)
  pass_run_stride_side: [arc(3, 0.55)],
  pass_heel_flick_onetouch: [{ frame: 3, kind: 'kick_arc', sizeMult: 0.45, ahead: -0.006, z: 0.08, turn: BACK, skipOnShot: true }],
  pass_outfront_slide_through: [arc(4, 0.65)],
  pass_half_volley_long: [plant(2, 1), volley(4, 0.14), kicked(4, 2)],
  pass_scoop_dink_over: [arc(3, 0.5, 0.12), turf(3, 2)],
  pass_no_look_slip: [arc(3, 0.5)],
  pass_slide_cross_byline: [turf(2, 4), { frame: 3, kind: 'skid_mark' }, arc(4, 0.75), turf(6, 3)],
  pass_early_curl_cross: [plant(2, 1), arc(4, 0.9), kicked(4, 2)],
  pass_box_lob_float: [arc(3, 0.6, 0.14)],
  pass_push_short_set: [arc(3, 0.4)],
  pass_instep_zip_line: [plant(2, 2), arc(4, 0.85), kicked(4, 2)],
  throw_in_runup_hurl: [step(2, 1), plant(4, 2), { frame: 9, kind: 'turf_spray', count: 2, turn: BACK, ahead: -0.004 }],
  corner_inswing_runup: [step(2, 1), plant(4, 2), arc(6, 0.95), kicked(6, 2)],
  fk_curl_strike_runup: [step(2, 1), plant(4, 2), arc(6, 0.95), kicked(6, 3)],
  // shooting
  shot_rabona_strike: [plant(2, 1), arc(4, 0.9), kicked(4, 2)],
  shot_outfront_power: [plant(2, 2), arc(4, 1), kicked(4, 3)],
  shot_near_post_smash: [plant(2, 1), arc(3, 0.95), land(6, 1)],
  shot_far_post_low_inside: [plant(2, 1), arc(4, 0.8), kicked(4, 2)],
  shot_diving_volley: [step(1, 3), volley(4, 0.32), land(8, 3), turf(9, 3)],
  shot_half_volley_cannon: [step(2, 1), plant(4, 3), volley(6, 0.1), kicked(6, 4), land(9, 2)],
  shot_overhead_fall_back: [step(1, 3), volley(4, 0.8), land(9, 4), turf(9, 2)],
  shot_no_look_touch: [arc(3, 0.6)],
  shot_empty_net_tap: [arc(3, 0.45)],
  shot_scramble_stab: [turf(2, 3), arc(2, 0.55), plant(4, 1)],
  shot_turn_and_hit: [plant(2, 2), arc(6, 0.95), kicked(6, 3)],
  shot_heel_flick_goal: [{ frame: 4, kind: 'kick_arc', sizeMult: 0.6, ahead: -0.006, z: 0.1, turn: BACK, skipOnShot: true }],
  shot_diving_header_low: [step(1, 3), { frame: 5, kind: 'header_shock', count: 1, atHead: true, ahead: 0.005, skipOnShot: true }, land(7, 3), turf(8, 3)],
  shot_bundle_chest_in: [{ frame: 3, kind: 'impact_flash', ahead: 0.004, z: 0.45, skipOnShot: true }, land(7, 2), turf(7, 2)],
  shot_header_power_neck: [step(1, 3), { frame: 5, kind: 'header_shock', count: 1, atHead: true, ahead: 0.005, skipOnShot: true }, land(10, 2)],
  shot_run_through_stride: [arc(3, 0.85), kicked(3, 2), lines(6, 1)],
  pk_panenka_dink: [step(1, 1), plant(4, 1), arc(6, 0.5, 0.12)],
  pk_power_runup: [step(2, 2), plant(4, 3), arc(6, 1.05), kicked(6, 4), land(9, 1)],
  // defending
  def_sidestep_delay_low: [plant(4, 1), plant(8, 1)],
  def_shoulder_charge_win: [{ frame: 3, kind: 'duel_spark', count: 2, ahead: 0.002, z: 0.7 }, step(2, 2)],
  def_shoulder_charge_lose: [{ frame: 2, kind: 'duel_spark', count: 2, ahead: -0.002, z: 0.7 }, plant(6, 2)],
  def_beaten_chase_turn: [plant(2, 2), kicked(6, 3)],
  def_recovery_slide_long: [step(1, 2), turf(3, 4), { frame: 4, kind: 'skid_mark' }, turf(6, 3)],
  def_block_hands_behind: [thud(3, 0.4), plant(2, 1)],
  def_block_full_body: [step(1, 2), thud(3, 0.4), land(7, 3), turf(7, 2)],
  def_lane_stretch_cut: [plant(2, 2), turf(3, 2)],
  def_high_jump_cross_cut: [step(1, 3), { frame: 5, kind: 'header_shock', count: 1, atHead: true, ahead: 0.005 }, land(9, 3)],
  def_overhead_hook_clear: [plant(2, 1), volley(3, 0.6)],
  def_scramble_up_rush: [step(4, 2), kicked(6, 3)],
  def_slide_hook_sweep: [turf(2, 3), { frame: 3, kind: 'skid_mark' }, turf(5, 3)],
  def_poke_lunge_step: [plant(3, 2)],
  // the keeper
  gk_top_corner_onehand: [step(1, 3), { frame: 5, kind: 'glove_spark', count: 3, atHead: true, ahead: 0.007 }, land(9, 3)],
  gk_low_corner_full_stretch: [step(1, 2), { frame: 3, kind: 'glove_spark', count: 4, ahead: 0.008, z: 0.1 }, turf(5, 4), land(5, 2)],
  gk_spread_kneel_block: [turf(2, 3), { frame: 3, kind: 'save_starburst', ahead: 0.005, z: 0.25 }],
  gk_foot_save_kick: [plant(1, 2), { frame: 3, kind: 'save_starburst', ahead: 0.007, z: 0.18 }],
  gk_claim_two_hand_land: [step(1, 2), { frame: 4, kind: 'claim_glint', atHead: true, ahead: 0.003 }, land(8, 2)],
  gk_near_post_body_block: [{ frame: 3, kind: 'glove_spark', count: 3, ahead: 0.004, z: 0.45 }, plant(3, 2)],
  gk_double_save_scramble: [plant(4, 2), { frame: 7, kind: 'glove_spark', count: 4, ahead: 0.007, z: 0.4 }, land(9, 3)],
  gk_bowl_roll_long: [plant(6, 2)],
  gk_drop_kick_half_volley: [step(2, 1), plant(4, 2), volley(6, 0.12), kicked(6, 3)],
  gk_goal_kick_drive: [step(1, 2), plant(4, 2), arc(6, 1), kicked(6, 3)],
  gk_concede_turf_slap: [land(2, 2), turf(4, 3)],
  // the story
  story_late_winner_slide: [turf(2, 4), { frame: 3, kind: 'skid_mark' }, turf(4, 4), turf(6, 3)],
  story_sub_on_ready_hop: [plant(8, 1, 0)],
};

/** How far each frame of a dive is laid along the goal line (0 the strip as drawn .. 1 flat along it). */
export const V13_KEEPER_DIVE_ROLL_WEIGHTS: Readonly<Partial<Record<V13MotionId, readonly number[]>>> = {
  gk_top_corner_onehand: [0, 0, 0.4, 0.65, 0.85, 1, 1, 1, 1, 1, 1, 1],
  gk_low_corner_full_stretch: [0, 0.2, 0.6, 1, 1, 1, 1, 1, 1, 1],
  gk_double_save_scramble: [1, 0.9, 0.6, 0.25, 0, 0, 0.45, 0.85, 1, 1, 1, 1],
};

/** Off the ground on its key frames: the shadow thins and leaves the boots. */
export const V13_AIRBORNE_BODIES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'shot_diving_volley',
  'shot_overhead_fall_back',
  'shot_diving_header_low',
  'shot_header_power_neck',
  'def_high_jump_cross_cut',
  'gk_top_corner_onehand',
  'gk_claim_two_hand_land',
]);
/** Laid out along the turf: a long contact shadow. */
export const V13_GROUNDED_SLIDE_BODIES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'trap_sliding_toe_rescue',
  'pass_slide_cross_byline',
  'def_recovery_slide_long',
  'def_slide_hook_sweep',
  'story_late_winner_slide',
]);
/** Bodies down on the turf (or falling, or getting up off it): a man lying down never swaps sides. */
export const ON_THE_TURF_BODIES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  ...V13_GROUNDED_SLIDE_BODIES,
  'shot_diving_volley',
  'shot_overhead_fall_back',
  'shot_diving_header_low',
  'def_scramble_up_rush',
  'slide_tackle',
  'recovery_hook_tackle',
  'diving_tap_in',
  'shot_diving_header',
  'shot_stretch_slide_finish',
  'foul_trip_fall',
  'foul_get_up',
  'slip_sit_fall',
  'slip_sprawl_fall',
  'scramble_get_up',
  'celebrate_knee_slide',
]);
/** The keeper's bodies that lie along his goal line. */
export const V13_ALONG_LINE_BODIES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_top_corner_onehand',
  'gk_low_corner_full_stretch',
  'gk_double_save_scramble',
]);
