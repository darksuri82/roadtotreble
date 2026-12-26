/** Shared by the v13.0 pitch tests: real squads, a half to play, a figure to bake. */
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { bakePitchPlayerFrameGrid } from '../engine/pitchPixelSprites';
import type { PitchSpriteStripCanvas } from '../engine/pitchPixelSprites';
import type { PixelGrid } from '../engine/pixelGrid';
import { createPitchSimState } from '../engine/pitchSimEngine';
import type { PitchSimState, PitchSimTeamInput } from '../engine/pitchSimTypes';
import { makePlayerAppearance } from '../types/appearance';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';

export const FORMS = ['4-3-3', '4-2-3-1', '3-5-2'] as const;
export const TACTICS: readonly TacticId[] = ['balanced', 'possession', 'counter', 'gegenpressing', 'wingplay'];
export const MAX_TICKS = 60 * 60 * 30;

function squad(form: (typeof FORMS)[number], lo: number, hi: number, salt: number): Player[] {
  const used = new Set<string>();
  const pool = ALL_PLAYERS.filter((p) => p.ovr >= lo && p.ovr < hi);
  return FORMATIONS[form].slots.map((slot, idx) => {
    const cands = pool.filter((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition);
    const pick =
      cands[(salt * 7 + idx) % Math.max(1, cands.length)] ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}

export interface HalfOptions {
  readonly half?: 1 | 2;
  readonly over?: Partial<Parameters<typeof createPitchSimState>[0]>;
}

/** One live half: seeds walk through formations, tactics, squad levels and the five leagues. */
export function makeHalf(seedIdx: number, tag: string, opts: HalfOptions = {}): PitchSimState {
  const form = FORMS[seedIdx % FORMS.length];
  const tactic = TACTICS[seedIdx % TACTICS.length];
  const mine = squad(form, 76 + (seedIdx % 3) * 4, 92, seedIdx);
  const league = LEAGUES[seedIdx % LEAGUES.length];
  const opp = league.clubs[(seedIdx * 5) % league.clubs.length];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  const half = opts.half ?? 1;
  const home: PitchSimTeamInput = {
    formation: form,
    tactic,
    starters: mine,
    chemistry: calculateChemistry(form, mine, tactic, null),
    managerTraitId: null,
    managerOvr: 84,
    enteredAtMinute: {},
  };
  const away: PitchSimTeamInput = {
    formation: '4-3-3',
    tactic: TACTICS[(seedIdx + 2) % TACTICS.length],
    starters: oppStarters,
    chemistry: calculateChemistry('4-3-3', oppStarters, 'balanced', null),
    managerTraitId: null,
    managerOvr: 82,
    enteredAtMinute: {},
  };
  return createPitchSimState({
    seed: `${tag}-${seedIdx}`,
    homeTeamId: 'user',
    awayTeamId: opp.id,
    home,
    away,
    startMinute: half === 1 ? 0 : 45,
    endMinute: half === 1 ? 45 : 90,
    half,
    targetHomePossession: 52,
    homeShotsTarget: 6,
    awayShotsTarget: 5,
    homeShotsOnTargetTarget: 3,
    awayShotsOnTargetTarget: 2,
    homeXgTarget: 0.62,
    awayXgTarget: 0.45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: [],
    preHandledKeys: [],
    ...opts.over,
  });
}

export function bakeFrame(frameIndex: number, tier: 'S' | 'M' | 'L' = 'M', isGk = false): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance: makePlayerAppearance(tier, 3, 'short_neat', 'dark_brown', 'normal'),
    kitPrimary: isGk ? '#16a34a' : '#c8102e',
    kitSecondary: '#ffffff',
    isGk,
    playerId: 'v1300-ref',
  });
}

/** Which cells of a frame are drawn. */
export function maskOf(grid: PixelGrid): Uint8Array {
  const m = new Uint8Array(grid.w * grid.h);
  for (let y = 0; y < grid.h; y += 1) for (let x = 0; x < grid.w; x += 1) if (grid.get(x, y)) m[y * grid.w + x] = 1;
  return m;
}

