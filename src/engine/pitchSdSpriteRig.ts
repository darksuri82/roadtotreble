import { stageBodies } from './pitchBodyStaging';
import { stageStrikes } from './pitchStrikeStaging';
import type {
  PlayerEyeStyleId,
  PlayerHairStyleId,
  PlayerHeightTier,
} from '../types/appearance';
import { createNullCells, PixelGrid } from './pixelGrid';
import { SD_ART_OUTLINE, SD_EYE_COLORS, SD_MOUTH_COLORS } from './sdArtDna';
import {
  buildV13GaitStrip,
  buildV13GaitViewStrip,
  isV13SolvedGait,
  lockGaitLegs,
  V13_GAITS,
  V13_SOLVED_LEGS,
} from './pitchGaitStrips';
import type { SolvedLegSpec, V13GaitAction, V13SolvedGait } from './pitchGaitStrips';
import { PITCH_STRIDE_LENGTHS } from './pitchSimTypes';
import type { PitchSpriteAction } from './pitchSimTypes';
import { buildV1285MotionPoses } from './pitchSdMotionLibraryPoses';
import { buildV1285EmotePoses } from './pitchSdEmotePoses';
import { V13_DEFEND_IDS, V13_DRIBBLE_IDS, V13_FIRST_TOUCH_IDS, V13_PASS_IDS, V13_SHOT_IDS } from './pitchMotionActionIdsV2';
import { isV13Gesture } from './pitchMotionV2Timing';
import { buildV13EmotePoses } from './pitchSdEmoteV2Poses';
import { buildV13MotionPoses } from './pitchSdMotionV2Poses';

// ============================================================================
// v12.34.0 — 52x52 2.2-Head SD Pitch Rig, hand-crafted 2D pixel clusters
// ----------------------------------------------------------------------------
// A small pose skeleton (pelvis -> spine -> neck -> head, shoulder -> elbow ->
// hand, hip -> knee -> ankle -> boot, 8 body directions) only places integer
// joints. Everything visible is drawn as flat 2D pixel art in painter's order:
// far arm -> far leg -> shorts / shirt -> near leg -> neck -> head -> beard ->
// eyes -> hair -> near arm. Heads are authored span tables (5 views, 5 eye
// bitmaps, 14 hairstyles, 4 beards), limbs are tapered whole-pixel spans, tones
// are 3-step hue-shifted cel shading and the figure closes with one 1px outline.
// The art direction follows clubhouseCharacterSprites.ts (same PixelGrid).
// ============================================================================

export const SD_SPRITE_CELL = 64;
export const SD_SPRITE_CENTER_X = 32;
export const SD_SPRITE_FOOT_Y = 62;
export const SD_SPRITE_OUTLINE = SD_ART_OUTLINE;
export const SD_HEAD_W = 20;
export const SD_HEAD_H = 20;

const DEG = Math.PI / 180;
const BUF_BASE_Y = 72; // pelvis row inside the working buffer before grounding
/** v12.38 the skeleton is pre-grounded on this buffer row so every joint snaps in its final place. */
const BUF_SOLE_Y = 88;

// ----------------------------------------------------------------------------
// Pose description
// ----------------------------------------------------------------------------

/** Leg pose: hip = thigh angle from straight-down (+ forward), knee = flexion (shin bends back). */
export interface SdLegPose {
  readonly hip: number;
  readonly knee: number;
  readonly ab?: number;
  readonly toe?: number;
  /** v15.0 length multiplier of this one leg (a strike or a slide has to clear the SD body it swings under). */
  readonly reach?: number;
}

/** Arm pose: sh = upper-arm angle (0 down, 90 forward, 180 up, negative back), el = elbow flexion. */
export interface SdArmPose {
  readonly sh: number;
  readonly el: number;
  readonly ab?: number;
  /** v13.0 length multiplier of this one arm (a hand put up has to clear the SD head next to it). */
  readonly reach?: number;
}

/** v12.85 squint: screwed shut in pain; low: the lids heavy, the eyes on the turf (crestfallen). */
export type SdEyeMood = 'normal' | 'joy' | 'focus' | 'squint' | 'low';
/** v12.85 pain: the wince, the teeth clenched; dejected: the frown of a man who has just lost something. */
export type SdFaceMood = 'confident' | 'determined' | 'shout' | 'joy' | 'pain' | 'dejected';

/** Maps each action + local frame index onto the 4 JRPG facial expressions. */
export function resolveActionFaceMood(action: PitchSpriteAction, frame = 0): SdFaceMood {
  // v12.45 upgraded strips keep their moods on the hand-made keys (in-betweens follow the key before)
  const localFrame = sdFrameToKey(action, frame);
  switch (action) {
    case 'celebrate':
      return 'joy';
    case 'power_kick':
    case 'volley_kick':
    case 'header_jump':
      return localFrame >= 2 && localFrame <= 5 ? 'shout' : 'determined';
    case 'duel_clash':
      return localFrame >= 1 && localFrame <= 4 ? 'shout' : 'determined';
    case 'slide_tackle':
    case 'gk_dive':
      return localFrame >= 2 && localFrame <= 6 ? 'shout' : 'determined';
    case 'call_for_ball':
      return localFrame >= 1 && localFrame <= 4 ? 'shout' : 'confident';
    case 'sprint':
    case 'jockey_defend':
    case 'shield_scan':
    case 'skill_spin':
    case 'skill_feint':
    case 'skill_stepover':
    case 'skill_elastico':
    case 'skill_croqueta':
    case 'skill_cruyff':
    case 'skill_nutmeg':
    case 'throw_in':
    case 'dribble_cut':
    case 'sole_roll_turn':
    case 'chest_trap':
      return 'determined';
    case 'gk_sweep_clear':
      return localFrame >= 2 && localFrame <= 3 ? 'shout' : 'determined';
    // v12.44 high-speed gaits: all business
    case 'knock_on_sprint':
    case 'dribble_sprint':
    case 'chase_sprint':
    case 'jostle_sprint':
    case 'dummy_leave':
      return 'determined';
    // v12.44 team play: the cheeky touches finish on a grin, the finishes are a shout at the strike
    case 'backheel_pass':
    case 'first_time_flick':
      return localFrame >= 4 ? 'confident' : 'determined';
    case 'chip_dink':
      return localFrame >= 3 ? 'confident' : 'determined';
    case 'diving_tap_in':
      return localFrame >= 1 && localFrame <= 4 ? 'shout' : 'determined';
    case 'knockdown_header':
      return localFrame >= 2 && localFrame <= 3 ? 'shout' : 'determined';
    case 'skill_sombrero':
      // the lift is concentration, the landing on the far side a cheeky grin
      return localFrame >= 6 ? 'confident' : 'determined';
    // v12.45 keeper: the claim / punch / save are a shout at contact, the rest pure focus
    case 'gk_high_claim':
    case 'gk_punch_clear':
      return localFrame >= 3 && localFrame <= 4 ? 'shout' : 'determined';
    case 'gk_low_collapse_save':
      return localFrame >= 2 && localFrame <= 4 ? 'shout' : 'determined';
    case 'gk_one_v_one_spread':
      return localFrame >= 3 && localFrame <= 5 ? 'shout' : 'determined';
    case 'gk_punt_kick':
    case 'gk_throw_roll':
      return localFrame >= 3 && localFrame <= 4 ? 'shout' : 'determined';
    case 'gk_sidestep_shuffle':
    case 'gk_low_scoop_collect':
    case 'gk_mid_catch':
      return 'determined';
    // v12.45 the flair finishes are a shout at the strike, the turns end on a grin
    case 'shot_scissors_volley':
    case 'shot_bicycle_kick':
      return localFrame >= 4 && localFrame <= 6 ? 'shout' : 'determined';
    case 'celebrate_knee_slide':
      return localFrame >= 3 && localFrame <= 6 ? 'shout' : 'joy';
    // v12.58 the dive is a shout until the ball is in, then the satisfied grip; the block a shout on impact
    case 'gk_dive_catch':
      return localFrame >= 2 && localFrame <= 5 ? 'shout' : localFrame >= 8 ? 'confident' : 'determined';
    case 'block_lunge':
      return localFrame >= 2 && localFrame <= 4 ? 'shout' : 'determined';
    case 'shot_diving_header':
      return localFrame >= 2 && localFrame <= 4 ? 'shout' : 'determined';
    case 'pass_rabona':
    case 'pass_trivela':
    case 'skill_ronaldo_chop':
      return localFrame === 4 ? 'shout' : localFrame >= 6 ? 'confident' : 'determined';
    case 'skill_fake_shot_stop':
      return localFrame === 3 ? 'shout' : localFrame >= 6 ? 'confident' : 'determined';
    case 'pass_sliding_save':
      return localFrame >= 3 && localFrame <= 5 ? 'shout' : 'determined';
    case 'turn_hook_inside_out':
    case 'turn_sole_drag_spin':
    case 'turn_infront_lift':
    case 'skill_v_drag':
    case 'skill_berbatov_turn':
    case 'skill_mcgeady_spin':
    case 'skill_scoop_turn':
      return localFrame >= 7 ? 'confident' : 'determined';
    case 'tempo_stride':
    case 'stop_and_go_burst':
    case 'decel_plant_cut':
    case 'backpedal_track':
    case 'dribble_slow_stalk':
      return 'determined';
    // v12.47 fouls: the victim cries out as he goes down, the fouler is all lunge then innocence
    case 'foul_trip_fall':
    case 'foul_stumble_hold':
      return localFrame >= 2 && localFrame <= 5 ? 'shout' : 'determined';
    case 'foul_late_challenge':
      return localFrame >= 2 && localFrame <= 4 ? 'shout' : 'determined';
    // v12.48 the grab / the shove: a grimace in the effort, then the innocent hands
    case 'foul_shirt_pull':
    case 'foul_shove':
      return localFrame >= 2 && localFrame <= 5 ? 'shout' : 'determined';
    // v12.47 keeper distribution: calm scan, a shout on the release
    case 'gk_hold_scan':
    case 'gk_drop_to_feet':
      return 'determined';
    case 'gk_overarm_throw':
    case 'gk_side_volley_drop':
      return localFrame >= 3 && localFrame <= 4 ? 'shout' : 'determined';
    // v12.47 set pieces
    case 'set_piece_screen_block':
    case 'wall_jump_block':
      return 'determined';
    case 'near_post_flick_header':
      return localFrame >= 2 && localFrame <= 3 ? 'shout' : 'determined';
    case 'long_throw_in':
      return localFrame >= 4 && localFrame <= 5 ? 'shout' : 'determined';
    case 'set_piece_signal_double':
      return localFrame >= 2 && localFrame <= 3 ? 'shout' : 'confident';
    // v12.54 team play: the touch is concentration, the ball away a grin
    case 'chest_layoff_drop':
    case 'no_look_disguise_pass':
    case 'scoop_chip_through':
      return localFrame >= 4 ? 'confident' : 'determined';
    case 'outside_boot_through':
    case 'faked_shot_cutback':
      return localFrame === 2 ? 'shout' : localFrame >= 4 ? 'confident' : 'determined';
    case 'give_and_go_spin':
      return 'determined';
    // v12.54 keeper composure: set and focused, calm with it in his hands, a shout to push them up
    case 'gk_split_step_set':
    case 'gk_sprint_rush':
    case 'gk_backpedal_track':
    case 'gk_foot_sole_bait':
    case 'gk_smother_hold_ground':
    case 'gk_hold_jog_scan':
      return 'determined';
    case 'gk_hold_walk_cradle':
    case 'gk_hold_bounce':
      return 'confident';
    case 'gk_calm_fake_cut':
    case 'gk_getup_with_ball':
      return localFrame >= 6 ? 'confident' : 'determined';
    case 'gk_wave_push_up':
      return localFrame >= 1 && localFrame <= 4 ? 'shout' : 'determined';
    case 'gk_tip_over_bar':
      return localFrame >= 2 && localFrame <= 4 ? 'shout' : 'determined';
    // v12.56 a grimace getting up; the agile reactions are all focus, the side lunge a shout at full stretch
    case 'foul_get_up':
    case 'side_shuffle_hop':
    case 'quick_hop_adjust':
      return 'determined';
    case 'lateral_stretch_reach':
      return localFrame >= 2 && localFrame <= 4 ? 'shout' : 'determined';
    case 'side_trap_cushion':
      return localFrame >= 4 ? 'confident' : 'determined';
    // v12.59 ball mastery: all concentration on the ball, a grin once he is away; a shout over the leg
    case 'mastery_magnet_touch':
    case 'mastery_hip_shield_roll':
    case 'escape_la_pausa':
      return localFrame >= 7 ? 'confident' : 'determined';
    case 'mastery_tackle_hurdle':
      return localFrame >= 1 && localFrame <= 3 ? 'shout' : localFrame >= 5 ? 'confident' : 'determined';
    case 'mastery_shoulder_drop':
    case 'mastery_slalom_shift':
    case 'mastery_sole_drag_shuffle':
    case 'mastery_rhythm_stepover':
    case 'escape_sole_pivot_turn':
      return localFrame >= 7 ? 'confident' : 'determined';
    case 'mastery_low_burst_cut':
    case 'escape_outside_hook':
      return localFrame >= 5 ? 'confident' : 'determined';
    case 'escape_spin_turn':
      return localFrame >= 9 ? 'confident' : 'determined';
    // v12.76 losing his feet is a shout, the turf a grimace, the scramble pure will; the bump a grunt on
    // contact; the ways out of the press concentration, a grin once he is away
    case 'stumble_skid':
      return localFrame >= 1 && localFrame <= 2 ? 'shout' : 'determined';
    case 'slip_sit_fall':
    case 'slip_sprawl_fall':
      return localFrame <= 3 ? 'shout' : 'determined';
    case 'scramble_get_up':
      return 'determined';
    case 'shoulder_bump_impact':
      return localFrame === 2 ? 'shout' : 'determined';
    case 'escape_body_feint':
    case 'escape_deep_shield':
    case 'escape_reverse_touch':
    case 'escape_hop_pivot_trap':
    case 'escape_pass_fake':
      return localFrame >= 7 ? 'confident' : 'determined';
    case 'escape_chip_over_tackle':
      return localFrame >= 4 && localFrame <= 5 ? 'shout' : localFrame >= 8 ? 'confident' : 'determined';
    case 'escape_burst_accel':
      return localFrame >= 4 ? 'confident' : 'determined';
    default:
      return 'confident';
  }
}

export interface SdPose {
  /** Body yaw in degrees. 0 = facing right, 90 = facing camera, 180 = left, 270 = away. */
  readonly yaw: number;
  /** Absolute head yaw in degrees (same convention as body yaw). */
  readonly headYaw: number;
  /** Nod in degrees (+ = chin down). */
  readonly headTilt?: number;
  /** Spine forward lean in degrees (negative = lean back). */
  readonly pitch: number;
  /** Optional absolute head-axis angle from vertical (+ forward), overriding spine follow. */
  readonly headAngle?: number;
  /** Extra arm depth (px) so stretched arms read in front of the head (GK dive). */
  readonly armFront?: number;
  /** Spine lateral lean in degrees (+ = toward the character's right side). */
  readonly roll?: number;
  /** Pelvis forward shift in pixels (body-forward axis). */
  readonly dx?: number;
  /** Airborne lift of the lowest pixel above the foot line. */
  readonly air?: number;
  /**
   * v12.33 vertical body bob in px for run / dribble / jockey cycles: -0.8 (landing squash, feet
   * stay planted and the upper body sinks) ... +1.8 (flight phase lift). Contact frames keep <= 0.
   */
  readonly bob?: number;
  /** v12.33 shoulder counter-rotation against the hips in degrees (+ = right shoulder back). */
  readonly torsoYaw?: number;
  readonly legR: SdLegPose;
  readonly legL: SdLegPose;
  readonly armR: SdArmPose;
  readonly armL: SdArmPose;
  readonly mood?: SdEyeMood;
  readonly faceMood?: SdFaceMood;
  /**
   * v12.34 smear frame: the named leg sweeps in from this previous hip / knee pose, drawn as a
   * tapering arc behind the boot on the strike frame of a kick.
   */
  readonly smear?: { readonly leg: 'R' | 'L'; readonly hip: number; readonly knee: number };
  /** v12.34 loose-hair lag in px (default: derived from bob / air). */
  readonly hairLag?: { readonly x: number; readonly y: number };
  /**
   * v12.50 broadcast camera tilt for the 8-direction views: px of screen drop per px of depth toward
   * the camera (a foot swung toward the lens sits lower). 0 = the classic side-on strip.
   */
  readonly elev?: number;
  /**
   * v13.0 the tilt of the legs alone (default `elev`): the ground is seen from higher up than the bodies
   * are drawn, so a boot planted ahead of him really lands lower on the screen and one behind him higher.
   */
  readonly legElev?: number;
  /**
   * v12.57 overlapping action: the head's follow-through offset in px (+ = down) against the neck - it
   * trails the body's rise and fall by a frame (set by `applySdOverlappingAction`, not authored).
   */
  readonly headBob?: number;
  /**
   * v12.73 thigh swing multiplier the rig applies to both legs' hip angles (gaits only): the longer
   * v12.73 legs sweep further per degree, so the authored gait angles are drawn this much narrower
   * and the planted foot still travels what the ground covers in one sim stride.
   */
  readonly hipSwing?: number;
  /** v12.57 spine stretch in px (+ = longer on a fast rise / take-off; the landing squash stays on `bob`). */
  readonly stretch?: number;
  /**
   * v12.75 arm length multiplier on a full-stretch frame (the keeper's dive): the SD head sits further
   * ahead of the shoulders than an arm reaches, so the flying gloves are drawn this much longer to get
   * past it. Render-only, like the spine stretch.
   */
  readonly armReach?: number;
}

export interface SdTierMetrics {
  readonly tier: PlayerHeightTier;
  readonly thigh: number;
  readonly shin: number;
  readonly spine: number;
  readonly headOffset: number;
  readonly shoulderHalf: number;
  readonly hipHalf: number;
  readonly upperArm: number;
  readonly foreArm: number;
  /** v12.37 front-view waist / hip widths in whole pixels (the torso is as wide as the head). */
  readonly waistW: number;
  readonly hipW: number;
  readonly chestA: number;
  readonly chestB: number;
  readonly waistA: number;
  readonly shortsA: number;
  readonly armR: number;
  readonly thighR: number;
  readonly shinR: number;
  readonly headRx: number;
  readonly headRy: number;
}

/**
 * v12.38 athletic footballer body under the 20x19 head: longer legs (thigh + shin) and spine so the
 * head is ~40% of the height instead of a toddler half, broad shoulders over a narrow waist (V-taper)
 * and slim shorts, with hips still set wide enough (`hipHalf >= 4.3`) that both legs read apart.
 */
export const SD_TIER_METRICS: Readonly<Record<PlayerHeightTier, SdTierMetrics>> = {
  S: {
    tier: 'S',
    thigh: 7.8,
    shin: 7.3,
    spine: 12.0,
    headOffset: 8.1,
    shoulderHalf: 8.4,
    hipHalf: 4.3,
    upperArm: 5.6,
    foreArm: 5.1,
    waistW: 11,
    hipW: 12,
    chestA: 7.8,
    chestB: 4.8,
    waistA: 6.1,
    shortsA: 6.6,
    armR: 2.0,
    thighR: 2.75,
    shinR: 2.3,
    headRx: 9.5,
    headRy: 9.5,
  },
  M: {
    tier: 'M',
    thigh: 8.7,
    shin: 8.1,
    spine: 13.5,
    headOffset: 8.1,
    shoulderHalf: 8.9,
    hipHalf: 4.6,
    upperArm: 6.0,
    foreArm: 5.5,
    waistW: 11.8,
    hipW: 12.8,
    chestA: 8.1,
    chestB: 5.0,
    waistA: 6.5,
    shortsA: 7.0,
    armR: 2.1,
    thighR: 2.85,
    shinR: 2.4,
    headRx: 9.5,
    headRy: 9.5,
  },
  L: {
    tier: 'L',
    thigh: 9.4,
    shin: 8.8,
    spine: 14.9,
    headOffset: 8.3,
    shoulderHalf: 9.4,
    hipHalf: 4.8,
    upperArm: 6.4,
    foreArm: 5.8,
    waistW: 12.6,
    hipW: 13.6,
    chestA: 8.5,
    chestB: 5.2,
    waistA: 6.9,
    shortsA: 7.4,
    armR: 2.2,
    thighR: 2.95,
    shinR: 2.5,
    headRx: 9.5,
    headRy: 9.5,
  },
};

// ----------------------------------------------------------------------------
// Palette
// ----------------------------------------------------------------------------

export interface SdRamp {
  readonly hi: string;
  readonly base: string;
  readonly sh: string;
  readonly deep: string;
}

/** v12.70 'name' = the name strip across the shoulders (the player DB has no squad numbers). */
export type SdNumberGlyph = 'name';

export interface SdPaintPalette {
  readonly skin: SdRamp;
  readonly hair: SdRamp;
  readonly hairTip: SdRamp | null;
  readonly stubble: SdRamp;
  /** v13.0 the cheek of a five-o'clock shadow: one step between the bare skin and the cropped hair. */
  readonly stubbleSoft?: SdRamp;
  /** v13.0 the hair ramp with a quieter sheen (black hair's blue highlight read as blue lips on a goatee). */
  readonly beard?: SdRamp;
  readonly shirt: SdRamp;
  readonly shorts: SdRamp;
  readonly sock: SdRamp;
  readonly boot: SdRamp;
  readonly glove: SdRamp;
  readonly accent: string;
  readonly sockBand: string;
  readonly numberColor: string;
  readonly gloveTrim: string;
  readonly pupil: string;
  readonly catchlight: string;
  readonly brow: string;
  readonly hairTie: string;
  readonly isGk: boolean;
  readonly numberGlyph: SdNumberGlyph;
  /** v12.33 iris tone (eye body next to the pupil) and upper lid / lash line. */
  readonly iris?: string;
  readonly lash?: string;
  /** v12.36 lower-iris gleam and warm facial mouth tones (zero dark black outlines on mouth). */
  readonly eyeGleam?: string;
  readonly lipTone?: string;
  readonly mouthInside?: string;
  readonly teeth?: string;
}

/** v12.33 face silhouette (chosen from the height tier + a player-id hash, pitch sprites only). */
export type SdFaceShape = 'oval_soft' | 'athletic' | 'strong_jaw';
export const SD_FACE_SHAPES: readonly SdFaceShape[] = ['oval_soft', 'athletic', 'strong_jaw'];
/** v12.33 facial hair painted under the jaw (deterministic per player id). */
export type SdBeardStyle = 'none' | 'stubble' | 'goatee' | 'full_beard';
export const SD_BEARD_STYLES: readonly SdBeardStyle[] = ['none', 'stubble', 'goatee', 'full_beard'];

/** Head radius deltas and jaw pinch per face shape (chin taper below ny 0.35). */
export const SD_FACE_SHAPE_METRICS: Readonly<
  Record<SdFaceShape, { readonly dRx: number; readonly dRy: number; readonly jawPinch: number; readonly chinFlat: number }>
> = {
  oval_soft: { dRx: -0.4, dRy: 0.3, jawPinch: 0.26, chinFlat: 0 },
  athletic: { dRx: 0, dRy: 0, jawPinch: 0.15, chinFlat: 0.06 },
  strong_jaw: { dRx: 0.45, dRy: -0.1, jawPinch: 0.02, chinFlat: 0.22 },
};

export interface SdCharacterSpec {
  readonly metrics: SdTierMetrics;
  readonly hairStyle: PlayerHairStyleId;
  readonly eyeStyle: PlayerEyeStyleId;
  readonly palette: SdPaintPalette;
  readonly faceShape?: SdFaceShape;
  readonly beardStyle?: SdBeardStyle;
  /** v13.0 the captain's armband on the left sleeve. */
  readonly captain?: boolean;
}

// ----------------------------------------------------------------------------
// Vector helpers
// ----------------------------------------------------------------------------

interface V3 {
  readonly f: number;
  readonly u: number;
  readonly r: number;
}

export interface SdScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function v3(f: number, u: number, r: number): V3 {
  return { f, u, r };
}

function add3(a: V3, b: V3, s = 1): V3 {
  return { f: a.f + b.f * s, u: a.u + b.u * s, r: a.r + b.r * s };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Limb direction in the body frame. angle 0 = down, 90 = forward, 180 = up. */
function limbDir(angleDeg: number, abDeg: number, side: 1 | -1): V3 {
  const a = angleDeg * DEG;
  const ab = abDeg * DEG;
  return v3(Math.sin(a) * Math.cos(ab), -Math.cos(a) * Math.cos(ab), side * Math.sin(ab));
}

// ----------------------------------------------------------------------------
// Rig: hierarchical pose anchors
// ----------------------------------------------------------------------------

export interface SdPoseAnchors {
  readonly yawRad: number;
  /** v12.33 shoulder twist relative to the hips (radians). */
  readonly torsoYawRad: number;
  readonly pelvis: SdScreenPoint;
  readonly crotch: SdScreenPoint;
  readonly torsoCenter: SdScreenPoint;
  readonly torsoTilt: number;
  readonly neck: SdScreenPoint;
  readonly headCenter: SdScreenPoint;
  readonly headRx: number;
  readonly headRy: number;
  readonly headUp: SdScreenPoint;
  readonly shoulderR: SdScreenPoint;
  readonly shoulderL: SdScreenPoint;
  readonly elbowR: SdScreenPoint;
  readonly elbowL: SdScreenPoint;
  readonly handR: SdScreenPoint;
  readonly handL: SdScreenPoint;
  readonly hipR: SdScreenPoint;
  readonly hipL: SdScreenPoint;
  readonly kneeR: SdScreenPoint;
  readonly kneeL: SdScreenPoint;
  readonly ankleR: SdScreenPoint;
  readonly ankleL: SdScreenPoint;
  readonly heelR: SdScreenPoint;
  readonly heelL: SdScreenPoint;
  readonly toeR: SdScreenPoint;
  readonly toeL: SdScreenPoint;
}

function projectPoint(p: V3, yawRad: number, elev = 0): SdScreenPoint {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const z = p.f * s + p.r * c;
  return {
    x: SD_SPRITE_CENTER_X + p.f * c - p.r * s,
    y: BUF_BASE_Y - p.u + z * elev,
    z,
  };
}

function projectDir(d: V3, yawRad: number, elev = 0): SdScreenPoint {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const z = d.f * s + d.r * c;
  return { x: d.f * c - d.r * s, y: -d.u + z * elev, z };
}

/**
 * Hierarchical FK: pelvis -> torsoCenter/torsoTilt -> neck -> headCenter,
 * shoulder -> elbow -> hand, hip -> knee -> ankle -> heel/toe.
 * Returned in working-buffer screen space (before grounding translation).
 */
export function computePoseAnchors(pose: SdPose, m: SdTierMetrics): SdPoseAnchors {
  const yawRad = pose.yaw * DEG;
  const pitch = pose.pitch * DEG;
  const roll = (pose.roll ?? 0) * DEG;
  const spineUp = (() => {
    const f = Math.sin(pitch);
    const u = Math.cos(pitch) * Math.cos(roll);
    const r = Math.cos(pitch) * Math.sin(roll);
    const n = Math.hypot(f, u, r);
    return v3(f / n, u / n, r / n);
  })();
  // v12.33 torso twist: shoulders counter-rotate against the hips around the spine
  const torsoYawRad = (pose.torsoYaw ?? 0) * DEG;
  const shoulderLateral = v3(
    -Math.sin(torsoYawRad) * Math.cos(roll),
    -Math.sin(roll),
    Math.cos(torsoYawRad) * Math.cos(roll),
  );
  // v12.33 landing squash: a negative bob sinks the upper body while the feet stay planted
  const squash = Math.min(0, pose.bob ?? 0);

  const pelvis = v3(pose.dx ?? 0, 0, 0);
  const upperBase = v3(pose.dx ?? 0, squash, 0);
  const crotch = add3(pelvis, spineUp, -2.2);
  // v12.57 a stretched spine on a fast rise (the shoulders and the head go with it)
  const spine = m.spine + (pose.stretch ?? 0);
  const neck = add3(upperBase, spineUp, spine);
  const torsoCenter = add3(upperBase, spineUp, spine * 0.45);

  // Head follows spine partially; strongly aligned when the whole body is laid out (slide / dive)
  const headFollow = Math.abs(pose.pitch) > 32 ? 0.86 : 0.5;
  const hp = pose.headAngle !== undefined ? pose.headAngle * DEG : pitch * headFollow;
  const headUp = v3(Math.sin(hp), Math.cos(hp) * Math.cos(roll * 0.6), Math.cos(hp) * Math.sin(roll * 0.6));
  const headCenter = add3(neck, headUp, m.headOffset);

  const shoulderBase = add3(upperBase, spineUp, spine - 2.2);
  const shoulderR = add3(shoulderBase, shoulderLateral, m.shoulderHalf);
  const shoulderL = add3(shoulderBase, shoulderLateral, -m.shoulderHalf);

  const armReach = pose.armReach ?? 1;
  const arm = (s: V3, a: SdArmPose, side: 1 | -1) => {
    const ab = a.ab ?? 14;
    const len = armReach * (a.reach ?? 1);
    const elbow = add3(s, limbDir(a.sh, ab, side), m.upperArm * len);
    const hand = add3(elbow, limbDir(a.sh + a.el, ab * 0.7, side), m.foreArm * len);
    return { elbow, hand };
  };
  const armR = arm(shoulderR, pose.armR, 1);
  const armL = arm(shoulderL, pose.armL, -1);

  const hipR = add3(pelvis, v3(0, 0, 1), m.hipHalf);
  const hipL = add3(pelvis, v3(0, 0, -1), m.hipHalf);
  const hipSwing = pose.hipSwing ?? 1;
  const leg = (h: V3, l: SdLegPose, side: 1 | -1) => {
    const ab = l.ab ?? 3;
    const hip = l.hip * hipSwing;
    const len = l.reach ?? 1;
    const knee = add3(h, limbDir(hip, ab, side), m.thigh * len);
    const shinAngle = hip - l.knee;
    const ankle = add3(knee, limbDir(shinAngle, ab, side), m.shin * len);
    const footAngle = l.toe ?? clamp(shinAngle + 90, 35, 150);
    const footVec = limbDir(footAngle, ab * 0.4, side);
    const heel = add3(ankle, footVec, -0.55);
    const toe = add3(ankle, footVec, 2.7);
    return { knee, ankle, heel, toe };
  };
  const legR = leg(hipR, pose.legR, 1);
  const legL = leg(hipL, pose.legL, -1);

  const elev = pose.elev ?? 0;
  const P = (p: V3) => projectPoint(p, yawRad, elev);
  const legTilt = (pose.legElev ?? elev) - elev;
  /** a leg joint: the extra ground tilt grows from nothing at the hip */
  const PL = (p: V3, hipZ: number): SdScreenPoint => {
    const q = P(p);
    return legTilt === 0 ? q : { x: q.x, y: q.y + (q.z - hipZ) * legTilt, z: q.z };
  };
  const hipRS = P(hipR);
  const hipLS = P(hipL);
  const pelvisS = P(pelvis);
  const neckS = P(neck);
  const headS = P(headCenter);
  // v12.57 the head trails the body by a pixel (the neck drawn to it stretches / tucks with it)
  const headBob = pose.headBob ?? 0;
  return {
    yawRad,
    torsoYawRad,
    pelvis: pelvisS,
    crotch: P(crotch),
    torsoCenter: P(torsoCenter),
    torsoTilt: Math.atan2(neckS.x - pelvisS.x, pelvisS.y - neckS.y),
    neck: neckS,
    headCenter: headBob !== 0 ? { x: headS.x, y: headS.y + headBob, z: headS.z } : headS,
    headRx: m.headRx,
    headRy: m.headRy,
    headUp: projectDir(headUp, yawRad, elev),
    shoulderR: P(shoulderR),
    shoulderL: P(shoulderL),
    elbowR: P(armR.elbow),
    elbowL: P(armL.elbow),
    handR: P(armR.hand),
    handL: P(armL.hand),
    hipR: hipRS,
    hipL: hipLS,
    kneeR: PL(legR.knee, hipRS.z),
    kneeL: PL(legL.knee, hipLS.z),
    ankleR: PL(legR.ankle, hipRS.z),
    ankleL: PL(legL.ankle, hipLS.z),
    heelR: PL(legR.heel, hipRS.z),
    heelL: PL(legL.heel, hipLS.z),
    toeR: PL(legR.toe, hipRS.z),
    toeL: PL(legL.toe, hipLS.z),
  };
}

// ----------------------------------------------------------------------------
// 2D layered pixel buffer (painter's order, back to front)
// ----------------------------------------------------------------------------

const BUF_PAD = 16;
const BUF_W = SD_SPRITE_CELL + BUF_PAD * 2;
const BUF_H = 128;
const BUF_N = BUF_W * BUF_H;

const TONE_HI = 0;
const TONE_BASE = 1;
const TONE_SH = 2;
const TONE_DEEP = 3;

// Painter's order (higher = drawn later = in front)
const L_SMEAR = 1;
const L_FAR_ARM = 2;
const L_FAR_LEG = 3;
const L_TORSO = 4;
const L_NEAR_LEG = 5;
const L_NECK = 6;
const L_HEAD = 7;
const L_HAIR = 8;
const L_NEAR_ARM = 9;

function toneColor(r: SdRamp, tone: number): string {
  return tone <= TONE_HI ? r.hi : tone === TONE_BASE ? r.base : tone === TONE_SH ? r.sh : r.deep;
}

function isHeadLayer(layer: number): boolean {
  return layer === L_HEAD || layer === L_HAIR || layer === L_NECK;
}

/** Flat 2D cell buffer: one ramp + tone per pixel, the layer that painted it and a detail lock. */
class SdLayerBuffer {
  readonly ramp: (SdRamp | null)[] = createNullCells<SdRamp>(BUF_N);
  readonly raw: (string | null)[] = createNullCells<string>(BUF_N);
  readonly tone = new Int8Array(BUF_N);
  readonly layer = new Uint8Array(BUF_N);
  readonly lock = new Uint8Array(BUF_N);

  index(x: number, y: number): number {
    const bx = x + BUF_PAD;
    if (bx < 0 || bx >= BUF_W || y < 0 || y >= BUF_H) return -1;
    return y * BUF_W + bx;
  }

  put(x: number, y: number, ramp: SdRamp, tone: number, layer: number): void {
    const i = this.index(x, y);
    if (i < 0) return;
    this.ramp[i] = ramp;
    this.raw[i] = null;
    this.tone[i] = tone;
    this.layer[i] = layer;
    this.lock[i] = 0;
  }

  /** Locked detail pixel (eyes, brows, collar, number, sock band): never re-toned. */
  detail(x: number, y: number, color: string, layer: number): void {
    const i = this.index(x, y);
    if (i < 0) return;
    this.ramp[i] = null;
    this.raw[i] = color;
    this.layer[i] = layer;
    this.lock[i] = 1;
  }

  filled(x: number, y: number): boolean {
    const i = this.index(x, y);
    return i >= 0 && this.layer[i] !== 0;
  }

  /** v12.38.1 reuse between frames (one shared buffer: a frame render is synchronous). */
  reset(): void {
    this.ramp.fill(null);
    this.raw.fill(null);
    this.tone.fill(0);
    this.layer.fill(0);
    this.lock.fill(0);
  }

  colorAt(i: number): string | null {
    if (this.layer[i] === 0) return null;
    const raw = this.raw[i];
    if (raw) return raw;
    const r = this.ramp[i];
    return r ? toneColor(r, this.tone[i]) : null;
  }
}

let sharedSdLayerBuffer: SdLayerBuffer | null = null;

/** The one layer buffer every frame render paints into (cleared, never re-allocated). */
function acquireSdLayerBuffer(): SdLayerBuffer {
  if (!sharedSdLayerBuffer) {
    sharedSdLayerBuffer = new SdLayerBuffer();
    return sharedSdLayerBuffer;
  }
  sharedSdLayerBuffer.reset();
  return sharedSdLayerBuffer;
}

/**
 * Cel-shaded layer separation: a part drawn in front drops a one-tone shadow on the part behind
 * it, on the side away from the top-left light (right and below). No dark inner contour lines.
 */
const SHADOW_MARKS_SCRATCH = new Uint8Array(BUF_N);

function castLayerShadows(B: SdLayerBuffer): void {
  const marks = SHADOW_MARKS_SCRATCH.fill(0);
  for (let y = 0; y < BUF_H - 1; y += 1) {
    for (let x = 0; x < BUF_W - 1; x += 1) {
      const i = y * BUF_W + x;
      const la = B.layer[i];
      if (la === 0 || la === L_SMEAR) continue;
      const right = i + 1;
      const below = i + BUF_W;
      for (const j of [right, below]) {
        const lb = B.layer[j];
        if (lb === 0 || lb >= la || lb === L_SMEAR || B.lock[j]) continue;
        if (isHeadLayer(la) && isHeadLayer(lb)) {
          // v12.38 chin line: a crisp outline-dark row under the jaw separates the face from the neck
          if (la === L_HEAD && lb === L_NECK && j === below) marks[j] = 3;
          continue;
        }
        // v12.37 structure line 1: the jaw drops a deep 1px line on the collar / shoulders below it
        if (la === L_HEAD && j === below && (lb === L_TORSO || lb === L_FAR_ARM)) {
          marks[j] = 2;
          continue;
        }
        if (marks[j] === 0) marks[j] = 1;
      }
    }
  }
  for (let i = 0; i < BUF_N; i += 1) {
    if (marks[i] === 3) {
      B.raw[i] = SD_SPRITE_OUTLINE;
      B.lock[i] = 1;
    } else if (marks[i] === 2) B.tone[i] = TONE_DEEP;
    else if (marks[i] === 1 && B.tone[i] < TONE_DEEP) B.tone[i] += 1;
  }
}

// ----------------------------------------------------------------------------
// Tapered pixel limb (hand-drawn style spans between two joints)
// ----------------------------------------------------------------------------

interface LimbPixel {
  readonly ramp: SdRamp;
  readonly tone?: number;
  readonly detail?: string;
}

type LimbZone = (t: number) => LimbPixel;

/**
 * Fills a tapered limb between two integer joints. Width is in whole pixels and the under / right
 * edge takes one shadow tone (far-side limbs are passed an already darkened ramp).
 */
function drawTaperedPixelLimb(
  B: SdLayerBuffer,
  layer: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  wa: number,
  wb: number,
  zone: LimbZone,
  collect?: number[],
  lit = false,
  underHead = false,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const paint = (x: number, y: number, t: number, shadowEdge: boolean, litEdge = false) => {
    const z = zone(t);
    if (collect) {
      const ci = B.index(x, y);
      if (ci >= 0) collect.push(ci);
    }
    // v13.0 a bowed head hangs in front of its own shoulder: the sleeve never covers the face or the hair
    if (underHead) {
      const hi = B.index(x, y);
      if (hi >= 0 && (B.layer[hi] === L_HEAD || B.layer[hi] === L_HAIR)) return;
    }
    if (z.detail) {
      B.detail(x, y, z.detail, layer);
      return;
    }
    // v12.74 three-step cel shading: a 1px lit edge facing the light, the base, the shadow edge
    const tone = litEdge && z.tone === undefined ? TONE_HI : Math.min(TONE_DEEP, (z.tone ?? TONE_BASE) + (shadowEdge ? 1 : 0));
    B.put(x, y, z.ramp, tone, layer);
  };
  if (len < 0.6) {
    const r = wa / 2 - 0.15;
    for (let y = Math.floor(ay - r); y <= Math.ceil(ay + r); y += 1) {
      for (let x = Math.floor(ax - r); x <= Math.ceil(ax + r); x += 1) {
        if (Math.hypot(x - ax, y - ay) <= r) paint(x, y, 0, y - ay >= r - 0.9 && wa >= 3);
      }
    }
    return;
  }
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  // +s side faces away from the top-left light when its normal points right / down
  const shadowPositive = nx * 0.6 + ny * 0.8 > 0;
  const rMax = Math.max(wa, wb) / 2 + 1;
  const x0 = Math.floor(Math.min(ax, bx) - rMax);
  const x1 = Math.ceil(Math.max(ax, bx) + rMax);
  const y0 = Math.floor(Math.min(ay, by) - rMax);
  const y1 = Math.ceil(Math.max(ay, by) + rMax);
  const EPS = 1e-6;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const px = x - ax;
      const py = y - ay;
      const tRaw = (px * ux + py * uy) / len;
      const s = px * nx + py * ny;
      if (tRaw < 0) {
        const r = wa / 2 - 0.15;
        if (Math.hypot(px, py) > r) continue;
        paint(x, y, 0, wa >= 3 && (shadowPositive ? s >= wa / 2 - 1 - EPS : s < -wa / 2 + 1 - EPS));
      } else if (tRaw > 1) {
        const r = wb / 2 - 0.15;
        if (Math.hypot(x - bx, y - by) > r) continue;
        paint(x, y, 1, wb >= 3 && (shadowPositive ? s >= wb / 2 - 1 - EPS : s < -wb / 2 + 1 - EPS));
      } else {
        const w = lerp(wa, wb, tRaw);
        if (s < -w / 2 - EPS || s >= w / 2 - EPS) continue;
        const litEdge = lit && w >= 4 && (shadowPositive ? s < -w / 2 + 1 - EPS : s >= w / 2 - 1 - EPS);
        paint(x, y, tRaw, w >= 3 && (shadowPositive ? s >= w / 2 - 1 - EPS : s < -w / 2 + 1 - EPS), litEdge);
      }
    }
  }
}

// ----------------------------------------------------------------------------
// Hand-authored head art: skull spans, eye bitmaps, 14 hairstyles, 4 beards (v12.38 20 x 19)
// ----------------------------------------------------------------------------

type HeadBaseView = 'front' | 'q' | 'side' | 'bq' | 'back';

const HEAD_W = SD_HEAD_W;
const HEAD_H = SD_HEAD_H;
const HG_W = 56;
const HG_H = 60;
const HG_OX = 18;
const HG_OY = 16;

const K_SKIN = 1;
const K_HAIR = 2;
const K_DETAIL = 3;
const K_BEARD = 4;

type RowSpan = readonly [number, number];

/**
 * v12.73 shared cranium rows 0..12: a round crown, then straight 18px temples / cheekbones (the old
 * 20px cheeks made the face a wide bun). The jaw below is chosen per face shape.
 */
const CRANIUM_ROWS: Readonly<Record<'wide' | 'side', readonly RowSpan[]>> = {
  wide: [[6, 13], [4, 15], [2, 17], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18]],
  side: [[5, 12], [3, 14], [1, 16], [0, 17], [0, 17], [0, 18], [0, 18], [0, 18], [0, 18], [0, 18], [0, 18], [0, 18], [0, 18]],
};

type JawView = 'front' | 'q' | 'side' | 'back';

/**
 * v12.73 three jaw lines on skull rows 13..19 (one row longer than v12.38, so the lower face reads
 * grown-up): `athletic` = a clean V with a defined jaw corner on row 15 and a 6px chin, `oval_soft` =
 * a softer taper to a 4px chin, `strong_jaw` = straight jaw sides that turn late into a square 8px chin.
 * q / side face right; side keeps the nose and chin profile.
 */
/**
 * v12.73 seen from behind there is no chin: the back of the head runs into the nape and the neck
 * (the v12.38 back view reused the front V-jaw, a bare skin "mask" under the hair).
 */
const BACK_NAPE_ROWS: readonly RowSpan[] = [[2, 17], [3, 16], [4, 15], [5, 14], [5, 14], [6, 13], [6, 13]];

const JAW_ROWS: Readonly<Record<SdFaceShape, Readonly<Record<JawView, readonly RowSpan[]>>>> = {
  athletic: {
    front: [[2, 17], [2, 17], [3, 16], [3, 16], [4, 15], [5, 14], [7, 12]],
    q: [[1, 18], [2, 18], [3, 17], [4, 17], [5, 16], [7, 16], [9, 14]],
    side: [[0, 19], [1, 19], [1, 18], [2, 18], [3, 18], [5, 17], [8, 16]],
    back: BACK_NAPE_ROWS,
  },
  oval_soft: {
    front: [[2, 17], [2, 17], [3, 16], [4, 15], [5, 14], [6, 13], [8, 11]],
    q: [[1, 18], [2, 18], [3, 17], [4, 16], [6, 16], [8, 15], [10, 14]],
    side: [[0, 19], [1, 19], [1, 18], [2, 18], [3, 17], [5, 17], [9, 15]],
    back: BACK_NAPE_ROWS,
  },
  strong_jaw: {
    front: [[2, 17], [2, 17], [2, 17], [2, 17], [3, 16], [4, 15], [6, 13]],
    q: [[1, 18], [1, 18], [2, 18], [3, 18], [4, 17], [6, 16], [8, 15]],
    side: [[0, 19], [0, 19], [1, 18], [1, 18], [2, 18], [4, 17], [7, 16]],
    back: BACK_NAPE_ROWS,
  },
};

export interface EyeBitmap {
  /** Skull row of the top eye row (the upper lid); every style ends on skull row 12. */
  readonly top: number;
  /** Near / left eye rows, outer side first: L lid, W white, w soft white, P pupil, C catchlight, I iris, G lower gleam. */
  readonly rows: readonly string[];
  /** Front-view right eye when its lid shape is not symmetric (the catchlight stays top-left on both eyes). */
  readonly rowsRight?: readonly string[];
  /**
   * Brow rows (row offsets relative to `top`), B = brow pixel, outer side first. Drawn on every mood.
   * v12.73: a row one pixel longer than the eye reaches past its outer corner (a longer, heavier brow).
   */
  readonly brow: readonly (readonly [number, string])[];
  /** `sharp` keeps its angled brow even when the fringe would frame the eye. */
  readonly browAlways?: boolean;
  /** Closed happy eye, two rows ending on skull row 12 (outer side first): every style smiles its own way. */
  readonly joy: readonly [string, string];
}

/**
 * v12.38 grown-up footballer eyes: compact 3px-wide, 2-row eyes (3 rows for `wide`) set a full 4px
 * apart: a dark upper lid over a dim sclera sliver, the pupil and the iris - no sparkle catchlight,
 * no glossy lower gleam and no cheek blush, so every player reads as a grown man - framed by a
 * real brow on every mood. `narrow` stays open as a dark squint.
 */
export const SD_EYE_BITMAPS: Readonly<Record<PlayerEyeStyleId, EyeBitmap>> = {
  normal: {
    top: 11,
    rows: ['LLL', 'wPI'],
    rowsRight: ['LLL', 'IPw'],
    brow: [[-2, 'BBBB']],
    joy: ['.L.', 'L.L'],
  },
  wide: {
    top: 10,
    rows: ['LLL', 'wPI', '.II'],
    rowsRight: ['LLL', 'IPw', 'II.'],
    brow: [[-2, 'BBBB']],
    joy: ['LLL', 'L.L'],
  },
  gentle: {
    top: 11,
    rows: ['.LL', 'wPI'],
    rowsRight: ['LL.', 'IPw'],
    brow: [[-2, '.BBB'], [-1, 'B...']],
    joy: ['L.L', '.L.'],
  },
  sharp: {
    top: 11,
    rows: ['LLL', '.PI'],
    rowsRight: ['LLL', 'IP.'],
    brow: [[-2, 'BBB.'], [-1, '...B']],
    browAlways: true,
    joy: ['LLL', '...'],
  },
  narrow: {
    top: 11,
    rows: ['LLL', '.PP'],
    rowsRight: ['LLL', 'PP.'],
    brow: [[-2, 'BBBB']],
    joy: ['...', 'LLL'],
  },
};

/** One hair-map row: [skull row, first skull column, tone pattern]. */
type HairRow = readonly [number, number, string];

/**
 * v12.38 hand-drawn hair on the 20 x 19 skull. Pattern letters: h / b / s / d = hair highlight /
 * base / shade / deep gap, k / u / v = cropped stubble highlight / base / shade (fades, undercuts,
 * buzz), c = curl cluster, r = cornrow ridge, '.' = no hair. Clusters are 2-4px wide with 1px deep
 * strand gaps and a specular band across the upper-left of the cap.
 */
interface HairArtDef {
  readonly front: readonly HairRow[];
  readonly q: readonly HairRow[];
  /** Lowest skull row of the back hair and of the sideburn (side / back views). */
  readonly nape: number;
  readonly sb: number;
  /** From this skull row down the back and sides are cropped stubble (fade / undercut). */
  readonly fadeRow?: number;
  readonly coverEar?: boolean;
}

const HAIR_ART: Readonly<Record<PlayerHairStyleId, HairArtDef | null>> = {
  bald: null,
  buzz: {
    // clipper buzz: dark crop with grain, lit crown on the upper left, a soft hairline on row 6
    nape: 12, sb: 8,
    front: [
      [0, 6, 'kkkuuvvv'], [1, 4, 'ukkkuuvvvvvv'], [2, 2, 'uukkuvvuvvvvvvvv'], [3, 1, 'uuuvvvvvvuvvvvvvvv'],
      [4, 1, 'uvvvvvvuvvvvvvvvvv'], [5, 0, 'vvvvvvvvvvvvvvuvvvvv'], [6, 0, 'vvvv.v.v.vv.v.v.vvvv'],
      [7, 0, 'vv'], [7, 18, 'vv'], [8, 0, 'v'], [8, 19, 'v'], [9, 0, 'v'], [9, 19, 'v'],
    ],
    q: [
      [0, 6, 'kkkuuvvv'], [1, 4, 'ukkkuuvvvvvv'], [2, 2, 'uukkuvvuvvvvvvvv'], [3, 1, 'uuuvvvvvvuvvvvvvvv'],
      [4, 1, 'vvvvvvvuvvvvvvvvvv'], [5, 0, 'vvvvvvvvvvvvvvvuvvvv'], [6, 0, 'vvvvvvvvvv.v.v.vvv'],
      [7, 0, 'vvvvvvvv'], [8, 0, 'vvvvvvvv'], [9, 0, 'vvvv'], [9, 6, 'vv'], [10, 0, 'vvvu'], [11, 1, 'vvu'],
    ],
  },
  short_neat: {
    nape: 12, sb: 9, fadeRow: 6,
    front: [
      [-3, 6, 'b..b..b..b'], [-2, 4, 'bbbbbbbbbbbb'], [-1, 2, 'bbbbbbbbbbbbbbbb'], [0, 1, 'bbbbbbbbbbbbbbbbbb'],
      [1, 0, 'bbbbbbbbbbbbbbbbbbbb'], [2, -1, 'ubbbbbbbbbbbbbbbbbbbbv'], [3, -1, 'kbbbbbbbbbbbbbbbbbbbbv'],
      [4, -1, 'kbbbbbbbbbbbbbbbbbbbbv'], [5, -1, 'kubbbbbbbbbbbbbbbbbbuv'], [6, -1, 'ku.bbbb.bbbbbb.bbbb.uv'],
      [7, 0, 'ku'], [7, 18, 'uv'], [8, 0, 'ku'], [8, 18, 'uv'], [9, 0, 'u'], [9, 19, 'v'], [10, 0, 'v'],
      [10, 19, 'v'],
    ],
    q: [
      [-3, 7, 'b..b..b..b'], [-2, 5, 'bbbbbbbbbbbb'], [-1, 3, 'bbbbbbbbbbbbbbbb'], [0, 1, 'bbbbbbbbbbbbbbbbbbb'],
      [1, 0, 'bbbbbbbbbbbbbbbbbbbb'], [2, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [3, -1, 'bbbbbbbbbbbbbbbbbbbbbb'],
      [4, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [5, -1, 'vvvvvvbbbbbbbbbbbbbbbb'], [6, -1, 'vvvvvvv.bbbb.bbbb.bbb'],
      [7, 0, 'uuuuuuu'], [8, 0, 'uuuuuuu'], [9, 0, 'kkk'], [9, 6, 'k'], [10, 0, 'kk'], [11, 0, 'k'], [12, 0, 'k'],
    ],
  },
  two_block: {
    nape: 12, sb: 9, fadeRow: 6,
    front: [
      [-3, 5, 'bb.bbbb.bb'], [-2, 3, 'bbbbbbbbbbbbbb'], [-1, 1, 'bbbbbbbbbbbbbbbbbb'],
      [0, 0, 'bbbbbbbbbbbbbbbbbbbb'], [1, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [2, -1, 'bbbbbbbbbbbbbbbbbbbbbb'],
      [3, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [4, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [5, -1, 'kbbbbbbbbbbbbbbbbbbbbv'],
      [6, -1, 'ku.bbbbbbbbbbbbbbbb.uv'], [7, 0, 'ku.bb.bbbb.bbbb.bbuv'], [8, 0, 'ku'], [8, 18, 'uv'], [9, 0, 'u'],
      [9, 19, 'v'], [10, 0, 'v'], [10, 19, 'v'],
    ],
    q: [
      [-3, 6, 'bb.bbbb.bb'], [-2, 4, 'bbbbbbbbbbbbbb'], [-1, 2, 'bbbbbbbbbbbbbbbbb'],
      [0, 0, 'bbbbbbbbbbbbbbbbbbbb'], [1, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [2, -1, 'bbbbbbbbbbbbbbbbbbbbbb'],
      [3, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [4, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [5, -1, 'vvvbbbbbbbbbbbbbbbbbbb'],
      [6, -1, 'vvvvvvvbbbbbbbbbbbbbb'], [7, 0, 'uuuuuu.bb.bbbb.bbb'], [8, 0, 'uuuuuuu'], [9, 0, 'kkkk..k'],
      [10, 0, 'kkk'], [11, 0, 'kk'], [12, 0, 'k'],
    ],
  },
  parted: {
    nape: 12, sb: 9, fadeRow: 6,
    front: [
      [-4, 8, 'bbbb'], [-3, 5, 'bbbbbbbbbb'], [-2, 3, 'bbbbbbbbbbbbbb'], [-1, 1, 'bbbbbbbbbbbbbbbbbb'],
      [0, 0, 'bbbbbbbbbbbbbbbbbbbb'], [1, -1, 'ubbbbbbbbbbbbbbbbbbbbv'], [2, -1, 'kbbbbbbbbbbbbbbbbbbbbv'],
      [3, -1, 'kbbbbbbbbbbbbbbbbbbbbv'], [4, -1, 'kubbbbbbbbbbbbbbbbbbuv'], [5, -1, 'ku.bbbbbbbbbbbbbbbb.uv'],
      [6, -1, 'ku..bbb.bbbb.bbbbb..uv'], [7, 0, 'ku'], [7, 18, 'uv'], [8, 0, 'ku'], [8, 18, 'uv'], [9, 0, 'u'],
      [9, 19, 'v'], [10, 0, 'v'], [10, 19, 'v'],
    ],
    q: [
      [-4, 9, 'bbbb'], [-3, 6, 'bbbbbbbbbb'], [-2, 4, 'bbbbbbbbbbbbbb'], [-1, 2, 'bbbbbbbbbbbbbbbbb'],
      [0, 0, 'bbbbbbbbbbbbbbbbbbbb'], [1, -1, 'bbbbbbbbbbbbbbbbbbbbb'], [2, -1, 'bbbbbbbbbbbbbbbbbbbbbb'],
      [3, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [4, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [5, -1, 'vvvvvvvbbbbbbbbbbbbbb'],
      [6, -1, 'vvvvvvv..bbb.bbbb.bb'], [7, 0, 'uuuuuuu'], [8, 0, 'uuuuuuu'], [9, 0, 'kkkk..k'], [10, 0, 'kkk'],
      [11, 0, 'kk'], [12, 0, 'k'],
    ],
  },
  spiky: {
    nape: 12, sb: 9, fadeRow: 6,
    front: [
      [-5, 4, 'b'], [-5, 8, 'b..b'], [-5, 15, 'b'], [-4, 3, 'bb..bbb.bbb..bb'], [-3, 2, 'bbbb.bbbbbbbb.bbb'],
      [-2, 2, 'bbbbbbbbbbbbbbbbbb'], [-1, 1, 'bbbbbbbbbbbbbbbbbbb'], [0, 0, 'bbbbbbbbbbbbbbbbbbbbb'],
      [1, 0, 'bbbbbbbbbbbbbbbbbbbbb'], [2, -1, 'ubbbbbbbbbbbbbbbbbbbbbv'], [3, -1, 'kbbbbbbbbbbbbbbbbbbbbbv'],
      [4, -1, 'kbbbbbbbbbbbbbbbbbbbbv'], [5, -1, 'kubbbbbbbbbbbbbbbbbbuv'], [6, -1, 'ku.bb.bbbb.bbbb.bbb.uv'],
      [7, 0, 'ku'], [7, 18, 'uv'], [8, 0, 'ku'], [8, 18, 'uv'], [9, 0, 'u'], [9, 19, 'v'], [10, 0, 'v'],
      [10, 19, 'v'],
    ],
    q: [
      [-5, 5, 'b'], [-5, 9, 'b..b'], [-5, 16, 'b'], [-4, 4, 'bb..bbb.bbb..bb'], [-3, 3, 'bbbb.bbbbbbbb.bbb'],
      [-2, 3, 'bbbbbbbbbbbbbbbbbb'], [-1, 2, 'bbbbbbbbbbbbbbbbbbb'], [0, 1, 'bbbbbbbbbbbbbbbbbbbb'],
      [1, 0, 'bbbbbbbbbbbbbbbbbbbbb'], [2, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [3, -1, 'bbbbbbbbbbbbbbbbbbbbbb'],
      [4, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [5, -1, 'vvvvvvbbbbbbbbbbbbbbbb'], [6, -1, 'vvvvvvv.bb.bbbb.bbb'],
      [7, 0, 'uuuuuuu'], [8, 0, 'uuuuuuu'], [9, 0, 'kkkk..k'], [10, 0, 'kkk'], [11, 0, 'kk'], [12, 0, 'k'],
    ],
  },
  curly: {
    nape: 13, sb: 10,
    front: [
      [-3, 5, 'cc.cccc.cc'], [-2, 2, 'cccccccccccccccc'], [-1, 0, 'cccccccccccccccccccc'],
      [0, -1, 'cccccccccccccccccccccc'], [1, -2, 'cccccccccccccccccccccccc'], [2, -2, 'cccccccccccccccccccccccc'],
      [3, -2, 'cccccccccccccccccccccccc'], [4, -2, 'cccccccccccccccccccccccc'], [5, -2, 'ccccccc.cccc..cccc.ccccc'],
      [6, -2, 'cccc'], [6, 6, 'c'], [6, 11, 'cc'], [6, 17, 'c'], [6, 18, 'cccc'], [7, -2, 'ccc'], [7, 19, 'ccc'],
      [8, -1, 'cc'], [8, 19, 'cc'], [9, -1, 'c'], [9, 20, 'c'],
    ],
    q: [
      [-3, 5, 'cc.cccc.ccc'], [-2, 2, 'ccccccccccccccccc'], [-1, 0, 'cccccccccccccccccccc'],
      [0, -1, 'cccccccccccccccccccccc'], [1, -2, 'ccccccccccccccccccccccc'], [2, -2, 'cccccccccccccccccccccccc'],
      [3, -3, 'ccccccccccccccccccccccccc'], [4, -3, 'ccccccccccccccccccccccccc'], [5, -3, 'ccccccccccccc.cccc..cccc'],
      [6, -3, 'cccccccccccc'], [6, 12, 'cc'], [6, 17, 'cc'], [7, -3, 'ccccccccc'], [8, -2, 'cccccc'],
      [9, -2, 'cccccc'], [10, -2, 'ccccc'], [11, -1, 'cccc'], [12, 0, 'cc'],
    ],
  },
  afro: {
    nape: 14, sb: 12, coverEar: true,
    front: [
      [-5, 4, 'ccc.cccc.ccc'], [-4, 1, 'cccccccccccccccccc'], [-3, -1, 'cccccccccccccccccccccc'],
      [-2, -2, 'cccccccccccccccccccccccc'], [-1, -3, 'cccccccccccccccccccccccccc'],
      [0, -4, 'cccccccccccccccccccccccccccc'], [1, -4, 'cccccccccccccccccccccccccccc'],
      [2, -4, 'cccccccccccccccccccccccccccc'], [3, -4, 'cccccccccccccccccccccccccccc'],
      [4, -4, 'cccccccccccc....cccccccccccc'], [5, -4, 'cccccccc'], [5, 16, 'cccccccc'], [6, -4, 'cccccc'],
      [6, 18, 'cccccc'], [7, -4, 'ccccc'], [7, 19, 'ccccc'], [8, -4, 'cccc'], [8, 20, 'cccc'], [9, -3, 'ccc'],
      [9, 20, 'ccc'], [10, -3, 'cc'], [10, 21, 'cc'], [11, -2, 'c'], [11, 21, 'c'],
    ],
    q: [
      [-5, 3, 'ccc.cccc.ccc'], [-4, 0, 'cccccccccccccccccc'], [-3, -2, 'cccccccccccccccccccccc'],
      [-2, -3, 'cccccccccccccccccccccccc'], [-1, -4, 'cccccccccccccccccccccccccc'],
      [0, -5, 'cccccccccccccccccccccccccccc'], [1, -5, 'cccccccccccccccccccccccccccc'],
      [2, -5, 'cccccccccccccccccccccccccccc'], [3, -5, 'cccccccccccccccccccccccccccc'],
      [4, -5, 'cccccccccccccccc....cccccccc'], [5, -5, 'cccccccccccccc'], [5, 17, 'cccccc'], [6, -5, 'ccccccccccccc'],
      [6, 19, 'cccc'], [7, -5, 'ccccccccccc'], [8, -5, 'ccccccccc'], [9, -4, 'cccccccc'], [10, -4, 'ccccccc'],
      [11, -3, 'ccccc'], [12, -2, 'ccc'],
    ],
  },
  braids: {
    nape: 12, sb: 8,
    front: [
      [-1, 6, 'rrrrrrrr'], [0, 4, 'rrrrrrrrrrrr'], [1, 2, 'rrrrrrrrrrrrrrrr'], [2, 1, 'rrrrrrrrrrrrrrrrrr'],
      [3, 0, 'rrrrrrrrrrrrrrrrrrrr'], [4, 0, 'rrrrrrrrrrrrrrrrrrrr'], [5, 0, 'rr'], [5, 18, 'rr'], [6, 0, 'r'],
      [6, 19, 'r'],
    ],
    q: [
      [-1, 6, 'rrrrrrrr'], [0, 4, 'rrrrrrrrrrrr'], [1, 2, 'rrrrrrrrrrrrrrrr'], [2, 1, 'rrrrrrrrrrrrrrrrrr'],
      [3, 0, 'rrrrrrrrrrrrrrrrrrrr'], [4, 0, 'rrrrrrrrrrrrrrrrrrr'], [5, 0, 'rrrrrrrrrr'], [6, 0, 'rrrrrrrr'],
      [7, 0, 'rrrrrrr'], [8, 0, 'rrrrrr'], [9, 0, 'rrrrr'], [10, 0, 'rrrr'], [11, 1, 'rrr'],
    ],
  },
  dreads: {
    nape: 14, sb: 12, coverEar: true,
    front: [
      [-2, 5, 'bbhbbhbbhb'], [-1, 2, 'bbhbdbhbdbhbdbbs'], [0, 0, 'bhbdbhbdbhbdbhbdbbs'],
      [1, -1, 'bbdbbbdbbbdbbbdbbbdbs'], [2, -1, 'bbdbbbdbbbdbbbdbbbdbbs'], [3, -1, 'bbdbbbdbbbdbbbdbbbdbbs'],
      [4, -1, 'bbdbb.dbbd..bdb.dbbdbs'], [5, -1, 'bbdb'], [5, 7, 'b'], [5, 17, 'bdbs'], [6, -1, 'bbd'],
      [6, 18, 'dbs'],
    ],
    q: [
      [-2, 5, 'bbhbbhbbhbb'], [-1, 2, 'bbhbdbhbdbhbdbbs'], [0, 0, 'bbhbdbhbdbhbdbhbdbs'],
      [1, -1, 'bbdbbbdbbbdbbbdbbbdbs'], [2, -1, 'sbbdbbbdbbbdbbbdbbbdbs'], [3, -1, 'sbbdbbbdbbbdbbbdbbbdbs'],
      [4, -1, 'sbbdbbbdbbbdb.bd.bdbbs'], [5, -1, 'sbbdbbbdbbb'], [5, 14, 'b'], [6, -1, 'sbbdbbbdbb'],
      [7, -1, 'sbbdbbbdb'], [8, -1, 'sbbdbbbd'], [9, -1, 'sbbdbbb'], [10, -1, 'sbbdbb'], [11, 0, 'sbdbb'],
    ],
  },
  long_flow: {
    nape: 13, sb: 12, coverEar: true,
    front: [
      [-2, 5, 'bbhhbbbbbb'], [-1, 2, 'bbhhhbbdbbbbbbbs'], [0, 0, 'bbbhhbbbbdhbbbbbbss'],
      [1, -1, 'bbbbhbbbbbdhhbbbbbbss'], [2, -1, 'bbbbbbbbbd.bbbbbbbbbbs'], [3, -1, 'bbbbbbbbd...dbbbbbbbbs'],
      [4, -1, 'bbbbbbbd.....dbbbbbbbs'], [5, -1, 'bbbbbbd.......dbbbbbbs'], [6, -1, 'bbbbbd.........dbbbbbs'],
      [7, -1, 'bbbbs'], [7, 16, 'sbbbs'], [8, -1, 'bbbs'], [8, 17, 'bbbs'],
    ],
    q: [
      [-2, 5, 'bbhhbbbbbb'], [-1, 2, 'bbbhhhbbbbdbbs'], [0, 0, 'bbbbhhbbbbbbdbbbbs'], [1, -1, 'bbbbbbhbbbbbbbdbbbbs'],
      [2, -2, 'sbbbbbbbbdbbbbbbbdbbbs'], [3, -2, 'sbbbbbbbdbbbbbbbb.dbbbs'], [4, -2, 'sbbbbbbdbbbbbbbb....bbs'],
      [5, -2, 'sbbbbbdbbbbbbb'], [5, 19, 'bs'], [6, -2, 'sbbbbdbbbbbb'], [7, -2, 'sbbbbdbbbbb'], [8, -2, 'sbbbdbbbbb'],
      [9, -2, 'sbbbdbbbb'], [10, -1, 'sbbdbbb'],
    ],
  },
  ponytail: {
    nape: 11, sb: 8,
    front: [
      [-1, 5, 'bbhbbhbbhb'], [0, 3, 'bbbhbdhbbdhbbs'], [1, 1, 'bbbbdhbbdhbbdhbbbs'], [2, 0, 'bbbdbbbbdbbbbdbbbbss'],
      [3, 0, 'bbbdbbbbdbbbbdbbbbbs'], [4, 0, 'bbb'], [4, 7, 'bbbbbb'], [4, 17, 'bbs'], [5, 0, 'b'], [5, 19, 's'],
      [6, 0, 'b'], [6, 19, 's'],
    ],
    q: [
      [-1, 4, 'bbhhhbbhhbb'], [0, 2, 'bbbhhhbbbhhbbbbs'], [1, 0, 'bbbbbdddbbbdddbbbbs'], [2, -1, 'sbbbhhhbbbhhhbbbbbbs'],
      [3, -1, 'sbbbbdddbbbbdddbbbbs'], [4, -1, 'sbbbbbbbbb'], [4, 15, 'bbbs'], [5, -1, 'ssbbbbbbb'], [6, 0, 'sbbbbbb'],
      [7, 0, 'sbbbb'], [8, 0, 'ssbbb'], [9, 1, 'ssb'],
    ],
  },
  fade_top: {
    nape: 12, sb: 7, fadeRow: 1,
    front: [
      [-4, 7, 'bhhb.bb'], [-3, 5, 'bbhhhbbhbbbs'], [-2, 4, 'bbhhbbdbbhbbbs'], [-1, 4, 'bbhbbdbbbbdbbs'],
      [0, 4, 'bbbbbdbbbbdbbs'], [1, 3, 'kubbbbbbbbbbbbuv'], [2, 2, 'kuubbb.bb.bbb.uuv'], [3, 1, 'kuu'], [3, 16, 'uuv'],
      [4, 0, 'ku'], [4, 17, 'uv'], [5, 0, 'ku'], [5, 18, 'uv'], [6, 0, 'k'], [6, 19, 'v'], [7, 0, 'u'], [7, 19, 'v'],
    ],
    q: [
      [-4, 8, 'bhhb.bbb'], [-3, 5, 'bbhhhbbhbbbs'], [-2, 4, 'bbhhbbdbbhbbbs'], [-1, 4, 'bbhbbdbbbbdbbbs'],
      [0, 3, 'bbbbbbdbbbbdbbbs'], [1, 2, 'uubbbbbbbbbbbbbbb'], [2, 1, 'uuubbbbbbb.bb.bbs'], [3, 0, 'vuuuuuk'],
      [4, 0, 'vuuuuk'], [5, 0, 'vuuuk'], [6, 0, 'vvuuk'], [7, 0, 'vvuk'], [8, 0, 'vuk'], [9, 1, 'vk'],
    ],
  },
  swept_back: {
    nape: 12, sb: 9, fadeRow: 6,
    front: [
      [-3, 6, 'bbbbbbbb'], [-2, 3, 'bbbbbbbbbbbbbb'], [-1, 2, 'bbbbbbbbbbbbbbbb'], [0, 1, 'bbbbbbbbbbbbbbbbbb'],
      [1, 0, 'bbbbbbbbbbbbbbbbbbbb'], [2, -1, 'ubbbbbbbbbbbbbbbbbbbbv'], [3, -1, 'kbbbbbbbbbbbbbbbbbbbbv'],
      [4, -1, 'kubbbbbbbbbbbbbbbbbbuv'], [5, -1, 'ku.bbbbbbbbbbbbbbbb.uv'], [6, 0, 'ku'], [6, 18, 'uv'],
      [7, 0, 'ku'], [7, 18, 'uv'], [8, 0, 'u'], [8, 19, 'v'], [9, 0, 'v'], [9, 19, 'v'],
    ],
    q: [
      [-3, 7, 'bbbbbbbb'], [-2, 4, 'bbbbbbbbbbbbb'], [-1, 2, 'bbbbbbbbbbbbbbbbb'], [0, 1, 'bbbbbbbbbbbbbbbbbbb'],
      [1, 0, 'bbbbbbbbbbbbbbbbbbbb'], [2, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [3, -1, 'bbbbbbbbbbbbbbbbbbbbbb'],
      [4, -1, 'bbbbbbbbbbbbbbbbbbbbb'], [5, -1, 'vvvvvvv.bbbbbbbbbbbb'], [6, 0, 'vvvvvvv'], [7, 0, 'uuuuuuu'],
      [8, 0, 'uuuu..u'], [9, 0, 'kkk'], [10, 0, 'kk'], [11, 0, 'k'],
    ],
  },
  // v12.73 curly high-top on a skin fade: a flat-topped box of coils over sides cropped from the temple
  curly_top: {
    nape: 12, sb: 7, fadeRow: 1,
    front: [
      [-5, 4, 'cc.cccccc.cc'], [-4, 3, 'cccccccccccccc'], [-3, 3, 'cccccccccccccc'], [-2, 3, 'cccccccccccccc'],
      [-1, 3, 'cccccccccccccc'], [0, 3, 'cccccccccccccc'], [1, 3, 'cccccccccccccc'], [2, 2, 'kccccccccccccccv'],
      [3, 1, 'kuccccccccccccccuv'], [4, 1, 'ku'], [4, 17, 'uv'], [5, 0, 'ku'], [5, 18, 'uv'], [6, 0, 'k'],
      [6, 19, 'v'], [7, 0, 'u'], [7, 19, 'v'],
    ],
    q: [
      [-5, 5, 'cc.cccccc.cc'], [-4, 4, 'cccccccccccccc'], [-3, 4, 'cccccccccccccc'], [-2, 4, 'cccccccccccccc'],
      [-1, 4, 'cccccccccccccc'], [0, 4, 'cccccccccccccc'], [1, 3, 'ucccccccccccccc'], [2, 2, 'uuccccccccccccccc'],
      [3, 1, 'uuuccccccccccccs'], [4, 0, 'vuuuuuk'], [5, 0, 'vuuuuk'], [6, 0, 'vuuuk'], [7, 0, 'vvuuk'],
      [8, 0, 'vvuk'], [9, 0, 'vuk'], [10, 1, 'vk'],
    ],
  },
  // v12.73 man bun: the top slicked back into a knot on the crown (painted as a drape) over an undercut
  man_bun: {
    nape: 12, sb: 7, fadeRow: 3,
    front: [
      [-2, 5, 'bbhbbbbhbb'], [-1, 3, 'bbbhbbbbbhbbbs'], [0, 2, 'bbbbhbbbbbhbbbbs'], [1, 1, 'bbbbbhbbbbbbhbbbbs'],
      [2, 0, 'kbbbbbhbbbbbbhbbbbsv'], [3, 0, 'kubbbbbbbbbbbbbbbbuv'], [4, 0, 'ku'], [4, 18, 'uv'], [5, 0, 'ku'],
      [5, 18, 'uv'], [6, 0, 'k'], [6, 19, 'v'], [7, 0, 'u'], [7, 19, 'v'],
    ],
    q: [
      [-2, 4, 'bbbhbbbbhbb'], [-1, 2, 'bbbbbhbbbbbhbbs'], [0, 1, 'bbbbbbhbbbbbbhbbbs'], [1, 0, 'bbbbbbbhbbbbbbhbbbbs'],
      [2, 0, 'vbbbbbbbhbbbbbbbbbs'], [3, 0, 'vuuuubbbbbbbbbbbs'], [4, 0, 'vuuuuuk'], [5, 0, 'vuuuuk'], [6, 0, 'vuuuk'],
      [7, 0, 'vvuuk'], [8, 0, 'vvuk'], [9, 0, 'vuk'], [10, 1, 'vk'],
    ],
  },
  // v12.73 mid-length hair held back by a sports headband (rows 4-5), side locks over the ears
  headband: {
    nape: 13, sb: 11, coverEar: true,
    front: [
      [-3, 5, 'bbhhbbbbbb'], [-2, 3, 'bbhhhbbdbbbbbs'], [-1, 1, 'bbbhhbbbdbbbbbbbbs'], [0, 0, 'bbbbhbbbbdbbbbbbbbbs'],
      [1, -1, 'bbbbbbbbbbdbbbbbbbbbbs'], [2, -1, 'bbbbbbbbbbbdbbbbbbbbbs'], [3, -1, 'bbbbbbbbbbbbbbbbbbbbbs'],
      [4, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [5, -1, 'bbbbbbbbbbbbbbbbbbbbbb'], [6, -1, 'bbbs'], [6, 17, 'sbbb'],
      [7, -1, 'bbbs'], [7, 17, 'sbbb'], [8, -1, 'bbs'], [8, 18, 'sbb'], [9, -1, 'bbs'], [9, 18, 'sbb'],
      [10, -1, 'bs'], [10, 19, 'sb'], [11, -1, 'b'], [11, 20, 'b'],
    ],
    q: [
      [-3, 6, 'bbhhbbbbbb'], [-2, 4, 'bbhhhbbbdbbbs'], [-1, 2, 'bbbhhbbbbdbbbbbs'], [0, 0, 'bbbbbhbbbbbdbbbbbbs'],
      [1, -1, 'bbbbbbbbbbbbdbbbbbbbs'], [2, -2, 'sbbbbbbbbbbbbdbbbbbbbs'], [3, -2, 'sbbbbbbbbbbbbbbbbbbbbs'],
      [4, -2, 'sbbbbbbbbbbbbbbbbbbbbb'], [5, -2, 'sbbbbbbbbbbbbbbbbbbbbb'], [6, -2, 'sbbbbbbbs'], [6, 18, 'bs'],
      [7, -2, 'sbbbbbbs'], [7, 18, 'bs'], [8, -2, 'sbbbbbs'], [8, 19, 's'], [9, -2, 'sbbbbb'], [10, -1, 'sbbbb'],
      [11, -1, 'sbbb'], [12, 0, 'sb'],
    ],
  },
};

/** One baked head view: skull-local cells (skin, hair, beard, details) plus loose hair parts. */
class SdHeadArt {
  readonly ramp: (SdRamp | null)[] = createNullCells<SdRamp>(HG_W * HG_H);
  readonly raw: (string | null)[] = createNullCells<string>(HG_W * HG_H);
  readonly tone = new Int8Array(HG_W * HG_H);
  readonly kind = new Uint8Array(HG_W * HG_H);
  readonly loose = new Uint8Array(HG_W * HG_H);

  idx(x: number, y: number): number {
    const gx = x + HG_OX;
    const gy = y + HG_OY;
    if (gx < 0 || gx >= HG_W || gy < 0 || gy >= HG_H) return -1;
    return gy * HG_W + gx;
  }

  kindAt(x: number, y: number): number {
    const i = this.idx(x, y);
    return i < 0 ? 0 : this.kind[i];
  }

  put(x: number, y: number, ramp: SdRamp, tone: number, kind: number, loose = 0): void {
    const i = this.idx(x, y);
    if (i < 0) return;
    this.ramp[i] = ramp;
    this.raw[i] = null;
    this.tone[i] = tone;
    this.kind[i] = kind;
    this.loose[i] = loose;
  }

  detail(x: number, y: number, color: string): void {
    const i = this.idx(x, y);
    if (i < 0) return;
    this.ramp[i] = null;
    this.raw[i] = color;
    this.kind[i] = K_DETAIL;
    this.loose[i] = 0;
  }

  setTone(x: number, y: number, tone: number): void {
    const i = this.idx(x, y);
    if (i >= 0 && this.ramp[i]) this.tone[i] = tone;
  }

  span(y: number, x0: number, x1: number, ramp: SdRamp, tone: number, kind: number, loose = 0): void {
    for (let x = x0; x <= x1; x += 1) this.put(x, y, ramp, tone, kind, loose);
  }
}

function skullSpans(view: HeadBaseView, shape: SdFaceShape): RowSpan[] {
  const jawView: JawView = view === 'side' ? 'side' : view === 'front' ? 'front' : view === 'back' ? 'back' : 'q';
  const cranium = CRANIUM_ROWS[view === 'side' ? 'side' : 'wide'];
  return [...cranium, ...JAW_ROWS[shape][jawView]].map((r) => [r[0], r[1]] as [number, number]);
}

/** Hair cells of one view: the pattern letter per head-grid cell (0 = no hair). */
type HairCells = Uint8Array;

const CH = (c: string): number => c.charCodeAt(0);
const C_H = CH('h');
const C_B = CH('b');
const C_S = CH('s');
const C_D = CH('d');
const C_K = CH('k');
const C_U = CH('u');
const C_V = CH('v');
const C_C = CH('c');
const C_R = CH('r');

function hgIndex(x: number, y: number): number {
  const gx = x + HG_OX;
  const gy = y + HG_OY;
  if (gx < 0 || gx >= HG_W || gy < 0 || gy >= HG_H) return -1;
  return gy * HG_W + gx;
}

function hairCellsFromRows(rows: readonly HairRow[]): HairCells {
  const cells = new Uint8Array(HG_W * HG_H);
  for (const [y, x0, pattern] of rows) {
    for (let k = 0; k < pattern.length; k += 1) {
      const c = pattern.charCodeAt(k);
      if (c === 46) continue;
      const i = hgIndex(x0 + k, y);
      if (i >= 0) cells[i] = c;
    }
  }
  return cells;
}

/** Family of a pattern letter, used when a derived view fills the back of the head. */
function hairFillLetter(c: number): number {
  if (c === C_C || c === C_R) return c;
  if (c === C_K || c === C_U || c === C_V) return C_U;
  return C_B;
}

/** Side-view columns: back of the head (filled to the nape), sideburn band, then the drawn fringe. */
const SIDE_BACK_MAX_X = 9;
const SIDE_SIDEBURN_MAX_X = 11;
const SIDE_FRINGE_SHIFT = 2;
const BQ_FACE_SIDE_MIN_X = 15;

/**
 * Side / back three-quarter / back views are derived from the two drawn maps: the outer silhouette
 * is kept, the skull is filled down to the nape and strand gaps are cut into the lower edge.
 */
function deriveHairCells(
  def: HairArtDef,
  view: HeadBaseView,
  skull: readonly RowSpan[],
): HairCells {
  return tuckHairToSkull(deriveHairCellsRaw(def, view, skull), skull, def);
}

/**
 * v12.73 the skull is 2px narrower than the v12.38 maps were drawn on: sideburns, fades and the short
 * side hair that sat on the old 20px cheek line are pulled one pixel in so they hug the new face
 * instead of hanging beside it (curls, afros and long hair keep their volume).
 */
function tuckHairToSkull(cells: HairCells, skull: readonly RowSpan[], def: HairArtDef): HairCells {
  const shortStyle = def.nape <= 12 && def.coverEar !== true;
  for (let y = 5; y < HEAD_H; y += 1) {
    const [x0, x1] = skull[y];
    for (const [from, to] of [
      [x0 - 1, x0],
      [x1 + 1, x1],
    ] as const) {
      const i = hgIndex(from, y);
      if (i < 0) continue;
      const c = cells[i];
      if (c === 0) continue;
      const stubble = c === C_K || c === C_U || c === C_V;
      if (!stubble && !(shortStyle && y >= 7 && isFlowHairLetter(c))) continue;
      const j = hgIndex(to, y);
      if (j >= 0 && cells[j] === 0) cells[j] = c;
      cells[i] = 0;
    }
  }
  return cells;
}

function deriveHairCellsRaw(
  def: HairArtDef,
  view: HeadBaseView,
  skull: readonly RowSpan[],
): HairCells {
  if (view === 'front') return hairCellsFromRows(def.front);
  if (view === 'q') return hairCellsFromRows(def.q);
  const src = hairCellsFromRows(view === 'back' ? def.front : def.q);
  const out = new Uint8Array(HG_W * HG_H);
  const inSkull = (x: number, y: number) => y >= 0 && y < HEAD_H && x >= skull[y][0] && x <= skull[y][1];
  // the fill family is the dominant texture of the authored view (a fade's cropped sides never
  // decide it: the back of a sports crop is hair, cropped below `fadeRow`)
  const familyCount = new Map<number, number>();
  for (let i = 0; i < src.length; i += 1) {
    if (src[i] !== 0) {
      // clipper letters keep their own tone so a dark buzz cut stays dark from behind
      const f = src[i] === C_K || src[i] === C_U || src[i] === C_V ? src[i] : hairFillLetter(src[i]);
      familyCount.set(f, (familyCount.get(f) ?? 0) + 1);
    }
  }
  let family = C_B;
  let best = -1;
  for (const [f, n] of familyCount) {
    if (n > best) {
      best = n;
      family = f;
    }
  }
  const at = (x: number, y: number): number => {
    const i = hgIndex(x, y);
    return i < 0 ? 0 : src[i];
  };
  for (let y = -HG_OY; y < HEAD_H; y += 1) {
    for (let x = -HG_OX; x < HG_W - HG_OX; x += 1) {
      const i = hgIndex(x, y);
      if (i < 0) continue;
      const inside = inSkull(x, y);
      let c = 0;
      if (view === 'side') {
        if (y <= 3 || x <= SIDE_SIDEBURN_MAX_X) {
          const s = at(x, y);
          if (!inside) {
            if (s !== 0 && (y < 0 || x <= skull[Math.min(HEAD_H - 1, Math.max(0, y))][1] + 1)) c = s;
          } else if (x <= SIDE_BACK_MAX_X) {
            c = y <= def.nape ? (s !== 0 ? s : family) : 0;
          } else {
            c = y <= def.sb ? (s !== 0 ? s : family) : 0;
          }
        } else {
          c = inside ? at(x - SIDE_FRINGE_SHIFT, y) : 0;
        }
      } else if (!inside) {
        const s = at(x, y);
        if (s !== 0 && (y <= 8 || def.coverEar === true)) c = s;
      } else {
        const limit = view === 'bq' && x >= BQ_FACE_SIDE_MIN_X ? def.sb : def.nape;
        const rounded = y === limit && (x <= skull[y][0] || x >= skull[y][1]);
        if (y <= limit && !rounded) {
          const s = at(x, y);
          c = y <= 1 && s !== 0 ? s : family;
        }
      }
      if (c === 0) continue;
      // cropped back and sides under a fade / undercut
      // v12.73 the weight line follows the round skull: seen from behind (and from above) it dips at the
      // centre of the back of the head, so the fade reads as a curved taper instead of flat stripes
      const fadeCx = view === 'back' ? 9.5 : view === 'bq' ? 7 : 3;
      const fadeT = (x - fadeCx) / 9.5;
      const dip = view === 'side' ? 0 : Math.round(1.8 * Math.max(0, 1 - fadeT * fadeT));
      const fy = y - dip;
      // behind the head the hair covers the occiput: the taper starts two rows lower than on the sides
      const fadeRow = def.fadeRow === undefined ? undefined : view === 'back' ? def.fadeRow + 2 : def.fadeRow;
      if (fadeRow !== undefined && inside && fy >= fadeRow + 1 && (c === C_B || c === C_H || c === C_S || c === C_D)) {
        // dark crop under the hair, a dithered step, the skin-tinted crop only speckled on the nape row
        const checker = (x + y) % 2 === 0;
        if (fy <= fadeRow + 1 || (fy === fadeRow + 2 && checker)) c = C_V;
        else if (y >= def.nape && checker) c = C_K;
        else c = C_U;
      }
      out[i] = c;
    }
  }
  // lighting for the filled part: shaded right edge and nape, deep strand gaps on the lower rows
  for (let y = 2; y < HEAD_H; y += 1) {
    for (let x = skull[y][0]; x <= skull[y][1]; x += 1) {
      const i = hgIndex(x, y);
      if (i < 0 || (out[i] !== C_B && out[i] !== C_U)) continue;
      const stubble = out[i] === C_U;
      const below = hgIndex(x, y + 1);
      const right = hgIndex(x + 1, y);
      const right2 = hgIndex(x + 2, y);
      const edgeRight = right < 0 || out[right] === 0 || right2 < 0 || out[right2] === 0;
      const edgeBelow = below < 0 || out[below] === 0;
      if (edgeRight || edgeBelow) {
        out[i] = stubble ? C_V : C_S;
      } else if (!stubble && y >= 4 && ((x % 4) + 4) % 4 === 1 && y >= 5 + (Math.floor(x / 4) % 2)) {
        out[i] = C_D;
      } else if (!stubble && y >= 2 && y <= 3 && x >= skull[y][0] + 2 && x <= skull[y][0] + 6 && x % 4 !== 1) {
        // specular band across the upper-left of the back of the head
        out[i] = C_H;
      }
    }
  }
  return out;
}

/** 4x2 curl lump: lit top-left, deep notch bottom-right, brick-offset every second row pair. */
function curlTone(x: number, y: number): number {
  const ry = (((y + 40) % 2) + 2) % 2;
  const band = Math.floor((y + 40) / 2);
  const rx = (((x + 40 + (band % 2) * 2) % 4) + 4) % 4;
  if (ry === 0) return rx <= 1 ? TONE_HI : TONE_BASE;
  return rx === 2 ? TONE_DEEP : rx === 3 ? TONE_SH : TONE_BASE;
}

/**
 * v12.38 hair flow: locks radiate from a crown point (or rise from the hairline for spiky / combed-back
 * styles). Lock seams, the broken "angel ring" sheen and the pointed fringe tips all follow it, so
 * every style reads as big glossy clumps instead of a striped helmet.
 */
interface HairFlowSpec {
  readonly cx: number;
  readonly cy: number;
  /** Angular lock width in radians (~3-4px per lock at the hairline). */
  readonly lock: number;
  /** Distance from the crown point where the sheen band runs. */
  readonly ring: number;
  readonly phase: number;
}

function resolveHairFlow(style: PlayerHairStyleId, view: HeadBaseView): HairFlowSpec {
  const front = view === 'front';
  const q = view === 'q';
  if (view === 'back') {
    // a whorl on the crown with locks fanning down the back of the head
    return { cx: 9.5, cy: 1, lock: 0.55, ring: 5.5, phase: 0.2 };
  }
  if (style === 'spiky') {
    return front
      ? { cx: 9.5, cy: 11, lock: 0.36, ring: 12.5, phase: 0.5 }
      : { cx: q ? 9 : 8, cy: 11, lock: 0.36, ring: 12.5, phase: 0.5 };
  }
  if (style === 'swept_back' || style === 'ponytail') {
    return front
      ? { cx: 9.5, cy: 14, lock: 0.3, ring: 14.5, phase: 0.5 }
      : { cx: q ? 17 : 18, cy: 9, lock: 0.34, ring: 12.5, phase: 0.3 };
  }
  if (style === 'parted') {
    return front
      ? { cx: 6, cy: -6, lock: 0.42, ring: 9.5, phase: 0 }
      : { cx: q ? 10 : 8, cy: -6, lock: 0.42, ring: 9.5, phase: 0 };
  }
  const lock = style === 'long_flow' ? 0.36 : 0.44;
  if (front) return { cx: 9.5, cy: -7, lock, ring: 10, phase: 0.5 };
  if (q) return { cx: 7, cy: -6, lock, ring: 9.5, phase: 0.35 };
  if (view === 'side') return { cx: 5, cy: -5, lock, ring: 9, phase: 0.2 };
  return { cx: 9, cy: -5, lock, ring: 9.5, phase: 0.35 };
}

function isFlowHairLetter(c: number): boolean {
  return c === C_H || c === C_B || c === C_S || c === C_D;
}

function flowCoord(f: HairFlowSpec, x: number, y: number): { r: number; u: number } {
  const dx = x - f.cx;
  const dy = y - f.cy;
  const r = Math.hypot(dx, dy);
  return { r, u: Math.atan2(dy, dx) / f.lock + f.phase };
}

/**
 * Pointed fringe: over the face the lowest hair pixel of each column is cut back at a lock seam and
 * pulled one pixel further down at a lock centre, so the fringe ends in sharp V-shaped clumps.
 */
function carveFringeTips(
  cells: HairCells,
  view: HeadBaseView,
  skull: readonly RowSpan[],
  flow: HairFlowSpec,
  def: HairArtDef,
): void {
  if (view === 'back' || view === 'bq') return;
  const inSkull = (x: number, y: number) => y >= 0 && y < HEAD_H && x >= skull[y][0] && x <= skull[y][1];
  const faceMin = view === 'front' ? 2 : view === 'q' ? 6 : 11;
  const faceMax = view === 'front' ? 17 : 19;
  // the deepest a tip may hang: one row above the lash line (row 7), lower on long fringes
  const tipLimit = def.nape >= 14 ? 8 : 7;
  for (let x = faceMin; x <= faceMax; x += 1) {
    let yb = -99;
    for (let y = -HG_OY; y < HEAD_H; y += 1) {
      const i = hgIndex(x, y);
      if (i >= 0 && isFlowHairLetter(cells[i])) yb = y;
      else if (yb > -99 && y > 0) break;
    }
    if (yb < 3 || !inSkull(x, yb + 1)) continue;
    const { r, u } = flowCoord(flow, x, yb);
    if (r < 4) continue;
    const fr = u - Math.floor(u);
    const center = Math.abs(fr - 0.5) * 2; // 0 = lock centre, 1 = seam
    if (center > 0.72) {
      cells[hgIndex(x, yb)] = 0;
    } else if (center < 0.34 && yb + 1 <= tipLimit) {
      const i = hgIndex(x, yb + 1);
      if (i >= 0) cells[i] = C_S;
    }
  }
}

function paintHairCap(
  art: SdHeadArt,
  view: HeadBaseView,
  def: HairArtDef,
  skull: readonly RowSpan[],
  pal: SdPaintPalette,
  style: PlayerHairStyleId,
): void {
  const cells = deriveHairCells(def, view, skull);
  const flow = resolveHairFlow(style, view);
  carveFringeTips(cells, view, skull, flow, def);
  const tip = pal.hairTip;
  const profile = view === 'front' || view === 'back';
  // extents of the hair mass (for the curl / cornrow light falloff)
  let minX = 99;
  let maxX = -99;
  let minY = 99;
  for (let y = -HG_OY; y < HG_H - HG_OY; y += 1) {
    for (let x = -HG_OX; x < HG_W - HG_OX; x += 1) {
      const i = hgIndex(x, y);
      if (i < 0 || cells[i] === 0) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
    }
  }
  const has = (x: number, y: number): boolean => {
    const i = hgIndex(x, y);
    return i >= 0 && cells[i] !== 0;
  };
  const hasFlow = (x: number, y: number): boolean => {
    const i = hgIndex(x, y);
    return i >= 0 && isFlowHairLetter(cells[i]);
  };
  // light from the top-left: the far side of the head turns into the form shadow
  const shadowX = view === 'front' || view === 'back' ? 15 : view === 'q' ? 17 : 99;
  const lightMaxX = view === 'front' || view === 'back' ? 12 : 13;
  for (let y = -HG_OY; y < HG_H - HG_OY; y += 1) {
    for (let x = -HG_OX; x < HG_W - HG_OX; x += 1) {
      const i = hgIndex(x, y);
      if (i < 0) continue;
      const c = cells[i];
      if (c === 0) continue;
      let ramp = pal.hair;
      let tone = TONE_BASE;
      if (isFlowHairLetter(c)) {
        const { r, u } = flowCoord(flow, x, y);
        const fr = u - Math.floor(u);
        const pxFrac = 1 / (Math.max(1, r) * flow.lock);
        const ringD = r - flow.ring;
        // clumps stay smooth over the crown and only split into locks around / below the sheen band
        const splits = r >= 4 && ringD > -1.6;
        const seam = splits && fr < pxFrac * 0.95;
        const nearSeam = splits && fr > 1 - pxFrac * 0.95;
        const edgeBottom = !hasFlow(x, y + 1);
        const edgeRight = !hasFlow(x + 1, y);
        const edgeTop = !hasFlow(x, y - 1);
        if (seam) {
          tone = y >= 0 ? TONE_DEEP : TONE_SH;
        } else if (Math.abs(ringD) <= 0.72 && x <= lightMaxX) {
          // glossy sheen band, broken at every seam
          tone = TONE_HI;
        } else if (edgeBottom || (edgeRight && y >= 1) || nearSeam) {
          tone = TONE_SH;
        } else if (x >= shadowX && y >= 2) {
          tone = TONE_SH;
        } else if (y >= 9) {
          tone = TONE_SH;
        } else if (edgeTop && x <= lightMaxX - 3 && y <= 2) {
          tone = TONE_HI;
        }
        // the tip of every fringe clump sinks into the deepest shade on the shaded side
        if (edgeBottom && y >= 5 && x >= shadowX - 1) tone = TONE_DEEP;
      } else if (c === C_K || c === C_U || c === C_V) {
        ramp = pal.stubble;
        tone = c === C_K ? TONE_HI : c === C_V ? TONE_SH : TONE_BASE;
      } else if (c === C_C) {
        tone = curlTone(x, y);
        // light falls off toward the right and the lower rows of the cloud
        const farRight = x >= maxX - 2 || !has(x + 1, y) || !has(x + 2, y);
        const low = y >= 5;
        if (!has(x, y - 1) && tone > TONE_HI) tone = x <= (minX + maxX) / 2 ? TONE_HI : TONE_BASE;
        if ((farRight || low) && tone === TONE_HI) tone = TONE_BASE;
        if (farRight && tone === TONE_BASE) tone = TONE_SH;
        if (!has(x, y + 1) && tone < TONE_SH) tone = TONE_SH;
      } else if (c === C_R) {
        const ridge = profile ? (((x % 3) + 3) % 3) === 1 : (((y % 2) + 2) % 2) === 1;
        tone = ridge ? TONE_DEEP : TONE_BASE;
        if (!ridge && y <= minY + 1 && x <= (minX + maxX) / 2) tone = TONE_HI;
        if (!ridge && (x >= maxX - 1 || !has(x + 1, y))) tone = TONE_SH;
      }
      if (tip && ramp === pal.hair) {
        const topEdge = !has(x, y - 1) || !has(x, y - 2);
        if (y <= 1 && (tone === TONE_HI || topEdge)) {
          ramp = tip;
          tone = tone === TONE_DEEP ? TONE_SH : tone === TONE_SH ? TONE_BASE : tone;
        }
      }
      art.put(x, y, ramp, tone, K_HAIR);
    }
  }
}

/** Loose hair that hangs off the cap (lags one pixel behind the body in motion). */
function paintHairDrapes(art: SdHeadArt, view: HeadBaseView, style: PlayerHairStyleId, pal: SdPaintPalette): void {
  const H = pal.hair;
  const block = (x0: number, x1: number, y0: number, y1: number, tone = TONE_BASE) => {
    for (let y = y0; y <= y1; y += 1) art.span(y, x0, x1, H, tone, K_HAIR, 1);
  };
  if (style === 'long_flow') {
    if (view === 'front') {
      // v12.38 jaw-length flow: the locks stop at the jaw corners (a footballer's flow, not a bob)
      block(-2, 0, 7, 12);
      block(19, 21, 7, 12, TONE_SH);
      art.span(13, -1, 0, H, TONE_SH, K_HAIR, 1);
      art.span(13, 19, 20, H, TONE_DEEP, K_HAIR, 1);
      for (let y = 8; y <= 12; y += 1) {
        art.setTone(-1, y, TONE_HI);
        art.setTone(0, y, y % 3 === 0 ? TONE_DEEP : TONE_BASE);
        art.setTone(-2, y, TONE_SH);
        art.setTone(20, y, y % 3 === 1 ? TONE_DEEP : TONE_SH);
        art.setTone(21, y, TONE_DEEP);
      }
    } else if (view === 'back') {
      // v12.73 the flow seen from behind: 2~3px locks with staggered tips over the nape, a broken sheen
      // band on the lit side and deep seams (the v12.38 back view was one solid 26px block)
      const tips = [11, 13, 14, 13, 15, 16, 15, 16, 15, 14, 16, 15, 16, 15, 14, 16, 15, 16, 15, 14, 15, 13, 14, 11];
      for (let x = -2; x <= 21; x += 1) {
        const k = x + 2;
        const tip = tips[k];
        const seam = k % 3 === 2;
        const edge = x === -2 || x === 21;
        for (let y = edge ? 7 : 4; y <= tip; y += 1) {
          let tone = TONE_BASE;
          if (seam) tone = y >= 8 ? TONE_DEEP : TONE_SH;
          else if (edge || x >= 16) tone = TONE_SH;
          else if (y >= 7 && y <= 8 && x <= 10) tone = TONE_HI;
          if (y === tip) tone = seam ? TONE_DEEP : TONE_SH;
          art.put(x, y, H, tone, K_HAIR, 1);
        }
      }
    } else {
      // a tapered curtain falling behind the ear: strands end at staggered tips, a lit sheen band
      // runs down the outer strands and 1px deep gaps split it into 2~3px locks
      const x1 = view === 'bq' ? 14 : view === 'q' ? 4 : 6;
      const tips = [12, 14, 15, 13, 15, 14, 12, 14, 15, 13, 14, 12, 13, 15, 14, 13, 12, 11, 13];
      for (let x = -3; x <= x1; x += 1) {
        const k = x + 4;
        const tip = Math.min(tips[k % tips.length], x === -3 ? 12 : 15);
        const y0 = x <= -2 ? 8 : 6;
        for (let y = y0; y <= tip; y += 1) {
          let tone = TONE_BASE;
          if (k % 3 === 2) tone = y >= 9 ? TONE_DEEP : TONE_SH;
          else if (x === -3 || x === x1) tone = TONE_SH;
          else if ((y >= 7 && y <= 9 && k % 3 === 0) || (y === 10 && k % 3 === 1 && x < 0)) tone = TONE_HI;
          if (y === tip) tone = TONE_SH;
          art.put(x, y, H, tone, K_HAIR, 1);
        }
      }
    }
  } else if (style === 'dreads') {
    const bundle = (x0: number, x1: number, y0: number, y1: number) => {
      for (let x = x0; x <= x1; x += 1) {
        const k = (((x - x0) % 3) + 3) % 3;
        const startY = x === x0 || x === x1 ? y0 + 2 : y0;
        const endY = y1 - (k === 0 ? 0 : k === 1 ? 2 : 1);
        for (let y = startY; y <= endY; y += 1) art.put(x, y, H, k === 2 ? TONE_DEEP : TONE_BASE, K_HAIR, 1);
        if (k !== 2) art.setTone(x, endY, TONE_SH);
        if (k === 0) art.setTone(x, startY + 1, TONE_HI);
      }
    };
    if (view === 'front') {
      bundle(-4, 0, 4, 20);
      bundle(19, 23, 4, 20);
    } else if (view === 'back') {
      bundle(-4, 23, 4, 20);
    } else {
      bundle(-5, view === 'bq' ? 14 : view === 'q' ? 4 : 6, 5, 20);
    }
  } else if (style === 'braids') {
    const braid = (x: number, y0: number, y1: number) => {
      for (let y = y0; y <= y1; y += 1) {
        art.put(x, y, H, (y - y0) % 2 === 0 ? TONE_BASE : TONE_DEEP, K_HAIR, 1);
        art.put(x + 1, y, H, (y - y0) % 2 === 0 ? TONE_SH : TONE_BASE, K_HAIR, 1);
      }
      art.put(x, y1, H, TONE_HI, K_HAIR, 1);
      art.put(x + 1, y1, H, TONE_HI, K_HAIR, 1);
    };
    if (view === 'front') {
      braid(-3, 6, 18);
      braid(20, 6, 18);
    } else if (view === 'back') {
      braid(0, 8, 19);
      braid(5, 9, 20);
      braid(9, 9, 21);
      braid(13, 9, 20);
      braid(18, 8, 19);
    } else {
      const shift = view === 'bq' ? 7 : 0;
      braid(-2 + shift, 8, 19);
      braid(1 + shift, 9, 20);
      if (view === 'bq') braid(-2, 8, 19);
    }
  } else if (style === 'man_bun') {
    // v12.73 the knot sits on the crown: a rounded 4~6px bun lit from the top-left, a dark tie at its base
    const bun = (x0: number, x1: number, y0: number, y1: number) => {
      for (let y = y0; y <= y1; y += 1) {
        const inset = y === y0 ? 1 : 0;
        art.span(y, x0 + inset, x1 - inset, H, TONE_BASE, K_HAIR, 1);
        art.setTone(x1 - inset, y, TONE_SH);
      }
      art.setTone(x0 + 1, y0, TONE_HI);
      art.setTone(x0 + 2, y0, TONE_HI);
      art.setTone(x0, y0 + 1, TONE_HI);
      art.span(y1, x0 + 1, x1, H, TONE_SH, K_HAIR, 1);
    };
    const tie = (y: number, x0: number, x1: number) => {
      for (let x = x0; x <= x1; x += 1) art.detail(x, y, pal.hairTie);
    };
    if (view === 'front') {
      bun(7, 12, -5, -3);
      tie(-2, 8, 11);
    } else if (view === 'back') {
      bun(7, 12, -5, -2);
      tie(-1, 8, 11);
    } else if (view === 'bq') {
      bun(9, 14, -5, -2);
      tie(-1, 10, 13);
    } else if (view === 'q') {
      bun(3, 8, -4, -2);
      tie(-1, 4, 7);
    } else {
      bun(1, 5, -4, -2);
      tie(-1, 3, 5);
    }
  } else if (style === 'ponytail') {
    // v12.38 tied-back hair is a compact low bun at the nape (no hanging tail); hidden from the front
    if (view === 'front') return;
    if (view === 'back') {
      block(7, 12, 9, 12);
      art.span(13, 8, 11, H, TONE_SH, K_HAIR, 1);
      art.setTone(8, 9, TONE_HI);
      art.setTone(9, 9, TONE_HI);
      art.setTone(11, 11, TONE_DEEP);
      art.setTone(12, 10, TONE_SH);
      art.detail(9, 8, pal.hairTie);
      art.detail(10, 8, pal.hairTie);
    } else {
      // the bun sits behind the crown line, just above the nape
      block(-4, -1, 6, 9);
      art.span(10, -3, -1, H, TONE_SH, K_HAIR, 1);
      art.setTone(-3, 6, TONE_HI);
      art.setTone(-2, 6, TONE_HI);
      art.setTone(-4, 8, TONE_SH);
      art.detail(0, 7, pal.hairTie);
      art.detail(0, 8, pal.hairTie);
    }
  }
}

/** v12.73 the sports headband: a light 2-row band wrapped over the hair (lit top row, shaded edge) that reads on any hair colour. */
const SD_HEADBAND_LIT = '#e9e7ee';
const SD_HEADBAND_SHADE = '#bab6c7';

function paintHeadband(art: SdHeadArt): void {
  for (const y of [4, 5]) {
    let minX = 99;
    let maxX = -99;
    for (let x = -HG_OX; x < HG_W - HG_OX; x += 1) {
      if (art.kindAt(x, y) !== K_HAIR) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    for (let x = minX; x <= maxX; x += 1) {
      if (art.kindAt(x, y) !== K_HAIR) continue;
      art.detail(x, y, y === 4 && x < maxX - 1 ? SD_HEADBAND_LIT : SD_HEADBAND_SHADE);
    }
  }
}

function paintEye(
  art: SdHeadArt,
  bitmap: EyeBitmap,
  x0: number,
  mirror: boolean,
  cols: number,
  mood: SdEyeMood,
  nod: number,
  pal: SdPaintPalette,
  browExt = true,
): void {
  const top = bitmap.top + nod;
  const w = bitmap.rows[0].length;
  const gleam = pal.eyeGleam ?? pal.iris ?? pal.pupil;
  const lash = pal.lash ?? pal.pupil;
  const colorOf = (ch: string): string | null => {
    switch (ch) {
      case 'W':
        return SD_EYE_COLORS.white;
      case 'w':
        return SD_EYE_COLORS.softWhite;
      case 'P':
        return pal.pupil;
      case 'C':
        return pal.catchlight;
      case 'I':
        return pal.iris ?? pal.pupil;
      case 'G':
        return gleam;
      case 'L':
        return lash;
      default:
        return null;
    }
  };
  // column mapping: bitmaps are authored outer side first; `cols` < `w` drops the outer white
  const dropOuter = w - cols;
  const place = (k: number): number => {
    const kk = k - dropOuter;
    return mirror ? x0 + (cols - 1 - kk) : x0 + kk;
  };
  if (mood === 'joy') {
    // closed happy eye on the two lowest eye rows, each style with its own curve
    const baseRow = bitmap.top + bitmap.rows.length - 2 + nod;
    for (let r = 0; r < 2; r += 1) {
      for (let k = dropOuter; k < w; k += 1) {
        if (bitmap.joy[r][k] === 'L') art.detail(place(k), baseRow + r, lash);
      }
    }
  } else if (mood === 'squint') {
    // v12.85 screwed shut: one hard lash line across the middle of the eye, a crease under its outer end
    const midRow = top + (bitmap.rows.length >> 1);
    for (let k = dropOuter; k < w; k += 1) art.detail(place(k), midRow, lash);
    const cx = place(dropOuter);
    if (art.kindAt(cx, midRow + 1) === K_SKIN) art.setTone(cx, midRow + 1, TONE_SH);
  } else {
    // the right eye uses its own authored rows so the white sits on its outer side while the
    // catchlight stays top-left on both eyes (one light source)
    const eyeRows = mirror ? bitmap.rowsRight ?? bitmap.rows : bitmap.rows;
    for (let r = 0; r < eyeRows.length; r += 1) {
      const row = eyeRows[r];
      for (let k = dropOuter; k < w; k += 1) {
        // v12.85 heavy lids: the top row is the lid line and the eye has lost its catchlight
        const ch = mood === 'low' ? (r === 0 ? (row[k] === '.' ? '.' : 'L') : row[k] === 'C' ? 'P' : row[k]) : row[k];
        const c = colorOf(ch);
        if (c) art.detail(x0 + (k - dropOuter), top + r, c);
      }
    }
  }
  // a real brow on every mood frames the compact eye (grown-up footballer face); a focused /
  // shouting mood knits it one row lower
  const knit = mood === 'focus' || mood === 'squint' ? 1 : 0;
  for (const [dy, row] of bitmap.brow) {
    const ext = row.length - w;
    for (let j = 0; j < row.length; j += 1) {
      if (row[j] !== 'B') continue;
      const k = j - ext;
      // the outer extension follows the outer eye corner: a foreshortened far eye drops it too
      if (k < dropOuter - (browExt ? 1 : 0)) continue;
      const bx = place(k);
      // v13.0 the brow slants with the mood: a scowl keeps its outer end up, a hung head lifts the inner end
      const slant = (mood === 'focus' && k <= dropOuter) || (mood === 'low' && k >= w - 2) ? -1 : 0;
      const by = top + dy + knit + slant;
      if (art.kindAt(bx, by) === K_SKIN) art.detail(bx, by, pal.brow);
    }
  }
  // v12.73 brow-ridge shadow: the inner eye corner sits in a shaded socket under the brow
  if (mood !== 'joy') {
    const sx = place(w - 1);
    const sy = top - 1 + knit;
    if (art.kindAt(sx, sy) === K_SKIN) art.setTone(sx, sy, TONE_SH);
  }
}

type FeatureView = 'front' | 'q' | 'side';

/** One authored face feature: top-left skull cell + rows of tone letters. */
interface FeatureArt {
  readonly x: number;
  readonly y: number;
  readonly rows: readonly string[];
}

/**
 * v12.38 sculpted noses (2~3 px): a lit bridge pixel, a shade on the far side of the tip and a
 * deep nostril / cast-shadow pixel under it. Letters: H skin highlight, S skin shade, D skin deep,
 * B skin base. The side view nose is part of the profile silhouette.
 */
const SD_NOSE_ART: Readonly<Record<FeatureView, FeatureArt>> = {
  front: { x: 9, y: 11, rows: ['H.', 'H.', 'HS', 'SD'] },
  q: { x: 13, y: 13, rows: ['HS', '.D'] },
  side: { x: 18, y: 12, rows: ['HB.', 'BBB', '.SD'] },
};

/**
 * v12.38 bold readable mouths (3~4 px wide, 2~3 rows for open shapes) per facial mood and view.
 * Letters: L dark lip line, l soft lip, T teeth, M mouth inside, S skin shade, H skin highlight.
 */
const SD_MOUTH_ART: Readonly<Record<SdFaceMood, Readonly<Record<FeatureView, FeatureArt>>>> = {
  confident: {
    front: { x: 8, y: 16, rows: ['...l', 'lLL.', '.SS.'] },
    q: { x: 12, y: 17, rows: ['lLLl', '.SS.'] },
    side: { x: 16, y: 16, rows: ['.l', 'LL'] },
  },
  determined: {
    front: { x: 8, y: 17, rows: ['LLLL', '.SS.'] },
    q: { x: 12, y: 17, rows: ['LLLl', '.SS.'] },
    side: { x: 16, y: 17, rows: ['LLL', '.S.'] },
  },
  shout: {
    front: { x: 8, y: 16, rows: ['LTTL', 'LMML', '.LL.'] },
    q: { x: 12, y: 16, rows: ['LTTL', 'LMML', '.LL.'] },
    side: { x: 17, y: 16, rows: ['LT', 'MM', 'L.'] },
  },
  joy: {
    front: { x: 7, y: 16, rows: ['LTTTL', '.MMM.', '..L..'] },
    q: { x: 12, y: 16, rows: ['LTTL', '.MML', '..L.'] },
    side: { x: 16, y: 16, rows: ['LTT', '.ML'] },
  },
  // v12.85 the wince: lips drawn back off clenched teeth
  pain: {
    front: { x: 8, y: 16, rows: ['LTTL', '.LL.'] },
    q: { x: 12, y: 16, rows: ['LTTL', '.LL.'] },
    side: { x: 17, y: 16, rows: ['LT', 'L.'] },
  },
  // v12.85 the frown: the corners of the mouth turned down
  dejected: {
    front: { x: 8, y: 17, rows: ['.LL.', 'L..L'] },
    q: { x: 12, y: 17, rows: ['.LLl', 'L..L'] },
    side: { x: 16, y: 17, rows: ['.L', 'L.'] },
  },
};

function paintFeatureArt(
  art: SdHeadArt,
  skull: readonly RowSpan[],
  f: FeatureArt,
  nod: number,
  colorOf: (ch: string) => string | null,
  allowOutside = false,
): void {
  for (let r = 0; r < f.rows.length; r += 1) {
    const y = f.y + r + nod;
    const row = f.rows[r];
    for (let k = 0; k < row.length; k += 1) {
      const c = colorOf(row[k]);
      if (!c) continue;
      const x = f.x + k;
      const inside = y >= 0 && y < HEAD_H && x >= skull[y][0] && x <= skull[y][1];
      if (!inside && !allowOutside) continue;
      if (art.kindAt(x, y) === K_HAIR) continue;
      art.detail(x, y, c);
    }
  }
}

/** v12.38 sculpted 2~3px nose + bold 3~4px mouths with a dark lip line (never a black outline). */
function paintSdNoseAndMouth(
  art: SdHeadArt,
  skull: readonly RowSpan[],
  view: HeadBaseView,
  faceMood: SdFaceMood,
  nod: number,
  pal: SdPaintPalette,
): void {
  if (view !== 'front' && view !== 'q' && view !== 'side') return;
  const skin = pal.skin;
  const lipSoft = pal.lipTone ?? mixTone(skin.sh, '#b85c58');
  const lipLine = mixTone(skin.deep, '#8a2c34');
  const inside = pal.mouthInside ?? SD_MOUTH_COLORS.inside;
  const teeth = pal.teeth ?? SD_MOUTH_COLORS.teeth;
  const skinColor = (ch: string): string | null => {
    switch (ch) {
      case 'H':
        return skin.hi;
      case 'B':
        return skin.base;
      case 'S':
        return skin.sh;
      case 'D':
        return skin.deep;
      default:
        return null;
    }
  };
  paintFeatureArt(art, skull, SD_NOSE_ART[view], nod, skinColor, view === 'side');
  paintFeatureArt(art, skull, SD_MOUTH_ART[faceMood][view], nod, (ch) => {
    switch (ch) {
      case 'L':
        return lipLine;
      case 'l':
        return lipSoft;
      case 'T':
        return teeth;
      case 'M':
        return inside;
      default:
        return skinColor(ch);
    }
  });
}

function paintFace(
  art: SdHeadArt,
  skull: readonly RowSpan[],
  view: HeadBaseView,
  eyeStyle: PlayerEyeStyleId,
  eyeMood: SdEyeMood,
  faceMood: SdFaceMood,
  nod: number,
  pal: SdPaintPalette,
): void {
  if (view === 'back' || view === 'bq') return;
  const bitmap = SD_EYE_BITMAPS[eyeStyle];
  const w = bitmap.rows[0].length;

  if (view === 'front') {
    // 4px between the eyes: left eye ends on column 7, right eye starts on column 12
    paintEye(art, bitmap, 8 - w, false, w, eyeMood, nod, pal);
    paintEye(art, bitmap, 12, true, w, eyeMood, nod, pal);
  } else if (view === 'q') {
    // three-quarter: near eye ends on column 11, a 3px bridge, the foreshortened far eye on 15..16
    paintEye(art, bitmap, 12 - w, false, w, eyeMood, nod, pal);
    paintEye(art, bitmap, 15, false, w - 1, eyeMood, nod, pal, false);
  } else {
    paintEye(art, bitmap, 16 - (w - 1), false, w - 1, eyeMood, nod, pal);
  }
  paintSdNoseAndMouth(art, skull, view, faceMood, nod, pal);
}

function mixTone(a: string, b: string): string {
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round((((pa >> shift) & 255) * 3 + ((pb >> shift) & 255)) / 4);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/**
 * v12.38 groomed footballer beards grown straight from the skull outline, so they hug every jaw shape
 * (athletic / oval / strong) and never hang off the head: a sideburn in front of the ear, a band that
 * follows the jaw contour and thickens toward the chin, a clean cheek line down to the mouth corner,
 * a mustache on the upper lip that leaves the mouth clear and a fully covered chin.
 */
function beardMaskCells(view: HeadBaseView, beard: Exclude<SdBeardStyle, 'none'>, skull: readonly RowSpan[]): [number, number][] {
  const cells: [number, number][] = [];
  const add = (x: number, y: number) => {
    if (y >= 0 && y < HEAD_H && x >= skull[y][0] && x <= skull[y][1]) cells.push([x, y]);
  };
  const span = (y: number, x0: number, x1: number) => {
    for (let x = x0; x <= x1; x += 1) add(x, y);
  };
  const full = beard === 'full_beard';
  const goatee = beard === 'goatee';
  const chinRows = (y0: number, y1: number, cx0: number, cx1: number) => {
    for (let y = y0; y <= y1; y += 1) {
      if (goatee) span(y, cx0, cx1);
      else span(y, skull[y][0], skull[y][1]);
    }
  };
  if (view === 'front') {
    span(15, 7, 12); // mustache
    if (goatee) {
      add(7, 17);
      add(12, 17);
    } else {
      // jaw bands on both sides: 1px sideburns that thicken to the mouth corners (v12.73 one row longer)
      const thick: Readonly<Record<number, number>> = full
        ? { 9: 1, 10: 1, 11: 1, 12: 2, 13: 2, 14: 3, 15: 4, 16: 5, 17: 6 }
        : { 13: 1, 14: 2, 15: 3, 16: 4, 17: 5 };
      for (let y = 9; y <= 17; y += 1) {
        const t = thick[y] ?? 0;
        if (t <= 0) continue;
        span(y, skull[y][0], skull[y][0] + t - 1);
        span(y, skull[y][1] - t + 1, skull[y][1]);
      }
    }
    chinRows(18, 19, 8, 11);
  } else if (view === 'q') {
    span(15, 11, 16); // mustache (the nose sits on rows 13..14 above it)
    if (goatee) {
      add(11, 17);
      add(16, 17);
    } else {
      if (full) {
        span(9, 6, 7);
        span(10, 6, 7);
      }
      span(11, 6, full ? 7 : 6);
      // near jaw: from the jaw contour to a cheek line that runs down to the mouth corner
      const cheek: Readonly<Record<number, number>> = { 12: 8, 13: 9, 14: 10, 15: 11, 16: 11, 17: 12 };
      for (let y = 12; y <= 17; y += 1) span(y, full ? skull[y][0] : Math.max(skull[y][0], 3), cheek[y]);
      // far jaw edge wraps around the face
      for (let y = 13; y <= 17; y += 1) span(y, skull[y][1] - (y >= 15 ? 1 : 0), skull[y][1]);
      span(17, 16, skull[17][1]);
    }
    chinRows(18, 19, 12, 15);
  } else if (view === 'side') {
    span(15, 15, 19); // mustache to the lip
    if (goatee) {
      add(15, 17);
    } else {
      if (full) {
        span(9, 10, 11);
        span(10, 10, 11);
      }
      span(11, 10, full ? 11 : 10);
      const back: Readonly<Record<number, number>> = { 12: 9, 13: 8, 14: 7, 15: 6, 16: 5, 17: 5 };
      const cheek: Readonly<Record<number, number>> = { 12: 12, 13: 13, 14: 15, 15: 15, 16: 15, 17: 15 };
      for (let y = 12; y <= 17; y += 1) span(y, Math.max(skull[y][0], back[y]), cheek[y]);
    }
    chinRows(18, 19, 13, 17);
  } else if (view === 'bq' && !goatee) {
    for (let y = full ? 12 : 14; y <= 17; y += 1) span(y, skull[y][1] - (y >= 14 ? 3 : 2), skull[y][1]);
  }
  return cells;
}

function paintBeard(
  art: SdHeadArt,
  view: HeadBaseView,
  beard: SdBeardStyle,
  skull: readonly RowSpan[],
  pal: SdPaintPalette,
): void {
  if (beard === 'none') return;
  const mask = new Set<number>();
  const key = (x: number, y: number) => (y + 8) * 64 + (x + 16);
  const cells = beardMaskCells(view, beard, skull).filter(([x, y]) => {
    const kd = art.kindAt(x, y);
    return kd !== K_HAIR && kd !== K_DETAIL;
  });
  for (const [x, y] of cells) mask.add(key(x, y));
  const has = (x: number, y: number) => mask.has(key(x, y));
  const stubble = beard === 'stubble';
  const ramp = stubble ? pal.stubble : (pal.beard ?? pal.hair);
  const soft = pal.stubbleSoft ?? pal.skin;
  for (const [x, y] of cells) {
    if (stubble) {
      // v13.0 a five-o'clock shadow in two clean clusters: a soft cheek tone and the cropped hair
      // along the jaw (the v12.73 checkerboard read as noise once every dot is a whole screen pixel)
      const dense = y >= HEAD_H - 2;
      const shaded = !has(x + 1, y) || y === HEAD_H - 1 || x >= skull[y][1] - 1;
      art.put(x, y, dense ? ramp : soft, shaded ? TONE_SH : TONE_BASE, K_BEARD);
      continue;
    }
    let tone = TONE_BASE;
    const right = has(x + 1, y);
    const above = has(x, y - 1);
    const left = has(x - 1, y);
    if (y === HEAD_H - 1) tone = TONE_DEEP; // the chin edge under the jaw
    else if (!right || x >= skull[y][1] - 1) tone = TONE_SH;
    else if (y >= 14 && (x * 2 + (y >> 1)) % 5 === 0) tone = TONE_SH; // wavy strand seams
    if (tone === TONE_BASE && (!above || !left) && (x + y) % 2 === 0) tone = TONE_HI;
    if (tone === TONE_BASE && y === 15 && !above) tone = TONE_HI; // mustache sheen
    art.put(x, y, ramp, tone, K_BEARD);
  }
}

function resolveEyeMoodFromFaceMood(faceMood: SdFaceMood): SdEyeMood {
  if (faceMood === 'joy') return 'joy';
  if (faceMood === 'pain') return 'squint';
  if (faceMood === 'dejected') return 'low';
  if (faceMood === 'determined' || faceMood === 'shout') return 'focus';
  return 'normal';
}

function buildHeadArt(
  spec: SdCharacterSpec,
  view: HeadBaseView,
  faceMood: SdFaceMood,
  eyeMoodOverride: SdEyeMood | undefined,
  nod: number,
): SdHeadArt {
  const art = new SdHeadArt();
  const pal = spec.palette;
  const skull = skullSpans(view, spec.faceShape ?? 'athletic');
  const def = HAIR_ART[spec.hairStyle];
  const faceView = view === 'front' || view === 'q' || view === 'side';
  // 1) skull + warm skin form tones (light from the top-left): right cheek, jaw and chin in shade
  // v12.73 sculpted planes: a 2px form shadow down the far cheek and jaw, a shadow under the jaw line,
  // the jaw corner in the deepest tone and a lit cheekbone under the near eye - a face with bone
  // structure instead of one flat bun
  const jawTop = HEAD_H - 7;
  for (let y = 0; y < HEAD_H; y += 1) {
    const [x0, x1] = skull[y];
    for (let x = x0; x <= x1; x += 1) {
      let tone = TONE_BASE;
      const rightEdge = x === x1 && y >= 3;
      const rightCheek = x >= x1 - 1 && y >= 11;
      const underJaw = y === HEAD_H - 1 || (y >= HEAD_H - 3 && (x >= x1 - 1 || x === x0));
      const lowerCheek = faceView && view !== 'side' && x === x0 && y >= jawTop + 1;
      if (rightEdge || rightCheek || underJaw || lowerCheek) tone = TONE_SH;
      if ((y === HEAD_H - 1 && x === x1) || (y >= jawTop + 2 && x === x1 && view !== 'side')) tone = TONE_DEEP;
      art.put(x, y, pal.skin, tone, K_SKIN);
    }
  }
  // lit cheekbone cluster under the near (light) eye
  const cheekX = view === 'front' ? 2 : view === 'q' ? 6 : view === 'side' ? 12 : -1;
  if (cheekX >= 0) {
    art.setTone(cheekX, 13, TONE_HI);
    art.setTone(cheekX + 1, 13, TONE_HI);
    art.setTone(cheekX, 12, TONE_HI);
  }
  if (spec.hairStyle === 'bald') {
    const sx = view === 'front' || view === 'back' ? 5 : 6;
    art.span(1, sx, sx + 4, pal.skin, TONE_HI, K_SKIN);
    art.span(2, sx - 1, sx + 2, pal.skin, TONE_HI, K_SKIN);
    art.put(sx - 1, 3, pal.skin, TONE_HI, K_SKIN);
  }
  // 2) hair cap (hand-drawn clusters), then the loose drapes
  if (def) {
    paintHairCap(art, view, def, skull, pal, spec.hairStyle);
    paintHairDrapes(art, view, spec.hairStyle, pal);
    if (spec.hairStyle === 'headband') paintHeadband(art);
  }
  // 3) ears (skin) on top of short side hair
  if (!def?.coverEar) {
    const ear = (x: number) => {
      art.put(x, 10, pal.skin, TONE_BASE, K_SKIN);
      art.put(x, 11, pal.skin, TONE_BASE, K_SKIN);
      art.put(x, 12, pal.skin, TONE_SH, K_SKIN);
      art.put(x + 1, 10, pal.skin, TONE_SH, K_SKIN);
      art.put(x + 1, 11, pal.skin, TONE_DEEP, K_SKIN);
      art.put(x + 1, 12, pal.skin, TONE_SH, K_SKIN);
    };
    if (view === 'front' || view === 'back') {
      // v12.73 ears sit on the narrower skull edge (x 0 / 19), level with the eyes and the nose bridge
      for (let y = 10; y <= 12; y += 1) {
        art.put(0, y, pal.skin, y === 12 ? TONE_SH : TONE_BASE, K_SKIN);
        art.put(HEAD_W - 1, y, pal.skin, y === 10 ? TONE_SH : TONE_DEEP, K_SKIN);
      }
    } else if (view === 'q') {
      ear(4);
    } else if (view === 'side') {
      ear(8);
    } else {
      ear(14);
    }
  }
  // v12.73 the hair casts a 1px shadow on the nape seen from behind
  if (view === 'back' || view === 'bq') {
    for (let y = 8; y < HEAD_H; y += 1) {
      for (let x = skull[y][0]; x <= skull[y][1]; x += 1) {
        if (art.kindAt(x, y) === K_SKIN && art.kindAt(x, y - 1) === K_HAIR) art.setTone(x, y, TONE_SH);
      }
    }
  }
  // 4) the fringe drops a warm 1px shadow on the forehead
  if (faceView) {
    for (let y = 1; y <= 10; y += 1) {
      for (let x = skull[y][0]; x <= skull[y][1]; x += 1) {
        if (art.kindAt(x, y) === K_SKIN && art.kindAt(x, y - 1) === K_HAIR) art.setTone(x, y, TONE_SH);
      }
    }
  }
  // 5) facial hair frames the jaw cleanly, then eyes / nose / mouth paint over the top
  paintBeard(art, view, spec.beardStyle ?? 'none', skull, pal);
  const eyeMood = eyeMoodOverride ?? resolveEyeMoodFromFaceMood(faceMood);
  paintFace(art, skull, view, spec.eyeStyle, eyeMood, faceMood, nod, pal);
  return art;
}

const HEAD_ART_CACHE = new WeakMap<SdCharacterSpec, Map<string, SdHeadArt>>();

function getHeadArt(
  spec: SdCharacterSpec,
  view: HeadBaseView,
  faceMood: SdFaceMood,
  eyeMoodOverride: SdEyeMood | undefined,
  nod: number,
): SdHeadArt {
  let byKey = HEAD_ART_CACHE.get(spec);
  if (!byKey) {
    byKey = new Map();
    HEAD_ART_CACHE.set(spec, byKey);
  }
  const key = `${view}|${faceMood}|${eyeMoodOverride ?? 'auto'}|${nod}`;
  let art = byKey.get(key);
  if (!art) {
    art = buildHeadArt(spec, view, faceMood, eyeMoodOverride, nod);
    byKey.set(key, art);
  }
  return art;
}

/** 8 head directions folded onto 5 authored views (+ mirror). */
function resolveHeadBaseView(headYawDeg: number): { readonly view: HeadBaseView; readonly flip: boolean } {
  const bin = ((Math.round(headYawDeg / 45) % 8) + 8) % 8;
  switch (bin) {
    case 0:
      return { view: 'side', flip: false };
    case 1:
      return { view: 'q', flip: false };
    case 2:
      return { view: 'front', flip: false };
    case 3:
      return { view: 'q', flip: true };
    case 4:
      return { view: 'side', flip: true };
    case 5:
      return { view: 'bq', flip: true };
    case 6:
      return { view: 'back', flip: false };
    default:
      return { view: 'bq', flip: false };
  }
}

/**
 * v12.38 crisp head stamp: whole-pixel blocks only. The old per-row `shear` (which pushed rows
 * sideways into staircase smudges and a tilted, slouching head) is gone; a leaning body moves the
 * head centre, never the rows of the face.
 */
function stampHead(
  B: SdLayerBuffer,
  art: SdHeadArt,
  cx: number,
  cy: number,
  flip: boolean,
  lagX: number,
  lagY: number,
): void {
  const ox = cx - Math.floor(HEAD_W / 2);
  const oy = cy - Math.floor(HEAD_H / 2) - 1;
  const cLagX = clamp(lagX, -1, 1);
  const cLagY = clamp(lagY, -1, 1);
  for (let pass = 0; pass < 2; pass += 1) {
    for (let gy = 0; gy < HG_H; gy += 1) {
      const y = gy - HG_OY;
      for (let gx = 0; gx < HG_W; gx += 1) {
        const i = gy * HG_W + gx;
        const kind = art.kind[i];
        if (kind === 0) continue;
        const loose = art.loose[i] === 1;
        // loose hair first (behind the cap), then the head itself
        if ((pass === 0) !== loose) continue;
        const x = gx - HG_OX;
        const lx = flip ? HEAD_W - 1 - x : x;
        const tx = ox + lx + (loose ? (flip ? -cLagX : cLagX) : 0);
        const ty = oy + y + (loose ? cLagY : 0);
        const layer = kind === K_HAIR ? L_HAIR : L_HEAD;
        const raw = art.raw[i];
        if (raw) {
          B.detail(tx, ty, raw, layer);
        } else {
          const r = art.ramp[i];
          if (r) B.put(tx, ty, r, art.tone[i], layer);
        }
      }
    }
  }
}

// ----------------------------------------------------------------------------
// Body painters (shirt, shorts, limbs, boots, gloves)
// ----------------------------------------------------------------------------

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = Number.parseInt(f.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * v12.70 the 1px crest on the chest: gold, unless the shirt itself is gold / yellow / white (where gold
 * vanished, e.g. a yellow or white kit) - then a deep navy crest.
 */
export function resolveSdCrestColor(shirtBase: string): string {
  const [r, g, b] = hexRgb(shirtBase);
  const [gr, gg, gb] = hexRgb('#facc15');
  const dist = Math.hypot(r - gr, g - gg, b - gb);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return dist < 110 || lum > 0.72 ? '#1e293b' : '#facc15';
}

/** v13.0 the armband: gold, or white on a gold / yellow shirt (the same rule as the phone portrait). */
export function resolveSdArmbandColors(shirtBase: string): { readonly hi: string; readonly sh: string } {
  const [r, g, b] = hexRgb(shirtBase);
  return r > 170 && g > 130 && b < 120 ? { hi: '#f8fafc', sh: '#a9b3c4' } : { hi: '#ffd43b', sh: '#c98a12' };
}

const GLYPHS: Readonly<Record<SdNumberGlyph, readonly string[]>> = {
  // a name strip across the shoulder blades (two short words of ink; the player DB has no squad numbers)
  name: ['00000', '11011', '00000'],
};

interface IPoint {
  readonly x: number;
  readonly y: number;
}

function ip(p: SdScreenPoint): IPoint {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

function darker(r: SdRamp): SdRamp {
  return { hi: r.base, base: r.sh, sh: r.deep, deep: r.deep };
}

function paintTorso(B: SdLayerBuffer, an: SdPoseAnchors, spec: SdCharacterSpec): void {
  const pal = spec.palette;
  const m = spec.metrics;
  const P = ip(an.pelvis);
  const N = ip(an.neck);
  const dx = N.x - P.x;
  const dy = N.y - P.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const front = Math.abs(Math.sin(an.yawRad));
  // v12.37 sturdy torso: shoulders close to the head width, a broad waist and a wider hip block
  const shoulderW = Math.round(lerp(12.6, m.shoulderHalf * 2 + 1, front));
  const waistW = Math.round(lerp(10.6, m.waistW, front));
  const hipW = Math.round(lerp(11.4, m.hipW, front));
  const tHem = -2.4 / len;
  const tShorts = 0.27;
  const halfAt = (t: number): number => {
    if (t <= 0) return hipW / 2;
    if (t < 0.3) return lerp(hipW, waistW, t / 0.3) / 2;
    if (t < 0.78) return lerp(waistW, shoulderW, (t - 0.3) / 0.48) / 2;
    return lerp(shoulderW, shoulderW - 3, (t - 0.78) / 0.22) / 2;
  };
  // screen-right is the shaded side; on a leaning torso the normal picks the lower-right edge
  const shadowPositive = nx * 0.6 + ny * 0.8 > 0;
  const r = shoulderW / 2 + 2;
  const EPS = 1e-6;
  for (let y = Math.min(P.y, N.y) - 4; y <= Math.max(P.y, N.y) + 4; y += 1) {
    for (let x = Math.floor(Math.min(P.x, N.x) - r); x <= Math.ceil(Math.max(P.x, N.x) + r); x += 1) {
      const px = x - P.x;
      const py = y - P.y;
      const t = (px * ux + py * uy) / len;
      if (t < tHem - EPS || t > 1 + EPS) continue;
      const s = px * nx + py * ny;
      const hw = halfAt(t);
      if (s < -hw - EPS || s >= hw - EPS) continue;
      const shadowSide = shadowPositive ? s >= hw - 2 - EPS : s < -hw + 2 - EPS;
      const litSide = shadowPositive ? s < -hw + 3 - EPS && s >= -hw + 1 - EPS : s >= hw - 3 - EPS && s < hw - 1 - EPS;
      if (t < tShorts) {
        const split = front > 0.55 && t < tHem + 1.6 / len && Math.abs(s + 0.5) < 0.6;
        // v12.74 the shorts take the same lit edge as the shirt (light / base / shadow)
        const shortsLit = shadowPositive ? s < -hw + 1 - EPS : s >= hw - 1 - EPS;
        B.put(x, y, pal.shorts, split ? TONE_DEEP : shadowSide ? TONE_SH : shortsLit ? TONE_HI : TONE_BASE, L_TORSO);
      } else {
        // v12.37 structure line 2: a crisp deep 1px shirt hem over the shorts waist
        const hem = t < tShorts + 1 / len;
        // v12.74 the lit band runs from the ribs to the shoulder (was the upper chest only)
        const tone = hem ? TONE_DEEP : shadowSide ? TONE_SH : litSide && t > 0.36 && t < 0.92 ? TONE_HI : TONE_BASE;
        B.put(x, y, pal.shirt, tone, L_TORSO);
      }
    }
  }
  // kit details: collar, club badge on the chest, number on the back
  const facing = Math.sin(an.yawRad);
  const lean = Math.cos(an.yawRad);
  const at = (t: number, s: number): IPoint => ({
    x: Math.round(P.x + ux * len * t + nx * s),
    y: Math.round(P.y + uy * len * t + ny * s),
  });
  const collar = at(0.97, 0);
  const collarShift = Math.round(lean * 1.2);
  for (let k = -1; k <= 1; k += 1) {
    if (B.filled(collar.x + k + collarShift, collar.y)) B.detail(collar.x + k + collarShift, collar.y, pal.accent, L_TORSO);
  }
  // v13.0 the neckline shows under the jaw: a V with a little skin from the front, a band from behind
  const vNeck = at(0.97 - 1.4 / len, 0);
  for (let k = -1; k <= 1; k += 1) {
    const x = vNeck.x + k + collarShift;
    if (!B.filled(x, vNeck.y)) continue;
    B.detail(x, vNeck.y, k === 0 && facing > 0.2 ? pal.skin.sh : pal.accent, L_TORSO);
  }
  // v13.0 creases: a leaning body folds the shirt on its short side, a standing one keeps one small crease
  const bent = Math.abs(ux) > 0.14;
  const foldSide = ux > 0 ? 1 : -1;
  for (let k = 0; k < (bent ? 3 : 2); k += 1) {
    const c = at(tShorts + (2 + k) / len, bent ? foldSide * (waistW / 2 - 2 - k) : (shadowPositive ? 1 : -1) * (waistW / 2 - 2.6 - k));
    if (B.filled(c.x, c.y)) B.put(c.x, c.y, pal.shirt, TONE_SH, L_TORSO);
  }
  // v13.0 the loose hem lifts one pixel behind a man at pace, in time with his legs
  if (bent && front < 0.75 && an.kneeR.x > an.kneeL.x) {
    const hem = at(tShorts + 0.6 / len, 0);
    const back = hem.x - Math.ceil(waistW / 2) - 1;
    if (B.filled(back + 1, hem.y)) B.put(back, hem.y, pal.shirt, TONE_SH, L_TORSO);
  }
  if (facing > 0.35) {
    const badge = at(0.7, shadowPositive ? 2 : -2);
    if (B.filled(badge.x, badge.y)) B.detail(badge.x, badge.y, resolveSdCrestColor(pal.shirt.base), L_TORSO);
  } else if (facing < -0.5) {
    const glyph = GLYPHS[pal.numberGlyph];
    const c = at(0.72, 0);
    for (let gy = 0; gy < glyph.length; gy += 1) {
      for (let gx = 0; gx < glyph[gy].length; gx += 1) {
        if (glyph[gy][gx] !== '1') continue;
        const x = c.x - 2 + gx;
        const y = c.y + gy - 1;
        if (B.filled(x, y)) B.detail(x, y, pal.numberColor, L_TORSO);
      }
    }
  }
}

function paintLeg(
  B: SdLayerBuffer,
  an: SdPoseAnchors,
  spec: SdCharacterSpec,
  side: 1 | -1,
  far: boolean,
): void {
  const pal = spec.palette;
  const layer = far ? L_FAR_LEG : L_NEAR_LEG;
  const hip = ip(side === 1 ? an.hipR : an.hipL);
  const knee = ip(side === 1 ? an.kneeR : an.kneeL);
  const ankle = ip(side === 1 ? an.ankleR : an.ankleL);
  const heel = ip(side === 1 ? an.heelR : an.heelL);
  const toe = ip(side === 1 ? an.toeR : an.toeL);
  const tone = (r: SdRamp) => (far ? darker(r) : r);
  const shorts = tone(pal.shorts);
  const skin = tone(pal.skin);
  const sock = tone(pal.sock);
  const thighLen = Math.max(1, Math.hypot(knee.x - hip.x, knee.y - hip.y));
  const shinLen = Math.max(1, Math.hypot(ankle.x - knee.x, ankle.y - knee.y));
  // thigh: shorts leg, a deep 1px hem line, then the bare knee
  drawTaperedPixelLimb(B, layer, hip.x, hip.y, knee.x, knee.y, 5.4, 5, (t) => {
    const d = t * thighLen;
    const hemAt = Math.max(1.6, thighLen * 0.55);
    if (d < hemAt - 1) return { ramp: shorts };
    if (d < hemAt) return { ramp: shorts, tone: TONE_DEEP };
    return { ramp: skin };
  }, undefined, !far);
  // shin: knee skin, coloured sock band, sock
  drawTaperedPixelLimb(B, layer, knee.x, knee.y, ankle.x, ankle.y, 5, 4.2, (t) => {
    const d = t * shinLen;
    if (d < 1) return { ramp: skin };
    if (d < 2) return far ? { ramp: sock, tone: TONE_SH } : { ramp: sock, detail: pal.sockBand };
    return { ramp: sock };
  }, undefined, !far);
  paintBoot(B, layer, heel, toe, tone(pal.boot), far);
}

/**
 * v12.37 chunky 16-bit boot: a rounded toe box with a dark sole row, a shaded ankle collar on the
 * heel side (structure line 3) and a 2px toe-cap highlight.
 */
function paintBoot(B: SdLayerBuffer, layer: number, heel: IPoint, toe: IPoint, boot: SdRamp, far: boolean): void {
  const cells: number[] = [];
  drawTaperedPixelLimb(B, layer, heel.x, heel.y, toe.x, toe.y, 5, 5.2, () => ({ ramp: boot }), cells);
  if (cells.length === 0) return;
  const top = new Map<number, number>();
  const bottom = new Map<number, number>();
  for (const i of cells) {
    const bx = i % BUF_W;
    const y = (i - bx) / BUF_W;
    const t0 = top.get(bx);
    const b0 = bottom.get(bx);
    if (t0 === undefined || y < t0) top.set(bx, y);
    if (b0 === undefined || y > b0) bottom.set(bx, y);
  }
  const dir = Math.sign(toe.x - heel.x);
  const toeBx = toe.x + BUF_PAD;
  // v13.0 a boot tipped off the turf shows its studs (every other sole pixel)
  const studs = !far && Math.abs(toe.y - heel.y) >= 2;
  for (const [bx, yTop] of top) {
    const yBottom = bottom.get(bx) ?? yTop;
    const height = yBottom - yTop + 1;
    B.tone[yBottom * BUF_W + bx] = studs && (bx & 1) === 1 && height >= 3 ? TONE_BASE : TONE_DEEP;
    if (height < 3) continue;
    const ahead = dir === 0 ? bx <= toeBx : (bx - toeBx) * dir >= -1;
    const i = yTop * BUF_W + bx;
    if (ahead) {
      if (!far) B.tone[i + BUF_W] = TONE_HI;
    } else {
      B.tone[i] = TONE_SH;
    }
  }
}

function paintArm(
  B: SdLayerBuffer,
  an: SdPoseAnchors,
  spec: SdCharacterSpec,
  side: 1 | -1,
  far: boolean,
  layer: number,
): void {
  const pal = spec.palette;
  const sh = ip(side === 1 ? an.shoulderR : an.shoulderL);
  const el = ip(side === 1 ? an.elbowR : an.elbowL);
  const hand = ip(side === 1 ? an.handR : an.handL);
  const tone = (r: SdRamp) => (far ? darker(r) : r);
  const shirt = tone(pal.shirt);
  const skin = tone(pal.skin);
  const upperLen = Math.max(1, Math.hypot(el.x - sh.x, el.y - sh.y));
  const band = spec.captain === true && side === -1 ? resolveSdArmbandColors(pal.shirt.base) : null;
  drawTaperedPixelLimb(B, layer, sh.x, sh.y, el.x, el.y, 4.4, 3.4, (t) => {
    const d = t * upperLen;
    // v13.0 the captain's band round the left sleeve, just over the cuff
    if (band && d >= upperLen * 0.7 - 3 && d < upperLen * 0.7 - 1) return { ramp: shirt, detail: far ? band.sh : band.hi };
    if (pal.isGk) return { ramp: shirt };
    if (d < upperLen * 0.7 - 1) return { ramp: shirt };
    if (d < upperLen * 0.7) return { ramp: shirt, detail: far ? undefined : pal.accent };
    return { ramp: skin };
  }, undefined, !far, true);
  drawTaperedPixelLimb(B, layer, el.x, el.y, hand.x, hand.y, 3, 3, () => ({ ramp: pal.isGk ? shirt : skin }));
  if (pal.isGk) {
    const glove = tone(pal.glove);
    drawTaperedPixelLimb(B, layer, hand.x, hand.y, hand.x, hand.y, 5.2, 5.2, () => ({ ramp: glove }));
    B.detail(hand.x, hand.y, pal.gloveTrim, layer);
    B.put(hand.x - 1, hand.y - 1, pal.glove, TONE_HI, layer);
  } else {
    drawTaperedPixelLimb(B, layer, hand.x, hand.y, hand.x, hand.y, 3.6, 3.6, () => ({ ramp: skin }));
  }
}

function paintNeck(B: SdLayerBuffer, an: SdPoseAnchors, spec: SdCharacterSpec): void {
  const n = ip(an.neck);
  const h = ip(an.headCenter);
  const skin = darker(spec.palette.skin);
  drawTaperedPixelLimb(B, L_NECK, n.x, n.y + 1, h.x, h.y, 4, 4, () => ({ ramp: skin }));
}

/** Motion smear: a tapering arc that trails the boot from the previous leg pose into this one. */
function paintLegSmear(
  B: SdLayerBuffer,
  pose: SdPose,
  m: SdTierMetrics,
  shiftX: number,
  shiftY: number,
  spec: SdCharacterSpec,
): void {
  const smear = pose.smear;
  if (!smear) return;
  const cur = smear.leg === 'R' ? pose.legR : pose.legL;
  const steps = 7;
  let prev: IPoint | null = null;
  for (let k = 0; k < steps; k += 1) {
    const f = k / steps;
    const leg: SdLegPose = {
      hip: lerp(smear.hip, cur.hip, f),
      knee: lerp(smear.knee, cur.knee, f),
      ab: cur.ab,
      toe: cur.toe,
    };
    const a = computePoseAnchors(smear.leg === 'R' ? { ...pose, legR: leg } : { ...pose, legL: leg }, m);
    const toe = smear.leg === 'R' ? a.toeR : a.toeL;
    const p: IPoint = { x: Math.round(toe.x + shiftX), y: Math.round(toe.y + shiftY) };
    if (prev) {
      const n = Math.max(Math.abs(p.x - prev.x), Math.abs(p.y - prev.y), 1);
      for (let i = 0; i <= n; i += 1) {
        const x = Math.round(lerp(prev.x, p.x, i / n));
        const y = Math.round(lerp(prev.y, p.y, i / n));
        B.detail(x, y, f > 0.45 ? '#ffffff' : spec.palette.boot.hi, L_SMEAR);
        if (f > 0.3) B.detail(x, y - 1, spec.palette.boot.hi, L_SMEAR);
      }
    }
    prev = p;
  }
}

// ----------------------------------------------------------------------------
// Frame assembly
// ----------------------------------------------------------------------------

const CELL_N = SD_SPRITE_CELL * SD_SPRITE_CELL;

/** Drop pixels that are not 4-connected to the main body (one solid silhouette). */
const COMPONENT_LABEL_SCRATCH = new Int32Array(CELL_N);
/** v12.70 bridge search scratch: the BFS parent of an empty cell and the colour it carries. */
const BRIDGE_PARENT_SCRATCH = new Int32Array(CELL_N);
/**
 * v12.70 a strand of hair (a braid, a ponytail, a dread, the crown seen from behind) that the head's lag
 * left up to this many empty pixels away from the body is joined to it, never deleted.
 */
export const SD_HAIR_BRIDGE_MAX_PX = 3;
/** v12.70 comparison switch for tests (on in the game: hair strands are joined, not dropped). */
let sdKeepHairStrands = true;
export function setSdKeepHairStrands(on: boolean): void {
  sdKeepHairStrands = on;
}

export interface SdComponentCleanup {
  /** pixels removed because they were not joined to the body */
  dropped: number;
  /** of them, hair pixels (v12.70: 0 - hair is bridged instead) */
  droppedHair: number;
  /** empty pixels filled to join a hair strand to the body */
  bridged: number;
}

function labelComponents(cells: readonly (string | null)[], label: Int32Array): { count: number; sizes: number[] } {
  const w = SD_SPRITE_CELL;
  label.fill(-1);
  const sizes: number[] = [];
  let next = 0;
  for (let i = 0; i < CELL_N; i += 1) {
    if (label[i] !== -1 || !cells[i]) continue;
    const id = next;
    next += 1;
    let size = 0;
    const stack = [i];
    label[i] = id;
    while (stack.length > 0) {
      const k = stack.pop() as number;
      size += 1;
      const kx = k % w;
      const ky = (k - kx) / w;
      if (kx > 0 && label[k - 1] === -1 && cells[k - 1]) {
        label[k - 1] = id;
        stack.push(k - 1);
      }
      if (kx < w - 1 && label[k + 1] === -1 && cells[k + 1]) {
        label[k + 1] = id;
        stack.push(k + 1);
      }
      if (ky > 0 && label[k - w] === -1 && cells[k - w]) {
        label[k - w] = id;
        stack.push(k - w);
      }
      if (ky < w - 1 && label[k + w] === -1 && cells[k + w]) {
        label[k + w] = id;
        stack.push(k + w);
      }
    }
    sizes.push(size);
  }
  return { count: next, sizes };
}

/**
 * v12.70 join one detached hair component to the body: first every one-pixel seam between them (the
 * crown's row seen from behind closes whole, not through a single pixel), then the shortest 4-connected
 * path of at most `SD_HAIR_BRIDGE_MAX_PX` empty pixels, painted in the strand's own colour.
 */
function bridgeHairComponent(cells: (string | null)[], label: Int32Array, comp: number, main: number): number {
  const w = SD_SPRITE_CELL;
  let filled = 0;
  const seam: number[] = [];
  for (let i = 0; i < CELL_N; i += 1) {
    if (cells[i]) continue;
    const x = i % w;
    const y = (i - x) / w;
    if (x === 0 || y === 0 || x === w - 1 || y === w - 1) continue;
    const up = label[i - w];
    const dn = label[i + w];
    const lf = label[i - 1];
    const rt = label[i + 1];
    if ((up === comp && dn === main) || (dn === comp && up === main)) seam.push(i, up === comp ? i - w : i + w);
    else if ((lf === comp && rt === main) || (rt === comp && lf === main)) seam.push(i, lf === comp ? i - 1 : i + 1);
  }
  for (let s = 0; s < seam.length; s += 2) {
    const i = seam[s];
    if (cells[i]) continue;
    cells[i] = cells[seam[s + 1]];
    label[i] = main;
    filled += 1;
  }
  if (filled > 0) {
    for (let i = 0; i < CELL_N; i += 1) if (label[i] === comp) label[i] = main;
    return filled;
  }
  // shortest path through empty cells (multi-source BFS from the strand)
  const parent = BRIDGE_PARENT_SCRATCH.fill(-2);
  let frontier: number[] = [];
  for (let i = 0; i < CELL_N; i += 1) if (label[i] === comp) frontier.push(i);
  for (const i of frontier) parent[i] = -1;
  let reached = -1;
  for (let depth = 0; depth <= SD_HAIR_BRIDGE_MAX_PX && reached < 0; depth += 1) {
    const nextFrontier: number[] = [];
    for (const k of frontier) {
      const kx = k % w;
      const ky = (k - kx) / w;
      const nbrs = [kx > 1 ? k - 1 : -1, kx < w - 2 ? k + 1 : -1, ky > 1 ? k - w : -1, ky < w - 2 ? k + w : -1];
      for (const n of nbrs) {
        if (n < 0 || parent[n] !== -2) continue;
        if (label[n] === main) {
          // only an empty cell can be the last step of a bridge (depth 0 would mean already joined)
          if (depth > 0) {
            reached = k;
            break;
          }
          continue;
        }
        if (cells[n]) continue;
        parent[n] = k;
        nextFrontier.push(n);
      }
      if (reached >= 0) break;
    }
    frontier = nextFrontier;
  }
  if (reached < 0) return 0;
  // walk back to the strand, painting each step in the colour of the strand pixel it grew from
  const path: number[] = [];
  let k = reached;
  while (parent[k] >= 0) {
    path.push(k);
    k = parent[k];
  }
  const colour = cells[k];
  for (const i of path) {
    cells[i] = colour;
    label[i] = main;
  }
  for (let i = 0; i < CELL_N; i += 1) if (label[i] === comp) label[i] = main;
  return path.length;
}

function keepLargestComponent(cells: (string | null)[], hair?: Uint8Array, joinHair = true): SdComponentCleanup {
  const label = COMPONENT_LABEL_SCRATCH;
  const { count, sizes } = labelComponents(cells, label);
  const out: SdComponentCleanup = { dropped: 0, droppedHair: 0, bridged: 0 };
  if (count <= 1) return out;
  let best = 0;
  for (let c = 1; c < count; c += 1) if (sizes[c] > sizes[best]) best = c;
  if (hair && joinHair) {
    // v12.70 hair is never cut off the figure: detached strands are joined (nearest first, so a strand
    // that is only near another strand joins once that one has)
    const hasHair = new Uint8Array(count);
    for (let i = 0; i < CELL_N; i += 1) if (label[i] >= 0 && hair[i] === 1) hasHair[label[i]] = 1;
    for (let pass = 0; pass < 4; pass += 1) {
      let joined = false;
      for (let c = 0; c < count; c += 1) {
        if (c === best || hasHair[c] !== 1) continue;
        const n = bridgeHairComponent(cells, label, c, best);
        if (n > 0) {
          out.bridged += n;
          hasHair[c] = 0;
          joined = true;
        }
      }
      if (!joined) break;
    }
  }
  for (let i = 0; i < CELL_N; i += 1) {
    if (label[i] !== -1 && label[i] !== best && cells[i]) {
      out.dropped += 1;
      if (hair && hair[i] === 1) out.droppedHair += 1;
      cells[i] = null;
    }
  }
  return out;
}

export interface SdFrameRenderInfo {
  readonly grid: PixelGrid;
  readonly shiftY: number;
  readonly shiftX: number;
  readonly anchors: SdPoseAnchors;
  /** v12.38 painted pixels that fell outside the 64x64 cell (0 = the whole figure fits). */
  readonly clippedPixels: number;
  /** v12.70 what joining the figure into one silhouette cost: dropped (hair) pixels and bridged gaps. */
  readonly cleanup: SdComponentCleanup;
}

/** v12.33: whole-pixel lift of a gait frame from its bob (0 for contact / squash frames). */
export function resolveSdPoseLift(pose: SdPose): number {
  return Math.max(0, Math.round(pose.bob ?? 0));
}

/** v13.0 the most spine (px) a frame gives up to keep the crown and its outline inside the cell. */
const SD_CROWN_TUCK_MAX = 5;

function shiftAnchors(an: SdPoseAnchors, dx: number, dy: number): SdPoseAnchors {
  const s = (p: SdScreenPoint): SdScreenPoint => ({ x: p.x + dx, y: p.y + dy, z: p.z });
  return {
    ...an,
    pelvis: s(an.pelvis),
    crotch: s(an.crotch),
    torsoCenter: s(an.torsoCenter),
    neck: s(an.neck),
    headCenter: s(an.headCenter),
    shoulderR: s(an.shoulderR),
    shoulderL: s(an.shoulderL),
    elbowR: s(an.elbowR),
    elbowL: s(an.elbowL),
    handR: s(an.handR),
    handL: s(an.handL),
    hipR: s(an.hipR),
    hipL: s(an.hipL),
    kneeR: s(an.kneeR),
    kneeL: s(an.kneeL),
    ankleR: s(an.ankleR),
    ankleL: s(an.ankleL),
    heelR: s(an.heelR),
    heelL: s(an.heelL),
    toeR: s(an.toeR),
    toeL: s(an.toeL),
  };
}

/**
 * Paint one complete 52x52 SD frame as layered 2D pixel art: far arm -> far leg -> shorts / shirt
 * -> near leg -> neck -> head / beard / eyes -> hair -> near arm, cel-shaded in three hue-shifted
 * tones and closed with a single 1px outline.
 */
export function renderSdCharacterFrame(spec: SdCharacterSpec, pose: SdPose): SdFrameRenderInfo {
  const raw = computePoseAnchors(pose, spec.metrics);
  // pre-ground on the skeleton so every joint snaps to the pixel grid in its final place
  const soleRaw = Math.max(raw.heelR.y, raw.heelL.y, raw.toeR.y, raw.toeL.y) + 1;
  const preShift = Math.round(BUF_SOLE_Y - soleRaw);
  const an = shiftAnchors(raw, 0, preShift);
  const B = acquireSdLayerBuffer();

  // the side of the body turned to the camera is drawn in front; keep near-frontal poses symmetric
  const depthDiff = an.shoulderR.z - an.shoulderL.z;
  const rightNear = depthDiff >= 0;
  const farShadow = Math.abs(Math.cos(an.yawRad)) > 0.52;
  const nearSide: 1 | -1 = rightNear ? 1 : -1;
  const farSide: 1 | -1 = rightNear ? -1 : 1;
  const armsInFront = (pose.armFront ?? 0) > 0;

  paintLegSmear(B, pose, spec.metrics, 0, preShift, spec);
  if (!armsInFront) paintArm(B, an, spec, farSide, farShadow, L_FAR_ARM);
  paintLeg(B, an, spec, farSide, farShadow);
  paintTorso(B, an, spec);
  paintLeg(B, an, spec, nearSide, false);
  paintNeck(B, an, spec);

  const head = resolveHeadBaseView(pose.headYaw);
  const tilt = pose.headTilt ?? 0;
  const nod = tilt >= 9 ? 1 : tilt <= -9 ? -1 : 0;
  const faceMood: SdFaceMood =
    pose.faceMood ?? (pose.mood === 'joy' ? 'joy' : pose.mood === 'focus' ? 'determined' : 'confident');
  const art = getHeadArt(spec, head.view, faceMood, pose.mood, nod);
  const bob = pose.bob ?? 0;
  const lagY = pose.hairLag?.y ?? (bob < 0 ? 1 : bob >= 1 || (pose.air ?? 0) > 0 ? -1 : 0);
  const lagX = pose.hairLag?.x ?? (bob >= 1 ? -1 : 0);
  const hc = ip(an.headCenter);
  stampHead(B, art, hc.x, hc.y, head.flip, lagX, lagY);

  if (armsInFront) paintArm(B, an, spec, farSide, false, L_NEAR_ARM);
  paintArm(B, an, spec, nearSide, false, L_NEAR_ARM);
  castLayerShadows(B);

  // Measure painted extents (smear streaks never ground the figure)
  let minX = BUF_W;
  let maxX = -1;
  let minY = BUF_H;
  let maxY = -1;
  for (let y = 0; y < BUF_H; y += 1) {
    for (let bx = 0; bx < BUF_W; bx += 1) {
      const layer = B.layer[y * BUF_W + bx];
      if (layer === 0) continue;
      const x = bx - BUF_PAD;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (layer !== L_SMEAR && y > maxY) maxY = y;
    }
  }

  // Grounding: lowest pixel sits on the foot line (airborne frames lifted, never clipped at the top).
  // A positive bob lifts flight-phase gait frames off the line; contact frames stay on it.
  const groundShift = SD_SPRITE_FOOT_Y - maxY;
  // v12.73 the stance depth of an elevated 3/4 view lifts the head a row or two: a tall L-tier hairdo
  // that would push its crown (or its outline) onto the cell edge flattens the camera tilt just enough
  const viewElev = pose.elev ?? 0;
  if (viewElev > 0.05 && minY + groundShift - ((pose.air ?? 0) > 0 ? 1 : 0) < 2) {
    return renderSdCharacterFrame(spec, { ...pose, elev: Math.max(0, viewElev - 0.08) });
  }
  // v12.57 the secondary motion (a stretched spine, the head trailing upward) only ever spends spare head
  // room: a figure it would push into its tier's head-room row with the authored lift is painted without it
  if ((pose.stretch ?? 0) > 0 || (pose.headBob ?? 0) < 0) {
    const roomTop = spec.metrics.tier === 'L' ? 2 : spec.metrics.tier === 'M' ? 3 : 4;
    const wantLift = Math.max(0, Math.round(pose.air ?? 0)) + resolveSdPoseLift(pose);
    if (minY + groundShift - wantLift < roomTop) {
      return renderSdCharacterFrame(spec, { ...pose, stretch: 0, headBob: Math.max(0, pose.headBob ?? 0) });
    }
  }
  // v13.0 a tall man at the top of his stride keeps his whole crown: the legs stay as they are planted and
  // the spine gives up the row or two he is short of (never more than SD_CROWN_TUCK_MAX)
  const tucked = -Math.min(0, pose.stretch ?? 0);
  const crownShort = 2 + ((pose.air ?? 0) > 0 ? 1 : 0) - (minY + groundShift);
  if (crownShort > 0 && tucked < SD_CROWN_TUCK_MAX) {
    return renderSdCharacterFrame(spec, { ...pose, stretch: -Math.min(SD_CROWN_TUCK_MAX, tucked + crownShort) });
  }
  let shiftY = groundShift - Math.max(0, Math.round(pose.air ?? 0)) - resolveSdPoseLift(pose);
  // tall hair on a jump never clips: each tier keeps its own head-room row so L < M < S still reads
  // v12.38: a 2px safe margin keeps the 1px outline itself off the cell edge
  const topMin = spec.metrics.tier === 'L' ? 2 : spec.metrics.tier === 'M' ? 3 : 4;
  const lifted = (pose.air ?? 0) > 0 || resolveSdPoseLift(pose) > 0;
  if (lifted && minY + shiftY < topMin) shiftY = topMin - minY;
  if (minY + shiftY < 1) shiftY = 1 - minY;
  // v12.38: the boots never sink under the foot line - a figure short of head room gives up its
  // lift (and at worst its top outline row) instead
  if (shiftY > groundShift) shiftY = groundShift;
  // a real jump always leaves the ground (tall L-tier hair may lose its top outline row on take-off)
  if ((pose.air ?? 0) > 0 && shiftY > groundShift - 1) shiftY = groundShift - 1;
  let shiftX = 0;
  if (minX < 2) shiftX = 2 - minX;
  else if (maxX > SD_SPRITE_CELL - 3) shiftX = SD_SPRITE_CELL - 3 - maxX;
  if (minX + shiftX < 1) shiftX = 1 - minX;

  const cells: (string | null)[] = createNullCells<string>(CELL_N);
  const hairCells = new Uint8Array(CELL_N);
  let clippedPixels = 0;
  for (let y = 0; y < BUF_H; y += 1) {
    const ty = y + shiftY;
    for (let bx = 0; bx < BUF_W; bx += 1) {
      const c = B.colorAt(y * BUF_W + bx);
      if (!c) continue;
      const tx = bx - BUF_PAD + shiftX;
      // a low swing's smear stops at the turf, it is not cut by the cell
      if (ty > SD_SPRITE_FOOT_Y && B.layer[y * BUF_W + bx] === L_SMEAR) continue;
      if (ty < 1 || ty >= SD_SPRITE_CELL - 1 || tx < 1 || tx >= SD_SPRITE_CELL - 1) {
        clippedPixels += 1;
        continue;
      }
      cells[ty * SD_SPRITE_CELL + tx] = c;
      hairCells[ty * SD_SPRITE_CELL + tx] = B.layer[y * BUF_W + bx] === L_HAIR ? 1 : 0;
    }
  }
  const cleanup = keepLargestComponent(cells, hairCells, sdKeepHairStrands);
  const g = new PixelGrid(SD_SPRITE_CELL, SD_SPRITE_CELL);
  for (let i = 0; i < CELL_N; i += 1) {
    const c = cells[i];
    if (c) g.set(i % SD_SPRITE_CELL, Math.floor(i / SD_SPRITE_CELL), c);
  }
  g.applyOuterOutline(SD_SPRITE_OUTLINE);

  return {
    grid: g,
    shiftX,
    shiftY: shiftY + preShift,
    anchors: shiftAnchors(an, shiftX, shiftY),
    clippedPixels,
    cleanup,
  };
}

// ============================================================================
// v12.38 — 25 Actions x 186 Frames (18 x 8f + 7 x 6f) — bold, wide pose tables
// ============================================================================

type GaitKey = readonly [number, number, number]; // [phase, hip, knee]

function sampleGait(keys: readonly GaitKey[], phase: number): { hip: number; knee: number } {
  const p = ((phase % 1) + 1) % 1;
  for (let i = 1; i < keys.length; i += 1) {
    if (p <= keys[i][0]) {
      const k0 = keys[i - 1];
      const k1 = keys[i];
      const s = (1 - Math.cos(((p - k0[0]) / (k1[0] - k0[0])) * Math.PI)) / 2;
      return { hip: lerp(k0[1], k1[1], s), knee: lerp(k0[2], k1[2], s) };
    }
  }
  return { hip: keys[0][1], knee: keys[0][2] };
}

/**
 * v12.38 full sprint, v12.52 opened up, v12.54 the off-ball run in behind: the front thigh driven to
 * +76deg, the back leg fully extended to -68deg and the heel tucked right under the seat on the
 * recovery (flight on f0 / f4).
 */
const SPRINT_KEYS: readonly GaitKey[] = [
  [0.0, 76, 36],
  [0.125, 42, 16],
  [0.25, 4, 24],
  [0.375, -36, 18],
  [0.5, -68, 26],
  [0.625, -40, 118],
  [0.75, 12, 140],
  [0.875, 60, 94],
  [1.0, 76, 36],
];

/** v12.38 open jog: a clear knee lift (+44deg) and a strong back kick (-40deg). */
const JOG_KEYS: readonly GaitKey[] = [
  [0.0, 44, 14],
  [0.125, 26, 26],
  [0.25, 4, 22],
  [0.375, -22, 16],
  [0.5, -40, 30],
  [0.625, -22, 92],
  [0.75, 14, 96],
  [0.875, 40, 52],
  [1.0, 44, 14],
];

/** v12.38 springy dribble: a long touch reach (+46deg) with the toe pointed onto the ball. */
const DRIBBLE_KEYS: readonly GaitKey[] = [
  [0.0, 46, 10],
  [0.125, 26, 30],
  [0.25, 0, 30],
  [0.375, -26, 22],
  [0.5, -42, 40],
  [0.625, -20, 98],
  [0.75, 18, 92],
  [0.875, 40, 40],
  [1.0, 46, 10],
];

/**
 * v12.44 knock-on sprint (치달): the ball is pushed 4-5 m ahead and chased down. v12.54 the most
 * explosive gait of all: the longest split (+78 / -70) with a long toe reach on the knock frame.
 */
const KNOCK_ON_SPRINT_KEYS: readonly GaitKey[] = [
  [0.0, 78, 38],
  [0.125, 42, 18],
  [0.25, 2, 26],
  [0.375, -38, 18],
  [0.5, -70, 28],
  [0.625, -42, 116],
  [0.75, 12, 134],
  [0.875, 60, 92],
  [1.0, 78, 38],
];

/**
 * v12.44 dribble sprint: the ball stays on the boot at pace - shorter, quicker strides than a sprint
 * with the toe touching the ball on frames 0 and 4. v12.54 quick little steps (+60 / -52) on bent knees:
 * the centre of mass stays low over the ball.
 */
const DRIBBLE_SPRINT_KEYS: readonly GaitKey[] = [
  [0.0, 60, 22],
  [0.125, 34, 32],
  [0.25, 0, 34],
  [0.375, -32, 24],
  [0.5, -52, 36],
  [0.625, -28, 108],
  [0.75, 14, 112],
  [0.875, 50, 66],
  [1.0, 60, 22],
];

/**
 * v12.54 at sprint pace the hair streams back on every frame and bounces with the stride: up on the
 * contact squash, down as the body rises into flight (the secondary motion that sells the speed).
 */
function streamSprintHair(frames: readonly SdPose[]): SdPose[] {
  return frames.map((f) => {
    const bob = f.bob ?? 0;
    return { ...f, hairLag: { x: -1, y: bob >= 1.5 ? 1 : bob < 0 ? -1 : 0 } };
  });
}

/**
 * v12.44 chase sprint: a defender running a man down - quick ground contacts, less flight (+58 / -52),
 * ready to put a foot in.
 */
const CHASE_SPRINT_KEYS: readonly GaitKey[] = [
  [0.0, 58, 30],
  [0.125, 32, 20],
  [0.25, 2, 24],
  [0.375, -30, 18],
  [0.5, -52, 26],
  [0.625, -30, 100],
  [0.75, 12, 112],
  [0.875, 48, 80],
  [1.0, 58, 30],
];

/**
 * v12.73 the longer v12.73 legs sweep further per degree of thigh swing: the gaits draw the thighs
 * this much narrower (pose.hipSwing) so the planted foot still travels what the ground covers in one
 * sim stride. The sim's stride lengths and gait phase stay untouched (1 phase unit = 1 drawn cycle).
 */
export const SD_GAIT_HIP_SCALE = 0.92;

/**
 * v12.75 the open-field runs swing wider than SD_GAIT_HIP_SCALE so their stride reads at broadcast size
 * (jog 0.92 -> 1.16, sprint 0.85 -> 1.08, knock-on 0.88 -> 1.06, chase 0.92 -> 1.12, jostle 0.92 -> 1.06).
 * Each sim stride in PITCH_STRIDE_LENGTHS was re-measured by the same ratio of planted-foot travel, so
 * the contact share of every cycle (and the foot lock) is what it was. The ball-carrying gaits
 * (dribble run / sprint) keep their swing: the dribble stride also sets the ball touch interval.
 */
export const SD_GAIT_OPEN_HIP_SCALE = {
  jog: 1.16,
  sprint: 1.08,
  knock_on_sprint: 1.06,
  chase_sprint: 1.12,
  jostle_sprint: 1.06,
} as const;

function gaitFrames(
  keys: readonly GaitKey[],
  count: number,
  opts: {
    readonly yaw: number;
    readonly headYaw: number;
    readonly pitch: number;
    readonly armGain: number;
    /** v12.38 arm swing centre: `sh = -hip * armGain + armOffset` (opposite arm to the leg). */
    readonly armOffset: number;
    readonly elbow: number;
    readonly armAb: number;
    readonly faceMood: SdFaceMood;
    readonly headTilt?: (k: number) => number;
    readonly touchToe?: number;
    readonly legAb?: number;
    /** v12.33 per-frame vertical bob over one half-cycle (flight, contact, passing, push). */
    readonly bob?: readonly number[];
    /** v12.33 shoulder counter-rotation gain against the right hip angle (clamped to +-16deg). */
    readonly torsoGain?: number;
    /** v12.73 the drawn thigh swing (pose.hipSwing, default SD_GAIT_HIP_SCALE); arms keep the full swing. */
    readonly hipScale?: number;
  },
): SdPose[] {
  const frames: SdPose[] = [];
  const hipScale = opts.hipScale ?? SD_GAIT_HIP_SCALE;
  for (let k = 0; k < count; k += 1) {
    const p = k / count;
    const r = sampleGait(keys, p);
    const l = sampleGait(keys, p + 0.5);
    const armRsh = -r.hip * opts.armGain + opts.armOffset;
    const armLsh = -l.hip * opts.armGain + opts.armOffset;
    const bob = opts.bob ? opts.bob[k % opts.bob.length] : undefined;
    const torsoYaw =
      opts.torsoGain !== undefined ? clamp((r.hip - l.hip) * 0.5 * opts.torsoGain, -16, 16) : undefined;
    const legAb = opts.legAb ?? 3;
    frames.push({
      yaw: opts.yaw,
      headYaw: opts.headYaw,
      headTilt: opts.headTilt ? opts.headTilt(k) : -2,
      pitch: opts.pitch,
      bob,
      torsoYaw,
      hipSwing: hipScale !== 1 ? hipScale : undefined,
      faceMood: opts.faceMood,
      hairLag: bob !== undefined && bob >= 1.5 ? { x: -1, y: 1 } : undefined,
      legR: {
        hip: r.hip,
        knee: r.knee,
        ab: legAb,
        toe: k === 0 && opts.touchToe !== undefined ? opts.touchToe : undefined,
      },
      legL: {
        hip: l.hip,
        knee: l.knee,
        ab: legAb,
        toe: k === count / 2 && opts.touchToe !== undefined ? opts.touchToe : undefined,
      },
      armR: { sh: armRsh, el: opts.elbow + Math.max(0, armRsh) * 0.25, ab: opts.armAb },
      armL: { sh: armLsh, el: opts.elbow + Math.max(0, armLsh) * 0.25, ab: opts.armAb },
    });
  }
  return frames;
}

const SIDE_BIAS = 25;

/** Marseille turn: sole drag-back, then a smooth 8-direction 360deg pirouette with arms flung wide. */
function spinFrames(): SdPose[] {
  const frames: SdPose[] = [];
  for (let k = 0; k < 8; k += 1) {
    const yaw = (((-45 * k) % 360) + 360) % 360;
    // Side frames (0 & 4) bias the face slightly toward the camera so a profile eye reads
    const headYaw = k === 0 ? SIDE_BIAS : k === 4 ? 180 - SIDE_BIAS : yaw;
    const even = k % 2 === 0;
    frames.push({
      yaw,
      headYaw,
      headTilt: 4,
      pitch: 9,
      roll: even ? 4 : -4,
      bob: k === 0 ? -0.8 : k === 3 || k === 5 ? 0.6 : undefined,
      faceMood: 'determined',
      hairLag: { x: even ? -1 : 1, y: k % 4 === 1 ? -1 : 0 },
      legR:
        k === 0
          ? { hip: 26, knee: 64, ab: 10, toe: 150 }
          : even
            ? { hip: 20, knee: 34, ab: 12 }
            : { hip: -10, knee: 48, ab: 14 },
      legL: even ? { hip: -14, knee: 26, ab: 12 } : { hip: 14, knee: 24, ab: 10 },
      armR: { sh: even ? 34 : 18, el: 30, ab: 66 },
      armL: { sh: even ? 16 : 34, el: 28, ab: 62 },
    });
  }
  return frames;
}

// ============================================================================
// v12.45 keyframe tweening: Catmull-Rom on every joint / spine / head / hair channel
// ============================================================================

function crSpline(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Optional channel: interpolated when either neighbour has it (missing -> `dflt`), else undefined. */
function crOpt(
  a: number | undefined,
  b: number | undefined,
  c: number | undefined,
  d: number | undefined,
  t: number,
  dflt: number,
): number | undefined {
  if (b === undefined && c === undefined) return undefined;
  const bb = b ?? dflt;
  const cc = c ?? dflt;
  return crSpline(a ?? bb, bb, cc, d ?? cc, t);
}

/** Channel with no neutral value (toe, headAngle): interpolated only when both keys define it. */
function crBoth(
  a: number | undefined,
  b: number | undefined,
  c: number | undefined,
  d: number | undefined,
  t: number,
): number | undefined {
  if (b === undefined || c === undefined) return t < 0.5 ? b : c;
  return crSpline(a ?? b, b, c, d ?? c, t);
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

function tweenLeg(a: SdLegPose, b: SdLegPose, c: SdLegPose, d: SdLegPose, t: number): SdLegPose {
  const toe = b.toe !== undefined && c.toe !== undefined ? crSpline(a.toe ?? b.toe, b.toe, c.toe, d.toe ?? c.toe, t) : undefined;
  return {
    hip: r1(crSpline(a.hip, b.hip, c.hip, d.hip, t)),
    knee: r1(Math.max(0, crSpline(a.knee, b.knee, c.knee, d.knee, t))),
    ab: crOpt(a.ab, b.ab, c.ab, d.ab, t, 3),
    toe: toe !== undefined ? r1(toe) : undefined,
  };
}

function tweenArm(a: SdArmPose, b: SdArmPose, c: SdArmPose, d: SdArmPose, t: number): SdArmPose {
  return {
    sh: r1(crSpline(a.sh, b.sh, c.sh, d.sh, t)),
    el: r1(Math.max(0, crSpline(a.el, b.el, c.el, d.el, t))),
    ab: crOpt(a.ab, b.ab, c.ab, d.ab, t, 14),
    ...(b.reach !== undefined || c.reach !== undefined
      ? { reach: Math.max(1, crOpt(a.reach, b.reach, c.reach, d.reach, t, 1) ?? 1) }
      : {}),
  };
}

/** v12.45 one in-between pose at `t` (0..1) from key b to key c, with a / d as the spline neighbours. */
export function tweenSdPose(a: SdPose, b: SdPose, c: SdPose, d: SdPose, t: number): SdPose {
  const near = t < 0.5 ? b : c;
  const hb = b.hairLag ?? { x: 0, y: 0 };
  const hc = c.hairLag ?? { x: 0, y: 0 };
  const hairLag =
    b.hairLag || c.hairLag
      ? { x: Math.round(lerp(hb.x, hc.x, t)), y: Math.round(lerp(hb.y, hc.y, t)) }
      : undefined;
  const air = crOpt(a.air, b.air, c.air, d.air, t, 0);
  return {
    yaw: r1(crSpline(a.yaw, b.yaw, c.yaw, d.yaw, t)),
    headYaw: r1(crSpline(a.headYaw, b.headYaw, c.headYaw, d.headYaw, t)),
    headTilt: crOpt(a.headTilt, b.headTilt, c.headTilt, d.headTilt, t, 0),
    pitch: r1(crSpline(a.pitch, b.pitch, c.pitch, d.pitch, t)),
    headAngle: crBoth(a.headAngle, b.headAngle, c.headAngle, d.headAngle, t),
    armFront: b.armFront !== undefined || c.armFront !== undefined ? Math.max(b.armFront ?? 0, c.armFront ?? 0) : undefined,
    armReach: crOpt(a.armReach, b.armReach, c.armReach, d.armReach, t, 1),
    roll: crOpt(a.roll, b.roll, c.roll, d.roll, t, 0),
    dx: crOpt(a.dx, b.dx, c.dx, d.dx, t, 0),
    air: air !== undefined ? Math.max(0, r1(air)) : undefined,
    bob: crOpt(a.bob, b.bob, c.bob, d.bob, t, 0),
    torsoYaw: crOpt(a.torsoYaw, b.torsoYaw, c.torsoYaw, d.torsoYaw, t, 0),
    hipSwing: crOpt(a.hipSwing, b.hipSwing, c.hipSwing, d.hipSwing, t, 1),
    legR: tweenLeg(a.legR, b.legR, c.legR, d.legR, t),
    legL: tweenLeg(a.legL, b.legL, c.legL, d.legL, t),
    armR: tweenArm(a.armR, b.armR, c.armR, d.armR, t),
    armL: tweenArm(a.armL, b.armL, c.armL, d.armL, t),
    mood: near.mood,
    faceMood: b.faceMood ?? c.faceMood,
    hairLag,
  };
}

/**
 * v12.45 build an n-frame strip from sparse keys ([frame, pose]): keyed frames are kept exactly
 * (strike / contact / apex poses never get smoothed away) and the frames between them are
 * Catmull-Rom in-betweens. Loops wrap the spline across the seam.
 */
export function sdFramesFromKeys(n: number, keys: readonly (readonly [number, SdPose])[], loop: boolean): SdPose[] {
  const out: SdPose[] = [];
  const kn = keys.length;
  for (let f = 0; f < n; f += 1) {
    let hit = -1;
    for (let i = 0; i < kn; i += 1) if (keys[i][0] === f) hit = i;
    if (hit >= 0) {
      out.push(keys[hit][1]);
      continue;
    }
    let bi = -1;
    for (let i = 0; i < kn; i += 1) if (keys[i][0] < f) bi = i;
    let ci = bi + 1;
    let bF: number;
    let cF: number;
    if (loop) {
      if (bi < 0) bi = kn - 1;
      if (ci >= kn) ci = 0;
      bF = keys[bi][0] > f ? keys[bi][0] - n : keys[bi][0];
      cF = keys[ci][0] < f ? keys[ci][0] + n : keys[ci][0];
    } else {
      if (bi < 0) bi = 0;
      if (ci >= kn) ci = kn - 1;
      bF = keys[bi][0];
      cF = keys[ci][0];
    }
    const ai = loop ? (bi - 1 + kn) % kn : Math.max(0, bi - 1);
    const di = loop ? (ci + 1) % kn : Math.min(kn - 1, ci + 1);
    const t = cF === bF ? 0 : (f - bF) / (cF - bF);
    out.push(tweenSdPose(keys[ai][1], keys[bi][1], keys[ci][1], keys[di][1], t));
  }
  return out;
}

/**
 * v12.45 existing hand-made strips upgraded to 8-10 frames: one spline in-between is inserted after
 * each listed key (the hand-made keys stay exactly as they were). Per-frame tables authored on key
 * indices (FX cues, screen lift, face moods) are remapped through `sdKeyToFrame` / `sdFrameToKey`.
 */
export const SD_KEY_INBETWEENS: Readonly<Partial<Record<PitchSpriteAction, readonly number[]>>> = {
  idle: [1, 4],
  shield_scan: [1, 4],
  gk_ready: [1, 4],
  gk_dive: [0, 6],
  gk_sweep_clear: [0, 3],
  receive_trap: [1, 3],
  chest_trap: [1, 3],
  dribble_cut: [0, 2],
  sole_roll_turn: [0, 2],
  backheel_pass: [1, 4],
  first_time_flick: [1, 3],
  dummy_leave: [1, 4],
  chip_dink: [1, 3],
  diving_tap_in: [0, 4],
  knockdown_header: [0, 4],
  // v13.0 every gait doubled (8 -> 16 poses a stride, the burst 10 -> 20): a jog showed ten poses a second,
  // so the planted boot rode along with the body between two of them
  sprint: [0, 1, 2, 3, 4, 5, 6, 7],
  jog: [0, 1, 2, 3, 4, 5, 6, 7],
  dribble_run: [0, 1, 2, 3, 4, 5, 6, 7],
  knock_on_sprint: [0, 1, 2, 3, 4, 5, 6, 7],
  dribble_sprint: [0, 1, 2, 3, 4, 5, 6, 7],
  chase_sprint: [0, 1, 2, 3, 4, 5, 6, 7],
  jostle_sprint: [0, 1, 2, 3, 4, 5, 6, 7],
  walk_scan: [0, 1, 2, 3, 4, 5, 6, 7],
  tempo_stride: [0, 1, 2, 3, 4, 5, 6, 7],
  dribble_slow_stalk: [0, 1, 2, 3, 4, 5, 6, 7],
  stop_and_go_burst: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  decel_plant_cut: [0, 1, 2, 3, 4, 5, 6, 7],
  backpedal_track: [0, 1, 2, 3, 4, 5, 6, 7],
  jockey_defend: [0, 1, 2, 3, 4, 5, 6, 7],
  gk_sidestep_shuffle: [0, 1, 2, 3, 4, 5, 6, 7],
  gk_sprint_rush: [0, 1, 2, 3, 4, 5, 6, 7],
  gk_backpedal_track: [0, 1, 2, 3, 4, 5, 6, 7],
  gk_hold_walk_cradle: [0, 1, 2, 3, 4, 5, 6, 7],
  gk_hold_jog_scan: [0, 1, 2, 3, 4, 5, 6, 7],
};

/** v13.0 a gait whose every key has its in-between (its strip wraps round). */
function isSdDoubledGait(action: PitchSpriteAction): boolean {
  return SD_LOOP_ACTIONS.has(action) && (SD_KEY_INBETWEENS[action]?.length ?? 0) >= 8;
}

/** New local frame of hand-made key `key` once the in-betweens are inserted. */
export function sdKeyToFrame(action: PitchSpriteAction, key: number): number {
  const ins = SD_KEY_INBETWEENS[action];
  if (!ins) return key;
  let n = key;
  for (const k of ins) if (k < key) n += 1;
  return n;
}

/** Hand-made key a local frame belongs to (an in-between maps to the key before it). */
export function sdFrameToKey(action: PitchSpriteAction, frame: number): number {
  const ins = SD_KEY_INBETWEENS[action];
  if (!ins) return frame;
  let f = 0;
  for (let k = 0; k < 64; k += 1) {
    if (f >= frame) return k;
    f += 1;
    if (ins.includes(k)) {
      if (f >= frame) return k;
      f += 1;
    }
  }
  return frame;
}

function insertKeyInbetweens(keys: readonly SdPose[], after: readonly number[], loop: boolean): SdPose[] {
  const n = keys.length;
  const at = (i: number): SdPose => (loop ? keys[((i % n) + n) % n] : keys[Math.max(0, Math.min(n - 1, i))]);
  const out: SdPose[] = [];
  for (let k = 0; k < n; k += 1) {
    out.push(keys[k]);
    if (after.includes(k)) out.push(tweenSdPose(at(k - 1), at(k), at(k + 1), at(k + 2), 0.5));
  }
  return out;
}

/** Compact authoring for the v12.45 strips: legs [hip, knee, ab?, toe?], arms [sh, el, ab?, reach?]. */
export interface SdKeySpec {
  readonly y?: number;
  readonly hy?: number;
  readonly ht?: number;
  readonly p: number;
  readonly r?: number;
  readonly dx?: number;
  readonly air?: number;
  readonly bob?: number;
  readonly tw?: number;
  readonly fm?: SdFaceMood;
  readonly hl?: readonly [number, number];
  readonly ha?: number;
  readonly af?: number;
  /** v12.75 armReach */
  readonly rch?: number;
  readonly R: readonly number[];
  readonly L: readonly number[];
  readonly aR: readonly number[];
  readonly aL: readonly number[];
  readonly sm?: { readonly leg: 'R' | 'L'; readonly hip: number; readonly knee: number };
}

function K(o: SdKeySpec): SdPose {
  return {
    yaw: o.y ?? 26,
    headYaw: o.hy ?? (o.y !== undefined ? o.y + 24 : 52),
    headTilt: o.ht ?? 4,
    pitch: o.p,
    roll: o.r,
    dx: o.dx,
    air: o.air,
    bob: o.bob,
    torsoYaw: o.tw,
    faceMood: o.fm ?? 'determined',
    hairLag: o.hl ? { x: o.hl[0], y: o.hl[1] } : undefined,
    headAngle: o.ha,
    armFront: o.af,
    armReach: o.rch,
    smear: o.sm,
    legR: { hip: o.R[0], knee: o.R[1], ab: o.R[2], toe: o.R[3] },
    legL: { hip: o.L[0], knee: o.L[1], ab: o.L[2], toe: o.L[3] },
    armR: { sh: o.aR[0], el: o.aR[1], ab: o.aR[2], ...(o.aR[3] !== undefined ? { reach: o.aR[3] } : {}) },
    armL: { sh: o.aL[0], el: o.aL[1], ab: o.aL[2], ...(o.aL[3] !== undefined ? { reach: o.aL[3] } : {}) },
  };
}

/** Normalise yaw into [0, 360) after a turn was authored as a continuous (possibly negative) sweep. */
function wrapYaw(poses: SdPose[]): SdPose[] {
  return poses.map((p) => ({
    ...p,
    yaw: ((p.yaw % 360) + 360) % 360,
    headYaw: ((p.headYaw % 360) + 360) % 360,
  }));
}

// v12.45 pace gaits (all distance-synced 1:1 with the stride table)
/** Walking scan: relaxed steps (+34 / -30), no flight. */
const WALK_SCAN_KEYS: readonly GaitKey[] = [
  [0.0, 34, 8],
  [0.125, 20, 14],
  [0.25, 2, 12],
  [0.375, -14, 10],
  [0.5, -30, 18],
  [0.625, -14, 52],
  [0.75, 12, 56],
  [0.875, 28, 28],
  [1.0, 34, 8],
];
/** Tempo stride: the long cruising stride between a jog and a sprint (+54 / -50). */
const TEMPO_STRIDE_KEYS: readonly GaitKey[] = [
  [0.0, 54, 26],
  [0.125, 30, 20],
  [0.25, 2, 24],
  [0.375, -28, 18],
  [0.5, -50, 28],
  [0.625, -28, 102],
  [0.75, 12, 116],
  [0.875, 46, 72],
  [1.0, 54, 26],
];
/** Slow stalking dribble: crouched, short probing touches (+32 / -26). */
const STALK_KEYS: readonly GaitKey[] = [
  [0.0, 32, 20],
  [0.125, 20, 34],
  [0.25, 4, 36],
  [0.375, -14, 30],
  [0.5, -26, 40],
  [0.625, -12, 76],
  [0.75, 12, 70],
  [0.875, 28, 40],
  [1.0, 32, 20],
];
/** Stop-and-go burst: explosive first steps from a standstill, deep drive (+66 / -62). */
const BURST_KEYS: readonly GaitKey[] = [
  [0.0, 66, 54],
  [0.125, 40, 28],
  [0.25, 6, 30],
  [0.375, -36, 22],
  [0.5, -62, 30],
  [0.625, -40, 112],
  [0.75, 10, 132],
  [0.875, 54, 98],
  [1.0, 66, 54],
];
/**
 * v12.57 the looping strips (gaits, idles, stances): the overlapping-action pass wraps their seam.
 * Mirrors the loop flags of the timing table in pitchPixelSprites (a test keeps the two in step).
 */
export const SD_LOOP_ACTIONS: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'idle', 'jog', 'sprint', 'dribble_run', 'shield_scan', 'jockey_defend', 'gk_ready', 'celebrate',
  'knock_on_sprint', 'dribble_sprint', 'chase_sprint', 'gk_sidestep_shuffle', 'walk_scan', 'tempo_stride',
  'dribble_slow_stalk', 'stop_and_go_burst', 'decel_plant_cut', 'backpedal_track', 'gk_hold_scan',
  'set_piece_screen_block', 'jostle_sprint', 'gk_sprint_rush', 'gk_backpedal_track', 'gk_hold_walk_cradle',
  'gk_foot_sole_bait', 'gk_smother_hold_ground', 'gk_hold_bounce', 'gk_hold_jog_scan', 'side_shuffle_hop',
  'call_for_ball', 'duel_clash', 'skill_spin', 'skill_stepover',
  // v12.85+ the celebration runs
  'celebrate_fist_pump', 'celebrate_airplane', 'celebrate_point_sky', 'celebrate_teammate_clap',
  // v13.0 the solved gaits, the runs of the second library
  ...V13_GAITS,
  'story_run_to_fans', 'story_badge_kiss', 'story_injury_limp',
]);

/** Height (screen px, + = down) the head would ride at from the body alone: the lift of a jump / flight
 * phase raises it, the landing squash sinks it. */
function sdBodyHeadHeight(p: SdPose): number {
  return -(Math.max(0, p.air ?? 0) + resolveSdPoseLift(p)) - Math.min(0, p.bob ?? 0);
}

/** v12.57 largest spine pitch (deg) that still takes the follow-through: laid-out bodies (dives, slides,
 * scissors) keep their authored neck and face exactly. */
export const SD_OVERLAP_MAX_PITCH = 32;

/**
 * v12.74 silhouette amplification: how far each action family's authored poses are pushed away from
 * the straight standing pose (hip / knee / shoulder angles, limb spread, spine lean and roll, torso
 * twist, pelvis shift), so every family reads apart as a flat black shape at 1:1 broadcast size.
 * Locomotion gaits never scale their legs here (their hip swing is foot-locked to the sim stride).
 */
export interface SdAmplifyGains {
  readonly leg: number;
  readonly knee: number;
  readonly arm: number;
  readonly spread: number;
  readonly lean: number;
  readonly twist: number;
  /**
   * Side-strip yaw factor (< 1 turns the three-quarter strip toward a truer profile, where forward /
   * back swings of the limbs read at full length instead of being foreshortened toward the camera).
   * Only applied when every frame of the strip faces right within 0..60 deg (spins keep their sweep).
   */
  readonly profile?: number;
  /**
   * Front / back arm scissor (default 1): the difference between the two shoulder swings is widened by
   * this much. In the side strip a sideways spread (`ab`) points into the camera and reads as a stub, a
   * forward / back split reads at full arm length.
   */
  readonly split?: number;
  /**
   * Elbow bend factor (default 1) for an arm swung clear of the body (|shoulder| >= 35 deg): < 1 opens
   * the elbow so the counter-swing arm reaches out of the body outline instead of folding back into it.
   */
  readonly elbow?: number;
  /**
   * Arm abduction factor on a side-on strip (default 1): a sideways spread points the arm into the
   * camera there and folds it onto the torso, so most of it is taken out and the swing reads in profile.
   */
  readonly sideArmAb?: number;
}
const AMP_SKILL: SdAmplifyGains = { leg: 1.3, knee: 1.18, arm: 1.36, spread: 1.04, lean: 1.34, twist: 1.36, profile: 0.78, split: 1.6, elbow: 0.62, sideArmAb: 0.5 };
const AMP_TRAP: SdAmplifyGains = { leg: 1.36, knee: 1.22, arm: 1.4, spread: 0.8, lean: 1.36, twist: 1.3, profile: 0.72, split: 1.55, elbow: 0.62, sideArmAb: 0.5 };
const AMP_TEAMPLAY: SdAmplifyGains = { leg: 1.24, knee: 1.14, arm: 1.32, spread: 1.0, lean: 1.28, twist: 1.3, profile: 0.78, split: 1.8, elbow: 0.62, sideArmAb: 0.5 };
const AMP_SHOT: SdAmplifyGains = { leg: 1.18, knee: 1.1, arm: 1.3, spread: 1.0, lean: 1.24, twist: 1.24, profile: 0.8, split: 1.9, elbow: 0.55, sideArmAb: 0.5 };
const AMP_DEFENCE: SdAmplifyGains = { leg: 1.24, knee: 1.12, arm: 1.32, spread: 1.0, lean: 1.26, twist: 1.24, profile: 0.8, split: 1.55, elbow: 0.7, sideArmAb: 0.5 };
const AMP_KEEPER: SdAmplifyGains = { leg: 1.08, knee: 1.04, arm: 1.14, spread: 1.2, lean: 1.12, twist: 1.1 };
const AMP_CELEBRATE: SdAmplifyGains = { leg: 1.14, knee: 1.08, arm: 1.36, spread: 1.36, lean: 1.24, twist: 1.24, profile: 0.82, elbow: 0.7 };
/** Gaits: arms, lean and twist only (legs stay on the foot-locked stride). */
/** v12.85 the headed finishes / clearances: the header_jump gains (the neck and arms, not the legs). */
const AMP_HEADER: SdAmplifyGains = { ...AMP_SHOT, leg: 1.1, knee: 1.06, arm: 1.2, lean: 1, twist: 1, split: 1.3, sideArmAb: 0.8 };
/**
 * v13.0 the second library is written at (nearly) its final angles: only the legs a touch longer, and in
 * a side strip the arms out of the camera's line into a front / back split that reads in profile. The
 * bodies laid out along the turf or upside down keep exactly what was written.
 */
const AMP_V13_TOUCH: SdAmplifyGains = { leg: 1.2, knee: 1.1, arm: 1.16, spread: 0.92, lean: 1.22, twist: 1.2, profile: 0.7, split: 1.55, elbow: 0.62, sideArmAb: 0.42 };
const AMP_V13_STRIKE: SdAmplifyGains = { leg: 1.08, knee: 1.03, arm: 1.12, spread: 0.96, lean: 1.14, twist: 1.12, profile: 0.76, split: 1.4, elbow: 0.7, sideArmAb: 0.42 };
const AMP_V13_DEFEND: SdAmplifyGains = { leg: 1.12, knee: 1.05, arm: 1.12, spread: 1, lean: 1.14, twist: 1.1, profile: 0.78, split: 1.35, elbow: 0.78, sideArmAb: 0.5 };
const V13_KEEP_AS_WRITTEN: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'trap_sliding_toe_rescue', 'pass_slide_cross_byline', 'shot_diving_volley', 'shot_overhead_fall_back',
  'shot_diving_header_low', 'shot_bundle_chest_in', 'shot_header_power_neck', 'def_recovery_slide_long',
  'def_block_hands_behind', 'def_block_full_body', 'def_high_jump_cross_cut', 'def_scramble_up_rush',
  'def_slide_hook_sweep', 'throw_in_quick_release', 'throw_in_runup_hurl',
]);
function amplifyV13(ids: readonly PitchSpriteAction[], gains: SdAmplifyGains): Partial<Record<PitchSpriteAction, SdAmplifyGains>> {
  const out: Partial<Record<PitchSpriteAction, SdAmplifyGains>> = {};
  for (const id of ids) if (!V13_KEEP_AS_WRITTEN.has(id) && !isV13Gesture(id)) out[id] = gains;
  return out;
}
const AMP_GAIT: SdAmplifyGains = { leg: 1, knee: 1, arm: 1.12, spread: 1.0, lean: 1.14, twist: 1.3, split: 1.3 };

export const SD_ACTION_AMPLIFY: Readonly<Partial<Record<PitchSpriteAction, SdAmplifyGains>>> = {
  // running, chasing, duels
  jog: AMP_GAIT,
  knock_on_sprint: AMP_GAIT,
  jostle_sprint: { ...AMP_GAIT, arm: 1.3, spread: 1.4, lean: 1.3, twist: 1.5 },
  // ball mastery and skills
  skill_feint: AMP_SKILL,
  skill_elastico: AMP_SKILL,
  skill_croqueta: AMP_SKILL,
  skill_spin: AMP_SKILL,
  skill_cruyff: AMP_SKILL,
  skill_stepover: { ...AMP_SKILL, lean: 1.24 },
  skill_nutmeg: AMP_SKILL,
  skill_sombrero: AMP_SKILL,
  skill_v_drag: AMP_SKILL,
  skill_berbatov_turn: AMP_SKILL,
  skill_mcgeady_spin: AMP_SKILL,
  skill_ronaldo_chop: AMP_SKILL,
  skill_scoop_turn: AMP_SKILL,
  skill_fake_shot_stop: AMP_SKILL,
  mastery_magnet_touch: AMP_SKILL,
  mastery_shoulder_drop: AMP_SKILL,
  mastery_slalom_shift: AMP_SKILL,
  mastery_tackle_hurdle: AMP_SKILL,
  mastery_hip_shield_roll: AMP_SKILL,
  mastery_low_burst_cut: AMP_SKILL,
  mastery_sole_drag_shuffle: AMP_SKILL,
  mastery_rhythm_stepover: AMP_SKILL,
  escape_outside_hook: AMP_SKILL,
  escape_sole_pivot_turn: AMP_SKILL,
  escape_la_pausa: AMP_SKILL,
  escape_spin_turn: AMP_SKILL,
  // v12.76 the ways out of the press read as boldly as the v12.59 turns; the bump as the jostle; the skid
  // as a defender's effort body
  escape_body_feint: AMP_SKILL,
  escape_deep_shield: AMP_SKILL,
  escape_reverse_touch: AMP_SKILL,
  escape_hop_pivot_trap: AMP_SKILL,
  escape_chip_over_tackle: AMP_SKILL,
  escape_pass_fake: AMP_SKILL,
  escape_burst_accel: AMP_SKILL,
  // v12.85 the motion library, by family
  trap_back_to_goal_hold: AMP_TRAP,
  trap_half_turn_open: AMP_TRAP,
  trap_berbatov_cushion: AMP_TRAP,
  trap_step_across_screen: AMP_TRAP,
  trap_drop_shoulder_receive: AMP_TRAP,
  trap_wedge_bounce: AMP_TRAP,
  trap_stride_push_on: AMP_TRAP,
  line_ride_cut_in: AMP_SKILL,
  byline_drag_back: AMP_SKILL,
  sole_roll_split: AMP_SKILL,
  stutter_step_freeze: AMP_SKILL,
  body_swerve_lean: AMP_SKILL,
  winger_cut_inside: AMP_SKILL,
  head_up_scan_carry: AMP_SKILL,
  fake_cross_chop: AMP_SKILL,
  post_up_hold: AMP_SKILL,
  post_spin_off_shoulder: AMP_SKILL,
  post_layoff_one_touch: AMP_SKILL,
  shield_arm_bar_run: AMP_SKILL,
  shield_seal_line: AMP_SKILL,
  shot_finesse_curl: AMP_SHOT,
  shot_trivela_outside: AMP_SHOT,
  shot_knuckle_stab: AMP_SHOT,
  shot_chip_scoop: AMP_SHOT,
  shot_low_drive_laces: AMP_SHOT,
  shot_toe_poke: AMP_SHOT,
  shot_side_foot_place: AMP_SHOT,
  shot_cutback_sweep: AMP_SHOT,
  shot_half_volley: AMP_SHOT,
  shot_side_volley: AMP_SHOT,
  shot_header_downward: AMP_HEADER,
  shot_glancing_header: AMP_HEADER,
  shot_stretch_slide_finish: AMP_SHOT,
  shot_power_laces: AMP_SHOT,
  pass_early_cross: AMP_TEAMPLAY,
  pass_whipped_inswing: AMP_TEAMPLAY,
  pass_cutback_pull: AMP_TEAMPLAY,
  pass_driven_diagonal: AMP_TEAMPLAY,
  pass_lofted_long: AMP_TEAMPLAY,
  pass_first_time_side: AMP_TEAMPLAY,
  pass_low_driven_cross: AMP_TEAMPLAY,
  clearance_hoof_volley: AMP_TEAMPLAY,
  standing_poke_tackle: AMP_DEFENCE,
  standing_block_tackle: AMP_DEFENCE,
  clearance_header_power: AMP_HEADER,
  recovery_hook_tackle: AMP_DEFENCE,
  block_sideon_brace: AMP_DEFENCE,
  gk_fingertip_post: AMP_KEEPER,
  gk_strong_parry: AMP_KEEPER,
  gk_reflex_block: AMP_KEEPER,
  gk_starfish_jump: AMP_KEEPER,
  gk_double_punch: AMP_KEEPER,
  // v12.85+ the scorer's runs and the team-mates' claps (the standing gestures keep their authored size)
  celebrate_fist_pump: AMP_CELEBRATE,
  celebrate_airplane: AMP_CELEBRATE,
  celebrate_point_sky: AMP_CELEBRATE,
  celebrate_teammate_clap: AMP_CELEBRATE,
  shoulder_bump_impact: { ...AMP_GAIT, arm: 1.3, spread: 1.4, lean: 1.3, twist: 1.5 },
  turn_hook_inside_out: AMP_SKILL,
  turn_sole_drag_spin: AMP_SKILL,
  turn_infront_lift: AMP_SKILL,
  dribble_cut: AMP_SKILL,
  sole_roll_turn: AMP_SKILL,
  // first touch / trapping
  receive_trap: AMP_TRAP,
  chest_trap: { ...AMP_TRAP, lean: 1.26 },
  trap_directional_inside: AMP_TRAP,
  trap_outside_speed: { ...AMP_TRAP, leg: 1, knee: 1, lean: 1.2, split: 1.2 },
  trap_sole_kill: AMP_TRAP,
  trap_thigh: AMP_TRAP,
  trap_aerial_dead_kill: AMP_TRAP,
  trap_header_cushion: AMP_TRAP,
  side_trap_cushion: AMP_TRAP,
  // team play
  pass_kick: AMP_TEAMPLAY,
  backheel_pass: AMP_TEAMPLAY,
  first_time_flick: AMP_TEAMPLAY,
  dummy_leave: AMP_TRAP,
  chip_dink: AMP_TEAMPLAY,
  // the cushioning header reads by its arms out for balance: they keep their authored reach
  knockdown_header: { leg: 1.24, knee: 1.14, arm: 1, spread: 1, lean: 1.28, twist: 1.3 },
  pass_trivela: AMP_TEAMPLAY,
  pass_rabona: AMP_TEAMPLAY,
  pass_sliding_save: AMP_TEAMPLAY,
  near_post_flick_header: AMP_TEAMPLAY,
  chest_layoff_drop: AMP_TEAMPLAY,
  scoop_chip_through: AMP_TEAMPLAY,
  outside_boot_through: AMP_TEAMPLAY,
  no_look_disguise_pass: AMP_TEAMPLAY,
  faked_shot_cutback: AMP_TEAMPLAY,
  give_and_go_spin: AMP_TEAMPLAY,
  // shooting
  power_kick: AMP_SHOT,
  volley_kick: { ...AMP_SHOT, lean: 1.1 },
  // the leap already snaps the spine through the ball: its lean stays as authored so it never teleports
  header_jump: { ...AMP_SHOT, leg: 1.1, knee: 1.06, arm: 1.2, lean: 1, twist: 1, split: 1.3, sideArmAb: 0.8 },
  diving_tap_in: AMP_SHOT,
  shot_scissors_volley: AMP_SHOT,
  shot_bicycle_kick: { ...AMP_SHOT, leg: 1.06, knee: 1.04 },
  shot_diving_header: AMP_SHOT,
  // defending
  slide_tackle: AMP_DEFENCE,
  block_lunge: AMP_DEFENCE,
  wall_jump_block: AMP_DEFENCE,
  // keeper
  gk_dive: AMP_KEEPER,
  gk_dive_catch: AMP_KEEPER,
  gk_mid_catch: AMP_KEEPER,
  gk_high_claim: AMP_KEEPER,
  gk_punch_clear: AMP_KEEPER,
  gk_low_collapse_save: AMP_KEEPER,
  gk_tip_over_bar: AMP_KEEPER,
  gk_one_v_one_spread: AMP_KEEPER,
  // celebrations
  celebrate: AMP_CELEBRATE,
  celebrate_knee_slide: AMP_CELEBRATE,
  // v13.0 the second library (its keeper and its gestures keep their authored size)
  ...amplifyV13(V13_FIRST_TOUCH_IDS, AMP_V13_TOUCH),
  ...amplifyV13(V13_DRIBBLE_IDS, AMP_V13_TOUCH),
  ...amplifyV13(V13_PASS_IDS, AMP_V13_STRIKE),
  ...amplifyV13(V13_SHOT_IDS, AMP_V13_STRIKE),
  ...amplifyV13(V13_DEFEND_IDS, AMP_V13_DEFEND),
};

const clampAngle = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** One pose pushed away from the straight standing pose by the family gains (pure, deterministic). */
export function amplifySdPose(p: SdPose, g: SdAmplifyGains, sideOn = false): SdPose {
  const leg = (l: SdLegPose): SdLegPose => ({
    ...l,
    hip: clampAngle(l.hip * g.leg, -120, 130),
    knee: clampAngle(l.knee * g.knee, 0, 150),
    ab: l.ab !== undefined ? clampAngle(l.ab * g.spread, -60, 80) : undefined,
  });
  const split = g.split ?? 1;
  const mid = (p.armR.sh + p.armL.sh) / 2;
  const half = (p.armR.sh - p.armL.sh) / 2;
  // below the shoulder the swing opens out towards the horizontal (its widest read); an arm already up
  // opens only half as much towards overhead, so a raised arm never folds back behind the head
  const midAmp =
    Math.abs(mid) <= 90
      ? Math.sign(mid) * Math.min(Math.abs(mid) * g.arm, Math.max(Math.abs(mid), 104))
      : Math.sign(mid) * Math.min(Math.abs(mid) + (Math.abs(mid) - 90) * (g.arm - 1) * 0.5, Math.max(Math.abs(mid), 176));
  const elbow = g.elbow ?? 1;
  const armAb = (sideOn ? (g.sideArmAb ?? 1) : 1) * g.spread;
  const arm = (a: SdArmPose, side: 1 | -1): SdArmPose => {
    // an arm opens out to at most 110 deg off the hang (its widest read) unless it was authored higher
    const reach = Math.max(Math.abs(a.sh), 110);
    const sh = clampAngle(midAmp + side * half * split, -reach, reach);
    return {
      ...a,
      sh,
      el: elbow !== 1 && Math.abs(sh) >= 35 ? Math.max(8, a.el * elbow) : a.el,
      // v12.75 the spread stops at the horizontal (88deg): past it the arm only tips down again
      ab: a.ab !== undefined ? clampAngle(a.ab * armAb, -40, Math.max(88, a.ab)) : undefined,
    };
  };
  return {
    ...p,
    pitch: clampAngle(p.pitch * g.lean, -60, 80),
    roll: p.roll !== undefined ? clampAngle(p.roll * g.lean, -40, 40) : undefined,
    torsoYaw: p.torsoYaw !== undefined ? clampAngle(p.torsoYaw * g.twist, -40, 40) : undefined,
    dx: p.dx !== undefined ? p.dx * g.twist : undefined,
    legR: g.leg === 1 && g.knee === 1 ? p.legR : leg(p.legR),
    legL: g.leg === 1 && g.knee === 1 ? p.legL : leg(p.legL),
    armR: arm(p.armR, 1),
    armL: arm(p.armL, -1),
  };
}

/**
 * v12.57 overlapping action (the head trails, the spine stretches): from each frame's change of body
 * height against the frame before, the head lags a pixel behind it (the neck stretches as the body drops
 * away under it, tucks as the body rises into it), and a fast rise (a take-off, a gait's push-off) adds a
 * pixel of spine. Authored `headBob` / `stretch` win; a frame with no height change is left as it was.
 */
export function applySdOverlappingAction(poses: readonly SdPose[], loop: boolean): SdPose[] {
  const n = poses.length;
  const out: SdPose[] = [];
  for (let i = 0; i < n; i += 1) {
    const p = poses[i];
    const prev = i > 0 ? poses[i - 1] : loop ? poses[n - 1] : null;
    if (!prev || Math.abs(p.pitch) > SD_OVERLAP_MAX_PITCH || p.headAngle !== undefined) {
      out.push(p);
      continue;
    }
    const dH = sdBodyHeadHeight(p) - sdBodyHeadHeight(prev);
    const headBob = p.headBob ?? (dH >= 1.5 ? -1 : dH <= -1.5 ? 1 : 0);
    const stretch = p.stretch ?? (dH <= -2.5 ? 1 : 0);
    out.push(headBob !== 0 || stretch !== 0 ? { ...p, headBob, stretch } : p);
  }
  return out;
}

function buildActionPoses(): Readonly<Record<PitchSpriteAction, readonly SdPose[]>> {
  const solved = (a: V13SolvedGait): SdPose[] => buildV13GaitStrip(a, SD_TIER_METRICS.M);
  // 6f idle: straight, proud A-frame stance (pitch 0~1, roll 0, yaw 55~68) with a soft breath
  const idle: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: [58, 60, 62, 62, 60, 58][k],
    headYaw: [56, 60, 64, 62, 58, 54][k],
    headTilt: [0, 2, 4, 2, 0, -2][k],
    pitch: [0, 0, 1, 1, 1, 0][k],
    roll: 0,
    bob: [0, -0.5, -0.9, -0.9, -0.5, 0][k],
    faceMood: 'confident' as const,
    hairLag: { x: 0, y: k === 2 ? 1 : 0 },
    legR: { hip: -5, knee: [6, 8, 12, 10, 8, 6][k], ab: 16 },
    legL: { hip: 6, knee: [8, 10, 12, 12, 10, 8][k], ab: 16 },
    armR: { sh: [6, 12, 18, 8, 2, -4][k], el: [14, 20, 28, 14, 10, 8][k], ab: [20, 22, 24, 18, 18, 20][k] },
    armL: { sh: [-2, 2, 6, 12, 4, -4][k], el: [12, 16, 20, 30, 16, 10][k], ab: [18, 20, 20, 24, 20, 18][k] },
  }));

  // v12.38 bob per half-cycle: [flight split, contact squash, passing, push-off rise]
  // v12.75 the open jog: the thighs swing 1.16x (was the v12.73 0.92) so the stride reads at 1:1; the
  // sim stride grew with the measured foot travel (PITCH_STRIDE_LENGTHS.jog) so the feet stay locked
  const jog = gaitFrames(JOG_KEYS, 8, {
    hipScale: SD_GAIT_OPEN_HIP_SCALE.jog,
    yaw: 28,
    headYaw: 56,
    pitch: 7,
    armGain: 1.12,
    armOffset: 3.2,
    elbow: 90,
    armAb: 16,
    faceMood: 'confident',
    bob: [2.5, -0.6, 0.3, 1.4],
    torsoGain: 0.28,
  });
  // v12.52 a sharper attack angle; v12.54 the run in behind: 19deg of lean, a hard 90deg elbow pump
  // (armGain 1.42), the highest flight bounce of the gaits (4.4) and the hair streaming back
  const sprint = streamSprintHair(
    gaitFrames(SPRINT_KEYS, 8, {
      // v12.75 0.85 -> 1.08: the flying split nearly flat at full stride (stride re-measured)
      hipScale: SD_GAIT_OPEN_HIP_SCALE.sprint,
      // v12.73 a truer profile (yaw 18) and a bigger pump: the scissor and the elbows read apart
      yaw: 18,
      headYaw: 50,
      pitch: 19,
      armGain: 1.52,
      armOffset: 4,
      elbow: 90,
      armAb: 14,
      faceMood: 'determined',
      headTilt: () => -6,
      bob: [4.4, -1.1, 0.4, 2.6],
      torsoGain: 0.36,
    }),
  );
  // v12.42 polish: a little more lean over the ball and the eyes on it through the touch beat
  const dribbleRun = gaitFrames(DRIBBLE_KEYS, 8, {
    yaw: 30,
    headYaw: 54,
    pitch: 12,
    armGain: 0.62,
    armOffset: 10,
    elbow: 46,
    armAb: 44,
    faceMood: 'confident',
    headTilt: (k) => (k <= 2 ? 13 : k >= 5 ? -2 : 4),
    touchToe: 118,
    legAb: 5,
    bob: [1.6, -0.8, 0.2, 1.0],
    torsoGain: 0.24,
  });

  // 6f shield scan: side-on hold-off arm, low base, the head sweeps across the play (q bin only)
  const shieldScan: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: 38,
    headYaw: [34, 46, 58, 60, 48, 36][k],
    headTilt: [6, 4, 0, -2, 2, 4][k],
    pitch: [12, 13, 14, 13, 12, 12][k],
    dx: [0, 0.6, 1.2, 0.6, -0.6, -1.0][k],
    bob: [-0.4, -0.8, -1.0, -0.8, -0.4, -0.2][k],
    torsoYaw: [-6, -4, 0, 2, -2, -6][k],
    faceMood: 'determined' as const,
    hairLag: { x: k <= 2 ? -1 : 1, y: 0 },
    legR: { hip: -14, knee: [36, 40, 44, 40, 36, 32][k], ab: 22 },
    legL: { hip: 20, knee: [36, 38, 42, 44, 40, 38][k], ab: 22 },
    armR: { sh: [-62, -68, -72, -68, -60, -58][k], el: 12, ab: 46 },
    armL: { sh: [28, 34, 38, 30, 24, 30][k], el: 54, ab: 34 },
  }));


  // 6f call_for_ball: upright (pitch 0~1, roll 0) -> arm shoots high -> beckoning wave -> lower
  const callForBall: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: [60, 62, 64, 64, 62, 60][k],
    headYaw: 66,
    headTilt: [-4, -8, -12, -10, -8, -2][k],
    pitch: [1, 0, 0, 0, 1, 1][k],
    roll: 0,
    bob: [0, -0.4, 0, -0.4, 0, -0.4][k],
    faceMood: k >= 1 && k <= 4 ? ('shout' as const) : ('confident' as const),
    hairLag: { x: 0, y: k === 2 || k === 3 ? -1 : 0 },
    legR: { hip: -5, knee: [8, 12, 10, 12, 10, 8][k], ab: 17 },
    legL: { hip: 6, knee: [10, 12, 14, 12, 12, 10][k], ab: 17 },
    armR: { sh: [128, 160, 178, 168, 150, 136][k], el: [46, 18, 4, 26, 12, 34][k], ab: [30, 48, 58, 50, 38, 28][k] },
    armL: { sh: [6, 12, 18, 10, 14, 8][k], el: [16, 24, 28, 20, 24, 18][k], ab: [26, 36, 44, 38, 34, 26][k] },
  }));

  // 6f pass kick: plant -> hip opened wide (inside foot cocked) -> smear strike -> long push-through
  const passKick: SdPose[] = [
    {
      yaw: 26, headYaw: 52, headTilt: 10, pitch: 8, faceMood: 'confident', hairLag: { x: -1, y: 0 },
      legR: { hip: -22, knee: 52, ab: 22 }, legL: { hip: 10, knee: 22, ab: 6 },
      armR: { sh: -24, el: 26, ab: 30 }, armL: { sh: 40, el: 30, ab: 48 },
    },
    {
      yaw: 26, headYaw: 52, headTilt: 12, pitch: 6, torsoYaw: 12, faceMood: 'confident', hairLag: { x: -1, y: 0 },
      legR: { hip: -46, knee: 72, ab: 36 }, legL: { hip: 6, knee: 28, ab: 6 },
      armR: { sh: -34, el: 30, ab: 40 }, armL: { sh: 52, el: 28, ab: 62 },
    },
    {
      yaw: 26, headYaw: 52, headTilt: 10, pitch: 5, torsoYaw: 2, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: 24, knee: 14, ab: 20, toe: 98 }, legL: { hip: 2, knee: 26, ab: 6 },
      smear: { leg: 'R', hip: -46, knee: 72 },
      armR: { sh: 6, el: 34, ab: 40 }, armL: { sh: 22, el: 30, ab: 52 },
    },
    {
      yaw: 26, headYaw: 54, headTilt: 4, pitch: 2, torsoYaw: -8, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: 58, knee: 6, ab: 8 }, legL: { hip: -4, knee: 18, ab: 6 },
      armR: { sh: 26, el: 30, ab: 36 }, armL: { sh: -10, el: 28, ab: 44 },
    },
    {
      yaw: 26, headYaw: 54, headTilt: 2, pitch: 4, torsoYaw: -4, faceMood: 'confident', hairLag: { x: 0, y: 1 },
      legR: { hip: 36, knee: 22, ab: 4 }, legL: { hip: -8, knee: 20, ab: 6 },
      armR: { sh: 16, el: 36, ab: 26 }, armL: { sh: 0, el: 32, ab: 30 },
    },
    {
      yaw: 26, headYaw: 56, headTilt: 0, pitch: 6, bob: -0.6, faceMood: 'confident',
      legR: { hip: 12, knee: 30, ab: 4 }, legL: { hip: -10, knee: 24, ab: 6 },
      armR: { sh: 8, el: 34, ab: 18 }, armL: { sh: 6, el: 32, ab: 22 },
    },
  ];

  // 8f power kick: approach -> full backswing (hip -74 / knee 122, far arm flung high) -> whip ->
  // smear strike -> chest-high follow-through (hip +94, trunk thrown back) -> skip-through hop on
  // the plant foot -> absorb -> recover (v12.38.1: wider than the v12.37 swing at both ends)
  const powerKick: SdPose[] = [
    {
      yaw: 20, headYaw: 52, headTilt: 6, pitch: 11, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -30, knee: 66 }, legL: { hip: 30, knee: 20 },
      armR: { sh: 30, el: 80, ab: 16 }, armL: { sh: -26, el: 70, ab: 16 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 10, pitch: 2, roll: -8, torsoYaw: 20, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -74, knee: 122, ab: 6 }, legL: { hip: 6, knee: 32, ab: 4 },
      armR: { sh: -62, el: 18, ab: 42 }, armL: { sh: 116, el: 12, ab: 70 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 14, pitch: 8, roll: -5, torsoYaw: 10, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: -32, knee: 114, ab: 4 }, legL: { hip: 2, knee: 34, ab: 4 },
      armR: { sh: -32, el: 24, ab: 44 }, armL: { sh: 84, el: 18, ab: 62 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 14, pitch: 10, torsoYaw: -8, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 44, knee: 6, ab: 2, toe: 124 }, legL: { hip: -2, knee: 26, ab: 4 },
      smear: { leg: 'R', hip: -32, knee: 114 },
      // v12.75 the balance arms stay flung wide through the strike (the far arm forward and up, the
      // kicking side's arm back): side-on they now reach past the torso instead of folding over it
      armR: { sh: -60, el: 20, ab: 40 }, armL: { sh: 98, el: 14, ab: 58 },
    },
    {
      yaw: 20, headYaw: 54, headTilt: 4, pitch: -12, torsoYaw: -16, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 94, knee: 4, ab: 2 }, legL: { hip: -14, knee: 12, ab: 4 },
      armR: { sh: -78, el: 16, ab: 46 }, armL: { sh: 104, el: 12, ab: 54 },
    },
    {
      yaw: 20, headYaw: 54, headTilt: 2, pitch: -6, torsoYaw: -12, bob: 1, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 84, knee: 18, ab: 2 }, legL: { hip: -18, knee: 22, ab: 4 },
      armR: { sh: -58, el: 26, ab: 42 }, armL: { sh: 84, el: 20, ab: 50 },
    },
    {
      yaw: 20, headYaw: 56, headTilt: 0, pitch: 6, torsoYaw: -4, bob: -1, faceMood: 'determined',
      legR: { hip: 34, knee: 44 }, legL: { hip: -18, knee: 26 },
      armR: { sh: -22, el: 44, ab: 24 }, armL: { sh: 18, el: 40, ab: 26 },
    },
    {
      yaw: 20, headYaw: 56, headTilt: 0, pitch: 8, torsoYaw: 0, bob: 0, faceMood: 'determined',
      legR: { hip: 10, knee: 26 }, legL: { hip: -10, knee: 20 },
      armR: { sh: 4, el: 44, ab: 14 }, armL: { sh: 4, el: 40, ab: 16 },
    },
  ];

  // 8f skill_feint (body_feint_drop): set -> shoulder + knee dropped almost to the turf (2x lean)
  // -> hold the sell -> snap upright -> explosive cut the other way -> burst strides
  const feint: SdPose[] = [
    {
      yaw: 40, headYaw: 56, headTilt: 6, pitch: 10, roll: -12, dx: -1.0, torsoYaw: -6, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 10, knee: 40, ab: 16 }, legL: { hip: -6, knee: 34, ab: 14 },
      armR: { sh: 20, el: 40, ab: 34 }, armL: { sh: 6, el: 36, ab: 44 },
    },
    {
      yaw: 50, headYaw: 70, headTilt: 4, pitch: 14, roll: -40, dx: -3.2, bob: -1.4, torsoYaw: -14, faceMood: 'determined', hairLag: { x: 1, y: 1 },
      legR: { hip: -6, knee: 30, ab: 20 }, legL: { hip: 32, knee: 84, ab: 30 },
      armR: { sh: 40, el: 34, ab: 42 }, armL: { sh: -10, el: 24, ab: 64 },
    },
    {
      yaw: 50, headYaw: 66, headTilt: 6, pitch: 15, roll: -34, dx: -2.6, bob: -1.2, torsoYaw: -10, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: -4, knee: 34, ab: 18 }, legL: { hip: 28, knee: 76, ab: 28 },
      armR: { sh: 32, el: 38, ab: 40 }, armL: { sh: -4, el: 30, ab: 58 },
    },
    {
      yaw: 40, headYaw: 50, headTilt: 6, pitch: 14, roll: 0, dx: 0, bob: -0.6, torsoYaw: 0, faceMood: 'determined',
      legR: { hip: 8, knee: 44, ab: 14 }, legL: { hip: -8, knee: 42, ab: 14 },
      armR: { sh: 12, el: 40, ab: 40 }, armL: { sh: 10, el: 40, ab: 40 },
    },
    {
      yaw: 30, headYaw: 42, headTilt: 6, pitch: 16, roll: 26, dx: 2.4, torsoYaw: 14, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: -30, knee: 30, ab: 8 }, legL: { hip: 34, knee: 70, ab: 22 },
      armR: { sh: -10, el: 32, ab: 52 }, armL: { sh: 34, el: 36, ab: 30 },
    },
    {
      yaw: 24, headYaw: 50, headTilt: 2, pitch: 16, roll: 10, dx: 1.6, torsoYaw: 8, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: -46, knee: 26 }, legL: { hip: 52, knee: 80 },
      armR: { sh: 52, el: 92, ab: 14 }, armL: { sh: -50, el: 80, ab: 14 },
    },
    {
      yaw: 22, headYaw: 52, headTilt: -2, pitch: 14, roll: 4, dx: 0.8, torsoYaw: 4, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 50, knee: 84 }, legL: { hip: -44, knee: 28 },
      armR: { sh: -46, el: 84, ab: 12 }, armL: { sh: 50, el: 92, ab: 12 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 0, pitch: 12, roll: 0, dx: 0, torsoYaw: 0, faceMood: 'determined',
      legR: { hip: 22, knee: 26 }, legL: { hip: -16, knee: 24 },
      armR: { sh: 8, el: 50, ab: 16 }, armL: { sh: -6, el: 46, ab: 16 },
    },
  ];

  // 8f skill_stepover (stepover_burst): left foot sweeps a wide half-circle over the ball -> plants
  // wide -> right foot scissors over -> plants low -> long outside knock-on -> burst strides
  const stepover: SdPose[] = [
    {
      yaw: 32, headYaw: 54, headTilt: 10, pitch: 12, roll: -6, torsoYaw: -6, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: -4, knee: 30, ab: 10 }, legL: { hip: 30, knee: 70, ab: 36 },
      armR: { sh: 16, el: 40, ab: 54 }, armL: { sh: 22, el: 40, ab: 48 },
    },
    {
      yaw: 32, headYaw: 54, headTilt: 10, pitch: 13, roll: -10, torsoYaw: -12, faceMood: 'determined', hairLag: { x: 1, y: -1 },
      legR: { hip: -6, knee: 32, ab: 10 }, legL: { hip: 42, knee: 58, ab: -8 },
      armR: { sh: 24, el: 38, ab: 60 }, armL: { sh: 12, el: 40, ab: 42 },
    },
    {
      yaw: 32, headYaw: 56, headTilt: 10, pitch: 14, roll: -14, dx: -1.2, bob: -0.6, torsoYaw: -8, faceMood: 'determined',
      legR: { hip: -8, knee: 36, ab: 10 }, legL: { hip: 8, knee: 36, ab: 32 },
      armR: { sh: 20, el: 40, ab: 56 }, armL: { sh: 8, el: 40, ab: 58 },
    },
    {
      yaw: 32, headYaw: 54, headTilt: 10, pitch: 13, roll: 6, dx: -0.4, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 32, knee: 70, ab: 36 }, legL: { hip: -4, knee: 32, ab: 12 },
      armR: { sh: 22, el: 40, ab: 48 }, armL: { sh: 16, el: 40, ab: 56 },
    },
    {
      yaw: 32, headYaw: 54, headTilt: 10, pitch: 14, roll: 10, dx: 0.4, torsoYaw: 12, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: 44, knee: 58, ab: -8 }, legL: { hip: -6, knee: 34, ab: 12 },
      armR: { sh: 12, el: 40, ab: 42 }, armL: { sh: 24, el: 38, ab: 60 },
    },
    {
      yaw: 30, headYaw: 52, headTilt: 12, pitch: 22, roll: 12, dx: 1.2, bob: -1.2, torsoYaw: 6, faceMood: 'determined',
      legR: { hip: 12, knee: 52, ab: 30 }, legL: { hip: -10, knee: 46, ab: 14 },
      armR: { sh: 8, el: 40, ab: 58 }, armL: { sh: 20, el: 40, ab: 54 },
    },
    {
      yaw: 16, headYaw: 46, headTilt: 6, pitch: 20, roll: 6, dx: 1.8, torsoYaw: -6, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 48, knee: 26, ab: 4, toe: 112 }, legL: { hip: -42, knee: 30 },
      armR: { sh: -40, el: 80, ab: 16 }, armL: { sh: 52, el: 90, ab: 16 },
    },
    {
      yaw: 18, headYaw: 50, headTilt: 0, pitch: 16, roll: 2, dx: 1.0, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: -42, knee: 40 }, legL: { hip: 52, knee: 76 },
      armR: { sh: 52, el: 92, ab: 14 }, armL: { sh: -44, el: 82, ab: 14 },
    },
  ];

  // 8f skill_elastico (flip-flap): set -> outside of the foot carries the ball OUT, knee, ankle and
  // trunk thrown wide -> hold -> ankle-whip snap back IN across the body (S-shape) -> exit strides
  const elastico: SdPose[] = [
    {
      yaw: 34, headYaw: 54, headTilt: 10, pitch: 10, faceMood: 'determined',
      legR: { hip: 14, knee: 34, ab: 10 }, legL: { hip: -8, knee: 26, ab: 8 },
      armR: { sh: 14, el: 40, ab: 44 }, armL: { sh: 10, el: 40, ab: 40 },
    },
    {
      yaw: 36, headYaw: 50, headTilt: 10, pitch: 11, roll: 16, dx: 1.2, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 24, knee: 24, ab: 40 }, legL: { hip: -8, knee: 30, ab: 8 },
      armR: { sh: 22, el: 30, ab: 70 }, armL: { sh: 8, el: 40, ab: 30 },
    },
    {
      yaw: 38, headYaw: 44, headTilt: 12, pitch: 12, roll: 26, dx: 2.0, torsoYaw: 10, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 28, knee: 20, ab: 52 }, legL: { hip: -10, knee: 34, ab: 8 },
      armR: { sh: 26, el: 26, ab: 78 }, armL: { sh: 4, el: 44, ab: 26 },
    },
    {
      yaw: 38, headYaw: 44, headTilt: 12, pitch: 12, roll: 30, dx: 2.4, bob: -0.6, torsoYaw: 12, faceMood: 'determined', hairLag: { x: -1, y: 1 },
      legR: { hip: 22, knee: 30, ab: 58, toe: 70 }, legL: { hip: -12, knee: 38, ab: 10 },
      armR: { sh: 30, el: 22, ab: 80 }, armL: { sh: 2, el: 46, ab: 24 },
    },
    {
      yaw: 32, headYaw: 56, headTilt: 10, pitch: 12, roll: -12, dx: 0.4, torsoYaw: -12, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 26, knee: 18, ab: -30 }, legL: { hip: -10, knee: 32, ab: 10 },
      smear: { leg: 'R', hip: 22, knee: 30 },
      armR: { sh: 6, el: 40, ab: 40 }, armL: { sh: 28, el: 30, ab: 66 },
    },
    {
      yaw: 30, headYaw: 58, headTilt: 8, pitch: 13, roll: -20, dx: -0.8, torsoYaw: -14, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 30, knee: 30, ab: -40 }, legL: { hip: -14, knee: 36, ab: 12 },
      armR: { sh: 0, el: 44, ab: 34 }, armL: { sh: 34, el: 26, ab: 72 },
    },
    {
      yaw: 22, headYaw: 52, headTilt: 2, pitch: 15, roll: -6, dx: -0.4, torsoYaw: -6, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: -38, knee: 30 }, legL: { hip: 48, knee: 72 },
      armR: { sh: 50, el: 92, ab: 14 }, armL: { sh: -46, el: 80, ab: 14 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 0, pitch: 14, roll: 0, torsoYaw: 4, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: 50, knee: 62 }, legL: { hip: -42, knee: 30 },
      armR: { sh: -48, el: 82, ab: 14 }, armL: { sh: 54, el: 92, ab: 14 },
    },
  ];

  // 8f skill_croqueta (La Croqueta): low springy crouch -> left inside taps it across -> right
  // inside collects -> parallel lateral step with low wide arms -> square up -> forward burst
  const croqueta: SdPose[] = [
    {
      yaw: 62, headYaw: 60, headTilt: 10, pitch: 8, bob: -1.4, faceMood: 'determined',
      legR: { hip: 26, knee: 56, ab: 24 }, legL: { hip: 24, knee: 54, ab: 24 },
      armR: { sh: 14, el: 30, ab: 56 }, armL: { sh: 12, el: 30, ab: 56 },
    },
    // v12.75 the shift reads asymmetric: he leans over the boot that pushes it across (one arm up and
    // out, the other low), then over the boot that takes it (the arms swap), the receiving leg reaching
    {
      yaw: 62, headYaw: 58, headTilt: 12, pitch: 8, dx: 0.6, bob: -1.0, roll: -6, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 22, knee: 56, ab: 30 }, legL: { hip: 14, knee: 26, ab: -24 },
      armR: { sh: 30, el: 18, ab: 82 }, armL: { sh: 4, el: 40, ab: 34 },
    },
    {
      yaw: 64, headYaw: 60, headTilt: 12, pitch: 8, dx: 1.4, bob: -0.6, roll: 8, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 10, knee: 30, ab: 46 }, legL: { hip: 18, knee: 52, ab: 6 },
      armR: { sh: 6, el: 36, ab: 40 }, armL: { sh: 30, el: 18, ab: 82 },
    },
    {
      yaw: 64, headYaw: 62, headTilt: 12, pitch: 9, dx: 2.2, bob: -1.0, roll: 5, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 16, knee: 34, ab: 22 }, legL: { hip: 22, knee: 52, ab: 18 },
      armR: { sh: 10, el: 30, ab: 56 }, armL: { sh: 20, el: 26, ab: 74 },
    },
    {
      yaw: 62, headYaw: 58, headTilt: 10, pitch: 10, dx: 2.6, bob: -1.6, faceMood: 'determined', hairLag: { x: -1, y: 1 },
      legR: { hip: 24, knee: 56, ab: 32 }, legL: { hip: 24, knee: 56, ab: 30 },
      armR: { sh: 8, el: 24, ab: 72 }, armL: { sh: 8, el: 24, ab: 70 },
    },
    {
      yaw: 36, headYaw: 52, headTilt: 6, pitch: 14, dx: 1.6, bob: -0.6, torsoYaw: 6, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 30, knee: 40, ab: 8 }, legL: { hip: -22, knee: 34, ab: 8 },
      armR: { sh: -24, el: 70, ab: 26 }, armL: { sh: 30, el: 70, ab: 26 },
    },
    {
      yaw: 24, headYaw: 50, headTilt: 0, pitch: 16, dx: 0.8, torsoYaw: -6, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: -46, knee: 30 }, legL: { hip: 54, knee: 82 },
      armR: { sh: 54, el: 92, ab: 14 }, armL: { sh: -50, el: 82, ab: 14 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: -2, pitch: 15, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 56, knee: 76 }, legL: { hip: -50, knee: 30 },
      armR: { sh: -50, el: 84, ab: 14 }, armL: { sh: 56, el: 92, ab: 14 },
    },
  ];

  // 8f skill_cruyff: plant -> huge fake-shot backswing (trunk and arms opened) -> dummy swing stops
  // short -> heel chop wrapped behind the plant foot -> (the strip mirrors here as the body faces
  // the other way) the body comes round -> drive -> burst strides away
  const cruyff: SdPose[] = [
    {
      yaw: 24, headYaw: 52, headTilt: 8, pitch: 9, torsoYaw: 4, faceMood: 'determined',
      legR: { hip: -20, knee: 56 }, legL: { hip: 22, knee: 22 },
      armR: { sh: 20, el: 70, ab: 16 }, armL: { sh: -16, el: 66, ab: 16 },
    },
    {
      yaw: 22, headYaw: 52, headTilt: 12, pitch: 2, roll: -6, torsoYaw: 16, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: -62, knee: 104, ab: 6 }, legL: { hip: 8, knee: 30, ab: 4 },
      armR: { sh: -46, el: 24, ab: 32 }, armL: { sh: 88, el: 18, ab: 58 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 12, pitch: 8, roll: -2, torsoYaw: 8, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 4, knee: 72, ab: 8 }, legL: { hip: 6, knee: 32, ab: 4 },
      smear: { leg: 'R', hip: -40, knee: 96 },
      armR: { sh: -20, el: 30, ab: 36 }, armL: { sh: 58, el: 24, ab: 52 },
    },
    {
      yaw: 60, headYaw: 90, headTilt: 10, pitch: 14, roll: 8, dx: -0.6, bob: -0.8, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: -12, knee: 88, ab: -34 }, legL: { hip: 10, knee: 40, ab: 10 },
      armR: { sh: 20, el: 40, ab: 56 }, armL: { sh: 26, el: 36, ab: 60 },
    },
    {
      yaw: 62, headYaw: 70, headTilt: 8, pitch: 12, roll: -4, dx: 0.4, bob: -0.6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 16, knee: 40, ab: 22 }, legL: { hip: -12, knee: 50, ab: 14 },
      armR: { sh: 30, el: 40, ab: 52 }, armL: { sh: 10, el: 40, ab: 50 },
    },
    {
      yaw: 34, headYaw: 54, headTilt: 4, pitch: 16, dx: 1.0, torsoYaw: 6, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: -34, knee: 30 }, legL: { hip: 40, knee: 80 },
      armR: { sh: 40, el: 88, ab: 16 }, armL: { sh: -36, el: 76, ab: 16 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 0, pitch: 16, torsoYaw: -6, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: 54, knee: 74 }, legL: { hip: -48, knee: 28 },
      armR: { sh: -50, el: 84, ab: 14 }, armL: { sh: 56, el: 92, ab: 14 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: -2, pitch: 15, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -50, knee: 30 }, legL: { hip: 58, knee: 88 },
      armR: { sh: 58, el: 94, ab: 14 }, armL: { sh: -52, el: 84, ab: 14 },
    },
  ];

  // 8f skill_nutmeg: crouched set -> chambered poke foot -> sharp toe poke between the defender's
  // legs -> poke follow -> trunk twisted wide -> leaning arc sprint round his hip
  const nutmeg: SdPose[] = [
    {
      yaw: 28, headYaw: 50, headTilt: 12, pitch: 18, bob: -1.0, faceMood: 'determined',
      legR: { hip: 20, knee: 50, ab: 8 }, legL: { hip: -10, knee: 34, ab: 8 },
      armR: { sh: 18, el: 40, ab: 50 }, armL: { sh: 10, el: 40, ab: 50 },
    },
    {
      yaw: 28, headYaw: 50, headTilt: 14, pitch: 20, bob: -1.2, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -12, knee: 82, ab: 6 }, legL: { hip: 6, knee: 40, ab: 8 },
      armR: { sh: -16, el: 36, ab: 44 }, armL: { sh: 30, el: 34, ab: 56 },
    },
    {
      yaw: 26, headYaw: 50, headTilt: 14, pitch: 22, bob: -1.0, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 42, knee: 6, ab: 2, toe: 140 }, legL: { hip: 4, knee: 42, ab: 8 },
      smear: { leg: 'R', hip: -12, knee: 82 },
      armR: { sh: 24, el: 34, ab: 46 }, armL: { sh: -14, el: 34, ab: 52 },
    },
    {
      yaw: 26, headYaw: 50, headTilt: 12, pitch: 18, bob: -0.6, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 50, knee: 12, ab: 4 }, legL: { hip: -2, knee: 34, ab: 8 },
      armR: { sh: 30, el: 36, ab: 44 }, armL: { sh: -20, el: 36, ab: 48 },
    },
    {
      yaw: 42, headYaw: 66, headTilt: 6, pitch: 16, roll: 14, dx: 1.0, torsoYaw: 16, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 20, knee: 40, ab: 26 }, legL: { hip: -30, knee: 40, ab: 10 },
      armR: { sh: -20, el: 40, ab: 60 }, armL: { sh: 36, el: 50, ab: 40 },
    },
    {
      yaw: 36, headYaw: 58, headTilt: 4, pitch: 18, roll: 12, dx: 1.4, torsoYaw: 10, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: -40, knee: 30, ab: 6 }, legL: { hip: 50, knee: 84, ab: 6 },
      armR: { sh: 52, el: 90, ab: 22 }, armL: { sh: -46, el: 80, ab: 22 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 2, pitch: 17, roll: 8, dx: 1.0, torsoYaw: -8, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 56, knee: 80, ab: 6 }, legL: { hip: -50, knee: 30, ab: 6 },
      armR: { sh: -50, el: 84, ab: 18 }, armL: { sh: 56, el: 92, ab: 18 },
    },
    {
      yaw: 26, headYaw: 52, headTilt: 0, pitch: 16, roll: 4, dx: 0.4, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: -44, knee: 34 }, legL: { hip: 46, knee: 72 },
      armR: { sh: 50, el: 90, ab: 16 }, armL: { sh: -44, el: 80, ab: 16 },
    },
  ];

  // 8f skill_sombrero: crouch -> instep scooped under the ball -> high lofting flick (trunk leans
  // back, eyes up on the ball) -> leg high -> watching it climb -> quick swivel -> chase strides
  const sombrero: SdPose[] = [
    {
      yaw: 28, headYaw: 52, headTilt: 12, pitch: 10, bob: -1.0, faceMood: 'determined',
      legR: { hip: 10, knee: 60, ab: 6 }, legL: { hip: -6, knee: 40, ab: 6 },
      armR: { sh: 16, el: 40, ab: 40 }, armL: { sh: 10, el: 40, ab: 40 },
    },
    {
      yaw: 28, headYaw: 52, headTilt: 14, pitch: 4, bob: -1.4, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 24, knee: 30, ab: 4, toe: 124 }, legL: { hip: -4, knee: 50, ab: 6 },
      armR: { sh: -10, el: 36, ab: 44 }, armL: { sh: 30, el: 36, ab: 48 },
    },
    {
      yaw: 28, headYaw: 54, headTilt: -16, pitch: -10, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 64, knee: 18, ab: 4, toe: 120 }, legL: { hip: -8, knee: 30, ab: 6 },
      smear: { leg: 'R', hip: 24, knee: 30 },
      armR: { sh: -24, el: 30, ab: 46 }, armL: { sh: 64, el: 24, ab: 54 },
    },
    {
      yaw: 30, headYaw: 58, headTilt: -20, pitch: -16, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 86, knee: 34, ab: 4 }, legL: { hip: -12, knee: 24, ab: 6 },
      armR: { sh: -30, el: 30, ab: 50 }, armL: { sh: 72, el: 22, ab: 58 },
    },
    {
      yaw: 34, headYaw: 66, headTilt: -18, pitch: -8, bob: -0.6, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 30, knee: 50, ab: 6 }, legL: { hip: -10, knee: 30, ab: 6 },
      armR: { sh: -10, el: 40, ab: 44 }, armL: { sh: 40, el: 34, ab: 50 },
    },
    {
      yaw: 52, headYaw: 30, headTilt: -14, pitch: 10, dx: 1.0, roll: 8, torsoYaw: 10, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -20, knee: 40, ab: 14 }, legL: { hip: 30, knee: 60, ab: 14 },
      armR: { sh: 30, el: 60, ab: 36 }, armL: { sh: -20, el: 60, ab: 36 },
    },
    {
      yaw: 24, headYaw: 46, headTilt: -10, pitch: 14, dx: 0.6, torsoYaw: -6, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: 52, knee: 76 }, legL: { hip: -48, knee: 28 },
      armR: { sh: -48, el: 84, ab: 14 }, armL: { sh: 54, el: 92, ab: 14 },
    },
    {
      yaw: 24, headYaw: 48, headTilt: -8, pitch: 15, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -46, knee: 32 }, legL: { hip: 56, knee: 84 },
      armR: { sh: 54, el: 92, ab: 14 }, armL: { sh: -48, el: 82, ab: 14 },
    },
  ];

  // 6f duel clash: shoulder driven low into the opponent, arms braced wide
  // v12.38.1: longer lunge (front hip 38, rear leg driving at -30) and elbows braced far out
  const duel: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: 30,
    headYaw: [44, 48, 52, 44, 40, 46][k],
    headTilt: 8,
    pitch: [18, 25, 26, 23, 18, 16][k],
    roll: [-12, -24, -27, -21, -12, -8][k],
    dx: [0, 1.2, 1.6, 0.8, -0.8, -0.2][k],
    bob: [-0.6, -1.4, -1.6, -1.0, -0.6, -0.2][k],
    faceMood: k >= 1 && k <= 4 ? ('shout' as const) : ('determined' as const),
    hairLag: { x: k >= 1 && k <= 3 ? -1 : 0, y: 0 },
    legR: { hip: [26, 34, 38, 30, 22, 24][k], knee: [46, 56, 60, 48, 42, 42][k], ab: 20 },
    legL: { hip: [-22, -26, -30, -28, -28, -20][k], knee: [34, 36, 38, 34, 30, 32][k], ab: 20 },
    armR: { sh: [38, 52, 62, 44, 34, 32][k], el: 80, ab: 62 },
    armL: { sh: [-18, -14, -10, -18, -22, -12][k], el: 46, ab: 58 },
  }));

  // 8f slide tackle: stride -> drop -> body laid almost flat along the turf, front leg fully
  // extended, support leg folded, trailing hand on the grass -> skid -> push up -> brace
  const slide: SdPose[] = [
    {
      yaw: 14, headYaw: 46, headTilt: 6, pitch: 8, dx: -1, torsoYaw: 6, faceMood: 'determined',
      legR: { hip: 38, knee: 26 }, legL: { hip: -34, knee: 50 },
      armR: { sh: -24, el: 50, ab: 20 }, armL: { sh: 30, el: 50, ab: 20 },
    },
    {
      yaw: 14, headYaw: 46, headTilt: 10, pitch: -20, dx: -2, torsoYaw: 4, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 62, knee: 14 }, legL: { hip: 4, knee: 90 },
      armR: { sh: 50, el: 32, ab: 28 }, armL: { sh: -44, el: 22, ab: 30 },
    },
    {
      yaw: 12, headYaw: 44, headTilt: 14, pitch: -44, dx: -2.8, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 82, knee: 6, toe: 104 }, legL: { hip: 56, knee: 112 },
      armR: { sh: 44, el: 38, ab: 26 }, armL: { sh: -70, el: 14, ab: 26 },
    },
    {
      yaw: 12, headYaw: 44, headTilt: 16, pitch: -54, dx: -3.0, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 86, knee: 2, toe: 100 }, legL: { hip: 70, knee: 118 },
      armR: { sh: 38, el: 42, ab: 24 }, armL: { sh: -80, el: 8, ab: 24 },
    },
    {
      yaw: 12, headYaw: 44, headTilt: 18, pitch: -60, dx: -3.0, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 88, knee: 0, toe: 98 }, legL: { hip: 76, knee: 124 },
      armR: { sh: 30, el: 46, ab: 24 }, armL: { sh: -86, el: 4, ab: 22 },
    },
    {
      yaw: 14, headYaw: 46, headTilt: 14, pitch: -52, dx: -2.6, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 84, knee: 24, toe: 116 }, legL: { hip: 62, knee: 116 },
      armR: { sh: 26, el: 50, ab: 24 }, armL: { sh: -74, el: 16, ab: 24 },
    },
    {
      yaw: 15, headYaw: 48, headTilt: 8, pitch: -24, dx: -1.6, faceMood: 'shout',
      legR: { hip: 58, knee: 74 }, legL: { hip: 34, knee: 114 },
      armR: { sh: 18, el: 50, ab: 22 }, armL: { sh: -50, el: 28, ab: 26 },
    },
    {
      yaw: 16, headYaw: 48, headTilt: 4, pitch: 2, dx: -0.6, faceMood: 'determined',
      legR: { hip: 34, knee: 66 }, legL: { hip: 10, knee: 76 },
      armR: { sh: 12, el: 48, ab: 22 }, armL: { sh: -26, el: 34, ab: 26 },
    },
  ];

  // 8f header: deep crouch (-2) -> leap -> rising coil -> peak with arms flung back and the trunk
  // arched like a bow (+7 airtime) -> explosive forehead snap -> follow -> drop -> cushion
  const header: SdPose[] = [
    {
      yaw: 22, headYaw: 54, headTilt: -6, pitch: 16, bob: -2, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 34, knee: 72 }, legL: { hip: 30, knee: 66 },
      armR: { sh: -46, el: 30, ab: 18 }, armL: { sh: -40, el: 30, ab: 18 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: -14, pitch: 4, air: 3, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 48, knee: 72 }, legL: { hip: -12, knee: 30 },
      armR: { sh: 118, el: 36, ab: 36 }, armL: { sh: 108, el: 40, ab: 36 },
    },
    // v12.75 higher (air 9 -> 11), the bow deeper (knees folded right back) and the arms split fore and
    // aft - the leading arm up for the space, the other drawn back - then whipped the other way on the
    // snap, so the leap and the strike read side-on at broadcast size
    {
      yaw: 22, headYaw: 54, headTilt: -16, pitch: -18, air: 8, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 30, knee: 100 }, legL: { hip: -18, knee: 70 },
      armR: { sh: -66, el: 26, ab: 50 }, armL: { sh: 112, el: 30, ab: 50 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: -20, pitch: -30, air: 10, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 14, knee: 128 }, legL: { hip: -26, knee: 100 },
      armR: { sh: -84, el: 20, ab: 54 }, armL: { sh: 122, el: 26, ab: 54 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 22, pitch: 26, air: 10, faceMood: 'shout', hairLag: { x: -1, y: -1 },
      legR: { hip: 46, knee: 60 }, legL: { hip: -26, knee: 50 },
      armR: { sh: 62, el: 16, ab: 56 }, armL: { sh: -60, el: 20, ab: 56 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 10, pitch: 14, air: 5, faceMood: 'shout', hairLag: { x: 0, y: -1 },
      legR: { hip: 20, knee: 44 }, legL: { hip: -10, knee: 36 },
      armR: { sh: 30, el: 34, ab: 44 }, armL: { sh: 20, el: 36, ab: 44 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 6, pitch: 12, air: 1, faceMood: 'determined', hairLag: { x: 0, y: -1 },
      legR: { hip: 16, knee: 36 }, legL: { hip: -6, knee: 28 },
      armR: { sh: 28, el: 40, ab: 34 }, armL: { sh: 18, el: 40, ab: 34 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 4, pitch: 14, bob: -1.2, faceMood: 'determined',
      legR: { hip: 24, knee: 56 }, legL: { hip: -12, knee: 46 },
      armR: { sh: 26, el: 44, ab: 30 }, armL: { sh: 16, el: 44, ab: 30 },
    },
  ];

  // 8f volley: track -> knee chamber -> spring up (+6) and lay the body sideways -> scissor smear
  // -> whip cross -> drop -> cushion -> recover
  const volleyKick: SdPose[] = [
    {
      yaw: 20, headYaw: 50, headTilt: -8, pitch: 8, roll: -6, torsoYaw: 8, bob: -1.0, faceMood: 'determined',
      legR: { hip: -22, knee: 62 }, legL: { hip: 14, knee: 34 },
      armR: { sh: 30, el: 40, ab: 52 }, armL: { sh: 42, el: 30, ab: 62 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: -6, pitch: -6, roll: -18, torsoYaw: 14, bob: 2, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 44, knee: 100, ab: 26 }, legL: { hip: 6, knee: 34 },
      armR: { sh: -14, el: 34, ab: 46 }, armL: { sh: 68, el: 20, ab: 78 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: 4, pitch: -24, roll: -32, torsoYaw: 4, bob: 5, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 70, knee: 100, ab: 32 }, legL: { hip: -18, knee: 60 },
      armR: { sh: -40, el: 26, ab: 58 }, armL: { sh: 100, el: 10, ab: 90 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: 12, pitch: -38, roll: -40, torsoYaw: -12, bob: 6, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 112, knee: 4, ab: 36, toe: 104 }, legL: { hip: -40, knee: 74 },
      smear: { leg: 'R', hip: 70, knee: 100 },
      armR: { sh: -56, el: 22, ab: 62 }, armL: { sh: 112, el: 4, ab: 96 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: 10, pitch: -20, roll: -30, torsoYaw: -18, bob: 5, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 62, knee: 28, ab: -20 }, legL: { hip: 36, knee: 80, ab: 12 },
      armR: { sh: 22, el: 34, ab: 58 }, armL: { sh: 76, el: 18, ab: 82 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 8, pitch: 4, roll: -14, torsoYaw: -10, bob: 2, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 20, knee: 44, ab: -8 }, legL: { hip: 30, knee: 70, ab: 6 },
      armR: { sh: 26, el: 40, ab: 46 }, armL: { sh: 50, el: 28, ab: 60 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 6, pitch: 18, roll: -6, torsoYaw: -4, bob: -1.2, faceMood: 'determined',
      legR: { hip: -8, knee: 50 }, legL: { hip: 24, knee: 64 },
      armR: { sh: 26, el: 40, ab: 36 }, armL: { sh: 36, el: 32, ab: 46 },
    },
    {
      yaw: 20, headYaw: 54, headTilt: 2, pitch: 8, roll: -2, faceMood: 'determined',
      legR: { hip: 10, knee: 30 }, legL: { hip: -8, knee: 26 },
      armR: { sh: 10, el: 44, ab: 22 }, armL: { sh: -6, el: 40, ab: 24 },
    },
  ];

  // 6f GK ready: upright trunk (pitch 0~1, roll 0) over deeply bent knees, gloves spread wide
  const gkReady: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: [62, 64, 66, 66, 64, 62][k],
    headYaw: 70,
    headTilt: [4, 6, 6, 4, 2, 2][k],
    pitch: [1, 1, 0, 0, 1, 1][k],
    roll: 0,
    dx: [0, 0.8, 1.4, 0.6, -0.8, -1.4][k],
    bob: [-0.4, -0.8, -0.4, 0, -0.4, -0.8][k],
    faceMood: 'determined' as const,
    legR: { hip: [28, 30, 34, 30, 26, 30][k], knee: [56, 62, 68, 60, 52, 62][k], ab: 22 },
    legL: { hip: [30, 32, 30, 28, 32, 34][k], knee: [58, 64, 62, 56, 60, 66][k], ab: 22 },
    armR: { sh: [44, 52, 60, 50, 40, 52][k], el: [56, 50, 44, 52, 60, 50][k], ab: [58, 62, 66, 60, 56, 62][k] },
    armL: { sh: [54, 46, 40, 50, 60, 46][k], el: [50, 56, 60, 52, 46, 56][k], ab: [62, 58, 56, 60, 64, 58][k] },
  }));

  // 8f GK superman dive: split-step load -> takeoff -> rise -> whole body flat in the air, both
  // gloves and both legs at full stretch -> drop -> turf impact -> roll
  const gkDive: SdPose[] = [
    {
      yaw: 30, headYaw: 52, headTilt: 4, pitch: 18, bob: -1.2, faceMood: 'determined',
      legR: { hip: 28, knee: 62, ab: 20 }, legL: { hip: 12, knee: 54, ab: 20 },
      armR: { sh: 56, el: 50, ab: 40 }, armL: { sh: 52, el: 54, ab: 40 },
    },
    {
      yaw: 26, headYaw: 48, headTilt: 2, pitch: 40, headAngle: 16, air: 2, armFront: 2, torsoYaw: -6, faceMood: 'determined',
      legR: { hip: 26, knee: 72 }, legL: { hip: -30, knee: 14 },
      armR: { sh: 100, el: 10, ab: -16 }, armL: { sh: 94, el: 12, ab: -16 },
    },
    {
      yaw: 22, headYaw: 46, headTilt: 4, pitch: 60, headAngle: 24, air: 7, armFront: 4, torsoYaw: -8, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      armReach: 1.3,
      legR: { hip: -20, knee: 46 }, legL: { hip: -44, knee: 22 },
      armR: { sh: 84, el: 2, ab: -22 }, armL: { sh: 80, el: 2, ab: -22 },
    },
    // v12.75 full stretch: the head lifts off the line of the body and the gloves (armReach) fly out
    // past it, just under the chin line - the superman shape that reads at broadcast size
    {
      yaw: 20, headYaw: 44, headTilt: 6, pitch: 80, headAngle: 20, air: 11, armFront: 4, dx: -2, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      armReach: 1.45,
      legR: { hip: -72, knee: 6 }, legL: { hip: -84, knee: 12 },
      armR: { sh: 74, el: 0, ab: -26 }, armL: { sh: 70, el: 0, ab: -26 },
    },
    {
      yaw: 20, headYaw: 44, headTilt: 6, pitch: 88, headAngle: 22, air: 11, armFront: 4, dx: -3, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      armReach: 1.5,
      legR: { hip: -80, knee: 0 }, legL: { hip: -88, knee: 6 },
      armR: { sh: 72, el: 0, ab: -26 }, armL: { sh: 68, el: 0, ab: -26 },
    },
    {
      yaw: 20, headYaw: 44, headTilt: 6, pitch: 86, headAngle: 28, air: 5, armFront: 4, dx: -2, faceMood: 'shout', hairLag: { x: -1, y: -1 },
      armReach: 1.3,
      legR: { hip: -72, knee: 24 }, legL: { hip: -82, knee: 40 },
      armR: { sh: 72, el: 6, ab: -24 }, armL: { sh: 68, el: 8, ab: -24 },
    },
    {
      yaw: 20, headYaw: 46, headTilt: 4, pitch: 88, headAngle: 40, air: 0, armFront: 4, faceMood: 'shout', hairLag: { x: -1, y: -1 },
      legR: { hip: -70, knee: 44 }, legL: { hip: -80, knee: 60 },
      armR: { sh: 76, el: 52, ab: -28 }, armL: { sh: 74, el: 54, ab: -28 },
    },
    {
      yaw: 24, headYaw: 50, headTilt: 4, pitch: 80, headAngle: 44, air: 0, armFront: 4, faceMood: 'determined',
      legR: { hip: -50, knee: 80 }, legL: { hip: -64, knee: 92 },
      armR: { sh: 44, el: 76, ab: -20 }, armL: { sh: 42, el: 78, ab: -20 },
    },
  ];

  // 8f celebrate: strut -> fist launch -> big star leap (+6) with both arms high -> crest -> pump
  // -> landing slide step -> second hop -> triumphant pose
  const celebrate: SdPose[] = [
    {
      yaw: 66, headYaw: 76, headTilt: -6, pitch: 4, bob: -1.0, faceMood: 'joy',
      legR: { hip: 22, knee: 40, ab: 10 }, legL: { hip: -16, knee: 30, ab: 10 },
      armR: { sh: 60, el: 74, ab: 30 }, armL: { sh: 40, el: 84, ab: 30 },
    },
    {
      yaw: 70, headYaw: 80, headTilt: -12, pitch: 0, bob: 3, faceMood: 'joy', hairLag: { x: 0, y: 1 },
      legR: { hip: 30, knee: 70, ab: 12 }, legL: { hip: -6, knee: 22, ab: 10 },
      armR: { sh: 166, el: 8, ab: 42 }, armL: { sh: 30, el: 100, ab: 26 },
    },
    {
      yaw: 72, headYaw: 82, headTilt: -16, pitch: -4, bob: 6, faceMood: 'joy', hairLag: { x: -1, y: 1 },
      legR: { hip: 52, knee: 112, ab: 18 }, legL: { hip: 30, knee: 96, ab: 16 },
      armR: { sh: 168, el: 4, ab: 66 }, armL: { sh: 160, el: 8, ab: 66 },
    },
    {
      yaw: 74, headYaw: 84, headTilt: -12, pitch: -2, bob: 5, faceMood: 'joy', hairLag: { x: -1, y: -1 },
      legR: { hip: 40, knee: 90, ab: 16 }, legL: { hip: 18, knee: 70, ab: 14 },
      armR: { sh: 158, el: 10, ab: 72 }, armL: { sh: 150, el: 14, ab: 72 },
    },
    {
      yaw: 72, headYaw: 82, headTilt: -8, pitch: 4, bob: 1, faceMood: 'joy', hairLag: { x: 0, y: -1 },
      legR: { hip: 14, knee: 36, ab: 10 }, legL: { hip: -4, knee: 30, ab: 10 },
      armR: { sh: 150, el: 22, ab: 40 }, armL: { sh: 24, el: 92, ab: 26 },
    },
    {
      yaw: 76, headYaw: 84, headTilt: -10, pitch: 2, bob: -0.8, faceMood: 'joy',
      legR: { hip: 10, knee: 22, ab: 14 }, legL: { hip: -8, knee: 18, ab: 14 },
      armR: { sh: 24, el: 6, ab: 84 }, armL: { sh: 24, el: 6, ab: 84 },
    },
    {
      yaw: 80, headYaw: 88, headTilt: -14, pitch: -2, bob: 4, faceMood: 'joy', hairLag: { x: 0, y: 1 },
      legR: { hip: 30, knee: 70, ab: 16 }, legL: { hip: 4, knee: 44, ab: 16 },
      armR: { sh: 166, el: 8, ab: 62 }, armL: { sh: 160, el: 10, ab: 62 },
    },
    {
      yaw: 84, headYaw: 90, headTilt: -8, pitch: 2, faceMood: 'joy',
      legR: { hip: 6, knee: 12, ab: 12 }, legL: { hip: -6, knee: 14, ab: 12 },
      armR: { sh: 146, el: 18, ab: 40 }, armL: { sh: 140, el: 20, ab: 40 },
    },
  ];

  // 6f throw-in: ball held -> carried far behind the head with the back arched like a bow -> coil
  // -> overhead release (f=3) -> whip follow -> recover (both feet stay planted: zero lift)
  // v12.38.1: a longer split stance (hips +-26) and a deeper bow so the release whips through wider
  const throwIn: SdPose[] = [
    {
      yaw: 24, headYaw: 50, headTilt: -2, pitch: 8, dx: 0.2, faceMood: 'determined',
      legR: { hip: 20, knee: 30, ab: 10 }, legL: { hip: -18, knee: 26, ab: 10 },
      armR: { sh: 76, el: 84, ab: 30 }, armL: { sh: 70, el: 88, ab: 30 },
    },
    {
      yaw: 24, headYaw: 50, headTilt: -12, pitch: -28, dx: -1.0, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 16, knee: 28, ab: 10 }, legL: { hip: -24, knee: 32, ab: 10 },
      armR: { sh: 172, el: 72, ab: 72 }, armL: { sh: 168, el: 76, ab: 72 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: -10, pitch: -20, dx: -0.8, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 18, knee: 22, ab: 10 }, legL: { hip: -24, knee: 26, ab: 10 },
      armR: { sh: 174, el: 34, ab: 58 }, armL: { sh: 170, el: 36, ab: 58 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 2, pitch: 12, dx: 0.6, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 22, knee: 22, ab: 10 }, legL: { hip: -26, knee: 16, ab: 10 },
      armR: { sh: 132, el: 4, ab: 26 }, armL: { sh: 126, el: 6, ab: 26 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 6, pitch: 26, dx: 1.3, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 26, knee: 28, ab: 10 }, legL: { hip: -26, knee: 14, ab: 10 },
      armR: { sh: 98, el: 4, ab: 18 }, armL: { sh: 92, el: 6, ab: 18 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 2, pitch: 12, dx: 0.3, faceMood: 'determined',
      legR: { hip: 18, knee: 22, ab: 10 }, legL: { hip: -16, knee: 18, ab: 10 },
      armR: { sh: 66, el: 14, ab: 16 }, armL: { sh: 60, el: 16, ab: 16 },
    },
  ];

  // v12.39 6f first-touch trap (side-on): the cushioning foot goes out to meet the ball, gives with
  // it on contact (knee folds, sole back), sets it in front, then the body steps into the carry
  const receiveTrap: SdPose[] = [
    {
      yaw: 24, headYaw: 40, headTilt: 16, pitch: -2, bob: 0, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 34, knee: 26, ab: 14, toe: 70 }, legL: { hip: -4, knee: 22, ab: 6 },
      armR: { sh: 30, el: 28, ab: 44 }, armL: { sh: 36, el: 24, ab: 56 },
    },
    {
      yaw: 24, headYaw: 40, headTilt: 20, pitch: -4, bob: -0.4, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 26, knee: 40, ab: 18, toe: 60 }, legL: { hip: -2, knee: 30, ab: 6 },
      armR: { sh: 38, el: 22, ab: 58 }, armL: { sh: 44, el: 20, ab: 64 },
    },
    {
      yaw: 24, headYaw: 42, headTilt: 20, pitch: 0, bob: -1.2, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 10, knee: 58, ab: 14, toe: 30 }, legL: { hip: 4, knee: 40, ab: 6 },
      armR: { sh: 30, el: 26, ab: 54 }, armL: { sh: 34, el: 24, ab: 60 },
    },
    {
      yaw: 24, headYaw: 46, headTilt: 14, pitch: 6, bob: -0.8, faceMood: 'confident', hairLag: { x: 0, y: 1 },
      legR: { hip: 4, knee: 34, ab: 8 }, legL: { hip: 10, knee: 30, ab: 6 },
      armR: { sh: 16, el: 32, ab: 36 }, armL: { sh: 20, el: 30, ab: 42 },
    },
    {
      yaw: 24, headYaw: 50, headTilt: 8, pitch: 10, bob: -0.2, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: -14, knee: 30, ab: 6 }, legL: { hip: 24, knee: 26, ab: 6 },
      armR: { sh: 28, el: 36, ab: 24 }, armL: { sh: -16, el: 34, ab: 28 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 4, pitch: 10, bob: -0.6, faceMood: 'confident',
      legR: { hip: 18, knee: 24, ab: 6 }, legL: { hip: -12, knee: 30, ab: 6 },
      armR: { sh: -14, el: 34, ab: 24 }, armL: { sh: 22, el: 32, ab: 26 },
    },
  ];

  // v12.42 6f dribble cut: plant the standing foot, the outside of the boot drags the ball across,
  // the hips swing through the new line and he pushes off out of the cut (dust at the plant)
  const dribbleCut: SdPose[] = [
    {
      yaw: 30, headYaw: 50, headTilt: 12, pitch: 12, bob: -0.4, torsoYaw: 8, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 22, knee: 30, ab: 10, toe: 96 }, legL: { hip: -18, knee: 26, ab: 8 },
      armR: { sh: -18, el: 40, ab: 46 }, armL: { sh: 26, el: 40, ab: 52 },
    },
    {
      yaw: 34, headYaw: 46, headTilt: 14, pitch: 16, roll: -8, bob: -1.2, dx: -0.6, torsoYaw: 14, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 4, knee: 52, ab: 34, toe: 70 }, legL: { hip: 14, knee: 44, ab: 14 },
      armR: { sh: -34, el: 30, ab: 68 }, armL: { sh: 40, el: 34, ab: 70 },
    },
    {
      yaw: 40, headYaw: 40, headTilt: 12, pitch: 18, roll: -12, bob: -1.6, dx: -1.0, torsoYaw: 4, faceMood: 'determined', hairLag: { x: -1, y: 1 },
      legR: { hip: -16, knee: 48, ab: 44, toe: 40 }, legL: { hip: 18, knee: 52, ab: 16 },
      armR: { sh: -40, el: 26, ab: 78 }, armL: { sh: 46, el: 30, ab: 76 },
    },
    {
      yaw: 34, headYaw: 36, headTilt: 8, pitch: 16, roll: -6, bob: -0.8, dx: 0.4, torsoYaw: -10, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: -28, knee: 40, ab: 18 }, legL: { hip: 24, knee: 38, ab: 10 },
      armR: { sh: 30, el: 36, ab: 54 }, armL: { sh: -24, el: 40, ab: 50 },
    },
    {
      yaw: 28, headYaw: 40, headTilt: 6, pitch: 14, bob: 0.8, dx: 1.2, torsoYaw: -6, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 26, knee: 24, ab: 8 }, legL: { hip: -30, knee: 46, ab: 8 },
      armR: { sh: -26, el: 42, ab: 40 }, armL: { sh: 30, el: 40, ab: 44 },
    },
    {
      yaw: 28, headYaw: 46, headTilt: 6, pitch: 12, bob: 0.2, dx: 0.6, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: 8, knee: 30, ab: 6, toe: 110 }, legL: { hip: -12, knee: 30, ab: 6 },
      armR: { sh: -10, el: 44, ab: 40 }, armL: { sh: 16, el: 42, ab: 42 },
    },
  ];

  // v12.42 6f sole-roll turn: the sole goes on top of the ball, rolls it back across the body,
  // the hips open through the turn and the first touch takes it away on the new side
  const soleRollTurn: SdPose[] = [
    {
      yaw: 26, headYaw: 44, headTilt: 18, pitch: 8, bob: -0.2, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 38, knee: 34, ab: 10, toe: 128 }, legL: { hip: -6, knee: 24, ab: 6 },
      armR: { sh: 24, el: 34, ab: 48 }, armL: { sh: 30, el: 32, ab: 56 },
    },
    {
      yaw: 30, headYaw: 40, headTilt: 20, pitch: 4, roll: 6, bob: -0.6, dx: -0.8, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 16, knee: 46, ab: 22, toe: 136 }, legL: { hip: -2, knee: 30, ab: 8 },
      armR: { sh: 30, el: 30, ab: 62 }, armL: { sh: 40, el: 30, ab: 66 },
    },
    {
      yaw: 52, headYaw: 30, headTilt: 18, pitch: 6, roll: 8, bob: -1.0, dx: -1.4, torsoYaw: -14, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: -8, knee: 52, ab: 30, toe: 120 }, legL: { hip: 6, knee: 40, ab: 12 },
      armR: { sh: 20, el: 34, ab: 72 }, armL: { sh: 46, el: 28, ab: 74 },
    },
    {
      yaw: 78, headYaw: 20, headTilt: 14, pitch: 10, roll: 4, bob: -1.2, dx: -0.6, torsoYaw: -20, faceMood: 'determined', hairLag: { x: 1, y: 1 },
      legR: { hip: -20, knee: 44, ab: 26 }, legL: { hip: 12, knee: 46, ab: 18 },
      armR: { sh: -16, el: 36, ab: 66 }, armL: { sh: 36, el: 32, ab: 70 },
    },
    {
      yaw: 60, headYaw: 16, headTilt: 10, pitch: 12, bob: -0.4, dx: 0.8, torsoYaw: -8, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 24, knee: 30, ab: 12, toe: 100 }, legL: { hip: -18, knee: 36, ab: 10 },
      armR: { sh: -24, el: 40, ab: 48 }, armL: { sh: 26, el: 40, ab: 52 },
    },
    {
      yaw: 40, headYaw: 30, headTilt: 6, pitch: 12, bob: 0.6, dx: 1.2, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: -14, knee: 40, ab: 6 }, legL: { hip: 22, knee: 26, ab: 6 },
      armR: { sh: 24, el: 42, ab: 40 }, armL: { sh: -18, el: 44, ab: 42 },
    },
  ];

  // v12.42 6f chest trap: arms open wide, the chest leans back to meet the dropping ball, gives
  // with it (knees fold, shoulders roll forward) and drops it onto the front foot
  const chestTrap: SdPose[] = [
    {
      yaw: 30, headYaw: 46, headTilt: -14, pitch: -6, bob: 0.4, faceMood: 'determined', hairLag: { x: 0, y: -1 },
      legR: { hip: 10, knee: 18, ab: 8 }, legL: { hip: -8, knee: 20, ab: 8 },
      armR: { sh: 40, el: 30, ab: 70 }, armL: { sh: 44, el: 28, ab: 74 },
    },
    {
      yaw: 30, headYaw: 46, headTilt: -10, pitch: -16, bob: 0, dx: -0.8, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: 14, knee: 24, ab: 10 }, legL: { hip: -6, knee: 26, ab: 10 },
      armR: { sh: 56, el: 22, ab: 86 }, armL: { sh: 60, el: 20, ab: 88 },
    },
    {
      yaw: 30, headYaw: 46, headTilt: 4, pitch: -22, bob: -0.6, dx: -1.4, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 16, knee: 36, ab: 12 }, legL: { hip: -4, knee: 38, ab: 12 },
      armR: { sh: 60, el: 26, ab: 90 }, armL: { sh: 64, el: 24, ab: 90 },
    },
    {
      yaw: 30, headYaw: 46, headTilt: 16, pitch: -6, bob: -1.2, dx: -0.6, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 18, knee: 46, ab: 12 }, legL: { hip: 0, knee: 44, ab: 12 },
      armR: { sh: 40, el: 36, ab: 70 }, armL: { sh: 44, el: 34, ab: 72 },
    },
    {
      yaw: 28, headYaw: 48, headTilt: 20, pitch: 8, bob: -0.8, dx: 0.2, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 26, knee: 30, ab: 10, toe: 100 }, legL: { hip: -10, knee: 32, ab: 8 },
      armR: { sh: 18, el: 40, ab: 48 }, armL: { sh: 24, el: 38, ab: 52 },
    },
    {
      yaw: 28, headYaw: 50, headTilt: 10, pitch: 10, bob: 0.2, dx: 0.8, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: 6, knee: 28, ab: 6 }, legL: { hip: -14, knee: 26, ab: 6 },
      armR: { sh: -12, el: 40, ab: 36 }, armL: { sh: 18, el: 40, ab: 40 },
    },
  ];

  // v12.42 6f keeper sweep clear: off his line at full stretch, a long plant, the big swing through
  // the ball (gloves flung out for balance) and the follow-through hop
  const gkSweepClear: SdPose[] = [
    {
      yaw: 24, headYaw: 50, headTilt: 10, pitch: 14, bob: 0.6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -26, knee: 50, ab: 8 }, legL: { hip: 30, knee: 18, ab: 8 },
      armR: { sh: 40, el: 50, ab: 30 }, armL: { sh: -30, el: 50, ab: 30 },
    },
    {
      yaw: 22, headYaw: 50, headTilt: 12, pitch: 6, roll: -6, torsoYaw: 18, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -64, knee: 108, ab: 8 }, legL: { hip: 10, knee: 30, ab: 6 },
      armR: { sh: -56, el: 20, ab: 52 }, armL: { sh: 104, el: 14, ab: 74 },
    },
    {
      yaw: 22, headYaw: 50, headTilt: 14, pitch: 10, torsoYaw: 0, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 28, knee: 12, ab: 6, toe: 96 }, legL: { hip: 2, knee: 30, ab: 6 },
      smear: { leg: 'R', hip: -64, knee: 108 },
      armR: { sh: 20, el: 24, ab: 60 }, armL: { sh: 60, el: 20, ab: 70 },
    },
    {
      yaw: 22, headYaw: 52, headTilt: 4, pitch: -2, roll: 4, torsoYaw: -12, bob: 1.2, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 84, knee: 8, ab: 6 }, legL: { hip: -10, knee: 22, ab: 6 },
      armR: { sh: 70, el: 18, ab: 72 }, armL: { sh: -26, el: 22, ab: 64 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 2, pitch: 4, torsoYaw: -6, bob: 1.6, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 46, knee: 30, ab: 6 }, legL: { hip: -14, knee: 36, ab: 6 },
      armR: { sh: 40, el: 30, ab: 50 }, armL: { sh: 4, el: 30, ab: 46 },
    },
    {
      yaw: 26, headYaw: 54, headTilt: 0, pitch: 8, bob: -0.8, faceMood: 'confident',
      legR: { hip: 14, knee: 34, ab: 8 }, legL: { hip: -8, knee: 30, ab: 8 },
      armR: { sh: 16, el: 40, ab: 30 }, armL: { sh: 12, el: 40, ab: 32 },
    },
  ];

  // ==========================================================================
  // v12.44 high-speed gaits (8f, distance-synced) - three cousins of the off-ball sprint
  // ==========================================================================
  // 치달: v12.54 the deepest drive of all (pitch 23), eyes down on the ball rolling ahead (+8), wide
  // balancing arms and a long flight off every push
  const knockOnSprint = streamSprintHair(
    gaitFrames(KNOCK_ON_SPRINT_KEYS, 8, {
      hipScale: SD_GAIT_OPEN_HIP_SCALE.knock_on_sprint,
      yaw: 18,
      headYaw: 50,
      pitch: 23,
      armGain: 1.12,
      armOffset: 4,
      elbow: 82,
      armAb: 24,
      faceMood: 'determined',
      headTilt: () => 8,
      touchToe: 122,
      bob: [3.8, -1.1, 0.3, 2.1],
      torsoGain: 0.38,
    }),
  );
  // ball glued to the boot at pace: v12.54 a low centre (pitch 16, a shallow bounce that squats on
  // contact), both arms spread wide for balance (armAb 40), the eyes flick between the ball (+10) and
  // the man in front (+3)
  const dribbleSprint = streamSprintHair(
    gaitFrames(DRIBBLE_SPRINT_KEYS, 8, {
      hipScale: 0.96,
      yaw: 26,
      headYaw: 52,
      pitch: 16,
      armGain: 0.8,
      armOffset: 10,
      elbow: 60,
      armAb: 40,
      faceMood: 'determined',
      headTilt: (k) => (k <= 2 ? 10 : 3),
      touchToe: 116,
      legAb: 5,
      bob: [1.7, -1.4, -0.2, 1.0],
      torsoGain: 0.3,
    }),
  );
  // the chase: v12.54 a recovery run flat out (pitch 19), the head locked on the man / ball (38, a
  // fixed stare) while the shoulders wrench against the hips (torsoGain 0.45), and the arms thrash -
  // the elbow opens and closes and the arms flare out on alternate frames
  const chaseSprint = streamSprintHair(
    gaitFrames(CHASE_SPRINT_KEYS, 8, {
      hipScale: SD_GAIT_OPEN_HIP_SCALE.chase_sprint,
      // v12.73 more profile and a harder thrash so the chase never reads as the plain sprint
      yaw: 22,
      headYaw: 36,
      pitch: 19,
      armGain: 1.4,
      armOffset: 12,
      elbow: 76,
      armAb: 30,
      faceMood: 'determined',
      headTilt: () => 3,
      bob: [2.6, -1.0, 0.2, 1.5],
      torsoGain: 0.45,
    }).map((f, k) => ({
      ...f,
      armR: { ...f.armR, el: f.armR.el + (k % 2 === 0 ? 14 : -10), ab: k % 2 === 0 ? 38 : 26 },
      armL: { ...f.armL, el: f.armL.el + (k % 2 === 0 ? -10 : 14), ab: k % 2 === 0 ? 26 : 38 },
    })),
  );
  // v12.54 jostle sprint: flat out beside the other man - the spine leans into him (roll), the near
  // arm is held out bent as a fend / a shoulder braced for the bump, the far arm keeps pumping
  const jostleSprint = gaitFrames(CHASE_SPRINT_KEYS, 8, {
    hipScale: SD_GAIT_OPEN_HIP_SCALE.jostle_sprint,
    yaw: 30,
    headYaw: 40,
    pitch: 14,
    armGain: 0.9,
    armOffset: 10,
    elbow: 74,
    armAb: 24,
    faceMood: 'determined',
    headTilt: () => 3,
    bob: [2.0, -0.8, 0.2, 1.2],
    torsoGain: 0.32,
  }).map((f, k) => ({
    ...f,
    // v12.74 the shoulder goes into the man (roll 18-22) and the near forearm bars across him
    roll: k % 4 === 3 ? 22 : 18 + (k % 4) * 1.2,
    torsoYaw: 10 + (k % 2) * 4,
    armR: { sh: 70 + (k % 2) * 6, el: 64, ab: 30 + (k % 4) * 2 },
  }));

  // ==========================================================================
  // v12.44 team-play one-shots (6f)
  // ==========================================================================
  // back-heel lay-off: plant ahead of the ball -> step over it -> chamber the heel -> flick it back
  // (heel smear) -> heel high follow-through -> turn the head to see it arrive
  const backheelPass: SdPose[] = [
    {
      yaw: 26, headYaw: 50, headTilt: 10, pitch: 10, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 18, knee: 40, ab: 8 }, legL: { hip: -22, knee: 30, ab: 8 },
      armR: { sh: -20, el: 40, ab: 34 }, armL: { sh: 26, el: 40, ab: 40 },
    },
    {
      yaw: 26, headYaw: 48, headTilt: 14, pitch: 14, bob: -0.4, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 36, knee: 72, ab: 10 }, legL: { hip: 6, knee: 24, ab: 10 },
      armR: { sh: -30, el: 34, ab: 52 }, armL: { sh: 34, el: 36, ab: 58 },
    },
    {
      yaw: 28, headYaw: 46, headTilt: 18, pitch: 18, bob: -1.0, torsoYaw: 10, faceMood: 'determined', hairLag: { x: -1, y: 1 },
      legR: { hip: -2, knee: 104, ab: 12 }, legL: { hip: 14, knee: 32, ab: 12 },
      armR: { sh: -38, el: 28, ab: 66 }, armL: { sh: 40, el: 30, ab: 70 },
    },
    {
      yaw: 28, headYaw: 44, headTilt: 20, pitch: 22, bob: -1.2, torsoYaw: 4, faceMood: 'determined', hairLag: { x: 1, y: 1 },
      legR: { hip: -48, knee: 34, ab: 10, toe: 62 }, legL: { hip: 18, knee: 36, ab: 12 },
      smear: { leg: 'R', hip: -2, knee: 104 },
      armR: { sh: 30, el: 30, ab: 74 }, armL: { sh: -30, el: 30, ab: 78 },
    },
    {
      yaw: 28, headYaw: 40, headTilt: 16, pitch: 18, bob: -0.6, torsoYaw: -6, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: -62, knee: 52, ab: 8, toe: 70 }, legL: { hip: 16, knee: 30, ab: 10 },
      armR: { sh: 38, el: 34, ab: 62 }, armL: { sh: -24, el: 34, ab: 66 },
    },
    {
      yaw: 34, headYaw: 74, headTilt: 6, pitch: 9, bob: 0.2, torsoYaw: -10, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: -16, knee: 34, ab: 8 }, legL: { hip: 10, knee: 26, ab: 8 },
      armR: { sh: 14, el: 40, ab: 40 }, armL: { sh: -6, el: 40, ab: 44 },
    },
  ];

  // first-time scoop flick: on the run -> knee opens -> instep slides under the ball (smear) -> lift
  // with the trunk easing back and the eyes on the ball rising -> land -> carry on
  const firstTimeFlick: SdPose[] = [
    {
      yaw: 24, headYaw: 52, headTilt: 8, pitch: 10, bob: 0.6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -32, knee: 62, ab: 6 }, legL: { hip: 30, knee: 22, ab: 6 },
      armR: { sh: 34, el: 70, ab: 18 }, armL: { sh: -30, el: 64, ab: 18 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 12, pitch: 8, bob: -0.4, torsoYaw: 8, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 8, knee: 76, ab: 28 }, legL: { hip: 12, knee: 30, ab: 8 },
      armR: { sh: -16, el: 40, ab: 48 }, armL: { sh: 36, el: 36, ab: 56 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 12, pitch: 4, bob: -0.6, torsoYaw: 2, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 34, knee: 30, ab: 20, toe: 132 }, legL: { hip: 4, knee: 30, ab: 8 },
      smear: { leg: 'R', hip: 8, knee: 76 },
      armR: { sh: 20, el: 34, ab: 62 }, armL: { sh: 40, el: 30, ab: 66 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: -10, pitch: -6, bob: 0.4, torsoYaw: -8, faceMood: 'determined', hairLag: { x: 1, y: -1 },
      legR: { hip: 60, knee: 14, ab: 12, toe: 120 }, legL: { hip: -6, knee: 24, ab: 8 },
      armR: { sh: 46, el: 28, ab: 74 }, armL: { sh: 30, el: 26, ab: 78 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: -6, pitch: 4, bob: -0.8, torsoYaw: -4, faceMood: 'confident', hairLag: { x: 0, y: 1 },
      legR: { hip: 30, knee: 32, ab: 8 }, legL: { hip: -14, knee: 30, ab: 8 },
      armR: { sh: 24, el: 36, ab: 50 }, armL: { sh: 10, el: 36, ab: 54 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 2, pitch: 9, bob: 0.4, faceMood: 'confident', hairLag: { x: -1, y: 0 },
      legR: { hip: -12, knee: 40, ab: 6 }, legL: { hip: 26, knee: 32, ab: 6 },
      armR: { sh: 26, el: 60, ab: 22 }, armL: { sh: -22, el: 56, ab: 22 },
    },
  ];

  // the dummy: wide-legged over the ball -> sells the touch (shoulders and trunk twist) -> lets it run
  // between the feet with the hips swung the other way -> holds the sell -> spins and goes
  const dummyLeave: SdPose[] = [
    {
      yaw: 30, headYaw: 50, headTilt: 12, pitch: 10, bob: -0.4, faceMood: 'determined', hairLag: { x: 0, y: 0 },
      legR: { hip: 14, knee: 34, ab: 24 }, legL: { hip: -10, knee: 32, ab: 24 },
      armR: { sh: 16, el: 40, ab: 48 }, armL: { sh: 10, el: 40, ab: 50 },
    },
    {
      yaw: 32, headYaw: 56, headTilt: 14, pitch: 13, roll: -10, dx: -1.0, bob: -0.8, torsoYaw: 16, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 28, knee: 46, ab: 12 }, legL: { hip: -8, knee: 36, ab: 22 },
      armR: { sh: 34, el: 34, ab: 62 }, armL: { sh: -12, el: 36, ab: 58 },
    },
    {
      yaw: 34, headYaw: 72, headTilt: 14, pitch: 14, roll: 12, dx: 1.2, bob: -1.4, torsoYaw: -18, faceMood: 'determined', hairLag: { x: -1, y: 1 },
      legR: { hip: -12, knee: 40, ab: 36 }, legL: { hip: 16, knee: 40, ab: 36 },
      armR: { sh: -18, el: 30, ab: 78 }, armL: { sh: 42, el: 30, ab: 80 },
    },
    {
      yaw: 36, headYaw: 80, headTilt: 10, pitch: 12, roll: 16, dx: 1.8, bob: -1.2, torsoYaw: -14, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -18, knee: 44, ab: 40 }, legL: { hip: 20, knee: 42, ab: 38 },
      armR: { sh: -26, el: 26, ab: 84 }, armL: { sh: 50, el: 26, ab: 86 },
    },
    {
      yaw: 46, headYaw: 60, headTilt: 6, pitch: 14, roll: 6, dx: 0.6, bob: -0.2, torsoYaw: -6, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 32, knee: 72, ab: 14 }, legL: { hip: -30, knee: 30, ab: 12 },
      armR: { sh: -40, el: 70, ab: 30 }, armL: { sh: 42, el: 74, ab: 30 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 2, pitch: 12, bob: 1.2, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -34, knee: 42, ab: 6 }, legL: { hip: 44, knee: 74, ab: 6 },
      armR: { sh: 50, el: 90, ab: 16 }, armL: { sh: -42, el: 82, ab: 16 },
    },
  ];

  // chip / dink: plant -> short backswing -> toe slides under the ball with the trunk easing back
  // (smear) -> it rises, arms open -> eyes up following the arc -> settle
  const chipDink: SdPose[] = [
    {
      yaw: 24, headYaw: 50, headTilt: 12, pitch: 8, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -20, knee: 50, ab: 6 }, legL: { hip: 20, knee: 22, ab: 6 },
      armR: { sh: 20, el: 50, ab: 30 }, armL: { sh: -16, el: 46, ab: 30 },
    },
    {
      yaw: 24, headYaw: 50, headTilt: 14, pitch: 4, torsoYaw: 10, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -38, knee: 76, ab: 8 }, legL: { hip: 8, knee: 28, ab: 6 },
      armR: { sh: -30, el: 30, ab: 48 }, armL: { sh: 44, el: 30, ab: 58 },
    },
    {
      yaw: 24, headYaw: 50, headTilt: 14, pitch: -8, torsoYaw: 2, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 18, knee: 26, ab: 8, toe: 140 }, legL: { hip: 2, knee: 30, ab: 6 },
      smear: { leg: 'R', hip: -38, knee: 76 },
      armR: { sh: 24, el: 30, ab: 64 }, armL: { sh: 34, el: 28, ab: 70 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: -10, pitch: -14, bob: 0.2, torsoYaw: -6, faceMood: 'confident', hairLag: { x: 1, y: -1 },
      legR: { hip: 42, knee: 14, ab: 6, toe: 128 }, legL: { hip: -6, knee: 26, ab: 6 },
      armR: { sh: 44, el: 22, ab: 80 }, armL: { sh: 40, el: 22, ab: 82 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: -14, pitch: -10, bob: -0.4, torsoYaw: -4, faceMood: 'confident', hairLag: { x: 0, y: -1 },
      legR: { hip: 22, knee: 28, ab: 6 }, legL: { hip: -10, knee: 28, ab: 6 },
      armR: { sh: 36, el: 26, ab: 86 }, armL: { sh: 34, el: 26, ab: 86 },
    },
    {
      yaw: 26, headYaw: 56, headTilt: -4, pitch: 2, bob: -0.6, faceMood: 'confident', hairLag: { x: 0, y: 0 },
      legR: { hip: 6, knee: 26, ab: 6 }, legL: { hip: -8, knee: 24, ab: 6 },
      armR: { sh: 16, el: 34, ab: 52 }, armL: { sh: 12, el: 34, ab: 54 },
    },
  ];

  // diving tap-in: last stride -> launch low at the ball -> full stretch of the front leg (smear) ->
  // toe pokes it home -> land on the forearms / knee -> crouch back up (not a slide: body forward)
  const divingTapIn: SdPose[] = [
    {
      yaw: 20, headYaw: 50, headTilt: 8, pitch: 16, bob: -0.6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -30, knee: 70, ab: 6 }, legL: { hip: 40, knee: 30, ab: 6 },
      armR: { sh: 40, el: 80, ab: 18 }, armL: { sh: -34, el: 70, ab: 18 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: 4, pitch: 30, air: 2, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 58, knee: 24, ab: 6 }, legL: { hip: -40, knee: 22, ab: 6 },
      armR: { sh: -40, el: 30, ab: 30 }, armL: { sh: -30, el: 30, ab: 34 },
    },
    {
      yaw: 18, headYaw: 48, headTilt: 0, pitch: 38, air: 3, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 88, knee: 6, ab: 4, toe: 122 }, legL: { hip: -48, knee: 34, ab: 6 },
      smear: { leg: 'R', hip: 58, knee: 24 },
      armR: { sh: 24, el: 30, ab: 70 }, armL: { sh: 34, el: 30, ab: 72 },
    },
    {
      yaw: 18, headYaw: 48, headTilt: -4, pitch: 40, air: 2, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 94, knee: 2, ab: 4, toe: 132 }, legL: { hip: -42, knee: 50, ab: 6 },
      armR: { sh: 50, el: 24, ab: 60 }, armL: { sh: 56, el: 24, ab: 62 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: 4, pitch: 28, bob: -1.4, faceMood: 'shout', hairLag: { x: 0, y: 1 },
      legR: { hip: 66, knee: 40, ab: 6 }, legL: { hip: -20, knee: 66, ab: 8 },
      armR: { sh: 62, el: 40, ab: 40 }, armL: { sh: 66, el: 38, ab: 42 },
    },
    {
      yaw: 22, headYaw: 52, headTilt: 6, pitch: 22, bob: -1.2, faceMood: 'determined', hairLag: { x: 0, y: 0 },
      legR: { hip: 46, knee: 60, ab: 8 }, legL: { hip: -14, knee: 58, ab: 8 },
      armR: { sh: 44, el: 46, ab: 34 }, armL: { sh: 40, el: 46, ab: 36 },
    },
  ];

  // headed knock-down: load -> spring up eyes on the ball -> peak, neck cocked to the side -> nod it
  // down and across to a team-mate's feet -> drop -> land
  const knockdownHeader: SdPose[] = [
    {
      yaw: 24, headYaw: 54, headTilt: -8, pitch: 14, bob: -1.6, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 30, knee: 66, ab: 8 }, legL: { hip: 26, knee: 62, ab: 8 },
      armR: { sh: -40, el: 32, ab: 20 }, armL: { sh: -36, el: 32, ab: 20 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: -16, pitch: 6, air: 2, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 40, knee: 70, ab: 8 }, legL: { hip: -10, knee: 30, ab: 8 },
      armR: { sh: 112, el: 36, ab: 40 }, armL: { sh: 104, el: 40, ab: 40 },
    },
    {
      yaw: 24, headYaw: 60, headTilt: -10, pitch: -8, roll: 10, air: 5, torsoYaw: 10, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 26, knee: 88, ab: 10 }, legL: { hip: -16, knee: 64, ab: 10 },
      armR: { sh: 80, el: 24, ab: 72 }, armL: { sh: 70, el: 28, ab: 74 },
    },
    {
      yaw: 24, headYaw: 66, headTilt: 20, pitch: 14, roll: 16, air: 4, torsoYaw: -4, faceMood: 'shout', hairLag: { x: -1, y: -1 },
      legR: { hip: 34, knee: 64, ab: 10 }, legL: { hip: -18, knee: 48, ab: 10 },
      armR: { sh: 40, el: 24, ab: 82 }, armL: { sh: 58, el: 22, ab: 84 },
    },
    {
      yaw: 24, headYaw: 60, headTilt: 10, pitch: 8, roll: 6, air: 2, faceMood: 'determined', hairLag: { x: 0, y: -1 },
      legR: { hip: 18, knee: 36, ab: 8 }, legL: { hip: -8, knee: 30, ab: 8 },
      armR: { sh: 30, el: 34, ab: 52 }, armL: { sh: 26, el: 34, ab: 54 },
    },
    {
      yaw: 24, headYaw: 56, headTilt: 4, pitch: 12, bob: -1.2, faceMood: 'determined', hairLag: { x: 0, y: 0 },
      legR: { hip: 24, knee: 54, ab: 8 }, legL: { hip: -12, knee: 44, ab: 8 },
      armR: { sh: 24, el: 44, ab: 32 }, armL: { sh: 18, el: 44, ab: 34 },
    },
  ];

  // ==========================================================================
  // v12.45 motion library: 9 keeper actions, 6 traps, 6 pace gaits, 14 turns / skills / specials.
  // Sparse hand keys on the contact / apex frames, Catmull-Rom in-betweens for the rest.
  // ==========================================================================
  // --- keeper ---------------------------------------------------------------
  // lateral shuffle along the line: set low, gloves out, the feet open and close without crossing
  // low scoop: drops into the long barrier (knee behind the ball), palms scoop it into the chest
  const gkLowScoopCollect = sdFramesFromKeys(8, [
    [0, K({ y: 54, p: 18, bob: -0.6, R: [30, 52, 24], L: [12, 44, 24], aR: [62, 40, 50], aL: [58, 42, 50] })],
    [2, K({ y: 50, p: 36, bob: -2.2, ht: 14, R: [80, 124, 24], L: [-50, 104, 24], aR: [-4, 62, -28], aL: [-6, 64, -28], hl: [0, 1] })],
    [4, K({ y: 50, p: 30, bob: -2.0, ht: 18, R: [78, 120, 24], L: [-46, 100, 24], aR: [-30, 116, -26], aL: [-32, 118, -26] })],
    [6, K({ y: 52, p: 14, bob: -0.8, ht: 10, R: [30, 58, 24], L: [20, 44, 24], aR: [-8, 108, -26], aL: [-10, 110, -26] })],
    [7, K({ y: 55, p: 8, ht: 6, fm: 'confident', R: [10, 22, 24], L: [-6, 20, 24], aR: [0, 102, -26], aL: [-2, 104, -26] })],
  ], false);
  // chest-high catch: the open W set behind the ball, the gloves meet it, give with it, clutch it to the chest
  const gkMidCatch = sdFramesFromKeys(6, [
    [0, K({ y: 56, p: 6, bob: -0.4, R: [18, 34, 22], L: [10, 30, 22], aR: [70, 42, 70], aL: [68, 44, 70] })],
    [2, K({ y: 54, p: 2, ht: -2, R: [42, 40, 22], L: [-30, 30, 22], aR: [78, 6, -26], aL: [76, 8, -26], hl: [0, -1] })],
    [3, K({ y: 54, p: -6, dx: -1, bob: -0.6, R: [40, 46, 22], L: [-28, 36, 22], aR: [46, 68, -26], aL: [44, 70, -26] })],
    [5, K({ y: 56, p: 8, fm: 'confident', R: [12, 26, 22], L: [-4, 24, 22], aR: [0, 102, -26], aL: [-2, 104, -26] })],
  ], false);
  // high claim: knee up for protection, both gloves at full height, pulled down to the chest
  const gkHighClaim = sdFramesFromKeys(8, [
    [0, K({ y: 58, p: 14, bob: -1.6, R: [30, 66, 26], L: [26, 62, 26], aR: [-50, 12, 62], aL: [-46, 14, 62] })],
    [2, K({ y: 56, p: 2, air: 3, ht: -14, R: [90, 76, 38], L: [-30, 30, 24], aR: [130, 40, -26], aL: [128, 42, -26], hl: [0, 1] })],
    [4, K({ y: 56, p: -6, air: 7, ht: -18, fm: 'shout', R: [96, 84, 40], L: [-34, 40, 24], aR: [140, 44, -24], aL: [138, 46, -24], hl: [0, 1] })],
    [5, K({ y: 56, p: 0, air: 5, ht: -6, R: [70, 86, 34], L: [-20, 38, 24], aR: [90, 80, -26], aL: [88, 82, -26] })],
    [7, K({ y: 58, p: 10, bob: -1.2, fm: 'confident', R: [24, 52, 26], L: [10, 44, 26], aR: [0, 102, -26], aL: [-2, 104, -26] })],
  ], false);
  // punch clear: take-off, the near fist cocked, punched up and through, land
  const gkPunchClear = sdFramesFromKeys(8, [
    [0, K({ y: 50, p: 12, bob: -1.4, R: [28, 62, 20], L: [24, 58, 20], aR: [60, 60, 44], aL: [56, 62, 44] })],
    [2, K({ y: 48, p: 0, air: 3, ht: -12, tw: 14, R: [58, 88, 20], L: [-8, 24, 20], aR: [100, 112, 38], aL: [124, 40, 50], hl: [0, 1] })],
    [3, K({ y: 48, p: -4, air: 6, ht: -16, tw: -10, fm: 'shout', R: [84, 84, 20], L: [-42, 36, 20], aR: [120, 0, 34], aL: [-64, 20, 54], hl: [-1, 1] })],
    [4, K({ y: 48, p: -2, air: 6, ht: -10, tw: -14, fm: 'shout', R: [76, 84, 20], L: [-36, 36, 20], aR: [112, 4, 40], aL: [-54, 24, 50] })],
    [6, K({ y: 50, p: 8, air: 2, R: [30, 50, 20], L: [6, 30, 20], aR: [80, 40, 54], aL: [70, 44, 54] })],
    [7, K({ y: 52, p: 12, bob: -1.2, fm: 'confident', R: [22, 48, 20], L: [12, 44, 20], aR: [44, 50, 60], aL: [40, 52, 60] })],
  ], false);
  // low collapse save: the legs go from under him, he falls sideways onto the low shot, gathers it
  const gkLowCollapseSave = sdFramesFromKeys(8, [
    [0, K({ y: 40, p: 12, bob: -0.8, R: [26, 56, 22], L: [20, 52, 22], aR: [56, 46, 44], aL: [52, 48, 44] })],
    [2, K({ y: 30, p: 46, air: 2, ha: 18, af: 2, fm: 'shout', R: [10, 40, 20], L: [-30, 30, 20], aR: [84, 10, -16], aL: [80, 12, -16], hl: [-1, 0] })],
    [4, K({ y: 24, p: 80, ha: 30, af: 3, fm: 'shout', R: [-58, 14, 10], L: [-70, 24, 10], aR: [92, 4, -24], aL: [86, 6, -24], hl: [-1, 0] })],
    [6, K({ y: 26, p: 76, ha: 36, af: 3, R: [-50, 50, 12], L: [-62, 64, 12], aR: [40, 90, -26], aL: [38, 92, -26] })],
    [7, K({ y: 30, p: 58, ha: 30, af: 2, R: [-10, 90, 16], L: [-30, 96, 16], aR: [10, 102, -26], aL: [8, 104, -26] })],
  ], false);
  // 1v1 spread: rushes out, sets low, then the K-block - one knee down, the other leg and both arms
  // flung wide to fill the goal
  const gkOneVOneSpread = sdFramesFromKeys(8, [
    [0, K({ y: 30, p: 16, bob: 1.0, R: [40, 40, 8], L: [-30, 50, 8], aR: [-30, 70, 20], aL: [36, 70, 20] })],
    [2, K({ y: 50, p: 14, bob: -1.6, R: [30, 64, 28], L: [28, 62, 28], aR: [44, 40, 60], aL: [42, 42, 60] })],
    [4, K({ y: 60, p: 10, bob: -2.4, fm: 'shout', R: [62, 106, 32], L: [-8, 30, 42], aR: [36, 8, 86], aL: [32, 10, 88], hl: [0, 1] })],
    [6, K({ y: 60, p: 12, bob: -2.2, R: [58, 102, 30], L: [-10, 34, 40], aR: [40, 12, 82], aL: [36, 14, 84] })],
    [7, K({ y: 54, p: 14, bob: -1.0, R: [32, 66, 24], L: [16, 50, 26], aR: [50, 40, 60], aL: [48, 42, 60] })],
  ], false);
  // underarm throw / roll: ball at the chest, step and swing back, bowl it low along the turf
  const gkThrowRoll = sdFramesFromKeys(8, [
    [0, K({ y: 30, p: 6, R: [4, 20, 8], L: [-4, 18, 8], aR: [40, 112, 26], aL: [38, 114, 26] })],
    [2, K({ y: 28, p: 18, tw: 16, R: [-20, 34, 8], L: [40, 32, 8], aR: [-62, 12, 22], aL: [64, 40, 44] })],
    [4, K({ y: 26, p: 34, bob: -1.6, tw: 4, fm: 'shout', R: [-34, 60, 8], L: [62, 82, 8], aR: [56, 8, 20], aL: [40, 30, 50], hl: [-1, 0] })],
    [6, K({ y: 26, p: 26, bob: -1.0, tw: -10, R: [-30, 52, 8], L: [54, 70, 8], aR: [100, 10, 24], aL: [10, 30, 46] })],
    [7, K({ y: 28, p: 12, fm: 'confident', R: [-8, 30, 8], L: [20, 34, 8], aR: [40, 40, 30], aL: [10, 36, 30] })],
  ], false);
  // punt: ball held out, dropped, the laces swing through on the volley, follow-through hop
  const gkPuntKick = sdFramesFromKeys(8, [
    [0, K({ y: 26, p: 6, R: [-10, 30, 8], L: [12, 26, 8], aR: [74, 70, 30], aL: [72, 72, 30] })],
    [2, K({ y: 24, p: 8, tw: 12, R: [-52, 104, 8], L: [14, 30, 8], aR: [40, 30, 56], aL: [50, 28, 60] })],
    [3, K({ y: 24, p: -12, tw: 0, fm: 'shout', R: [92, 10, 6, 100], L: [-2, 30, 8], aR: [20, 26, 70], aL: [64, 22, 72], sm: { leg: 'R', hip: -52, knee: 104 } })],
    [4, K({ y: 24, p: -24, air: 2, tw: -12, fm: 'shout', R: [122, 8, 6], L: [-12, 26, 8], aR: [70, 18, 72], aL: [-20, 24, 64], hl: [1, 0] })],
    [6, K({ y: 26, p: -6, air: 1, R: [52, 30, 8], L: [-14, 34, 8], aR: [40, 30, 50], aL: [6, 30, 46] })],
    [7, K({ y: 28, p: 6, bob: -0.8, fm: 'confident', R: [12, 32, 8], L: [-8, 30, 8], aR: [16, 40, 30], aL: [12, 40, 32] })],
  ], false);

  // v12.58 diving catch (10f): set -> take-off -> full stretch with both gloves on the ball -> the
  // gloves clasp it -> pulled into the chest in the air -> lands on his side with it -> curls over it
  const gkDiveCatch = sdFramesFromKeys(10, [
    [0, K({ y: 32, hy: 50, ht: 6, p: 20, bob: -1.4, R: [30, 64, 20], L: [10, 52, 20], aR: [62, 44, 36], aL: [58, 48, 36] })],
    [2, K({ y: 26, hy: 48, ht: 2, p: 42, ha: 16, air: 3, af: 2, tw: -6, rch: 1.2, fm: 'shout', R: [26, 72], L: [-30, 14], aR: [92, 10, -16], aL: [88, 12, -16] })],
    // v12.75 the stretch and the clasp: head lifted, gloves flung out past it (armReach)
    [3, K({ y: 20, hy: 44, ht: 6, p: 80, ha: 20, air: 11, af: 4, dx: -2, rch: 1.45, fm: 'shout', hl: [-1, 0], R: [-72, 6], L: [-84, 12], aR: [74, 0, -26], aL: [70, 0, -26] })],
    [4, K({ y: 20, hy: 44, ht: 6, p: 88, ha: 22, air: 10, af: 4, dx: -3, rch: 1.4, fm: 'shout', hl: [-1, 0], R: [-80, 4], L: [-88, 8], aR: [72, 16, -30], aL: [68, 18, -30] })],
    [5, K({ y: 20, hy: 44, ht: 6, p: 86, ha: 32, air: 5, af: 4, dx: -1, rch: 1.15, fm: 'shout', hl: [-1, -1], R: [-72, 24], L: [-82, 40], aR: [62, 72, -28], aL: [60, 74, -28] })],
    [6, K({ y: 20, hy: 46, ht: 4, p: 88, ha: 40, af: 4, R: [-70, 44], L: [-80, 60], aR: [34, 98, -26], aL: [32, 100, -26] })],
    [8, K({ y: 24, hy: 50, ht: 6, p: 80, ha: 44, af: 3, R: [-44, 94], L: [-58, 104], aR: [14, 104, -26], aL: [12, 106, -26] })],
    [9, K({ y: 26, hy: 54, ht: 4, p: 74, ha: 42, af: 3, fm: 'confident', R: [-38, 100], L: [-54, 108], aR: [6, 104, -26], aL: [4, 106, -26] })],
  ], false);

  // --- traps ----------------------------------------------------------------
  // directional inside touch: the inside of the boot takes it across the body onto the new line
  const trapDirectionalInside = sdFramesFromKeys(8, [
    [0, K({ y: 24, hy: 44, ht: 14, p: 2, R: [30, 30, 30, 80], L: [-6, 24, 8], aR: [30, 30, 46], aL: [36, 26, 56] })],
    [2, K({ y: 32, hy: 60, ht: 16, p: 6, tw: 14, bob: -0.6, R: [18, 42, 40, 74], L: [2, 32, 8], aR: [40, 26, 60], aL: [-10, 30, 54] })],
    [4, K({ y: 44, hy: 70, ht: 10, p: 10, tw: 6, bob: -0.8, R: [-12, 40, 10], L: [30, 34, 10], aR: [-20, 40, 40], aL: [30, 40, 44] })],
    [6, K({ y: 50, hy: 72, ht: 6, p: 12, bob: 0.6, R: [40, 46, 6], L: [-30, 40, 6], aR: [-30, 70, 20], aL: [36, 70, 20] })],
    [7, K({ y: 52, hy: 74, ht: 4, p: 12, fm: 'confident', R: [10, 70, 6], L: [-16, 30, 6], aR: [-10, 70, 18], aL: [20, 70, 18] })],
  ], false);
  // outside-of-the-boot touch into space without breaking stride
  const trapOutsideSpeed = sdFramesFromKeys(8, [
    [0, K({ y: 24, ht: 10, p: 12, bob: 1.0, R: [40, 30, 4], L: [-34, 40, 4], aR: [-36, 74, 20], aL: [40, 74, 20] })],
    [2, K({ y: 22, ht: 14, p: 10, tw: -10, bob: -0.4, R: [30, 40, 0, 142], L: [-20, 30, 6], aR: [-20, 60, 34], aL: [44, 60, 40] })],
    [4, K({ y: 22, ht: 8, p: 15, bob: 1.6, R: [-30, 30, 4], L: [56, 40, 4], aR: [50, 80, 18], aL: [-44, 80, 18], hl: [-1, 0] })],
    [6, K({ y: 22, ht: 6, p: 15, bob: -0.6, R: [10, 110, 4], L: [-40, 30, 4], aR: [-30, 80, 18], aL: [36, 80, 18] })],
    [7, K({ y: 22, ht: 6, p: 14, fm: 'confident', bob: 0.4, R: [44, 70, 4], L: [-50, 30, 4], aR: [-44, 84, 18], aL: [44, 84, 18] })],
  ], false);
  // sole kill: the studs come down on top of the ball and stop it dead
  const trapSoleKill = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 14, p: 6, R: [30, 40, 10], L: [-8, 26, 8], aR: [24, 34, 40], aL: [30, 32, 44] })],
    [2, K({ y: 26, ht: 18, p: 2, R: [62, 76, 12, 150], L: [-22, 30, 10], aR: [-56, 16, 56], aL: [72, 14, 62] })],
    [3, K({ y: 26, ht: 20, p: 4, bob: -0.6, R: [46, 52, 12, 162], L: [-20, 34, 10], aR: [-50, 18, 58], aL: [66, 16, 64] })],
    [5, K({ y: 26, ht: 16, p: 6, bob: -0.8, R: [28, 50, 12, 158], L: [0, 36, 10], aR: [20, 34, 46], aL: [26, 32, 50] })],
    [7, K({ y: 28, ht: 8, p: 8, fm: 'confident', R: [10, 30, 8], L: [-8, 28, 8], aR: [10, 36, 30], aL: [14, 36, 32] })],
  ], false);
  // thigh: the thigh rises to meet a dropping ball, gives with it, it falls onto the foot
  const trapThigh = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: -12, p: -4, R: [20, 24, 8], L: [-6, 22, 8], aR: [30, 30, 50], aL: [34, 28, 54] })],
    [2, K({ y: 26, ht: 6, p: 0, R: [86, 84, 10], L: [-24, 20, 8], aR: [-62, 10, 60], aL: [78, 8, 66], hl: [0, -1] })],
    [4, K({ y: 26, ht: 14, p: 4, bob: -0.4, R: [66, 96, 10], L: [-18, 26, 8], aR: [-48, 20, 58], aL: [62, 18, 62] })],
    [6, K({ y: 26, ht: 16, p: 8, bob: -0.6, R: [22, 44, 8, 100], L: [-6, 30, 8], aR: [20, 34, 44], aL: [24, 32, 48] })],
    [7, K({ y: 26, ht: 8, p: 10, fm: 'confident', R: [8, 28, 8], L: [-10, 26, 8], aR: [10, 38, 30], aL: [14, 38, 32] })],
  ], false);
  // aerial dead kill: the boot goes up to meet the dropping ball and kills it in the air
  const trapAerialDeadKill = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: -18, p: -6, R: [14, 20, 8], L: [-6, 20, 8], aR: [30, 30, 56], aL: [34, 28, 60] })],
    [2, K({ y: 26, ht: -8, p: -12, R: [100, 40, 10, 122], L: [-6, 24, 10], aR: [40, 20, 78], aL: [44, 20, 82], hl: [0, -1] })],
    [3, K({ y: 26, ht: -2, p: -14, R: [112, 30, 10, 128], L: [-4, 26, 10], aR: [44, 18, 84], aL: [48, 18, 86] })],
    [5, K({ y: 26, ht: 12, p: -2, bob: -0.4, R: [54, 64, 10, 110], L: [-2, 30, 10], aR: [34, 26, 66], aL: [38, 24, 70] })],
    [7, K({ y: 26, ht: 10, p: 8, fm: 'confident', R: [12, 30, 8], L: [-8, 28, 8], aR: [12, 36, 34], aL: [16, 36, 36] })],
  ], false);
  // header cushion: rises on the toes, neck goes soft on contact, the ball drops to the feet
  const trapHeaderCushion = sdFramesFromKeys(8, [
    [0, K({ y: 28, ht: -20, p: -8, R: [10, 24, 8], L: [-6, 22, 8], aR: [30, 34, 52], aL: [34, 32, 56] })],
    [2, K({ y: 28, ht: -24, p: -12, air: 2, R: [30, 40, 8], L: [-22, 30, 8], aR: [-52, 18, 66], aL: [64, 16, 70], hl: [0, 1] })],
    [3, K({ y: 28, ht: -14, p: -18, air: 2, R: [28, 44, 8], L: [-20, 34, 8], aR: [-46, 22, 68], aL: [60, 20, 72], hl: [0, -1] })],
    [5, K({ y: 28, ht: 12, p: 4, bob: -0.8, R: [16, 40, 8], L: [-6, 36, 8], aR: [24, 34, 50], aL: [28, 32, 54] })],
    [7, K({ y: 28, ht: 14, p: 10, fm: 'confident', R: [22, 30, 8, 100], L: [-10, 28, 8], aR: [12, 38, 32], aL: [16, 38, 34] })],
  ], false);

  // --- pace gaits -------------------------------------------------------------
  const walkScanBase = gaitFrames(WALK_SCAN_KEYS, 8, {
    yaw: 32,
    headYaw: 58,
    pitch: 3,
    armGain: 1.2,
    armOffset: 2,
    elbow: 22,
    armAb: 24,
    faceMood: 'confident',
    // a walk never leaves the turf: the mid-stance rise stays sub-pixel (rounds to 0px lift)
    bob: [0.4, -0.3, 0.2, 0.4],
    torsoGain: 0.2,
  });
  // the head checks over each shoulder while walking (scan)
  const walkScan = walkScanBase.map((p, k) => ({ ...p, headYaw: [40, 46, 58, 70, 78, 70, 58, 46][k] }));
  const tempoStride = gaitFrames(TEMPO_STRIDE_KEYS, 8, {
    yaw: 26,
    headYaw: 54,
    pitch: 11,
    armGain: 1.1,
    armOffset: 4,
    elbow: 86,
    armAb: 18,
    faceMood: 'determined',
    bob: [2.8, -0.8, 0.3, 1.6],
    torsoGain: 0.32,
  });
  const dribbleSlowStalk = gaitFrames(STALK_KEYS, 8, {
    hipScale: 1.04,
    yaw: 30,
    headYaw: 52,
    pitch: 16,
    armGain: 0.6,
    armOffset: 12,
    elbow: 52,
    armAb: 36,
    faceMood: 'determined',
    headTilt: (k) => (k % 4 === 0 ? 14 : 8),
    touchToe: 108,
    legAb: 6,
    bob: [0.8, -1.0, -0.2, 0.4],
    torsoGain: 0.24,
  });
  const stopAndGoBurst = gaitFrames(BURST_KEYS, 10, {
    yaw: 22,
    headYaw: 50,
    pitch: 22,
    armGain: 1.18,
    armOffset: 6,
    elbow: 82,
    armAb: 20,
    faceMood: 'determined',
    headTilt: () => 6,
    bob: [3.0, -1.2, -0.4, 0.6, 2.0],
    torsoGain: 0.4,
  });

  // --- turns / skills / specials ---------------------------------------------
  // inside hook: the inside of the boot hooks the ball back and the body pivots 180 over it
  const turnHookInsideOut = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 10, p: 10, R: [36, 34, 10], L: [-20, 30, 8], aR: [-24, 50, 30], aL: [30, 50, 34] })],
    [2, K({ y: 60, ht: 14, p: 12, tw: 12, bob: -0.6, R: [40, 92, 32, 70], L: [-2, 34, 10], aR: [36, 34, 60], aL: [-10, 36, 58] })],
    [4, K({ y: 110, hy: 130, ht: 10, p: 12, bob: -1.0, R: [10, 60, 16], L: [6, 40, 12], aR: [30, 36, 66], aL: [26, 36, 64] })],
    [6, K({ y: 150, hy: 160, ht: 6, p: 12, bob: 0.6, R: [-24, 40, 8], L: [34, 40, 8], aR: [40, 70, 24], aL: [-30, 70, 24] })],
    [7, K({ y: 160, hy: 166, ht: 4, p: 12, fm: 'confident', R: [20, 60, 6], L: [-20, 30, 6], aR: [-20, 70, 20], aL: [30, 70, 20] })],
  ], false);
  // sole drag spin: sole rolls it back, the body spins round through its back
  const turnSoleDragSpin = wrapYaw(sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 14, p: 8, R: [34, 70, 10, 150], L: [-8, 28, 8], aR: [24, 40, 44], aL: [30, 40, 48] })],
    [2, K({ y: -20, hy: 0, ht: 14, p: 10, dx: -1, R: [-6, 84, 12, 156], L: [6, 34, 10], aR: [36, 30, 66], aL: [30, 30, 62], hl: [1, 0] })],
    [4, K({ y: -80, hy: -60, ht: 10, p: 10, bob: -0.6, R: [14, 40, 14], L: [-10, 36, 12], aR: [40, 30, 72], aL: [36, 30, 70], hl: [1, 0] })],
    [6, K({ y: -140, hy: -150, ht: 8, p: 10, R: [-20, 40, 10], L: [26, 40, 10], aR: [34, 40, 60], aL: [30, 40, 58], hl: [-1, 0] })],
    [7, K({ y: -170, hy: -175, ht: 6, p: 12, fm: 'confident', R: [24, 50, 8], L: [-20, 34, 8], aR: [-20, 60, 30], aL: [28, 60, 30] })],
  ], false));
  // in-front lift turn: the instep lifts the ball up in front, he turns under it as it drops
  const turnInfrontLift = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 14, p: 8, R: [26, 26, 10, 132], L: [-8, 26, 8], aR: [24, 40, 40], aL: [30, 40, 44] })],
    [2, K({ y: 30, ht: -6, p: -6, R: [64, 30, 10, 120], L: [-6, 22, 8], aR: [40, 26, 66], aL: [44, 26, 70], hl: [0, -1] })],
    [4, K({ y: 80, hy: 100, ht: -10, p: -2, air: 1, R: [30, 60, 12], L: [10, 40, 12], aR: [44, 30, 74], aL: [40, 30, 72] })],
    [6, K({ y: 140, hy: 150, ht: 6, p: 6, R: [30, 44, 10], L: [-10, 34, 10], aR: [30, 36, 54], aL: [26, 36, 52] })],
    [7, K({ y: 156, hy: 160, ht: 10, p: 10, fm: 'confident', R: [12, 36, 8, 100], L: [-12, 30, 8], aR: [14, 40, 34], aL: [18, 40, 36] })],
  ], false);
  // V-drag: sole pulls it back, the inside pushes it out sideways, away
  const skillVDrag = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 14, p: 8, R: [32, 72, 10, 150], L: [-8, 28, 8], aR: [22, 40, 42], aL: [28, 40, 46] })],
    [2, K({ y: 28, ht: 16, p: 12, dx: -1.2, bob: -0.6, R: [-10, 80, 12, 152], L: [8, 36, 10], aR: [34, 30, 60], aL: [-14, 34, 58] })],
    [4, K({ y: 40, hy: 66, ht: 14, p: 12, tw: 14, bob: -0.8, R: [20, 32, 38, 70], L: [6, 38, 12], aR: [40, 30, 70], aL: [-20, 34, 66], hl: [-1, 0] })],
    [6, K({ y: 56, hy: 72, ht: 8, p: 14, bob: 0.8, R: [-30, 40, 8], L: [40, 44, 8], aR: [44, 74, 20], aL: [-36, 74, 20] })],
    [7, K({ y: 60, hy: 74, ht: 6, p: 14, fm: 'confident', R: [30, 80, 6], L: [-24, 30, 6], aR: [-30, 74, 18], aL: [36, 74, 18] })],
  ], false);
  // Berbatov turn: the outside of the boot kills the ball dead in the air, then a spin away (10f)
  const skillBerbatovTurn = sdFramesFromKeys(10, [
    [0, K({ y: 26, ht: -14, p: -4, R: [12, 22, 8], L: [-6, 20, 8], aR: [30, 30, 54], aL: [34, 28, 58] })],
    [2, K({ y: 26, ht: -6, p: -10, R: [88, 44, 6, 140], L: [-6, 24, 10], aR: [44, 22, 78], aL: [48, 22, 82], hl: [0, -1] })],
    [4, K({ y: 30, ht: 10, p: -2, bob: -0.4, R: [46, 70, 8, 128], L: [-2, 30, 10], aR: [36, 26, 70], aL: [40, 24, 74] })],
    [6, K({ y: 80, hy: 100, ht: 12, p: 8, bob: -0.8, R: [16, 52, 16], L: [-6, 36, 14], aR: [40, 30, 76], aL: [36, 30, 74], hl: [1, 0] })],
    [8, K({ y: 140, hy: 150, ht: 8, p: 10, R: [-20, 40, 10], L: [28, 40, 10], aR: [34, 40, 60], aL: [30, 40, 58], hl: [-1, 0] })],
    [9, K({ y: 160, hy: 164, ht: 6, p: 12, fm: 'confident', R: [24, 56, 8], L: [-22, 32, 8], aR: [-22, 66, 26], aL: [30, 66, 26] })],
  ], false);
  // McGeady spin: sole drag back, then the outside of the same foot spins him 180 away
  const skillMcgeadySpin = wrapYaw(sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 12, p: 10, R: [36, 70, 10, 150], L: [-10, 28, 8], aR: [-20, 50, 34], aL: [30, 50, 38] })],
    [2, K({ y: -10, hy: 10, ht: 14, p: 10, dx: -1, bob: -0.6, R: [-8, 86, 12, 154], L: [8, 36, 10], aR: [36, 30, 68], aL: [30, 30, 64], hl: [1, 0] })],
    [4, K({ y: -70, hy: -50, ht: 10, p: 12, bob: -1.0, R: [20, 40, 4, 140], L: [-6, 38, 14], aR: [44, 30, 76], aL: [40, 30, 74], hl: [1, 0] })],
    [6, K({ y: -140, hy: -150, ht: 8, p: 12, bob: 0.6, R: [-24, 40, 8], L: [34, 44, 8], aR: [40, 72, 24], aL: [-30, 72, 24], hl: [-1, 0] })],
    [7, K({ y: -170, hy: -176, ht: 6, p: 12, fm: 'confident', R: [28, 70, 6], L: [-24, 30, 6], aR: [-26, 72, 20], aL: [34, 72, 20] })],
  ], false));
  // Ronaldo chop: the kicking foot whips the ball behind the standing leg, hard change of direction
  const skillRonaldoChop = sdFramesFromKeys(8, [
    [0, K({ y: 24, ht: 8, p: 14, bob: 1.0, R: [44, 34, 6], L: [-36, 40, 6], aR: [-38, 76, 20], aL: [42, 76, 20] })],
    [2, K({ y: 26, ht: 12, p: 12, tw: 16, bob: -0.6, R: [10, 96, 2], L: [24, 34, 8], aR: [44, 30, 66], aL: [-24, 34, 62] })],
    [4, K({ y: 30, ht: 14, p: 14, tw: 22, bob: -1.2, fm: 'shout', R: [-30, 58, 0, 90], L: [18, 40, 10], aR: [50, 24, 78], aL: [-30, 30, 74], sm: { leg: 'R', hip: 10, knee: 96 }, hl: [1, 0] })],
    [6, K({ y: 64, hy: 80, ht: 8, p: 14, bob: 0.6, R: [-28, 40, 8], L: [42, 46, 8], aR: [44, 76, 20], aL: [-36, 76, 20] })],
    [7, K({ y: 70, hy: 82, ht: 6, p: 14, fm: 'confident', R: [30, 84, 6], L: [-26, 30, 6], aR: [-30, 76, 18], aL: [36, 76, 18] })],
  ], false);
  // scoop turn: the toe digs under the ball, scoops it up and over, he turns to collect it behind
  const skillScoopTurn = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 14, p: 10, R: [28, 22, 10, 140], L: [-10, 28, 8], aR: [20, 40, 40], aL: [26, 40, 44] })],
    [2, K({ y: 28, ht: -8, p: -10, R: [72, 10, 10, 130], L: [-8, 24, 8], aR: [44, 24, 72], aL: [48, 24, 76], hl: [0, -1] })],
    [4, K({ y: 90, hy: 110, ht: -14, p: -4, air: 1, R: [30, 60, 12], L: [6, 44, 12], aR: [46, 30, 76], aL: [42, 30, 74] })],
    [6, K({ y: 150, hy: 156, ht: -6, p: 4, R: [-14, 40, 10], L: [26, 40, 10], aR: [36, 40, 56], aL: [30, 40, 54] })],
    [7, K({ y: 164, hy: 166, ht: 8, p: 10, fm: 'confident', R: [20, 50, 8], L: [-18, 30, 8], aR: [-14, 60, 28], aL: [26, 60, 28] })],
  ], false);
  // fake shot: the full shooting backswing, the swing stops dead over the ball, sole stop, go
  const skillFakeShotStop = sdFramesFromKeys(8, [
    [0, K({ y: 24, ht: 12, p: 8, R: [-16, 40, 6], L: [24, 26, 6], aR: [24, 50, 30], aL: [-20, 46, 30] })],
    [2, K({ y: 24, ht: 14, p: 4, tw: 14, R: [-62, 112, 8], L: [10, 30, 8], aR: [-50, 24, 56], aL: [96, 18, 70], hl: [-1, 0] })],
    [3, K({ y: 24, ht: 16, p: 12, tw: 2, fm: 'shout', R: [26, 46, 8], L: [6, 32, 8], aR: [-10, 30, 62], aL: [60, 24, 70] })],
    [5, K({ y: 26, ht: 18, p: 10, bob: -0.8, R: [22, 58, 10, 156], L: [2, 36, 10], aR: [20, 34, 56], aL: [30, 32, 60] })],
    [7, K({ y: 50, hy: 70, ht: 8, p: 14, fm: 'confident', bob: 0.6, R: [-26, 40, 8], L: [40, 44, 8], aR: [42, 74, 20], aL: [-34, 74, 20] })],
  ], false);
  // trivela: the outside of the boot wraps round the ball, the leg finishes across the body
  const passTrivela = sdFramesFromKeys(8, [
    [0, K({ y: 24, ht: 12, p: 8, R: [-20, 46, 6], L: [22, 24, 6], aR: [22, 50, 30], aL: [-18, 46, 30] })],
    [2, K({ y: 24, ht: 14, p: 6, tw: 14, R: [-44, 94, 2], L: [10, 28, 8], aR: [-34, 28, 52], aL: [60, 28, 64] })],
    [4, K({ y: 24, ht: 14, p: 2, tw: 0, fm: 'shout', R: [48, 22, 0, 150], L: [4, 30, 8], aR: [20, 26, 66], aL: [44, 24, 70], sm: { leg: 'R', hip: -44, knee: 94 } })],
    [5, K({ y: 24, ht: 10, p: -2, r: 6, tw: -18, R: [78, 10, 0, 140], L: [-2, 30, 8], aR: [54, 24, 72], aL: [10, 26, 66], hl: [1, 0] })],
    [7, K({ y: 26, ht: 6, p: 8, fm: 'confident', R: [16, 34, 6], L: [-10, 30, 6], aR: [16, 40, 36], aL: [12, 40, 38] })],
  ], false);
  // v12.54 6f chest lay-off: chest out to the dropping ball, cushion back, it drops, side-foot lay-off
  const chestLayoffDrop = sdFramesFromKeys(6, [
    [0, K({ y: 30, ht: -12, p: -8, bob: 0.4, R: [10, 18, 8], L: [-8, 20, 8], aR: [44, 28, 74], aL: [48, 26, 78], hl: [0, -1] })],
    [1, K({ y: 30, ht: -6, p: -20, dx: -1.2, R: [14, 30, 10], L: [-6, 30, 10], aR: [60, 22, 90], aL: [62, 20, 90], hl: [-1, -1] })],
    [2, K({ y: 30, ht: 10, p: -8, bob: -0.8, dx: -0.6, R: [18, 44, 12], L: [0, 42, 12], aR: [40, 34, 72], aL: [44, 32, 72] })],
    [3, K({ y: 28, ht: 18, p: 8, bob: -1.0, tw: 8, R: [-30, 70, 6], L: [12, 34, 10], aR: [-20, 36, 50], aL: [34, 34, 58], hl: [-1, 0] })],
    [4, K({ y: 28, ht: 16, p: 10, tw: -6, fm: 'confident', R: [30, 24, 4, 110], L: [6, 32, 10], aR: [22, 36, 46], aL: [-10, 36, 50], sm: { leg: 'R', hip: -30, knee: 70 } })],
    [5, K({ y: 32, hy: 70, ht: 6, p: 6, fm: 'confident', R: [8, 28, 6], L: [-12, 26, 6], aR: [-8, 40, 36], aL: [16, 40, 40] })],
  ], false);
  // v12.54 6f scoop through: plant, the toe slides under the ball, the leg lifts it over the man in the lane
  const scoopChipThrough = sdFramesFromKeys(6, [
    [0, K({ y: 24, ht: 12, p: 10, R: [-14, 40, 6], L: [22, 26, 6], aR: [24, 50, 30], aL: [-18, 46, 30] })],
    [1, K({ y: 24, ht: 14, p: 6, tw: 10, R: [-36, 80, 6], L: [12, 30, 8], aR: [-26, 30, 50], aL: [50, 26, 62], hl: [-1, 0] })],
    [2, K({ y: 24, ht: 18, p: -2, tw: 4, R: [20, 30, 4, 130], L: [8, 34, 10], aR: [10, 28, 64], aL: [40, 26, 68], sm: { leg: 'R', hip: -36, knee: 80 } })],
    [3, K({ y: 24, ht: -6, p: -10, tw: -8, R: [66, 12, 4, 120], L: [2, 34, 10], aR: [46, 24, 76], aL: [20, 26, 70], hl: [1, -1] })],
    [4, K({ y: 26, ht: -14, p: -6, fm: 'confident', R: [44, 26, 6], L: [-2, 30, 8], aR: [40, 30, 60], aL: [24, 30, 58] })],
    [5, K({ y: 28, ht: -4, p: 4, fm: 'confident', R: [12, 30, 6], L: [-10, 28, 6], aR: [14, 40, 36], aL: [10, 40, 38] })],
  ], false);
  // v12.54 6f outside-boot through ball on the run: the boot swings across the body, the outside of it
  // flicks the ball away, the run goes on
  const outsideBootThrough = sdFramesFromKeys(6, [
    [0, K({ y: 24, ht: 10, p: 12, bob: 0.6, R: [-24, 52, 6], L: [28, 30, 6], aR: [26, 56, 28], aL: [-22, 52, 28] })],
    [1, K({ y: 24, ht: 12, p: 10, tw: -12, R: [-40, 88, 2], L: [12, 30, 8], aR: [-30, 30, 50], aL: [54, 28, 60], hl: [-1, 0] })],
    [2, K({ y: 22, ht: 14, p: 6, tw: -4, fm: 'shout', R: [30, 26, 0, 150], L: [6, 30, 8], aR: [16, 28, 62], aL: [40, 26, 66], sm: { leg: 'R', hip: -40, knee: 88 } })],
    [3, K({ y: 20, ht: 12, p: 2, r: -6, tw: 14, R: [56, 14, 0, 140], L: [-2, 30, 8], aR: [46, 26, 70], aL: [8, 28, 62], hl: [1, 0] })],
    [4, K({ y: 24, ht: 8, p: 10, bob: 0.4, fm: 'confident', R: [18, 40, 4], L: [-16, 34, 6], aR: [24, 44, 40], aL: [-6, 44, 40] })],
    [5, K({ y: 26, ht: 6, p: 12, bob: 0.8, fm: 'confident', R: [-18, 46, 6], L: [26, 30, 6], aR: [22, 52, 30], aL: [-18, 50, 30] })],
  ], false);
  // v12.54 6f no-look pass: the head stays turned the other way while the inside of the boot plays it
  const noLookDisguisePass = wrapYaw(sdFramesFromKeys(6, [
    [0, K({ y: 26, hy: -10, ht: 8, p: 8, R: [-12, 36, 6], L: [20, 26, 6], aR: [22, 46, 30], aL: [-16, 44, 30] })],
    [1, K({ y: 26, hy: -30, ht: 6, p: 8, tw: 8, R: [-34, 70, 10], L: [12, 30, 8], aR: [-24, 32, 48], aL: [44, 30, 58], hl: [-1, 0] })],
    [2, K({ y: 26, hy: -36, ht: 4, p: 6, R: [24, 24, 18, 120], L: [6, 32, 10], aR: [16, 30, 60], aL: [34, 28, 62], sm: { leg: 'R', hip: -34, knee: 70 } })],
    [3, K({ y: 26, hy: -34, ht: 6, p: 6, tw: -6, R: [40, 20, 14, 110], L: [0, 32, 10], aR: [34, 30, 62], aL: [16, 30, 58] })],
    [4, K({ y: 28, hy: -18, ht: 6, p: 8, fm: 'confident', R: [14, 30, 8], L: [-8, 30, 8], aR: [18, 40, 40], aL: [8, 40, 42] })],
    [5, K({ y: 30, hy: 10, ht: 6, p: 8, fm: 'confident', R: [4, 28, 6], L: [-10, 26, 6], aR: [-6, 40, 36], aL: [16, 40, 38] })],
  ], false));
  // v12.54 6f faked shot into a cut-back: the full backswing, the swing stops dead over the ball, then
  // the inside of the boot cuts it back across behind him
  const fakedShotCutback = sdFramesFromKeys(6, [
    [0, K({ y: 26, ht: 14, p: 12, bob: 0.4, R: [-22, 48, 6], L: [28, 28, 6], aR: [26, 54, 30], aL: [-22, 50, 30] })],
    [1, K({ y: 24, ht: 14, p: 4, tw: 14, R: [-62, 112, 8], L: [10, 30, 8], aR: [-50, 24, 56], aL: [96, 18, 70], hl: [-1, 0] })],
    [2, K({ y: 24, ht: 16, p: 12, tw: 2, fm: 'shout', R: [24, 48, 8], L: [6, 32, 8], aR: [-10, 30, 62], aL: [60, 24, 70] })],
    [3, K({ y: 40, hy: 80, ht: 10, p: 10, tw: -10, R: [-8, 50, 20], L: [10, 34, 10], aR: [20, 34, 56], aL: [30, 32, 60] })],
    [4, K({ y: 52, hy: 96, ht: 8, p: 8, tw: -18, R: [30, 22, 26, 120], L: [4, 34, 10], aR: [40, 30, 64], aL: [10, 32, 58], sm: { leg: 'R', hip: -8, knee: 50 } })],
    [5, K({ y: 56, hy: 96, ht: 6, p: 8, fm: 'confident', R: [10, 30, 8], L: [-10, 28, 8], aR: [10, 40, 38], aL: [16, 40, 40] })],
  ], false);
  // v12.54 6f give-and-go spin: off the pass he spins round his marker on the planted foot and bursts
  // into the space behind him for the return
  const giveAndGoSpin = wrapYaw(sdFramesFromKeys(6, [
    [0, K({ y: 26, ht: 6, p: 10, R: [24, 30, 8], L: [-12, 32, 8], aR: [16, 44, 36], aL: [12, 44, 38] })],
    [1, K({ y: 110, hy: 140, ht: 6, p: 8, bob: -0.4, R: [12, 44, 12], L: [-4, 40, 12], aR: [34, 40, 58], aL: [30, 40, 56], hl: [1, 0] })],
    [2, K({ y: 200, hy: 226, ht: 6, p: 8, bob: -0.6, R: [-6, 48, 12], L: [14, 42, 12], aR: [40, 40, 62], aL: [36, 40, 60], hl: [1, 0] })],
    [3, K({ y: 290, hy: 316, ht: 6, p: 10, bob: -0.4, R: [16, 46, 10], L: [-12, 44, 10], aR: [34, 44, 54], aL: [30, 44, 52], hl: [-1, 0] })],
    [4, K({ y: 386, hy: 400, ht: 10, p: 22, bob: 0.8, R: [-30, 60, 6], L: [44, 34, 6], aR: [44, 72, 22], aL: [-34, 72, 22], hl: [-1, 0] })],
    [5, K({ y: 386, hy: 400, ht: 10, p: 24, bob: 1.2, R: [46, 30, 6], L: [-30, 64, 6], aR: [-34, 72, 22], aL: [44, 72, 22], hl: [-1, 1] })],
  ], false));
  // rabona: the kicking leg wraps behind the standing leg and strikes from behind it
  const passRabona = sdFramesFromKeys(8, [
    [0, K({ y: 24, ht: 10, p: 10, R: [-24, 50, 6], L: [26, 26, 6], aR: [24, 54, 30], aL: [-20, 50, 30] })],
    [2, K({ y: 26, ht: 14, p: 8, tw: 12, R: [-34, 104, 0], L: [14, 32, 10], aR: [-30, 30, 58], aL: [70, 26, 66], hl: [-1, 0] })],
    [4, K({ y: 28, ht: 16, p: 6, tw: 20, fm: 'shout', R: [30, 40, 0, 110], L: [8, 36, 12], aR: [30, 26, 72], aL: [50, 24, 74], sm: { leg: 'R', hip: -34, knee: 104 } })],
    [5, K({ y: 28, ht: 12, p: 2, r: -6, tw: 14, R: [58, 22, 0, 120], L: [2, 34, 12], aR: [50, 26, 72], aL: [30, 26, 70], hl: [1, 0] })],
    [7, K({ y: 26, ht: 6, p: 8, fm: 'confident', R: [14, 34, 6], L: [-10, 30, 6], aR: [16, 40, 36], aL: [12, 40, 38] })],
  ], false);
  // sliding save: drops into a slide to keep the ball in / hook it back into play
  const passSlidingSave = sdFramesFromKeys(8, [
    [0, K({ y: 22, ht: 8, p: 14, bob: 1.0, R: [40, 34, 6], L: [-34, 40, 6], aR: [-34, 74, 20], aL: [40, 74, 20] })],
    [2, K({ y: 22, ht: 6, p: -18, bob: -2.0, R: [70, 10, 8], L: [20, 80, 10], aR: [-40, 30, 40], aL: [40, 30, 60], hl: [-1, 0] })],
    [4, K({ y: 22, ht: 4, p: -32, bob: -2.6, fm: 'shout', R: [84, 6, 8, 96], L: [30, 96, 12], aR: [-60, 20, 50], aL: [30, 30, 74], hl: [-1, 0] })],
    [5, K({ y: 22, ht: 8, p: -30, bob: -2.6, fm: 'shout', R: [76, 20, 20, 70], L: [32, 98, 12], aR: [-62, 20, 52], aL: [26, 30, 76], sm: { leg: 'R', hip: 84, knee: 6 } })],
    [7, K({ y: 24, ht: 8, p: -6, bob: -1.4, R: [40, 80, 10], L: [10, 100, 12], aR: [-30, 40, 40], aL: [20, 40, 50] })],
  ], false);
  // scissors volley (10f): springs off, legs scissor in the air, strikes it side-on, lands on the hands
  const shotScissorsVolley = sdFramesFromKeys(10, [
    [0, K({ y: 26, ht: -12, p: 6, bob: -1.2, R: [20, 50, 8], L: [10, 46, 8], aR: [30, 40, 40], aL: [34, 40, 44] })],
    [2, K({ y: 26, ht: -14, p: -10, air: 4, R: [-10, 40, 8], L: [70, 80, 8], aR: [80, 30, 60], aL: [60, 30, 66], hl: [0, 1] })],
    [4, K({ y: 26, ht: -8, p: -44, air: 9, r: 10, fm: 'shout', R: [60, 70, 8], L: [96, 20, 8], aR: [100, 20, 72], aL: [-30, 30, 70], hl: [0, 1] })],
    [5, K({ y: 26, ht: -4, p: -52, air: 10, r: 12, fm: 'shout', R: [118, 8, 6, 110], L: [40, 60, 8], aR: [110, 16, 76], aL: [-40, 26, 74], sm: { leg: 'R', hip: 60, knee: 70 } })],
    [6, K({ y: 26, ht: 0, p: -58, air: 8, r: 10, fm: 'shout', R: [128, 6, 6], L: [20, 70, 8], aR: [90, 20, 78], aL: [-50, 26, 76], hl: [-1, 1] })],
    [8, K({ y: 26, ht: 4, p: -36, air: 2, R: [80, 30, 8], L: [30, 60, 8], aR: [-60, 20, 50], aL: [-56, 22, 52] })],
    [9, K({ y: 28, ht: 6, p: -10, bob: -1.4, R: [40, 70, 10], L: [20, 80, 10], aR: [-20, 40, 40], aL: [-18, 40, 42] })],
  ], false);
  // v12.57 bicycle kick (10f): back to goal (the strip faces away from the way he shoots), he plants, the
  // free leg swings up as he leaps backwards, the body lays out flat in the air, the striking leg whips
  // up and over the top (smear) and he comes down on his hands and back. The head is held up at the ball
  // through the whole layout (its own axis), so the face and neck never fold under the body.
  const shotBicycleKick = sdFramesFromKeys(10, [
    [0, K({ y: 156, hy: 140, ht: -10, p: 8, bob: -1.4, R: [18, 52, 8], L: [8, 48, 8], aR: [36, 44, 40], aL: [30, 44, 44] })],
    [2, K({ y: 156, hy: 142, ht: -16, p: -28, air: 5, R: [-8, 36, 8], L: [96, 50, 8], aR: [96, 24, 66], aL: [70, 28, 70], hl: [0, 1] })],
    [3, K({ y: 157, hy: 144, ht: -14, p: -48, air: 7, ha: -22, fm: 'shout', R: [52, 70, 8], L: [130, 40, 8], aR: [108, 20, 76], aL: [16, 30, 76], hl: [1, 1] })],
    [4, K({ y: 158, hy: 146, ht: -12, p: -66, air: 9, ha: -30, fm: 'shout', R: [112, 84, 8], L: [156, 30, 8], aR: [116, 18, 84], aL: [-30, 30, 80], hl: [1, 1] })],
    [5, K({ y: 158, hy: 146, ht: -8, p: -88, air: 10, ha: -36, fm: 'shout', R: [176, 10, 6, 120], L: [70, 70, 8], aR: [120, 14, 86], aL: [-40, 26, 84], sm: { leg: 'R', hip: 100, knee: 84 } })],
    [6, K({ y: 158, hy: 146, ht: -4, p: -94, air: 8, ha: -40, fm: 'shout', R: [196, 16, 6], L: [40, 84, 8], aR: [90, 20, 80], aL: [-60, 24, 78], hl: [1, 0] })],
    [8, K({ y: 158, hy: 144, ht: 2, p: -62, air: 2, ha: -24, R: [100, 50, 8], L: [40, 80, 8], aR: [-70, 20, 50], aL: [-66, 22, 52] })],
    [9, K({ y: 158, hy: 142, ht: 6, p: -32, bob: -2, ha: -12, R: [56, 84, 10], L: [36, 92, 10], aR: [-60, 34, 42], aL: [-56, 36, 44] })],
  ], false);
  // v12.57 knee slide (8f): the last strides in, drops onto both knees, slides on with the back arched,
  // the arms flung wide and the head up roaring at the stand, then a fist pumped on his knees
  const celebrateKneeSlide = sdFramesFromKeys(8, [
    [0, K({ y: 46, hy: 70, ht: -6, p: 14, bob: 1.2, fm: 'joy', R: [40, 40, 10], L: [-30, 60, 10], aR: [60, 60, 30], aL: [-40, 70, 30] })],
    [2, K({ y: 50, hy: 74, ht: -8, p: 8, bob: -1.2, fm: 'joy', R: [36, 112, 14, -60], L: [-4, 100, 14, -60], aR: [90, 30, 60], aL: [80, 30, 60], hl: [0, -1] })],
    // v12.75 he turns his chest to the stand (yaw 70 -> 76) and the arms go up and out into a V (about
    // 140-155deg up, 50-65deg out after the spread) with the back arched further: from the side the near
    // arm crossed his face, so the roar read as arms held out level
    [3, K({ y: 70, hy: 76, ht: -14, p: -14, fm: 'shout', R: [12, 102, 16, -92], L: [-2, 100, 16, -92], aR: [134, 10, 48], aL: [130, 12, 48], hl: [-1, 1] })],
    [5, K({ y: 76, hy: 80, ht: -18, p: -28, fm: 'shout', R: [10, 100, 16, -94], L: [-4, 98, 16, -94], aR: [147, 6, 37], aL: [143, 8, 37], hl: [-1, 1] })],
    [7, K({ y: 76, hy: 80, ht: -10, p: -6, fm: 'joy', R: [10, 100, 16, -94], L: [-2, 98, 16, -94], aR: [166, 30, 40], aL: [40, 110, 30] })],
  ], false);
  // diving header: launches flat at the low cross, neck snaps through it, lands on the chest
  const shotDivingHeader = sdFramesFromKeys(8, [
    [0, K({ y: 22, ht: 6, p: 18, bob: -0.6, R: [-30, 70, 6], L: [40, 30, 6], aR: [40, 80, 18], aL: [-34, 70, 18] })],
    [2, K({ y: 20, ht: -4, p: 52, air: 3, ha: 24, fm: 'shout', R: [-30, 30, 6], L: [-10, 40, 6], aR: [-40, 30, 30], aL: [-36, 30, 32], hl: [-1, 1] })],
    [3, K({ y: 18, ht: -8, p: 84, air: 6, ha: 26, af: 1, fm: 'shout', R: [-70, 10, 6], L: [-80, 20, 6], aR: [-30, 20, 40], aL: [-26, 20, 42], hl: [-1, 0] })],
    [4, K({ y: 18, ht: 10, p: 86, air: 6, ha: 40, af: 1, fm: 'shout', R: [-74, 14, 6], L: [-82, 24, 6], aR: [-20, 24, 46], aL: [-16, 24, 48], hl: [-1, -1] })],
    [6, K({ y: 20, ht: 6, p: 84, ha: 38, af: 3, R: [-64, 40, 8], L: [-74, 54, 8], aR: [80, 34, 30], aL: [76, 36, 32] })],
    [7, K({ y: 22, ht: 6, p: 66, ha: 34, af: 2, R: [-20, 90, 10], L: [-40, 96, 10], aR: [50, 80, 24], aL: [46, 84, 24] })],
  ], false);

  // --- v12.47 fouls ---------------------------------------------------------
  // trip: the trailing foot is clipped mid-stride, he pitches forward, arms out, onto the turf
  const foulTripFall = sdFramesFromKeys(8, [
    [0, K({ y: 22, p: 14, bob: 0.6, R: [40, 30, 6], L: [-34, 40, 6], aR: [-36, 74, 20], aL: [40, 74, 20] })],
    [2, K({ y: 22, p: 40, ht: -6, fm: 'shout', R: [-52, 74, 8], L: [30, 22, 6], aR: [64, 20, 52], aL: [54, 24, 56], hl: [-1, 1] })],
    [4, K({ y: 20, p: 70, air: 2, ha: 30, af: 1, fm: 'pain', R: [-60, 30, 8], L: [-40, 50, 8], aR: [100, 10, 44], aL: [96, 12, 46] })],
    [6, K({ y: 22, p: 86, ha: 40, af: 2, fm: 'pain', R: [-70, 30, 10], L: [-80, 40, 10], aR: [82, 40, 34], aL: [76, 42, 36] })],
    [7, K({ y: 24, p: 84, ha: 38, af: 2, fm: 'pain', R: [-40, 92, 12], L: [-74, 30, 10], aR: [140, 30, 44], aL: [70, 50, 32] })],
  ], false);
  // stumble: shoved / held, he jerks back, staggers across his own feet, drops to a knee and appeals
  const foulStumbleHold = sdFramesFromKeys(8, [
    [0, K({ y: 30, p: 8, R: [20, 30, 10], L: [-14, 28, 10], aR: [50, 60, 40], aL: [30, 60, 50] })],
    [2, K({ y: 34, p: -16, r: -14, dx: -1.2, fm: 'shout', R: [30, 20, 18], L: [-30, 40, 16], aR: [110, 20, 72], aL: [80, 30, 82], hl: [1, 0] })],
    [4, K({ y: 36, p: 24, r: 10, bob: -1.2, fm: 'pain', R: [-20, 60, 8], L: [40, 70, 22], aR: [70, 30, 90], aL: [100, 30, 88] })],
    [6, K({ y: 40, p: 34, bob: -3, fm: 'pain', R: [70, 110, 22], L: [-30, 100, 16], aR: [40, 20, 44], aL: [110, 40, 62] })],
    [7, K({ y: 44, p: 20, bob: -2.6, fm: 'shout', R: [66, 106, 22], L: [-26, 96, 16], aR: [160, 20, 44], aL: [60, 40, 42] })],
  ], false);
  // late challenge: run in, lunge with the studs showing, through the man, then both hands up
  const foulLateChallenge = sdFramesFromKeys(8, [
    [0, K({ y: 20, p: 16, bob: 0.8, R: [40, 40, 6], L: [-30, 50, 6], aR: [-30, 70, 20], aL: [36, 70, 20] })],
    [2, K({ y: 18, p: -10, bob: -0.6, R: [72, 14, 8, 40], L: [-40, 84, 8], aR: [60, 30, 62], aL: [-40, 30, 62], hl: [-1, 0] })],
    [4, K({ y: 18, p: -20, bob: -3, R: [100, 6, 8], L: [-20, 120, 10], aR: [80, 20, 72], aL: [-60, 20, 62] })],
    [6, K({ y: 20, p: 10, bob: -2.4, R: [50, 60, 10], L: [-10, 110, 12], aR: [40, 60, 60], aL: [-20, 50, 52] })],
    [7, K({ y: 60, hy: 80, p: 6, bob: -1.0, R: [20, 40, 14], L: [-10, 50, 14], aR: [150, 40, 52], aL: [146, 42, 52] })],
  ], false);
  // --- v12.48 fouls by type -------------------------------------------------
  // shirt pull: the arm shoots out and grabs the shirt, he leans back on his heels dragging the man,
  // lets go and puts both hands up
  const foulShirtPull = sdFramesFromKeys(8, [
    [0, K({ y: 20, p: 12, bob: 0.6, R: [34, 40, 6], L: [-28, 44, 6], aR: [-24, 66, 20], aL: [30, 66, 20] })],
    [2, K({ y: 22, p: 6, R: [12, 30, 8], L: [-12, 34, 8], aR: [98, 6, 16], aL: [22, 44, 32], hl: [-1, 0] })],
    [4, K({ y: 22, p: -16, bob: -0.6, R: [-24, 26, 12], L: [36, 30, 12], aR: [92, 14, 14], aL: [44, 54, 42] })],
    [5, K({ y: 22, p: -18, bob: -0.8, R: [-28, 28, 12], L: [40, 32, 12], aR: [88, 20, 14], aL: [48, 56, 44] })],
    [6, K({ y: 26, p: -6, bob: -0.3, R: [-12, 30, 10], L: [22, 34, 10], aR: [60, 44, 22], aL: [30, 52, 40] })],
    [7, K({ y: 40, hy: 60, p: 2, R: [10, 30, 10], L: [-8, 30, 10], aR: [140, 40, 48], aL: [136, 42, 48] })],
  ], false);
  // shove: both arms cocked, a two-handed push square in the man's back, then the hands go up
  const foulShove = sdFramesFromKeys(8, [
    [0, K({ y: 18, p: 14, bob: 0.6, R: [38, 40, 6], L: [-30, 46, 6], aR: [-26, 70, 20], aL: [32, 70, 20] })],
    [2, K({ y: 18, p: 18, R: [36, 30, 6], L: [-30, 44, 6], aR: [64, 80, 14], aL: [64, 80, 14] })],
    [3, K({ y: 18, p: 26, R: [8, 24, 6], L: [-36, 30, 6], aR: [98, 4, 10], aL: [98, 4, 10], hl: [-1, 0] })],
    [5, K({ y: 20, p: 10, R: [-10, 30, 8], L: [22, 30, 8], aR: [72, 30, 16], aL: [72, 30, 16] })],
    [7, K({ y: 40, hy: 60, p: 2, R: [10, 30, 10], L: [-8, 30, 10], aR: [140, 40, 48], aL: [136, 42, 48] })],
  ], false);
  // --- v12.47 keeper ball in hands ---------------------------------------------
  // hold & scan: ball cradled at the chest, the head sweeps the field, one arm points out a runner
  const gkHoldScan = sdFramesFromKeys(8, [
    [0, K({ y: 50, hy: 30, p: 6, R: [12, 26, 30], L: [-8, 24, 30], aR: [0, 102, -26], aL: [-2, 104, -26] })],
    [2, K({ y: 52, hy: 62, p: 4, bob: 0.4, R: [14, 28, 32], L: [-6, 26, 32], aR: [8, 70, -50], aL: [86, 14, 74] })],
    [4, K({ y: 58, hy: 100, ht: -3, p: 8, bob: -0.5, R: [10, 32, 32], L: [-12, 30, 32], aR: [6, 72, -50], aL: [98, 6, 84] })],
    [6, K({ y: 46, hy: 22, p: 2, bob: 0.7, R: [18, 30, 32], L: [-4, 22, 32], aR: [4, 86, -38], aL: [30, 92, 10] })],
  ], true);
  // overarm throw: ball cocked behind the head, the front foot plants, the arm whips over the top
  const gkOverarmThrow = sdFramesFromKeys(8, [
    [0, K({ y: 30, p: 6, R: [4, 20, 10], L: [-4, 18, 10], aR: [40, 112, 28], aL: [38, 114, 28] })],
    [2, K({ y: 24, p: -14, tw: 18, dx: -0.8, R: [-24, 30, 12], L: [36, 24, 12], aR: [160, 112, 44], aL: [84, 20, 64], hl: [-1, 0] })],
    [4, K({ y: 24, p: 20, tw: -14, dx: 0.8, R: [-30, 40, 10], L: [50, 36, 10], aR: [134, 6, 32], aL: [-40, 30, 54], hl: [1, 0] })],
    [6, K({ y: 26, p: 34, bob: -1.2, tw: -18, R: [-40, 60, 10], L: [56, 50, 10], aR: [60, 10, 32], aL: [-50, 30, 54] })],
    [7, K({ y: 30, p: 14, R: [-10, 30, 10], L: [20, 30, 10], aR: [30, 40, 32], aL: [10, 36, 32] })],
  ], false);
  // side volley: ball dropped out to the side, he leans away and swings the leg round side-on
  const gkSideVolleyDrop = sdFramesFromKeys(8, [
    [0, K({ y: 30, p: 4, R: [-6, 26, 10], L: [8, 24, 10], aR: [90, 20, 62], aL: [60, 60, 32] })],
    [2, K({ y: 28, p: -4, r: -16, tw: 16, R: [-40, 96, 32], L: [10, 30, 12], aR: [100, 20, 72], aL: [30, 40, 62] })],
    [3, K({ y: 28, p: -10, r: -24, tw: -6, R: [70, 10, 60, 90], L: [-4, 30, 12], aR: [110, 16, 82], aL: [-20, 30, 62], sm: { leg: 'R', hip: -40, knee: 96 } })],
    [4, K({ y: 28, p: -14, r: -20, air: 1, tw: -16, R: [100, 10, 52], L: [-10, 30, 12], aR: [80, 20, 82], aL: [-40, 24, 62], hl: [1, 0] })],
    [6, K({ y: 30, p: -2, r: -6, R: [40, 30, 16], L: [-14, 34, 12], aR: [40, 30, 52], aL: [6, 30, 48] })],
    [7, K({ y: 30, p: 6, bob: -0.6, R: [12, 32, 10], L: [-8, 30, 10], aR: [16, 40, 32], aL: [12, 40, 34] })],
  ], false);
  // drop to feet: the gloves let go, a soft instep touch out in front, he steps onto it
  const gkDropToFeet = sdFramesFromKeys(6, [
    [0, K({ y: 40, p: 6, R: [8, 22, 14], L: [-8, 20, 14], aR: [40, 118, 46], aL: [38, 120, 46] })],
    [1, K({ y: 38, p: 14, ht: 12, R: [8, 26, 18], L: [-8, 24, 18], aR: [60, 20, 84], aL: [56, 22, 84] })],
    [2, K({ y: 30, p: 10, ht: 14, R: [30, 20, 22, 70], L: [-10, 26, 12], aR: [-20, 40, 50], aL: [30, 40, 56] })],
    [3, K({ y: 26, p: 12, bob: 0.6, R: [-40, 30, 10], L: [48, 30, 10], aR: [54, 40, 40], aL: [-54, 40, 40] })],
    [4, K({ y: 24, p: 10, ht: 8, R: [44, 40, 10], L: [-40, 36, 10], aR: [-56, 30, 44], aL: [56, 30, 44] })],
    [5, K({ y: 24, p: 8, R: [8, 26, 10], L: [-6, 24, 10], aR: [10, 40, 30], aL: [8, 40, 30] })],
  ], false);
  // --- v12.47 set pieces -----------------------------------------------------
  // screen: wide stance square to the keeper, arms spread, shuffling and checking over the shoulder
  const setPieceScreenBlock = sdFramesFromKeys(6, [
    [0, K({ y: 76, hy: 50, p: 6, bob: -0.6, R: [14, 34, 30], L: [-10, 32, 30], aR: [70, 40, 86], aL: [66, 42, 86] })],
    [2, K({ y: 80, hy: 110, p: 4, dx: 0.6, R: [4, 26, 34], L: [-16, 38, 26], aR: [80, 30, 90], aL: [60, 50, 80] })],
    [4, K({ y: 84, hy: 70, p: 8, bob: -1.0, dx: -0.6, R: [18, 40, 26], L: [-4, 28, 34], aR: [60, 50, 80], aL: [84, 30, 92] })],
  ], true);
  // near-post flick: spring off both feet, the neck whips back and glances it on
  const nearPostFlickHeader = sdFramesFromKeys(6, [
    [0, K({ y: 30, p: 14, bob: -1.4, R: [30, 60, 10], L: [24, 56, 10], aR: [40, 60, 40], aL: [36, 62, 40] })],
    [1, K({ y: 30, p: -4, air: 3, ht: -12, R: [60, 70, 10], L: [-10, 30, 10], aR: [100, 40, 52], aL: [90, 40, 52], hl: [0, 1] })],
    [2, K({ y: 34, hy: 10, p: -16, air: 5, ht: -20, ha: -20, R: [50, 80, 10], L: [-20, 40, 10], aR: [110, 30, 62], aL: [80, 40, 62], hl: [-1, 1] })],
    [3, K({ y: 34, hy: 20, p: -8, air: 4, ht: -10, R: [40, 70, 10], L: [-14, 40, 10], aR: [90, 40, 62], aL: [70, 40, 62] })],
    [4, K({ y: 30, p: 6, air: 1, R: [20, 40, 10], L: [0, 30, 10], aR: [50, 50, 42], aL: [46, 50, 42] })],
    [5, K({ y: 30, p: 10, bob: -1.0, R: [20, 46, 10], L: [10, 40, 10], aR: [30, 50, 32], aL: [26, 50, 32] })],
  ], false);
  // long throw: ball high, a deep bow of the back, then the whole body whips it (feet stay down)
  const longThrowIn = sdFramesFromKeys(8, [
    [0, K({ y: 24, p: -6, R: [30, 20, 10], L: [-20, 30, 10], aR: [168, 60, 60], aL: [164, 64, 60] })],
    [2, K({ y: 24, p: -36, dx: -1.4, ht: -14, R: [26, 30, 10], L: [-30, 36, 10], aR: [176, 90, 76], aL: [172, 94, 76], hl: [-1, 0] })],
    [4, K({ y: 24, p: 16, dx: 0.8, R: [26, 24, 10], L: [-30, 16, 10], aR: [130, 4, 28], aL: [124, 6, 28], hl: [1, 0] })],
    [5, K({ y: 24, p: 34, dx: 1.6, R: [30, 30, 10], L: [-30, 14, 10], aR: [90, 4, 20], aL: [84, 6, 20], hl: [1, 0] })],
    [7, K({ y: 26, p: 12, dx: 0.4, R: [14, 24, 10], L: [-14, 20, 10], aR: [40, 30, 22], aL: [36, 30, 22] })],
  ], false);
  // wall jump: hands low to protect, crouch, jump and turn the shoulder into the ball, land
  const wallJumpBlock = sdFramesFromKeys(6, [
    [0, K({ y: 88, hy: 90, p: 4, bob: -0.6, R: [6, 20, 14], L: [-6, 20, 14], aR: [20, 80, 34], aL: [20, 80, 34] })],
    [1, K({ y: 88, hy: 90, p: 12, bob: -2.0, R: [30, 64, 16], L: [28, 62, 16], aR: [10, 90, 34], aL: [10, 90, 34] })],
    [2, K({ y: 88, hy: 90, ht: -8, p: -4, air: 5, R: [20, 40, 18], L: [18, 44, 18], aR: [30, 70, 62], aL: [30, 70, 62], hl: [0, 1] })],
    [3, K({ y: 110, hy: 120, ht: -4, p: 0, air: 7, R: [30, 60, 20], L: [10, 30, 20], aR: [40, 60, 70], aL: [40, 60, 70], hl: [0, 1] })],
    [4, K({ y: 96, hy: 100, p: 4, air: 3, R: [24, 40, 18], L: [14, 34, 18], aR: [30, 60, 56], aL: [30, 60, 56] })],
    [5, K({ y: 90, hy: 90, p: 10, bob: -1.4, R: [28, 56, 16], L: [24, 54, 16], aR: [16, 80, 38], aL: [16, 80, 38] })],
  ], false);
  // v12.58 block lunge: braced in the line, one push and the near leg flies out across the shot, body
  // side-on and both arms locked behind his back (no handball), held on contact, down onto the hip, up
  const blockLunge = sdFramesFromKeys(8, [
    [0, K({ y: 32, ht: 6, p: 10, bob: -1.0, R: [24, 46, 12], L: [10, 40, 12], aR: [-34, 40, 12], aL: [-36, 40, 12] })],
    [2, K({ y: 30, ht: 10, p: -4, bob: -1.4, tw: 8, fm: 'shout', R: [58, 30, 10, 20], L: [-24, 50, 10], aR: [-64, 36, 10], aL: [-66, 36, 10], hl: [1, 0] })],
    [3, K({ y: 28, hy: 20, ht: 14, p: -12, bob: -2.4, tw: 12, fm: 'shout', R: [80, 6, 10, 30], L: [-34, 74, 10], aR: [-74, 28, 10], aL: [-76, 28, 10], hl: [1, 0] })],
    [4, K({ y: 28, hy: 18, ht: 16, p: -16, bob: -3.0, tw: 12, fm: 'shout', R: [84, 8, 12, 34], L: [-36, 84, 10], aR: [-76, 26, 10], aL: [-78, 26, 10] })],
    [6, K({ y: 28, ht: 10, p: -22, bob: -4.4, tw: 6, R: [62, 24, 14], L: [12, 100, 10], aR: [-40, 50, 26], aL: [-20, 54, 30] })],
    [7, K({ y: 30, ht: 6, p: -4, bob: -2.4, R: [34, 70, 12], L: [10, 90, 12], aR: [20, 50, 30], aL: [14, 52, 30] })],
  ], false);
  // signal: the taker throws both arms up (the routine's call), holds, lowers one into the run-up
  const setPieceSignalDouble = sdFramesFromKeys(6, [
    [0, K({ y: 60, hy: 80, p: 2, R: [6, 20, 12], L: [-6, 20, 12], aR: [20, 30, 24], aL: [20, 30, 24] })],
    [2, K({ y: 64, hy: 86, ht: -6, p: -4, R: [8, 16, 14], L: [-8, 16, 14], aR: [176, 10, 44], aL: [172, 12, 44], hl: [0, -1] })],
    [3, K({ y: 64, hy: 86, ht: -4, p: -2, R: [8, 16, 14], L: [-8, 16, 14], aR: [160, 40, 64], aL: [164, 30, 60] })],
    [5, K({ y: 60, hy: 80, p: 2, R: [6, 20, 12], L: [-6, 20, 12], aR: [60, 60, 44], aL: [30, 40, 34] })],
  ], false);

  // ==========================================================================
  // v12.54 keeper composure
  // ==========================================================================
  // split-step set: a small hop on the striker's backswing, both feet land wide on the toes, knees loaded
  const gkSplitStepSet = sdFramesFromKeys(6, [
    [0, K({ y: 62, hy: 70, p: 6, bob: -0.4, R: [22, 44, 22], L: [24, 46, 22], aR: [40, 56, 56], aL: [42, 54, 56] })],
    [1, K({ y: 62, hy: 70, p: 6, bob: 1.0, ht: 4, R: [18, 38, 18], L: [20, 40, 18], aR: [48, 50, 62], aL: [50, 48, 62] })],
    [2, K({ y: 64, hy: 70, p: 6, bob: 1.4, ht: 4, R: [14, 30, 26, 30], L: [16, 32, 26, 30], aR: [52, 46, 66], aL: [54, 44, 66] })],
    [3, K({ y: 64, hy: 70, ht: 8, p: 9, bob: -1, R: [29, 58, 30], L: [31, 60, 30], aR: [46, 52, 66], aL: [48, 50, 66], hl: [0, -1] })],
    [5, K({ y: 64, hy: 72, ht: 6, p: 8, bob: -1.0, R: [30, 62, 28], L: [32, 64, 28], aR: [44, 54, 62], aL: [46, 52, 62] })],
  ], false);
  // sprint rush off the line: a chase stride, the eyes on the ball and the gloves carried open
  const gkSprintRush = gaitFrames(CHASE_SPRINT_KEYS, 8, {
    yaw: 34,
    headYaw: 46,
    pitch: 12,
    armGain: 0.8,
    armOffset: 12,
    elbow: 62,
    armAb: 34,
    faceMood: 'determined',
    headTilt: () => 2,
    bob: [2.0, -0.8, 0.2, 1.2],
    torsoGain: 0.3,
  });
  // backpedal back to his line: square to the ball, short quick steps, the gloves up at the chest
  // walking with it cradled: a walk under the ball held in both arms, the head sweeping the pitch
  const gkHoldWalkCradle = gaitFrames(WALK_SCAN_KEYS, 8, {
    yaw: 40,
    headYaw: 52,
    pitch: 4,
    armGain: 0,
    armOffset: 38,
    elbow: 120,
    armAb: 46,
    faceMood: 'confident',
    headTilt: () => 4,
    bob: [0.4, -0.2, 0.2, 0.3],
    torsoGain: 0.1,
  }).map((f, k) => ({
    ...f,
    headYaw: 52 + [0, 10, 22, 30, 24, 12, 0, -10][k],
    armR: { sh: k % 2, el: 102, ab: -26 },
    armL: { sh: -2 + ((k + 1) % 2), el: 104, ab: -26 },
  }));
  // tip over the bar: the spring back off the near foot, the top hand stretches up and back, the
  // fingertips flick it over, he lands facing the play
  const gkTipOverBar = sdFramesFromKeys(8, [
    [0, K({ y: 54, hy: 60, ht: -8, p: 4, bob: -1.2, R: [26, 56, 24], L: [24, 54, 24], aR: [60, 50, 60], aL: [56, 52, 60] })],
    [2, K({ y: 50, hy: 54, ht: -16, p: -12, air: 4, r: -8, R: [60, 70, 26], L: [-20, 30, 22], aR: [146, 20, 50], aL: [80, 40, 62], hl: [0, 1] })],
    [3, K({ y: 48, hy: 52, ht: -22, p: -20, air: 7, r: -12, fm: 'shout', R: [70, 80, 28], L: [-26, 34, 22], aR: [164, 6, 44], aL: [70, 50, 64], hl: [0, 1] })],
    [4, K({ y: 48, hy: 52, ht: -24, p: -24, air: 7, r: -12, fm: 'shout', R: [66, 84, 28], L: [-30, 38, 22], aR: [170, 10, 40], aL: [60, 54, 64], hl: [-1, 1] })],
    [6, K({ y: 52, hy: 56, ht: -6, p: -6, air: 2, R: [30, 50, 24], L: [10, 40, 24], aR: [90, 40, 54], aL: [50, 52, 58] })],
    [7, K({ y: 54, hy: 60, p: 8, bob: -1.0, fm: 'confident', R: [22, 48, 24], L: [14, 44, 24], aR: [46, 50, 60], aL: [42, 52, 60] })],
  ], false);
  // sole bait: the sole rolls the ball to and fro, the arms loose, the head up at the man coming
  const gkFootSoleBait = sdFramesFromKeys(6, [
    [0, K({ y: 30, hy: 44, ht: 6, p: 4, bob: -1, R: [24, 34, 10, 40], L: [-6, 22, 10], aR: [24, 40, 40], aL: [20, 42, 42] })],
    [2, K({ y: 30, hy: 60, ht: 6, p: 4, dx: 0.6, R: [30, 40, 12, 46], L: [-8, 24, 10], aR: [28, 38, 44], aL: [18, 44, 40] })],
    [4, K({ y: 30, hy: 34, ht: 8, p: 6, bob: -1, dx: -0.6, R: [16, 30, 10, 34], L: [-4, 22, 10], aR: [20, 42, 38], aL: [24, 40, 44] })],
  ], true);
  // calm fake and cut: the kicking leg swings back as if to clear, stops over the ball, the inside of
  // the boot drags it across the man, he turns away onto it
  const gkCalmFakeCut = wrapYaw(sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 8, p: 8, R: [10, 26, 8], L: [-8, 24, 8], aR: [20, 40, 36], aL: [16, 40, 38] })],
    [2, K({ y: 24, ht: 12, p: 12, tw: 12, R: [-40, 90, 6], L: [16, 32, 8], aR: [-30, 34, 50], aL: [60, 30, 60], hl: [-1, 0] })],
    [3, K({ y: 24, ht: 12, p: 6, tw: 4, fm: 'shout', R: [24, 46, 6], L: [10, 34, 8], aR: [-10, 40, 48], aL: [40, 36, 56] })],
    [4, K({ y: 60, hy: 90, ht: 10, p: 10, tw: -10, R: [20, 40, 34, 60], L: [-10, 36, 12], aR: [30, 40, 58], aL: [10, 40, 46], hl: [1, 0] })],
    [6, K({ y: 96, hy: 110, ht: 6, p: 14, bob: 0.8, R: [-24, 50, 10], L: [36, 34, 10], aR: [36, 60, 28], aL: [-30, 60, 28], hl: [1, 0] })],
    [7, K({ y: 100, hy: 110, ht: 4, p: 10, fm: 'confident', R: [20, 34, 10], L: [-14, 40, 10], aR: [-20, 56, 26], aL: [24, 56, 26] })],
  ], false));
  // holding his ground in the 1v1: set low on the toes, the gloves low and wide, the weight shifts but
  // he does not go to ground until the striker commits
  const gkSmotherHoldGround = sdFramesFromKeys(6, [
    [0, K({ y: 58, hy: 64, ht: 10, p: 16, bob: -1.8, R: [40, 80, 30], L: [42, 82, 30], aR: [30, 30, 74], aL: [28, 32, 74] })],
    [2, K({ y: 60, hy: 62, ht: 12, p: 18, bob: -2.0, dx: 0.6, R: [44, 86, 32], L: [40, 80, 30], aR: [26, 28, 78], aL: [32, 30, 72] })],
    [4, K({ y: 58, hy: 66, ht: 12, p: 18, bob: -2.0, dx: -0.6, R: [40, 80, 30], L: [44, 86, 32], aR: [32, 30, 72], aL: [26, 28, 78] })],
  ], true);
  // up off the turf with it: from both knees onto one, the ball kept clutched at the chest, then up
  const gkGetupWithBall = sdFramesFromKeys(8, [
    [0, K({ y: 30, p: 26, ht: 12, bob: -3.0, R: [-8, 118, 16], L: [-14, 120, 16], aR: [4, 100, -26], aL: [2, 102, -26] })],
    [2, K({ y: 38, p: 28, ht: 10, bob: -2.6, R: [62, 112, 18], L: [-20, 118, 18], aR: [4, 100, -26], aL: [2, 102, -26] })],
    [4, K({ y: 44, p: 22, ht: 8, bob: -1.8, R: [66, 100, 20], L: [-30, 100, 20], aR: [4, 100, -26], aL: [2, 102, -26] })],
    [6, K({ y: 50, p: 14, ht: 6, bob: -0.8, R: [40, 60, 22], L: [-10, 40, 22], aR: [4, 100, -26], aL: [2, 102, -26] })],
    [7, K({ y: 52, p: 6, fm: 'confident', R: [10, 24, 26], L: [-8, 22, 26], aR: [4, 100, -26], aL: [2, 102, -26] })],
  ], false);
  // waves them up: the ball tucked in the near arm, the free arm swings up the pitch twice, a shout
  const gkWavePushUp = sdFramesFromKeys(6, [
    [0, K({ y: 44, hy: 30, p: 4, R: [10, 24, 26], L: [-8, 22, 26], aR: [0, 102, -26], aL: [-2, 104, -26] })],
    [1, K({ y: 40, hy: 20, ht: -4, p: 2, fm: 'shout', R: [12, 26, 26], L: [-6, 22, 26], aR: [8, 70, -50], aL: [130, 40, 40] })],
    [2, K({ y: 40, hy: 20, ht: -6, p: 0, fm: 'shout', R: [12, 26, 26], L: [-6, 22, 26], aR: [8, 70, -50], aL: [160, 20, 34], hl: [0, 1] })],
    [3, K({ y: 40, hy: 20, ht: -4, p: 2, fm: 'shout', R: [12, 26, 26], L: [-6, 22, 26], aR: [8, 70, -50], aL: [110, 30, 38] })],
    [4, K({ y: 40, hy: 22, ht: -6, p: 0, fm: 'shout', R: [14, 26, 26], L: [-6, 24, 26], aR: [8, 70, -50], aL: [158, 22, 34] })],
    [5, K({ y: 44, hy: 34, p: 4, R: [10, 24, 26], L: [-8, 22, 26], aR: [4, 86, -38], aL: [30, 92, 10] })],
  ], false);
  // bounce: both palms push it down onto the turf, a dip at the knees, it comes back up into his hands
  const gkHoldBounce = sdFramesFromKeys(8, [
    [0, K({ y: 52, hy: 56, p: 6, R: [10, 24, 26], L: [-8, 22, 26], aR: [40, 118, 46], aL: [38, 120, 46] })],
    [2, K({ y: 52, hy: 54, ht: 14, p: 14, bob: -0.6, R: [14, 32, 26], L: [-6, 30, 26], aR: [70, 40, 36], aL: [68, 42, 36] })],
    [4, K({ y: 52, hy: 54, ht: 18, p: 18, bob: -0.9, R: [16, 36, 26], L: [-4, 34, 26], aR: [62, 30, 40], aL: [60, 32, 40] })],
    [6, K({ y: 52, hy: 56, ht: 10, p: 10, bob: -0.4, R: [12, 28, 26], L: [-6, 26, 26], aR: [56, 70, 44], aL: [54, 72, 44] })],
  ], true);
  // jogging with it under one arm, the other arm swinging, the head turning to find the free man
  const gkHoldJogScan = gaitFrames(JOG_KEYS, 8, {
    yaw: 34,
    headYaw: 40,
    pitch: 6,
    armGain: 0.55,
    armOffset: 10,
    elbow: 64,
    armAb: 22,
    faceMood: 'determined',
    headTilt: () => 0,
    bob: [1.2, -0.6, 0.2, 0.8],
    torsoGain: 0.22,
  }).map((f, k) => ({
    ...f,
    headYaw: 40 + [0, 10, 24, 34, 28, 14, 0, -10][k],
    armR: { sh: 8 + (k % 2) * 2, el: 70, ab: -50 },
  }));

  // --- v12.56 get-up and agile lateral reactions ----------------------------
  // up off the turf after a foul: flat, the palms push him up, a knee under him, up, a shake of the legs
  const foulGetUp = sdFramesFromKeys(8, [
    [0, K({ y: 24, p: 80, ha: 36, af: 2, bob: -1.6, fm: 'pain', R: [-40, 92, 12], L: [-70, 34, 10], aR: [110, 70, 40], aL: [80, 60, 34] })],
    [2, K({ y: 26, p: 58, ht: 8, bob: -3.0, fm: 'pain', R: [40, 118, 14], L: [-40, 70, 12], aR: [70, 16, 30], aL: [64, 18, 30], hl: [0, 1] })],
    [4, K({ y: 28, p: 30, ht: 8, bob: -2.6, R: [66, 106, 20], L: [-26, 96, 16], aR: [40, 70, 34], aL: [30, 60, 30] })],
    [6, K({ y: 28, p: 14, ht: 4, bob: -1.0, R: [34, 54, 16], L: [-10, 34, 14], aR: [10, 50, 26], aL: [16, 50, 26] })],
    [7, K({ y: 30, p: 4, R: [8, 18, 10], L: [-6, 14, 10], aR: [-8, 40, 22], aL: [14, 56, 30] })],
  ], false);
  // springy side shuffle: low, on the balls of his feet, little hops across - the feet come together in
  // the air and land apart, never crossing
  const sideShuffleHop: SdPose[] = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
    // a half-frame phase so the sway never sits on zero: frames k and k + 4 lean opposite ways
    const s = Math.sin(((k + 0.5) / 8) * Math.PI * 2);
    const c = Math.cos((k / 4) * Math.PI * 2);
    return {
      yaw: 64,
      headYaw: 70,
      headTilt: 5,
      pitch: 10,
      dx: r1(s * 1.6),
      air: [0, 1.4, 2.2, 0.8, 0, 1.4, 2.2, 0.8][k],
      bob: [-1.2, 0, 0, -0.4, -1.2, 0, 0, -0.4][k],
      faceMood: 'determined' as const,
      hairLag: { x: s > 0 ? -1 : 1, y: k % 4 === 2 ? 1 : 0 },
      legR: { hip: r1(22 + s * 6), knee: r1(46 - c * 14), ab: r1(18 + c * 10) },
      legL: { hip: r1(24 - s * 6), knee: r1(48 - c * 14), ab: r1(18 + c * 10) },
      armR: { sh: r1(34 + c * 8), el: r1(56), ab: r1(40 + s * 8) },
      armL: { sh: r1(36 + c * 8), el: r1(56), ab: r1(40 - s * 8) },
    };
  });
  // side lunge at a ball going past: one push, the near leg shoots out sideways at full stretch (the
  // toe gets to it), the other knee bent deep under him, arms out for balance, then back over his feet
  const lateralStretchReach = sdFramesFromKeys(6, [
    [0, K({ y: 66, p: 8, bob: -0.8, R: [22, 42, 22], L: [20, 40, 22], aR: [40, 44, 40], aL: [40, 44, 40] })],
    [1, K({ y: 68, p: 10, r: 6, bob: -1.4, R: [14, 30, 40], L: [30, 70, 14], aR: [56, 30, 60], aL: [48, 40, 52] })],
    [3, K({ y: 70, p: 12, r: 16, bob: -2.6, ht: 8, R: [8, 6, 64, 24], L: [42, 96, 8], aR: [70, 20, 84], aL: [64, 30, 72], hl: [1, 0] })],
    [4, K({ y: 70, p: 12, r: 14, bob: -2.4, ht: 8, R: [10, 10, 60, 30], L: [40, 92, 8], aR: [66, 24, 80], aL: [60, 32, 68] })],
    [5, K({ y: 66, p: 8, r: 4, bob: -1.0, R: [18, 34, 30], L: [26, 56, 16], aR: [44, 40, 48], aL: [42, 42, 46] })],
  ], false);
  // quick double hop to re-set the feet for a ball coming off line: up, down, up again a half step over
  const quickHopAdjust = sdFramesFromKeys(6, [
    [0, K({ y: 40, p: 8, bob: -1.0, R: [20, 44, 14], L: [16, 42, 14], aR: [30, 50, 30], aL: [28, 52, 30] })],
    [1, K({ y: 44, p: 6, air: 2.0, R: [12, 22, 20], L: [10, 20, 8], aR: [36, 44, 34], aL: [34, 46, 34], hl: [0, 1] })],
    [2, K({ y: 46, p: 10, bob: -1.4, R: [22, 50, 18], L: [18, 46, 10], aR: [30, 50, 30], aL: [28, 52, 30] })],
    [3, K({ y: 50, p: 6, air: 1.6, R: [12, 22, 8], L: [10, 20, 20], aR: [36, 44, 34], aL: [34, 46, 34], hl: [0, 1] })],
    [4, K({ y: 52, p: 10, bob: -1.2, R: [20, 46, 12], L: [18, 44, 16], aR: [30, 50, 30], aL: [28, 52, 30] })],
    [5, K({ y: 52, p: 6, bob: -0.4, R: [14, 30, 12], L: [10, 28, 12], aR: [24, 54, 28], aL: [22, 56, 28] })],
  ], false);
  // inside-foot trap across the body: the foot opens out to meet the ball from the side, gives with it
  // and drags it under him, the arms out, the head down on it
  const sideTrapCushion = sdFramesFromKeys(6, [
    [0, K({ y: 56, p: 8, ht: 10, R: [30, 40, 30, -20], L: [12, 30, 14], aR: [40, 40, 44], aL: [36, 42, 44] })],
    [2, K({ y: 58, p: 12, ht: 16, bob: -0.6, R: [26, 32, 42, -24], L: [16, 40, 12], aR: [50, 34, 56], aL: [44, 38, 52], hl: [0, 1] })],
    [3, K({ y: 58, p: 12, ht: 16, bob: -0.8, R: [12, 48, 26, -16], L: [18, 44, 12], aR: [46, 36, 52], aL: [40, 40, 48] })],
    [5, K({ y: 54, p: 6, ht: 8, fm: 'confident', R: [6, 22, 14], L: [8, 24, 12], aR: [24, 50, 30], aL: [22, 52, 30] })],
  ], false);


  // ==========================================================================
  // v12.59 always-on ball mastery (64x64): squash on the plant, the spine bent over the ball, the head
  // bouncing a beat behind (the overlapping-action pass), arms out for balance
  // ==========================================================================
  // magnet touch: crouched over it, short steps, the outside of the boot taps it on, the shoulder dips
  const masteryMagnetTouch = sdFramesFromKeys(6, [
    [0, K({ y: 26, ht: 16, p: 16, bob: -0.8, R: [26, 40, 8], L: [-14, 34, 8], aR: [-20, 56, 34], aL: [24, 56, 36] })],
    [2, K({ y: 22, ht: 18, p: 18, r: -6, bob: -1.4, tw: -8, R: [18, 52, 26, -18], L: [-4, 40, 10], aR: [10, 50, 46], aL: [-14, 52, 40], hl: [1, 0] })],
    [3, K({ y: 20, ht: 18, p: 18, r: -8, bob: -1.6, tw: -10, R: [30, 44, 30, -22], L: [-8, 44, 10], aR: [16, 48, 50], aL: [-18, 50, 44] })],
    [5, K({ y: 28, ht: 14, p: 15, r: 2, bob: -0.6, R: [-14, 36, 8], L: [28, 42, 8], aR: [24, 56, 34], aL: [-20, 56, 34] })],
  ], false);
  // shoulder drop: the shoulder sells one way (the body sinks onto it), the ball goes the other
  const masteryShoulderDrop = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 12, p: 12, bob: -0.6, R: [24, 40, 8], L: [-12, 34, 8], aR: [-18, 52, 32], aL: [22, 52, 34] })],
    [2, K({ y: 14, hy: 10, ht: 14, p: 14, r: -14, dx: -1.2, tw: -14, bob: -1.6, R: [10, 50, 18], L: [6, 44, 22], aR: [30, 40, 60], aL: [-30, 50, 28], hl: [-1, 0] })],
    [4, K({ y: 18, hy: 22, ht: 16, p: 14, r: -10, bob: -1.8, tw: -6, R: [30, 70, 34, -16], L: [2, 48, 16], aR: [24, 44, 56], aL: [-20, 50, 36] })],
    [6, K({ y: 44, hy: 58, ht: 10, p: 16, r: 10, tw: 12, bob: 0.4, R: [-24, 40, 8], L: [38, 44, 10], aR: [40, 72, 22], aL: [-32, 72, 22], hl: [1, 0] })],
    [7, K({ y: 48, hy: 62, ht: 8, p: 15, r: 6, fm: 'confident', R: [32, 70, 6], L: [-22, 32, 6], aR: [-26, 70, 20], aL: [32, 70, 20] })],
  ], false);
  // slalom shift: inside of one boot, inside of the other, the hips weaving under a still head
  const masterySlalomShift = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 14, p: 14, bob: -0.6, R: [22, 38, 8], L: [-12, 34, 8], aR: [-18, 52, 32], aL: [22, 52, 34] })],
    [2, K({ y: 12, hy: 20, ht: 16, p: 15, r: -10, bob: -1.4, tw: -8, R: [16, 40, 6, 20], L: [-2, 46, 24, -20], aR: [24, 46, 52], aL: [-12, 52, 34], hl: [-1, 0] })],
    [4, K({ y: 30, ht: 16, p: 15, bob: -0.4, R: [-6, 44, 10], L: [24, 40, 10], aR: [-10, 54, 34], aL: [16, 54, 34] })],
    [6, K({ y: 44, hy: 54, ht: 16, p: 15, r: 10, bob: -1.4, tw: 10, R: [-2, 46, 26, -20], L: [16, 40, 6, 20], aR: [-12, 52, 34], aL: [24, 46, 52], hl: [1, 0] })],
    [7, K({ y: 34, hy: 44, ht: 12, p: 14, fm: 'confident', bob: -0.4, R: [24, 40, 8], L: [-14, 34, 8], aR: [-20, 54, 30], aL: [24, 54, 32] })],
  ], false);
  // the skip over a sliding leg: load, both knees tucked up over it, land on the run
  const masteryTackleHurdle = sdFramesFromKeys(6, [
    [0, K({ y: 26, ht: 10, p: 12, bob: -1.2, R: [28, 54, 10], L: [-10, 40, 10], aR: [-20, 50, 36], aL: [26, 50, 38] })],
    [1, K({ y: 26, ht: 4, p: 6, air: 2.4, R: [46, 92, 12], L: [-10, 80, 12], aR: [40, 40, 64], aL: [44, 40, 66], hl: [0, 1] })],
    [2, K({ y: 26, ht: 2, p: 4, air: 3.6, fm: 'shout', R: [56, 110, 14], L: [10, 104, 14], aR: [60, 30, 78], aL: [62, 30, 80], hl: [0, 1] })],
    [3, K({ y: 28, ht: 6, p: 6, air: 2.2, R: [30, 70, 10], L: [36, 50, 10], aR: [50, 36, 70], aL: [52, 36, 72] })],
    [4, K({ y: 28, ht: 12, p: 14, bob: -1.6, R: [26, 60, 10], L: [-6, 48, 10], aR: [20, 50, 46], aL: [24, 50, 48] })],
    [5, K({ y: 28, ht: 10, p: 14, fm: 'confident', bob: -0.2, R: [-20, 36, 8], L: [34, 44, 8], aR: [36, 70, 22], aL: [-28, 70, 22] })],
  ], false);
  // hip shield roll: sunk low, the hip and an arm bar into the man, the far sole rolls it across
  const masteryHipShieldRoll = sdFramesFromKeys(8, [
    [0, K({ y: 40, ht: 12, p: 14, bob: -1.6, R: [20, 48, 14], L: [-10, 46, 18], aR: [20, 50, 40], aL: [-40, 40, 56] })],
    [2, K({ y: 56, hy: 40, ht: 14, p: 16, r: -8, tw: 16, bob: -2.4, R: [24, 72, 20, 150], L: [-6, 56, 24], aR: [26, 48, 46], aL: [-56, 30, 70], hl: [-1, 0] })],
    [4, K({ y: 62, hy: 44, ht: 16, p: 17, r: -10, tw: 20, bob: -2.8, R: [4, 80, 30, 154], L: [2, 60, 26], aR: [30, 46, 50], aL: [-60, 28, 74] })],
    [6, K({ y: 52, hy: 46, ht: 14, p: 16, r: -4, tw: 12, bob: -2.0, R: [-12, 50, 16], L: [18, 54, 20], aR: [24, 50, 44], aL: [-48, 36, 64] })],
    [7, K({ y: 44, hy: 52, ht: 10, p: 15, fm: 'confident', bob: -1.0, R: [26, 52, 10], L: [-14, 40, 12], aR: [-16, 56, 32], aL: [-30, 46, 50] })],
  ], false);
  // low burst cut: the deep plant (full squash), then the explosive diagonal push-off
  const masteryLowBurstCut = sdFramesFromKeys(6, [
    [0, K({ y: 26, ht: 10, p: 16, bob: -1.0, R: [32, 44, 8], L: [-18, 40, 8], aR: [-30, 60, 26], aL: [30, 60, 28] })],
    [1, K({ y: 30, ht: 12, p: 20, r: 8, bob: -2.6, R: [12, 84, 26, 40], L: [8, 70, 12], aR: [30, 50, 50], aL: [-24, 56, 40] })],
    [2, K({ y: 44, hy: 60, ht: 12, p: 22, r: 10, bob: -3.0, tw: 10, R: [-10, 72, 30, 30], L: [26, 82, 12], aR: [40, 46, 54], aL: [-30, 54, 40], hl: [1, 0] })],
    [4, K({ y: 58, hy: 70, ht: 8, p: 20, r: 4, bob: 0.4, tw: 8, R: [-34, 40, 10], L: [52, 62, 10], aR: [50, 76, 22], aL: [-44, 76, 22], hl: [1, 0] })],
    [5, K({ y: 60, hy: 70, ht: 6, p: 18, fm: 'confident', bob: 0.8, R: [42, 76, 8], L: [-34, 34, 8], aR: [-40, 76, 20], aL: [46, 76, 20] })],
  ], false);
  // sole drag shuffle: the sole drags it across the body, a quick shuffle hop, the other sole stops it
  const masterySoleDragShuffle = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 14, p: 10, R: [30, 66, 10, 150], L: [-8, 28, 8], aR: [22, 44, 40], aL: [26, 44, 44] })],
    [2, K({ y: 34, hy: 50, ht: 16, p: 10, r: 6, dx: 0.8, bob: -0.6, R: [6, 70, 34, 156], L: [-4, 34, 10], aR: [36, 36, 60], aL: [20, 40, 54], hl: [1, 0] })],
    [3, K({ y: 40, hy: 56, ht: 14, p: 8, air: 1.0, R: [-4, 50, 30], L: [8, 46, 14], aR: [40, 34, 64], aL: [24, 40, 58] })],
    [5, K({ y: 44, hy: 58, ht: 16, p: 10, r: -4, bob: -0.8, R: [8, 40, 14], L: [12, 64, 24, 150], aR: [24, 42, 52], aL: [34, 36, 60], hl: [-1, 0] })],
    [7, K({ y: 40, hy: 54, ht: 10, p: 12, fm: 'confident', R: [26, 50, 8], L: [-16, 32, 8], aR: [-18, 58, 30], aL: [26, 58, 30] })],
  ], false);
  // step-over in rhythm: the boot circles outside the ball, a skip on the standing leg, away on the beat
  const masteryRhythmStepover = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 12, p: 10, bob: -0.4, R: [20, 36, 8], L: [-10, 30, 8], aR: [-14, 50, 34], aL: [20, 50, 36] })],
    [2, K({ y: 20, hy: 30, ht: 14, p: 12, r: -8, bob: -1.2, tw: -10, R: [34, 74, 40], L: [-6, 40, 10], aR: [30, 40, 56], aL: [-20, 50, 40], hl: [-1, 0] })],
    [3, K({ y: 18, hy: 28, ht: 14, p: 12, r: -10, air: 0.8, tw: -12, R: [14, 64, 50, -10], L: [-2, 44, 12], aR: [34, 38, 60], aL: [-24, 50, 42] })],
    [5, K({ y: 30, hy: 40, ht: 14, p: 13, r: 6, bob: -1.4, tw: 8, R: [4, 46, 20], L: [10, 50, 16], aR: [-10, 50, 40], aL: [28, 44, 52], hl: [1, 0] })],
    [7, K({ y: 36, hy: 46, ht: 10, p: 14, fm: 'confident', bob: 0.4, R: [-22, 38, 8], L: [34, 44, 8], aR: [38, 72, 22], aL: [-30, 72, 22] })],
  ], false);
  // outside hook out of the press: the outside of the boot hooks it, the body opens a quarter turn
  const escapeOutsideHook = sdFramesFromKeys(6, [
    [0, K({ y: 26, ht: 12, p: 10, R: [30, 36, 8], L: [-16, 30, 8], aR: [-22, 50, 30], aL: [28, 50, 34] })],
    [1, K({ y: 40, ht: 14, p: 12, tw: -10, bob: -0.8, R: [34, 86, 6, -30], L: [-4, 36, 10], aR: [34, 36, 58], aL: [-12, 40, 54] })],
    [2, K({ y: 64, hy: 80, ht: 14, p: 12, r: 6, tw: -16, bob: -1.2, R: [10, 74, 2, -40], L: [4, 42, 14], aR: [40, 32, 66], aL: [-16, 38, 58], hl: [1, 0] })],
    [4, K({ y: 96, hy: 112, ht: 8, p: 12, bob: 0.2, R: [-22, 40, 8], L: [34, 42, 8], aR: [40, 70, 24], aL: [-30, 70, 24] })],
    [5, K({ y: 108, hy: 118, ht: 6, p: 13, fm: 'confident', R: [24, 60, 6], L: [-20, 30, 6], aR: [-22, 70, 20], aL: [30, 70, 20] })],
  ], false);
  // sole pivot: the sole stays on top of it and the body pivots round it, a half turn away
  const escapeSolePivotTurn = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 14, p: 8, R: [32, 70, 10, 150], L: [-8, 28, 8], aR: [22, 42, 42], aL: [28, 42, 46] })],
    [2, K({ y: 70, hy: 80, ht: 16, p: 10, bob: -0.6, R: [12, 78, 16, 154], L: [2, 34, 12], aR: [36, 32, 64], aL: [32, 32, 62], hl: [-1, 0] })],
    [4, K({ y: 116, hy: 130, ht: 14, p: 10, bob: -0.8, R: [-6, 60, 14, 150], L: [8, 38, 12], aR: [40, 30, 70], aL: [36, 30, 68], hl: [-1, 0] })],
    [6, K({ y: 164, hy: 172, ht: 8, p: 12, bob: 0.4, R: [-22, 40, 8], L: [32, 42, 8], aR: [38, 70, 24], aL: [-28, 70, 24], hl: [1, 0] })],
    [7, K({ y: 180, hy: 186, ht: 6, p: 12, fm: 'confident', R: [26, 60, 6], L: [-20, 30, 6], aR: [-22, 68, 20], aL: [30, 68, 20] })],
  ], false);
  // la pausa: the stop, the sole on top of it, stood tall - a look one way, a look the other - then away
  const escapeLaPausa = wrapYaw(sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 12, p: 10, bob: -0.4, R: [26, 40, 8], L: [-12, 34, 8], aR: [-18, 50, 32], aL: [22, 50, 34] })],
    [1, K({ y: 26, ht: 14, p: 4, bob: -0.8, R: [30, 56, 10, 150], L: [-4, 30, 10], aR: [24, 44, 44], aL: [28, 44, 46] })],
    [3, K({ y: 28, hy: 70, ht: 4, p: 0, R: [24, 46, 10, 152], L: [-2, 22, 10], aR: [16, 40, 40], aL: [20, 40, 42] })],
    [5, K({ y: 28, hy: -8, ht: 4, p: 0, R: [24, 46, 10, 152], L: [-2, 22, 10], aR: [18, 42, 40], aL: [16, 38, 42] })],
    [7, K({ y: 34, hy: 48, ht: 10, p: 12, fm: 'confident', bob: -0.4, R: [-14, 36, 8], L: [30, 44, 8], aR: [30, 66, 24], aL: [-24, 66, 24] })],
  ], false));
  // spin turn: sole back, then round through his back three-quarters of the way, arms flung for balance
  const escapeSpinTurn = wrapYaw(sdFramesFromKeys(10, [
    [0, K({ y: 26, ht: 12, p: 10, R: [34, 64, 10, 148], L: [-10, 28, 8], aR: [-18, 50, 34], aL: [28, 50, 38] })],
    // v12.75 one arm high and one low as he goes round, the body leaning into the turn on a lower base:
    // the silhouette itself rotates instead of a level T with only the hair turning
    [2, K({ y: -30, hy: -10, ht: 14, p: 10, dx: -1, bob: -0.8, r: -4, R: [-8, 84, 12, 154], L: [8, 36, 10], aR: [70, 26, 64], aL: [24, 30, 66], hl: [1, 0] })],
    [4, K({ y: -100, hy: -80, ht: 12, p: 10, bob: -1.4, r: 6, R: [16, 40, 10, 140], L: [-6, 40, 14], aR: [100, 22, 60], aL: [20, 30, 80], hl: [1, 0] })],
    [6, K({ y: -170, hy: -160, ht: 10, p: 10, bob: -1.2, r: -6, R: [-10, 44, 12], L: [20, 40, 12], aR: [24, 30, 80], aL: [96, 24, 60], hl: [-1, 0] })],
    [8, K({ y: -226, hy: -236, ht: 8, p: 12, bob: 0.4, R: [-22, 40, 8], L: [32, 44, 8], aR: [40, 70, 24], aL: [-30, 70, 24], hl: [-1, 0] })],
    [9, K({ y: -244, hy: -250, ht: 6, p: 12, fm: 'confident', R: [28, 64, 6], L: [-22, 30, 6], aR: [-24, 70, 20], aL: [32, 70, 20] })],
  ], false));

  // --- v12.76 losing his feet, the scramble, the shoulder bump --------------------------------
  // the skid: the bite step, the lead boot planted against his own momentum, the arms flung out, a wobble
  // one way and the other, low, and back onto the run
  const stumbleSkid = sdFramesFromKeys(6, [
    [0, K({ y: 24, p: 14, bob: 0.4, R: [32, 40, 8], L: [-28, 50, 8], aR: [-30, 70, 20], aL: [36, 70, 20] })],
    [1, K({ y: 24, ht: -6, p: -14, r: 8, fm: 'shout', R: [50, 6, 10], L: [-22, 48, 12], aR: [76, 28, 56], aL: [110, 20, 66], hl: [-1, 1] })],
    [2, K({ y: 22, ht: -8, p: -26, r: -10, bob: -1.6, fm: 'shout', R: [60, 6, 16], L: [-16, 64, 14], aR: [130, 18, 76], aL: [40, 40, 58], hl: [1, 1] })],
    [3, K({ y: 26, ht: -2, p: -6, r: 11, bob: -1.2, R: [36, 22, 20], L: [-12, 52, 18], aR: [40, 42, 62], aL: [132, 22, 72], hl: [-1, 0] })],
    [4, K({ y: 26, ht: 6, p: 6, r: -4, bob: -1.8, R: [24, 62, 14], L: [-10, 72, 14], aR: [60, 40, 52], aL: [72, 40, 52] })],
    [5, K({ y: 24, ht: 4, p: 14, bob: 0.2, R: [-22, 40, 8], L: [38, 62, 8], aR: [40, 74, 22], aL: [-32, 74, 22] })],
  ], false);
  // the sit-down slip: both boots go out in front, he drops back onto the seat, palms behind him on the
  // turf, a rock and a shake of the head, one knee up and he rolls forward to come up
  const slipSitFall = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: -6, p: -22, bob: -1.0, fm: 'shout', R: [54, 10, 10], L: [34, 22, 10], aR: [120, 22, 44], aL: [98, 30, 52], hl: [-1, 1] })],
    [2, K({ y: 28, ht: -2, p: -36, bob: -4.0, fm: 'shout', R: [88, 8, 12], L: [74, 16, 12], aR: [-40, 22, 34], aL: [-30, 22, 34], hl: [0, 1] })],
    [3, K({ y: 28, ht: 6, p: -32, bob: -7.0, fm: 'shout', R: [100, 12, 14], L: [92, 18, 14], aR: [-58, 14, 30], aL: [-50, 14, 30], hl: [0, -1] })],
    [4, K({ y: 30, hy: 44, ht: 8, p: -28, bob: -7.4, fm: 'pain', R: [98, 16, 16], L: [86, 30, 14], aR: [-62, 12, 30], aL: [-54, 12, 30] })],
    [5, K({ y: 30, hy: 20, ht: 10, p: -30, bob: -7.2, fm: 'dejected', R: [96, 14, 16], L: [70, 62, 14], aR: [-60, 14, 32], aL: [-52, 14, 32], hl: [1, 0] })],
    [6, K({ y: 28, hy: 40, ht: 8, p: -18, bob: -7.0, fm: 'dejected', R: [94, 22, 16], L: [64, 84, 14], aR: [-40, 30, 30], aL: [20, 40, 30] })],
    [7, K({ y: 28, ht: 10, p: 6, bob: -6.0, R: [86, 70, 16], L: [60, 108, 14], aR: [20, 40, 30], aL: [60, 30, 30] })],
  ], false);
  // the sprawl: caught across, his feet tangle and he pitches forward and sideways over them, a hand and
  // the hip into the turf, sliding on, the legs kicking to get under him, pushed up onto a knee
  const slipSprawlFall = sdFramesFromKeys(8, [
    [0, K({ y: 24, ht: -6, p: 20, r: 12, fm: 'shout', R: [-36, 60, 24], L: [30, 30, 6], aR: [80, 30, 60], aL: [110, 20, 50], hl: [-1, 1] })],
    [2, K({ y: 22, ht: -6, p: 48, r: 20, air: 1, fm: 'shout', R: [-50, 40, 30], L: [-20, 54, 8], aR: [104, 14, 60], aL: [120, 16, 52], hl: [-1, 1] })],
    [3, K({ y: 22, ht: 6, p: 74, r: 24, ha: 30, af: 1, fm: 'shout', R: [-62, 30, 34], L: [-44, 50, 10], aR: [96, 10, 56], aL: [104, 12, 46] })],
    [4, K({ y: 24, ht: 10, p: 84, r: 20, ha: 38, af: 2, fm: 'pain', R: [-66, 40, 32], L: [-70, 30, 12], aR: [86, 30, 50], aL: [74, 40, 40] })],
    [5, K({ y: 24, ht: 8, p: 82, r: 16, ha: 36, af: 2, fm: 'pain', R: [-40, 96, 30], L: [-76, 24, 12], aR: [100, 50, 46], aL: [70, 46, 40] })],
    [6, K({ y: 24, ht: 8, p: 76, r: 10, ha: 34, af: 2, bob: -1.0, fm: 'dejected', R: [-20, 112, 24], L: [-64, 50, 12], aR: [108, 60, 42], aL: [88, 40, 38] })],
    [7, K({ y: 26, ht: 10, p: 66, r: 4, ha: 30, af: 1, bob: -3.0, R: [40, 116, 18], L: [-40, 76, 12], aR: [96, 30, 36], aL: [86, 24, 34] })],
  ], false);
  // the scramble: palms and a knee in the turf, a boot planted under him, driving up off it into the run
  const scrambleGetUp = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 12, p: 62, ha: 30, af: 1, bob: -4.4, R: [72, 112, 16], L: [42, 104, 14], aR: [96, 12, 34], aL: [84, 14, 34] })],
    [2, K({ y: 26, ht: 10, p: 52, ha: 26, af: 1, bob: -3.6, R: [64, 104, 16], L: [-18, 78, 12], aR: [80, 18, 34], aL: [40, 40, 30], hl: [0, 1] })],
    [4, K({ y: 26, ht: 6, p: 38, bob: -2.0, R: [36, 76, 12], L: [-34, 56, 10], aR: [-50, 70, 24], aL: [70, 80, 24] })],
    [6, K({ y: 26, ht: 4, p: 26, bob: -0.6, R: [-30, 40, 8], L: [54, 80, 8], aR: [72, 84, 20], aL: [-56, 74, 20], hl: [-1, 0] })],
    [7, K({ y: 26, ht: 4, p: 20, bob: 0.4, R: [44, 72, 8], L: [-30, 34, 8], aR: [-44, 76, 20], aL: [52, 78, 20] })],
  ], false);
  // the shoulder bump: the lean in, the shoulder and the near forearm into the man at full stride, the
  // knock back off him, the stride found again
  const shoulderBumpImpact = sdFramesFromKeys(6, [
    [0, K({ y: 26, ht: 4, p: 14, r: 8, bob: 0.6, R: [34, 46, 10], L: [-28, 52, 10], aR: [40, 84, 46], aL: [-34, 74, 20] })],
    [1, K({ y: 26, ht: 6, p: 14, r: 22, tw: 14, bob: -0.4, R: [26, 54, 12], L: [-22, 44, 12], aR: [66, 70, 66], aL: [-20, 70, 24] })],
    [2, K({ y: 28, ht: 8, p: 10, r: 28, tw: 18, dx: 1, bob: -1.4, fm: 'shout', R: [10, 40, 16], L: [-8, 50, 14], aR: [84, 56, 76], aL: [10, 60, 30], hl: [1, 0] })],
    [3, K({ y: 26, ht: 2, p: 8, r: -8, tw: -6, bob: -0.8, R: [-14, 34, 18], L: [24, 58, 14], aR: [40, 50, 58], aL: [70, 40, 50], hl: [-1, 0] })],
    [4, K({ y: 26, ht: 4, p: 14, r: 6, bob: 0.4, R: [-28, 42, 10], L: [40, 66, 10], aR: [44, 80, 34], aL: [-34, 76, 22] })],
    [5, K({ y: 26, ht: 4, p: 15, r: 10, bob: -0.2, R: [36, 64, 8], L: [-30, 36, 8], aR: [-30, 76, 22], aL: [46, 80, 26] })],
  ], false);
  // --- v12.76 the Iniesta ways out of the press -----------------------------------------------
  // body feint: the micro shuffle - the shoulders dip one way, a tiny skip, the other way, sunk low, gone
  const escapeBodyFeint = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 12, p: 10, bob: -0.4, R: [22, 40, 8], L: [-12, 34, 8], aR: [-18, 52, 32], aL: [22, 52, 34] })],
    [1, K({ y: 18, hy: 14, ht: 14, p: 12, r: -12, tw: -10, bob: -1.0, R: [16, 44, 12], L: [-6, 40, 16], aR: [30, 44, 56], aL: [-24, 50, 30], hl: [-1, 0] })],
    [2, K({ y: 24, hy: 30, ht: 14, p: 10, r: -4, air: 0.8, R: [8, 50, 12], L: [4, 46, 12], aR: [20, 46, 46], aL: [-10, 50, 40] })],
    [3, K({ y: 34, hy: 48, ht: 14, p: 12, r: 12, tw: 10, bob: -1.0, R: [-4, 40, 16], L: [16, 44, 12], aR: [-22, 50, 30], aL: [30, 44, 58], hl: [1, 0] })],
    [4, K({ y: 26, hy: 22, ht: 14, p: 12, r: -6, tw: -6, bob: -1.2, R: [14, 48, 14], L: [-4, 44, 14], aR: [26, 46, 50], aL: [-14, 52, 34] })],
    [5, K({ y: 28, ht: 14, p: 16, bob: -2.0, R: [26, 70, 14], L: [-8, 66, 14], aR: [10, 50, 44], aL: [14, 50, 44] })],
    [6, K({ y: 44, hy: 56, ht: 10, p: 20, r: 8, bob: -0.6, tw: 8, R: [-26, 40, 10], L: [50, 70, 10], aR: [48, 78, 22], aL: [-40, 76, 22], hl: [1, 0] })],
    [7, K({ y: 50, hy: 60, ht: 8, p: 16, fm: 'confident', bob: 0.4, R: [40, 72, 8], L: [-30, 34, 8], aR: [-36, 76, 20], aL: [44, 78, 20] })],
  ], false);
  // deep shield: sunk lower than the hip shield, back into the man, the arm bar out behind, the ball on
  // the far sole - a look over each shoulder for him - then the release the other way
  const escapeDeepShield = wrapYaw(sdFramesFromKeys(8, [
    [0, K({ y: 40, ht: 12, p: 16, bob: -1.8, R: [24, 54, 18], L: [-10, 50, 20], aR: [20, 50, 40], aL: [-46, 36, 62] })],
    [2, K({ y: 150, hy: 200, ht: 12, p: 20, tw: -10, bob: -3.2, R: [16, 76, 26, 150], L: [-12, 64, 26], aR: [-60, 30, 76], aL: [24, 50, 44], hl: [1, 0] })],
    [3, K({ y: 156, hy: 110, ht: 12, p: 21, tw: -12, bob: -3.4, R: [14, 80, 28, 152], L: [-14, 66, 28], aR: [-64, 28, 78], aL: [26, 50, 46] })],
    [5, K({ y: 152, hy: 216, ht: 14, p: 20, tw: -8, bob: -3.2, R: [8, 82, 30, 154], L: [-10, 68, 26], aR: [-62, 30, 76], aL: [22, 52, 46], hl: [-1, 0] })],
    [6, K({ y: 110, hy: 60, ht: 10, p: 18, r: 6, bob: -1.6, R: [-14, 50, 16], L: [30, 66, 14], aR: [20, 60, 40], aL: [-30, 60, 40], hl: [1, 0] })],
    [7, K({ y: 54, hy: 50, ht: 8, p: 16, fm: 'confident', bob: 0.2, R: [40, 72, 8], L: [-28, 34, 8], aR: [-34, 76, 20], aL: [42, 78, 20] })],
  ], false));
  // reverse first touch: the hips open to take it one way, the inside of the boot drags it back across
  // the body the beat before the man arrives, and he turns away with it
  const escapeReverseTouch = wrapYaw(sdFramesFromKeys(8, [
    [0, K({ y: 30, ht: 12, p: 8, R: [26, 36, 8], L: [-12, 30, 8], aR: [-20, 50, 30], aL: [26, 50, 34] })],
    [1, K({ y: 36, hy: 44, ht: 14, p: 10, tw: 8, R: [34, 34, -18], L: [-6, 34, 10], aR: [-10, 46, 44], aL: [30, 44, 50] })],
    [2, K({ y: 20, hy: 0, ht: 16, p: 12, tw: -10, bob: -0.8, R: [20, 60, -30, 150], L: [-2, 40, 12], aR: [30, 40, 58], aL: [16, 44, 50], hl: [-1, 0] })],
    [4, K({ y: -60, hy: -80, ht: 12, p: 12, r: -6, bob: -1.2, R: [-8, 52, 14], L: [24, 48, 12], aR: [40, 36, 64], aL: [-10, 50, 42], hl: [-1, 0] })],
    [6, K({ y: -140, hy: -150, ht: 8, p: 14, bob: 0.2, R: [-24, 40, 8], L: [40, 62, 8], aR: [44, 74, 22], aL: [-34, 74, 22], hl: [1, 0] })],
    [7, K({ y: -160, hy: -166, ht: 6, p: 15, fm: 'confident', R: [36, 66, 6], L: [-26, 32, 6], aR: [-30, 74, 20], aL: [40, 76, 20] })],
  ], false));
  // hop-pivot trap: the sole goes up onto the ball and he hops round on the standing leg (the hop on one
  // foot), the ball turned under the sole as he goes, down and away the other way
  const escapeHopPivotTrap = wrapYaw(sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 12, p: 8, R: [38, 68, 10, 148], L: [-8, 28, 8], aR: [22, 42, 42], aL: [28, 42, 46] })],
    [1, K({ y: -16, hy: -8, ht: 12, p: 6, air: 1.6, R: [34, 74, 12, 150], L: [-4, 44, 8], aR: [40, 32, 66], aL: [34, 34, 62], hl: [0, 1] })],
    [2, K({ y: -64, hy: -60, ht: 10, p: 6, air: 2.2, R: [30, 78, 14, 152], L: [2, 52, 8], aR: [52, 30, 72], aL: [40, 32, 68], hl: [1, 1] })],
    [3, K({ y: -108, hy: -110, ht: 10, p: 8, air: 0.8, R: [28, 72, 14, 150], L: [-2, 36, 8], aR: [46, 32, 68], aL: [36, 34, 64], hl: [1, 0] })],
    [4, K({ y: -142, hy: -150, ht: 12, p: 10, bob: -1.4, R: [16, 58, 12], L: [-4, 50, 12], aR: [30, 40, 54], aL: [24, 42, 52] })],
    [5, K({ y: -166, hy: -176, ht: 10, p: 10, air: 0.7, R: [12, 50, 10], L: [6, 54, 12], aR: [24, 44, 48], aL: [30, 42, 52], hl: [-1, 0] })],
    [6, K({ y: -180, hy: -190, ht: 8, p: 14, bob: -0.8, R: [-22, 40, 8], L: [40, 64, 8], aR: [44, 74, 22], aL: [-34, 74, 22] })],
    [7, K({ y: -190, hy: -196, ht: 6, p: 15, fm: 'confident', R: [36, 66, 6], L: [-26, 32, 6], aR: [-30, 74, 20], aL: [40, 76, 20] })],
  ], false));
  // chip over the tackle: stood calm with the sole on it, the look at the man coming in, the toe under
  // it, the dink over the sliding leg and the hop over it after the ball, down on the run
  const escapeChipOverTackle = sdFramesFromKeys(10, [
    [0, K({ y: 26, ht: 12, p: 4, R: [28, 54, 10, 150], L: [-4, 28, 10], aR: [22, 44, 40], aL: [26, 44, 42] })],
    [1, K({ y: 26, hy: 40, ht: 6, p: 2, R: [26, 50, 10, 150], L: [-4, 24, 10], aR: [20, 42, 38], aL: [22, 42, 40] })],
    [2, K({ y: 26, ht: 14, p: 8, bob: -0.8, R: [20, 64, 10, 20], L: [-6, 40, 10], aR: [24, 46, 44], aL: [30, 44, 48] })],
    [3, K({ y: 26, ht: 8, p: 4, R: [54, 26, 10, -10], L: [-10, 46, 10], aR: [50, 34, 62], aL: [56, 34, 64], hl: [0, 1] })],
    [4, K({ y: 26, ht: 4, p: 4, air: 2.4, R: [46, 96, 12], L: [-6, 84, 12], aR: [60, 30, 74], aL: [62, 30, 76], hl: [0, 1] })],
    [5, K({ y: 26, ht: 2, p: 4, air: 3.4, fm: 'shout', R: [52, 108, 14], L: [12, 102, 14], aR: [66, 28, 80], aL: [68, 28, 82], hl: [0, 1] })],
    [6, K({ y: 26, ht: 6, p: 6, air: 1.8, R: [32, 70, 10], L: [36, 52, 10], aR: [52, 34, 70], aL: [54, 34, 72] })],
    [7, K({ y: 28, ht: 12, p: 14, bob: -1.6, R: [26, 62, 10], L: [-6, 48, 10], aR: [20, 50, 46], aL: [24, 50, 48] })],
    [8, K({ y: 28, ht: 8, p: 15, bob: 0.2, R: [-22, 40, 8], L: [40, 64, 8], aR: [44, 74, 22], aL: [-34, 74, 22] })],
    [9, K({ y: 28, ht: 6, p: 15, fm: 'confident', R: [36, 66, 6], L: [-26, 32, 6], aR: [-30, 74, 20], aL: [40, 76, 20] })],
  ], false);
  // pass fake: the standing foot planted and the leg drawn back for the pass, the eyes on the man he is
  // passing to - the swing stops over the ball, the inside of the boot takes it across, and away
  const escapePassFake = sdFramesFromKeys(8, [
    [0, K({ y: 26, ht: 10, p: 12, R: [30, 44, 8], L: [-24, 40, 8], aR: [-24, 66, 22], aL: [30, 66, 24] })],
    [1, K({ y: 30, hy: 70, ht: 8, p: 8, R: [-38, 84, 10], L: [10, 24, 12], aR: [40, 40, 40], aL: [-30, 50, 30] })],
    [2, K({ y: 30, hy: 76, ht: 8, p: 6, tw: 8, R: [-12, 66, 12], L: [8, 22, 12], aR: [44, 36, 46], aL: [-24, 46, 34] })],
    [3, K({ y: 26, hy: 30, ht: 14, p: 10, tw: -6, bob: -0.8, R: [28, 44, -20, 150], L: [4, 30, 12], aR: [20, 46, 52], aL: [10, 46, 46], hl: [-1, 0] })],
    [4, K({ y: 20, hy: 12, ht: 14, p: 12, r: 10, bob: -1.4, R: [10, 52, -24], L: [10, 54, 16], aR: [-10, 50, 40], aL: [34, 44, 56], hl: [1, 0] })],
    [5, K({ y: 18, hy: 10, ht: 10, p: 16, r: 6, bob: -0.6, R: [-26, 40, 10], L: [44, 66, 10], aR: [44, 76, 22], aL: [-36, 74, 22] })],
    [6, K({ y: 20, hy: 14, ht: 8, p: 15, bob: 0.4, R: [40, 70, 8], L: [-28, 34, 8], aR: [-34, 76, 20], aL: [42, 78, 20] })],
    [7, K({ y: 22, hy: 18, ht: 6, p: 15, fm: 'confident', bob: -0.2, R: [-20, 38, 8], L: [36, 62, 8], aR: [40, 72, 22], aL: [-30, 72, 22] })],
  ], false);
  // the escape burst: the deep crouch, then short, violent strides with the arms pumping, rising into
  // his run
  const escapeBurstAccel = sdFramesFromKeys(6, [
    [0, K({ y: 26, ht: 10, p: 28, bob: -2.2, R: [58, 92, 10], L: [-26, 58, 10], aR: [-56, 84, 20], aL: [70, 90, 22] })],
    [1, K({ y: 26, ht: 8, p: 30, bob: -1.2, R: [-30, 22, 8], L: [72, 96, 8], aR: [84, 90, 22], aL: [-62, 80, 20], hl: [-1, 0] })],
    [2, K({ y: 26, ht: 8, p: 27, bob: 0.2, R: [66, 92, 8], L: [-30, 26, 8], aR: [-60, 82, 20], aL: [80, 90, 22] })],
    [3, K({ y: 26, ht: 6, p: 24, bob: -0.6, R: [-28, 30, 8], L: [62, 88, 8], aR: [76, 86, 22], aL: [-54, 78, 20], hl: [-1, 0] })],
    [4, K({ y: 26, ht: 6, p: 21, bob: 0.6, R: [56, 84, 8], L: [-26, 32, 8], aR: [-48, 78, 20], aL: [66, 84, 22] })],
    [5, K({ y: 26, ht: 4, p: 18, fm: 'confident', bob: 0, R: [-24, 36, 8], L: [50, 76, 8], aR: [56, 80, 22], aL: [-42, 76, 20] })],
  ], false);

  const base: Record<PitchSpriteAction, readonly SdPose[]> = {
    idle,
    jog,
    sprint,
    dribble_run: dribbleRun,
    shield_scan: shieldScan,
    jockey_defend: solved('jockey_defend'),
    call_for_ball: callForBall,
    pass_kick: passKick,
    power_kick: powerKick,
    skill_spin: spinFrames(),
    skill_feint: feint,
    skill_stepover: stepover,
    duel_clash: duel,
    slide_tackle: slide,
    header_jump: header,
    gk_ready: gkReady,
    gk_dive: gkDive,
    celebrate,
    throw_in: throwIn,
    volley_kick: volleyKick,
    skill_elastico: elastico,
    skill_croqueta: croqueta,
    skill_cruyff: cruyff,
    skill_nutmeg: nutmeg,
    skill_sombrero: sombrero,
    receive_trap: receiveTrap,
    dribble_cut: dribbleCut,
    sole_roll_turn: soleRollTurn,
    chest_trap: chestTrap,
    gk_sweep_clear: gkSweepClear,
    backheel_pass: backheelPass,
    first_time_flick: firstTimeFlick,
    dummy_leave: dummyLeave,
    chip_dink: chipDink,
    diving_tap_in: divingTapIn,
    knockdown_header: knockdownHeader,
    knock_on_sprint: knockOnSprint,
    dribble_sprint: dribbleSprint,
    chase_sprint: chaseSprint,
    // v12.45 keeper
    gk_sidestep_shuffle: solved('gk_sidestep_shuffle'),
    gk_low_scoop_collect: gkLowScoopCollect,
    gk_mid_catch: gkMidCatch,
    gk_high_claim: gkHighClaim,
    gk_punch_clear: gkPunchClear,
    gk_low_collapse_save: gkLowCollapseSave,
    gk_one_v_one_spread: gkOneVOneSpread,
    gk_throw_roll: gkThrowRoll,
    gk_punt_kick: gkPuntKick,
    // v12.45 traps
    trap_directional_inside: trapDirectionalInside,
    trap_outside_speed: trapOutsideSpeed,
    trap_sole_kill: trapSoleKill,
    trap_thigh: trapThigh,
    trap_aerial_dead_kill: trapAerialDeadKill,
    trap_header_cushion: trapHeaderCushion,
    // v12.45 pace
    walk_scan: walkScan,
    tempo_stride: tempoStride,
    dribble_slow_stalk: dribbleSlowStalk,
    stop_and_go_burst: stopAndGoBurst,
    decel_plant_cut: solved('decel_plant_cut'),
    backpedal_track: solved('backpedal_track'),
    // v12.45 turns / skills / specials
    turn_hook_inside_out: turnHookInsideOut,
    turn_sole_drag_spin: turnSoleDragSpin,
    turn_infront_lift: turnInfrontLift,
    skill_v_drag: skillVDrag,
    skill_berbatov_turn: skillBerbatovTurn,
    skill_mcgeady_spin: skillMcgeadySpin,
    skill_ronaldo_chop: skillRonaldoChop,
    skill_scoop_turn: skillScoopTurn,
    skill_fake_shot_stop: skillFakeShotStop,
    pass_trivela: passTrivela,
    pass_rabona: passRabona,
    pass_sliding_save: passSlidingSave,
    shot_scissors_volley: shotScissorsVolley,
    shot_bicycle_kick: shotBicycleKick,
    celebrate_knee_slide: celebrateKneeSlide,
    shot_diving_header: shotDivingHeader,
    // v12.58 effort bodies
    gk_dive_catch: gkDiveCatch,
    block_lunge: blockLunge,
    // v12.47 fouls / keeper distribution / set pieces
    foul_trip_fall: foulTripFall,
    foul_stumble_hold: foulStumbleHold,
    foul_late_challenge: foulLateChallenge,
    foul_shirt_pull: foulShirtPull,
    foul_shove: foulShove,
    gk_hold_scan: gkHoldScan,
    gk_overarm_throw: gkOverarmThrow,
    gk_side_volley_drop: gkSideVolleyDrop,
    gk_drop_to_feet: gkDropToFeet,
    set_piece_screen_block: setPieceScreenBlock,
    near_post_flick_header: nearPostFlickHeader,
    long_throw_in: longThrowIn,
    wall_jump_block: wallJumpBlock,
    set_piece_signal_double: setPieceSignalDouble,
    jostle_sprint: jostleSprint,
    chest_layoff_drop: chestLayoffDrop,
    scoop_chip_through: scoopChipThrough,
    outside_boot_through: outsideBootThrough,
    no_look_disguise_pass: noLookDisguisePass,
    faked_shot_cutback: fakedShotCutback,
    give_and_go_spin: giveAndGoSpin,
    gk_split_step_set: gkSplitStepSet,
    gk_sprint_rush: gkSprintRush,
    gk_backpedal_track: solved('gk_backpedal_track'),
    gk_hold_walk_cradle: gkHoldWalkCradle,
    gk_tip_over_bar: gkTipOverBar,
    gk_foot_sole_bait: gkFootSoleBait,
    gk_calm_fake_cut: gkCalmFakeCut,
    gk_smother_hold_ground: gkSmotherHoldGround,
    gk_getup_with_ball: gkGetupWithBall,
    gk_wave_push_up: gkWavePushUp,
    gk_hold_bounce: gkHoldBounce,
    gk_hold_jog_scan: gkHoldJogScan,
    foul_get_up: foulGetUp,
    side_shuffle_hop: sideShuffleHop,
    lateral_stretch_reach: lateralStretchReach,
    quick_hop_adjust: quickHopAdjust,
    side_trap_cushion: sideTrapCushion,
    // v12.59 ball mastery
    mastery_magnet_touch: masteryMagnetTouch,
    mastery_shoulder_drop: masteryShoulderDrop,
    mastery_slalom_shift: masterySlalomShift,
    mastery_tackle_hurdle: masteryTackleHurdle,
    mastery_hip_shield_roll: masteryHipShieldRoll,
    mastery_low_burst_cut: masteryLowBurstCut,
    mastery_sole_drag_shuffle: masterySoleDragShuffle,
    mastery_rhythm_stepover: masteryRhythmStepover,
    escape_outside_hook: escapeOutsideHook,
    escape_sole_pivot_turn: escapeSolePivotTurn,
    escape_la_pausa: escapeLaPausa,
    escape_spin_turn: escapeSpinTurn,
    // v12.76 losing the feet, the scramble, the bump; the Iniesta ways out of the press
    stumble_skid: stumbleSkid,
    slip_sit_fall: slipSitFall,
    slip_sprawl_fall: slipSprawlFall,
    scramble_get_up: scrambleGetUp,
    shoulder_bump_impact: shoulderBumpImpact,
    escape_body_feint: escapeBodyFeint,
    escape_deep_shield: escapeDeepShield,
    escape_reverse_touch: escapeReverseTouch,
    escape_hop_pivot_trap: escapeHopPivotTrap,
    escape_chip_over_tackle: escapeChipOverTackle,
    escape_pass_fake: escapePassFake,
    escape_burst_accel: escapeBurstAccel,
    // v12.85 the motion library
    ...buildV1285MotionPoses({ K, frames: sdFramesFromKeys, wrapYaw }),
    // v12.85+ the small gestures
    ...buildV1285EmotePoses({ K, frames: sdFramesFromKeys, wrapYaw }),
    // v13.0 the second library: 91 play bodies, 24 gestures
    ...buildV13MotionPoses({ K, frames: sdFramesFromKeys, wrapYaw }),
    ...buildV13EmotePoses({ K, frames: sdFramesFromKeys, wrapYaw }),
    // v13.0 the gaits solved from the ground up
    ...(Object.fromEntries(V13_GAITS.map((a) => [a, solved(a)])) as Record<V13GaitAction, SdPose[]>),
  };
  // v12.45 the hand-made 6f strips of the core actions gain spline in-betweens (8-10f)
  const loops: readonly PitchSpriteAction[] = ['idle', 'shield_scan', 'gk_ready'];
  for (const action of Object.keys(SD_KEY_INBETWEENS) as PitchSpriteAction[]) {
    const ins = SD_KEY_INBETWEENS[action];
    if (ins && !isV13SolvedGait(action)) base[action] = insertKeyInbetweens(base[action], ins, loops.includes(action) || isSdDoubledGait(action));
  }
  // v12.74 every action family pushed to a bolder, clearer silhouette
  for (const action of Object.keys(SD_ACTION_AMPLIFY) as PitchSpriteAction[]) {
    const gains = SD_ACTION_AMPLIFY[action];
    if (!gains || !base[action]) continue;
    const strip = base[action];
    const profile =
      gains.profile !== undefined && strip.every((pose) => pose.yaw >= 0 && pose.yaw <= 60) ? gains.profile : 1;
    base[action] = strip.map((pose) => {
      const amped = amplifySdPose(pose, gains, profile !== 1);
      if (profile === 1) return amped;
      const turn = pose.yaw * profile - pose.yaw;
      return { ...amped, yaw: pose.yaw + turn, headYaw: pose.headYaw + turn };
    });
  }
  // v15.0 the kicks, the volleys and the slides are staged clear of the body
  stageStrikes(base);
  // v15.1 so are the headers, the saves, the traps and the tricks
  stageBodies(base);
  // v12.57 secondary motion on every strip: the head trails the body, the spine stretches on the rise
  for (const action of Object.keys(base) as PitchSpriteAction[]) {
    base[action] = applySdOverlappingAction(base[action], SD_LOOP_ACTIONS.has(action));
  }
  // v13.0 every running strip puts its boots on the ground (the views lock theirs from the same raw strip)
  for (const action of SD_GROUND_LOCKED_GAITS) {
    SD_GAIT_RAW.set(action, base[action]);
    base[action] = lockGaitLegs({
      poses: base[action],
      stridePx: PITCH_STRIDE_LENGTHS[action] * SD_GAIT_WORLD_PX,
      rig: SD_TIER_METRICS.M,
      view: 0,
      bodyYaw: (k) => base[action][k].yaw,
      legs: solvedLegsOf(action),
    });
  }
  return base;
}

/** World px of the pitch length the strides are measured on. */
const SD_GAIT_WORLD_PX = 1500;
/** v13.0 the authored forward gaits whose planted boots are locked to the ground (the rest are solved outright). */
export const SD_GROUND_LOCKED_GAITS = [
  'sprint',
  'jog',
  'dribble_run',
  'knock_on_sprint',
  'dribble_sprint',
  'chase_sprint',
  'jostle_sprint',
  'walk_scan',
  'tempo_stride',
  'dribble_slow_stalk',
  'decel_plant_cut',
  'stop_and_go_burst',
  'gk_sprint_rush',
  'gk_hold_walk_cradle',
  'gk_hold_jog_scan',
] as const satisfies readonly (keyof typeof PITCH_STRIDE_LENGTHS)[];
const solvedLegsOf = (action: PitchSpriteAction): SolvedLegSpec | undefined =>
  (V13_SOLVED_LEGS as Readonly<Partial<Record<PitchSpriteAction, SolvedLegSpec>>>)[action];
const SD_GAIT_RAW = new Map<PitchSpriteAction, readonly SdPose[]>();
const SD_GAIT_VIEW_LEGS = new Map<string, readonly SdPose[]>();

/**
 * v13.0 a gait frame turned into a view, its legs solved for that view's own ground (null: not a gait).
 * `yawOffset` is the turn the view gives the strip.
 */
export function resolveSdGaitViewPose(action: PitchSpriteAction, localFrame: number, view: number, yawOffset: number): SdPose | null {
  const key = `${action}:${view}`;
  let strip = SD_GAIT_VIEW_LEGS.get(key);
  if (!strip) {
    const raw = SD_GAIT_RAW.get(action);
    if (raw) {
      strip = lockGaitLegs({
        poses: raw,
        stridePx: PITCH_STRIDE_LENGTHS[action as (typeof SD_GROUND_LOCKED_GAITS)[number]] * SD_GAIT_WORLD_PX,
        rig: SD_TIER_METRICS.M,
        view,
        bodyYaw: (k) => raw[k].yaw + yawOffset,
        legs: solvedLegsOf(action),
      });
    } else if (isV13SolvedGait(action)) {
      strip = buildV13GaitViewStrip(action, SD_TIER_METRICS.M, view, yawOffset);
    } else return null;
    SD_GAIT_VIEW_LEGS.set(key, strip);
  }
  return strip[localFrame] ?? null;
}

export const SD_ACTION_POSES: Readonly<Record<PitchSpriteAction, readonly SdPose[]>> =
  buildActionPoses();

// ============================================================================
// v12.38 — clubhouse walk cycle on the same rig (front / back / side, 4 frames)
// ============================================================================

export type SdClubhouseView = 'front' | 'back' | 'side';

/** [hipR, kneeR, hipL, kneeL]: passing (also the standing frame), right step, passing, left step. */
const CLUBHOUSE_WALK_LEGS: readonly (readonly [number, number, number, number])[] = [
  [3, 6, -3, 8],
  [20, 8, -18, 22],
  [-4, 6, 8, 30],
  [-18, 22, 20, 8],
];

function buildClubhouseWalkPoses(view: SdClubhouseView): SdPose[] {
  const yaw = view === 'front' ? 90 : view === 'back' ? 270 : 24;
  const headYaw = view === 'front' ? 90 : view === 'back' ? 270 : 46;
  return CLUBHOUSE_WALK_LEGS.map(([hipR, kneeR, hipL, kneeL]) => ({
    yaw,
    headYaw,
    headTilt: 0,
    pitch: 2,
    roll: 0,
    faceMood: 'confident' as const,
    legR: { hip: hipR, knee: kneeR, ab: 6 },
    legL: { hip: hipL, knee: kneeL, ab: 6 },
    armR: { sh: -hipR * 0.8 + 2, el: 18, ab: 14 },
    armL: { sh: -hipL * 0.8 + 2, el: 18, ab: 14 },
  }));
}

/** Clubhouse walk sheets (frame 0 doubles as the standing pose); the left facing mirrors `side`. */
export const SD_CLUBHOUSE_WALK_POSES: Readonly<Record<SdClubhouseView, readonly SdPose[]>> = {
  front: buildClubhouseWalkPoses('front'),
  back: buildClubhouseWalkPoses('back'),
  side: buildClubhouseWalkPoses('side'),
};
