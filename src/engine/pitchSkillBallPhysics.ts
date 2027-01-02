import type { PlaystyleId } from '../types/player';
import { resolveAttrPac } from './attributeEngine';
import {
  resolveFacingOctant,
  resolvePitchSpriteRowForOctant,
  advanceLocomotionAnimPhase,
  PITCH_GAIT_IDLE_SETTLE_SPEED,
  PITCH_GAIT_PHASE_MIN_SPEED,
  PITCH_STRIDE_LENGTHS,
  computeAgentAnimTimerRate,
  type ActiveSkillMoveState,
  type BallFlightType,
  type BallState,
  type BallTouchKind,
  type OffBallIntentId,
  type PitchFoulStyle,
  type PitchFxCueId,
  type PitchPassPatternId,
  type PitchBroadcastBannerKind,
  type PitchOpenPlayShotResult,
  type PitchShotStyleId,
  type PitchSimState,
  type PitchSkillMoveId,
  type PitchSpriteAction,
  type PlayerAgentState,
  type SimVec2,
  type TeamTacticalDoctrine,
} from './pitchSimTypes';
import {
  getStaminaKinematicFactor,
  resolveAgentComposure,
  resolveAgentFootballIq,
  resolveCounterPressWindowSec,
  resolveTransitionWindowSec,
  resolveCirculationTempo,
} from './pitchTacticalParams';
import {
  BALL_MASTERY_COOLDOWN_SEC,
  BALL_MASTERY_STYLES,
  LA_PAUSA_HOLD_SEC,
  planBallMasteryTouch,
  PRESS_ESCAPE_BURST_MIN_MS,
  PRESS_ESCAPE_CHIP_APEX_Z,
  PRESS_ESCAPE_CHIP_BALL_MS,
  PRESS_ESCAPE_EXTRA_HOLD_SEC,
  PRESS_ESCAPE_LOCK_SEC,
  PRESS_ESCAPE_READ_CARRY,
  resolveBallMasteryPressure,
  resolveBallMasteryProfile,
  resolveBallMasteryTouchChance,
  resolvePressEscapeChance,
  resolvePressEscapeRead,
  resolveTackleHurdleChance,
  TACKLE_HURDLE_REACH_M,
} from './pitchBallMastery';
import type { BallMasteryProfile, BallMasteryStyle, BallMasteryTouchPlan, PressEscapeRead } from './pitchBallMastery';
import { resolveIndividualLicense, resolveTrickFlairShare } from './pitchIndividualLicense';
import { liveShotDetail } from './matchLineBank';
import { noteMovePass } from './pitchMoveLedger';
import { V13_ONE_SHOT_IDS } from './pitchMotionV2Timing';
import { recordPassOffsideSnapshot, recordShotOffsideSnapshot } from './pitchOffsideEngine';
import { buildLiveShotEvent, LIVE_MOMENT_MIN_XG, resolveLiveMoment } from './pitchLiveResolve';
import {
  meterDist,
  PITCH_LENGTH_M,
  PITCH_WIDTH_M,
  rollAdvance,
  rollLaunchSpeedForEnd,
  rollLaunchSpeedForTime,
  rollSpeedKeep,
  rollTimeToDistance,
  stepRollingBall,
  isBallWhollyOverLine,
  isInsidePenaltyBox,
  meterSpeed,
  rollStopDistance,
  rollStopTime,
  ROLL_STOP_SPEED,
} from './pitchBallRoll';
import {
  captureShotDressPre,
  noteCutbackReception,
  dressDefensiveHeader,
  dressFirstTouch,
  dressKeeperSave,
  dressPassBody,
  dressShotBlock,
  dressShotBody,
  dressTackleBody,
  onEnginePoseSet,
} from './pitchMotionDress';

export const SUBSTEP_DT = 1 / 60;
export const BALL_GRAVITY = 2.6;
export const AIR_DRAG = 0.18;
export const GRASS_DRAG = 1.35;
export const LOW_DRIVEN_GRASS_DRAG = 0.36;
export const MAGNUS_LAT_COEFF = 0.25;
export const MAGNUS_LIFT_COEFF = 0.075;
export const BALL_RESTITUTION = 0.5;
export const MAX_SPIN_Z = 7.0;
export const MAX_SPIN_Y = 5.0;
export const MAX_AGENT_SPEED_BOOST = 1.32;
/** Planning radius of a reception (normalized; who-gets-there reads). The touch itself: STRETCH_REACH_M. */
export const PASS_RECEPTION_RADIUS = 0.026;
/**
 * v12.52 body reach in metres - how far from a player's centre his foot, body or hands really meet the
 * ball. Every contact is judged on the real 105 x 68 m pitch (a normalized radius was 1.5x longer along
 * the pitch than across it, and up to 2.7 m: the ball changed hands with a gap between them).
 */
export const FOOT_REACH_M = 1.0;
/** A stretched leg: a reception or an interception on the stretch. */
export const STRETCH_REACH_M = 1.3;
/** A pass / shot / clearance is struck only with the ball this close: planted foot + swing (m). */
export const KICK_REACH_M = 1.1;
/** v12.52 a carrier plays his pass / shot with the ball this close: one step in and the swing (m). */
export const CARRIER_STRIKE_REACH_M = 1.4;
/** A loose ball stopped with a foot. */
export const LOOSE_CONTROL_REACH_M = 1.15;
/** A ball running into his legs / body (the bounce off a shin). */
export const BODY_CONTACT_REACH_M = 0.6;
/** A timed dribble touch waits until the ball is back this close ahead of his body (m). */
export const DRIBBLE_CATCH_ALONG_M = 0.85;
/** v12.52 this long before his next decision the carrier keeps the ball close (set-up touches). */
export const DRIBBLE_DECISION_SETUP_SEC = 0.35;
/** v12.52 a carrier whose ball is this far from him goes and gets it first (m). */
export const DRIBBLE_FETCH_DIST_M = 1.6;
/** v12.52 a carrier this close (m) to his run's target keeps the ball close (no long knock-on). */
export const DRIBBLE_NEAR_TARGET_M = 4.5;
/** v12.52 a carrier runs a ball rolling a stride ahead down this much quicker than it rolls (m/s). */
export const DRIBBLE_RUN_DOWN_CLOSE_MS = 1.6;
export const DRIBBLE_RUN_DOWN_LEAD_SEC = 0.25;
/** v12.52 a carrier whose strike is due steps onto a ball up to this far ahead (m). */
export const DRIBBLE_STRIKE_STEP_MAX_M = 3.5;
/** v12.52 ...or a ball that has slipped this far behind his line (m) and beyond his sole. */
export const DRIBBLE_FETCH_BEHIND_ALONG_M = -0.35;
export const DRIBBLE_FETCH_BEHIND_DIST_M = 0.9;
/** v12.52 a ball this close ahead (or under him) checks his stride until it is knocked on (m). */
export const DRIBBLE_UNDERFOOT_ALONG_M = 0.55;

/** A keeper's hands standing / crouching, and at full stretch in a dive (arms beyond his body). */
export const GK_HANDS_REACH_M = 1.5;
export const GK_DIVE_REACH_M = 2.2;
/** A slide / a block at full length. */
export const SLIDE_REACH_M = 1.8;

/** v12.52 ground gap (m) between a player's centre and a point. */
export function bodyGapM(a: { x: number; y: number }, x: number, y: number): number {
  return meterDist(x - a.x, y - a.y);
}

/** v12.52 closest ground gap (m) between a player and the ball's path this step (no tunnelling). */
export function sweptBodyGapM(a: { x: number; y: number }, x0: number, y0: number, x1: number, y1: number): number {
  const ax = (a.x - x0) * PITCH_LENGTH_M;
  const ay = (a.y - y0) * PITCH_WIDTH_M;
  const sx = (x1 - x0) * PITCH_LENGTH_M;
  const sy = (y1 - y0) * PITCH_WIDTH_M;
  const ss = sx * sx + sy * sy;
  const t = ss < 1e-12 ? 1 : clamp((ax * sx + ay * sy) / ss, 0, 1);
  return Math.hypot(ax - sx * t, ay - sy * t);
}
/** v12.31 touch-impulse dribble: front-foot reach and settle distance (normalized pitch units). */
export const DRIBBLE_FOOT_REACH = 0.009;
/**
 * v12.52 a stopped / shielding carrier settles the ball 0.7 m ahead of his body (the old 0.011 sat
 * 1.15 m out along the pitch - beyond his own foot), and planted he reaches out to it with the sole
 * up to a stretched leg.
 */
export const DRIBBLE_SETTLE_M = 0.7;
export const DRIBBLE_SETTLE_REACH_M = STRETCH_REACH_M;
/** v12.52 a slow carrier whose ball lies beyond his foot steps up to it (walking, no sprint into it). */
export const DRIBBLE_SETTLE_STEP_MAX_SPEED_MS = 2.5;
/**
 * v12.35: the carrier's foot only acts on a ball it can really touch. Beyond this distance the owned
 * ball just rolls on the grass until the carrier gets back to it (no pull, no body slide).
 */
export const DRIBBLE_CONTACT_REACH = 0.026;
/** v12.39 drag-back turn: target behind his run (cos below this, target further than the min). */
export const DRIBBLE_TURN_BACK_COS = -0.2;
export const DRIBBLE_TURN_INTENT_MIN_DIST = 0.03;
/** Pace of the drag-back touch toward where he is going (the ball barely rolls; he turns onto it). */
export const DRIBBLE_TURN_TOUCH_SPEED = 0.05;
/** v12.35: an owned ball farther than this has got away -> a real loose ball rolling on its own inertia. */
export const DRIBBLE_LOOSE_RADIUS = 0.044;
/** v12.35: a first touch may be taken on the stretch, so a just-won ball gets this radius for a moment. */
export const DRIBBLE_FIRST_TOUCH_LOOSE_RADIUS = 0.056;
export const DRIBBLE_FIRST_TOUCH_GRACE_SEC = 0.45;
/** Touch speed multipliers over the carrier speed (v12.39: jog/dribble x1.32 .. sprint knock-on x1.44). */
export const DRIBBLE_TOUCH_SPEED_MULT = 1.32;
export const SPRINT_KNOCK_ON_SPEED_MULT = 1.44;
/** v12.39 2-beat dribble: one touch per stride cycle (every second foot plant), 0.22-0.34s apart. */
export const DRIBBLE_TOUCH_MIN_INTERVAL = 0.22;
export const DRIBBLE_TOUCH_MAX_INTERVAL = 0.34;
/** v12.39: even a correcting touch (turn / ball getting away) never comes sooner than this. */
export const DRIBBLE_TOUCH_HARD_MIN_INTERVAL = 0.2;

/** v12.39: seconds between two dribble touches at this carrier speed (one per stride cycle). */
/**
 * v12.42 front-foot dribble. A ball under the foot (along < 0.006) is touched forward at once to
 * 0.012-0.022 ahead; one that slipped behind him (along < -0.004) is rolled back in front with the sole.
 */
export const DRIBBLE_UNDERFOOT_ALONG = 0.006;
export const DRIBBLE_SOLE_ROLL_ALONG = -0.004;
export const DRIBBLE_RESCUE_AHEAD_MIN = 0.012;
export const DRIBBLE_RESCUE_AHEAD_MAX = 0.022;
export const DRIBBLE_RESCUE_SEC = 0.2;
export const DRIBBLE_RESCUE_MIN_INTERVAL = 0.08;
/** v12.42 knock-on: how far ahead of the body the touch carries it - long in space, close under pressure. */
export const DRIBBLE_KNOCK_LONG_MIN = 0.02;
export const DRIBBLE_KNOCK_LONG_MAX = 0.032;
export const DRIBBLE_KNOCK_CLOSE_MIN = 0.01;
export const DRIBBLE_KNOCK_CLOSE_MAX = 0.016;
export const DRIBBLE_CLOSE_DEFENDER_RADIUS = 0.11;
/** v12.42 a ball received above this height is taken on the chest (chest_trap). */
export const CHEST_TRAP_MIN_Z = 0.08;
export const CHEST_TRAP_POSE_SEC = 0.34;
/** v12.42 a carrier whose ball is this far behind his line (and beyond the sole) goes back for it. */
export const DRIBBLE_FETCH_BEHIND_MIN_DIST = 0.014;
/** v12.42 a carrier turning back for a ball behind him brakes / turns this much harder. */
export const DRIBBLE_FETCH_BEHIND_ACCEL_MULT = 1.6;
/** v12.42 a ball under his feet trims his top speed to this share until it is knocked on again. */
export const DRIBBLE_UNDERFOOT_PACE_MULT = 0.86;
/** v12.42 a timed knock-on is only played once the ball is back this close ahead of him. */
export const DRIBBLE_KNOCK_CATCH_ALONG = 0.014;
/** v12.42 a touch that changes his line by this much is a cut (dribble_cut + a dust burst). */
export const DRIBBLE_CUT_MIN_ANGLE = (32 * Math.PI) / 180;
/** v12.42 a shielding carrier who is really moving carries the ball on his line like any carrier. */
export const DRIBBLE_SHIELD_MOVE_SPEED = 0.05;
const DRIBBLE_KNOCK_MULT_MIN = 1.12;
const DRIBBLE_KNOCK_MULT_MAX = 1.95;

/**
 * v12.42 the knock-on multiplier m whose free roll puts the ball `lead` further ahead of a carrier at
 * constant speed at its furthest point: lead = s * (m - 1 - ln m) / GRASS_DRAG (Newton, 6 steps).
 */
export function resolveKnockOnMult(
  ownerSpeed: number,
  extraLead: number,
  /** v12.52 his real run speed (m/s); default reads the normalized speed along the pitch */
  ownerSpeedM = ownerSpeed * PITCH_LENGTH_M,
): number {
  // v12.52 sized on the real rolling ball (v12.50 metres): the lead it gains on a runner at s while it
  // slows from v0 back to s. The old exponential grass drag (10 m/s^2 at a sprint) under-read the roll
  // (~3 m/s^2), so every knock-on ran away from the carrier.
  const sM = Math.max(0.3, ownerSpeedM);
  const leadM = (Math.max(0, extraLead) * sM) / Math.max(1e-3, ownerSpeed);
  const leadFor = (m: number) => {
    const v0 = sM * m;
    return rollStopDistance(v0) - rollStopDistance(sM) - sM * (rollStopTime(v0) - rollStopTime(sM));
  };
  let lo = 1.0;
  let hi = 3.0;
  if (leadFor(hi) <= leadM) return DRIBBLE_KNOCK_MULT_MAX;
  for (let k = 0; k < 24; k += 1) {
    const mid = (lo + hi) * 0.5;
    if (leadFor(mid) < leadM) lo = mid;
    else hi = mid;
  }
  return clamp(hi, DRIBBLE_KNOCK_MULT_MIN, DRIBBLE_KNOCK_MULT_MAX);
}

/** v12.42 the knock-on distance for this run: long in space, close with a defender within 0.11. */
export function resolveDribbleKnockDistance(ownerSpeed: number, closeDefender: boolean): number {
  const sprintT = clamp((ownerSpeed - 0.08) / 0.1, 0, 1);
  return closeDefender
    ? lerp(DRIBBLE_KNOCK_CLOSE_MIN, DRIBBLE_KNOCK_CLOSE_MAX, sprintT)
    : lerp(DRIBBLE_KNOCK_LONG_MIN, DRIBBLE_KNOCK_LONG_MAX, sprintT);
}

/** v12.69 knock-and-run: the extra metres a quicker man pushes it into open grass (up to about 8 m in all). */
export const KNOCK_AND_RUN_MAX_EXTRA_M = 4.5;

/**
 * v12.69 knock-and-run (치달): in space, a carrier quicker than the nearest man knocks it further on and
 * runs onto it. Continuous in his pace edge over that man (m/s), the room he has (m) and how fast he is
 * already going (0..1 of a sprint); returns the extra knock in normalized pitch units.
 */
export function resolveKnockAndRunExtra(params: {
  ownTopMs: number;
  oppTopMs: number;
  nearestOppM: number;
  sprint01: number;
}): number {
  const edge = smoothStep01((params.ownTopMs - params.oppTopMs + 0.6) / 3.2);
  const room = smoothStep01((params.nearestOppM - 4) / 7);
  const pace = smoothStep01(params.sprint01);
  return (KNOCK_AND_RUN_MAX_EXTRA_M * edge * room * pace) / PITCH_LENGTH_M;
}

/** A locomotion pose a touch may replace (never a skill body, a kick or a duel in progress). */
export function isDribbleTouchPoseFree(owner: PlayerAgentState): boolean {
  if (owner.spriteActionLockTimer <= 0) return true;
  const a = owner.spriteAction;
  return (
    a === 'dribble_run' || a === 'dribble_sprint' || a === 'knock_on_sprint' || a === 'chase_sprint' ||
    a === 'jostle_sprint' || a === 'jog' || a === 'sprint' || a === 'idle' || a === 'shield_scan' || a === 'receive_trap' ||
    a === 'dribble_slow_stalk' || a === 'walk_scan' || a === 'tempo_stride' || a === 'stop_and_go_burst' ||
    a === 'decel_plant_cut' || a === 'backpedal_track'
  );
}

export function resolveDribbleTouchInterval(ownerSpeed: number): number {
  const stride = PITCH_STRIDE_LENGTHS.dribble_run;
  return clamp(stride / Math.max(1e-3, ownerSpeed), DRIBBLE_TOUCH_MIN_INTERVAL, DRIBBLE_TOUCH_MAX_INTERVAL);
}
/** First-touch cushion: keep 24% of the incoming pace and 65% of the receiver's own velocity. */
export const FIRST_TOUCH_INCOMING_KEEP = 0.24;
export const FIRST_TOUCH_RECEIVER_KEEP = 0.65;
/** v12.39 trap: a clean first touch absorbs 88-94% of the pace and sets the ball just ahead of him. */
export const TRAP_ABSORB_MIN = 0.88;
export const TRAP_ABSORB_MAX = 0.94;
/**
 * v12.52 ... in metres: a clean trap sets it 0.5 m ahead, a scruffier one 0.85 m - always inside his
 * own foot (the old 0.012-0.018 put it 1.3-1.9 m out along the pitch: it rolled away from him and
 * one pass in six ended loose off the receiver's first touch).
 */
export const TRAP_LEAD_MIN_M = 0.5;
export const TRAP_LEAD_MAX_M = 0.85;
/** v12.39: below this trap quality the touch is heavy (fast ball + pressure + poor touch / tired legs). */
export const TRAP_HEAVY_QUALITY = 0.22;
/** v12.56 trap quality lost met at full stretch from the side (the side steps cost 40% of it). */
export const TRAP_STRETCH_PENALTY = 0.2;
/** v12.57 a man tight on the receiver costs this much trap quality (v12.56: 0.22). */
export const TRAP_PRESSURE_PENALTY = 0.28;
/** v12.39: a pass arriving at or below this height is killed dead on the grass (no bounce). */
export const TRAP_LOW_BALL_Z = 0.08;
/** v12.39: a pass faster than this plays the 6f receive_trap body. */
export const TRAP_POSE_MIN_SPEED = 0.14;

// ============================================================================
// v12.33 Execution layer: a player's tendency decides WHAT he attempts, his attributes, legs and
// links decide HOW WELL it comes off (pass error, first touch, duels, keeper handling, finishing).
// ============================================================================

type ExecutionAgent = Pick<PlayerAgentState, 'staminaPct'> & {
  readonly profile: Pick<PlayerAgentState['profile'], 'attrs'> &
    Partial<Pick<PlayerAgentState['profile'], 'synergyWithSlot' | 'isFreshSub' | 'composure'>>;
};

/** 0 for fresh legs, up to ~0.28 when exhausted (mirrors the kinematic stamina curve). */
export function resolveFatigueLoad(staminaPct: number): number {
  return 1 - getStaminaKinematicFactor(staminaPct);
}

/**
 * Pass execution error (normalized units) added to the intended destination. Passing (pas) or
 * crossing (cro, for crosses / switches) sets the base, pressure on the passer and tired legs add
 * to it, a chemistry link with the receiver trims it.
 */
/** v12.47: ground-pass execution error base / pressure coefficients (were 0.022 / 0.024). */
export const GROUND_PASS_ERROR_BASE = 0.018;
export const GROUND_PASS_ERROR_PRESSURE = 0.026;
/** v12.57 how much of the pressure error a ground passer's technique takes away (others keep 0.014). */
export const GROUND_PASS_PRESSURE_SKILL_RELIEF = 0.02;
/** v12.57 a cross's execution error base (normalized; through balls and switches keep 0.022). */
export const CROSS_ERROR_BASE = 0.027;
/** v12.47: trap-quality floor before skill (was 0.55). */
export const TRAP_QUALITY_BASE = 0.6;

/**
 * v12.53 how much of a passer's execution error one pass really takes: most passes go close to where
 * they were meant (a Rayleigh spread, mean ~0.75 of the error), a clearly bad one is rare (above 1.5x
 * about 1 pass in 23, above 2x about 1 in 250) and none goes beyond 2.2x.
 */
export const PASS_ERROR_SPREAD_SIGMA = 0.6;
/** The largest miss any pass can take (normalized, ~5 m). */
export const PASS_ERROR_MAX = 0.05;
/**
 * v12.76 time on the ball: a ground pass played with nobody on him is struck clean - the technique
 * share of the error eases off continuously as the pressure falls away (a poor passer still drifts
 * more than a good one; a man on him brings the full error back).
 */
export const GROUND_PASS_CALM_RELIEF = 0.38;
export const PASS_ERROR_SPREAD_MAX = 2.2;
export function resolvePassErrorDraw(u: number): number {
  return Math.min(PASS_ERROR_SPREAD_MAX, Math.sqrt(-2 * Math.log(Math.max(1e-9, 1 - clamp(u, 0, 1)))) * PASS_ERROR_SPREAD_SIGMA);
}

export function resolvePassExecutionError(
  passer: ExecutionAgent,
  flightType: BallFlightType,
  pressure01: number,
  receiverSlot: number | null = null,
): number {
  const a = passer.profile.attrs;
  // v12.57 the eye for the pass (football IQ, when known) is part of a ground pass's weight and line
  const iq = typeof a.iq === 'number' ? a.iq : a.pas;
  const skill =
    flightType === 'cross'
      ? a.cro * 0.75 + a.pas * 0.25
      : flightType === 'long_switch'
        ? a.pas * 0.6 + a.cro * 0.4
        : a.pas * 0.82 + iq * 0.18;
  const norm = clamp((skill - 58) / 40, 0, 1);
  const pressure = clamp(pressure01, 0, 1);
  const link =
    receiverSlot !== null ? clamp(passer.profile.synergyWithSlot?.[receiverSlot] ?? 0, 0, 4) : 0;
  // v12.47: a plain ground pass from a weak passer drifts less (0.022/0.024 -> 0.015/0.017);
  // long switches and crosses keep the wider gap between good and poor technique
  const ground = flightType === 'ground_pass';
  const baseErr = ground ? GROUND_PASS_ERROR_BASE : flightType === 'cross' ? CROSS_ERROR_BASE : 0.022;
  const pressErr = ground ? GROUND_PASS_ERROR_PRESSURE : 0.024;
  const calm = ground ? 1 - GROUND_PASS_CALM_RELIEF * (1 - pressure) : 1;
  const raw =
    (1 - norm) * baseErr * calm +
    pressure * (pressErr - norm * (ground ? GROUND_PASS_PRESSURE_SKILL_RELIEF : 0.014)) +
    resolveFatigueLoad(passer.staminaPct) * 0.04;
  return clamp(raw * (1 - link * 0.06), 0, PASS_ERROR_MAX);
}

/**
 * Share of the incoming pace the receiver's first touch keeps: a silky touch (high dri) kills the
 * ball at his feet, a heavy or tired touch lets it run away from him.
 */
export interface TrapContext {
  /** Speed of the arriving ball (pitch units / s). */
  readonly incomingSpeed?: number;
  /** 0..1 how tight the nearest opponent is on the receiver. */
  readonly pressure01?: number;
  /** v12.56 0..1 met off balance from the side: on the side steps (0.4) / at full stretch (1). */
  readonly stretch01?: number;
}

/**
 * v12.39 trap quality 0..1 from dribbling, composure (socket), pressure, legs and the pace of the
 * ball. Each alone barely matters: a heavy touch (< TRAP_HEAVY_QUALITY) takes a fast ball, a man
 * on him and a poor touch / tired legs together.
 */
export function resolveTrapQuality(receiver: ExecutionAgent, ctx: TrapContext = {}): number {
  const driN = clamp((receiver.profile.attrs.dri - 55) / 40, 0, 1);
  const comp = receiver.profile.composure ?? receiver.profile.attrs.iq ?? 70;
  const compN = clamp((comp - 55) / 40, 0, 1);
  const fatigue = resolveFatigueLoad(receiver.staminaPct);
  const pace = clamp(((ctx.incomingSpeed ?? 0.3) - 0.3) / 0.35, 0, 1);
  const pressure = clamp(ctx.pressure01 ?? 0, 0, 1);
  const stretch = clamp(ctx.stretch01 ?? 0, 0, 1);
  return clamp(
    TRAP_QUALITY_BASE + driN * 0.3 + compN * 0.17 - pressure * TRAP_PRESSURE_PENALTY - fatigue * 0.8 - pace * 0.22 - stretch * TRAP_STRETCH_PENALTY,
    0,
    1,
  );
}

/** Share of the incoming pace the first touch keeps (0.06-0.12 clean, up to 0.24 on a heavy touch). */
export function resolveFirstTouchKeep(receiver: ExecutionAgent, ctx: TrapContext = {}): number {
  const q = resolveTrapQuality(receiver, ctx);
  if (q < TRAP_HEAVY_QUALITY) {
    return lerp(FIRST_TOUCH_INCOMING_KEEP, 0.16, q / TRAP_HEAVY_QUALITY);
  }
  return 1 - lerp(TRAP_ABSORB_MIN, TRAP_ABSORB_MAX, (q - TRAP_HEAVY_QUALITY) / (1 - TRAP_HEAVY_QUALITY));
}

/**
 * Shoulder-to-shoulder duel strength (attribute points): the carrier holds it up with phy + dri, the
 * tackler wins it with phy + def; both lose up to ~11 points when tired and gain from arriving at pace.
 */
export function resolveGroundDuelStrength(
  agent: ExecutionAgent,
  role: 'carrier' | 'tackler',
  arrivalSpeed: number,
): number {
  const a = agent.profile.attrs;
  const base = role === 'carrier' ? (a.phy + a.dri) * 0.5 : (a.phy + a.def) * 0.5;
  const fresh = agent.profile.isFreshSub ? 2 : 0;
  return (
    base -
    resolveFatigueLoad(agent.staminaPct) * 40 +
    clamp(arrivalSpeed, 0, 0.25) * (role === 'tackler' ? 24 : 12) +
    fresh
  );
}

/** Keeper on contact: handling (han) + reflexes (ref) hold the shot, pace makes it harder. */
export function resolveKeeperCatchChance(keeper: ExecutionAgent, shotSpeed: number): number {
  const gk = keeper.profile.attrs.gk;
  const han = gk?.han ?? 72;
  const ref = gk?.ref ?? 72;
  return clamp(0.8 + (han - 75) * 0.011 + (ref - 75) * 0.004 - shotSpeed * 0.45, 0.3, 0.92);
}

/**
 * Open-play finishing: sho decides how often it hits the target; tired legs and an airborne ball
 * (a volley) make it harder, a good striker's technique softens the volley penalty.
 */
export function resolveShotOnTargetChance(shooter: ExecutionAgent, airborne: boolean, header = false): number {
  // v12.58 a header is aimed with the neck: his heading leads, his finishing helps
  const a = shooter.profile.attrs;
  const shoNorm = clamp(((header ? a.aer * 0.6 + a.sho * 0.4 : a.sho) - 40) / 60, 0, 1);
  let p = 0.5 + shoNorm * 0.28 - resolveFatigueLoad(shooter.staminaPct) * 0.4;
  if (airborne) p -= 0.1 - shoNorm * 0.06;
  return clamp(p, 0.3, 0.82);
}

/** Goal-kick distribution: kic sets the pace of the kick and how close it lands to the target. */
export function resolveGoalKickExecution(keeper: ExecutionAgent): { speed: number; error: number } {
  const kicNorm = clamp(((keeper.profile.attrs.gk?.kic ?? 72) - 55) / 40, 0, 1);
  return { speed: 0.42 + kicNorm * 0.08, error: 0.05 - kicNorm * 0.04 };
}
/** Ground pass exponential easing constant: easedT = (1 - e^(-k t)) / (1 - e^(-k)). */
/** Ball strip frames advanced per normalized unit actually travelled (spin stops when the ball stops). */
export const BALL_SPIN_FRAMES_PER_UNIT = 84;
/** Bounces end once the rebound speed drops under this (1-2 visible bounces after an aerial landing). */
export const BALL_BOUNCE_SETTLE_VZ = 0.22;
export const MAX_PASS_SPEED_OVERRIDE = 0.56;
/** v12.48 kick-off start-up: pace / acceleration build up over this long after a player's reaction beat. */
export const KICKOFF_STARTUP_RAMP_SEC = 1.3;
/** v12.48 share of top pace / acceleration a player has at the very start of the ramp (a walk-jog). */
export const KICKOFF_STARTUP_MIN_PACE = 0.3;
export const KICKOFF_STARTUP_MIN_ACCEL = 0.35;
export const ACTION_HOLD_HYSTERESIS_SEC = 0.16;
export const DEFENDER_FACING_DEADBAND_COS = 0.27;
export const OUTFIELD_FACING_DEADBAND_COS = 0.309;
export const FACING_FLIP_COOLDOWN_SEC = 0.22;

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function quadBezier(p0: SimVec2, p1: SimVec2, p2: SimVec2, t: number): SimVec2 {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

export function atkX(isHome: boolean, homeX: number): number {
  return isHome ? homeX : 1 - homeX;
}

export function getAttackDepth(isHome: boolean, x: number): number {
  return isHome ? x : 1 - x;
}

/** Deterministic FNV-1a 32-bit string hash for PRNG seeding */
export function hashSeedString(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}

/** Deterministic Mulberry32 PRNG step (zero Math.random calls!) */
export function nextSimRng(state: PitchSimState): number {
  let t = (state.rngState + 0x6d2b79f5) >>> 0;
  state.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Perpendicular distance from point P to line segment A-B */
export function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { dist: number; proj: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - ax, py - ay), proj: 0 };
  }
  const proj = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const cx = ax + proj * dx;
  const cy = ay + proj * dy;
  return { dist: Math.hypot(px - cx, py - cy), proj };
}

export function createEmptySkillRecord(): Record<PitchSkillMoveId, number> {
  return {
    marseille_turn: 0,
    phantom_dribble: 0,
    elastico: 0,
    stepover_burst: 0,
    body_feint_drop: 0,
    cruyff_turn: 0,
    nutmeg_poke: 0,
    sombrero_flick: 0,
    v_drag: 0,
    berbatov_turn: 0,
    mcgeady_spin: 0,
    ronaldo_chop: 0,
    scoop_turn: 0,
    fake_shot_stop: 0,
  };
}

export function createEmptyShotStyleRecord(): Record<PitchShotStyleId, number> {
  return {
    finesse_curler: 0,
    trivela_curler: 0,
    power_drive: 0,
    knuckleball: 0,
    chip_lob: 0,
    low_driven: 0,
    first_time_volley: 0,
    power_header: 0,
    gk_round_dribble: 0,
  };
}

export function createEmptyPassPatternRecord(): Record<PitchPassPatternId, number> {
  return {
    one_two_wall: 0,
    third_man_run: 0,
    la_pausa: 0,
    rondo_triangle: 0,
    diagonal_switch: 0,
    through_ball_lead: 0,
    cutback_and_early_cross: 0,
  };
}

export function createEmptyOffBallIntentRecord(): Record<OffBallIntentId, number> {
  return {
    hold_shape: 0,
    support_spot: 0,
    overlap_run: 0,
    underlap_run: 0,
    run_in_behind: 0,
    dummy_run: 0,
    late_box_crash: 0,
    lavolpiana_drop: 0,
    gegenpress_swarm: 0,
    cover_shadow: 0,
    flank_double_team: 0,
    offside_trap_step: 0,
  };
}

/**
 * Sets agent sprite pose & optional FX cue with a lock timer so 1-tick highlights never vanish before draw.
 */
/** Skill-move ball follow caps (normalized units/s) — choreography beats never teleport the ball. */
export const SKILL_BALL_MAX_SPEED = 0.62;
/** v12.34 a 50:50 ball closes on the two bodies at this speed at most (no 1-frame snap). */
export const SKILL_BALL_MAX_LIFT_SPEED = 6.4;
/** v12.33 a shot struck with the ball above this height uses the volley strip. */
export const VOLLEY_STRIKE_MIN_Z = 0.13;
/** v12.37 clear_danger: this deep in the own half, under this much pressure, the ball is cleared. */
export const CLEAR_DANGER_OWN_DEPTH = 0.24;
export const CLEAR_DANGER_PRESS_DIST = 0.095;
export const CLEAR_DANGER_SAFE_LANE = 0.68;
export const CLEAR_DANGER_MIN_ARC_Z = 0.28;
export const CLEAR_DANGER_MAX_ARC_Z = 0.42;
/** v12.37 game-state thresholds: chasing gambles unlock / the leading side shuts the game down. */
export const CLUTCH_GAMBLE_URGENCY = 0.45;
export const PROTECT_LEAD_URGENCY = 0.5;
/** v12.37 a whistle (chained or not) never freezes play longer than this. */
export const MAX_WHISTLE_PAUSE_SEC = 0.85;
/** v12.33 skill-move choreography constants (ball offsets in pitch units). */
export const CRUYFF_CHOP_BACK = 0.036;
export const CRUYFF_CHOP_LATERAL = 0.038;
export const ELASTICO_OUT_LATERAL = 0.036;
export const ELASTICO_IN_LATERAL = 0.052;
export const PHANTOM_TOUCH_LATERAL = 0.022;
export const NUTMEG_THROUGH_DEPTH = 0.068;
/** v12.45 physical scoop apex (~1.9 m, over the defender's head); flight time = 2*sqrt(2h/g). */
export const SOMBRERO_PEAK_Z = 0.3;
export const STEPOVER_KNOCK_ON = 0.055;
/** v12.38: share of the exit burst that still shows the move's own skill_* body before the sprint. */
export const SKILL_BODY_EXIT_HOLD = 0.35;
/** v12.34 a beaten defender bites for ~2 steps the wrong way, then skids to a stop. */
export const WRONG_FOOTED_TIMER_SEC = 0.78;
export const WRONG_FOOTED_BRAKE_AT = 0.36;
/** Tackle contact: within reach the defender cushions the ball, otherwise it deflects loose. */
export const TACKLE_CUSHION_REACH = 0.03;
export const TACKLE_DEFLECT_SPEED = 0.16;
/**
 * v12.52 in metres (the pitch-unit reach was 3.1 m along the pitch, the poke 17 m/s): the tackling foot
 * keeps the ball within a slide's reach, otherwise it pokes it loose at a real deflection pace.
 */
export const TACKLE_CUSHION_REACH_M = SLIDE_REACH_M;
export const TACKLE_DEFLECT_MS = 9;
/** A just-missed pass stays the receiver's to run onto when they are this close at arrival */
export const PASS_RUN_ONTO_RANGE = 0.12;
/** ...for this long (s) while the ball rolls on with its real velocity */
export const PASS_RUN_ONTO_WINDOW = 0.7;
/** A loose (rolling) ball is controlled only when a foot can physically reach it (no pickup suction) */
export const LOOSE_BALL_CONTROL_RADIUS = 0.03;
/** Failed skill duel: the defender's step across the ball path (normalized units/s, ~a lunging stride) */
export const FAILED_DUEL_LUNGE_SPEED = 0.12;
/** Where the blocked ball meets the tackle foot, just in front of the defender toward the attacker */
export const FAILED_DUEL_FOOT_OFFSET = 0.009;

function smoothStep01(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

/**
 * Physical tackle contact at the ball's current position. Returns true when the defender keeps
 * possession (cushion), false when the ball squirts loose (deflection keeps the last touch).
 */
export function resolveTackleContact(
  ball: BallState,
  defender: PlayerAgentState,
  defenderIsHome: boolean,
): boolean {
  // v12.51 a man walking off after a red card makes no tackle
  if (defender.sentOff) return false;
  const dx = ball.x - defender.x;
  const dy = ball.y - defender.y;
  const d = Math.hypot(dx, dy);
  ball.pickupRollTimer = 0;
  ball.pickupRollDuration = 0;
  recordBallTouch(ball, defenderIsHome, defender.slotIndex);
  ball.ownedTime = 0;
  ball.flightPath = [];
  ball.flightProgress = 1;
  ball.passTargetTeamIsHome = null;
  ball.passTargetIdx = null;
  ball.trail = [];
  ball.touchTimer = 0;
  ball.receptionWindow = 0;
  ball.passPattern = null;
  if (d < 1e-9 || bodyGapM(defender, ball.x, ball.y) <= TACKLE_CUSHION_REACH_M) {
    ball.vx = ball.vx * FIRST_TOUCH_INCOMING_KEEP + defender.vx * FIRST_TOUCH_RECEIVER_KEEP;
    ball.vy = ball.vy * FIRST_TOUCH_INCOMING_KEEP + defender.vy * FIRST_TOUCH_RECEIVER_KEEP;
    ball.ownerTeamIsHome = defenderIsHome;
    ball.ownerIdx = defender.slotIndex;
    ball.flightType = 'carry';
    ball.dribbleControlAngle = Math.atan2(dy, dx);
    return true;
  }
  const ang = Math.atan2(dy * PITCH_WIDTH_M, dx * PITCH_LENGTH_M);
  ball.vx = (Math.cos(ang) * TACKLE_DEFLECT_MS) / PITCH_LENGTH_M + defender.vx * 0.3;
  ball.vy = (Math.sin(ang) * TACKLE_DEFLECT_MS) / PITCH_WIDTH_M + defender.vy * 0.3;
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.flightType = 'loose';
  return false;
}

/**
 * v12.45 a deterministic cosmetic roll from the sim tick and a salt. It never draws on the sim RNG, so
 * choosing a flourish (trivela, rabona, scissors) changes no outcome and 1x:2x:4x stay identical.
 */
export function cosmeticRoll(state: Pick<PitchSimState, 'simTime'>, salt: number): number {
  const tick = Math.floor(state.simTime * 60 + 0.5);
  let h = Math.imul(tick ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(salt + 0x27d4eb2d, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** v12.45 outside-of-the-boot / behind-the-leg deliveries. */
export const TRIVELA_MIN_TECHNIQUE = 82;
export const TRIVELA_CHANCE = 0.4;
export const RABONA_MIN_DRI = 87;
export const RABONA_MIN_CRO = 82;
export const RABONA_CHANCE = 0.14;

/**
 * v12.45 the kick body of a pass: a pass across the run with the outside of the boot (trivela) or a
 * cross from the wrong side wrapped behind the standing leg (rabona, rare). Plain passers and every
 * clumsy defender keep the ordinary inside-foot / instep strike.
 */
export function resolvePassKickPose(
  state: Pick<PitchSimState, 'simTime'>,
  passer: PlayerAgentState,
  flightType: BallFlightType,
  isPowerStrike: boolean,
  aim: number,
  runHeading: number,
): PitchSpriteAction {
  const base: PitchSpriteAction = isPowerStrike ? 'power_kick' : 'pass_kick';
  if (passer.slotIndex === 0) {
    // v12.45 out of his hands: a long ball is punted, a short one thrown / rolled out
    if (passer.gkBallInHands && isKeeperInOwnBox(passer)) return isPowerStrike ? 'gk_punt_kick' : 'gk_throw_roll';
    return base;
  }
  if (flightType === 'shot' || flightType === 'carry' || flightType === 'loose') return base;
  if (isClumsyTechnician(passer.profile)) return base;
  const a = passer.profile.attrs;
  const salt = passer.slotIndex * 31 + (passer.isHome ? 7 : 19);
  if (
    flightType === 'cross' &&
    a.dri >= RABONA_MIN_DRI &&
    a.cro >= RABONA_MIN_CRO &&
    Math.abs(passer.y - 0.5) > 0.28 &&
    cosmeticRoll(state, salt + 101) < RABONA_CHANCE
  ) {
    return 'pass_rabona';
  }
  if (Math.max(a.pas, a.cro) >= TRIVELA_MIN_TECHNIQUE) {
    let diff = aim - runHeading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const across = Math.abs(diff);
    if (across >= 0.45 && across <= 1.35 && cosmeticRoll(state, salt + 211) < TRIVELA_CHANCE) return 'pass_trivela';
  }
  return base;
}

/** v12.45 overhead scissors: a ball at chest height or above, struck by a strong, athletic finisher. */
export const SCISSORS_MIN_Z = 0.15;
export const SCISSORS_MIN_SHO = 82;
export const SCISSORS_MIN_PHY = 78;
export const SCISSORS_CHANCE = 0.45;
/** v12.57 the bicycle kick: of those acrobatic strikes, a ball higher still (around head height and up)
 * is taken over the top with the back to goal about half the time (a cosmetic roll - no match RNG). */
export const BICYCLE_MIN_Z = 0.24;
export const BICYCLE_SHARE = 0.5;
/** v12.45 a low cross met with a full-length dive (between knee and waist height). */
export const DIVING_HEADER_MIN_Z = 0.05;
export const DIVING_HEADER_MAX_Z = 0.17;

export function resolveSpecialStrikePose(
  state: Pick<PitchSimState, 'simTime'>,
  shooter: PlayerAgentState,
  shotStyle: PitchShotStyleId,
  strikeZ: number,
  basePose: PitchSpriteAction,
): PitchSpriteAction {
  const a = shooter.profile.attrs;
  if (shotStyle === 'power_header' && strikeZ >= DIVING_HEADER_MIN_Z && strikeZ <= DIVING_HEADER_MAX_Z) {
    return 'shot_diving_header';
  }
  if (
    basePose === 'volley_kick' &&
    strikeZ >= SCISSORS_MIN_Z &&
    a.sho >= SCISSORS_MIN_SHO &&
    a.phy >= SCISSORS_MIN_PHY &&
    cosmeticRoll(state, shooter.slotIndex * 13 + (shooter.isHome ? 3 : 5)) < SCISSORS_CHANCE
  ) {
    if (strikeZ >= BICYCLE_MIN_Z && cosmeticRoll(state, shooter.slotIndex * 29 + (shooter.isHome ? 7 : 11)) < BICYCLE_SHARE) {
      return 'shot_bicycle_kick';
    }
    return 'shot_scissors_volley';
  }
  return basePose;
}

/** v12.45 one-shot strips (keeper hands, traps, turns, tricks, special passes / strikes). */
const V1245_ONE_SHOT_POSES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_low_scoop_collect',
  'gk_mid_catch',
  'gk_high_claim',
  'gk_punch_clear',
  'gk_low_collapse_save',
  'gk_one_v_one_spread',
  'gk_throw_roll',
  'gk_punt_kick',
  'trap_directional_inside',
  'trap_outside_speed',
  'trap_sole_kill',
  'trap_thigh',
  'trap_aerial_dead_kill',
  'trap_header_cushion',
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
  // v12.57 the bicycle kick and the knee slide
  'shot_bicycle_kick',
  'celebrate_knee_slide',
  // v13.0 the reach / hop / cushion across him: their clock ran on from the gait before, only the last frame was seen
  'lateral_stretch_reach',
  'quick_hop_adjust',
  'side_trap_cushion',
  // v12.59 ball mastery (each body plays out once from its first frame)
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
  // v12.76 the wrong-footed slip / fall / scramble, the shoulder bump, the Iniesta ways out of the press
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
  // v12.85 the motion library (every one is a one-shot)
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
  // v12.58 the diving catch and the body block
  'gk_dive_catch',
  'block_lunge',
  // v12.47 fouls, keeper distribution, set pieces (the loops gk_hold_scan / set_piece_screen_block stay out)
  'foul_trip_fall',
  'foul_stumble_hold',
  'foul_late_challenge',
  'foul_shirt_pull',
  'foul_shove',
  'gk_overarm_throw',
  'gk_side_volley_drop',
  'gk_drop_to_feet',
  'near_post_flick_header',
  'long_throw_in',
  'wall_jump_block',
  'set_piece_signal_double',
  // v12.54 team play
  'chest_layoff_drop',
  'scoop_chip_through',
  'outside_boot_through',
  'no_look_disguise_pass',
  'faked_shot_cutback',
  'give_and_go_spin',
  // v12.54 keeper composure (the hold / bait / smother loops and the gaits stay out)
  'gk_split_step_set',
  'gk_tip_over_bar',
  'gk_calm_fake_cut',
  'gk_getup_with_ball',
  'gk_wave_push_up',
  // v13.0 the second motion library (all but its running cycles)
  ...V13_ONE_SHOT_IDS,
]);

export function setAgentPose(
  agent: PlayerAgentState,
  pose: PitchSpriteAction,
  lockSeconds: number,
  fxCue: PitchFxCueId = 'none',
) {
  const poseChanged = agent.spriteAction !== pose;
  // v12.85 a new body (or a kick struck again) ends a motion-library dressing (render-only)
  onEnginePoseSet(agent, pose, poseChanged || pose === 'pass_kick' || pose === 'power_kick' || pose === 'volley_kick');
  // v12.78 the side a dive went is kept only through the dive, its catch and the get-up off it
  if (poseChanged && agent.gkDiveSide && !GK_DIVE_ROLL_POSES.has(pose)) {
    agent.gkDiveSide = 0;
    agent.gkDiveZ = undefined;
  }
  agent.spriteAction = pose;
  agent.spriteActionLockTimer = Math.max(agent.spriteActionLockTimer, lockSeconds);
  agent.actionHoldTimer = 0;
  agent.fxCue = fxCue;
  if (
    pose === 'pass_kick' ||
    pose === 'power_kick' ||
    pose === 'header_jump' ||
    pose === 'gk_dive' ||
    pose === 'celebrate' ||
    pose === 'skill_spin' ||
    pose === 'skill_stepover' ||
    pose === 'slide_tackle' ||
    pose === 'skill_feint' ||
    pose === 'throw_in' ||
    pose === 'volley_kick' ||
    pose === 'skill_elastico' ||
    pose === 'skill_croqueta' ||
    pose === 'skill_cruyff' ||
    pose === 'skill_nutmeg' ||
    pose === 'skill_sombrero' ||
    pose === 'receive_trap' ||
    pose === 'dribble_cut' ||
    pose === 'sole_roll_turn' ||
    pose === 'chest_trap' ||
    pose === 'gk_sweep_clear' ||
    pose === 'backheel_pass' ||
    pose === 'first_time_flick' ||
    pose === 'dummy_leave' ||
    pose === 'chip_dink' ||
    pose === 'diving_tap_in' ||
    pose === 'knockdown_header' ||
    V1245_ONE_SHOT_POSES.has(pose)
  ) {
    // Restart one-shot strips only when the action actually changes (re-asserting a pose keeps its timeline)
    if (poseChanged || pose === 'pass_kick' || pose === 'power_kick' || pose === 'volley_kick') {
      agent.spriteAnimTimer = 0;
    }
  }
}

/** v12.47 the foul spot / fouled / fouler rings stay up this long after the whistle. */
export const FOUL_SPOT_HIGHLIGHT_SEC = 1.35;
export const FOUL_SPOT_RING_COLOR = '#e11d48';
export const FOUL_VICTIM_RING_COLOR = '#f87171';
export const FOUL_FOULER_RING_COLOR = '#fbbf24';
/** Seconds the fouled player stays down / staggered, and the fouler's lunge. */
export const FOUL_VICTIM_DOWN_SEC = 1.1;
export const FOUL_FOULER_LUNGE_SEC = 0.53;
/** v12.50 a man taken down stays on the turf 1.5-2.5 s; one only knocked off balance 0.8-1.1 s. */
export const FOUL_DOWN_MIN_SEC = 1.5;
export const FOUL_DOWN_MAX_SEC = 2.5;
export const FOUL_STAGGER_MIN_SEC = 0.8;
export const FOUL_STAGGER_MAX_SEC = 1.1;
/** v12.50 the fouler throws his arms up at the call this long after contact, for this long. */
export const FOUL_PROTEST_AT_SEC = 0.6;
export const FOUL_PROTEST_SEC = 0.95;
/** v12.56 getting up after a foul (s): the palms, a knee, up - his body stays where he fell meanwhile. */
export const FOUL_GET_UP_SEC = 0.62;
/** v12.56 a man knocked onto a knee (not flat) only plays the last part of the get-up. */
export const FOUL_GET_UP_FROM_KNEE_FRAC = 0.4;
/** v12.56 a team-mate within this (m) of the man taken down walks over to him (a hand up). */
export const FOUL_HELPER_MAX_M = 16;
/** v12.56 one-shot sprites advance at this timer rate (as the renderer reads them). */
const FOUL_ANIM_TIMER_RATE = 1.4;
/** v12.50 styles that take the man off his feet. */
export const FOUL_TAKEDOWN_STYLES: ReadonlySet<PitchFoulStyle> = new Set(['tackle', 'shove', 'slide', 'trip']);
/** v12.48 the fouler's pose and the fouled player's pose for each kind of foul. */
export const FOUL_STYLE_POSES: Record<PitchFoulStyle, { fouler: PitchSpriteAction; victim: PitchSpriteAction }> = {
  tackle: { fouler: 'foul_late_challenge', victim: 'foul_trip_fall' },
  push: { fouler: 'duel_clash', victim: 'foul_stumble_hold' },
  hold: { fouler: 'foul_shirt_pull', victim: 'foul_stumble_hold' },
  shove: { fouler: 'foul_shove', victim: 'foul_trip_fall' },
  slide: { fouler: 'slide_tackle', victim: 'foul_trip_fall' },
  // v12.50 clipped from behind, a boot up at the man, a body put in his way, the ball on an arm
  trip: { fouler: 'foul_late_challenge', victim: 'foul_trip_fall' },
  high_foot: { fouler: 'volley_kick', victim: 'foul_stumble_hold' },
  obstruction: { fouler: 'jockey_defend', victim: 'foul_stumble_hold' },
  handball: { fouler: 'wall_jump_block', victim: 'call_for_ball' },
};
/**
 * v12.58 real contact for every foul: the furthest the two men's centres can be apart (m) when the
 * fouler's body, arm or boot meets the other man (the 64px sprites at ~15 px/m show it touching). A
 * grab is an arm's length, a trip / late tackle a boot's reach, a slide the length of the slide.
 */
export const FOUL_CONTACT_REACH_M: Record<PitchFoulStyle, number> = {
  tackle: 1.25,
  push: 1.05,
  hold: 1.1,
  shove: 1.05,
  slide: SLIDE_REACH_M - 0.1,
  trip: 1.3,
  high_foot: 1.25,
  obstruction: 0.85,
  handball: 1.1,
};

export function resolveFoulContactReachM(style: PitchFoulStyle): number {
  return FOUL_CONTACT_REACH_M[style] ?? FOUL_CONTACT_REACH_M.tackle;
}

/** v12.48 short ribbon tag of the kind of foul ("파울 · 이름 · 홀딩"). */
export const FOUL_STYLE_LABELS: Record<PitchFoulStyle, string> = {
  tackle: '늦은 태클',
  push: '몸싸움',
  hold: '홀딩',
  shove: '푸싱',
  slide: '백태클',
  trip: '뒤에서 걸기',
  high_foot: '하이킥',
  obstruction: '진로 방해',
  handball: '핸드볼',
};

/**
 * v12.47 the kind of foul a challenge reads as (render-side choice of motion, from a cosmetic hash so the
 * sim RNG is untouched): a slide / a lunge from the side trips him, a shoulder contest that went too far
 * is a push / hold.
 */
export function resolveFoulStyle(
  state: Pick<PitchSimState, 'simTime'>,
  fouler: Pick<PlayerAgentState, 'slotIndex' | 'spriteAction' | 'profile' | 'x' | 'y'>,
  contested: boolean,
  /** v12.50 the fouled man: a challenge from behind his run is the trip. */
  victim?: Pick<PlayerAgentState, 'x' | 'y' | 'vx' | 'vy' | 'heading'>,
): PitchFoulStyle {
  // v12.48 a man already sliding in reads as the sliding foul from behind
  if (fouler.spriteAction === 'slide_tackle') return 'slide';
  const roll = cosmeticRoll(state, 0x5f01 + fouler.slotIndex);
  if (victim && isChallengeFromBehind(fouler, victim)) return roll < 0.7 ? 'trip' : 'tackle';
  if (!contested) return roll < 0.1 ? 'high_foot' : 'tackle';
  const def = fouler.profile.attrs.def ?? 70;
  // a sharper defender stays on his feet and leans on / holds the man; a rash one dives in
  const tackleShare = clamp(0.56 - (def - 70) / 80, 0.26, 0.76);
  if (roll < tackleShare) return 'tackle';
  const rest = (roll - tackleShare) / Math.max(1e-6, 1 - tackleShare);
  return rest < 0.38 ? 'push' : rest < 0.68 ? 'hold' : rest < 0.86 ? 'shove' : 'obstruction';
}

/** v12.50 the challenge comes in from behind the man's line of running (within ~60 deg of his back). */
export function isChallengeFromBehind(
  fouler: Pick<PlayerAgentState, 'x' | 'y'>,
  victim: Pick<PlayerAgentState, 'x' | 'y' | 'vx' | 'vy' | 'heading'>,
): boolean {
  const speed = Math.hypot(victim.vx, victim.vy);
  const hx = speed > 0.004 ? victim.vx / speed : Math.cos(victim.heading);
  const hy = speed > 0.004 ? victim.vy / speed : Math.sin(victim.heading);
  const fx = fouler.x - victim.x;
  const fy = fouler.y - victim.y;
  const fd = Math.hypot(fx, fy);
  if (fd < 1e-5) return false;
  return (fx * hx + fy * hy) / fd < -0.5;
}

/**
 * v12.47 one foul, one picture: the fouler in his late lunge (or still in the contest for a push), the
 * fouled player tripped onto the turf (or staggered off his feet), a crimson ring on the contact spot
 * and the two players ringed for the breath the whistle holds play.
 */
export function applyFoulContactMotions(
  state: PitchSimState,
  params: {
    fouler: PlayerAgentState;
    victim: PlayerAgentState;
    victimIsHome: boolean;
    style: PitchFoulStyle;
    spotX: number;
    spotY: number;
    /** v12.50 caps how long he stays down (a set piece staged right after needs him up). */
    maxDownSec?: number;
  },
): void {
  const { fouler, victim, victimIsHome, style, spotX, spotY } = params;
  const poses = FOUL_STYLE_POSES[style] ?? FOUL_STYLE_POSES.tackle;
  // v12.48 the fouler turns into the man he fouls (the grab / shove / lunge points at him)
  const fx = victim.x - fouler.x;
  const fy = victim.y - fouler.y;
  if (Math.hypot(fx, fy) > 1e-4) {
    fouler.heading = Math.atan2(fy, fx);
    fouler.facingAngle = fouler.heading;
    if (Math.abs(fx) > 1e-4) fouler.facingRight = fx > 0;
  }
  setAgentPose(fouler, poses.fouler, FOUL_FOULER_LUNGE_SEC + (style === 'hold' ? 0.1 : 0), 'duel_spark');
  // v12.50 taken down: on the turf 1.5-2.5 s (he stays where he fell); knocked off balance: ~1 s
  const downRoll = cosmeticRoll(state, 0x5f11 + victim.slotIndex);
  const downSec = Math.min(
    params.maxDownSec ?? Infinity,
    FOUL_TAKEDOWN_STYLES.has(style)
      ? FOUL_DOWN_MIN_SEC + (FOUL_DOWN_MAX_SEC - FOUL_DOWN_MIN_SEC) * downRoll
      : FOUL_STAGGER_MIN_SEC + (FOUL_STAGGER_MAX_SEC - FOUL_STAGGER_MIN_SEC) * downRoll,
  );
  setAgentPose(victim, poses.victim, Math.max(FOUL_VICTIM_DOWN_SEC, downSec), 'duel_spark');
  victim.foulDownTimer = Math.max(victim.foulDownTimer ?? 0, downSec);
  victim.foulGetUpTimer = 0;
  // v12.56 the nearest team-mate goes over to him while he is down (and gives him a hand up)
  const mates = victimIsHome ? state.homeAgents : state.awayAgents;
  let helper: PlayerAgentState | undefined;
  let helperM = FOUL_HELPER_MAX_M;
  for (const m of mates) {
    if (m.slotIndex === 0 || m.slotIndex === victim.slotIndex || m.sentOff || (m.foulDownTimer ?? 0) > 0) continue;
    const dm = meterDist(m.x - victim.x, m.y - victim.y);
    if (dm < helperM) {
      helperM = dm;
      helper = m;
    }
  }
  if (helper) {
    helper.foulHelpVictimIdx = victim.slotIndex;
    helper.foulHelpTimer = downSec + FOUL_GET_UP_SEC;
    state.stats.foulHelpers = (state.stats.foulHelpers ?? 0) + 1;
  }
  state.impactRing = { x: spotX, y: spotY, alpha: 1, color: FOUL_SPOT_RING_COLOR };
  state.foulSpotHighlight = {
    x: spotX,
    y: spotY,
    victimIsHome,
    victimIdx: victim.slotIndex,
    foulerIdx: fouler.slotIndex,
    style,
    ttl: FOUL_SPOT_HIGHLIGHT_SEC,
    maxTtl: FOUL_SPOT_HIGHLIGHT_SEC,
  };
  state.stats.foulMotions = (state.stats.foulMotions ?? 0) + 1;
}

/**
 * v12.56 the body of a man who was fouled: still where he fell while he is down, then the get-up
 * plays out (the palms, a knee, up - still on the spot), then he is on his feet again. True while
 * his body is held (the caller moves him no further this step).
 */
export function stepFoulDownBody(agent: PlayerAgentState, dt: number): boolean {
  const down = agent.foulDownTimer ?? 0;
  const rising = agent.foulGetUpTimer ?? 0;
  if (down <= 0 && rising <= 0) return false;
  agent.vx = 0;
  agent.vy = 0;
  agent.spriteActionLockTimer = Math.max(0, agent.spriteActionLockTimer - dt);
  agent.spriteAnimTimer += dt * computeAgentAnimTimerRate(agent.spriteAction, 0);
  if (down > 0) {
    agent.foulDownTimer = Math.max(0, down - dt);
    if (agent.foulDownTimer <= 0) {
      // flat on the turf he does it all; off a knee (a stagger) only the last of it
      const frac = agent.spriteAction === 'foul_stumble_hold' ? FOUL_GET_UP_FROM_KNEE_FRAC : 0;
      const sec = FOUL_GET_UP_SEC * (1 - frac);
      agent.spriteAction = 'foul_get_up';
      agent.spriteAnimTimer = frac * FOUL_GET_UP_SEC * FOUL_ANIM_TIMER_RATE;
      agent.spriteActionLockTimer = sec;
      agent.foulGetUpTimer = sec;
    }
    return true;
  }
  agent.foulGetUpTimer = Math.max(0, rising - dt);
  if (agent.foulGetUpTimer <= 0) {
    agent.spriteAction = 'idle';
    agent.spriteActionLockTimer = 0;
    agent.spriteAnimTimer = 0;
  }
  return true;
}

/** v12.76 the stumble's phases (s): the skid that saves his feet, the skid that does not (then the fall) ... */
export const STUMBLE_SKID_SEC = 0.34;
export const STUMBLE_SKID_TO_FALL_SEC = 0.22;
/** ... down on the turf (the strip's own length: he is never a statue), the scramble back up. */
export const STUMBLE_DOWN_SEC = 0.6;
export const STUMBLE_RISE_SEC = 0.5;
/** v12.76 turf friction (1/s) while skidding on planted studs, and sliding along the turf once down. */
export const STUMBLE_SKID_DECAY = 4.2;
export const STUMBLE_DOWN_DECAY = 7.5;
/** v12.76 the scramble moves him toward the play at this pace (m/s), rising to the second figure. */
export const STUMBLE_RISE_START_MS = 0.8;
export const STUMBLE_RISE_END_MS = 3.6;

/**
 * v12.76 a wrong-footed man losing his feet: the skid bleeds his momentum on planted studs (no new stride),
 * a fall slides him on along the turf, the scramble gets him going again toward where he wants to be.
 * True while the stumble holds his body (the caller moves him no further).
 */
export function stepStumbleBody(agent: PlayerAgentState, dt: number, targetX: number, targetY: number): boolean {
  const phase = agent.stumblePhase;
  if (!phase) return false;
  agent.stumbleTimer = Math.max(0, (agent.stumbleTimer ?? 0) - dt);
  agent.spriteActionLockTimer = Math.max(0, agent.spriteActionLockTimer - dt);
  agent.spriteAnimTimer += dt * computeAgentAnimTimerRate(agent.spriteAction, 0);
  if (agent.wrongFootedTimer > 0) agent.wrongFootedTimer = Math.max(0, agent.wrongFootedTimer - dt);
  if (phase === 'skid' || phase === 'down') {
    const keep = Math.exp(-(phase === 'skid' ? STUMBLE_SKID_DECAY : STUMBLE_DOWN_DECAY) * dt);
    agent.vx *= keep;
    agent.vy *= keep;
    commitAgentPosition(agent, agent.x + agent.vx * dt, agent.y + agent.vy * dt, false);
    if ((agent.stumbleTimer ?? 0) <= 0) {
      if (phase === 'skid' && agent.stumbleFalls) {
        agent.stumblePhase = 'down';
        agent.stumbleTimer = STUMBLE_DOWN_SEC;
        setAgentPose(agent, agent.stumbleFallKind === 'sprawl' ? 'slip_sprawl_fall' : 'slip_sit_fall', STUMBLE_DOWN_SEC, 'none');
        agent.spriteAnimTimer = 0;
      } else if (phase === 'down') {
        agent.stumblePhase = 'rise';
        agent.stumbleTimer = STUMBLE_RISE_SEC;
        setAgentPose(agent, 'scramble_get_up', STUMBLE_RISE_SEC, 'none');
        agent.spriteAnimTimer = 0;
      } else {
        agent.stumblePhase = null;
        agent.spriteActionLockTimer = 0;
      }
    }
    return true;
  }
  // the scramble: up and going again toward the play (no statue, no teleport)
  const t = 1 - (agent.stumbleTimer ?? 0) / STUMBLE_RISE_SEC;
  const paceMs = lerp(STUMBLE_RISE_START_MS, STUMBLE_RISE_END_MS, clamp(t, 0, 1));
  const dxM = (targetX - agent.x) * PITCH_LENGTH_M;
  const dyM = (targetY - agent.y) * PITCH_WIDTH_M;
  const dM = Math.hypot(dxM, dyM);
  const want = dM > 0.05 ? Math.min(paceMs, dM / Math.max(dt, 1e-3)) : 0;
  const wvx = dM > 1e-4 ? ((dxM / dM) * want) / PITCH_LENGTH_M : 0;
  const wvy = dM > 1e-4 ? ((dyM / dM) * want) / PITCH_WIDTH_M : 0;
  const blend = Math.min(1, dt * 8);
  agent.vx = lerp(agent.vx, wvx, blend);
  agent.vy = lerp(agent.vy, wvy, blend);
  commitAgentPosition(agent, agent.x + agent.vx * dt, agent.y + agent.vy * dt, false);
  if ((agent.stumbleTimer ?? 0) <= 0) {
    agent.stumblePhase = null;
    agent.spriteActionLockTimer = 0;
  }
  return true;
}

/** v12.58 turf friction on a committed slide (1/s): a slide at ~8 m/s carries ~2.4 m in half a second. */
export const SLIDE_GLIDE_DECAY = 2.2;

/** v12.58 how far (m) a slide launched at `v0Ms` glides in `t` s on the turf. */
export function resolveSlideGlideM(v0Ms: number, t: number): number {
  return (v0Ms * (1 - Math.exp(-SLIDE_GLIDE_DECAY * Math.max(0, t)))) / SLIDE_GLIDE_DECAY;
}

/**
 * v12.58 a committed slide: his body goes on along the turf on its own momentum (friction bleeds it),
 * never steered while it lasts. True while the slide holds his body (the caller moves him no further).
 */
export function stepCommittedSlideBody(agent: PlayerAgentState, dt: number): boolean {
  const left = agent.slideCommitTimer ?? 0;
  if (left <= 0) return false;
  agent.slideCommitTimer = Math.max(0, left - dt);
  const keep = Math.exp(-SLIDE_GLIDE_DECAY * dt);
  agent.vx *= keep;
  agent.vy *= keep;
  commitAgentPosition(agent, agent.x + agent.vx * dt, agent.y + agent.vy * dt, false);
  agent.spriteActionLockTimer = Math.max(0, agent.spriteActionLockTimer - dt);
  agent.spriteAnimTimer += dt * computeAgentAnimTimerRate(agent.spriteAction, 0);
  return true;
}

export function triggerPitchCallout(
  state: PitchSimState,
  label: string,
  x: number,
  y: number,
  isHome: boolean,
  fxCue: PitchFxCueId,
  duration = 1.25,
) {
  const man = (isHome ? state.homeAgents : state.awayAgents).find((a) => !a.sentOff && meterDist(a.x - x, a.y - y) < 0.8);
  state.activeCallout = {
    label,
    x,
    y,
    isHome,
    fxCue,
    ttl: duration,
    maxTtl: duration,
    idx: man?.slotIndex,
  };
}

// ----------------------------------------------------------------------------
// v12.35 broadcast ribbon + referee's whistle beat
// ----------------------------------------------------------------------------

/** Ribbon titles (the renderer appends the club or the player). */
export const BROADCAST_BANNER_TITLES: Record<PitchBroadcastBannerKind, string> = {
  throw_in: '스로인',
  corner_kick: '코너킥',
  free_kick: '프리킥',
  penalty_kick: '페널티킥',
  goal_kick: '골킥',
  foul: '파울',
  yellow_card: '옐로카드',
  red_card: '레드카드',
  goal: '골',
  var_offside: '오프사이드',
  offside: '오프사이드',
  added_time: '추가시간',
  final_whistle: '종료 휘슬',
};

/** Seconds each ribbon stays on screen (1.1 .. 1.6). */
export const BROADCAST_BANNER_SECONDS: Record<PitchBroadcastBannerKind, number> = {
  throw_in: 1.1,
  goal_kick: 1.1,
  corner_kick: 1.4,
  free_kick: 1.4,
  penalty_kick: 1.6,
  foul: 1.2,
  yellow_card: 1.6,
  red_card: 1.6,
  goal: 1.6,
  var_offside: 1.5,
  offside: 1.4,
  added_time: 1.6,
  final_whistle: 1.6,
};

/** Light restarts get a short breath, a whistle for a foul / card / set piece a longer one. */
export const WHISTLE_BEAT_LIGHT_SEC = 0.2;
export const WHISTLE_BEAT_MIN_SEC = 0.35;
export const WHISTLE_BEAT_MAX_SEC = 0.55;
export const WHISTLE_BEAT_SECONDS: Record<PitchBroadcastBannerKind, number> = {
  throw_in: WHISTLE_BEAT_LIGHT_SEC,
  goal_kick: WHISTLE_BEAT_LIGHT_SEC,
  corner_kick: 0.4,
  free_kick: 0.45,
  penalty_kick: WHISTLE_BEAT_MAX_SEC,
  foul: 0.4,
  yellow_card: 0.5,
  red_card: WHISTLE_BEAT_MAX_SEC,
  goal: 0,
  var_offside: WHISTLE_BEAT_MIN_SEC,
  offside: 0.4,
  added_time: 0,
  final_whistle: 0,
};

const BROADCAST_BANNER_ACCENTS: Record<PitchBroadcastBannerKind, string> = {
  throw_in: '#38bdf8',
  goal_kick: '#38bdf8',
  corner_kick: '#38bdf8',
  free_kick: '#f8fafc',
  penalty_kick: '#f87171',
  foul: '#f87171',
  yellow_card: '#facc15',
  red_card: '#ef4444',
  goal: '#fde047',
  var_offside: '#f8fafc',
  offside: '#fbbf24',
  added_time: '#34d399',
  final_whistle: '#f8fafc',
};

/**
 * Shows ONE broadcast ribbon (the newest replaces the previous one) and, unless `whistle` is false,
 * holds play for the referee's whistle beat.
 */
export function showBroadcastBanner(
  state: PitchSimState,
  kind: PitchBroadcastBannerKind,
  teamIsHome: boolean,
  /**
   * v12.42 `title` / `ttl`: a custom ribbon line (VAR check / verdict) held for its own beat.
   * v12.47 `beat`: the whistle beat of the restart that follows (a named foul ribbon on a free kick).
   */
  opts: { subtitle?: string; whistle?: boolean; title?: string; ttl?: number; beat?: number } = {},
): void {
  const ttl = opts.ttl ?? BROADCAST_BANNER_SECONDS[kind];
  state.broadcastBanner = {
    kind,
    title: opts.title ?? BROADCAST_BANNER_TITLES[kind],
    subtitle: opts.subtitle,
    teamIsHome,
    ttl,
    maxTtl: ttl,
    accentColor: BROADCAST_BANNER_ACCENTS[kind],
  };
  state.stats.broadcastBanners += 1;
  const beat = opts.whistle === false ? 0 : (opts.beat ?? WHISTLE_BEAT_SECONDS[kind]);
  if (beat > 0) {
    state.whistlePauseTimer = Math.min(MAX_WHISTLE_PAUSE_SEC, Math.max(state.whistlePauseTimer, beat));
    state.stats.whistleBeats += 1;
  }
}

// ----------------------------------------------------------------------------
// v12.37 goal sight angle (zero-angle shot veto) + open-play shot results
// ----------------------------------------------------------------------------

/** A shot is vetoed when the two posts subtend less than this from the ball. */
export const MIN_GOAL_SIGHT_ANGLE_DEG = 11;
/** Byline strip: this close to the goal line and this far from the centre of the goal is a dead angle. */
export const ZERO_ANGLE_BYLINE_DX = 0.095;
export const ZERO_ANGLE_BYLINE_LATERAL = 0.165;
/** A finesse curler needs room to bend: at least this far out and no wider than this. */
export const FINESSE_CURLER_MIN_DX = 0.085;
export const FINESSE_CURLER_MAX_LATERAL = 0.24;

/**
 * v12.37 how much of the goal a player at (x, y) can see: `thetaDeg` is the angle subtended by the two
 * posts (goalX, 0.405) and (goalX, 0.595) in pitch units, `dxGoal` the distance to the goal line.
 */
/**
 * v12.37 launch pace for a lofted kick that should really peak at `arcZ`: a projectile under the pitch
 * gravity peaks at g * T^2 / 8, so the kick is given the flight time that produces that apex (no rail).
 */
export function resolveLoftedKickSpeed(dist: number, arcZ: number): number {
  const flightSec = Math.sqrt((8 * Math.max(0.02, arcZ)) / BALL_GRAVITY);
  return Math.max(0.05, dist) / flightSec;
}

/** v12.37 pace of the header that knocks a long goal kick on into a second ball. */
export const LONG_KICK_HEADER_MIN_SPEED = 0.16;
export const LONG_KICK_HEADER_MAX_SPEED = 0.26;

/** How far the ball / the taker may be off the centre spot before a staged kick-off counts as taken over. */
export const KICKOFF_SPOT_TOLERANCE = 0.012;

/**
 * v12.37 true only while a staged kick-off is really waiting on the centre spot: the taker owns a
 * dead ball on the spot and nothing else (Director cue, restart, card cut) has taken the play over.
 */
export function isKickoffHoldActive(state: PitchSimState): boolean {
  const kp = state.kickoffPending;
  if (!kp || state.director || state.restart || state.cardFoul) return false;
  const ball = state.ball;
  if (ball.ownerIdx !== kp.takerIdx || ball.ownerTeamIsHome !== kp.teamIsHome) return false;
  const taker = (kp.teamIsHome ? state.homeAgents : state.awayAgents)[kp.takerIdx];
  if (!taker) return false;
  return (
    Math.hypot(ball.x - 0.5, ball.y - 0.5) <= KICKOFF_SPOT_TOLERANCE * 2.4 &&
    Math.hypot(taker.x - 0.5, taker.y - 0.5) <= KICKOFF_SPOT_TOLERANCE
  );
}

export function computeGoalSightAngleDeg(
  x: number,
  y: number,
  isHome: boolean,
): { thetaDeg: number; dxGoal: number; lateral: number } {
  const goalX = isHome ? 1 : 0;
  const dxGoal = Math.max(0, Math.abs(goalX - x));
  const lateral = Math.abs(y - 0.5);
  const a1 = Math.atan2(0.405 - y, dxGoal);
  const a2 = Math.atan2(0.595 - y, dxGoal);
  return { thetaDeg: (Math.abs(a2 - a1) * 180) / Math.PI, dxGoal, lateral };
}

/** v12.37 hard veto: on the byline beside the goal, or with less than 11 degrees of goal to aim at. */
export function isZeroAngleShotSpot(x: number, y: number, isHome: boolean): boolean {
  const sight = computeGoalSightAngleDeg(x, y, isHome);
  return (
    (sight.dxGoal < ZERO_ANGLE_BYLINE_DX && sight.lateral > ZERO_ANGLE_BYLINE_LATERAL) ||
    sight.thetaDeg < MIN_GOAL_SIGHT_ANGLE_DEG
  );
}

/** v12.37 a curler is only on where there is room to bend it round the keeper. */
/** v12.59 how much a shooter is the cut-in curler (0..1): cutting inside, coming in off the flank now. */
export function resolveCutInCurlerLean(shooter: Pick<PlayerAgentState, 'profile' | 'y' | 'vy'>): number {
  const cutIn = clamp((shooter.profile.cutInsideBias - 0.3) / 0.6, 0, 1);
  // he is running in from the flank (m/s toward the middle)
  const inwardMs = (0.5 - shooter.y >= 0 ? 1 : -1) * shooter.vy * PITCH_WIDTH_M;
  const comingIn = clamp(inwardMs / 4, 0, 1);
  return cutIn * (0.5 + 0.5 * comingIn);
}

/**
 * v12.59 the bend a keeper reads late: a curler swerves off the line he first set himself for, so he
 * pushes off for it - and his glove gets to it - a beat later; more for a man who strikes it cleanly and
 * has come inside onto his foot (a continuous curve, no roll; only the live-resolved keeper reads it,
 * the scripted one is as was).
 */
export const CURL_READ_DELAY_MAX_SEC = 0.1;
export function resolveCurlReadDelaySec(
  shooter: Pick<PlayerAgentState, 'profile' | 'y' | 'vy'>,
  shotStyle: PitchShotStyleId,
): number {
  if (shotStyle !== 'finesse_curler' && shotStyle !== 'trivela_curler') return 0;
  const strike = clamp((shooter.profile.attrs.sho - 60) / 35, 0, 1);
  return CURL_READ_DELAY_MAX_SEC * strike * (0.45 + 0.55 * resolveCutInCurlerLean(shooter));
}

export function isFinesseCurlerSpot(x: number, y: number, isHome: boolean): boolean {
  const sight = computeGoalSightAngleDeg(x, y, isHome);
  return sight.dxGoal >= FINESSE_CURLER_MIN_DX && sight.lateral <= FINESSE_CURLER_MAX_LATERAL;
}

/** v12.37 one-line commentary for how an open-play shot ended. */
export const OPEN_PLAY_SHOT_RESULT_COMMENTARY: Record<PitchOpenPlayShotResult, string> = {
  save: '골키퍼 선방!',
  block: '수비 블록에 막힙니다!',
  wide: '골문을 살짝 벗어납니다!',
  woodwork: '골대를 강타합니다!',
};
export const OPEN_PLAY_SHOT_DEFLECTED_WIDE_COMMENTARY = '수비 맞고 벗어납니다!';

/**
 * v12.37 natural wording for a Director highlight that was not a goal: a block reads
 * `... · 수비 블록에 막힙니다!`, a deflected miss `... · 수비 맞고 벗어납니다!`.
 */
export function refineHighlightOutcomeCaption(
  caption: string,
  outcome: string,
  deflected: boolean,
): string {
  const cut = caption.lastIndexOf(' · ');
  const head = cut >= 0 ? caption.slice(0, cut) : caption;
  if (outcome === 'blocked') return `${head} · ${OPEN_PLAY_SHOT_RESULT_COMMENTARY.block}`;
  if (outcome === 'near_miss') {
    return `${head} · ${deflected ? OPEN_PLAY_SHOT_DEFLECTED_WIDE_COMMENTARY : OPEN_PLAY_SHOT_RESULT_COMMENTARY.wide}`;
  }
  return caption;
}

/**
 * v12.55 live-resolved match: how a shot ended is reported as it happened - a keeper's save is a
 * 'save' record, a big chance that was blocked / went wide / hit the frame a 'chance' record - and
 * the slow-motion highlight of that chance (if one is running) gets its outcome.
 */
function noteLiveShotOutcome(
  state: PitchSimState,
  shot: NonNullable<PitchSimState['openPlayShot']>,
  result: PitchOpenPlayShotResult,
): void {
  resolveLiveMoment(state, result === 'save' ? 'save' : result === 'block' ? 'blocked' : result === 'woodwork' ? 'woodwork' : 'wide');
  const xg = shot.xg ?? 0;
  const shooterIdx = shot.shooterIdx ?? -1;
  if (shooterIdx < 0) return;
  const finish = state.lastLiveFinish;
  const ofThis = finish && finish.isHome === shot.isHome && finish.actorIdx === shooterIdx ? finish : null;
  if (result !== 'save' && xg < LIVE_MOMENT_MIN_XG && result !== 'woodwork') return;
  const keeper = (shot.isHome ? state.awayAgents : state.homeAgents)[0];
  const detail = liveShotDetail({
    key: `${state.homeTeamId}|${state.awayTeamId}`,
    result: result === 'save' || result === 'block' || result === 'woodwork' ? result : 'wide',
    finish: ofThis?.kind ?? 'plain',
    distM: ofThis?.distM ?? 0,
    half: state.half,
    keeper: keeper?.profile.name,
    held: state.ball.ownerIdx === 0 && state.ball.ownerTeamIsHome === !shot.isHome,
    used: state.liveEvents.map((e) => e.event.description),
  });
  const event = buildLiveShotEvent({
    state,
    isHome: shot.isHome,
    shooterIdx,
    kind: result === 'save' ? 'save' : 'chance',
    xg,
    detail,
  });
  event.highlightOutcome = result === 'save' ? 'save' : result === 'block' ? 'blocked' : result === 'woodwork' ? 'woodwork' : 'near_miss';
  state.liveEvents.push({ key: `live:${state.half}:${state.liveEvents.length + 1}`, event });
}

/** v12.37 counts how the open-play shot in flight ended (once per shot). */
export function noteOpenPlayShotResult(state: PitchSimState, result: PitchOpenPlayShotResult): void {
  const shot = state.openPlayShot;
  if (!shot) return;
  if (shot.counted) {
    if (shot.deflected && result === 'wide') {
      triggerPitchCallout(
        state,
        OPEN_PLAY_SHOT_DEFLECTED_WIDE_COMMENTARY,
        clamp(state.ball.x, 0.06, 0.94),
        clamp(state.ball.y, 0.08, 0.92),
        shot.isHome,
        'none',
        1.1,
      );
    }
    return;
  }
  shot.counted = true;
  if (result === 'block') shot.deflected = true;
  state.lastOpenPlayShotResult = result;
  if (state.liveResolve) noteLiveShotOutcome(state, shot, result);
  if (result === 'save') state.stats.openPlayShotSaves += 1;
  else if (result === 'block') state.stats.openPlayShotBlocks += 1;
  else if (result === 'wide') state.stats.openPlayShotWides += 1;
  else state.stats.openPlayShotWoodwork += 1;
  triggerPitchCallout(
    state,
    OPEN_PLAY_SHOT_RESULT_COMMENTARY[result],
    clamp(state.ball.x, 0.06, 0.94),
    clamp(state.ball.y, 0.08, 0.92),
    shot.isHome,
    'none',
    1.1,
  );
}

// ----------------------------------------------------------------------------
// v12.32 contact rules: interceptions, contested receptions & ghost-kick telemetry
// ----------------------------------------------------------------------------

/** A kick launched with no player within this radius of the ball is a "ghost kick" (never allowed). */
export const GHOST_KICK_RADIUS = 0.045;
/** Pass flight window in which a defender's foot can physically meet the ball. */
export const INTERCEPT_MIN_PROGRESS = 0.18;
export const INTERCEPT_MAX_PROGRESS = 0.95;
export const INTERCEPT_MAX_Z = 0.09;
export const INTERCEPT_FOOT_RADIUS = 0.028;
/** Both receiver and opponent this close to an arriving pass -> contested (duel / header) reception. */
export const CONTESTED_RECEPTION_RADIUS = 0.042;

function agentFlatIndex(isHome: boolean, idx: number): number {
  return isHome ? idx : 11 + idx;
}

/** Last instants before a shot arrives: the keeper dives / the blocker lunges onto the ball's path. */
export const CONTACT_LUNGE_WINDOW_SEC = 0.24;
export const GK_DIVE_LUNGE_SPEED = 0.42;

/**
 * In-play players stay on the pitch. v12.52: up to the white lines themselves (about 0.7 m inside;
 * was 3.4 m / 2.7 m short of them, so a ball rolling to the line was out of every player's reach).
 */
export const AGENT_IN_PLAY_MIN_X = 0.007;
export const AGENT_IN_PLAY_MAX_X = 0.993;
export const AGENT_IN_PLAY_MIN_Y = 0.01;
export const AGENT_IN_PLAY_MAX_Y = 0.99;
/**
 * v12.52 a highlight whose ball goes out is handed back to the referee's restart and re-staged; only
 * after this many such hand-backs is its ball kept framed inside the lines (last-resort fallback).
 */
export const DIRECTOR_MAX_OUT_RELEASES_PER_CUE = 4;

/** v12.52 the out-release key of a highlight (counted apart from its overrun hand-backs). */
export function directorOutReleaseKey(cueKey: string): string {
  return `${cueKey}|out`;
}

/**
 * v12.52 Law 9: the whole ball is over a line and play has not been restarted yet - it is dead, so
 * nobody traps, catches or intercepts it (the referee's throw-in / goal kick / corner follows; the
 * last real touch decides who takes it). A highlight's shot / reveal / set piece runs its own script,
 * and a throw-in or corner struck from outside the lines is on its way IN.
 */
export function isBallDeadOverLine(state: PitchSimState): boolean {
  if (state.restart) return false;
  const ball = state.ball;
  if (!isBallWhollyOverLine(ball.x, ball.y)) return false;
  const cue = state.director;
  if (
    cue &&
    cue.stage !== 'approach' &&
    cue.stage !== 'execute_route' &&
    !(cue.stage === 'earn_set_piece' && isEarnBuildPhase(cue))
  ) {
    return false;
  }
  if (isDirectorCueFramed(state)) return false;
  if (
    ball.ownerIdx === null &&
    ball.flightProgress < 1 &&
    ball.flightType !== 'shot' &&
    isBallWhollyOverLine(ball.originX, ball.originY) &&
    !isBallWhollyOverLine(ball.destX, ball.destY)
  ) {
    return false;
  }
  return true;
}

/** v12.52 a set piece still being won in open play (no whistle / deflection-out phase yet). */
export function isEarnBuildPhase(cue: { earnPhase?: string }): boolean {
  return cue.earnPhase !== 'outcome' && cue.earnPhase !== 'whistle';
}

/** v12.52 the running highlight has used up its out-of-play hand-backs: its ball stays framed. */
export function isDirectorCueFramed(state: PitchSimState): boolean {
  const cue = state.director;
  if (!cue || cue.live) return false;
  return (state.directorCueReleases?.[directorOutReleaseKey(cue.key)] ?? 0) >= DIRECTOR_MAX_OUT_RELEASES_PER_CUE;
}
/**
 * v12.55 open play for the physics and the defending side: no highlight, or a live attack (its
 * build-up is choreographed, but every interception, tackle, block and save is real).
 */
export function isLiveOpenPlay(state: PitchSimState): boolean {
  const cue = state.director;
  if (!cue) return true;
  return cue.live === true && (cue.stage === 'approach' || cue.stage === 'execute_route');
}

/**
 * v12.38 run-off apron: only the throw-in taker / corner kicker may stand OUTSIDE the lines
 * (`allowOutsideLines`), on the green apron between the white line and the boards.
 */
export const AGENT_OUTSIDE_LINES_MIN_X = -0.028;
export const AGENT_OUTSIDE_LINES_MAX_X = 1.028;
export const AGENT_OUTSIDE_LINES_MIN_Y = -0.042;
export const AGENT_OUTSIDE_LINES_MAX_Y = 1.042;

/**
 * Moves an agent to (nx, ny) inside the legal area. In play that is inside the lines; a player who
 * is still outside them (he has just thrown the ball in / taken the corner) may only come back in,
 * never further out, so he walks back onto the pitch without a snap.
 */
export function commitAgentPosition(
  agent: PlayerAgentState,
  nx: number,
  ny: number,
  allowOutsideLines: boolean,
): void {
  const loX = allowOutsideLines
    ? AGENT_OUTSIDE_LINES_MIN_X
    : Math.max(AGENT_OUTSIDE_LINES_MIN_X, Math.min(AGENT_IN_PLAY_MIN_X, agent.x));
  const hiX = allowOutsideLines
    ? AGENT_OUTSIDE_LINES_MAX_X
    : Math.min(AGENT_OUTSIDE_LINES_MAX_X, Math.max(AGENT_IN_PLAY_MAX_X, agent.x));
  const loY = allowOutsideLines
    ? AGENT_OUTSIDE_LINES_MIN_Y
    : Math.max(AGENT_OUTSIDE_LINES_MIN_Y, Math.min(AGENT_IN_PLAY_MIN_Y, agent.y));
  const hiY = allowOutsideLines
    ? AGENT_OUTSIDE_LINES_MAX_Y
    : Math.min(AGENT_OUTSIDE_LINES_MAX_Y, Math.max(AGENT_IN_PLAY_MAX_Y, agent.y));
  agent.x = clamp(nx, loX, hiX);
  agent.y = clamp(ny, loY, hiY);
  // v12.38: at the boundary the run stops - no speed kept into the line (it would carry his ball out)
  if ((nx > hiX && agent.vx > 0) || (nx < loX && agent.vx < 0)) agent.vx = 0;
  if ((ny > hiY && agent.vy > 0) || (ny < loY && agent.vy < 0)) agent.vy = 0;
}

/** Fast but bounded body move toward the contact point (a dive is never a teleport). */
export function applyContactLunge(
  agent: PlayerAgentState,
  tx: number,
  ty: number,
  speed: number,
  dt: number,
): void {
  const d = Math.hypot(tx - agent.x, ty - agent.y);
  if (d < 1e-5) return;
  const step = Math.min(d, speed * dt);
  commitAgentPosition(
    agent,
    agent.x + ((tx - agent.x) / d) * step,
    agent.y + ((ty - agent.y) / d) * step,
    false,
  );
}

/** v13.0 a keeper goes across his goal no slower than this once he has read it, his gloves reaching this far (m). */
export const GK_DIVE_MIN_MS = 4.5;
export const GK_DIVE_GLOVE_M = 1.3;
/** v13.0 the pace a scripted match's shots leave its keeper to need, once he has read them (m/s). */
export const GK_SCRIPT_DIVE_MS = 12;
/** v13.0 a keeper who is beaten goes at a man's pace and falls short of it (m/s). */
export const GK_DIVE_BEATEN_MS = 9.5;

/**
 * v13.0 a keeper whose save is settled (a scripted highlight, a scripted match's own shots) goes across at
 * the pace that has his gloves on the ball as it gets there - one movement over the time he has, instead of
 * a 30 m/s dart and a wait. `gloveM`: how much of the way his stretch covers. Bounded by the old dart.
 */
export function applyKeeperDive(gk: PlayerAgentState, tx: number, ty: number, etaSec: number, gloveM: number, dt: number, maxMs = GK_DIVE_LUNGE_SPEED * PITCH_WIDTH_M): void {
  const gapM = meterDist(tx - gk.x, ty - gk.y);
  const goM = gapM - gloveM;
  if (goM < 0.005) return;
  const ms = clamp(goM / Math.max(dt, etaSec), GK_DIVE_MIN_MS, maxMs);
  const k = Math.min(goM, ms * dt) / gapM;
  commitAgentPosition(gk, gk.x + (tx - gk.x) * k, gk.y + (ty - gk.y) * k, false);
}

/** v13.0 the quickest a man throws his body at a ball / a challenge, on top of his run (m/s). */
export const BLOCK_LUNGE_MAX_MS = 12.5;

/**
 * v13.0 a block / a committed challenge at a body's pace: he is there when the ball is (`etaSec`), never
 * slid 2-3 m across the grass in a couple of ticks (the old lunge ran at 25-38 m/s, standing up).
 */
export function applyBlockLunge(agent: PlayerAgentState, tx: number, ty: number, etaSec: number, dt: number): void {
  const gapM = meterDist(tx - agent.x, ty - agent.y);
  if (gapM < 0.005) return;
  const ms = clamp(gapM / Math.max(dt, etaSec), 3, BLOCK_LUNGE_MAX_MS);
  const k = Math.min(1, (ms * dt) / gapM);
  commitAgentPosition(agent, agent.x + (tx - agent.x) * k, agent.y + (ty - agent.y) * k, false);
}

/** Diagnostic: counts kicks whose kicker is not at the ball (must stay 0). */
export function noteKickContact(
  state: PitchSimState,
  kicker: PlayerAgentState | undefined,
  ballX: number,
  ballY: number,
): void {
  if (!kicker) return;
  if (Math.hypot(kicker.x - ballX, kicker.y - ballY) > GHOST_KICK_RADIUS) {
    state.stats.ghostKicks += 1;
  }
}

/**
 * Probability that a defender whose foot meets a pass in flight wins it cleanly. Driven by the
 * defender's DEF/PHY against the ball's pace (a driven pass is harder to stop than a soft one).
 */
export function resolveInterceptContactChance(
  defender: PlayerAgentState,
  ballSpeed: number,
): number {
  // v12.57 reading the pass (football IQ) is part of getting a clean foot on it, not only tackling
  // and strength: a sharp defender wins more of the balls he reaches, a raw one fewer
  const a = defender.profile.attrs;
  const defSkill = (a.def * 0.55 + a.phy * 0.25 + resolveAgentFootballIq(defender.profile) * 0.2) / 100;
  return clamp(INTERCEPT_CONTACT_BASE + defSkill * INTERCEPT_CONTACT_SKILL - Math.max(0, ballSpeed - 0.3) * 0.9, 0.12, 0.88);
}
/** v12.57 the contact chance's floor and its skill slope (v12.56: 0.28 + 0.62 x skill, no IQ). */
export const INTERCEPT_CONTACT_BASE = 0.18;
export const INTERCEPT_CONTACT_SKILL = 0.76;

// ============================================================================
// Data-Driven Registry #1: 8-Move Skill Catalog (3-Beat Choreography & Gates)
// ============================================================================

export interface SkillMoveSpec {
  id: PitchSkillMoveId;
  labelKo: string;
  minDri: number;
  /** v12.53: speed gate (PAC) for the full-tilt moves */
  minPac: number;
  minPas: number;
  minDepth: number;
  maxDepth: number;
  wideBandOnly: boolean; // cruyff_turn near touchline/box corner
  maxDefenderDist: number;
  preferredPlaystyles: readonly PlaystyleId[];
  rarityWeight: number;
  duration: number;
  advanceX: number;
  lateralDelta: number;
  burstSpeedMult: number;
  spritePose: PitchSpriteAction; // v12.38: one dedicated skill_* body per move (1:1)
  fxCue: PitchFxCueId;
  ballLiftZ: number;
  successBase: number;
  personalCooldown: number;
  teamCooldown: number;
  /** v12.45 reading of the game the trick needs (the fake shot sells only to a clever player). */
  minIq?: number;
  /** v12.45 reserved for elite technicians (dri >= 85 + a creative playstyle). */
  eliteOnly?: boolean;
  /** v12.45 how long the bitten defender stays wrong-footed (default WRONG_FOOTED_TIMER_SEC). */
  wrongFootSec?: number;
}

/** v12.45 creative playstyles whose dri >= 85 owners play the advanced turns, flicks and passes. */
export const ELITE_TECHNICIAN_PLAYSTYLES: readonly PlaystyleId[] = [
  'playmaker_10',
  'inverted_winger',
  'classic_winger',
  'complete_forward',
];
export const ELITE_TECHNICIAN_MIN_DRI = 85;
/** Below this dribbling a player keeps it simple: sole kill, sole-drag turn, plain passes. */
export const CLUMSY_TECHNICIAN_MAX_DRI = 75;

export function isEliteTechnician(profile: Pick<PlayerAgentState['profile'], 'attrs' | 'playstyles'>): boolean {
  return (
    profile.attrs.dri >= ELITE_TECHNICIAN_MIN_DRI &&
    profile.playstyles.some((ps) => ELITE_TECHNICIAN_PLAYSTYLES.includes(ps))
  );
}

export function isClumsyTechnician(profile: Pick<PlayerAgentState['profile'], 'attrs'>): boolean {
  return profile.attrs.dri < CLUMSY_TECHNICIAN_MAX_DRI;
}

/** v12.45 the fake shot holds the bitten defender a beat longer. */
export const FAKE_SHOT_WRONG_FOOT_SEC = 0.85;

export const SKILL_MOVE_CATALOG: Record<PitchSkillMoveId, SkillMoveSpec> = {
  marseille_turn: {
    id: 'marseille_turn',
    labelKo: '마르세유 턴',
    minDri: 84,
    minPac: 0,
    minPas: 0,
    minDepth: 0.34,
    maxDepth: 0.90,
    wideBandOnly: false,
    maxDefenderDist: 0.112,
    preferredPlaystyles: ['playmaker_10', 'box_to_box', 'complete_forward'],
    rarityWeight: 1.0,
    duration: 0.68,
    advanceX: 0.064,
    lateralDelta: 0.044,
    burstSpeedMult: 1.16,
    spritePose: 'skill_spin',
    fxCue: 'spin_dust',
    ballLiftZ: 0,
    successBase: 0.58,
    personalCooldown: 7.0,
    teamCooldown: 3.0,
  },
  phantom_dribble: {
    id: 'phantom_dribble',
    labelKo: '라 크로케타',
    minDri: 83,
    minPac: 0,
    minPas: 0,
    minDepth: 0.44,
    maxDepth: 0.92,
    wideBandOnly: false,
    maxDefenderDist: 0.110,
    preferredPlaystyles: ['inverted_winger', 'playmaker_10', 'classic_winger'],
    rarityWeight: 0.95,
    duration: 0.58,
    advanceX: 0.062,
    lateralDelta: 0.058,
    burstSpeedMult: 1.20,
    spritePose: 'skill_croqueta',
    fxCue: 'feint_ghost',
    ballLiftZ: 0,
    successBase: 0.60,
    personalCooldown: 7.0,
    teamCooldown: 2.8,
  },
  elastico: {
    id: 'elastico',
    labelKo: '엘라스티코',
    minDri: 87,
    minPac: 0,
    minPas: 0,
    minDepth: 0.56,
    maxDepth: 0.92,
    wideBandOnly: false,
    maxDefenderDist: 0.108,
    preferredPlaystyles: ['inverted_winger', 'playmaker_10'],
    rarityWeight: 0.65,
    duration: 0.62,
    advanceX: 0.068,
    lateralDelta: 0.062,
    burstSpeedMult: 1.24,
    spritePose: 'skill_elastico',
    fxCue: 'feint_ghost',
    ballLiftZ: 0,
    successBase: 0.62,
    personalCooldown: 9.0,
    teamCooldown: 3.8,
  },
  stepover_burst: {
    id: 'stepover_burst',
    labelKo: '헛다리 돌파',
    minDri: 80,
    minPac: 78,
    minPas: 0,
    minDepth: 0.40,
    maxDepth: 0.90,
    wideBandOnly: false,
    maxDefenderDist: 0.114,
    preferredPlaystyles: ['classic_winger', 'line_breaker', 'attacking_wingback'],
    rarityWeight: 1.05,
    duration: 0.66,
    advanceX: 0.084,
    lateralDelta: 0.042,
    burstSpeedMult: 1.32,
    spritePose: 'skill_stepover',
    fxCue: 'feint_ghost',
    ballLiftZ: 0,
    successBase: 0.57,
    personalCooldown: 6.5,
    teamCooldown: 2.6,
  },
  body_feint_drop: {
    id: 'body_feint_drop',
    labelKo: '바디 페인트',
    minDri: 82,
    minPac: 0,
    minPas: 80,
    minDepth: 0.36,
    maxDepth: 0.90,
    wideBandOnly: false,
    maxDefenderDist: 0.110,
    preferredPlaystyles: ['playmaker_10', 'deep_playmaker', 'inverted_winger'],
    rarityWeight: 0.95,
    duration: 0.56,
    advanceX: 0.058,
    lateralDelta: 0.054,
    burstSpeedMult: 1.18,
    spritePose: 'skill_feint',
    fxCue: 'feint_ghost',
    ballLiftZ: 0,
    successBase: 0.59,
    personalCooldown: 6.5,
    teamCooldown: 2.8,
  },
  cruyff_turn: {
    id: 'cruyff_turn',
    labelKo: '크루이프 턴',
    minDri: 82,
    minPac: 0,
    minPas: 0,
    minDepth: 0.58,
    maxDepth: 0.94,
    wideBandOnly: true,
    maxDefenderDist: 0.112,
    preferredPlaystyles: ['inverted_winger', 'classic_winger', 'complete_forward'],
    rarityWeight: 0.85,
    duration: 0.66,
    advanceX: -0.012,
    lateralDelta: 0.062,
    burstSpeedMult: 1.16,
    spritePose: 'skill_cruyff',
    fxCue: 'spin_dust',
    ballLiftZ: 0,
    successBase: 0.61,
    personalCooldown: 7.5,
    teamCooldown: 3.0,
  },
  nutmeg_poke: {
    id: 'nutmeg_poke',
    labelKo: '알까기 돌파',
    minDri: 85,
    minPac: 0,
    minPas: 0,
    minDepth: 0.48,
    maxDepth: 0.90,
    wideBandOnly: false,
    maxDefenderDist: 0.088,
    preferredPlaystyles: ['line_breaker', 'inverted_winger', 'poacher'],
    rarityWeight: 0.48,
    duration: 0.60,
    advanceX: 0.080,
    lateralDelta: 0.022,
    burstSpeedMult: 1.28,
    spritePose: 'skill_nutmeg',
    fxCue: 'nutmeg_flash',
    ballLiftZ: 0,
    successBase: 0.54,
    personalCooldown: 10.5,
    teamCooldown: 4.5,
  },
  sombrero_flick: {
    id: 'sombrero_flick',
    labelKo: '솜브레로 플릭',
    minDri: 88,
    minPac: 0,
    minPas: 0,
    minDepth: 0.55,
    maxDepth: 0.89,
    wideBandOnly: false,
    maxDefenderDist: 0.095,
    preferredPlaystyles: ['playmaker_10', 'complete_forward', 'inverted_winger'],
    rarityWeight: 0.32,
    duration: 1.24,
    advanceX: 0.074,
    lateralDelta: 0.024,
    burstSpeedMult: 1.18,
    spritePose: 'skill_sombrero',
    fxCue: 'flick_arc',
    ballLiftZ: 0.3,
    successBase: 0.52,
    personalCooldown: 12.0,
    teamCooldown: 5.0,
  },
  // v12.45: sole drag-back, then the inside of the same foot plays it out on a V
  v_drag: {
    id: 'v_drag',
    labelKo: 'V 드래그',
    minDri: 80,
    minPac: 0,
    minPas: 0,
    minDepth: 0.36,
    maxDepth: 0.9,
    wideBandOnly: false,
    maxDefenderDist: 0.104,
    preferredPlaystyles: ['playmaker_10', 'deep_playmaker', 'box_to_box'],
    rarityWeight: 0.9,
    duration: 0.6,
    advanceX: 0.05,
    lateralDelta: 0.05,
    burstSpeedMult: 1.14,
    spritePose: 'skill_v_drag',
    fxCue: 'feint_ghost',
    ballLiftZ: 0,
    successBase: 0.58,
    personalCooldown: 6.5,
    teamCooldown: 2.6,
  },
  // v12.45: the sole rolls the ball across the body while he pivots off the defender (touchline / box edge)
  berbatov_turn: {
    id: 'berbatov_turn',
    labelKo: '베르바토프 턴',
    minDri: 85,
    minPac: 0,
    minPas: 0,
    minDepth: 0.5,
    maxDepth: 0.92,
    wideBandOnly: true,
    maxDefenderDist: 0.1,
    preferredPlaystyles: ['complete_forward', 'playmaker_10'],
    rarityWeight: 0.5,
    duration: 0.7,
    advanceX: 0.046,
    lateralDelta: 0.06,
    burstSpeedMult: 1.16,
    spritePose: 'skill_berbatov_turn',
    fxCue: 'spin_dust',
    ballLiftZ: 0,
    successBase: 0.6,
    personalCooldown: 9.0,
    teamCooldown: 3.6,
    eliteOnly: true,
  },
  // v12.45: a sole drag back into a full spin, out the other side
  mcgeady_spin: {
    id: 'mcgeady_spin',
    labelKo: '맥기디 스핀',
    minDri: 84,
    minPac: 0,
    minPas: 0,
    minDepth: 0.42,
    maxDepth: 0.9,
    wideBandOnly: false,
    maxDefenderDist: 0.104,
    preferredPlaystyles: ['classic_winger', 'inverted_winger'],
    rarityWeight: 0.6,
    duration: 0.66,
    advanceX: 0.052,
    lateralDelta: 0.054,
    burstSpeedMult: 1.18,
    spritePose: 'skill_mcgeady_spin',
    fxCue: 'spin_dust',
    ballLiftZ: 0,
    successBase: 0.59,
    personalCooldown: 8.0,
    teamCooldown: 3.2,
    eliteOnly: true,
  },
  // v12.45: at full tilt the inside of the trailing foot chops it behind the standing leg (90-degree cut)
  ronaldo_chop: {
    id: 'ronaldo_chop',
    labelKo: '찹 컷',
    minDri: 82,
    minPac: 78,
    minPas: 0,
    minDepth: 0.4,
    maxDepth: 0.9,
    wideBandOnly: false,
    maxDefenderDist: 0.11,
    preferredPlaystyles: ['classic_winger', 'inverted_winger', 'line_breaker'],
    rarityWeight: 0.85,
    duration: 0.58,
    advanceX: 0.05,
    lateralDelta: 0.06,
    burstSpeedMult: 1.26,
    spritePose: 'skill_ronaldo_chop',
    fxCue: 'feint_ghost',
    ballLiftZ: 0,
    successBase: 0.58,
    personalCooldown: 7.0,
    teamCooldown: 2.8,
  },
  // v12.45: the inside of the foot scoops the ball round in a half circle as he turns
  scoop_turn: {
    id: 'scoop_turn',
    labelKo: '스쿱 턴',
    minDri: 83,
    minPac: 0,
    minPas: 0,
    minDepth: 0.44,
    maxDepth: 0.92,
    wideBandOnly: false,
    maxDefenderDist: 0.104,
    preferredPlaystyles: ['playmaker_10', 'inverted_winger', 'complete_forward'],
    rarityWeight: 0.55,
    duration: 0.64,
    advanceX: 0.012,
    lateralDelta: 0.058,
    burstSpeedMult: 1.16,
    spritePose: 'skill_scoop_turn',
    fxCue: 'spin_dust',
    ballLiftZ: 0,
    successBase: 0.6,
    personalCooldown: 8.5,
    teamCooldown: 3.4,
    eliteOnly: true,
  },
  // v12.45: winds up the shot, stops on the ball as the blocker throws himself in, goes round him
  fake_shot_stop: {
    id: 'fake_shot_stop',
    labelKo: '슈팅 페이크',
    minDri: 81,
    minPac: 0,
    minPas: 0,
    minDepth: 0.62,
    maxDepth: 0.93,
    wideBandOnly: false,
    maxDefenderDist: 0.11,
    preferredPlaystyles: ['complete_forward', 'poacher', 'inverted_winger', 'playmaker_10'],
    rarityWeight: 0.75,
    duration: 0.62,
    advanceX: 0.03,
    lateralDelta: 0.056,
    burstSpeedMult: 1.2,
    spritePose: 'skill_fake_shot_stop',
    fxCue: 'feint_ghost',
    ballLiftZ: 0,
    successBase: 0.6,
    personalCooldown: 8.0,
    teamCooldown: 3.2,
    minIq: 78,
    wrongFootSec: FAKE_SHOT_WRONG_FOOT_SEC,
  },
};

const SKILL_MOVE_LIST: readonly SkillMoveSpec[] = Object.values(SKILL_MOVE_CATALOG);

export function isEligibleForSkillMove(
  carrier: PlayerAgentState,
  spec: SkillMoveSpec,
  carrierDepth: number,
  nearestDefDist: number,
): boolean {
  const a = carrier.profile.attrs;
  if (a.dri < spec.minDri) return false;
  if (resolveAttrPac(a) < spec.minPac) return false;
  if (a.pas < spec.minPas) return false;
  if (carrierDepth < spec.minDepth || carrierDepth > spec.maxDepth) return false;
  if (nearestDefDist > spec.maxDefenderDist) return false;
  if (spec.wideBandOnly && Math.abs(carrier.y - 0.5) < 0.14) return false;
  if (spec.eliteOnly && !isEliteTechnician(carrier.profile)) return false;
  if (spec.minIq !== undefined && resolveAgentFootballIq(carrier.profile) < spec.minIq) return false;
  return true;
}

/** v12.56 a skill move that is a real duel: open play, or a take-on inside a live attack. */
export function isRealDuelSkillMove(move: Pick<ActiveSkillMoveState, 'allowDuringDirector' | 'liveDuel'>): boolean {
  return !move.allowDuringDirector || Boolean(move.liveDuel);
}

/**
 * v12.57 take-on runs, a continuous appetite instead of a cut-off. v12.56 let only DRI 84+ go at a
 * second man (80+ as the iso focal point) and stopped every run at three: an 83 never tried, an 88
 * always did. Now the appetite rises smoothly with dribbling (a logistic around the mid-point below),
 * lifted by the dribbling tendency, the iso focal role and dribbler playstyles, and taken down by tired
 * legs: a fresh 80 sometimes goes on, a crack usually does - and every further man in the same run is
 * less likely (`DRIBBLE_CHAIN_RUN_FADE`) than the one before, so the length of a run comes out of the
 * man and the moment, not a fixed number.
 */
export const DRIBBLE_CHAIN_DRI_MID = 82.5;
export const DRIBBLE_CHAIN_DRI_SPREAD = 2.6;
/** The DRI the v12.56 gate sat at (kept as the reference point of the curve: appetite ~0.6 there). */
export const DRIBBLE_CHAIN_MIN_DRI = 84;
/** A run is the beats within this long of the last one (s) ... */
export const DRIBBLE_CHAIN_WINDOW_SEC = 2.2;
/** ... never longer than this many men (a loop guard only: the fade makes a fifth man almost unseen). */
export const DRIBBLE_CHAIN_MAX = 5;
/** Each further man of the same run: the will to go on again is multiplied by this. */
export const DRIBBLE_CHAIN_RUN_FADE = 0.58;
/** ... and each further man is that much harder to beat (legs, the cover arriving) ... */
export const DRIBBLE_CHAIN_DECAY = 0.08;
/** ... and every other defender within this reach of him (m) closes the gap (the double team). */
export const DRIBBLE_DOUBLE_TEAM_M = 2.6;
export const DRIBBLE_DOUBLE_TEAM_PENALTY = 0.11;

const CHAIN_DRIBBLER_PLAYSTYLES: readonly PlaystyleId[] = ['inverted_winger', 'classic_winger', 'playmaker_10', 'complete_forward'];

/**
 * v12.57 0..1 how much this man wants to take on the next defender of a run (1st man: no run yet). DRI
 * through a logistic (83: ~0.6, 80: ~0.28, 76: ~0.07, 88: ~0.9), plus his dribbling tendency, the iso
 * focal role and dribbler playstyles; tired legs take it down.
 */
export function resolveChainDribbleAppetite(
  profile: Pick<PlayerAgentState['profile'], 'attrs' | 'dribbleBias' | 'isFocalPoint' | 'focalMode' | 'playstyles'>,
  staminaPct = 100,
): number {
  const dri = profile.attrs.dri;
  const z = (dri - DRIBBLE_CHAIN_DRI_MID) / DRIBBLE_CHAIN_DRI_SPREAD;
  let a = 1 / (1 + Math.exp(-z));
  a += clamp(profile.dribbleBias ?? 0, 0, 1) * 0.12;
  if (profile.isFocalPoint === true && profile.focalMode === 'iso_crack') a += 0.14;
  if (profile.playstyles?.some((ps) => CHAIN_DRIBBLER_PLAYSTYLES.includes(ps))) a += 0.05;
  // the lowest dribblers do not go at a second man at all; the curve fades them out instead of a gate
  a *= clamp((dri - 66) / 10, 0, 1);
  a *= 0.55 + 0.45 * getStaminaKinematicFactor(staminaPct);
  return clamp(a, 0, 1);
}

/**
 * v12.57 the will to go at man number `chainIndex` of a run (2 = the second man). The appetite fades per
 * man; a sharper head (IQ) weighs the other way out - a team-mate free in a better spot, a shot that is
 * on - and takes it when it is the better ball, a selfish crack less so.
 */
export function resolveChainContinueChance(params: {
  appetite: number;
  chainIndex: number;
  iq: number;
  /** 0..1 how good the other way out is (a free team-mate in a better spot, a clear shot). */
  betterOption01: number;
  dribbleBias?: number;
}): number {
  if (params.chainIndex >= DRIBBLE_CHAIN_MAX + 1) return 0;
  const fade = Math.pow(DRIBBLE_CHAIN_RUN_FADE, Math.max(0, params.chainIndex - 2));
  const iqN = clamp((params.iq - 55) / 40, 0, 1);
  const selfish = clamp(params.dribbleBias ?? 0, 0, 1);
  const altruism = clamp(params.betterOption01, 0, 1) * (0.35 + 0.55 * iqN) * (1 - 0.4 * selfish);
  return clamp(params.appetite * 0.92 * fade * (1 - altruism), 0, 0.92);
}

/** v12.56 a man who can take on a second and a third defender in one run (v12.57: appetite of a half or more). */
export function isChainDribbler(profile: PlayerAgentState['profile'], staminaPct = 100): boolean {
  return resolveChainDribbleAppetite(profile, staminaPct) >= 0.5;
}

/** v12.56 defenders other than `exceptIdx` close enough to the carrier to double up on him. */
export function countDoubleTeamDefenders(
  carrier: Pick<PlayerAgentState, 'x' | 'y'>,
  defenders: readonly PlayerAgentState[],
  exceptIdx: number,
): number {
  let n = 0;
  for (const d of defenders) {
    if (d.slotIndex === 0 || d.slotIndex === exceptIdx || d.sentOff) continue;
    if (bodyGapM(d, carrier.x, carrier.y) <= DRIBBLE_DOUBLE_TEAM_M) n += 1;
  }
  return n;
}

/**
 * v12.56 the chance a take-on beats its man: dribbling, pace and strength against defending, pace and
 * strength, the carrier's legs, how many he has already beaten in this run and who else is closing in.
 */
export function resolveTakeOnDuelProb(params: {
  carrier: Pick<PlayerAgentState, 'staminaPct'> & { profile: PlayerAgentState['profile'] };
  defender: { profile: PlayerAgentState['profile'] };
  successBase: number;
  chainIndex: number;
  doubleTeam: number;
}): number {
  const ca = params.carrier.profile.attrs;
  const da = params.defender.profile.attrs;
  const atkScore = ca.dri * 0.65 + resolveAttrPac(ca) * 0.2 + ca.phy * 0.15;
  const defScore = da.def * 0.58 + resolveAttrPac(da) * 0.22 + da.phy * 0.2;
  const run = Math.max(0, params.chainIndex - 1);
  return clamp(
    params.successBase +
      (atkScore - defScore) * 0.016 -
      (1 - getStaminaKinematicFactor(params.carrier.staminaPct)) * 0.18 -
      run * DRIBBLE_CHAIN_DECAY -
      Math.min(2, params.doubleTeam) * DRIBBLE_DOUBLE_TEAM_PENALTY,
    0.2,
    0.88,
  );
}

export function selectAndTrySkillMove(params: {
  state: PitchSimState;
  carrier: PlayerAgentState;
  defenders: PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
  stallPressure: number;
}): boolean {
  const { state, carrier, defenders, atkDoctrine, stallPressure } = params;
  if (state.director || state.activeSkillMove || carrier.slotIndex === 0) return false;
  // v12.37: no tricks before the kick-off pass, none in front of the own box, none in the own half
  // while protecting a late lead
  if (isKickoffHoldActive(state)) return false;
  const ownDepthNow = getAttackDepth(carrier.isHome, carrier.x);
  if (ownDepthNow <= CLEAR_DANGER_OWN_DEPTH) return false;
  if (atkDoctrine.protectUrgency >= PROTECT_LEAD_URGENCY && ownDepthNow < 0.5) return false;
  // v12.56 a dribbler on a run goes straight at the next man (no cooldown between the beats)
  const chain = state.dribbleChain;
  const chainIndex =
    chain &&
    chain.isHome === carrier.isHome &&
    chain.carrierIdx === carrier.slotIndex &&
    state.simTime - chain.lastBeatAt <= DRIBBLE_CHAIN_WINDOW_SEC &&
    chain.count < DRIBBLE_CHAIN_MAX
      ? chain.count + 1
      : 1;
  const onRun = chainIndex > 1;
  // v12.57 on a run, whether he goes at this man too is his appetite (dribbling, tendency, legs) faded
  // per man already beaten - the arbiter has already weighed the pass and the shot against it
  // v12.76 the run goes on as far as his individual licence lets him (the side's game, its freedom level)
  const chainGo = onRun
    ? resolveChainContinueChance({
        appetite:
          resolveChainDribbleAppetite(carrier.profile, carrier.staminaPct) *
          Math.sqrt(resolveIndividualLicense(carrier.profile, atkDoctrine)),
        chainIndex,
        iq: resolveAgentFootballIq(carrier.profile),
        betterOption01: 0,
        dribbleBias: carrier.profile.dribbleBias,
      })
    : 0;
  if (!onRun && carrier.skillCooldown > 0) return false;
  const teamCooldown = carrier.isHome
    ? state.homeSkillTeamCooldown
    : state.awaySkillTeamCooldown;
  if (!onRun && teamCooldown > 0) return false;
  if (carrier.staminaPct < 30) return false;
  const role = carrier.profile.assignedRole;
  if (
    role === 'target_man' ||
    role === 'ball_winner_anchor' ||
    role === 'covering_stopper' ||
    role === 'ball_playing_cb'
  ) {
    return false;
  }

  const isHome = carrier.isHome;
  const dir = isHome ? 1 : -1;
  const carrierDepth = getAttackDepth(isHome, carrier.x);

  // Locate closest engaging defender ahead or close beside carrier
  let closestDef: PlayerAgentState | null = null;
  let closestDist = 999;
  for (let i = 1; i < defenders.length; i += 1) {
    if (defenders[i].sentOff) continue;
    // v12.56 on a run the men already beaten are behind him: the next one is the target
    if (onRun && chain && chain.beatenIdxs.includes(i)) continue;
    const d = Math.hypot(defenders[i].x - carrier.x, defenders[i].y - carrier.y);
    if (d < closestDist) {
      closestDist = d;
      closestDef = defenders[i];
    }
  }
  if (!closestDef || closestDist > 0.115) return false;

  const eligible: { spec: SkillMoveSpec; weight: number }[] = [];
  let weightSum = 0;
  for (let i = 0; i < SKILL_MOVE_LIST.length; i += 1) {
    const spec = SKILL_MOVE_LIST[i];
    if (!isEligibleForSkillMove(carrier, spec, carrierDepth, closestDist)) continue;
    const styleHit = spec.preferredPlaystyles.some((ps) =>
      carrier.profile.playstyles.includes(ps),
    )
      ? 1.65
      : 1.0;
    const focalBoost =
      carrier.profile.isFocalPoint && carrier.profile.focalMode === 'iso_crack' ? 1.45 : 1.0;
    const w = spec.rarityWeight * styleHit * focalBoost;
    eligible.push({ spec, weight: w });
    weightSum += w;
  }

  if (eligible.length === 0 || weightSum <= 0) return false;

  const driFactor = clamp((carrier.profile.attrs.dri - 78) / 20, 0, 1);
  const doctrineFreedom =
    (carrier.profile.isStar ? atkDoctrine.starFocus * 0.08 : 0) +
    (atkDoctrine.composure - 0.5) * 0.08;
  const crackPresenceBoost =
    carrier.profile.attrs.dri >= 82 && role !== 'regista' ? 0.08 : 0;
  const isoEngagedBoost = carrier.carrierPhase === 'engage_1v1' ? 0.18 : 0;
  // v12.76 the share of his take-ons dressed up as a trick is his flair (no 0.20 floor for everyone):
  // a team player cuts past honestly, the winger with the style for it shows the trick
  const triggerProb = onRun
    ? chainGo
    : clamp(
        // v15.5 a man who has it in him shows it more often (0.28 before: a match in three had no trick at all)
        (0.48 +
          crackPresenceBoost +
          isoEngagedBoost +
          driFactor * 0.24 +
          carrier.profile.dribbleBias * 0.14 +
          doctrineFreedom +
          (carrier.profile.isFocalPoint && carrier.profile.focalMode === 'iso_crack' ? 0.14 : 0) +
          stallPressure * 0.06) *
          resolveTrickFlairShare(carrier.profile, atkDoctrine),
        0.05,
        0.88,
      );
  if (nextSimRng(state) > triggerProb) return false;

  let pickRoll = nextSimRng(state) * weightSum;
  let chosen = eligible[0].spec;
  for (let i = 0; i < eligible.length; i += 1) {
    pickRoll -= eligible[i].weight;
    if (pickRoll <= 0) {
      chosen = eligible[i].spec;
      break;
    }
  }

  // Contested duel resolution vs defender DEF, speed (PAC) & strength (PHY)
  // v12.56 + the run so far and the double team (a lone first take-on is unchanged)
  const doubleTeam = onRun ? countDoubleTeamDefenders(carrier, defenders, closestDef.slotIndex) : 0;
  const duelProb = Math.max(
    onRun ? 0.2 : 0.26,
    resolveTakeOnDuelProb({ carrier, defender: closestDef, successBase: chosen.successBase, chainIndex, doubleTeam }),
  );
  const beatDefender = nextSimRng(state) < duelProb;

  // cruyff_turn always cuts inside toward y=0.5; other moves evade away from defender Y
  const lateralSign: -1 | 1 =
    chosen.id === 'cruyff_turn'
      ? carrier.y > 0.5
        ? -1
        : 1
      : closestDef.y >= carrier.y
        ? -1
        : 1;

  const endX = clamp(
    carrier.x + dir * chosen.advanceX,
    0.05,
    0.94,
  );
  const endY = clamp(
    carrier.y + lateralSign * chosen.lateralDelta,
    0.07,
    0.93,
  );

  carrier.skillCooldown = chosen.personalCooldown;
  if (isHome) state.homeSkillTeamCooldown = chosen.teamCooldown;
  else state.awaySkillTeamCooldown = chosen.teamCooldown;

  state.stats.skillMoveAttemptsById[chosen.id] += 1;
  const initialPose: PitchSpriteAction =
    chosen.id === 'cruyff_turn' ? 'power_kick' : chosen.spritePose;
  state.activeSkillMove = {
    id: chosen.id,
    isHome,
    actorIdx: carrier.slotIndex,
    defenderIdx: closestDef.slotIndex,
    progress: 0,
    duration: chosen.duration,
    lateralSign,
    beatDefender,
    startX: carrier.x,
    startY: carrier.y,
    endX,
    endY,
    ballStartX: state.ball.x,
    ballStartY: state.ball.y,
    stage: 'setup',
    spinPhase: 0,
    ballOffsetX: state.ball.x - carrier.x,
    ballOffsetY: state.ball.y - carrier.y,
    spritePose: initialPose,
    fxCue: chosen.fxCue,
    chainIndex,
  };
  setAgentPose(carrier, initialPose, chosen.duration + 0.06, chosen.fxCue);
  triggerPitchCallout(
    state,
    chosen.labelKo,
    carrier.x,
    carrier.y,
    isHome,
    chosen.fxCue,
    1.15,
  );
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = chosen.duration + 0.14;
  return true;
}

/** v12.45 one sampled frame of a skill move's choreography (where the feet want the ball to be). */
interface SkillChoreoFrame {
  stage: 'setup' | 'choreography' | 'exit';
  spinPhase: 0 | 1 | 2 | 3;
  actorX: number;
  actorY: number;
  ballX: number;
  ballY: number;
  ballZ: number;
  pose: PitchSpriteAction;
  cue: PitchFxCueId;
  headingOverride: number | null;
  baseHeading: number;
}

/**
 * v12.45 pure choreography of a skill move at progress `p`: the actor's path and where each touch wants
 * the ball. The ball itself is never placed here: the touch beats aim real foot impulses at these
 * points and the rigid-body integrator carries it between touches.
 */
function resolveSkillChoreography(
  move: ActiveSkillMoveState,
  spec: SkillMoveSpec,
  p: number,
  defender: PlayerAgentState | undefined,
): SkillChoreoFrame {
  const dir = move.isHome ? 1 : -1;
  // 3-Beat Choreography Stages: Setup (0..22%) -> Choreography (22..74%) -> Exit (74..100%)
  const stage: 'setup' | 'choreography' | 'exit' =
    p <= 0.22 ? 'setup' : p <= 0.74 ? 'choreography' : 'exit';
  const s1 = clamp(p / 0.22, 0, 1);
  const s2 = clamp((p - 0.22) / 0.52, 0, 1);
  const s3 = clamp((p - 0.74) / 0.26, 0, 1);
  const spinPhase = (
    stage === 'setup' ? 0 : stage === 'exit' ? 3 : Math.min(3, Math.floor(s2 * 4))
  ) as 0 | 1 | 2 | 3;

  const totalDx = move.endX - move.startX;
  const totalDy = move.endY - move.startY;
  const baseHeading = Math.atan2(totalDy, totalDx);

  let actorTargetX = move.startX;
  let actorTargetY = move.startY;
  let ballTargetX = move.startX + Math.cos(baseHeading) * 0.015;
  let ballTargetY = move.startY + Math.sin(baseHeading) * 0.015;
  let ballZ = 0;
  let poseForBeat: PitchSpriteAction = spec.spritePose;
  // v12.38: every move plays its own dedicated 8f skill_* body (1:1) across setup + signature
  // touch(es) and the first 35% of the exit burst, then hands over to the sprint
  const exitBody = (): PitchSpriteAction => (s3 < SKILL_BODY_EXIT_HOLD ? spec.spritePose : 'sprint');

  // v12.33 authentic 3-beat choreographies (setup -> signature touch(es) -> exit burst).
  // `beatCue` drives the ball FX per beat; `headingOverride` lets a move face away from the path.
  let beatCue: PitchFxCueId = move.fxCue;
  let headingOverride: number | null = null;
  const fwdHeading = dir > 0 ? 0 : Math.PI;
  const lat = move.lateralSign;
  if (move.id === 'marseille_turn') {
    // Touch 1: sole drag-back as the body turns its back to the defender; touch 2: the other sole
    // drags it out to the side while the 8-yaw spin strip completes the 360 degrees
    const R = 0.016;
    if (stage === 'setup') {
      const tA = s1 * 0.1;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * lerp(0.016, 0.002, s1);
      ballTargetY = actorTargetY;
      poseForBeat = 'dribble_run';
    } else if (stage === 'choreography') {
      const tA = 0.1 + s2 * 0.56;
      actorTargetX = lerp(move.startX, move.endX, tA) - dir * Math.sin(s2 * Math.PI) * 0.008;
      actorTargetY = lerp(move.startY, move.endY, tA);
      const phi =
        s2 < 0.55
          ? lat * (Math.PI / 2) * smoothStep01(s2 / 0.4)
          : lat * (Math.PI / 2 - (Math.PI / 4) * smoothStep01((s2 - 0.55) / 0.35));
      ballTargetX = actorTargetX + dir * Math.cos(phi) * R;
      ballTargetY = actorTargetY + Math.sin(phi) * R;
      poseForBeat = 'skill_spin';
      beatCue = 'spin_dust';
    } else {
      const tA = 0.66 + (1 - Math.pow(1 - s3, 2)) * 0.34;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * 0.018;
      ballTargetY = actorTargetY + lat * 0.004;
      poseForBeat = 'sprint';
    }
  } else if (move.id === 'phantom_dribble') {
    // La Croqueta: inside-of-foot to inside-of-foot, two parallel lateral touches, then burst
    const fwdT =
      stage === 'setup' ? s1 * 0.1 : stage === 'choreography' ? 0.1 + s2 * 0.1 : 0.2 + (1 - Math.pow(1 - s3, 2)) * 0.8;
    const latT =
      stage === 'setup' ? 0 : stage === 'choreography' ? 0.76 * smoothStep01((s2 - 0.15) / 0.85) : 0.76 + 0.24 * s3;
    actorTargetX = lerp(move.startX, move.endX, fwdT);
    actorTargetY = move.startY + (move.endY - move.startY) * latT;
    if (stage === 'choreography') {
      const touch1 = smoothStep01(s2 / 0.35);
      const touch2 = smoothStep01((s2 - 0.5) / 0.35);
      ballTargetX = actorTargetX + dir * 0.012;
      ballTargetY = move.startY + lat * (PHANTOM_TOUCH_LATERAL * touch1 + PHANTOM_TOUCH_LATERAL * touch2);
      poseForBeat = 'skill_croqueta';
      beatCue = s2 >= 0.5 ? 'feint_ghost' : 'none';
    } else {
      ballTargetX = actorTargetX + dir * (stage === 'exit' ? 0.018 : 0.014);
      ballTargetY = actorTargetY + (stage === 'exit' ? lat * 0.004 : 0);
      poseForBeat = stage === 'exit' ? exitBody() : 'skill_croqueta';
    }
  } else if (move.id === 'elastico') {
    // Outside of the foot pushes OUT (-lat * 0.036), then the same foot snaps it back IN (+lat * 0.052)
    const smoothP = p * p * (3 - 2 * p);
    actorTargetX = lerp(move.startX, move.endX, smoothP);
    actorTargetY = lerp(move.startY, move.endY, smoothP);
    if (stage === 'setup') {
      ballTargetX = actorTargetX + dir * 0.014;
      ballTargetY = actorTargetY - lat * 0.008 * s1;
      poseForBeat = 'skill_elastico';
    } else if (stage === 'choreography') {
      if (s2 < 0.45) {
        const wOut = Math.sin((s2 / 0.45) * Math.PI * 0.5);
        ballTargetX = actorTargetX + dir * 0.018;
        ballTargetY = actorTargetY - lat * ELASTICO_OUT_LATERAL * wOut;
        beatCue = 'feint_ghost';
      } else {
        const wIn = smoothStep01((s2 - 0.45) / 0.55);
        ballTargetX = actorTargetX + dir * (0.018 + wIn * 0.014);
        ballTargetY = actorTargetY + lat * lerp(-ELASTICO_OUT_LATERAL, ELASTICO_IN_LATERAL, wIn);
        beatCue = 'curve_ribbon';
      }
      poseForBeat = 'skill_elastico';
    } else {
      ballTargetX = actorTargetX + dir * 0.020;
      ballTargetY = actorTargetY + lat * lerp(0.03, 0.005, s3);
      poseForBeat = exitBody();
    }
  } else if (move.id === 'stepover_burst') {
    // Two full stepovers (6-frame strip twice) while the ball rolls, then a long knock-on (+0.055)
    if (stage === 'setup') {
      actorTargetX = lerp(move.startX, move.endX, s1 * 0.14);
      actorTargetY = lerp(move.startY, move.endY, s1 * 0.14);
      ballTargetX = actorTargetX + dir * 0.015;
      ballTargetY = actorTargetY;
      poseForBeat = 'skill_stepover';
    } else if (stage === 'choreography') {
      const actorProg = 0.14 + s2 * 0.34;
      actorTargetX = lerp(move.startX, move.endX, actorProg);
      actorTargetY =
        lerp(move.startY, move.endY, actorProg) +
        (move.allowDuringDirector ? 0 : Math.sin(s2 * Math.PI * 2) * 0.006 * lat);
      const knockBurst = s2 > 0.65 ? ((s2 - 0.65) / 0.35) * STEPOVER_KNOCK_ON : 0.018 * s2;
      ballTargetX = actorTargetX + dir * (0.014 + knockBurst);
      ballTargetY = actorTargetY + lat * 0.008 * Math.sin(s2 * Math.PI);
      poseForBeat = 'skill_stepover';
    } else {
      const burstT = 0.48 + (1 - Math.pow(1 - s3, 2)) * 0.52;
      actorTargetX = lerp(move.startX, move.endX, burstT);
      actorTargetY = lerp(move.startY, move.endY, burstT);
      ballTargetX = actorTargetX + dir * lerp(STEPOVER_KNOCK_ON, 0.018, s3);
      ballTargetY = actorTargetY;
      poseForBeat = exitBody();
    }
  } else if (move.id === 'cruyff_turn') {
    // Beat 1 fake shot (skill_cruyff dummy back-swing) -> Beat 2 inside-heel chop behind the plant foot
    // with a 180-degree facing flip (skill_cruyff, no 360 spin) -> Beat 3 burst away the other way
    const chopHeading = Math.atan2(lat * CRUYFF_CHOP_LATERAL, -dir * CRUYFF_CHOP_BACK);
    if (stage === 'setup') {
      actorTargetX = move.startX + dir * 0.006 * s1;
      actorTargetY = move.startY;
      ballTargetX = actorTargetX + dir * 0.018 * s1;
      ballTargetY = actorTargetY;
      poseForBeat = 'skill_cruyff';
      headingOverride = fwdHeading;
    } else if (stage === 'choreography') {
      const tA = s2 * 0.3;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      const chop = smoothStep01(s2 / 0.5);
      ballTargetX = actorTargetX + dir * lerp(0.018, -CRUYFF_CHOP_BACK, chop);
      ballTargetY = actorTargetY + lat * CRUYFF_CHOP_LATERAL * chop;
      poseForBeat = 'skill_cruyff';
      headingOverride = chop >= 0.5 ? chopHeading : fwdHeading;
      beatCue = chop >= 0.5 ? 'feint_ghost' : 'none';
    } else {
      const burstT = 0.3 + (1 - Math.pow(1 - s3, 2)) * 0.7;
      actorTargetX = lerp(move.startX, move.endX, burstT);
      actorTargetY = lerp(move.startY, move.endY, burstT);
      ballTargetX = actorTargetX + Math.cos(chopHeading) * 0.018;
      ballTargetY = actorTargetY + Math.sin(chopHeading) * 0.018;
      poseForBeat = exitBody();
      headingOverride = chopHeading;
    }
  } else if (move.id === 'nutmeg_poke') {
    // The ball is poked straight through the defender's centre line (+0.068 beyond him) while the
    // attacker loops wide around his hip to collect it on the far side
    const smoothP = p * p * (3 - 2 * p);
    const curveLat = move.allowDuringDirector ? 0 : Math.sin(p * Math.PI) * 0.04 * lat;
    actorTargetX = lerp(move.startX, move.endX, smoothP);
    actorTargetY = lerp(move.startY, move.endY, smoothP) + curveLat;
    const defMidX = defender ? defender.x : lerp(move.startX, move.endX, 0.5);
    const defMidY = defender ? defender.y : move.startY;
    if (stage === 'setup') {
      ballTargetX = actorTargetX + dir * 0.015;
      ballTargetY = actorTargetY;
      poseForBeat = 'skill_nutmeg';
    } else if (stage === 'choreography') {
      const throughT = Math.min(1, s2 * 1.18);
      ballTargetX = lerp(move.startX + dir * 0.015, defMidX + dir * NUTMEG_THROUGH_DEPTH, throughT);
      ballTargetY = lerp(move.startY, defMidY, throughT);
      poseForBeat = 'skill_nutmeg';
      beatCue = 'nutmeg_flash';
    } else {
      ballTargetX = lerp(defMidX + dir * NUTMEG_THROUGH_DEPTH, move.endX + dir * 0.015, s3);
      ballTargetY = lerp(defMidY, move.endY, s3);
      poseForBeat = exitBody();
    }
  } else if (move.id === 'sombrero_flick') {
    // Ball scooped over the defender's head (peak z 0.85) while the player runs round to meet it
    const smoothP = p * p * (3 - 2 * p);
    actorTargetX = lerp(move.startX, move.endX, smoothP);
    actorTargetY =
      lerp(move.startY, move.endY, smoothP) +
      (move.allowDuringDirector ? 0 : Math.sin(p * Math.PI) * 0.014 * lat);
    if (stage === 'setup') {
      ballTargetX = actorTargetX + dir * 0.016;
      ballTargetY = actorTargetY;
      ballZ = s1 * 0.10;
      poseForBeat = 'skill_sombrero';
    } else if (stage === 'choreography') {
      ballTargetX = lerp(move.startX + dir * 0.016, move.endX + dir * 0.014, s2);
      ballTargetY = lerp(move.startY, move.endY, s2);
      ballZ = Math.sin(s2 * Math.PI) * Math.max(SOMBRERO_PEAK_Z, spec.ballLiftZ);
      poseForBeat = 'skill_sombrero';
      beatCue = 'flick_arc';
    } else {
      ballTargetX = actorTargetX + dir * 0.016;
      ballTargetY = actorTargetY;
      ballZ = (1 - s3) * 0.08;
      poseForBeat = exitBody();
    }
  } else if (move.id === 'v_drag') {
    // Sole drags the ball back under the hips, then the inside of the same foot plays it out on a V
    if (stage === 'setup') {
      const tA = s1 * 0.08;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * 0.014;
      ballTargetY = actorTargetY;
    } else if (stage === 'choreography') {
      if (s2 < 0.45) {
        const k = smoothStep01(s2 / 0.45);
        const tA = 0.08 + 0.04 * k;
        actorTargetX = lerp(move.startX, move.endX, tA);
        actorTargetY = lerp(move.startY, move.endY, tA);
        ballTargetX = actorTargetX + dir * lerp(0.014, -0.004, k);
        ballTargetY = actorTargetY - lat * 0.004 * k;
      } else {
        const k = smoothStep01((s2 - 0.45) / 0.55);
        const tA = 0.12 + 0.2 * k;
        actorTargetX = lerp(move.startX, move.endX, tA);
        actorTargetY = lerp(move.startY, move.endY, tA);
        ballTargetX = actorTargetX + dir * lerp(-0.004, 0.016, k);
        ballTargetY = actorTargetY + lat * lerp(-0.004, 0.03, k);
        beatCue = 'feint_ghost';
      }
    } else {
      const tA = 0.32 + (1 - Math.pow(1 - s3, 2)) * 0.68;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * 0.018;
      ballTargetY = actorTargetY + lat * lerp(0.02, 0.004, s3);
      poseForBeat = exitBody();
    }
  } else if (move.id === 'berbatov_turn' || move.id === 'scoop_turn') {
    // Berbatov: the sole rolls the ball across the body as he pivots off the defender's hip.
    // Scoop: the inside of the foot carries it round a half circle as he turns. Both keep the ball
    // on a radius around the planted foot, then push out along the new line.
    const R = move.id === 'berbatov_turn' ? 0.015 : 0.016;
    const sweep = move.id === 'berbatov_turn' ? Math.PI * 0.5 : Math.PI * 0.55;
    if (stage === 'setup') {
      const tA = s1 * 0.06;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * 0.014;
      ballTargetY = actorTargetY;
    } else if (stage === 'choreography') {
      const k = smoothStep01(s2 / 0.7);
      const tA = 0.06 + 0.2 * s2;
      actorTargetX = lerp(move.startX, move.endX, tA) - dir * Math.sin(s2 * Math.PI) * 0.005;
      actorTargetY = lerp(move.startY, move.endY, tA);
      const phi = lat * sweep * k;
      ballTargetX = actorTargetX + dir * Math.cos(phi) * R;
      ballTargetY = actorTargetY + Math.sin(phi) * R;
      if (k >= 0.5) headingOverride = Math.atan2(Math.sin(phi), dir * Math.cos(phi));
      beatCue = s2 >= 0.3 ? 'spin_dust' : 'none';
    } else {
      const tA = 0.26 + (1 - Math.pow(1 - s3, 2)) * 0.74;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + Math.cos(baseHeading) * 0.018;
      ballTargetY = actorTargetY + Math.sin(baseHeading) * 0.018;
      poseForBeat = exitBody();
    }
  } else if (move.id === 'mcgeady_spin') {
    // Sole drag back into a full spin on the standing foot, then out diagonally the other side
    if (stage === 'setup') {
      const tA = s1 * 0.1;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * 0.014;
      ballTargetY = actorTargetY;
    } else if (stage === 'choreography') {
      const tA = 0.1 + 0.12 * s2;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA) + lat * Math.sin(s2 * Math.PI) * 0.004;
      if (s2 < 0.5) {
        const k = smoothStep01(s2 / 0.5);
        ballTargetX = actorTargetX + dir * lerp(0.014, -0.003, k);
        ballTargetY = actorTargetY;
      } else {
        const k = smoothStep01((s2 - 0.5) / 0.5);
        ballTargetX = actorTargetX + dir * lerp(-0.003, 0.012, k);
        ballTargetY = actorTargetY + lat * 0.03 * k;
      }
      beatCue = s2 >= 0.3 ? 'spin_dust' : 'none';
    } else {
      const tA = 0.22 + (1 - Math.pow(1 - s3, 2)) * 0.78;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * 0.016;
      ballTargetY = actorTargetY + lat * lerp(0.016, 0.004, s3);
      poseForBeat = exitBody();
    }
  } else if (move.id === 'ronaldo_chop') {
    // Running at him, the inside of the trailing foot chops the ball behind the standing leg: a hard
    // 90-degree cut, then the burst along the new line
    if (stage === 'setup') {
      actorTargetX = lerp(move.startX, move.endX, s1 * 0.4);
      actorTargetY = move.startY;
      ballTargetX = actorTargetX + dir * 0.016;
      ballTargetY = actorTargetY;
    } else if (stage === 'choreography') {
      const k = smoothStep01(s2 / 0.45);
      actorTargetX = lerp(move.startX, move.endX, 0.4 + 0.1 * s2);
      actorTargetY = move.startY + (move.endY - move.startY) * 0.25 * smoothStep01((s2 - 0.4) / 0.6);
      ballTargetX = actorTargetX + dir * lerp(0.016, -0.002, k);
      ballTargetY = actorTargetY + lat * 0.022 * k;
      beatCue = s2 >= 0.4 ? 'feint_ghost' : 'none';
      headingOverride = k >= 0.5 ? Math.atan2(lat, dir * 0.15) : fwdHeading;
    } else {
      const ease = 1 - Math.pow(1 - s3, 2);
      actorTargetX = lerp(move.startX, move.endX, 0.5 + 0.5 * ease);
      actorTargetY = move.startY + (move.endY - move.startY) * (0.25 + 0.75 * ease);
      ballTargetX = actorTargetX + dir * 0.006;
      ballTargetY = actorTargetY + lat * 0.016;
      poseForBeat = exitBody();
      headingOverride = Math.atan2(lat, dir * 0.4);
    }
  } else if (move.id === 'fake_shot_stop') {
    // Winds up the shot, swings over the ball, the sole stops it as the blocker commits, then out wide
    if (stage === 'setup') {
      const tA = s1 * 0.12;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * 0.016;
      ballTargetY = actorTargetY;
      headingOverride = fwdHeading;
    } else if (stage === 'choreography') {
      const k = smoothStep01((s2 - 0.35) / 0.65);
      const tA = 0.12 + 0.18 * k;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * lerp(0.013, 0.014, k);
      ballTargetY = actorTargetY + lat * 0.03 * k;
      beatCue = s2 < 0.35 ? 'none' : 'feint_ghost';
      headingOverride = s2 < 0.35 ? fwdHeading : null;
    } else {
      const tA = 0.3 + (1 - Math.pow(1 - s3, 2)) * 0.7;
      actorTargetX = lerp(move.startX, move.endX, tA);
      actorTargetY = lerp(move.startY, move.endY, tA);
      ballTargetX = actorTargetX + dir * 0.018;
      ballTargetY = actorTargetY + lat * lerp(0.02, 0.004, s3);
      poseForBeat = exitBody();
    }
  } else {
    // body_feint_drop: a deep shoulder drop and half-step toward the fake side, ball held still,
    // then it explodes the other way
    const smoothP = p * p * (3 - 2 * p);
    actorTargetX = lerp(move.startX, move.endX, smoothP);
    const dropLat = stage === 'setup' ? -lat * 0.012 * s1 : stage === 'choreography' ? -lat * 0.012 * (1 - smoothStep01(s2 / 0.6)) : 0;
    actorTargetY = lerp(move.startY, move.endY, smoothP) + dropLat;
    if (stage === 'setup') {
      ballTargetX = actorTargetX + dir * 0.012;
      ballTargetY = move.startY - lat * 0.010 * s1;
      poseForBeat = 'skill_feint';
    } else if (stage === 'choreography') {
      const pushT = clamp((s2 - 0.30) / 0.70, 0, 1);
      ballTargetX = actorTargetX + dir * lerp(0.008, 0.022, pushT);
      ballTargetY = actorTargetY + lat * lerp(-0.012, 0.034, pushT);
      poseForBeat = 'skill_feint';
    } else {
      ballTargetX = actorTargetX + dir * 0.018;
      ballTargetY = actorTargetY + lat * lerp(0.020, 0.004, s3);
      poseForBeat = exitBody();
    }
  }

  return {
    stage,
    spinPhase,
    actorX: actorTargetX,
    actorY: actorTargetY,
    ballX: ballTargetX,
    ballY: ballTargetY,
    ballZ,
    pose: poseForBeat,
    cue: beatCue,
    headingOverride,
    baseHeading,
  };
}

/**
 * v12.45 the real foot touches of every skill move (progress fractions). The ball is struck only on
 * these beats; between them it rolls / flies on the unified rigid-body integrator.
 */
export const SKILL_TOUCH_BEATS: Record<PitchSkillMoveId, readonly number[]> = {
  marseille_turn: [0, 0.22, 0.5, 0.74],
  phantom_dribble: [0, 0.22, 0.48, 0.74],
  elastico: [0, 0.22, 0.454, 0.74],
  stepover_burst: [0, 0.22, 0.558, 0.74],
  cruyff_turn: [0, 0.22, 0.48, 0.74],
  nutmeg_poke: [0, 0.22],
  sombrero_flick: [0, 0.14, 0.92],
  body_feint_drop: [0, 0.376, 0.74],
  v_drag: [0, 0.22, 0.47, 0.74],
  berbatov_turn: [0, 0.22, 0.5, 0.74],
  mcgeady_spin: [0, 0.22, 0.48, 0.74],
  ronaldo_chop: [0, 0.22, 0.46, 0.74],
  scoop_turn: [0, 0.22, 0.52, 0.74],
  fake_shot_stop: [0, 0.3, 0.55, 0.74],
};
/** v12.45 a lofted touch: beat index + the apex it is scooped to (the flight time follows from g). */
export const SKILL_AIR_TOUCHES: Partial<Record<PitchSkillMoveId, { beatIdx: number; apexZ: number }>> = {
  sombrero_flick: { beatIdx: 1, apexZ: SOMBRERO_PEAK_Z },
};
/** A skill touch only lands when the ball is this close to the actor and low enough for a foot. */
export const SKILL_TOUCH_REACH = 0.062;
export const SKILL_TOUCH_MAX_Z = 0.12;
export const SKILL_TOUCH_MAX_DELTA_V = 0.95;
/** The exit touch is weighted to roll this much longer than the move (the burst runs onto it). */
export const SKILL_EXIT_CARRY_SEC = 0.16;
/** v12.52 after the last touch the dribbler stays at least this far behind his ball along the move (m). */
export const SKILL_EXIT_BALL_TRAIL_M = 0.5;
/** v12.52 a skill touch leaves at most this much faster than the dribbler's own run (m/s, any direction). */
export const SKILL_TOUCH_MAX_PUSH_MS = 8.5;
/** v12.52 a skill-move touch is aimed no closer to a line than this (1.3 m / 0.8 m inside). */
export const SKILL_TOUCH_LINE_MIN = 0.012;
/** Failed duel: the tackle foot wins the ball once it rolls within this of the foot (v12.52 superseded by TACKLE_CUSHION_REACH_M). */
export const FAILED_DUEL_CONTACT_REACH = 0.018;
/** v12.52 a failed duel's tackler lunges on at most this long (s) when the clock ends with the ball out of reach. */
export const FAILED_DUEL_OVERTIME_SEC = 0.45;

/**
 * v12.45 strike one choreography beat: the foot plays the ball so that, under the same drag / gravity
 * the integrator applies, it arrives at the choreography point of the next beat. Returns whether
 * the foot reached it.
 */
function applySkillTouchBeat(
  state: PitchSimState,
  move: ActiveSkillMoveState,
  spec: SkillMoveSpec,
  actor: PlayerAgentState,
  defender: PlayerAgentState | undefined,
  beatIdx: number,
  pNow: number,
  durationSec: number,
): boolean {
  const b = state.ball;
  if (Math.hypot(b.x - actor.x, b.y - actor.y) > SKILL_TOUCH_REACH || b.z > SKILL_TOUCH_MAX_Z) {
    return false;
  }
  const dir = move.isHome ? 1 : -1;
  const beats = SKILL_TOUCH_BEATS[move.id];
  const air = SKILL_AIR_TOUCHES[move.id];
  const lofted =
    air !== undefined && air.beatIdx === beatIdx && (move.beatDefender || Boolean(move.allowDuringDirector));
  let vz = 0;
  let flightT: number;
  let pNext: number;
  if (lofted) {
    vz = Math.sqrt(2 * BALL_GRAVITY * air.apexZ);
    flightT = (2 * vz) / BALL_GRAVITY;
    pNext = Math.min(1, pNow + flightT / durationSec);
  } else {
    const last = beatIdx + 1 >= beats.length;
    pNext = last ? 1 : beats[beatIdx + 1];
    flightT = Math.max(1 / 60, (pNext - pNow) * durationSec) + (last ? SKILL_EXIT_CARRY_SEC : 0);
  }
  const aim = resolveSkillChoreography(move, spec, pNext, defender);
  let tx = aim.ballX;
  let ty = aim.ballY;
  if (!move.beatDefender && defender && isRealDuelSkillMove(move)) {
    // the defender has read it: the touch runs into the tackle foot's line
    const blockNext = smoothStep01((pNext - 0.34) / 0.5);
    if (blockNext > 0) {
      tx = lerp(tx, defender.x - dir * FAILED_DUEL_FOOT_OFFSET, blockNext);
      ty = lerp(ty, defender.y, blockNext);
    }
  }
  // v12.69 the last touch of a move that beat his man is knocked on into his run (not left to die at
  // the end point, which made him check his stride onto it)
  if (!lofted && move.beatDefender && beatIdx + 1 >= beats.length) {
    const { ux, uy } = resolveSkillExitDirM(move);
    const knockM = clamp(resolveAgentOwnTopSpeedMs(actor) * SKILL_EXIT_KNOCK_SEC, 1.2, 2.6);
    tx += (ux * knockM) / PITCH_LENGTH_M;
    ty += (uy * knockM) / PITCH_WIDTH_M;
  }
  // v12.52 the dribbler aims his touches to stay on the pitch (just inside the lines, not 2.6 m in)
  tx = clamp(tx, SKILL_TOUCH_LINE_MIN, 1 - SKILL_TOUCH_LINE_MIN);
  ty = clamp(ty, SKILL_TOUCH_LINE_MIN, 1 - SKILL_TOUCH_LINE_MIN);
  const kDrag = lofted ? AIR_DRAG : GRASS_DRAG;
  const inv = kDrag / (1 - Math.exp(-kDrag * flightT));
  const reqVx = (tx - b.x) * inv;
  const reqVy = (ty - b.y) * inv;
  // the foot plays it so the ball LEAVES at the required pace: push = required - unabsorbed residual
  const absorb = resolveFootTouchAbsorb(actor);
  // the push cap is in metres, the same across the pitch as along it (a sideways snap is not weaker)
  const reqN = Math.hypot(reqVx, reqVy);
  const metresPerUnit = reqN > 1e-9 ? Math.hypot(reqVx * PITCH_LENGTH_M, reqVy * PITCH_WIDTH_M) / reqN : PITCH_LENGTH_M;
  const pushCap = SKILL_TOUCH_MAX_PUSH_MS / metresPerUnit;
  applyFootBallImpulse(b, {
    vx: reqVx - (b.vx - actor.vx) * (1 - absorb),
    vy: reqVy - (b.vy - actor.vy) * (1 - absorb),
    absorb,
    footVx: actor.vx,
    footVy: actor.vy,
    // v12.52 a skill touch is a push past the man, never a 30-50 m/s rocket off the instep
    maxSpeed: Math.min(SKILL_BALL_MAX_SPEED, pushCap) + Math.hypot(actor.vx, actor.vy),
    maxDeltaV: SKILL_TOUCH_MAX_DELTA_V,
    vz: lofted ? vz : 0,
  });
  if (!lofted && b.z <= 0.05) b.z = 0;
  return true;
}

/** v15.5 how long a keeper taken round stays on the grass (s). */
export const KEEPER_ROUNDED_DOWN_SEC = 1.7;
/** ... the last of it on the way up again (s). */
export const KEEPER_ROUNDED_GETUP_SEC = 0.36;

/**
 * v15.5 the body of a keeper being taken round: the dive plays out, he lies there beaten, then gets up off
 * his hands. The move (or the shot into the empty net) steps him in place of his own reading of the play,
 * so his strip has to be run here or he stands frozen in its first frame.
 */
export function stepRoundedKeeperBody(state: Pick<PitchSimState, 'simTime'>, gk: PlayerAgentState, dt: number): void {
  gk.spriteActionLockTimer = Math.max(0, gk.spriteActionLockTimer - dt);
  gk.spriteAnimTimer += dt * computeAgentAnimTimerRate(gk.spriteAction, 0);
  const left = (gk.gkBeatenUntil ?? -1) - state.simTime;
  if (left <= 0) return;
  gk.vx *= 0.7;
  gk.vy *= 0.7;
  if (left <= KEEPER_ROUNDED_GETUP_SEC && gk.spriteAction === 'gk_dive') {
    setAgentPose(gk, 'gk_low_collapse_save', left, 'none');
    // the strip ends on its get-up frame
    gk.spriteAnimTimer = 0.5 * KEEPER_STRIP_TIMER_RATE;
  }
}

export function stepActiveSkillMove(state: PitchSimState, dt: number) {
  const move = state.activeSkillMove;
  if (!move) return;

  const teamAgents = move.isHome ? state.homeAgents : state.awayAgents;
  const oppAgents = move.isHome ? state.awayAgents : state.homeAgents;
  const actor = teamAgents[move.actorIdx];
  if (!actor || (state.director && !move.allowDuringDirector)) {
    state.activeSkillMove = null;
    return;
  }
  // v13.0 the move is over the moment the ball has left him (struck out of the trick, taken off him): the
  // trick used to go on rolling a ball the flight was already carrying, and it flew at twice its speed
  if (state.ball.ownerIdx !== move.actorIdx || state.ball.ownerTeamIsHome !== move.isHome) {
    state.activeSkillMove = null;
    return;
  }

  const spec = SKILL_MOVE_CATALOG[move.id];
  const prevP = move.progress;
  const durationSec = Math.max(0.24, move.duration);
  move.progress = Math.min(1, move.progress + dt / durationSec);
  const dir = move.isHome ? 1 : -1;
  const defender =
    move.defenderIdx !== null ? oppAgents[move.defenderIdx] : undefined;
  // v12.52 the duel he won is only over once his tackle can reach the ball (metres): a short overtime
  // lunge instead of a tackle 2-3 m from it
  if (
    move.progress >= 1 &&
    !move.beatDefender &&
    defender &&
    isRealDuelSkillMove(move) &&
    bodyGapM(defender, state.ball.x, state.ball.y) > TACKLE_CUSHION_REACH_M &&
    (move.duelOvertime ?? 0) < FAILED_DUEL_OVERTIME_SEC
  ) {
    move.duelOvertime = (move.duelOvertime ?? 0) + dt;
    move.progress = 0.999;
  }
  const p = move.progress;

  const frame = resolveSkillChoreography(move, spec, p, defender);
  move.stage = frame.stage;
  move.spinPhase = frame.spinPhase;
  let actorTargetX = frame.actorX;
  let actorTargetY = frame.actorY;
  const poseForBeat = frame.pose;
  const failedDuel = !move.beatDefender && Boolean(defender) && isRealDuelSkillMove(move);

  // Failed duel: the defender reads the move and steps across the ball's path (short lunge capped at a
  // real stride speed); the touches are aimed into his foot and the ball runs into it physically
  if (failedDuel && defender) {
    const block = smoothStep01((p - 0.34) / 0.5);
    if (block > 0) {
      const toBallX = state.ball.x - defender.x;
      const toBallY = state.ball.y - defender.y;
      const toBallD = Math.hypot(toBallX, toBallY);
      const lunge = Math.min(toBallD, FAILED_DUEL_LUNGE_SPEED * dt * block);
      defender.prevX = defender.x;
      defender.prevY = defender.y;
      if (toBallD > 1e-6) {
        defender.x = clamp(defender.x + (toBallX / toBallD) * lunge, 0.03, 0.97);
        defender.y = clamp(defender.y + (toBallY / toBallD) * lunge, 0.04, 0.96);
      }
      defender.vx = (defender.x - defender.prevX) / Math.max(1e-4, dt);
      defender.vy = (defender.y - defender.prevY) / Math.max(1e-4, dt);
      const footX = defender.x - dir * FAILED_DUEL_FOOT_OFFSET;
      const footY = defender.y;
      actorTargetX = lerp(actorTargetX, footX - dir * 0.02, block * 0.75);
      actorTargetY = lerp(actorTargetY, footY, block * 0.6);
    }
  }

  // v12.52 once the last touch is played he runs onto that ball: his loop never carries him past it
  // along the move (a short push no longer leaves him metres beyond his own ball)
  const touchBeats = SKILL_TOUCH_BEATS[move.id];
  if (!failedDuel && (move.touchBeatIdx ?? -1) >= touchBeats.length - 1) {
    const ux = Math.cos(frame.baseHeading);
    const uy = Math.sin(frame.baseHeading);
    const alongOf = (x: number, y: number) =>
      (x - move.startX) * PITCH_LENGTH_M * ux + (y - move.startY) * PITCH_WIDTH_M * uy;
    const excessM = alongOf(actorTargetX, actorTargetY) - (alongOf(state.ball.x, state.ball.y) - SKILL_EXIT_BALL_TRAIL_M);
    if (excessM > 0) {
      actorTargetX -= (ux * excessM) / PITCH_LENGTH_M;
      actorTargetY -= (uy * excessM) / PITCH_WIDTH_M;
    }
  }

  actor.prevX = actor.x;
  actor.prevY = actor.y;
  {
    const tx = clamp(actorTargetX, 0.04, 0.96);
    const ty = clamp(actorTargetY, 0.05, 0.95);
    const stepM = Math.hypot((tx - actor.x) * PITCH_LENGTH_M, (ty - actor.y) * PITCH_WIDTH_M);
    const maxStepM =
      Math.min(SKILL_ACTOR_MAX_SPEED_MS, resolveAgentOwnTopSpeedMs(actor) * SKILL_ACTOR_OWN_TOP_MARGIN) * dt;
    const k = stepM > maxStepM ? maxStepM / stepM : 1;
    actor.x += (tx - actor.x) * k;
    actor.y += (ty - actor.y) * k;
  }
  actor.vx = (actor.x - actor.prevX) / Math.max(1e-4, dt);
  actor.vy = (actor.y - actor.prevY) / Math.max(1e-4, dt);
  actor.heading = frame.headingOverride ?? frame.baseHeading;
  actor.facingAngle = actor.heading;
  if (Math.abs(Math.cos(actor.facingAngle)) > 0.309) {
    actor.facingRight = Math.cos(actor.facingAngle) > 0;
  }
  move.spritePose = poseForBeat;
  setAgentPose(actor, poseForBeat, 0.08, move.fxCue);
  actor.spriteAnimTimer += dt * (poseForBeat === 'skill_spin' ? 6.5 : 8.2);

  // v12.45 real foot touches: only on a beat does the foot strike the ball; between beats it rolls,
  // flies and bounces on the unified rigid-body integrator (no per-tick coordinate dragging)
  const b = state.ball;
  b.prevX = b.x;
  b.prevY = b.y;
  b.prevZ = b.z;
  const beats = SKILL_TOUCH_BEATS[move.id];
  const lastStruck = move.touchBeatIdx ?? -1;
  for (let i = beats.length - 1; i > lastStruck; i -= 1) {
    if (beats[i] <= p + 1e-9) {
      move.touchBeatIdx = i;
      applySkillTouchBeat(state, move, spec, actor, defender, i, prevP, durationSec);
      break;
    }
  }
  integrateRigidBall(b, dt, 0, 0, true);
  // v12.52 no invisible wall: a touch that still runs over the line is out (the referee restarts);
  // only a highlight that has used up its hand-backs keeps its ball framed.
  if (isDirectorCueFramed(state)) {
    if (b.x < 0.025 || b.x > 0.975) {
      b.x = clamp(b.x, 0.025, 0.975);
      b.vx = 0;
    }
    if (b.y < 0.035 || b.y > 0.965) {
      b.y = clamp(b.y, 0.035, 0.965);
      b.vy = 0;
    }
  }
  b.touchTimer = 0;
  b.fxCue = frame.cue;
  b.trail = [];
  advanceBallSpin(b);
  move.ballOffsetX = b.x - actor.x;
  move.ballOffsetY = b.y - actor.y;
  // The skill moved the ball this tick: the owned-ball step must not move it again on the tick the
  // move ends (that was a one-tick double step)
  state.skillBallSteppedAt = state.simTime;

  // Failed duel: the moment the ball rolls into the tackle foot, the defender has it (no waiting out
  // the clock while the ball sits on his boot)
  // v12.52 in metres, inside his slide (the normalized foot check fired up to 2.8 m from his body)
  if (failedDuel && defender && p >= 0.34 && b.z <= 0.14 && bodyGapM(defender, b.x, b.y) <= TACKLE_CUSHION_REACH_M) {
    move.progress = 1;
  }

  // v12.33 wrong-footed defender: bites on the fake (1-2 steps toward -lateralSign), then plants
  // and brakes (dust + skid in the renderer) while the attacker goes the other way
  if (move.beatDefender && defender && p >= 0.42 && prevP < 0.42) {
    defender.wrongFootedTimer = Math.max(defender.wrongFootedTimer, spec.wrongFootSec ?? WRONG_FOOTED_TIMER_SEC);
    defender.wrongFootedSign = (-move.lateralSign) as -1 | 1;
    defender.touchCooldown = Math.max(defender.touchCooldown, 0.72);
    defender.vx *= 0.35;
    defender.vy = lerp(defender.vy, -move.lateralSign * 0.07, 0.6);
    if (move.keeperRound) {
      // v15.5 the keeper has gone down for it and the ball is not there any more
      defender.gkBeatenUntil = state.simTime + KEEPER_ROUNDED_DOWN_SEC;
      state.stats.keeperRoundsWon = (state.stats.keeperRoundsWon ?? 0) + 1;
      defender.vx = 0;
      setAgentPose(defender, 'gk_dive', KEEPER_ROUNDED_DOWN_SEC, 'none');
    }
    // v12.58 he is still on him as he goes past: the one moment a trip / grab can be a real contact
    if (isRealDuelSkillMove(move) && !move.keeperRound) {
      state.takeOnBeatMoment = { isHome: move.isHome, actorIdx: move.actorIdx, defenderIdx: defender.slotIndex };
    }
  }

  if (move.progress >= 1) {
    // Keep height continuous: the owned-ball integrator settles it with gravity (no 1-frame drop)
    b.fxCue = 'none';
    b.dribbleControlAngle = Math.atan2(b.y - actor.y, b.x - actor.x);
    actor.carrierPhase = 'carry_space';

    // v12.56 the engine reads how the take-on went (a foul by the beaten man, the run going on)
    if (defender && isRealDuelSkillMove(move)) {
      state.takeOnResult = {
        isHome: move.isHome,
        actorIdx: move.actorIdx,
        defenderIdx: defender.slotIndex,
        beat: move.beatDefender,
        live: Boolean(move.liveDuel),
        at: state.simTime,
      };
    }
    if (move.allowDuringDirector && !move.liveDuel) {
      state.activeSkillMove = null;
      return;
    }

    if (move.beatDefender) {
      state.stats.skillMoveSuccessById[move.id] += 1;
      state.stats.dribbles += 1;
      state.stallPassCount = 0;
      state.possessionStallTime = 0;
      // v12.69 he runs on out of the move: the target is a run ahead (not 5.8 m, where the arrive
      // brake bit at once) and his exit pace is held, then eased off, by the steering
      const ownTopMs = resolveAgentOwnTopSpeedMs(actor);
      const exitSpeedMs = Math.hypot(actor.vx * PITCH_LENGTH_M, actor.vy * PITCH_WIDTH_M);
      const { ux, uy } = resolveSkillExitDirM(move);
      const aheadM = clamp(ownTopMs * SKILL_EXIT_AHEAD_SEC, 6, 15);
      actor.targetX = clamp(actor.x + (ux * aheadM) / PITCH_LENGTH_M, 0.06, 0.94);
      actor.targetY = clamp(actor.y + (uy * aheadM) / PITCH_WIDTH_M, 0.08, 0.92);
      actor.skillExitTimer = SKILL_EXIT_BURST_SEC;
      actor.skillExitSpeedMs = Math.min(ownTopMs, Math.max(exitSpeedMs, ownTopMs * SKILL_EXIT_MIN_TOP_SHARE));
      if (defender) {
        defender.touchCooldown = 0.78;
        defender.wrongFootedTimer = Math.max(defender.wrongFootedTimer, WRONG_FOOTED_BRAKE_AT);
        defender.vx *= 0.25;
        defender.vy *= 0.25;
      }
      state.tacticalLabel = '하프스페이스 침투';
      state.tacticalLabelTeamIsHome = move.isHome;
    } else if (defender && move.keeperRound) {
      // v15.5 he read it: the ball is smothered at the striker's feet
      catchBallInKeeperHands(state, defender, !move.isHome, 'gk_low_collapse_save', 0.5);
      state.possessionIsHome = !move.isHome;
      state.lastPasserIsHome = null;
      state.lastPasserIdx = null;
      state.stats.keeperRoundsLost = (state.stats.keeperRoundsLost ?? 0) + 1;
    } else if (defender) {
      // Failed skill duel -> the tackle foot meets the ball WHERE IT IS: cushion if it is within reach,
      // otherwise a short physical deflection in the tackle direction (no midpoint jump, no suction)
      setAgentPose(defender, 'slide_tackle', 0.32, 'none');
      resolveTackleContact(b, defender, !move.isHome);
      dressTackleBody(state, defender, actor, b.ownerTeamIsHome === !move.isHome && b.ownerIdx === defender.slotIndex);
      state.possessionIsHome = !move.isHome;
      state.lastPasserIsHome = null;
      state.lastPasserIdx = null;
      state.carrierHoldTimer = 0;
      state.carrierDecisionDelay = 0.28;
      state.stats.interceptions += 1;
      if (move.isHome) {
        state.homeGegenpressTimer = resolveCounterPressWindowSec(state.homeDoctrine);
      } else {
        state.awayGegenpressTimer = resolveCounterPressWindowSec(state.awayDoctrine);
      }
    }
    state.activeSkillMove = null;
  }
}

// ============================================================================
// Data-Driven Registry #2: 8+1 Shot Style Catalog + 2.5D Ballistic Solver
// ============================================================================

export interface ShotStyleSpec {
  id: PitchShotStyleId;
  minSho: number;
  minPas: number;
  minAer: number;
  minDri: number;
  minDepth: number;
  maxDepth: number;
  spritePose: PitchSpriteAction;
  fxCue: PitchFxCueId;
  spinZMag: number;
  spinY: number;
  wobbleAmp: number;
  preferredMaxArcZ: number;
  baseSpeed: number;
  grassDragOverride?: number;
}

export const SHOT_STYLE_CATALOG: Record<PitchShotStyleId, ShotStyleSpec> = {
  finesse_curler: {
    id: 'finesse_curler',
    minSho: 60,
    minPas: 0,
    minAer: 0,
    minDri: 0,
    minDepth: 0.66,
    maxDepth: 0.97,
    spritePose: 'power_kick',
    fxCue: 'curve_ribbon',
    spinZMag: 7.4,
    spinY: 1.4,
    wobbleAmp: 0,
    preferredMaxArcZ: 0.42,
    baseSpeed: 0.94,
  },
  trivela_curler: {
    id: 'trivela_curler',
    minSho: 82,
    minPas: 82,
    minAer: 0,
    minDri: 0,
    minDepth: 0.68,
    maxDepth: 0.93,
    spritePose: 'power_kick',
    fxCue: 'curve_ribbon',
    spinZMag: -7.8,
    spinY: 1.1,
    wobbleAmp: 0,
    preferredMaxArcZ: 0.44,
    baseSpeed: 0.96,
  },
  power_drive: {
    id: 'power_drive',
    minSho: 58,
    minPas: 0,
    minAer: 0,
    minDri: 0,
    minDepth: 0.64,
    maxDepth: 0.97,
    spritePose: 'power_kick',
    fxCue: 'power_streak',
    spinZMag: 0.4,
    spinY: -2.2,
    wobbleAmp: 0,
    preferredMaxArcZ: 0.22,
    baseSpeed: 1.18,
  },
  knuckleball: {
    id: 'knuckleball',
    minSho: 85,
    minPas: 0,
    minAer: 0,
    minDri: 0,
    minDepth: 0.66,
    maxDepth: 0.80,
    spritePose: 'power_kick',
    fxCue: 'knuckle_wake',
    spinZMag: 0,
    spinY: -3.4,
    wobbleAmp: 0.012,
    preferredMaxArcZ: 0.56,
    baseSpeed: 1.04,
  },
  chip_lob: {
    id: 'chip_lob',
    minSho: 72,
    minPas: 0,
    minAer: 0,
    minDri: 0,
    minDepth: 0.74,
    maxDepth: 0.94,
    spritePose: 'power_kick',
    fxCue: 'flick_arc',
    spinZMag: 0,
    spinY: 4.2,
    wobbleAmp: 0,
    preferredMaxArcZ: 0.76,
    baseSpeed: 0.62,
  },
  low_driven: {
    id: 'low_driven',
    minSho: 62,
    minPas: 0,
    minAer: 0,
    minDri: 0,
    minDepth: 0.74,
    maxDepth: 0.98,
    spritePose: 'power_kick',
    fxCue: 'power_streak',
    spinZMag: 0.6,
    spinY: -1.6,
    wobbleAmp: 0,
    preferredMaxArcZ: 0.045,
    baseSpeed: 1.24,
    grassDragOverride: LOW_DRIVEN_GRASS_DRAG,
  },
  first_time_volley: {
    id: 'first_time_volley',
    minSho: 72,
    minPas: 0,
    minAer: 0,
    minDri: 0,
    minDepth: 0.76,
    maxDepth: 0.97,
    spritePose: 'volley_kick',
    fxCue: 'volley_spark',
    spinZMag: 1.4,
    spinY: -2.6,
    wobbleAmp: 0,
    preferredMaxArcZ: 0.26,
    baseSpeed: 1.16,
  },
  power_header: {
    id: 'power_header',
    minSho: 50,
    minPas: 0,
    minAer: 82,
    minDri: 0,
    minDepth: 0.78,
    maxDepth: 0.98,
    spritePose: 'header_jump',
    fxCue: 'header_shock',
    spinZMag: 0.5,
    spinY: -2.8,
    wobbleAmp: 0,
    preferredMaxArcZ: 0.28,
    baseSpeed: 1.05,
  },
  gk_round_dribble: {
    id: 'gk_round_dribble',
    minSho: 65,
    minPas: 0,
    minAer: 0,
    minDri: 85,
    minDepth: 0.80,
    maxDepth: 0.97,
    spritePose: 'skill_feint',
    fxCue: 'feint_ghost',
    spinZMag: 0,
    spinY: 0,
    wobbleAmp: 0,
    preferredMaxArcZ: 0.05,
    baseSpeed: 0.68,
    grassDragOverride: LOW_DRIVEN_GRASS_DRAG,
  },
};

export function resolveShotFlightDuration(
  shotStyle: PitchShotStyleId,
  dist: number,
  isPointBlank = false,
): number {
  if (shotStyle === 'chip_lob') {
    return clamp(0.60 + dist * 0.72, 0.65, 0.82);
  }
  if (shotStyle === 'gk_round_dribble') {
    return clamp(0.46 + dist * 0.52, 0.48, 0.62);
  }
  if (
    shotStyle === 'finesse_curler' ||
    shotStyle === 'trivela_curler' ||
    shotStyle === 'knuckleball'
  ) {
    return isPointBlank ? 0.48 : clamp(0.44 + dist * 0.64, 0.48, 0.64);
  }
  return isPointBlank ? 0.36 : clamp(0.32 + dist * 0.58, 0.36, 0.50);
}

/**
 * v12.58 0..1 how readily a man goes for a signature strike that needs `attr`: a logistic curve that is
 * ~0.73 at the catalog minimum, ~0.27 eight points under it and ~0.95 eight over (never a cut-off).
 */
export function resolveShotStyleWillingness(attr: number, min: number): number {
  return 1 / (1 + Math.exp(-(attr - (min - 4)) / 4));
}

export function selectShotStyle(params: {
  state: PitchSimState;
  shooter: PlayerAgentState;
  origin: SimVec2;
  defGk?: PlayerAgentState;
  isAerialCross?: boolean;
  isCutback?: boolean;
  isDirectFk?: boolean;
  isBreakaway1v1?: boolean;
  allowGkRound?: boolean;
}): PitchShotStyleId {
  const {
    state,
    shooter,
    origin,
    defGk,
    isAerialCross = false,
    isCutback = false,
    isDirectFk = false,
    isBreakaway1v1 = false,
    allowGkRound = false,
  } = params;

  const a = shooter.profile.attrs;
  const depth = getAttackDepth(shooter.isHome, origin.x);
  const lateral = Math.abs(origin.y - 0.5);
  const distToGk = defGk
    ? Math.hypot(defGk.x - origin.x, defGk.y - origin.y)
    : 0.22;

  // v12.58 no attribute cut-offs: each signature strike is chosen on a willingness curve of the attribute
  // it needs (the catalog minimum is where he goes for it about three times in four)
  const C = SHOT_STYLE_CATALOG;
  if (isAerialCross) {
    if (nextSimRng(state) < 0.86 * resolveShotStyleWillingness(a.aer, C.power_header.minAer)) {
      return 'power_header';
    }
    if (nextSimRng(state) < resolveShotStyleWillingness(a.sho, C.first_time_volley.minSho)) {
      return 'first_time_volley';
    }
  }

  // v12.37: a first-time volley needs a ball that is really in the air (a rolling cutback is a side-foot)
  if (
    isCutback &&
    state.ball.z >= VOLLEY_STRIKE_MIN_Z &&
    nextSimRng(state) < 0.55 * resolveShotStyleWillingness(a.sho, C.first_time_volley.minSho)
  ) {
    return 'first_time_volley';
  }
  // v12.37: a curler needs room to bend (not from the byline, not from out by the touchline)
  const curlerSpot = isFinesseCurlerSpot(origin.x, origin.y, shooter.isHome);

  if (
    allowGkRound &&
    isBreakaway1v1 &&
    depth >= 0.83 &&
    distToGk <= 0.15 &&
    nextSimRng(state) < 0.52 * resolveShotStyleWillingness(a.dri, C.gk_round_dribble.minDri)
  ) {
    return 'gk_round_dribble';
  }

  // Long-range specialty selection (22m+: depth 0.66..0.79)
  if ((isDirectFk || depth <= 0.79) && depth >= 0.66) {
    if (nextSimRng(state) < 0.46 * resolveShotStyleWillingness(a.sho, C.knuckleball.minSho)) {
      return 'knuckleball';
    }
    if (
      lateral > 0.10 &&
      nextSimRng(state) <
        0.44 *
          resolveShotStyleWillingness(a.sho, C.trivela_curler.minSho) *
          resolveShotStyleWillingness(a.pas, C.trivela_curler.minPas)
    ) {
      return 'trivela_curler';
    }
    if (lateral > 0.12 && curlerSpot && nextSimRng(state) < 0.55) {
      return 'finesse_curler';
    }
    return 'power_drive';
  }

  // Advancing GK check -> chip lob
  if (distToGk > 0.095 && distToGk < 0.20 && depth >= 0.75 && depth <= 0.90) {
    const gkDepthFromGoal = shooter.isHome ? 1 - (defGk?.x ?? 0.96) : defGk?.x ?? 0.04;
    if (gkDepthFromGoal > 0.065 && nextSimRng(state) < 0.52 * resolveShotStyleWillingness(a.sho, 74)) {
      return 'chip_lob';
    }
  }

  // Poacher / line-breaker crisp low driven finish inside box
  if (
    depth >= 0.80 &&
    (shooter.profile.assignedRole === 'line_breaker_st' ||
      shooter.profile.playstyles.includes('poacher')) &&
    nextSimRng(state) < 0.52
  ) {
    return 'low_driven';
  }

  // Wide edge / half-space trivela or finesse curler
  if (lateral > 0.11 && depth >= 0.70) {
    if (nextSimRng(state) < 0.42 * resolveShotStyleWillingness(a.sho, 82) * resolveShotStyleWillingness(a.pas, 82)) {
      return 'trivela_curler';
    }
    // v12.59 a man who has come inside onto his foot bends it far post more often (continuous)
    if (curlerSpot && nextSimRng(state) < 0.62 + 0.24 * resolveCutInCurlerLean(shooter)) {
      return 'finesse_curler';
    }
  }

  return nextSimRng(state) < 0.35 ? 'low_driven' : 'power_drive';
}

export interface BallStepKinematics {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

/**
 * v13.0 how often a knuckle ball changes its mind on the way (half waves): one wander out, one back across,
 * one home, about 0.8 m of it. It used to snake 1.6 m either side five times over, at up to 40 m/s sideways.
 */
export const KNUCKLE_HALF_WAVES = 3;

/**
 * v13.0 the way square across a shot's line, for a swerve given in pitch heights: square on the grass
 * (metres), not on the 0..1 square - a slanting shot used to be sped up and dragged backwards by its wobble.
 */
export function resolveShotAcross(dx: number, dy: number): { x: number; y: number } {
  const mx = dx * PITCH_LENGTH_M;
  const my = dy * PITCH_WIDTH_M;
  const d = Math.max(1e-6, Math.hypot(mx, my));
  return { x: ((-my / d) * PITCH_WIDTH_M) / PITCH_LENGTH_M, y: mx / d };
}

function knuckleWaveDeriv(progress: number, amp: number, duration: number): number {
  if (amp <= 0 || duration <= 0) return 0;
  // W(u) = amp * sin(pi*u) * sin(n*pi*u) vanishes cleanly at u=0 and u=1 -> zero net endpoint error!
  const u = clamp(progress, 0, 1);
  const n = KNUCKLE_HALF_WAVES;
  const dWdu =
    Math.PI * Math.cos(Math.PI * u) * Math.sin(n * Math.PI * u) +
    n * Math.PI * Math.sin(Math.PI * u) * Math.cos(n * Math.PI * u);
  return (amp * dWdu) / duration;
}

/**
 * v12.45 the forces on the ball for one rigid-body substep. Every moving ball - a carried ball between
 * touches, a skill touch in flight, a pass, a cross, a loose ball, a contested ball and a struck shot -
 * goes through `stepUnifiedRigidBall` with one of these (a mutable scratch is reused on hot loops).
 */
export interface RigidBallForces {
  /** Side-spin (rad/s): Magnus lateral curve while airborne. */
  spinZ: number;
  /** Top / back-spin (rad/s): Magnus lift (+) or dip (-) while airborne. */
  spinY: number;
  /**
   * v12.50 the carrier's own ball between two touches: his close control (soft touches, the sole)
   * keeps the old firm grass brake. Every free ball rolls on the real metre model (pitchBallRoll).
   */
  carry?: boolean;
  /** Struck shot: guided aerodynamics (RK2 Magnus, knuckle wake, low-driven skid). null = free ball. */
  shot: {
    u: number;
    duration: number;
    wobbleAmp: number;
    style: PitchShotStyleId | null;
    perpX: number;
    perpY: number;
  } | null;
}

/**
 * v12.45 THE ball integrator (h <= 1/60s): inertia + gravity + air drag / grass rolling friction +
 * Magnus side curve and lift + restitution bounce with turf grip. Exact for the drag and the parabola,
 * so coarse and fine steps land on the same point (1x / 2x / 4x determinism). Nothing else may move
 * the ball between two contacts: feet and bodies only change its velocity (applyFootBallImpulse,
 * resolvePassiveBodyBallCollision).
 */
export function stepUnifiedRigidBall(k: BallStepKinematics, h: number, f: RigidBallForces): void {
  const shot = f.shot;
  if (shot) {
    const shotStyle = shot.style;
    const spinZ = f.spinZ;
    const dragCoeff =
      k.z <= 0.002
        ? shotStyle === 'low_driven' || shotStyle === 'gk_round_dribble'
          ? LOW_DRIVEN_GRASS_DRAG
          : GRASS_DRAG
        : AIR_DRAG;

    // v12.50 a shot skidding along the grass (not a low drive) slows on the real rolling model
    const drag =
      k.z <= 0.002 && dragCoeff === GRASS_DRAG ? rollSpeedKeep(k.vx, k.vy, h) : Math.exp(-dragCoeff * h);
    const k1ax = -MAGNUS_LAT_COEFF * spinZ * k.vy;
    const k1ay = MAGNUS_LAT_COEFF * spinZ * k.vx;
    const midVx = k.vx + 0.5 * k1ax * h;
    const midVy = k.vy + 0.5 * k1ay * h;
    const k2ax = -MAGNUS_LAT_COEFF * spinZ * midVy;
    const k2ay = MAGNUS_LAT_COEFF * spinZ * midVx;

    const prevVx = k.vx;
    const prevVy = k.vy;
    k.vx = (k.vx + k2ax * h) * drag;
    k.vy = (k.vy + k2ay * h) * drag;
    const speedXY = Math.hypot((prevVx + k.vx) * 0.5, (prevVy + k.vy) * 0.5);
    const azMagnus = MAGNUS_LIFT_COEFF * f.spinY * speedXY;

    const prevVz = k.vz;
    if (shotStyle === 'low_driven' || shotStyle === 'gk_round_dribble') {
      k.vz += (-BALL_GRAVITY * 1.45 + azMagnus) * h;
    } else if (shotStyle === 'knuckleball' && shot.u > 0.55) {
      // Late aerodynamic drop after boundary-layer drag transition
      k.vz += (-BALL_GRAVITY - 2.4 + azMagnus) * h;
    } else {
      k.vz += (-BALL_GRAVITY + azMagnus) * h;
    }

    const wobVel = knuckleWaveDeriv(shot.u, shot.wobbleAmp, shot.duration);
    k.x += ((prevVx + k.vx) * 0.5 + wobVel * shot.perpX) * h;
    k.y += ((prevVy + k.vy) * 0.5 + wobVel * shot.perpY) * h;
    k.z += (prevVz + k.vz) * 0.5 * h;

    if (k.z < 0) {
      k.z = -k.z * BALL_RESTITUTION;
      if (shotStyle === 'low_driven' || shotStyle === 'gk_round_dribble') {
        k.vz = Math.abs(k.vz) * 0.22;
        if (k.z < 0.006) k.z = 0;
      } else {
        k.vz = Math.abs(k.vz) * BALL_RESTITUTION;
        if (k.vz < 0.08 && k.z < 0.01) {
          k.z = 0;
          k.vz = 0;
        }
      }
    }
    return;
  }

  const airborne = k.z > 1e-6 || k.vz > 0;
  if (airborne) {
    const spinZ = f.spinZ;
    if (spinZ !== 0) {
      const ax = -MAGNUS_LAT_COEFF * spinZ * k.vy;
      const ay = MAGNUS_LAT_COEFF * spinZ * k.vx;
      k.vx += ax * h;
      k.vy += ay * h;
    }
    // top-spin dips a lofted touch, back-spin floats it (Magnus lift on the horizontal pace)
    const lift = f.spinY !== 0 ? MAGNUS_LIFT_COEFF * f.spinY * Math.hypot(k.vx, k.vy) : 0;
    const damp = Math.exp(-AIR_DRAG * h);
    const gain = (1 - damp) / AIR_DRAG;
    k.x += k.vx * gain;
    k.y += k.vy * gain;
    k.vx *= damp;
    k.vy *= damp;
    const g = BALL_GRAVITY - lift;
    k.z += k.vz * h - 0.5 * g * h * h;
    k.vz -= g * h;
    if (k.z <= 0) {
      const impact = Math.max(0, -k.vz);
      k.z = 0;
      const rebound = impact * BALL_RESTITUTION;
      // v12.52 the turf grips every landing (the settling one too): a steep drop loses ~40% of its
      // pace along the ground, a skimming one ~12% (hollow ball sliding into a roll)
      const grip = resolveLandingGrip(impact, k.vx, k.vy);
      k.vx *= grip;
      k.vy *= grip;
      k.vz = rebound < BALL_BOUNCE_SETTLE_VZ ? 0 : rebound;
    }
    return;
  }
  k.z = 0;
  k.vz = 0;
  if (f.carry) {
    const damp = Math.exp(-GRASS_DRAG * h);
    const gain = (1 - damp) / GRASS_DRAG;
    k.x += k.vx * gain;
    k.y += k.vy * gain;
    k.vx *= damp;
    k.vy *= damp;
    return;
  }
  // v12.50 a free ball on the grass: rolling resistance + air drag in metres (exact closed form)
  stepRollingBall(k, h);
}

/** Reusable force scratch for the hot substep loops (the integrator never keeps a reference). */
const RIGID_FREE_FORCES: RigidBallForces = { spinZ: 0, spinY: 0, shot: null, carry: false };
const RIGID_SHOT_FORCES: RigidBallForces = {
  spinZ: 0,
  spinY: 0,
  shot: { u: 0, duration: 1, wobbleAmp: 0, style: null, perpX: 0, perpY: 0 },
};

function stepShotKinematicsSubstep(
  k: BallStepKinematics,
  h: number,
  tNormalized: number,
  duration: number,
  spinZ: number,
  spinY: number,
  wobbleAmp: number,
  shotStyle: PitchShotStyleId | null,
  perpX: number,
  perpY: number,
) {
  const f = RIGID_SHOT_FORCES;
  const sh = f.shot!;
  f.spinZ = spinZ;
  f.spinY = spinY;
  sh.u = tNormalized;
  sh.duration = duration;
  sh.wobbleAmp = wobbleAmp;
  sh.style = shotStyle;
  sh.perpX = perpX;
  sh.perpY = perpY;
  stepUnifiedRigidBall(k, h, f);
}

/**
 * v12.45 integrate a ball for `dt` seconds in <= 1/60s substeps of the unified integrator (free flight,
 * no shot model). Used by the carried ball between touches, skill touches and contested balls.
 */
export function integrateRigidBall(ball: BallState, dt: number, spinZ = 0, spinY = 0, carry = false): void {
  const k: BallStepKinematics = { x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy, vz: ball.vz };
  const f = RIGID_FREE_FORCES;
  f.spinZ = spinZ;
  f.spinY = spinY;
  f.carry = carry;
  let left = dt;
  while (left > 1e-9) {
    const h = Math.min(SUBSTEP_DT, left);
    stepUnifiedRigidBall(k, h, f);
    left -= h;
  }
  f.carry = false;
  ball.x = k.x;
  ball.y = k.y;
  ball.z = k.z;
  ball.vx = k.vx;
  ball.vy = k.vy;
  ball.vz = k.vz;
}

export interface GuidedBallisticsSolution {
  vx0: number;
  vy0: number;
  vz0: number;
  z0: number;
  spinZ: number;
  spinY: number;
  wobbleAmp: number;
  duration: number;
  maxArcZ: number;
  ctrlX: number;
  ctrlY: number;
}

function rolloutShotTrajectory(
  originX: number,
  originY: number,
  z0: number,
  vx0: number,
  vy0: number,
  vz0: number,
  steps: number,
  alignedDur: number,
  spinZ: number,
  spinY: number,
  wobbleAmp: number,
  shotStyle: PitchShotStyleId,
  perpX: number,
  perpY: number,
): { endX: number; endY: number; peakZ: number; midX: number; midY: number } {
  const sim: BallStepKinematics = {
    x: originX,
    y: originY,
    z: z0,
    vx: vx0,
    vy: vy0,
    vz: vz0,
  };
  let peakZ = z0;
  let midX = originX;
  let midY = originY;
  const midStep = Math.floor(steps * 0.5);
  for (let s = 0; s < steps; s += 1) {
    const u = (s + 0.5) / steps;
    stepShotKinematicsSubstep(
      sim,
      SUBSTEP_DT,
      u,
      alignedDur,
      spinZ,
      spinY,
      wobbleAmp,
      shotStyle,
      perpX,
      perpY,
    );
    if (sim.z > peakZ) peakZ = sim.z;
    if (s === midStep) {
      midX = sim.x;
      midY = sim.y;
    }
  }
  return { endX: sim.x, endY: sim.y, peakZ, midX, midY };
}

/**
 * Computes exact initial 2.5D velocity (vx0, vy0, vz0) under gravity + Magnus + drag
 * via 2D Newton-Raphson shooting iterations over exact SUBSTEP_DT slices so any shot
 * arrives within < 0.0005 (strictly < 0.002) of `end` regardless of caller dt (1/60, 0.05, 0.25).
 */
export function solveGuidedShotBallistics(params: {
  origin: SimVec2;
  end: SimVec2;
  duration: number;
  spinZ: number;
  spinY: number;
  wobbleAmp: number;
  shotStyle: PitchShotStyleId;
  maxArcZHint: number;
  startZ?: number;
  /** v15.5 the height it drops in at (a live chip has to come down under the bar). */
  lineZ?: number;
}): GuidedBallisticsSolution {
  const { origin, end, duration, shotStyle, maxArcZHint } = params;
  const spinZ = clamp(params.spinZ, -MAX_SPIN_Z, MAX_SPIN_Z);
  const spinY = clamp(params.spinY, -MAX_SPIN_Y, MAX_SPIN_Y);
  const wobbleAmp = clamp(params.wobbleAmp, 0, 0.032);
  const steps = Math.max(4, Math.round(duration / SUBSTEP_DT));
  const alignedDur = steps * SUBSTEP_DT;

  const dx = end.x - origin.x;
  const dy = end.y - origin.y;
  const { x: perpX, y: perpY } = resolveShotAcross(dx, dy);

  const styleDefaultZ0 =
    shotStyle === 'power_header'
      ? 0.20
      : shotStyle === 'first_time_volley'
        ? 0.14
        : 0;
  const incomingZ =
    params.startZ !== undefined ? clamp(params.startZ, 0, 0.95) : null;
  const z0 =
    incomingZ !== null
      ? shotStyle === 'power_header' || shotStyle === 'first_time_volley'
        ? Math.max(styleDefaultZ0 * 0.7, incomingZ)
        : incomingZ
      : styleDefaultZ0;
  let vx0 = dx / alignedDur;
  let vy0 = dy / alignedDur;
  const baseVz =
    params.lineZ !== undefined
      ? (params.lineZ - z0) / alignedDur +
        0.5 * (BALL_GRAVITY - MAGNUS_LIFT_COEFF * spinY * (Math.hypot(dx, dy) / alignedDur)) * alignedDur
      : shotStyle === 'low_driven' || shotStyle === 'gk_round_dribble'
      ? z0 > 0.04
        ? Math.max(0.04, 0.22 * BALL_GRAVITY * alignedDur - (z0 * 0.35) / alignedDur)
        : 0.10
      : shotStyle === 'chip_lob'
        ? Math.max(1.25, 0.5 * BALL_GRAVITY * alignedDur + 0.72 - z0 / alignedDur)
        : Math.max(
            0.22,
            0.5 * BALL_GRAVITY * alignedDur +
              clamp(maxArcZHint, 0.12, 0.65) * 0.45 -
              z0 / alignedDur,
          );

  let peakZ = z0;
  let midX = lerp(origin.x, end.x, 0.5);
  let midY = lerp(origin.y, end.y, 0.5);
  const eps = 1e-3;

  for (let iter = 0; iter < 5; iter += 1) {
    const baseRes = rolloutShotTrajectory(
      origin.x,
      origin.y,
      z0,
      vx0,
      vy0,
      baseVz,
      steps,
      alignedDur,
      spinZ,
      spinY,
      wobbleAmp,
      shotStyle,
      perpX,
      perpY,
    );
    peakZ = baseRes.peakZ;
    midX = baseRes.midX;
    midY = baseRes.midY;

    const errX = end.x - baseRes.endX;
    const errY = end.y - baseRes.endY;
    if (Math.hypot(errX, errY) < 1e-5) break;

    const pxRes = rolloutShotTrajectory(
      origin.x,
      origin.y,
      z0,
      vx0 + eps,
      vy0,
      baseVz,
      steps,
      alignedDur,
      spinZ,
      spinY,
      wobbleAmp,
      shotStyle,
      perpX,
      perpY,
    );
    const pyRes = rolloutShotTrajectory(
      origin.x,
      origin.y,
      z0,
      vx0,
      vy0 + eps,
      baseVz,
      steps,
      alignedDur,
      spinZ,
      spinY,
      wobbleAmp,
      shotStyle,
      perpX,
      perpY,
    );

    const j00 = (pxRes.endX - baseRes.endX) / eps;
    const j10 = (pxRes.endY - baseRes.endY) / eps;
    const j01 = (pyRes.endX - baseRes.endX) / eps;
    const j11 = (pyRes.endY - baseRes.endY) / eps;
    const det = j00 * j11 - j01 * j10;

    if (Math.abs(det) > 1e-8) {
      vx0 += (errX * j11 - errY * j01) / det;
      vy0 += (-errX * j10 + errY * j00) / det;
    } else {
      vx0 += errX / alignedDur;
      vy0 += errY / alignedDur;
    }
  }

  return {
    vx0,
    vy0,
    vz0: baseVz,
    z0,
    spinZ,
    spinY,
    wobbleAmp,
    duration: alignedDur,
    maxArcZ: peakZ,
    ctrlX: clamp(2 * midX - 0.5 * (origin.x + end.x), 0.02, 0.98),
    ctrlY: clamp(2 * midY - 0.5 * (origin.y + end.y), 0.02, 0.98),
  };
}

// ============================================================================
// v12.35 Rigid-body ball: one touch ledger, one free-flight integrator, one launch solver
// ============================================================================

/**
 * The single place that records who touched the ball last. Every kick, first touch, dribble touch,
 * interception, tackle, block, save and duel win goes through here, so line restarts (throw-in /
 * goal kick / corner) always read the real last toucher. Woodwork never calls this.
 */
/** Decides how long a player who just received the ball takes before his next action. */
export type ReceiverDelayResolver = (
  state: PitchSimState,
  newTeam: boolean,
  prevTeam: boolean,
  receiver: PlayerAgentState | undefined,
  passerSlot?: number,
) => void;

export function recordBallTouch(ball: BallState, isHome: boolean, slotIndex: number, kind: BallTouchKind = 'play'): void {
  ball.lastTouchTeamIsHome = isHome;
  ball.lastTouchIdx = slotIndex;
  // v12.42: every touch is counted - the offside watch reads the first touch after a pass
  ball.touchSeq = (ball.touchSeq ?? 0) + 1;
  // v12.58 Law 11.2: a deflection / a deliberate save by an opponent does not reset offside
  ball.lastTouchKind = kind;
}

/**
 * Slowest / fastest pace (m/s) a ground pass may still carry when it reaches its target
 * (v12.50 metres: a soft lay-off ~6.5, a driven ball ~19; it then rolls on if nobody takes it).
 */
// v12.54 a firmer pass: arrival pace 9.0-23.5 m/s (was 6.5-19)
export const PASS_END_SPEED_MIN = 9.0;
export const PASS_END_SPEED_MAX = 23.5;
/**
 * v12.50 pace scale per flight type: the old normalized pass paces (0.36 = 38 m/s along the length)
 * become real ones - a ground pass about twice a sprint, a cross / switch a little quicker
 * (game allowance), shots untouched.
 */
export const PASS_PACE_SCALE: Record<BallFlightType, number> = {
  carry: 1,
  // v12.52 every pass about 12% quicker (shots keep their own strike times)
  // v12.54 a quicker broadcast tempo: ground 0.56 -> 0.70, through 0.56 -> 0.73, switch 0.65 -> 0.77,
  // cross 0.69 -> 0.81, loose 0.62 -> 0.72
  ground_pass: 0.7,
  through_ball: 0.73,
  long_switch: 0.77,
  cross: 0.81,
  shot: 1,
  loose: 0.72,
};
/** v12.52 the fastest average ground pace of a lofted kick (a driven clearance / long ball, m/s). */
export const LOFTED_MAX_PACE_MS = 36.5;
/**
 * v12.54 zip: a PAS 85+ passer's ground pass / through ball arrives 8 % (PAS 85) to 12 % (PAS 97)
 * quicker - the snap of an elite passer - unless it was weighted for a runner (`minDuration`).
 */
export const ZIP_PASS_MIN_PAS = 85;
export const ZIP_PASS_MIN_GAIN = 0.08;
export const ZIP_PASS_MAX_GAIN = 0.12;
export const ZIP_PASS_FULL_PAS = 97;

/** v12.54 how much quicker (1 = none) this passer's ground pass / through ball travels. */
export function resolvePassZipGain(pas: number, flightType: BallFlightType): number {
  if (flightType !== 'ground_pass' && flightType !== 'through_ball') return 1;
  if (pas < ZIP_PASS_MIN_PAS) return 1;
  const t = clamp((pas - ZIP_PASS_MIN_PAS) / (ZIP_PASS_FULL_PAS - ZIP_PASS_MIN_PAS), 0, 1);
  return 1 + ZIP_PASS_MIN_GAIN + (ZIP_PASS_MAX_GAIN - ZIP_PASS_MIN_GAIN) * t;
}
/** v12.50 a lofted ball hangs at most this long (apex ~1.2 z), a ground pass may roll up to this. */
export const AERIAL_PASS_MAX_SEC = 2.0;
export const GROUND_PASS_MAX_SEC = 2.6;
/** Horizontal pace kept when a dropping ball lands (turf grip). */
export const BALL_BOUNCE_GRIP = 0.86;
/** v12.52 pace kept by a steep landing (a hollow ball gripping into a roll keeps ~3/5 of it). */
export const BALL_STEEP_LANDING_GRIP = 0.62;
/** metres per height unit (BALL_GRAVITY is g in height units). */
const BALL_Z_UNIT_M = 9.81 / BALL_GRAVITY;

/** v12.52 share of its ground pace a landing ball keeps: by how steeply it drops onto the turf. */
export function resolveLandingGrip(impactVz: number, vx: number, vy: number): number {
  if (impactVz <= 1e-4) return 1;
  const downM = impactVz * BALL_Z_UNIT_M;
  const steep = downM / Math.max(1e-6, Math.hypot(downM, meterSpeed(vx, vy)));
  return lerp(BALL_BOUNCE_GRIP, BALL_STEEP_LANDING_GRIP, clamp(steep / 0.7, 0, 1));
}
/** A kicker cannot touch his own kick again inside this window (the ball must leave his foot first). */
export const PASS_SELF_CONTACT_GRACE_SEC = 0.14;
/** A ball below this height can hit a standing body (above it flies over a foot / shin). */
export const BALL_BODY_CONTACT_MAX_Z = 0.14;
/** A pass running straight into a body this close always hits it (trap or deflection, never through). */
export const BODY_BLOCK_RADIUS = 0.012;
/**
 * Goal frame: post centres on the goal line, post radius, crossbar height. v12.52 the ball meets the
 * frame where its surface reaches the post on the drawn goal line (0.17 m: post half-width + ball
 * radius), not 0.84 m in front of it.
 */
export const GOAL_LINE_MIN_X = 0.17 / PITCH_LENGTH_M;
export const GOAL_LINE_MAX_X = 1 - 0.17 / PITCH_LENGTH_M;
export const GOAL_POST_Y_MIN = 0.405;
export const GOAL_POST_Y_MAX = 0.595;
export const GOAL_POST_RADIUS = 0.006;
export const GOAL_CROSSBAR_Z = 0.38;
export const GOAL_FRAME_RESTITUTION = 0.65;

/**
 * One free-flight substep (h <= 1/60s) of the ball as a rigid body: air drag + gravity + Magnus side
 * curve while airborne, a restitution bounce on landing, exponential grass friction while rolling.
 * Exact for the drag and the parabola, so coarse and fine steps land on the same point.
 */
export function stepFreeBallSubstep(k: BallStepKinematics, h: number, spinZ: number): void {
  const f = RIGID_FREE_FORCES;
  f.spinZ = spinZ;
  f.spinY = 0;
  stepUnifiedRigidBall(k, h, f);
}

function rolloutFreeBall(
  k: BallStepKinematics,
  spinZ: number,
  duration: number,
  path: number[] | null,
): void {
  let t = 0;
  if (path) path.push(k.x, k.y, k.z);
  while (t < duration - 1e-9) {
    const h = Math.min(SUBSTEP_DT, duration - t);
    stepFreeBallSubstep(k, h, spinZ);
    t += h;
    if (path) path.push(k.x, k.y, k.z);
  }
}

export interface PassLaunchSolution {
  vx0: number;
  vy0: number;
  vz0: number;
  spinZ: number;
  duration: number;
  apexZ: number;
  /** (x, y, z) every 1/60s from launch to arrival (last sample = arrival). */
  path: number[];
}

/**
 * v12.50 ground pass pace in metres: the launch speed (m/s) that rolls `distanceM` metres on the
 * grass (rolling resistance + air drag) and still carries `endSpeed` m/s at the target.
 */
export function resolveGroundPassLaunchSpeed(distanceM: number, endSpeed: number): number {
  return rollLaunchSpeedForEnd(Math.max(0, distanceM), Math.max(0.1, endSpeed));
}

/** Time (s) a ground pass launched by `resolveGroundPassLaunchSpeed` needs to cover `distanceM`. */
export function resolveGroundPassTravelTime(distanceM: number, endSpeed: number): number {
  const v0 = resolveGroundPassLaunchSpeed(distanceM, endSpeed);
  return rollTimeToDistance(v0, Math.max(0, distanceM));
}

/**
 * v12.50 the ground pass that covers `distM` metres in about `duration` seconds, with its arrival
 * pace kept inside the playable band (too slow -> struck firmer, too fast -> weighted softer).
 */
export function resolveGroundPassSolution(distM: number, duration: number): { v0: number; duration: number; endSpeed: number } {
  const d = Math.max(0.05, distM);
  let v0 = rollLaunchSpeedForTime(d, duration);
  let endSpeed = rollAdvance(v0, duration).s;
  if (endSpeed < PASS_END_SPEED_MIN || endSpeed > PASS_END_SPEED_MAX) {
    endSpeed = clamp(endSpeed, PASS_END_SPEED_MIN, PASS_END_SPEED_MAX);
    v0 = resolveGroundPassLaunchSpeed(d, endSpeed);
  }
  const t = rollTimeToDistance(v0, d);
  return { v0, duration: Number.isFinite(t) ? t : duration, endSpeed };
}

/**
 * Initial velocity (vx0, vy0, vz0) + side spin that sends the ball from A to B as a rigid body.
 * - ground: exponential grass friction solved for the wanted arrival pace (clamped 0.10..0.26)
 * - aerial: `vz0 = 0.5 * g * T - z0 / T` so it lands at B after T, horizontal pace corrected for air drag
 * - `curve` (signed bulge of the path left of the chord) is produced by Magnus side spin
 * The launch is refined by a few rollouts of the same integrator that moves the ball.
 */
export function solvePassLaunch(params: {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  duration: number;
  aerial: boolean;
  curve?: number;
}): PassLaunchSolution {
  const { fromX, fromY, toX, toY, aerial } = params;
  const fromZ = Math.max(0, params.fromZ);
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.max(1e-5, Math.hypot(dx, dy));
  let duration = Math.max(SUBSTEP_DT * 2, params.duration);

  if (!aerial && fromZ <= 0.04) {
    // v12.50 pure roll in metres: the pace this travel time implies, kept inside the playable band.
    // The closed form is exact, so the launch needs no refinement rollouts.
    const distM = meterDist(dx, dy);
    const sol = resolveGroundPassSolution(distM, duration);
    duration = Math.max(SUBSTEP_DT * 2, sol.duration);
    const vx0 = (dx * sol.v0) / Math.max(1e-6, distM);
    const vy0 = (dy * sol.v0) / Math.max(1e-6, distM);
    const k: BallStepKinematics = { x: fromX, y: fromY, z: 0, vx: vx0, vy: vy0, vz: 0 };
    const path: number[] = [];
    rolloutFreeBall(k, 0, duration, path);
    return { vx0, vy0, vz0: 0, spinZ: 0, duration, apexZ: 0, path };
  }

  const vz0 = aerial ? clamp(0.5 * BALL_GRAVITY * duration - fromZ / duration, -1.6, 3.2) : 0;
  const drag = aerial || fromZ > 0.04 ? AIR_DRAG : GRASS_DRAG;
  const gain = (1 - Math.exp(-drag * duration)) / drag;
  let vx0 = dx / gain;
  let vy0 = dy / gain;

  let spinZ = 0;
  const curve = aerial ? (params.curve ?? 0) : 0;
  if (Math.abs(curve) > 1e-4) {
    // A constant side force bends the path away from it: bulge `curve` needs accel -8 * curve / T^2
    const avgSpeed = dist / duration;
    spinZ = clamp(
      (-8 * curve) / (duration * duration * MAGNUS_LAT_COEFF * Math.max(0.08, avgSpeed)),
      -MAX_SPIN_Z,
      MAX_SPIN_Z,
    );
  }

  const k: BallStepKinematics = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  for (let it = 0; it < 10; it += 1) {
    k.x = fromX;
    k.y = fromY;
    k.z = fromZ;
    k.vx = vx0;
    k.vy = vy0;
    k.vz = vz0;
    rolloutFreeBall(k, spinZ, duration, null);
    const ex = toX - k.x;
    const ey = toY - k.y;
    if (Math.hypot(ex, ey) < 2e-5) break;
    vx0 += ex / gain;
    vy0 += ey / gain;
  }

  const path: number[] = [];
  k.x = fromX;
  k.y = fromY;
  k.z = fromZ;
  k.vx = vx0;
  k.vy = vy0;
  k.vz = vz0;
  rolloutFreeBall(k, spinZ, duration, path);
  let apexZ = fromZ;
  for (let i = 2; i < path.length; i += 3) {
    if (path[i] > apexZ) apexZ = path[i];
  }
  return { vx0, vy0, vz0, spinZ, duration, apexZ, path };
}

/** Travel time / loft `launchBallFlight` gives a pass of this type and length (single source of truth). */
export interface PassFlightTiming {
  aerial: boolean;
  arcZ: number;
  /** Requested hang time handed to `solvePassLaunch` (a pure roll re-solves it from its end pace). */
  duration: number;
}

export function resolvePassFlightTiming(
  flightType: BallFlightType,
  dist: number,
  speedOverride?: number,
  maxArcZ?: number,
  /** v12.50 the real length of the pass (m); defaults to a typical diagonal of `dist`. */
  distM?: number,
): PassFlightTiming {
  const cappedSpeedOverride =
    speedOverride === undefined
      ? undefined
      : flightType === 'shot'
        ? speedOverride
        : Math.min(speedOverride, MAX_PASS_SPEED_OVERRIDE);
  const baseSpeed =
    cappedSpeedOverride ??
    (flightType === 'shot'
      ? 0.58
      : flightType === 'through_ball'
        ? 0.44
        : flightType === 'long_switch'
          ? 0.39
          : flightType === 'cross'
            ? 0.37
            : 0.36);
  const arcZ =
    maxArcZ ??
    (flightType === 'long_switch'
      ? clamp(dist * 1.35, 0.40, 1.0)
      : flightType === 'cross'
        ? clamp(dist * 1.4, 0.40, 0.95)
        : flightType === 'shot'
          ? 0.24
          : 0);
  // v12.35: the ball is launched as a rigid body. A lofted ball needs hang time for its height
  // (apex = g * T^2 / 8), so a requested arc stretches the travel time instead of bending physics.
  const aerial = arcZ > 0.02;
  // v12.50 a lofted kick whose caller set both its arc and its pace (clearance, goal kick, corner,
  // free kick) was timed on its hang: that time is kept as it was asked for
  if (aerial && maxArcZ !== undefined && cappedSpeedOverride !== undefined) {
    const timedSec = clamp(dist / Math.max(0.18, cappedSpeedOverride), 0.24, 1.35);
    const loftSec = 0.72 * Math.sqrt((8 * arcZ) / BALL_GRAVITY);
    // v12.52 no lofted ball travels faster than a real hoof along the ground: a long clearance hangs
    // longer and climbs higher instead of flying 45 m flat in one second (then rolling the length)
    const paceSec = (distM ?? dist * PITCH_LENGTH_M * 0.9) / LOFTED_MAX_PACE_MS;
    return {
      aerial,
      arcZ,
      duration: clamp(Math.max(timedSec, loftSec, Math.min(paceSec, AERIAL_PASS_MAX_SEC)), 0.24, Math.max(1.45, Math.min(paceSec, AERIAL_PASS_MAX_SEC))),
    };
  }
  // v12.50 the old normalized pace becomes a real one (m/s) and the time follows the real length
  const lengthM = distM ?? dist * PITCH_LENGTH_M * 0.9;
  const paceMs = Math.max(0.18, baseSpeed) * PITCH_LENGTH_M * PASS_PACE_SCALE[flightType];
  const maxSec = aerial ? AERIAL_PASS_MAX_SEC : GROUND_PASS_MAX_SEC;
  const speedDuration = clamp(lengthM / Math.max(4, paceMs), 0.24, maxSec);
  const arcDuration = aerial ? 0.72 * Math.sqrt((8 * arcZ) / BALL_GRAVITY) : 0;
  // a lofted ball may not hang so long that it climbs far above its requested arc
  const hangCap = aerial ? Math.sqrt((8 * Math.max(arcZ, 0.9) * 1.25) / BALL_GRAVITY) : maxSec;
  return { aerial, arcZ, duration: clamp(Math.max(speedDuration, arcDuration), 0.24, Math.min(maxSec, Math.max(arcDuration, hangCap))) };
}

/**
 * v12.38 closed-form plan of the rigid-body pass `launchBallFlight` would really play (same launch
 * pace, same drag / gravity), used to ask "where is the ball at fraction u of the pass, and when".
 */
export interface PassFlightProfile {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  dist: number;
  aerial: boolean;
  duration: number;
  /**
   * Horizontal launch pace and its exponential drag (air for a lofted ball). v12.50 a roll (`roll`)
   * carries its launch pace in m/s and its real length `distM` (rolling model, no exponential).
   */
  v0: number;
  drag: number;
  vz0: number;
  roll?: boolean;
  distM?: number;
}

export function planPassFlight(params: {
  fromX: number;
  fromY: number;
  fromZ?: number;
  toX: number;
  toY: number;
  flightType: BallFlightType;
  speedOverride?: number;
  maxArcZ?: number;
}): PassFlightProfile {
  const { fromX, fromY, toX, toY } = params;
  const fromZ = params.fromZ !== undefined && params.fromZ > 0.04 ? clamp(params.fromZ, 0.04, 0.95) : 0;
  const dist = Math.max(1e-5, Math.hypot(toX - fromX, toY - fromY));
  const distM = Math.max(0.05, meterDist(toX - fromX, toY - fromY));
  const timing = resolvePassFlightTiming(params.flightType, dist, params.speedOverride, params.maxArcZ, distM);
  let duration = Math.max(SUBSTEP_DT * 2, timing.duration);
  if (!timing.aerial && fromZ <= 0.04) {
    const sol = resolveGroundPassSolution(distM, duration);
    duration = sol.duration;
    return {
      fromX,
      fromY,
      fromZ,
      toX,
      toY,
      dist,
      aerial: false,
      duration,
      v0: sol.v0,
      drag: 0,
      vz0: 0,
      roll: true,
      distM,
    };
  }
  const vz0 = timing.aerial ? clamp(0.5 * BALL_GRAVITY * duration - fromZ / duration, -1.6, 3.2) : 0;
  return {
    fromX,
    fromY,
    fromZ,
    toX,
    toY,
    dist,
    aerial: timing.aerial,
    duration,
    v0: (dist * AIR_DRAG) / Math.max(1e-6, 1 - Math.exp(-AIR_DRAG * duration)),
    drag: AIR_DRAG,
    vz0,
  };
}

/** Ball point at fraction `u` (0..1) of the pass length: position, height and time since the kick. */
export function samplePassFlightAt(
  plan: PassFlightProfile,
  u: number,
): { x: number; y: number; z: number; t: number } {
  const uu = clamp(u, 0, 1);
  let t: number;
  if (plan.roll) {
    const tr = rollTimeToDistance(plan.v0, uu * (plan.distM ?? plan.dist * PITCH_LENGTH_M));
    t = Number.isFinite(tr) ? Math.min(plan.duration, tr) : plan.duration;
  } else {
    const s = uu * plan.dist;
    const arg = 1 - (plan.drag * s) / Math.max(1e-6, plan.v0);
    t = arg <= 1e-6 ? plan.duration : Math.min(plan.duration, -Math.log(arg) / plan.drag);
  }
  const z =
    plan.aerial || plan.fromZ > 0.04
      ? Math.max(0, plan.fromZ + plan.vz0 * t - 0.5 * BALL_GRAVITY * t * t)
      : 0;
  return {
    x: plan.fromX + (plan.toX - plan.fromX) * uu,
    y: plan.fromY + (plan.toY - plan.fromY) * uu,
    z,
    t,
  };
}

/**
 * Atomically resets the single ball entity to an exact coordinate, wiping interpolation & trail buffers
 * so set-pieces, kickoffs, restarts, and scene cuts NEVER leave a ghost/duplicate ball behind.
 */
export function resetBallToSpot(
  state: PitchSimState,
  x: number,
  y: number,
  ownerTeamIsHome: boolean | null = null,
  ownerIdx: number | null = null,
  /** v12.35: side taking the dead ball (restart team) when nobody owns it yet. */
  restartTouch: { isHome: boolean; idx: number } | null = null,
) {
  const b = state.ball;
  // v12.35: the last-touch ledger always follows the reset (owner, else the side restarting play),
  // so a stale touch from the previous phase can never decide the next throw-in / corner / goal kick
  if (ownerTeamIsHome !== null && ownerIdx !== null) {
    recordBallTouch(b, ownerTeamIsHome, ownerIdx);
  } else if (restartTouch) {
    recordBallTouch(b, restartTouch.isHome, restartTouch.idx);
  }
  b.flightPath = [];
  b.flightElapsed = 0;
  b.ownedTime = 0;
  b.x = x;
  b.y = y;
  b.z = 0;
  b.prevX = x;
  b.prevY = y;
  b.prevZ = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.spinZ = 0;
  b.spinY = 0;
  b.wobbleAmp = 0;
  b.wobblePhase = 0;
  b.flightType = ownerIdx !== null ? 'carry' : 'loose';
  b.shotStyle = null;
  b.passPattern = null;
  b.fxCue = 'none';
  b.ownerTeamIsHome = ownerTeamIsHome;
  b.ownerIdx = ownerIdx;
  b.passTargetTeamIsHome = null;
  b.passTargetIdx = null;
  b.receptionWindow = 0;
  b.originX = x;
  b.originY = y;
  b.originZ = 0;
  b.destX = x;
  b.destY = y;
  b.ctrlX = x;
  b.ctrlY = y;
  b.flightProgress = 1;
  b.flightDuration = 0.3;
  b.maxArcZ = 0;
  b.pickupRollTimer = 0;
  b.pickupRollDuration = 0;
  b.pickupStartX = x;
  b.pickupStartY = y;
  b.trail = [];
  state.passArc = null;
}

/**
 * Cleanly positions an agent during a whistle/broadcast set-piece cut with synchronized prevX/prevY.
 */
export function placeAgentForSetPiece(
  agent: PlayerAgentState,
  x: number,
  y: number,
  heading: number,
  /** v12.38: throw-in taker / corner kicker only - placed on the apron outside the white lines. */
  allowOutsideLines = false,
) {
  // v12.51 a man walking off after a red card is never staged back onto the pitch
  if (agent.sentOff) return;
  const cx = allowOutsideLines
    ? clamp(x, AGENT_OUTSIDE_LINES_MIN_X, AGENT_OUTSIDE_LINES_MAX_X)
    : clamp(x, 0.025, 0.975);
  const cy = allowOutsideLines
    ? clamp(y, AGENT_OUTSIDE_LINES_MIN_Y, AGENT_OUTSIDE_LINES_MAX_Y)
    : clamp(y, 0.03, 0.97);
  agent.x = cx;
  agent.y = cy;
  agent.prevX = cx;
  agent.prevY = cy;
  agent.vx = 0;
  agent.vy = 0;
  agent.targetX = cx;
  agent.targetY = cy;
  if (agent.slotIndex === 0) {
    const oppGoalAngle = agent.isHome ? 0 : Math.PI;
    agent.heading = oppGoalAngle;
    agent.facingAngle = oppGoalAngle;
    agent.facingRight = agent.isHome;
    agent.roleAction = 'keeper';
    agent.spriteAction = 'gk_ready';
  } else {
    agent.heading = heading;
    agent.facingAngle = heading;
    if (Math.abs(Math.cos(heading)) > 0.309) {
      agent.facingRight = Math.cos(heading) > 0;
    }
    agent.roleAction = 'set_piece';
    agent.spriteAction = 'idle';
  }
  agent.spriteActionLockTimer = 0;
  agent.actionHoldTimer = 0;
  agent.facingFlipCooldown = 0;
}

/**
 * Launches a pass / cross / switch / clearance as a rigid body: a real initial velocity (+ side spin),
 * then gravity, drag, grass friction and bounces move it (v12.35: no Bezier rail, no forced endpoint).
 */
/** v12.84 a ground ball aimed within this of a team-mate (m) is a ball to his feet (not one into space). */
export const FEET_PASS_AIM_RADIUS_M = 0.6;
/** v12.84 a team-mate moving at least this fast (m/s) is led; one standing still gets it where he stands. */
export const FEET_PASS_LEAD_MIN_SPEED_MS = 2.5;
/** v12.84 the share of the ball's travel time a ball to feet is led by (a little short: never past him). */
export const FEET_PASS_LEAD_FLIGHT_SHARE = 0.8;
/** v12.84 the longest lead (normalized) and how far inside a line a led ball may go, unless he is there. */
export const FEET_PASS_LEAD_MAX = 0.065;
export const FEET_PASS_LEAD_LINE_MARGIN = 0.08;

/**
 * v12.84 a ground ball played to a team-mate's feet while he is on the move is led by its own travel
 * time. Every combination ball (the wall pass, the third man, a director feed) used to go to the spot he
 * was standing on at the kick: a man at full tilt overran it by 2~3 m, it rolled past him and an
 * opponent picked up a giveaway that no pressure explained. A ball already aimed into space, a still
 * team-mate, a rebound or a touch to himself is left exactly as it was.
 */
export function resolveFeetPassLead(params: {
  state: PitchSimState;
  flightType: BallFlightType;
  fromX: number;
  fromY: number;
  aimX: number;
  aimY: number;
  targetTeamIsHome: boolean | null;
  targetIdx: number | null;
  passerIsHome: boolean;
  passerIdx: number;
  speedOverride?: number;
  rebound: boolean;
}): SimVec2 {
  const { state, aimX, aimY } = params;
  const aim = { x: aimX, y: aimY };
  if (
    params.flightType !== 'ground_pass' ||
    params.rebound ||
    params.targetIdx === null ||
    params.targetTeamIsHome === null ||
    params.targetTeamIsHome !== params.passerIsHome ||
    params.targetIdx === params.passerIdx
  ) {
    return aim;
  }
  const recv = (params.targetTeamIsHome ? state.homeAgents : state.awayAgents)[params.targetIdx];
  if (!recv || recv.sentOff) return aim;
  if (Math.hypot(recv.vx * PITCH_LENGTH_M, recv.vy * PITCH_WIDTH_M) < FEET_PASS_LEAD_MIN_SPEED_MS) return aim;
  if (meterDist(aimX - recv.x, aimY - recv.y) > FEET_PASS_AIM_RADIUS_M) return aim;
  const flightSec = resolvePassFlightTiming(
    'ground_pass',
    Math.hypot(aimX - params.fromX, aimY - params.fromY),
    params.speedOverride,
    undefined,
    meterDist(aimX - params.fromX, aimY - params.fromY),
  ).duration;
  let leadX = recv.vx * flightSec * FEET_PASS_LEAD_FLIGHT_SHARE;
  let leadY = recv.vy * flightSec * FEET_PASS_LEAD_FLIGHT_SHARE;
  const leadMag = Math.hypot(leadX, leadY);
  if (leadMag > FEET_PASS_LEAD_MAX) {
    leadX *= FEET_PASS_LEAD_MAX / leadMag;
    leadY *= FEET_PASS_LEAD_MAX / leadMag;
  }
  const m = FEET_PASS_LEAD_LINE_MARGIN;
  return {
    x: clamp(aimX + leadX, Math.min(aimX, m), Math.max(aimX, 1 - m)),
    y: clamp(aimY + leadY, Math.min(aimY, m), Math.max(aimY, 1 - m)),
  };
}

/**
 * v13.0 the 50:50 is over the moment one of them strikes the ball. It used to stay open under the flight:
 * the scrum turned the striker back round to face his rival and slowed the shot he had just hit to a loose ball.
 */
function endContestedDuelOnStrike(state: PitchSimState): void {
  if (state.activeDuel?.contested) state.activeDuel = null;
}

export function launchBallFlight(params: {
  state: PitchSimState;
  flightType: BallFlightType;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  ctrlX?: number;
  ctrlY?: number;
  targetTeamIsHome: boolean | null;
  targetIdx: number | null;
  passerIsHome: boolean;
  passerIdx: number;
  speedOverride?: number;
  maxArcZ?: number;
  arcColor?: string;
  passPattern?: PitchPassPatternId | null;
  /** v12.32: rebound off the woodwork / a body (no kicker, no kick pose, no contact check). */
  physicalBounce?: boolean;
  /**
   * v12.52 the ball takes at least this long (s) to arrive: a pass / cross weighted for the runner
   * who has to get there (floated higher / rolled softer), capped at the longest real flight.
   */
  minDuration?: number;
  /**
   * v12.58 the kicker's strip was started on his run-up so its strike frame is now (a goal kick): the
   * strip is kept, never restarted at the contact.
   */
  keepStrikePose?: boolean;
}) {

  const {
    state,
    flightType,
    fromX: _fromX,
    fromY: _fromY,
    toX: aimToX,
    toY: aimToY,
    targetTeamIsHome,
    targetIdx,
    passerIsHome,
    passerIdx,
    speedOverride,
    maxArcZ,
    arcColor,
    passPattern = null,
  } = params;

  const ball = state.ball;
  endContestedDuelOnStrike(state);
  const actualFromX = ball.x;
  const actualFromY = ball.y;
  // v12.85 struck first time: he had it for a blink, or it was still coming to him (the body only)
  const passFirstTime =
    ball.ownerTeamIsHome !== passerIsHome || ball.ownerIdx !== passerIdx || ball.ownedTime < 0.22;
  // v12.84 a ground ball aimed at a moving team-mate's feet goes where his feet will be
  const { x: toX, y: toY } = resolveFeetPassLead({
    state,
    flightType,
    fromX: actualFromX,
    fromY: actualFromY,
    aimX: aimToX,
    aimY: aimToY,
    targetTeamIsHome,
    targetIdx,
    passerIsHome,
    passerIdx,
    speedOverride,
    rebound: Boolean(params.physicalBounce) || params.minDuration !== undefined,
  });
  const incomingZ = ball.z > 0.04 ? clamp(ball.z, 0.04, 0.95) : 0;

  const dist = Math.hypot(toX - actualFromX, toY - actualFromY);
  const timing = resolvePassFlightTiming(
    flightType,
    dist,
    speedOverride,
    maxArcZ,
    meterDist(toX - actualFromX, toY - actualFromY),
  );
  const aerial = timing.aerial;
  // v12.54 an elite passer's ground ball has zip (not one weighted for a runner, not a rebound)
  const zipPasser =
    !params.physicalBounce && params.minDuration === undefined && passerIdx >= 0
      ? (passerIsHome ? state.homeAgents : state.awayAgents)[passerIdx]
      : undefined;
  const zipGain = zipPasser && !aerial ? resolvePassZipGain(zipPasser.profile.attrs.pas, flightType) : 1;
  if (zipGain > 1) {
    timing.duration = Math.max(0.24, timing.duration / zipGain);
    state.stats.zipPasses = (state.stats.zipPasses ?? 0) + 1;
  }
  ball.zipPass = zipGain > 1;
  markPassRenderTraits(state, {
    flightType,
    toX,
    toY,
    passerIsHome,
    passerIdx,
    passPattern,
    rebound: Boolean(params.physicalBounce) || params.minDuration !== undefined,
    bounce: Boolean(params.physicalBounce),
  });
  const chordMidX = (actualFromX + toX) * 0.5;
  const chordMidY = (actualFromY + toY) * 0.5;
  let curve = 0;
  if (aerial && params.ctrlX !== undefined && params.ctrlY !== undefined && dist > 1e-4) {
    const nx = -(toY - actualFromY) / dist;
    const ny = (toX - actualFromX) / dist;
    curve = clamp(
      0.5 * ((params.ctrlX - chordMidX) * nx + (params.ctrlY - chordMidY) * ny),
      -0.06,
      0.06,
    );
  }
  const launch = solvePassLaunch({
    fromX: actualFromX,
    fromY: actualFromY,
    fromZ: incomingZ,
    toX,
    toY,
    duration: Math.max(
      timing.duration,
      Math.min(params.minDuration ?? 0, timing.aerial ? AERIAL_PASS_MAX_SEC : GROUND_PASS_MAX_SEC),
    ),
    aerial,
    curve,
  });
  const duration = launch.duration;
  // Visual guide control point through the real mid-flight position
  const midSample = Math.floor(launch.path.length / 6) * 3;
  const midX = 2 * (launch.path[midSample] ?? chordMidX) - chordMidX;
  const midY = 2 * (launch.path[midSample + 1] ?? chordMidY) - chordMidY;

  ball.trail = [];
  ball.receptionWindow = 0;
  ball.interceptTriedMask = 0;
  ball.reactTriedMask = 0;
  ball.z = incomingZ;
  ball.vx = launch.vx0;
  ball.vy = launch.vy0;
  ball.vz = launch.vz0;
  ball.spinZ = launch.spinZ;
  ball.spinY = 0;
  ball.wobbleAmp = 0;
  ball.wobblePhase = 0;
  ball.shotStyle = null;
  ball.passPattern = passPattern;
  ball.fxCue =
    passPattern === 'one_two_wall'
      ? 'wall_pass_pulse'
      : passPattern === 'la_pausa'
        ? 'pausa_halo'
        : 'none';

  ball.flightType = flightType;
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.ownedTime = 0;
  // v12.39: a new flight is never a set-piece delivery until the restart routine marks it
  ball.setPieceDelivery = false;
  recordBallTouch(ball, passerIsHome, passerIdx);
  // v12.42 Law 11: the offside picture is frozen the moment the ball is played
  recordPassOffsideSnapshot(state, {
    passerIsHome,
    passerIdx,
    flightType,
    physicalBounce: params.physicalBounce,
    targetIdx: targetTeamIsHome === passerIsHome ? targetIdx : null,
  });
  // v12.42 remember who played it to whom (the pass chooser marks down a third ball to the same man)
  if (
    targetIdx !== null &&
    targetTeamIsHome === passerIsHome &&
    flightType !== 'shot' &&
    flightType !== 'carry' &&
    !params.physicalBounce
  ) {
    const pairs = state.recentPassPairs ?? [];
    pairs.push({ isHome: passerIsHome, from: passerIdx, to: targetIdx, simTime: state.simTime });
    if (pairs.length > 2) pairs.shift();
    state.recentPassPairs = pairs;
  }
  ball.passTargetTeamIsHome = targetTeamIsHome;
  ball.passTargetIdx = targetIdx;
  ball.originX = actualFromX;
  ball.originY = actualFromY;
  ball.originZ = incomingZ;
  ball.destX = toX;
  ball.destY = toY;
  ball.ctrlX = midX;
  ball.ctrlY = midY;
  ball.flightProgress = 0;
  ball.flightElapsed = 0;
  ball.flightDuration = duration;
  ball.flightPath = launch.path;
  ball.maxArcZ = launch.apexZ;
  ball.pickupRollTimer = 0;
  ball.pickupRollDuration = 0;
  state.openPlayShot = null;

  // Set passer kick pose (power_kick vs pass_kick)
  const passerTeam = passerIsHome ? state.homeAgents : state.awayAgents;
  const passer = params.physicalBounce ? undefined : passerTeam[passerIdx];
  noteKickContact(state, passer, actualFromX, actualFromY);
  if (passer) {
    const runHeading = Math.hypot(passer.vx, passer.vy) > 0.04 ? Math.atan2(passer.vy, passer.vx) : passer.heading;
    const rawAim = Math.atan2(toY - actualFromY, toX - actualFromX);
    const aim =
      passer.slotIndex === 0
        ? Math.atan2(
            toY - actualFromY,
            passer.isHome
              ? Math.max(0.015, toX - actualFromX)
              : Math.min(-0.015, toX - actualFromX),
          )
        : rawAim;
    passer.heading = aim;
    passer.facingAngle = aim;
    if (passer.slotIndex === 0) {
      passer.facingRight = passer.isHome;
    } else if (Math.abs(Math.cos(aim)) > 0.309) {
      passer.facingRight = Math.cos(aim) > 0;
    }
    const isPowerStrike =
      flightType === 'shot' ||
      flightType === 'long_switch' ||
      flightType === 'cross' ||
      (flightType === 'through_ball' && dist > 0.30);
    const kickPose = resolvePassKickPose(state, passer, flightType, isPowerStrike, aim, runHeading);
    passer.gkBallInHands = false;
    const keepStrip =
      params.keepStrikePose === true && (passer.spriteAction === 'pass_kick' || passer.spriteAction === 'power_kick');
    if ((kickPose === 'pass_trivela' || kickPose === 'pass_rabona') && ball.fxCue === 'none') {
      ball.fxCue = 'curve_ribbon';
    }
    if (!keepStrip) setAgentPose(
      passer,
      kickPose,
      kickPose === 'pass_trivela'
        ? 0.44
        : kickPose === 'pass_rabona'
          ? 0.47
          : kickPose === 'gk_punt_kick'
            ? 0.5
            : kickPose === 'gk_throw_roll'
              ? 0.53
              : isPowerStrike
                ? 0.28
                : 0.24,
      ball.fxCue,
    );
    if (!keepStrip) {
      dressPassBody(state, passer, kickPose, flightType, actualFromX, actualFromY, toX, toY, launch.apexZ, passFirstTime);
    }
  }

  if (
    arcColor &&
    (flightType === 'long_switch' ||
      flightType === 'cross' ||
      flightType === 'through_ball' ||
      flightType === 'shot')
  ) {
    state.passArc = {
      p0: { x: actualFromX, y: actualFromY },
      p1: { x: midX, y: midY },
      p2: { x: toX, y: toY },
      color: arcColor,
      alpha: flightType === 'shot' ? 0.65 : 0.42,
      ttl: duration + 0.22,
      maxTtl: duration + 0.22,
      // v12.33: a through ball pulses a target ring where it will land
      targetRing: flightType === 'through_ball',
    };
  }

  // v12.33: the through-ball runner sprints onto the landing spot
  if (flightType === 'through_ball' && targetTeamIsHome !== null && targetIdx !== null && targetIdx > 0) {
    const runner = (targetTeamIsHome ? state.homeAgents : state.awayAgents)[targetIdx];
    if (runner) {
      runner.targetX = toX;
      runner.targetY = toY;
      setAgentPose(runner, 'sprint', Math.min(0.6, duration * 0.6), 'none');
    }
  }
}

export const SIGNATURE_SHOT_CALLOUT_LABELS: Partial<Record<PitchShotStyleId, string>> = {
  trivela_curler: '트리벨라!',
  knuckleball: '무회전 너클!',
  chip_lob: '칩슛!',
  first_time_volley: '논스톱 발리!',
  finesse_curler: '감아차기!',
};

/** v13.0 the mean pace (m/s) of the hardest strike over its whole flight. */
export const SHOT_MAX_MEAN_MS = 44;

/** v13.0 a man who has just struck a shot cannot play the ball again for this long (s). */
export const SHOT_FOLLOW_THROUGH_SEC = 0.22;

/**
 * Launches a 2.5D Magnus + gravity + knuckleball guided shot synced cleanly to endpoint.
 */
export function launchBallisticShot(params: {
  state: PitchSimState;
  shotStyle: PitchShotStyleId;
  shooter: PlayerAgentState;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  targetTeamIsHome: boolean | null;
  targetIdx: number | null;
  duration?: number;
  flankSide?: -1 | 1;
  arcColor?: string;
  startZ?: number;
  lineZ?: number;
}): GuidedBallisticsSolution {
  const {
    state,
    shotStyle,
    shooter,
    fromX,
    fromY,
    toX,
    toY,
    targetTeamIsHome,
    targetIdx,
    flankSide,
    arcColor,
  } = params;

  const spec = SHOT_STYLE_CATALOG[shotStyle];
  const dist = Math.hypot(toX - fromX, toY - fromY);
  // v13.0 no strike leaves the boot faster than a man can hit it (a 35 m shot used to cross at 78 m/s)
  const rawDur = Math.max(
    params.duration ?? resolveShotFlightDuration(shotStyle, dist),
    meterDist(toX - fromX, toY - fromY) / SHOT_MAX_MEAN_MS,
  );
  const incomingZ =
    state.ball.z > 0.04 ? clamp(state.ball.z, 0.04, 0.95) : undefined;

  // Determine signed spinZ so finesse_curler bends INWARD toward far post and trivela bends OPPOSITE!
  const effectiveFlank: -1 | 1 =
    flankSide ?? (fromY < 0.5 ? -1 : 1);
  // Cross-product sign for attacking right vs left so finesse curls around GK back toward center/far post
  const dir = shooter.isHome ? 1 : -1;
  const signedSpinZ =
    shotStyle === 'finesse_curler' || shotStyle === 'trivela_curler'
      ? spec.spinZMag * effectiveFlank * dir * -1
      : spec.spinZMag * (fromY < 0.5 ? 1 : -1);

  const solved = solveGuidedShotBallistics({
    origin: { x: fromX, y: fromY },
    end: { x: toX, y: toY },
    duration: rawDur,
    spinZ: signedSpinZ,
    spinY: spec.spinY,
    wobbleAmp: spec.wobbleAmp,
    shotStyle,
    maxArcZHint: spec.preferredMaxArcZ,
    startZ: params.startZ ?? incomingZ,
    lineZ: params.lineZ,
  });

  // v12.85 the ball as it came to him (the strike below overwrites it) - for the body only
  const shotDressPre = captureShotDressPre(state, shooter);
  noteKickContact(state, shooter, fromX, fromY);
  endContestedDuelOnStrike(state);
  const ball = state.ball;
  ball.x = fromX;
  ball.y = fromY;
  ball.z = solved.z0;
  ball.prevX = fromX;
  ball.prevY = fromY;
  ball.prevZ = solved.z0;
  ball.vx = solved.vx0;
  ball.vy = solved.vy0;
  ball.vz = solved.vz0;
  ball.spinZ = solved.spinZ;
  ball.spinY = solved.spinY;
  ball.wobbleAmp = solved.wobbleAmp;
  ball.wobblePhase = 0;
  ball.flightType = 'shot';
  ball.shotStyle = shotStyle;
  ball.passPattern = null;
  ball.fxCue = spec.fxCue;
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.ownedTime = 0;
  ball.flightPath = [];
  ball.flightElapsed = 0;
  state.openPlayShot = null;
  recordBallTouch(ball, shooter.isHome, shooter.slotIndex);
  // v13.0 his foot has to come back down: a ball blocked at his toe is not struck again within the same step
  shooter.touchCooldown = Math.max(shooter.touchCooldown, SHOT_FOLLOW_THROUGH_SEC);
  // v12.58 Law 11: the shot is the ball played by a team-mate - a rebound off the keeper / the frame to
  // a man who stood offside as it was struck is an offence
  recordShotOffsideSnapshot(state, shooter.isHome, shooter.slotIndex);
  ball.passTargetTeamIsHome = targetTeamIsHome;
  ball.passTargetIdx = targetIdx;
  ball.originX = fromX;
  ball.originY = fromY;
  ball.originZ = solved.z0;
  ball.destX = toX;
  ball.destY = toY;
  ball.ctrlX = solved.ctrlX;
  ball.ctrlY = solved.ctrlY;
  ball.flightProgress = 0;
  ball.flightDuration = solved.duration;
  ball.maxArcZ = solved.maxArcZ;
  ball.pickupRollTimer = 0;
  ball.pickupRollDuration = 0;
  ball.trail = [];

  state.stats.shotStyleCountsById[shotStyle] += 1;

  // Set shooter sprite pose (`power_kick` / `header_jump` / `skill_feint` for gk_round_dribble)
  const aim = Math.atan2(toY - fromY, toX - fromX);
  shooter.heading = aim;
  shooter.facingAngle = aim;
  if (Math.abs(Math.cos(aim)) > 0.309) {
    shooter.facingRight = Math.cos(aim) > 0;
  }
  // v12.33: any foot strike on a ball already off the ground (z > 0.04) is a volley
  const strikeZ = params.startZ ?? incomingZ ?? 0;
  const airborneStrike = shotStyle !== 'power_header' && strikeZ > VOLLEY_STRIKE_MIN_Z;
  const basePose: PitchSpriteAction =
    airborneStrike && spec.spritePose === 'power_kick' ? 'volley_kick' : spec.spritePose;
  const strikePose = resolveSpecialStrikePose(state, shooter, shotStyle, strikeZ, basePose);
  setAgentPose(
    shooter,
    strikePose,
    strikePose === 'shot_scissors_volley' || strikePose === 'shot_bicycle_kick'
      ? 0.6
      : strikePose === 'shot_diving_header'
        ? 0.5
        : 0.38,
    spec.fxCue,
  );
  // v12.85 the body he really hits it with (render-only: the pose, lock and flight above are unchanged)
  dressShotBody(state, shooter, strikePose, shotStyle, strikeZ, toX, toY, shotDressPre);
  state.shotStrikeSeq += 1;
  state.lastShotAirborne = airborneStrike || shotStyle === 'first_time_volley';
  const calloutLabel = SIGNATURE_SHOT_CALLOUT_LABELS[shotStyle];
  if (calloutLabel) {
    triggerPitchCallout(
      state,
      calloutLabel,
      fromX,
      fromY,
      shooter.isHome,
      spec.fxCue,
      1.15,
    );
  }

  if (arcColor) {
    state.passArc = {
      p0: { x: fromX, y: fromY },
      p1: { x: solved.ctrlX, y: solved.ctrlY },
      p2: { x: toX, y: toY },
      color: arcColor,
      alpha: 0.65,
      ttl: solved.duration + 0.22,
      maxTtl: solved.duration + 0.22,
    };
  }

  return solved;
}

/**
 * Advances Ball physics by one step (uses fixed 1/60 micro-substeps for 2.5D Magnus shots).
 */
/** Advances the 4-frame rolling spin by the distance the ball actually travelled this step. */
export function advanceBallSpin(ball: BallState): void {
  const dx = ball.x - ball.prevX;
  const dy = ball.y - ball.prevY;
  const d = Math.hypot(dx, dy);
  if (d < 1e-7) return;
  const dir = Math.abs(dx) > 1e-7 ? Math.sign(dx) : 1;
  ball.ballSpinPhase = (ball.ballSpinPhase + d * BALL_SPIN_FRAMES_PER_UNIT * dir) % 4096;
}

function wrapAnglePi(a: number): number {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

/** v12.45 foot contact: the share of the ball's pace (relative to the foot) a touch cancels. */
export const FOOT_TOUCH_ABSORB_MIN = 0.84;
export const FOOT_TOUCH_ABSORB_MAX = 0.97;
/** v12.45 a sole on the ball cancels nearly all of its pace relative to the boot. */
export const SOLE_TRAP_ABSORB = 0.94;
/** v12.45 one foot contact changes the ball's velocity by at most this (a touch, not a strike). */
export const FOOT_TOUCH_MAX_DELTA_V = 0.66;
/** v12.45 shin / instep bump when the carrier runs into his own ball (coefficient of restitution). */
export const SHIN_BUMP_RESTITUTION = 0.32;
/** v12.45 the bump acts on a ball within this lateral band of his run line and below this height. */
export const SHIN_BUMP_LATERAL = 0.011;
export const SHIN_BUMP_MAX_Z = 0.05;

/** v12.45 touch absorb 0.84 (heavy-footed, tired) .. 0.97 (silk) from dribbling and fatigue. */
export function resolveFootTouchAbsorb(agent: ExecutionAgent): number {
  const dri = agent.profile.attrs.dri ?? 60;
  const t = clamp((dri - 55) / 40, 0, 1) * (1 - resolveFatigueLoad(agent.staminaPct) * 0.35);
  return lerp(FOOT_TOUCH_ABSORB_MIN, FOOT_TOUCH_ABSORB_MAX, t);
}

export interface FootBallImpulse {
  /** Velocity the foot means to give the ball. */
  vx: number;
  vy: number;
  /** 0..1 share of the ball's velocity relative to the foot that the contact cancels. */
  absorb: number;
  /** The foot's own velocity (what the uncancelled residue is measured against). Default 0. */
  footVx?: number;
  footVy?: number;
  /** Speed cap after the contact. */
  maxSpeed?: number;
  /** Cap on the velocity change of this one contact. Default FOOT_TOUCH_MAX_DELTA_V. */
  maxDeltaV?: number;
  /** Vertical velocity the touch gives (a scoop / flick / lift). Default: unchanged on the ground. */
  vz?: number;
  /** Spin after the contact (top-spin + / back-spin -, side-spin). */
  topSpin?: number;
  sideSpin?: number;
}

/**
 * v12.45 action-reaction foot contact: `v_new = v_push + (v_ball - v_foot) * (1 - absorb)`, capped by
 * what one contact can deliver. The ball keeps its inertia between contacts (stepUnifiedRigidBall);
 * this is the ONLY way a foot changes it. Returns the velocity change actually applied.
 */
export function applyFootBallImpulse(ball: BallState, imp: FootBallImpulse): number {
  const a = clamp(imp.absorb, 0, 1);
  const fvx = imp.footVx ?? 0;
  const fvy = imp.footVy ?? 0;
  let nvx = imp.vx + (ball.vx - fvx) * (1 - a);
  let nvy = imp.vy + (ball.vy - fvy) * (1 - a);
  const maxDv = imp.maxDeltaV ?? FOOT_TOUCH_MAX_DELTA_V;
  let dvx = nvx - ball.vx;
  let dvy = nvy - ball.vy;
  const dv = Math.hypot(dvx, dvy);
  if (dv > maxDv && dv > 1e-9) {
    dvx *= maxDv / dv;
    dvy *= maxDv / dv;
    nvx = ball.vx + dvx;
    nvy = ball.vy + dvy;
  }
  if (imp.maxSpeed !== undefined) {
    const sp = Math.hypot(nvx, nvy);
    if (sp > imp.maxSpeed && sp > 1e-9) {
      nvx *= imp.maxSpeed / sp;
      nvy *= imp.maxSpeed / sp;
    }
  }
  const applied = Math.hypot(nvx - ball.vx, nvy - ball.vy);
  ball.vx = nvx;
  ball.vy = nvy;
  if (imp.vz !== undefined) ball.vz = imp.vz;
  if (imp.topSpin !== undefined) ball.spinY = clamp(imp.topSpin, -MAX_SPIN_Y, MAX_SPIN_Y);
  if (imp.sideSpin !== undefined) ball.spinZ = clamp(imp.sideSpin, -MAX_SPIN_Z, MAX_SPIN_Z);
  return applied;
}

/**
 * v12.45 the carrier's leg is a solid body: a ball on his run line at his feet (not yet ahead of the
 * front foot) that he is running into is bumped on - v_along' = v_body(1 + e) - e * v_ball.
 */
function applyCarrierShinBump(ball: BallState, owner: PlayerAgentState, relX: number, relY: number): void {
  if (ball.z > SHIN_BUMP_MAX_Z) return;
  const sp = Math.hypot(owner.vx, owner.vy);
  if (sp < 0.03) return;
  const hx = owner.vx / sp;
  const hy = owner.vy / sp;
  const along = relX * hx + relY * hy;
  const lateral = -relX * hy + relY * hx;
  if (along > DRIBBLE_UNDERFOOT_ALONG || along < -DRIBBLE_UNDERFOOT_ALONG || Math.abs(lateral) > SHIN_BUMP_LATERAL) return;
  const ballAlong = ball.vx * hx + ball.vy * hy;
  if (ballAlong >= sp) return;
  const e = SHIN_BUMP_RESTITUTION;
  const next = sp * (1 + e) - e * ballAlong;
  ball.vx += (next - ballAlong) * hx;
  ball.vy += (next - ballAlong) * hy;
}

/** v12.47 the ball in a keeper's hands rides at waist height (z 0.14) just in front of his chest. */
export const GK_HELD_BALL_Z = 0.14;
/** v12.54 one bounce of the held ball: the 8-frame strip at 11 Hz (sprite timer runs at the default 1.4). */
export const GK_HOLD_BOUNCE_CYCLE_SEC = 8 / 11;
const GK_HOLD_BOUNCE_TIMER_RATE = 1.4;

/** v12.58 the bounced ball is back in his hands after `bounces` full cycles of the strip. */
export function isKeeperHeldBounceCycleDone(spriteAnimTimer: number, bounces: number): boolean {
  return spriteAnimTimer / GK_HOLD_BOUNCE_TIMER_RATE >= GK_HOLD_BOUNCE_CYCLE_SEC * Math.max(1, bounces);
}

/** v12.54 height of the bounced ball: in his hands at the start of the cycle, on the turf at its middle. */
export function resolveKeeperHeldBounceZ(spriteAnimTimer: number): number {
  const cycle = (((spriteAnimTimer / GK_HOLD_BOUNCE_TIMER_RATE) / GK_HOLD_BOUNCE_CYCLE_SEC) % 1 + 1) % 1;
  return GK_HELD_BALL_Z * Math.abs(Math.cos(Math.PI * cycle));
}
export const GK_HELD_BALL_AHEAD = 0.005;
/** It is eased there from where it was caught (never a position snap). */
const GK_HELD_BALL_PULL = 22;
const GK_HELD_BALL_Z_PULL = 9;
/** ... no faster than his arms bring it in (m/s over his own movement). */
const GK_HELD_BALL_MAX_MS = 20;

function stepKeeperHeldBall(ball: BallState, owner: PlayerAgentState, dt: number): void {
  // in front of his chest: along his walk when he moves, toward the pitch when he stands
  const ownerSpeed = Math.hypot(owner.vx, owner.vy);
  const fx = ownerSpeed > 0.03 ? owner.vx / ownerSpeed : owner.isHome ? 1 : -1;
  const fy = ownerSpeed > 0.03 ? owner.vy / ownerSpeed : 0;
  const hx = owner.x + fx * GK_HELD_BALL_AHEAD;
  const hy = owner.y + fy * GK_HELD_BALL_AHEAD;
  // v13.0 gathered in at a hand's pace: a ball caught at full stretch comes in over 3-4 frames (it was one, at 78+ m/s)
  let pullX = (hx - ball.x) * GK_HELD_BALL_PULL;
  let pullY = (hy - ball.y) * GK_HELD_BALL_PULL;
  const pullMs = meterDist(pullX, pullY);
  if (pullMs > GK_HELD_BALL_MAX_MS) {
    pullX *= GK_HELD_BALL_MAX_MS / pullMs;
    pullY *= GK_HELD_BALL_MAX_MS / pullMs;
  }
  const vx = owner.vx + pullX;
  const vy = owner.vy + pullY;
  ball.x += vx * dt;
  ball.y += vy * dt;
  ball.vx = vx;
  ball.vy = vy;
  if (owner.spriteAction === 'gk_hold_bounce') {
    // v12.54 the bounce: down onto the turf and back into his hands on the strip's own cycle
    const z = resolveKeeperHeldBounceZ(owner.spriteAnimTimer);
    ball.vz = dt > 0 ? (z - ball.z) / dt : 0;
    ball.z = z;
  } else {
    const vz = (GK_HELD_BALL_Z - ball.z) * GK_HELD_BALL_Z_PULL;
    ball.z = Math.max(0, ball.z + vz * dt);
    ball.vz = vz;
  }
  ball.spinZ = 0;
  ball.spinY = 0;
  ball.wobbleAmp = 0;
  ball.touchTimer += dt;
  ball.ownedTime += dt;
}

/** Sprite timer rate of one-shot strips (pitchPixelSprites PITCH_DEFAULT_TIMER_RATE). */
export const KEEPER_STRIP_TIMER_RATE = 1.4;
/**
 * v12.55 sprite timer at the frame where each catch strip's gloves meet the ball: contact frame /
 * frame count x strip seconds (PITCH_SPRITE_ACTION_SPECS) x the one-shot timer rate.
 */
export const KEEPER_CATCH_CONTACT_TIMER: Readonly<Partial<Record<PitchSpriteAction, number>>> = {
  gk_mid_catch: (2 / 6) * 0.33 * KEEPER_STRIP_TIMER_RATE,
  gk_high_claim: (3 / 8) * 0.5 * KEEPER_STRIP_TIMER_RATE,
  gk_low_scoop_collect: (2 / 8) * 0.44 * KEEPER_STRIP_TIMER_RATE,
  gk_dive: (3 / 10) * 0.58 * KEEPER_STRIP_TIMER_RATE,
  gk_dive_catch: (4 / 10) * 0.66 * KEEPER_STRIP_TIMER_RATE,
  gk_low_collapse_save: (3 / 8) * 0.5 * KEEPER_STRIP_TIMER_RATE,
};

// ============================================================================
// v12.78 the save as one movement: the step across, the take-off timed onto the ball, the stretch
// at contact and the landing - never a frozen set while the ball comes off him
// ============================================================================

/** The keeper's poses that lay his body out along the goal line (the broadcast rolls them onto it). */
export const GK_DIVE_ROLL_POSES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_dive',
  'gk_dive_catch',
  'gk_getup_with_ball',
]);
/** A shot this far across him (normalized y, ~1 m) is a dive; nearer, he gets his body behind it. */
export const GK_DIVE_POSE_GAP = 0.014;
/** Sim seconds into the dive strip where he is at full stretch (frames 4-5 of 10, both gloves out). */
export const GK_DIVE_CONTACT_SEC = 0.3;
/** Sim seconds into the punch strip where the fists meet the ball (arms at full extension). */
export const GK_PUNCH_CONTACT_SEC = 0.2;
/** A ball at least this high at his body is taken overhead (the jump / the fists); this low, he gets down. */
export const GK_SAVE_HIGH_Z = 0.26;

/** Sim seconds from the start of a save strip to the frame its gloves / body meet the ball. */
export function resolveKeeperSaveContactSec(pose: PitchSpriteAction): number {
  if (pose === 'gk_dive') return GK_DIVE_CONTACT_SEC;
  if (pose === 'gk_punch_clear') return GK_PUNCH_CONTACT_SEC;
  const timer = KEEPER_CATCH_CONTACT_TIMER[pose];
  return timer !== undefined ? timer / KEEPER_STRIP_TIMER_RATE : 0;
}

/** The set a keeper takes for a shot struck straight at him, by the height it arrives at. */
export function resolveKeeperBodySavePose(z: number): PitchSpriteAction {
  if (z >= GK_SAVE_HIGH_Z) return 'gk_high_claim';
  if (z <= GK_CATCH_LOW_Z) return 'gk_low_collapse_save';
  return 'gk_mid_catch';
}

/**
 * Seconds until a shot reaches the keeper: it crosses his x less what his reach takes off it (`reachX`,
 * pitch units along x - the glove meets it that far out). A ball going away / sideways: its remaining flight.
 */
export function resolveShotEtaAtKeeper(
  ball: Pick<BallState, 'x' | 'vx' | 'flightProgress' | 'flightDuration'>,
  keeperX: number,
  reachX = 0,
): number {
  const dx = keeperX - ball.x;
  if (Math.abs(ball.vx) > 1e-4 && dx * ball.vx > 0) return Math.max(0, (Math.abs(dx) - Math.max(0, reachX)) / Math.abs(ball.vx));
  return Math.max(0, (1 - ball.flightProgress) * ball.flightDuration);
}

/** v12.78 how far along x (pitch units) a keeper's reach `reachM` meets a shot passing `lateralM` from him. */
export function resolveKeeperReachAlongX(reachM: number, lateralM: number): number {
  return Math.sqrt(Math.max(0, reachM * reachM - lateralM * lateralM)) / PITCH_LENGTH_M;
}

/** The shot's height after `t` seconds on its own flight (spin and drag left out: the read of a keeper). */
export function predictShotZ(ball: Pick<BallState, 'z' | 'vz'>, t: number): number {
  return Math.max(0, ball.z + ball.vz * t - 0.5 * BALL_GRAVITY * t * t);
}

/**
 * v12.78 the keeper's body through a shot in flight (pose only - where he goes is the caller's). Across
 * him: the step across until the take-off that puts his full stretch on the ball's arrival, then the
 * dive along the line (gkDiveSide). At him: the set behind it at the height it comes, timed the same
 * way. The strip clock and its lock run on here (the shot branch moves him outside the steering).
 */
export function stepKeeperShotSavePose(
  gk: PlayerAgentState,
  lateralGap: number,
  side: number,
  etaSec: number,
  arriveZ: number,
  dt: number,
): void {
  gk.spriteAnimTimer += dt * computeAgentAnimTimerRate(gk.spriteAction, 0);
  gk.spriteActionLockTimer = Math.max(0, gk.spriteActionLockTimer - dt);
  if (gk.spriteAction === 'gk_dive') return;
  if (lateralGap > GK_DIVE_POSE_GAP) {
    if (etaSec <= GK_DIVE_CONTACT_SEC + dt) {
      setAgentPose(gk, 'gk_dive', GK_DIVE_CONTACT_SEC + 0.4, 'none');
      // a ball on him quicker than a full wind-up: the reflex spring (the strip joins on the rise)
      gk.spriteAnimTimer = Math.max(0, GK_DIVE_CONTACT_SEC - etaSec) * KEEPER_STRIP_TIMER_RATE;
      gk.gkDiveSide = side;
      gk.gkDiveZ = arriveZ;
    } else if (gk.spriteAction !== 'gk_sidestep_shuffle' && gk.spriteActionLockTimer <= 0) {
      setAgentPose(gk, 'gk_sidestep_shuffle', 0, 'none');
    }
    return;
  }
  const set = resolveKeeperBodySavePose(arriveZ);
  if (gk.spriteAction === set) return;
  if (etaSec <= resolveKeeperSaveContactSec(set) + dt) {
    setAgentPose(gk, set, resolveKeeperSaveContactSec(set) + 0.3, 'none');
    gk.spriteAnimTimer = Math.max(0, resolveKeeperSaveContactSec(set) - etaSec) * KEEPER_STRIP_TIMER_RATE;
  } else if (gk.spriteAction !== 'gk_split_step_set' && gk.spriteActionLockTimer <= 0) {
    setAgentPose(gk, 'gk_split_step_set', 0, 'none');
  }
}

/** The side of the line (-1 / +1) a dive from `fromY` to `toY` goes; 0 when it is at him. */
export function resolveKeeperDiveSide(fromY: number, toY: number): number {
  const d = toY - fromY;
  return Math.abs(d) <= GK_DIVE_POSE_GAP * 0.35 ? 0 : d > 0 ? 1 : -1;
}

/** The sets a keeper takes behind a shot struck at him (his catch / parry keeps the one he is in). */
export const GK_BODY_SAVE_POSES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_mid_catch',
  'gk_high_claim',
  'gk_low_collapse_save',
  'gk_low_scoop_collect',
  'gk_punch_clear',
]);

/**
 * v12.78 the pose of a save on contact: a strip he is already in keeps its timeline, one he is put
 * into now starts on its contact frame (the gloves / the body on the ball), never on its wind-up.
 */
export function applyKeeperSaveContactPose(gk: PlayerAgentState, pose: PitchSpriteAction, lockSec: number): void {
  const running = gk.spriteAction === pose;
  setAgentPose(gk, pose, lockSec, 'none');
  const contactTimer = resolveKeeperSaveContactSec(pose) * KEEPER_STRIP_TIMER_RATE;
  if (!running || gk.spriteAnimTimer < contactTimer) gk.spriteAnimTimer = contactTimer;
}

/**
 * v12.47 the keeper's hands close on the ball (shot / cross / loose ball / Director save): he owns
 * it, held at the height it was caught and eased up to the hands (no z snap), with the catch pose.
 */
export function catchBallInKeeperHands(
  state: PitchSimState,
  gk: PlayerAgentState,
  gkIsHome: boolean,
  pose: PitchSpriteAction,
  lockSec: number,
  resolveReceiverDelay?: ReceiverDelayResolver,
): void {
  // v12.52 a ball already wholly over the line is dead: no catch (goal kick / corner follows)
  if (isBallDeadOverLine(state)) return;
  const z = state.ball.z;
  claimBallForKeeper(state, gk, gkIsHome, resolveReceiverDelay);
  // v12.48 a caught ball is no longer anybody's to fight for: a duel / skill move still running over
  // the previous carrier ends here (it would knock the ball out of his hands on the next step)
  state.activeDuel = null;
  state.activeSkillMove = null;
  state.ball.z = clamp(z, 0, 0.5);
  state.ball.prevZ = state.ball.z;
  state.ball.vz = 0;
  gk.gkBallInHands = true;
  // v12.54 a catch that took him to ground (the dive, the collapse): he gets up with it afterwards
  gk.gkGetupPending = pose === 'gk_dive' || pose === 'gk_dive_catch' || pose === 'gk_low_collapse_save';
  const poseWasRunning = gk.spriteAction === pose;
  setAgentPose(gk, pose, lockSec, 'none');
  // v12.55 the gloves close on the ball now: the catch strip is never earlier than its contact frame
  // (the open ready stance is the set before the ball arrives, never a pose with the ball in it); a
  // dive already past its contact frame keeps its timeline
  const contactTimer = KEEPER_CATCH_CONTACT_TIMER[pose];
  if (contactTimer !== undefined && (!poseWasRunning || gk.spriteAnimTimer < contactTimer)) {
    gk.spriteAnimTimer = contactTimer;
  }
  if (state.director) state.stats.gkDirectorCatches = (state.stats.gkDirectorCatches ?? 0) + 1;
  else state.stats.gkOpenPlayCatches = (state.stats.gkOpenPlayCatches ?? 0) + 1;
}

/** v12.47 thigh cushion: an airborne ball (0.03..0.32) within reach, behind his run, every 0.12s at most. */
export const THIGH_CUSHION_MIN_Z = 0.03;
export const THIGH_CUSHION_MAX_Z = 0.32;
const THIGH_CUSHION_AHEAD = 0.006;
const THIGH_CUSHION_CATCH_SEC = 0.18;
const THIGH_CUSHION_MIN_INTERVAL = 0.12;

function applyCarrierThighCushion(
  ball: BallState,
  owner: PlayerAgentState,
  relX: number,
  relY: number,
  dist: number,
): void {
  if (ball.z < THIGH_CUSHION_MIN_Z || ball.z > THIGH_CUSHION_MAX_Z || dist > DRIBBLE_CONTACT_REACH) return;
  if (ball.touchTimer < THIGH_CUSHION_MIN_INTERVAL) return;
  const sp = Math.hypot(owner.vx, owner.vy);
  if (sp < 0.03) return;
  const hx = owner.vx / sp;
  const hy = owner.vy / sp;
  const along = relX * hx + relY * hy;
  if (along >= 0) return;
  const lateral = -relX * hy + relY * hx;
  const catchUp = (THIGH_CUSHION_AHEAD - along) / THIGH_CUSHION_CATCH_SEC;
  ball.vx = owner.vx + hx * catchUp + hy * lateral * 2;
  ball.vy = owner.vy + hy * catchUp - hx * lateral * 2;
  ball.vz = Math.min(ball.vz, -0.2);
  ball.touchTimer = 0;
}

/**
 * v12.35 touch-impulse ball control. The owned ball is a rigid body rolling on the grass (own vx/vy +
 * friction); the carrier's foot only acts while the ball is inside his real contact reach (0.026):
 * - moving (v12.39 2-beat dribble): one knock-on per stride cycle (0.22-0.34s, x1.32 jog .. x1.44
 *   sprint, with topspin), aimed at a point ahead on his line - no lateral magnet - and the grass
 *   slows it between touches; a turn / escaping touch never comes sooner than 0.2s
 * - stopped / shielding: a settle touch rolls it onto the front foot, the sole traps it there
 * A ball he cannot reach is never pulled back and his body is never slid toward it: it keeps rolling,
 * he has to get to it, and past DRIBBLE_LOOSE_RADIUS it is a loose ball anyone can win.
 */
/** v12.52 a carrier weights his touches to die this far inside the line (m). */
export const DRIBBLE_LINE_KEEP_M = 0.45;

/**
 * v12.52 a carrier never knocks his own ball over the line: a touch whose roll would carry the whole
 * ball out is weighted (less pace, same line) to die just inside it - the dribbler stops it at the
 * line and turns, cuts back or crosses, as a real one does. Touches only: a ball rolling free is never
 * braked by an invisible hand.
 */
export function keepDribbleTouchInside(ball: BallState): void {
  if (ball.z > 0.03) return;
  const s0 = meterSpeed(ball.vx, ball.vy);
  if (s0 <= ROLL_STOP_SPEED) return;
  const ux = (ball.vx * PITCH_LENGTH_M) / s0;
  const uy = (ball.vy * PITCH_WIDTH_M) / s0;
  const xm = ball.x * PITCH_LENGTH_M;
  const ym = ball.y * PITCH_WIDTH_M;
  let room = Number.POSITIVE_INFINITY;
  if (ux > 1e-6) room = Math.min(room, (PITCH_LENGTH_M - DRIBBLE_LINE_KEEP_M - xm) / ux);
  else if (ux < -1e-6) room = Math.min(room, (xm - DRIBBLE_LINE_KEEP_M) / -ux);
  if (uy > 1e-6) room = Math.min(room, (PITCH_WIDTH_M - DRIBBLE_LINE_KEEP_M - ym) / uy);
  else if (uy < -1e-6) room = Math.min(room, (ym - DRIBBLE_LINE_KEEP_M) / -uy);
  if (rollStopDistance(s0) <= room) return;
  const k = rollLaunchSpeedForEnd(Math.max(0, room), 0) / s0;
  ball.vx *= k;
  ball.vy *= k;
}

/** v12.59 the carrier's ball-mastery mix (resolved once per player, cached on his agent). */
export function getAgentBallMastery(agent: PlayerAgentState): BallMasteryProfile {
  const cached = agent.ballMastery;
  if (cached && cached.playerId === agent.profile.playerId) return cached.value;
  const value = resolveBallMasteryProfile(agent.profile);
  agent.ballMastery = { playerId: agent.profile.playerId, value };
  return value;
}

/** v12.59 a mastery move may be played (the cooldown since his last one has run, open live play). */
export function isBallMasteryReady(state: PitchSimState, agent: PlayerAgentState): boolean {
  if (agent.slotIndex === 0 || state.activeSkillMove || state.activeDuel) return false;
  // the scripted (multiplayer) director picture is never re-shaped by a mastery touch
  if (state.director && !state.director.live) return false;
  return state.simTime - (agent.ballMasteryAt ?? -99) >= BALL_MASTERY_COOLDOWN_SEC;
}

/** Rotate a pitch-unit vector by `rad` at its true angle on the 105 x 68 m pitch. */
function rotatePitchVector(x: number, y: number, rad: number): { x: number; y: number } {
  const mx = x * PITCH_LENGTH_M;
  const my = y * PITCH_WIDTH_M;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: (mx * c - my * s) / PITCH_LENGTH_M, y: (mx * s + my * c) / PITCH_WIDTH_M };
}

function masteryRollSalt(agent: PlayerAgentState, k: number): number {
  return 0x4d41 + k * 131 + agent.slotIndex * 7 + (agent.isHome ? 0 : 97);
}

/** v12.59 the mastery touch this carrier plays now, or null for his plain touch (deterministic tick roll). */
function planCarrierMasteryTouch(
  state: PitchSimState,
  owner: PlayerAgentState,
  opp: PlayerAgentState,
  oppM: number,
  runM: number,
): BallMasteryTouchPlan | null {
  if (!isBallMasteryReady(state, owner) || !isDribbleTouchPoseFree(owner)) return null;
  const m = getAgentBallMastery(owner);
  const pressure01 = resolveBallMasteryPressure(oppM);
  const chance = resolveBallMasteryTouchChance(m.mastery, pressure01);
  if (chance <= 0 || cosmeticRoll(state, masteryRollSalt(owner, 1)) >= chance) return null;
  const hmx = owner.vx * PITCH_LENGTH_M;
  const hmy = owner.vy * PITCH_WIDTH_M;
  const hm = Math.max(1e-6, Math.hypot(hmx, hmy));
  const dmx = (opp.x - owner.x) * PITCH_LENGTH_M;
  const dmy = (opp.y - owner.y) * PITCH_WIDTH_M;
  const dm = Math.max(1e-6, Math.hypot(dmx, dmy));
  const cross = hmx * dmy - hmy * dmx;
  return planBallMasteryTouch(
    m,
    {
      pressure01,
      defenderAhead: (hmx * dmx + hmy * dmy) / (hm * dm),
      defenderSide: cross >= 0 ? 1 : -1,
      speed01: clamp(runM / 8.5, 0, 1),
    },
    cosmeticRoll(state, masteryRollSalt(owner, 2)),
    cosmeticRoll(state, masteryRollSalt(owner, 3)),
  );
}

const TACKLE_HURDLE_SLIDE_POSES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'slide_tackle',
  'foul_late_challenge',
  'pass_sliding_save',
]);

/** v12.59 the skip over a sliding leg (a magnet / rhythm carrier who keeps it; the body only). */
function maybeSkipOverTackle(state: PitchSimState, owner: PlayerAgentState): void {
  if (!isBallMasteryReady(state, owner) || !isDribbleTouchPoseFree(owner)) return;
  const oppAgents = owner.isHome ? state.awayAgents : state.homeAgents;
  for (let i = 1; i < oppAgents.length; i += 1) {
    const o = oppAgents[i];
    if (o.sentOff || !TACKLE_HURDLE_SLIDE_POSES.has(o.spriteAction)) continue;
    const dx = owner.x - o.x;
    const dy = owner.y - o.y;
    if (meterDist(dx, dy) > TACKLE_HURDLE_REACH_M) continue;
    // the leg is coming at him (not a slide away from him)
    if (o.vx * dx + o.vy * dy <= 0) continue;
    const m = getAgentBallMastery(owner);
    if (cosmeticRoll(state, masteryRollSalt(owner, 4)) >= resolveTackleHurdleChance(m)) {
      owner.ballMasteryAt = state.simTime;
      return;
    }
    setAgentPose(owner, 'mastery_tackle_hurdle', 0.36, 'none');
    owner.ballMasteryAt = state.simTime;
    state.stats.tackleHurdles = (state.stats.tackleHurdles ?? 0) + 1;
    return;
  }
}

/** v12.59 a pass played within this of his first touch (s) is a first-time pass. */
export const ONE_TOUCH_PASS_OWNED_SEC = 0.32;
/** v12.59 a ground pass that leaves this many outfield men behind it, for this gain (m), is a kill pass. */
export const KILL_PASS_BYPASSED_MIN = 3;
export const KILL_PASS_GAIN_M = 14;
const MOVE_PASS_FLIGHTS: ReadonlySet<BallFlightType> = new Set<BallFlightType>(['ground_pass', 'through_ball', 'cross', 'long_switch']);

/**
 * v12.59 the render marks of a pass at its launch (read by the renderer only - no decision reads them):
 * the kill pass (a through ball, or a ground ball forward that leaves 3+ men behind it) and the one
 * played first time. Pure reads of the state - no sim RNG draw.
 */
function markPassRenderTraits(
  state: PitchSimState,
  p: {
    flightType: BallFlightType;
    toX: number;
    toY: number;
    passerIsHome: boolean;
    passerIdx: number;
    passPattern: PitchPassPatternId | null;
    rebound: boolean;
    bounce: boolean;
  },
): void {
  const ball = state.ball;
  ball.killPass = false;
  ball.oneTouchPass = false;
  const atHisFoot = ball.ownerIdx === p.passerIdx && ball.ownerTeamIsHome === p.passerIsHome;
  const oneTouch = atHisFoot
    ? ball.ownedTime < ONE_TOUCH_PASS_OWNED_SEC
    : ball.ownerIdx === null && Math.hypot(ball.vx, ball.vy) > 0.08;
  // v15.5 the ball weighted for a runner is a pass of the move as well (only a bounce is not)
  if (!p.bounce && p.passerIdx >= 0 && MOVE_PASS_FLIGHTS.has(p.flightType)) {
    // the one place a pass is written down: each pass counts once
    noteMovePass(state, p.passerIsHome, {
      t: state.simTime,
      idx: p.passerIdx,
      x: ball.x,
      y: ball.y,
      firstTime: oneTouch && !state.restart,
      flight: p.flightType,
      ...(p.flightType === 'cross' || p.flightType === 'long_switch' ? { long: true } : {}),
    });
  }
  if (p.rebound || p.passerIdx < 0) return;
  const fromDepth = getAttackDepth(p.passerIsHome, ball.x);
  const toDepth = getAttackDepth(p.passerIsHome, p.toX);
  let bypassed = 0;
  if (toDepth > fromDepth) {
    const defenders = p.passerIsHome ? state.awayAgents : state.homeAgents;
    for (let i = 1; i < defenders.length; i += 1) {
      const d = defenders[i];
      if (d.sentOff) continue;
      const dd = getAttackDepth(p.passerIsHome, d.x);
      if (dd > fromDepth + 0.01 && dd < toDepth - 0.01) bypassed += 1;
    }
  }
  const gainM = (toDepth - fromDepth) * PITCH_LENGTH_M;
  const kill =
    p.flightType === 'through_ball' ||
    p.passPattern === 'through_ball_lead' ||
    (p.flightType === 'ground_pass' && bypassed >= KILL_PASS_BYPASSED_MIN && gainM >= KILL_PASS_GAIN_M);
  ball.killPass = kill;
  ball.oneTouchPass = oneTouch;
  state.passLaunchSeq = (state.passLaunchSeq ?? 0) + 1;
  state.lastPassFlight = p.flightType;
  if (kill) state.stats.killPasses = (state.stats.killPasses ?? 0) + 1;
  if (oneTouch) state.stats.oneTouchPasses = (state.stats.oneTouchPasses ?? 0) + 1;
}

/** v12.59 the way a good carrier goes away from the man he has just beaten (his style's exit). */
const DUEL_EXIT_POSE: Readonly<Record<BallMasteryStyle, PitchSpriteAction>> = {
  magnet: 'mastery_slalom_shift',
  low_centre: 'mastery_low_burst_cut',
  rhythm: 'mastery_sole_drag_shuffle',
  press_escape: 'escape_spin_turn',
};

/**
 * v12.59 the body the winner of a take-on goes away with: the plain burst (`sprint`), or - for a good
 * carrier, more often the better he is - his own exit (the slalom shift, the low diagonal burst, the
 * sole drag, the spin away). The burst speed itself is the duel's; only the body changes. A
 * deterministic tick roll (no sim RNG draw); the scripted director's picture keeps the plain burst.
 */
export function resolveDuelWinExitPose(state: PitchSimState, carrier: PlayerAgentState): PitchSpriteAction {
  if (carrier.slotIndex === 0 || (state.director && !state.director.live)) return 'sprint';
  if (state.simTime - (carrier.ballMasteryAt ?? -99) < BALL_MASTERY_COOLDOWN_SEC) return 'sprint';
  const m = getAgentBallMastery(carrier);
  if (cosmeticRoll(state, masteryRollSalt(carrier, 7)) >= m.mastery * 0.8) return 'sprint';
  let u = cosmeticRoll(state, masteryRollSalt(carrier, 8));
  let style: BallMasteryStyle = 'low_centre';
  for (const k of BALL_MASTERY_STYLES) {
    u -= m.shares[k];
    style = k;
    if (u < 0) break;
  }
  carrier.ballMasteryAt = state.simTime;
  const byStyle = (state.stats.ballMasteryByStyle ??= {});
  byStyle[`exit_${style}`] = (byStyle[`exit_${style}`] ?? 0) + 1;
  return DUEL_EXIT_POSE[style];
}

/** v12.59 how far (m) a press-escape turn takes him before he looks up again; la pausa is a half step. */
const PRESS_ESCAPE_CARRY_M = 5.2;
const LA_PAUSA_STEP_M = 1.1;

function isPressEscapePose(action: PitchSpriteAction): action is PressEscapeRead {
  return Object.prototype.hasOwnProperty.call(PRESS_ESCAPE_LOCK_SEC, action);
}

/** v12.59 he is still in the turn he just played to get out of a press (the shield fallback waits). */
export function isCarrierPressEscaping(state: PitchSimState, carrier: PlayerAgentState): boolean {
  const action = carrier.spriteAction;
  if (!isPressEscapePose(action)) return false;
  return state.simTime - (carrier.ballMasteryAt ?? -99) < PRESS_ESCAPE_LOCK_SEC[action];
}

/**
 * v12.59 always-on ball mastery: a man closing in front of a good carrier is not always shielded
 * against - he turns out of it (outside hook, sole pivot, the spin through the blind side) or lets the
 * charge go by (la pausa), and carries on away from the man. Only the carrier's line changes: the
 * presser can still follow and tackle him (the duel checks are untouched). A deterministic tick roll -
 * the sim RNG is not drawn. Returns true when he played the turn.
 */
export function tryCarrierPressEscape(
  state: PitchSimState,
  carrier: PlayerAgentState,
  presser: PlayerAgentState,
): boolean {
  if (!isBallMasteryReady(state, carrier) || !isDribbleTouchPoseFree(carrier)) return false;
  const ball = state.ball;
  if (ball.z > 0.05 || meterDist(ball.x - carrier.x, ball.y - carrier.y) > FOOT_REACH_M * 1.6) return false;
  const m = getAgentBallMastery(carrier);
  const presserM = meterDist(presser.x - carrier.x, presser.y - carrier.y);
  const pressure01 = resolveBallMasteryPressure(presserM);
  const chance = resolvePressEscapeChance(m, pressure01);
  if (chance <= 0 || cosmeticRoll(state, masteryRollSalt(carrier, 5)) >= chance) return false;

  // the way out: away from the man, leaning upfield, never into the touchline (true metres)
  const dxM = (carrier.x - presser.x) * PITCH_LENGTH_M;
  const dyM = (carrier.y - presser.y) * PITCH_WIDTH_M;
  const dM = Math.max(1e-6, Math.hypot(dxM, dyM));
  let ex = dxM / dM + (carrier.isHome ? 0.35 : -0.35);
  let ey = dyM / dM;
  if (carrier.y < 0.12) ey += 0.7;
  else if (carrier.y > 0.88) ey -= 0.7;
  const en = Math.max(1e-6, Math.hypot(ex, ey));
  ex /= en;
  ey /= en;
  // his line now (his run, or the way he faces when he is stood on it)
  const runMx = carrier.vx * PITCH_LENGTH_M;
  const runMy = carrier.vy * PITCH_WIDTH_M;
  const running = Math.hypot(runMx, runMy) > 0.8;
  const hx = running ? runMx : Math.cos(carrier.facingAngle) * PITCH_LENGTH_M;
  const hy = running ? runMy : Math.sin(carrier.facingAngle) * PITCH_WIDTH_M;
  const turnRad = Math.atan2(hx * ey - hy * ex, hx * ex + hy * ey);
  // how fast the man is coming at him (m/s, along the line between them)
  const closing =
    ((presser.vx - carrier.vx) * PITCH_LENGTH_M * dxM + (presser.vy - carrier.vy) * PITCH_WIDTH_M * dyM) / dM;
  // v12.76 the man already going to ground at the ball (a slide, a lunge), for the chip over it
  const presserLunge01 = clamp(
    Math.max((presser.slideCommitTimer ?? 0) > 0 ? 1 : 0, TACKLE_HURDLE_SLIDE_POSES.has(presser.spriteAction) ? 1 : 0, clamp((closing - 5.5) / 3, 0, 0.6)),
    0,
    1,
  );
  const turn = resolvePressEscapeRead({
    turnRad,
    presserClosingMs: closing,
    presserLunge01,
    carrierSpeedMs: Math.hypot(runMx, runMy),
    mastery: m.mastery,
    composure: resolveAgentComposure(carrier.profile),
    iq: resolveAgentFootballIq(carrier.profile),
    u: cosmeticRoll(state, masteryRollSalt(carrier, 6)),
  });
  const lock = PRESS_ESCAPE_LOCK_SEC[turn];
  const pausa = turn === 'escape_la_pausa';
  const read = Object.prototype.hasOwnProperty.call(PRESS_ESCAPE_READ_CARRY, turn)
    ? PRESS_ESCAPE_READ_CARRY[turn as keyof typeof PRESS_ESCAPE_READ_CARRY]
    : null;
  if (read) {
    // v12.76 the Iniesta reads: away from the man, or on through his own line past him
    const runN = Math.max(1e-6, Math.hypot(hx, hy));
    let lx = ex * (1 - read.along) + (hx / runN) * read.along;
    let ly = ey * (1 - read.along) + (hy / runN) * read.along;
    const ln = Math.max(1e-6, Math.hypot(lx, ly));
    lx /= ln;
    ly /= ln;
    carrier.targetX = clamp(carrier.x + (lx * read.reachM) / PITCH_LENGTH_M, 0.04, 0.96);
    carrier.targetY = clamp(carrier.y + (ly * read.reachM) / PITCH_WIDTH_M, 0.04, 0.96);
    const runMs = Math.hypot(runMx, runMy);
    const keepMs = turn === 'escape_burst_accel' ? Math.max(runMs, PRESS_ESCAPE_BURST_MIN_MS) : runMs * read.keep;
    carrier.vx = (lx * keepMs) / PITCH_LENGTH_M;
    carrier.vy = (ly * keepMs) / PITCH_WIDTH_M;
    if (turn === 'escape_chip_over_tackle' && ball.z < 0.02) {
      // the dink over the leg: a little pop on his line, he hops after it
      ball.vz = Math.max(ball.vz, Math.sqrt(2 * BALL_GRAVITY * PRESS_ESCAPE_CHIP_APEX_Z));
      ball.vx = (lx * PRESS_ESCAPE_CHIP_BALL_MS) / PITCH_LENGTH_M;
      ball.vy = (ly * PRESS_ESCAPE_CHIP_BALL_MS) / PITCH_WIDTH_M;
    }
  } else {
    const reachM = pausa ? LA_PAUSA_STEP_M : PRESS_ESCAPE_CARRY_M;
    carrier.targetX = clamp(carrier.x + (ex * reachM) / PITCH_LENGTH_M, 0.04, 0.96);
    carrier.targetY = clamp(carrier.y + (ey * reachM) / PITCH_WIDTH_M, 0.04, 0.96);
    if (pausa) {
      // he stops it dead under the sole and lets the charge go by
      carrier.vx *= 0.35;
      carrier.vy *= 0.35;
    } else {
      // the body comes round with the ball (the turn touch itself is the carrier ball physics')
      const keepMs = Math.hypot(runMx, runMy) * (turn === 'escape_outside_hook' ? 0.55 : 0.35);
      carrier.vx = (ex * keepMs) / PITCH_LENGTH_M;
      carrier.vy = (ey * keepMs) / PITCH_WIDTH_M;
    }
  }
  setAgentPose(carrier, turn, lock, 'none');
  carrier.ballMasteryAt = state.simTime;
  const extraHold = read ? (PRESS_ESCAPE_EXTRA_HOLD_SEC[turn as keyof typeof PRESS_ESCAPE_EXTRA_HOLD_SEC] ?? 0) : 0;
  state.carrierDecisionDelay = Math.max(
    state.carrierDecisionDelay,
    state.carrierHoldTimer + (pausa ? LA_PAUSA_HOLD_SEC : lock + extraHold),
  );
  state.stats.pressEscapeTurns = (state.stats.pressEscapeTurns ?? 0) + 1;
  const byTurn = (state.stats.pressEscapeByTurn ??= {});
  byTurn[turn] = (byTurn[turn] ?? 0) + 1;
  if (read) {
    state.stats.pressEscapeReads = (state.stats.pressEscapeReads ?? 0) + 1;
    const byRead = (state.stats.pressEscapeReadsById ??= {});
    byRead[turn] = (byRead[turn] ?? 0) + 1;
  }
  return true;
}

export function stepCarrierBallControl(
  state: PitchSimState,
  ball: BallState,
  owner: PlayerAgentState,
  dt: number,
): void {
  ball.pickupRollTimer = 0;
  ball.pickupRollDuration = 0;
  // v12.47 the keeper has it in his hands (in his box): it rides at the hands, not on the grass
  if (owner.slotIndex === 0 && owner.gkBallInHands) {
    if (isKeeperInOwnBox(owner)) {
      stepKeeperHeldBall(ball, owner, dt);
      return;
    }
    owner.gkBallInHands = false;
  }

  // 1) Free roll between touches: the very same rigid body as every other ball (v12.45 - no carry-only
  // integration). The roll spin decays with the grass.
  integrateRigidBall(ball, dt, 0, 0, true);
  ball.spinY *= Math.exp(-GRASS_DRAG * dt);
  ball.touchTimer += dt;
  ball.ownedTime += dt;

  const ownerSpeed = Math.hypot(owner.vx, owner.vy);
  const shielding = owner.carrierPhase === 'check_and_shield';
  const relX = ball.x - owner.x;
  const relY = ball.y - owner.y;
  const dist = Math.hypot(relX, relY);
  // v12.52 his foot touches the ball only within a stride's reach of his body (m, not a 2.7 m bubble)
  const distM = meterDist(relX, relY);
  const footOnBall = distM <= FOOT_REACH_M && ball.z < 0.03;
  // v12.45 how cleanly his foot meets it (dri, tired legs): the rest of the ball's own pace stays on it
  const touchAbsorb = resolveFootTouchAbsorb(owner);
  // v12.45 the body is solid: running into a ball at his feet, the shin bumps it on (restitution)
  // instead of the ball sliding under him - velocity only, never a position snap
  applyCarrierShinBump(ball, owner, relX, relY);
  // v12.47 a ball still in the air at his body (thigh / chest height) that has dropped behind his run
  // is cushioned down onto his line (a velocity touch inside his reach, never a snap)
  applyCarrierThighCushion(ball, owner, relX, relY, dist);
  // v12.59 a man sliding in at a magnet / rhythm carrier who still has it: he skips over the leg
  maybeSkipOverTackle(state, owner);

  if (ownerSpeed > 0.02 && (!shielding || ownerSpeed > DRIBBLE_SHIELD_MOVE_SPEED)) {
    // 2a) Running with the ball: knock-on touches while the foot can reach it
    const heading = Math.atan2(owner.vy, owner.vx);
    const hx = Math.cos(heading);
    const hy = Math.sin(heading);
    const along = relX * hx + relY * hy;
    const lateral = -relX * hy + relY * hx;
    // One touch per stride cycle (every second foot plant), the sprite's contact frame on phase 0
    const interval = resolveDribbleTouchInterval(ownerSpeed);
    owner.dribbleTouchPhase = (owner.dribbleTouchPhase + dt / interval) % 1;
    const behindFoot = along < DRIBBLE_FOOT_REACH;
    const drifting = Math.abs(lateral) > 0.012;
    // Turn touch: the ball is rolling somewhere he is no longer going
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const turning = ballSpeed > 0.02 && (ball.vx * hx + ball.vy * hy) / ballSpeed < 0.9;
    // v12.42 is there a defender close enough to keep the touches short?
    // v12.59 (and who is nearest: the ball-mastery touch reads where he is)
    const oppAgents = owner.isHome ? state.awayAgents : state.homeAgents;
    let closeDefender = false;
    let nearestOpp: PlayerAgentState | null = null;
    let nearestOppM = Number.POSITIVE_INFINITY;
    for (let i = 0; i < oppAgents.length; i += 1) {
      const o = oppAgents[i];
      if (Math.hypot(o.x - owner.x, o.y - owner.y) < DRIBBLE_CLOSE_DEFENDER_RADIUS) closeDefender = true;
      if (o.sentOff) continue;
      const dM = meterDist(o.x - owner.x, o.y - owner.y);
      if (dM < nearestOppM) {
        nearestOppM = dM;
        nearestOpp = o;
      }
    }
    // v12.52 about to play it (pass / shot due): the touches stay close so it is at his foot to strike
    const decisionSoon = state.carrierHoldTimer >= state.carrierDecisionDelay - DRIBBLE_DECISION_SETUP_SEC;
    // v12.52 arriving where he was taking it (or past it): close touches, he does not knock it on
    // past his spot and chase it over the line
    const tgtDx = owner.targetX - owner.x;
    const tgtDy = owner.targetY - owner.y;
    const nearTarget =
      meterDist(tgtDx, tgtDy) < DRIBBLE_NEAR_TARGET_M || tgtDx * hx + tgtDy * hy < 0;
    const closeTouches = closeDefender || decisionSoon || nearTarget;
    let knock = resolveDribbleKnockDistance(ownerSpeed, closeTouches);
    if (!closeTouches && nearestOpp) {
      knock += resolveKnockAndRunExtra({
        ownTopMs: resolveAgentOwnTopSpeedMs(owner),
        oppTopMs: resolveAgentOwnTopSpeedMs(nearestOpp),
        nearestOppM,
        sprint01: clamp((ownerSpeed - 0.08) / 0.1, 0, 1),
      });
    }
    // Getting away: the ball outruns the foot past the knock he meant, toward the edge of his reach
    const escaping =
      dist > DRIBBLE_CONTACT_REACH * 0.8 &&
      along > knock + 0.004 &&
      ball.vx * relX + ball.vy * relY > owner.vx * relX + owner.vy * relY;
    // v12.42 the next knock-on waits until he has caught up with the last one (ball back at his front foot)
    // v12.52 measured in metres along his run (0.85 m: the ball really is at his front foot)
    const runM = Math.hypot(owner.vx * PITCH_LENGTH_M, owner.vy * PITCH_WIDTH_M);
    const alongM =
      runM > 1e-6 ? (relX * PITCH_LENGTH_M * owner.vx * PITCH_LENGTH_M + relY * PITCH_WIDTH_M * owner.vy * PITCH_WIDTH_M) / runM : 0;
    const caughtUp = along <= DRIBBLE_KNOCK_CATCH_ALONG && alongM <= DRIBBLE_CATCH_ALONG_M;
    const due =
      (ball.touchTimer >= interval && caughtUp) ||
      ((turning || escaping || behindFoot || drifting) && ball.touchTimer >= DRIBBLE_TOUCH_HARD_MIN_INTERVAL);
    // v12.39 drag-back turn: he is running one way to fetch it but means to go the other (his
    // steering target is behind his run) - the touch rolls it softly toward where he is going
    const intentX = owner.targetX - owner.x;
    const intentY = owner.targetY - owner.y;
    const intentLen = Math.hypot(intentX, intentY);
    // v12.52 also once the fetch has closed to his foot (the metre fetch ends just inside his reach):
    // with his target behind him the touch turns it, it is never knocked on away from where he goes
    const turnBack =
      intentLen > DRIBBLE_TURN_INTENT_MIN_DIST &&
      (intentX * hx + intentY * hy) / intentLen < DRIBBLE_TURN_BACK_COS;
    const cutAngle = Math.abs(wrapAnglePi(heading - ball.dribbleControlAngle));
    const underFoot = along < DRIBBLE_UNDERFOOT_ALONG;
    // the rescue keeps the 2-beat rhythm (0.2s) on a free run; only a pressed carrier fetches it sooner
    const rescueWait = closeDefender ? DRIBBLE_RESCUE_MIN_INTERVAL : DRIBBLE_TOUCH_HARD_MIN_INTERVAL;
    if (footOnBall && underFoot && !turnBack && ball.touchTimer >= rescueWait) {
      // v12.42 the ball is under / behind his foot: touch it straight back onto his front foot line,
      // 0.012-0.022 ahead of him in 0.2s (a sole roll when it had slipped behind him)
      const sprintT = clamp((ownerSpeed - 0.08) / 0.1, 0, 1);
      const ahead = closeDefender
        ? DRIBBLE_RESCUE_AHEAD_MIN
        : lerp(DRIBBLE_RESCUE_AHEAD_MIN, DRIBBLE_RESCUE_AHEAD_MAX, sprintT);
      const T = DRIBBLE_RESCUE_SEC;
      const gain = GRASS_DRAG / (1 - Math.exp(-GRASS_DRAG * T));
      const tx = owner.x + hx * (ownerSpeed * T + ahead);
      const ty = owner.y + hy * (ownerSpeed * T + ahead);
      let vx = (tx - ball.x) * gain;
      let vy = (ty - ball.y) * gain;
      const vm = Math.hypot(vx, vy);
      const vCap = ownerSpeed * DRIBBLE_KNOCK_MULT_MAX + 0.06;
      if (vm > vCap) {
        vx = (vx / vm) * vCap;
        vy = (vy / vm) * vCap;
      }
      applyFootBallImpulse(ball, {
        vx,
        vy,
        absorb: touchAbsorb,
        footVx: owner.vx,
        footVy: owner.vy,
        maxSpeed: vCap,
        topSpin: 0,
      });
      ball.touchTimer = 0;
      owner.dribbleTouchPhase = 0;
      ball.dribbleControlAngle = heading;
      if (isDribbleTouchPoseFree(owner)) {
        if (along < DRIBBLE_SOLE_ROLL_ALONG) {
          setAgentPose(owner, 'sole_roll_turn', 0.3, 'spin_dust');
          state.stats.soleRollTurns = (state.stats.soleRollTurns ?? 0) + 1;
        } else if (cutAngle >= DRIBBLE_CUT_MIN_ANGLE) {
          setAgentPose(owner, 'dribble_cut', 0.28, 'spin_dust');
          state.stats.dribbleCuts = (state.stats.dribbleCuts ?? 0) + 1;
        }
      }
      recordBallTouch(ball, owner.isHome, owner.slotIndex);
    } else if (footOnBall && turnBack && ball.touchTimer >= DRIBBLE_TOUCH_HARD_MIN_INTERVAL) {
      applyFootBallImpulse(ball, {
        vx: (intentX / intentLen) * DRIBBLE_TURN_TOUCH_SPEED,
        vy: (intentY / intentLen) * DRIBBLE_TURN_TOUCH_SPEED,
        absorb: touchAbsorb,
        footVx: owner.vx,
        footVy: owner.vy,
        topSpin: 0,
      });
      ball.touchTimer = 0;
      owner.dribbleTouchPhase = 0;
      ball.dribbleControlAngle = Math.atan2(intentY, intentX);
      recordBallTouch(ball, owner.isHome, owner.slotIndex);
    } else if (footOnBall && due) {
      // v12.59 always-on ball mastery: with a man near him a good carrier plays his everyday touch his
      // own way - glued to the boot, off the line away from the man, the body cutting after it
      const masteryPlan =
        !escaping && !turning && nearestOpp
          ? planCarrierMasteryTouch(state, owner, nearestOpp, nearestOppM, runM)
          : null;
      // v12.42 knock-on sized by distance: 0.020-0.032 ahead of him in space, 0.010-0.016 with a
      // defender within 0.11 (x1.32 / x1.44 stay the close-control floor of a jog / a sprint)
      const sprintT = clamp((ownerSpeed - 0.08) / 0.12, 0, 1);
      const floorMult =
        closeDefender || masteryPlan
          ? DRIBBLE_KNOCK_MULT_MIN
          : lerp(DRIBBLE_TOUCH_SPEED_MULT, SPRINT_KNOCK_ON_SPEED_MULT, sprintT) * 0.9;
      const touchKnock = masteryPlan ? knock * masteryPlan.knockScale : knock;
      // a ball already running past his knock is only cushioned back to his pace
      const mult =
        escaping && !turning
          ? 1.02
          : Math.max(floorMult, resolveKnockOnMult(ownerSpeed, Math.max(0, touchKnock - along), runM));
      const lead = ownerSpeed * interval + 0.012;
      let ax = owner.x + hx * lead - ball.x;
      let ay = owner.y + hy * lead - ball.y;
      const an = Math.hypot(ax, ay);
      if (an < 1e-6 || ax * hx + ay * hy <= 0) {
        ax = hx;
        ay = hy;
      } else {
        ax /= an;
        ay /= an;
      }
      if (masteryPlan) {
        // the touch leaves his line by the plan's angle (true angle, in metres), the body follows part of it
        const turned = rotatePitchVector(ax, ay, masteryPlan.turnRad);
        ax = turned.x;
        ay = turned.y;
        const body = rotatePitchVector(owner.vx, owner.vy, masteryPlan.turnRad * masteryPlan.bodyFollow);
        owner.vx = body.x;
        owner.vy = body.y;
      }
      const v = ownerSpeed * mult;
      // laces under the ball: a little topspin so it rolls true (render roll, no flight effect)
      applyFootBallImpulse(ball, {
        vx: ax * v,
        vy: ay * v,
        absorb: touchAbsorb,
        footVx: owner.vx,
        footVy: owner.vy,
        topSpin: clamp(v * 6, 0, MAX_SPIN_Y * 0.4),
      });
      ball.touchTimer = 0;
      owner.dribbleTouchPhase = 0;
      if (masteryPlan) {
        setAgentPose(owner, masteryPlan.pose, masteryPlan.lockSec, 'none');
        owner.ballMasteryAt = state.simTime;
        state.stats.ballMasteryTouches = (state.stats.ballMasteryTouches ?? 0) + 1;
        const byStyle = (state.stats.ballMasteryByStyle ??= {});
        byStyle[masteryPlan.style] = (byStyle[masteryPlan.style] ?? 0) + 1;
      }
      // v12.42 a touch that changes his line by >= 32 degrees is a cut (with a dust burst)
      if (cutAngle >= DRIBBLE_CUT_MIN_ANGLE && isDribbleTouchPoseFree(owner)) {
        setAgentPose(owner, 'dribble_cut', 0.28, 'spin_dust');
        state.stats.dribbleCuts = (state.stats.dribbleCuts ?? 0) + 1;
      }
      ball.dribbleControlAngle = heading;
      recordBallTouch(ball, owner.isHome, owner.slotIndex);
    }
  } else {
    // 2b) Stopped / check_and_shield: settle at the front foot, rotating the control angle at <= 2.2 rad/s
    let desired = owner.facingAngle;
    // v12.52 a man stood on the ball with somewhere to take it and the ball behind him turns it that
    // way (a ball received facing his own goal is not left settled behind him while he means to go on)
    const settleIntentX = owner.targetX - owner.x;
    const settleIntentY = owner.targetY - owner.y;
    if (!shielding && Math.hypot(settleIntentX, settleIntentY) > DRIBBLE_TURN_INTENT_MIN_DIST) {
      const intentAngle = Math.atan2(settleIntentY, settleIntentX);
      // only a ball the far side of him from where he is going (the settle spot alone never turns it)
      if (Math.abs(wrapAnglePi(intentAngle - ball.dribbleControlAngle)) > Math.PI / 2) desired = intentAngle;
    }
    if (shielding) {
      const oppAgents = owner.isHome ? state.awayAgents : state.homeAgents;
      let nearestD = 0.16;
      for (let i = 1; i < oppAgents.length; i += 1) {
        const d = Math.hypot(oppAgents[i].x - owner.x, oppAgents[i].y - owner.y);
        if (d < nearestD) {
          nearestD = d;
          desired = Math.atan2(owner.y - oppAgents[i].y, owner.x - oppAgents[i].x);
        }
      }
    }
    const diff = wrapAnglePi(desired - ball.dribbleControlAngle);
    const maxTurn = 2.2 * dt;
    ball.dribbleControlAngle = wrapAnglePi(
      ball.dribbleControlAngle + clamp(diff, -maxTurn, maxTurn),
    );
    const ca = Math.cos(ball.dribbleControlAngle);
    const sa = Math.sin(ball.dribbleControlAngle);
    const unitM = Math.max(1e-6, Math.hypot(ca * PITCH_LENGTH_M, sa * PITCH_WIDTH_M));
    const tx = owner.x + (ca * DRIBBLE_SETTLE_M) / unitM;
    const ty = owner.y + (sa * DRIBBLE_SETTLE_M) / unitM;
    // planted, his sole reaches a little further than a running stride
    const soleOnBall = distM <= DRIBBLE_SETTLE_REACH_M && ball.z < 0.03;
    const ex = tx - ball.x;
    const ey = ty - ball.y;
    const err = Math.hypot(ex, ey);
    const relVx = ball.vx - owner.vx;
    const relVy = ball.vy - owner.vy;
    // v12.42 a carrier still easing to a stop keeps the 2-beat rhythm of his run
    const settleWait = ownerSpeed > 0.01 ? DRIBBLE_TOUCH_HARD_MIN_INTERVAL : 0.16;
    if (soleOnBall && ball.touchTimer >= settleWait && err > 0.0022) {
      // Sole / settle touch: roll the ball onto the front-foot target in ~0.2s
      const T = 0.2;
      const gain = GRASS_DRAG / (1 - Math.exp(-GRASS_DRAG * T));
      applyFootBallImpulse(ball, {
        vx: ex * gain + owner.vx,
        vy: ey * gain + owner.vy,
        absorb: touchAbsorb,
        footVx: owner.vx,
        footVy: owner.vy,
      });
      ball.touchTimer = 0;
      recordBallTouch(ball, owner.isHome, owner.slotIndex);
    } else if (
      soleOnBall &&
      (relVx !== 0 || relVy !== 0) &&
      (relVx * ex + relVy * ey <= 0 || err <= 0.0022)
    ) {
      // Sole trap: once the ball reaches (or rolls past) the front-foot target the sole pins it - the
      // contact cancels the ball's pace relative to his foot (a real stop, not a velocity overwrite)
      applyFootBallImpulse(ball, {
        vx: owner.vx,
        vy: owner.vy,
        absorb: SOLE_TRAP_ABSORB,
        footVx: owner.vx,
        footVy: owner.vy,
      });
    }
  }

  // v12.52 every touch this step is weighted to stay on the pitch (the ball dies just inside the line)
  if (ball.touchTimer === 0) keepDribbleTouchInside(ball);

  // 3) A ball that got away is a real loose ball: it keeps its own inertia, nobody is pulled anywhere.
  const rd = Math.hypot(ball.x - owner.x, ball.y - owner.y);
  const looseRadius =
    ball.ownedTime < DRIBBLE_FIRST_TOUCH_GRACE_SEC ? DRIBBLE_FIRST_TOUCH_LOOSE_RADIUS : DRIBBLE_LOOSE_RADIUS;
  if (rd > looseRadius) {
    ball.ownerTeamIsHome = null;
    ball.ownerIdx = null;
    ball.spinY = 0;
    ball.flightType = 'loose';
    ball.flightProgress = 1;
    recordBallTouch(ball, owner.isHome, owner.slotIndex);
    ball.passTargetTeamIsHome = null;
    ball.passTargetIdx = null;
    ball.receptionWindow = 0;
    state.stats.looseFromCarry += 1;
    return;
  }
}

/**
 * v12.42 the keeper takes the ball in his hands (a claimed cross, a smothered 1v1, a ball he reached
 * first): an ordinary reception through the touch ledger, the ball held at his feet afterwards.
 */
export function claimBallForKeeper(
  state: PitchSimState,
  gk: PlayerAgentState,
  gkIsHome: boolean,
  resolveReceiverDelay?: ReceiverDelayResolver,
): void {
  // v12.52 a ball already wholly over the line is dead: the keeper does not take it
  if (isBallDeadOverLine(state)) return;
  const ball = state.ball;
  const prevTeam = ball.lastTouchTeamIsHome ?? !gkIsHome;
  const ivx = ball.vx;
  const ivy = ball.vy;
  ball.z = 0;
  ball.vz = 0;
  ball.passTargetTeamIsHome = gkIsHome;
  ball.passTargetIdx = gk.slotIndex;
  completePassReception(state, gk, gkIsHome, prevTeam, null, ivx * 0.2, ivy * 0.2, resolveReceiverDelay);
  ball.vx = gk.vx;
  ball.vy = gk.vy;
}

/**
 * Clean first-touch reception of a pass by its intended receiver (on arrival, early in flight, or
 * running onto a just-missed rolling ball). Possession transfers WITHOUT any position snap: the ball
 * keeps 24% of its pace plus 65% of the receiver's run (first-touch cushion).
 */
/** v12.39 a set-piece delivery won by an attacker in the box / on the arc: 1.6s of first-time intent. */
export const SET_PIECE_FOLLOW_UP_SEC = 1.6;
export const SET_PIECE_FOLLOW_UP_MIN_DEPTH = 0.74;
export const SET_PIECE_FOLLOW_UP_MAX_Y_OFFSET = 0.26;
/** v12.39 a delivery older than this (a loose ball that rolled on) no longer counts as one. */
export const SET_PIECE_DELIVERY_MAX_AGE_SEC = 3.2;

/**
 * v12.39 reads (once) whether the ball just received was a corner / free-kick / throw-in delivery of
 * the receiver's own team, received in the box or on the arc: the set-piece follow-up window opens.
 */
export function noteSetPieceDeliveryReception(
  state: PitchSimState,
  receiver: PlayerAgentState | undefined,
  receiverIsHome: boolean,
): void {
  const ball = state.ball;
  if (!ball.setPieceDelivery) return;
  ball.setPieceDelivery = false;
  if (!receiver || ball.setPieceDeliveryIsHome !== receiverIsHome) return;
  if (state.simTime - (ball.setPieceDeliveryAt ?? state.simTime) > SET_PIECE_DELIVERY_MAX_AGE_SEC) return;
  if (getAttackDepth(receiverIsHome, receiver.x) < SET_PIECE_FOLLOW_UP_MIN_DEPTH) return;
  if (Math.abs(receiver.y - 0.5) > SET_PIECE_FOLLOW_UP_MAX_Y_OFFSET) return;
  state.setPieceFollowUpTimer = SET_PIECE_FOLLOW_UP_SEC;
  state.setPieceFollowUpTeamIsHome = receiverIsHome;
}

/** v12.39 marks the flight just launched by a restart as that team's set-piece delivery. */
export function markSetPieceDelivery(state: PitchSimState, teamIsHome: boolean): void {
  state.ball.setPieceDelivery = true;
  state.ball.setPieceDeliveryIsHome = teamIsHome;
  state.ball.setPieceDeliveryAt = state.simTime;
}

function completePassReception(
  state: PitchSimState,
  receiver: PlayerAgentState | undefined,
  newTeam: boolean,
  prevTeam: boolean,
  arrivingPattern: PitchPassPatternId | null,
  incomingVx: number,
  incomingVy: number,
  resolveReceiverDelay?: ReceiverDelayResolver,
) {
  const ball = state.ball;
  // v12.52 a ball already wholly over the line is dead: nobody controls it (the restart follows)
  if (isBallDeadOverLine(state)) return;
  const receiverIdx = ball.passTargetIdx ?? receiver?.slotIndex ?? 0;
  ball.receptionWindow = 0;
  ball.passTargetTeamIsHome = null;
  ball.passTargetIdx = null;
  // Passer of the ball being received (synergy / chemistry read it before the ledger moves on)
  const passerSlot = ball.lastTouchIdx;
  // v12.88 render-only: what it came out of, before the ball is reset to his feet (the dress reads it)
  const arrivedAerial = ball.flightType === 'cross' || ball.flightType === 'long_switch' || ball.maxArcZ > 0.3;
  if (receiver) noteCutbackReception(state, receiver, ball.lastTouchTeamIsHome, ball.lastTouchIdx, ball.originX, ball.originY);
  ball.ownerTeamIsHome = newTeam;
  ball.ownerIdx = receiverIdx;
  ball.ownedTime = 0;
  ball.flightPath = [];
  // v12.35: the receiver is now the last player to touch the ball (line restarts read this)
  recordBallTouch(ball, newTeam, receiverIdx);
  noteSetPieceDeliveryReception(state, receiver, newTeam);
  ball.flightType = 'carry';
  ball.flightProgress = 1;
  ball.shotStyle = null;
  ball.passPattern = null;
  ball.fxCue = 'none';
  ball.originZ = 0;
  // v12.39 trap: a clean first touch absorbs 88-94% of the pace and the cushioning foot sets the ball
  // 0.012-0.018 ahead of him (no position snap: only its velocity changes); a heavy touch keeps
  // 16-24% of the pace and can run away from him
  const incomingSpeed = Math.hypot(incomingVx, incomingVy);
  let trapQuality = 1;
  let heavyTouch = false;
  let touchPlan: ReceptionTouchPlan | null = null;
  // v12.85 the first-touch body reads the man near him and the half-turn (render-only)
  let dressNearOpp = 1;
  let dressOppOnBack = false;
  let dressOpenBody = false;
  if (receiver) {
    const opps = newTeam ? state.awayAgents : state.homeAgents;
    let nearOpp = 1;
    let nearOppIdx = -1;
    for (let i = 1; i < opps.length; i += 1) {
      const d = Math.hypot(opps[i].x - receiver.x, opps[i].y - receiver.y);
      if (d < nearOpp) {
        nearOpp = d;
        nearOppIdx = i;
      }
    }
    // v12.46 the man on his back: on the attack side of him (between him and their goal)
    const recvAttackDir = newTeam ? 1 : -1;
    const behindOpp =
      nearOppIdx > 0 && (opps[nearOppIdx].x - receiver.x) * recvAttackDir > -0.005 ? opps[nearOppIdx] : null;
    // v12.56 met on his side steps / at full stretch from the side: a harder touch to take clean
    const lateralMeet = receiver.slotIndex !== 0 && (receiver.lateralReactTimer ?? 0) > 0;
    const stretch01 = !lateralMeet
      ? 0
      : receiver.spriteAction === 'lateral_stretch_reach' || sweptBodyGapM(receiver, ball.prevX, ball.prevY, ball.x, ball.y) > STRETCH_REACH_M
        ? 1
        : 0.4;
    const trapCtx: TrapContext = { incomingSpeed, pressure01: clamp((0.11 - nearOpp) / 0.08, 0, 1), stretch01 };
    trapQuality = resolveTrapQuality(receiver, trapCtx);
    heavyTouch = trapQuality < TRAP_HEAVY_QUALITY && incomingSpeed > 0.2;
    touchPlan = resolveReceptionTouchPlan({
      receiver,
      receiveZ: ball.z,
      incomingSpeed,
      trapQuality,
      heavyTouch,
      pressure01: trapCtx.pressure01 ?? 0,
      attackDir: newTeam ? 1 : -1,
      handsAllowed: newTeam !== prevTeam,
      openBody: newTeam === prevTeam && (receiver.openBodyTimer ?? 0) > 0,
      defenderBehind: behindOpp ? { dist: nearOpp, lateral: behindOpp.y - receiver.y } : null,
    });
    dressNearOpp = nearOpp;
    dressOppOnBack = behindOpp !== null;
    dressOpenBody = newTeam === prevTeam && (receiver.openBodyTimer ?? 0) > 0;
    receiver.openBodyTimer = 0;
    if (behindOpp && nearOpp < RECEIVE_DEF_BEHIND_RADIUS && touchPlan.pose && receiver.slotIndex !== 0 && ball.z <= THIGH_TRAP_MIN_Z) {
      if (touchPlan.turn) state.stats.receiveBehindTurns = (state.stats.receiveBehindTurns ?? 0) + 1;
      else if (touchPlan.pose === 'trap_sole_kill' || touchPlan.pose === 'receive_trap') {
        state.stats.receiveBehindKills = (state.stats.receiveBehindKills ?? 0) + 1;
      }
    }
    const touchKeep = resolveFirstTouchKeep(receiver, trapCtx);
    if (heavyTouch) {
      ball.vx = incomingVx * touchKeep + receiver.vx * FIRST_TOUCH_RECEIVER_KEEP;
      ball.vy = incomingVy * touchKeep + receiver.vy * FIRST_TOUCH_RECEIVER_KEEP;
      state.stats.heavyFirstTouches += 1;
    } else {
      // Where the cushioning foot puts it: ahead on his run, or in front of him if he is standing
      const rSpeed = Math.hypot(receiver.vx, receiver.vy);
      let fx = rSpeed > 0.03 ? receiver.vx / rSpeed : Math.cos(receiver.facingAngle);
      let fy = rSpeed > 0.03 ? receiver.vy / rSpeed : Math.sin(receiver.facingAngle);
      if (touchPlan?.turn) {
        // v12.45 the turning touch: the ball is set toward the attack, angled off his nearer shoulder
        const attackDir = newTeam ? 1 : -1;
        const side = touchPlan.turnSide ?? (receiver.y >= 0.5 ? -1 : 1);
        const ang = Math.atan2(side * 0.55, attackDir);
        fx = Math.cos(ang);
        fy = Math.sin(ang);
        state.stats.firstTouchTurns = (state.stats.firstTouchTurns ?? 0) + 1;
      }
      const leadM = lerp(TRAP_LEAD_MAX_M, TRAP_LEAD_MIN_M, trapQuality);
      const dirLenM = Math.max(1e-6, Math.hypot(fx * PITCH_LENGTH_M, fy * PITCH_WIDTH_M));
      const settleT = 0.24;
      const spotX = receiver.x + receiver.vx * settleT + (fx * leadM) / dirLenM;
      const spotY = receiver.y + receiver.vy * settleT + (fy * leadM) / dirLenM;
      const gain = GRASS_DRAG / (1 - Math.exp(-GRASS_DRAG * settleT));
      let px = (spotX - ball.x) * gain - receiver.vx;
      let py = (spotY - ball.y) * gain - receiver.vy;
      // The foot can only redirect what is left of the pace after the cushion
      const cap = incomingSpeed * touchKeep;
      const pm = Math.hypot(px, py);
      if (pm > cap && pm > 1e-9) {
        px *= cap / pm;
        py *= cap / pm;
      }
      ball.vx = receiver.vx + px;
      ball.vy = receiver.vy + py;
      state.stats.cleanTraps += 1;
    }
  } else {
    ball.vx = incomingVx * FIRST_TOUCH_INCOMING_KEEP;
    ball.vy = incomingVy * FIRST_TOUCH_INCOMING_KEEP;
  }
  // A low ball is killed dead on the grass; a higher one pops off the thigh / chest, well damped
  const receiveZ = ball.z;
  if (ball.z <= TRAP_LOW_BALL_Z) {
    ball.z = 0;
    ball.vz = 0;
  } else {
    ball.vz = Math.abs(ball.vz) * BALL_RESTITUTION * 0.45;
  }
  ball.touchTimer = 0;
  if (receiver) {
    ball.dribbleControlAngle = Math.atan2(ball.y - receiver.y, ball.x - receiver.x);
    // v12.45 the trap body follows the height, his run, the pressure and his technique (header
    // cushion / aerial kill / chest / thigh / directional / outside / sole / first-touch turns)
    if (receiver.slotIndex === 0) {
      receiver.gkBallInHands = touchPlan?.pose === 'gk_mid_catch' || touchPlan?.pose === 'gk_low_scoop_collect';
    }
    // v12.56 met on the shuffle / at full stretch from the side: the inside foot cushions it across him
    const lateralTake = receiver.slotIndex !== 0 && (receiver.lateralReactTimer ?? 0) > 0 && receiveZ <= THIGH_TRAP_MIN_Z;
    if (lateralTake) {
      if (receiver.spriteAction === 'lateral_stretch_reach' || sweptBodyGapM(receiver, ball.prevX, ball.prevY, ball.x, ball.y) > STRETCH_REACH_M) {
        state.stats.lateralReaches = (state.stats.lateralReaches ?? 0) + 1;
      }
      receiver.lateralReactTimer = 0;
      setAgentPose(receiver, 'side_trap_cushion', 0.36, 'none');
    } else if (touchPlan?.pose && receiver.spriteActionLockTimer <= 0) {
      setAgentPose(receiver, touchPlan.pose, touchPlan.lockSec, 'none');
      dressFirstTouch(state, receiver, {
        pose: touchPlan.pose,
        turn: touchPlan.turn,
        receiveZ,
        nearOpp: dressNearOpp,
        oppOnBack: dressOppOnBack,
        openBody: dressOpenBody,
        inVx: incomingVx,
        inVy: incomingVy,
        eliteTechnician: isEliteTechnician(receiver.profile),
        clumsy: isClumsyTechnician(receiver.profile),
        aerialDrop: arrivedAerial,
      });
      if (receiveZ > CHEST_TRAP_MIN_Z) state.stats.chestTraps = (state.stats.chestTraps ?? 0) + 1;
      if (touchPlan.pose === 'turn_infront_lift') ball.vz = Math.max(ball.vz, FIRST_TOUCH_LIFT_VZ);
    }
  }
  ball.spinZ = 0;
  ball.spinY = 0;
  ball.wobbleAmp = 0;
  ball.pickupRollTimer = 0;
  ball.pickupRollDuration = 0;
  ball.trail = [];

  if (receiver) {
    receiver.carrierPhase = 'carry_space';
    receiver.carrierShieldTimer = 0;
  }

  if (newTeam) {
    state.stats.touchesBySlotHome[ball.ownerIdx] += 1;
  } else {
    state.stats.touchesBySlotAway[ball.ownerIdx] += 1;
  }

  if (newTeam !== prevTeam) {
    // Turnover / interception / GK parry-catch!
    state.possessionIsHome = newTeam;
    state.lastPasserIsHome = null;
    state.lastPasserIdx = null;
    state.recycleCount = 0;
    state.stallPassCount = 0;
    state.possessionStallTime = 0;
    state.pressTriggerTimer = 0;
    state.thirdMan = null;
    state.oneTwoWall.active = false;
    state.laPausaActive = false;
    state.transitionTimer = resolveTransitionWindowSec(newTeam ? state.homeDoctrine : state.awayDoctrine);
    state.transitionTeamIsHome = newTeam;
    // Counter-press on the team that just lost the ball (v12.42: as long as its tactic hunts it)
    if (prevTeam) state.homeGegenpressTimer = resolveCounterPressWindowSec(state.homeDoctrine);
    else state.awayGegenpressTimer = resolveCounterPressWindowSec(state.awayDoctrine);
    const newDoc = newTeam ? state.homeDoctrine : state.awayDoctrine;
    state.tacticalLabel =
      newDoc.tactic === 'gegenpressing' || newDoc.managerTraitId === 'gegenpress_guru'
        ? '전방 압박'
        : '역습 전환';
    state.tacticalLabelTeamIsHome = newTeam;
  } else {
    state.stats.passesCompleted += 1;
    // Advance Third-Man Run state machine on B or C reception
    if (state.thirdMan && state.thirdMan.active && state.thirdMan.teamIsHome === newTeam) {
      if (state.thirdMan.stage === 'a_to_b' && ball.ownerIdx === state.thirdMan.bIdx) {
        state.thirdMan.stage = 'b_hold';
        state.carrierHoldTimer = 0;
        state.carrierDecisionDelay = 0.18;
        return;
      }
      if (state.thirdMan.stage === 'b_to_c' && ball.ownerIdx === state.thirdMan.cIdx) {
        state.thirdMan = null;
      }
    }
    // Advance 2-on-1 Wall Pass (one_two_wall) cleanly with 1-touch release delay
    if (
      state.oneTwoWall.active &&
      state.oneTwoWall.isHome === newTeam &&
      ball.ownerIdx === state.oneTwoWall.wallIdx
    ) {
      state.carrierHoldTimer = 0;
      state.carrierDecisionDelay = 0.20;
      return;
    }
    // Track rondo_triangle natural passing intervals [0.22, 0.38]s when applicable
    if (arrivingPattern === 'rondo_triangle') {
      const rondoDelay = clamp(
        0.22 + nextSimRng(state) * 0.16,
        0.22,
        0.38,
      );
      state.carrierHoldTimer = 0;
      state.carrierDecisionDelay = rondoDelay;
      if (state.stats.rondoPassIntervals.length < 160) {
        state.stats.rondoPassIntervals.push(rondoDelay);
      }
      return;
    }
  }

  if (resolveReceiverDelay) {
    resolveReceiverDelay(state, newTeam, prevTeam, receiver, passerSlot);
  } else {
    const doc = newTeam ? state.homeDoctrine : state.awayDoctrine;
    if (receiver && receiver.slotIndex !== 0) {
      const recDir = newTeam ? 1 : -1;
      receiver.targetX = clamp(receiver.x + recDir * 0.036, 0.06, 0.94);
      receiver.targetY = clamp(lerp(receiver.y, 0.5, 0.16), 0.10, 0.90);
    }
    const driQuick = receiver
      ? clamp((receiver.profile.attrs.dri - 65) / 35, 0, 1) * 0.14
      : 0;
    const synQuick =
      receiver && newTeam === prevTeam
        ? receiver.profile.synergyWithSlot[passerSlot] * 0.035
        : 0;
    const urgencyQuick = doc.attackUrgency * 0.18;
    const minHold = doc.attackUrgency >= 0.25 ? 0.24 : 0.28;
    const holdMult = receiver?.profile.carrierHoldMult ?? 1.0;
    const rawDelay =
      ((0.76 - driQuick - synQuick - urgencyQuick + (nextSimRng(state) - 0.5) * 0.22) /
        resolveCirculationTempo(doc)) *
      holdMult;
    state.carrierHoldTimer = 0;
    state.carrierDecisionDelay = clamp(
      rawDelay,
      minHold,
      holdMult > 1.05 ? 1.55 : 1.08,
    );
  }
}

/**
 * Where the current pass flight will be at progress u (0 = launch, 1 = arrival). Read from the path the
 * launch solver rolled out with the very integrator that moves the ball, so a receiver meeting the pass
 * and a defender cutting the lane aim at the real trajectory.
 */
export function predictFlightPoint(ball: BallState, u: number): { x: number; y: number; z: number } {
  const path = ball.flightPath;
  const samples = Math.floor(path.length / 3);
  if (samples < 2) return { x: ball.x, y: ball.y, z: ball.z };
  const dur = Math.max(SUBSTEP_DT, ball.flightDuration);
  const t = clamp(u, 0, 1) * dur;
  const f = Math.min(samples - 1, t / SUBSTEP_DT);
  const i0 = Math.min(samples - 2, Math.floor(f));
  // The last segment may be shorter than one substep (arrival is its end point)
  const segStart = i0 * SUBSTEP_DT;
  const segLen = i0 === samples - 2 ? Math.max(1e-6, dur - segStart) : SUBSTEP_DT;
  const w = clamp((t - segStart) / segLen, 0, 1);
  const a = i0 * 3;
  return {
    x: path[a] + (path[a + 3] - path[a]) * w,
    y: path[a + 1] + (path[a + 4] - path[a + 1]) * w,
    z: path[a + 2] + (path[a + 5] - path[a + 2]) * w,
  };
}

// ============================================================================
// v12.45 loose-ball body contact: a rolling / bouncing ball that reaches a boot or a shin is either
// killed by a real first touch or bounces off the leg (restitution + spin), never ignored.
// ============================================================================

/** Foot / shin contact reach and height (the ball is at the leg). */
/** v12.52 the leg reach in x-normalized units (kept for the old geometry: BODY_CONTACT_REACH_M / 105). */
export const PASSIVE_BODY_CONTACT_RADIUS = BODY_CONTACT_REACH_M / PITCH_LENGTH_M;
export const PASSIVE_BODY_CONTACT_MAX_Z = 0.14;
/** Leg restitution along the contact normal, tangential grip, and the re-contact lockout. */
export const PASSIVE_BODY_RESTITUTION = 0.34;
export const PASSIVE_BODY_TANGENT_KEEP = 0.82;
export const PASSIVE_BODY_RECONTACT_SEC = 0.2;
/** A loose ball can be collected up to this height (thigh / chest traps above TRAP_LOW_BALL_Z). */
export const LOOSE_BALL_COLLECT_MAX_Z = 0.18;
/** Relative-speed ceiling (units/s) of a clean trap: clumsy / from behind -> low, silky / facing -> high. */
// v12.47: the clumsiest first touch kills a little more pace (0.24 -> 0.30)
export const LOOSE_TRAP_SPEED_MIN = 0.3;
export const LOOSE_TRAP_SPEED_MAX = 0.62;

/** v12.45 a keeper inside his own box takes a reachable loose ball with his hands. */
export function isKeeperInOwnBox(agent: PlayerAgentState): boolean {
  // v12.47 fix: his own box is at his own end, not the far one
  // v12.54 the shared Law 1 box (was 17.3 m deep x 46 m across: hands a step outside the lines)
  return agent.slotIndex === 0 && isInsidePenaltyBox(getAttackDepth(agent.isHome, agent.x), agent.y);
}

/**
 * v12.45 the fastest loose ball (relative to his own run) this player can kill with a first touch:
 * touch (dri), reading of the bounce (def) and composure set the base, a ball arriving from behind
 * or above the knee and tired legs bring it down.
 */
export function resolveLooseTrapSpeedLimit(agent: PlayerAgentState, ball: BallState): number {
  if (isKeeperInOwnBox(agent)) return Number.POSITIVE_INFINITY;
  const a = agent.profile.attrs;
  const comp = agent.profile.composure ?? a.iq ?? 70;
  const skill = clamp((a.dri * 0.5 + a.def * 0.25 + comp * 0.25 - 50) / 45, 0, 1);
  const toBX = ball.x - agent.x;
  const toBY = ball.y - agent.y;
  const toBD = Math.hypot(toBX, toBY);
  const front =
    toBD > 1e-6
      ? (toBX * Math.cos(agent.facingAngle) + toBY * Math.sin(agent.facingAngle)) / toBD
      : 1;
  const angleK = lerp(0.55, 1, (front + 1) * 0.5);
  const heightK = ball.z > TRAP_LOW_BALL_Z ? 0.85 : 1;
  const fatigueK = 1 - resolveFatigueLoad(agent.staminaPct) * 0.6;
  return lerp(LOOSE_TRAP_SPEED_MIN, LOOSE_TRAP_SPEED_MAX, skill) * angleK * heightK * fatigueK;
}

/** v12.45 whether this player's first touch kills the loose ball (else it bounces off him). */
export function canTrapLooseBall(agent: PlayerAgentState, ball: BallState): boolean {
  const rel = Math.hypot(ball.vx - agent.vx, ball.vy - agent.vy) + Math.abs(ball.vz) * 0.35;
  return rel <= resolveLooseTrapSpeedLimit(agent, ball);
}

/** v12.45 the body a loose / bouncing ball is taken with, by its height. */
export function resolveLooseTrapPose(
  agent: PlayerAgentState,
  z: number,
  lastTouchTeamIsHome: boolean | null = null,
): PitchSpriteAction {
  // the hands only for a ball the opponents played (Law 12: never a team-mate's deliberate kick)
  if (isKeeperInOwnBox(agent) && lastTouchTeamIsHome !== agent.isHome) {
    return z > 0.12 ? 'gk_mid_catch' : 'gk_low_scoop_collect';
  }
  if (z > AERIAL_DEAD_KILL_MIN_Z && agent.profile.attrs.dri >= AERIAL_DEAD_KILL_MIN_DRI) return 'trap_aerial_dead_kill';
  if (z > PASSIVE_BODY_CONTACT_MAX_Z) return 'chest_trap';
  if (z > TRAP_LOW_BALL_Z) return 'trap_thigh';
  return isClumsyTechnician(agent.profile) ? 'trap_sole_kill' : 'receive_trap';
}

/** v12.45 trap bodies by height: header cushion / aerial dead kill / chest / thigh / foot. */
export const HEADER_CUSHION_MIN_Z = 0.2;
export const AERIAL_DEAD_KILL_MIN_Z = 0.16;
export const AERIAL_DEAD_KILL_MIN_DRI = 84;
export const CHEST_TRAP_BODY_MIN_Z = 0.14;
export const THIGH_TRAP_MIN_Z = 0.06;
/** A receiver this far facing his own goal turns with the first touch (when he has the time). */
export const FIRST_TOUCH_TURN_BACK_COS = -0.2;
/** The in-front lift turn pops the ball ~0.15 m up (vz^2 / 2g) while he spins under it. */
export const FIRST_TOUCH_LIFT_VZ = 0.36;
export const FIRST_TOUCH_TURN_MIN_QUALITY = 0.55;

export interface ReceptionTouchPlan {
  readonly pose: PitchSpriteAction | null;
  readonly lockSec: number;
  /** A turning first touch: the ball is set toward the attack instead of along his run. */
  readonly turn: boolean;
  /** v12.46 which way he turns (pitch y sign): away from the man behind him. Default: his nearer shoulder. */
  readonly turnSide?: -1 | 1;
}

/** v12.46 a man this close behind the receiver (on the attack side of him) is on his back. */
export const RECEIVE_DEF_BEHIND_RADIUS = 0.08;
/** v12.46 ... and this tight he cannot be turned on with a plain hook (sole drag / roll instead). */
export const RECEIVE_DEF_TIGHT_RADIUS = 0.04;
/** v12.46 a pass this fast is killed first by anyone short of a fine technician. */
export const RECEIVE_FAST_PASS_SPEED = 0.55;
/** v12.46 the read of the man behind and the pace of the ball takes this DRI / IQ. */
export const RECEIVE_READ_MIN_DRI = 80;
export const RECEIVE_READ_MIN_IQ = 75;

/**
 * v12.45 the body (and whether he turns) of a pass reception, from the ball height, his run, the
 * pressure and his technique. A clumsy defender keeps it simple (sole kill / sole-drag turn); an
 * elite technician kills a dropping ball dead or turns with the ball lifted in front of him.
 */
export function resolveReceptionTouchPlan(params: {
  receiver: PlayerAgentState;
  receiveZ: number;
  incomingSpeed: number;
  trapQuality: number;
  heavyTouch: boolean;
  pressure01: number;
  attackDir: 1 | -1;
  /** false for a team-mate's pass to the keeper (Law 12 back-pass: he plays it with his feet). */
  handsAllowed?: boolean;
  /** v12.46 he opened his hips before the ball arrived (half-turn): the first touch goes forward. */
  openBody?: boolean;
  /** v12.46 the nearest man on his back (attack side of him): distance and lateral offset (his y - ours). */
  defenderBehind?: { dist: number; lateral: number } | null;
}): ReceptionTouchPlan {
  const { receiver, receiveZ, incomingSpeed, trapQuality, heavyTouch, pressure01, attackDir } = params;
  if (isKeeperInOwnBox(receiver) && params.handsAllowed !== false) {
    return receiveZ > 0.12
      ? { pose: 'gk_mid_catch', lockSec: 0.33, turn: false }
      : { pose: 'gk_low_scoop_collect', lockSec: 0.44, turn: false };
  }
  const dri = receiver.profile.attrs.dri;
  const clumsy = isClumsyTechnician(receiver.profile);
  if (receiveZ >= HEADER_CUSHION_MIN_Z) return { pose: 'trap_header_cushion', lockSec: 0.4, turn: false };
  if (receiveZ > AERIAL_DEAD_KILL_MIN_Z && dri >= AERIAL_DEAD_KILL_MIN_DRI) {
    return { pose: 'trap_aerial_dead_kill', lockSec: 0.4, turn: false };
  }
  if (receiveZ > CHEST_TRAP_BODY_MIN_Z) return { pose: 'chest_trap', lockSec: CHEST_TRAP_POSE_SEC, turn: false };
  if (receiveZ > THIGH_TRAP_MIN_Z) return { pose: 'trap_thigh', lockSec: 0.38, turn: false };
  const defBehind = params.defenderBehind ?? null;
  const awaySide: -1 | 1 | undefined = defBehind ? (defBehind.lateral >= 0 ? -1 : 1) : undefined;
  // v12.46 half-turn: he scanned and opened his hips before the ball came - he takes it facing forward,
  // across his body away from the man near him
  if (params.openBody && receiver.slotIndex !== 0 && !heavyTouch && trapQuality >= 0.5) {
    return { pose: 'trap_directional_inside', lockSec: 0.34, turn: true, turnSide: awaySide };
  }
  // ground ball: turn on the first touch when his back is to the attack and he has a yard
  const backToAttack =
    receiver.slotIndex !== 0 && Math.cos(receiver.facingAngle) * attackDir < FIRST_TOUCH_TURN_BACK_COS;
  // v12.46 a man on his back: a fine technician reads which side he is on and the pace of the ball and
  // turns away from him; anyone else kills it and plays it back
  if (defBehind && defBehind.dist < RECEIVE_DEF_BEHIND_RADIUS && backToAttack && !heavyTouch) {
    const iq = receiver.profile.footballIq ?? receiver.profile.ovr;
    const fast = incomingSpeed > RECEIVE_FAST_PASS_SPEED;
    const reads = !clumsy && dri >= RECEIVE_READ_MIN_DRI && iq >= RECEIVE_READ_MIN_IQ;
    if (!reads || (fast && dri < 86) || trapQuality < FIRST_TOUCH_TURN_MIN_QUALITY) {
      return { pose: clumsy || fast ? 'trap_sole_kill' : 'receive_trap', lockSec: 0.36, turn: false };
    }
    const runSpeed = Math.hypot(receiver.vx, receiver.vy);
    if (defBehind.dist < RECEIVE_DEF_TIGHT_RADIUS) {
      // right on him: roll it away under the sole and spin off the other shoulder
      return { pose: 'turn_sole_drag_spin', lockSec: 0.44, turn: true, turnSide: awaySide };
    }
    if (isEliteTechnician(receiver.profile) && dri >= 84 && pressure01 < 0.6 && !fast) {
      return { pose: 'turn_infront_lift', lockSec: 0.44, turn: true, turnSide: awaySide };
    }
    if (runSpeed >= 0.06 && dri >= 82) {
      return { pose: 'trap_outside_speed', lockSec: 0.33, turn: true, turnSide: awaySide };
    }
    if (Math.abs(defBehind.lateral) > 0.012) {
      return { pose: 'turn_hook_inside_out', lockSec: 0.4, turn: true, turnSide: awaySide };
    }
    return { pose: 'trap_directional_inside', lockSec: 0.36, turn: true, turnSide: awaySide };
  }
  if (!heavyTouch && backToAttack && trapQuality >= FIRST_TOUCH_TURN_MIN_QUALITY && pressure01 < 0.75) {
    if (clumsy || dri < 78) return { pose: 'turn_sole_drag_spin', lockSec: 0.44, turn: true };
    if (dri >= 84 && pressure01 < 0.35 && isEliteTechnician(receiver.profile)) {
      return { pose: 'turn_infront_lift', lockSec: 0.44, turn: true };
    }
    return { pose: 'turn_hook_inside_out', lockSec: 0.4, turn: true };
  }
  if (incomingSpeed <= TRAP_POSE_MIN_SPEED) return { pose: null, lockSec: 0, turn: false };
  const runSpeed = Math.hypot(receiver.vx, receiver.vy);
  if (clumsy || (runSpeed < 0.03 && pressure01 > 0.5)) return { pose: 'trap_sole_kill', lockSec: 0.36, turn: false };
  if (!heavyTouch && runSpeed >= 0.085 && pressure01 < 0.5 && dri >= 80) {
    return { pose: 'trap_outside_speed', lockSec: 0.33, turn: false };
  }
  if (!heavyTouch && runSpeed >= 0.03 && trapQuality >= 0.6) {
    return { pose: 'trap_directional_inside', lockSec: 0.36, turn: false };
  }
  return { pose: 'receive_trap', lockSec: lerp(0.22, 0.28, trapQuality), turn: false };
}

/**
 * v12.45 passive body collision on a loose ball. The first leg the ball meets (foot/shin reach,
 * height <= 0.14) either keeps it (a controllable touch: the collection pass takes it this tick) or
 * deflects it: relative velocity reflected on the contact normal with leg restitution, tangential
 * grip, side-spin from the glancing angle, a small seeded variance and a recorded touch.
 * Returns true when the ball was deflected.
 */
export function resolvePassiveBodyBallCollision(state: PitchSimState): boolean {
  const ball = state.ball;
  if (
    !isLiveOpenPlay(state) ||
    state.restart ||
    ball.ownerIdx !== null ||
    ball.flightProgress < 1 ||
    ball.z > PASSIVE_BODY_CONTACT_MAX_Z
  ) {
    return false;
  }
  let hit: PlayerAgentState | null = null;
  // v12.52 his legs, not a 1.9 m bubble: the ball bounces off a shin it really runs into
  let hitD = BODY_CONTACT_REACH_M;
  for (let side = 0; side < 2; side += 1) {
    const list = side === 0 ? state.homeAgents : state.awayAgents;
    for (let i = 0; i < list.length; i += 1) {
      const ag = list[i];
      if (ag.touchCooldown > 0 || ag.sentOff) continue;
      const d = sweptBodyGapM(ag, ball.prevX, ball.prevY, ball.x, ball.y);
      if (d > hitD) continue;
      // the kicker's own boot right after the kick is not a contact
      if (
        ag.isHome === ball.lastTouchTeamIsHome &&
        ag.slotIndex === ball.lastTouchIdx &&
        ball.flightElapsed < PASS_SELF_CONTACT_GRACE_SEC
      ) {
        continue;
      }
      hit = ag;
      hitD = d;
    }
  }
  if (!hit) return false;
  // a ball he can control is his first touch (the collection pass claims it); a pending receiver too
  if (canTrapLooseBall(hit, ball)) return false;

  const relVx = ball.vx - hit.vx;
  const relVy = ball.vy - hit.vy;
  let nx = ball.x - hit.x;
  let ny = ball.y - hit.y;
  let nd = Math.hypot(nx, ny);
  if (nd < 1e-6) {
    const rs = Math.hypot(relVx, relVy);
    nx = rs > 1e-6 ? -relVx / rs : Math.cos(hit.facingAngle);
    ny = rs > 1e-6 ? -relVy / rs : Math.sin(hit.facingAngle);
    nd = 1;
  }
  nx /= nd;
  ny /= nd;
  const vn = relVx * nx + relVy * ny;
  if (vn >= 0) return false; // already leaving the leg
  const tx = -ny;
  const ty = nx;
  const vt = relVx * tx + relVy * ty;
  const outN = -vn * PASSIVE_BODY_RESTITUTION;
  const jitter = (nextSimRng(state) - 0.5) * 0.024 * Math.abs(vn);
  const outT = vt * PASSIVE_BODY_TANGENT_KEEP + jitter;
  ball.vx = hit.vx + nx * outN + tx * outT;
  ball.vy = hit.vy + ny * outN + ty * outT;
  ball.vz = ball.z > 0.02 ? ball.vz * 0.6 : ball.vz;
  ball.spinZ = clamp(-vt * 9, -MAX_SPIN_Z * 0.5, MAX_SPIN_Z * 0.5);
  ball.spinY = 0;
  ball.flightType = 'loose';
  ball.flightProgress = 1;
  ball.flightElapsed = 0;
  ball.receptionWindow = 0;
  ball.passTargetTeamIsHome = null;
  ball.passTargetIdx = null;
  ball.passPattern = null;
  recordBallTouch(ball, hit.isHome, hit.slotIndex, 'deflection');
  hit.touchCooldown = Math.max(hit.touchCooldown, PASSIVE_BODY_RECONTACT_SEC);
  state.stats.bodyDeflections = (state.stats.bodyDeflections ?? 0) + 1;
  return true;
}

/**
 * v12.45 where a chaser meets a loose / bouncing ball: the landing spot of a ball in the air (when he
 * is there first), otherwise the first point on its decaying roll he can reach - under the same
 * air / grass drag and landing grip the rigid-body integrator applies.
 */
export function predictLooseBallMeetPoint(
  ball: Pick<BallState, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz'>,
  agent: Pick<PlayerAgentState, 'x' | 'y' | 'profile'>,
  speedBoost = 1.2,
): { x: number; y: number } {
  const speed = Math.max(0.06, agent.profile.baseMaxSpeed * speedBoost);
  let x0 = ball.x;
  let y0 = ball.y;
  let vx = ball.vx;
  let vy = ball.vy;
  let tAir = 0;
  if (ball.z > 0.05 || ball.vz > 0.2) {
    tAir = (ball.vz + Math.sqrt(Math.max(0, ball.vz * ball.vz + 2 * BALL_GRAVITY * Math.max(0, ball.z)))) / BALL_GRAVITY;
    const f = (1 - Math.exp(-AIR_DRAG * tAir)) / AIR_DRAG;
    x0 += vx * f;
    y0 += vy * f;
    const airKeep = Math.exp(-AIR_DRAG * tAir);
    const impactVz = Math.max(0, -(ball.vz - BALL_GRAVITY * tAir));
    const decay = airKeep * resolveLandingGrip(impactVz, vx * airKeep, vy * airKeep);
    vx *= decay;
    vy *= decay;
    if (Math.hypot(x0 - agent.x, y0 - agent.y) / speed <= tAir) {
      return { x: clamp(x0, 0.02, 0.98), y: clamp(y0, 0.03, 0.97) };
    }
  }
  let px = x0;
  let py = y0;
  // v12.50 the roll in metres (rolling resistance + air drag), along its own line
  const s0 = Math.hypot(vx * PITCH_LENGTH_M, vy * PITCH_WIDTH_M);
  for (let k = 0; k <= 14; k += 1) {
    const t = k * 0.1;
    const f = s0 > 1e-6 ? rollAdvance(s0, t).d / s0 : 0;
    px = x0 + vx * f;
    py = y0 + vy * f;
    if (Math.hypot(px - agent.x, py - agent.y) <= speed * (tAir + t)) break;
  }
  return { x: clamp(px, 0.02, 0.98), y: clamp(py, 0.03, 0.97) };
}

/** v12.45 a ball nobody owns that is no longer a pass / shot in flight. */
export function isLooseBall(ball: Pick<BallState, 'ownerIdx' | 'flightType' | 'flightProgress'>): boolean {
  return ball.ownerIdx === null && (ball.flightType === 'loose' || ball.flightProgress >= 1);
}

export function stepBallPhysics(
  state: PitchSimState,
  dt: number,
  resolveReceiverDelay?: ReceiverDelayResolver,
) {
  stepBallPhysicsCore(state, dt, resolveReceiverDelay);
  advanceBallSpin(state.ball);
}

function stepBallPhysicsCore(
  state: PitchSimState,
  dt: number,
  resolveReceiverDelay?: ReceiverDelayResolver,
) {
  const ball: BallState = state.ball;

  // v12.33 a live 50:50 owns the ball until it is decided
  if (state.activeDuel?.contested) {
    if (!isLiveOpenPlay(state)) {
      state.activeDuel = null;
    } else {
      stepContestedBallDuel(state, dt, resolveReceiverDelay);
      return;
    }
  }

  // Hard single-ball lock during set-piece spot staging & PK/FK run-up
  if (
    state.director?.setPieceSpot &&
    (state.director.stage === 'set_piece_setup' ||
      (state.director.stage === 'execute_route' &&
        (state.director.pattern === 'penalty_kick' ||
          state.director.pattern === 'direct_free_kick')))
  ) {
    const spot = state.director.setPieceSpot;
    ball.x = spot.x;
    ball.y = spot.y;
    ball.z = 0;
    ball.prevX = spot.x;
    ball.prevY = spot.y;
    ball.prevZ = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail = [];
    return;
  }

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.prevZ = ball.z;

  if (ball.ownerTeamIsHome !== null && ball.ownerIdx !== null) {
    if (
      state.openPlayShot &&
      !state.openPlayShot.counted &&
      ball.ownerTeamIsHome !== state.openPlayShot.isHome
    ) {
      // v12.37: gathered by the defending side without a rebound (keeper = save, outfielder = block)
      noteOpenPlayShotResult(state, ball.ownerIdx === 0 ? 'save' : 'block');
    }
    state.openPlayShot = null;
    // Active skill move owns ball kinematics cleanly while executing
    if (
      (state.activeSkillMove &&
        state.activeSkillMove.isHome === ball.ownerTeamIsHome &&
        state.activeSkillMove.actorIdx === ball.ownerIdx) ||
      state.skillBallSteppedAt === state.simTime
    ) {
      if (ball.trail.length > 0) ball.trail = [];
      return;
    }

    const owner = (ball.ownerTeamIsHome ? state.homeAgents : state.awayAgents)[
      ball.ownerIdx
    ];
    if (owner) {
      stepCarrierBallControl(state, ball, owner, dt);
    }
    if (ball.trail.length > 0) {
      ball.trail = [];
    }
    return;
  }

  if (ball.flightProgress < 1) {
    if (ball.flightType === 'shot' && ball.shotStyle !== null) {
      // Micro-substepped 2.5D Magnus + gravity + knuckleball integration matching solveGuidedShotBallistics
      const dur = Math.max(SUBSTEP_DT, ball.flightDuration);
      const tStart = ball.flightProgress * dur;
      const tEnd = Math.min(dur, tStart + dt);
      const dx = ball.destX - ball.originX;
      const dy = ball.destY - ball.originY;
      const { x: perpX, y: perpY } = resolveShotAcross(dx, dy);

      const k: BallStepKinematics = {
        x: ball.x,
        y: ball.y,
        z: ball.z,
        vx: ball.vx,
        vy: ball.vy,
        vz: ball.vz,
      };
      let cursor = tStart;
      while (cursor < tEnd - 1e-9) {
        const nextBoundary = (Math.floor(cursor / SUBSTEP_DT + 1e-7) + 1) * SUBSTEP_DT;
        const h = Math.min(tEnd, nextBoundary) - cursor;
        if (h <= 1e-9) break;
        const u = clamp((cursor + h * 0.5) / dur, 0, 1);
        stepShotKinematicsSubstep(
          k,
          h,
          u,
          dur,
          ball.spinZ,
          ball.spinY,
          ball.wobbleAmp,
          ball.shotStyle,
          perpX,
          perpY,
        );
        cursor += h;
      }

      ball.x = k.x;
      ball.y = k.y;
      ball.z = k.z;
      ball.vx = k.vx;
      ball.vy = k.vy;
      ball.vz = k.vz;
      ball.wobblePhase = (tEnd / dur) * Math.PI * KNUCKLE_HALF_WAVES;
      ball.flightProgress = tEnd >= dur - 1e-6 ? 1 : clamp(tEnd / dur, 0, 1);
    } else {
      // v12.35 rigid-body pass / cross / switch / clearance: the launch velocity is all it was given,
      // gravity + drag + grass friction + bounces move it (1/60 substeps on the flight time grid)
      const dur = Math.max(SUBSTEP_DT, ball.flightDuration);
      const tStart = ball.flightElapsed;
      const tEnd = Math.min(dur, tStart + dt);
      const k: BallStepKinematics = {
        x: ball.x,
        y: ball.y,
        z: ball.z,
        vx: ball.vx,
        vy: ball.vy,
        vz: ball.vz,
      };
      let cursor = tStart;
      while (cursor < tEnd - 1e-9) {
        const nextBoundary = (Math.floor(cursor / SUBSTEP_DT + 1e-7) + 1) * SUBSTEP_DT;
        const h = Math.min(tEnd, nextBoundary) - cursor;
        if (h <= 1e-9) break;
        stepFreeBallSubstep(k, h, ball.spinZ);
        cursor += h;
      }
      ball.x = k.x;
      ball.y = k.y;
      ball.z = k.z;
      ball.vx = k.vx;
      ball.vy = k.vy;
      ball.vz = k.vz;
      ball.flightProgress = tEnd >= dur - 1e-6 ? 1 : clamp(tEnd / dur, 0, 1);
    }
    ball.flightElapsed += dt;

    // v12.35 goal frame: a ball that really meets a post / the bar rebounds (last touch unchanged)
    if (isLiveOpenPlay(state) && resolveGoalFrameCollision(state)) {
      return;
    }
    // v12.35 honest open-play shot: saved / blocked only where it really meets a glove or a body
    if (
      ball.flightType === 'shot' &&
      state.openPlayShot &&
      isLiveOpenPlay(state) &&
      tryOpenPlayShotBodyContact(state, resolveReceiverDelay)
    ) {
      return;
    }

    // v12.55 a pass running past a man: he reacts and throws a stretched leg / a slide at it (in a
    // match decided by its play; a scripted multiplayer record keeps its own defending)
    if (
      state.liveResolve === true &&
      ball.flightType !== 'shot' &&
      ball.flightProgress <= INTERCEPT_MAX_PROGRESS &&
      ball.lastTouchTeamIsHome !== null &&
      isLiveOpenPlay(state)
    ) {
      stepReactiveLungesAtPass(state, dt);
    }
    // v12.32 real interception: an opponent's foot must physically meet the low pass mid-flight
    if (
      ball.flightType !== 'shot' &&
      ball.flightProgress >= INTERCEPT_MIN_PROGRESS &&
      ball.flightProgress <= INTERCEPT_MAX_PROGRESS &&
      ball.z < BALL_BODY_CONTACT_MAX_Z &&
      ball.lastTouchTeamIsHome !== null &&
      isLiveOpenPlay(state) &&
      tryInterceptPassInFlight(state, resolveReceiverDelay)
    ) {
      return;
    }
    // v12.49 a Director route pass: the man who attacks its path really goes in for it - the
    // record's route beats him by a toe (the stretch / slide is shown, the ball runs on)
    if (
      state.director &&
      !state.director.live &&
      (state.director.stage === 'approach' || state.director.stage === 'execute_route') &&
      ball.flightType !== 'shot' &&
      ball.flightProgress >= INTERCEPT_MIN_PROGRESS &&
      ball.flightProgress <= INTERCEPT_MAX_PROGRESS &&
      ball.z < BALL_BODY_CONTACT_MAX_Z &&
      ball.lastTouchTeamIsHome !== null
    ) {
      showDirectorNearMissLunge(state);
    }

    // v12.51 a ball played to a man walking off after a red card is nobody's: it runs on loose
    if (ball.passTargetTeamIsHome !== null && ball.passTargetIdx !== null) {
      const target = (ball.passTargetTeamIsHome ? state.homeAgents : state.awayAgents)[ball.passTargetIdx];
      if (target?.sentOff) {
        ball.passTargetTeamIsHome = null;
        ball.passTargetIdx = null;
      }
    }

    // Continuous first-touch window: a receiver meeting the low ball inside 0.026 controls it early
    let earlyCatch = false;
    if (
      ball.flightType !== 'shot' &&
      ball.flightProgress < 1 &&
      ball.flightProgress > 0.3 &&
      ball.z < 0.06 &&
      ball.passTargetTeamIsHome !== null &&
      ball.passTargetIdx !== null
    ) {
      const rcv = (ball.passTargetTeamIsHome ? state.homeAgents : state.awayAgents)[
        ball.passTargetIdx
      ];
      // v12.52 the ball has to reach his foot (swept over this step: a fast pass cannot skip past it)
      if (rcv && sweptBodyGapM(rcv, ball.prevX, ball.prevY, ball.x, ball.y) <= STRETCH_REACH_M + resolveLateralReachBonusM(rcv)) {
        earlyCatch = true;
      }
    }

    // Arrival handler: transfer possession ONLY if receiver is physically nearby (no remote snap!)
    if (
      (ball.flightProgress >= 1 || earlyCatch) &&
      ball.passTargetTeamIsHome !== null &&
      ball.passTargetIdx !== null
    ) {
      const prevTeam = ball.lastTouchTeamIsHome;
      const newTeam = ball.passTargetTeamIsHome;
      const arrivingPattern = ball.passPattern;
      const receiver = (newTeam ? state.homeAgents : state.awayAgents)[ball.passTargetIdx];
      const recDist = receiver ? Math.hypot(ball.x - receiver.x, ball.y - receiver.y) : 999;

      // Real incoming velocity of the flight this frame (kept on a miss, cushioned on a touch)
      const incomingVx = ball.vx;
      const incomingVy = ball.vy;
      const incomingVz = ball.flightType === 'shot' ? (ball.z - ball.prevZ) / Math.max(1e-4, dt) : ball.vz;

      // v12.52 a pass is taken only where it reaches his foot, a shot where it reaches the keeper's
      // dive / the blocker's body (m, swept on the ball's path this step)
      const contactReachM =
        ball.flightType === 'shot'
          ? receiver && receiver.slotIndex === 0
            ? GK_DIVE_REACH_M
            : SHOT_BLOCK_CONTACT_M
          : STRETCH_REACH_M + (receiver ? resolveLateralReachBonusM(receiver) : 0);
      const outOfReach =
        !receiver || sweptBodyGapM(receiver, ball.prevX, ball.prevY, ball.x, ball.y) > contactReachM;
      if (outOfReach) {
        // Receiver missed it -> the ball keeps rolling / bouncing with its real velocity (no brake, no snap).
        // A receiver still close to it may run onto the rolling ball inside a short reception window.
        const canRunOnto = receiver !== undefined && recDist <= PASS_RUN_ONTO_RANGE;
        ball.ownerTeamIsHome = null;
        ball.ownerIdx = null;
        ball.flightType = 'loose';
        ball.flightProgress = 1;
        ball.shotStyle = null;
        ball.fxCue = 'none';
        ball.receptionWindow = canRunOnto ? PASS_RUN_ONTO_WINDOW : 0;
        if (!canRunOnto) {
          ball.passPattern = null;
          ball.passTargetTeamIsHome = null;
          ball.passTargetIdx = null;
        }
        ball.originZ = 0;
        ball.vz = ball.z > 0.002 || incomingVz > 0 ? incomingVz : 0;
        ball.vx = incomingVx;
        ball.vy = incomingVy;
        ball.spinZ = 0;
        ball.spinY = 0;
        ball.wobbleAmp = 0;
        ball.pickupRollTimer = 0;
        ball.pickupRollDuration = 0;
        ball.trail = [];
        return;
      }

      // v12.32: a shot meeting the keeper / a blocker -> contact save or block exactly here
      if (ball.flightType === 'shot' && receiver) {
        resolveShotBodyContact(state, receiver, newTeam, incomingVx, incomingVy, resolveReceiverDelay);
        return;
      }

      // v12.33 50:50: an opponent at the ball too -> a real 0.36-0.50s duel decides it
      if (receiver && isLiveOpenPlay(state) && tryStartContestedBallDuel(state, receiver, newTeam, prevTeam, incomingVz)) {
        return;
      }

      completePassReception(
        state,
        receiver,
        newTeam,
        prevTeam,
        arrivingPattern,
        incomingVx,
        incomingVy,
        resolveReceiverDelay,
      );
      return;
    }

    // Record motion trail ONLY while ball is genuinely moving in flight
    if (Math.hypot(ball.x - ball.prevX, ball.y - ball.prevY) > 0.0015) {
      ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, flightType: ball.flightType });
      const maxTrail = state.director?.stage === 'shot_flight' || ball.flightType === 'shot' ? 16 : 10;
      while (ball.trail.length > maxTrail) {
        ball.trail.shift();
      }
    }
  } else {
    // Unowned loose ball: the same rigid body (air drag + gravity + bounce, then grass friction)
    // v12.56 rolling until the grass has really stopped it (m/s); stopped, it lies still - no ball
    // frozen on a line with pace still on it (read as running out, nobody went to it)
    if (ball.ownerIdx === null && ball.z <= 0.001 && Math.abs(ball.vz) <= 0.01 && meterSpeed(ball.vx, ball.vy) <= ROLL_STOP_SPEED) {
      ball.vx = 0;
      ball.vy = 0;
    }
    if (ball.ownerIdx === null && (meterSpeed(ball.vx, ball.vy) > ROLL_STOP_SPEED || ball.z > 0.001 || Math.abs(ball.vz) > 0.01)) {
      const k: BallStepKinematics = {
        x: ball.x,
        y: ball.y,
        z: ball.z,
        vx: ball.vx,
        vy: ball.vy,
        vz: ball.vz,
      };
      let left = dt;
      while (left > 1e-9) {
        const h = Math.min(SUBSTEP_DT, left);
        stepFreeBallSubstep(k, h, 0);
        left -= h;
      }
      ball.vx = k.vx;
      ball.vy = k.vy;
      ball.vz = k.vz;
      ball.z = k.z;
      // v12.32: no invisible wall - a loose ball really crosses the lines (restart logic takes over).
      // v12.52 a highlight's ball does too (it is handed back to the restart and re-staged); only a
      // highlight that has used up its hand-backs keeps its loose rebounds framed inside the pitch.
      if (isDirectorCueFramed(state) && state.director?.stage !== 'earn_set_piece') {
        ball.x = clamp(k.x, 0.02, 0.98);
        ball.y = clamp(k.y, 0.025, 0.975);
      } else {
        ball.x = clamp(k.x, -0.03, 1.03);
        ball.y = clamp(k.y, -0.03, 1.03);
      }
      ball.flightElapsed += dt;
      if (isLiveOpenPlay(state)) {
        if (resolveGoalFrameCollision(state)) return;
        if (state.openPlayShot && tryOpenPlayShotBodyContact(state, resolveReceiverDelay)) return;
      }
    }
    if (ball.trail.length > 0) {
      ball.trail = [];
    }
    // Just-missed pass: the intended receiver running onto the rolling ball still takes a clean first touch
    if (ball.receptionWindow > 0 && ball.ownerIdx === null) {
      ball.receptionWindow = Math.max(0, ball.receptionWindow - dt);
      const tgtTeam = ball.passTargetTeamIsHome;
      const tgtIdx = ball.passTargetIdx;
      const receiver =
        tgtTeam !== null && tgtIdx !== null
          ? (tgtTeam ? state.homeAgents : state.awayAgents)[tgtIdx]
          : undefined;
      if (
        receiver &&
        tgtTeam !== null &&
        ball.z <= LOOSE_BALL_COLLECT_MAX_Z &&
        sweptBodyGapM(receiver, ball.prevX, ball.prevY, ball.x, ball.y) <= STRETCH_REACH_M + resolveLateralReachBonusM(receiver)
      ) {
        completePassReception(
          state,
          receiver,
          tgtTeam,
          ball.lastTouchTeamIsHome,
          ball.passPattern,
          ball.vx,
          ball.vy,
          resolveReceiverDelay,
        );
        return;
      }
      if (ball.receptionWindow <= 0) {
        ball.passTargetTeamIsHome = null;
        ball.passTargetIdx = null;
        ball.passPattern = null;
      }
    }
    // v12.45 a loose ball that runs into a leg is trapped or bounces off it physically
    if (ball.ownerIdx === null) resolvePassiveBodyBallCollision(state);
  }
}

/**
 * v12.35 goal frame. A ball crossing the goal line on a post (y 0.405 / 0.595 +- post radius) or on the
 * crossbar rebounds (`vx = -vx * 0.65`) with an impact ring; the last touch is NOT changed (the frame is
 * not a player). In open play a low ball inside the posts also comes back off the inside of the frame:
 * only the Director's scheduled cues may score, so the pitch score always equals the match engine's.
 */
export function resolveGoalFrameCollision(state: PitchSimState): boolean {
  const ball = state.ball;
  const crossedLeft = ball.prevX >= GOAL_LINE_MIN_X && ball.x < GOAL_LINE_MIN_X;
  const crossedRight = ball.prevX <= GOAL_LINE_MAX_X && ball.x > GOAL_LINE_MAX_X;
  if (!crossedLeft && !crossedRight) return false;
  const lineX = crossedLeft ? GOAL_LINE_MIN_X : GOAL_LINE_MAX_X;
  const span = ball.x - ball.prevX;
  const t = Math.abs(span) < 1e-9 ? 1 : clamp((lineX - ball.prevX) / span, 0, 1);
  const yAt = ball.prevY + (ball.y - ball.prevY) * t;
  const zAt = ball.prevZ + (ball.z - ball.prevZ) * t;
  const postDist = Math.min(Math.abs(yAt - GOAL_POST_Y_MIN), Math.abs(yAt - GOAL_POST_Y_MAX));
  const insideMouth = yAt > GOAL_POST_Y_MIN && yAt < GOAL_POST_Y_MAX;
  const onPost = postDist <= GOAL_POST_RADIUS && zAt <= GOAL_CROSSBAR_Z + 0.02;
  const onBar = insideMouth && Math.abs(zAt - GOAL_CROSSBAR_Z) <= 0.02;
  // v12.55 live-resolved match: a ball inside the frame is in the net (no wall on the line)
  const insideFrame = !state.liveResolve && insideMouth && zAt < GOAL_CROSSBAR_Z - 0.02;
  if (!onPost && !onBar && !insideFrame) return false;

  const inward = crossedLeft ? 1 : -1;
  const speedIn = Math.abs(ball.vx);
  ball.x = lineX + inward * 0.002;
  ball.y = yAt;
  ball.z = Math.max(0, zAt);
  ball.vx = inward * speedIn * GOAL_FRAME_RESTITUTION;
  if (onBar) {
    ball.vz = -Math.abs(ball.vz) * 0.5 - 0.12;
    ball.vy *= GOAL_FRAME_RESTITUTION;
  } else {
    // Off the post: glances away from the post's centre
    const nearMin = Math.abs(yAt - GOAL_POST_Y_MIN) <= Math.abs(yAt - GOAL_POST_Y_MAX);
    const postY = nearMin ? GOAL_POST_Y_MIN : GOAL_POST_Y_MAX;
    const glance = yAt >= postY ? 1 : -1;
    ball.vy = ball.vy * GOAL_FRAME_RESTITUTION + glance * speedIn * 0.22;
  }
  ball.spinZ = 0;
  ball.spinY = 0;
  ball.wobbleAmp = 0;
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.flightType = 'loose';
  ball.flightProgress = 1;
  ball.flightPath = [];
  ball.shotStyle = null;
  ball.passPattern = null;
  ball.passTargetTeamIsHome = null;
  ball.passTargetIdx = null;
  ball.receptionWindow = 0;
  ball.fxCue = 'none';
  ball.trail = [];
  state.impactRing = { x: lineX, y: yAt, alpha: 1, color: '#f8fafc' };
  state.stats.woodworkRebounds += 1;
  if (state.openPlayShot) {
    noteOpenPlayShotResult(state, 'woodwork');
    state.openPlayShot.resolved = true;
  }
  return true;
}

/**
 * v12.35 keeper reaction to an open-play shot: reflexes (`ref`) set how soon he moves, diving (`div`)
 * how fast he gets across his line.
 */
export function resolveKeeperDiveProfile(keeper: ExecutionAgent): { reactionSec: number; diveSpeed: number } {
  const gk = keeper.profile.attrs.gk;
  const ref = gk?.ref ?? 68;
  const div = gk?.div ?? 68;
  const tired = resolveFatigueLoad(keeper.staminaPct);
  return {
    reactionSec: clamp(0.2 - (ref - 60) * 0.0032 + tired * 0.1, 0.06, 0.24),
    diveSpeed: GK_DIVE_LUNGE_SPEED * clamp(0.86 + (div - 60) * 0.008 - tired * 0.2, 0.78, 1.16),
  };
}

/**
 * v12.55 live-resolved match: the keeper's real reaction and dive (lateral m/s). The old profile
 * (0.42 pitch units/s, ~28 m/s across) let him reach every shot, which only mattered while the score
 * guard steered unreachable ones away. Reflexes (`ref`) set how soon he moves, diving (`div`) how
 * fast he gets across; a tired keeper is slower to both.
 */
export const LIVE_GK_TUNING = {
  /** lateral dive speed (m/s) of a 70-rated diver */
  diveMs: 8.6,
  /** reaction time (s) of a 70-rated shot-stopper */
  reactionSec: 0.23,
  /** how far from his body a full dive gets a glove to it (m, the goal is drawn ~1.75x real like the players) */
  reachM: 3.3,
  /** what he reaches before he has reacted (a reflex hand / leg from where he stands, m) ... */
  standReachM: 1.6,
  /** ... growing to the full dive over this long once he has reacted (s) */
  stretchSec: 0.22,
};

/** v12.55 how far from his body the keeper gets a glove to a shot `elapsedSec` after it was struck (m). */
export function resolveLiveKeeperReachM(keeper: ExecutionAgent, elapsedSec: number): number {
  const { reactionSec } = resolveLiveKeeperDiveProfile(keeper);
  const t = clamp((elapsedSec - reactionSec) / LIVE_GK_TUNING.stretchSec, 0, 1);
  return LIVE_GK_TUNING.standReachM + (LIVE_GK_TUNING.reachM - LIVE_GK_TUNING.standReachM) * t;
}
export function resolveLiveKeeperDiveProfile(keeper: ExecutionAgent): { reactionSec: number; diveSpeed: number } {
  const gk = keeper.profile.attrs.gk;
  const ref = gk?.ref ?? 68;
  const div = gk?.div ?? 68;
  const tired = resolveFatigueLoad(keeper.staminaPct);
  const reactionSec = clamp(LIVE_GK_TUNING.reactionSec - (ref - 70) * 0.004 + tired * 0.08, 0.1, 0.42);
  const diveMs = LIVE_GK_TUNING.diveMs * clamp(0.9 + (div - 70) * 0.009 - tired * 0.15, 0.7, 1.2);
  return { reactionSec, diveSpeed: diveMs / PITCH_WIDTH_M };
}

/** An outfield body only stops a shot that actually runs into it (shin-to-waist height). */
export const SHOT_BODY_BLOCK_RADIUS = 0.019;
/**
 * v12.52 in metres (the pitch-unit radius was 2.0 m along the pitch, 1.3 m across): a leg thrown at
 * the ball blocks it within a stretch, the keeper's glove within his dive (GK_DIVE_REACH_M) - read on
 * the ball's path this step, so a save is never made with the ball still 3-4 m short of him.
 */
export const SHOT_BODY_BLOCK_M = STRETCH_REACH_M;
/** v12.52 a blocker the shot is struck at throws himself across it (a sliding block, m). */
export const SHOT_BLOCK_CONTACT_M = SLIDE_REACH_M;
export const SHOT_BODY_BLOCK_MAX_Z = 0.17;
/** A diving keeper covers the goal up to the bar. */
export const GK_DIVE_REACH_MAX_Z = 0.46;

/** Credits a keeper save of an open-play shot to the live match metrics (caps follow the match engine). */
function creditOpenPlayShotSave(state: PitchSimState, attackIsHome: boolean): void {
  const m = state.liveMetrics;
  if (state.liveResolve) {
    // v12.55 live-resolved match: the real count (no cap)
    if (attackIsHome) {
      m.homeShotsOnTarget = Math.min(m.homeShots, m.homeShotsOnTarget + 1);
      m.awaySaves += 1;
    } else {
      m.awayShotsOnTarget = Math.min(m.awayShots, m.awayShotsOnTarget + 1);
      m.homeSaves += 1;
    }
    return;
  }
  if (attackIsHome) {
    const capSot = Math.max(state.homeShotsOnTargetTarget, state.homeGoalsLive);
    m.homeShotsOnTarget = Math.min(m.homeShots, Math.min(capSot, m.homeShotsOnTarget + 1));
    m.awaySaves += 1;
  } else {
    const capSot = Math.max(state.awayShotsOnTargetTarget, state.awayGoalsLive);
    m.awayShotsOnTarget = Math.min(m.awayShots, Math.min(capSot, m.awayShotsOnTarget + 1));
    m.homeSaves += 1;
  }
}

/**
 * v12.35 open-play shot in flight: nothing was aimed at anybody. The first defending body the ball
 * really runs into decides it - an outfield block (low ball inside 0.019) or the keeper's dive (0.036).
 */
function tryOpenPlayShotBodyContact(
  state: PitchSimState,
  resolveReceiverDelay?: ReceiverDelayResolver,
): boolean {
  const shot = state.openPlayShot;
  const ball = state.ball;
  if (!shot || shot.resolved) return false;
  const defIsHome = !shot.isHome;
  const defenders = defIsHome ? state.homeAgents : state.awayAgents;
  let body: PlayerAgentState | null = null;
  let bodyD = 999;
  for (let i = 0; i < defenders.length; i += 1) {
    const def = defenders[i];
    const d = sweptBodyGapM(def, ball.prevX, ball.prevY, ball.x, ball.y);
    // v12.37: the keeper only goes for a shot that is on his goal; one he has judged wide / onto
    // the frame he lets run (it still hits him if it really runs into his body)
    const hit =
      i === 0 && shot.onTargetAim && !shot.keeperBeaten
        ? d <=
            (state.liveResolve
              ? resolveLiveKeeperReachM(def, ball.flightElapsed - (shot.curlReadDelaySec ?? 0))
              : GK_DIVE_REACH_M) &&
          ball.z <= GK_DIVE_REACH_MAX_Z
        : ball.flightElapsed >= 0.05 && d <= SHOT_BODY_BLOCK_M && ball.z <= SHOT_BODY_BLOCK_MAX_Z;
    if (hit && d < bodyD) {
      bodyD = d;
      body = def;
    }
  }
  if (!body) return false;
  shot.resolved = true;
  noteOpenPlayShotResult(state, body.slotIndex === 0 ? 'save' : 'block');
  if (body.slotIndex === 0) creditOpenPlayShotSave(state, shot.isHome);
  const incomingVx = ball.vx;
  const incomingVy = ball.vy;
  ball.flightProgress = 1;
  resolveShotBodyContact(state, body, defIsHome, incomingVx, incomingVy, resolveReceiverDelay);
  return true;
}

/** Keeper's diving reach for a shot aimed at him (body length on the dive). */
export const GK_DIVE_CONTACT_RADIUS = 0.036;
/** Outfield blocker's body reach for a shot aimed at his position. */
export const SHOT_BLOCK_CONTACT_RADIUS = 0.03;

/**
 * Pass in flight: the single opponent whose foot is on the ball path (<= 0.028) gets ONE contact roll
 * (DEF/PHY vs pass pace). A clean win is a first-touch interception, a half win deflects the pass loose,
 * otherwise the ball carries on past his foot. Returns true when the flight ended here.
 */
/** v12.49 a defender's foot this close to a Director pass is shown stretching / sliding for it. */
export const DIRECTOR_NEAR_MISS_RADIUS = INTERCEPT_FOOT_RADIUS * 1.25;
/** v12.49 a rebound / ricochet running loose past a defender or the keeper: the reach he throws himself over. */
export const DIRECTOR_LOOSE_LUNGE_RADIUS = 0.05;
export const DIRECTOR_LOOSE_KEEPER_LUNGE_RADIUS = 0.062;

function showDirectorNearMissLunge(state: PitchSimState): void {
  const ball = state.ball;
  const dir = state.director;
  if (!dir) return;
  // the side out of possession in the highlight (a ricochet off one of its own men stays its ball to win)
  const defIsHome = !dir.isHomeAttack;
  const defenders = defIsHome ? state.homeAgents : state.awayAgents;
  const looseRun = ball.flightType === 'loose';
  for (let i = looseRun ? 0 : 1; i < defenders.length; i += 1) {
    const bit = 1 << agentFlatIndex(defIsHome, i);
    if ((ball.interceptTriedMask & bit) !== 0) continue;
    const d = defenders[i];
    const dist = Math.hypot(d.x - ball.x, d.y - ball.y);
    const reach =
      i === 0 ? DIRECTOR_LOOSE_KEEPER_LUNGE_RADIUS : looseRun ? DIRECTOR_LOOSE_LUNGE_RADIUS : DIRECTOR_NEAR_MISS_RADIUS;
    if (dist > reach) continue;
    // the ball has to be running past him, not back into his arms
    if (looseRun && (ball.vx * (d.x - ball.x) + ball.vy * (d.y - ball.y)) > 0 && dist < INTERCEPT_FOOT_RADIUS) continue;
    ball.interceptTriedMask |= bit;
    if (i === 0) {
      // the keeper throws himself at it a beat late: the dive carries him toward where the ball was
      setAgentPose(d, 'gk_dive', 0.42, 'none');
      const ex = ball.x - d.x;
      const ey = ball.y - d.y;
      const en = Math.max(1e-4, Math.hypot(ex, ey));
      const lunge = Math.max(Math.hypot(d.vx, d.vy), 0.06);
      d.vx = (ex / en) * lunge;
      d.vy = (ey / en) * lunge;
    } else {
      setAgentPose(d, dist > INTERCEPT_FOOT_RADIUS * 0.6 ? 'slide_tackle' : 'jockey_defend', 0.34, 'none');
      // the lunge costs him his run
      d.vx *= 0.45;
      d.vy *= 0.45;
    }
    state.stats.directorNearMisses = (state.stats.directorNearMisses ?? 0) + 1;
  }
}

// ---------------------------------------------------------------------------------------------------
// v12.56 lateral agility: a ball going past BESIDE him - his own team's pass coming in off his line, a
// loose ball rolling across him - is met with quick sideways steps (a springy shuffle, a double hop)
// and, if it is still a stride off as it arrives, a side lunge whose toe reaches further than a
// standing stretch. His body moves at a real shuffle pace (agility: his pace and his ball control,
// a tired man a little slower); whether he gets it is the ordinary foot-on-ball contact.
// ---------------------------------------------------------------------------------------------------
/** He reads a ball coming past him this far ahead (s) ... */
export const LATERAL_REACT_WINDOW_SEC = 0.8;
/** ... off his line by more than a foot's reach and no more than a shuffle and a lunge away (m) ... */
export const LATERAL_REACT_MIN_GAP_M = 1.0;
export const LATERAL_REACT_MAX_GAP_M = 4.2;
/** ... and going ACROSS him: |cos| of the angle between its line and the way to it below this. */
export const LATERAL_REACT_MAX_COS = 0.6;
/** Sideways shuffle pace (m/s) from the least to the most agile man. */
export const LATERAL_SHUFFLE_MIN_MS = 4.0;
export const LATERAL_SHUFFLE_MAX_MS = 6.0;
/** How much further than a standing stretch the side lunge's toe gets (m). */
export const LATERAL_STRETCH_EXTRA_MIN_M = 0.3;
export const LATERAL_STRETCH_EXTRA_MAX_M = 0.6;
/** The lunge goes in this long before the ball gets there (s). */
export const LATERAL_STRETCH_LEAD_SEC = 0.22;
/** Up to this gap (m) it is a quick double hop; further it is the springy shuffle. */
export const LATERAL_HOP_MAX_GAP_M = 1.8;
/** He steps to a foot short of the ball's line (m), not onto it. */
const LATERAL_FOOT_SHORT_M = 0.7;
/** A loose ball slower than this (m/s) is just run onto. */
const LATERAL_LOOSE_MIN_MS = 3;
/** Running faster than this many times his side-step pace, he bends his run instead of side-stepping. */
export const LATERAL_REACT_MAX_RUN_MULT = 1.6;
/** v12.56 a loose ball is side-stepped to within this gap (m); further off he runs to it. */
export const LATERAL_LOOSE_MAX_GAP_M = 2.4;
/** v12.56 read chance floor of a pass meant for him / a ball rolling loose across him (+ agility, + reading). */
export const LATERAL_READ_BASE_INTENDED = 0.18;
export const LATERAL_READ_BASE_LOOSE = 0.12;

/** v12.56 how agile he is on his feet (0..1): first step (pace) and balance on the ball (dribbling). */
export function resolveLateralAgility01(profile: Pick<PlayerAgentState['profile'], 'attrs'>): number {
  const a = profile.attrs;
  return clamp((resolveAttrPac(a) * 0.55 + a.dri * 0.45 - 55) / 40, 0, 1);
}

/**
 * v12.56 how often he reads a ball going past beside him in time to step across to it: first step
 * and balance (agility) and reading of the game; a pass meant for him is read more often than a
 * ball rolling loose across him. Not read, it goes past him / he gets to it on his normal run.
 */
export function resolveLateralReadChance(
  agent: Pick<PlayerAgentState, 'profile'>,
  intended: boolean,
): number {
  const iq01 = clamp(((agent.profile.footballIq ?? 65) - 50) / 40, 0, 1);
  const base = intended ? LATERAL_READ_BASE_INTENDED : LATERAL_READ_BASE_LOOSE;
  return clamp(base + resolveLateralAgility01(agent.profile) * 0.3 + iq01 * 0.15, 0.1, 0.8);
}

export function resolveLateralShuffleSpeedMs(agent: Pick<PlayerAgentState, 'profile' | 'staminaPct'>): number {
  const fresh = clamp(0.8 + agent.staminaPct / 500, 0.8, 1);
  return lerp(LATERAL_SHUFFLE_MIN_MS, LATERAL_SHUFFLE_MAX_MS, resolveLateralAgility01(agent.profile)) * fresh;
}

export function resolveLateralStretchExtraM(agent: Pick<PlayerAgentState, 'profile'>): number {
  return lerp(LATERAL_STRETCH_EXTRA_MIN_M, LATERAL_STRETCH_EXTRA_MAX_M, resolveLateralAgility01(agent.profile));
}

/** v12.56 the extra reach (m) of a man in the side lunge right now (0 otherwise). */
export function resolveLateralReachBonusM(agent: PlayerAgentState): number {
  return (agent.lateralReactTimer ?? 0) > 0 && agent.spriteAction === 'lateral_stretch_reach'
    ? resolveLateralStretchExtraM(agent)
    : 0;
}

interface BallApproach {
  gapM: number;
  t: number;
  x: number;
  y: number;
  /** the ball's direction of travel there (normalized, metre-true) */
  dirXm: number;
  dirYm: number;
}

/** Where the ball (low, on the ground) comes nearest him within `horizonSec`: its pass path, or a roll. */
function predictLowBallApproach(ball: BallState, agent: PlayerAgentState, horizonSec: number): BallApproach | null {
  let best: BallApproach | null = null;
  const consider = (px: number, py: number, t: number, vx: number, vy: number) => {
    const gapM = meterDist(px - agent.x, py - agent.y);
    if (best && gapM >= best.gapM) return;
    const vxm = vx * PITCH_LENGTH_M;
    const vym = vy * PITCH_WIDTH_M;
    const vm = Math.hypot(vxm, vym);
    if (vm < 1e-6) return;
    best = { gapM, t, x: px, y: py, dirXm: vxm / vm, dirYm: vym / vm };
  };
  const path = ball.flightPath;
  const pathN = path ? Math.floor(path.length / 3) : 0;
  if (ball.flightProgress < 1 && pathN >= 2) {
    const nowIdx = Math.round(ball.flightElapsed * 60);
    const lastIdx = Math.min(pathN - 1, nowIdx + Math.round(horizonSec * 60));
    for (let k = nowIdx + 1; k <= lastIdx; k += 1) {
      const px = path[k * 3];
      const py = path[k * 3 + 1];
      // over the line by then: it is out of play, not a ball to step across to
      if (isOutsidePitchLines(px, py)) break;
      if (path[k * 3 + 2] > INTERCEPT_MAX_Z) continue;
      const qx = path[Math.max(0, k - 1) * 3];
      const qy = path[Math.max(0, k - 1) * 3 + 1];
      consider(px, py, (k - nowIdx) / 60, (px - qx) * 60, (py - qy) * 60);
    }
    return best;
  }
  if (ball.z > INTERCEPT_MAX_Z) return null;
  // a rolling ball: grass drag takes its pace off exponentially
  for (let k = 1; k <= 16; k += 1) {
    const t = (horizonSec * k) / 16;
    const decay = Math.exp(-GRASS_DRAG * t);
    const travel = (1 - decay) / GRASS_DRAG;
    const px = ball.x + ball.vx * travel;
    const py = ball.y + ball.vy * travel;
    if (isOutsidePitchLines(px, py)) break;
    consider(px, py, t, ball.vx * decay, ball.vy * decay);
  }
  return best;
}

function isOutsidePitchLines(x: number, y: number): boolean {
  return x < 0 || x > 1 || y < 0 || y > 1;
}

function isLateralPose(action: PitchSpriteAction): boolean {
  return action === 'side_shuffle_hop' || action === 'quick_hop_adjust' || action === 'lateral_stretch_reach';
}

function isLateralReactFree(state: PitchSimState, a: PlayerAgentState, isHome: boolean): boolean {
  if (a.slotIndex === 0 || a.sentOff) return false;
  if ((a.foulDownTimer ?? 0) > 0 || (a.foulGetUpTimer ?? 0) > 0) return false;
  if ((a.reactLungeUntil ?? -1) > state.simTime || a.wrongFootedTimer > 0 || a.touchCooldown > 0.3) return false;
  // busy in another move (his own sideways steps hold their pose: that is not a reason to stop them)
  if (a.spriteActionLockTimer > 0.2 && !((a.lateralReactTimer ?? 0) > 0 && isLateralPose(a.spriteAction))) return false;
  const sk = state.activeSkillMove;
  if (sk && ((sk.isHome === isHome && sk.actorIdx === a.slotIndex) || (sk.isHome !== isHome && sk.defenderIdx === a.slotIndex))) {
    return false;
  }
  const du = state.activeDuel;
  if (du && ((du.carrierIsHome === isHome && du.carrierIdx === a.slotIndex) || (du.carrierIsHome !== isHome && du.defenderIdx === a.slotIndex))) {
    return false;
  }
  const dc = state.director;
  if (dc && dc.isHomeAttack === isHome && (dc.scorerIdx === a.slotIndex || dc.assisterIdx === a.slotIndex)) return false;
  return true;
}

/** Starts his sideways reaction to a ball going past him, if it is one he can get a foot to. */
function tryBeginLateralReact(state: PitchSimState, a: PlayerAgentState, isHome: boolean): boolean {
  const ball = state.ball;
  if ((a.lateralReactSeq ?? -1) === (ball.touchSeq ?? 0)) return false;
  if (!isLateralReactFree(state, a, isHome)) return false;
  const ap = predictLowBallApproach(ball, a, LATERAL_REACT_WINDOW_SEC);
  if (!ap || ap.gapM <= LATERAL_REACT_MIN_GAP_M || ap.gapM > LATERAL_REACT_MAX_GAP_M) return false;
  // across him, not straight at him (that is a normal reception) nor running away from him
  const toXm = ((ap.x - a.x) * PITCH_LENGTH_M) / ap.gapM;
  const toYm = ((ap.y - a.y) * PITCH_WIDTH_M) / ap.gapM;
  const cos = toXm * ap.dirXm + toYm * ap.dirYm;
  if (Math.abs(cos) > LATERAL_REACT_MAX_COS) return false;
  const shuffleMs = resolveLateralShuffleSpeedMs(a);
  // at full tilt he does not break into side steps: he bends his run onto it
  if (Math.hypot(a.vx * PITCH_LENGTH_M, a.vy * PITCH_WIDTH_M) > shuffleMs * LATERAL_REACT_MAX_RUN_MULT) return false;
  const lungeReachM = STRETCH_REACH_M + resolveLateralStretchExtraM(a);
  if (ap.gapM - lungeReachM > shuffleMs * ap.t) return false;
  const intended = ball.passTargetTeamIsHome === isHome && ball.passTargetIdx === a.slotIndex;
  // a loose ball further off than a stride and a stretch is sprinted to (the loose-ball chase), not side-stepped
  if (!intended && ap.gapM > LATERAL_LOOSE_MAX_GAP_M) return false;
  // one read per touch of the ball: seen in time, or it is past him (no second look every tick)
  a.lateralReactSeq = ball.touchSeq ?? 0;
  if (nextSimRng(state) >= resolveLateralReadChance(a, intended)) return false;
  const stepM = Math.max(0, ap.gapM - LATERAL_FOOT_SHORT_M);
  a.lateralReactX = a.x + ((ap.x - a.x) * stepM) / ap.gapM;
  a.lateralReactY = a.y + ((ap.y - a.y) * stepM) / ap.gapM;
  a.lateralReactTimer = ap.t + 0.12;
  // which side of his run it comes: + to the right of the ball's travel
  a.lateralReactSign = toXm * ap.dirYm - toYm * ap.dirXm >= 0 ? 1 : -1;
  setAgentPose(a, ap.gapM <= LATERAL_HOP_MAX_GAP_M ? 'quick_hop_adjust' : 'side_shuffle_hop', Math.min(0.5, ap.t), 'none');
  state.stats.lateralReacts = (state.stats.lateralReacts ?? 0) + 1;
  return true;
}

/**
 * v12.56 every tick: men already reacting sideways are moved (a shuffle at their pace, facing the
 * ball; the lunge goes in just before it arrives), and the intended receiver of a low pass / the
 * nearest man to a loose ball rolling across him starts one. The team update leaves a reacting man
 * to this (his body is committed to it).
 */
export function stepLateralBallReactions(state: PitchSimState, dt: number): void {
  const ball = state.ball;
  const playOn = !state.restart && !state.kickoffPending && !state.sceneCut && state.whistlePauseTimer <= 0;
  for (const isHome of [true, false]) {
    const agents = isHome ? state.homeAgents : state.awayAgents;
    for (const a of agents) {
      if ((a.lateralReactTimer ?? 0) <= 0) continue;
      a.lateralReactTimer = Math.max(0, (a.lateralReactTimer ?? 0) - dt);
      // the ball is someone's / a shot / play stopped: he is just a player again
      if (!playOn || ball.ownerIdx !== null || ball.flightType === 'shot' || !isLateralReactFree(state, a, isHome)) {
        a.lateralReactTimer = 0;
        // the side steps are over: his legs go back to his run (no shuffle pose left on a sprint)
        if (isLateralPose(a.spriteAction)) a.spriteActionLockTimer = 0;
        continue;
      }
      const tx = a.lateralReactX ?? a.x;
      const ty = a.lateralReactY ?? a.y;
      const remM = meterDist(tx - a.x, ty - a.y);
      const stepM = Math.min(remM, resolveLateralShuffleSpeedMs(a) * dt);
      a.prevX = a.x;
      a.prevY = a.y;
      if (remM > 1e-6) {
        commitAgentPosition(a, a.x + ((tx - a.x) * stepM) / remM, a.y + ((ty - a.y) * stepM) / remM, false);
      }
      a.vx = dt > 0 ? (a.x - a.prevX) / dt : 0;
      a.vy = dt > 0 ? (a.y - a.prevY) / dt : 0;
      // square to the ball as it comes (the shuffle is sideways: he does not turn his back on it)
      const face = Math.atan2(ball.y - a.y, ball.x - a.x);
      a.heading = face;
      a.facingAngle = face;
      if (Math.abs(Math.cos(face)) > 0.309) a.facingRight = Math.cos(face) > 0;
      a.spriteAnimTimer += dt * computeAgentAnimTimerRate(a.spriteAction, 0);
      a.spriteActionLockTimer = Math.max(0, a.spriteActionLockTimer - dt);
      // still a stride off as it gets here: the side lunge
      const ap = predictLowBallApproach(ball, a, LATERAL_STRETCH_LEAD_SEC + 0.05);
      if (
        ap &&
        ap.t <= LATERAL_STRETCH_LEAD_SEC &&
        ap.gapM > STRETCH_REACH_M * 0.9 &&
        ap.gapM <= STRETCH_REACH_M + resolveLateralStretchExtraM(a) + 0.2 &&
        a.spriteAction !== 'lateral_stretch_reach'
      ) {
        setAgentPose(a, 'lateral_stretch_reach', 0.4, 'none');
        a.spriteAnimTimer = 0;
      }
    }
  }
  if (!playOn || ball.ownerIdx !== null || ball.flightType === 'shot' || state.cardFoul || state.varReview) return;
  if (state.director && !state.director.live) return;
  // the intended receiver of his team's pass, coming in off his line (the man trying to cut it out
  // goes for it with the react lunge at the pass, `stepReactiveLungesAtPass`)
  if (ball.passTargetTeamIsHome !== null && ball.passTargetIdx !== null && (ball.flightProgress < 1 || ball.receptionWindow > 0)) {
    const rcv = (ball.passTargetTeamIsHome ? state.homeAgents : state.awayAgents)[ball.passTargetIdx];
    if (rcv && (rcv.lateralReactTimer ?? 0) <= 0) tryBeginLateralReact(state, rcv, ball.passTargetTeamIsHome);
    return;
  }
  // a loose ball rolling across them: the nearest man of each side to its line
  if (ball.flightProgress < 1 || meterDist(ball.vx, ball.vy) < LATERAL_LOOSE_MIN_MS) return;
  for (const isHome of [true, false]) {
    const pick = pickLateralReader(state, isHome);
    if (pick) tryBeginLateralReact(state, pick, isHome);
  }
}

/** v12.56 the outfield man of this side whose path the low ball comes nearest (within reading range). */
function pickLateralReader(state: PitchSimState, isHome: boolean): PlayerAgentState | undefined {
  const ball = state.ball;
  const agents = isHome ? state.homeAgents : state.awayAgents;
  let pick: PlayerAgentState | undefined;
  let pickM = LATERAL_REACT_MAX_GAP_M + 1;
  for (const a of agents) {
    if (a.slotIndex === 0 || a.sentOff || (a.lateralReactTimer ?? 0) > 0) continue;
    const m = meterDist(a.x - ball.x, a.y - ball.y);
    if (m < pickM + 6) {
      const ap = predictLowBallApproach(ball, a, LATERAL_REACT_WINDOW_SEC);
      if (ap && ap.gapM < pickM) {
        pickM = ap.gapM;
        pick = a;
      }
    }
  }
  return pick;
}

/** v12.55 a pass passing this close (m) is gone for with a slide; inside STRETCH_REACH_M it is a foot. */
export const REACT_SLIDE_REACH_M = 2.4;
/** v12.55 beyond this gap (m) he slides; nearer it is a stretched leg / a quick step across. */
export const REACT_STRETCH_MAX_M = 1.8;
/** v12.55 how far ahead (s) he reads the pass coming past him. */
export const REACT_LOOKAHEAD_SEC = 0.42;
/** v12.55 body pace of a slide / a lunge across (m/s): fast, but a body, never a teleport. */
export const REACT_SLIDE_SPEED_MS = 8.2;
export const REACT_STRETCH_SPEED_MS = 6.4;
/** v12.55 the man left on the floor after a slide that did not get there (s) - the cost of going to ground. */
export const REACT_SLIDE_RECOVER_SEC = 0.5;
export const REACT_STRETCH_RECOVER_SEC = 0.18;

/** v12.55 reaction time (s, from the pass leaving the foot) before he can go for it: reading and defending. */
export function resolveReactLungeDelaySec(agent: PlayerAgentState): number {
  const a = agent.profile.attrs;
  const read = ((a.iq ?? a.def) + a.def) / 2;
  return clamp(0.24 - (read - 50) * 0.0024, 0.1, 0.26);
}

/** v12.55 how often he commits to it rather than holding his feet (a defender nearly always does). */
export function resolveReactLungeCommitChance(agent: PlayerAgentState, gapM: number): number {
  const a = agent.profile.attrs;
  const skill = (a.def * 0.7 + a.phy * 0.3) / 100;
  // a ball that is a slide away is a gamble taken less often than a leg stuck out
  const far = clamp((gapM - REACT_STRETCH_MAX_M) / (REACT_SLIDE_REACH_M - REACT_STRETCH_MAX_M), 0, 1);
  return clamp(0.62 + skill * 0.36 - far * 0.22, 0.4, 0.95);
}

/**
 * v12.55 nobody watches a pass roll past: an opponent the ball will pass within a slide's reach, once
 * he has read it, goes to ground (or sticks a leg out, or takes a quick step across) toward where it
 * will be. The body moves at a real pace; whether he touches it is the ordinary interception contact
 * (`tryInterceptPassInFlight`), and a slide that misses leaves him on the floor for a beat.
 */
export function stepReactiveLungesAtPass(state: PitchSimState, dt: number): void {
  const ball = state.ball;
  const passerTeam = ball.lastTouchTeamIsHome;
  if (passerTeam === null || ball.ownerIdx !== null) return;
  const defIsHome = !passerTeam;
  const defenders = defIsHome ? state.homeAgents : state.awayAgents;
  const path = ball.flightPath;
  const pathN = path ? Math.floor(path.length / 3) : 0;
  const nowIdx = Math.round(ball.flightElapsed * 60);
  for (let i = 1; i < defenders.length; i += 1) {
    const d = defenders[i];
    if (d.sentOff) continue;
    if ((d.reactLungeUntil ?? -1) > state.simTime && d.reactLungeX !== undefined && d.reactLungeY !== undefined) {
      const sliding = d.spriteAction === 'slide_tackle';
      applyContactLunge(
        d,
        d.reactLungeX,
        d.reactLungeY,
        (sliding ? REACT_SLIDE_SPEED_MS : REACT_STRETCH_SPEED_MS) / PITCH_LENGTH_M,
        dt,
      );
      continue;
    }
    if (pathN < 2) continue;
    const bit = 1 << agentFlatIndex(defIsHome, i);
    if (((ball.reactTriedMask ?? 0) & bit) !== 0 || (ball.interceptTriedMask & bit) !== 0) continue;
    if (d.wrongFootedTimer > 0 || d.touchCooldown > 0.3) continue;
    if (ball.flightElapsed < resolveReactLungeDelaySec(d)) continue;
    // where the ball comes nearest him within his look ahead (low enough for a foot)
    let bestGap = 999;
    let bestT = 0;
    let bx = 0;
    let by = 0;
    const lastIdx = Math.min(pathN - 1, nowIdx + Math.round(REACT_LOOKAHEAD_SEC * 60));
    for (let k = nowIdx + 1; k <= lastIdx; k += 1) {
      const z = path[k * 3 + 2];
      if (z > INTERCEPT_MAX_Z) continue;
      const px = path[k * 3];
      const py = path[k * 3 + 1];
      const gap = meterDist(px - d.x, py - d.y);
      if (gap < bestGap) {
        bestGap = gap;
        bestT = (k - nowIdx) / 60;
        bx = px;
        by = py;
      }
    }
    if (bestGap <= STRETCH_REACH_M || bestGap > REACT_SLIDE_REACH_M) continue;
    // a slide only goes for a ball he can get his body to in time (from here, at a slide's pace)
    const slide = bestGap > REACT_STRETCH_MAX_M;
    const speed = slide ? REACT_SLIDE_SPEED_MS : REACT_STRETCH_SPEED_MS;
    const need = bestGap - STRETCH_REACH_M * 0.85;
    if (need / speed > bestT + 0.04) continue;
    ball.reactTriedMask = (ball.reactTriedMask ?? 0) | bit;
    if (nextSimRng(state) >= resolveReactLungeCommitChance(d, bestGap)) continue;
    const tx = d.x + (bx - d.x) * (need / bestGap);
    const ty = d.y + (by - d.y) * (need / bestGap);
    d.reactLungeX = tx;
    d.reactLungeY = ty;
    d.reactLungeUntil = state.simTime + Math.min(0.34, bestT + 0.08);
    d.vx = 0;
    d.vy = 0;
    d.wrongFootedTimer = Math.max(d.wrongFootedTimer, slide ? REACT_SLIDE_RECOVER_SEC : REACT_STRETCH_RECOVER_SEC);
    // v12.56 a ball going across in front of him (not at him): the quick side lunge, the toe out to it
    const bvM = meterDist(ball.vx, ball.vy);
    const toM = meterDist(tx - d.x, ty - d.y);
    const acrossHim =
      !slide &&
      bvM > 0.5 &&
      toM > 0.05 &&
      Math.abs((ball.vx * PITCH_LENGTH_M * (tx - d.x) * PITCH_LENGTH_M + ball.vy * PITCH_WIDTH_M * (ty - d.y) * PITCH_WIDTH_M) / (bvM * toM)) <=
        LATERAL_REACT_MAX_COS;
    if (acrossHim) {
      const face = Math.atan2(ty - d.y, tx - d.x);
      d.heading = face;
      d.facingAngle = face;
      if (Math.abs(Math.cos(face)) > 0.309) d.facingRight = Math.cos(face) > 0;
      setAgentPose(d, 'lateral_stretch_reach', 0.3, 'none');
      d.spriteAnimTimer = 0;
    } else {
      setAgentPose(d, slide ? 'slide_tackle' : 'pass_sliding_save', slide ? 0.5 : 0.3, slide ? 'duel_spark' : 'none');
    }
    if (slide) state.stats.reactSlides = (state.stats.reactSlides ?? 0) + 1;
    else state.stats.reactStretches = (state.stats.reactStretches ?? 0) + 1;
  }
}

function tryInterceptPassInFlight(
  state: PitchSimState,
  resolveReceiverDelay?: ReceiverDelayResolver,
): boolean {
  const ball = state.ball;
  const passerTeam = ball.lastTouchTeamIsHome;
  if (passerTeam === null) return false;
  const defIsHome = !passerTeam;
  const defenders = defIsHome ? state.homeAgents : state.awayAgents;
  let best: PlayerAgentState | null = null;
  let bestD = 999;
  for (let i = 0; i < defenders.length; i += 1) {
    const bit = 1 << agentFlatIndex(defIsHome, i);
    if (defenders[i].sentOff) continue;
    // v12.52 metres, swept over this step: his foot / body has to really be on the ball's path
    const d = sweptBodyGapM(defenders[i], ball.prevX, ball.prevY, ball.x, ball.y);
    // One foot attempt per defender; a ball that then runs into his BODY still hits it
    if ((ball.interceptTriedMask & bit) !== 0 && d > BODY_CONTACT_REACH_M) continue;
    // A stretched foot / shin reaches a low ball (the keeper's hands a little further); a body head-on only
    const reach =
      ball.z < INTERCEPT_MAX_Z ? (i === 0 ? GK_HANDS_REACH_M : STRETCH_REACH_M) : BODY_CONTACT_REACH_M;
    if (d <= reach && d < bestD) {
      bestD = d;
      best = defenders[i];
    }
  }
  if (!best) return false;
  ball.interceptTriedMask |= 1 << agentFlatIndex(defIsHome, best.slotIndex);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const winChance = resolveInterceptContactChance(best, ballSpeed);
  const roll = nextSimRng(state);
  // v12.35: a ball running straight into his body always hits it (trap or deflection)
  const bodyHit = bestD <= BODY_CONTACT_REACH_M;
  if (!bodyHit && roll >= winChance + 0.18) {
    // Ball beats the outstretched foot: no touch, the flight continues
    return false;
  }
  const prevTeam = passerTeam;
  const incomingVx = ball.vx;
  const incomingVy = ball.vy;
  state.stats.interceptions += 1;
  state.stats.contactInterceptions += 1;
  if (roll < winChance) {
    // Clean interception on the defender's foot
    setAgentPose(best, 'slide_tackle', 0.22, 'duel_spark');
    dressTackleBody(state, best, null, true);
    ball.passTargetTeamIsHome = defIsHome;
    ball.passTargetIdx = best.slotIndex;
    completePassReception(
      state,
      best,
      defIsHome,
      prevTeam,
      null,
      incomingVx,
      incomingVy,
      resolveReceiverDelay,
    );
    return true;
  }
  // Partial contact: the pass is deflected loose off his foot (real velocity, last touch = defender)
  setAgentPose(best, 'slide_tackle', 0.2, 'duel_spark');
  dressTackleBody(state, best, null, false);
  const keepPace = 0.45;
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.flightType = 'loose';
  ball.flightProgress = 1;
  ball.passTargetTeamIsHome = null;
  ball.passTargetIdx = null;
  ball.passPattern = null;
  ball.receptionWindow = 0;
  ball.flightPath = [];
  // v12.58 a stretched foot that only gets a piece of a fast pass is a deflection (Law 11.2)
  recordBallTouch(ball, defIsHome, best.slotIndex, 'deflection');
  const side = nextSimRng(state) < 0.5 ? -1 : 1;
  ball.vx = incomingVx * keepPace - incomingVy * 0.35 * side + best.vx * 0.3;
  ball.vy = incomingVy * keepPace + incomingVx * 0.35 * side + best.vy * 0.3;
  ball.vz = ball.z > 0.02 ? Math.min(0, ball.vz) : 0;
  ball.spinZ = 0;
  ball.trail = [];
  return true;
}

/** v12.33 50:50: receiver and an opponent both within this of an arriving ball start a duel. */
export const CONTESTED_DUEL_RADIUS = 0.048;
export const CONTESTED_DUEL_MIN_SEC = 0.36;
export const CONTESTED_DUEL_MAX_SEC = 0.5;
/** v12.35: inside a 50:50 the ball is only moved by a foot that reaches it, one short poke at a time. */
export const CONTESTED_TOUCH_REACH = 0.02;
export const CONTESTED_TOUCH_INTERVAL_SEC = 0.1;
export const CONTESTED_TOUCH_IMPULSE_MIN = 0.05;
export const CONTESTED_TOUCH_IMPULSE_MAX = 0.1;
/** A spark / dust burst / impact ring every 0.10s while the two bodies battle for the ball. */
export const CONTESTED_DUEL_SPARK_SEC = 0.1;
/** v12.84 a duel's impact ring re-arms only once the last one has faded below this (no 8~10 Hz strobe). */
export const DUEL_RING_REARM_ALPHA = 0.3;
/** v12.53 a ball running away from a scrum faster than this (m/s, above a full sprint) was struck through it. */
export const CONTESTED_ESCAPE_SPEED_MS = 12;
const HEIGHT_AERIAL_BONUS: Readonly<Record<'S' | 'M' | 'L', number>> = { S: -5, M: 0, L: 6 };

/**
 * v12.33 50:50 win chance for the intended receiver. Ground: (phy + dri) vs (phy + def); air:
 * aer + phy + body height. Both add arrival (who is closer to the ball) and remaining stamina.
 */
export function resolveFiftyFiftyWinChance(
  receiver: PlayerAgentState,
  rival: PlayerAgentState,
  aerial: boolean,
  receiverDist: number,
  rivalDist: number,
): number {
  const ra = receiver.profile.attrs;
  const va = rival.profile.attrs;
  const rcvSkill = aerial
    ? ra.aer * 0.62 + ra.phy * 0.26 + HEIGHT_AERIAL_BONUS[receiver.profile.heightTier ?? 'M']
    : ra.phy * 0.5 + ra.dri * 0.5;
  const rivSkill = aerial
    ? va.aer * 0.62 + va.phy * 0.26 + HEIGHT_AERIAL_BONUS[rival.profile.heightTier ?? 'M']
    : va.phy * 0.5 + va.def * 0.5;
  const arrival = (rivalDist - receiverDist) * 260;
  const stamina = (receiver.staminaPct - rival.staminaPct) * 0.08;
  return clamp(0.55 + (rcvSkill - rivSkill + arrival + stamina) * 0.014, 0.18, 0.85);
}

/**
 * The intended receiver and the nearest opponent are both at the arriving ball: instead of a
 * one-frame winner, a 0.36-0.50s shoulder (or header) duel starts with the ball loose between them.
 */
export function tryStartContestedBallDuel(
  state: PitchSimState,
  receiver: PlayerAgentState,
  receiverIsHome: boolean,
  prevTeam: boolean,
  incomingVz: number,
  /** v12.37 long goal kick: the target man and his marker meet the dropping ball a little earlier */
  duelRadius: number = CONTESTED_DUEL_RADIUS,
): boolean {
  const ball = state.ball;
  const rcvDist = Math.hypot(receiver.x - ball.x, receiver.y - ball.y);
  if (rcvDist > duelRadius) return false;
  const opponents = receiverIsHome ? state.awayAgents : state.homeAgents;
  let rival: PlayerAgentState | null = null;
  let rivalD = duelRadius;
  for (let i = 1; i < opponents.length; i += 1) {
    if (opponents[i].sentOff) continue; // v12.51 walking off after a red card
    const d = Math.hypot(opponents[i].x - ball.x, opponents[i].y - ball.y);
    if (d <= rivalD) {
      rivalD = d;
      rival = opponents[i];
    }
  }
  if (!rival) return false;
  const aerial = ball.z > 0.05 || incomingVz < -0.05 || ball.flightType === 'cross';
  const winChance = resolveFiftyFiftyWinChance(receiver, rival, aerial, rcvDist, rivalD);
  state.activeDuel = {
    carrierIsHome: receiverIsHome,
    carrierIdx: receiver.slotIndex,
    defenderIdx: rival.slotIndex,
    timer: 0,
    duration: CONTESTED_DUEL_MIN_SEC + nextSimRng(state) * (CONTESTED_DUEL_MAX_SEC - CONTESTED_DUEL_MIN_SEC),
    carrierWins: nextSimRng(state) < winChance,
    sparkCooldown: 0,
    contested: true,
    aerial,
    contestedBallX: ball.x,
    contestedBallY: ball.y,
    contestedBallZ: Math.max(aerial ? 0.1 : 0, ball.z),
    contestedPrevTeamIsHome: prevTeam,
  };
  state.stats.contestedReceptions += 1;
  state.stats.contestedBallDuels += 1;
  const pose: PitchSpriteAction = aerial ? 'header_jump' : 'duel_clash';
  // v12.37: the header duel under a long goal kick lands with a header shock
  const lk = state.longKickDuel;
  const longKickHeader = aerial && lk !== null && !lk.engaged;
  if (lk && longKickHeader) {
    lk.engaged = true;
    lk.ttl = Math.min(lk.ttl, CONTESTED_DUEL_MAX_SEC + 0.4);
    state.stats.longKickAerialDuels += 1;
  }
  const duelFx: PitchFxCueId = longKickHeader ? 'header_shock' : 'duel_spark';
  setAgentPose(receiver, pose, CONTESTED_DUEL_MAX_SEC, duelFx);
  setAgentPose(rival, pose, CONTESTED_DUEL_MAX_SEC, duelFx);
  // The ball is nobody's while they fight for it
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.flightType = 'loose';
  ball.flightProgress = 1;
  ball.receptionWindow = 0;
  ball.passPattern = null;
  ball.fxCue = 'none';
  ball.flightPath = [];
  // Both bodies get something on it: the pace dies but the ball stays a free body between them
  ball.vx *= 0.3;
  ball.vy *= 0.3;
  ball.vz = aerial ? Math.max(ball.vz, 0.3) : 0;
  ball.touchTimer = 0;
  ball.trail = [];
  return true;
}

/** Steps a live 50:50 (called from the ball integrator so it owns the ball while it runs). */
function stepContestedBallDuel(
  state: PitchSimState,
  dt: number,
  resolveReceiverDelay?: ReceiverDelayResolver,
): void {
  const duel = state.activeDuel;
  if (!duel) return;
  const ball = state.ball;
  const rcv = (duel.carrierIsHome ? state.homeAgents : state.awayAgents)[duel.carrierIdx];
  const riv = (duel.carrierIsHome ? state.awayAgents : state.homeAgents)[duel.defenderIdx];
  if (!rcv || !riv) {
    state.activeDuel = null;
    return;
  }
  duel.timer += dt;
  duel.sparkCooldown -= dt;
  const bx0 = ball.x;
  const by0 = ball.y;

  // Bodies close in shoulder to shoulder over the ball
  let ux = riv.x - rcv.x;
  let uy = riv.y - rcv.y;
  const un = Math.hypot(ux, uy);
  if (un < 1e-5) {
    ux = duel.carrierIsHome ? 1 : -1;
    uy = 0;
  } else {
    ux /= un;
    uy /= un;
  }
  const k = Math.min(1, dt * 12);
  for (const [ag, sgn] of [
    [rcv, -1],
    [riv, 1],
  ] as const) {
    ag.prevX = ag.x;
    ag.prevY = ag.y;
    // v12.35: they close on the ball at their own running pace (never faster than a full sprint)
    const gx = bx0 + sgn * ux * 0.011 - ag.x;
    const gy = by0 + sgn * uy * 0.011 - ag.y;
    const gd = Math.hypot(gx, gy);
    const stepLen = Math.min(gd * k, Math.max(0.08, ag.profile.baseMaxSpeed) * 1.1 * dt);
    if (gd > 1e-6) {
      // v12.38: a man who has just taken a throw-in / corner from the apron comes in without a snap
      commitAgentPosition(ag, ag.x + (gx / gd) * stepLen, ag.y + (gy / gd) * stepLen, false);
    }
    ag.vx = (ag.x - ag.prevX) / Math.max(1e-4, dt);
    ag.vy = (ag.y - ag.prevY) / Math.max(1e-4, dt);
    ag.heading = Math.atan2(-sgn * uy, -sgn * ux);
    ag.facingAngle = ag.heading;
    if (Math.abs(Math.cos(ag.facingAngle)) > 0.25) ag.facingRight = Math.cos(ag.facingAngle) > 0;
    if (!duel.aerial) setAgentPose(ag, 'duel_clash', 0.12, 'duel_spark');
  }

  // v12.53 how far each body is from the ball before it moves this step (is it running away from both?)
  const rcvGap0 = bodyGapM(rcv, ball.x, ball.y);
  const rivGap0 = bodyGapM(riv, ball.x, ball.y);
  // v12.35: the ball is a loose rigid body inside the scrum. It rolls on the grass (or drops under
  // gravity) and only changes course when a foot / forehead really reaches it: a short poke each time.
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.prevZ = ball.z;
  const kin: BallStepKinematics = { x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy, vz: ball.vz };
  let left = dt;
  while (left > 1e-9) {
    const h = Math.min(SUBSTEP_DT, left);
    stepFreeBallSubstep(kin, h, 0);
    left -= h;
  }
  // v12.52 no invisible wall inside a scrum either: a ball squeezed over the line is out
  ball.x = clamp(kin.x, -0.03, 1.03);
  ball.y = clamp(kin.y, -0.03, 1.03);
  ball.z = kin.z;
  ball.vx = kin.vx;
  ball.vy = kin.vy;
  ball.vz = kin.vz;
  ball.touchTimer += dt;
  // v12.53 a ball struck clean through the scrum is nobody's: running away from both bodies faster
  // than either can follow and out of a slide, the duel is over and the ball rolls on loose (two men
  // closing on a dropping ball from a few metres are still a duel)
  const rcvGap1 = bodyGapM(rcv, ball.x, ball.y);
  const rivGap1 = bodyGapM(riv, ball.x, ball.y);
  if (
    meterSpeed(ball.vx, ball.vy) > CONTESTED_ESCAPE_SPEED_MS &&
    Math.min(rcvGap1, rivGap1) > SLIDE_REACH_M &&
    rcvGap1 > rcvGap0 &&
    rivGap1 > rivGap0
  ) {
    state.activeDuel = null;
    ball.ownerTeamIsHome = null;
    ball.ownerIdx = null;
    ball.flightType = 'loose';
    return;
  }
  if (ball.touchTimer >= CONTESTED_TOUCH_INTERVAL_SEC) {
    const dRcv = Math.hypot(rcv.x - ball.x, rcv.y - ball.y);
    const dRiv = Math.hypot(riv.x - ball.x, riv.y - ball.y);
    // The eventual winner gets to the ball a shade quicker (his touches are the firmer ones)
    const rcvFirst = dRcv - (duel.carrierWins ? 0.004 : 0) <= dRiv - (duel.carrierWins ? 0 : 0.004);
    const toucher = rcvFirst ? rcv : riv;
    const other = rcvFirst ? riv : rcv;
    const reach = Math.min(dRcv, dRiv);
    const headHigh = duel.aerial && ball.z > 0.05;
    if (reach <= CONTESTED_TOUCH_REACH && (headHigh ? ball.z <= 0.2 : ball.z < 0.05)) {
      // Poke it away from the rival, across his own body
      let ax = ball.x - other.x;
      let ay = ball.y - other.y;
      const an = Math.hypot(ax, ay);
      if (an < 1e-5) {
        ax = -ux;
        ay = -uy;
      } else {
        ax /= an;
        ay /= an;
      }
      // Alternate the side of the poke touch by touch (deterministic, no wave)
      const sideSign = (Math.floor(duel.timer / CONTESTED_TOUCH_INTERVAL_SEC) + toucher.slotIndex) % 2 === 0 ? 1 : -1;
      const winnerTouch = (toucher === rcv) === duel.carrierWins;
      const power = winnerTouch ? CONTESTED_TOUCH_IMPULSE_MAX : CONTESTED_TOUCH_IMPULSE_MIN;
      ball.vx = (ax * 0.55 - ay * 0.83 * sideSign) * power + toucher.vx * 0.25;
      ball.vy = (ay * 0.55 + ax * 0.83 * sideSign) * power + toucher.vy * 0.25;
      if (headHigh) ball.vz = 0.42;
      ball.touchTimer = 0;
      recordBallTouch(ball, toucher.isHome, toucher.slotIndex);
    }
  }
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.flightType = 'loose';

  if (duel.sparkCooldown <= 0) {
    duel.sparkCooldown = CONTESTED_DUEL_SPARK_SEC;
    state.stats.duelSparkTicks += 1;
    if (!state.impactRing || state.impactRing.alpha < DUEL_RING_REARM_ALPHA) state.impactRing = {
      x: ball.x,
      y: ball.y,
      alpha: 0.82,
      color: duel.aerial ? '#f8fafc' : '#fbbf24',
    };
  }

  if (duel.timer < duel.duration) return;

  // Resolution: the loser is knocked off the ball, the winner takes it (or slides in and wins it)
  const winner = duel.carrierWins ? rcv : riv;
  const loser = duel.carrierWins ? riv : rcv;
  const prevTeam = duel.contestedPrevTeamIsHome ?? ball.lastTouchTeamIsHome;
  const aerial = duel.aerial === true;
  state.activeDuel = null;
  // v12.53 the winner only takes (or heads on) a ball his body can reach; out of a slide it stays loose
  if (bodyGapM(winner, ball.x, ball.y) > SLIDE_REACH_M) {
    // v12.54 a long goal kick that drops out of both men's reach after the aerial duel is still the
    // second ball the midfield fights for
    if (aerial && state.longKickDuel && state.longKickDuel.engaged) {
      state.longKickDuel = null;
      state.stats.longKickSecondBalls += 1;
    }
    return;
  }
  let kx = loser.x - winner.x;
  let ky = loser.y - winner.y;
  const kn = Math.hypot(kx, ky);
  if (kn < 1e-5) {
    kx = winner.isHome ? -1 : 1;
    ky = 0;
  } else {
    kx /= kn;
    ky /= kn;
  }
  // v12.52 in metres: the loser staggers off (~2.5 m/s), not the old pitch-unit 17 m/s shove
  loser.vx = (kx * DUEL_LOSER_KNOCK_MS) / PITCH_LENGTH_M;
  loser.vy = (ky * DUEL_LOSER_KNOCK_MS) / PITCH_WIDTH_M;
  loser.touchCooldown = Math.max(loser.touchCooldown, 0.55);
  state.impactRing = { x: ball.x, y: ball.y, alpha: 1, color: '#fde047' };
  if (duel.carrierWins) state.stats.contestedDuelReceiverWins += 1;
  if (winner.isHome) state.stats.duelWinsHome += 1;
  else state.stats.duelWinsAway += 1;
  if (!duel.carrierWins && !aerial) {
    // The defender who wins a ground 50:50 often goes to ground to poke it away -> quick counter
    const slideChance = clamp(0.25 + (riv.profile.attrs.def - 70) * 0.012, 0.15, 0.6);
    if (nextSimRng(state) < slideChance) {
      setAgentPose(riv, 'slide_tackle', 0.3, 'duel_spark');
      dressTackleBody(state, riv, loser, false);
    }
  }
  // v12.37 long goal kick: nobody brings a 60m ball down under a challenge. The winner of the aerial
  // duel heads it on (a real touch from his forehead) and both sides fight for the second ball.
  if (aerial && state.longKickDuel && state.longKickDuel.engaged) {
    state.longKickDuel = null;
    const fwd = winner.isHome ? 1 : -1;
    // Knocked on up the pitch, a little to either side (plain direction vector, never a wave)
    const side = (nextSimRng(state) - 0.5) * 1.4;
    const dirLen = Math.hypot(1, side);
    const power = lerp(LONG_KICK_HEADER_MIN_SPEED, LONG_KICK_HEADER_MAX_SPEED, nextSimRng(state));
    ball.ownerTeamIsHome = null;
    ball.ownerIdx = null;
    ball.flightType = 'loose';
    ball.passTargetTeamIsHome = null;
    ball.passTargetIdx = null;
    ball.vx = (fwd / dirLen) * power;
    ball.vy = (side / dirLen) * power;
    ball.vz = Math.max(ball.vz, 0.55);
    ball.touchTimer = 0;
    recordBallTouch(ball, winner.isHome, winner.slotIndex);
    setAgentPose(winner, 'header_jump', 0.32, 'header_shock');
    dressDefensiveHeader(state, winner);
    winner.touchCooldown = Math.max(winner.touchCooldown, 0.3);
    state.possessionIsHome = winner.isHome;
    state.stats.longKickSecondBalls += 1;
    return;
  }
  ball.passTargetTeamIsHome = winner.isHome;
  ball.passTargetIdx = winner.slotIndex;
  // The winner's touch takes the ball with him (cushioned toward his own feet, no snap)
  const toWinX = winner.x - ball.x;
  const toWinY = winner.y - ball.y;
  completePassReception(state, winner, winner.isHome, prevTeam, null, toWinX * 6, toWinY * 6, resolveReceiverDelay);
  // The 50:50 winner's side owns the next phase even when the last touch was already theirs
  state.possessionIsHome = winner.isHome;
  if (winner.isHome !== prevTeam) {
    state.stats.interceptions += 1;
    state.stats.contactInterceptions += 1;
    if (prevTeam) state.homeGegenpressTimer = resolveCounterPressWindowSec(state.homeDoctrine);
    else state.awayGegenpressTimer = resolveCounterPressWindowSec(state.awayDoctrine);
  }
}

/** v12.47 shot catch picture: a ball this far off his body is a diving catch, this low a scoop. */
export const GK_CATCH_DIVE_GAP = 0.014;
export const GK_CATCH_LOW_Z = 0.06;
/** v12.58 a shot met by an outfield body above this height is blocked side-on (block_lunge), lower slid at. */
export const BLOCK_LUNGE_MIN_Z = 0.035;

/**
 * A shot arriving at the keeper (dive) or at a blocker's body: contact save / block at the real contact
 * point. Keeper catches or parries wide, a blocker deflects it loose. The impact ring is lit on contact.
 */
function resolveShotBodyContact(
  state: PitchSimState,
  body: PlayerAgentState,
  bodyIsHome: boolean,
  incomingVx: number,
  incomingVy: number,
  resolveReceiverDelay?: ReceiverDelayResolver,
): void {
  const ball = state.ball;
  const isKeeper = body.slotIndex === 0;
  state.impactRing = {
    x: ball.x,
    y: ball.y,
    alpha: 1.0,
    color: isKeeper ? '#38bdf8' : '#fbbf24',
  };
  if (isKeeper) {
    state.stats.gkContactSaves += 1;
    // v12.78 the save is the movement he is already in: a dive at its full stretch, the set behind the
    // ball at the height it came - never a fresh dive starting from its crouch once the ball is gone
    const reachGap = Math.abs(ball.y - body.y) + Math.abs(ball.x - body.x) * 0.5;
    const bodySet = GK_BODY_SAVE_POSES.has(body.spriteAction) ? body.spriteAction : null;
    const running = body.spriteAction === 'gk_dive';
    // set behind it, a ball a stride off is still taken in that set (the gloves go out to it)
    const stretched =
      body.spriteAction === 'gk_dive' || reachGap > GK_CATCH_DIVE_GAP * (bodySet !== null ? 2 : 1);
    const side = body.gkDiveSide || resolveKeeperDiveSide(body.y, ball.y);
    const speed = Math.hypot(incomingVx, incomingVy);
    const catchChance = resolveKeeperCatchChance(body, speed);
    if (nextSimRng(state) < catchChance) {
      // v12.47 the catch is held in the hands: low = scoop, at the body = catch, a stretch = the dive
      // (he lands with it and scans, gk_hold_scan, before the distribution). v12.58 the stretch is the
      // full diving catch: he throws himself at it and lands clutching it
      const pose: PitchSpriteAction = stretched
        ? 'gk_dive_catch'
        : (bodySet ?? (ball.z <= GK_CATCH_LOW_Z ? 'gk_low_scoop_collect' : ball.z >= GK_SAVE_HIGH_Z ? 'gk_high_claim' : 'gk_mid_catch'));
      if (pose === 'gk_dive_catch') state.stats.gkDiveCatches = (state.stats.gkDiveCatches ?? 0) + 1;
      catchBallInKeeperHands(
        state,
        body,
        bodyIsHome,
        pose,
        pose === 'gk_dive_catch' ? 0.5 : pose === 'gk_low_scoop_collect' ? 0.44 : 0.33,
        resolveReceiverDelay,
      );
      if (pose === 'gk_dive_catch') {
        body.gkDiveSide = side;
        if (body.gkDiveZ === undefined || !running) body.gkDiveZ = ball.z;
      }
      ball.vx = body.vx;
      ball.vy = body.vy;
      return;
    }
    const parryPose: PitchSpriteAction = stretched
      ? 'gk_dive'
      : (bodySet ?? (ball.z >= GK_SAVE_HIGH_Z ? 'gk_punch_clear' : ball.z <= GK_CATCH_LOW_Z ? 'gk_low_collapse_save' : 'gk_mid_catch'));
    applyKeeperSaveContactPose(body, parryPose, parryPose === 'gk_dive' ? 0.4 : 0.34);
    // v12.85 the parry's own hands: the fingertips round the post, the strong hands, the reflex
    dressKeeperSave(state, body, parryPose, incomingVx, incomingVy);
    if (parryPose === 'gk_dive') {
      body.gkDiveSide = side;
      if (!running) body.gkDiveZ = ball.z;
    }
  } else {
    state.stats.shotBlocksOnContact += 1;
    // v12.58 a body thrown in front of it: a low shot is met with the slide, anything off the turf with
    // the side-on block (arms behind the back)
    setAgentPose(body, ball.z > BLOCK_LUNGE_MIN_Z ? 'block_lunge' : 'slide_tackle', ball.z > BLOCK_LUNGE_MIN_Z ? 0.34 : 0.26, 'duel_spark');
    dressShotBlock(state, body);
  }
  // Parry / block: the ball squirts away from the contact point (wide of goal, back into play)
  const outSide = ball.y < 0.5 ? -1 : 1;
  const back = body.isHome ? 1 : -1;
  ball.ownerTeamIsHome = null;
  ball.ownerIdx = null;
  ball.flightType = 'loose';
  ball.flightProgress = 1;
  ball.shotStyle = null;
  ball.passTargetTeamIsHome = null;
  ball.passTargetIdx = null;
  ball.passPattern = null;
  ball.receptionWindow = 0;
  ball.flightPath = [];
  // v12.58 Law 11.2: the keeper's parry is a deliberate save, a body in the way a deflection - neither
  // puts a man who was offside at the shot back onside
  recordBallTouch(ball, bodyIsHome, body.slotIndex, isKeeper ? 'save' : 'deflection');
  // A sure-handed keeper palms it wider (han), a shaky one spills it back toward the box
  const hanWide = isKeeper ? clamp(((body.profile.attrs.gk?.han ?? 72) - 60) / 35, 0, 1) * 0.06 : 0;
  ball.vx = back * (0.14 + nextSimRng(state) * 0.08);
  ball.vy = outSide * (0.09 + hanWide + nextSimRng(state) * 0.1);
  ball.vz = isKeeper ? 0.35 : 0.2;
  ball.spinZ = 0;
  ball.spinY = 0;
  ball.wobbleAmp = 0;
  ball.trail = [];
  // v12.54 a high ball right on his line is not palmed back into the box: he tips it over the bar
  if (isKeeper) tryKeeperTipOverBar(state, body, bodyIsHome, incomingVy);
}

/** v12.54 tip over the bar: a ball this high (z 0.26+) this close to his own line (5 m) between the posts. */
export const GK_TIP_OVER_MIN_Z = 0.26;
export const GK_TIP_OVER_MAX_DEPTH = 0.05;
export const GK_TIP_OVER_MAX_Y_OFFSET = 0.11;
export const GK_TIP_OVER_VZ = 1.0;
/** The fingertips send it up and back so it crosses the line about at the top of its rise. */
export const GK_TIP_OVER_CROSS_SEC = 0.34;

/**
 * v12.54 the fingertip save over the bar (open play only: the Director's saves keep their own parry).
 * The ball goes up at 1.0 and back toward the line so it crosses near its apex, z0 + 0.19 > the bar
 * (0.38): over the bar and out, a corner. true = he tipped it.
 */
export function tryKeeperTipOverBar(state: PitchSimState, body: PlayerAgentState, bodyIsHome: boolean, incomingVy: number): boolean {
  const ball = state.ball;
  if (!isLiveOpenPlay(state)) return false;
  if (ball.z < GK_TIP_OVER_MIN_Z || ball.z > GK_DIVE_REACH_MAX_Z) return false;
  if (getAttackDepth(bodyIsHome, ball.x) > GK_TIP_OVER_MAX_DEPTH) return false;
  if (Math.abs(ball.y - 0.5) > GK_TIP_OVER_MAX_Y_OFFSET) return false;
  const lineX = bodyIsHome ? GOAL_LINE_MIN_X : GOAL_LINE_MAX_X;
  const toLine = lineX - ball.x;
  const towardLine = bodyIsHome ? -1 : 1;
  if (toLine * towardLine <= 0) return false;
  ball.vx = towardLine * Math.max(0.03, Math.abs(toLine) / GK_TIP_OVER_CROSS_SEC);
  ball.vy = incomingVy * 0.12;
  ball.vz = GK_TIP_OVER_VZ;
  setAgentPose(body, 'gk_tip_over_bar', 0.5, 'none');
  state.stats.gkTipOvers = (state.stats.gkTipOvers ?? 0) + 1;
  return true;
}

// ============================================================================
// Craig Reynolds Steering v2: Anti-Swarm 22-Player Separation + 18-State Actions
// ============================================================================

const IP_TEAM_SEP_RADIUS = 0.086;
const OOP_TEAM_SEP_RADIUS = 0.056;
/** v12.32: inside a penalty box team-mates keep at least this much room (no goalmouth pile-up). */
export const BOX_TEAM_SEP_RADIUS = 0.064;

/**
 * v12.50 locomotion in metres (sim seconds; 1x plays about x1.2 real time). Paces for the gait cues
 * below are x-equivalent normalized speeds (m/s / 105): walk < 2.4 m/s, jog 2.4-5.7, run 5.7-8.1,
 * sprint above 8.1 (v12.52 every pace about 10% up).
 */
// v12.54 quicker tempo: jog 4.0 -> 4.6, run 7.0 -> 8.0, brake-in radius 4.5 -> 3.1 m, cap 14.4 -> 15.8
export const LOCO_JOG_MS = 4.6;
export const LOCO_RUN_MS = 8.0;
/** A spot this many seconds away at its distance is run to even without urgency. */
export const LOCO_ARRIVE_COMFORT_SEC = 1.2;
export const LOCO_SLOW_RADIUS_M = 3.1;
export const LOCO_ARRIVE_EPS_M = 0.25;
/** v12.50 share of the full brake a player plans to use when he pulls up on a spot. */
export const LOCO_ARRIVE_BRAKE_SHARE = 0.5;
/** Nobody runs faster than this (the fastest winger flat out; a boost adds at most LOCO_BOOST_OVER_TOP_MAX). */
export const LOCO_ABS_MAX_SPEED_MS = 15.8;
/**
 * v12.52 a boost (a highlight run, a recovery sprint) lifts a man at most this far over HIS OWN top
 * speed: the quick one stays quicker in every scene (no shared ceiling that every boosted run hits).
 */
export const LOCO_BOOST_OVER_TOP_MAX = 1.15;
/**
 * v12.50 a skill move's body follows its authored path no faster than this (a sharp burst off the
 * ball, a touch above a flat-out sprint). The paths were drawn in pitch units and their eased exits
 * asked for up to ~60 m/s; the touches still aim at the authored points, so a body that falls a step
 * behind simply runs onto its own knock-on.
 */
export const SKILL_ACTOR_MAX_SPEED_MS = 16.2;
/**
 * v12.69 the body follows the authored path no faster than HIS OWN top speed times this (a quick
 * winger's move is quicker than a centre-back's; no surge past his legs followed by a brake).
 */
export const SKILL_ACTOR_OWN_TOP_MARGIN = 1.0;
/** v12.69 after beating his man he runs on with his exit pace for this long (s) ... */
export const SKILL_EXIT_BURST_SEC = 1.4;
/** ... fading it on a smooth curve to this share of it as the burst ends (never a step). */
export const SKILL_EXIT_BURST_END_KEEP = 0.9;
/** v12.69 a move that ends slow (a stop, a drag-back) still bursts away at least at this share of his top speed. */
export const SKILL_EXIT_MIN_TOP_SHARE = 0.72;
/** v12.69 the exit run is aimed this many seconds of his top pace ahead (clamped 6-15 m). */
export const SKILL_EXIT_AHEAD_SEC = 1.3;
/** v12.69 the last touch of a move that beat his man is knocked on this many seconds of his top pace further (1.2-2.6 m). */
export const SKILL_EXIT_KNOCK_SEC = 0.2;

/** v12.69 his own top speed in m/s (pace and legs; the same scale the steering uses). */
export function resolveAgentOwnTopSpeedMs(agent: PlayerAgentState): number {
  return agent.profile.baseMaxSpeed * 1.1 * PITCH_LENGTH_M * getStaminaKinematicFactor(agent.staminaPct);
}

/** v12.69 unit direction of a skill move's exit in metres (end minus start), leaning forward when it ends sideways. */
function resolveSkillExitDirM(move: ActiveSkillMoveState): { ux: number; uy: number } {
  const dir = move.isHome ? 1 : -1;
  let ux = (move.endX - move.startX) * PITCH_LENGTH_M;
  let uy = (move.endY - move.startY) * PITCH_WIDTH_M;
  const len = Math.hypot(ux, uy);
  if (len < 1e-6) return { ux: dir, uy: 0 };
  ux /= len;
  uy /= len;
  // a move that ends across or back still goes on toward goal: the forward share rises smoothly to 0.35
  const fwd = ux * dir;
  if (fwd < 0.35) {
    ux += (0.35 - fwd) * dir;
    const l2 = Math.hypot(ux, uy);
    ux /= l2;
    uy /= l2;
  }
  return { ux, uy };
}
/** v12.52 shoulder-duel / 50:50 exits in metres / s: the winner's drive away and the loser's stagger. */
export const DUEL_WINNER_BURST_MS = 7.5;
export const DUEL_LOSER_KNOCK_MS = 2.5;
export const LOCO_BRAKE_EXTRA = 0.6;
/** The old separation shoves were tuned in normalized pace; this keeps their real push. */
export const LOCO_LEGACY_PUSH_SCALE = 0.7;
export const LOCO_MOVING_MS = 0.6;
/** Running against the body's facing (a check-step) is capped at this pace until he has turned. */
export const LOCO_REVERSE_COS = -0.2;
export const LOCO_REVERSE_MAX_MS = 2.4;
/** A defender backpedals watching the ball up to this pace (held to the second); faster he turns. */
export const LOCO_BACKPEDAL_MAX_MS = 4.0;
export const LOCO_BACKPEDAL_HELD_MS = 4.6;
/** Standing (looking at the ball) below 2 m/s. */
export const LOCO_STILL_PACE = 2.0 / 105;
/** Screen depth: the broadcast camera shows the 68m width over 700px against 105m over 1500px. */
export const LOCO_SCREEN_DEPTH_RATIO = 700 / 1500;

/** v12.44 carrier gaits: ball knocked well ahead = knock-on sprint, ball at the feet at pace = dribble sprint. */
export const KNOCK_ON_SPRINT_MIN_SPEED = 7.2 / 105;
export const KNOCK_ON_SPRINT_MIN_DEMAND = 0.55;
export const KNOCK_ON_BALL_AHEAD = 0.017;
export const DRIBBLE_SPRINT_MIN_SPEED = 6.9 / 105;
export const DRIBBLE_SPRINT_MIN_DEMAND = 0.5;
/** v12.44 chase sprint: out-of-possession pressing / recovering run. */
export const CHASE_SPRINT_MIN_SPEED = 7.6 / 105;
export const CHASE_SPRINT_MIN_DEMAND = 0.5;
/** A sprint picture held by demand alone still needs real pace (never a sprint strip at walking speed). */
const SPRINT_GAIT_DEMAND_SPEED_FLOOR = 5.5 / 105;
/** v12.50 the off-ball sprint strip: from 8.1 m/s, or 6.1 m/s when the run is wanted flat out (v12.52 +10%). */
export const SPRINT_GAIT_MIN_SPEED = 8.1 / 105;
export const SPRINT_GAIT_DEMAND_MIN_SPEED = 6.1 / 105;
export const JOCKEY_MAX_SPEED = 4.2 / 105;
/** v12.54 the jockey stance: entered below 4.2 m/s, held to 4.6 m/s; any quicker and he runs. */
export const JOCKEY_GATE_MS = 4.2;
export const JOCKEY_HELD_MAX_MS = 4.6;
/** v12.54 ...and only square to the man: ball in front of him, no wider than this share of the depth (+1 m). */
export const JOCKEY_FACE_OFF_LAT_RATIO = 1.1;
/** v12.54 a carrier running down the side (lateral) / past him toward his goal at these paces is chased, not jockeyed. */
export const JOCKEY_RUNNER_WIDE_MS = 4.5;
export const JOCKEY_RUNNER_PAST_MS = 4.2;
/** v12.54 a jockeying man who has turned to run shows the chase from this pace. */
export const JOCKEY_TURN_CHASE_MIN_MS = 5.5;
/** v12.54 velocity matching: a tracked man moving at least this fast has his pace carried over. */
export const PURSUIT_MATCH_MIN_MS = 4.5;
export const PURSUIT_MATCH_SHARE = 0.96;
/** v12.54 the jostle sprint: both men at pace, side by side (shoulders within ~2.4 m), running the same way. */
export const JOSTLE_MIN_SPEED_MS = 5.5;
export const JOSTLE_BALL_RANGE_M = 2.6;
export const JOSTLE_SAME_WAY_COS = 0.72;

/** v12.54 a defender running with the carrier at pace, shoulder by shoulder (not behind, not in front). */
function isJostleAlongside(
  agent: PlayerAgentState,
  postSpeedM: number,
  runnerVxM: number,
  runnerVyM: number,
  ballPos: SimVec2,
  ballDistN: number,
): boolean {
  if (postSpeedM < JOSTLE_MIN_SPEED_MS || ballDistN > 0.05) return false;
  const runnerM = Math.hypot(runnerVxM, runnerVyM);
  if (runnerM < JOSTLE_MIN_SPEED_MS) return false;
  const myVxM = agent.vx * PITCH_LENGTH_M;
  const myVyM = agent.vy * PITCH_WIDTH_M;
  const sameWay = (myVxM * runnerVxM + myVyM * runnerVyM) / Math.max(1e-6, postSpeedM * runnerM);
  if (sameWay < JOSTLE_SAME_WAY_COS) return false;
  const dxM = (ballPos.x - agent.x) * PITCH_LENGTH_M;
  const dyM = (ballPos.y - agent.y) * PITCH_WIDTH_M;
  if (Math.hypot(dxM, dyM) > JOSTLE_BALL_RANGE_M) return false;
  // alongside: the gap is mostly across the run, not along it
  const alongM = Math.abs((dxM * runnerVxM + dyM * runnerVyM) / runnerM);
  return alongM <= 1.4;
}
export const CALL_FOR_BALL_MAX_SPEED = 3.2 / 105;
export const CARRIER_MOVING_MIN_SPEED = 1.0 / 105;
export const GK_JOG_MIN_SPEED = 2.4 / 105;
export const PLANT_CUT_ENTRY_SPEED = 5.5 / 105;
export const PLANT_CUT_MIN_SPEED = 1.8 / 105;
export const PLANT_CUT_MAX_SPEED = 7.0 / 105;
export const BURST_FROM_MAX_SPEED = 1.6 / 105;
export const BURST_MIN_SPEED = 1.9 / 105;

function isCarrierGait(a: PitchSpriteAction): boolean {
  return a === 'dribble_run' || a === 'dribble_sprint' || a === 'knock_on_sprint' || a === 'dribble_slow_stalk';
}

/**
 * v12.45 pace gaits (all distance-synced 1:1): walk_scan below 0.042 (held to 0.038 / 0.008), the
 * tempo stride 0.085..0.132 (held to 0.079), a defender's backpedal watching the ball, the
 * explosive stop-and-go and the plant-and-cut deceleration (each held for its own short beat).
 */
export const WALK_SCAN_MAX_SPEED = 2.4 / 105;
export const WALK_SCAN_HELD_MAX_SPEED = 2.7 / 105;
export const JOG_TO_WALK_SPEED = 2.2 / 105;
export const TEMPO_STRIDE_MIN_SPEED = 5.7 / 105;
export const TEMPO_STRIDE_HELD_MIN_SPEED = 5.3 / 105;
export const TEMPO_STRIDE_MAX_SPEED = 8.1 / 105;
export const DRIBBLE_STALK_MAX_SPEED = 3.0 / 105;
export const DRIBBLE_STALK_HELD_MAX_SPEED = 3.3 / 105;
export const BACKPEDAL_MIN_SPEED = 0.9 / 105;
export const BACKPEDAL_MAX_SPEED = 4.6 / 105;
export const STOP_AND_GO_HOLD_SEC = 0.34;
export const DECEL_PLANT_HOLD_SEC = 0.26;
export const GK_SHUFFLE_MIN_SPEED = 0.6 / 105;
export const GK_SHUFFLE_MAX_SPEED = 4.6 / 105;
/** v12.54 the keeper's own retreat (square to the ball) and his flat-out rush off the line. */
export const GK_BACKPEDAL_MIN_SPEED = 0.9 / 105;
export const GK_BACKPEDAL_MAX_SPEED = 4.4 / 105;
export const GK_RUSH_GAIT_MIN_SPEED = 5.0 / 105;
export const GK_RUSH_GAIT_HELD_MIN_SPEED = 4.4 / 105;
/** v12.54 with the ball in his hands: a jog above 1.6 m/s (held to 1.3), a walk above 0.4 (held to 0.25). */
export const GK_HOLD_JOG_MIN_MS = 1.6;
export const GK_HOLD_WALK_MIN_MS = 0.4;
/** v12.54 getting up off the turf with a ground catch. */
export const GK_GETUP_WITH_BALL_SEC = 0.62;

/** v12.54 the hold poses of a keeper with the ball in his hands (the walk, the jog, the standing scan / bounce). */
export function isKeeperHoldPose(a: PitchSpriteAction): boolean {
  return a === 'gk_hold_scan' || a === 'gk_hold_walk_cradle' || a === 'gk_hold_jog_scan' || a === 'gk_hold_bounce';
}

/** v12.54 which hold pose his pace with the ball in his hands asks for (speed in m/s). */
export function resolveKeeperHoldGait(speedMs: number, held: PitchSpriteAction): PitchSpriteAction {
  // the bounce plays on until the release (the ball is never left hanging between the turf and his hands)
  if (held === 'gk_hold_bounce') return 'gk_hold_bounce';
  const moving = held === 'gk_hold_walk_cradle' || held === 'gk_hold_jog_scan';
  if (speedMs >= (held === 'gk_hold_jog_scan' ? GK_HOLD_JOG_MIN_MS - 0.3 : GK_HOLD_JOG_MIN_MS)) return 'gk_hold_jog_scan';
  if (speedMs >= (moving ? GK_HOLD_WALK_MIN_MS - 0.15 : GK_HOLD_WALK_MIN_MS)) return 'gk_hold_walk_cradle';
  return 'gk_hold_scan';
}

/** v12.54 the keeper drops back toward his line watching the ball (moving against his facing). */
function isKeeperBackpedal(agent: PlayerAgentState, postSpeed: number, postSpeedN: number, held: PitchSpriteAction): boolean {
  if (postSpeed < GK_BACKPEDAL_MIN_SPEED || postSpeed > GK_BACKPEDAL_MAX_SPEED) return false;
  const along = agent.vx * Math.cos(agent.facingAngle) + agent.vy * Math.sin(agent.facingAngle);
  return along < (held === 'gk_backpedal_track' ? -0.4 : -0.55) * postSpeedN;
}

/** v12.54 the keeper flat out off his line toward the ball (running the way he faces). */
function isKeeperSprintRush(agent: PlayerAgentState, postSpeed: number, postSpeedN: number, held: PitchSpriteAction): boolean {
  if (postSpeed < (held === 'gk_sprint_rush' ? GK_RUSH_GAIT_HELD_MIN_SPEED : GK_RUSH_GAIT_MIN_SPEED)) return false;
  const along = agent.vx * Math.cos(agent.facingAngle) + agent.vy * Math.sin(agent.facingAngle);
  return along >= 0.5 * postSpeedN;
}

function isOffBallPaceGait(a: PitchSpriteAction): boolean {
  return (
    a === 'idle' ||
    a === 'jog' ||
    a === 'sprint' ||
    a === 'chase_sprint' ||
    a === 'jostle_sprint' ||
    a === 'jockey_defend' ||
    a === 'walk_scan' ||
    a === 'tempo_stride' ||
    a === 'backpedal_track' ||
    a === 'stop_and_go_burst' ||
    a === 'decel_plant_cut'
  );
}

/** A defender dropping off while he keeps his eyes on the ball (moving against his facing). */
function isBackpedalTracking(agent: PlayerAgentState, postSpeed: number, postSpeedN: number, defending: boolean): boolean {
  if (!defending || postSpeed < BACKPEDAL_MIN_SPEED || postSpeed > BACKPEDAL_MAX_SPEED) return false;
  const along = agent.vx * Math.cos(agent.facingAngle) + agent.vy * Math.sin(agent.facingAngle);
  const gate = agent.spriteAction === 'backpedal_track' ? -0.4 : -0.55;
  return along < gate * postSpeedN;
}

function isSprintFamilyGait(a: PitchSpriteAction): boolean {
  return (
    a === 'sprint' || a === 'chase_sprint' || a === 'knock_on_sprint' || a === 'dribble_sprint' || a === 'jostle_sprint'
  );
}

function resolveCarrierGait(
  agent: PlayerAgentState,
  postSpeed: number,
  postSpeedN: number,
  sprintDemand: number,
  ballPos: { x: number; y: number } | null,
): PitchSpriteAction {
  const held = agent.spriteAction;
  // Hysteresis: a sprinting carrier keeps the sprint picture down to 90% of the entry pace
  const speedGate = held === 'knock_on_sprint' || held === 'dribble_sprint' ? 0.9 : 1;
  let ballAhead = 0;
  if (ballPos !== null && postSpeedN > 1e-4) {
    ballAhead = ((ballPos.x - agent.x) * agent.vx + (ballPos.y - agent.y) * agent.vy) / postSpeedN;
  }
  const aheadGate = held === 'knock_on_sprint' ? KNOCK_ON_BALL_AHEAD * 0.8 : KNOCK_ON_BALL_AHEAD;
  const demandPace = postSpeed >= SPRINT_GAIT_DEMAND_SPEED_FLOOR;
  if (
    ballAhead >= aheadGate &&
    (postSpeed >= KNOCK_ON_SPRINT_MIN_SPEED * speedGate || (demandPace && sprintDemand >= KNOCK_ON_SPRINT_MIN_DEMAND))
  ) {
    return 'knock_on_sprint';
  }
  if (
    postSpeed >= DRIBBLE_SPRINT_MIN_SPEED * speedGate ||
    (demandPace && sprintDemand >= DRIBBLE_SPRINT_MIN_DEMAND)
  ) {
    return ballAhead >= aheadGate ? 'knock_on_sprint' : 'dribble_sprint';
  }
  // v12.45 a slow, low stalk with the ball under the sole (sizing a defender up)
  const stalkCap = held === 'dribble_slow_stalk' ? DRIBBLE_STALK_HELD_MAX_SPEED : DRIBBLE_STALK_MAX_SPEED;
  return postSpeed < stalkCap ? 'dribble_slow_stalk' : 'dribble_run';
}

function isChaseSprinting(
  agent: PlayerAgentState,
  postSpeed: number,
  postSpeedN: number,
  sprintDemand: number,
  ballPos: { x: number; y: number } | null,
): boolean {
  const held = agent.spriteAction === 'chase_sprint' ? 0.9 : 1;
  const fast =
    postSpeed >= CHASE_SPRINT_MIN_SPEED * held ||
    (postSpeed >= SPRINT_GAIT_DEMAND_SPEED_FLOOR && sprintDemand >= CHASE_SPRINT_MIN_DEMAND);
  if (!fast) return false;
  if (agent.roleAction === 'press' || agent.offBallIntent === 'gegenpress_swarm') return true;
  // Recovering: running back toward his own goal while the ball is on his goal side
  const ownGoalDir = agent.isHome ? -1 : 1;
  const runningBack = agent.vx * ownGoalDir > postSpeedN * 0.55;
  if (!runningBack) return false;
  return ballPos === null || (ballPos.x - agent.x) * ownGoalDir > -0.02;
}

/** v12.78 how fast a set-piece taker's body turns onto his aim (rad/s). */
export const SET_PIECE_FACE_TURN_RATE = 18;
/** v12.78 the widest a free-kick run-up may angle off the line to goal (rad, normalized frame). */
export const SET_PIECE_RUN_UP_FACE_SPREAD = 0.61;

/**
 * v12.78 a set-piece taker keeps his body on a fixed aim (the goal / his target) whatever his feet do:
 * the steps back off the ball are a backpedal, never a turn of his back to the goal. Only the facing
 * (angle, side, octant, sprite row) moves - his heading and velocity are left to the steering.
 */
export function faceAgentToward(agent: PlayerAgentState, angle: number, dt: number, turnRate = SET_PIECE_FACE_TURN_RATE): void {
  let diff = angle - agent.facingAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const step = Math.max(0, turnRate) * Math.max(0, dt);
  agent.facingAngle += clamp(diff, -step, step);
  const cosFace = Math.cos(agent.facingAngle);
  if (cosFace > OUTFIELD_FACING_DEADBAND_COS) agent.facingRight = true;
  else if (cosFace < -OUTFIELD_FACING_DEADBAND_COS) agent.facingRight = false;
  agent.facingOctant = resolveFacingOctant(agent.facingAngle, agent.facingOctant);
  if (agent.slotIndex !== 0) {
    const oct = agent.facingOctant;
    if (oct === 0 || oct === 1 || oct === 7) agent.facingRight = true;
    else if (oct === 3 || oct === 4 || oct === 5) agent.facingRight = false;
  }
  agent.spriteRow = resolvePitchSpriteRowForOctant(agent.facingOctant, agent.facingRight);
}

/**
 * v12.78 the facing of a free-kick run-up: his line to the ball, held within ±SET_PIECE_RUN_UP_FACE_SPREAD
 * of the line to goal (a curled approach angles in; a shuffle beside the ball never shows his side to goal).
 */
export function resolveRunUpFacing(heading: number, aim: number, moving: boolean): number {
  if (!moving) return aim;
  let off = heading - aim;
  while (off > Math.PI) off -= Math.PI * 2;
  while (off < -Math.PI) off += Math.PI * 2;
  return aim + clamp(off, -SET_PIECE_RUN_UP_FACE_SPREAD, SET_PIECE_RUN_UP_FACE_SPREAD);
}

export function applyAgentSteering(params: {
  agent: PlayerAgentState;
  targetX: number;
  targetY: number;
  sprintDemand: number; // 0..1
  teammates: PlayerAgentState[];
  opponents?: PlayerAgentState[];
  jockeyBallPos?: SimVec2 | null;
  doctrine: TeamTacticalDoctrine;
  dt: number;
  skipSeparation?: boolean;
  speedBoost?: number;
  isCarrier?: boolean;
  isShielding?: boolean;
  isJockeying?: boolean;
  isTackling?: boolean;
  noArriveSlowdown?: boolean;
  isDefendingTeam?: boolean;
  /** v12.38: throw-in taker / corner kicker only - he may stand on the apron outside the lines. */
  allowOutsideLines?: boolean;
  /**
   * v12.54 velocity (normalized) of the man he runs with - a carrier he presses, the man he marks:
   * matched (x PURSUIT_MATCH_SHARE) on top of the arrive, so he runs alongside instead of trailing.
   */
  pursuitVel?: SimVec2 | null;
}) {
  const {
    agent,
    sprintDemand,
    teammates,
    opponents,
    jockeyBallPos: jockeyBallPosParam = null,
    doctrine,
    dt,
    skipSeparation = false,
    speedBoost = 1.0,
    isCarrier: isCarrierParam = false,
    isShielding = false,
    isJockeying = false,
    isTackling = false,
    isDefendingTeam = false,
    allowOutsideLines = false,
  } = params;
  // v12.50 a fouled man on the turf stays where he fell until he gets up (his fall plays out)
  // v12.56 ... and then gets up (hands, knee, up) before he walks on
  if (stepFoulDownBody(agent, dt)) return;
  // v12.58 ... and a man thrown into a slide goes where the slide takes him
  if (stepCommittedSlideBody(agent, dt)) return;
  // v12.76 ... and a wrong-footed man who lost his feet skids / goes down / scrambles up first
  if (stepStumbleBody(agent, dt, params.targetX, params.targetY)) return;
  // v12.52 the man with the ball at his feet is the carrier in every steering call (a highlight's run
  // included): he plays with his ball and never sprints off leaving it behind
  const autoCarrier = agent.carryingBall === true && agent.carryBallX !== undefined && agent.carryBallY !== undefined;
  const isCarrier = isCarrierParam || autoCarrier;
  const jockeyBallPos: SimVec2 | null =
    jockeyBallPosParam ?? (autoCarrier ? { x: agent.carryBallX ?? agent.x, y: agent.carryBallY ?? agent.y } : null);
  // v12.35: the ball is its own body. A carrier whose ball has rolled out of his stride goes and gets
  // it first (toward where it is rolling), then carries on to where he was heading.
  // v12.42 he also goes back for a ball that has slipped behind his line (one bouncing out of reach of
  // the sole); a ball under his feet makes him check his stride so he never runs over it
  // v12.52 all read in metres (his real stride), not a 2.7 m normalized bubble
  let carrierBallAlongM = 1;
  if (isCarrier && jockeyBallPos !== null) {
    const tx = (params.targetX - agent.x) * PITCH_LENGTH_M;
    const ty = (params.targetY - agent.y) * PITCH_WIDTH_M;
    const tl = Math.hypot(tx, ty);
    if (tl > 1e-3) {
      carrierBallAlongM =
        ((jockeyBallPos.x - agent.x) * PITCH_LENGTH_M * tx + (jockeyBallPos.y - agent.y) * PITCH_WIDTH_M * ty) / tl;
    }
  }
  const carrierBallDistM = isCarrier && jockeyBallPos !== null ? bodyGapM(agent, jockeyBallPos.x, jockeyBallPos.y) : 0;
  const fetchOwnBall =
    isCarrier &&
    jockeyBallPos !== null &&
    (carrierBallDistM > DRIBBLE_FETCH_DIST_M ||
      (carrierBallAlongM < DRIBBLE_FETCH_BEHIND_ALONG_M && carrierBallDistM > DRIBBLE_FETCH_BEHIND_DIST_M));
  // v12.39: the dribble reads this - a touch made while fetching turns the ball toward his target
  agent.fetchingOwnBall = fetchOwnBall;
  // v12.52 his pass / shot is due and the ball sits a stride ahead: he steps onto it to strike
  const stepOntoStrike =
    !fetchOwnBall &&
    isCarrier &&
    agent.carryStrikeDue === true &&
    jockeyBallPos !== null &&
    carrierBallDistM > CARRIER_STRIKE_REACH_M * 0.85 &&
    carrierBallDistM < DRIBBLE_STRIKE_STEP_MAX_M &&
    (jockeyBallPos.x - agent.x) * agent.vx + (jockeyBallPos.y - agent.y) * agent.vy > 0;
  // v12.52 his ball rolls on a stride ahead of him (beyond his foot, short of a fetch) about as fast as
  // he runs: he runs it down a touch quicker than it rolls instead of trailing it at its own pace
  let runDownMinM = 0;
  let runDownLeadX = 0;
  let runDownLeadY = 0;
  if (isCarrier && agent.carryingBall === true && jockeyBallPos !== null && !fetchOwnBall) {
    const bvxM = (agent.carryBallVx ?? 0) * PITCH_LENGTH_M;
    const bvyM = (agent.carryBallVy ?? 0) * PITCH_WIDTH_M;
    const dxM = (jockeyBallPos.x - agent.x) * PITCH_LENGTH_M;
    const dyM = (jockeyBallPos.y - agent.y) * PITCH_WIDTH_M;
    const dM = Math.hypot(dxM, dyM);
    if (dM > FOOT_REACH_M * 1.05 && dM <= DRIBBLE_FETCH_DIST_M) {
      const ballAwayM = (bvxM * dxM + bvyM * dyM) / dM;
      const selfAlongM = (agent.vx * PITCH_LENGTH_M * dxM + agent.vy * PITCH_WIDTH_M * dyM) / dM;
      if ((ballAwayM > 0.5 && selfAlongM - ballAwayM < 1.0) || stepOntoStrike) {
        runDownMinM = Math.max(0, ballAwayM) + DRIBBLE_RUN_DOWN_CLOSE_MS;
        runDownLeadX = jockeyBallPos.x + (agent.carryBallVx ?? 0) * DRIBBLE_RUN_DOWN_LEAD_SEC;
        runDownLeadY = jockeyBallPos.y + (agent.carryBallVy ?? 0) * DRIBBLE_RUN_DOWN_LEAD_SEC;
      }
    }
  }
  const runDown = runDownMinM > 0;
  const chaseBall = (fetchOwnBall || stepOntoStrike) && jockeyBallPos !== null && !runDown;
  // v12.52 a slow / shielding carrier whose ball lies just beyond his sole walks up to it (stopping a
  // front foot short of it) - never left standing a stride from his own ball
  const settleStep =
    !chaseBall &&
    !runDown &&
    isCarrier &&
    jockeyBallPos !== null &&
    carrierBallDistM > DRIBBLE_SETTLE_REACH_M * 0.9 &&
    Math.hypot(agent.vx * PITCH_LENGTH_M, agent.vy * PITCH_WIDTH_M) < DRIBBLE_SETTLE_STEP_MAX_SPEED_MS;
  const settleShare = settleStep ? (carrierBallDistM - DRIBBLE_SETTLE_M) / Math.max(1e-6, carrierBallDistM) : 0;
  const targetX = runDown
    ? runDownLeadX
    : chaseBall && jockeyBallPos
      ? jockeyBallPos.x
      : settleStep && jockeyBallPos
        ? agent.x + (jockeyBallPos.x - agent.x) * settleShare
        : params.targetX;
  const targetY = runDown
    ? runDownLeadY
    : chaseBall && jockeyBallPos
      ? jockeyBallPos.y
      : settleStep && jockeyBallPos
        ? agent.y + (jockeyBallPos.y - agent.y) * settleShare
        : params.targetY;
  // v12.52 a ball lying the wrong side of him (behind his target line) is not sprinted onto: he
  // pulls up at it to turn it (running through it only bumped it on, away from his target)
  const fetchToTurn = fetchOwnBall && carrierBallAlongM < DRIBBLE_FETCH_BEHIND_ALONG_M;
  const noArriveSlowdown =
    (fetchOwnBall && !fetchToTurn) || ((params.noArriveSlowdown ?? false) && !fetchToTurn && !settleStep);

  const isDefendingAction =
    isDefendingTeam ||
    isJockeying ||
    (!isCarrier &&
      (agent.roleAction === 'mark' ||
        agent.roleAction === 'cover' ||
        agent.roleAction === 'press' ||
        agent.roleAction === 'keeper'));

  agent.prevX = agent.x;
  agent.prevY = agent.y;
  agent.targetX = params.targetX;
  agent.targetY = params.targetY;
  agent.sprintFactor = sprintDemand;

  if (agent.spriteActionLockTimer > 0) {
    agent.spriteActionLockTimer = Math.max(0, agent.spriteActionLockTimer - dt);
    if (agent.spriteActionLockTimer === 0) {
      agent.fxCue = 'none';
    }
  }
  if (agent.actionHoldTimer > 0) {
    agent.actionHoldTimer = Math.max(0, agent.actionHoldTimer - dt);
  }
  if (agent.facingFlipCooldown > 0) {
    agent.facingFlipCooldown = Math.max(0, agent.facingFlipCooldown - dt);
  }
  if (agent.callForBallTimer > 0) {
    agent.callForBallTimer = Math.max(0, agent.callForBallTimer - dt);
  }
  if ((agent.postPassMoveTimer ?? 0) > 0) {
    agent.postPassMoveTimer = Math.max(0, (agent.postPassMoveTimer ?? 0) - dt);
  }
  if (agent.wrongFootedTimer > 0) {
    agent.wrongFootedTimer = Math.max(0, agent.wrongFootedTimer - dt);
  }

  const effectiveSpeedBoost = clamp(speedBoost, 0.5, MAX_AGENT_SPEED_BOOST);
  const stamFactor = getStaminaKinematicFactor(agent.staminaPct);
  // v12.48 kick-off start-up: reaction beat, then pace builds (nobody goes 0 -> sprint in one stride)
  let startupPaceMult = 1;
  let startupAccelMult = 1;
  if ((agent.startupPaceTimer ?? 0) > 0) {
    agent.startupPaceTimer = Math.max(0, (agent.startupPaceTimer ?? 0) - dt);
    const ramp = clamp(1 - agent.startupPaceTimer / KICKOFF_STARTUP_RAMP_SEC, 0, 1);
    const eased = ramp * ramp * (3 - 2 * ramp);
    startupPaceMult = KICKOFF_STARTUP_MIN_PACE + (1 - KICKOFF_STARTUP_MIN_PACE) * eased;
    startupAccelMult = KICKOFF_STARTUP_MIN_ACCEL + (1 - KICKOFF_STARTUP_MIN_ACCEL) * ramp;
  }
  const freshMult = agent.profile.isFreshSub
    ? 1.04 + doctrine.freshSubBoost * 0.10
    : 1.0;
  const wrongFootMult = agent.wrongFootedTimer > 0 ? 0.45 : 1.0;
  // v12.42 pace to the ball: a ball under his feet (not yet knocked on) checks his stride
  const ballPaceMult =
    isCarrier && !fetchOwnBall && jockeyBallPos !== null && carrierBallAlongM < DRIBBLE_UNDERFOOT_ALONG_M
      ? DRIBBLE_UNDERFOOT_PACE_MULT
      : 1;
  const demand = clamp(sprintDemand, 0, 1);
  // v12.50 locomotion in metres on the 105 x 68 pitch. The profile pace is the x-equivalent top
  // speed / 1.1, so this stride's real top speed is base * 1.1 * 105 m/s (one real cap in every
  // direction - no more 17 m/s runs along the length and 11 across it).
  // v12.52 his own top speed (PHY, legs, the ball at his feet); a boost is read against it
  const ownTopM =
    agent.profile.baseMaxSpeed *
    1.1 *
    PITCH_LENGTH_M *
    stamFactor *
    freshMult *
    wrongFootMult *
    ballPaceMult *
    startupPaceMult;
  const topSpeedM = Math.min(
    ownTopM * Math.min(effectiveSpeedBoost, LOCO_BOOST_OVER_TOP_MAX),
    LOCO_ABS_MAX_SPEED_MS * LOCO_BOOST_OVER_TOP_MAX,
  );
  // intent pace: a jog with no urgency, the full sprint only when it is really wanted
  const demandPaceM = Math.min(topSpeedM, LOCO_JOG_MS + Math.max(0, topSpeedM - LOCO_JOG_MS) * Math.pow(demand, 1.25));
  // v12.69 running on out of a skill move that beat his man: his exit pace is held and eased off on
  // a smooth curve (1 -> SKILL_EXIT_BURST_END_KEEP), never braked at the exit
  let skillExitFloorM = 0;
  if ((agent.skillExitTimer ?? 0) > 0) {
    if (isCarrier && agent.carryingBall === true) {
      agent.skillExitTimer = Math.max(0, (agent.skillExitTimer ?? 0) - dt);
      const w = smoothStep01((agent.skillExitTimer ?? 0) / SKILL_EXIT_BURST_SEC);
      skillExitFloorM =
        Math.min(topSpeedM, agent.skillExitSpeedMs ?? 0) *
        (SKILL_EXIT_BURST_END_KEEP + (1 - SKILL_EXIT_BURST_END_KEEP) * w);
    } else {
      agent.skillExitTimer = 0;
    }
  }
  // v12.42 going back for a ball behind him: he checks his run hard (plant and turn) instead of gliding on
  const fetchBehindMult =
    fetchOwnBall &&
    jockeyBallPos !== null &&
    (jockeyBallPos.x - agent.x) * agent.vx + (jockeyBallPos.y - agent.y) * agent.vy < 0
      ? DRIBBLE_FETCH_BEHIND_ACCEL_MULT
      : 1;
  // v12.50 real legs: about 8-13 m/s^2 of push (sim seconds), a harder brake (x1.6)
  const accelM =
    agent.profile.baseMaxAccel *
    PITCH_LENGTH_M *
    stamFactor *
    freshMult *
    (0.80 + 0.30 * demand) *
    (0.5 + 0.5 * effectiveSpeedBoost) *
    fetchBehindMult *
    startupAccelMult;
  /** x-equivalent normalized acceleration (the gait cues compare the pace change against it). */
  const maxAccel = accelM / PITCH_LENGTH_M;

  // 1) Arrive steering vector (m/s)
  const toXm = (targetX - agent.x) * PITCH_LENGTH_M;
  const toYm = (targetY - agent.y) * PITCH_WIDTH_M;
  const distM = Math.hypot(toXm, toYm);
  // v12.54 velocity matching: the man he tracks is on the move (>= 4.5 m/s) - his pace is carried
  // over and the arrive only closes the gap, so the 3.1 m brake never parks him behind a runner
  const pursuitVel = params.pursuitVel ?? null;
  const pursuitVxM = pursuitVel ? pursuitVel.x * PITCH_LENGTH_M : 0;
  const pursuitVyM = pursuitVel ? pursuitVel.y * PITCH_WIDTH_M : 0;
  const pursuitSpeedM = Math.hypot(pursuitVxM, pursuitVyM);
  const matchPursuit = !isCarrier && pursuitSpeedM >= PURSUIT_MATCH_MIN_MS;

  let desVx = 0;
  let desVy = 0;
  if (distM > LOCO_ARRIVE_EPS_M) {
    // a far spot is run to (never more than a run without urgency); a near one is walked into
    // (a deliberately slowed stride - jog back, drift into shape - is never hurried up to a run)
    const needM = Math.min(effectiveSpeedBoost < 0.9 ? demandPaceM : LOCO_RUN_MS, distM / LOCO_ARRIVE_COMFORT_SEC);
    let speedMag = Math.min(topSpeedM, Math.max(demandPaceM, needM));
    const exitBurstRun = skillExitFloorM > 0 && !fetchToTurn && !settleStep;
    if (!noArriveSlowdown && !exitBurstRun) {
      if (distM < LOCO_SLOW_RADIUS_M) speedMag *= distM / LOCO_SLOW_RADIUS_M;
      // v12.50 a sprint is checked in time: never faster than he can still stop from on this distance
      const stopDecel = accelM * (1 + LOCO_BRAKE_EXTRA) * LOCO_ARRIVE_BRAKE_SHARE;
      speedMag = Math.min(speedMag, Math.sqrt(2 * stopDecel * Math.max(0, distM - LOCO_ARRIVE_EPS_M)) + 0.4);
    }
    // v12.52 running his ball down: always a touch quicker than it rolls (the spot moves with it)
    if (runDown) speedMag = Math.max(speedMag, Math.min(topSpeedM, runDownMinM));
    if (exitBurstRun) speedMag = Math.max(speedMag, skillExitFloorM);
    desVx = (toXm / distM) * speedMag;
    desVy = (toYm / distM) * speedMag;
  }
  if (matchPursuit) {
    // feed-forward of the runner's own velocity + the arrive's closing run, held to his legs
    desVx += pursuitVxM * PURSUIT_MATCH_SHARE;
    desVy += pursuitVyM * PURSUIT_MATCH_SHARE;
    const desM = Math.hypot(desVx, desVy);
    if (desM > topSpeedM && desM > 1e-6) {
      desVx *= topSpeedM / desM;
      desVy *= topSpeedM / desM;
    }
  }
  if (agent.wrongFootedTimer > WRONG_FOOTED_BRAKE_AT) {
    // Biting on the fake: drift 1-2 steps the wrong way
    desVx *= 0.3;
    desVy = desVy * 0.3 + agent.wrongFootedSign * 0.07 * PITCH_WIDTH_M * LOCO_LEGACY_PUSH_SCALE;
  } else if (agent.wrongFootedTimer > 0) {
    // Planted brake: almost no drive until the timer runs out
    desVx *= 0.15;
    desVy *= 0.15;
  }

  // 2) Anti-Swarm 22-Player Separation: IP wide spacing (0.086) vs OOP compact block (0.056)
  if (!skipSeparation && agent.slotIndex !== 0) {
    const inPenaltyBox =
      (agent.x <= 0.165 || agent.x >= 0.835) && agent.y >= 0.2 && agent.y <= 0.8;
    const teamSepRadius = isDefendingAction
      ? inPenaltyBox
        ? BOX_TEAM_SEP_RADIUS
        : OOP_TEAM_SEP_RADIUS
      : IP_TEAM_SEP_RADIUS;
    const teamPushCoeff = isDefendingAction ? 0.095 : 0.125;
    let sepX = 0;
    let sepY = 0;
    for (let i = 1; i < teammates.length; i += 1) {
      if (i === agent.slotIndex) continue;
      const other = teammates[i];
      const dx = agent.x - other.x;
      const dy = agent.y - other.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.0005 && d < teamSepRadius) {
        const push = ((teamSepRadius - d) / teamSepRadius) * teamPushCoeff;
        sepX += (dx / d) * push;
        sepY += (dy / d) * push;
      }
    }

    if (opponents) {
      const oppSepRadius =
        (agent.roleAction === 'press' && isTackling) || agent.spriteAction === 'duel_clash'
          ? 0.032
          : 0.048;
      const myPhy = agent.profile.attrs.phy;
      for (let i = 1; i < opponents.length; i += 1) {
        const other = opponents[i];
        const dx = agent.x - other.x;
        const dy = agent.y - other.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.0005 && d < oppSepRadius) {
          const phyRatio = clamp(other.profile.attrs.phy / Math.max(55, myPhy), 0.72, 1.35);
          const push = ((oppSepRadius - d) / oppSepRadius) * 0.082 * phyRatio;
          sepX += (dx / d) * push;
          sepY += (dy / d) * push;
        }
      }
    }

    // v12.50 the shoves were tuned in normalized pace: convert them to the real metre pace
    desVx += sepX * PITCH_LENGTH_M * LOCO_LEGACY_PUSH_SCALE;
    desVy += sepY * PITCH_WIDTH_M * LOCO_LEGACY_PUSH_SCALE;
  }

  const vxm = agent.vx * PITCH_LENGTH_M;
  const vym = agent.vy * PITCH_WIDTH_M;
  const preSpeedM = Math.hypot(vxm, vym);
  /** x-equivalent normalized pace before this step (gait cues). */
  const preSpeed = preSpeedM / PITCH_LENGTH_M;
  // 3) Smooth steering acceleration clamp: push at accelM, brake up to LOCO_BRAKE_EXTRA harder
  let steerX = (desVx - vxm) * 6.0;
  let steerY = (desVy - vym) * 6.0;
  const steerMag = Math.hypot(steerX, steerY);
  if (steerMag > 1e-9) {
    const brake = preSpeedM > 0.3 ? Math.max(0, -(steerX * vxm + steerY * vym) / (steerMag * preSpeedM)) : 0;
    const cap = accelM * (1 + LOCO_BRAKE_EXTRA * brake);
    if (steerMag > cap) {
      steerX = (steerX / steerMag) * cap;
      steerY = (steerY / steerMag) * cap;
    }
  }
  let nvx = vxm + steerX * dt;
  let nvy = vym + steerY * dt;

  // 4) The body turns at its own rate (slower at pace). A run against the way the body faces is a
  // check-step: it is capped, so the player decelerates, plants and turns instead of gliding backwards.
  const curSpeedM = Math.hypot(nvx, nvy);
  if (curSpeedM > LOCO_MOVING_MS) {
    const targetHeading = Math.atan2(nvy / PITCH_WIDTH_M, nvx / PITCH_LENGTH_M);
    let diff = targetHeading - agent.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const paceTurn = clamp(1.3 - curSpeedM / 12, 0.5, 1.2);
    const maxTurn = agent.profile.baseTurnRate * stamFactor * paceTurn * dt;
    agent.heading += clamp(diff, -maxTurn, maxTurn);
    let remDiff = targetHeading - agent.heading;
    while (remDiff > Math.PI) remDiff -= Math.PI * 2;
    while (remDiff < -Math.PI) remDiff += Math.PI * 2;
    let speedCap = topSpeedM * 1.05;
    if (Math.cos(remDiff) < LOCO_REVERSE_COS) speedCap = Math.min(speedCap, LOCO_REVERSE_MAX_MS);
    if (curSpeedM > speedCap) {
      const s = speedCap / curSpeedM;
      nvx *= s;
      nvy *= s;
    }
  } else {
    nvx *= 0.85;
    nvy *= 0.85;
  }
  agent.vx = nvx / PITCH_LENGTH_M;
  agent.vy = nvy / PITCH_WIDTH_M;
  commitAgentPosition(agent, agent.x + agent.vx * dt, agent.y + agent.vy * dt, allowOutsideLines);

  // 5) Real-Football Facing Angle: GK always faces pitch/ball; OOP defenders & stopped off-ball players track ball unconditionally
  // v12.50 every gait / facing gate reads the real pace, as an x-equivalent normalized speed (m/s / 105)
  const postSpeedM = Math.hypot(agent.vx * PITCH_LENGTH_M, agent.vy * PITCH_WIDTH_M);
  const postSpeed = postSpeedM / PITCH_LENGTH_M;
  /** normalized pace (for the direction maths of the gait helpers). */
  const postSpeedN = Math.hypot(agent.vx, agent.vy);
  const ballDist =
    jockeyBallPos !== null ? Math.hypot(jockeyBallPos.x - agent.x, jockeyBallPos.y - agent.y) : 999;
  const ballAngle =
    jockeyBallPos !== null
      ? Math.atan2(jockeyBallPos.y - agent.y, jockeyBallPos.x - agent.x)
      : agent.heading;
  const oppGoalAngle = agent.isHome ? 0 : Math.PI;

  // v12.54 three defending gears: the jockey stance only slow (< 4.2 m/s, held to 4.6) and square
  // to the man in front of him; quicker, or with the carrier running past / down the side, he turns
  // his hips and runs (chase / jostle sprint) - the jockey flag never holds a sprinting defender
  let jockeyActive = false;
  if (isJockeying && jockeyBallPos !== null && agent.slotIndex !== 0) {
    const gateMs = agent.spriteAction === 'jockey_defend' ? JOCKEY_HELD_MAX_MS : JOCKEY_GATE_MS;
    const awayFromGoal = agent.isHome ? 1 : -1;
    const alongM = (jockeyBallPos.x - agent.x) * PITCH_LENGTH_M * awayFromGoal;
    const latM = Math.abs(jockeyBallPos.y - agent.y) * PITCH_WIDTH_M;
    const runnerGoingBy =
      pursuitVel !== null &&
      (Math.abs(pursuitVyM) >= JOCKEY_RUNNER_WIDE_MS || -pursuitVxM * awayFromGoal >= JOCKEY_RUNNER_PAST_MS);
    jockeyActive = postSpeedM < gateMs && alongM > 0 && latM <= alongM * JOCKEY_FACE_OFF_LAT_RATIO + 1.0 && !runnerGoingBy;
  }

  let shouldJockeyBall = false;
  if (agent.slotIndex === 0) {
    shouldJockeyBall = true;
    let gkDiff = ballAngle - oppGoalAngle;
    while (gkDiff > Math.PI) gkDiff -= Math.PI * 2;
    while (gkDiff < -Math.PI) gkDiff += Math.PI * 2;
    const clampedGkOffset = clamp(gkDiff, -1.42, 1.42);
    const desiredGkFacing = jockeyBallPos !== null ? oppGoalAngle + clampedGkOffset : oppGoalAngle;

    let faceDiff = desiredGkFacing - agent.facingAngle;
    while (faceDiff > Math.PI) faceDiff -= Math.PI * 2;
    while (faceDiff < -Math.PI) faceDiff += Math.PI * 2;
    agent.facingAngle += clamp(faceDiff, -dt * 18.0, dt * 18.0);

    // Clamp GK facing strictly to pitch-facing hemisphere (never look back at own net)
    let curGkOffset = agent.facingAngle - oppGoalAngle;
    while (curGkOffset > Math.PI) curGkOffset -= Math.PI * 2;
    while (curGkOffset < -Math.PI) curGkOffset += Math.PI * 2;
    agent.facingAngle = oppGoalAngle + clamp(curGkOffset, -1.44, 1.44);
    agent.facingRight = agent.isHome;
  } else {
    // v12.50 a defender keeps the ball in view only up to a real backpedal pace (held 4.6 m/s, picked
    // up below 4.0); any faster and he turns and runs with his body on the line
    const viewCap = agent.spriteAction === 'backpedal_track' || agent.spriteAction === 'jockey_defend' ? LOCO_BACKPEDAL_HELD_MS : LOCO_BACKPEDAL_MAX_MS;
    shouldJockeyBall =
      jockeyBallPos !== null &&
      ((isDefendingAction && !isCarrier && postSpeedM < viewCap) ||
        (!isCarrier && postSpeed <= LOCO_STILL_PACE));

    const desiredFacing =
      (jockeyActive || shouldJockeyBall) && jockeyBallPos !== null
        ? ballAngle
        : postSpeed > PITCH_GAIT_IDLE_SETTLE_SPEED
          ? agent.heading
          : agent.facingAngle;

    let faceDiff = desiredFacing - agent.facingAngle;
    while (faceDiff > Math.PI) faceDiff -= Math.PI * 2;
    while (faceDiff < -Math.PI) faceDiff += Math.PI * 2;
    const faceTurnRate = jockeyActive || shouldJockeyBall ? dt * 16.0 : dt * 12.0;
    agent.facingAngle += clamp(faceDiff, -faceTurnRate, faceTurnRate);

    const cosFace = Math.cos(agent.facingAngle);
    let desiredFacingRight = agent.facingRight;
    if ((isDefendingAction || postSpeed <= LOCO_STILL_PACE) && !isCarrier && jockeyBallPos !== null) {
      // Defensive backpedal / sidestep / ready stance keeps ball-side facingRight stable with +-15.5 deg deadband
      if (cosFace > DEFENDER_FACING_DEADBAND_COS) desiredFacingRight = true;
      else if (cosFace < -DEFENDER_FACING_DEADBAND_COS) desiredFacingRight = false;
      else if (Math.abs(jockeyBallPos.x - agent.x) > 0.024) {
        desiredFacingRight = jockeyBallPos.x >= agent.x;
      }
    } else {
      // cos(72 deg) = 0.309 -> enforces +-18 deg hysteresis deadband around +-pi/2
      if (cosFace > OUTFIELD_FACING_DEADBAND_COS) desiredFacingRight = true;
      else if (cosFace < -OUTFIELD_FACING_DEADBAND_COS) desiredFacingRight = false;
    }
    if (desiredFacingRight !== agent.facingRight && agent.facingFlipCooldown <= 0) {
      agent.facingRight = desiredFacingRight;
      agent.facingFlipCooldown = FACING_FLIP_COOLDOWN_SEC;
    }
  }
  // v12.50 8-way facing for the direction sprites: a run straight down the screen shows his front,
  // a run up it his back, the diagonals three-quarter views; the side strip follows the octant
  agent.facingOctant = resolveFacingOctant(agent.facingAngle, agent.facingOctant);
  if (agent.slotIndex !== 0) {
    const oct = agent.facingOctant;
    if (oct === 0 || oct === 1 || oct === 7) agent.facingRight = true;
    else if (oct === 3 || oct === 4 || oct === 5) agent.facingRight = false;
  }
  agent.spriteRow = resolvePitchSpriteRowForOctant(agent.facingOctant, agent.facingRight);

  // v12.54 a keeper who went to ground for the catch gets up with it before anything else
  if (agent.slotIndex === 0 && agent.gkGetupPending && agent.spriteActionLockTimer <= 0) {
    agent.gkGetupPending = false;
    if (agent.gkBallInHands) setAgentPose(agent, 'gk_getup_with_ball', GK_GETUP_WITH_BALL_SEC, 'none');
  }

  // 6) 18-State Action Resolution when no action lock is active (with locomotion hysteresis)
  if (agent.spriteActionLockTimer <= 0) {
    const held = agent.spriteAction;
    const speedRate = dt > 0 ? (postSpeed - preSpeed) / dt : 0;
    let nextAction: PitchSpriteAction;
    if (agent.slotIndex === 0 && agent.gkBallInHands) {
      // v12.54 the ball in his hands: the cradled walk, the jog with it under one arm, the standing scan
      nextAction = resolveKeeperHoldGait(postSpeedM, held);
    } else if (agent.slotIndex === 0) {
      // v12.45 the keeper sets his feet with a lateral shuffle across his line; he jogs only a real run
      const lateral = Math.abs(agent.vy) >= Math.abs(agent.vx) * (held === 'gk_sidestep_shuffle' ? 0.8 : 1.1);
      const shuffleFloor = held === 'gk_sidestep_shuffle' ? PITCH_GAIT_IDLE_SETTLE_SPEED : GK_SHUFFLE_MIN_SPEED;
      if (postSpeed >= shuffleFloor && postSpeed <= GK_SHUFFLE_MAX_SPEED && lateral) {
        nextAction = 'gk_sidestep_shuffle';
      } else if (isKeeperBackpedal(agent, postSpeed, postSpeedN, held)) {
        // v12.54 back to his line square to the ball (no jog cycle sliding the wrong way under him)
        nextAction = 'gk_backpedal_track';
      } else if (isKeeperSprintRush(agent, postSpeed, postSpeedN, held)) {
        // v12.54 flat out off his line: the rush stride, gloves carried open
        nextAction = 'gk_sprint_rush';
      } else {
        nextAction = postSpeed > GK_JOG_MIN_SPEED ? 'jog' : 'gk_ready';
      }
    } else if (isShielding) {
      nextAction = 'shield_scan';
    } else if (isCarrier) {
      nextAction =
        postSpeed > CARRIER_MOVING_MIN_SPEED
          ? resolveCarrierGait(agent, postSpeed, postSpeedN, sprintDemand, jockeyBallPos)
          : 'shield_scan';
    } else if (
      jockeyActive ||
      (isDefendingAction &&
        !isCarrier &&
        shouldJockeyBall &&
        ballDist < 0.24 &&
        !isTackling &&
        postSpeed < JOCKEY_MAX_SPEED)
    ) {
      nextAction = 'jockey_defend';
    } else if (agent.callForBallTimer > 0 && postSpeed < CALL_FOR_BALL_MAX_SPEED) {
      nextAction = 'call_for_ball';
    } else if (
      isDefendingAction &&
      matchPursuit &&
      jockeyBallPos !== null &&
      isJostleAlongside(agent, postSpeedM, pursuitVxM, pursuitVyM, jockeyBallPos, ballDist)
    ) {
      // v12.54 running with the carrier, shoulder to shoulder at pace: the jostle sprint
      nextAction = 'jostle_sprint';
    } else if (
      isDefendingTeam &&
      (isChaseSprinting(agent, postSpeed, postSpeedN, sprintDemand, jockeyBallPos) ||
        (isJockeying && !jockeyActive && postSpeedM >= JOCKEY_TURN_CHASE_MIN_MS))
    ) {
      // v12.44: a presser closing the carrier / a beaten man running back gets the hunting sprint
      // v12.54 ...and so does a jockeying man who has had to turn and run with him
      nextAction = 'chase_sprint';
    } else if (
      isBackpedalTracking(agent, postSpeed, postSpeedN, (isDefendingAction && jockeyBallPos !== null) || !isCarrier)
    ) {
      // v12.50 anyone (not only a defender) drifting back while he watches play backpedals - no
      // jog / walk cycle sliding the wrong way under him
      nextAction = 'backpedal_track';
    } else if (
      (held === 'stop_and_go_burst' || held === 'decel_plant_cut') &&
      agent.actionHoldTimer > 0 &&
      postSpeed >= PLANT_CUT_MIN_SPEED
    ) {
      // the burst / plant plays out its beat
      nextAction = held;
    } else if (
      preSpeed >= PLANT_CUT_ENTRY_SPEED &&
      postSpeed >= PLANT_CUT_MIN_SPEED &&
      postSpeed < PLANT_CUT_MAX_SPEED &&
      speedRate <= -maxAccel * 1.1
    ) {
      // a hard plant-and-cut (the turn projection bleeds more pace than the legs alone could)
      nextAction = 'decel_plant_cut';
    } else if (
      preSpeed < BURST_FROM_MAX_SPEED &&
      postSpeed >= BURST_MIN_SPEED &&
      sprintDemand >= 0.6 &&
      speedRate >= maxAccel * 0.72
    ) {
      // an explosive first step out of a near stop
      nextAction = 'stop_and_go_burst';
    } else if (postSpeed >= SPRINT_GAIT_MIN_SPEED || (postSpeed >= SPRINT_GAIT_DEMAND_MIN_SPEED && sprintDemand >= 0.85)) {
      nextAction = 'sprint';
    } else if (
      postSpeed < TEMPO_STRIDE_MAX_SPEED &&
      postSpeed >= (held === 'tempo_stride' ? TEMPO_STRIDE_HELD_MIN_SPEED : TEMPO_STRIDE_MIN_SPEED)
    ) {
      nextAction = 'tempo_stride';
    } else if (
      postSpeed >= PITCH_GAIT_PHASE_MIN_SPEED ||
      (postSpeed >= PITCH_GAIT_IDLE_SETTLE_SPEED && isSprintFamilyGait(held)) ||
      (postSpeed >= PITCH_GAIT_IDLE_SETTLE_SPEED &&
        (held === 'jog' || held === 'dribble_run' || held === 'walk_scan' || held === 'tempo_stride'))
    ) {
      // v12.38 gait hysteresis: start striding at 0.010, settle to idle only below 0.008
      // v12.45 a scanning walk below 0.042 (held to 0.046), the jog drops back to it below 0.038
      const walkCap =
        held === 'walk_scan' ? WALK_SCAN_HELD_MAX_SPEED : held === 'jog' ? JOG_TO_WALK_SPEED : WALK_SCAN_MAX_SPEED;
      nextAction = postSpeed < walkCap ? 'walk_scan' : 'jog';
    } else {
      nextAction = 'idle';
    }

    if (nextAction !== held) {
      const bothNormalLoco = isOffBallPaceGait(held) && isOffBallPaceGait(nextAction);
      // v12.44: the carrier's gaits hand over with the same hold (no flicker on a knock)
      const bothCarrierGaits = isCarrierGait(held) && isCarrierGait(nextAction);
      const cueGait = nextAction === 'stop_and_go_burst' || nextAction === 'decel_plant_cut';
      if ((!bothNormalLoco && !bothCarrierGaits) || agent.actionHoldTimer <= 0) {
        // v12.44: switching between distance-synced gaits keeps the stride phase (no foot pop)
        agent.spriteAction = nextAction;
        agent.actionHoldTimer =
          nextAction === 'stop_and_go_burst'
            ? STOP_AND_GO_HOLD_SEC
            : nextAction === 'decel_plant_cut'
              ? DECEL_PLANT_HOLD_SEC
              : bothNormalLoco || bothCarrierGaits || cueGait
                ? ACTION_HOLD_HYSTERESIS_SEC
                : 0;
      }
    }
  }

  agent.spriteAnimTimer += dt * computeAgentAnimTimerRate(agent.spriteAction, postSpeed);
  // v12.34: the gait cycle follows the distance really covered this step (no skating)
  // Sub-pixel creep (an arrive that is still decaying) is standing still: it never animates the gait
  // v12.50 on the screen's own scale (x px per pitch unit, the camera's foreshortened depth)
  const strideTravel = Math.hypot(agent.vx, agent.vy * LOCO_SCREEN_DEPTH_RATIO);
  agent.animPhase = advanceLocomotionAnimPhase(
    agent.animPhase,
    agent.spriteAction,
    strideTravel < 1e-6 ? 0 : strideTravel * dt,
    dt,
  );

  if (agent.touchCooldown > 0) {
    agent.touchCooldown = Math.max(0, agent.touchCooldown - dt);
  }
  if (agent.skillCooldown > 0) {
    agent.skillCooldown = Math.max(0, agent.skillCooldown - dt);
  }
}