/** Separate 4-connected figures in a frame (1: one man in one piece). */
export function countPieces(mask: Uint8Array, w: number): number {
  const seen = new Uint8Array(mask.length);
  let pieces = 0;
  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i] || seen[i]) continue;
    pieces += 1;
    const stack = [i];
    seen[i] = 1;
    while (stack.length > 0) {
      const c = stack.pop() as number;
      const x = c % w;
      for (const n of [x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w]) {
        if (n < 0 || n >= mask.length || !mask[n] || seen[n]) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
  }
  return pieces;
}

export function nullCanvas(w: number, h: number): PitchSpriteStripCanvas {
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: '#000',
    clearRect: () => undefined,
    fillRect: () => undefined,
    drawImage: () => undefined,
    createImageData: (iw: number, ih: number) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
    putImageData: () => undefined,
  };
  return { width: w, height: h, getContext: () => ctx as unknown as CanvasRenderingContext2D };
}

/** New bodies that leave the ground in at least one frame. */
export const V13_AIRBORNE_ACTIONS: readonly string[] = [
  'trap_thigh_pop_turn', 'trap_no_touch_let_run', 'trap_jump_instep_pluck', 'drib_double_touch_push',
  'drib_marseille_drag', 'drib_heel_chop_inside', 'drib_rainbow_flick', 'pass_half_volley_long',
  'shot_outfront_power', 'shot_near_post_smash', 'shot_diving_volley', 'shot_half_volley_cannon',
  'shot_overhead_fall_back', 'shot_heel_flick_goal', 'shot_diving_header_low', 'shot_bundle_chest_in',
  'shot_header_power_neck', 'pk_power_runup', 'def_block_full_body', 'def_high_jump_cross_cut',
  'def_overhead_hook_clear', 'gk_top_corner_onehand', 'gk_claim_two_hand_land', 'gk_double_save_scramble',
  'gk_drop_kick_half_volley', 'gk_bounce_on_toes', 'gk_goal_kick_drive', 'story_sub_on_ready_hop',
];

/** Frames of the new bodies that lie flat (height reads as length there, as in the keeper's dive). */
const V13_LYING_FRAMES: Readonly<Record<string, readonly number[]>> = {
  shot_overhead_fall_back: [6],
  shot_diving_header_low: [4, 5, 6, 7, 8, 9, 10],
  gk_top_corner_onehand: [6, 7, 9, 10],
  gk_low_corner_full_stretch: [4, 5, 7],
  gk_double_save_scramble: [1, 8, 9, 10],
  // v15.1 the keeper lies curled over the ball instead of kneeling upright beside it
  gk_smother_hold_ground: [0, 1, 2, 3, 4, 5, 6, 7],
};

export function isV13LyingFrame(f: { readonly action: string; readonly localFrame: number }): boolean {
  return V13_LYING_FRAMES[f.action]?.includes(f.localFrame) ?? false;
}

const frames = (n: number, ids: readonly string[]): Record<string, number> => Object.fromEntries(ids.map((id) => [id, n]));

