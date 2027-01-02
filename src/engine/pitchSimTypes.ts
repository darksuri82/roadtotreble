import { V13_MOTION_IDS } from './pitchMotionActionIdsV2';
import type { ChemistryResult, FormationId, ManagerTraitId } from '../types/game';
import type { PassLedger, PassLedgerPending } from './pitchPassLedger';
import type { PitchMoveState } from './pitchMoveLedger';
import type { PitchBallWon, PitchSideMarks } from './pitchBallWon';
import type {
  AttackRouteId,
  HighlightOutcomeType,
  HighlightPatternId,
  LiveFocusId,
  LiveManMarkAssignment,
  LiveTempoMode,
  LiveTouchlineDirectives,
  MatchEvent,
  ShotAngleType,
  TacticId,
} from '../types/league';
import type { Player, PlayerAttributes, PlaystyleId, SubPosition } from '../types/player';
import type { PlayerHeightTier } from '../types/appearance';
import type { BalancedGear, TeamGrammarState } from './pitchTacticalGrammar';
import type { TeamplayState, TeamplayStats } from './pitchTeamplayCombo';
import type { BuildupIntelStats, BuildupSideState } from './pitchBuildupIntelligence';
import type { PressEscapeSideState, PressEscapeStats } from './pitchPressEscapeEngine';
import type { PressingSideState, PressingSystemStats } from './pitchPressingSystems';
import type { CoreAxisLedger } from './pitchCoreAxis';
import type {
  DefensiveFocalPointMode,
  FocalPointMode,
  PlayerRoleId,
  PlayerTacticsConfig,
  SetPieceTakersConfig,
  TeamStyleLevels,
  TeamStyleTweaks,
} from '../types/tactics';

export interface SimVec2 {
  x: number;
  y: number;
}

export type PitchFinalTheme = 'none' | 'cup_final' | 'ucl_final';

export type TacticalPhaseLabel =
  | '후방 빌드업'
  | '볼 순환'
  | '측면 전환'
  | '삼자 연계'
  | '하프스페이스 침투'
  | '전방 압박'
  | '역습 전환'
  | '세트피스'
  | '세컨찬스'
  | '문전 혼전'
  | '1대1 경합'
  | '전진 드리블'
  | '측면 돌파'
  // v12.56 a run past two or three men
  | '연속 돌파'
  // v12.85 the winger holds the ball for the full-back's overlap
  | '오버래핑';

export type FormationPhaseMode =
  | 'buildup'
  | 'progression'
  | 'defend'
  | 'transition_attack'
  | 'transition_defend';

export type BallFlightType =
  | 'carry'
  | 'ground_pass'
  | 'through_ball'
  | 'long_switch'
  | 'cross'
  | 'shot'
  | 'loose';

export type AgentRoleAction =
  | 'carrier'
  | 'support'
  | 'third_man_wall'
  | 'third_man_runner'
  | 'press'
  | 'cover'
  | 'mark'
  | 'keeper'
  | 'set_piece';

export interface TeamTacticalDoctrine {
  formation: FormationId;
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  managerOvr: number;
  teamChemistry: number; // 0..100
  tacticalFit: number; // 45..99
  /** 0..1: patience for back/lateral recycling before forcing forward pass */
  buildUpPatience: number;
  /** 0.7..1.4: higher = quicker ball release / faster tempo */
  tempo: number;
  /** -1 (short triangle) .. +1 (direct long vertical) */
  passLengthBias: number;
  /** -0.12 .. +0.12 defensive line shift along attacking axis */
  defensiveLineOffset: number;
  /** 0.14 .. 0.36 distance radius in normalized pitch space to trigger press */
  pressTriggerRadius: number;
  /** 1..3 simultaneous pressers targeting ball carrier / cover shadow */
  pressersCount: number;
  /** 0.78 .. 1.18 lateral width scaling in possession */
  attackWidthScale: number;
  /** 0.72 .. 1.12 horizontal compactness when defending (lower = narrower/tighter) */
  defensiveCompactness: number;
  /** 0..1 preference for flank progression / switches / overlaps */
  flankBias: number;
  /** 0..1 preference for central half-space progression */
  centralBias: number;
  /** 0..1 frequency of explicit A->B->C third-man runs */
  thirdManFreq: number;
  /** 0..1 urgency to launch immediate vertical sprints on ball recovery */
  counterSprintUrgency: number;
  /** 0..1 goalkeeper buildup participation */
  gkBuildupSupport: number;
  /** 0..1 fluid positional switching (total_football) */
  positionSwitching: number;
  /** 0..1 defensive line alignment & pass-lane anticipation */
  lineDiscipline: number;
  /** 0..1 star-player ball magnet & 1v1 freedom (galactico_manager) */
  starFocus: number;
  /** 0..1 fresh substitute speed/aggression boost (super_sub) */
  freshSubBoost: number;
  /** 0..1 composure under pressure / big-game focus */
  composure: number;
  /** 0..1 aerial/set-piece focus in final third */
  setPieceFocus: number;
  /** Zone matchup advantages (-1..+1 normalized) */
  zoneMidEdge: number;
  zoneFlankEdge: number;
  zoneTransitionEdge: number;
  zoneBoxEdge: number;
  zonePressEdge: number;
  /** Late-game trailing urgency (0..1) and lead protection urgency (0..1) */
  attackUrgency: number;
  protectUrgency: number;
  /** True when minute >= 85 (or ET >= 115) and trailing by 1 goal: high-AER CB joins box */
  cbBoxJoin: boolean;
  /** Live manager touchline tempo switch ('park' | 'balanced' | 'all_out') */
  tempoMode?: LiveTempoMode;
  /** Live 1v1 man-marking assignment (markerPlayerId shadowing targetPlayerId) */
  manMark?: LiveManMarkAssignment | null;
  /** Designated set-piece takers (PK / Direct FK / Corner FK) */
  setPieceTakers?: SetPieceTakersConfig | null;
  /** v12.60.0 style shift from the tactic's preset (-4..+4 per axis; absent or zero = the preset) */
  styleShift?: TeamStyleLevels;
  /** v12.60.0 -1 (disciplined) .. +1 (free): take-on / carry / flair appetite (perceived value only) */
  styleFreedom?: number;
  /** v12.60.0 shift of the EPV turnover-cost appetite (+ = fears losing it more) */
  styleRiskShift?: number;
  /** v12.60.0 live flank focus: -1 overload toward pitch y 0 (top of the screen) .. +1 toward y 1 */
  attackSideBias?: number;
  /** v12.60.0 live `behind` focus: 0..1 appetite for balls in behind the back line */
  behindFocus?: number;
  /** v12.60.0 the live focus the doctrine was built with */
  liveFocus?: LiveFocusId | null;
  /** v12.60.0 stamina drain multiplier of the style and the live focus */
  styleStaminaMult?: number;
  /** v12.78 the side's touchline encouragements this match (the order in force plays for its window) */
  encouragements?: readonly import('../types/league').LiveEncouragementRecord[];
  /** v12.78 the manager's encouragement efficiency (1 = an ordinary manager) */
  encourageEfficiency?: number;
}

export interface PlayerAgentProfile {
  slotIndex: number;
  playerId: string;
  name: string;
  subPosition: SubPosition;
  position: 'GK' | 'DF' | 'MF' | 'FW';
  ovr: number;
  attrs: PlayerAttributes;
  playstyles: PlaystyleId[];
  staminaStat: number;
  enteredAtMinute: number;
  isFreshSub: boolean;
  isStar: boolean;
  managerSynergy: boolean;
  /** 0..4 chemistry link strength with each teammate slot 0..10 */
  synergyWithSlot: number[];
  /** Base steering kinematics (normalized pitch units / second) */
  baseMaxSpeed: number;
  baseMaxAccel: number;
  baseTurnRate: number;
  /** Playstyle-driven behavioral affinities */
  runBehindBias: number;
  dropToLinkBias: number;
  boxCrashBias: number;
  cutInsideBias: number;
  hugTouchlineBias: number;
  overlapBias: number;
  pressEagerness: number;
  holdPositionBias: number;
  longSwitchBias: number;
  dribbleBias: number;
  shootBias: number;
  sweeperGkBias: number;
  /** v12.79 his live confidence (-1..1, his match morale / 3): leans how readily he shoots, takes his
   * man on or gives it simple - a choice, never a buff to how well he does it */
  liveConfidence?: number;
  /** v12.13.0 Player-centric individual role & focal-point overrides */
  assignedRole?: PlayerRoleId | null;
  roleSuitability: number;
  isFocalPoint: boolean;
  focalMode?: FocalPointMode | null;
  /**
   * v12.84.0 the side's defensive core axis (line commander / breakwater). `isFocalPoint` and
   * `focalMode` stay the attacking core only, so nothing that reads them changes for a defender.
   */
  coreAxisMode?: DefensiveFocalPointMode | null;
  ballMagnetBias: number;
  carrierHoldMult: number;
  returnPassBias: number;
  crossBias: number;
  roleMatchupEdge: number;
  roleStaminaMult: number;
  /** v12.33 S / M / L body height (aerial reach in headers and 50:50 air duels). */
  heightTier?: PlayerHeightTier;
  /**
   * v12.39 decision sockets (40..99). Football IQ = reading of the game / decision quality,
   * deliberately separate from `pas` (vision + passing technique). Composure = resistance to
   * pressure errors and tunnel vision. Filled by resolveAgentFootballIq / resolveAgentComposure;
   * a future `iq` / `dec` / `men` / `composure` attribute (v12.40) overrides the derived value.
   */
  footballIq?: number;
  composure?: number;
  /** Player age in years when known (veteran reading of the game vs. youthful rush). */
  ageYears?: number;
}

export const PITCH_SPRITE_ACTIONS = [
  'idle',
  'jog',
  'sprint',
  'dribble_run',
  'shield_scan',
  'jockey_defend',
  'call_for_ball',
  'pass_kick',
  'power_kick',
  'skill_spin',
  'skill_feint',
  'skill_stepover',
  'duel_clash',
  'slide_tackle',
  'header_jump',
  'gk_ready',
  'gk_dive',
  'celebrate',
  'throw_in',
  'volley_kick',
  // v12.38 dedicated 8f bodies for the 5 skill moves that used to borrow spin / feint
  'skill_elastico',
  'skill_croqueta',
  'skill_cruyff',
  'skill_nutmeg',
  'skill_sombrero',
  // v12.39 6f first-touch trap: cushion foot out -> contact -> withdraw -> set -> step into the carry
  'receive_trap',
  // v12.42 6f ball-handling bodies: the cut, the sole roll, the chest trap and the keeper's sweeping clear
  'dribble_cut',
  'sole_roll_turn',
  'chest_trap',
  'gk_sweep_clear',
  // v12.44 6f team-play one-shots: back-heel lay-off, first-time scoop flick, the dummy that lets the
  // ball run, the chipped finish, the stretching tap-in and the headed knock-down to a team-mate
  'backheel_pass',
  'first_time_flick',
  'dummy_leave',
  'chip_dink',
  'diving_tap_in',
  'knockdown_header',
  // v12.44 8f high-speed gaits: knock it long and chase it, the ball glued to the boot at pace, and
  // the defender's recovery / pressing chase (sprint stays the off-ball run in behind)
  'knock_on_sprint',
  'dribble_sprint',
  'chase_sprint',
  // v12.45 keeper library (12 actions with gk_ready / gk_dive / gk_sweep_clear): the line shuffle,
  // low scoop, chest catch, high claim, punch, collapsing low save, 1v1 spread, roll-out and punt
  'gk_sidestep_shuffle',
  'gk_low_scoop_collect',
  'gk_mid_catch',
  'gk_high_claim',
  'gk_punch_clear',
  'gk_low_collapse_save',
  'gk_one_v_one_spread',
  'gk_throw_roll',
  'gk_punt_kick',
  // v12.45 first touches by height and intent (8 with receive_trap / chest_trap)
  'trap_directional_inside',
  'trap_outside_speed',
  'trap_sole_kill',
  'trap_thigh',
  'trap_aerial_dead_kill',
  'trap_header_cushion',
  // v12.45 pace gaits (distance-synced 1:1): walk, cruising stride, stalking dribble, burst from a
  // standstill, braking plant, backpedal
  'walk_scan',
  'tempo_stride',
  'dribble_slow_stalk',
  'stop_and_go_burst',
  'decel_plant_cut',
  'backpedal_track',
  // v12.45 turns, skills and special techniques
  'turn_hook_inside_out',
  'turn_sole_drag_spin',
  'turn_infront_lift',
  'skill_v_drag',
  'skill_berbatov_turn',
  'skill_mcgeady_spin',
  'skill_ronaldo_chop',
  'skill_scoop_turn',
  'skill_fake_shot_stop',
  'pass_trivela',
  'pass_rabona',
  'pass_sliding_save',
  'shot_scissors_volley',
  'shot_diving_header',
  // v12.47 fouls (victim fall / stumble, the fouler's late lunge)
  'foul_trip_fall',
  'foul_stumble_hold',
  'foul_late_challenge',
  // v12.48 fouls by type: the shirt pull / the two-handed shove in the back
  'foul_shirt_pull',
  'foul_shove',
  // v12.47 keeper ball in hands and distribution
  'gk_hold_scan',
  'gk_overarm_throw',
  'gk_side_volley_drop',
  'gk_drop_to_feet',
  // v12.47 set-piece routines
  'set_piece_screen_block',
  'near_post_flick_header',
  'long_throw_in',
  'wall_jump_block',
  'set_piece_signal_double',
  // v12.54 high-speed shoulder duel: two men running side by side, leaning into each other
  'jostle_sprint',
  // v12.54 emergent team play: the chest lay-off, the scoop over the man in the lane, the outside-boot
  // ball across the body, the no-look ball, the shot faked into a cut-back, the give-and-go spin-off
  'chest_layoff_drop',
  'scoop_chip_through',
  'outside_boot_through',
  'no_look_disguise_pass',
  'faked_shot_cutback',
  'give_and_go_spin',
  // v12.54 keeper composure: the set before the shot, the rush and the retreat, the walk / jog / bounce
  // with it in his hands, the wave up the pitch, getting up with it, the sole bait and the fake-and-cut
  // on the ball at his feet, holding his ground in the 1v1, the fingertips over the bar
  'gk_split_step_set',
  'gk_sprint_rush',
  'gk_backpedal_track',
  'gk_hold_walk_cradle',
  'gk_tip_over_bar',
  'gk_foot_sole_bait',
  'gk_calm_fake_cut',
  'gk_smother_hold_ground',
  'gk_getup_with_ball',
  'gk_wave_push_up',
  'gk_hold_bounce',
  'gk_hold_jog_scan',
  // v12.56 the get-up after a foul; agile lateral reactions (a springy side shuffle, a side lunge at a
  // ball going past, a quick double hop to re-set the feet, an inside-foot trap across the body)
  'foul_get_up',
  'side_shuffle_hop',
  'lateral_stretch_reach',
  'quick_hop_adjust',
  'side_trap_cushion',
  // v12.57 signature moves: the bicycle kick (a high ball, back to goal, struck over his own head) and
  // the scorer's knee slide (a render variant of the celebration - the match state still says celebrate)
  'shot_bicycle_kick',
  'celebrate_knee_slide',
  // v12.58 effort bodies: the keeper's full-stretch dive that ends with the ball clutched to his chest,
  // and the defender's body-on-the-line block (side-on lunge, arms tucked behind the back)
  'gk_dive_catch',
  'block_lunge',
  // v12.59 always-on ball mastery: the magnet touch, the dropped shoulder, the slalom, the skip over a
  // tackle (Messi type); the hip into the man with the ball on the far foot, the low burst cut (Hazard
  // type); the sole drag shuffle, the step-over in rhythm (Neymar type); and the midfielder's ways out of
  // the press - the outside hook, the sole pivot, la pausa, the spin turn
  'mastery_magnet_touch',
  'mastery_shoulder_drop',
  'mastery_slalom_shift',
  'mastery_tackle_hurdle',
  'mastery_hip_shield_roll',
  'mastery_low_burst_cut',
  'mastery_sole_drag_shuffle',
  'mastery_rhythm_stepover',
  'escape_outside_hook',
  'escape_sole_pivot_turn',
  'escape_la_pausa',
  'escape_spin_turn',
  // v12.76 losing his feet when wrong-footed (the skid, the sit-down and the sprawl, the scramble up),
  // the shoulder bump in a race; the Iniesta ways out of the press - the body feint, the deep shield, the
  // reverse first touch, the hop-pivot trap, the chip over a tackle, the pass fake, the escape burst
  'stumble_skid',
  'slip_sit_fall',
  'slip_sprawl_fall',
  'scramble_get_up',
  'shoulder_bump_impact',
  'escape_body_feint',
  'escape_deep_shield',
  'escape_reverse_touch',
  'escape_hop_pivot_trap',
  'escape_chip_over_tackle',
  'escape_pass_fake',
  'escape_burst_accel',
  // v12.85 the motion library (pitchMotionLibrary): first touches, line-beating carries, post play,
  // the finishes, the deliveries, the standing tackles and the keeper's hands
  'trap_back_to_goal_hold',
  'trap_half_turn_open',
  'trap_berbatov_cushion',
  'trap_step_across_screen',
  'trap_drop_shoulder_receive',
  'trap_wedge_bounce',
  'trap_stride_push_on',
  'line_ride_cut_in',
  'byline_drag_back',
  'sole_roll_split',
  'stutter_step_freeze',
  'body_swerve_lean',
  'winger_cut_inside',
  'head_up_scan_carry',
  'fake_cross_chop',
  'post_up_hold',
  'post_spin_off_shoulder',
  'post_layoff_one_touch',
  'shield_arm_bar_run',
  'shield_seal_line',
  'shot_finesse_curl',
  'shot_trivela_outside',
  'shot_knuckle_stab',
  'shot_chip_scoop',
  'shot_low_drive_laces',
  'shot_toe_poke',
  'shot_side_foot_place',
  'shot_cutback_sweep',
  'shot_half_volley',
  'shot_side_volley',
  'shot_header_downward',
  'shot_glancing_header',
  'shot_stretch_slide_finish',
  'shot_power_laces',
  'pass_early_cross',
  'pass_whipped_inswing',
  'pass_cutback_pull',
  'pass_driven_diagonal',
  'pass_lofted_long',
  'pass_first_time_side',
  'pass_low_driven_cross',
  'clearance_hoof_volley',
  'standing_poke_tackle',
  'standing_block_tackle',
  'clearance_header_power',
  'recovery_hook_tackle',
  'block_sideon_brace',
  'gk_fingertip_post',
  'gk_strong_parry',
  'gk_reflex_block',
  'gk_starfish_jump',
  'gk_double_punch',
  // v12.85+ the small gestures (render-only, not part of the 52): reactions, celebrations, the calls,
  // the exchanges between team-mates
  'react_fist_clench',
  'react_arms_appeal',
  'react_innocent_palms',
  'react_hands_on_head',
  'react_pain_wince',
  'react_frustrated_swipe',
  'celebrate_fist_pump',
  'celebrate_airplane',
  'celebrate_point_sky',
  'celebrate_teammate_clap',
  'gk_command_point',
  'gk_clap_rally',
  'cb_line_push_up',
  'cb_point_mark',
  'mate_point_thanks',
  'mate_thumbs_up',
  'mate_clap_encourage',
  'mate_hand_raise_sorry',
  // v13.0 gaits solved from the planted boot up (render-only: pitchGaitDress picks them)
  'gait_accel_drive',
  'gait_curve_lean_in',
  'gait_curve_lean_out',
  'gait_walk_back',
  'gait_side_walk',
  'gait_side_shuffle',
  'gait_jockey_press',
  'gait_jockey_retreat',
  'gait_tired_walk',
  'gait_tired_jog',
  'gait_call_run',
  'gait_shield_run',
  // v13.0 the second motion library: 115 bodies in seven families (render-only)
  ...V13_MOTION_IDS,
] as const;
export type PitchSpriteAction = (typeof PITCH_SPRITE_ACTIONS)[number];

