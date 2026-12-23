/**
 * v13.0 the ids of the second motion library: 115 bodies in seven families, on top of the v12.85 set.
 *
 * Kept apart from pitchSimTypes (which spreads them into PITCH_SPRITE_ACTIONS) so the id list has no
 * import of its own. `gesture` bodies are drawn over a man standing or walking; the others dress a
 * strike, a touch, a tackle or a save the engine has already made, or his run.
 */
export const V13_FIRST_TOUCH_IDS = [
  'trap_turn_press_roll',
  'trap_backfoot_hip_open',
  'trap_chest_drop_forward',
  'trap_shin_cushion_dead',
  'trap_thigh_pop_turn',
  'trap_outfront_flick_turn',
  'trap_sole_drag_inside',
  'trap_no_touch_let_run',
  'trap_heel_back_control',
  'trap_sliding_toe_rescue',
  'trap_check_to_ball',
  'trap_jump_instep_pluck',
  'trap_two_touch_settle',
  'trap_inside_across_sprint',
  'trap_shoulder_check_receive',
] as const;

export const V13_DRIBBLE_IDS = [
  'drib_double_touch_push',
  'drib_inout_elastic_run',
  'drib_shoulder_feint_go',
  'drib_double_stepover_run',
  'drib_marseille_drag',
  'drib_scissors_cut_out',
  'drib_heel_chop_inside',
  'drib_stepover_freeze_burst',
  'drib_touchline_knock_run',
  'drib_corner_shield_turn',
  'drib_box_short_cut',
  'drib_inverted_slow_fast',
  'drib_sombrero_pop',
  'drib_rainbow_flick',
  'drib_press_spin_out',
  'drib_sole_stop_go',
  'drib_outside_push_lean',
  'drib_cruyff_tuck_behind',
  'drib_cut_back_hard',
] as const;

export const V13_PASS_IDS = [
  'pass_run_stride_side',
  'pass_heel_flick_onetouch',
  'pass_outfront_slide_through',
  'pass_half_volley_long',
  'pass_scoop_dink_over',
  'pass_no_look_slip',
  'pass_slide_cross_byline',
  'pass_early_curl_cross',
  'pass_box_lob_float',
  'pass_push_short_set',
  'pass_instep_zip_line',
  'throw_in_quick_release',
  'throw_in_runup_hurl',
  'corner_inswing_runup',
  'corner_arm_raise_signal',
  'fk_curl_strike_runup',
  'fk_wait_stance_breath',
] as const;

export const V13_SHOT_IDS = [
  'shot_rabona_strike',
  'shot_outfront_power',
  'shot_near_post_smash',
  'shot_far_post_low_inside',
  'shot_diving_volley',
  'shot_half_volley_cannon',
  'shot_overhead_fall_back',
  'shot_no_look_touch',
  'shot_empty_net_tap',
  'shot_scramble_stab',
  'shot_turn_and_hit',
  'shot_heel_flick_goal',
  'shot_diving_header_low',
  'shot_bundle_chest_in',
  'shot_header_power_neck',
  'shot_run_through_stride',
  'pk_panenka_dink',
  'pk_power_runup',
  'pk_breath_wait',
] as const;

export const V13_DEFEND_IDS = [
  'def_sidestep_delay_low',
  'def_back_check_hold',
  'def_shoulder_charge_win',
  'def_shoulder_charge_lose',
  'def_beaten_chase_turn',
  'def_recovery_slide_long',
  'def_block_hands_behind',
  'def_block_full_body',
  'def_lane_stretch_cut',
  'def_high_jump_cross_cut',
  'def_overhead_hook_clear',
  'def_offside_arm_up',
  'def_scramble_up_rush',
  'def_slide_hook_sweep',
  'def_poke_lunge_step',
] as const;

export const V13_KEEPER_IDS = [
  'gk_top_corner_onehand',
  'gk_low_corner_full_stretch',
  'gk_spread_kneel_block',
  'gk_foot_save_kick',
  'gk_claim_two_hand_land',
  'gk_near_post_body_block',
  'gk_double_save_scramble',
  'gk_bowl_roll_long',
  'gk_drop_kick_half_volley',
  'gk_wall_organise_shout',
  'gk_concede_turf_slap',
  'gk_bounce_on_toes',
  'gk_goal_kick_drive',
] as const;

export const V13_STORY_IDS = [
  'story_late_winner_slide',
  'story_badge_kiss',
  'story_run_to_fans',
  'story_team_hug',
  'story_high_five',
  'story_console_pat',
  'story_captain_rally_clap',
  'story_protest_then_calm',
  'story_var_square_gesture',
  'story_sub_on_ready_hop',
  'story_applause_overhead',
  'story_booking_regret',
  'story_woodwork_head_hold',
  'story_injury_limp',
  'story_hands_on_knees',
  'story_sock_pull_up',
  'story_shirt_wipe_face',
] as const;

export const V13_MOTION_IDS = [
  ...V13_FIRST_TOUCH_IDS,
  ...V13_DRIBBLE_IDS,
  ...V13_PASS_IDS,
  ...V13_SHOT_IDS,
  ...V13_DEFEND_IDS,
  ...V13_KEEPER_IDS,
  ...V13_STORY_IDS,
] as const;

export type V13MotionId = (typeof V13_MOTION_IDS)[number];
export type V13StoryId = (typeof V13_STORY_IDS)[number];

/** The bodies drawn over a man standing, walking or jogging in to a goal (the rest dress a play action). */
export const V13_GESTURE_IDS = [
  'corner_arm_raise_signal',
  'fk_wait_stance_breath',
  'pk_breath_wait',
  'def_offside_arm_up',
  'gk_wall_organise_shout',
  'gk_concede_turf_slap',
  'gk_bounce_on_toes',
  ...V13_STORY_IDS,
] as const;
export type V13GestureId = (typeof V13_GESTURE_IDS)[number];
export type V13BodyId = Exclude<V13MotionId, V13GestureId>;