/** Frame counts of the v13.0 sheet: the redrawn gaits (8 -> 16) and the 127 new strips. */
export const V13_GAIT_FRAME_COUNTS = {
  stop_and_go_burst: 20,
  ...frames(16, [
    'jog', 'sprint', 'dribble_run', 'jockey_defend', 'knock_on_sprint', 'dribble_sprint', 'chase_sprint',
    'gk_sidestep_shuffle', 'walk_scan', 'tempo_stride', 'dribble_slow_stalk', 'decel_plant_cut', 'backpedal_track',
    'jostle_sprint', 'gk_sprint_rush', 'gk_backpedal_track', 'gk_hold_walk_cradle', 'gk_hold_jog_scan',
  ]),
};
export const V13_NEW_FRAME_COUNTS = {
  ...frames(16, [
    'gait_accel_drive', 'gait_curve_lean_in', 'gait_curve_lean_out', 'gait_walk_back', 'gait_side_walk',
    'gait_side_shuffle', 'gait_jockey_press', 'gait_jockey_retreat', 'gait_tired_walk', 'gait_tired_jog',
    'gait_call_run', 'gait_shield_run',
  ]),
  ...frames(8, [
    'trap_backfoot_hip_open', 'trap_shin_cushion_dead', 'trap_outfront_flick_turn', 'trap_sole_drag_inside',
    'trap_no_touch_let_run', 'trap_heel_back_control', 'trap_check_to_ball', 'trap_jump_instep_pluck',
    'trap_inside_across_sprint', 'trap_shoulder_check_receive', 'drib_inout_elastic_run', 'drib_shoulder_feint_go',
    'drib_heel_chop_inside', 'drib_box_short_cut', 'pass_heel_flick_onetouch', 'pass_scoop_dink_over',
    'pass_no_look_slip', 'pass_box_lob_float', 'pass_push_short_set', 'throw_in_quick_release',
    'shot_no_look_touch', 'shot_scramble_stab', 'def_shoulder_charge_win', 'def_block_hands_behind',
    'def_lane_stretch_cut', 'def_offside_arm_up', 'def_poke_lunge_step', 'gk_foot_save_kick',
    'gk_near_post_body_block', 'story_badge_kiss', 'story_run_to_fans', 'story_high_five', 'story_injury_limp',
  ]),
  ...frames(10, [
    'trap_turn_press_roll', 'trap_chest_drop_forward', 'trap_thigh_pop_turn', 'trap_sliding_toe_rescue',
    'trap_two_touch_settle', 'drib_double_touch_push', 'drib_scissors_cut_out', 'drib_touchline_knock_run',
    'drib_sombrero_pop', 'drib_rainbow_flick', 'drib_press_spin_out', 'drib_sole_stop_go', 'drib_outside_push_lean',
    'drib_cruyff_tuck_behind', 'drib_cut_back_hard', 'pass_run_stride_side', 'pass_outfront_slide_through',
    'pass_half_volley_long', 'pass_early_curl_cross', 'pass_instep_zip_line', 'corner_arm_raise_signal',
    'shot_rabona_strike', 'shot_outfront_power', 'shot_near_post_smash', 'shot_far_post_low_inside',
    'shot_empty_net_tap', 'shot_heel_flick_goal', 'shot_bundle_chest_in', 'shot_run_through_stride',
    'def_sidestep_delay_low', 'def_back_check_hold', 'def_shoulder_charge_lose', 'def_beaten_chase_turn',
    'def_block_full_body', 'def_overhead_hook_clear', 'def_scramble_up_rush', 'def_slide_hook_sweep',
    'gk_low_corner_full_stretch', 'gk_spread_kneel_block', 'story_sock_pull_up',
  ]),
  ...frames(12, [
    'drib_double_stepover_run', 'drib_marseille_drag', 'drib_stepover_freeze_burst', 'drib_corner_shield_turn',
    'drib_inverted_slow_fast', 'pass_slide_cross_byline', 'throw_in_runup_hurl', 'corner_inswing_runup',
    'fk_curl_strike_runup', 'fk_wait_stance_breath', 'shot_diving_volley', 'shot_half_volley_cannon',
    'shot_overhead_fall_back', 'shot_turn_and_hit', 'shot_diving_header_low', 'shot_header_power_neck',
    'pk_panenka_dink', 'pk_power_runup', 'pk_breath_wait', 'def_recovery_slide_long', 'def_high_jump_cross_cut',
    'gk_top_corner_onehand', 'gk_claim_two_hand_land', 'gk_double_save_scramble', 'gk_bowl_roll_long',
    'gk_drop_kick_half_volley', 'gk_wall_organise_shout', 'gk_concede_turf_slap', 'gk_bounce_on_toes',
    'gk_goal_kick_drive', 'story_late_winner_slide', 'story_team_hug', 'story_console_pat',
    'story_captain_rally_clap', 'story_protest_then_calm', 'story_var_square_gesture', 'story_sub_on_ready_hop',
    'story_applause_overhead', 'story_booking_regret', 'story_woodwork_head_hold', 'story_hands_on_knees',
    'story_shirt_wipe_face',
  ]),
};