export const PITCH_ANIM_TIMER_RATES = {
  sprint: { base: 2.8, slope: 18.0 },
  knock_on_sprint: { base: 2.9, slope: 18.6 },
  dribble_sprint: { base: 2.6, slope: 16.6 },
  chase_sprint: { base: 2.8, slope: 18.2 },
  jostle_sprint: { base: 2.7, slope: 17.6 },
  dribble_run: { base: 2.4, slope: 15.0 },
  jog: { base: 1.8, slope: 13.0 },
  jockey_defend: { base: 1.8, slope: 10.0 },
  // v12.45 pace gaits
  walk_scan: { base: 1.2, slope: 12.0 },
  tempo_stride: { base: 2.4, slope: 16.0 },
  dribble_slow_stalk: { base: 1.8, slope: 13.0 },
  stop_and_go_burst: { base: 2.8, slope: 18.0 },
  decel_plant_cut: { base: 2.2, slope: 14.0 },
  backpedal_track: { base: 1.8, slope: 12.0 },
  gk_sidestep_shuffle: { base: 1.8, slope: 10.0 },
  // v12.54 keeper gaits
  gk_sprint_rush: { base: 2.7, slope: 17.6 },
  gk_backpedal_track: { base: 1.6, slope: 11.0 },
  gk_hold_walk_cradle: { base: 1.2, slope: 12.0 },
  gk_hold_jog_scan: { base: 1.8, slope: 13.0 },
  default: { base: 1.4, slope: 0 },
} as const;

export function computeAgentAnimTimerRate(
  action: PitchSpriteAction,
  moveSpeed: number,
): number {
  const safeSpeed = Math.max(0, moveSpeed);
  if (
    action === 'knock_on_sprint' ||
    action === 'dribble_sprint' ||
    action === 'chase_sprint' ||
    action === 'jostle_sprint' ||
    action === 'walk_scan' ||
    action === 'tempo_stride' ||
    action === 'dribble_slow_stalk' ||
    action === 'stop_and_go_burst' ||
    action === 'decel_plant_cut' ||
    action === 'backpedal_track' ||
    action === 'gk_sidestep_shuffle' ||
    action === 'gk_sprint_rush' ||
    action === 'gk_backpedal_track' ||
    action === 'gk_hold_walk_cradle' ||
    action === 'gk_hold_jog_scan'
  ) {
    const r = PITCH_ANIM_TIMER_RATES[action];
    return r.base + safeSpeed * r.slope;
  }
  if (action === 'sprint') {
    return PITCH_ANIM_TIMER_RATES.sprint.base + safeSpeed * PITCH_ANIM_TIMER_RATES.sprint.slope;
  }
  if (action === 'dribble_run') {
    return (
      PITCH_ANIM_TIMER_RATES.dribble_run.base +
      safeSpeed * PITCH_ANIM_TIMER_RATES.dribble_run.slope
    );
  }
  if (action === 'jog') {
    return PITCH_ANIM_TIMER_RATES.jog.base + safeSpeed * PITCH_ANIM_TIMER_RATES.jog.slope;
  }
  if (action === 'jockey_defend') {
    return (
      PITCH_ANIM_TIMER_RATES.jockey_defend.base +
      safeSpeed * PITCH_ANIM_TIMER_RATES.jockey_defend.slope
    );
  }
  return PITCH_ANIM_TIMER_RATES.default.base;
}

/**
 * v12.34 stride sync: pitch units covered by one full 8-frame gait cycle (two steps). The gait
 * phase advances by the distance really travelled, so feet never skate and a slow jog steps slowly.
 */
/**
 * v12.38 stride lengths (pitch units per full gait cycle) measured from the 64px SD rig: the planted
 * foot of the M-tier sprite travels 38.5 / 46.5 / 40.2 px per jog / sprint / dribble cycle at a 1:1
 * sprite scale on the 1200px turf, so one cycle covers exactly the ground the sprite's feet push back.
 */
/**
 * v12.42: the turf grew 1200 -> 1500 world px, so the same 64px foot travel covers 0.8x the pitch
 * units (sprint 0.039 -> 0.0312, dribble 0.0335 -> 0.0268, jog 0.032 -> 0.0256, jockey 0.036 -> 0.0288)
 * and the cadence cap rises by 1.25 (5.2 -> 6.5) so the same 0.2 u/s sprint stays foot-locked.
 */
/**
 * v12.54 the sprint family was redrawn (wider splits, deeper lean): each stride is re-measured as the
 * planted-foot travel per cycle of the M-tier rig at its drawn yaw, scaled by new / old travel so the
 * feet stay locked to the turf - sprint 48.3 -> 50.1 px (0.0312 -> 0.0324), knock-on 47.8 -> 51.1 px
 * (0.0324 -> 0.0346), ball-glued sprint 37.4 -> 39.4 px (0.029 -> 0.0306); the chase legs are unchanged.
 */
/**
 * v12.75 the open-field runs were drawn with a wider thigh swing (SD_GAIT_OPEN_HIP_SCALE) and each
 * stride re-measured by the same new / old ratio of M-tier planted-foot travel, so the contact share of
 * the cycle and the foot lock stay as they were: jog 30.2 -> 36.7 px (0.0256 -> 0.0311), sprint 42.7 ->
 * 51.0 px (0.0324 -> 0.0387), knock-on 44.8 -> 51.5 px (0.0346 -> 0.0398), chase 37.5 -> 44.3 px
 * (0.0296 -> 0.0349), jostle 35.0 -> 39.6 px (0.029 -> 0.0328). Read only by the gait phase (the
 * screen); the dribble stride, which also sets the ball touch interval, is unchanged.
 */
export const PITCH_STRIDE_LENGTHS = {
  sprint: 0.0387,
  dribble_run: 0.0268,
  jog: 0.0311,
  // v13.0 the sideways / backward steps are solved from the planted boot: 1 px of stride = 1 px of ground
  jockey_defend: 0.017,
  // v12.44 measured on the M-tier 64px rig like the four above (planted-foot travel per gait cycle):
  // the knock-on drive reaches further than a sprint, the ball-glued run sits between dribble and sprint,
  // the chase is a quicker, lower-flight sprint
  knock_on_sprint: 0.0398,
  dribble_sprint: 0.0306,
  chase_sprint: 0.0349,
  // v12.54 the shoulder-to-shoulder run: a chase stride shortened by the lean into the other man
  jostle_sprint: 0.0328,
  // v12.45 from the same rig (hip swing of each gait against jog 84deg -> 0.0256 / sprint 122deg -> 0.0312)
  walk_scan: 0.0185,
  tempo_stride: 0.0285,
  dribble_slow_stalk: 0.021,
  stop_and_go_burst: 0.0321,
  decel_plant_cut: 0.0244,
  backpedal_track: 0.019,
  // the keeper's set-feet shuffle: short lateral steps, shorter than the outfield jockey
  gk_sidestep_shuffle: 0.016,
  // v12.54 keeper gaits on the same rig: the rush is a chase stride with the gloves carried open, the
  // retreat a shorter backpedal than the outfield one, the walk / jog with the ball held are a walk and a
  // short jog (the arms hold the ball, so the hips swing a little less)
  gk_sprint_rush: 0.0296,
  gk_backpedal_track: 0.0182,
  gk_hold_walk_cradle: 0.0185,
  gk_hold_jog_scan: 0.0244,
  // v13.0 the solved gaits (V13_GAIT_STRIDE_PX / 1500)
  gait_accel_drive: 47 / 1500,
  gait_curve_lean_in: 56 / 1500,
  gait_curve_lean_out: 56 / 1500,
  gait_walk_back: 22 / 1500,
  gait_side_walk: 17 / 1500,
  gait_side_shuffle: 25 / 1500,
  gait_jockey_press: 26 / 1500,
  gait_jockey_retreat: 25 / 1500,
  gait_tired_walk: 24 / 1500,
  gait_tired_jog: 40 / 1500,
  gait_call_run: 44 / 1500,
  gait_shield_run: 42 / 1500,
} as const;
/** Fastest gait cadence in cycles per sim second (a 0.2 u/s sprint stays foot-locked). */
export const PITCH_STRIDE_MAX_CYCLES_PER_SEC = 6.5;
/** The gait phase only advances above this speed (sub-pixel arrive creep never animates a stride). */
export const PITCH_GAIT_PHASE_MIN_SPEED = 0.6 / 105;
/** A moving player only settles back to idle below this speed (0.008..0.010 hysteresis band). */
export const PITCH_GAIT_IDLE_SETTLE_SPEED = 0.45 / 105;

/** v12.50 an 8-way facing octant is only left this far past its edge (no flicker between views). */
export const FACING_OCTANT_HYSTERESIS_DEG = 12;

/**
 * v12.50 ground facing octant (0 E, 1 SE toward the camera, 2 S, 3 SW, 4 W, 5 NW, 6 N away, 7 NE)
 * of a normalized-space facing angle, measured on the real 105 x 68 ground, with hysteresis.
 */
export function resolveFacingOctant(
  facingAngle: number,
  prev: number | undefined,
  hysteresisDeg = FACING_OCTANT_HYSTERESIS_DEG,
): number {
  const deg = (Math.atan2(Math.sin(facingAngle) * 68, Math.cos(facingAngle) * 105) * 180) / Math.PI;
  const oct = ((Math.round(deg / 45) % 8) + 8) % 8;
  if (prev === undefined || prev === oct) return oct;
  let d = deg - prev * 45;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return Math.abs(d) < 22.5 + hysteresisDeg ? prev : oct;
}

/**
 * v12.50 sprite row for an 8-way facing octant: view * 2 + mirrored (views 0 side, 1 three-quarter
 * toward the camera, 2 three-quarter away, 3 front, 4 back). Straight toward / away keeps the side.
 */
export function resolvePitchSpriteRowForOctant(octant: number, facingRight: boolean): number {
  const o = ((Math.round(octant) % 8) + 8) % 8;
  switch (o) {
    case 0:
      return 0;
    case 1:
      return 2;
    case 2:
      return facingRight ? 6 : 7;
    case 3:
      return 3;
    case 4:
      return 1;
    case 5:
      return 5;
    case 6:
      return facingRight ? 8 : 9;
    default:
      return 4;
  }
}

export function resolveLocomotionStrideLength(action: PitchSpriteAction): number {
  return (PITCH_STRIDE_LENGTHS as Readonly<Partial<Record<PitchSpriteAction, number>>>)[action] ?? 0;
}

/** Gait phase (in cycles) after moving `stepDistance` pitch units in `dt` seconds. */
export function advanceLocomotionAnimPhase(
  phase: number,
  action: PitchSpriteAction,
  stepDistance: number,
  dt: number,
): number {
  const stride = resolveLocomotionStrideLength(action);
  if (stride <= 0 || !(stepDistance > 0)) return phase;
  if (dt > 0 && stepDistance / dt < PITCH_GAIT_PHASE_MIN_SPEED) return phase;
  const advance = Math.min(stepDistance / stride, PITCH_STRIDE_MAX_CYCLES_PER_SEC * Math.max(0, dt));
  return (phase + advance) % 4096;
}

