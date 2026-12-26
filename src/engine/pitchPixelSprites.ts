import { guardClubKitContrast } from '../components/common/PixelManagerAvatar';
import { makePlayerAppearance } from '../types/appearance';
import type { PlayerAppearance, PlayerHairColorId, PlayerHeightTier, PlayerSkinTone } from '../types/appearance';
import type { AttackRouteId, HighlightOutcomeType, HighlightPatternId } from '../types/league';
import type { PlayerRoleId } from '../types/tactics';
import { PixelGrid } from './pixelGrid';
import { isMotionDressShown, MOTION_DRESS_TIMER_RATE } from './pitchMotionDress';
import { isV1285Emote, V1285_SCORER_CELEBRATIONS } from './pitchMotionLibrary';
import {
  isV13Gesture,
  V13_ACTION_TIMING,
  V13_CONTACT_FRAMES,
  V13_KEEPER_DIVE_ROLL_WEIGHTS,
  V13_KEYFRAME_FX,
  V13_SCREEN_LIFT,
} from './pitchMotionV2Timing';
import { V13_GAITS } from './pitchGaitStrips';
import { isGaitDressShown, isGaitSetShown } from './pitchGaitDress';
import { resolvePitchBallLiftPx } from './pitchCameraEngine';
import {
  drawClod,
  drawGroundRing,
  drawHitStar,
  drawPuff,
  drawSwingCrescent,
  drawTaperStreak,
  IMPACT_TONES,
  resolveImpactTone,
} from './pitchImpactArt';
import { hexToRgba, mixHex, shadeHex } from './clubhousePixelAtlas';
import {
  computePoseAnchors,
  renderSdCharacterFrame,
  SD_ACTION_POSES,
  SD_CLUBHOUSE_WALK_POSES,
  SD_KEY_INBETWEENS,
  SD_SPRITE_CELL,
  SD_SPRITE_CENTER_X,
  SD_SPRITE_FOOT_Y,
  SD_SPRITE_OUTLINE,
  SD_TIER_METRICS,
  resolveSdPoseLift,
  resolveSdGaitViewPose,
  sdKeyToFrame,
  type SdBeardStyle,
  type SdCharacterSpec,
  type SdClubhouseView,
  type SdFaceMood,
  type SdFrameRenderInfo,
  type SdFaceShape,
  type SdNumberGlyph,
  type SdPaintPalette,
  type SdPose,
  type SdRamp,
} from './pitchSdSpriteRig';
import { packHeroCell } from './pitchSpriteCellPack';
import { HERO_ART_SCALE, HERO_CELL, heroFrameGrid, renderHeroFrame } from './pitchHeroSpriteRig';
import type { HeroFrame } from './pitchHeroSpriteRig';
import { openPitchSpriteBakePort, warmPitchSpriteBakeWorkers } from './pitchSpriteBakePort';
import type { OpenPitchSpriteBakePort, PitchSpriteBakePort } from './pitchSpriteBakePort';
import type { PitchSpriteBakedCell, PitchSpriteBakeJob, PitchSpriteCellBox } from './pitchSpriteBakeJobs';
import {
  computeAgentAnimTimerRate,
  PITCH_STRIDE_MAX_CYCLES_PER_SEC,
  resolveLocomotionStrideLength,
  PITCH_STRIDE_LENGTHS,
  PITCH_FX_CUE_IDS,
  PITCH_SPRITE_ACTIONS,
  type ActiveSkillMoveState,
  type BallState,
  type PitchBroadcastBannerKind,
  type PitchFxCueId,
  type PitchShotStyleId,
  type PitchSpriteAction,
  type PlayerAgentState,
} from './pitchSimTypes';
import {
  getPlayerAppearanceVisualTokens,
  resolvePlayerAppearance,
  type AppearanceInputPlayer,
  type PlayerAppearanceVisualTokens,
} from './playerAppearanceEngine';

// ============================================================================
// 1. 64x64 Athletic SD Strip (v12.38 cell) — lazily baked per action (see SD_ACTION_POSES)
// ============================================================================

export const PITCH_SPRITE_CELL_W = SD_SPRITE_CELL; // 64
export const PITCH_SPRITE_CELL_H = SD_SPRITE_CELL; // 64
export const PITCH_SPRITE_CENTER_X = SD_SPRITE_CENTER_X; // 32
export const PITCH_SPRITE_FOOT_Y = SD_SPRITE_FOOT_Y; // 62 (v12.73)
export const PITCH_SPRITE_FRAME_COUNT = PITCH_SPRITE_ACTIONS.reduce(
  (sum, action) => sum + SD_ACTION_POSES[action].length,
  0,
);
/**
 * v15.0 the match figures are painted on 96 art pixels for the rig's 64 (`pitchHeroSpriteRig`). The rig, the
 * anchors and every size on the pitch stay in the 64 units above; only the strips and what is cut out of them
 * are measured in art pixels.
 */
export const PITCH_SPRITE_ART_SCALE = HERO_ART_SCALE; // 1.5
export const PITCH_SPRITE_ART_CELL = HERO_CELL; // 96
export const PITCH_SPRITE_STRIP_W = PITCH_SPRITE_ART_CELL * PITCH_SPRITE_FRAME_COUNT;
export const PITCH_SPRITE_STRIP_H = PITCH_SPRITE_ART_CELL * 2; // 192 (Row 0: right, Row 1: left)
export const PITCH_SPRITE_OUTLINE = SD_SPRITE_OUTLINE; // SD_ART_OUTLINE '#141016' (sdArtDna)
export const MAX_PITCH_FX_SLOTS = 128;
/** Sprite timer units advanced per second for non-locomotion actions (see computeAgentAnimTimerRate). */
const PITCH_DEFAULT_TIMER_RATE = 1.4;

/** 8-direction body view (yaw bins of 45 degrees; 0 = facing right, 90 = facing camera). */
export type PitchHeadView =
  | 'side'
  | 'front_34'
  | 'front'
  | 'front_34_left'
  | 'side_left'
  | 'back_34_left'
  | 'back'
  | 'back_34';

const HEAD_VIEW_BY_YAW_BIN: readonly PitchHeadView[] = [
  'side',
  'front_34',
  'front',
  'front_34_left',
  'side_left',
  'back_34_left',
  'back',
  'back_34',
];

export function resolveHeadViewFromYaw(yawDeg: number): PitchHeadView {
  const bin = ((Math.round(yawDeg / 45) % 8) + 8) % 8;
  return HEAD_VIEW_BY_YAW_BIN[bin];
}

export interface PitchHeadAnchor {
  readonly dx: number;
  readonly dy: number;
}

export interface PitchSpriteFrameSpec {
  readonly frameIndex: number;
  readonly action: PitchSpriteAction;
  readonly localFrame: number;
  readonly headAnchor: PitchHeadAnchor;
  readonly headView: PitchHeadView;
  readonly yaw: number;
  readonly airborne: boolean;
  /** v12.33 whole-pixel bob lift of a gait flight frame (0 on contact frames). */
  readonly bobLift: number;
}

export interface PitchSpriteActionSpec {
  readonly action: PitchSpriteAction;
  readonly startFrame: number;
  readonly frameCount: number;
  readonly loop: boolean;
  readonly baseHz: number;
  readonly durationSec: number;
  readonly frames: readonly PitchSpriteFrameSpec[];
}

const ACTION_TIMING: Readonly<
  Record<PitchSpriteAction, { readonly loop: boolean; readonly baseHz: number; readonly durationSec: number }>
> = {
  idle: { loop: true, baseHz: 4.8, durationSec: 1.25 },
  jog: { loop: true, baseHz: 11.6, durationSec: 0.69 },
  sprint: { loop: true, baseHz: 15.2, durationSec: 0.53 },
  dribble_run: { loop: true, baseHz: 13.6, durationSec: 0.59 },
  shield_scan: { loop: true, baseHz: 6.4, durationSec: 0.94 },
  jockey_defend: { loop: true, baseHz: 11.4, durationSec: 0.7 },
  call_for_ball: { loop: true, baseHz: 8.4, durationSec: 0.71 },
  pass_kick: { loop: false, baseHz: 16.6, durationSec: 0.36 },
  power_kick: { loop: false, baseHz: 17.8, durationSec: 0.45 },
  skill_spin: { loop: true, baseHz: 13.6, durationSec: 0.59 },
  skill_feint: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_stepover: { loop: true, baseHz: 14.4, durationSec: 0.56 },
  // v12.84 `12.6 → 9.4` Hz: the shoulder charge leans in with weight instead of buzzing
  duel_clash: { loop: true, baseHz: 9.4, durationSec: 0.48 },
  slide_tackle: { loop: false, baseHz: 15.4, durationSec: 0.52 },
  header_jump: { loop: false, baseHz: 15.4, durationSec: 0.52 },
  gk_ready: { loop: true, baseHz: 7.2, durationSec: 0.83 },
  gk_dive: { loop: false, baseHz: 13.8, durationSec: 0.58 },
  celebrate: { loop: true, baseHz: 8.0, durationSec: 1.0 },
  throw_in: { loop: false, baseHz: 10.7, durationSec: 0.56 },
  volley_kick: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  skill_elastico: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_croqueta: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_cruyff: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_nutmeg: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_sombrero: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  receive_trap: { loop: false, baseHz: 22.0, durationSec: 0.27 },
  // v12.42 ball handling: the cut and the sole roll are quick (0.28 / 0.30s), the chest trap gives
  // with the ball (0.34s), the keeper's sweep is a full clearing swing (0.40s)
  dribble_cut: { loop: false, baseHz: 21.4, durationSec: 0.28 },
  sole_roll_turn: { loop: false, baseHz: 20.0, durationSec: 0.3 },
  chest_trap: { loop: false, baseHz: 17.6, durationSec: 0.34 },
  gk_sweep_clear: { loop: false, baseHz: 15.0, durationSec: 0.4 },
  // v12.44 team play: one-touch lay-offs are quick (0.26..0.30s), the finishes a touch longer, the
  // dummy plays through the sell and the spin away (0.42s)
  backheel_pass: { loop: false, baseHz: 20.0, durationSec: 0.3 },
  first_time_flick: { loop: false, baseHz: 20.0, durationSec: 0.3 },
  dummy_leave: { loop: false, baseHz: 14.3, durationSec: 0.42 },
  chip_dink: { loop: false, baseHz: 16.6, durationSec: 0.36 },
  diving_tap_in: { loop: false, baseHz: 15.0, durationSec: 0.4 },
  knockdown_header: { loop: false, baseHz: 15.4, durationSec: 0.39 },
  // v12.44 high-speed gaits (distance-synced like sprint / dribble_run)
  knock_on_sprint: { loop: true, baseHz: 15.6, durationSec: 0.51 },
  dribble_sprint: { loop: true, baseHz: 14.8, durationSec: 0.54 },
  chase_sprint: { loop: true, baseHz: 15.4, durationSec: 0.52 },
  // v12.45 keeper: the shuffle is a loop, the catches quick, the saves / punch / punt full actions
  gk_sidestep_shuffle: { loop: true, baseHz: 10.0, durationSec: 0.8 },
  gk_low_scoop_collect: { loop: false, baseHz: 18.0, durationSec: 0.44 },
  gk_mid_catch: { loop: false, baseHz: 18.0, durationSec: 0.33 },
  gk_high_claim: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  gk_punch_clear: { loop: false, baseHz: 17.0, durationSec: 0.47 },
  gk_low_collapse_save: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  gk_one_v_one_spread: { loop: false, baseHz: 15.0, durationSec: 0.53 },
  gk_throw_roll: { loop: false, baseHz: 15.0, durationSec: 0.53 },
  gk_punt_kick: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  // v12.45 traps (0.30..0.40s: the touch, the give, the set)
  trap_directional_inside: { loop: false, baseHz: 22.0, durationSec: 0.36 },
  trap_outside_speed: { loop: false, baseHz: 24.0, durationSec: 0.33 },
  trap_sole_kill: { loop: false, baseHz: 22.0, durationSec: 0.36 },
  trap_thigh: { loop: false, baseHz: 21.0, durationSec: 0.38 },
  trap_aerial_dead_kill: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  trap_header_cushion: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  // v12.45 pace gaits (distance-synced like jog / sprint)
  walk_scan: { loop: true, baseHz: 8.0, durationSec: 1.0 },
  tempo_stride: { loop: true, baseHz: 13.8, durationSec: 0.58 },
  dribble_slow_stalk: { loop: true, baseHz: 10.0, durationSec: 0.8 },
  stop_and_go_burst: { loop: true, baseHz: 17.0, durationSec: 0.59 },
  decel_plant_cut: { loop: true, baseHz: 13.0, durationSec: 0.62 },
  backpedal_track: { loop: true, baseHz: 11.0, durationSec: 0.73 },
  // v12.45 turns / skills / specials
  turn_hook_inside_out: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  turn_sole_drag_spin: { loop: false, baseHz: 18.0, durationSec: 0.44 },
  turn_infront_lift: { loop: false, baseHz: 18.0, durationSec: 0.44 },
  skill_v_drag: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_berbatov_turn: { loop: false, baseHz: 15.0, durationSec: 0.67 },
  skill_mcgeady_spin: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_ronaldo_chop: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_scoop_turn: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  skill_fake_shot_stop: { loop: false, baseHz: 14.2, durationSec: 0.56 },
  pass_trivela: { loop: false, baseHz: 18.0, durationSec: 0.44 },
  pass_rabona: { loop: false, baseHz: 17.0, durationSec: 0.47 },
  pass_sliding_save: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  shot_scissors_volley: { loop: false, baseHz: 17.0, durationSec: 0.59 },
  // v12.57 the bicycle kick plays on the scissors' clock (same strike frame, same lock)
  shot_bicycle_kick: { loop: false, baseHz: 17.0, durationSec: 0.59 },
  // v12.57 the knee slide: in, down onto the knees, the long slide with the arms flung wide, the roar
  celebrate_knee_slide: { loop: false, baseHz: 8.9, durationSec: 0.9 },
  // v12.58 effort bodies: the full dive that holds on to it, the body-on-the-line block
  gk_dive_catch: { loop: false, baseHz: 15.2, durationSec: 0.66 },
  block_lunge: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  // v12.59 ball mastery: the everyday touches are quick (0.32..0.50s), the turns out of the press full
  // bodies (0.38..0.56s)
  mastery_magnet_touch: { loop: false, baseHz: 18.8, durationSec: 0.32 },
  mastery_shoulder_drop: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  mastery_slalom_shift: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  mastery_tackle_hurdle: { loop: false, baseHz: 16.7, durationSec: 0.36 },
  mastery_hip_shield_roll: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  mastery_low_burst_cut: { loop: false, baseHz: 17.6, durationSec: 0.34 },
  mastery_sole_drag_shuffle: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  mastery_rhythm_stepover: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  escape_outside_hook: { loop: false, baseHz: 15.8, durationSec: 0.38 },
  escape_sole_pivot_turn: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  escape_la_pausa: { loop: false, baseHz: 15.4, durationSec: 0.52 },
  escape_spin_turn: { loop: false, baseHz: 17.9, durationSec: 0.56 },
  // v12.76 losing the feet: the skid (0.34s), down on the turf for the strip's whole length (0.6s - he
  // is never a statue), the scramble (0.5s); the bump at a stride's beat; the ways out of the press
  stumble_skid: { loop: false, baseHz: 17.6, durationSec: 0.34 },
  slip_sit_fall: { loop: false, baseHz: 13.3, durationSec: 0.6 },
  slip_sprawl_fall: { loop: false, baseHz: 13.3, durationSec: 0.6 },
  scramble_get_up: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  shoulder_bump_impact: { loop: false, baseHz: 17.6, durationSec: 0.34 },
  escape_body_feint: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  escape_deep_shield: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  escape_reverse_touch: { loop: false, baseHz: 19.0, durationSec: 0.42 },
  escape_hop_pivot_trap: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  escape_chip_over_tackle: { loop: false, baseHz: 16.7, durationSec: 0.6 },
  escape_pass_fake: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  escape_burst_accel: { loop: false, baseHz: 17.6, durationSec: 0.34 },
  // v12.85 the motion library: one-shots, each strip lasting the lock its trigger holds
  trap_back_to_goal_hold: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  trap_half_turn_open: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  trap_berbatov_cushion: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  trap_step_across_screen: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  trap_drop_shoulder_receive: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  trap_wedge_bounce: { loop: false, baseHz: 16.7, durationSec: 0.36 },
  trap_stride_push_on: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  line_ride_cut_in: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  byline_drag_back: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  sole_roll_split: { loop: false, baseHz: 16.7, durationSec: 0.48 },
  stutter_step_freeze: { loop: false, baseHz: 14.3, durationSec: 0.56 },
  body_swerve_lean: { loop: false, baseHz: 17.6, durationSec: 0.34 },
  winger_cut_inside: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  head_up_scan_carry: { loop: false, baseHz: 13.3, durationSec: 0.6 },
  fake_cross_chop: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  post_up_hold: { loop: false, baseHz: 12.9, durationSec: 0.62 },
  post_spin_off_shoulder: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  post_layoff_one_touch: { loop: false, baseHz: 17.6, durationSec: 0.34 },
  shield_arm_bar_run: { loop: false, baseHz: 14.3, durationSec: 0.56 },
  shield_seal_line: { loop: false, baseHz: 13.3, durationSec: 0.6 },
  shot_finesse_curl: { loop: false, baseHz: 19.0, durationSec: 0.42 },
  shot_trivela_outside: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  shot_knuckle_stab: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  shot_chip_scoop: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  shot_low_drive_laces: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  shot_toe_poke: { loop: false, baseHz: 20.0, durationSec: 0.3 },
  shot_side_foot_place: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  shot_cutback_sweep: { loop: false, baseHz: 19.0, durationSec: 0.42 },
  shot_half_volley: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  shot_side_volley: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  shot_header_downward: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  shot_glancing_header: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  shot_stretch_slide_finish: { loop: false, baseHz: 16.7, durationSec: 0.6 },
  shot_power_laces: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  pass_early_cross: { loop: false, baseHz: 19.0, durationSec: 0.42 },
  pass_whipped_inswing: { loop: false, baseHz: 19.0, durationSec: 0.42 },
  pass_cutback_pull: { loop: false, baseHz: 17.6, durationSec: 0.34 },
  pass_driven_diagonal: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  pass_lofted_long: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  pass_first_time_side: { loop: false, baseHz: 20.0, durationSec: 0.3 },
  pass_low_driven_cross: { loop: false, baseHz: 20.0, durationSec: 0.4 },
  clearance_hoof_volley: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  standing_poke_tackle: { loop: false, baseHz: 18.2, durationSec: 0.44 },
  standing_block_tackle: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  clearance_header_power: { loop: false, baseHz: 16.7, durationSec: 0.48 },
  recovery_hook_tackle: { loop: false, baseHz: 16.7, durationSec: 0.48 },
  block_sideon_brace: { loop: false, baseHz: 17.4, durationSec: 0.46 },
  gk_fingertip_post: { loop: false, baseHz: 17.2, durationSec: 0.58 },
  gk_strong_parry: { loop: false, baseHz: 16.7, durationSec: 0.48 },
  gk_reflex_block: { loop: false, baseHz: 16.7, durationSec: 0.36 },
  gk_starfish_jump: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  gk_double_punch: { loop: false, baseHz: 16.7, durationSec: 0.48 },
  // v12.85+ the small gestures: unhurried one-shots, the celebrations loop with the run
  react_fist_clench: { loop: false, baseHz: 7.5, durationSec: 0.8 },
  react_arms_appeal: { loop: false, baseHz: 8.4, durationSec: 0.95 },
  react_innocent_palms: { loop: false, baseHz: 8.9, durationSec: 0.9 },
  react_hands_on_head: { loop: false, baseHz: 7.0, durationSec: 1.15 },
  react_pain_wince: { loop: false, baseHz: 8.4, durationSec: 0.95 },
  react_frustrated_swipe: { loop: false, baseHz: 8.6, durationSec: 0.7 },
  celebrate_fist_pump: { loop: true, baseHz: 8.9, durationSec: 0.9 },
  celebrate_airplane: { loop: true, baseHz: 8.0, durationSec: 1.0 },
  celebrate_point_sky: { loop: true, baseHz: 7.3, durationSec: 1.1 },
  celebrate_teammate_clap: { loop: true, baseHz: 9.1, durationSec: 0.66 },
  gk_command_point: { loop: false, baseHz: 8.0, durationSec: 1.0 },
  gk_clap_rally: { loop: false, baseHz: 8.9, durationSec: 0.9 },
  cb_line_push_up: { loop: false, baseHz: 8.0, durationSec: 1.0 },
  cb_point_mark: { loop: false, baseHz: 8.9, durationSec: 0.9 },
  mate_point_thanks: { loop: false, baseHz: 8.6, durationSec: 0.7 },
  mate_thumbs_up: { loop: false, baseHz: 8.0, durationSec: 0.75 },
  mate_clap_encourage: { loop: false, baseHz: 8.6, durationSec: 0.7 },
  mate_hand_raise_sorry: { loop: false, baseHz: 8.0, durationSec: 0.75 },
  shot_diving_header: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  // v12.47 fouls: the trip / the stagger play out in full (0.57s), the late lunge a touch quicker
  foul_trip_fall: { loop: false, baseHz: 14.0, durationSec: 0.57 },
  foul_stumble_hold: { loop: false, baseHz: 14.0, durationSec: 0.57 },
  foul_late_challenge: { loop: false, baseHz: 15.0, durationSec: 0.53 },
  // v12.48 the shirt pull is a held grab (a touch longer), the shove one sharp push
  foul_shirt_pull: { loop: false, baseHz: 13.0, durationSec: 0.62 },
  foul_shove: { loop: false, baseHz: 15.0, durationSec: 0.53 },
  // v12.47 keeper in possession: a slow scanning hold (loop), then the throw / volley / drop
  gk_hold_scan: { loop: true, baseHz: 6.4, durationSec: 1.25 },
  gk_overarm_throw: { loop: false, baseHz: 15.0, durationSec: 0.53 },
  gk_side_volley_drop: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  gk_drop_to_feet: { loop: false, baseHz: 14.0, durationSec: 0.43 },
  // v12.47 set pieces: the screen is held (loop), the flick / wall jump are quick, the long throw a full bow
  set_piece_screen_block: { loop: true, baseHz: 8.0, durationSec: 0.75 },
  near_post_flick_header: { loop: false, baseHz: 15.0, durationSec: 0.4 },
  long_throw_in: { loop: false, baseHz: 12.0, durationSec: 0.67 },
  wall_jump_block: { loop: false, baseHz: 13.0, durationSec: 0.46 },
  set_piece_signal_double: { loop: false, baseHz: 10.0, durationSec: 0.6 },
  jostle_sprint: { loop: true, baseHz: 15.0, durationSec: 0.53 },
  // v12.54 team play (6f each)
  chest_layoff_drop: { loop: false, baseHz: 15.0, durationSec: 0.4 },
  scoop_chip_through: { loop: false, baseHz: 18.0, durationSec: 0.33 },
  outside_boot_through: { loop: false, baseHz: 18.0, durationSec: 0.33 },
  no_look_disguise_pass: { loop: false, baseHz: 17.0, durationSec: 0.35 },
  faked_shot_cutback: { loop: false, baseHz: 14.0, durationSec: 0.43 },
  give_and_go_spin: { loop: false, baseHz: 16.0, durationSec: 0.38 },
  // v12.54 keeper composure (6f / 8f)
  gk_split_step_set: { loop: false, baseHz: 18.0, durationSec: 0.32 },
  gk_sprint_rush: { loop: true, baseHz: 15.0, durationSec: 0.53 },
  gk_backpedal_track: { loop: true, baseHz: 10.0, durationSec: 0.8 },
  gk_hold_walk_cradle: { loop: true, baseHz: 8.0, durationSec: 1.0 },
  gk_tip_over_bar: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  gk_foot_sole_bait: { loop: true, baseHz: 7.5, durationSec: 0.8 },
  gk_calm_fake_cut: { loop: false, baseHz: 16.0, durationSec: 0.5 },
  gk_smother_hold_ground: { loop: true, baseHz: 8.0, durationSec: 0.75 },
  gk_getup_with_ball: { loop: false, baseHz: 13.0, durationSec: 0.62 },
  gk_wave_push_up: { loop: false, baseHz: 11.0, durationSec: 0.55 },
  gk_hold_bounce: { loop: true, baseHz: 11.0, durationSec: 0.73 },
  gk_hold_jog_scan: { loop: true, baseHz: 11.0, durationSec: 0.73 },
  // v12.56 get-up (8f) and agile lateral reactions (8f loop / 6f each)
  foul_get_up: { loop: false, baseHz: 13.0, durationSec: 0.62 },
  side_shuffle_hop: { loop: true, baseHz: 13.0, durationSec: 0.62 },
  lateral_stretch_reach: { loop: false, baseHz: 15.0, durationSec: 0.4 },
  quick_hop_adjust: { loop: false, baseHz: 16.0, durationSec: 0.38 },
  side_trap_cushion: { loop: false, baseHz: 15.0, durationSec: 0.4 },
  // v13.0 the gaits solved from the planted boot (16f a stride; distance drives them, the Hz is the floor)
  gait_accel_drive: { loop: true, baseHz: 26.0, durationSec: 0.62 },
  gait_curve_lean_in: { loop: true, baseHz: 29.0, durationSec: 0.55 },
  gait_curve_lean_out: { loop: true, baseHz: 29.0, durationSec: 0.55 },
  gait_walk_back: { loop: true, baseHz: 16.0, durationSec: 1.0 },
  gait_side_walk: { loop: true, baseHz: 16.0, durationSec: 1.0 },
  gait_side_shuffle: { loop: true, baseHz: 23.0, durationSec: 0.7 },
  gait_jockey_press: { loop: true, baseHz: 23.0, durationSec: 0.7 },
  gait_jockey_retreat: { loop: true, baseHz: 23.0, durationSec: 0.7 },
  gait_tired_walk: { loop: true, baseHz: 14.5, durationSec: 1.1 },
  gait_tired_jog: { loop: true, baseHz: 20.0, durationSec: 0.8 },
  gait_call_run: { loop: true, baseHz: 25.0, durationSec: 0.64 },
  gait_shield_run: { loop: true, baseHz: 24.0, durationSec: 0.67 },
  // v13.0 the second motion library
  ...V13_ACTION_TIMING,
};

const REFERENCE_HEAD = (() => {
  const a = computePoseAnchors(SD_ACTION_POSES.idle[0], SD_TIER_METRICS.M);
  const ground = Math.max(a.heelR.y, a.heelL.y, a.toeR.y, a.toeL.y) + 1.4;
  return { x: a.headCenter.x, y: a.headCenter.y + (SD_SPRITE_FOOT_Y - ground) };
})();

/** v12.39: width / height (sprite pixels) of the inverted triangle over the user's ball carrier. */
export const USER_CARRIER_POINTER_W = 12;
export const USER_CARRIER_POINTER_H = 8;
/** v12.39: 12x8 pixel inverted triangle (row widths, top to tip). */
export const USER_CARRIER_POINTER_ROWS: readonly number[] = [12, 12, 10, 8, 8, 6, 4, 2];
/** v12.35: gold pointer fill; a yellow-ish user shirt takes the sky fill instead. */
export const USER_CARRIER_POINTER_FILL = '#fde047';
export const USER_CARRIER_POINTER_ALT_FILL = '#38bdf8';
/** v12.39: white top sheen of the gold pointer (gold-white read on any turf). */
export const USER_CARRIER_POINTER_SHEEN = 'rgba(255, 251, 235, 0.78)';
export const USER_CARRIER_POINTER_OUTLINE = '#0f172a';
export const USER_CARRIER_POINTER_OUTLINE_WIDTH = 1.5;
/** v12.35: hollow 7x4 triangle (row widths) hinting the user-team receiver of a pass in flight. */
export const USER_PASS_TARGET_HINT_ROWS: readonly number[] = [7, 5, 3, 1];
/** v12.39: smaller static 9x6 white-rose triangle over the opponent's ball carrier. */
export const OPPONENT_CARRIER_POINTER_W = 9;
export const OPPONENT_CARRIER_POINTER_H = 6;
export const OPPONENT_CARRIER_POINTER_ROWS: readonly number[] = [9, 9, 7, 5, 3, 1];
export const OPPONENT_CARRIER_POINTER_FILL = '#ffffff';
export const OPPONENT_CARRIER_POINTER_CORE = '#fb7185';
/** v12.47: 7x4 micro pip (row widths, was 5x3) over the head of every non-carrier user-team player. */
export const USER_TEAM_MICRO_PIP_W = 7;
export const USER_TEAM_MICRO_PIP_H = 4;
export const USER_TEAM_MICRO_PIP_ROWS: readonly number[] = [7, 5, 3, 1];
export const USER_TEAM_MICRO_PIP_OUTLINE = '#0f172a';
/** v12.47: a 1px white sheen along its top edge; the navy outline is never thinner than 2 screen px. */
export const USER_TEAM_MICRO_PIP_HIGHLIGHT = 'rgba(255, 255, 255, 0.92)';
export const USER_TEAM_MICRO_PIP_MIN_OUTLINE_PX = 2;
/** Gap (sprite pixels) between the top of the hair and the pip's tip. */
export const USER_TEAM_MICRO_PIP_HEAD_GAP = 4;

/**
 * v12.39: pixel inverted triangle with a 1-unit outline. `rows` are the row widths from the top
 * edge to the tip; `tipY` is the screen y just below the tip row. Optional `core` paints the
 * inner pixels (rows of width >= 3, inset by one unit) in a second colour.
 */
export function drawPixelInvertedTriangle(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  tipY: number,
  unit: number,
  rows: readonly number[],
  fill: string,
  outline: string,
  outlineUnits: number,
  core?: string,
): void {
  const cols = rows[0] ?? 0;
  if (cols <= 0) return;
  const u = Math.max(1, Math.round(unit));
  const left = Math.round(centerX) - Math.floor((cols * u) / 2);
  const top = Math.round(tipY) - rows.length * u;
  const o = outlineUnits * u;
  ctx.fillStyle = outline;
  for (let r = 0; r < rows.length; r += 1) {
    const w = rows[r];
    const rowX = left + ((cols - w) / 2) * u;
    ctx.fillRect(rowX - o, top + r * u - o, w * u + o * 2, u + o * 2);
  }
  ctx.fillStyle = fill;
  for (let r = 0; r < rows.length; r += 1) {
    const w = rows[r];
    const rowX = left + ((cols - w) / 2) * u;
    ctx.fillRect(rowX, top + r * u, w * u, u);
  }
  if (core) {
    ctx.fillStyle = core;
    for (let r = 1; r < rows.length; r += 1) {
      const w = rows[r];
      if (w < 3) continue;
      const rowX = left + ((cols - w) / 2) * u;
      ctx.fillRect(rowX + u, top + r * u, (w - 2) * u, u);
    }
  }
}

/**
 * v12.47: 7x4 inverted micro pip (thick navy border, 1px white sheen on top) 4 sprite pixels above
 * the head of each of the user's players that is not carrying the ball - the whole user XI reads at
 * a glance at 1x / 2x / 4x.
 */
export function drawUserTeamMicroPip(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  headTopY: number,
  unit: number,
  fill: string,
): void {
  const u = Math.max(1, Math.round(unit));
  const tipY = Math.round(headTopY) - USER_TEAM_MICRO_PIP_HEAD_GAP * u;
  ctx.save();
  drawPixelInvertedTriangle(
    ctx,
    centerX,
    tipY,
    u,
    USER_TEAM_MICRO_PIP_ROWS,
    fill,
    USER_TEAM_MICRO_PIP_OUTLINE,
    Math.max(1, USER_TEAM_MICRO_PIP_MIN_OUTLINE_PX / u),
  );
  // the sheen: one screen pixel along the inside of the top row
  const cols = USER_TEAM_MICRO_PIP_ROWS[0];
  const left = Math.round(centerX) - Math.floor((cols * u) / 2);
  const top = tipY - USER_TEAM_MICRO_PIP_ROWS.length * u;
  ctx.fillStyle = USER_TEAM_MICRO_PIP_HIGHLIGHT;
  ctx.fillRect(left + u, top, (cols - 2) * u, 1);
  ctx.restore();
}

/** v12.33: sprite-space Y of the top of the hair on the idle reference frame (pointer anchor). */
export const PITCH_SPRITE_HEAD_TOP_Y = Math.round(REFERENCE_HEAD.y - SD_TIER_METRICS.M.headRy - 2.4);

function estimateHeadAnchor(pose: SdPose): PitchHeadAnchor {
  const a = computePoseAnchors(pose, SD_TIER_METRICS.M);
  const ground = Math.max(a.heelR.y, a.heelL.y, a.toeR.y, a.toeL.y) + 1.4;
  const shift = SD_SPRITE_FOOT_Y - (pose.air ?? 0) - resolveSdPoseLift(pose) - ground;
  return {
    dx: Math.round(a.headCenter.x - REFERENCE_HEAD.x),
    dy: Math.round(a.headCenter.y + shift - REFERENCE_HEAD.y),
  };
}

function buildActionSpecs(): Readonly<Record<PitchSpriteAction, PitchSpriteActionSpec>> {
  const out = {} as Record<PitchSpriteAction, PitchSpriteActionSpec>;
  let cursor = 0;
  for (const action of PITCH_SPRITE_ACTIONS) {
    const poses = SD_ACTION_POSES[action];
    const timing = ACTION_TIMING[action];
    const startFrame = cursor;
    const frames: PitchSpriteFrameSpec[] = poses.map((pose, localFrame) => ({
      frameIndex: startFrame + localFrame,
      action,
      localFrame,
      headAnchor: estimateHeadAnchor(pose),
      headView: resolveHeadViewFromYaw(pose.yaw),
      yaw: pose.yaw,
      airborne: (pose.air ?? 0) > 0,
      bobLift: resolveSdPoseLift(pose),
    }));
    out[action] = {
      action,
      startFrame,
      frameCount: poses.length,
      loop: timing.loop,
      baseHz: timing.baseHz,
      durationSec: timing.durationSec,
      frames,
    };
    cursor += poses.length;
  }
  return out;
}

export const PITCH_SPRITE_ACTION_SPECS: Readonly<
  Record<PitchSpriteAction, PitchSpriteActionSpec>
> = buildActionSpecs();

export const PITCH_SPRITE_FRAMES: readonly PitchSpriteFrameSpec[] =
  PITCH_SPRITE_ACTIONS.flatMap((action) => PITCH_SPRITE_ACTION_SPECS[action].frames);

// ============================================================================
// 2. 4-Tone Hue-Shifted Palette System, Cool Slate White Ramp & Kit Guard
// ============================================================================

export function hueShiftHighlight(hex: string, strength = 0.28): string {
  const lifted = shadeHex(hex, 1.24);
  return mixHex(lifted, '#fff7d6', strength);
}

export function hueShiftMidShade(hex: string, strength = 0.28): string {
  const darkened = shadeHex(hex, 0.76);
  return mixHex(darkened, '#201c4a', strength);
}

export function hueShiftDeepShade(hex: string, strength = 0.42): string {
  const darkened = shadeHex(hex, 0.56);
  return mixHex(darkened, '#151332', strength);
}

function hashString32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseRgb(hex: string): readonly [number, number, number] {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [148, 163, 184];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function computeHexLuminance(hex: string): number {
  const [r, g, b] = parseRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** v12.33: chroma (saturation) of a hex colour, (max - min) / 255 in 0..1. */
export function computeHexSaturation(hex: string): number {
  const [r, g, b] = parseRgb(hex);
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
}

export function colorDistanceHex(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseRgb(hexA);
  const [r2, g2, b2] = parseRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

export interface PitchKitPalette {
  readonly primary: string;
  readonly secondary: string;
  readonly isBrightKit: boolean;
  readonly topRim: string;
  readonly topMain: string;
  readonly topShade: string;
  readonly topDeep: string;
  readonly topHighlight: string;
  readonly topAccent: string;
  readonly bottomRim: string;
  readonly bottomMain: string;
  readonly bottomShade: string;
  readonly bottomDeep: string;
  readonly sockRim: string;
  readonly sockMain: string;
  readonly sockShade: string;
  readonly sockDeep: string;
  readonly sockBand: string;
  readonly shoeRim: string;
  readonly shoeMain: string;
  readonly shoeShade: string;
  readonly shoeHighlight: string;
  readonly isGk: boolean;
  readonly gloveRim: string;
  readonly gloveMain: string;
  readonly gloveShade: string;
  readonly gloveTrim: string;
  readonly jerseyNumberSeed: number;
  readonly jerseyNumberColor: string;
}

// ---------------------------------------------------------------------------
// v12.32.0 Match Kit Clash Guard (home vs away shirt + shorts separation)
// ---------------------------------------------------------------------------

/** Mean on-screen grass tone of the sunlit stadium pitch (kit must stand off it). */
export const PITCH_GRASS_REFERENCE_HEX = '#449a46';
/** Primary shirt distance under which home/away are treated as clashing. */
export const KIT_CLASH_MIN_PRIMARY_DISTANCE = 125;
/** Minimum distance a switched away shirt keeps from the home shirt. */
export const KIT_GUARD_MIN_HOME_DISTANCE = 145;
/** Minimum distance a switched away shirt keeps from the grass. */
export const KIT_GUARD_MIN_GRASS_DISTANCE = 115;
/**
 * v12.35: two shirts at or above this luminance are "bright twins" (white vs lemon / cream /
 * light sky) and clash even when their chroma differs.
 */
export const KIT_GUARD_BRIGHT_TWIN_LUMINANCE = 0.62;
const KIT_GUARD_DARK_LUMINANCE = 0.24;
const KIT_GUARD_MIN_SHORTS_DISTANCE = 110;
/** v12.35: shorts at or below this luminance read as the same dark shorts on the pitch. */
const KIT_GUARD_DARK_SHORTS_LUMINANCE = 0.3;
/** v12.35: a low-chroma change shirt (deep navy) needs at least this luminance gap to the home shirt. */
const KIT_GUARD_NEUTRAL_MIN_LUMINANCE_GAP = 0.45;
/** v12.33: shirts below this chroma read as monochrome (white / grey / navy / black). */
export const KIT_GUARD_MONOCHROME_SATURATION = 0.24;

/** v12.35: one deep, high-contrast change kit (shirt + shorts worn together). */
export interface AwayClashKitSet {
  readonly shirt: string;
  /** Preferred shorts of the set. */
  readonly shorts: string;
  /** Used when the preferred shorts sit too close to the home shorts. */
  readonly altShorts: string;
}

/**
 * v12.35: deep vivid change kits for the away side, in priority order. None of the shirts is
 * bright, so a switched away side never mirrors a pale home shirt.
 */
export const AWAY_CLASH_KIT_SETS: readonly AwayClashKitSet[] = [
  { shirt: '#dc2626', shorts: '#991b1b', altShorts: '#f8fafc' },
  { shirt: '#1d4ed8', shorts: '#f8fafc', altShorts: '#1e3a8a' },
  { shirt: '#7c3aed', shorts: '#5b21b6', altShorts: '#f8fafc' },
  { shirt: '#ea580c', shorts: '#9a3412', altShorts: '#f8fafc' },
  { shirt: '#0f172a', shorts: '#f8fafc', altShorts: '#334155' },
];

/** Shirt colours of `AWAY_CLASH_KIT_SETS` (kept for callers that only need the shirt list). */
export const AWAY_CLASH_KIT_CANDIDATES: readonly string[] = AWAY_CLASH_KIT_SETS.map(
  (set) => set.shirt,
);

export function resolveDefaultPitchShorts(topMain: string): string {
  return colorDistanceHex(topMain, '#172030') < 42 ? '#e2e8f0' : '#172030';
}

export interface MatchSideKitColors {
  readonly primary: string;
  readonly secondary: string;
  readonly shorts: string;
  readonly switched: boolean;
}

export interface MatchKitColors {
  readonly home: MatchSideKitColors;
  readonly away: MatchSideKitColors;
  readonly awaySwitched: boolean;
}

/** v12.35: both shirts are pale enough to read as one team under the sunlit pitch lighting. */
export function isBrightKitTwin(shirtA: string, shirtB: string): boolean {
  return (
    computeHexLuminance(shirtA) >= KIT_GUARD_BRIGHT_TWIN_LUMINANCE &&
    computeHexLuminance(shirtB) >= KIT_GUARD_BRIGHT_TWIN_LUMINANCE
  );
}

/**
 * v12.35 shirt + shorts silhouette check: two pale shirts over shorts that are both dark or
 * close to each other are the same silhouette, whatever the shirt hue.
 */
export function isMatchKitSilhouetteClash(
  homeShirt: string,
  homeShorts: string,
  awayShirt: string,
  awayShorts: string,
): boolean {
  if (!isBrightKitTwin(homeShirt, awayShirt)) return false;
  if (colorDistanceHex(homeShorts, awayShorts) < KIT_GUARD_MIN_SHORTS_DISTANCE) return true;
  return (
    computeHexLuminance(homeShorts) <= KIT_GUARD_DARK_SHORTS_LUMINANCE &&
    computeHexLuminance(awayShorts) <= KIT_GUARD_DARK_SHORTS_LUMINANCE
  );
}

/**
 * True when two shirts read as the same team on the pitch: hue distance, both bright (v12.35
 * bright twin, luminance >= 0.62 on both sides) / both dark, or (v12.33) both low-chroma
 * monochrome kits even when their luminance differs (black vs white).
 */
export function isMatchKitClash(homePrimary: string, awayPrimary: string): boolean {
  if (colorDistanceHex(homePrimary, awayPrimary) < KIT_CLASH_MIN_PRIMARY_DISTANCE) return true;
  if (
    computeHexSaturation(homePrimary) < KIT_GUARD_MONOCHROME_SATURATION &&
    computeHexSaturation(awayPrimary) < KIT_GUARD_MONOCHROME_SATURATION
  ) {
    return true;
  }
  if (isBrightKitTwin(homePrimary, awayPrimary)) return true;
  return (
    computeHexLuminance(homePrimary) <= KIT_GUARD_DARK_LUMINANCE &&
    computeHexLuminance(awayPrimary) <= KIT_GUARD_DARK_LUMINANCE
  );
}

function isClashCandidateValid(
  homePrimary: string,
  candidate: string,
  allowDeepNeutral = false,
): boolean {
  const vivid = computeHexSaturation(candidate) >= KIT_GUARD_MONOCHROME_SATURATION;
  const deepNeutral =
    allowDeepNeutral &&
    computeHexSaturation(homePrimary) >= KIT_GUARD_MONOCHROME_SATURATION &&
    computeHexLuminance(homePrimary) - computeHexLuminance(candidate) >=
      KIT_GUARD_NEUTRAL_MIN_LUMINANCE_GAP;
  return (
    (vivid || deepNeutral) &&
    colorDistanceHex(candidate, homePrimary) >= KIT_GUARD_MIN_HOME_DISTANCE &&
    colorDistanceHex(candidate, PITCH_GRASS_REFERENCE_HEX) >= KIT_GUARD_MIN_GRASS_DISTANCE &&
    !isMatchKitClash(homePrimary, candidate)
  );
}

function pickContrastingTrim(primary: string, preferred: string | undefined): string {
  const options = [preferred, '#f8fafc', '#0f172a', '#facc15'];
  for (const c of options) {
    if (c && colorDistanceHex(c, primary) >= 90) return c;
  }
  return computeHexLuminance(primary) >= 0.5 ? '#0f172a' : '#f8fafc';
}

/**
 * Deterministic match kit resolver. Home always wears its primary kit; the away side switches
 * to its secondary (when that is a vivid, clearly different shirt) or to a deep change kit SET
 * (`AWAY_CLASH_KIT_SETS`, shirt + shorts) whenever the shirts clash, keeping >= 145 from the
 * home shirt and >= 115 from the grass. Shorts are always separated between the two teams.
 */
export function resolveMatchKitColors(
  homePrimary: string,
  homeSecondary: string | undefined,
  awayPrimary: string,
  awaySecondary: string | undefined,
): MatchKitColors {
  const homeTrim = homeSecondary || '#ffffff';
  const homeShorts = resolveDefaultPitchShorts(homePrimary);
  let awayShirt = awayPrimary;
  let awayTrim = awaySecondary || '#0f172a';
  let chosenSet: AwayClashKitSet | null = null;
  const switched =
    isMatchKitClash(homePrimary, awayPrimary) ||
    isMatchKitSilhouetteClash(
      homePrimary,
      homeShorts,
      awayPrimary,
      resolveDefaultPitchShorts(awayPrimary),
    );
  if (switched) {
    let chosen: string | null = null;
    if (awaySecondary && isClashCandidateValid(homePrimary, awaySecondary)) {
      chosen = awaySecondary;
    }
    if (!chosen) {
      for (const set of AWAY_CLASH_KIT_SETS) {
        if (isClashCandidateValid(homePrimary, set.shirt, true)) {
          chosen = set.shirt;
          chosenSet = set;
          break;
        }
      }
    }
    if (!chosen) {
      // Deterministic best-effort fallback: maximise the weaker of the two separations
      // (a shirt that would be a second pale shirt is never taken).
      let bestScore = -1;
      for (const set of AWAY_CLASH_KIT_SETS) {
        if (isBrightKitTwin(homePrimary, set.shirt)) continue;
        const score = Math.min(
          colorDistanceHex(set.shirt, homePrimary) / KIT_GUARD_MIN_HOME_DISTANCE,
          colorDistanceHex(set.shirt, PITCH_GRASS_REFERENCE_HEX) / KIT_GUARD_MIN_GRASS_DISTANCE,
        );
        if (score > bestScore) {
          bestScore = score;
          chosen = set.shirt;
          chosenSet = set;
        }
      }
    }
    if (!chosen) {
      chosenSet = AWAY_CLASH_KIT_SETS[0];
      chosen = chosenSet.shirt;
    }
    awayShirt = chosen;
    awayTrim = pickContrastingTrim(awayShirt, awayPrimary);
  }

  let awayShorts = resolveDefaultPitchShorts(awayShirt);
  if (chosenSet) {
    // A change kit is worn as a set: its own shorts first, the alternate when the home shorts are close
    awayShorts =
      colorDistanceHex(chosenSet.shorts, homeShorts) >= KIT_GUARD_MIN_SHORTS_DISTANCE
        ? chosenSet.shorts
        : chosenSet.altShorts;
  }
  if (colorDistanceHex(homeShorts, awayShorts) < KIT_GUARD_MIN_SHORTS_DISTANCE) {
    const shortsOptions = [awayTrim, '#f1f5f9', '#172030', '#b91c1c', '#1e3a8a'];
    let picked = '#f1f5f9';
    for (const c of shortsOptions) {
      if (colorDistanceHex(c, homeShorts) >= KIT_GUARD_MIN_SHORTS_DISTANCE) {
        picked = c;
        break;
      }
    }
    awayShorts = picked;
  }

  return {
    home: { primary: homePrimary, secondary: homeTrim, shorts: homeShorts, switched: false },
    away: { primary: awayShirt, secondary: awayTrim, shorts: awayShorts, switched },
    awaySwitched: switched,
  };
}

/**
 * v12.70 keeper shirts: each club's keeper wears one of these, picked from its own shirt colour (the same
 * club always the same, different clubs different) - never the pitch green or the user's sky marking.
 */
export const GK_SHIRT_CANDIDATES = ['#eab308', '#f97316', '#ec4899', '#a855f7', '#111827', '#cbd5e1'] as const;

/** The keeper's shirt worn against this outfield shirt (v12.50 exported: the referee avoids it too). */
export function resolveGkPrimaryColor(outfieldPrimary: string): string {
  const n = GK_SHIRT_CANDIDATES.length;
  const start = hashString32(`gk:${outfieldPrimary.toLowerCase()}`) % n;
  for (let k = 0; k < n; k += 1) {
    const c = GK_SHIRT_CANDIDATES[(start + k) % n];
    if (colorDistanceHex(outfieldPrimary, c) >= 85) {
      return c;
    }
  }
  return '#eab308';
}

/**
 * v12.70 boots: a real range (white, black, rose, gold, orange), but never one that melts into his socks
 * (at least 90 apart) and never the sky blue that marks the user's team.
 */
export const BOOT_CANDIDATES = ['#f8fafc', '#1e293b', '#f43f5e', '#facc15', '#f97316'] as const;
export const BOOT_MIN_SOCK_DISTANCE = 90;
export const USER_MARK_SKY = '#38bdf8';

export function resolveBootColor(sockMain: string, playerHash: number): string {
  const ok = BOOT_CANDIDATES.filter(
    (c) => colorDistanceHex(c, sockMain) >= BOOT_MIN_SOCK_DISTANCE && colorDistanceHex(c, USER_MARK_SKY) >= 60,
  );
  if (ok.length > 0) return ok[playerHash % ok.length];
  return computeHexLuminance(sockMain) >= 0.5 ? '#1e293b' : '#f8fafc';
}

export function resolvePitchKitPalette(
  kitPrimary: string,
  kitSecondary: string,
  isGk: boolean,
  playerId: string,
  kitShorts?: string,
): PitchKitPalette {
  const h = hashString32(playerId);
  const effectivePrimary = isGk ? resolveGkPrimaryColor(kitPrimary) : kitPrimary;
  const effectiveSecondary = isGk ? '#1e293b' : kitSecondary;
  const guarded = guardClubKitContrast(effectivePrimary, effectiveSecondary);

  const topMain = guarded.primary;
  const isBrightKit = computeHexLuminance(topMain) >= 0.72;
  const topRim = isBrightKit
    ? '#ffffff'
    : mixHex(hueShiftHighlight(topMain, 0.32), guarded.highlight, 0.22);
  // White / bright kits: pure white body + saturated sky-slate shadow (no muddy grey)
  const topShade = isBrightKit
    ? mixHex(shadeHex(topMain, 0.86), '#7c9cc8', 0.42)
    : hueShiftMidShade(topMain, 0.30);
  const topDeep = isBrightKit
    ? mixHex(shadeHex(topMain, 0.64), '#435d8c', 0.52)
    : hueShiftDeepShade(topMain, 0.44);
  const topAccent =
    isBrightKit && colorDistanceHex(guarded.trim, topMain) < 42
      ? '#334155'
      : guarded.trim;

  const bottomMain = isGk
    ? '#1e293b'
    : kitShorts ?? resolveDefaultPitchShorts(topMain);
  const isBrightBottom = computeHexLuminance(bottomMain) >= 0.72;
  const bottomRim = isBrightBottom ? '#ffffff' : hueShiftHighlight(bottomMain, 0.24);
  const bottomShade = isBrightBottom
    ? mixHex(shadeHex(bottomMain, 0.86), '#7c9cc8', 0.42)
    : hueShiftMidShade(bottomMain, 0.32);
  const bottomDeep = isBrightBottom
    ? mixHex(shadeHex(bottomMain, 0.64), '#435d8c', 0.52)
    : hueShiftDeepShade(bottomMain, 0.45);

  const sockMain = topMain;
  const sockRim = topRim;
  const sockShade = topShade;
  const sockDeep = topDeep;
  const sockBand = colorDistanceHex(topAccent, sockMain) >= 45 ? topAccent : isBrightKit ? '#1e293b' : '#f8fafc';

  const shoeMain = resolveBootColor(sockMain, h);
  const shoeRim = hueShiftHighlight(shoeMain, 0.30);
  const shoeShade = hueShiftMidShade(shoeMain, 0.34);

  return {
    primary: topMain,
    secondary: topAccent,
    isBrightKit,
    topRim,
    topMain,
    topShade,
    topDeep,
    topHighlight: topRim,
    topAccent,
    bottomRim,
    bottomMain,
    bottomShade,
    bottomDeep,
    sockRim,
    sockMain,
    sockShade,
    sockDeep,
    sockBand,
    shoeRim,
    shoeMain,
    shoeShade,
    shoeHighlight: shoeRim,
    isGk,
    gloveRim: '#ffffff',
    gloveMain: '#f1f5f9',
    gloveShade: '#94a3b8',
    // v12.70 the glove cuff in the keeper's own shirt colour (was a sky dot, the user's team marking)
    gloveTrim: isGk ? topMain : '#0ea5e9',
    jerseyNumberSeed: (h % 4) + 1,
    jerseyNumberColor: isBrightKit ? '#1e293b' : '#f8fafc',
  };
}

// ============================================================================
// 3. SD Paint Palette Bridge (appearance DB tokens + kit palette -> rig ramps)
// ============================================================================

function makeRamp(hi: string, base: string, sh: string, deep: string): SdRamp {
  return { hi, base, sh, deep };
}

/**
 * v12.70 the player DB has no squad numbers, so no number is made up: the back of every shirt carries a
 * name strip (was '8' / '11' / '0' by a hash - '0' is not a football number and '11' read as 'II').
 */
const SD_NUMBER_GLYPHS: readonly SdNumberGlyph[] = ['name'];

/**
 * v12.32 pitch-only hair colour contrast. The shared appearance palette (also used by the
 * clubhouse) stays untouched; on the green pitch at 52px the colours need a wider value spread
 * so black / dark brown / light brown / blonde / platinum / auburn / dyed tips read apart.
 */
const PITCH_HAIR_CONTRAST: Readonly<
  Partial<Record<PlayerHairColorId, { readonly highlight: string; readonly base: string; readonly shadow: string; readonly tip?: string }>>
> = {
  black: { highlight: '#4b5672', base: '#232837', shadow: '#12151d' },
  dark_brown: { highlight: '#80583b', base: '#4d3121', shadow: '#2a1910' },
  light_brown: { highlight: '#c08d58', base: '#93653b', shadow: '#5f3e21' },
  blonde: { highlight: '#fde68a', base: '#e6b64a', shadow: '#b07a1c' },
  platinum: { highlight: '#ffffff', base: '#eef1f6', shadow: '#a7b1c2' },
  ginger: { highlight: '#f2864a', base: '#c9531d', shadow: '#87300e' },
  gray: { highlight: '#e2e8f0', base: '#94a3b8', shadow: '#475569' },
  dyed_highlight: { highlight: '#fde047', base: '#201e28', shadow: '#111017', tip: '#fde047' },
};

/**
 * v12.37 pitch-only warm 4-tone skin ramps (peach / amber / brown, zero chalky white): lit cheek
 * `hi`, lively `base`, a clearly warm `sh` for the jaw / right cheek / under the fringe and a deep
 * edge tone. The shared appearance palette (clubhouse chibi) stays untouched.
 */
export const PITCH_SKIN_RAMPS: Readonly<Record<PlayerSkinTone, SdRamp>> = {
  1: { hi: '#ffeeda', base: '#f9d0aa', sh: '#de9c78', deep: '#ae664e' },
  2: { hi: '#ffe0bd', base: '#f0b98b', sh: '#cd855e', deep: '#98543d' },
  3: { hi: '#f4c798', base: '#dc9e6a', sh: '#b47044', deep: '#82462b' },
  4: { hi: '#dc9c68', base: '#bd7848', sh: '#93522d', deep: '#64321b' },
  5: { hi: '#ae6e46', base: '#88502f', sh: '#62341c', deep: '#3f1f0f' },
  6: { hi: '#82502f', base: '#603822', sh: '#422314', deep: '#29140a' },
};

/** v12.37 natural footballer iris tones keyed by hair colour (deep navy / espresso / charcoal brown). */
const PITCH_IRIS_TONES: Readonly<Record<PlayerHairColorId, { readonly iris: string; readonly gleam: string }>> = {
  black: { iris: '#3a2c2a', gleam: '#7a5c4c' },
  dark_brown: { iris: '#4e3324', gleam: '#93684a' },
  light_brown: { iris: '#5a3d28', gleam: '#a47a54' },
  blonde: { iris: '#2c4368', gleam: '#6f93c4' },
  platinum: { iris: '#31496b', gleam: '#7da0c9' },
  ginger: { iris: '#3d5440', gleam: '#86a37c' },
  gray: { iris: '#3a4353', gleam: '#8391a6' },
  dyed_highlight: { iris: '#3a2c2a', gleam: '#7a5c4c' },
};

function resolvePitchHairTokens(tokens: PlayerAppearanceVisualTokens) {
  const tuned = PITCH_HAIR_CONTRAST[tokens.appearance.hairColor];
  if (!tuned) return tokens.hair;
  return {
    base: tuned.base,
    highlight: tuned.tip ?? tuned.highlight,
    shadow: tuned.shadow,
    isDyedTips: tokens.hair.isDyedTips,
  };
}

export function buildSdPaintPalette(
  tokens: PlayerAppearanceVisualTokens,
  kit: PitchKitPalette,
): SdPaintPalette {
  const hairTok = resolvePitchHairTokens(tokens);
  const skin = PITCH_SKIN_RAMPS[tokens.appearance.skin];
  const irisTone = PITCH_IRIS_TONES[tokens.appearance.hairColor];
  const hairHi = hairTok.isDyedTips
    ? hueShiftHighlight(hairTok.base, 0.24)
    : hairTok.highlight;
  const hair = makeRamp(
    hairHi,
    hairTok.base,
    mixHex(hairTok.shadow, '#1b1838', 0.16),
    hueShiftDeepShade(hairTok.shadow, 0.36),
  );
  const hairTip = hairTok.isDyedTips
    ? makeRamp(
        mixHex(hairTok.highlight, '#ffffff', 0.32),
        hairTok.highlight,
        shadeHex(hairTok.highlight, 0.78),
        shadeHex(hairTok.highlight, 0.52),
      )
    : null;
  // clipper-short hair (buzz cut, fade crops, stubble): reads as hair first, with the scalp showing through
  const stubble = makeRamp(
    mixHex(hairTok.base, skin.hi, 0.5),
    mixHex(hairTok.base, skin.base, 0.4),
    mixHex(hairTok.shadow, skin.sh, 0.3),
    skin.deep,
  );
  const stubbleSoft = makeRamp(
    skin.base,
    mixHex(skin.base, hairTok.shadow, 0.2),
    mixHex(skin.sh, hairTok.shadow, 0.24),
    skin.deep,
  );
  const brow =
    computeHexLuminance(hairTok.base) > 0.55
      ? shadeHex(hairTok.shadow, 0.72)
      : mixHex(hairTok.shadow, SD_SPRITE_OUTLINE, 0.35);
  const darkSkin = computeHexLuminance(skin.base) < 0.22;
  // warm rose-terracotta lips that sit on the skin tone instead of reading as a dark dot
  const lipTone = mixHex(skin.sh, darkSkin ? '#b0504a' : '#c2574f', 0.6);
  return {
    skin,
    hair,
    hairTip,
    stubble,
    stubbleSoft,
    beard: { ...hair, hi: mixHex(hair.base, skin.sh, 0.28) },
    shirt: makeRamp(kit.topRim, kit.topMain, kit.topShade, kit.topDeep),
    shorts: makeRamp(kit.bottomRim, kit.bottomMain, kit.bottomShade, kit.bottomDeep),
    sock: makeRamp(kit.sockRim, kit.sockMain, kit.sockShade, kit.sockDeep),
    boot: makeRamp(kit.shoeRim, kit.shoeMain, kit.shoeShade, hueShiftDeepShade(kit.shoeMain, 0.4)),
    glove: makeRamp(kit.gloveRim, kit.gloveMain, kit.gloveShade, '#64748b'),
    accent: kit.topAccent,
    sockBand: kit.sockBand,
    numberColor: kit.jerseyNumberColor,
    gloveTrim: kit.gloveTrim,
    pupil: '#1f1820',
    catchlight: '#ffffff',
    iris: irisTone.iris,
    eyeGleam: irisTone.gleam,
    lash: '#1b1620',
    lipTone,
    mouthInside: '#7a2a30',
    teeth: '#f6e2cc',
    brow,
    hairTie: '#2d2a3e',
    isGk: kit.isGk,
    numberGlyph: SD_NUMBER_GLYPHS[(kit.jerseyNumberSeed - 1) % SD_NUMBER_GLYPHS.length],
  };
}

// ============================================================================
// 4. Public Pure Pixel Grid Bakers, Bounds & Deterministic Hashers
// ============================================================================

export interface PitchSpriteFrameBakeInput {
  readonly frameIndex: number;
  readonly appearance: PlayerAppearance;
  readonly kitPrimary: string;
  readonly kitSecondary: string;
  readonly isGk: boolean;
  readonly playerId?: string;
  readonly kitShorts?: string;
  /** Overrides for audits / visual sheets (default: face from the player id, beard from the appearance). */
  readonly faceShape?: SdFaceShape;
  readonly beardStyle?: SdBeardStyle;
  readonly faceMood?: SdFaceMood;
  /** v13.0 he wears the captain's armband. */
  readonly isCaptain?: boolean;
}

/**
 * v12.33 face silhouette from the height tier + a player-id hash: small players lean to a soft
 * oval, tall players to a strong jaw, with athletic faces common across every tier.
 */
export function resolveSdFaceShape(height: PlayerHeightTier, seed: string): SdFaceShape {
  const r = (hashString32(`face:${seed}`) % 1000) / 1000;
  const w =
    height === 'S' ? [0.5, 0.85] : height === 'M' ? [0.3, 0.75] : [0.15, 0.55];
  return r < w[0] ? 'oval_soft' : r < w[1] ? 'athletic' : 'strong_jaw';
}

export function resolveSdCharacterSpec(
  input: Omit<PitchSpriteFrameBakeInput, 'frameIndex'>,
): SdCharacterSpec {
  const tokens = getPlayerAppearanceVisualTokens(input.appearance);
  const seed = input.playerId ?? `${input.appearance.height}:${input.appearance.hairStyle}`;
  const kit = resolvePitchKitPalette(
    input.kitPrimary,
    input.kitSecondary,
    input.isGk,
    seed,
    input.kitShorts,
  );
  return {
    metrics: SD_TIER_METRICS[input.appearance.height],
    hairStyle: input.appearance.hairStyle,
    eyeStyle: input.appearance.eyeStyle,
    palette: buildSdPaintPalette(tokens, kit),
    faceShape: input.faceShape ?? resolveSdFaceShape(input.appearance.height, seed),
    // v12.34: facial hair comes from the player's appearance (real-player DB), never a sprite hash
    beardStyle: input.beardStyle ?? tokens.beardStyle,
    ...(input.isCaptain ? { captain: true } : null),
  };
}

function clampFrameIndex(frameIndex: number): number {
  return Math.max(0, Math.min(PITCH_SPRITE_FRAME_COUNT - 1, Math.floor(frameIndex)));
}

function poseForFrame(frameIndex: number): SdPose {
  const spec = PITCH_SPRITE_FRAMES[clampFrameIndex(frameIndex)];
  return SD_ACTION_POSES[spec.action][spec.localFrame];
}

/**
 * v12.50 8-direction sprites. The rig is a 3D skeleton, so every locomotion frame is also painted
 * turned toward / away from the broadcast camera: view 0 = the classic side strip (rows 0 right /
 * 1 left), 1 = three-quarter toward the camera (SE / mirrored SW), 2 = three-quarter away (NE / NW),
 * 3 = front (S), 4 = back (N). Sprite row = view * 2 + mirrored. Kicks, skills and tackles keep the
 * side strip (the read of the strike).
 */
export const PITCH_SPRITE_VIEW_COUNT = 5;
/**
 * Body yaw each view turns the action to (deg; 0 right, 90 facing the camera, -90 away). The side
 * strip itself is drawn at its own ~3/4 yaw; the views keep each frame's sway around these.
 */
export const PITCH_SPRITE_VIEW_TARGET_YAW: readonly number[] = [0, 62, -32, 90, -90];
/** Camera tilt per view (screen px per px of depth toward the lens; the side strip stays flat). */
export const PITCH_SPRITE_VIEW_ELEV: readonly number[] = [0, 0.26, 0.26, 0.32, 0.32];
export const PITCH_SPRITE_VIEW_ACTIONS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'idle',
  'walk_scan',
  'jog',
  'tempo_stride',
  'sprint',
  'chase_sprint',
  'jostle_sprint',
  'backpedal_track',
  'jockey_defend',
  'call_for_ball',
  'dribble_run',
  'dribble_sprint',
  'knock_on_sprint',
  'dribble_slow_stalk',
  'shield_scan',
  'stop_and_go_burst',
  'decel_plant_cut',
  'gk_ready',
  // v12.54 the keeper's rush / retreat and his walk / jog with the ball are locomotion too
  'gk_sprint_rush',
  'gk_backpedal_track',
  'gk_hold_walk_cradle',
  'gk_hold_jog_scan',
  // v13.0 the keeper across his line, and the solved gaits
  'gk_sidestep_shuffle',
  ...V13_GAITS,
]);
const VIEW_ACTION_FLAG = new Uint8Array(PITCH_SPRITE_ACTIONS.length);
PITCH_SPRITE_ACTIONS.forEach((a, i) => {
  VIEW_ACTION_FLAG[i] = PITCH_SPRITE_VIEW_ACTIONS.has(a) ? 1 : 0;
});

/** Mean body yaw of each action's frames (the side strip's own three-quarter angle). */
const ACTION_MEAN_YAW = new Map<PitchSpriteAction, number>();
function actionMeanYaw(action: PitchSpriteAction): number {
  const hit = ACTION_MEAN_YAW.get(action);
  if (hit !== undefined) return hit;
  const poses = SD_ACTION_POSES[action];
  const mean = poses.reduce((sum, p) => sum + p.yaw, 0) / Math.max(1, poses.length);
  ACTION_MEAN_YAW.set(action, mean);
  return mean;
}

/** The frame's pose turned into one of the 8-direction views (view 0 = the side strip pose). */
export function poseForFrameView(frameIndex: number, view: number): SdPose {
  const base = poseForFrame(frameIndex);
  if (view <= 0 || view >= PITCH_SPRITE_VIEW_COUNT) return base;
  const { action, localFrame } = PITCH_SPRITE_FRAMES[clampFrameIndex(frameIndex)];
  const off = PITCH_SPRITE_VIEW_TARGET_YAW[view] - actionMeanYaw(action);
  // v13.0 a gait's legs are solved again for the ground of each view
  const gait = resolveSdGaitViewPose(action, localFrame, view, off) ?? base;
  return { ...gait, yaw: base.yaw + off, headYaw: base.headYaw + off, elev: PITCH_SPRITE_VIEW_ELEV[view] };
}


/** Full render info (grid + grounded rig anchors) for audits & tests. */
export function bakePitchPlayerFrameInfo(input: PitchSpriteFrameBakeInput) {
  const basePose = poseForFrame(input.frameIndex);
  const pose = input.faceMood !== undefined ? { ...basePose, faceMood: input.faceMood } : basePose;
  return renderSdCharacterFrame(resolveSdCharacterSpec(input), pose);
}

export function bakePitchPlayerFrameGrid(input: PitchSpriteFrameBakeInput): PixelGrid {
  return bakePitchPlayerFrameInfo(input).grid;
}

export function bakePitchPlayerAllFrameGrids(
  input: Omit<PitchSpriteFrameBakeInput, 'frameIndex'>,
): PixelGrid[] {
  const spec = resolveSdCharacterSpec(input);
  const frames: PixelGrid[] = [];
  for (let i = 0; i < PITCH_SPRITE_FRAME_COUNT; i += 1) {
    frames.push(renderSdCharacterFrame(spec, poseForFrame(i)).grid);
  }
  return frames;
}

export interface ClubhousePlayerFrameBakeInput extends Omit<PitchSpriteFrameBakeInput, 'frameIndex'> {
  /** Training-bib colour (focus / role / POTM marker) painted over the shirt on the torso. */
  readonly bib?: string | null;
}

/**
 * v12.38 clubhouse walk frame painted by the pitch rig: the very same 64x64 head, hair, beard, kit
 * and body the player has on the pitch, on a calm 4-frame walk in front / back / side view.
 */
export function bakeClubhousePlayerFrameGrid(
  input: ClubhousePlayerFrameBakeInput,
  view: SdClubhouseView,
  frameIdx: number,
): PixelGrid {
  const spec = resolveSdCharacterSpec(input);
  const poses = SD_CLUBHOUSE_WALK_POSES[view];
  const k = ((Math.floor(frameIdx) % poses.length) + poses.length) % poses.length;
  const info = renderSdCharacterFrame(spec, poses[k]);
  if (input.bib) paintTrainingBib(info, spec.palette.shirt, input.bib);
  return info.grid;
}

/** Repaints the shirt tones inside the torso box with a bib ramp (sleeves keep the kit colour). */
function paintTrainingBib(info: SdFrameRenderInfo, shirt: SdRamp, bib: string): void {
  const tones = new Map<string, string>([
    [shirt.hi, shadeHex(bib, 1.22)],
    [shirt.base, bib],
    [shirt.sh, shadeHex(bib, 0.78)],
    [shirt.deep, shadeHex(bib, 0.58)],
  ]);
  const an = info.anchors;
  const cx = Math.round(an.torsoCenter.x);
  const y0 = Math.round(an.neck.y) + 2;
  const y1 = Math.round(an.pelvis.y) - 1;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = cx - 5; x <= cx + 5; x += 1) {
      const c = info.grid.get(x, y);
      const t = c ? tones.get(c) : undefined;
      if (t) info.grid.set(x, y, t);
    }
  }
}

export interface PixelGridBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly pixelCount: number;
  readonly outlineCount: number;
}

export function computePixelGridBounds(grid: PixelGrid): PixelGridBounds {
  let minX = grid.w;
  let maxX = -1;
  let minY = grid.h;
  let maxY = -1;
  let pixelCount = 0;
  let outlineCount = 0;

  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const col = grid.get(x, y);
      if (!col) continue;
      pixelCount += 1;
      if (col === PITCH_SPRITE_OUTLINE) outlineCount += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  return { minX, maxX, minY, maxY, pixelCount, outlineCount };
}

export function hashPixelGrid(grid: PixelGrid): number {
  let h = 2166136261;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      const col = grid.get(x, y) ?? '';
      for (let i = 0; i < col.length; i += 1) {
        h ^= col.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      h ^= (x * 31 + y * 17) & 0xff;
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}

// ============================================================================
// 6. 2832x112 Offscreen Strip Prebaking & Live-Sub-Safe playerId Cache Manager
// ============================================================================

export interface PitchSpriteStripCanvas {
  width: number;
  height: number;
  getContext(contextId: '2d'): CanvasRenderingContext2D | null;
}

export interface PitchSpriteBakeRequest {
  readonly playerId: string;
  readonly kitPrimary: string;
  readonly kitSecondary: string;
  readonly isGk: boolean;
  readonly kitShorts?: string;
  readonly appearance?: PlayerAppearance;
  readonly player?: AppearanceInputPlayer;
  /** v13.0 he wears the captain's armband. */
  readonly isCaptain?: boolean;
}

export interface PitchSpriteFrameSource {
  readonly canvas: PitchSpriteStripCanvas | ImageBitmap;
  readonly sx: number;
  readonly sy: number;
  /** v15.1 the picture is only this part of the right-facing cell (absent = a whole cell at sx, sy) ... */
  readonly box?: PitchSpriteCellBox;
  /** ... resized to this many screen pixels per art pixel (absent = 1) ... */
  readonly scale?: number;
  /** ... and is drawn mirrored for the man who faces left */
  readonly mirrored?: boolean;
}

/** v15.1 draws a baked cell so that the whole cell would fill (dx, dy, dw, dh), wherever it is kept. */
export function drawPitchSpriteSource(ctx: CanvasRenderingContext2D, src: PitchSpriteFrameSource, dx: number, dy: number, dw: number, dh: number): void {
  const cell = PITCH_SPRITE_ART_CELL;
  const image = src.canvas as unknown as CanvasImageSource;
  const { box } = src;
  if (!box) {
    ctx.drawImage(image, src.sx, src.sy, cell, cell, dx, dy, dw, dh);
    return;
  }
  // the box is in the picture's own pixels: the cell as large as the picture was made
  const size = Math.round(cell * (src.scale ?? 1));
  const kx = dw / size;
  const ky = dh / size;
  const top = dy + box.y * ky;
  if (!src.mirrored) {
    ctx.drawImage(image, 0, 0, box.w, box.h, dx + box.x * kx, top, box.w * kx, box.h * ky);
    return;
  }
  const right = dx + (size - box.x) * kx;
  ctx.translate(right, top);
  ctx.scale(-1, 1);
  ctx.drawImage(image, 0, 0, box.w, box.h, 0, 0, box.w * kx, box.h * ky);
  ctx.scale(-1, 1);
  ctx.translate(-right, -top);
}

export interface BakedPitchSpriteEntry {
  readonly cacheKey: string;
  readonly playerId: string;
  readonly appearance: PlayerAppearance;
  readonly heightTier: PlayerHeightTier;
  readonly kit: PitchKitPalette;
  readonly canvas: PitchSpriteStripCanvas | null;
  /** Every frame grid (reading it bakes any frame a lazy entry has not baked yet). */
  readonly frameGrids: readonly PixelGrid[];
  /** v12.38 lazy strips: bakes one frame into the strip on first use (no-op once baked). */
  readonly ensureFrame?: (frameIndex: number) => void;
  /**
   * v12.38.1 lazy entries keep one small canvas per action (allocated on that action's first frame)
   * instead of one 11904px strip; this maps a frame + facing row to its canvas and source x/y.
   */
  readonly frameSource?: (frameIndex: number, row: number) => PitchSpriteFrameSource | null;
  readonly isFrameBaked?: (frameIndex: number) => boolean;
}

export function makePitchSpriteCacheKey(
  playerId: string,
  kitPrimary: string,
  kitSecondary: string,
  isGk: boolean,
  kitShorts?: string,
): string {
  return kitShorts
    ? `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}|${kitShorts}`
    : `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}`;
}

export { packPitchStripColor } from './pitchSpriteCellPack';

interface StripFlushScratch {
  readonly image: ImageData;
  readonly words: Uint32Array;
}

function createStripFlushScratch(ctx: CanvasRenderingContext2D): StripFlushScratch | null {
  if (typeof ctx.createImageData !== 'function' || typeof ctx.putImageData !== 'function') return null;
  const image = ctx.createImageData(PITCH_SPRITE_ART_CELL, PITCH_SPRITE_ART_CELL * 2);
  if (!image || !image.data || !image.data.buffer) return null;
  return { image, words: new Uint32Array(image.data.buffer) };
}

/** Writes one frame column of the strip: row 0 faces right, row 1 is the pre-mirrored left-facing copy. */
function flushHeroCellToStrip(
  ctx: CanvasRenderingContext2D,
  frame: HeroFrame,
  destX: number,
  scratch: StripFlushScratch | null,
): void {
  const n = PITCH_SPRITE_ART_CELL;
  if (scratch) {
    // Zero baked flat foot shadows inside sprite strip (unified 42° world shadow pass handles shadows)
    scratch.words.fill(0);
    packHeroCell(frame.pixels, scratch.words, n);
    ctx.putImageData(scratch.image, destX, 0);
    return;
  }
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; ) {
      const col = frame.pixels[y * n + x];
      let run = 1;
      while (x + run < n && frame.pixels[y * n + x + run] === col) run += 1;
      if (col >= 0) {
        ctx.fillStyle = `#${col.toString(16).padStart(6, '0')}`;
        ctx.fillRect(destX + x, y, run, 1);
        ctx.fillRect(destX + n - x - run, n + y, run, 1);
      }
      x += run;
    }
  }
}

function defaultCreateStripCanvas(
  w: number,
  h: number,
): PitchSpriteStripCanvas | null {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h) as unknown as PitchSpriteStripCanvas;
  }
  return null;
}

/** Cycles every player needs from the first second of a half: stand, jog, sprint (keepers: set stance). */
export const PITCH_SPRITE_ESSENTIAL_ACTIONS: readonly PitchSpriteAction[] = [
  'idle',
  'jog',
  'sprint',
  'gk_ready',
  // v12.45 the keeper's line shuffle is part of his standing set (keepers only)
  'gk_sidestep_shuffle',
];
/** Essential cycles that only a keeper's strip carries. */
const PITCH_SPRITE_GK_ONLY_ESSENTIALS: readonly PitchSpriteAction[] = ['gk_ready', 'gk_sidestep_shuffle'];
/**
 * v12.45 the 35 actions of the v12.45 motion library are never streamed by the background baker:
 * each segment is baked on demand only (`ensureFrame` / the per-frame `beginRenderFrame` budget), so a
 * player's strip costs the same memory as before unless he actually plays those bodies.
 */
export const PITCH_SPRITE_ON_DEMAND_ACTIONS: readonly PitchSpriteAction[] = PITCH_SPRITE_ACTIONS.slice(
  PITCH_SPRITE_ACTIONS.indexOf('gk_sidestep_shuffle'),
);
/**
 * v12.44 gait loops baked in the background right after the essential cycles (never in the kick-off
 * prewarm, so the first paint costs exactly what it did with 30 actions).
 */
export const PITCH_SPRITE_PRIORITY_GAITS: readonly PitchSpriteAction[] = [
  'dribble_run',
  'chase_sprint',
  'dribble_sprint',
  'knock_on_sprint',
];

function buildSpriteBakeOrder(isGk: boolean): Uint16Array {
  const order: number[] = [];
  const seen = new Uint8Array(PITCH_SPRITE_FRAME_COUNT);
  const push = (f: number) => {
    if (seen[f] === 0) {
      seen[f] = 1;
      order.push(f);
    }
  };
  for (const action of PITCH_SPRITE_ESSENTIAL_ACTIONS) {
    if (PITCH_SPRITE_GK_ONLY_ESSENTIALS.includes(action) && !isGk) continue;
    const spec = PITCH_SPRITE_ACTION_SPECS[action];
    for (let i = 0; i < spec.frameCount; i += 1) push(spec.startFrame + i);
  }
  // v12.44 the gait loops every outfielder runs in the first minutes come next in the background
  // bake (dribble / knock-on / ball-glued / chase), before the one-shot bodies
  if (!isGk) {
    for (const action of PITCH_SPRITE_PRIORITY_GAITS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      for (let i = 0; i < spec.frameCount; i += 1) push(spec.startFrame + i);
    }
  }
  for (let f = 0; f < PITCH_SPRITE_FRAME_COUNT; f += 1) {
    if (!PITCH_SPRITE_ON_DEMAND_ACTIONS.includes(PITCH_SPRITE_FRAMES[f].action)) push(f);
  }
  return Uint16Array.from(order);
}

const SPRITE_BAKE_ORDER_OUTFIELD = buildSpriteBakeOrder(false);
const SPRITE_BAKE_ORDER_GK = buildSpriteBakeOrder(true);
const SPRITE_ESSENTIAL_FRAME_COUNT_OUTFIELD = ['idle', 'jog', 'sprint'].reduce(
  (n, a) => n + PITCH_SPRITE_ACTION_SPECS[a as PitchSpriteAction].frameCount,
  0,
);
const SPRITE_ESSENTIAL_FRAME_COUNT_GK =
  SPRITE_ESSENTIAL_FRAME_COUNT_OUTFIELD +
  PITCH_SPRITE_ACTION_SPECS.gk_ready.frameCount +
  PITCH_SPRITE_ACTION_SPECS.gk_sidestep_shuffle.frameCount;
/** v12.45 frames the background baker streams for one strip (the on-demand library excluded). */
export const PITCH_SPRITE_BACKGROUND_FRAME_COUNT = SPRITE_BAKE_ORDER_OUTFIELD.length;
const IN_BAKE_ORDER_OUTFIELD = new Uint8Array(PITCH_SPRITE_FRAME_COUNT);
for (const f of SPRITE_BAKE_ORDER_OUTFIELD) IN_BAKE_ORDER_OUTFIELD[f] = 1;
const IN_BAKE_ORDER_GK = new Uint8Array(PITCH_SPRITE_FRAME_COUNT);
for (const f of SPRITE_BAKE_ORDER_GK) IN_BAKE_ORDER_GK[f] = 1;

function spriteBakeNowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

interface SpriteStripSurface {
  readonly canvas: PitchSpriteStripCanvas;
  readonly ctx: CanvasRenderingContext2D | null;
}

/** v15.1 one baked cell on its own: the painter's cut-out picture, or a whole cell the main thread had to paint. */
interface SpriteCellPicture {
  readonly st: SpriteStripBakeState;
  readonly slot: number;
  readonly canvas: PitchSpriteStripCanvas | ImageBitmap;
  readonly box: PitchSpriteCellBox | undefined;
  /** screen pixels per art pixel of the picture, and the size it was asked for (another one now: it is out of date) */
  readonly scale: number;
  readonly madeFor: number;
  readonly bytes: number;
}

function releaseCellPicture(p: SpriteCellPicture): void {
  if ('close' in p.canvas) p.canvas.close();
  else releaseStripSurface({ canvas: p.canvas, ctx: null });
}

interface SpriteStripBakeState {
  readonly spec: SdCharacterSpec;
  /** Eager entries keep their grids; v12.45 lazy entries never retain them (canvas only). */
  readonly grids: PixelGrid[];
  readonly baked: Uint8Array;
  readonly order: Uint16Array;
  readonly inOrder: Uint8Array;
  /** Frames of `order` baked so far (the background baker's progress). */
  orderBaked: number;
  readonly essentialCount: number;
  /** Eager entries: the whole 11904x128 strip. */
  readonly strip: SpriteStripSurface | null;
  /** Lazy entries: one canvas per action (undefined = not allocated yet, null = no canvas support). */
  readonly segments: (SpriteStripSurface | null | undefined)[] | null;
  /** v12.50 lazy entries: the 8-direction views (views 1..4) of the locomotion actions, on demand. */
  readonly viewSegments: (SpriteStripSurface | null | undefined)[] | null;
  readonly viewBaked: Uint8Array | null;
  /** v15.1 lazy entries with a painter at work: one small picture per cell (frame * views + view). */
  readonly pictures: Map<number, SpriteCellPicture>;
  bakedCount: number;
  cursor: number;
  /** v14.0.1 the strip's number at the bake worker, and whether its spec has been sent there. */
  readonly id: number;
  registered: boolean;
  /** v14.0.1 cells handed to the worker (frame * views + view) and segments asked for ahead of their frames. */
  readonly sent: Uint8Array;
  readonly asked: Uint8Array;
  /** v14.0.1 the segments asked for whose cells have not all gone out yet, by segment. */
  readonly open: Map<number, UrgentSegment>;
  /** v14.0.1 how far the worker's background feed has walked `order`. */
  feedCursor: number;
  dropped: boolean;
  /** v14.0.1 what he was last drawn with: held for a picture or two while a missing frame is on its way. */
  lastSource: PitchSpriteFrameSource | null;
  /** v14.0.1 since when (ms) he has been held on it (0 = he is not). */
  heldSince: number;
}

/**
 * v14.0.1 cells per message to a bake worker, and messages out to it at a time: enough that it has work for a
 * whole drawn picture (its answers are only read between two), few enough that an urgent cell never queues long.
 */
const BAKE_WORKER_BATCH = 4;
const BAKE_WORKER_MIN_BATCHES = 4;
const BAKE_WORKER_MAX_BATCHES = 24;
/** v14.0.1 cells of the background order handed out per drawn picture (storing them costs the main thread a little). */
const BACKGROUND_CELLS_PER_PICTURE = 12;
/** v14.0.1 about how long one frame of an action stays on screen (ms): when the next ones will be needed. */
const SEGMENT_FRAME_MS = 70;
/** v14.0.1 with the workers up the main thread leaves a missing frame to them (v15.1 altogether, unless it is late). */
const OFF_THREAD_ON_DEMAND_MS = 0;
/** v14.0.1 a player keeps his last drawn frame this long (ms) before the main thread steps in within the full budget. */
const HOLD_LAST_FRAME_MS = 80;
/**
 * v15.1 what the baked figures of a match may take up (bytes): some ten seconds of play. The ones drawn longest
 * ago are let go and painted again when they are next needed. Before, every pose ever shown was kept, with its
 * margins and its mirrored copy: over a gigabyte by the end of a half.
 */
const PICTURE_BYTES_MAX = 112 * 1024 * 1024;
/** v15.1 an action nobody has shown for this long (ms) is no longer painted to its end. */
const SEGMENT_FORGOTTEN_MS = 400;

/** v14.0.1 an action that has begun, in one view: its frames from the drawn one on, wanted one after the other. */
interface UrgentSegment {
  readonly st: SpriteStripBakeState;
  readonly key: number;
  readonly startFrame: number;
  readonly frameCount: number;
  /** the frame last drawn of it, how far past that the order has got, and when it was last on screen (ms) */
  from: number;
  next: number;
  wantedAt: number;
}

/**
 * v15.1 how far ahead of the frame on screen an action is painted, and in which order: the even frames before the ones
 * between them, so a short run of missing ones only halves his steps. It used to be the whole action in every view he
 * turned through, and more than half of it was never shown.
 */
const SEGMENT_LOOK_AHEAD: readonly number[] = [0, 2, 1, 4, 3, 5];

/** What is on screen now before what was, its next frames before the later ones. */
function urgentRank(seg: UrgentSegment): number {
  return seg.wantedAt - seg.next * (SEGMENT_FRAME_MS / 2);
}

/** Action index (into PITCH_SPRITE_ACTIONS) and local frame of every global frame index. */
// v13.0 16-bit: the library has more than 255 actions
const FRAME_ACTION_INDEX = new Uint16Array(PITCH_SPRITE_FRAME_COUNT);
const FRAME_LOCAL_INDEX = new Uint8Array(PITCH_SPRITE_FRAME_COUNT);
PITCH_SPRITE_ACTIONS.forEach((action, ai) => {
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  for (let i = 0; i < spec.frameCount; i += 1) {
    FRAME_ACTION_INDEX[spec.startFrame + i] = ai;
    FRAME_LOCAL_INDEX[spec.startFrame + i] = i;
  }
});

function releaseStripSurface(surface: SpriteStripSurface | null | undefined): void {
  if (!surface) return;
  surface.canvas.width = 0;
  surface.canvas.height = 0;
}

/** Throwaway figures drawn while the browser idles, so the kick-off squad does not pay for the painter's first runs. */
const IDLE_WARM_UP_FIGURES = 16;
const WARM_UP_HEIGHTS: readonly PlayerHeightTier[] = ['S', 'M', 'L'];
let idleWarmUpStarted = false;

/**
 * v13.0 the first figures a browser session draws cost several times the later ones (cold code). Once, in
 * idle time and one at a time, a few are drawn and thrown away. Without `requestIdleCallback`: nothing.
 */
export function warmSpritePainterWhenIdle(): void {
  if (idleWarmUpStarted || typeof window === 'undefined' || typeof window.requestIdleCallback !== 'function') return;
  idleWarmUpStarted = true;
  let n = 0;
  const step = () => {
    if (n === 0) warmPitchSpriteBakeWorkers();
    const spec = resolveSdCharacterSpec({
      appearance: makePlayerAppearance(WARM_UP_HEIGHTS[n % 3], (((n * 2) % 6) + 1) as PlayerSkinTone, 'short_neat', 'dark_brown', 'normal'),
      kitPrimary: '#334155',
      kitSecondary: '#e2e8f0',
      isGk: n % 8 === 7,
      playerId: 'warm-up',
    });
    const stand = n % 8 === 7 ? PITCH_SPRITE_ACTION_SPECS.gk_ready : PITCH_SPRITE_ACTION_SPECS.idle;
    renderHeroFrame(spec, poseForFrame(stand.startFrame));
    n += 1;
    if (n < IDLE_WARM_UP_FIGURES) window.requestIdleCallback(step);
  };
  window.requestIdleCallback(step);
}

/**
 * Per-player SD sprite strips keyed by playerId + kit (live-sub safe).
 * v12.38 instant start: with `lazy: true` a strip is allocated empty and frames are baked on first draw
 * (`drawBakedPitchSpriteFrame` → `ensureFrame`), by `prewarmEssentialSync` (the stand/jog/sprint cycles,
 * time-boxed) and by `stepBackgroundBake` (a few ms per animation frame). Without `lazy`, `getOrBake`
 * bakes the whole strip at once exactly as before.
 * v14.0.1 the background bake runs in a worker where there is one (the main thread only stores the finished
 * cells), and the first frame drawn of an action orders the rest of it ahead of time.
 */
export class PitchSpriteSheetCache {
  private readonly cache: Map<string, BakedPitchSpriteEntry>;
  private readonly states: Map<string, SpriteStripBakeState>;
  private readonly createCanvas: (
    w: number,
    h: number,
  ) => PitchSpriteStripCanvas | null;
  private readonly lazy: boolean;
  private scratch: StripFlushScratch | null | undefined;
  private roundRobin: number;
  /** Running average cost of one frame bake (ms), used to keep background slices inside budget. */
  private frameCostMs: number;
  /** v12.38.1 on-demand bake budget for the frame being drawn (Infinity until beginRenderFrame). */
  private onDemandBudgetMs: number;
  /** v14.0.1 what of it goes to a frame the workers are likely to bring in time anyway. */
  private softBudgetMs: number;
  private frameStartedAt: number;
  private onDemandSpentMs: number;
  /** v14.0.1 the bake worker (undefined = not opened yet, null = none: everything is painted here). */
  private port: PitchSpriteBakePort | null | undefined;
  private portReady: boolean;
  private batchesOut: number;
  /** Messages to keep out per worker: a drawn picture's worth of its work (measured as it goes). */
  private batchesWanted: number;
  private batchMs: number;
  private backgroundLeft: number;
  private urgent: UrgentSegment[];
  /** Buffers of cells already stored, sent back to be painted into again (no garbage while a match streams in). */
  private spareBuffers: ArrayBuffer[];
  private nextStripId: number;
  private readonly stripsById: Map<number, SpriteStripBakeState>;
  /** v15.1 every cell picture by how recently it was drawn (oldest first), and what they take up. */
  private readonly pictures: Set<SpriteCellPicture>;
  private pictureBytes: number;
  private readonly pictureBytesMax: number;
  /** v15.1 the workers send finished pictures: only the stand, jog and sprint cycles are painted ahead of time. */
  private takesPictures: boolean;
  /** v15.1 screen pixels per art pixel the workers make their pictures for (1 = the art itself). */
  private pictureScale: number;
  private readonly openBakePort: OpenPitchSpriteBakePort;

  constructor(options?: {
    createCanvas?: (w: number, h: number) => PitchSpriteStripCanvas | null;
    lazy?: boolean;
    openBakePort?: OpenPitchSpriteBakePort;
    pictureBytesMax?: number;
  }) {
    this.cache = new Map();
    this.states = new Map();
    this.createCanvas = options?.createCanvas ?? defaultCreateStripCanvas;
    this.lazy = options?.lazy === true;
    this.scratch = undefined;
    this.roundRobin = 0;
    this.frameCostMs = 1;
    this.onDemandBudgetMs = Number.POSITIVE_INFINITY;
    this.softBudgetMs = Number.POSITIVE_INFINITY;
    this.frameStartedAt = 0;
    this.onDemandSpentMs = 0;
    this.port = undefined;
    this.portReady = false;
    this.batchesOut = 0;
    this.batchesWanted = BAKE_WORKER_MIN_BATCHES;
    this.batchMs = 2;
    this.backgroundLeft = 0;
    this.urgent = [];
    this.spareBuffers = [];
    this.nextStripId = 1;
    this.stripsById = new Map();
    this.pictures = new Set();
    this.pictureBytes = 0;
    this.pictureBytesMax = options?.pictureBytesMax ?? PICTURE_BYTES_MAX;
    this.takesPictures = false;
    this.pictureScale = 1;
    this.openBakePort = options?.openBakePort ?? openPitchSpriteBakePort;
  }

  /**
   * v15.1 the size the figures are drawn at (screen pixels per art pixel). A half or quarter step is worked into the
   * pictures by the workers; the ones made for another size stay in use until their new ones are in.
   */
  public setDrawnScale(scale: number): void {
    const quarters = Math.round(scale * 4);
    const wanted = Math.abs(quarters / 4 - scale) < 1e-6 && quarters % 4 !== 0 ? quarters / 4 : 1;
    if (wanted === this.pictureScale) return;
    this.pictureScale = wanted;
    this.urgent = [];
    for (const st of this.states.values()) {
      st.sent.fill(0);
      st.asked.fill(0);
      st.open.clear();
      st.feedCursor = 0;
    }
  }

  /** v14.0.1 whether a worker is doing the painting. */
  public get isBakingOffThread(): boolean {
    return this.portReady;
  }

  private ensurePort(): void {
    if (this.port !== undefined || !this.lazy) return;
    this.port = this.openBakePort({
      onReady: () => {
        this.portReady = true;
        this.feedWorker();
      },
      onBaked: (cells, ms) => {
        this.batchesOut = Math.max(0, this.batchesOut - 1);
        this.batchMs = this.batchMs * 0.9 + Math.max(0.1, ms) * 0.1;
        for (const c of cells) {
          this.storeBakedCell(c);
          if (c.words) this.spareBuffers.push(c.words.buffer);
        }
        this.feedWorker();
      },
      onFail: () => {
        this.port = null;
        this.resetFeed();
        for (const st of this.states.values()) {
          st.sent.fill(0);
          st.asked.fill(0);
          st.open.clear();
        }
      },
    });
  }

  private resetFeed(): void {
    this.portReady = false;
    this.batchesOut = 0;
    this.urgent = [];
    this.spareBuffers = [];
  }

  private closePort(): void {
    this.port?.close();
    this.port = undefined;
    this.resetFeed();
  }

  /** The missing cell that will be on screen soonest: what is being drawn now first, its next frame before the later ones. */
  private nextUrgentCell(): { st: SpriteStripBakeState; slot: number } | null {
    const queue = this.urgent;
    // without pictures (no `createImageBitmap` in the worker) an action is still painted whole, into its own canvas
    const whole = !this.takesPictures;
    for (;;) {
      let at = -1;
      for (let i = queue.length - 1; i >= 0; i -= 1) {
        const seg = queue[i];
        const forgotten = !whole && this.frameStartedAt - seg.wantedAt > SEGMENT_FORGOTTEN_MS;
        if (seg.st.dropped || forgotten || (whole && seg.next >= seg.frameCount)) {
          if (forgotten) seg.st.asked[seg.key] = 0;
          seg.st.open.delete(seg.key);
          queue[i] = queue[queue.length - 1];
          queue.pop();
          if (at === queue.length) at = i;
          continue;
        }
        if (!whole && seg.next >= SEGMENT_LOOK_AHEAD.length) continue;
        if (at < 0 || urgentRank(seg) > urgentRank(queue[at])) at = i;
      }
      if (at < 0) return null;
      const seg = queue[at];
      const { st, key } = seg;
      const ahead = whole ? seg.next : SEGMENT_LOOK_AHEAD[seg.next];
      seg.next += 1;
      const slot = (seg.startFrame + ((seg.from + ahead) % seg.frameCount)) * PITCH_SPRITE_VIEW_COUNT + (key % PITCH_SPRITE_VIEW_COUNT);
      if (st.sent[slot] === 1 || this.isCellBaked(st, slot)) continue;
      st.sent[slot] = 1;
      return { st, slot };
    }
  }

  /** The next cell of the background order, round the squad, that is neither painted nor on its way. */
  private nextBackgroundCell(): { st: SpriteStripBakeState; slot: number } | null {
    if (this.backgroundLeft <= 0) return null;
    const states = Array.from(this.states.values());
    for (let k = 0; k < states.length; k += 1) {
      const st = states[this.roundRobin % states.length];
      this.roundRobin = (this.roundRobin + 1) % states.length;
      const upTo = this.takesPictures ? st.essentialCount : st.order.length;
      while (st.feedCursor < upTo) {
        const f = st.order[st.feedCursor];
        st.feedCursor += 1;
        const slot = f * PITCH_SPRITE_VIEW_COUNT;
        if (st.sent[slot] === 1 || this.isCellBaked(st, slot)) continue;
        st.sent[slot] = 1;
        this.backgroundLeft -= 1;
        return { st, slot };
      }
    }
    return null;
  }

  private isCellBaked(st: SpriteStripBakeState, slot: number): boolean {
    const picture = st.pictures.get(slot);
    if (picture) return picture.madeFor === this.pictureScale;
    const view = slot % PITCH_SPRITE_VIEW_COUNT;
    const f = (slot - view) / PITCH_SPRITE_VIEW_COUNT;
    return view === 0 ? st.baked[f] === 1 : st.viewBaked?.[f * (PITCH_SPRITE_VIEW_COUNT - 1) + (view - 1)] === 1;
  }

  /** Keeps the worker busy: the cells a drawn action is about to need, then the background order. */
  private feedWorker(): void {
    const port = this.port;
    if (!port || !this.portReady) return;
    while (this.batchesOut < this.batchesWanted * port.painters) {
      const jobs: PitchSpriteBakeJob[] = [];
      while (jobs.length < BAKE_WORKER_BATCH) {
        const cell = this.nextUrgentCell() ?? this.nextBackgroundCell();
        if (!cell) break;
        const { st, slot } = cell;
        if (!st.registered) {
          st.registered = true;
          port.post({ t: 'strip', strip: st.id, spec: st.spec });
        }
        const view = slot % PITCH_SPRITE_VIEW_COUNT;
        const f = (slot - view) / PITCH_SPRITE_VIEW_COUNT;
        jobs.push({ strip: st.id, slot, pose: view === 0 ? poseForFrame(f) : poseForFrameView(f, view) });
      }
      if (jobs.length === 0) return;
      this.batchesOut += 1;
      const spare = this.spareBuffers.splice(0, jobs.length);
      port.post({ t: 'bake', cell: PITCH_SPRITE_ART_CELL, scale: this.pictureScale, jobs, spare }, spare);
    }
  }

  /** One cell came back from the worker: into its segment, unless the main thread was quicker. */
  private storeBakedCell(cell: PitchSpriteBakedCell): void {
    const st = this.stripsById.get(cell.strip);
    if (!st || this.isCellBaked(st, cell.slot)) {
      cell.bitmap?.close();
      return;
    }
    const view = cell.slot % PITCH_SPRITE_VIEW_COUNT;
    const f = (cell.slot - view) / PITCH_SPRITE_VIEW_COUNT;
    if (cell.bitmap && cell.box) {
      this.takesPictures = true;
      const { scale = 1, box } = cell;
      this.keepPicture({ st, slot: cell.slot, canvas: cell.bitmap, box, scale, madeFor: scale, bytes: box.w * box.h * 4 });
      return;
    }
    const seg = view === 0 ? this.segmentFor(st, FRAME_ACTION_INDEX[f]) : this.viewSegmentFor(st, FRAME_ACTION_INDEX[f], view);
    const scratch = seg?.ctx ? this.flushScratch(seg.ctx) : null;
    if (!cell.words || !seg?.ctx || !scratch) {
      // a cell the worker could not make: the side strip is painted here, a view when it is next drawn
      if (view === 0) this.bakeFrame(st, f);
      return;
    }
    scratch.words.set(cell.words);
    seg.ctx.putImageData(scratch.image, FRAME_LOCAL_INDEX[f] * PITCH_SPRITE_ART_CELL, 0);
    if (view === 0) this.markBaked(st, f);
    else if (st.viewBaked) st.viewBaked[f * (PITCH_SPRITE_VIEW_COUNT - 1) + (view - 1)] = 1;
  }

  /** v15.1 a baked cell on its own; past what the figures may take up, the ones drawn longest ago go. */
  private keepPicture(p: SpriteCellPicture): void {
    const { st, slot } = p;
    const view = slot % PITCH_SPRITE_VIEW_COUNT;
    const f = (slot - view) / PITCH_SPRITE_VIEW_COUNT;
    const outdated = st.pictures.get(slot);
    if (outdated) this.dropPicture(outdated);
    st.pictures.set(slot, p);
    this.pictures.add(p);
    this.pictureBytes += p.bytes;
    if (view === 0) this.markBaked(st, f);
    else if (st.viewBaked) st.viewBaked[f * (PITCH_SPRITE_VIEW_COUNT - 1) + (view - 1)] = 1;
    for (const old of this.pictures) {
      if (this.pictureBytes <= this.pictureBytesMax || old === p) break;
      this.dropPicture(old);
    }
  }

  /** Lets a cell go: it is missing again, and its action is ordered anew when it is next drawn. */
  private dropPicture(p: SpriteCellPicture): void {
    const { st, slot } = p;
    const view = slot % PITCH_SPRITE_VIEW_COUNT;
    const f = (slot - view) / PITCH_SPRITE_VIEW_COUNT;
    this.pictures.delete(p);
    this.pictureBytes -= p.bytes;
    st.pictures.delete(slot);
    if (view === 0) {
      st.baked[f] = 0;
      st.bakedCount -= 1;
    } else if (st.viewBaked) st.viewBaked[f * (PITCH_SPRITE_VIEW_COUNT - 1) + (view - 1)] = 0;
    st.sent[slot] = 0;
    st.asked[FRAME_ACTION_INDEX[f] * PITCH_SPRITE_VIEW_COUNT + view] = 0;
    if (st.lastSource?.canvas === p.canvas) st.lastSource = null;
    releaseCellPicture(p);
  }

  /** The cell as it is drawn, where it is a picture of its own (null = it is not). */
  private pictureSource(st: SpriteStripBakeState, f: number, view: number, row: 0 | 1): PitchSpriteFrameSource | null {
    const p = st.pictures.get(f * PITCH_SPRITE_VIEW_COUNT + view);
    if (!p) return null;
    // drawn now: the last to be let go
    this.pictures.delete(p);
    this.pictures.add(p);
    return p.box
      ? { canvas: p.canvas, sx: 0, sy: 0, box: p.box, scale: p.scale, mirrored: row === 1 }
      : { canvas: p.canvas, sx: 0, sy: row * PITCH_SPRITE_ART_CELL };
  }

  /** v15.1 one cell painted here while the workers are up: a small canvas of its own, not a whole action's. */
  private paintPicture(st: SpriteStripBakeState, f: number, view: number): void {
    const canvas = this.createCanvas(PITCH_SPRITE_ART_CELL, PITCH_SPRITE_STRIP_H);
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    flushHeroCellToStrip(ctx, renderHeroFrame(st.spec, poseForFrameView(f, view)), 0, this.flushScratch(ctx));
    this.keepPicture({ st, slot: f * PITCH_SPRITE_VIEW_COUNT + view, canvas, box: undefined, scale: 1, madeFor: this.pictureScale, bytes: PITCH_SPRITE_ART_CELL * PITCH_SPRITE_STRIP_H * 4 });
  }

  /** v15.1 instead of a missing frame: itself in the size of before, or the one next to it in the same view, so his legs keep turning. */
  private nearestSource(st: SpriteStripBakeState, f: number, viewIn: number, row: 0 | 1): PitchSpriteFrameSource | null {
    const loops = VIEW_ACTION_FLAG[FRAME_ACTION_INDEX[f]] === 1;
    const view = loops && viewIn < PITCH_SPRITE_VIEW_COUNT ? viewIn : 0;
    const { startFrame, frameCount } = PITCH_SPRITE_ACTION_SPECS[PITCH_SPRITE_ACTIONS[FRAME_ACTION_INDEX[f]]];
    const local = FRAME_LOCAL_INDEX[f];
    for (const d of loops ? [0, -1, 1, -2, 2] : [0, -1]) {
      const at = local + d;
      if (!loops && at < 0) continue;
      const src = this.pictureSource(st, startFrame + ((at + frameCount) % frameCount), view, row);
      if (src) return src;
    }
    return null;
  }

  /** Whether he stays on his last drawn frame for this picture: the one wanted is missing and on its way. */
  private isHeld(st: SpriteStripBakeState, f: number, viewIn: number): boolean {
    const view = viewIn > 0 && viewIn < PITCH_SPRITE_VIEW_COUNT && VIEW_ACTION_FLAG[FRAME_ACTION_INDEX[f]] === 1 ? viewIn : 0;
    const open = st.open.size > 0 ? st.open.get(FRAME_ACTION_INDEX[f] * PITCH_SPRITE_VIEW_COUNT + view) : undefined;
    if (open) {
      open.wantedAt = this.frameStartedAt;
      if (open.from !== FRAME_LOCAL_INDEX[f]) {
        open.from = FRAME_LOCAL_INDEX[f];
        open.next = 0;
      }
    }
    if (this.isCellBaked(st, f * PITCH_SPRITE_VIEW_COUNT + view)) return false;
    const late = st.heldSince > 0 && this.frameStartedAt - st.heldSince >= HOLD_LAST_FRAME_MS;
    if (this.onDemandSpentMs < (late ? this.onDemandBudgetMs : this.softBudgetMs)) return false;
    this.askForSegment(st, f, view);
    if (st.heldSince === 0) st.heldSince = this.frameStartedAt;
    return true;
  }

  /** An action (in one view) has begun: its other frames are painted before their turn comes. */
  private askForSegment(st: SpriteStripBakeState, f: number, view: number): void {
    if (!this.portReady) return;
    const ai = FRAME_ACTION_INDEX[f];
    const key = ai * PITCH_SPRITE_VIEW_COUNT + view;
    if (st.asked[key] === 1) return;
    st.asked[key] = 1;
    const { startFrame, frameCount } = PITCH_SPRITE_ACTION_SPECS[PITCH_SPRITE_ACTIONS[ai]];
    const seg: UrgentSegment = { st, key, startFrame, frameCount, from: FRAME_LOCAL_INDEX[f], next: 0, wantedAt: spriteBakeNowMs() };
    st.open.set(key, seg);
    this.urgent.push(seg);
    this.feedWorker();
  }

  /**
   * v12.38.1: called once per drawn frame. Frames that are not baked yet are baked on demand until
   * `onDemandBudgetMs` is spent; past that, the nearest baked frame of the same action (else the
   * standing frame) is drawn for this one frame, so 22 players breaking into a run at the whistle
   * never stall the main thread. The background baker fills the rest within a second or two.
   * v14.0.1 with the bake workers up it is about one frame per picture, and a player whose frame is not in yet
   * keeps the one he was last drawn with until it is.
   */
  public beginRenderFrame(onDemandBudgetMs: number): void {
    this.onDemandBudgetMs = onDemandBudgetMs;
    this.softBudgetMs = Math.min(onDemandBudgetMs, OFF_THREAD_ON_DEMAND_MS);
    const now = spriteBakeNowMs();
    if (this.portReady) {
      const pictureMs = Math.min(200, now - this.frameStartedAt);
      const wanted = Math.min(BAKE_WORKER_MAX_BATCHES, Math.max(BAKE_WORKER_MIN_BATCHES, (pictureMs * 1.25) / this.batchMs));
      this.batchesWanted += (wanted - this.batchesWanted) * 0.2;
    }
    this.frameStartedAt = now;
    this.onDemandSpentMs = 0;
  }

  /** The frame to draw for `f`: baked now if the budget allows, else the closest baked stand-in. */
  private bakeOrStandIn(st: SpriteStripBakeState, f: number): number {
    if (st.baked[f] === 1) return f;
    if (this.onDemandSpentMs < this.onDemandBudgetMs) {
      const t = spriteBakeNowMs();
      this.bakeFrame(st, f);
      this.askForSegment(st, f, 0);
      this.onDemandSpentMs += spriteBakeNowMs() - t;
      return f;
    }
    this.askForSegment(st, f, 0);
    const spec = PITCH_SPRITE_ACTION_SPECS[PITCH_SPRITE_ACTIONS[FRAME_ACTION_INDEX[f]]];
    const local = FRAME_LOCAL_INDEX[f];
    for (let d = 1; d < spec.frameCount; d += 1) {
      const back = spec.startFrame + ((local - d + spec.frameCount) % spec.frameCount);
      if (st.baked[back] === 1) return back;
      const fwd = spec.startFrame + ((local + d) % spec.frameCount);
      if (st.baked[fwd] === 1) return fwd;
    }
    const stand = st.order === SPRITE_BAKE_ORDER_OUTFIELD
      ? PITCH_SPRITE_ACTION_SPECS.idle.startFrame
      : PITCH_SPRITE_ACTION_SPECS.gk_ready.startFrame;
    if (st.baked[stand] !== 1) this.bakeFrame(st, stand);
    return stand;
  }

  public get size(): number {
    return this.cache.size;
  }

  public get isLazy(): boolean {
    return this.lazy;
  }

  /** Frames still waiting for the background baker, over every cached strip. */
  public get pendingFrameCount(): number {
    let pending = 0;
    for (const st of this.states.values()) pending += st.order.length - st.orderBaked;
    return pending;
  }

  public has(cacheKey: string): boolean {
    return this.cache.has(cacheKey);
  }

  public get(cacheKey: string): BakedPitchSpriteEntry | undefined {
    return this.cache.get(cacheKey);
  }

  private flushScratch(ctx: CanvasRenderingContext2D): StripFlushScratch | null {
    if (this.scratch === undefined) this.scratch = createStripFlushScratch(ctx);
    return this.scratch;
  }

  private bakeFrame(st: SpriteStripBakeState, frameIndex: number): void {
    const f = clampFrameIndex(frameIndex);
    if (st.baked[f] === 1) return;
    if (this.portReady && !st.strip) {
      this.paintPicture(st, f, 0);
      return;
    }
    const frame = renderHeroFrame(st.spec, poseForFrame(f));
    if (st.strip) {
      if (st.strip.ctx) {
        flushHeroCellToStrip(st.strip.ctx, frame, f * PITCH_SPRITE_ART_CELL, this.flushScratch(st.strip.ctx));
      }
    } else if (st.segments) {
      const seg = this.segmentFor(st, FRAME_ACTION_INDEX[f]);
      if (seg?.ctx) {
        flushHeroCellToStrip(seg.ctx, frame, FRAME_LOCAL_INDEX[f] * PITCH_SPRITE_ART_CELL, this.flushScratch(seg.ctx));
      }
    }
    this.markBaked(st, f);
  }

  private markBaked(st: SpriteStripBakeState, f: number): void {
    st.baked[f] = 1;
    st.bakedCount += 1;
    if (st.inOrder[f] === 1) st.orderBaked += 1;
  }

  /**
   * v12.50 one of the 8-direction views of a locomotion frame: baked on demand inside the frame's
   * bake budget; past it (or on an eager strip) the caller draws the side strip for this frame.
   */
  private viewFrameSource(
    st: SpriteStripBakeState,
    f: number,
    view: number,
    mirror: 0 | 1,
  ): PitchSpriteFrameSource | null {
    const segs = st.viewSegments;
    const baked = st.viewBaked;
    if (!segs || !baked) return null;
    const ai = FRAME_ACTION_INDEX[f];
    if (VIEW_ACTION_FLAG[ai] !== 1) return null;
    const picture = this.pictureSource(st, f, view, mirror);
    if (picture) return picture;
    const bi = f * (PITCH_SPRITE_VIEW_COUNT - 1) + (view - 1);
    let seg: SpriteStripSurface | null | undefined = segs[ai * (PITCH_SPRITE_VIEW_COUNT - 1) + (view - 1)];
    if (baked[bi] !== 1) {
      if (this.onDemandSpentMs >= this.onDemandBudgetMs) {
        this.askForSegment(st, f, view);
        return null;
      }
      const t = spriteBakeNowMs();
      if (this.portReady) {
        this.paintPicture(st, f, view);
        this.askForSegment(st, f, view);
        this.onDemandSpentMs += spriteBakeNowMs() - t;
        return this.pictureSource(st, f, view, mirror);
      }
      seg = this.viewSegmentFor(st, ai, view);
      if (!seg?.ctx) return null;
      const frame = renderHeroFrame(st.spec, poseForFrameView(f, view));
      flushHeroCellToStrip(seg.ctx, frame, FRAME_LOCAL_INDEX[f] * PITCH_SPRITE_ART_CELL, this.flushScratch(seg.ctx));
      baked[bi] = 1;
      this.askForSegment(st, f, view);
      this.onDemandSpentMs += spriteBakeNowMs() - t;
    }
    if (!seg) return null;
    return { canvas: seg.canvas, sx: FRAME_LOCAL_INDEX[f] * PITCH_SPRITE_ART_CELL, sy: mirror * PITCH_SPRITE_ART_CELL };
  }

  /** A strip surface `frameCount` cells long (the two facing rows). */
  private createSegment(actionIndex: number): SpriteStripSurface | null {
    const frameCount = PITCH_SPRITE_ACTION_SPECS[PITCH_SPRITE_ACTIONS[actionIndex]].frameCount;
    const canvas = this.createCanvas(frameCount * PITCH_SPRITE_ART_CELL, PITCH_SPRITE_STRIP_H);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
  }

  /** The action's canvas in one of the turned views, allocated on first use. */
  private viewSegmentFor(st: SpriteStripBakeState, actionIndex: number, view: number): SpriteStripSurface | null {
    const segs = st.viewSegments;
    if (!segs) return null;
    const slot = actionIndex * (PITCH_SPRITE_VIEW_COUNT - 1) + (view - 1);
    const existing = segs[slot];
    if (existing !== undefined) return existing;
    const surface = this.createSegment(actionIndex);
    segs[slot] = surface;
    return surface;
  }

  /** The action's own small canvas (frameCount cells x 2 facing rows), allocated on first use. */
  private segmentFor(st: SpriteStripBakeState, actionIndex: number): SpriteStripSurface | null {
    const segments = st.segments;
    if (!segments) return null;
    const existing = segments[actionIndex];
    if (existing !== undefined) return existing;
    const surface = this.createSegment(actionIndex);
    segments[actionIndex] = surface;
    return surface;
  }

  private bakeAll(st: SpriteStripBakeState): void {
    for (let f = 0; f < PITCH_SPRITE_FRAME_COUNT; f += 1) this.bakeFrame(st, f);
  }

  /** Next frame in the strip's priority order that is not baked yet (-1 = strip complete). */
  private nextPending(st: SpriteStripBakeState): number {
    while (st.cursor < st.order.length && st.baked[st.order[st.cursor]] === 1) st.cursor += 1;
    return st.cursor < st.order.length ? st.order[st.cursor] : -1;
  }

  public getOrBake(request: PitchSpriteBakeRequest): BakedPitchSpriteEntry {
    const kitKey = makePitchSpriteCacheKey(
      request.playerId,
      request.kitPrimary,
      request.kitSecondary,
      request.isGk,
      request.kitShorts,
    );
    const cacheKey = request.isCaptain ? `${kitKey}|captain` : kitKey;
    const existing = this.cache.get(cacheKey);
    if (existing) return existing;

    const appearance =
      request.appearance ??
      resolvePlayerAppearance(
        request.player ?? {
          id: request.playerId,
          nationalityCode: 'GB',
          position: request.isGk ? 'GK' : 'MF',
        },
      );
    const kit = resolvePitchKitPalette(
      request.kitPrimary,
      request.kitSecondary,
      request.isGk,
      request.playerId,
      request.kitShorts,
    );
    const spec = resolveSdCharacterSpec({
      appearance,
      kitPrimary: request.kitPrimary,
      kitSecondary: request.kitSecondary,
      isGk: request.isGk,
      playerId: request.playerId,
      kitShorts: request.kitShorts,
      isCaptain: request.isCaptain,
    });

    // v12.38.1: a lazy entry allocates nothing here (each action gets its own small canvas on its first
    // frame); an eager entry keeps the single strip. A fresh canvas is already transparent, so it is
    // never cleared (that forced the whole 6MB backing store to be allocated and wiped up front).
    let strip: SpriteStripSurface | null = null;
    if (!this.lazy) {
      const canvas = this.createCanvas(PITCH_SPRITE_STRIP_W, PITCH_SPRITE_STRIP_H);
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.imageSmoothingEnabled = false;
        strip = { canvas, ctx };
      }
    }
    const segments: (SpriteStripSurface | null | undefined)[] | null = this.lazy
      ? Array.from<SpriteStripSurface | null | undefined>({ length: PITCH_SPRITE_ACTIONS.length })
      : null;

    const st: SpriteStripBakeState = {
      spec,
      grids: [] as PixelGrid[],
      baked: new Uint8Array(PITCH_SPRITE_FRAME_COUNT),
      order: request.isGk ? SPRITE_BAKE_ORDER_GK : SPRITE_BAKE_ORDER_OUTFIELD,
      inOrder: request.isGk ? IN_BAKE_ORDER_GK : IN_BAKE_ORDER_OUTFIELD,
      orderBaked: 0,
      essentialCount: request.isGk ? SPRITE_ESSENTIAL_FRAME_COUNT_GK : SPRITE_ESSENTIAL_FRAME_COUNT_OUTFIELD,
      strip,
      segments,
      viewSegments: this.lazy
        ? Array.from<SpriteStripSurface | null | undefined>({ length: PITCH_SPRITE_ACTIONS.length * (PITCH_SPRITE_VIEW_COUNT - 1) })
        : null,
      viewBaked: this.lazy ? new Uint8Array(PITCH_SPRITE_FRAME_COUNT * (PITCH_SPRITE_VIEW_COUNT - 1)) : null,
      pictures: new Map(),
      bakedCount: 0,
      cursor: 0,
      id: this.nextStripId,
      registered: false,
      sent: new Uint8Array(this.lazy ? PITCH_SPRITE_FRAME_COUNT * PITCH_SPRITE_VIEW_COUNT : 0),
      asked: new Uint8Array(this.lazy ? PITCH_SPRITE_ACTIONS.length * PITCH_SPRITE_VIEW_COUNT : 0),
      open: new Map(),
      feedCursor: 0,
      dropped: false,
      lastSource: null,
      heldSince: 0,
    };
    this.nextStripId += 1;
    const bakeFrame = (frameIndex: number) => this.bakeFrame(st, frameIndex);
    const bakeAll = () => this.bakeAll(st);
    const entry: BakedPitchSpriteEntry = {
      cacheKey,
      playerId: request.playerId,
      appearance,
      heightTier: appearance.height,
      kit,
      canvas: strip ? strip.canvas : null,
      get frameGrids(): readonly PixelGrid[] {
        bakeAll();
        if (st.strip && st.grids.length > 0) return st.grids;
        // v12.45 grids are not retained as frames are baked, so they are painted again for the caller (tests /
        // tools); v15.0 an eager strip makes them once, when they are first asked for
        const grids = Array.from({ length: PITCH_SPRITE_FRAME_COUNT }, (_, f) =>
          heroFrameGrid(renderHeroFrame(st.spec, poseForFrame(f))),
        );
        if (st.strip) st.grids.push(...grids);
        return grids;
      },
      ensureFrame: bakeFrame,
      isFrameBaked: (frameIndex: number) => st.baked[clampFrameIndex(frameIndex)] === 1,
      frameSource: (frameIndex: number, rowIn: number): PitchSpriteFrameSource | null => {
        const row = (rowIn & 1) as 0 | 1;
        const view = rowIn >> 1;
        const wanted = clampFrameIndex(frameIndex);
        if (this.portReady && st.lastSource && this.isHeld(st, wanted, view)) {
          const near = this.nearestSource(st, wanted, view, row);
          if (!near) return st.lastSource;
          st.heldSince = 0;
          st.lastSource = near;
          return near;
        }
        st.heldSince = 0;
        const viewSrc = view > 0 && view < PITCH_SPRITE_VIEW_COUNT ? this.viewFrameSource(st, wanted, view, row) : null;
        if (viewSrc) {
          st.lastSource = viewSrc;
          return viewSrc;
        }
        const f = this.bakeOrStandIn(st, wanted);
        if (st.strip) return { canvas: st.strip.canvas, sx: f * PITCH_SPRITE_ART_CELL, sy: row * PITCH_SPRITE_ART_CELL };
        const picture = this.pictureSource(st, f, 0, row);
        if (picture) {
          st.lastSource = picture;
          return picture;
        }
        const seg = this.segmentFor(st, FRAME_ACTION_INDEX[f]);
        st.lastSource = seg ? { canvas: seg.canvas, sx: FRAME_LOCAL_INDEX[f] * PITCH_SPRITE_ART_CELL, sy: row * PITCH_SPRITE_ART_CELL } : null;
        return st.lastSource;
      },
    };
    this.cache.set(cacheKey, entry);
    this.states.set(cacheKey, st);
    this.stripsById.set(st.id, st);
    if (!this.lazy) this.bakeAll(st);
    return entry;
  }

  public prewarmSquad(requests: readonly PitchSpriteBakeRequest[]): void {
    for (let i = 0; i < requests.length; i += 1) {
      this.getOrBake(requests[i]);
    }
  }

  /**
   * Kick-off prewarm: the standing frame of every requested player (keepers: their set stance) is baked
   * unconditionally, then the stand / jog / sprint cycles round-robin until `budgetMs` is spent.
   * Returns the number of frames baked.
   */
  public prewarmEssentialSync(
    requests?: readonly PitchSpriteBakeRequest[],
    budgetMs = 35,
  ): number {
    const t0 = spriteBakeNowMs();
    const keys = requests
      ? requests.map((r) => this.getOrBake(r).cacheKey)
      : Array.from(this.states.keys());
    const states = keys
      .map((k) => this.states.get(k))
      .filter((st): st is SpriteStripBakeState => st !== undefined);
    let baked = 0;
    for (const st of states) {
      const before = st.bakedCount;
      this.bakeFrame(st, PITCH_SPRITE_ACTION_SPECS.idle.startFrame);
      if (st.order !== SPRITE_BAKE_ORDER_OUTFIELD) this.bakeFrame(st, PITCH_SPRITE_ACTION_SPECS.gk_ready.startFrame);
      baked += st.bakedCount - before;
    }
    let progressed = true;
    while (progressed && spriteBakeNowMs() - t0 < budgetMs) {
      progressed = false;
      for (const st of states) {
        if (st.cursor >= st.essentialCount) continue;
        const f = this.nextPending(st);
        if (f < 0 || st.cursor >= st.essentialCount) continue;
        this.bakeFrame(st, f);
        baked += 1;
        progressed = true;
        if (spriteBakeNowMs() - t0 >= budgetMs) break;
      }
    }
    return baked;
  }

  /**
   * One background slice (call once per animation frame): bakes pending frames round-robin across the
   * squad, essential cycles first, until `budgetMs` is spent (always at least one frame).
   * Returns the frames still pending (0 = every strip complete).
   * v14.0.1 with the bake worker up, nothing is painted here: this only keeps it fed.
   */
  public stepBackgroundBake(budgetMs = 4): number {
    const states = Array.from(this.states.values());
    if (states.length === 0) return 0;
    this.ensurePort();
    if (this.portReady) {
      this.backgroundLeft = BACKGROUND_CELLS_PER_PICTURE;
      this.feedWorker();
      if (!this.takesPictures) return this.pendingFrameCount;
      // standing, jogging and sprinting are ordered: the rest is painted as it is played
      let left = 0;
      for (const st of states) left += Math.max(0, st.essentialCount - st.feedCursor);
      return left;
    }
    const t0 = spriteBakeNowMs();
    let idle = 0;
    let bakedHere = 0;
    while (idle < states.length) {
      const st = states[this.roundRobin % states.length];
      this.roundRobin = (this.roundRobin + 1) % states.length;
      const f = this.nextPending(st);
      if (f < 0) {
        idle += 1;
        continue;
      }
      idle = 0;
      // v12.38.1: stop before a frame that would overrun the slice (the first frame always goes)
      const spent = spriteBakeNowMs() - t0;
      if (bakedHere > 0 && spent + this.frameCostMs > budgetMs) break;
      const fs = spriteBakeNowMs();
      this.bakeFrame(st, f);
      this.frameCostMs = this.frameCostMs * 0.8 + (spriteBakeNowMs() - fs) * 0.2;
      bakedHere += 1;
      if (spriteBakeNowMs() - t0 >= budgetMs) break;
    }
    return this.pendingFrameCount;
  }

  public delete(cacheKey: string): boolean {
    const entry = this.cache.get(cacheKey);
    if (!entry) return false;
    const st = this.states.get(cacheKey);
    if (st) {
      this.releaseSurfaces(st);
      st.dropped = true;
      this.stripsById.delete(st.id);
      if (st.registered) this.port?.post({ t: 'drop', strip: st.id });
    }
    this.states.delete(cacheKey);
    return this.cache.delete(cacheKey);
  }

  private releaseSurfaces(st: SpriteStripBakeState): void {
    releaseStripSurface(st.strip);
    if (st.segments) for (const seg of st.segments) releaseStripSurface(seg);
    // v12.61: the 8-direction view canvases are released too (they were left for the GC before)
    if (st.viewSegments) for (const seg of st.viewSegments) releaseStripSurface(seg);
    for (const p of st.pictures.values()) {
      this.pictures.delete(p);
      this.pictureBytes -= p.bytes;
      releaseCellPicture(p);
    }
    st.pictures.clear();
  }

  public dispose(): void {
    for (const st of this.states.values()) {
      this.releaseSurfaces(st);
      st.dropped = true;
    }
    this.closePort();
    this.stripsById.clear();
    this.cache.clear();
    this.states.clear();
    this.roundRobin = 0;
  }
}

/**
 * Where a baked frame lives (strip or per-action canvas), baking it first if the background baker has
 * not reached it yet (v12.38 on-demand bake). null = no canvas support (tests / SSR).
 */
export function resolvePitchSpriteFrameSource(
  entry: BakedPitchSpriteEntry,
  frameIndex: number,
  row: number,
): PitchSpriteFrameSource | null {
  const f = Math.max(0, Math.min(PITCH_SPRITE_FRAME_COUNT - 1, Math.floor(frameIndex)));
  if (entry.frameSource) return entry.frameSource(f, row);
  entry.ensureFrame?.(f);
  if (!entry.canvas) return null;
  // an eager strip has the side views only
  return { canvas: entry.canvas, sx: f * PITCH_SPRITE_ART_CELL, sy: (row & 1) * PITCH_SPRITE_ART_CELL };
}

/**
 * v13.0 half-step sizes: figures already resampled to their device size.
 * v14.0.1 kept by how recently they were drawn (two figures on the pitch never push each other out any more),
 * as many as fit the memory below and never fewer than the 64 of before.
 */
const HALF_STEP_MIN_FIGURES = 64;
const HALF_STEP_MAX_FIGURES = 256;
const HALF_STEP_POOL_BYTES = 16 * 1024 * 1024;
const halfStepFigures = new Map<number, HTMLCanvasElement>();
const halfStepSourceIds = new WeakMap<object, number>();
let halfStepSourceSeq = 0;
let halfStepWork: HTMLCanvasElement | null = null;

/** How many resampled figures of `size` x `size` device px the pool keeps. */
export function resolveHalfStepPoolCapacity(size: number): number {
  return Math.max(HALF_STEP_MIN_FIGURES, Math.min(HALF_STEP_MAX_FIGURES, Math.floor(HALF_STEP_POOL_BYTES / (size * size * 4))));
}

/** Frees the half-step pool (the pitch unmounts). */
export function releaseHalfStepSpritePool(): void {
  for (const canvas of halfStepFigures.values()) canvas.width = 0;
  halfStepFigures.clear();
  if (halfStepWork) halfStepWork.width = 0;
  halfStepWork = null;
}

/**
 * v13.0 one figure at a half-step size (1.5, 2.5 device px per art pixel): blown up a whole number of
 * times and then halved exactly, so every art pixel is the same width (a plain nearest draw makes them
 * one and two pixels wide in turns). v15.0 a quarter step (1.25, 2.25) goes up to the next whole size and is
 * eased down from there: only the seams between art pixels are blended, for a seventh of the pixels touched.
 */
function resolveHalfStepFrame(src: PitchSpriteFrameSource, deviceScale: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const out = Math.round(PITCH_SPRITE_ART_CELL * deviceScale);
  // keyed by the strip cell itself, so a stand-in frame is never kept under the name of the real one
  let id = halfStepSourceIds.get(src.canvas);
  if (id === undefined) {
    halfStepSourceSeq += 1;
    id = halfStepSourceSeq;
    halfStepSourceIds.set(src.canvas, id);
  }
  const cell = (src.sx / PITCH_SPRITE_ART_CELL) * 2 + (src.mirrored ? 1 : src.sy / PITCH_SPRITE_ART_CELL);
  const key = (id * 8192 + cell) * 64 + Math.round(deviceScale * 4);
  const kept = halfStepFigures.get(key);
  if (kept) {
    halfStepFigures.delete(key);
    halfStepFigures.set(key, kept);
    return kept;
  }
  const quarter = Math.round(deviceScale * 4) % 2 === 1;
  const work = PITCH_SPRITE_ART_CELL * (quarter ? Math.ceil(deviceScale) : Math.round(deviceScale * 2));
  if (!halfStepWork) halfStepWork = document.createElement('canvas');
  if (halfStepWork.width !== work) {
    halfStepWork.width = work;
    halfStepWork.height = work;
  }
  const wctx = halfStepWork.getContext('2d');
  if (!wctx) return null;
  // the figure drawn longest ago gives up its canvas
  let canvas: HTMLCanvasElement | null = null;
  const capacity = resolveHalfStepPoolCapacity(out);
  for (const [oldKey, old] of halfStepFigures) {
    if (halfStepFigures.size < capacity) break;
    halfStepFigures.delete(oldKey);
    if (canvas) canvas.width = 0;
    canvas = old;
  }
  if (!canvas) canvas = document.createElement('canvas');
  if (canvas.width !== out) {
    canvas.width = out;
    canvas.height = out;
  }
  const octx = canvas.getContext('2d');
  if (!octx) return null;
  wctx.imageSmoothingEnabled = false;
  wctx.clearRect(0, 0, work, work);
  drawPitchSpriteSource(wctx, src, 0, 0, work, work);
  octx.imageSmoothingEnabled = true;
  octx.clearRect(0, 0, out, out);
  octx.drawImage(halfStepWork, 0, 0, work, work, 0, 0, out, out);
  halfStepFigures.set(key, canvas);
  return canvas;
}

/** v13.0 `deviceRatio` is the canvas backing ratio: the figure's corner lands on a whole device pixel. */
export function drawBakedPitchSpriteFrame(
  ctx: CanvasRenderingContext2D,
  entry: BakedPitchSpriteEntry,
  frameIndex: number,
  row: number,
  footX: number,
  footY: number,
  scale = 1,
  deviceRatio = 1,
): boolean {
  const src = resolvePitchSpriteFrameSource(entry, frameIndex, row);
  if (!src) return false;
  const device = scale * deviceRatio;
  const dw = Math.round(PITCH_SPRITE_CELL_W * device) / deviceRatio;
  const dh = Math.round(PITCH_SPRITE_CELL_H * device) / deviceRatio;
  const dx = Math.round((footX - PITCH_SPRITE_CENTER_X * scale) * deviceRatio) / deviceRatio;
  const dy = Math.round((footY - PITCH_SPRITE_FOOT_Y * scale) * deviceRatio) / deviceRatio;

  ctx.imageSmoothingEnabled = false;
  // device pixels per art pixel: whole, or a half or quarter step
  const quarters = (device / PITCH_SPRITE_ART_SCALE) * 4;
  if (src.scale !== undefined && src.scale !== 1) {
    // resized by the painter already: laid down pixel for pixel, eased only while the size of the figures changes
    ctx.imageSmoothingEnabled = Math.abs(src.scale * 4 - quarters) > 1e-6;
    drawPitchSpriteSource(ctx, src, dx, dy, dw, dh);
    ctx.imageSmoothingEnabled = false;
    return true;
  }
  if (Math.abs(quarters - Math.round(quarters)) < 1e-6 && Math.round(quarters) % 4 !== 0) {
    const ready = resolveHalfStepFrame(src, Math.round(quarters) / 4);
    if (ready) {
      ctx.drawImage(ready, 0, 0, ready.width, ready.height, dx, dy, dw, dh);
      return true;
    }
  }
  drawPitchSpriteSource(ctx, src, dx, dy, dw, dh);
  return true;
}

/**
 * v12.55 redraws a glove-sized patch (a 5x5 plus, cell px around `cx, cy`) of this frame on top of
 * whatever was drawn since - the held ball - so the near glove wraps over the ball it holds.
 */
export function drawBakedPitchSpriteGlovePatch(
  ctx: CanvasRenderingContext2D,
  entry: BakedPitchSpriteEntry,
  frameIndex: number,
  row: number,
  footX: number,
  footY: number,
  scale: number,
  cx: number,
  cy: number,
  deviceRatio = 1,
): boolean {
  if (!resolvePitchSpriteFrameSource(entry, frameIndex, row)) return false;
  const dx = Math.round((footX - PITCH_SPRITE_CENTER_X * scale) * deviceRatio) / deviceRatio;
  const dy = Math.round((footY - PITCH_SPRITE_FOOT_Y * scale) * deviceRatio) / deviceRatio;
  const px = (v: number) => Math.round(v * scale * deviceRatio) / deviceRatio;
  ctx.save();
  ctx.beginPath();
  // plus-shaped clip in whole sprite pixels: the round glove, not the shirt at the square's corners
  ctx.rect(dx + px(cx - 2), dy + px(cy - 1), px(5), px(3));
  ctx.rect(dx + px(cx - 1), dy + px(cy - 2), px(3), px(5));
  ctx.clip();
  drawBakedPitchSpriteFrame(ctx, entry, frameIndex, row, footX, footY, scale, deviceRatio);
  ctx.restore();
  return true;
}

/**
 * v12.38.1 render-only airborne lift in sprite pixels per local frame. A 64px cell caps how high a
 * baked jump can rise, so the flight frames of a header / volley / celebration leap / GK dive are
 * also lifted on screen above the foot ring (which stays on the turf and reads as the shadow).
 * Purely visual: the match simulation never reads it, so 1x/2x/4x stay deterministic.
 */
/**
 * Authored on the hand-made key poses. v12.45 inserts spline in-betweens into the older 6-key
 * strips (SD_KEY_INBETWEENS), so the table is expanded onto the final strips below: a key keeps its
 * lift, an in-between takes the rounded midpoint of its two keys.
 */
const SCREEN_LIFT_KEYS: Readonly<Partial<Record<PitchSpriteAction, readonly number[]>>> = {
  header_jump: [0, 2, 5, 7, 6, 3, 1, 0],
  volley_kick: [0, 1, 3, 4, 3, 1, 0, 0],
  celebrate: [0, 2, 5, 4, 1, 0, 3, 0],
  gk_dive: [0, 1, 3, 4, 4, 2, 0, 0],
  // v12.44 the knock-down is a real leap; the diving tap-in only skims the turf (micro lift)
  knockdown_header: [0, 2, 5, 4, 2, 0],
  diving_tap_in: [0, 1, 2, 2, 0, 0],
  // v12.45 keeper leaps, the bicycle scissors (widest lift), the flying header, the cushion hop
  gk_high_claim: [0, 1, 3, 5, 6, 4, 2, 0],
  gk_punch_clear: [0, 1, 3, 5, 5, 3, 1, 0],
  shot_scissors_volley: [0, 1, 3, 5, 7, 8, 7, 5, 2, 0],
  shot_bicycle_kick: [0, 1, 3, 6, 8, 9, 8, 5, 2, 0],
  gk_dive_catch: [0, 1, 2, 4, 4, 3, 1, 0, 0, 0],
  shot_diving_header: [0, 1, 3, 4, 4, 2, 0, 0],
  trap_header_cushion: [0, 1, 2, 2, 1, 0, 0, 0],
  // v12.47 the trip is a short skim off the turf, the flick and the wall jump real (small) leaps
  foul_trip_fall: [0, 0, 1, 2, 2, 1, 0, 0],
  near_post_flick_header: [0, 2, 4, 3, 1, 0],
  wall_jump_block: [0, 0, 3, 5, 2, 0],
  // v12.54 the keeper's split hop and the backward spring to tip it over
  gk_split_step_set: [0, 1, 2, 0, 0, 0],
  gk_tip_over_bar: [0, 1, 3, 5, 5, 4, 2, 0],
  // v12.59 the skip over a sliding leg: a real little hop
  mastery_tackle_hurdle: [0, 2, 4, 2, 0, 0],
  // v13.0 the real leaps of the second library
  ...V13_SCREEN_LIFT,
};

function expandKeyedLift(action: PitchSpriteAction, keys: readonly number[]): readonly number[] {
  const ins = SD_KEY_INBETWEENS[action];
  if (!ins) return keys;
  const out: number[] = [];
  for (let k = 0; k < keys.length; k += 1) {
    out.push(keys[k]);
    if (ins.includes(k)) out.push(Math.round((keys[k] + keys[Math.min(keys.length - 1, k + 1)]) / 2));
  }
  return out;
}

export const PITCH_ACTION_SCREEN_LIFT: Readonly<Partial<Record<PitchSpriteAction, readonly number[]>>> = (() => {
  const out: Partial<Record<PitchSpriteAction, readonly number[]>> = {};
  for (const [action, keys] of Object.entries(SCREEN_LIFT_KEYS) as [PitchSpriteAction, readonly number[]][]) {
    out[action] = expandKeyedLift(action, keys);
  }
  return out;
})();

const FRAME_SCREEN_LIFT = new Uint8Array(PITCH_SPRITE_FRAME_COUNT);
for (const action of PITCH_SPRITE_ACTIONS) {
  const lifts = PITCH_ACTION_SCREEN_LIFT[action];
  if (!lifts) continue;
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  for (let i = 0; i < spec.frameCount; i += 1) FRAME_SCREEN_LIFT[spec.startFrame + i] = lifts[i] ?? 0;
}

/** Extra on-screen lift (sprite px, multiply by the draw scale) of a global sprite frame. */
export function resolvePitchSpriteScreenLift(frameIndex: number): number {
  const f = Math.floor(frameIndex);
  return f >= 0 && f < PITCH_SPRITE_FRAME_COUNT ? FRAME_SCREEN_LIFT[f] : 0;
}

const FRAME_SOLE_LIFT: Float32Array = (() => {
  const out = new Float32Array(PITCH_SPRITE_FRAME_COUNT);
  for (const action of PITCH_SPRITE_ACTIONS) {
    const start = PITCH_SPRITE_ACTION_SPECS[action].startFrame;
    SD_ACTION_POSES[action].forEach((pose, i) => {
      out[start + i] = Math.max(0, pose.air ?? 0) + FRAME_SCREEN_LIFT[start + i];
    });
  }
  return out;
})();

/** v13.0 how high (sprite px) his boots are off the turf on a frame: what parts him from his shadow. */
export function resolvePitchSpriteSoleLiftPx(frameIndex: number): number {
  const f = Math.floor(frameIndex);
  return f >= 0 && f < PITCH_SPRITE_FRAME_COUNT ? FRAME_SOLE_LIFT[f] : 0;
}

/** Sprite-pixel height of the head centre above the foot line on a frame (incl. its screen lift). */
export function resolvePitchSpriteHeadLiftPx(frameIndex: number): number {
  const f = Math.max(0, Math.min(PITCH_SPRITE_FRAME_COUNT - 1, Math.floor(frameIndex)));
  const head = PITCH_SPRITE_FRAMES[f].headAnchor;
  return PITCH_SPRITE_FOOT_Y - (REFERENCE_HEAD.y + head.dy) + FRAME_SCREEN_LIFT[f];
}

/**
 * v12.38.1 frame-synced action FX: one cue fires when its local frame is entered, so the dust,
 * rings and sprays land on the plant / strike / take-off / landing poses instead of the first
 * frame of the action. Render-only (the simulation never reads it) and skipped at 4x.
 */
export interface PitchActionKeyframeFx {
  readonly frame: number;
  readonly kind: PitchFxKind;
  readonly count?: number;
  readonly sizeMult?: number;
  readonly ttl?: number;
  /** Offset along the facing direction (pitch units; negative = behind). */
  readonly ahead?: number;
  /** Effect angle relative to the facing direction (radians, PI = backwards). */
  readonly turn?: number;
  /** Fixed effect height (pitch z units). */
  readonly z?: number;
  /** Spawn at the sprite's head height on that frame (header contact). */
  readonly atHead?: boolean;
  /** Skipped for an action that struck a shot (the shot strike burst already draws it). */
  readonly skipOnShot?: boolean;
  /** Fires only on the first pass of a looping action. */
  readonly once?: boolean;
  /** Fires only while the player moves at least this fast (v12.52: metres / s on the 105 x 68 m pitch). */
  readonly minSpeed?: number;
  /** v12.45 render-only hitstop held once on this frame (seconds; skipped at 4x). */
  readonly hitstopSec?: number;
  /**
   * v12.54 decorative flourish (speed lines, the wind-slice, micro dust): drawn at 1x only. 2x keeps the
   * plant dust and turf at the pool's half rate, 4x draws no action FX at all.
   */
  readonly only1x?: boolean;
  /** v12.54 colour override for this cue (the sky speed line, the chase's dirt). */
  readonly color?: string;
}

/** v12.54 a keyframe cue is drawn at this playback speed (1x full, 2x restrained, 4x none). */
export function isKeyframeFxCueShownAtSpeed(cue: PitchActionKeyframeFx, speedMult: 1 | 2 | 4): boolean {
  if (speedMult === 4) return false;
  return !(cue.only1x && speedMult !== 1);
}

/** v12.45 the one strike hitstop of the bicycle scissors and the flying header. */
export const PITCH_STRIKE_HITSTOP_SEC = 0.036;

/** v12.52 metres / s a sprinter must hold before the silhouette afterimage trails him (only the genuinely quick reach it). */
export const PITCH_SPRINT_AFTERIMAGE_MIN_MS = 11.2;
/** v12.52 the runner's own top speed (metres / s) must also be this high: a slow player boosted for a moment gets no trail. */
export const PITCH_SPRINT_AFTERIMAGE_TOP_MIN_MS = 10.9;
/** v12.54 the knock-on's own sleek afterimage: only an explosive runner (PAC 84+) flat out at 11.5 m/s. */
export const PITCH_KNOCK_ON_AFTERIMAGE_MIN_MS = 11.5;
export const PITCH_KNOCK_ON_AFTERIMAGE_MIN_PAC = 84;
/** v12.54 the knock-on silhouette: a pale sky tint and a shorter life than the sprint trail (sleeker). */
export const PITCH_KNOCK_ON_AFTERIMAGE_TINT = '#e0f2fe';

export type PitchSprintAfterimageKind = 'none' | 'sprint' | 'knock_on';

/**
 * v12.54 which silhouette trail (if any) a running player leaves. The knock-on has its own: PAC 84+ and
 * 11.5 m/s or nothing; the other explosive gaits keep the v12.52 rule (11.2 m/s and a 10.9 m/s top
 * speed). Speeds in metres / s, `pac` from resolveAttrPac. Render-only.
 */
export function resolveSprintAfterimageKind(
  action: PitchSpriteAction,
  speedMs: number,
  topSpeedMs: number,
  pac: number,
  sprintFactor: number,
): PitchSprintAfterimageKind {
  if (sprintFactor <= 0.88) return 'none';
  if (action === 'knock_on_sprint') {
    return speedMs >= PITCH_KNOCK_ON_AFTERIMAGE_MIN_MS && pac >= PITCH_KNOCK_ON_AFTERIMAGE_MIN_PAC ? 'knock_on' : 'none';
  }
  if (
    action !== 'sprint' &&
    action !== 'chase_sprint' &&
    action !== 'dribble_sprint' &&
    action !== 'stop_and_go_burst'
  ) {
    return 'none';
  }
  return topSpeedMs >= PITCH_SPRINT_AFTERIMAGE_TOP_MIN_MS && speedMs >= PITCH_SPRINT_AFTERIMAGE_MIN_MS ? 'sprint' : 'none';
}

/**
 * v12.54 the elite passer's zip (PAS 85+ ground ball / through ball in flight): a thin sky-white streak
 * along the ball's path and, at 1x, flecks of turf it skims up. 2x keeps a fainter streak only, 4x none.
 */
export interface PitchZipPassTrailStyle {
  readonly coreAlpha: number;
  readonly glowAlpha: number;
  readonly turfFlecks: boolean;
}
export const PITCH_ZIP_TRAIL_CORE_RGB = '224, 242, 254';
export const PITCH_ZIP_TRAIL_GLOW_RGB = '125, 211, 252';
export const PITCH_ZIP_TRAIL_TURF_RGB = '74, 140, 62';

export function resolveZipPassTrailStyle(
  ball: Pick<BallState, 'zipPass' | 'ownerIdx' | 'flightType' | 'flightProgress'>,
  speedMult: 1 | 2 | 4,
): PitchZipPassTrailStyle | null {
  if (speedMult === 4 || !ball.zipPass || ball.ownerIdx !== null) return null;
  if (ball.flightType !== 'ground_pass' && ball.flightType !== 'through_ball') return null;
  if (ball.flightProgress >= 1) return null;
  return speedMult === 1
    ? { coreAlpha: 0.55, glowAlpha: 0.22, turfFlecks: true }
    : { coreAlpha: 0.36, glowAlpha: 0, turfFlecks: false };
}

/**
 * v12.59 the pass's own trail, drawn along its path while it is in flight: the kill pass (a through ball
 * or a line-breaker) a gold-white streak with a glint at its head, the elite passer's zip the sky-white
 * one (v12.54), the first-time pass a short pale one. 1x full (glow, flecks, glint), 2x the core streak
 * only (crisp), 4x none. `tailPoints` = how many of the newest trail points it covers (0 = all).
 */
export type PitchPassTrailKind = 'kill' | 'zip' | 'one_touch';
export interface PitchPassTrailStyle {
  readonly kind: PitchPassTrailKind;
  readonly coreRgb: string;
  readonly glowRgb: string;
  readonly coreAlpha: number;
  readonly glowAlpha: number;
  readonly turfFlecks: boolean;
  readonly tipGlint: boolean;
  readonly tailPoints: number;
}
export const PITCH_KILL_TRAIL_CORE_RGB = '254, 249, 195';
export const PITCH_KILL_TRAIL_GLOW_RGB = '250, 204, 21';
export const PITCH_ONE_TOUCH_TRAIL_RGB = '226, 232, 240';

export function resolvePassTrailStyle(
  ball: Pick<BallState, 'zipPass' | 'killPass' | 'oneTouchPass' | 'ownerIdx' | 'flightType' | 'flightProgress'>,
  speedMult: 1 | 2 | 4,
): PitchPassTrailStyle | null {
  if (speedMult === 4 || ball.ownerIdx !== null || ball.flightProgress >= 1) return null;
  const lofted = ball.flightType === 'long_switch';
  if (ball.flightType !== 'ground_pass' && ball.flightType !== 'through_ball' && !lofted) return null;
  const full = speedMult === 1;
  if (ball.killPass) {
    return {
      kind: 'kill',
      coreRgb: PITCH_KILL_TRAIL_CORE_RGB,
      glowRgb: PITCH_KILL_TRAIL_GLOW_RGB,
      coreAlpha: full ? 0.62 : 0.44,
      glowAlpha: full ? 0.26 : 0,
      turfFlecks: full && !lofted,
      tipGlint: full,
      tailPoints: 0,
    };
  }
  if (ball.zipPass && !lofted) {
    const zip = resolveZipPassTrailStyle(ball, speedMult);
    if (zip) {
      return {
        kind: 'zip',
        coreRgb: PITCH_ZIP_TRAIL_CORE_RGB,
        glowRgb: PITCH_ZIP_TRAIL_GLOW_RGB,
        coreAlpha: zip.coreAlpha,
        glowAlpha: zip.glowAlpha,
        turfFlecks: zip.turfFlecks,
        tipGlint: false,
        tailPoints: 0,
      };
    }
  }
  if (ball.oneTouchPass && !lofted) {
    return {
      kind: 'one_touch',
      coreRgb: PITCH_ONE_TOUCH_TRAIL_RGB,
      glowRgb: PITCH_ONE_TOUCH_TRAIL_RGB,
      coreAlpha: full ? 0.42 : 0.3,
      glowAlpha: 0,
      turfFlecks: false,
      tipGlint: false,
      tailPoints: 7,
    };
  }
  return null;
}

/**
 * v12.59 the curl ribbon: the screen path of a curled shot as a tapered band - a hair at its tail, its
 * full width at the ball - offset to the outside of the bend, so the swerve itself is what is drawn.
 * Returns the band's two edges (left / right of travel) and the bend sign (+1 bending left, -1 right).
 */
export function buildCurlRibbonEdges(
  points: readonly { readonly x: number; readonly y: number }[],
  maxHalfWidth: number,
): { left: { x: number; y: number }[]; right: { x: number; y: number }[]; bend: number } {
  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];
  const n = points.length;
  if (n < 2) return { left, right, bend: 0 };
  // which way it bends: the turn of the path from its first chord to its last
  const a0 = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
  const a1 = Math.atan2(points[n - 1].y - points[n - 2].y, points[n - 1].x - points[n - 2].x);
  let turn = a1 - a0;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const bend = Math.abs(turn) < 1e-3 ? 0 : turn > 0 ? 1 : -1;
  for (let i = 0; i < n; i += 1) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.max(1e-6, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const t = n === 1 ? 1 : i / (n - 1);
    const w = maxHalfWidth * (0.12 + 0.88 * t * t);
    // the band leans to the outside of the bend (the side the ball is swerving away from)
    const lean = -bend * w * 0.35;
    left.push({ x: points[i].x + nx * (w + lean), y: points[i].y + ny * (w + lean) });
    right.push({ x: points[i].x - nx * (w - lean), y: points[i].y - ny * (w - lean) });
  }
  return { left, right, bend };
}

/** v12.59 a trail point on screen: where the ball was drawn (lifted) and the grass under it. */
export interface PitchScreenTrailPoint {
  readonly x: number;
  readonly y: number;
  readonly groundY: number;
  /** the segment from the point before is broken (a jump in the path: not drawn) */
  readonly gap?: boolean;
}

/** v12.59 draws a pass trail (kill / zip / first-time) along screen points, newest last. */
export function drawPassTrail(
  ctx: CanvasRenderingContext2D,
  pts: readonly PitchScreenTrailPoint[],
  style: PitchPassTrailStyle,
  pixelScale: number,
): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  const first = style.tailPoints > 0 ? Math.max(1, pts.length - style.tailPoints) : 1;
  for (let i = first; i < pts.length; i += 1) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    if (p1.gap) continue;
    const frac = (i - first + 1) / (pts.length - first + 1);
    if (style.glowAlpha > 0) {
      ctx.strokeStyle = `rgba(${style.glowRgb}, ${(frac * style.glowAlpha).toFixed(2)})`;
      ctx.lineWidth = Math.max(1.4, 3.0 * frac * pixelScale);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(${style.coreRgb}, ${(frac * style.coreAlpha).toFixed(2)})`;
    ctx.lineWidth = Math.max(1, 1.2 * frac * pixelScale);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    if (style.turfFlecks && i % 2 === 0) {
      const fleck = Math.max(1, Math.round(1.2 * pixelScale));
      ctx.fillStyle = `rgba(${PITCH_ZIP_TRAIL_TURF_RGB}, ${(frac * 0.7).toFixed(2)})`;
      ctx.fillRect(Math.round(p0.x), Math.round(p0.groundY + fleck), fleck, fleck);
    }
  }
  if (style.tipGlint) {
    const tip = pts[pts.length - 1];
    const arm = Math.max(2, Math.round(2.4 * pixelScale));
    const bar = Math.max(1, Math.round(0.9 * pixelScale));
    ctx.fillStyle = `rgba(${style.coreRgb}, 0.8)`;
    ctx.fillRect(Math.round(tip.x - arm), Math.round(tip.y), arm * 2 + bar, bar);
    ctx.fillRect(Math.round(tip.x), Math.round(tip.y - arm), bar, arm * 2 + bar);
  }
  ctx.restore();
}

/**
 * v12.59 draws the curl ribbon of a curled shot along screen points (newest last, no gaps): the tapered
 * band, its bright inner edge and - at 1x (`full`) - a few glints along it.
 */
export function drawCurlRibbon(
  ctx: CanvasRenderingContext2D,
  pts: readonly { readonly x: number; readonly y: number }[],
  primaryRgb: string,
  secondaryRgb: string,
  pixelScale: number,
  full: boolean,
): void {
  const ribbon = buildCurlRibbonEdges(pts, 2.4 * pixelScale);
  const m = ribbon.left.length;
  if (m < 2) return;
  ctx.save();
  for (let i = 1; i < m; i += 1) {
    const frac = i / m;
    ctx.fillStyle = `rgba(${primaryRgb}, ${(0.12 + frac * 0.5).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(ribbon.left[i - 1].x, ribbon.left[i - 1].y);
    ctx.lineTo(ribbon.left[i].x, ribbon.left[i].y);
    ctx.lineTo(ribbon.right[i].x, ribbon.right[i].y);
    ctx.lineTo(ribbon.right[i - 1].x, ribbon.right[i - 1].y);
    ctx.closePath();
    ctx.fill();
  }
  // the inner edge of the bend: the bright line the eye follows
  const inner = ribbon.bend >= 0 ? ribbon.left : ribbon.right;
  ctx.lineCap = 'round';
  for (let i = 1; i < m; i += 1) {
    const frac = i / m;
    ctx.strokeStyle = `rgba(${secondaryRgb}, ${(frac * (full ? 0.78 : 0.6)).toFixed(2)})`;
    ctx.lineWidth = Math.max(1, 1.1 * pixelScale);
    ctx.beginPath();
    ctx.moveTo(inner[i - 1].x, inner[i - 1].y);
    ctx.lineTo(inner[i].x, inner[i].y);
    ctx.stroke();
  }
  if (full) {
    const glint = Math.max(1, Math.round(1.2 * pixelScale));
    ctx.fillStyle = 'rgb(255, 255, 255)';
    for (let i = m - 1; i > 0; i -= 4) {
      ctx.globalAlpha = (i / m) * 0.85;
      ctx.fillRect(Math.round(pts[i].x - glint / 2), Math.round(pts[i].y - glint / 2), glint, glint);
    }
  }
  ctx.restore();
}

/** v12.52 push-off dust when a player bursts into a sprint from a walk or jog (metres / s before / after). */
export const PITCH_SPRINT_START_FROM_MS = 4.5;
export const PITCH_SPRINT_START_TO_MS = 6.5;

const BEHIND = Math.PI;

/**
 * Authored on the hand-made key poses (the frame field is a key index); expanded onto the v12.45
 * strips with sdKeyToFrame so every cue still lands on the plant / strike / take-off / landing pose.
 */
const KEYFRAME_FX_KEYS: Readonly<Partial<Record<PitchSpriteAction, readonly PitchActionKeyframeFx[]>>> = {
  // foot-plant dust on both contact squashes; v12.54 the back foot flicks turf off its toe at every
  // kick-off, white speed lines at full tilt and a sky line on the flight frame (1x only)
  sprint: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
    { frame: 5, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
    { frame: 3, kind: 'turf_spray', count: 3, ahead: -0.004, sizeMult: 0.8, minSpeed: 7.5 },
    { frame: 7, kind: 'turf_spray', count: 3, ahead: -0.004, sizeMult: 0.8, minSpeed: 7.5 },
    { frame: 3, kind: 'speed_lines', count: 2, minSpeed: 10.2 },
    { frame: 0, kind: 'speed_lines', count: 1, minSpeed: 10.2, color: '#7dd3fc', only1x: true },
  ],
  dribble_run: [
    { frame: 1, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
    { frame: 5, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
  ],
  // v12.44 knock-on: hard plant dust on both landings, a streak once he is flying after it; v12.54 the
  // touch that pushes it on bursts the turf, and at 1x the air splits in a twin wind-slice behind him
  knock_on_sprint: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND, ahead: -0.003 },
    { frame: 5, kind: 'dust_burst', count: 3, turn: BEHIND, ahead: -0.003 },
    { frame: 0, kind: 'turf_spray', count: 5, ahead: 0.003, sizeMult: 1.1, minSpeed: 7.0 },
    { frame: 4, kind: 'turf_spray', count: 5, ahead: 0.003, sizeMult: 1.1, minSpeed: 7.0 },
    { frame: 3, kind: 'speed_lines', count: 2, minSpeed: 9.8 },
    { frame: 2, kind: 'speed_lines', count: 1, turn: 0.2, minSpeed: 9.8, only1x: true },
    { frame: 2, kind: 'speed_lines', count: 1, turn: -0.2, minSpeed: 9.8, only1x: true },
  ],
  // v12.44 ball-glued run at pace: lighter dust, a faint streak only on a real burst; v12.54 every touch
  // on the ball (frames 0 / 4) nicks a sharp spark of turf, with a pinch of micro dust at 1x
  dribble_sprint: [
    { frame: 1, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
    { frame: 5, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
    { frame: 0, kind: 'turf_spray', count: 2, ahead: 0.004, sizeMult: 0.55 },
    { frame: 4, kind: 'turf_spray', count: 2, ahead: 0.004, sizeMult: 0.55 },
    { frame: 0, kind: 'dust_burst', count: 1, ahead: 0.004, sizeMult: 0.5, only1x: true },
    { frame: 4, kind: 'dust_burst', count: 1, ahead: 0.004, sizeMult: 0.5, only1x: true },
    { frame: 3, kind: 'speed_lines', count: 1, minSpeed: 9.6 },
  ],
  // v12.44 the chase; v12.54 rough dirt kicked up off every plant, clods of earth thrown back at the
  // toe-off and, at 1x, a pale amber line of pure effort once he is flat out
  chase_sprint: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND, ahead: -0.003, sizeMult: 1.15, color: '#d6c8a8' },
    { frame: 5, kind: 'dust_burst', count: 3, turn: BEHIND, ahead: -0.003, sizeMult: 1.15, color: '#d6c8a8' },
    { frame: 3, kind: 'turf_spray', count: 2, ahead: -0.004, sizeMult: 0.9, color: '#7c6a4a', minSpeed: 7.5 },
    { frame: 7, kind: 'turf_spray', count: 2, ahead: -0.004, sizeMult: 0.9, color: '#7c6a4a', minSpeed: 7.5 },
    { frame: 0, kind: 'speed_lines', count: 1, minSpeed: 8.5, color: '#fde68a', only1x: true },
  ],
  // v12.54 shoulder to shoulder at full pace: plant dust and a small friction spark where they meet
  jostle_sprint: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
    { frame: 3, kind: 'duel_spark', count: 2, ahead: 0.002, z: 0.9, minSpeed: 7.0 },
    { frame: 5, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
  ],
  // v12.44 team play: a small pulse where the heel / instep meets the ball, dust under the dummy,
  // turf spray under the stretching tap-in, impact rings on the chip and the knock-down
  backheel_pass: [
    { frame: 3, kind: 'kick_arc', sizeMult: 0.5, ahead: -0.006, z: 0.1, turn: BEHIND, skipOnShot: true },
    { frame: 3, kind: 'puff_cloud', count: 1, ahead: -0.005, sizeMult: 0.6 },
  ],
  first_time_flick: [
    { frame: 2, kind: 'kick_arc', sizeMult: 0.55, ahead: 0.007, z: 0.16, skipOnShot: true },
    { frame: 3, kind: 'air_ring', z: 0.2, ahead: 0.008 },
  ],
  dummy_leave: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.003 },
    { frame: 4, kind: 'dust_burst', count: 2, turn: BEHIND },
  ],
  chip_dink: [
    { frame: 0, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 2, kind: 'air_ring', z: 0.08, ahead: 0.007, skipOnShot: true },
  ],
  diving_tap_in: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 2, kind: 'kick_arc', sizeMult: 0.7, ahead: 0.01, z: 0.08, skipOnShot: true },
    { frame: 4, kind: 'turf_spray', count: 3 },
    { frame: 5, kind: 'puff_cloud', count: 2 },
  ],
  knockdown_header: [
    { frame: 0, kind: 'dust_burst', count: 2 },
    { frame: 3, kind: 'air_ring', atHead: true, ahead: 0.004, skipOnShot: true },
    { frame: 5, kind: 'puff_cloud', count: 2 },
  ],
  // plant -> inside-foot sweep on the smear frame -> turf puff under the push-through
  pass_kick: [
    { frame: 0, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 2, kind: 'kick_arc', sizeMult: 0.62, ahead: 0.008, z: 0.12 },
    { frame: 3, kind: 'puff_cloud', count: 2, ahead: 0.006 },
  ],
  // plant dust on the backswing, a big sweep on the strike, swoosh on the follow-through, skip landing
  power_kick: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.9, ahead: 0.009, z: 0.25, skipOnShot: true },
    { frame: 3, kind: 'puff_cloud', count: 3, ahead: 0.006 },
    { frame: 4, kind: 'speed_lines', count: 3, ahead: 0.004 },
    { frame: 6, kind: 'dust_burst', count: 2 },
  ],
  // spring take-off puff -> airborne scissor arc -> landing puff + turf
  volley_kick: [
    { frame: 1, kind: 'puff_cloud', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 1.05, ttl: 0.32, ahead: 0.008, z: 0.75, skipOnShot: true },
    { frame: 6, kind: 'puff_cloud', count: 3 },
    { frame: 6, kind: 'turf_spray', count: 2 },
  ],
  // crouch dust -> take-off ring at the boots -> forehead shock at the head -> landing puff
  header_jump: [
    { frame: 0, kind: 'dust_burst', count: 3 },
    { frame: 1, kind: 'air_ring', z: 0.04 },
    { frame: 4, kind: 'header_shock', count: 1, atHead: true, ahead: 0.005, skipOnShot: true },
    { frame: 7, kind: 'puff_cloud', count: 3 },
  ],
  // drop skid -> continuous turf spray through the whole slide -> brace dust
  slide_tackle: [
    { frame: 1, kind: 'skid_mark' },
    { frame: 2, kind: 'turf_spray', count: 3 },
    { frame: 3, kind: 'turf_spray', count: 3 },
    { frame: 4, kind: 'turf_spray', count: 3 },
    { frame: 5, kind: 'turf_spray', count: 2 },
    { frame: 6, kind: 'dust_burst', count: 3 },
  ],
  // take-off dust -> stretch streaks at full extension -> turf impact
  gk_dive: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 3, kind: 'speed_lines', count: 3, z: 0.8 },
    { frame: 6, kind: 'puff_cloud', count: 4 },
    { frame: 6, kind: 'turf_spray', count: 3 },
  ],
  // v12.39 first touch: a soft puff where the cushioning foot meets the ball, grass under the set
  receive_trap: [
    { frame: 1, kind: 'puff_cloud', count: 1, ahead: 0.007, sizeMult: 0.6 },
    { frame: 3, kind: 'dust_burst', count: 2, ahead: 0.004 },
  ],
  // v12.42 the cut throws up a dust burst at the plant foot; the sole roll a scuff as the ball turns;
  // v12.59 a cut at pace rips turf off the plant foot (and a wind slice at 1x), the roll a pinch of it
  dribble_cut: [
    { frame: 1, kind: 'dust_burst', count: 3, ahead: 0.002 },
    { frame: 2, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 1, kind: 'turf_spray', count: 3, turn: BEHIND, sizeMult: 0.85, minSpeed: 4.5 },
    { frame: 2, kind: 'speed_lines', count: 1, minSpeed: 7.5, only1x: true },
  ],
  sole_roll_turn: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.004 },
    { frame: 3, kind: 'turf_spray', count: 2, turn: BEHIND, sizeMult: 0.6 },
  ],
  chest_trap: [{ frame: 2, kind: 'puff_cloud', count: 1, z: 0.6, sizeMult: 0.6 }],
  gk_sweep_clear: [
    { frame: 2, kind: 'dust_burst', count: 3, ahead: 0.006 },
    { frame: 3, kind: 'speed_lines', count: 2, z: 0.4 },
  ],
  // shoulder contact spark on the deepest lean (once per duel)
  duel_clash: [
    { frame: 2, kind: 'duel_spark', count: 4, ahead: 0.006, z: 0.9, once: true },
    { frame: 2, kind: 'dust_burst', count: 2, once: true },
  ],
  // leap dust -> landing puff -> second hop landing
  celebrate: [
    { frame: 1, kind: 'dust_burst', count: 2 },
    { frame: 4, kind: 'puff_cloud', count: 2 },
    { frame: 7, kind: 'puff_cloud', count: 1 },
  ],
  // ---- v12.45 pace gaits: plant dust only where a foot really bites, streaks only on a burst ----
  tempo_stride: [
    { frame: 1, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
    { frame: 5, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
  ],
  // v12.54 the first step launches a cloud: a rising puff behind the drive foot and two plumes of turf
  // thrown back at 45deg either side of the line he leaves on
  stop_and_go_burst: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND, ahead: -0.003 },
    { frame: 1, kind: 'puff_cloud', count: 3, ahead: -0.004, z: 0.02, sizeMult: 1.25, once: true },
    { frame: 1, kind: 'turf_spray', count: 3, turn: Math.PI / 4, ahead: -0.003, once: true },
    { frame: 1, kind: 'turf_spray', count: 3, turn: -Math.PI / 4, ahead: -0.003, once: true },
    { frame: 6, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
    { frame: 3, kind: 'speed_lines', count: 2, minSpeed: 8.5 },
  ],
  // v12.54 a harder skid: a longer scar, a wall of dust ahead of the planted boot and turf sprayed
  // forward off it as he stops
  decel_plant_cut: [
    { frame: 0, kind: 'skid_mark', once: true, sizeMult: 1.35 },
    { frame: 0, kind: 'dust_burst', count: 4, ahead: 0.004, sizeMult: 1.25 },
    { frame: 0, kind: 'turf_spray', count: 3, turn: Math.PI, ahead: 0.004, once: true },
    { frame: 2, kind: 'puff_cloud', count: 2, ahead: 0.005, sizeMult: 0.9, once: true },
    { frame: 4, kind: 'dust_burst', count: 2, ahead: 0.003 },
    { frame: 2, kind: 'speed_lines', count: 1, turn: BEHIND, once: true, minSpeed: 5.5 },
  ],
  // ---- v12.45 first touches: a soft puff where the ball dies, grass under the set ----
  trap_directional_inside: [
    { frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.007, sizeMult: 0.6 },
    { frame: 5, kind: 'dust_burst', count: 1, ahead: 0.004 },
  ],
  trap_outside_speed: [
    { frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.007, sizeMult: 0.55 },
    { frame: 4, kind: 'dust_burst', count: 2, turn: BEHIND },
  ],
  trap_sole_kill: [{ frame: 3, kind: 'dust_burst', count: 1, ahead: 0.005 }],
  trap_thigh: [{ frame: 3, kind: 'puff_cloud', count: 1, z: 0.35, ahead: 0.005, sizeMult: 0.55 }],
  trap_aerial_dead_kill: [
    { frame: 3, kind: 'puff_cloud', count: 1, z: 0.2, ahead: 0.007, sizeMult: 0.7 },
    { frame: 6, kind: 'dust_burst', count: 1, ahead: 0.004 },
  ],
  trap_header_cushion: [
    { frame: 3, kind: 'air_ring', atHead: true, ahead: 0.003, sizeMult: 0.6 },
    { frame: 5, kind: 'puff_cloud', count: 1, sizeMult: 0.6 },
  ],
  // ---- v12.45 turns and skills: dust on the plant, a spin arc on the pivot ----
  turn_hook_inside_out: [{ frame: 4, kind: 'dust_burst', count: 2, ahead: 0.003 }],
  turn_sole_drag_spin: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.003 },
    { frame: 4, kind: 'spin_arc', sizeMult: 0.7, z: 0.1 },
  ],
  turn_infront_lift: [{ frame: 3, kind: 'air_ring', z: 0.08, ahead: 0.006, sizeMult: 0.6 }],
  // ---- v12.75 the eight dedicated skill bodies get their own touch FX on their touch frames
  // (PITCH_SKILL_BODY_TOUCH_FRAMES): a nick of turf on each foot-to-foot shift, a small boot smear on
  // the whips and circles, the pop of the lift and the plant of the exit (calm turf / chalk tones)
  skill_croqueta: [
    { frame: 2, kind: 'turf_spray', count: 2, ahead: 0.003, sizeMult: 0.5 },
    { frame: 4, kind: 'turf_spray', count: 2, ahead: 0.003, sizeMult: 0.5 },
    { frame: 7, kind: 'dust_burst', count: 1, turn: BEHIND, sizeMult: 0.6 },
  ],
  skill_elastico: [
    { frame: 2, kind: 'turf_spray', count: 2, ahead: 0.004, sizeMult: 0.5 },
    { frame: 4, kind: 'kick_arc', sizeMult: 0.42, ahead: 0.005, z: 0.04 },
    { frame: 7, kind: 'dust_burst', count: 2, turn: BEHIND, sizeMult: 0.7 },
  ],
  skill_stepover: [
    { frame: 2, kind: 'kick_arc', sizeMult: 0.4, ahead: 0.004, z: 0.05, turn: 0.9 },
    { frame: 5, kind: 'kick_arc', sizeMult: 0.4, ahead: 0.004, z: 0.05, turn: -0.9 },
    { frame: 7, kind: 'dust_burst', count: 2, turn: BEHIND, sizeMult: 0.7 },
  ],
  skill_feint: [
    { frame: 3, kind: 'dust_burst', count: 2, turn: 1.2, sizeMult: 0.7 },
    { frame: 7, kind: 'dust_burst', count: 2, turn: BEHIND, sizeMult: 0.7 },
  ],
  skill_cruyff: [
    { frame: 2, kind: 'kick_arc', sizeMult: 0.38, ahead: 0.006, z: 0.06 },
    { frame: 4, kind: 'kick_arc', sizeMult: 0.45, ahead: -0.003, z: 0.04, turn: BEHIND },
    { frame: 4, kind: 'dust_burst', count: 2, turn: BEHIND, sizeMult: 0.7 },
  ],
  skill_nutmeg: [
    { frame: 2, kind: 'turf_spray', count: 2, ahead: 0.006, sizeMult: 0.55 },
    { frame: 2, kind: 'speed_lines', count: 1, ahead: 0.006, only1x: true },
  ],
  skill_sombrero: [
    { frame: 1, kind: 'air_ring', z: 0.1, ahead: 0.004, sizeMult: 0.6 },
    { frame: 1, kind: 'turf_spray', count: 2, ahead: 0.003, sizeMult: 0.5 },
    { frame: 7, kind: 'dust_burst', count: 2, sizeMult: 0.7 },
  ],
  skill_v_drag: [{ frame: 4, kind: 'dust_burst', count: 2, turn: BEHIND }],
  skill_berbatov_turn: [
    { frame: 2, kind: 'puff_cloud', count: 1, z: 0.25, ahead: 0.006, sizeMult: 0.6 },
    { frame: 5, kind: 'spin_arc', sizeMult: 0.85, z: 0.12 },
    { frame: 7, kind: 'dust_burst', count: 2, turn: BEHIND },
  ],
  skill_mcgeady_spin: [
    { frame: 1, kind: 'dust_burst', count: 2 },
    { frame: 3, kind: 'spin_arc', sizeMult: 0.8, z: 0.12 },
    { frame: 5, kind: 'dust_burst', count: 2, turn: BEHIND },
  ],
  skill_ronaldo_chop: [
    { frame: 4, kind: 'dust_burst', count: 3, ahead: 0.004 },
    { frame: 5, kind: 'skid_mark' },
  ],
  skill_scoop_turn: [{ frame: 3, kind: 'air_ring', z: 0.1, ahead: 0.006, sizeMult: 0.6 }],
  // the fake shot: a micro-flash on the dummy swing, then the skid of the stop
  skill_fake_shot_stop: [
    { frame: 2, kind: 'impact_flash', sizeMult: 0.45, ahead: 0.007, z: 0.1 },
    { frame: 3, kind: 'skid_mark' },
    { frame: 4, kind: 'dust_burst', count: 2, ahead: 0.004 },
  ],
  // outside-foot / behind-the-leg passes: the strike arc, then the curl ribbon
  // v12.54 team play: a puff off the chest, a scoop of turf under the lob, the outside-boot curl,
  // a flash where the faked swing stops dead, dust where the give-and-go spin pushes off
  chest_layoff_drop: [
    { frame: 1, kind: 'puff_cloud', count: 1, z: 0.6, sizeMult: 0.6 },
    { frame: 4, kind: 'kick_arc', sizeMult: 0.45, ahead: -0.004, z: 0.06, turn: BEHIND, skipOnShot: true },
  ],
  scoop_chip_through: [
    { frame: 2, kind: 'dust_burst', count: 1, ahead: 0.004 },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.55, ahead: 0.007, z: 0.18, skipOnShot: true },
  ],
  outside_boot_through: [
    { frame: 2, kind: 'kick_arc', sizeMult: 0.6, ahead: 0.008, z: 0.1, skipOnShot: true },
    { frame: 3, kind: 'curve_ribbon', sizeMult: 0.6, ahead: 0.012, z: 0.08, skipOnShot: true },
  ],
  no_look_disguise_pass: [{ frame: 2, kind: 'kick_arc', sizeMult: 0.5, ahead: 0.007, z: 0.08, skipOnShot: true }],
  faked_shot_cutback: [
    { frame: 2, kind: 'impact_flash', sizeMult: 0.45, ahead: 0.007, z: 0.1 },
    { frame: 4, kind: 'kick_arc', sizeMult: 0.5, ahead: -0.006, z: 0.08, turn: BEHIND, skipOnShot: true },
  ],
  give_and_go_spin: [
    { frame: 1, kind: 'dust_burst', count: 1 },
    { frame: 4, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
    { frame: 5, kind: 'speed_lines', count: 1, minSpeed: 6.5 },
  ],
  pass_trivela: [
    { frame: 1, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 4, kind: 'kick_arc', sizeMult: 0.6, ahead: 0.008, z: 0.12, skipOnShot: true },
    { frame: 5, kind: 'curve_ribbon', sizeMult: 0.7, ahead: 0.012, z: 0.1, skipOnShot: true },
  ],
  pass_rabona: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 4, kind: 'kick_arc', sizeMult: 0.65, ahead: 0.008, z: 0.12, skipOnShot: true },
    { frame: 5, kind: 'curve_ribbon', sizeMult: 0.75, ahead: 0.012, z: 0.1, skipOnShot: true },
  ],
  pass_sliding_save: [
    { frame: 1, kind: 'skid_mark' },
    { frame: 2, kind: 'turf_spray', count: 3 },
    { frame: 3, kind: 'turf_spray', count: 3 },
    { frame: 4, kind: 'turf_spray', count: 2 },
    { frame: 5, kind: 'kick_arc', sizeMult: 0.55, ahead: 0.009, z: 0.06 },
  ],
  // the bicycle scissors: take-off puff, the spark on the overhead strike, landing puff + turf
  shot_scissors_volley: [
    { frame: 1, kind: 'puff_cloud', count: 2, turn: BEHIND },
    { frame: 5, kind: 'volley_spark', count: 6, ahead: 0.006, z: 0.75, skipOnShot: true, hitstopSec: PITCH_STRIKE_HITSTOP_SEC },
    { frame: 9, kind: 'puff_cloud', count: 3 },
    { frame: 9, kind: 'turf_spray', count: 2 },
  ],
  // v12.57 bicycle kick: plant dust, the spark on the overhead strike, the landing on his back
  shot_bicycle_kick: [
    { frame: 0, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 5, kind: 'volley_spark', count: 7, ahead: 0.002, z: 0.85, skipOnShot: true, hitstopSec: PITCH_STRIKE_HITSTOP_SEC },
    { frame: 9, kind: 'puff_cloud', count: 3 },
    { frame: 9, kind: 'turf_spray', count: 2 },
  ],
  // v12.59 ball mastery: a puff where the boot meets it, the turf thrown up by a hard cut, the wind of
  // the burst (1x only), a crescent on the spin - restrained, never a light show
  mastery_magnet_touch: [{ frame: 2, kind: 'dust_burst', count: 1, ahead: 0.003, only1x: true }],
  mastery_shoulder_drop: [
    { frame: 2, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 6, kind: 'turf_spray', count: 3, turn: BEHIND, minSpeed: 4.5 },
  ],
  mastery_slalom_shift: [
    { frame: 2, kind: 'dust_burst', count: 1, ahead: 0.002 },
    { frame: 6, kind: 'dust_burst', count: 1, ahead: 0.002 },
  ],
  mastery_tackle_hurdle: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 4, kind: 'puff_cloud', count: 2 },
  ],
  mastery_hip_shield_roll: [{ frame: 4, kind: 'dust_burst', count: 2, ahead: 0.002 }],
  mastery_low_burst_cut: [
    { frame: 2, kind: 'skid_mark' },
    { frame: 2, kind: 'turf_spray', count: 4, turn: BEHIND, sizeMult: 1.1 },
    { frame: 4, kind: 'speed_lines', count: 2, only1x: true },
  ],
  mastery_sole_drag_shuffle: [
    { frame: 2, kind: 'dust_burst', count: 1, ahead: 0.003 },
    { frame: 4, kind: 'dust_burst', count: 1, only1x: true },
  ],
  mastery_rhythm_stepover: [
    { frame: 3, kind: 'dust_burst', count: 1 },
    { frame: 6, kind: 'turf_spray', count: 2, turn: BEHIND, minSpeed: 4 },
  ],
  escape_outside_hook: [
    { frame: 2, kind: 'dust_burst', count: 2 },
    { frame: 2, kind: 'turf_spray', count: 3, turn: BEHIND },
  ],
  escape_sole_pivot_turn: [
    { frame: 3, kind: 'dust_burst', count: 2 },
    { frame: 6, kind: 'turf_spray', count: 2, turn: BEHIND },
  ],
  escape_la_pausa: [
    { frame: 1, kind: 'dust_burst', count: 1, ahead: 0.003 },
    { frame: 7, kind: 'turf_spray', count: 2, turn: BEHIND },
  ],
  escape_spin_turn: [
    { frame: 2, kind: 'spin_arc', count: 1, only1x: true },
    { frame: 5, kind: 'dust_burst', count: 2 },
    { frame: 8, kind: 'turf_spray', count: 3, turn: BEHIND },
  ],
  // v12.58 diving catch: take-off dust, stretch streaks, glove spark on the clasp, the landing
  gk_dive_catch: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 3, kind: 'speed_lines', count: 3, z: 0.8 },
    { frame: 4, kind: 'glove_spark', count: 3, ahead: 0.006, z: 0.5 },
    { frame: 6, kind: 'puff_cloud', count: 4 },
    { frame: 6, kind: 'turf_spray', count: 3 },
  ],
  // v12.58 block lunge: the push-off scuff, the thud on contact, the turf as he goes down; v12.75 the
  // contact frame itself thuds (a soft ring and puff where the ball meets the body)
  block_lunge: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'air_ring', sizeMult: 0.6, ahead: 0.006, z: 0.3, color: '#f1f5f9' },
    { frame: 3, kind: 'puff_cloud', count: 1, ahead: 0.005, z: 0.25, sizeMult: 0.5 },
    { frame: 6, kind: 'puff_cloud', count: 2 },
    { frame: 6, kind: 'turf_spray', count: 2 },
  ],
  // v12.57 knee slide: the drop onto the knees, the spray and skid of the slide
  celebrate_knee_slide: [
    { frame: 2, kind: 'puff_cloud', count: 2 },
    { frame: 3, kind: 'skid_mark' },
    { frame: 3, kind: 'turf_spray', count: 3, turn: BEHIND },
    { frame: 5, kind: 'turf_spray', count: 2, turn: BEHIND },
  ],
  shot_diving_header: [
    { frame: 0, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 3, kind: 'header_shock', count: 1, atHead: true, ahead: 0.005, skipOnShot: true, hitstopSec: PITCH_STRIKE_HITSTOP_SEC },
    { frame: 6, kind: 'turf_spray', count: 3 },
    { frame: 6, kind: 'puff_cloud', count: 2 },
  ],
  // ---- v12.45 keeper: glove sparks on the hands, a glint on the high claim, a starburst punch ----
  gk_low_scoop_collect: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.004 },
    { frame: 3, kind: 'glove_spark', count: 2, ahead: 0.006, z: 0.1 },
  ],
  gk_mid_catch: [{ frame: 2, kind: 'glove_spark', count: 3, ahead: 0.006, z: 0.5 }],
  gk_high_claim: [
    { frame: 0, kind: 'dust_burst', count: 2 },
    { frame: 4, kind: 'claim_glint', atHead: true, ahead: 0.003 },
    { frame: 4, kind: 'glove_spark', count: 3, atHead: true, ahead: 0.004 },
    { frame: 7, kind: 'puff_cloud', count: 2 },
  ],
  gk_punch_clear: [
    { frame: 0, kind: 'dust_burst', count: 2 },
    { frame: 4, kind: 'save_starburst', atHead: true, ahead: 0.006 },
    { frame: 4, kind: 'glove_spark', count: 4, atHead: true, ahead: 0.006 },
    { frame: 7, kind: 'puff_cloud', count: 2 },
  ],
  gk_low_collapse_save: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 4, kind: 'glove_spark', count: 3, ahead: 0.006, z: 0.12 },
    { frame: 4, kind: 'puff_cloud', count: 3 },
    { frame: 5, kind: 'turf_spray', count: 2 },
  ],
  gk_one_v_one_spread: [
    { frame: 3, kind: 'dust_burst', count: 3, ahead: 0.004 },
    { frame: 4, kind: 'turf_spray', count: 2 },
  ],
  gk_throw_roll: [{ frame: 4, kind: 'puff_cloud', count: 1, ahead: 0.008, sizeMult: 0.6 }],
  gk_punt_kick: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.85, ahead: 0.009, z: 0.3 },
    { frame: 7, kind: 'puff_cloud', count: 2 },
  ],
  // ---- v12.47 fouls: turf where the body lands, a skid under the late lunge (no hitstop) ----
  foul_trip_fall: [
    { frame: 2, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 6, kind: 'puff_cloud', count: 2 },
    { frame: 6, kind: 'turf_spray', count: 2 },
  ],
  foul_stumble_hold: [{ frame: 6, kind: 'dust_burst', count: 2 }],
  foul_late_challenge: [
    { frame: 2, kind: 'skid_mark' },
    { frame: 3, kind: 'turf_spray', count: 3 },
    { frame: 5, kind: 'dust_burst', count: 2 },
  ],
  // ---- v12.48 the braced heels of the shirt pull, the push-off of the shove ----
  foul_shirt_pull: [{ frame: 4, kind: 'dust_burst', count: 2, turn: BEHIND }],
  foul_shove: [{ frame: 3, kind: 'dust_burst', count: 1, turn: BEHIND }],
  // ---- v12.47 keeper distribution ----
  gk_overarm_throw: [
    { frame: 3, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 4, kind: 'puff_cloud', count: 1, ahead: 0.006, sizeMult: 0.6 },
  ],
  gk_side_volley_drop: [
    { frame: 2, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.8, ahead: 0.008, z: 0.26 },
  ],
  gk_drop_to_feet: [{ frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.006, sizeMult: 0.5 }],
  // ---- v12.54 keeper composure ----
  gk_split_step_set: [{ frame: 3, kind: 'dust_burst', count: 2 }],
  gk_sprint_rush: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
    { frame: 5, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
    { frame: 3, kind: 'speed_lines', count: 1, minSpeed: 8.5 },
  ],
  gk_tip_over_bar: [
    { frame: 0, kind: 'dust_burst', count: 2 },
    { frame: 3, kind: 'glove_spark', count: 3, atHead: true, ahead: 0.004 },
    { frame: 7, kind: 'puff_cloud', count: 2 },
  ],
  gk_calm_fake_cut: [{ frame: 4, kind: 'dust_burst', count: 1, turn: BEHIND }],
  gk_smother_hold_ground: [{ frame: 0, kind: 'dust_burst', count: 1 }],
  gk_getup_with_ball: [{ frame: 2, kind: 'puff_cloud', count: 1 }],
  gk_hold_bounce: [{ frame: 4, kind: 'puff_cloud', count: 1, ahead: 0.004, sizeMult: 0.4 }],
  // ---- v12.56 get-up and agile lateral reactions ----
  foul_get_up: [{ frame: 2, kind: 'puff_cloud', count: 1, sizeMult: 0.6 }],
  side_shuffle_hop: [
    { frame: 3, kind: 'dust_burst', count: 1, sizeMult: 0.5 },
    { frame: 7, kind: 'dust_burst', count: 1, sizeMult: 0.5 },
  ],
  lateral_stretch_reach: [{ frame: 3, kind: 'dust_burst', count: 2 }],
  quick_hop_adjust: [
    { frame: 2, kind: 'puff_cloud', count: 1, sizeMult: 0.4 },
    { frame: 4, kind: 'puff_cloud', count: 1, sizeMult: 0.4 },
  ],
  side_trap_cushion: [{ frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.004, sizeMult: 0.4 }],
  // ---- v12.47 set pieces ----
  near_post_flick_header: [
    { frame: 0, kind: 'dust_burst', count: 2 },
    { frame: 2, kind: 'header_shock', count: 1, atHead: true, ahead: 0.004, skipOnShot: true },
    { frame: 5, kind: 'puff_cloud', count: 1 },
  ],
  long_throw_in: [{ frame: 4, kind: 'air_ring', atHead: true, ahead: 0.004 }],
  wall_jump_block: [
    { frame: 1, kind: 'dust_burst', count: 2 },
    { frame: 3, kind: 'air_ring', sizeMult: 0.6, ahead: 0.004, z: 0.8, color: '#f1f5f9' },
    { frame: 5, kind: 'puff_cloud', count: 2 },
  ],
  // ---- v12.85 the motion library: the touch puffs on the trap's cushion frame, the plant dust and turf
  // of the carries, the strike arcs and ribbons of the finishes and deliveries, the keeper's gloves ----
  trap_back_to_goal_hold: [
    { frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.006, sizeMult: 0.6 },
    { frame: 3, kind: 'dust_burst', count: 2, turn: BEHIND },
  ],
  trap_half_turn_open: [
    { frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.006, sizeMult: 0.6 },
    { frame: 4, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.002 },
  ],
  trap_berbatov_cushion: [
    { frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.006, z: 0.35, sizeMult: 0.6 },
    { frame: 5, kind: 'dust_burst', count: 2, ahead: 0.004 },
  ],
  trap_step_across_screen: [
    { frame: 3, kind: 'dust_burst', count: 2, ahead: 0.002 },
    { frame: 3, kind: 'puff_cloud', count: 1, ahead: 0.006, sizeMult: 0.55 },
  ],
  trap_drop_shoulder_receive: [
    { frame: 3, kind: 'puff_cloud', count: 1, ahead: 0.006, sizeMult: 0.6 },
    { frame: 5, kind: 'turf_spray', count: 2, turn: BEHIND, sizeMult: 0.7, minSpeed: 4 },
  ],
  trap_wedge_bounce: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.004 },
    { frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.005, sizeMult: 0.5 },
  ],
  trap_stride_push_on: [
    { frame: 2, kind: 'puff_cloud', count: 1, ahead: 0.008, sizeMult: 0.55 },
    { frame: 5, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
  ],
  line_ride_cut_in: [
    { frame: 3, kind: 'dust_burst', count: 3, ahead: 0.002 },
    { frame: 3, kind: 'turf_spray', count: 2, turn: BEHIND, sizeMult: 0.8, minSpeed: 4.5 },
  ],
  byline_drag_back: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.004 },
    { frame: 3, kind: 'turf_spray', count: 2, turn: BEHIND, sizeMult: 0.6 },
  ],
  sole_roll_split: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.004 },
    { frame: 7, kind: 'speed_lines', count: 1, minSpeed: 6.5, only1x: true },
  ],
  stutter_step_freeze: [
    { frame: 1, kind: 'dust_burst', count: 1 },
    { frame: 3, kind: 'dust_burst', count: 1 },
    { frame: 5, kind: 'dust_burst', count: 2, ahead: 0.004 },
    { frame: 6, kind: 'speed_lines', count: 1, minSpeed: 6, only1x: true },
  ],
  body_swerve_lean: [
    { frame: 2, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.002 },
    { frame: 4, kind: 'speed_lines', count: 1, minSpeed: 6.5, only1x: true },
  ],
  winger_cut_inside: [
    { frame: 3, kind: 'dust_burst', count: 3, ahead: 0.002 },
    { frame: 3, kind: 'turf_spray', count: 3, turn: BEHIND, sizeMult: 0.85, minSpeed: 4.5 },
    { frame: 5, kind: 'speed_lines', count: 1, minSpeed: 7, only1x: true },
  ],
  head_up_scan_carry: [
    { frame: 2, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
    { frame: 6, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
  ],
  fake_cross_chop: [
    { frame: 1, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 4, kind: 'dust_burst', count: 3, ahead: 0.002 },
    { frame: 4, kind: 'turf_spray', count: 2, turn: BEHIND, sizeMult: 0.8 },
  ],
  post_up_hold: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.002 },
    { frame: 6, kind: 'dust_burst', count: 1, turn: BEHIND },
  ],
  post_spin_off_shoulder: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.003 },
    { frame: 4, kind: 'turf_spray', count: 2, turn: BEHIND, sizeMult: 0.7 },
  ],
  post_layoff_one_touch: [
    { frame: 2, kind: 'kick_arc', sizeMult: 0.5, ahead: 0.007, z: 0.1 },
    { frame: 3, kind: 'puff_cloud', count: 1, ahead: 0.006, sizeMult: 0.5 },
  ],
  shield_arm_bar_run: [
    { frame: 2, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
    { frame: 6, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
  ],
  shield_seal_line: [
    { frame: 2, kind: 'dust_burst', count: 2, ahead: 0.003 },
    { frame: 6, kind: 'turf_spray', count: 1, turn: BEHIND, sizeMult: 0.6 },
  ],
  shot_finesse_curl: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.8, ahead: 0.009, z: 0.2, skipOnShot: true },
    { frame: 4, kind: 'curve_ribbon', sizeMult: 0.85, ahead: 0.013, z: 0.18, skipOnShot: true },
  ],
  shot_trivela_outside: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.75, ahead: 0.008, z: 0.16, skipOnShot: true },
    { frame: 4, kind: 'curve_ribbon', sizeMult: 0.8, ahead: 0.012, z: 0.12, skipOnShot: true },
  ],
  shot_knuckle_stab: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.7, ahead: 0.009, z: 0.2, skipOnShot: true },
    { frame: 4, kind: 'speed_lines', count: 2, ahead: 0.004 },
  ],
  shot_chip_scoop: [
    { frame: 1, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.55, ahead: 0.007, z: 0.25, skipOnShot: true },
  ],
  shot_low_drive_laces: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.85, ahead: 0.009, z: 0.12, skipOnShot: true },
    { frame: 4, kind: 'speed_lines', count: 2, ahead: 0.004 },
    { frame: 6, kind: 'dust_burst', count: 1 },
  ],
  shot_toe_poke: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 2, kind: 'kick_arc', sizeMult: 0.45, ahead: 0.008, z: 0.08, skipOnShot: true },
  ],
  shot_side_foot_place: [
    { frame: 1, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.55, ahead: 0.008, z: 0.1, skipOnShot: true },
  ],
  shot_cutback_sweep: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.7, ahead: 0.008, z: 0.12, skipOnShot: true },
  ],
  shot_half_volley: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'volley_spark', count: 5, ahead: 0.006, z: 0.2, skipOnShot: true },
    { frame: 4, kind: 'speed_lines', count: 2, ahead: 0.004 },
  ],
  shot_side_volley: [
    { frame: 1, kind: 'puff_cloud', count: 2, turn: BEHIND },
    { frame: 3, kind: 'volley_spark', count: 6, ahead: 0.006, z: 0.6, skipOnShot: true },
    { frame: 6, kind: 'dust_burst', count: 2 },
  ],
  shot_header_downward: [
    { frame: 0, kind: 'dust_burst', count: 3 },
    { frame: 2, kind: 'air_ring', z: 0.04 },
    { frame: 3, kind: 'header_shock', count: 1, atHead: true, ahead: 0.005, skipOnShot: true },
    { frame: 7, kind: 'puff_cloud', count: 2 },
  ],
  shot_glancing_header: [
    { frame: 0, kind: 'dust_burst', count: 2 },
    { frame: 2, kind: 'air_ring', z: 0.04 },
    { frame: 3, kind: 'header_shock', count: 1, atHead: true, ahead: 0.004, skipOnShot: true },
    { frame: 7, kind: 'puff_cloud', count: 2 },
  ],
  shot_stretch_slide_finish: [
    { frame: 2, kind: 'skid_mark' },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.55, ahead: 0.009, z: 0.08, skipOnShot: true },
    { frame: 4, kind: 'turf_spray', count: 3 },
    { frame: 6, kind: 'turf_spray', count: 2 },
    { frame: 8, kind: 'dust_burst', count: 2 },
  ],
  shot_power_laces: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.95, ahead: 0.009, z: 0.25, skipOnShot: true },
    { frame: 3, kind: 'puff_cloud', count: 3, ahead: 0.006 },
    { frame: 4, kind: 'speed_lines', count: 3, ahead: 0.004 },
    { frame: 7, kind: 'dust_burst', count: 2 },
  ],
  pass_early_cross: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.75, ahead: 0.009, z: 0.2 },
    { frame: 4, kind: 'curve_ribbon', sizeMult: 0.7, ahead: 0.012, z: 0.2 },
  ],
  pass_whipped_inswing: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.8, ahead: 0.009, z: 0.18 },
    { frame: 4, kind: 'curve_ribbon', sizeMult: 0.85, ahead: 0.013, z: 0.16 },
  ],
  pass_cutback_pull: [
    { frame: 0, kind: 'dust_burst', count: 2, ahead: 0.003 },
    { frame: 2, kind: 'kick_arc', sizeMult: 0.5, ahead: 0.007, z: 0.08 },
  ],
  pass_driven_diagonal: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.8, ahead: 0.009, z: 0.16 },
    { frame: 4, kind: 'speed_lines', count: 2, ahead: 0.004 },
  ],
  pass_lofted_long: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.85, ahead: 0.009, z: 0.28 },
    { frame: 6, kind: 'dust_burst', count: 1 },
  ],
  pass_first_time_side: [
    { frame: 0, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 2, kind: 'kick_arc', sizeMult: 0.5, ahead: 0.007, z: 0.08 },
  ],
  pass_low_driven_cross: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.75, ahead: 0.009, z: 0.12 },
    { frame: 4, kind: 'speed_lines', count: 2, ahead: 0.004 },
  ],
  clearance_hoof_volley: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 3, kind: 'kick_arc', sizeMult: 0.95, ahead: 0.009, z: 0.3 },
    { frame: 4, kind: 'speed_lines', count: 3, ahead: 0.004 },
    { frame: 7, kind: 'dust_burst', count: 2 },
  ],
  standing_poke_tackle: [
    { frame: 2, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 3, kind: 'dust_burst', count: 2, ahead: 0.007 },
    { frame: 3, kind: 'turf_spray', count: 2, ahead: 0.007, sizeMult: 0.7 },
  ],
  standing_block_tackle: [
    { frame: 2, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'air_ring', sizeMult: 0.55, ahead: 0.006, z: 0.08, color: '#f1f5f9' },
    { frame: 3, kind: 'dust_burst', count: 3, ahead: 0.005 },
  ],
  clearance_header_power: [
    { frame: 0, kind: 'dust_burst', count: 3 },
    { frame: 2, kind: 'air_ring', z: 0.04 },
    { frame: 3, kind: 'header_shock', count: 1, atHead: true, ahead: 0.005 },
    { frame: 7, kind: 'puff_cloud', count: 3 },
  ],
  recovery_hook_tackle: [
    { frame: 2, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'turf_spray', count: 3, ahead: 0.006 },
    { frame: 4, kind: 'dust_burst', count: 2, ahead: 0.004 },
  ],
  block_sideon_brace: [
    { frame: 2, kind: 'dust_burst', count: 2 },
    { frame: 3, kind: 'air_ring', sizeMult: 0.6, ahead: 0.004, z: 0.45, color: '#f1f5f9' },
    { frame: 3, kind: 'puff_cloud', count: 1, ahead: 0.004, z: 0.4, sizeMult: 0.5 },
  ],
  gk_fingertip_post: [
    { frame: 1, kind: 'dust_burst', count: 3, turn: BEHIND },
    { frame: 3, kind: 'speed_lines', count: 2, z: 0.8 },
    { frame: 4, kind: 'glove_spark', count: 3, atHead: true, ahead: 0.007 },
    { frame: 8, kind: 'puff_cloud', count: 3 },
  ],
  gk_strong_parry: [
    { frame: 1, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 3, kind: 'glove_spark', count: 4, ahead: 0.007, z: 0.55 },
    { frame: 3, kind: 'save_starburst', ahead: 0.007, z: 0.55 },
  ],
  gk_reflex_block: [
    { frame: 0, kind: 'dust_burst', count: 2 },
    { frame: 2, kind: 'glove_spark', count: 3, atHead: true, ahead: 0.005 },
  ],
  gk_starfish_jump: [
    { frame: 1, kind: 'dust_burst', count: 3 },
    { frame: 3, kind: 'glove_spark', count: 3, ahead: 0.006, z: 0.5 },
    { frame: 6, kind: 'puff_cloud', count: 2 },
  ],
  gk_double_punch: [
    { frame: 0, kind: 'dust_burst', count: 2 },
    { frame: 3, kind: 'save_starburst', atHead: true, ahead: 0.006 },
    { frame: 3, kind: 'glove_spark', count: 4, atHead: true, ahead: 0.006 },
    { frame: 7, kind: 'puff_cloud', count: 2 },
  ],
  // v12.76 wrong-footed: the planted boots plough turf forward, the hip thuds into it and kicks up a
  // puff, the scramble scuffs dust as he gets his feet back under him
  stumble_skid: [
    { frame: 1, kind: 'turf_spray', count: 3, ahead: 0.004, sizeMult: 0.9 },
    { frame: 3, kind: 'dust_burst', count: 2, ahead: 0.002 },
  ],
  slip_sit_fall: [
    { frame: 1, kind: 'turf_spray', count: 3, ahead: 0.004 },
    { frame: 3, kind: 'puff_cloud', count: 3 },
  ],
  slip_sprawl_fall: [
    { frame: 2, kind: 'turf_spray', count: 3, ahead: 0.004 },
    { frame: 4, kind: 'puff_cloud', count: 3, ahead: 0.004 },
    { frame: 5, kind: 'turf_spray', count: 2, ahead: 0.006, sizeMult: 0.8 },
  ],
  scramble_get_up: [
    { frame: 2, kind: 'dust_burst', count: 2, turn: BEHIND },
    { frame: 5, kind: 'turf_spray', count: 2, turn: BEHIND, sizeMult: 0.8 },
  ],
  // v12.76 shoulder into shoulder: the spark where they meet and the scuff of the lean
  shoulder_bump_impact: [
    { frame: 2, kind: 'duel_spark', count: 2, ahead: 0.002, z: 0.9 },
    { frame: 3, kind: 'dust_burst', count: 1, turn: BEHIND },
  ],
  // v12.76 the Iniesta ways out of the press
  escape_body_feint: [
    { frame: 4, kind: 'dust_burst', count: 1 },
    { frame: 6, kind: 'turf_spray', count: 2, turn: BEHIND },
  ],
  escape_deep_shield: [
    { frame: 3, kind: 'dust_burst', count: 2 },
    { frame: 6, kind: 'turf_spray', count: 2, turn: BEHIND },
  ],
  escape_reverse_touch: [
    { frame: 2, kind: 'dust_burst', count: 1, ahead: 0.003 },
    { frame: 5, kind: 'turf_spray', count: 2, turn: BEHIND },
  ],
  escape_hop_pivot_trap: [
    { frame: 0, kind: 'dust_burst', count: 1 },
    { frame: 4, kind: 'dust_burst', count: 2 },
    { frame: 6, kind: 'turf_spray', count: 2, turn: BEHIND },
  ],
  escape_chip_over_tackle: [
    { frame: 3, kind: 'kick_arc', sizeMult: 0.5, ahead: 0.007, z: 0.1, skipOnShot: true },
    { frame: 7, kind: 'dust_burst', count: 2 },
  ],
  escape_pass_fake: [
    { frame: 3, kind: 'dust_burst', count: 1, turn: BEHIND },
    { frame: 5, kind: 'turf_spray', count: 2, turn: BEHIND },
  ],
  escape_burst_accel: [
    { frame: 0, kind: 'dust_burst', count: 3, turn: BEHIND, ahead: -0.003 },
    { frame: 1, kind: 'turf_spray', count: 3, ahead: -0.004, sizeMult: 0.9 },
    { frame: 3, kind: 'speed_lines', count: 1, minSpeed: 8.5, only1x: true },
  ],
  // v13.0 the solved gaits: the boots land on frames 0 and 8 and push off half a stance later
  gait_accel_drive: [
    { frame: 6, kind: 'turf_shard', count: 1, turn: BEHIND, ahead: -0.003, sizeMult: 0.8, minSpeed: 3 },
    { frame: 14, kind: 'turf_shard', count: 1, turn: BEHIND, ahead: -0.003, sizeMult: 0.8, minSpeed: 3 },
    { frame: 6, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
    { frame: 14, kind: 'dust_burst', count: 2, turn: BEHIND, ahead: -0.003 },
  ],
  gait_curve_lean_in: [
    { frame: 1, kind: 'turf_spray', count: 2, sizeMult: 0.7, minSpeed: 6 },
    { frame: 9, kind: 'turf_spray', count: 2, sizeMult: 0.7, minSpeed: 6 },
  ],
  gait_curve_lean_out: [
    { frame: 1, kind: 'turf_spray', count: 2, sizeMult: 0.7, minSpeed: 6 },
    { frame: 9, kind: 'turf_spray', count: 2, sizeMult: 0.7, minSpeed: 6 },
  ],
  gait_side_shuffle: [
    { frame: 0, kind: 'dust_burst', count: 1, sizeMult: 0.6, minSpeed: 2, only1x: true },
    { frame: 8, kind: 'dust_burst', count: 1, sizeMult: 0.6, minSpeed: 2, only1x: true },
  ],
  gait_shield_run: [
    { frame: 1, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
    { frame: 9, kind: 'dust_burst', count: 1, turn: BEHIND, ahead: -0.002 },
  ],
  // v13.0 the second motion library
  ...V13_KEYFRAME_FX,
};

export const PITCH_ACTION_KEYFRAME_FX: Readonly<
  Partial<Record<PitchSpriteAction, readonly PitchActionKeyframeFx[]>>
> = (() => {
  const out: Partial<Record<PitchSpriteAction, readonly PitchActionKeyframeFx[]>> = {};
  for (const [action, cues] of Object.entries(KEYFRAME_FX_KEYS) as [PitchSpriteAction, readonly PitchActionKeyframeFx[]][]) {
    out[action] = cues.map((cue) => ({ ...cue, frame: sdKeyToFrame(action, cue.frame) }));
  }
  return out;
})();

/**
 * Local frames entered between two samples of the same action (prevLocal -1 = just started).
 * Writes into `out` (no allocation); a one-shot that restarted counts from frame 0 again.
 */
export function collectEnteredActionFrames(
  prevLocal: number,
  local: number,
  frameCount: number,
  loop: boolean,
  out: number[],
): number[] {
  out.length = 0;
  if (local === prevLocal || frameCount <= 0) return out;
  if (prevLocal < 0 || (!loop && local < prevLocal)) {
    for (let f = 0; f <= local; f += 1) out.push(f);
    return out;
  }
  let f = prevLocal;
  for (let guard = 0; guard < frameCount; guard += 1) {
    f = (f + 1) % frameCount;
    out.push(f);
    if (f === local) break;
  }
  return out;
}

// ============================================================================
// 7. Speed-Aware Sprite Frame Resolver (spinPhase / dribbleTouchPhase Sync)
// ============================================================================

export interface ResolvedAgentSpriteFrame {
  readonly action: PitchSpriteAction;
  readonly frameIndex: number;
  readonly localFrame: number;
  /** v12.50 sprite row: view * 2 + mirrored (0 / 1 = the side strip right / left). */
  readonly row: number;
  readonly headAnchor: PitchHeadAnchor;
  readonly headView: PitchHeadView;
  readonly effectiveHz: number;
}

/** Visual frame-rate ceilings: v13.0 1x / 2x 60Hz (16-pose strides, one pose a screen frame), 4x 16Hz (light). */
export const PITCH_SPRITE_MAX_HZ_NORMAL = 60;
export const PITCH_SPRITE_MAX_HZ_2X = 60;
export const PITCH_SPRITE_MAX_HZ_FAST = 16;
/**
 * v12.38 gait cycles shown per distance-driven cycle at each playback speed. 1x and 2x play every
 * stride 1:1 (zero foot sliding); when the cadence would exceed the speed's ceiling the frame snaps
 * to every 2nd / 4th key pose of the same cycle, so the planted foot still lands on the true phase.
 * 4x keeps a light 0.45 cadence.
 */
export const PITCH_LOCOMOTION_PHASE_SCALE: Readonly<Record<1 | 2 | 4, number>> = {
  1: 1,
  2: 1,
  4: 0.45,
};

export function resolvePitchSpriteMaxHz(speedMult: 1 | 2 | 4): number {
  return speedMult === 4 ? PITCH_SPRITE_MAX_HZ_FAST : speedMult === 2 ? PITCH_SPRITE_MAX_HZ_2X : PITCH_SPRITE_MAX_HZ_NORMAL;
}

/**
 * v12.38 eight dedicated 8-frame skill bodies (1:1 with the skill ids). The body plays through its
 * strip with the move progress: setup (p <= 0.22) -> choreography (<= 0.74) -> exit, ending on the
 * last frame at p = 0.831 (the exit hold).
 */
export const PITCH_SKILL_BODY_ACTIONS: readonly PitchSpriteAction[] = [
  'skill_spin',
  'skill_feint',
  'skill_stepover',
  'skill_elastico',
  'skill_croqueta',
  'skill_cruyff',
  'skill_nutmeg',
  'skill_sombrero',
  // v12.45 six more bodies (the Berbatov turn is 10 frames)
  'skill_v_drag',
  'skill_berbatov_turn',
  'skill_mcgeady_spin',
  'skill_ronaldo_chop',
  'skill_scoop_turn',
  'skill_fake_shot_stop',
];
export const PITCH_SKILL_BODY_END_PROGRESS = 0.831;

export function isSkillBodyAction(action: PitchSpriteAction): boolean {
  return PITCH_SKILL_BODY_ACTIONS.includes(action);
}

/** Local frame (0..7) of a dedicated skill body for the given move progress. */
export function resolveSkillBodyFrame(progress: number, frameCount = 8): number {
  const t = Math.max(0, Math.min(0.9999, progress / PITCH_SKILL_BODY_END_PROGRESS));
  return Math.floor(t * frameCount);
}

/** The authored forward gaits whose planted boots are locked to the ground. */
export const GAIT_FOOT_LOCK_ACTIONS: readonly PitchSpriteAction[] = [
  'sprint',
  'dribble_run',
  'jog',
  'knock_on_sprint',
  'dribble_sprint',
  'chase_sprint',
  'jostle_sprint',
  'walk_scan',
  'tempo_stride',
  'dribble_slow_stalk',
  'decel_plant_cut',
  'gk_sprint_rush',
  'gk_hold_walk_cradle',
  'gk_hold_jog_scan',
];
const GAIT_WORLD_PX_PER_PITCH_X = 1500;

export interface GaitFootTravel {
  /** planted-foot travel (px) from this frame to the next, or null when the planted foot changes (flight) */
  readonly travel: readonly (number | null)[];
  /** the stride cycle length in world px */
  readonly strideWorldPx: number;
}

/** The rig's planted-foot travel per frame of a gait strip (M tier, side view). */
export function measureGaitFootTravel(action: PitchSpriteAction): GaitFootTravel {
  const poses = SD_ACTION_POSES[action];
  const n = poses.length;
  const m = SD_TIER_METRICS.M;
  const an = poses.map((p) => computePoseAnchors(p, m));
  const footY = (a: (typeof an)[number], r: boolean) => Math.max(r ? a.heelR.y : a.heelL.y, r ? a.toeR.y : a.toeL.y);
  const footX = (a: (typeof an)[number], r: boolean) => (r ? a.heelR.x + a.toeR.x : a.heelL.x + a.toeL.x) / 2;
  const travel: (number | null)[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = an[i];
    const b = an[(i + 1) % n];
    const ra = footY(a, true) >= footY(a, false);
    const rb = footY(b, true) >= footY(b, false);
    travel.push(ra === rb ? Math.max(0, footX(a, ra) - footX(b, ra)) : null);
  }
  const stride = (PITCH_STRIDE_LENGTHS as Readonly<Record<string, number>>)[action] ?? 0;
  return { travel, strideWorldPx: stride * GAIT_WORLD_PX_PER_PITCH_X };
}

/**
 * Each frame's share of the stride cycle (sums to 1). v13.0 the strips themselves are locked to the ground
 * (every pose moves the planted boot by one frame of the stride), so the split is even for all of them.
 */
export function resolveGaitFrameShares(action: PitchSpriteAction, frameCount: number): readonly number[] {
  void action;
  return Array.from({ length: frameCount }, () => 1 / frameCount);
}

const GAIT_FRAME_BOUNDS = new Map<PitchSpriteAction, Float64Array>();

/** v12.57 the gait frame for a stride-cycle phase (0..1) under the foot-locked timing. */
export function resolveGaitFrameForCycle(action: PitchSpriteAction, cycle: number, frameCount: number): number {
  let bounds = GAIT_FRAME_BOUNDS.get(action);
  if (!bounds || bounds.length !== frameCount) {
    const shares = resolveGaitFrameShares(action, frameCount);
    bounds = new Float64Array(frameCount);
    let acc = 0;
    for (let i = 0; i < frameCount; i += 1) {
      acc += shares[i];
      bounds[i] = acc;
    }
    GAIT_FRAME_BOUNDS.set(action, bounds);
  }
  const c = ((cycle % 1) + 1) % 1;
  for (let i = 0; i < frameCount; i += 1) if (c < bounds[i]) return i;
  return frameCount - 1;
}

/** v12.57 share of goals the scorer celebrates with a knee slide (the rest: the classic leap). */
export const KNEE_SLIDE_CELEBRATION_SHARE = 0.4;

/**
 * v12.57 render-only celebration variant: during a goal's reveal the scorer's 'celebrate' may be drawn
 * as the knee slide instead - picked from the goal's own key and the scorer (a stable string hash), so
 * every replay of the same goal shows the same celebration and the match state is never touched.
 */
export function resolveCelebrationDisplayAction(
  action: PitchSpriteAction,
  goalKey: string | null,
  isScorer: boolean,
  /** v12.85+ a team-mate in the celebration (his slot): some come in clapping over their heads */
  mateSalt?: number,
): PitchSpriteAction {
  if (action !== 'celebrate' || !goalKey) return action;
  let h = 2166136261;
  for (let i = 0; i < goalKey.length; i += 1) {
    h ^= goalKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  if (!isScorer) {
    if (mateSalt === undefined) return action;
    const m = Math.imul(h ^ Math.imul(mateSalt + 1, 0x9e3779b1), 0x85ebca6b) >>> 0;
    return (m % 1000) / 1000 < MATE_CLAP_CELEBRATION_SHARE ? 'celebrate_teammate_clap' : action;
  }
  const u = (h % 1000) / 1000;
  if (u < KNEE_SLIDE_CELEBRATION_SHARE) return 'celebrate_knee_slide';
  // v12.85+ the rest of the goals: the fist pumped, the aeroplane, both fingers to the sky, or the run
  const rest = (u - KNEE_SLIDE_CELEBRATION_SHARE) / (1 - KNEE_SLIDE_CELEBRATION_SHARE);
  const k = Math.floor(rest * 5);
  return k < V1285_SCORER_CELEBRATIONS.length ? V1285_SCORER_CELEBRATIONS[k] : action;
}

/** v12.85+ share of the arriving team-mates drawn clapping over their heads (render-only). */
export const MATE_CLAP_CELEBRATION_SHARE = 0.35;

export function isDistanceSyncedLocomotion(action: PitchSpriteAction): boolean {
  return (
    action === 'jog' ||
    action === 'sprint' ||
    action === 'dribble_run' ||
    action === 'jockey_defend' ||
    action === 'knock_on_sprint' ||
    action === 'dribble_sprint' ||
    action === 'chase_sprint' ||
    action === 'jostle_sprint' ||
    isV1245PaceGait(action) ||
    V13_GAIT_SET.has(action)
  );
}
const V13_GAIT_SET: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>(V13_GAITS);

/** v12.45 pace gaits + the keeper shuffle: all distance-synced 1:1 with the ground covered. */
export const PITCH_V1245_PACE_GAITS: readonly PitchSpriteAction[] = [
  'walk_scan',
  'tempo_stride',
  'dribble_slow_stalk',
  'stop_and_go_burst',
  'decel_plant_cut',
  'backpedal_track',
  'gk_sidestep_shuffle',
  // v12.54 keeper gaits
  'gk_sprint_rush',
  'gk_backpedal_track',
  'gk_hold_walk_cradle',
  'gk_hold_jog_scan',
];

export function isV1245PaceGait(action: PitchSpriteAction): boolean {
  return PITCH_V1245_PACE_GAITS.includes(action);
}

/** Nominal ground speed of a gait when the caller does not pass a velocity (pitch units / s). */
const GAIT_DEFAULT_SPEED: Readonly<Partial<Record<PitchSpriteAction, number>>> = {
  sprint: 0.18,
  knock_on_sprint: 0.18,
  chase_sprint: 0.18,
  jostle_sprint: 0.17,
  dribble_sprint: 0.16,
  stop_and_go_burst: 0.17,
  dribble_run: 0.14,
  tempo_stride: 0.11,
  decel_plant_cut: 0.1,
  jog: 0.09,
  jockey_defend: 0.06,
  dribble_slow_stalk: 0.05,
  backpedal_track: 0.05,
  gk_sidestep_shuffle: 0.05,
  gk_sprint_rush: 0.16,
  gk_backpedal_track: 0.04,
  gk_hold_walk_cradle: 0.02,
  gk_hold_jog_scan: 0.05,
  walk_scan: 0.025,
  gait_accel_drive: 0.12,
  gait_curve_lean_in: 0.16,
  gait_curve_lean_out: 0.16,
  gait_walk_back: 0.02,
  gait_side_walk: 0.02,
  gait_side_shuffle: 0.05,
  gait_jockey_press: 0.05,
  gait_jockey_retreat: 0.05,
  gait_tired_walk: 0.02,
  gait_tired_jog: 0.07,
  gait_call_run: 0.09,
  gait_shield_run: 0.08,
};

/**
 * v12.73 render-only strike timing for one-shot actions (anticipation -> snap -> signature hold ->
 * recovery). The wind-up frames ease in so the loaded pose holds longest, the strike frame starts on
 * exactly the same moment as the even split (so the sim's ball / glove contact stays in sync), the
 * impact frame then holds ~1.7 frames and the follow-through recovers in the time left. Strips
 * without a strike frame, and the throw-ins / get-ups whose timers the sim sets itself, keep the
 * even split.
 */
export const PITCH_STRIKE_HOLD_FRAMES = 1.7;
/**
 * v12.75 at 2x / 4x playback the same strip plays in half the wall time, so the key pose holds longer
 * there (up to 2.6 frames) and the in-betweens after it snap through faster - but never shorter than
 * PITCH_FAST_MIN_INBETWEEN_FRAMES each. The key frames still start on their even-split moments, so the
 * sim's ball / glove contact is untouched (render only).
 */
export const PITCH_STRIKE_HOLD_FRAMES_FAST = 2.6;
export const PITCH_FAST_MIN_INBETWEEN_FRAMES = 0.4;
const STRIKE_FX_KINDS: ReadonlySet<PitchActionKeyframeFx['kind']> = new Set<PitchActionKeyframeFx['kind']>([
  'kick_arc',
  'volley_spark',
  'header_shock',
  'glove_spark',
  'save_starburst',
  'claim_glint',
  'impact_flash',
]);
const STRIKE_TIMING_EVEN: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'throw_in',
  'long_throw_in',
  'foul_get_up',
  'gk_getup_with_ball',
]);
/** The keeper's catch contact frames the sim snaps its timer to (KEEPER_CATCH_CONTACT_TIMER). */
const STRIKE_FRAME_OVERRIDES: Readonly<Partial<Record<PitchSpriteAction, number>>> = {
  gk_mid_catch: 2,
  gk_high_claim: 3,
  gk_low_scoop_collect: 2,
  gk_dive: 3,
  gk_dive_catch: 4,
  gk_low_collapse_save: 3,
};

/** Local strike / contact frame of a one-shot strip (absent: no strike, even timing). */
export const PITCH_ACTION_STRIKE_FRAME: Readonly<Partial<Record<PitchSpriteAction, number>>> = (() => {
  const out: Partial<Record<PitchSpriteAction, number>> = {};
  for (const action of Object.keys(PITCH_SPRITE_ACTION_SPECS) as PitchSpriteAction[]) {
    const spec = PITCH_SPRITE_ACTION_SPECS[action];
    if (spec.loop || STRIKE_TIMING_EVEN.has(action) || isSkillBodyAction(action)) continue;
    let frame = STRIKE_FRAME_OVERRIDES[action];
    if (frame === undefined) {
      for (const cue of PITCH_ACTION_KEYFRAME_FX[action] ?? []) {
        if (STRIKE_FX_KINDS.has(cue.kind) && (frame === undefined || cue.frame < frame)) frame = cue.frame;
      }
    }
    if (frame !== undefined && frame >= 1 && frame < spec.frameCount) out[action] = frame;
  }
  return out;
})();

/**
 * v12.74 the touch / contact frames of the one-shots that carry no strike FX: the cushion frame of every
 * trap, the boot-on-ball frame of the ball-mastery and press-escape touches and turns, the team-play
 * flick / dink / dummy step, the slide's and block's contact, the knee slide. They take the same
 * render-only timing as the strikes (each key frame starts on its even-split moment, then holds).
 */
const CONTACT_KEY_FRAMES: Readonly<Partial<Record<PitchSpriteAction, readonly number[]>>> = {
  receive_trap: [1],
  chest_trap: [3],
  trap_directional_inside: [2],
  trap_outside_speed: [2],
  trap_sole_kill: [3],
  trap_thigh: [3],
  trap_aerial_dead_kill: [3],
  trap_header_cushion: [3],
  side_trap_cushion: [2],
  dummy_leave: [3],
  chip_dink: [3],
  knockdown_header: [4],
  give_and_go_spin: [1, 4],
  dribble_cut: [2],
  sole_roll_turn: [3],
  turn_hook_inside_out: [4],
  turn_sole_drag_spin: [2, 4],
  turn_infront_lift: [3],
  mastery_magnet_touch: [2],
  mastery_shoulder_drop: [2],
  mastery_slalom_shift: [2, 6],
  mastery_tackle_hurdle: [1],
  mastery_hip_shield_roll: [4],
  mastery_low_burst_cut: [2],
  mastery_sole_drag_shuffle: [2, 4],
  mastery_rhythm_stepover: [3],
  escape_outside_hook: [2],
  escape_sole_pivot_turn: [3],
  escape_la_pausa: [1],
  escape_spin_turn: [2, 5],
  escape_body_feint: [4],
  escape_deep_shield: [3],
  escape_reverse_touch: [2],
  escape_hop_pivot_trap: [0, 3],
  escape_chip_over_tackle: [3],
  escape_pass_fake: [3],
  escape_burst_accel: [0],
  shoulder_bump_impact: [2],
  slide_tackle: [2],
  block_lunge: [3],
  wall_jump_block: [3],
  celebrate_knee_slide: [3],
  gk_one_v_one_spread: [3],
  gk_sweep_clear: [4],
  lateral_stretch_reach: [3],
  // v12.85 the motion library's touches (the strikes take their arc / spark frame)
  trap_back_to_goal_hold: [2],
  trap_half_turn_open: [2],
  trap_berbatov_cushion: [2, 5],
  trap_step_across_screen: [3],
  trap_drop_shoulder_receive: [3],
  trap_wedge_bounce: [2],
  trap_stride_push_on: [2],
  line_ride_cut_in: [3],
  byline_drag_back: [2],
  sole_roll_split: [2],
  stutter_step_freeze: [5],
  body_swerve_lean: [2],
  winger_cut_inside: [3],
  fake_cross_chop: [4],
  post_up_hold: [2],
  post_spin_off_shoulder: [2],
  shield_seal_line: [2],
  standing_poke_tackle: [3],
  standing_block_tackle: [3],
  recovery_hook_tackle: [3],
  block_sideon_brace: [3],
  // v13.0 the second motion library's touches
  ...V13_CONTACT_FRAMES,
};

/**
 * v12.74 the touch frames of each dedicated skill body: the frame its move's foot touches land in
 * (SKILL_TOUCH_BEATS through resolveSkillBodyFrame), so the ball and the boot still meet on the beat.
 */
export const PITCH_SKILL_BODY_TOUCH_FRAMES: Readonly<Partial<Record<PitchSpriteAction, readonly number[]>>> = {
  skill_croqueta: [0, 2, 4, 7],
  skill_elastico: [0, 2, 4, 7],
  skill_stepover: [0, 2, 5, 7],
  skill_feint: [0, 3, 7],
  skill_cruyff: [0, 2, 4, 7],
  skill_nutmeg: [0, 2],
  skill_sombrero: [0, 1, 7],
  skill_v_drag: [0, 2, 4, 7],
  skill_berbatov_turn: [0, 2, 6, 8],
  skill_mcgeady_spin: [0, 2, 4, 7],
  skill_ronaldo_chop: [0, 2, 4, 7],
  skill_scoop_turn: [0, 2, 5, 7],
  skill_fake_shot_stop: [0, 2, 5, 7],
};

/** v12.74 every one-shot strip's key (strike / contact / touch) frames under the snap-and-hold timing. */
export const PITCH_ACTION_KEY_FRAMES: Readonly<Partial<Record<PitchSpriteAction, readonly number[]>>> = (() => {
  const out: Partial<Record<PitchSpriteAction, readonly number[]>> = {};
  for (const action of Object.keys(PITCH_SPRITE_ACTION_SPECS) as PitchSpriteAction[]) {
    const n = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
    const strike = PITCH_ACTION_STRIKE_FRAME[action];
    const keys = strike !== undefined ? [strike] : (PITCH_SKILL_BODY_TOUCH_FRAMES[action] ?? CONTACT_KEY_FRAMES[action]);
    if (!keys) continue;
    const clean = [...new Set(keys)].filter((k) => k >= 0 && k < n).sort((a, b) => a - b);
    if (clean.length > 0) out[action] = clean;
  }
  return out;
})();

/**
 * Each frame's share of a strip whose key frames start on their even-split moments (sums to 1). Before
 * the first key the wind-up eases in (the loaded pose holds longest); each key frame holds up to
 * PITCH_STRIKE_HOLD_FRAMES and the frames up to the next key snap through the time left; after the
 * last key the follow-through settles.
 */
function keyFrameShares(n: number, keys: readonly number[], fast = false): number[] {
  const w: number[] = [];
  const k0 = keys[0];
  let pre = 0;
  for (let i = 0; i < k0; i += 1) {
    const v = 0.7 + 0.6 * (k0 === 1 ? 1 : i / (k0 - 1));
    w.push(v);
    pre += v;
  }
  for (let i = 0; i < k0; i += 1) w[i] = (w[i] * k0) / pre;
  for (let ki = 0; ki < keys.length; ki += 1) {
    const k = keys[ki];
    const next = ki + 1 < keys.length ? keys[ki + 1] : n;
    const m = next - k - 1;
    const hold =
      m <= 0
        ? 1
        : fast
          ? Math.min(PITCH_STRIKE_HOLD_FRAMES_FAST, 1 + 0.75 * m, next - k - PITCH_FAST_MIN_INBETWEEN_FRAMES * m)
          : Math.min(PITCH_STRIKE_HOLD_FRAMES, 1 + 0.45 * m);
    w.push(hold);
    if (m <= 0) continue;
    const last = ki + 1 === keys.length;
    let sum = 0;
    const seg: number[] = [];
    for (let j = 0; j < m; j += 1) {
      // between two touches the in-betweens snap evenly; after the last one the follow-through settles
      const v = last ? 1.2 - 0.4 * (m === 1 ? 0 : j / (m - 1)) : 1;
      seg.push(v);
      sum += v;
    }
    for (const v of seg) w.push((v * (next - k - hold)) / sum);
  }
  return w.map((v) => v / n);
}

/**
 * Each frame's share of a one-shot strip under the strike / contact timing (sums to 1). v12.75 a 2x /
 * 4x playback speed holds the key poses longer (PITCH_STRIKE_HOLD_FRAMES_FAST).
 */
export function resolveStrikeFrameShares(action: PitchSpriteAction, speedMult: 1 | 2 | 4 = 1): readonly number[] {
  const n = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
  const keys = PITCH_ACTION_KEY_FRAMES[action];
  if (!keys) return Array.from({ length: n }, () => 1 / n);
  return keyFrameShares(n, keys, speedMult !== 1);
}

const STRIKE_FRAME_BOUNDS = new Map<PitchSpriteAction, Float64Array>();
const STRIKE_FRAME_BOUNDS_FAST = new Map<PitchSpriteAction, Float64Array>();

/** v12.73 local frame of a one-shot strip at a linear progress (0..1) under the strike / contact timing. */
export function resolveStrikeTimedFrame(action: PitchSpriteAction, progress: number, speedMult: 1 | 2 | 4 = 1): number {
  const n = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
  const p = Math.max(0, Math.min(0.9999, progress));
  if (PITCH_ACTION_KEY_FRAMES[action] === undefined) return Math.floor(p * n);
  const cache = speedMult === 1 ? STRIKE_FRAME_BOUNDS : STRIKE_FRAME_BOUNDS_FAST;
  let bounds = cache.get(action);
  if (!bounds) {
    const shares = resolveStrikeFrameShares(action, speedMult);
    bounds = new Float64Array(n);
    let acc = 0;
    for (let i = 0; i < n; i += 1) {
      acc += shares[i];
      bounds[i] = acc;
    }
    bounds[n - 1] = 1;
    cache.set(action, bounds);
  }
  for (let i = 0; i < n; i += 1) if (p < bounds[i]) return i;
  return n - 1;
}

/**
 * v12.74 local frame of a dedicated skill body under the touch-beat timing: the same frame as
 * resolveSkillBodyFrame on every touch beat, each touch pose held, the in-betweens snapped through.
 */
export function resolveSkillBodyTimedFrame(action: PitchSpriteAction, progress: number, speedMult: 1 | 2 | 4 = 1): number {
  const t = Math.max(0, Math.min(0.9999, progress / PITCH_SKILL_BODY_END_PROGRESS));
  return resolveStrikeTimedFrame(action, t, speedMult);
}

function frameResult(
  action: PitchSpriteAction,
  localFrame: number,
  row: number,
  effectiveHz: number,
): ResolvedAgentSpriteFrame {
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  const lf = Math.max(0, Math.min(spec.frameCount - 1, Math.floor(localFrame)));
  const f = spec.frames[lf];
  return {
    action,
    frameIndex: f.frameIndex,
    localFrame: lf,
    row,
    headAnchor: f.headAnchor,
    headView: f.headView,
    effectiveHz,
  };
}

/** v12.74 share of each facing pair the square-on skill-spin frame holds (0.5: the old even split). */
export const PITCH_SKILL_SPIN_FACING_HOLD = 0.62;
/** v12.75 the same hold at 2x / 4x playback, where the whole turn plays in half the wall time. */
export const PITCH_SKILL_SPIN_FACING_HOLD_FAST = 0.7;

/** Skill-spin frame (0..7, true 360 degrees) synced to the skill move progress. */
export function resolveSkillSpinFrame(
  move: Pick<ActiveSkillMoveState, 'stage' | 'progress'>,
  speedMult: 1 | 2 | 4 = 1,
): number {
  if (move.stage === 'setup' || move.stage === 'exit') return 0;
  const s2 = Math.max(0, Math.min(0.9999, (move.progress - 0.22) / 0.52));
  // v12.74 the four square-on facings hold, the 3/4 turns snap through (even frames start where they did)
  const pair = Math.floor(s2 * 4);
  const within = s2 * 4 - pair;
  const hold = speedMult === 1 ? PITCH_SKILL_SPIN_FACING_HOLD : PITCH_SKILL_SPIN_FACING_HOLD_FAST;
  return (pair * 2 + (within < hold ? 0 : 1)) % 8;
}

/**
 * v12.85 the body a man is drawn in when the motion library dressed him (render-only): `out` is filled
 * and returned while the body plays, null otherwise (draw his engine pose). A body dressed over an engine
 * strike / touch / save meets the ball on the same moment as that strip would: its first key frame is
 * lined up with the base strip's (the clock may start inside its wind-up, or hold its loaded frame).
 */
export interface MotionDrawView {
  spriteAction: PitchSpriteAction;
  spriteAnimTimer: number;
  facingRight: boolean;
  vx: number;
  vy: number;
  /** v13.0 a drawn gait brings its own row and stride phase (absent: a motion-library body) */
  spriteRow?: number;
  animPhase?: number;
}

export function createMotionDrawView(): MotionDrawView {
  return {
    spriteAction: 'idle',
    spriteAnimTimer: 0,
    facingRight: true,
    vx: 0,
    vy: 0,
    spriteRow: undefined,
    animPhase: undefined,
  };
}

/**
 * v13.0 the steps a body is drawn taking (null: his engine pose). `alpha` is where between the last two
 * steps he is being drawn: the stride phase is blended exactly as his place on the pitch is.
 */
export function resolveGaitDrawView(
  body: Pick<PlayerAgentState, 'vx' | 'vy'> &
    Partial<Pick<PlayerAgentState, 'gaitDress' | 'spriteAnimTimer' | 'facingRight'>>,
  out: MotionDrawView,
  alpha = 1,
): MotionDrawView | null {
  const g = body.gaitDress;
  if (!isGaitDressShown(g)) {
    if (!isGaitSetShown(g)) return null;
    // standing his man up: both boots down, knees bent, breathing - not a stopped step
    out.spriteAction = 'gk_ready';
    out.spriteAnimTimer = body.spriteAnimTimer ?? 0;
    out.facingRight = body.facingRight ?? true;
    out.spriteRow = undefined;
    out.animPhase = undefined;
    out.vx = 0;
    out.vy = 0;
    return out;
  }
  out.spriteAction = g.action;
  out.spriteAnimTimer = body.spriteAnimTimer ?? 0;
  out.facingRight = (g.row & 1) === 0;
  out.spriteRow = g.row;
  out.animPhase = g.phase - (1 - alpha) * g.phaseStep;
  out.vx = body.vx;
  out.vy = body.vy;
  return out;
}

const MOTION_KEY_START = new Map<PitchSpriteAction, number>();

/** Timer (one-shot units) at which a strip enters its first key frame (0: no key frames). */
export function resolveMotionKeyStartTimer(action: PitchSpriteAction): number {
  const hit = MOTION_KEY_START.get(action);
  if (hit !== undefined) return hit;
  const keys = PITCH_ACTION_KEY_FRAMES[action];
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  let v = 0;
  if (keys && spec && !spec.loop) {
    const shares = resolveStrikeFrameShares(action, 1);
    let acc = 0;
    for (let i = 0; i < keys[0]; i += 1) acc += shares[i];
    v = acc * spec.durationSec * MOTION_DRESS_TIMER_RATE;
  }
  MOTION_KEY_START.set(action, v);
  return v;
}

export function resolveMotionDrawView(
  agent: Pick<
    PlayerAgentState,
    | 'spriteAction'
    | 'motionVariant'
    | 'motionVariantBase'
    | 'motionVariantTimer'
    | 'motionVariantKeyLead'
    | 'motionVariantFaceRight'
    | 'facingRight'
    | 'vx'
    | 'vy'
  > &
    Partial<Pick<PlayerAgentState, 'spriteAnimTimer' | 'gaitDress' | 'downFaceRight'>>,
  out: MotionDrawView,
  alpha = 1,
): MotionDrawView | null {
  return resolveMotionBodyView(agent, out) ?? resolveGaitDrawView(agent, out, alpha) ?? resolveDownBodyView(agent, out);
}

/** v13.0 an engine body on the turf, still on the side he went down on (null: he faces that way anyway). */
function resolveDownBodyView(agent: Parameters<typeof resolveMotionDrawView>[0], out: MotionDrawView): MotionDrawView | null {
  if (agent.downFaceRight === undefined || agent.downFaceRight === agent.facingRight) return null;
  out.spriteAction = agent.spriteAction;
  out.spriteAnimTimer = agent.spriteAnimTimer ?? 0;
  out.facingRight = agent.downFaceRight;
  out.spriteRow = undefined;
  out.animPhase = undefined;
  out.vx = agent.vx;
  out.vy = agent.vy;
  return out;
}
/**
 * v15.0 a kick is decided and gone in the same tick, so the ball left while the boot was still swinging
 * back. `from` is where the strip's clock stood as the ball left him: a strip that had not reached its
 * contact yet is drawn from the contact on, the follow-through stretched over the time that is left. One
 * already there (a run-up timed to the kick) keeps its clock. Render only.
 */
export function resolveStruckTimer(action: PitchSpriteAction, timer: number, from: number): number {
  const contact = resolveMotionKeyStartTimer(action);
  const end = PITCH_SPRITE_ACTION_SPECS[action].durationSec * MOTION_DRESS_TIMER_RATE;
  if (contact <= 0 || from >= contact || timer < from || timer >= end) return timer;
  return contact + 1e-4 + ((timer - from) * (end - contact)) / (end - from);
}

/** The motion-library body / gesture he is dressed in now (null: none, or its strip has played out). */
function resolveMotionBodyView(
  agent: Parameters<typeof resolveMotionDrawView>[0],
  out: MotionDrawView,
): MotionDrawView | null {
  const v = agent.motionVariant;
  if (!v || !isMotionDressShown(agent)) return null;
  const spec = PITCH_SPRITE_ACTION_SPECS[v];
  if (!spec) return null;
  out.spriteRow = undefined;
  out.animPhase = undefined;
  // v12.85+ a small gesture plays from its start, turned to its target; a celebration run loops on
  if (isV1285Emote(v) || isV13Gesture(v)) {
    const t = agent.motionVariantTimer ?? 0;
    if (!spec.loop && t >= spec.durationSec * MOTION_DRESS_TIMER_RATE) return null;
    out.spriteAction = v;
    out.spriteAnimTimer = Math.max(0, t);
    out.facingRight = agent.motionVariantFaceRight ?? agent.downFaceRight ?? agent.facingRight;
    out.vx = agent.vx;
    out.vy = agent.vy;
    return out;
  }
  const base = agent.motionVariantBase;
  // over a base strip: its key frame on the base's; put on at a touch: its key frame just after it
  const keyLead = agent.motionVariantKeyLead;
  const offset =
    keyLead !== undefined
      ? Math.max(0, resolveMotionKeyStartTimer(v) - keyLead)
      : base
        ? resolveMotionKeyStartTimer(v) - resolveMotionKeyStartTimer(base)
        : 0;
  const end = spec.durationSec * MOTION_DRESS_TIMER_RATE;
  let timer = (agent.motionVariantTimer ?? 0) + offset;
  if (timer >= end) {
    // done before the engine's own one-shot body is: he holds his finish, he does not jump back into that strip
    if (!base || agent.spriteAction !== base || spec.loop || PITCH_SPRITE_ACTION_SPECS[base].loop) return null;
    timer = end - 1e-4;
  }
  out.spriteAction = v;
  out.spriteAnimTimer = Math.max(0, timer);
  out.facingRight = agent.motionVariantFaceRight ?? agent.downFaceRight ?? agent.facingRight;
  out.vx = agent.vx;
  out.vy = agent.vy;
  return out;
}

export function resolveAgentSpriteFrame(
  agent: Pick<
    PlayerAgentState,
    'spriteAction' | 'spriteAnimTimer' | 'facingRight'
  > & {
    /** v12.50 8-direction sprite row of a locomotion action (absent: the side strip). */
    readonly spriteRow?: number;
    readonly vx?: number;
    readonly vy?: number;
    readonly dribbleTouchPhase?: number;
    /** v12.34 distance-driven gait phase (cycles); when present it drives every locomotion loop. */
    readonly animPhase?: number;
  },
  speedMult: 1 | 2 | 4 = 1,
  activeSkillMove?: Pick<ActiveSkillMoveState, 'spinPhase' | 'stage' | 'progress'> | null,
): ResolvedAgentSpriteFrame {
  const action: PitchSpriteAction = Object.prototype.hasOwnProperty.call(
    PITCH_SPRITE_ACTION_SPECS,
    agent.spriteAction,
  )
    ? agent.spriteAction
    : 'idle';
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  const sideRow: 0 | 1 = agent.facingRight ? 0 : 1;
  const row = PITCH_SPRITE_VIEW_ACTIONS.has(action) && agent.spriteRow !== undefined ? agent.spriteRow : sideRow;
  const maxVisualHz = resolvePitchSpriteMaxHz(speedMult);
  const timer = Math.max(0, agent.spriteAnimTimer);
  const cappedHz = Math.min(spec.baseHz * speedMult, maxVisualHz);

  // Skill spin: 8 yaw frames (0 right -> back -> left -> front -> right) synced to move progress
  if (action === 'skill_spin' && activeSkillMove) {
    return frameResult(action, resolveSkillSpinFrame(activeSkillMove, speedMult), row, cappedHz);
  }

  // v12.38 every other dedicated skill body (feint, stepover, elastico, croqueta, cruyff, nutmeg,
  // sombrero) plays its own 8 frames 1:1 with the move progress, holding the last frame on exit
  if (isSkillBodyAction(action)) {
    if (activeSkillMove) {
      return frameResult(action, resolveSkillBodyTimedFrame(action, activeSkillMove.progress, speedMult), row, cappedHz);
    }
    const t = timer / Math.max(0.001, spec.durationSec * PITCH_DEFAULT_TIMER_RATE);
    return frameResult(action, resolveStrikeTimedFrame(action, t, speedMult), row, cappedHz);
  }

  // One-shot actions: progress through the strip by elapsed timer and hold the last frame
  if (!spec.loop) {
    const progress = timer / Math.max(0.001, spec.durationSec * PITCH_DEFAULT_TIMER_RATE);
    return frameResult(action, resolveStrikeTimedFrame(action, progress, speedMult), row, cappedHz);
  }

  const defaultSpeed = GAIT_DEFAULT_SPEED[action] ?? 0;
  const moveSpeed =
    agent.vx !== undefined && agent.vy !== undefined
      ? Math.hypot(agent.vx, agent.vy)
      : defaultSpeed;
  const simTimerRate = computeAgentAnimTimerRate(action, moveSpeed);
  const speedScale =
    action === 'sprint' ||
    action === 'knock_on_sprint' ||
    action === 'dribble_sprint' ||
    action === 'chase_sprint' ||
    action === 'jostle_sprint' ||
    action === 'stop_and_go_burst' ||
    action === 'tempo_stride'
      ? 0.78 + Math.min(0.62, moveSpeed * 3.0)
      : action === 'dribble_run'
        ? 0.7 + Math.min(0.55, moveSpeed * 2.8)
        : action === 'jog'
          ? 0.62 + Math.min(0.45, moveSpeed * 2.4)
          : action === 'jockey_defend'
            ? 0.75 + Math.min(0.35, moveSpeed * 2.0)
            : 1.0;
  const effectiveHz = Math.min(spec.baseHz * speedScale * speedMult, maxVisualHz);

  // v12.34 stride sync: the gait frame is a pure function of the distance travelled
  if (agent.animPhase !== undefined && isDistanceSyncedLocomotion(action)) {
    const scale = PITCH_LOCOMOTION_PHASE_SCALE[speedMult];
    const cycle = (((agent.animPhase * scale) % 1) + 1) % 1;
    const stride = resolveLocomotionStrideLength(action);
    const cyclesPerSec = Math.min(PITCH_STRIDE_MAX_CYCLES_PER_SEC, stride > 0 ? moveSpeed / stride : 0);
    const rawHz = cyclesPerSec * spec.frameCount * speedMult * scale;
    // above the ceiling, snap to every 2nd / 4th key pose of the SAME cycle (feet stay on phase)
    const snap = rawHz > maxVisualHz ? (rawHz > maxVisualHz * 2 ? 4 : 2) : 1;
    // v12.57 foot-locked timing: each frame holds for the share of the stride its planted foot needs
    const local = Math.floor(resolveGaitFrameForCycle(action, cycle, spec.frameCount) / snap) * snap;
    return frameResult(action, local % spec.frameCount, row, Math.min(rawHz / snap, maxVisualHz));
  }

  // Dribble run: frame 0 is the touch contact, synced to the physics touch phase at 1x / 2x
  if (action === 'dribble_run' && speedMult !== 4 && agent.dribbleTouchPhase !== undefined) {
    const wrapped = ((agent.dribbleTouchPhase % 1) + 1) % 1;
    return frameResult(action, Math.floor(wrapped * spec.frameCount) % spec.frameCount, row, effectiveHz);
  }

  const framesPerTimerUnit = effectiveHz / Math.max(0.001, simTimerRate * speedMult);
  const localFrame = Math.floor(timer * framesPerTimerUnit) % spec.frameCount;
  return frameResult(action, localFrame, row, effectiveHz);
}

// ============================================================================
// 8. Real-Name Role Pill Styles & Ground Foot Tactical Indicator
// ============================================================================

export const PITCH_ROLE_FX_KINDS = [
  'role_radar_ring',
  'role_shield_pulse',
  'role_speed_chevron',
  'role_star_flare',
] as const;
export type PitchRoleFxKind = (typeof PITCH_ROLE_FX_KINDS)[number];

export type PitchRoleVisualCategory =
  | 'focal'
  | 'keeper'
  | 'playmaker'
  | 'anchor'
  | 'runner'
  | 'finisher'
  | 'default';

export interface PitchRoleBadgeStyle {
  readonly category: PitchRoleVisualCategory;
  readonly accentColor: string;
  readonly borderColor: string;
  readonly dotColor: string;
  readonly fxKind: PitchRoleFxKind;
  /** v12.47 the focal point's glyph on his name pill: ★ (user / neutral, gold) or ◆ (opponent, crimson) */
  readonly glyph?: string;
}

/** v12.47 the opponent's focal point: crimson-rose (◆) so it never reads as the user's gold star. */
export const OPPONENT_FOCAL_ACCENT = '#f43f5e';
export const OPPONENT_FOCAL_BORDER = 'rgba(251, 113, 133, 0.78)';
export const OPPONENT_FOCAL_DOT = '#fda4af';
export const OPPONENT_FOCAL_BAR = '#f43f5e';
export const OPPONENT_ROLE_BAR = '#fb7185';
export const USER_FOCAL_GLYPH = '★';
export const OPPONENT_FOCAL_GLYPH = '◆';

export function resolvePitchRoleBadgeStyle(
  role?: PlayerRoleId | null,
  isFocalPoint = false,
  isUserTeam = true,
): PitchRoleBadgeStyle {
  if (isFocalPoint) {
    if (isUserTeam === false) {
      return {
        category: 'focal',
        accentColor: OPPONENT_FOCAL_ACCENT,
        borderColor: OPPONENT_FOCAL_BORDER,
        dotColor: OPPONENT_FOCAL_DOT,
        fxKind: 'role_star_flare',
        glyph: OPPONENT_FOCAL_GLYPH,
      };
    }
    return {
      category: 'focal',
      accentColor: '#fbbf24',
      borderColor: 'rgba(251, 191, 36, 0.76)',
      dotColor: '#fde047',
      fxKind: 'role_star_flare',
      glyph: USER_FOCAL_GLYPH,
    };
  }
  switch (role) {
    // v12.41.0 keeper roles: cyan sweep ring / indigo shield pulse
    case 'sweeper_keeper':
      return {
        category: 'keeper',
        accentColor: '#22d3ee',
        borderColor: 'rgba(34, 211, 238, 0.7)',
        dotColor: '#67e8f9',
        fxKind: 'role_radar_ring',
      };
    case 'line_shot_stopper':
      return {
        category: 'keeper',
        accentColor: '#818cf8',
        borderColor: 'rgba(129, 140, 248, 0.72)',
        dotColor: '#a5b4fc',
        fxKind: 'role_shield_pulse',
      };
    case 'regista':
    case 'free_roam_10':
    case 'ball_playing_cb':
    case 'false_nine':
      return {
        category: 'playmaker',
        accentColor: '#38bdf8',
        borderColor: 'rgba(56, 189, 248, 0.68)',
        dotColor: '#7dd3fc',
        fxKind: 'role_radar_ring',
      };
    case 'ball_winner_anchor':
    case 'covering_stopper':
    case 'inverted_fb':
    case 'tuck_in_fb':
      return {
        category: 'anchor',
        accentColor: '#34d399',
        borderColor: 'rgba(52, 211, 153, 0.68)',
        dotColor: '#6ee7b7',
        fxKind: 'role_shield_pulse',
      };
    case 'mezzala':
    case 'overlapping_wb':
    case 'touchline_winger':
    case 'line_breaker_st':
    case 'box_to_box':
      return {
        category: 'runner',
        accentColor: '#fb923c',
        borderColor: 'rgba(251, 146, 60, 0.68)',
        dotColor: '#fdba74',
        fxKind: 'role_speed_chevron',
      };
    case 'inside_forward':
    case 'target_man':
    case 'shadow_striker':
      return {
        category: 'finisher',
        accentColor: '#f472b6',
        borderColor: 'rgba(244, 114, 182, 0.68)',
        dotColor: '#f9a8d4',
        fxKind: 'role_star_flare',
      };
    default:
      return {
        category: 'default',
        accentColor: '#94a3b8',
        borderColor: 'rgba(148, 163, 184, 0.50)',
        dotColor: '#cbd5e1',
        fxKind: 'role_radar_ring',
      };
  }
}

/** v12.84.0 the defensive core axis (line commander / breakwater): a calm sky split ring and name dot. */
export const CORE_AXIS_ACCENT = '#7dd3fc';

export function resolvePitchCoreAxisBadgeStyle(): PitchRoleBadgeStyle {
  return {
    category: 'anchor',
    accentColor: CORE_AXIS_ACCENT,
    borderColor: 'rgba(125, 211, 252, 0.72)',
    dotColor: '#bae6fd',
    fxKind: 'role_radar_ring',
  };
}

// v12.88 moved to utils so UI cards can share it without pulling in the sprite module
export { formatPitchPlayerShortName } from '../utils/playerShortName';

/** v12.47 foul spot / fouled / fouler ring colours (crimson spot, red victim, amber fouler). */
export const FOUL_HIGHLIGHT_SPOT_COLOR = '#e11d48';
export const FOUL_HIGHLIGHT_VICTIM_COLOR = '#f87171';
export const FOUL_HIGHLIGHT_FOULER_COLOR = '#fbbf24';

export interface FoulSpotHighlightDrawParams {
  readonly spot: { readonly x: number; readonly y: number };
  readonly victim: { readonly x: number; readonly y: number } | null;
  readonly fouler: { readonly x: number; readonly y: number } | null;
  readonly pixelScale: number;
  readonly radiusPx: number;
  /** 0..1 remaining share of the highlight (fades over the last 25%). */
  readonly life: number;
  /** Pulse phase in seconds; null at 4x (drawn static). */
  readonly pulsePhase: number | null;
}

/**
 * v12.47 the foul at a glance: a crimson double ring on the contact spot, a red ring under the fouled
 * player and an amber one under the fouler, held while the whistle stops play (render only).
 */
export function drawFoulSpotHighlight(ctx: CanvasRenderingContext2D, p: FoulSpotHighlightDrawParams): void {
  const fade = Math.max(0, Math.min(1, p.life / 0.25));
  if (fade <= 0.01) return;
  const pulse = p.pulsePhase === null ? 0.5 : 0.5 + 0.5 * Math.sin(p.pulsePhase * 9);
  const s = Math.max(1, p.pixelScale);
  ctx.save();
  // contact spot: crimson outer ring + inner tick ring
  ctx.globalAlpha = 0.92 * fade;
  ctx.strokeStyle = FOUL_HIGHLIGHT_SPOT_COLOR;
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.ellipse(Math.round(p.spot.x), Math.round(p.spot.y), (9 + pulse * 2) * s, (4.5 + pulse) * s, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.55 * fade;
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.ellipse(Math.round(p.spot.x), Math.round(p.spot.y), 4.5 * s, 2.2 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
  const ringAt = (pos: { readonly x: number; readonly y: number } | null, color: string) => {
    if (!pos) return;
    ctx.globalAlpha = 0.9 * fade;
    ctx.strokeStyle = 'rgba(10, 15, 28, 0.8)';
    ctx.lineWidth = 3.2 * s;
    ctx.beginPath();
    ctx.ellipse(Math.round(pos.x), Math.round(pos.y), p.radiusPx * 1.25, p.radiusPx * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8 * s;
    ctx.stroke();
  };
  ringAt(p.fouler, FOUL_HIGHLIGHT_FOULER_COLOR);
  ringAt(p.victim, FOUL_HIGHLIGHT_VICTIM_COLOR);
  ctx.restore();
}

export interface PitchFootIndicatorParams {
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  readonly teamColor: string;
  readonly isGk: boolean;
  readonly isFocalPoint: boolean;
  readonly isCarrier: boolean;
  readonly facingAngle: number;
  readonly staminaPct: number;
  readonly pulsePhase?: number;
  readonly roleRingColor?: string | null;
  readonly roleActivePulse?: number;
  /** true = user's team (sky aura + double ring), false = opponent (thin dark ring), undefined = neutral. */
  readonly isUserTeam?: boolean;
  /** v12.84.0 the side's defensive core axis: his split ring is drawn even when he is the keeper. */
  readonly coreAxisRing?: boolean;
}

/** v12.47: translucent sky-cyan aura painted under every player of the user's team (0.40 -> 0.46). */
export const USER_TEAM_FOOT_AURA_FILL = 'rgba(56, 189, 248, 0.46)';
/** v12.35: faint wider ground glow under the user's players (drawn below the aura). */
export const USER_TEAM_GROUND_GLOW_FILL = 'rgba(56, 189, 248, 0.12)';
/** v12.35: double foot ring of the user's team (pale core line over a sky main line). */
export const USER_TEAM_RING_OUTER = '#e0f2fe';
export const USER_TEAM_RING_INNER = '#38bdf8';
/** v12.47: total stroke of the bright ring: 1.8px main + 1.2px pale core (2.8 -> 3.0). */
export const USER_TEAM_RING_WIDTH = 3.0;
export const USER_TEAM_RING_OUTER_WIDTH = 1.2;
export const USER_TEAM_RING_INNER_WIDTH = 1.8;
/** v12.39: dark rim just outside the bright ring so it separates from any grass stripe. */
export const USER_TEAM_RING_DARK_RIM = 'rgba(10, 15, 28, 0.85)';
export const USER_TEAM_RING_DARK_RIM_WIDTH = 1.5;
/** v12.35: gold-white fallback pair for a user shirt that is itself sky / cyan. */
export const USER_TEAM_RING_FALLBACK_INNER = '#fde047';
export const USER_TEAM_RING_FALLBACK_OUTER = '#fffbeb';
export const USER_TEAM_FALLBACK_AURA_FILL = 'rgba(253, 224, 71, 0.44)';
export const USER_TEAM_FALLBACK_GROUND_GLOW_FILL = 'rgba(253, 224, 71, 0.11)';
/** Shirts closer than this to the sky ring colour take the gold-white fallback. */
export const USER_TEAM_RING_SKY_CLASH_DISTANCE = 90;
/** v12.35: opponents get no aura, only a very thin dark translucent ring. */
export const OPPONENT_FOOT_RING_COLOR = 'rgba(15, 23, 42, 0.35)';
export const OPPONENT_FOOT_RING_WIDTH = 1.0;
/** v12.47: the opponent ring is stroked at this globalAlpha (0.35 x 0.4 = 0.14 effective, was 0.175). */
export const OPPONENT_FOOT_RING_GLOBAL_ALPHA = 0.4;
export const OPPONENT_FOOT_RING_EFFECTIVE_ALPHA = 0.35 * OPPONENT_FOOT_RING_GLOBAL_ALPHA;
/** v12.39: pulsing carrier ring (both teams): rx x 1.48, 2.4px over a 1px dark rim. */
export const CARRIER_RING_RADIUS_MULT = 1.48;
export const CARRIER_RING_WIDTH = 2.4;
export const CARRIER_RING_DARK_RIM = 'rgba(10, 15, 28, 0.85)';
export const CARRIER_RING_DARK_RIM_WIDTH = 1;
export const OPPONENT_CARRIER_RING_MAIN = '#ffffff';
export const OPPONENT_CARRIER_RING_CORE = '#fb7185';
export const CARRIER_DIRECTION_ARROW_OUTLINE = '#0f172a';
/** v12.47 the opponent focal point's foot pulse: crimson-rose outer, pale rose inner (rgb triples). */
export const OPPONENT_FOCAL_PULSE_OUTER_RGB = '244, 63, 94';
export const OPPONENT_FOCAL_PULSE_INNER_RGB = '253, 164, 175';

/**
 * Foot ring for the user's team vs. the opponent. v12.47: user = 3.0px bright ring (over a 1.5px dark
 * rim) on a sky-cyan aura fill (0.46); opponent = thin 1.0px dark ring at 0.14 effective alpha.
 */
export function resolveFootRingStroke(
  isUserTeam: boolean | undefined,
  isCarrier: boolean,
): { readonly alpha: number; readonly lineWidth: number; readonly fill: string | null } {
  if (isUserTeam === true) {
    return { alpha: 0.96, lineWidth: USER_TEAM_RING_WIDTH, fill: USER_TEAM_FOOT_AURA_FILL };
  }
  if (isUserTeam === false) {
    return { alpha: OPPONENT_FOOT_RING_EFFECTIVE_ALPHA, lineWidth: OPPONENT_FOOT_RING_WIDTH, fill: null };
  }
  return { alpha: isCarrier ? 0.85 : 0.48, lineWidth: isCarrier ? 1.8 : 1.25, fill: null };
}

/**
 * v12.39: colours of the carrier highlight. User carrier = gold (sky on a yellow shirt) main ring
 * and arrow; opponent carrier = white ring with a rose core; neutral view = white with gold core.
 */
export function resolveCarrierHighlightColors(
  isUserTeam: boolean | undefined,
  teamColor: string,
): { readonly main: string; readonly core: string | null; readonly arrow: string } {
  if (isUserTeam === true) {
    const gold = resolveUserCarrierPointerColor(teamColor);
    return { main: gold, core: null, arrow: gold };
  }
  if (isUserTeam === false) {
    return { main: OPPONENT_CARRIER_RING_MAIN, core: OPPONENT_CARRIER_RING_CORE, arrow: OPPONENT_CARRIER_RING_MAIN };
  }
  return { main: '#f8fafc', core: USER_CARRIER_POINTER_FILL, arrow: '#fef08a' };
}

/** v12.35: true when a shirt sits in the sky / cyan family the user ring itself uses. */
export function isSkyCyanShirt(teamColor: string): boolean {
  if (colorDistanceHex(teamColor, USER_TEAM_RING_INNER) < USER_TEAM_RING_SKY_CLASH_DISTANCE) {
    return true;
  }
  // Light-to-mid blue / cyan hue (blue leads or ties green, red clearly lowest); white, royal
  // blue and navy are not sky and keep the sky ring.
  const [r, g, b] = parseRgb(teamColor);
  return b >= g - 20 && g > r + 30 && b > r + 50 && computeHexLuminance(teamColor) >= 0.38;
}

export interface UserTeamMarkPalette {
  /** Inner (coloured) line of the double foot ring; also the name-pill strip / border colour. */
  readonly inner: string;
  /** Outer (pale) line of the double foot ring. */
  readonly outer: string;
  readonly fill: string;
  readonly glow: string;
  /** True when the gold-white fallback is in use (sky / cyan user shirt). */
  readonly isFallback: boolean;
}

/**
 * v12.35: everything that marks the user's players on the turf. Always the sky-cyan family
 * (never a green tone that sinks into the grass); a sky / cyan shirt takes bright gold-white.
 */
export function resolveUserTeamMarkPalette(teamColor: string): UserTeamMarkPalette {
  if (isSkyCyanShirt(teamColor)) {
    return {
      inner: USER_TEAM_RING_FALLBACK_INNER,
      outer: USER_TEAM_RING_FALLBACK_OUTER,
      fill: USER_TEAM_FALLBACK_AURA_FILL,
      glow: USER_TEAM_FALLBACK_GROUND_GLOW_FILL,
      isFallback: true,
    };
  }
  return {
    inner: USER_TEAM_RING_INNER,
    outer: USER_TEAM_RING_OUTER,
    fill: USER_TEAM_FOOT_AURA_FILL,
    glow: USER_TEAM_GROUND_GLOW_FILL,
    isFallback: false,
  };
}

/**
 * Ring colour for the user's team (inner line of the double ring). v12.35: always sky
 * `#38bdf8`, or gold `#fde047` when the shirt itself is sky / cyan - never the kit colour and
 * never an emerald / green tone.
 */
export function resolveUserTeamRingColor(teamColor: string): string {
  return resolveUserTeamMarkPalette(teamColor).inner;
}

/** v12.35: gold pointer over the user's carrier; a yellow-ish shirt takes the sky pointer. */
export function resolveUserCarrierPointerColor(teamColor: string): string {
  return colorDistanceHex(teamColor, USER_CARRIER_POINTER_FILL) < 120
    ? USER_CARRIER_POINTER_ALT_FILL
    : USER_CARRIER_POINTER_FILL;
}

export function drawPitchFootIndicator(
  ctx: CanvasRenderingContext2D,
  params: PitchFootIndicatorParams,
): void {
  const {
    x,
    y,
    radiusPx,
    teamColor,
    isGk,
    isFocalPoint,
    isCarrier,
    facingAngle,
    staminaPct,
    pulsePhase = 0,
    roleRingColor = null,
    roleActivePulse = 0,
    isUserTeam,
    coreAxisRing = false,
  } = params;
  const rx = Math.max(6, radiusPx);
  const ry = Math.max(3, rx * 0.46);
  const cx = Math.round(x);
  const cy = Math.round(y);

  ctx.save();

  const ringStroke = resolveFootRingStroke(isUserTeam, isCarrier);
  if (isUserTeam === true) {
    // v12.47: all 11 of the user's players - ground glow, sky aura, a 1.5px dark rim, then the bright
    // 1.8px main + 1.2px pale core ring (3.0px) that reads on any grass stripe
    const mark = resolveUserTeamMarkPalette(teamColor);
    ctx.fillStyle = mark.glow;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.34, ry * 1.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mark.fill;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    const coreGrow = (USER_TEAM_RING_INNER_WIDTH + USER_TEAM_RING_OUTER_WIDTH) * 0.5;
    const rimGrow = coreGrow + (USER_TEAM_RING_OUTER_WIDTH + USER_TEAM_RING_DARK_RIM_WIDTH) * 0.5;
    ctx.strokeStyle = USER_TEAM_RING_DARK_RIM;
    ctx.lineWidth = USER_TEAM_RING_DARK_RIM_WIDTH;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + rimGrow, ry + rimGrow, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hexToRgba(mark.inner, ringStroke.alpha);
    ctx.lineWidth = USER_TEAM_RING_INNER_WIDTH;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hexToRgba(mark.outer, ringStroke.alpha);
    ctx.lineWidth = USER_TEAM_RING_OUTER_WIDTH;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + coreGrow, ry + coreGrow, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (isUserTeam === false) {
    // v12.47: the opponent ring steps back (0.14 effective alpha) so the user XI pops
    ctx.globalAlpha = OPPONENT_FOOT_RING_GLOBAL_ALPHA;
    ctx.strokeStyle = OPPONENT_FOOT_RING_COLOR;
    ctx.lineWidth = OPPONENT_FOOT_RING_WIDTH;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    ctx.strokeStyle = hexToRgba(isGk ? '#facc15' : teamColor, ringStroke.alpha);
    ctx.lineWidth = ringStroke.lineWidth;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if ((!isGk || coreAxisRing) && !isFocalPoint && roleRingColor) {
    const roleAlpha = Math.min(0.88, 0.44 + Math.max(0, Math.min(1, roleActivePulse)) * 0.36);
    ctx.strokeStyle = hexToRgba(roleRingColor, roleAlpha);
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      rx * 1.18,
      ry * 1.18,
      0,
      Math.PI * 0.12,
      Math.PI * 0.88,
    );
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      rx * 1.18,
      ry * 1.18,
      0,
      Math.PI * 1.12,
      Math.PI * 1.88,
    );
    ctx.stroke();
  }

  if (!isGk && isFocalPoint) {
    const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 4.2);
    const outerRx = rx * (1.28 + pulse * 0.11);
    const outerRy = ry * (1.28 + pulse * 0.11);
    // v12.47 the opponent's focal man pulses crimson-rose, the user's stays gold
    const oppFocal = isUserTeam === false;
    const outerRgb = oppFocal ? OPPONENT_FOCAL_PULSE_OUTER_RGB : '251, 191, 36';
    const innerRgb = oppFocal ? OPPONENT_FOCAL_PULSE_INNER_RGB : '254, 240, 138';
    ctx.strokeStyle = `rgba(${outerRgb}, ${(isCarrier ? 0.68 + pulse * 0.28 : 0.48 + pulse * 0.36).toFixed(2)})`;
    ctx.lineWidth = isCarrier ? 2.2 : 1.7;
    ctx.beginPath();
    ctx.ellipse(cx, cy, outerRx, outerRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${innerRgb}, ${(0.72 + pulse * 0.24).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.16, ry * 1.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (isCarrier) {
    // v12.39: pulsing carrier ring for both teams (rx x 1.48, 2.4px over a 1px dark rim) and a
    // navy-outlined direction arrow - who has the ball reads instantly at any zoom
    const hl = resolveCarrierHighlightColors(isUserTeam, teamColor);
    const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 6.0);
    const ringMult = CARRIER_RING_RADIUS_MULT * (1 + pulse * 0.05);
    const crx = rx * ringMult;
    const cry = ry * ringMult;
    const rimGrow = (CARRIER_RING_WIDTH + CARRIER_RING_DARK_RIM_WIDTH) * 0.5;
    ctx.strokeStyle = CARRIER_RING_DARK_RIM;
    ctx.lineWidth = CARRIER_RING_DARK_RIM_WIDTH;
    ctx.beginPath();
    ctx.ellipse(cx, cy, crx + rimGrow, cry + rimGrow, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.8 + pulse * 0.2;
    ctx.strokeStyle = hl.main;
    ctx.lineWidth = CARRIER_RING_WIDTH;
    ctx.beginPath();
    ctx.ellipse(cx, cy, crx, cry, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (hl.core) {
      ctx.strokeStyle = hl.core;
      ctx.lineWidth = CARRIER_RING_WIDTH * 0.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, crx, cry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const dirX = Math.cos(facingAngle);
    const dirY = Math.sin(facingAngle);
    const tipX = cx + dirX * (crx + rimGrow + 3.2);
    const tipY = cy + dirY * (cry + rimGrow + 3.2);
    const perpX = -dirY;
    const perpY = dirX;
    const chevLen = Math.max(4, rx * 0.4);

    ctx.fillStyle = hl.arrow;
    ctx.strokeStyle = CARRIER_DIRECTION_ARROW_OUTLINE;
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(
      tipX - dirX * chevLen + perpX * (chevLen * 0.6),
      tipY - dirY * chevLen + perpY * (chevLen * 0.6),
    );
    ctx.lineTo(
      tipX - dirX * chevLen - perpX * (chevLen * 0.6),
      tipY - dirY * chevLen - perpY * (chevLen * 0.6),
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (!isGk && staminaPct < 65) {
    const frac = Math.max(0.15, Math.min(1, staminaPct / 100));
    ctx.strokeStyle =
      staminaPct < 40
        ? 'rgba(244, 63, 94, 0.92)'
        : staminaPct < 55
          ? 'rgba(251, 146, 60, 0.88)'
          : 'rgba(250, 204, 21, 0.82)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      rx * 1.12,
      ry * 1.12,
      0,
      Math.PI * 0.5 - Math.PI * frac * 0.55,
      Math.PI * 0.5 + Math.PI * frac * 0.55,
    );
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// 8b. v12.35 TV Broadcast Ribbon, Card Flash & Highlight Outcome Captions
// ============================================================================

/** Opaque dark navy body of the TV-style restart / foul / card ribbon. */
export const BROADCAST_BANNER_BODY_COLOR = '#0c1320';
export const BROADCAST_BANNER_TEXT_COLOR = '#f8fafc';
export const BROADCAST_BANNER_DEFAULT_ACCENT = '#38bdf8';
export const BROADCAST_BANNER_HEIGHT = 22;
export const BROADCAST_BANNER_TEAM_BAR_W = 5;
export const BROADCAST_BANNER_ICON_SIZE = 10;
export const BROADCAST_BANNER_FONT = '800 11px system-ui, sans-serif';
/** Quick fade-in and a slightly longer fade-out, both taken from `ttl / maxTtl`. */
export const BROADCAST_BANNER_FADE_IN_SEC = 0.12;
export const BROADCAST_BANNER_FADE_OUT_SEC = 0.2;
export const CARD_FLASH_YELLOW = '#facc15';
export const CARD_FLASH_RED = '#ef4444';
export const CARD_FLASH_OUTLINE = '#0f172a';
/** Card over the booked player's head, in sprite pixels (before the pop scale). */
export const CARD_FLASH_W = 6;
export const CARD_FLASH_H = 8;
export const CARD_FLASH_POP_SEC = 0.16;
export const CARD_FLASH_FADE_OUT_SEC = 0.18;

export type PitchBroadcastBannerIcon = 'flag' | 'whistle' | 'ball' | 'yellow_card' | 'red_card';

export interface PitchBroadcastBannerVisual {
  readonly text: string;
  readonly icon: PitchBroadcastBannerIcon;
  readonly accent: string;
}

const BROADCAST_BANNER_ICON_BY_KIND: Record<PitchBroadcastBannerKind, PitchBroadcastBannerIcon> = {
  throw_in: 'flag',
  corner_kick: 'flag',
  free_kick: 'whistle',
  penalty_kick: 'whistle',
  foul: 'whistle',
  goal_kick: 'ball',
  goal: 'ball',
  yellow_card: 'yellow_card',
  red_card: 'red_card',
  var_offside: 'whistle',
  offside: 'flag',
  added_time: 'flag',
  final_whistle: 'whistle',
};

/**
 * Kinds whose second half names the player (when the engine supplies one) instead of the club.
 * v12.50 a free kick / penalty given for a foul on the pitch names the offence there instead.
 */
const BROADCAST_BANNER_PLAYER_KINDS: readonly PitchBroadcastBannerKind[] = [
  'foul',
  'yellow_card',
  'red_card',
  'goal',
  'free_kick',
  'penalty_kick',
  // v12.56 the board reads "+3분", the whistle "45+3'"
  'added_time',
  'final_whistle',
];

/** Kinds the Director's own centre-screen reveal banner already announces (never drawn twice). */
export function isBroadcastBannerCoveredByDirector(kind: PitchBroadcastBannerKind): boolean {
  return kind === 'goal' || kind === 'var_offside';
}

function resolveBroadcastBannerAccent(kind: PitchBroadcastBannerKind, accentColor: string): string {
  const trimmed = accentColor.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed) || /^rgba?\(/.test(trimmed)) return trimmed;
  if (kind === 'yellow_card') return CARD_FLASH_YELLOW;
  if (kind === 'red_card') return CARD_FLASH_RED;
  return BROADCAST_BANNER_DEFAULT_ACCENT;
}

/**
 * Pure text / icon / accent of the broadcast ribbon. Restarts read `${title} · ${club}`;
 * fouls, cards and goals read `${title} · ${player}` and fall back to the club.
 */
export function resolveBroadcastBannerVisual(
  banner: {
    readonly kind: PitchBroadcastBannerKind;
    readonly title: string;
    readonly subtitle?: string;
    readonly accentColor: string;
  },
  teamShortName: string,
): PitchBroadcastBannerVisual {
  const title = banner.title.trim();
  const subtitle = banner.subtitle?.trim() ?? '';
  const team = teamShortName.trim();
  const second = BROADCAST_BANNER_PLAYER_KINDS.includes(banner.kind) && subtitle ? subtitle : team;
  return {
    text: second ? `${title} · ${second}` : title,
    icon: BROADCAST_BANNER_ICON_BY_KIND[banner.kind] ?? 'whistle',
    accent: resolveBroadcastBannerAccent(banner.kind, banner.accentColor ?? ''),
  };
}

/** 0..1 ribbon opacity: 0.12s in, hold, last 0.2s out. */
export function resolveBroadcastBannerAlpha(ttl: number, maxTtl: number): number {
  if (!(ttl > 0)) return 0;
  const total = Math.max(ttl, maxTtl, 0.01);
  const elapsed = total - ttl;
  const fadeIn = Math.min(1, (elapsed + 1 / 60) / BROADCAST_BANNER_FADE_IN_SEC);
  const fadeOut = Math.min(1, ttl / BROADCAST_BANNER_FADE_OUT_SEC);
  return Math.max(0, Math.min(fadeIn, fadeOut));
}

/** Card pop: scales in past full size, settles to 1.0 and holds. */
export function resolveCardFlashScale(ttl: number, maxTtl: number): number {
  const total = Math.max(ttl, maxTtl, 0.01);
  const elapsed = Math.max(0, total - ttl);
  if (elapsed < CARD_FLASH_POP_SEC) return 0.4 + (elapsed / CARD_FLASH_POP_SEC) * 0.8;
  const settle = Math.min(1, (elapsed - CARD_FLASH_POP_SEC) / 0.09);
  return 1.2 - settle * 0.2;
}

export function resolveCardFlashAlpha(ttl: number): number {
  if (!(ttl > 0)) return 0;
  return Math.min(1, ttl / CARD_FLASH_FADE_OUT_SEC);
}

/** 10x10 pixel icon of the ribbon, drawn from rects only (no emoji / font dependency). */
export function drawBroadcastBannerIcon(
  ctx: CanvasRenderingContext2D,
  icon: PitchBroadcastBannerIcon,
  x: number,
  y: number,
  accent: string,
): void {
  const ox = Math.round(x);
  const oy = Math.round(y);
  const px = (col: number, row: number, w: number, h: number) => {
    ctx.fillRect(ox + col, oy + row, w, h);
  };
  if (icon === 'flag') {
    ctx.fillStyle = '#e2e8f0';
    px(1, 0, 1, 10);
    ctx.fillStyle = '#94a3b8';
    px(0, 9, 4, 1);
    ctx.fillStyle = accent;
    px(2, 0, 3, 1);
    px(2, 1, 5, 1);
    px(2, 2, 7, 1);
    px(2, 3, 5, 1);
    px(2, 4, 3, 1);
    return;
  }
  if (icon === 'whistle') {
    ctx.fillStyle = '#94a3b8';
    px(2, 0, 2, 2);
    ctx.fillStyle = '#e2e8f0';
    px(1, 2, 9, 1);
    px(0, 3, 10, 2);
    px(0, 5, 6, 3);
    ctx.fillStyle = '#94a3b8';
    px(1, 8, 4, 1);
    ctx.fillStyle = BROADCAST_BANNER_BODY_COLOR;
    px(2, 5, 2, 2);
    ctx.fillStyle = accent;
    px(8, 6, 1, 1);
    px(9, 7, 1, 1);
    return;
  }
  if (icon === 'ball') {
    ctx.fillStyle = '#f8fafc';
    px(3, 0, 4, 1);
    px(2, 1, 6, 1);
    px(1, 2, 8, 1);
    px(0, 3, 10, 4);
    px(1, 7, 8, 1);
    px(2, 8, 6, 1);
    px(3, 9, 4, 1);
    ctx.fillStyle = '#0f172a';
    px(4, 4, 2, 2);
    px(4, 1, 2, 1);
    px(4, 8, 2, 1);
    px(1, 4, 1, 2);
    px(8, 4, 1, 2);
    return;
  }
  // Yellow / red card: dark outline, flat card, one-pixel top sheen
  ctx.fillStyle = CARD_FLASH_OUTLINE;
  px(1, 0, 8, 10);
  ctx.fillStyle = icon === 'red_card' ? CARD_FLASH_RED : CARD_FLASH_YELLOW;
  px(2, 1, 6, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  px(2, 1, 6, 1);
}

export interface BroadcastRibbonDrawParams {
  readonly visual: PitchBroadcastBannerVisual;
  /** Real match-kit shirt colour of the banner's team (left bar). */
  readonly teamColor: string;
  readonly centerX: number;
  readonly top: number;
  readonly maxWidth: number;
  readonly alpha: number;
  /** Horizontal slide offset in px (0 = settled; always 0 at 4x). */
  readonly slideX?: number;
}

/**
 * Slim screen-space TV ribbon: opaque navy body, team-colour left bar, accent border and
 * underline, pixel icon and bold text. Every coordinate is snapped to whole pixels.
 */
export function drawBroadcastRibbon(
  ctx: CanvasRenderingContext2D,
  params: BroadcastRibbonDrawParams,
): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const { visual, teamColor, centerX, top, maxWidth, alpha, slideX = 0 } = params;
  const h = BROADCAST_BANNER_HEIGHT;
  const barW = BROADCAST_BANNER_TEAM_BAR_W;
  const iconSize = BROADCAST_BANNER_ICON_SIZE;
  const padL = 7;
  const gap = 6;
  const padR = 9;
  ctx.save();
  ctx.font = BROADCAST_BANNER_FONT;
  const chrome = barW + padL + iconSize + gap + padR;
  const textMax = Math.max(24, Math.floor(maxWidth - chrome));
  const textW = Math.min(textMax, Math.ceil(ctx.measureText(visual.text).width));
  const w = chrome + textW;
  const x = Math.round(centerX - w / 2 + slideX);
  const y = Math.round(top);

  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = BROADCAST_BANNER_BODY_COLOR;
  ctx.fillRect(x, y, w, h);
  // Accent hairline frame + bold underline
  ctx.strokeStyle = visual.accent;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = visual.accent;
  ctx.fillRect(x, y + h - 2, w, 2);
  // Team bar in the shirt actually worn on the pitch, with a pale separator
  ctx.fillStyle = teamColor;
  ctx.fillRect(x + 1, y + 1, barW, h - 3);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
  ctx.fillRect(x + 1 + barW, y + 1, 1, h - 3);
  if (colorDistanceHex(teamColor, BROADCAST_BANNER_BODY_COLOR) < 70) {
    // A navy / black shirt would sink into the body: give the bar a pale inner core
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.fillRect(x + 2, y + 3, barW - 2, h - 7);
  }

  drawBroadcastBannerIcon(
    ctx,
    visual.icon,
    x + barW + padL,
    y + Math.floor((h - 2 - iconSize) / 2),
    visual.accent,
  );

  ctx.fillStyle = BROADCAST_BANNER_TEXT_COLOR;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(visual.text, x + barW + padL + iconSize + gap, y + (h - 2) / 2 + 0.5, textMax);
  ctx.restore();
  return { x, y, w, h };
}

/**
 * Vivid pixel card above the booked player's head. `(x, y)` is the bottom-centre of the card,
 * `unit` the size of one sprite pixel on screen and `scale` the pop scale.
 */
export function drawPixelCardFlash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: number,
  color: 'yellow' | 'red',
  scale = 1,
  alpha = 1,
): void {
  const u = Math.max(1, Math.round(unit));
  const w = Math.max(2 * u, Math.round(CARD_FLASH_W * u * scale));
  const h = Math.max(3 * u, Math.round(CARD_FLASH_H * u * scale));
  const left = Math.round(x - w / 2);
  const top = Math.round(y - h);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = CARD_FLASH_OUTLINE;
  ctx.fillRect(left - u, top - u, w + 2 * u, h + 2 * u);
  ctx.fillStyle = color === 'red' ? CARD_FLASH_RED : CARD_FLASH_YELLOW;
  ctx.fillRect(left, top, w, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fillRect(left, top, w, u);
  ctx.restore();
}

/** Short natural noun for the finishing action of each highlight pattern. */
export const HIGHLIGHT_PATTERN_SHOT_LABELS: Record<HighlightPatternId, string> = {
  wing_cross_header: '헤더 슛',
  cutback_finish: '컷백 마무리',
  through_ball_1v1: '일대일 슛',
  cut_inside_curler: '감아차기',
  corner_kick: '코너킥 헤더',
  direct_free_kick: '프리킥',
  high_press_counter: '역습 슛',
  u_buildup_switch: '반대 전환 슛',
  rebound_finish: '세컨볼 슛',
  penalty_kick: '페널티킥',
};

/** Routes whose finish reads better than the pattern's (others fall back to the pattern). */
export const HIGHLIGHT_ROUTE_SHOT_LABELS: Partial<Record<AttackRouteId, string>> = {
  solo_dribble: '드리블 돌파 슛',
  long_range_cannon: '중거리 슛',
  tiki_taka_triangle: '패스 연계 슛',
  low_block_counter: '역습 슛',
};

/** Distinctive shot styles that name the strike itself. */
export const HIGHLIGHT_SHOT_STYLE_LABELS: Partial<Record<PitchShotStyleId, string>> = {
  finesse_curler: '감아차기',
  trivela_curler: '아웃프런트 슛',
  knuckleball: '무회전 슛',
  chip_lob: '칩슛',
  first_time_volley: '발리 슛',
  power_header: '헤더 슛',
};

const HIGHLIGHT_OUTCOME_PHRASES: Record<HighlightOutcomeType, string> = {
  goal: '골!',
  save: '골키퍼 선방!',
  woodwork: '골대 강타!',
  blocked: '수비 블록!',
  near_miss: '골문을 벗어납니다',
  var_offside: '오프사이드',
};

const HIGHLIGHT_SET_PIECE_PATTERNS: readonly HighlightPatternId[] = [
  'penalty_kick',
  'direct_free_kick',
  'corner_kick',
];

/** The shot noun on its own (set piece first, then shot style, route, pattern). */
export function resolveHighlightShotLabel(
  pattern: HighlightPatternId,
  route?: AttackRouteId | null,
  shotStyle?: PitchShotStyleId | null,
): string {
  if (HIGHLIGHT_SET_PIECE_PATTERNS.includes(pattern)) return HIGHLIGHT_PATTERN_SHOT_LABELS[pattern];
  const byStyle = shotStyle ? HIGHLIGHT_SHOT_STYLE_LABELS[shotStyle] : undefined;
  if (byStyle) return byStyle;
  const byRoute = route ? HIGHLIGHT_ROUTE_SHOT_LABELS[route] : undefined;
  return byRoute ?? HIGHLIGHT_PATTERN_SHOT_LABELS[pattern] ?? '슛';
}

/**
 * Caption for a highlight that did not end in a goal, in commentary order: the shot first,
 * then what happened to it - `헤더 슛 · 골키퍼 선방!`, `중거리 슛 · 골문을 벗어납니다`.
 */
export function resolveHighlightOutcomeCaption(
  outcome: HighlightOutcomeType,
  pattern: HighlightPatternId,
  route?: AttackRouteId | null,
  shotStyle?: PitchShotStyleId | null,
): string {
  return `${resolveHighlightShotLabel(pattern, route, shotStyle)} · ${HIGHLIGHT_OUTCOME_PHRASES[outcome] ?? ''}`;
}

// ============================================================================
// 9. Fixed-Size 48-Slot FX Ring Buffer (12 Action Cues + 8 Field + 4 Role FX)
// ============================================================================

export type ActivePitchFxCueId = Exclude<PitchFxCueId, 'none'>;

export const PITCH_FIELD_FX_KINDS = [
  'skid_mark',
  'dust_burst',
  'puff_cloud',
  'turf_spray',
  'kick_arc',
  'spin_arc',
  'foot_ring',
  'comet_tail',
  'save_starburst',
  'speed_lines',
  'air_ring',
  'goal_confetti',
  'impact_flash',
  'woodwork_spark',
  // v12.45 keeper hands: glove sparks on a catch / punch, a small glint on the high claim
  'glove_spark',
  'claim_glint',
  // v12.59 the strike shockwave (power drives, volleys, scissors / bicycle kicks) and the touch spark
  // of a first-time pass
  'strike_shockwave',
  'touch_spark',
  // v13.0 grains thrown along a hard strike, sparks off the frame of the goal, torn turf, the arc of a
  // glove, a small burst over the stand and falling paper in a final
  'strike_grain',
  'metal_spark',
  'turf_shard',
  'save_arc',
  'sky_burst',
  'final_paper',
  // v15.0 the burst at a contact and the thump running out over the turf from it
  'hit_star',
  'ground_ring',
] as const;
export type PitchFieldFxKind = (typeof PITCH_FIELD_FX_KINDS)[number];
export type PitchFxKind = ActivePitchFxCueId | PitchFieldFxKind | PitchRoleFxKind;

export type PitchFxDrawShape =
  | 'dust'
  | 'arc'
  | 'flash'
  | 'ribbon'
  | 'wake'
  | 'streak'
  | 'spark'
  | 'shock'
  | 'pulse'
  | 'halo'
  | 'skid'
  | 'chevron'
  | 'star'
  | 'cloud'
  | 'spray'
  | 'crescent'
  | 'ring'
  | 'starburst'
  | 'speed_line'
  | 'confetti'
  | 'shockwave'
  | 'cone'
  | 'shard'
  | 'sky_burst'
  | 'paper'
  | 'hitstar'
  | 'groundring';

export interface PitchFxVisualSpec {
  readonly kind: PitchFxKind;
  readonly shape: PitchFxDrawShape;
  readonly defaultColor: string;
  readonly defaultTtl: number;
  readonly baseSize: number;
  readonly burstCount: number;
  readonly baseSpeed: number;
  readonly drag: number;
  readonly gravityZ: number;
}

export const PITCH_FX_VISUAL_REGISTRY: Readonly<
  Record<PitchFxKind, PitchFxVisualSpec>
> = {
  spin_dust: {
    kind: 'spin_dust',
    shape: 'dust',
    defaultColor: '#e2e8f0',
    defaultTtl: 0.42,
    baseSize: 2.6,
    burstCount: 4,
    baseSpeed: 0.058,
    drag: 3.2,
    gravityZ: 0.4,
  },
  feint_ghost: {
    kind: 'feint_ghost',
    shape: 'streak',
    defaultColor: '#7dd3fc',
    defaultTtl: 0.28,
    baseSize: 2.2,
    burstCount: 2,
    baseSpeed: 0.025,
    drag: 2.4,
    gravityZ: 0,
  },
  flick_arc: {
    kind: 'flick_arc',
    shape: 'arc',
    defaultColor: '#fde047',
    defaultTtl: 0.40,
    baseSize: 3.0,
    burstCount: 4,
    baseSpeed: 0.062,
    drag: 1.8,
    gravityZ: 1.2,
  },
  nutmeg_flash: {
    kind: 'nutmeg_flash',
    shape: 'flash',
    defaultColor: '#f472b6',
    defaultTtl: 0.26,
    baseSize: 3.6,
    burstCount: 3,
    baseSpeed: 0.072,
    drag: 2.8,
    gravityZ: 0,
  },
  curve_ribbon: {
    kind: 'curve_ribbon',
    shape: 'ribbon',
    defaultColor: '#38bdf8',
    defaultTtl: 0.38,
    baseSize: 3.2,
    burstCount: 3,
    baseSpeed: 0.032,
    drag: 2.2,
    gravityZ: 0,
  },
  knuckle_wake: {
    kind: 'knuckle_wake',
    shape: 'wake',
    defaultColor: '#c084fc',
    defaultTtl: 0.36,
    baseSize: 3.2,
    burstCount: 3,
    baseSpeed: 0.048,
    drag: 2.6,
    gravityZ: 0,
  },
  power_streak: {
    kind: 'power_streak',
    shape: 'streak',
    defaultColor: '#fb923c',
    defaultTtl: 0.34,
    baseSize: 4.0,
    burstCount: 6,
    baseSpeed: 0.10,
    drag: 2.0,
    gravityZ: 0,
  },
  volley_spark: {
    kind: 'volley_spark',
    shape: 'spark',
    defaultColor: '#facc15',
    defaultTtl: 0.4,
    baseSize: 5.2,
    burstCount: 8,
    baseSpeed: 0.12,
    drag: 3.0,
    gravityZ: 0.85,
  },
  header_shock: {
    kind: 'header_shock',
    shape: 'shock',
    defaultColor: '#f8fafc',
    defaultTtl: 0.46,
    baseSize: 9.8,
    burstCount: 2,
    baseSpeed: 0.03,
    drag: 1.4,
    gravityZ: 0,
  },
  wall_pass_pulse: {
    kind: 'wall_pass_pulse',
    shape: 'pulse',
    defaultColor: '#34d399',
    defaultTtl: 0.40,
    baseSize: 6.4,
    burstCount: 2,
    baseSpeed: 0.025,
    drag: 1.4,
    gravityZ: 0,
  },
  pausa_halo: {
    kind: 'pausa_halo',
    shape: 'halo',
    defaultColor: '#fbbf24',
    defaultTtl: 0.52,
    baseSize: 7.8,
    burstCount: 2,
    baseSpeed: 0.015,
    drag: 1.2,
    gravityZ: 0,
  },
  duel_spark: {
    kind: 'duel_spark',
    shape: 'spark',
    defaultColor: '#fde047',
    defaultTtl: 0.28,
    baseSize: 3.6,
    burstCount: 5,
    baseSpeed: 0.09,
    drag: 3.2,
    gravityZ: 0.7,
  },
  skid_mark: {
    kind: 'skid_mark',
    shape: 'skid',
    defaultColor: '#365314',
    defaultTtl: 1.35,
    baseSize: 4.8,
    burstCount: 1,
    baseSpeed: 0.01,
    drag: 4.0,
    gravityZ: 0,
  },
  dust_burst: {
    kind: 'dust_burst',
    shape: 'dust',
    defaultColor: '#e7e5e4',
    defaultTtl: 0.36,
    baseSize: 2.3,
    burstCount: 4,
    baseSpeed: 0.06,
    drag: 3.6,
    gravityZ: 0.5,
  },
  // v12.31.0 field FX: soft pixel puff clouds, turf spray, kick crescents, spin arcs, foot rings, comet tail
  puff_cloud: {
    kind: 'puff_cloud',
    shape: 'cloud',
    defaultColor: '#f1f5e9',
    defaultTtl: 0.46,
    baseSize: 3.4,
    burstCount: 3,
    baseSpeed: 0.03,
    drag: 4.2,
    gravityZ: 0.18,
  },
  turf_spray: {
    kind: 'turf_spray',
    shape: 'spray',
    defaultColor: '#3f8f3a',
    defaultTtl: 0.4,
    baseSize: 1.6,
    burstCount: 5,
    baseSpeed: 0.075,
    drag: 3.0,
    gravityZ: 0.9,
  },
  kick_arc: {
    kind: 'kick_arc',
    shape: 'crescent',
    defaultColor: '#f8fafc',
    defaultTtl: 0.26,
    baseSize: 8.4,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  spin_arc: {
    kind: 'spin_arc',
    shape: 'crescent',
    defaultColor: '#fde68a',
    defaultTtl: 0.26,
    baseSize: 7.5,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  foot_ring: {
    kind: 'foot_ring',
    shape: 'ring',
    defaultColor: '#e0f2fe',
    defaultTtl: 0.3,
    baseSize: 4.2,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  comet_tail: {
    kind: 'comet_tail',
    shape: 'streak',
    defaultColor: '#fef3c7',
    defaultTtl: 0.16,
    baseSize: 3.2,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  role_radar_ring: {
    kind: 'role_radar_ring',
    shape: 'pulse',
    defaultColor: '#38bdf8',
    defaultTtl: 0.48,
    baseSize: 6.2,
    burstCount: 1,
    baseSpeed: 0.01,
    drag: 1.2,
    gravityZ: 0,
  },
  role_shield_pulse: {
    kind: 'role_shield_pulse',
    shape: 'halo',
    defaultColor: '#34d399',
    defaultTtl: 0.46,
    baseSize: 6.0,
    burstCount: 1,
    baseSpeed: 0.01,
    drag: 1.2,
    gravityZ: 0,
  },
  role_speed_chevron: {
    kind: 'role_speed_chevron',
    shape: 'chevron',
    defaultColor: '#fb923c',
    defaultTtl: 0.44,
    baseSize: 4.2,
    burstCount: 2,
    baseSpeed: 0.072,
    drag: 2.4,
    gravityZ: 0,
  },
  role_star_flare: {
    kind: 'role_star_flare',
    shape: 'star',
    defaultColor: '#fbbf24',
    defaultTtl: 0.5,
    baseSize: 4.4,
    burstCount: 2,
    baseSpeed: 0.045,
    drag: 2.0,
    gravityZ: 0.25,
  },
  save_starburst: {
    kind: 'save_starburst',
    shape: 'starburst',
    defaultColor: '#fef08a',
    defaultTtl: 0.3,
    baseSize: 5.2,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  speed_lines: {
    kind: 'speed_lines',
    shape: 'speed_line',
    defaultColor: '#e0f2fe',
    defaultTtl: 0.2,
    baseSize: 5.4,
    burstCount: 3,
    baseSpeed: 0.065,
    drag: 1.8,
    gravityZ: 0,
  },
  air_ring: {
    kind: 'air_ring',
    shape: 'ring',
    defaultColor: '#bae6fd',
    defaultTtl: 0.28,
    baseSize: 4.8,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  goal_confetti: {
    kind: 'goal_confetti',
    shape: 'confetti',
    defaultColor: '#fde047',
    defaultTtl: 0.78,
    baseSize: 2.4,
    burstCount: 10,
    baseSpeed: 0.095,
    drag: 1.8,
    gravityZ: 0.65,
  },
  impact_flash: {
    kind: 'impact_flash',
    shape: 'flash',
    defaultColor: '#fffbeb',
    defaultTtl: 0.065,
    baseSize: 5.6,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  woodwork_spark: {
    kind: 'woodwork_spark',
    shape: 'spark',
    defaultColor: '#fde68a',
    defaultTtl: 0.34,
    baseSize: 4.2,
    burstCount: 5,
    baseSpeed: 0.088,
    drag: 2.4,
    gravityZ: 0.7,
  },
  glove_spark: {
    kind: 'glove_spark',
    shape: 'spark',
    defaultColor: '#f1f5f9',
    defaultTtl: 0.26,
    baseSize: 3.0,
    burstCount: 4,
    baseSpeed: 0.06,
    drag: 3.2,
    gravityZ: 0.5,
  },
  claim_glint: {
    kind: 'claim_glint',
    shape: 'star',
    defaultColor: '#fefce8',
    defaultTtl: 0.3,
    baseSize: 3.4,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  strike_shockwave: {
    kind: 'strike_shockwave',
    shape: 'shockwave',
    defaultColor: '#fde68a',
    defaultTtl: 0.24,
    baseSize: 6.4,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  strike_grain: {
    kind: 'strike_grain',
    shape: 'cone',
    defaultColor: '#fef3c7',
    defaultTtl: 0.28,
    baseSize: 3,
    burstCount: 5,
    baseSpeed: 0.24,
    drag: 5.2,
    gravityZ: 0.5,
  },
  metal_spark: {
    kind: 'metal_spark',
    shape: 'cone',
    defaultColor: '#fde68a',
    defaultTtl: 0.46,
    baseSize: 3.2,
    burstCount: 7,
    baseSpeed: 0.17,
    drag: 2.8,
    gravityZ: 1.1,
  },
  turf_shard: {
    kind: 'turf_shard',
    shape: 'shard',
    defaultColor: '#6b4f2c',
    defaultTtl: 0.46,
    baseSize: 2.2,
    burstCount: 4,
    baseSpeed: 0.1,
    drag: 2.4,
    gravityZ: 1.0,
  },
  save_arc: {
    kind: 'save_arc',
    shape: 'crescent',
    defaultColor: '#e0f2fe',
    defaultTtl: 0.22,
    baseSize: 7.2,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  sky_burst: {
    kind: 'sky_burst',
    shape: 'sky_burst',
    defaultColor: '#fde68a',
    defaultTtl: 1.1,
    baseSize: 30,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  final_paper: {
    kind: 'final_paper',
    shape: 'paper',
    defaultColor: '#f8fafc',
    defaultTtl: 3.4,
    baseSize: 2,
    burstCount: 1,
    baseSpeed: 0.012,
    drag: 0.2,
    gravityZ: 0,
  },
  hit_star: {
    kind: 'hit_star',
    shape: 'hitstar',
    defaultColor: IMPACT_TONES.strike.mid,
    defaultTtl: 0.2,
    baseSize: 13,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  ground_ring: {
    kind: 'ground_ring',
    shape: 'groundring',
    defaultColor: '#d9e8c4',
    defaultTtl: 0.3,
    baseSize: 14,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
  touch_spark: {
    kind: 'touch_spark',
    shape: 'spark',
    defaultColor: '#e0f2fe',
    defaultTtl: 0.15,
    baseSize: 2.6,
    burstCount: 1,
    baseSpeed: 0,
    drag: 0,
    gravityZ: 0,
  },
};

export interface PitchFxParticle {
  active: boolean;
  kind: PitchFxKind;
  x: number;
  y: number;
  z: number;
  /** v12.57 the height it was spawned at (the ball's): drawn at the ball's lift, its own hop on top */
  z0: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  age: number;
  ttl: number;
  size: number;
  color: string;
  /** v15.0 0..1: which of its many looks this one has */
  seed: number;
}

export interface PitchFxSpawnParams {
  readonly kind: PitchFxKind;
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  readonly angle?: number;
  readonly color?: string;
  readonly count?: number;
  readonly speedMult?: 1 | 2 | 4;
  /** Size multiplier (e.g. a comet tail that lengthens with ball speed) */
  readonly sizeMult?: number;
  /** v12.33 lifetime override in seconds (e.g. the longer volley kick arc). */
  readonly ttl?: number;
}

/**
 * v12.36 critical impact FX that stay at full rate at 2x (no half-rate gate, no count halving);
 * 4x still skips every particle.
 */
/**
 * v12.58 the light 4x tier: the only effects drawn at 4x - the strike arc and the header shock at the
 * kick, the goal flash and the save starburst - one particle each at this share of their size.
 */
export const PITCH_FX_4X_LIGHT_KINDS: ReadonlySet<PitchFxKind> = new Set<PitchFxKind>([
  'kick_arc',
  'header_shock',
  'impact_flash',
  'save_starburst',
]);
export const PITCH_FX_4X_LIGHT_SIZE = 0.8;

export const PITCH_FX_2X_CRITICAL_KINDS: ReadonlySet<PitchFxKind> = new Set<PitchFxKind>([
  'save_arc',
  'sky_burst',
  'hit_star',
  'ground_ring',
  'kick_arc',
  'strike_shockwave',
  'touch_spark',
  'header_shock',
  'volley_spark',
  'duel_spark',
  'spin_arc',
  'save_starburst',
  'speed_lines',
  'air_ring',
  'goal_confetti',
  'impact_flash',
  'woodwork_spark',
  'glove_spark',
  'claim_glint',
]);

/** Shot-strike kick arc (8.4 px / 0.26s) and the larger volley arc (9.2 px / 0.28s). */
export const SHOT_KICK_ARC_SIZE = 8.4;
/** v12.75 the boot's smear arc (kick_arc) is drawn this much wider than the other crescents. */
export const PITCH_KICK_SMEAR_RADIUS_MULT = 1.9;
export const VOLLEY_KICK_ARC_SIZE = 9.2;
export const VOLLEY_KICK_ARC_TTL = 0.28;

export interface ShotImpactFxSpec {
  readonly kind: PitchFxKind;
  readonly sizeMult?: number;
  readonly ttl?: number;
  readonly color?: string;
  readonly count?: number;
  /** true = spawned at the ball height (header / volley contact point). */
  readonly atBallZ?: boolean;
}

/**
 * v12.36 impact burst for a struck shot: every shot gets a kick arc plus its style trail and a
 * comet tail; headers add a header shock + white spark + air ring + impact flash, volleys add a
 * bigger arc + volley spark + air ring + impact flash, and heavy drives/curlers/knuckleballs get a flash.
 */
export function resolveShotImpactFxBurst(
  shotStyle: PitchShotStyleId | null,
  airborneStrike: boolean,
  strikePose?: PitchSpriteAction | null,
  strikeSpeedMs?: number,
): readonly ShotImpactFxSpec[] {
  const out: ShotImpactFxSpec[] = [];
  const isHeader = shotStyle === 'power_header';
  const isVolley = !isHeader && (shotStyle === 'first_time_volley' || airborneStrike);
  // v12.59 the crack of a struck ball: a shockwave for the heavy strikes, the biggest for the
  // scissors / bicycle kick, scaled (continuously) by how hard it was hit
  const acrobatic = strikePose === 'shot_scissors_volley' || strikePose === 'shot_bicycle_kick';
  const heavy =
    acrobatic || isVolley || shotStyle === 'power_drive' || shotStyle === 'knuckleball';
  if (heavy) {
    const pace = Math.max(0, Math.min(1, ((strikeSpeedMs ?? 26) - 18) / 14));
    out.push({
      kind: 'strike_shockwave',
      atBallZ: true,
      sizeMult: (acrobatic ? 1.35 : isVolley ? 1.12 : 1) * (0.78 + 0.34 * pace),
      color: acrobatic ? '#fef3c7' : undefined,
    });
  }
  if (isHeader) {
    out.push({ kind: 'header_shock', atBallZ: true });
    out.push({ kind: 'duel_spark', color: '#f8fafc', atBallZ: true });
    out.push({ kind: 'air_ring', atBallZ: true });
    out.push({ kind: 'impact_flash', atBallZ: true });
  } else if (isVolley) {
    out.push({ kind: 'kick_arc', sizeMult: VOLLEY_KICK_ARC_SIZE / SHOT_KICK_ARC_SIZE, ttl: VOLLEY_KICK_ARC_TTL });
    out.push({ kind: 'volley_spark', atBallZ: true });
    out.push({ kind: 'air_ring', atBallZ: true });
    out.push({ kind: 'impact_flash', atBallZ: true });
  } else {
    out.push({ kind: 'kick_arc' });
    if (
      shotStyle === 'power_drive' ||
      shotStyle === 'low_driven' ||
      shotStyle === 'finesse_curler' ||
      shotStyle === 'trivela_curler' ||
      shotStyle === 'knuckleball'
    ) {
      out.push({ kind: 'impact_flash', atBallZ: true });
    } else if (shotStyle === 'chip_lob') {
      out.push({ kind: 'air_ring', atBallZ: true });
    }
  }
  const trail: PitchFxKind | null =
    shotStyle === 'finesse_curler' || shotStyle === 'trivela_curler'
      ? 'curve_ribbon'
      : shotStyle === 'power_drive' || shotStyle === 'low_driven'
        ? 'power_streak'
        : shotStyle === 'knuckleball'
          ? 'knuckle_wake'
          : shotStyle === 'chip_lob'
            ? 'flick_arc'
            : null;
  if (trail) out.push({ kind: trail, atBallZ: true });
  out.push({ kind: 'comet_tail', atBallZ: true });
  return out;
}

function createEmptyFxParticle(): PitchFxParticle {
  return {
    active: false,
    kind: 'dust_burst',
    x: 0,
    y: 0,
    z: 0,
    z0: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    age: 0,
    ttl: 0,
    size: 2,
    color: '#ffffff',
    seed: 0,
  };
}

/** v15.0 thrown off the ball itself: they belong at its middle, half a ball over the point it rests on. */
export const PITCH_BALL_HEIGHT_FX_KINDS: ReadonlySet<PitchFxKind> = new Set<PitchFxKind>([
  'impact_flash',
  'power_streak',
  'comet_tail',
  'knuckle_wake',
  'curve_ribbon',
  'volley_spark',
  'duel_spark',
  'touch_spark',
  'metal_spark',
  'woodwork_spark',
  'save_starburst',
]);

/** Lies on the grass: a man standing in it hides it, not the other way round. */
function isTurfFx(p: PitchFxParticle, spec: PitchFxVisualSpec): boolean {
  if (p.z0 > 0.05) return false;
  return (
    spec.shape === 'cloud' ||
    spec.shape === 'dust' ||
    spec.shape === 'skid' ||
    spec.shape === 'groundring' ||
    spec.shape === 'shockwave' ||
    spec.shape === 'pulse' ||
    p.kind === 'foot_ring'
  );
}

export class PitchFxPool {
  public readonly capacity: number;
  private readonly slots: PitchFxParticle[];
  private writeCursor: number;
  private halfRateGate: boolean;
  private rngState: number;

  constructor(capacity = MAX_PITCH_FX_SLOTS) {
    this.capacity = Math.max(1, Math.floor(capacity));
    this.slots = Array.from({ length: this.capacity }, createEmptyFxParticle);
    this.writeCursor = 0;
    this.halfRateGate = false;
    this.rngState = 0x9e3779b9;
  }

  private nextUnitRng(): number {
    let t = (this.rngState + 0x6d2b79f5) >>> 0;
    this.rngState = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public getSlots(): readonly PitchFxParticle[] {
    return this.slots;
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < this.capacity; i += 1) {
      if (this.slots[i].active) count += 1;
    }
    return count;
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i += 1) {
      this.slots[i].active = false;
    }
    this.writeCursor = 0;
  }

  public spawn(params: PitchFxSpawnParams): number {
    const speedMult = params.speedMult ?? 1;
    // v12.58 4x is light: only the strike arc / header shock and the goal / save burst, one each
    const light4x = speedMult === 4 && PITCH_FX_4X_LIGHT_KINDS.has(params.kind);
    if (speedMult === 4 && !light4x) {
      return 0;
    }

    const spec = PITCH_FX_VISUAL_REGISTRY[params.kind];
    const requestedCount = light4x ? 1 : Math.max(1, Math.round(params.count ?? spec.burstCount));
    const isRoleFx = params.kind.startsWith('role_');

    let spawnCount = requestedCount;
    if (speedMult === 2 && !isRoleFx && !PITCH_FX_2X_CRITICAL_KINDS.has(params.kind)) {
      if (requestedCount === 1) {
        this.halfRateGate = !this.halfRateGate;
        if (!this.halfRateGate) return 0;
      } else {
        spawnCount = Math.max(1, Math.floor(requestedCount * 0.5));
      }
    }

    const baseAngle = params.angle ?? 0;
    const z0 = params.z ?? 0;
    const color = params.color ?? spec.defaultColor;

    for (let i = 0; i < spawnCount; i += 1) {
      const slot = this.slots[this.writeCursor];
      this.writeCursor = (this.writeCursor + 1) % this.capacity;

      const spread = (i / Math.max(1, spawnCount)) * Math.PI * 2;
      const jitter = (this.nextUnitRng() - 0.5) * 0.55;
      const anchored =
        spec.shape === 'crescent' ||
        spec.shape === 'ring' ||
        spec.shape === 'starburst' ||
        spec.shape === 'sky_burst' ||
        spec.shape === 'hitstar' ||
        spec.shape === 'groundring';
      // v13.0 thrown one way, in a fan about it
      const fan = spec.shape === 'cone' || spec.shape === 'shard';
      const dirAngle = anchored
        ? baseAngle
        : fan
          ? baseAngle + (spawnCount > 1 ? i / (spawnCount - 1) - 0.5 : 0) * 1.5 + jitter * 0.6
        : spec.shape === 'skid' || spec.shape === 'streak' || spec.shape === 'chevron'
          ? baseAngle + jitter * 0.35
          : spec.shape === 'spray' || spec.shape === 'speed_line'
            ? baseAngle + Math.PI + (spec.shape === 'speed_line' ? (i - (spawnCount - 1) * 0.5) * 0.32 : jitter * 1.4)
            : baseAngle + spread + jitter;
      const spd = spec.baseSpeed * (0.75 + this.nextUnitRng() * 0.5);
      const confettiPalette = ['#fde047', '#38bdf8', '#fb7185', '#ffffff'];
      const slotColor =
        params.kind === 'goal_confetti' && !params.color
          ? confettiPalette[i % confettiPalette.length]
          : color;

      slot.active = true;
      slot.kind = params.kind;
      slot.x = params.x;
      slot.y = params.y;
      slot.z = z0;
      slot.z0 = z0;
      slot.vx = Math.cos(dirAngle) * spd;
      slot.vy = Math.sin(dirAngle) * spd;
      slot.vz = spec.gravityZ > 0 ? 0.16 + this.nextUnitRng() * 0.18 : params.kind === 'final_paper' ? -0.72 : 0;
      slot.angle = dirAngle;
      slot.age = 0;
      slot.ttl = (params.ttl ?? spec.defaultTtl) * (0.85 + this.nextUnitRng() * 0.3);
      slot.size = spec.baseSize * Math.max(0.3, Math.min(3, (params.sizeMult ?? 1) * (light4x ? PITCH_FX_4X_LIGHT_SIZE : 1)));
      slot.color = slotColor;
      slot.seed = this.nextUnitRng();
    }

    return spawnCount;
  }

  public spawnFromCue(
    cue: PitchFxCueId,
    params: Omit<PitchFxSpawnParams, 'kind'>,
  ): number {
    if (cue === 'none') return 0;
    return this.spawn({
      ...params,
      kind: cue,
    });
  }

  public step(dt: number): void {
    if (dt <= 0) return;
    for (let i = 0; i < this.capacity; i += 1) {
      const p = this.slots[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.ttl) {
        p.active = false;
        continue;
      }
      const spec = PITCH_FX_VISUAL_REGISTRY[p.kind];
      const damp = Math.exp(-spec.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (spec.gravityZ > 0 || p.z > 0) {
        p.vz -= spec.gravityZ * dt;
        p.z = Math.max(0, p.z + p.vz * dt);
      }
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    project: (nx: number, ny: number, nz: number, nz0: number, kind: PitchFxKind) => { readonly x: number; readonly y: number },
    scale = 1,
    /** v15.0 one art pixel of the figures in canvas px: the solid impact shapes are drawn in it. */
    artDot = Math.max(1, Math.round(scale)),
    /** v15.0 'under': what lies on the turf (dust, rings), drawn before the figures; 'over': the rest. */
    layer: 'all' | 'under' | 'over' = 'all',
  ): void {
    ctx.save();
    for (let i = 0; i < this.capacity; i += 1) {
      const p = this.slots[i];
      if (!p.active) continue;
      const spec = PITCH_FX_VISUAL_REGISTRY[p.kind];
      if (layer !== 'all' && isTurfFx(p, spec) !== (layer === 'under')) continue;
      const life = Math.max(0, 1 - p.age / Math.max(0.01, p.ttl));
      const pos = project(p.x, p.y, p.z, p.z0, p.kind);
      const px = Math.round(pos.x);
      const py = Math.round(pos.y);
      const sz = Math.max(1, Math.round(p.size * scale));

      ctx.globalAlpha = Math.min(1, life * 0.90);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;

      switch (spec.shape) {
        case 'skid': {
          const len = Math.max(3, Math.round(sz * 1.9));
          ctx.lineWidth = Math.max(1.6, scale * 1.5);
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(p.angle) * len, py - Math.sin(p.angle) * len);
          ctx.lineTo(px + Math.cos(p.angle) * len, py + Math.sin(p.angle) * len);
          ctx.stroke();
          break;
        }
        case 'shock':
        case 'pulse':
        case 'halo': {
          const ringR = Math.max(2, sz * (0.6 + (1 - life) * 1.45));
          ctx.lineWidth = Math.max(1.2, scale * 1.3);
          ctx.beginPath();
          ctx.ellipse(px, py, ringR, ringR * 0.52, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = Math.min(1, life * 0.55);
          ctx.lineWidth = Math.max(1, scale * 0.85);
          ctx.beginPath();
          ctx.ellipse(px, py, ringR * 0.65, ringR * 0.34, 0, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'chevron': {
          const arm = Math.max(2, Math.round(sz * (0.7 + life * 0.45)));
          const cosA = Math.cos(p.angle);
          const sinA = Math.sin(p.angle);
          const tipX = Math.round(px + cosA * arm * 0.7);
          const tipY = Math.round(py + sinA * arm * 0.7);
          const wingAX = Math.round(px - cosA * arm * 0.6 - sinA * arm * 0.65);
          const wingAY = Math.round(py - sinA * arm * 0.6 + cosA * arm * 0.65);
          const wingBX = Math.round(px - cosA * arm * 0.6 + sinA * arm * 0.65);
          const wingBY = Math.round(py - sinA * arm * 0.6 - cosA * arm * 0.65);
          ctx.lineWidth = Math.max(1.2, scale * 1.15);
          ctx.beginPath();
          ctx.moveTo(wingAX, wingAY);
          ctx.lineTo(tipX, tipY);
          ctx.lineTo(wingBX, wingBY);
          ctx.stroke();
          break;
        }
        case 'star': {
          const arm = Math.max(2, Math.round(sz * (0.65 + life * 0.5)));
          const dot = Math.max(1, Math.round(scale * 0.9));
          ctx.fillRect(px - arm, py, arm * 2 + dot, dot);
          ctx.fillRect(px, py - arm, dot, arm * 2 + dot);
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(px - dot, py - dot, dot * 2, dot * 2);
          break;
        }
        case 'streak':
        case 'ribbon':
        case 'wake': {
          // v15.0 tapered along the flight (it was a row of dots, or a flat dash whichever way the ball went)
          const isTail = p.kind === 'comet_tail';
          ctx.globalAlpha = life * (isTail ? 0.5 : 0.75);
          drawTaperStreak(ctx, px, py, p.angle, sz * (isTail ? 1.4 + life : 0.8 + 2 * life), isTail ? 1 : Math.max(1, Math.round((sz * 0.4) / artDot)), artDot);
          break;
        }
        case 'flash':
        case 'spark': {
          const arm = Math.max(2, Math.round(sz * life));
          const bar = Math.max(1, Math.round(scale * 0.85));
          ctx.fillRect(px - arm, py, arm * 2 + bar, bar);
          ctx.fillRect(px, py - arm, bar, arm * 2 + bar);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, py, bar, bar);
          break;
        }
        case 'cloud': {
          // v15.0 a round three-tone puff (it was a flat white cross)
          const t = 1 - life;
          ctx.globalAlpha = Math.min(1, 0.32 + life * 0.6);
          const own = p.color !== spec.defaultColor;
          const mid = own ? p.color : '#dfe6da';
          drawPuff(ctx, px, py, sz * (0.85 + 0.5 * p.seed), artDot, t, own ? mixHex(mid, '#ffffff', 0.55) : '#fbfdf6', mid, shadeHex(mid, 0.8));
          break;
        }
        case 'spray': {
          const d = Math.max(1, Math.round(sz));
          ctx.fillRect(px, py, d, d);
          ctx.fillStyle = '#7cc46a';
          ctx.fillRect(px, py - d, Math.max(1, Math.floor(d / 2)), Math.max(1, Math.floor(d / 2)));
          break;
        }
        case 'crescent': {
          // Arc of pixels (crescent) around the anchor, opening toward p.angle; v12.75 the boot's smear
          // (kick_arc) sweeps a wider, taller arc so it reads at broadcast size
          if (p.kind === 'kick_arc') {
            // v15.0 the boot's swing: one solid crescent, fat in the middle (it was a dotted line)
            ctx.globalAlpha = 0.15 + life * 0.6;
            drawSwingCrescent(
              ctx, px, py,
              Math.max(3, sz * (0.75 + (1 - life) * 0.6) * PITCH_KICK_SMEAR_RADIUS_MULT),
              artDot, 1 - life, p.angle, Math.PI * 0.8, p.color === spec.defaultColor ? '#cfe3f7' : p.color,
            );
            break;
          }
          const rad = Math.max(3, sz * (0.75 + (1 - life) * 0.6));
          const squash = 0.55;
          const span = p.kind === 'spin_arc' ? Math.PI * 1.5 : Math.PI * 0.75;
          const dots = Math.max(6, Math.round(rad * 1.6));
          const dot = Math.max(1, Math.round(scale));
          for (let k = 0; k <= dots; k += 1) {
            const a = p.angle - span / 2 + (span * k) / dots;
            const edge = 1 - Math.abs(k / dots - 0.5) * 2;
            if (edge < 0.15 && k % 2 === 1) continue;
            ctx.fillRect(
              Math.round(px + Math.cos(a) * rad),
              Math.round(py + Math.sin(a) * rad * squash),
              dot,
              dot,
            );
          }
          break;
        }
        case 'ring': {
          const rad = Math.max(2, sz * (0.5 + (1 - life) * 0.9));
          const dots = Math.max(8, Math.round(rad * 2.4));
          const dot = Math.max(1, Math.round(scale));
          for (let k = 0; k < dots; k += 1) {
            const a = (Math.PI * 2 * k) / dots;
            ctx.fillRect(
              Math.round(px + Math.cos(a) * rad),
              Math.round(py + Math.sin(a) * rad * 0.5),
              dot,
              dot,
            );
          }
          break;
        }
        case 'starburst':
        case 'hitstar': {
          ctx.globalAlpha = 1;
          const tone = spec.shape === 'starburst' && p.color === spec.defaultColor ? IMPACT_TONES.save : resolveImpactTone(p.color);
          drawHitStar(ctx, px, py, spec.shape === 'starburst' ? sz * 2.6 : sz, artDot, 1 - life, p.angle, p.seed, tone);
          break;
        }
        case 'groundring': {
          ctx.globalAlpha = Math.min(1, 0.2 + life * 0.7);
          drawGroundRing(ctx, px, py, sz, artDot, 1 - life, p.color);
          break;
        }
        case 'speed_line': {
          const len = Math.max(4, Math.round(sz * (0.9 + life * 0.65)));
          const dot = Math.max(1, Math.round(scale));
          const ca = Math.cos(p.angle);
          const sa = Math.sin(p.angle);
          for (let k = 0; k < len; k += 2) {
            ctx.fillRect(Math.round(px + ca * k), Math.round(py + sa * k), dot, dot);
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, py, dot, dot);
          break;
        }
        case 'shockwave': {
          // v12.59 the crack of a heavy strike; v15.0 a solid ring racing out flat over the turf
          ctx.globalAlpha = Math.min(1, 0.25 + life * 0.75);
          drawGroundRing(ctx, px, py, sz * 2.3, artDot, 1 - life, mixHex(p.color, '#ffffff', 0.45));
          break;
        }
        case 'cone': {
          // a grain of light thrown the way the ball went: long while it is quick, a dot as it dies
          ctx.globalAlpha = Math.min(1, 0.3 + life);
          drawTaperStreak(ctx, px, py, p.angle, sz * (0.6 + 4.4 * life * life), Math.max(1, Math.round((sz * 0.5) / artDot)), artDot);
          break;
        }
        case 'shard': {
          ctx.globalAlpha = Math.min(1, life * 2.4);
          drawClod(ctx, px, py, sz * 0.62 * (0.7 + 0.6 * p.seed), artDot, p.age);
          break;
        }
        case 'sky_burst': {
          // one ring of points opening and sinking, brightest as it breaks
          const grow = 1 - life;
          const rad = sz * (0.25 + Math.sqrt(grow) * 1.35);
          const dot = Math.max(1, Math.round(scale * 2.6));
          for (let k = 0; k < 14; k += 1) {
            const a = (Math.PI * 2 * k) / 14 + 0.2;
            const r = rad * (k % 2 === 0 ? 1 : 0.62);
            if (life < 0.35 && (k + Math.floor(p.age * 18)) % 3 === 0) continue;
            ctx.fillStyle = k % 4 === 0 ? '#ffffff' : p.color;
            ctx.fillRect(Math.round(px + Math.cos(a) * r), Math.round(py + Math.sin(a) * r * 0.8 + grow * grow * sz * 0.7), dot, dot);
          }
          break;
        }
        case 'paper': {
          const d = Math.max(1, Math.round(sz * 0.7));
          const turn = Math.floor(p.age * 7 + p.angle * 5) % 3;
          const sway = Math.round(Math.sin(p.age * 3.4 + p.angle * 7) * sz * 1.6);
          ctx.fillRect(px + sway, py, turn === 0 ? d * 2 : d, turn === 2 ? d * 2 : d);
          break;
        }
        case 'confetti': {
          const d = Math.max(2, Math.round(sz));
          const wobble = Math.round(Math.sin(p.age * 16 + p.angle * 3) * 2);
          ctx.fillRect(px + wobble, py, d, Math.max(1, Math.floor(d * 0.75)));
          break;
        }
        case 'arc':
        case 'dust':
        default: {
          const r = Math.max(1, Math.round(sz * (0.5 + 0.5 * life)));
          ctx.fillRect(px - Math.floor(r / 2), py - Math.floor(r / 2), r, r);
          break;
        }
      }
    }
    ctx.restore();
  }
}

export function getAllSupportedPitchFxKinds(): readonly PitchFxKind[] {
  const activeCues = PITCH_FX_CUE_IDS.filter(
    (id): id is ActivePitchFxCueId => id !== 'none',
  );
  return [...activeCues, ...PITCH_FIELD_FX_KINDS, ...PITCH_ROLE_FX_KINDS];
}

// ============================================================================
// 10. Prebaked 16x16 High-Contrast Rolling Football (128x16 8-Frame Strip)
// ============================================================================

export const PITCH_BALL_CELL_SIZE = 16;
export const PITCH_BALL_FRAME_COUNT = 8;
export const PITCH_BALL_STRIP_W = PITCH_BALL_CELL_SIZE * PITCH_BALL_FRAME_COUNT; // 128
export const PITCH_BALL_STRIP_H = PITCH_BALL_CELL_SIZE; // 16
/** v12.34: the ball keeps its own near-black outline so it never melts into kits or turf. */
export const PITCH_BALL_OUTLINE = '#141016';
/** v12.34: height above which the ball reads as airborne (sprite grows, shadow detaches). */
export const PITCH_BALL_AIRBORNE_Z = 0.04;
export const PITCH_BALL_AIR_SCALE_MAX = 1.38;
/** v12.34: ball speed (pitch units / s) above which a short motion streak trails the ball. */
export const PITCH_BALL_STREAK_MIN_SPEED = 0.32;

export interface BakedPixelBallStrip {
  readonly canvas: PitchSpriteStripCanvas | null;
  /** v13.0 the same ball drawn afresh in a `cell` px square (a ball in the air grows without uneven dots). */
  readonly sized?: (cell: number) => PitchSpriteStripCanvas | null;
  readonly frameGrids: readonly PixelGrid[];
  readonly dispose: () => void;
}

/** 14-row disc spans of the ball body inside the 16x16 cell (row 1..14). */
const BALL_DISC_SPANS: readonly (readonly [number, number])[] = [
  [5, 10], [3, 12], [2, 13], [2, 13], [1, 14], [1, 14], [1, 14],
  [1, 14], [1, 14], [1, 14], [2, 13], [2, 13], [3, 12], [5, 10],
];

/** v13.0 the disc rows of a ball in any other cell size (a 1px outline margin all round). */
function resolveBallDiscSpans(cell: number): readonly (readonly [number, number])[] {
  const mid = (cell - 1) / 2;
  const r = cell / 2 - 1;
  const rows: (readonly [number, number])[] = [];
  for (let y = 1; y <= cell - 2; y += 1) {
    const half = Math.sqrt(Math.max(0, r * r - (y - mid) * (y - mid)));
    const x0 = Math.max(1, Math.ceil(mid - half));
    rows.push([x0, cell - 1 - x0]);
  }
  return rows;
}

/** Pentagon panel centres of a classic 32-panel ball (unit vectors, x right / y down / z to camera). */
const BALL_PANEL_CENTRES: readonly (readonly [number, number, number])[] = (() => {
  const phi = (1 + Math.sqrt(5)) / 2;
  const raw: [number, number, number][] = [];
  for (const a of [-1, 1]) {
    for (const b of [-phi, phi]) {
      raw.push([0, a, b], [a, b, 0], [b, 0, a]);
    }
  }
  const n = Math.hypot(1, phi);
  // tilt the lattice a little so no panel sits dead centre on frame 0
  const tilt = 0.42;
  const c = Math.cos(tilt);
  const sn = Math.sin(tilt);
  return raw.map(([x, y, z]) => {
    const ux = x / n;
    const uy = y / n;
    const uz = z / n;
    return [ux * c - uy * sn, ux * sn + uy * c, uz] as const;
  });
})();

/**
 * One frame of the rolling ball: white body, dark pentagons that travel across the face, a cool
 * lower-right crescent and a 2px top-left glint. Eight frames make one full forward roll.
 */
export function bakePixelBallFrameGrid(frameIndex: number, cell: number = PITCH_BALL_CELL_SIZE): PixelGrid {
  const f =
    ((Math.floor(frameIndex) % PITCH_BALL_FRAME_COUNT) + PITCH_BALL_FRAME_COUNT) %
    PITCH_BALL_FRAME_COUNT;
  const g = new PixelGrid(cell, cell);
  const spans = cell === PITCH_BALL_CELL_SIZE ? BALL_DISC_SPANS : resolveBallDiscSpans(cell);
  const mid = (cell - 1) / 2;
  const base = '#ffffff';
  const coolMid = '#c9d4e8';
  const coolDeep = '#8f9dbd';
  const panel = '#1b1d2e';
  const panelShade = '#12131d';
  // roll about the screen-up axis: panels slide left -> right across the face
  const angle = (f / PITCH_BALL_FRAME_COUNT) * Math.PI * 2;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const R = cell / 2 - 1;
  for (let row = 0; row < spans.length; row += 1) {
    const y = row + 1;
    const [x0, x1] = spans[row];
    for (let x = x0; x <= x1; x += 1) {
      const nx = (x - mid) / R;
      const ny = (y - mid) / R;
      const d2 = nx * nx + ny * ny;
      const nz = Math.sqrt(Math.max(0, 1 - d2));
      // un-rotate the surface point back into ball space
      const bx = nx * ca - nz * sa;
      const bz = nx * sa + nz * ca;
      let best = -1;
      for (let k = 0; k < BALL_PANEL_CENTRES.length; k += 1) {
        const pc = BALL_PANEL_CENTRES[k];
        const dot = bx * pc[0] + ny * pc[1] + bz * pc[2];
        if (dot > best) best = dot;
      }
      const shade = nx * 0.62 + ny * 0.78; // lower-right faces away from the light
      const rim = d2 > 0.66;
      let colour: string;
      if (best > 0.925) colour = shade > 0.42 ? panelShade : panel;
      else if (shade > 0.78 && rim) colour = coolDeep;
      else if (shade > 0.5) colour = coolMid;
      else colour = base;
      g.set(x, y, colour);
    }
  }
  // crisp top-left glint always on top of the pattern
  const gx = Math.round(cell * 0.25);
  const gy = Math.round(cell * 0.19);
  g.set(gx, gy, '#ffffff');
  g.set(gx + 1, gy, '#ffffff');
  g.set(gx, gy + 1, '#ffffff');

  g.applyOuterOutline(PITCH_BALL_OUTLINE);
  return g;
}

/**
 * v12.39 screen px from the ball's ground point up to its sprite centre, so a ball on the turf sits
 * with its bottom (outline) pixel on the boot line instead of being centred on it.
 */
export function resolvePixelBallRestLiftPx(pixelScale: number): number {
  return Math.max(8, Math.round(PITCH_BALL_CELL_SIZE * pixelScale)) * 0.5;
}

/** v12.34 sprite scale of the ball at height `bz`: exactly 1.0 on the turf, up to 1.38x in the air. */
export function resolvePixelBallAirScale(bz: number): number {
  if (!(bz > PITCH_BALL_AIRBORNE_Z)) return 1;
  const t = Math.min(1, (bz - PITCH_BALL_AIRBORNE_Z) / 1.1);
  return 1 + (PITCH_BALL_AIR_SCALE_MAX - 1) * t;
}

/** v12.34: number of trailing streak steps (0, 2 or 3) for a ball moving at `speed` units / s. */
export function resolvePixelBallStreakSteps(vx: number, vy: number): number {
  const speed = Math.hypot(vx, vy);
  if (!(speed > PITCH_BALL_STREAK_MIN_SPEED)) return 0;
  return speed > 0.62 ? 3 : 2;
}

export function bakePixelBallAllFrameGrids(): PixelGrid[] {
  const frames: PixelGrid[] = [];
  for (let i = 0; i < PITCH_BALL_FRAME_COUNT; i += 1) {
    frames.push(bakePixelBallFrameGrid(i));
  }
  return frames;
}

function paintBallStrip(
  createCanvas: (w: number, h: number) => PitchSpriteStripCanvas | null,
  cell: number,
  grids: readonly PixelGrid[],
): PitchSpriteStripCanvas | null {
  const canvas = createCanvas(cell * grids.length, cell);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cell * grids.length, cell);
  for (let f = 0; f < grids.length; f += 1) {
    const g = grids[f];
    for (let y = 0; y < g.h; y += 1) {
      for (let x = 0; x < g.w; x += 1) {
        const col = g.get(x, y);
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(f * cell + x, y, 1, 1);
      }
    }
  }
  return canvas;
}

/** v13.0 cell sizes the ball is drawn afresh in (a far trail dot ... the top of a long kick). */
const PITCH_BALL_SIZED_MIN = 8;
const PITCH_BALL_SIZED_MAX = 48;

export function bakePixelBallStrip(
  createCanvas: (w: number, h: number) => PitchSpriteStripCanvas | null = defaultCreateStripCanvas,
): BakedPixelBallStrip {
  const frameGrids = bakePixelBallAllFrameGrids();
  const canvas = paintBallStrip(createCanvas, PITCH_BALL_CELL_SIZE, frameGrids);
  const sizedStrips = new Map<number, PitchSpriteStripCanvas | null>();
  return {
    canvas,
    frameGrids,
    sized: (cell) => {
      if (cell === PITCH_BALL_CELL_SIZE) return canvas;
      if (cell < PITCH_BALL_SIZED_MIN || cell > PITCH_BALL_SIZED_MAX) return null;
      let strip = sizedStrips.get(cell);
      if (strip === undefined) {
        const grids: PixelGrid[] = [];
        for (let f = 0; f < PITCH_BALL_FRAME_COUNT; f += 1) grids.push(bakePixelBallFrameGrid(f, cell));
        strip = paintBallStrip(createCanvas, cell, grids);
        sizedStrips.set(cell, strip);
      }
      return strip;
    },
    dispose: () => {
      for (const c of [canvas, ...sizedStrips.values()]) {
        if (!c) continue;
        c.width = 0;
        c.height = 0;
      }
      sizedStrips.clear();
    },
  };
}

/**
 * v12.38 match-level render assets owned above the pitch (LiveMatchBroadcast): the lazy sprite strips and
 * the ball strip survive the half-time unmount, so the second half starts with every strip already baked.
 */
export class PitchRenderAssetCache {
  public readonly sprites: PitchSpriteSheetCache;
  private ballStrip: BakedPixelBallStrip | null;
  private readonly createCanvas?: (w: number, h: number) => PitchSpriteStripCanvas | null;

  constructor(options?: { createCanvas?: (w: number, h: number) => PitchSpriteStripCanvas | null }) {
    this.createCanvas = options?.createCanvas;
    this.sprites = new PitchSpriteSheetCache({ lazy: true, createCanvas: this.createCanvas });
    this.ballStrip = null;
  }

  public getBallStrip(): BakedPixelBallStrip {
    if (!this.ballStrip || (this.ballStrip.canvas !== null && this.ballStrip.canvas.width === 0)) {
      this.ballStrip = bakePixelBallStrip(this.createCanvas);
    }
    return this.ballStrip;
  }

  public dispose(): void {
    this.sprites.dispose();
    this.ballStrip?.dispose();
    this.ballStrip = null;
  }
}

/**
 * v13.0 `deviceRatio` is the canvas backing ratio and `dotScale` the figures' own size (CSS px per art
 * pixel): the ball is drawn afresh in its size, so its dots are as wide as the players' at any height.
 */
export function drawBakedPixelBall(
  ctx: CanvasRenderingContext2D,
  strip: BakedPixelBallStrip,
  frameIndex: number,
  cx: number,
  cy: number,
  bz: number,
  pixelScale: number,
  deviceRatio = 1,
  dotScale = pixelScale,
): boolean {
  if (!strip.canvas) return false;
  const f =
    ((Math.floor(frameIndex) % PITCH_BALL_FRAME_COUNT) + PITCH_BALL_FRAME_COUNT) %
    PITCH_BALL_FRAME_COUNT;
  // v12.34: 16x16 art at 1.0 scale on the turf, growing to 1.38x at the top of a lofted flight
  const wantPx = Math.max(8, PITCH_BALL_CELL_SIZE * pixelScale * resolvePixelBallAirScale(bz)) * deviceRatio;
  const dot = Math.max(1, Math.floor(dotScale * deviceRatio + 1e-6));
  const wantCell = Math.round(wantPx / dot);
  const sized = strip.sized?.(wantCell) ?? null;
  const cell = sized ? wantCell : PITCH_BALL_CELL_SIZE;
  const drawSize = (sized ? wantCell * dot : Math.round(wantPx)) / deviceRatio;
  const dx = Math.round((cx - drawSize * 0.5) * deviceRatio) / deviceRatio;
  const dy = Math.round((cy - drawSize * 0.5) * deviceRatio) / deviceRatio;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    (sized ?? strip.canvas) as unknown as CanvasImageSource,
    f * cell,
    0,
    cell,
    cell,
    dx,
    dy,
    drawSize,
    drawSize,
  );
  return true;
}

/**
 * v12.55 keeper bodies that carry the ball in the gloves: a caught / held ball is drawn in his hands
 * on these frames (the bounce and the releases follow the ball's own flight).
 */
export const PITCH_KEEPER_HANDS_HOLD_ACTIONS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_mid_catch',
  'gk_low_scoop_collect',
  'gk_high_claim',
  'gk_dive',
  'gk_dive_catch',
  'gk_low_collapse_save',
  'gk_smother_hold_ground',
  'gk_hold_scan',
  'gk_hold_walk_cradle',
  'gk_hold_jog_scan',
  'gk_getup_with_ball',
  'gk_wave_push_up',
  'gk_tip_over_bar',
  'gk_one_v_one_spread',
]);

/** v13.0 the two-handed throws: the ball is drawn in the hands the strip draws, above the head, never over the face. */
export const PITCH_THROW_IN_HOLD_ACTIONS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'throw_in',
  'long_throw_in',
  'throw_in_quick_release',
  'throw_in_runup_hurl',
]);
/** The ball's centre (at its held size) clears the skull by this much (cell px). */
const THROW_IN_BALL_CLEAR_PX = 5;

export interface PitchSpriteHeldBallAnchor {
  /** Ball centre in sprite-cell pixels of the drawn row. */
  readonly x: number;
  readonly y: number;
  /** Gloves on the camera side of the ball: redrawn over it so they wrap it (the far glove stays behind). */
  readonly grips: readonly { readonly x: number; readonly y: number }[];
}

const heldBallAnchorCache = new Map<string, PitchSpriteHeldBallAnchor>();

/** Gloves this far apart (cell px) are not both on the ball: one arm points, the other cradles it. */
const HELD_BALL_TWO_HANDS_MAX_PX = 12;
/** A near glove this close to the ball centre (cell px) is on it, and is drawn over it. */
const HELD_BALL_GRIP_MAX_PX = 7;

/**
 * v12.55 where a held ball sits on this frame, in sprite-cell pixels of the drawn row (a mirrored row
 * flips x): between the gloves when both are on it, else in the glove nearest his chest. Read from
 * the rig's own hand joints, so the ball is in the hands the strip draws - never floating in front.
 */
export function resolvePitchSpriteHeldBallAnchor(
  appearance: PlayerAppearance,
  frameIndex: number,
  row: number,
): PitchSpriteHeldBallAnchor {
  const f = clampFrameIndex(frameIndex);
  const action = PITCH_SPRITE_FRAMES[f].action;
  const view = PITCH_SPRITE_VIEW_ACTIONS.has(action) ? Math.max(0, row >> 1) : 0;
  const mirrored = (row & 1) === 1;
  const key = `${appearance.height}|${appearance.hairStyle}|${f}|${view}`;
  let a = heldBallAnchorCache.get(key);
  if (!a) {
    const spec = resolveSdCharacterSpec({
      appearance,
      kitPrimary: '#334155',
      kitSecondary: '#e2e8f0',
      isGk: true,
      playerId: 'held-ball-anchor',
    });
    const pose = view > 0 ? poseForFrameView(f, view) : poseForFrame(f);
    const an = renderHeroFrame(spec, pose).anchors;
    const gap = Math.hypot(an.handR.x - an.handL.x, an.handR.y - an.handL.y);
    const rightNear = an.shoulderR.z - an.shoulderL.z >= 0;
    const near = rightNear ? an.handR : an.handL;
    const far = rightNear ? an.handL : an.handR;
    const front = (pose.armFront ?? 0) > 0;
    let x: number;
    let y: number;
    if (PITCH_THROW_IN_HOLD_ACTIONS.has(action)) {
      // short arms, big head: the ball sits where the hands point, pushed out until the face is clear
      x = (an.handR.x + an.handL.x) / 2;
      y = (an.handR.y + an.handL.y) / 2;
      const ux = (x - an.headCenter.x) / (an.headRx + THROW_IN_BALL_CLEAR_PX);
      const uy = (y - an.headCenter.y) / (an.headRy + THROW_IN_BALL_CLEAR_PX);
      const out = Math.hypot(ux, uy);
      if (out < 1) {
        // straight up when the hands are level with the middle of the head
        const ang = out > 0.05 ? Math.atan2(Math.min(uy, -0.35), ux) : -Math.PI / 2;
        x = an.headCenter.x + Math.cos(ang) * (an.headRx + THROW_IN_BALL_CLEAR_PX);
        y = an.headCenter.y + Math.sin(ang) * (an.headRy + THROW_IN_BALL_CLEAR_PX);
      }
    } else if (!PITCH_KEEPER_HANDS_HOLD_ACTIONS.has(action)) {
      // any other body (a run, the set position): tucked against his chest
      const fwd = Math.cos(an.yawRad) >= 0 ? 1 : -1;
      x = an.torsoCenter.x + fwd * 3;
      y = an.torsoCenter.y;
    } else if (gap <= HELD_BALL_TWO_HANDS_MAX_PX) {
      x = (an.handR.x + an.handL.x) / 2;
      y = (an.handR.y + an.handL.y) / 2;
    } else {
      const dR = Math.hypot(an.handR.x - an.torsoCenter.x, an.handR.y - an.torsoCenter.y);
      const dL = Math.hypot(an.handL.x - an.torsoCenter.x, an.handL.y - an.torsoCenter.y);
      const h = dR <= dL ? an.handR : an.handL;
      // cradled against the chest: a little in from the glove toward the body
      x = h.x + (an.torsoCenter.x - h.x) * 0.25;
      y = h.y + (an.torsoCenter.y - h.y) * 0.25;
    }
    const grips: { x: number; y: number }[] = [];
    if (PITCH_KEEPER_HANDS_HOLD_ACTIONS.has(action)) {
      for (const h of front ? [near, far] : [near]) {
        if (Math.hypot(h.x - x, h.y - y) <= HELD_BALL_GRIP_MAX_PX) grips.push({ x: Math.round(h.x), y: Math.round(h.y) });
      }
    }
    a = { x, y, grips };
    heldBallAnchorCache.set(key, a);
  }
  if (!mirrored) return a;
  const flip = (v: number) => PITCH_SPRITE_CELL_W - 1 - v;
  return { x: flip(a.x), y: a.y, grips: a.grips.map((g) => ({ x: flip(g.x), y: g.y })) };
}

// ============================================================================
// v12.78 the keeper's dive laid out along his goal line (render only)
// ============================================================================

/**
 * How far each frame of a dive / diving catch / the get-up off it is turned onto the goal line (0 the
 * strip as drawn, 1 the body flat along the line). The wind-up stays upright; the spring turns him.
 */
export const PITCH_KEEPER_DIVE_ROLL_WEIGHTS: Readonly<Partial<Record<PitchSpriteAction, readonly number[]>>> = {
  gk_dive: [0, 0, 0.55, 0.85, 1, 1, 1, 1, 1, 1],
  gk_dive_catch: [0, 0, 0.55, 1, 1, 1, 1, 1, 1, 1],
  // v12.85 the fingertip save round the post is the same dive laid along the line
  gk_fingertip_post: [0, 0, 0.5, 0.85, 1, 1, 1, 1, 1, 1],
  gk_strong_parry: [0, 0, 0.45, 0.8, 1, 1, 1, 1],
  gk_getup_with_ball: [0.6, 0.35, 0.15, 0, 0, 0, 0, 0],
  // v13.0 the second library's dives
  ...V13_KEEPER_DIVE_ROLL_WEIGHTS,
};

/**
 * v13.0 how far a dive is turned at its flattest (rad): on a slant along the line. A quarter turn stood him
 * upright going up the screen and on his head, boots in the air, coming down it.
 */
export const PITCH_KEEPER_DIVE_MAX_ROLL_RAD = (46 * Math.PI) / 180;

export interface PitchKeeperDiveRoll {
  /** canvas rotation (rad, + clockwise on screen) */
  readonly angle: number;
  /** the strip row drawn under the turn (his chest stays to the pitch whichever way he goes) */
  readonly row: number;
  readonly weight: number;
}

/**
 * The turn of a keeper's dive frame onto the line: the side strip's forward stretch goes up (side -1)
 * or down (side +1) the screen. A home keeper (the pitch to his right) turns counter-clockwise, an
 * away keeper clockwise, with the strip row picked so his chest - not his back - faces the shooter.
 */
export function resolveKeeperDiveRoll(
  action: PitchSpriteAction,
  localFrame: number,
  isHome: boolean,
  side: number | undefined,
): PitchKeeperDiveRoll | null {
  const weights = PITCH_KEEPER_DIVE_ROLL_WEIGHTS[action];
  if (!weights || !side) return null;
  const w = weights[Math.max(0, Math.min(weights.length - 1, Math.floor(localFrame)))] ?? 0;
  if (w <= 0) return null;
  const angle = (isHome ? -1 : 1) * PITCH_KEEPER_DIVE_MAX_ROLL_RAD * w;
  const row = isHome ? (side < 0 ? 0 : 1) : side < 0 ? 1 : 0;
  return { angle, row, weight: w };
}

const bodyPivotCache = new Map<string, { x: number; y: number }>();

/** The body's centre (the rig's torso centre, sprite-cell px of the drawn row) the dive turns about. */
export function resolvePitchSpriteBodyPivot(
  appearance: PlayerAppearance,
  frameIndex: number,
  row: number,
): { x: number; y: number } {
  const f = clampFrameIndex(frameIndex);
  const key = `${appearance.height}|${f}`;
  let p = bodyPivotCache.get(key);
  if (!p) {
    const spec = resolveSdCharacterSpec({
      appearance,
      kitPrimary: '#334155',
      kitSecondary: '#e2e8f0',
      isGk: true,
      playerId: 'dive-pivot',
    });
    const an = renderHeroFrame(spec, poseForFrame(f)).anchors;
    p = { x: an.torsoCenter.x, y: an.torsoCenter.y };
    bodyPivotCache.set(key, p);
  }
  return (row & 1) === 1 ? { x: PITCH_SPRITE_CELL_W - 1 - p.x, y: p.y } : p;
}

const diveHeightShares = new Map<PitchSpriteAction, readonly number[]>();

/**
 * v13.0 how much of the dive's height he still has on this frame: all of it up to the top of the spring,
 * then down with the strip's own fall and onto the turf (he used to hang at the ball's height to the end).
 */
export function resolveKeeperDiveHeightShare(action: PitchSpriteAction, localFrame: number): number {
  let shares = diveHeightShares.get(action);
  if (!shares) {
    const spec = PITCH_SPRITE_ACTION_SPECS[action];
    const n = spec.frameCount;
    const lifts = Array.from({ length: n }, (_, k) => resolvePitchSpriteSoleLiftPx(spec.startFrame + k));
    const top = Math.max(...lifts);
    const peak = top >= 3 ? lifts.lastIndexOf(top) : Math.floor(n * 0.5);
    const down = Math.max(peak + 1, Math.round(n * 0.75));
    shares = lifts.map((l, k) => (k <= peak ? 1 : Math.min(top >= 3 ? l / top : 1, Math.max(0, 1 - (k - peak) / (down - peak)))));
    diveHeightShares.set(action, shares);
  }
  return shares[Math.max(0, Math.min(shares.length - 1, Math.floor(localFrame)))];
}

/** The lowest a laid-out keeper's body centre is drawn above his spot (sprite px: a dive along the turf). */
export const PITCH_KEEPER_DIVE_MIN_LIFT_PX = 6;

/**
 * Where the turned body sits on screen: about its own centre, slid over the keeper's spot as he lays
 * out, at the height the ball he goes for is drawn at (`diveZ`, sim z: a low dive skims the turf, a
 * top-corner one flies) - so his gloves meet the ball where the broadcast shows it. `footY` carries
 * the frame's own lift, `groundY` is his spot on the turf. v13.0 `liftScale` is the scale the ball's own
 * height is drawn at, `heightShare` how much of it he still has (`resolveKeeperDiveHeightShare`).
 */
export function resolveKeeperDiveRollPivotScreen(
  footX: number,
  footY: number,
  pivot: { x: number; y: number },
  weight: number,
  scale: number,
  groundY: number = footY,
  diveZ?: number,
  liftScale: number = scale,
  heightShare = 1,
): { x: number; y: number } {
  const baseX = footX + (pivot.x - PITCH_SPRITE_CENTER_X) * scale;
  const baseY = footY + (pivot.y - PITCH_SPRITE_FOOT_Y) * scale;
  const laidY =
    diveZ === undefined
      ? baseY
      : groundY - Math.max(PITCH_KEEPER_DIVE_MIN_LIFT_PX * scale, resolvePitchBallLiftPx(diveZ) * liftScale * heightShare);
  return { x: Math.round(baseX + (footX - baseX) * weight), y: Math.round(baseY + (laidY - baseY) * weight) };
}

/** Draws a frame turned about its body pivot (the keeper's dive along the line). */
export function drawBakedPitchSpriteFrameRolled(
  ctx: CanvasRenderingContext2D,
  entry: BakedPitchSpriteEntry,
  frameIndex: number,
  row: number,
  pivotScreen: { x: number; y: number },
  pivot: { x: number; y: number },
  angle: number,
  scale = 1,
  deviceRatio = 1,
): boolean {
  ctx.save();
  ctx.translate(pivotScreen.x, pivotScreen.y);
  ctx.rotate(angle);
  const drawn = drawBakedPitchSpriteFrame(
    ctx,
    entry,
    frameIndex,
    row,
    (PITCH_SPRITE_CENTER_X - pivot.x) * scale,
    (PITCH_SPRITE_FOOT_Y - pivot.y) * scale,
    scale,
    deviceRatio,
  );
  ctx.restore();
  return drawn;
}

/** A sprite-cell point of a turned frame on screen (the held ball / the glove patch of a diving catch). */
export function rollPitchSpriteCellPoint(
  cell: { x: number; y: number },
  pivotScreen: { x: number; y: number },
  pivot: { x: number; y: number },
  angle: number,
  scale: number,
): { x: number; y: number } {
  const dx = (cell.x - pivot.x) * scale;
  const dy = (cell.y - pivot.y) * scale;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: pivotScreen.x + dx * c - dy * s, y: pivotScreen.y + dx * s + dy * c };
}