export type CarrierDecisionPhase =
  | 'carry_space'
  | 'check_and_shield'
  | 'draw_and_release'
  | 'engage_1v1';

export const PITCH_FX_CUE_IDS = [
  'none',
  'spin_dust',
  'feint_ghost',
  'flick_arc',
  'nutmeg_flash',
  'curve_ribbon',
  'knuckle_wake',
  'power_streak',
  'volley_spark',
  'header_shock',
  'wall_pass_pulse',
  'pausa_halo',
  'duel_spark',
] as const;
export type PitchFxCueId = (typeof PITCH_FX_CUE_IDS)[number];

export const SKILL_MOVE_IDS = [
  'marseille_turn',
  'phantom_dribble',
  'elastico',
  'stepover_burst',
  'body_feint_drop',
  'cruyff_turn',
  'nutmeg_poke',
  'sombrero_flick',
  // v12.45 real-football turns and tricks (attribute-gated, each with its own 64x64 body)
  'v_drag',
  'berbatov_turn',
  'mcgeady_spin',
  'ronaldo_chop',
  'scoop_turn',
  'fake_shot_stop',
] as const;
export type PitchSkillMoveId = (typeof SKILL_MOVE_IDS)[number];

export const SHOT_STYLE_IDS = [
  'finesse_curler',
  'trivela_curler',
  'power_drive',
  'knuckleball',
  'chip_lob',
  'low_driven',
  'first_time_volley',
  'power_header',
  'gk_round_dribble',
] as const;
export type PitchShotStyleId = (typeof SHOT_STYLE_IDS)[number];

export const PASS_PATTERN_IDS = [
  'one_two_wall',
  'third_man_run',
  'la_pausa',
  'rondo_triangle',
  'diagonal_switch',
  'through_ball_lead',
  'cutback_and_early_cross',
] as const;
export type PitchPassPatternId = (typeof PASS_PATTERN_IDS)[number];

export const OFF_BALL_INTENT_IDS = [
  'hold_shape',
  'support_spot',
  'overlap_run',
  'underlap_run',
  'run_in_behind',
  'dummy_run',
  'late_box_crash',
  'lavolpiana_drop',
  'gegenpress_swarm',
  'cover_shadow',
  'flank_double_team',
  'offside_trap_step',
] as const;
export type OffBallIntentId = (typeof OFF_BALL_INTENT_IDS)[number];

/** v12.40 relational roles: off-ball jobs given from the carrier / team-mates / opponents picture. */
export const RELATIONAL_ATTACK_ROLE_IDS = [
  'relief_check_to_ball',
  'stretch_pin_away',
  'clear_for_iso',
  'support_outlet',
  'depth_stretch',
  'width_stretch',
  'weak_side_balance',
  'central_pocket_run',
] as const;
export const RELATIONAL_DEFENSE_ROLE_IDS = [
  'cover_vacated_gap',
  'protect_danger_pocket',
  'handoff_mark',
] as const;
export const RELATIONAL_ROLE_IDS = [...RELATIONAL_ATTACK_ROLE_IDS, ...RELATIONAL_DEFENSE_ROLE_IDS] as const;
export type RelationalAttackRoleId = (typeof RELATIONAL_ATTACK_ROLE_IDS)[number];
export type RelationalDefenseRoleId = (typeof RELATIONAL_DEFENSE_ROLE_IDS)[number];
export type RelationalRoleId = (typeof RELATIONAL_ROLE_IDS)[number];

export interface RelationalSlotAssignment {
  role: RelationalRoleId;
  /** Target spot (static for the refresh window; marking roles follow refIdx live). */
  x: number;
  y: number;
  /** Opponent index the role works on (marker dragged along / runner marked / free man), -1 = none. */
  refIdx: number;
  /** Role blend strength before the IQ weight. */
  strength: number;
  /** IQ collaboration weight (0.36..1). */
  weight: number;
  /** Tick the slot took this role (reaction latency ramps from here). */
  sinceTick: number;
}

export interface TeamRelationalPlanCache {
  phase: 'attack' | 'defense';
  ownerKey: number;
  computedTick: number;
  assignments: (RelationalSlotAssignment | null)[];
  openPassOptionCount: number;
  carrierPressed: boolean;
  isoActive: boolean;
}

export interface ActiveSkillMoveState {
  id: PitchSkillMoveId;
  isHome: boolean;
  actorIdx: number;
  defenderIdx: number | null;
  progress: number; // 0..1
  duration: number; // seconds
  lateralSign: -1 | 1;
  beatDefender: boolean;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  ballStartX: number;
  ballStartY: number;
  stage: 'setup' | 'choreography' | 'exit';
  spinPhase: 0 | 1 | 2 | 3;
  ballOffsetX: number;
  ballOffsetY: number;
  spritePose: PitchSpriteAction;
  fxCue: PitchFxCueId;
  allowDuringDirector?: boolean;
  /** v12.45 index of the last foot-touch beat already struck (the ball is free between beats) */
  touchBeatIdx?: number;
  /** v12.52 failed duel: extra time (s) the tackler lunges on while the ball is still out of his reach */
  duelOvertime?: number;
  /** v12.56 a take-on inside a live attack: a real duel (it can fail) although the attack is a cue */
  liveDuel?: boolean;
  /** v15.5 the man being taken on is the keeper: lost, the ball is in his hands */
  keeperRound?: boolean;
  /** v12.56 the n-th man of a take-on run (1 = the first) */
  chainIndex?: number;
}

export interface ActivePhysicalDuelState {
  carrierIsHome: boolean;
  carrierIdx: number;
  defenderIdx: number;
  timer: number;
  duration: number; // 0.22..0.38s (tackle duel) / 0.36..0.50s (v12.33 contested 50:50)
  carrierWins: boolean;
  sparkCooldown: number;
  /** v12.48 0..1 how much the defender came in from behind the carrier's running line */
  fromBehind?: number;
  /** v12.48 carrier pace (pitch units / s) when the duel started */
  carrierPace?: number;
  /**
   * v12.54 a duel entered at a run (>= 5.5 m/s): the two men run on side by side (jostle sprint) at
   * `jostleKeep` of the carrier's entry velocity (normalized), instead of a standing shoulder clash.
   */
  jostle?: boolean;
  jostleVx?: number;
  jostleVy?: number;
  jostleKeep?: number;
  /** v12.33 50:50 at an arriving pass: the ball is loose between the two bodies. */
  contested?: boolean;
  /** v12.33 contested ball in the air (header duel instead of a shoulder duel). */
  aerial?: boolean;
  contestedBallX?: number;
  contestedBallY?: number;
  contestedBallZ?: number;
  /** Team that played the arriving pass (null when unknown). */
  contestedPrevTeamIsHome?: boolean | null;
}

export interface OneTwoWallState {
  active: boolean;
  isHome: boolean;
  passerIdx: number;
  wallIdx: number;
  returnTargetX: number;
  returnTargetY: number;
  expiresAt: number;
}

export interface ActivePitchCallout {
  label: string;
  x: number;
  y: number;
  isHome: boolean;
  fxCue: PitchFxCueId;
  ttl: number;
  maxTtl: number;
  /** v13.0 whose moment it is (slot of his side): the label goes along with him. */
  idx?: number;
}

/** v12.35 TV broadcast ribbon: one clear banner per restart / foul / card / goal. */
export type PitchBroadcastBannerKind =
  | 'throw_in'
  | 'corner_kick'
  | 'free_kick'
  | 'penalty_kick'
  | 'goal_kick'
  | 'foul'
  | 'yellow_card'
  | 'red_card'
  | 'goal'
  | 'var_offside'
  /** v12.42 open-play offside flag (assistant referee) - an indirect free kick to the defending side */
  | 'offside'
  /** v12.56 the fourth official's board (added time) and the final whistle of a half */
  | 'added_time'
  | 'final_whistle';

export interface PitchBroadcastBanner {
  kind: PitchBroadcastBannerKind;
  /** Short Korean title without the club name (e.g. `코너킥`, `옐로카드`); the renderer appends the club. */
  title: string;
  /** Player short name for fouls / cards / goals (optional). */
  subtitle?: string;
  /** Side the banner belongs to (restart taker's side, carded player's side, scoring side). */
  teamIsHome: boolean;
  ttl: number;
  maxTtl: number;
  accentColor: string;
}

/** v12.35 card shown over the booked player's head (synced with the timeline card event). */
/**
 * v12.47 where the foul happened, held for a breath after the whistle: a crimson ring on the contact
 * spot, the fouled player's ring and the fouler's ring (the camera frames it while play is held).
 */
export interface PitchFoulSpotHighlight {
  x: number;
  y: number;
  victimIsHome: boolean;
  victimIdx: number;
  foulerIdx: number;
  style: PitchFoulStyle;
  ttl: number;
  maxTtl: number;
  /** v12.50 the fouler has thrown his arms up at the call. */
  protested?: boolean;
}

/** v12.47 a tackle from the side / behind (trip) or a push / hold in a contest (stagger). */
/**
 * v12.37 / v12.48 how the foul was committed (one picture each):
 * tackle - late lunge, the man is tripped; push - shoulder barge, he staggers; hold - shirt pull as he
 * goes past; shove - two hands in his back, he goes down; slide - sliding in from behind.
 */
export type PitchFoulStyle =
  | 'tackle'
  | 'push'
  | 'hold'
  | 'shove'
  | 'slide'
  // v12.50 trip from behind, a high boot, a body block off the ball, a handball (penalty in the box)
  | 'trip'
  | 'high_foot'
  | 'obstruction'
  | 'handball';

/** v12.58 a committed live foul waiting for its contact (see `pendingLiveFoul`). */
export interface PitchPendingLiveFoul {
  foulerIsHome: boolean;
  foulerIdx: number;
  victimIdx: number;
  style: PitchFoulStyle;
  source: 'tactical' | 'take_on';
  timer: number;
  fromBehind: number;
  defenderBeaten: boolean;
  victimPaceMs: number;
}

/** v12.47 near-post flick-on of a corner / long throw. */
export interface PitchSetPieceFlick {
  teamIsHome: boolean;
  flickerIdx: number;
  farIdx: number;
  ttl: number;
  source: 'corner' | 'long_throw';
}

/** v12.47 a keeper with the ball in his hands: how he gets it out (pace, safety, length). */
export type PitchKeeperDistributionMode = 'fast_counter' | 'calm_buildup' | 'slow_safe_punt';
export type PitchKeeperDistributionStyle = 'overarm_throw' | 'side_volley' | 'throw_roll' | 'drop_to_feet' | 'punt';

export interface PitchKeeperDistribution {
  teamIsHome: boolean;
  mode: PitchKeeperDistributionMode;
  /** how long he holds it (scan) before the release */
  holdSec: number;
  timer: number;
  /** where he walks with it (inside his box) */
  spotX: number;
  spotY: number;
  /** drop_to_feet: the ball is down, the short pass follows when this runs out */
  dropTimer: number | null;
  dropTargetIdx: number | null;
  /** v12.54 a standing hold with time left: he bounces it once his first look is done */
  bounceWanted?: boolean;
  bounced?: boolean;
  /** v12.58 how many times he bounces it (1-2) before he walks it out */
  bounceCount?: number;
  /** v12.54 his back line is still deep: he waves them up once */
  waveWanted?: boolean;
  waved?: boolean;
  /** v12.54 the get-up after a ground catch was counted */
  gotUp?: boolean;
  /** v12.58 the man his release is shaping up to go to (re-read on each scan), and where he is looking */
  aimIdx?: number | null;
  scanTimer?: number;
  scans?: number;
  /** v12.58 extra looking time he has taken because nothing was on yet (s). */
  extraLookSec?: number;
  lookX?: number;
  lookY?: number;
}

/** v12.50 the referee (cosmetic: never touches the ball, never blocks a lane). */
export interface PitchRefereeState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  facingRight: boolean;
  facingAngle: number;
  facingOctant: number;
  spriteRow: number;
  spriteAction: PitchSpriteAction;
  spriteAnimTimer: number;
  animPhase: number;
  /** > 0 while he blows / points / holds the card up. */
  signalTimer: number;
  /** the foul / card the current gesture belongs to (one gesture per event). */
  signalKey: string;
  /** v13.0 render-only: the steps he is drawn taking (pitchGaitDress). */
  gaitDress?: import('./pitchGaitDress').GaitDressState;
}

/** v12.56 why the referee booked a foul (the record line and the ribbon follow it). */
export type PitchBookingReason =
  | 'reckless'
  | 'tactical'
  | 'dogso'
  | 'persistent'
  | 'careless'
  | 'serious'
  | 'second_yellow'
  | 'record';

/**
 * v12.56 the match's discipline as the pitch sees it: bookings already on the record (earlier half
 * included), fouls by man this half and the referee's running count.
 */
export interface PitchDisciplineState {
  /** bookings on the record per playerId (an earlier half counts) */
  yellows: Record<string, number>;
  /** sent off this match (never booked again) */
  sentOffIds: Record<string, true>;
  /** fouls whistled this half per playerId */
  fouls: Record<string, number>;
  /** fouls whistled this half per side */
  teamFoulsHome: number;
  teamFoulsAway: number;
  /** a booked man who fouled again got away with a word (no second yellow before the reds window) */
  warnings: number;
}

/**
 * v12.56 a card waiting to be shown at a stoppage: a live booking right after its whistle, or a record
 * booking (scripted mode) that is held until the ball is dead - never shown while play runs.
 */
export interface PitchPendingBooking {
  isHome: boolean;
  /** booked slot (-1 = no longer on the pitch: the ribbon names him) */
  idx: number;
  playerId?: string;
  playerName: string;
  color: 'yellow' | 'red';
  reason: PitchBookingReason;
  isSecondYellow?: boolean;
  /** the record event it shows (scripted) / the live event key to report (live) */
  key: string;
  /** match minute of the offence */
  minute: number;
  /** live booking: report a record event when shown */
  live: boolean;
  /** seconds it has waited */
  waited: number;
  /** the foul it was for (the record line names it) */
  style?: PitchFoulStyle;
  /** the minute of added time it came in (live record) */
  addedMinute?: number;
}

/**
 * v12.56 a run of take-ons by one man (a Messi-style slalom): who has been beaten, how many, when the
 * last one went. Exposed for the renderer (chain badge / trail) and the record line.
 */
export interface PitchDribbleChain {
  isHome: boolean;
  carrierIdx: number;
  count: number;
  beatenIdxs: number[];
  startedAt: number;
  lastBeatAt: number;
  originX: number;
  originY: number;
}

/** v12.56 the outcome of a take-on, handed from the skill step to the engine (foul / chain decisions). */
export interface PitchTakeOnResult {
  isHome: boolean;
  actorIdx: number;
  defenderIdx: number;
  beat: boolean;
  /** a take-on inside a live attack */
  live: boolean;
  at: number;
}

/**
 * v12.56 added time: announced from what the half had in it (goals, bookings, fouls, VAR, changes),
 * played on the clock as 45+N and, once it is up, the half only ends when the ball is dead or the
 * attack in play has broken down.
 */
export interface PitchAddedTimeState {
  /** minutes the fourth official put up (0 until announced) */
  announced: number;
  /** stoppage seconds counted this half (the basis of the announcement) */
  stoppageSec: number;
  /** extra match minutes played past the half's regular end (0 .. announced, then beyond while play waits) */
  playedMinutes: number;
  /** the board went up (banner shown once) */
  boardShown: boolean;
  /** added time is up: waiting for the ball to go dead / the attack to break */
  waitingForBreak: boolean;
  /** seconds spent waiting for that break */
  waitSec: number;
  /** the final whistle went: the half ends after this beat */
  finalWhistle: boolean;
  finalWhistleSec: number;
  /** what the whistle was blown on (telemetry) */
  endReason?: 'dead_ball' | 'attack_broken' | 'cap' | 'calm';
}

export interface PitchCardFlash {
  isHome: boolean;
  idx: number;
  color: 'yellow' | 'red';
  ttl: number;
  maxTtl: number;
}

export interface PlayerAgentState {
  slotIndex: number;
  /** v12.50 seconds a fouled player stays down on the turf (he does not move meanwhile). */
  foulDownTimer?: number;
  /** v12.56 the fouled man getting back up (plays the get-up body, then rejoins play). */
  foulGetUpTimer?: number;
  /** v12.58 a committed slide (the keep-in): his body glides on its own momentum, no steering, this long (s). */
  slideCommitTimer?: number;
  /**
   * v12.76 a wrong-footed man losing his feet: the skid (planting against his own momentum), the slip down
   * onto the turf (sat / on his side) and the scramble back up. Absent / null = on his feet.
   */
  stumblePhase?: 'skid' | 'down' | 'rise' | null;
  /** v12.76 seconds left in the current stumble phase. */
  stumbleTimer?: number;
  /** v12.76 the skid ends on the turf (a fall) rather than back on his feet. */
  stumbleFalls?: boolean;
  /** v12.76 how he goes down: sat back on the turf, or sprawled forward across it. */
  stumbleFallKind?: 'sit' | 'sprawl';
  /** v12.76 this wrong-footing has had its roll for the feet (one roll per episode). */
  wrongFootRolled?: boolean;
  /** v12.76 his velocity a beat ago (normalized / s, smoothed): the momentum a wrong-footing catches. */
  paceMemVx?: number;
  paceMemVy?: number;
  /** v12.76 seconds before he can be in another shoulder bump. */
  shoulderBumpCooldown?: number;
  /** v12.59 his ball-mastery mix (resolved once from the profile, cached). */
  ballMastery?: { readonly playerId: string; readonly value: import('./pitchBallMastery').BallMasteryProfile };
  /** v12.59 sim time of his last mastery move (touch, escape turn or hurdle). */
  ballMasteryAt?: number;
  /** v12.59 his box run on a wide ball: the check toward the ball, then the dart to the blind side */
  boxMovePhase?: 'none' | 'check' | 'dart';
  /** v12.56 a team-mate of a man taken down walks over to him while the free kick is set (s left). */
  foulHelpTimer?: number;
  /** v12.56 ... the slot of the man he goes to. */
  foulHelpVictimIdx?: number;
  /** v12.56 a quick sideways read of a ball rolling past him: the hop / shuffle / stretch window (s). */
  lateralReactTimer?: number;
  /** v12.56 the side of that ball (+1 = to his right of travel, -1 = left), for the body and the reach. */
  lateralReactSign?: -1 | 1;
  /** v12.56 where his sideways steps take him (the point a foot short of the ball's line). */
  lateralReactX?: number;
  lateralReactY?: number;
  /** v12.56 the ball's touch this reaction was to (one reaction per ball per man). */
  lateralReactSeq?: number;
  /** v12.51 shown a red card: he walks off and takes no further part in this half. */
  sentOff?: boolean;
  /** v14.2.1 sent off before this period kicked off: he is not at the pitch any more and never drawn. */
  absent?: boolean;
  isHome: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  heading: number; // radians
  facingAngle: number; // decoupled jockey/visual facing angle (radians)
  facingRight: boolean; // sprite facing direction with +-18deg hysteresis deadband
  /** v12.50 8-way facing on the ground (0 E, 1 SE toward the camera ... 6 N away, 7 NE), with hysteresis. */
  facingOctant?: number;
  /** v12.50 sprite row of the 8-direction locomotion views (see resolvePitchSpriteRowForOctant). */
  spriteRow?: number;
  targetX: number;
  targetY: number;
  staminaPct: number; // 15..100
  roleAction: AgentRoleAction;
  spriteAction: PitchSpriteAction;
  spriteAnimTimer: number;
  spriteActionLockTimer: number;
  /**
   * v12.85 render-only: the motion-library body (pitchMotionLibrary) this pose is drawn as. The sim never
   * reads it - its pose, lock and outcomes are those of `spriteAction`; the drawing only re-dresses them.
   */
  motionVariant?: PitchSpriteAction | null;
  /** ... the engine pose it dresses (null: an overlay over his gait / shield). */
  motionVariantBase?: PitchSpriteAction | null;
  /** ... its own strip clock (one-shot timer units, so it plays out whole past a short lock). */
  motionVariantTimer?: number;
  /** v12.85 a body put on him at a ball touch: its key frame is drawn this long (timer units) after it. */
  motionVariantKeyLead?: number;
  /** v12.85 sim time a carrier body was last put on him on a touch (one every couple of seconds at most). */
  motionDressAt?: number;
  /** v12.88 render-only: sim time he took a team-mate's pull-back from the byline zone (the sweep finish reads it). */
  motionCutbackAt?: number;
  /** v12.85+ render-only: a gesture turned to its target (a team-mate, a runner, the stand); absent: his facing. */
  motionVariantFaceRight?: boolean;
  /** v13.0 render-only: the side a man on the turf is drawn on, kept until he is up (undefined: on his feet). */
  downFaceRight?: boolean;
  /** v13.0 render-only: the steps he is drawn taking (pitchGaitDress); play never reads it. */
  gaitDress?: import('./pitchGaitDress').GaitDressState;
  actionHoldTimer: number;
  facingFlipCooldown: number;
  fxCue: PitchFxCueId;
  offBallIntent: OffBallIntentId;
  supportSpotX: number;
  supportSpotY: number;
  supportSpotScore: number;
  lastActionId: string;
  skillCooldown: number;
  sprintFactor: number; // 0..1
  touchCooldown: number; // seconds
  carrierPhase: CarrierDecisionPhase;
  carrierShieldTimer: number;
  carrierShieldTargetDur: number;
  /** v12.39: set by the steering each call - the carrier is going to fetch his own ball first. */
  fetchingOwnBall?: boolean;
  /**
   * v12.52 he has the ball at his feet this tick (set at the top of every step for the owner): every
   * steering call then treats him as the carrier - he never runs off and leaves his own ball behind.
   */
  carryingBall?: boolean;
  carryBallX?: number;
  carryBallY?: number;
  /** v12.52 his ball's velocity (normalized / s), so he can run down a ball rolling a stride ahead. */
  carryBallVx?: number;
  carryBallVy?: number;
  /** v12.52 his pass / shot is due: he steps onto the ball to strike it (set each step for the carrier). */
  carryStrikeDue?: boolean;
  /** v12.42 keeper: what he is doing off his line (rush to a loose ball, cross claim, 1v1) */
  gkMode?: 'sweep' | 'claim' | 'one_v_one' | null;
  /** v12.45 the keeper holds the ball in his hands (his next release is a throw or a punt). */
  gkBallInHands?: boolean;
  /** v12.54 he went to ground for the catch: he gets up with it before anything else */
  gkGetupPending?: boolean;
  /**
   * v12.78 the side of his goal line a keeper's dive goes (-1 toward y 0, +1 toward y 1, 0 / absent a
   * forward dive at the feet): the broadcast draws the laid-out body along the line, not up the pitch.
   */
  gkDiveSide?: number;
  /** v12.78 the height (sim z) of the ball his dive goes for: a low dive skims the turf, a top-corner one flies */
  gkDiveZ?: number;
  /** v12.54 simTime of his last split-step set (one per approach) */
  gkSplitStepAt?: number;
  /** v12.54 1v1: he holds his ground, set low and not coming, until this simTime */
  gkHoldGroundUntil?: number | null;
  /** v15.5 taken round: on the grass until this moment (sim time). */
  gkBeatenUntil?: number;
  /** v12.54 no new sole bait / fake-and-cut on the ball at his feet before this simTime */
  gkFootComposureCooldownUntil?: number;
  /** v12.42 keeper: simTime of the last tick the Director itself moved him (the AI then leaves him) */
  directorSteerAt?: number;
  callForBallTimer: number;
  /** v12.39 pass-and-move: seconds left of the run into space a passer makes after his pass. */
  postPassMoveTimer?: number;
  /**
   * v12.54 give-and-go spin: after his pass he spins off the man marking him and attacks the space
   * behind that marker (the wall's return ball goes there). null = an ordinary pass-and-move.
   */
  giveAndGoRun?: { x: number; y: number; until: number } | null;
  /**
   * v12.42.1 timed run: sim time he set off on the pass he reads coming (null = holding the line).
   * He goes a beat before the carrier releases it - early, he is offside when the ball is played.
   */
  timedRunGoAt?: number | null;
  /** v12.42.1 sim time of the release he timed his run to - he checks back if the ball never comes. */
  timedRunReleaseAt?: number;
  /** v12.42.1 no new timed run before this sim time (he just checked back onside). */
  timedRunRestUntil?: number;
  wrongFootedTimer: number;
  wrongFootedSign: -1 | 1;
  /**
   * v12.55 reactive slide / stretch: a pass running past him that he throws himself at (sim time
   * the lunge ends, and where it goes). Steering waits while his body is committed to it.
   */
  reactLungeUntil?: number;
  reactLungeX?: number;
  reactLungeY?: number;
  /** v12.48 seconds left of the kick-off start-up (reaction beat + pace ramp, no 0-to-sprint burst) */
  startupPaceTimer?: number;
  /**
   * v12.69 seconds left of the run away after a skill move that beat his man, and the pace (m/s) he
   * came out of it with: the stride keeps that pace and fades it on a curve (no brake at the exit).
   */
  skillExitTimer?: number;
  skillExitSpeedMs?: number;
  dribbleTouchPhase: number;
  /** v12.34 distance-driven gait phase in cycles (see advanceLocomotionAnimPhase). */
  animPhase: number;
  /** v12.40: relational role this agent is playing this tick (null = own anchor / pattern). */
  relationalRole?: RelationalRoleId | null;
  /**
   * v12.46 tactical-mastery job this tick (build-up unit, press-escape principle, pressing system);
   * null = his ordinary anchor / support spot. Read by telemetry and tests, never by the renderer.
   */
  masteryRole?: TacticalMasteryRoleId | null;
  /**
   * v12.46 half-turn open body: seconds left of a reception he has already opened his hips for
   * (he scanned over his shoulder and takes the ball facing forward instead of with his back to it).
   */
  openBodyTimer?: number;
  profile: PlayerAgentProfile;
}

/**
 * v12.46 tactical-mastery jobs. Build-up: back unit (+1 over their first line), the man released between
 * the lines, the Stones-style centre-back stepping into midfield, the keeper's triangle, the dropping 9.
 * Press escape (the six principles): channel link, follow-the-press pocket, skip-to-third drop / follow,
 * jumped-midfielder gap call, 45-degree support. Pressing: man marker, spare sweeper, delay press, block
 * recovery, centre-forward compass, block sync, trigger bite, chain cover.
 */
export const TACTICAL_MASTERY_ROLE_IDS = [
  'back_unit',
  'released_between_lines',
  'stones_step',
  'gk_triangle',
  'drop_nine',
  'channel_link',
  'follow_press_pocket',
  'skip_drop',
  'skip_follow',
  'gap_call',
  'diag45_support',
  'man_mark',
  'sweeper',
  'delay_press',
  'block_recover',
  'cf_compass',
  'block_sync',
  'trigger_bite',
  'chain_cover',
] as const;
export type TacticalMasteryRoleId = (typeof TACTICAL_MASTERY_ROLE_IDS)[number];

export interface BallTrailPoint {
  x: number;
  y: number;
  z: number;
  flightType: BallFlightType;
}

export interface BallState {
  /** v12.54 the ball in flight was struck with an elite passer's zip (render: a faint speed trail). */
  zipPass?: boolean;
  /** v12.59 render mark: a pass that takes men out of the game (a through ball, a line-breaker). */
  killPass?: boolean;
  /** v12.59 render mark: a pass played first time (the touch spark at his foot, a short trail). */
  oneTouchPass?: boolean;
  x: number;
  y: number;
  z: number; // 0 = ground, up to ~1.25 aerial apex
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  spinZ: number; // side-spin rad/s (Magnus lateral curve)
  spinY: number; // top/back-spin rad/s (Magnus lift/dip)
  wobbleAmp: number; // knuckleball air wake oscillation amplitude
  wobblePhase: number;
  flightType: BallFlightType;
  shotStyle: PitchShotStyleId | null;
  passPattern: PitchPassPatternId | null;
  fxCue: PitchFxCueId;
  ownerTeamIsHome: boolean | null;
  ownerIdx: number | null;
  lastTouchTeamIsHome: boolean;
  lastTouchIdx: number;
  /**
   * v12.39 this flight is a corner / free-kick / throw-in delivery of `setPieceDeliveryIsHome`
   * (struck at sim time `setPieceDeliveryAt`); reset by every new flight, read once on reception.
   */
  setPieceDelivery?: boolean;
  setPieceDeliveryIsHome?: boolean;
  setPieceDeliveryAt?: number;
  passTargetTeamIsHome: boolean | null;
  passTargetIdx: number | null;
  originX: number;
  originY: number;
  originZ: number;
  destX: number;
  destY: number;
  ctrlX: number;
  ctrlY: number;
  flightProgress: number; // 0..1
  flightDuration: number; // seconds
  maxArcZ: number;
  pickupRollTimer: number;
  pickupRollDuration: number;
  pickupStartX: number;
  pickupStartY: number;
  /** v12.31: rolling spin phase (advances only by actual travelled distance; 4-frame ball strip index). */
  ballSpinPhase: number;
  /** v12.31: carrier front-foot control angle (rad) for settle / shield touches (rate-limited, never swirls through the body). */
  dribbleControlAngle: number;
  /** v12.31: seconds since the last carrier touch impulse. */
  touchTimer: number;
  /** v12.31: after a just-missed pass the intended receiver may still run onto the rolling ball (s left). */
  receptionWindow: number;
  /** v12.32: bitmask of opponents (home 0-10, away 11-21) that already met this flight (one contact roll each). */
  interceptTriedMask: number;
  /** v12.55 bitmask of opponents who already threw a reactive slide / stretch at this flight. */
  reactTriedMask?: number;
  /**
   * v12.35: predicted rigid-body path of the current pass flight, sampled every 1/60s from launch
   * (x, y, z triplets). Built by the same integrator that moves the ball, so receivers and
   * lane-cutting defenders read exactly where the ball will be.
   */
  flightPath: number[];
  /** v12.35: seconds since the current flight was launched (self-contact grace, path lookup). */
  flightElapsed: number;
  /** v12.35: seconds the current owner has had the ball (first-touch grace before it can get away). */
  ownedTime: number;
  /**
   * v12.42: increments on every recorded touch (recordBallTouch). The offside watch compares it with
   * the pass snapshot: the first touch after a pass decides whether an offside player got involved.
   */
  touchSeq?: number;
  /**
   * v12.58 Law 11: how the last touch was made. A deliberate play by an opponent resets offside; a
   * deflection off him (a block, a leg in the way, a stretched foot that only gets a piece of it) or a
   * deliberate save does not, so a man offside at the pass is still penalised when he plays it next.
   */
  lastTouchKind?: BallTouchKind;
  trail: BallTrailPoint[];
}

/** v12.58 how a touch was made (Law 11.2: deliberate play vs deflection / deliberate save). */
export type BallTouchKind = 'play' | 'deflection' | 'save';

/**
 * v12.42 FIFA Law 11: the offside picture frozen at the moment a team-mate plays the ball. The line is
 * the second-last opponent (keeper counted), the ball or the halfway line - whichever is nearest the
 * attacked goal line. A player in an offside position is only penalised when he then touches the ball.
 */
export interface PitchOffsideSnapshot {
  /** ball.touchSeq right after the pass was struck: the next touch decides involvement. */
  seq: number;
  attackIsHome: boolean;
  passerIdx: number;
  /** Offside line X (second-last defender / ball / halfway, whichever is nearest the attacked goal). */
  lineX: number;
  /** Second-last defender (keeper counted): slot, X and Y. */
  defenderIdx: number;
  defenderLineX: number;
  defenderY: number;
  ballX: number;
  ballY: number;
  /** Attackers standing in an offside position when the ball was played. */
  offsideIdxs: number[];
  /** v12.42.1 the team-mate it was played to (null for clearances / loose balls). */
  targetIdx?: number | null;
  /** Attacker positions when the ball was played (index = slot). */
  attackerX: number[];
  attackerY: number[];
  simTime: number;
  /**
   * Struck inside a scripted Director route: telemetry / VAR picture only, never whistled by the open-play
   * watch. v12.58 a live attack (`director.live`) is open play and is judged like it.
   */
  director: boolean;
  /** v12.58 what set the line: the second-last defender, the ball (nearer the goal line) or halfway. */
  lineSource?: 'defender' | 'ball' | 'halfway';
  /** v12.58 the picture was taken at a shot (a save / woodwork rebound to an offside man is an offence). */
  shot?: boolean;
}

/** v12.42 VAR offside review: play is held while the frozen picture of the pass is checked. */
export interface PitchVarReviewState {
  timer: number;
  duration: number;
  /** `check` (lines drawn, 판독 중) until the verdict beat, then `verdict`. */
  stage: 'check' | 'verdict';
  snapshot: PitchOffsideSnapshot;
  offenderIdx: number;
  /** How far beyond the line the offender stood (pitch units, positive = offside). */
  margin: number;
  /** Director `var_offside` reveal (display only: the Director owns the clock and the restart). */
  fromDirector: boolean;
  /** Open play: the indirect free kick spot for the defending side. */
  spotX: number;
  spotY: number;
}

export interface ThirdManRunState {
  active: boolean;
  teamIsHome: boolean;
  aIdx: number;
  bIdx: number;
  cIdx: number;
  stage: 'a_to_b' | 'b_hold' | 'b_to_c';
  wallSpot: SimVec2;
  runTarget: SimVec2;
  timer: number;
}

export type DirectorStage =
  | 'approach'
  | 'earn_set_piece'
  | 'set_piece_setup'
  | 'execute_route'
  | 'shot_flight'
  | 'reveal';

export type DirectorScrambleMode =
  | 'none'
  | 'tap_in'
  | 'rebound'
  | 'goalmouth_scramble';

export interface PitchSimLiveMetrics {
  homePossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeSaves: number;
  awaySaves: number;
  homeXg: number;
  awayXg: number;
}

export interface DirectorCueState {
  key: string;
  event: MatchEvent;
  /** v15.5 live goal: what kind of goal it was, as the banner reads it */
  goalTag?: string;
  /** v15.7 live goal: what it did to the score (동점골, 역전골 ...), the first word of the banner */
  goalWord?: string;
  /**
   * v12.55 live attack (live-resolved match): the build-up is choreographed (the runs, the final ball)
   * but nothing is decided - the defenders defend as in open play, the move can break down, and the
   * finish is the honest open-play shot (goal, save, block, miss as it happens).
   */
  live?: boolean;
  /** v12.55 live attack: simTime the runner got the final ball (his finish window starts) */
  liveFinishAt?: number;
  /** v12.55 how long this live attack has run (s). */
  liveElapsedSec?: number;
  /** v15.5 one-touch balls still to come before the final one, those played, and who gave the last one. */
  comboLeft?: number;
  comboPlayed?: number;
  comboFrom?: number;
  comboReturned?: boolean;
  /** the team-mates offering for the next one, where, and since when the man on the ball has waited */
  comboSupport?: { idx: number; to: SimVec2 }[];
  comboSupportAt?: number;
  /** v15.5 the receiver has made up his mind once about the man in front of him (take him on or not) */
  receiverWeighed?: boolean;
  comboWaitSec?: number;
  /** v12.55 live attack: simTime the passer last looked up for the final ball. */
  liveLookAt?: number;
  /** v12.55 live attack: how long the runner has to get his shot away once he has it (s). */
  liveFinishBudget?: number;
  isHomeAttack: boolean;
  pattern: HighlightPatternId;
  attackRoute: AttackRouteId;
  outcome: HighlightOutcomeType;
  scorerIdx: number;
  assisterIdx: number;
  defenderIdx: number;
  flankSide: 1 | -1;
  shotAngle: ShotAngleType;
  pkDirection: 'left' | 'center' | 'right';
  reboundOrigin: 'save' | 'woodwork' | 'blocked';
  targetY: number;
  stage: DirectorStage;
  stageTimer: number;
  stageDuration: number;
  shotOrigin: SimVec2;
  shotControl: SimVec2;
  shotEnd: SimVec2;
  /** v12.78 where the keeper stood as the shot was struck (his step across and his dive start there). */
  gkSetY?: number;
  revealed: boolean;
  varOffsideLineX: number;
  /** v12.42 offside picture of the route's assist (the VAR replay of a var_offside reveal). */
  assistOffside?: PitchOffsideSnapshot | null;
  /** v12.42 set piece: the taker's arm signal / the keeper's wall gesture has been given */
  setPieceSignalled?: boolean;
  /** v12.42 corner: the three-man train in the box and the zone each one splits into */
  cornerTrain?: { idx: number; x: number; y: number }[];
  /** v12.42 corner: 1 in-swinger, -1 out-swinger (seeded from the cue key) */
  cornerSwing?: 1 | -1;
  /** v12.47 corner routine shown by the Director's corner (presentation only) */
  cornerRoutine?: PitchCornerRoutineId;
  /** Intermediate step inside multi-touch routes (0 = initial, 1 = pass sent, 2 = scramble/drive, 3 = second-chance finish) */
  routeSubStep: number;
  reboundTriggered: boolean;
  /** Close-range tap-in / rebound second-chance / 6-yard goalmouth scramble mode */
  scrambleMode: DirectorScrambleMode;
  scrambleTimer: number;
  scrambleDuration: number;
  /** Exact locked ball coordinates during set-piece setup (PK spot / corner flag / FK spot) */
  setPieceSpot: SimVec2 | null;
  /** Minimum normalized attack depth (0..1) required before shot is permitted to fire */
  minShotDepth: number;
  /** True once set-piece players have been smoothly staged around the ball */
  staged: boolean;
  /** Selected Shot Style from SHOT_STYLE_CATALOG for Phase B/C VFX and 2.5D flight */
  shotStyle?: PitchShotStyleId | null;
  /** 3-stage authentic solo_dribble progression (engage_duel -> skill_beat -> cut_in_drive) */
  soloPhase?: 'engage_duel' | 'skill_beat' | 'cut_in_drive';
  soloSkillId?: PitchSkillMoveId | null;
  soloOrigin?: SimVec2;
  soloWaypoint?: SimVec2;
  soloDuelTimer?: number;
  /** v12.57 the next man of a run was weighed once (his slot) and whether the dribbler goes at him. */
  chainRollIdx?: number;
  chainRollGo?: boolean;
  /** v12.57 the strike-or-lay-off weighing of a live finish already let the ball go to open play. */
  liveAltruismHandoff?: boolean;
  /** Non-teleport approach recovery & pass-to-actor progression */
  approachPhase?: 'recover' | 'pass_to_actor' | 'carry_ready';
  approachRecoverIdx?: number;
  /** v12.54 a recoverer closed on a long-rolling loose ball: the approach window is extended once. */
  approachLooseGrace?: boolean;
  /** v12.35 team-mates who run to the scorer during the goal reveal. */
  celebrateMateIdxs?: number[];
  approachRecoverTimer?: number;
  approachRecoverDuration?: number;
  approachPassSent?: boolean;
  /** v12.32 earn_set_piece lead-in: how the set piece is won before staging */
  earnPhase?: 'build' | 'outcome' | 'whistle';
  earnActorIdx?: number;
  earnFoulerIdx?: number;
  earnDuration?: number;
  /** stageTimer value when the referee's whistle went (0.25s transition into the staging) */
  earnWhistleAt?: number;
  /** v12.33 stageTimer value when the corner deflection was struck (it gets 1.2s to run out) */
  earnOutcomeAt?: number;
  /** v12.37 how long the referee's whistle + ribbon + spot ring hold before the staging (0.65-0.80s) */
  earnWhistleDur?: number;
  /** v12.54 penalty build: stageTimer when the actor and the ball were first both clearly inside the box */
  earnPkBoxAt?: number;
  /** v12.54 this penalty build was already counted as a box wait (telemetry) */
  earnPkWaitCounted?: boolean;
  /** v12.37 execute_route failsafe: seconds spent in the current routeSubStep (key = step + phase) */
  routeStepTimer?: number;
  routeStepKey?: string;
  /** v12.37 recover: the deep defender already played his clearance (no forced steal in his own box) */
  recoverClearanceSent?: boolean;
  /** v12.37 approach / route failsafes that fired for this cue (telemetry + tests) */
  failsafeCount?: number;
  /** v12.37 the route was abandoned for the plain failsafe finish (win the ball, carry, strike) */
  forcedFinish?: boolean;
  /** v12.48 seconds the ball has rested loose beyond a line during approach / route (dead-ball release) */
  deadBallTimer?: number;
  /** v12.48 seconds spent in approach + route together (hard cap) */
  liveStageTimer?: number;
  /** v12.49 seconds the route pass was held back waiting for a lane the runner really wins */
  deliveryHoldSec?: number;
  /** v12.49 where the rebound runs (toward the poacher, away from the keeper): his finishing spot */
  reboundSpot?: SimVec2;
  /** v12.49 the furthest up the attacking side had the ball in approach (the final ball is played from up there). */
  approachPlayDepth?: number;
  /** v12.49 the team-mate shielding the ball while the passer comes up for the lay-off, and for how long. */
  approachFeedHolderIdx?: number;
  feedHoldSec?: number;
  /** v12.49 simTime of the first save: the keeper is down until this + the get-up time */
  reboundSaveAt?: number;
  /** v12.49 defender touches already turned into miscues / spills during this cue */
  miscueCount?: number;
  lastMiscueAt?: number;
}

/** v12.37 goal kick: short build-up from the back, or a long kick onto the target man. */
export type PitchGoalKickMode = 'short_buildup' | 'medium_wide_clip' | 'long_kick';

/** v12.32 open-play restart (isolated from the Director): throw-in / goal kick / corner;
 * v12.33 adds the open-play free kick taken on the exact foul spot. */
export type PitchRestartKind = 'throw_in' | 'goal_kick' | 'corner_kick' | 'free_kick';

export interface PitchRestartState {
  kind: PitchRestartKind;
  teamIsHome: boolean;
  takerIdx: number;
  spotX: number;
  spotY: number;
  timer: number;
  /** walk: taker reaches the spot; ready: brief set; release: ball delivered */
  phase: 'walk' | 'ready' | 'release';
  walkDuration: number;
  readyDuration: number;
  targetIdx: number | null;
  offerIdxs: number[];
  /** Quick restart (no callout) while the showcase cooldown is still running */
  quick: boolean;
  /**
   * v12.58 a full set piece inside the showcase cooldown: no wipe / prep pill / callout, but the box is
   * set exactly like a showcased one (the cooldown no longer makes a corner quick).
   */
  muted?: boolean;
  /** v12.58 formation gate: seconds the run-up has been held for the box / wall to be set. */
  formationWaitSec?: number;
  /** v12.58 formation gate: share (0..1) of the key men on their marks the last time it was read. */
  formationShare?: number;
  /** v12.58 the taker has waved his men on once while waiting for the box. */
  formationSignalled?: boolean;
  /** v12.58 the gate has been passed (the late runs / run-up go on, never held again). */
  formationPassed?: boolean;
  /** v12.33 free kick: defending players forming the wall 9.15m (0.09) from the ball */
  wallIdxs?: number[];
  /** v12.33 free kick: ball played into the box (attacking third) or a quick build-up pass */
  fkDelivery?: 'box' | 'buildup';
  /** v12.37 seconds since the restart began (never rewound; MAX_RESTART_TOTAL_SEC failsafe) */
  elapsed?: number;
  /** v12.37 goal kick: short build-up or long kick, the target man and the centre-back marking him */
  goalKickMode?: PitchGoalKickMode;
  goalKickTargetIdx?: number;
  goalKickMarkerIdx?: number;
  /** v12.47 the target man a short / clipped goal kick falls back to when every short lane is cut */
  goalKickLongIdx?: number;
  /** v12.58 goal kick: the side of the goal area the ball is placed on for the planned ball (-1 / +1 in y). */
  goalKickSide?: -1 | 1;
  /** v12.58 goal kick: the man the planned ball is aimed at while the keeper backs off (his run-up line). */
  goalKickAimIdx?: number;
  /**
   * v12.58 goal kick run-up, once the ball is decided: he runs onto it from his mark and the kick strip
   * starts so its strike frame lands on the contact (the ball leaves on the strike, never before it).
   */
  goalKickRunUp?: { timer: number; dur: number; targetIdx: number; posed: boolean; poseAt?: number };
  /** v12.39 corner: whipped into the four box zones (75-80%) or played short */
  cornerDelivery?: 'cross' | 'short';
  /** v12.39 corner: 1 in-swinger (bends toward goal), -1 out-swinger (bends away) */
  cornerSwing?: 1 | -1;
  /** v12.39 corner: attacking zone of offerIdxs[k] - penalty spot / far post / near post / box edge */
  cornerZones?: { x: number; y: number }[];
  /** v12.39 corner: where each zone attacker stands before the late run into his zone */
  cornerStarts?: { x: number; y: number }[];
  /** v12.39 corner: defenders holding zonal spots (near post, 6-yard line x3, box edge) */
  cornerZonal?: { idx: number; x: number; y: number }[];
  /** v12.39 corner: man-markers, each goal side of one zone attacker */
  cornerMarkers?: { defIdx: number; atkIdx: number }[];
  /** v12.39 corner: the one forward left upfield for the counter */
  cornerOutletIdx?: number | null;
  /** v12.39 free kick: direct (shooting range), cross (runners on the line) or build-up */
  fkTier?: PitchFreeKickTier;
  /** v12.39 direct free kick: the taker goes for goal (else he curls it in) */
  fkShoot?: boolean;
  /** v12.39 free kick: where offerIdxs[k] stands (runners on the offside line / forward outlets) */
  fkOfferSpots?: { x: number; y: number }[];
  /** v12.39 free kick: where each runner attacks once the taker strikes it */
  fkRunSpots?: { x: number; y: number }[];
  /** v12.39 the arc asked of a whipped corner / free-kick cross (the real apex follows its hang time) */
  deliveryArcZ?: number;
  /** v12.42 the taker's arm signal / the keeper's wall gesture has been given */
  signalled?: boolean;
  /** v12.47 corner routine and the defending scheme / keeper depth / screeners / near-post flicker */
  cornerRoutine?: PitchCornerRoutineId;
  cornerDefScheme?: PitchCornerDefScheme;
  cornerKeeperDepth?: number;
  cornerScreenIdxs?: number[];
  cornerFlickIdx?: number;
  /** v12.47 free-kick routine and the attackers screening the keeper's sightline */
  fkRoutine?: PitchFreeKickRoutineId;
  fkScreenIdxs?: number[];
  /** v12.47 throw-in routine (long throw at the near post / three short options) */
  throwRoutine?: PitchThrowInRoutineId;
  /** v12.47 the taker already waited one beat for a receiver to check in */
  checkInWaited?: boolean;
  /** v12.47 corner: a second forward left upfield for the counter (counter side / chasing) */
  cornerExtraOutletIdx?: number | null;
  /** v12.47 free kick: the man beside the ball for a lay-off / two-stage routine, and where he stands */
  fkLayoffIdx?: number;
  fkLayoffSpot?: { x: number; y: number };
}

/** v12.39 free-kick routine by position on the pitch. */
export type PitchFreeKickTier = 'direct' | 'cross' | 'buildup';

/** v12.47 corner routines (pitchSetPieceTactics). */
export type PitchCornerRoutineId =
  | 'inswing_six_yard_crowd'
  | 'near_post_flick_far_post'
  | 'screen_decoy_target_free'
  | 'short_corner_2v1_angle'
  | 'edge_box_volley'
  | 'quick_corner_surprise';
/** v12.47 how the defending side marks a corner. */
export type PitchCornerDefScheme = 'zonal' | 'man_to_man' | 'hybrid';
/** v12.47 free-kick routines. */
export type PitchFreeKickRoutineId =
  | 'direct_shot'
  | 'chip_over_wall'
  | 'short_layoff'
  | 'two_stage'
  | 'far_post_overload'
  | 'buildup_outlet';
/** v12.47 throw-in routines. */
export type PitchThrowInRoutineId = 'long_throw' | 'normal';

/** v12.37 kick-off: both teams staged in their own halves, the taker must play a clean first pass. */
export interface PitchKickoffPending {
  teamIsHome: boolean;
  takerIdx: number;
  receiverIdx: number;
  timer: number;
  /** Ready beat before the first pass (0.40-0.55s) */
  readyDuration: number;
}

/** v12.37 long goal kick in the air: target man and centre-back converge on the landing point. */
export interface PitchLongKickDuel {
  teamIsHome: boolean;
  targetIdx: number;
  markerIdx: number;
  landX: number;
  landY: number;
  /** Seconds left before the tracking is dropped */
  ttl: number;
  /** The header duel was started (activeDuel aerial) */
  engaged: boolean;
}

/** v12.37 anti-stall: one player of each side sent to the ball when the whole pitch stood still. */
export interface PitchAntiStallWake {
  homeIdx: number;
  awayIdx: number;
  ttl: number;
}

/** v12.37 how an open-play shot ended (it never scores). */
export type PitchOpenPlayShotResult = 'save' | 'block' | 'wide' | 'woodwork';

export interface PassArcVisual {
  p0: SimVec2;
  p1: SimVec2;
  p2: SimVec2;
  color: string;
  alpha: number;
  ttl: number;
  maxTtl: number;
  /** v12.33 pulsing cyan / emerald ring at the through-ball landing spot (p2). */
  targetRing?: boolean;
}

export interface RunIndicatorVisual {
  from: SimVec2;
  to: SimVec2;
  color: string;
  alpha: number;
  isThirdMan: boolean;
}

export interface PitchSimTeamInput {
  formation: FormationId;
  tactic: TacticId;
  starters: (Player | null)[];
  chemistry?: ChemistryResult | null;
  managerTraitId: ManagerTraitId | null;
  managerOvr: number;
  enteredAtMinute?: Record<string, number>;
  halftimeAdjusted?: boolean;
  /** 0..1 intensity of opponent's pre-match tactical read countering this team's repeated pattern */
  tacticalCounterSeverity?: number;
  /** Live manager touchline orders (tempo 3-step switch + 1v1 man-marking) */
  touchlineDirectives?: LiveTouchlineDirectives;
  /** v12.79 each player's match morale as this half kicks off (-3..3, by player id; read once at kick-off) */
  moraleBaseline?: Readonly<Record<string, number>>;
  /** v12.13.0 Player-centric individual roles, focal point, set-piece takers & substitution policy */
  playerTactics?: PlayerTacticsConfig | null;
  /** v12.15.0 Single-match pre-match spotlight gambit */
  preMatchGambit?: import('../types/game').PreMatchGambitId | null;
  /** v12.60.0 team style offsets on top of the tactic's preset (absent = the preset) */
  teamStyle?: TeamStyleTweaks | null;
  /** v12.78 the hired staff coach (manager command reading; absent = none) */
  staffCoachId?: import('../types/game').StaffCoachId | null;
}

export interface PitchSimInitConfig {
  seed: string;
  homeTeamId: string;
  awayTeamId: string;
  home: PitchSimTeamInput;
  away: PitchSimTeamInput;
  startMinute: number;
  endMinute: number;
  half: 1 | 2;
  targetHomePossession: number; // 1..99 from matchEngine (logistic curve, no hard cap)
  homeShotsTarget: number;
  awayShotsTarget: number;
  homeShotsOnTargetTarget?: number;
  awayShotsOnTargetTarget?: number;
  homeXgTarget: number;
  awayXgTarget: number;
  initialLiveMetrics?: Partial<PitchSimLiveMetrics>;
  homeGoalsSoFar: number;
  awayGoalsSoFar: number;
  /** v15.7 whether each side has been behind before this half (live-decided halves: a turnaround says so) */
  trailedSoFar?: { home: boolean; away: boolean };
  isBigMatch?: boolean;
  isKnockoutDecider?: boolean;
  aggHomeBeforeMatch?: number;
  aggAwayBeforeMatch?: number;
  events: { key: string; event: MatchEvent }[];
  preHandledKeys?: string[];
  /**
   * v12.55 live-resolved match: nothing about the attacking play is decided in advance. Goal / save /
   * chance records of the result engine are not played; every shot is struck, kept out or put in on
   * the pitch, and the sim reports what happened (`liveEvents`). Bookings still come from the record.
   */
  liveResolve?: boolean;
  /**
   * v12.55 live-resolved match: each side's chance volume for this half (xG). It follows the sides'
   * strength (the result engine's xG expectation) and only sets how often a side builds an attack.
   */
  liveXgPace?: { home: number; away: number };
}

/** v12.55 one touch of the ball (live-resolved match: scorer, assist, own goal and deflections). */
export interface PitchLiveTouch {
  isHome: boolean;
  idx: number;
  t: number;
  /** the touch launched a pass / cross / shot (flight type at the touch) */
  kind: 'pass' | 'shot' | 'other';
}

/** v12.55 the play-driven slow-motion highlight: a big chance on the pitch (outcome unknown at the start). */
/** v15.5 a man through on goal: nobody but the keeper left, and the finish he has picked. */
export interface PitchOneOnOneState {
  isHome: boolean;
  actorIdx: number;
  startedAt: number;
  plan: 'place' | 'chip' | 'round';
  /** where (m from goal) he means to hit a placed finish */
  placeAtM: number;
}

/** v15.5 how the last live strike was made, for the goal record's line. */
export interface PitchLiveFinish {
  isHome: boolean;
  actorIdx: number;
  at: number;
  kind: 'plain' | 'header' | 'one_on_one' | 'chip' | 'round';
  /** how far out it was struck (m) */
  distM: number;
}

export interface PitchLiveMoment {
  kind: 'shot' | 'one_v_one' | 'through_ball' | 'cutback' | 'box_combo' | 'penalty' | 'free_kick' | 'header';
  isHome: boolean;
  actorIdx: number;
  startedAt: number;
  /** the last time the play added to it (the final ball, then the strike): a fizzled chance ends from here */
  lastActAt: number;
  /** filled once the ball is dead / caught / cleared: what really happened */
  outcome: 'goal' | 'save' | 'claimed' | 'woodwork' | 'wide' | 'blocked' | 'cleared' | null;
  outcomeAt: number | null;
  /** a one-on-one a defender has got back in front of, since when (simTime) */
  closedSince?: number;
  xg: number;
  /** v12.84 the strike's own xG once the chance is struck (render-only: how much slow-motion it earns) */
  strikeXg?: number;
}

/** v12.85+ a gesture waiting for its man to be free to make it (on his feet, unhurried, off the ball). */
export interface PitchMotionEmoteCue {
  isHome: boolean;
  idx: number;
  emote: PitchSpriteAction;
  notBefore: number;
  until: number;
  /** turn to face this pitch x (null: his own facing). */
  faceX: number | null;
  /** dropped if this team's live goals have changed since (a miss that was not one). */
  goalsAt?: number;
  /** v13.0 the moment is his own (a card, a goal let in): a passing gesture never takes its place. */
  own?: boolean;
}

/** v12.85+ the small gestures' watcher state (render-only: play never reads it). */
export interface PitchMotionEmoteState {
  homeGoals: number;
  awayGoals: number;
  foulKey: string | null;
  foulPalms: boolean;
  shot: { isHome: boolean; shooterIdx: number; xg: number; goalsAt: number; passerIdx: number } | null;
  flight: { isHome: boolean; passerIdx: number; targetIdx: number; at: number } | null;
  /** the last completed pass: who played it to whom, and when */
  lastPass: { isHome: boolean; passerIdx: number; receiverIdx: number; at: number } | null;
  beat: number;
  /** sim time each man (home 0-10, away 11-21) may gesture again */
  manAt: number[];
  /** sim time each team's next call (keeper / centre-back) may come */
  callAt: [number, number];
  queue: PitchMotionEmoteCue[];
}

/** v13.0 the scored ball inside the goal (play is dead; nothing in the match reads it). */
export interface PitchNetBallState {
  readonly side: 'left' | 'right';
  readonly fromX: number;
  readonly fromY: number;
  readonly fromZ: number;
  readonly meshX: number;
  readonly meshY: number;
  readonly restX: number;
  readonly restY: number;
  /** seconds from the line to the mesh */
  readonly hitSec: number;
  t: number;
}

export interface PitchSimState {
  rngState: number;
  simTime: number;
  matchMinuteFloat: number;
  startMinute: number;
  endMinute: number;
  half: 1 | 2;
  completed: boolean;
  homeTeamId: string;
  awayTeamId: string;
  targetHomePossession: number;
  homeShotsTarget: number;
  awayShotsTarget: number;
  homeShotsOnTargetTarget: number;
  awayShotsOnTargetTarget: number;
  homeXgTarget: number;
  awayXgTarget: number;
  homeGoalsLive: number;
  awayGoalsLive: number;
  isBigMatch: boolean;
  isKnockoutDecider: boolean;
  aggHomeBeforeMatch: number;
  aggAwayBeforeMatch: number;
  baseHomeDoctrine: TeamTacticalDoctrine;
  baseAwayDoctrine: TeamTacticalDoctrine;
  homeDoctrine: TeamTacticalDoctrine;
  awayDoctrine: TeamTacticalDoctrine;
  homeAgents: PlayerAgentState[];
  awayAgents: PlayerAgentState[];
  ball: BallState;
  possessionIsHome: boolean;
  carrierHoldTimer: number;
  carrierDecisionDelay: number;
  recycleCount: number;
  /** Consecutive passes without meaningful forward / xT threat progression */
  stallPassCount: number;
  /** Elapsed simulation seconds in current possession without meaningful xT progression */
  possessionStallTime: number;
  /** Active pressing trigger window (seconds) fired by opponent back-passes, touchline traps, or stalls */
  pressTriggerTimer: number;
  /** Elapsed seconds where ball/carrier remained nearly stationary inside penalty/6-yard box */
  boxStallTimer: number;
  /** Elapsed seconds where an unowned loose ball remained stationary anywhere on pitch */
  looseBallStallTimer: number;
  /** Real-time on-pitch possession accumulation ticks for 2D-aligned possession display */
  homePossTicks: number;
  awayPossTicks: number;
  /** Real-time 2D-synchronized match metrics (shots, SOT, saves, xG, possession) */
  liveMetrics: PitchSimLiveMetrics;
  transitionTimer: number;
  transitionTeamIsHome: boolean | null;
  /**
   * v12.39 set-piece follow-up: for this long after a corner / free-kick delivery reaches an attacker in
   * the box or on the arc, that side plays it forward first time (shot / header / cutback), no back pass.
   */
  setPieceFollowUpTimer: number;
  setPieceFollowUpTeamIsHome: boolean | null;
  tacticalLabel: TacticalPhaseLabel;
  tacticalLabelTeamIsHome: boolean;
  thirdMan: ThirdManRunState | null;
  director: DirectorCueState | null;
  scheduledEvents: { key: string; event: MatchEvent }[];
  /** v12.55 live-resolved match (see PitchSimInitConfig.liveResolve). */
  liveResolve: boolean;
  /** v12.55 what happened on the pitch in a live-resolved match: goals, saves, chances (in order). */
  liveEvents: { key: string; event: MatchEvent }[];
  /** v12.85 the man on the ball out wide is holding it for this wide back's overlap (until simTime). */
  overlapCall?: { isHome: boolean; backIdx: number; until: number } | null;
  /** v12.55 the last touches of the ball (newest last, at most PITCH_LIVE_TOUCH_HISTORY). */
  liveTouches: PitchLiveTouch[];
  /** v12.55 the slow-motion highlight in progress (render reads it; the sim never slows for it). */
  liveMoment: PitchLiveMoment | null;
  /** v12.55 sim time the last live highlight ended (a short gap before the next). */
  liveMomentEndedAt: number;
  /** v12.55 ball.touchSeq last read into liveTouches. */
  liveTouchSeqSeen: number;
  /** v12.55 live attacks started this half (each side) and the chance volume each side plays for (xG / half). */
  liveAttacksHome: number;
  /** v12.55 live chance flow: seconds of open play so far this half, and of each side on the ball where an attack can start */
  liveFlowSec: number;
  liveEligibleSecHome: number;
  liveEligibleSecAway: number;
  liveAttacksAway: number;
  liveXgPaceHome: number;
  liveXgPaceAway: number;
  /** v12.79 how each side's chances convert against the keeper it faces (its live chance volume is the
   * plan's over this; refreshed once a match minute) */
  liveConvHome?: number;
  liveConvAway?: number;
  /** v12.62 each side's xG on the board when the half started (its planned volume is the plan's xG beyond it). */
  liveXgBaseHome?: number;
  liveXgBaseAway?: number;
  handledEventKeys: Set<string>;
  /** v12.48 times each highlight cue was handed back for a real restart */
  directorCueReleases?: Record<string, number>;
  revealedEventKeys: Set<string>;
  passArc: PassArcVisual | null;
  /** v12.33 increments on every struck shot (renderer spawns the impact burst once per strike). */
  shotStrikeSeq: number;
  /** v12.59 counts pass launches (the renderer's cue for a first-time pass's touch spark). */
  passLaunchSeq?: number;
  /** v12.59 telemetry: the flight of the last pass / cross played (a goal from a cross is counted). */
  lastPassFlight?: BallFlightType;
  lastShotAirborne: boolean;
  runIndicators: RunIndicatorVisual[];
  /** impactY: normalized pitch Y where the ball struck the net (spring ripple centre) */
  goalRipple: { side: 'left' | 'right'; intensity: number; impactY?: number; impactZ?: number; power?: number } | null;
  /** v13.0 a goal's ball on its way into the net: it hits the mesh, drops and comes to rest (dead ball). */
  netBall?: PitchNetBallState | null;
  impactRing: { x: number; y: number; alpha: number; color: string } | null;
  pitchFlashAlpha: number;
  /** Subtle slowdown during decisive shot flight (still scaled by 1x/2x/4x accumulator) */
  localPaceMult: number;
  lastStaminaSyncMinute: number;
  /** v12.79 the half's kick-off morale per side (by player id) and the side's encouragements in force */
  homeMoraleBaseline?: Readonly<Record<string, number>>;
  awayMoraleBaseline?: Readonly<Record<string, number>>;
  homeEncouragements?: readonly import('../types/league').LiveEncouragementRecord[];
  awayEncouragements?: readonly import('../types/league').LiveEncouragementRecord[];
  /**
   * v12.60.0 the style / live-focus stamina multiplier integrated minute by minute inside this sim
   * (`sum` of the multipliers over `minutes` match minutes since `startMinute`; `startMult` stands in
   * for the minutes before this sim). Lets a live order cost legs from the minute it is given on.
   */
  homeStyleLeg?: { sum: number; minutes: number; startMult: number };
  awayStyleLeg?: { sum: number; minutes: number; startMult: number };
  /** Tracks immediate previous passer in open play for realistic A -> B -> A return-pass tempo */
  lastPasserIsHome: boolean | null;
  lastPasserIdx: number | null;
  /** Cached base formation coordinates rebuilt only when formationId changes */
  homeFormationCache: { formationId: FormationId; coords: SimVec2[] };
  awayFormationCache: { formationId: FormationId; coords: SimVec2[] };
  /** Active 1v1 skill move interpolation & animation lock */
  activeSkillMove: ActiveSkillMoveState | null;
  /** Active contested 1v1 physical shoulder duel */
  activeDuel: ActivePhysicalDuelState | null;
  /** Active 2-on-1 wall-pass (one_two_wall) coordination state */
  oneTwoWall: OneTwoWallState;
  /** Per-team skill move cooldowns preventing arcade spam (seconds) */
  homeSkillTeamCooldown: number;
  awaySkillTeamCooldown: number;
  /** 3-second high-press window triggered immediately upon losing possession */
  homeGegenpressTimer: number;
  awayGegenpressTimer: number;
  /** True while an elite playmaker holds the ball for a timed la_pausa beat */
  laPausaActive: boolean;
  /** Active transient callout banner metadata for Phase B/C renderer */
  activeCallout: ActivePitchCallout | null;
  /** v12.32 open-play restart (throw-in / goal kick / corner) outside the Director */
  restart: PitchRestartState | null;
  /**
   * v12.39: the restart released on this tick (its taker / offers / wall were already steered by the
   * restart routine this tick, so the team update must not step them a second time).
   */
  restartReleasedAt?: { restart: PitchRestartState; simTime: number } | null;
  /** v12.39: simTime of the tick a skill move last moved the ball (the owned-ball step skips it). */
  skillBallSteppedAt?: number | null;
  /** Seconds until another showcased throw-in (callout + staged offers) may run */
  throwInCooldown: number;
  /** Seconds until another showcased open-play corner may run */
  cornerCooldown: number;
  /** v12.33 open-play free kick (foul whistle) at most once per this many sim seconds */
  freeKickCooldown: number;
  /** v12.35 broadcast ribbon for restarts / fouls / cards / goals (renderer draws it, engine times it) */
  broadcastBanner: PitchBroadcastBanner | null;
  /** v12.35 card raised over a booked player's head */
  cardFlash: PitchCardFlash | null;
  /** v12.47 foul spot / fouled / fouler rings held for a breath after the whistle */
  foulSpotHighlight?: PitchFoulSpotHighlight | null;
  /** v12.50 the referee figure (absent in old saved states / bare test states). */
  referee?: PitchRefereeState;
  /** v12.47 a set-piece flick-on in flight: the near-post man glances it on to the far-post runner */
  setPieceFlick?: PitchSetPieceFlick | null;
  /** v12.47 the keeper's distribution with the ball in his hands (hold -> throw / volley / punt / drop) */
  keeperDistribution?: PitchKeeperDistribution | null;
  /** v12.35 whistle beat: live play is frozen for this many seconds (foul / card / PK / corner / FK) */
  whistlePauseTimer: number;
  /** v12.35 an open-play shot in flight whose result (save / block / woodwork / wide) is still open */
  openPlayShot: {
    isHome: boolean;
    onTargetAim: boolean;
    resolved: boolean;
    /** v12.37 the result was counted (save / block / wide / woodwork) */
    counted?: boolean;
    /** v12.37 an outfield body touched the shot on its way */
    deflected?: boolean;
    /** v15.5 the keeper was already beaten when it was struck (taken round): only his body can stop it */
    keeperBeaten?: boolean;
    /** v12.55 the shooter's slot and the strike's xG (live-resolved match) */
    shooterIdx?: number;
    xg?: number;
    /** v12.59 a curler's swerve the keeper reads late (s, live-resolved match only) */
    curlReadDelaySec?: number;
  } | null;
  /** v12.37 kick-off staging in progress (null = live play) */
  kickoffPending: PitchKickoffPending | null;
  /** v12.48 seconds after the kick-off pass in which no highlight cue may take the ball over */
  kickoffCalmTimer?: number;
  /** v12.48 broadcast cut after a goal (fade out, players back in their halves, fade in) */
  sceneCut?: { timer: number; duration: number; kickoffIsHome: boolean; staged: boolean } | null;
  /** v12.37 long goal kick in flight / header duel under it */
  longKickDuel: PitchLongKickDuel | null;
  /** v12.54 the shot was faked: the cut-back to this team-mate is played on the carrier's next decision. */
  fakedShotCut?: { isHome: boolean; carrierIdx: number; mateIdx: number; at: number } | null;
  /** v12.54 the keeper's composure on the ball at his feet: the sole bait / the fake-and-cut in play */
  gkFootComposure?: { isHome: boolean; kind: 'sole_bait' | 'fake_cut'; until: number; pressIdx: number } | null;
  /** v12.37 seconds the whistle beat has frozen play without a live tick in between */
  whistlePauseStreak: number;
  /** v12.37 anti-stall watchdogs: loose ball standing still / all 22 standing still (live play only) */
  liveLooseStallTimer: number;
  globalStallTimer: number;
  antiStallWake: PitchAntiStallWake | null;
  /** v12.37 last open-play shot result (render callout + telemetry) */
  lastOpenPlayShotResult: PitchOpenPlayShotResult | null;
  /** v12.48 the player a due booking belongs to: he is the eager presser until the foul happens */
  cardFoulHunter?: { isHome: boolean; idx: number } | null;
  /**
   * v12.58 a live foul the defender has committed to but whose contact has not happened yet: he lunges
   * in, and the whistle goes on real contact only (never on a man a few metres away). Missed: no foul.
   */
  pendingLiveFoul?: PitchPendingLiveFoul | null;
  /** v12.58 the ball touch (touchSeq) whose run toward a line was last looked at for a keep-in slide */
  keepInTriedSeq?: number;
  /** v12.85 the ball touch (touchSeq) the carrier's line guard last read (one look per touch) */
  lineGuardSeq?: number;
  /** v12.85 the last ball touch the motion dressing looked at (render-only). */
  motionDressSeenSeq?: number;
  /** v12.85+ the small gestures' watcher: what it has seen and who may gesture next (render-only). */
  motionEmote?: PitchMotionEmoteState;
  /** v13.0 what the second motion library's watcher saw a tick ago (render-only). */
  motionV2?: import('./pitchMotionDressV2').MotionV2Memory;
  /** v12.58 a keep-in slide on its way to a ball running out (the slide reaches it, or it is too late). */
  pendingKeepIn?: { isHome: boolean; idx: number; timer: number } | null;
  /** v12.35 a card foul cut in progress (fouler closes in on the carrier, then the whistle) */
  cardFoul: {
    key: string;
    isHome: boolean;
    idx: number;
    color: 'yellow' | 'red';
    timer: number;
    duration: number;
    whistled: boolean;
    /** The referee has shown the card (icon over the player + ribbon). */
    carded: boolean;
    /** Opponent slot that was fouled (free kick taker side), -1 before the foul. */
    fouledIdx: number;
    /** Booked player's record name for the ribbon. */
    playerName: string;
    /** v12.48 the opponent he goes in on (the man on the ball when the cut started) */
    victimIdx?: number;
  } | null;
  /** v12.56 the match's discipline on the pitch (fouls by man, bookings on the record). */
  discipline?: PitchDisciplineState;
  /** v12.56 cards waiting for the ball to be dead (shown one at a time, never while play runs). */
  pendingBookings?: PitchPendingBooking[];
  /** v12.56 the take-on run in progress (null when nobody is on one). */
  dribbleChain?: PitchDribbleChain | null;
  /** v12.57 the pass in flight the ledger is waiting on (render / stats only). */
  passLedgerPending?: PassLedgerPending | null;
  /** v12.56 the last take-on's outcome, consumed by the engine on the same tick. */
  takeOnResult?: PitchTakeOnResult | null;
  /** v15.5 a man through on goal right now (live-resolved matches only). */
  oneOnOne?: PitchOneOnOneState | null;
  lastLiveFinish?: PitchLiveFinish | null;
  /** v15.5 the passes strung together since the ball was last lost (read by the record and the render). */
  move?: PitchMoveState | null;
  /** v15.7 where the spell on the ball going on now began (live-decided halves only), the restart last read into it, and whether it has been counted */
  ballWon?: PitchBallWon | null;
  ballWonRestartSeen?: NonNullable<PitchSimState['restartReleasedAt']> | null;
  ballWonCounted?: boolean;
  /** v15.7 the side has been behind at some point of the match: its next lead is a turnaround */
  homeTrailed?: boolean;
  awayTrailed?: boolean;
  /**
   * v12.58 the moment a take-on beats its man (he bites on the fake, still on him): the only moment the
   * beaten man can drag the dribbler down. Consumed by the engine on the same tick.
   */
  takeOnBeatMoment?: { isHome: boolean; actorIdx: number; defenderIdx: number } | null;
  /** v12.56 added time of the half (announced, played, the wait for the final whistle). */
  addedTime?: PitchAddedTimeState;
  /** v12.42 offside picture of the last pass in play (cleared on the next touch / dead ball). */
  passOffsideSnapshot?: PitchOffsideSnapshot | null;
  /** v12.42 the last two open-play passes between team-mates (anti A->B->A->B ping-pong). */
  recentPassPairs?: { isHome: boolean; from: number; to: number; simTime: number }[];
  /** v12.42 VAR offside review in progress (open play holds play; the Director only draws it). */
  varReview?: PitchVarReviewState | null;
  /** v12.42 seconds until another open-play VAR review may run (close calls only). */
  varReviewCooldown?: number;
  /** Last shared non-gk defensive line X for offside_trap_step synchronization */
  lastTeamBacklineXHome: number;
  lastTeamBacklineXAway: number;
  /** v12.40 relational plan per side (refreshed about every 0.2s) */
  relationalPlanHome?: TeamRelationalPlanCache | null;
  relationalPlanAway?: TeamRelationalPlanCache | null;
  /** v12.44 shared tactical grammar per side (balanced gear, flank rotation, vacancy cache) */
  grammarHome?: TeamGrammarState;
  grammarAway?: TeamGrammarState;
  /** v12.44 first-time team play (receiver pre-scan plan, one-touch chain, Director signature) */
  teamplay?: TeamplayState;
  /** v12.46 build-up intelligence (+1 unit, press bait, short-to-long) per side */
  buildupHome?: BuildupSideState;
  buildupAway?: BuildupSideState;
  /** v12.46 press-escape reading (opponent shape memory, six principles, pending escape) per side */
  pressEscapeHome?: PressEscapeSideState;
  pressEscapeAway?: PressEscapeSideState;
  /** v12.46 pressing system (man-to-man / zonal block) per side */
  pressingHome?: PressingSideState;
  pressingAway?: PressingSideState;
  /** Telemetry counters for verification & testing */
  stats: {
    passesAttempted: number;
    passesCompleted: number;
    recycles: number;
    switches: number;
    thirdManRuns: number;
    interceptions: number;
    dribbles: number;
    longRangeBackpassesBlocked: number;
    lateUrgentForwardPasses: number;
    maxConsecutiveStallPasses: number;
    pressingTriggersFired: number;
    positiveXtPasses: number;
    boxFreezeGuardsFired: number;
    openPlayBoxShots: number;
    secondChanceScrambles: number;
    returnPasses: number;
    returnPassesHome: number;
    returnPassesAway: number;
    /** v12.50 home return passes by the slot the ball came back to (the A of A -> B -> A). */
    returnPassesToSlotHome: number[];
    crossesAttempted: number;
    touchesBySlotHome: number[];
    touchesBySlotAway: number[];
    passesBySlotHome: number[];
    passesBySlotAway: number[];
    switchesBySlotHome: number[];
    switchesBySlotAway: number[];
    crossesBySlotHome: number[];
    crossesBySlotAway: number[];
    holdTimeSumBySlotHome: number[];
    holdTimeCountBySlotHome: number[];
    skillMoveAttemptsById: Record<PitchSkillMoveId, number>;
    skillMoveSuccessById: Record<PitchSkillMoveId, number>;
    shotStyleCountsById: Record<PitchShotStyleId, number>;
    passPatternCountsById: Record<PitchPassPatternId, number>;
    offBallIntentTicksById: Record<OffBallIntentId, number>;
    /** v12.40: ticks each relational role was applied */
    relationalRoleTicksById: Record<RelationalRoleId, number>;
    rondoPassIntervals: number[];
    laPausaDurations: number[];
    oneTwoWallCompleted: number;
    offsideTrapSteps: number;
    /** v12.84.0 regains per slot, line steps and breakwater step-ins of each side (`pitchCoreAxis.ts`). */
    coreAxis?: CoreAxisLedger;
    maxDirectorShotArrivalError: number;
    physicalDuels: number;
    physicalDuelAtkWins: number;
    physicalDuelDefWins: number;
    /** v12.32 realism telemetry */
    ghostKicks: number;
    contactInterceptions: number;
    contestedReceptions: number;
    looseFromCarry: number;
    /** v12.39: first touches that got away (fast ball + pressure + poor touch / tired legs). */
    heavyFirstTouches: number;
    /** v12.39: clean traps (ball absorbed and set in front of the receiver). */
    cleanTraps: number;
    throwIns: number;
    goalKicks: number;
    openPlayCorners: number;
    shotBlocksOnContact: number;
    gkContactSaves: number;
    earnedSetPieces: number;
    /** v12.55 corners whistled with the ball still in play or last off an attacker (should be 0). */
    phantomCornerWhistles?: number;
    directorRecoverTackles: number;
    /** Ticks a defender spent stepping into an opponent pass lane */
    passLaneStepIns: number;
    /** Ticks an outfielder was moved out of an over-full 6-yard box */
    sixYardSpreads: number;
    /** Largest keeper / blocker distance from the ball at a Director save / block contact */
    maxDirectorContactGap: number;
    /** v12.33 telemetry: 50:50 contested balls, spark ticks, open-play free kicks, in-flight line exits */
    contestedBallDuels: number;
    contestedDuelReceiverWins: number;
    duelSparkTicks: number;
    openPlayFreeKicks: number;
    /** v12.47 telemetry: foul motions, keeper catches / distribution modes, set-piece routines */
    foulMotions?: number;
    gkOpenPlayCatches?: number;
    gkDirectorCatches?: number;
    gkDistFastCounter?: number;
    gkDistCalmBuildup?: number;
    gkDistSlowPunt?: number;
    goalKicksClip?: number;
    goalKickLaneSwaps?: number;
    restartLaneSwaps?: number;
    restartCheckInWaits?: number;
    /** v12.56 ticks a short goal kick waited for its centre-backs to get into the box */
    goalKickCbWaits?: number;
    cornerFlickOns?: number;
    longThrowFlickOns?: number;
    fkScreens?: number;
    longThrowIns?: number;
    cornerRoutines?: Record<string, number>;
    cornerDefShapes?: Record<string, number>;
    fkRoutines?: Record<string, number>;
    /** v12.39 corners whipped into the box / played short, direct free kicks struck at goal */
    cornerCrosses: number;
    cornerShorts: number;
    directFreeKickShots: number;
    inFlightLineExits: number;
    /** v12.33 physical + 50:50 duels won, per side (attributes decide who wins) */
    duelWinsHome: number;
    duelWinsAway: number;
    /** v12.35 telemetry */
    woodworkRebounds: number;
    progressiveCarries: number;
    progressiveCarriesBySlotHome: number[];
    progressiveCarriesBySlotAway: number[];
    takeOnsBySlotHome: number[];
    takeOnsBySlotAway: number[];
    openPlayShotsBySlotHome: number[];
    openPlayShotsBySlotAway: number[];
    throughBallsToLiveRuns: number;
    throughBallsAttempted: number;
    broadcastBanners: number;
    cardCuts: number;
    whistleBeats: number;
    /** v12.37 telemetry */
    kickoffsStaged: number;
    kickoffFirstPasses: number;
    goalKicksShort: number;
    goalKicksLong: number;
    longKickAerialDuels: number;
    longKickSecondBalls: number;
    openPlayShotSaves: number;
    openPlayShotBlocks: number;
    openPlayShotWides: number;
    openPlayShotWoodwork: number;
    antiStallWakes: number;
    directorFailsafes: number;
    /** v12.48 highlights handed back for a real restart (ball dead beyond a line / cue overran) */
    directorDeadBallReleases?: number;
    /** v12.48 bookings reported by the ribbon alone (no man on the ball came near the booked player) */
    cardRibbonOnly?: number;
    /** v12.55 live-resolved match telemetry */
    liveGoals?: number;
    liveOwnGoals?: number;
    /** v12.59 live goals by the shot style that went in (and the scissors / bicycle kicks), from crosses */
    liveGoalsByStyle?: Record<string, number>;
    liveCrossGoals?: number;
    /** v12.59 box runs on a wide ball: the check-and-go (double movement) and the dart to the blind side */
    doubleMovements?: number;
    /** v12.85 the man on the ball out wide held it for his full-back's overlap to arrive */
    overlapWaits?: number;
    liveDeflectedGoals?: number;
    liveMoments?: number;
    livePenalties?: number;
    liveShotXgTotal?: number;
    liveAttacks?: number;
    liveFinalBalls?: number;
    /** v15.5 one-touch balls played by live attacks before the final one */
    liveComboPasses?: number;
    /** v15.7 what each side did of the things the tactics are about */
    sideMarks?: { home: PitchSideMarks; away: PitchSideMarks };
    /** v15.5 receivers of a final ball who went at the man in front of them */
    receiverTakeOns?: number;
    /** v12.55 reactive slides / stretched legs at a pass running past. */
    reactSlides?: number;
    reactStretches?: number;
    /** v12.55 how the live attacks ended (shot / turnover / out / timeout / goal / handoff). */
    liveAttackEnds?: Record<string, number>;
    /** v12.48 booking cuts called off because the challenge never reached the man (no whistle) */
    cardCutsCalledOff?: number;
    /** v12.56 discipline: cards the pitch decided (live), cards shown at a stoppage (record), the word
     * a booked man got instead of a second yellow, tactical fouls on a break, fouls after a take-on */
    liveYellows?: number;
    liveReds?: number;
    liveBookingReasons?: Record<string, number>;
    stoppageBookings?: number;
    bookingWarnings?: number;
    tacticalFouls?: number;
    /** v12.58 live fouls whistled on contact / lunges started / lunges that never reached him (no foul) */
    liveFoulContactWhistles?: number;
    liveFoulLunges?: number;
    liveFoulLungesMissed?: number;
    /** v12.58 duel fouls not whistled because the bodies were not touching at the decision */
    duelFoulsNoContact?: number;
    takeOnFouls?: number;
    /** v12.56 take-on runs: runs of 2+, beats inside them, the longest, live take-ons won / lost */
    dribbleChains?: number;
    dribbleChainBeats?: number;
    dribbleChainMax?: number;
    liveTakeOnsWon?: number;
    liveTakeOnsLost?: number;
    /** v15.5 men through on goal, by the finish they picked / keepers taken round and not */
    oneOnOnes?: number;
    oneOnOneChips?: number;
    keeperRoundsWon?: number;
    keeperRoundsLost?: number;
    /** v12.56 team-mates who went to the fouled man while he was down */
    foulHelpers?: number;
    /** v12.56 quick sideways reads of a ball rolling past (hops / stretches) and balls reached that way */
    lateralReacts?: number;
    lateralReaches?: number;
    /** v12.56 open chances struck at once (clear sight in the box / at the D) */
    decisiveStrikes?: number;
    /** v12.57 every pass really played, by kind and side, and how it ended (`pitchPassLedger.ts`). */
    passLedger?: PassLedger;
    /** v12.57 live finishes laid off to a better-placed free team-mate instead of struck. */
    liveFinishLayoffs?: number;
    /** v12.57 runs where the dribbler weighed the next man and did not go at him. */
    dribbleChainDeclines?: number;
    /** v12.56 added time: minutes announced, seconds of play past it before the whistle */
    addedMinutesAnnounced?: number;
    addedTimeWaitSec?: number;
    restartFailsafes: number;
    clearDangerClearances: number;
    zeroAngleShotVetoes: number;
    /** v12.37 per side [home, away]: carrier decisions, pass decisions and what they were */
    carrierDecisionsBySide: number[];
    passDecisionsBySide: number[];
    midRangeShotsBySide: number[];
    throughBallsBySide: number[];
    earlyCrossesBySide: number[];
    safeBackPassesBySide: number[];
    maxWhistlePauseSec: number;
    maxGlobalStallSec: number;
    /** v12.42 offside telemetry */
    offsideCalls?: number;
    /** v12.42.1 offside calls against [home, away] */
    offsideCallsBySide?: number[];
    offsideVarReviews?: number;
    offsideSnapshots?: number;
    /** v12.42.1 timed runs off the line (a runner going a beat before the release he reads) */
    timedRuns?: number;
    /** v12.42.1 offside calls for challenging the defender who reached the ball first. */
    offsideChallengeCalls?: number;
    /** v12.58 Law 11.2 pictures frozen at a shot (a rebound to a man offside when it was struck). */
    offsideShotSnapshots?: number;
    /** v12.58 Law 11.2 deflections / saves off an opponent that kept the picture standing. */
    offsideDeflectionKeeps?: number;
    /** v12.58 offside calls that stopped a live attack. */
    offsideLiveCalls?: number;
    /** v12.58 set-piece formation gate: gates passed, the share set when passed (sum), waits, wait s, timeouts */
    setPieceFormationGates?: number;
    setPieceFormationShareSum?: number;
    setPieceFormationWaits?: number;
    setPieceFormationWaitSec?: number;
    setPieceFormationTimeouts?: number;
    /** v12.58 goal kicks struck off a real run-up (the strip's strike frame on the contact). */
    goalKickRunUps?: number;
    /** v12.58 how the keeper got the ball out of his hands: overarm / side_volley / roll / drop_pass / punt. */
    gkDistStyles?: Record<string, number>;
    /** v12.58 scans (re-reads of the release) while he held it. */
    gkHoldScans?: number;
    /** v12.42 Director assists: scorer onside / offside (var_offside) when the pass was struck */
    directorAssistOnside?: number;
    directorAssistOffside?: number;
    /** v12.42 worst scorer excess beyond the line at a Director assist that had to be onside */
    maxDirectorOnsideExcess?: number;
    /** v12.42 ball handling: cuts, sole-roll turns, chest traps, keeper sweeps / claims / 1v1 rushes */
    dribbleCuts?: number;
    soleRollTurns?: number;
    chestTraps?: number;
    /** v12.59 always-on ball mastery: the everyday mastery touches by style, escape turns, hurdles */
    ballMasteryTouches?: number;
    ballMasteryByStyle?: Record<string, number>;
    pressEscapeTurns?: number;
    pressEscapeByTurn?: Record<string, number>;
    tackleHurdles?: number;
    /** v12.45 loose balls that bounced off a leg (passive body collision) */
    bodyDeflections?: number;
    /** v12.45 first touches that turned the receiver toward the attack. */
    firstTouchTurns?: number;
    /** v12.46 receptions with a man on the back: turned away from him / killed and played back. */
    receiveBehindTurns?: number;
    receiveBehindKills?: number;
    /** v12.46 elite 1v1: the stalking beat before the take-on (slow approach, then the burst / trick). */
    stalk1v1Beats?: number;
    /** v12.45 keeper: loose balls taken in hand at his feet, punches, 1v1 spreads. */
    gkLooseClaims?: number;
    gkPunches?: number;
    /** v12.54 penalty builds that had to wait for the actor to get into the box (no foul outside it) */
    pkEarnBoxWaits?: number;
    /** v12.54 penalty builds whose actor never reached the box: whistled without a foul on the pitch */
    pkEarnNoBoxFallbacks?: number;
    /** v12.54 shoulder duels entered at a run (played as a side-by-side jostle sprint). */
    jostleDuels?: number;
    /** v12.76 ticks a defending side spent in the last-ditch chase of a break. */
    breakChaseTicks?: number;
    /** v12.76 shoulder-to-shoulder bumps in a race (no ball won: pace and timing knocked). */
    shoulderBumps?: number;
    /** v12.76 wrong-footed defenders who stumbled (skid) and who went down (slip / sprawl). */
    defenderStumbles?: number;
    defenderFalls?: number;
    /** v12.76 press escapes played by the reading of the moment (feint, shield, reverse touch, hop trap, chip, pass fake). */
    pressEscapeReads?: number;
    pressEscapeReadsById?: Partial<Record<string, number>>;
    /** v12.76 first-time combinations started from the build-up (own half / middle third). */
    buildupCombos?: number;
    /** v12.54 ground passes / through balls struck with an elite passer's zip (PAS 85+). */
    zipPasses?: number;
    /** v12.59 kill passes (through balls / line-breakers) and first-time passes played */
    killPasses?: number;
    oneTouchPasses?: number;
    gkSpreads?: number;
    /** v12.54 keeper composure: the split step before the shot, holding his ground in the 1v1, the sole
     * bait and the fake-and-cut on the ball at his feet, the tip over the bar, the wave up, the bounce,
     * getting up with it after a ground catch */
    gkSplitSteps?: number;
    gkHoldGrounds?: number;
    gkSoleBaits?: number;
    gkCalmFakeCuts?: number;
    gkTipOvers?: number;
    gkWavePushUps?: number;
    gkHoldBounces?: number;
    gkGetups?: number;
    /** v12.45 balls kept in at the line with a sliding stretch. */
    slidingSaves?: number;
    /** v12.58 balls running out chased down and slid back in from beyond a normal touch / tried */
    keepInSlides?: number;
  /** v12.58 keep-in slides launched (hooked back in or not) and the ones that got there too late. */
  keepInSlideAttempts?: number;
  /** v12.85 carrier touches kept inside the lines (the outward part taken off), and the byline cut-insides. */
  lineGuardTouches?: number;
  lineGuardBylineFolds?: number;
  /** v12.85 carrier decisions brought forward because his run was about to reach a line. */
  lineDecisionsEarly?: number;
  /** v12.85 motion-library bodies dressed over the engine's own pose, by body (render-only, read by the reports never). */
  motionDressCounts?: Record<string, number>;
  /** v12.85+ the small gestures played, by body (render-only). */
  motionEmoteCounts?: Record<string, number>;
  keepInSlideMisses?: number;
  /** v12.58 ticks a man out of possession ran back harder than his shape pace (the recovery run). */
  recoveryRunTicks?: number;
  /** v12.58 open-play crosses aimed mostly (pull >= 0.5) at the far post on the blind side. */
  farPostCrosses?: number;
    keepInSlidesDeclined?: number;
    /** v12.58 shots caught at full stretch in a dive */
    gkDiveCatches?: number;
    /** v12.45 ticks of the loose-ball race and of Director-time goal-side containment. */
    looseChaseTicks?: number;
    /** v12.53 ticks a defender in a highlight spent closing down a loose ball their man would have first. */
    looseCloseDownTicks?: number;
    directorContainTicks?: number;
    /** v12.49 Director route passes held back / moved / still contested, rebounds re-aimed, keeper spills, defender miscues. */
    directorDeliveryHoldTicks?: number;
    directorDeliveryShifts?: number;
    directorDeliveryContested?: number;
    directorReboundShifts?: number;
    directorKeeperSpills?: number;
    directorDefenderMiscues?: number;
    directorNearMisses?: number;
    /** v12.49 forwards caught beyond the line who came back onside at a jog. */
    offsideJogBacks?: number;
    /** v12.49 ticks the man on the ball shielded it, waiting for the passer to come up for the lay-off. */
    directorFeedHoldTicks?: number;
    /** v12.50 approach feeds that ran past their man and were chased down by the nearest attacker. */
    directorMissedFeedRecovers?: number;
    /** v12.49 times the scorer was set back onside at a line-gate timeout, and the largest correction (pitch units). */
    directorScorerSnaps?: number;
    maxDirectorScorerSnap?: number;
    /** v12.49 return passes / third-man moves that did not fire because a better pass was on (EPV). */
    patternEpvVetoes?: number;
    gkSweeps?: number;
    gkClaims?: number;
    gkRushes?: number;
    gkFirstTimeClears?: number;
    /** v12.42 off-ball targets moved out of the ball zone (anti-swarm spacing) */
    ballZoneSpacings?: number;
    /** v12.42 pass options marked down as a third ball back to the same partner (A->B->A->B) */
    pingPongPenalties?: number;
    /** v12.42: third-man balls over the top dropped because the onside runner could not win the race. */
    overTopReleasesDropped?: number;
    /** v12.44 tactical grammar: balanced gear ticks / shifts, flank rotations, five-lane / inverted ticks */
    balancedGearTicks?: Record<BalancedGear, number>;
    balancedGearShifts?: number;
    flankRotations?: number;
    flankRotationReleases?: number;
    fiveLaneTicks?: number;
    invertedFbTicks?: number;
    counterFrontWaiterTicks?: number;
    grammarRestDefenceHolds?: number;
    grammarIsolations?: number;
    grammarOverloads?: number;
    grammarVacancyFills?: number;
    grammarStaggerAdjusts?: number;
    /** v12.44 first-time team play per side */
    teamplayHome?: TeamplayStats;
    teamplayAway?: TeamplayStats;
    /** v12.46 build-up / press-escape / pressing-system telemetry per side */
    buildupHome?: BuildupIntelStats;
    buildupAway?: BuildupIntelStats;
    /** v12.54 relays played because the passer's read won the tie (within ESCAPE_PICK_SLACK). */
    pressEscapeReadPicks?: number;
    /** v12.54 shots given up for a free team-mate in a better spot / of them, played off a faked shot. */
    extraPasses?: number;
    fakedShotCutbacks?: number;
    /** v12.54 passers who spun off their marker for the return (give-and-go). */
    giveAndGoSpins?: number;
    pressEscapeHome?: PressEscapeStats;
    pressEscapeAway?: PressEscapeStats;
    pressingHome?: PressingSystemStats;
    pressingAway?: PressingSystemStats;
  };
}
