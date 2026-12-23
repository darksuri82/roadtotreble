import {
  isBallWhollyOverLine,
  isInsidePenaltyBox,
  meterDist,
  meterSpeed,
  PITCH_LINE_OUT_X_MAX,
  PITCH_LINE_OUT_X_MIN,
  PITCH_LINE_OUT_Y_MAX,
  PITCH_LINE_OUT_Y_MIN,
  PENALTY_BOX_DEPTH,
  PENALTY_BOX_HALF_WIDTH,
  PITCH_LENGTH_M,
  PITCH_WIDTH_M,
} from './pitchBallRoll';
import type {
  BallState,
  PitchFoulStyle,
  PitchFreeKickTier,
  PitchCornerRoutineId,
  PitchGoalKickMode,
  PitchRestartKind,
  PitchRestartState,
  PitchSimState,
  PlayerAgentState,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import { PITCH_ANIM_TIMER_RATES } from './pitchSimTypes';
import { getBuildupStats, resolveGoalKickCbSplit } from './pitchBuildupIntelligence';
import { resolvePressingMode } from './pitchPressingSystems';
import { resolveAgentFootballIq, resolveEngagementDepth } from './pitchTacticalParams';
import {
  RESTART_CHECK_IN_WAIT_SEC,
  RESTART_MIN_LANE_SAFETY,
  THROW_IN_MIN_LANE_SAFETY,
  pickSafeRestartOption,
  planCornerDefensiveShape,
  planCornerTacticalRoutine,
  planFreeKickRoutine,
  planThrowInRoutine,
} from './pitchSetPieceTactics';
import type { RestartOptionRead } from './pitchSetPieceTactics';
import {
  applyAgentSteering,
  applyFoulContactMotions,
  atkX,
  BROADCAST_BANNER_SECONDS,
  FOUL_STYLE_LABELS,
  clamp,
  getAttackDepth,
  faceAgentToward,
  launchBallFlight,
  markSetPieceDelivery,
  nextSimRng,
  noteOpenPlayShotResult,
  placeAgentForSetPiece,
  resetBallToSpot,
  resolveFatigueLoad,
  resolveGoalKickExecution,
  resolvePassFlightTiming,
  resolveRunUpFacing,
  setAgentPose,
  recordBallTouch,
  showBroadcastBanner,
  solvePassLaunch,
  WHISTLE_BEAT_SECONDS,
} from './pitchSkillBallPhysics';

// ============================================================================
// v12.32 Open-Play Restarts (isolated from the Director)
// Ball really crosses a line -> throw-in / goal kick / corner, taken by a player who walks to the spot.
// ============================================================================

// v12.52 Law 9 line geometry lives with the metre helpers (the physics reads it too)
export {
  BALL_RADIUS_M,
  PITCH_LINE_OUT_X_MAX,
  PITCH_LINE_OUT_X_MIN,
  PITCH_LINE_OUT_Y_MAX,
  PITCH_LINE_OUT_Y_MIN,
} from './pitchBallRoll';
/** v12.52 a corner delivery's bend keeps this far inside the lines (its old clearance). */
const CORNER_CURVE_LINE_CLEARANCE = 0.008;
/** Goal mouth on the goal line (between the posts). */
export const GOAL_MOUTH_MIN_Y = 0.405;
export const GOAL_MOUTH_MAX_Y = 0.595;
/**
 * v12.38 run-off apron: the throw-in taker stands on the grass outside the touch line (feet behind
 * it, as the law asks), not on the pitch (was y 0.04 / 0.96).
 */
export const THROW_IN_TAKER_Y_MIN = -0.018;
export const THROW_IN_TAKER_Y_MAX = 1.018;
/** v12.38 the corner is taken from the arc at the flag: the ball sits on the corner of the lines. */
export const CORNER_ARC_SPOT_DEPTH = 0.996;
export const CORNER_ARC_SPOT_Y_MIN = 0.008;
export const CORNER_ARC_SPOT_Y_MAX = 0.992;
/** v12.38 the corner kicker starts his diagonal run-up from the apron behind the flag. */
export const CORNER_KICKER_START_DEPTH = 1.016;
export const CORNER_KICKER_START_Y_MIN = -0.016;
export const CORNER_KICKER_START_Y_MAX = 1.016;
/** v12.38 the last part of the corner's ready beat is the kicker's run-up to the ball (v13.0 0.3 -> 0.55: he gets there). */
export const CORNER_RUN_UP_SEC = 0.55;
/**
 * v12.38 a ball played in from outside the lines (throw-in from the apron, corner from the arc) is
 * not "out" while it is still this close to where it was struck, on its way to a spot on the pitch.
 */
export const RESTART_DELIVERY_ENTRY_RADIUS = 0.05;

/** v12.38 the corner ball on the arc at the flag nearest `nearTop` (the y < 0.5 touch line). */
export function resolveCornerArcSpot(attackIsHome: boolean, nearTop: boolean): { x: number; y: number } {
  return {
    x: atkX(attackIsHome, CORNER_ARC_SPOT_DEPTH),
    y: nearTop ? CORNER_ARC_SPOT_Y_MIN : CORNER_ARC_SPOT_Y_MAX,
  };
}

/** v12.38 where the corner kicker stands before his diagonal run-up (on the apron, both axes out). */
export function resolveCornerKickerStart(attackIsHome: boolean, nearTop: boolean): { x: number; y: number } {
  return {
    x: atkX(attackIsHome, CORNER_KICKER_START_DEPTH),
    y: nearTop ? CORNER_KICKER_START_Y_MIN : CORNER_KICKER_START_Y_MAX,
  };
}
/** A full throw-in showcase (callout + staged offers) at most once per this many sim seconds. */
export const THROW_IN_SHOWCASE_COOLDOWN_SEC = 18;
/** A full corner showcase (callout + delivery into the box) at most once per this many sim seconds. */
export const CORNER_SHOWCASE_COOLDOWN_SEC = 20;
export const GOAL_KICK_RESTART_SEC = 0.6;
/** v12.37 set-piece breathing room: how long the taker stands over the dead ball before he plays it. */
// v12.42: real dead-ball rhythm - the taker sets the ball, looks up and the box settles before the kick
export const RESTART_READY_SEC = {
  corner_kick: 1.55,
  corner_kick_quick: 1.05,
  free_kick: 1.5,
  free_kick_buildup: 1.05,
  goal_kick_short: 1.05,
  goal_kick_long: 1.35,
  throw_in: 0.95,
  throw_in_quick: 0.7,
} as const;
/**
 * v12.42 at 2x a dramatic dead ball (corner, free kick into the box / at goal, long goal kick, the
 * Director's set-piece whistle and setup) is felt at about 1.35x: render-only, the accumulator just
 * collects time more slowly - the fixed 1/60 s simulation step and its determinism are untouched.
 */
export const SET_PIECE_2X_FELT_PACE = 1.35;

export function resolveSetPieceVisualPaceMult(
  sim: Pick<PitchSimState, 'restart' | 'director'>,
  curSpeed: number,
): number {
  if (curSpeed !== 2) return 1;
  const r = sim.restart;
  const dramaticRestart =
    r !== null &&
    (r.kind === 'corner_kick' ||
      (r.kind === 'free_kick' && r.fkTier !== undefined && r.fkTier !== 'buildup') ||
      (r.kind === 'goal_kick' && r.goalKickMode === 'long_kick'));
  const d = sim.director;
  const directorSetPiece =
    d !== null &&
    (d.stage === 'set_piece_setup' || (d.stage === 'earn_set_piece' && d.earnPhase === 'whistle'));
  return dramaticRestart || directorSetPiece ? SET_PIECE_2X_FELT_PACE / 2 : 1;
}

/** v12.37 goal kick walk: the short option is quick, the long kick waits for the forwards to push up. */
export const GOAL_KICK_SHORT_WALK_SEC = 0.55;
export const GOAL_KICK_LONG_WALK_SEC = 1.15;
/** v12.37 restart failsafes: a taker who cannot settle is forced through, no restart outlives the cap. */
export const RESTART_WALK_OVERTIME_SEC = 1.8;
/** v12.50 a taker moving faster than this (m/s) toward his mark is still on his way in. */
export const RESTART_ARRIVING_MIN_MS = 3;
export const MAX_RESTART_TOTAL_SEC = 5.5;
/** v12.50 the shortest beat over the ball after a long run in, and the margin kept under the total cap. */
export const RESTART_READY_MIN_SEC = 0.6;
export const RESTART_READY_BUDGET_MARGIN_SEC = 0.3;
/** v12.37 long goal kick: distance / apex / flight bands and where the outfield pushes up to. */
export const LONG_GOAL_KICK_MIN_DIST = 0.52;
export const LONG_GOAL_KICK_MAX_DIST = 0.72;
export const LONG_GOAL_KICK_MIN_ARC_Z = 0.42;
export const LONG_GOAL_KICK_MAX_ARC_Z = 0.58;
export const LONG_GOAL_KICK_MIN_FLIGHT_SEC = 1.35;
export const LONG_GOAL_KICK_MAX_FLIGHT_SEC = 1.75;
export const LONG_GOAL_KICK_STAGE_MIN_DEPTH = 0.56;
export const LONG_GOAL_KICK_STAGE_MAX_DEPTH = 0.74;
/** v12.37 a forward with this much in the air (or a tall one) is a target for the long kick. */
export const TARGET_MAN_MIN_AER = 76;

/** v12.37 is this outfielder a target man for a long ball (aer >= 76 or height tier L)? */
export function isLongBallTargetMan(agent: Pick<PlayerAgentState, 'profile' | 'slotIndex'>): boolean {
  return (
    agent.slotIndex !== 0 &&
    (agent.profile.attrs.aer >= TARGET_MAN_MIN_AER || agent.profile.heightTier === 'L')
  );
}

/** v12.47 a forward this good in the air (or the assigned target man) pulls the goal kick long. */
export const STRONG_TARGET_MAN_AER = 82;
/** v12.47 a side chasing the game this hard (attackUrgency) launches it. */
export const GOAL_KICK_LATE_CHASE_URGENCY = 0.45;
/** v12.47 medium wide clip: the keeper has to have this much kic / football IQ to clip it. */
export const GOAL_KICK_CLIP_MIN_KIC = 76;
export const GOAL_KICK_CLIP_MIN_IQ = 74;
/** v12.47 the clip lands on the full-back / wing-back high and wide in this depth band. */
export const GOAL_KICK_CLIP_TARGET_MIN_DEPTH = 0.34;
export const GOAL_KICK_CLIP_TARGET_MAX_DEPTH = 0.44;
export const GOAL_KICK_CLIP_TOUCHLINE_Y = 0.075;
export const GOAL_KICK_CLIP_MIN_ARC_Z = 0.3;
export const GOAL_KICK_CLIP_MAX_ARC_Z = 0.4;
export const GOAL_KICK_CLIP_FLIGHT_SEC = 1.12;
/** v12.47 below this lane safety the planned receiver is not played: the keeper switches option. */
export const GOAL_KICK_LANE_SAFETY_MIN = 0.48;
/** v12.47 opponent press intensity read from their doctrine (0 = sits off, 1 = all-out man press). */
export const GOAL_KICK_NEUTRAL_PRESS = 0.35;

type GoalKickPressDoctrine = Pick<TeamTacticalDoctrine, 'pressersCount' | 'pressTriggerRadius'> &
  Partial<Pick<TeamTacticalDoctrine, 'tactic' | 'managerTraitId' | 'attackUrgency' | 'protectUrgency' | 'tempoMode'>>;

/**
 * v12.47 how hard the opponents press a goal kick, from what they are told to do (engagement depth,
 * man-to-man vs zonal, pressers and trigger radius) - never from attackers who simply have not
 * jogged back yet after the last attack.
 */
export function resolveGoalKickPressIntensity(opp: GoalKickPressDoctrine): {
  intensity: number;
  manToMan: boolean;
  engagementDepth: number;
} {
  const engagementDepth =
    opp.tactic === undefined
      ? 0.6
      : resolveEngagementDepth({
          tactic: opp.tactic,
          managerTraitId: opp.managerTraitId ?? null,
          attackUrgency: opp.attackUrgency ?? 0,
          protectUrgency: opp.protectUrgency ?? 0,
        });
  const manToMan =
    opp.tactic !== undefined &&
    resolvePressingMode({ tactic: opp.tactic, managerTraitId: opp.managerTraitId ?? null, tempoMode: opp.tempoMode }) ===
      'man_to_man';
  let p = (engagementDepth - 0.48) / 0.34;
  p += (opp.pressersCount - 2) * 0.12;
  p += (opp.pressTriggerRadius - 0.2) * 1.2;
  if (manToMan) p += 0.16;
  return { intensity: clamp(p, 0, 1), manToMan, engagementDepth };
}

/**
 * v12.47 goal kick decision: short build-up, a medium clip to the wide full-back, or a long kick.
 * Possession sides build short ~80% (balanced / wingplay ~55-65%), a sweeper keeper and a keeper who
 * kicks and reads well build more. A counter side, a line shot-stopper, a poor kicker, a strong target
 * man or a side chasing the game late go long. A strong central / man-to-man press (from the opponent
 * doctrine) is beaten with a clip to the wide man when the keeper has the kic (76+) and IQ (74+).
 * `pressersNearBox` is kept for old callers and ignored: attackers still jogging back are not a press.
 */
export function chooseGoalKickMode(params: {
  doctrine: Pick<TeamTacticalDoctrine, 'tactic' | 'buildUpPatience' | 'passLengthBias' | 'counterSprintUrgency'> &
    Partial<Pick<TeamTacticalDoctrine, 'attackUrgency'>>;
  oppDoctrine: GoalKickPressDoctrine;
  keeperPlaystyles: readonly string[];
  /** v12.47 keeper's assigned role (sweeper_keeper builds, line_shot_stopper kicks long) */
  keeperRole?: string | null;
  keeperKic?: number;
  keeperIq?: number;
  hasTargetMan: boolean;
  /** v12.47 aer >= 82 or the assigned target_man role */
  strongTargetMan?: boolean;
  /** @deprecated v12.47 ignored (kept for API compatibility) */
  pressersNearBox?: number;
  /** Uniform roll in [0, 1) */
  roll: number;
}): { mode: PitchGoalKickMode; longChance: number; clipChance: number; shortChance: number; pressIntensity: number } {
  const { doctrine, keeperPlaystyles, hasTargetMan, roll } = params;
  const press = resolveGoalKickPressIntensity(params.oppDoctrine);
  let short = 0.62;
  short += (doctrine.buildUpPatience - 0.56) * 0.3;
  short -= doctrine.passLengthBias * 0.12;
  short -= (doctrine.counterSprintUrgency - 0.45) * 0.1;
  if (doctrine.tactic === 'counter') short -= 0.06;
  if (keeperPlaystyles.includes('sweeper_keeper') || params.keeperRole === 'sweeper_keeper') short += 0.1;
  if (params.keeperRole === 'line_shot_stopper') short -= 0.12;
  else if (keeperPlaystyles.includes('shot_stopper')) short -= 0.05;
  const kic = params.keeperKic ?? 72;
  const iq = params.keeperIq ?? 72;
  short += clamp((kic + iq) / 2 - 72, -16, 16) * 0.004;
  if (kic < 64) short -= 0.06;
  // a real aerial threat (aer 82+ / the target-man role) pulls it long; a decent header of it a little
  if (params.strongTargetMan) short -= 0.1;
  else if (hasTargetMan) short -= 0.05;
  if ((doctrine.attackUrgency ?? 0) >= GOAL_KICK_LATE_CHASE_URGENCY) short -= 0.22;
  short -= (press.intensity - GOAL_KICK_NEUTRAL_PRESS) * 0.3;
  short = clamp(short, 0.06, 0.88);
  let clip = 0;
  if (kic >= GOAL_KICK_CLIP_MIN_KIC && iq >= GOAL_KICK_CLIP_MIN_IQ && press.intensity >= 0.45) {
    clip = clamp(0.12 + (press.intensity - 0.45) * 0.55 + (press.manToMan ? 0.08 : 0), 0.1, 0.4);
    short = Math.max(0.06, short - clip * 0.6);
  }
  const longChance = clamp(1 - short - clip, 0.04, 0.94);
  const clipChance = clamp(1 - short - longChance, 0, 0.4);
  const shortChance = 1 - longChance - clipChance;
  const mode: PitchGoalKickMode =
    roll < longChance ? 'long_kick' : roll < longChance + clipChance ? 'medium_wide_clip' : 'short_buildup';
  return { mode, longChance, clipChance, shortChance, pressIntensity: press.intensity };
}

function baseDepthOf(state: PitchSimState, isHome: boolean, idx: number): number {
  const coords = (isHome ? state.homeFormationCache : state.awayFormationCache).coords;
  const c = coords[idx];
  return c ? getAttackDepth(isHome, c.x) : 0.3;
}

function baseYOf(state: PitchSimState, isHome: boolean, idx: number, fallback: number): number {
  const coords = (isHome ? state.homeFormationCache : state.awayFormationCache).coords;
  return coords[idx]?.y ?? fallback;
}

/** v12.37 where a staged outfielder stands for the goal kick (long: pushed up; short: split wide). */
function goalKickStageSpot(state: PitchSimState, r: PitchRestartState, idx: number): { x: number; y: number } {
  const agents = teamOf(state, r.teamIsHome);
  const a = agents[idx];
  const baseDepth = baseDepthOf(state, r.teamIsHome, idx);
  const baseY = baseYOf(state, r.teamIsHome, idx, a?.y ?? 0.5);
  if (r.goalKickMode === 'long_kick') {
    if (idx === r.goalKickTargetIdx) {
      return {
        x: atkX(r.teamIsHome, 0.7),
        y: clamp(lerp01(baseY, r.spotY, 0.25), 0.22, 0.78),
      };
    }
    const depth = clamp(
      LONG_GOAL_KICK_STAGE_MIN_DEPTH + ((baseDepth - 0.25) / 0.25) * 0.16,
      LONG_GOAL_KICK_STAGE_MIN_DEPTH,
      LONG_GOAL_KICK_STAGE_MAX_DEPTH,
    );
    return { x: atkX(r.teamIsHome, depth), y: clamp(baseY, 0.08, 0.92) };
  }
  if (r.goalKickMode === 'medium_wide_clip' && idx === r.goalKickTargetIdx) {
    return resolveGoalKickClipSpot(state, r, idx);
  }
  // Short build-up: centre-backs split to the sides of the box, full-backs wide, the holder shows
  // (v12.46 2019 law: both centre-backs take it inside the box, split wider when they press it)
  const k = r.offerIdxs.indexOf(idx);
  const side = baseY < 0.5 ? -1 : 1;
  if (k <= 1) {
    const split = resolveGoalKickCbSplit(countGoalKickPressers(state, r.teamIsHome));
    return { x: atkX(r.teamIsHome, split.depth), y: 0.5 + (k === 0 ? -split.halfWidth : split.halfWidth) };
  }
  if (k === 2) return { x: atkX(r.teamIsHome, 0.215), y: clamp(0.5 + (r.spotY < 0.5 ? 0.04 : -0.04), 0.4, 0.6) };
  return { x: atkX(r.teamIsHome, 0.17), y: 0.5 + side * 0.4 };
}

/** v12.46 their men inside the kicking side's defensive third (pressing the short goal kick). */
function countGoalKickPressers(state: PitchSimState, teamIsHome: boolean): number {
  const opps = teamOf(state, !teamIsHome);
  let n = 0;
  for (let i = 1; i < opps.length; i += 1) if (getAttackDepth(teamIsHome, opps[i].x) <= 0.34) n += 1;
  return n;
}

function lerp01(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** v12.37 picks the goal-kick mode and stages the players it involves. */
function planGoalKick(state: PitchSimState, r: PitchRestartState): void {
  planGoalKickMode(state, r);
  placeGoalKickBall(state, r);
}

// ----------------------------------------------------------------------------
// v12.58 goal kick: the ball set on the side of the goal area it is meant for, the keeper backs off to
// his mark, then a real run-up onto it - the kick strip's strike frame lands on the contact
// ----------------------------------------------------------------------------

/** The ball goes down this deep (attack depth from his own line): inside the goal area (5.5 m). */
export const GOAL_KICK_SPOT_DEPTH = 0.05;
/** How far off centre it is set: nearer the middle for a ball through the centre, out to the corner of
 * the goal area (its edge is 0.1347 off centre) for a ball meant for a flank. */
export const GOAL_KICK_SPOT_MIN_OFF_Y = 0.045;
export const GOAL_KICK_SPOT_MAX_OFF_Y = 0.112;
/** His run-up mark: this far behind the ball (m) for a short pass / a clip / a long kick ... */
export const GOAL_KICK_BACKSTEP_M = { short_buildup: 2.4, medium_wide_clip: 3.6, long_kick: 4.6 } as const;
/** ... and this far to the side of the line (m), so he comes onto it at an angle. */
export const GOAL_KICK_BACKSTEP_SIDE_M = { short_buildup: 1.1, medium_wide_clip: 1.7, long_kick: 2.1 } as const;
/** The strike frame of the kick strips (frames / Hz): pass_kick f2 @16.6, power_kick f3 @17.8. */
export const GOAL_KICK_PASS_STRIKE_LEAD_SEC = 2 / 16.6;
export const GOAL_KICK_POWER_STRIKE_LEAD_SEC = 3 / 17.8;
/** The run-up lasts at least / at most this long (s). */
export const GOAL_KICK_RUN_UP_MIN_SEC = 0.3;
export const GOAL_KICK_RUN_UP_MAX_SEC = 0.85;

/** The man the planned goal kick is meant for and where he will be (the freer split centre-back ...). */
function resolveGoalKickAim(state: PitchSimState, r: PitchRestartState): { idx: number; x: number; y: number } | null {
  const agents = teamOf(state, r.teamIsHome);
  if (r.goalKickMode === 'long_kick' || r.goalKickMode === 'medium_wide_clip') {
    const idx = r.goalKickTargetIdx ?? -1;
    const a = agents[idx];
    if (!a) return null;
    const spot = goalKickStageSpot(state, r, idx);
    return { idx, x: spot.x, y: spot.y };
  }
  let best: { idx: number; x: number; y: number } | null = null;
  let bestScore = Infinity;
  for (const idx of r.offerIdxs.slice(0, 2)) {
    const a = agents[idx];
    if (!a || a.sentOff || idx === r.takerIdx) continue;
    const spot = goalKickStageSpot(state, r, idx);
    // the less pressed of the two (a breath toward the side the ball went out, to break a tie)
    const score = pressureAt(state, r.teamIsHome, spot.x, spot.y) - (Math.sign(spot.y - 0.5) === Math.sign(r.spotY - 0.5) ? 0.002 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = { idx, x: spot.x, y: spot.y };
    }
  }
  return best;
}

function placeGoalKickBall(state: PitchSimState, r: PitchRestartState): void {
  const aim = resolveGoalKickAim(state, r);
  const outSide: -1 | 1 = r.spotY < 0.5 ? -1 : 1;
  const aimOff = aim ? aim.y - 0.5 : 0;
  const side: -1 | 1 = Math.abs(aimOff) < 0.02 ? outSide : aimOff < 0 ? -1 : 1;
  const strength = clamp(Math.abs(aimOff) / 0.3, 0, 1);
  r.spotX = atkX(r.teamIsHome, GOAL_KICK_SPOT_DEPTH);
  r.spotY = 0.5 + side * lerp01(GOAL_KICK_SPOT_MIN_OFF_Y, GOAL_KICK_SPOT_MAX_OFF_Y, strength);
  r.goalKickSide = side;
  r.goalKickAimIdx = aim?.idx;
}

/**
 * Unit direction (metre-true) from the ball to where the goal kick is aimed: the man's planned spot while
 * the keeper backs off (a still mark, never one that creeps with the man), the man himself on the run-up.
 */
function goalKickAimDir(
  state: PitchSimState,
  r: PitchRestartState,
  aimIdx: number | undefined,
  planned = false,
): { ux: number; uy: number } {
  const agents = teamOf(state, r.teamIsHome);
  const a = aimIdx !== undefined ? agents[aimIdx] : undefined;
  const at = a && planned ? goalKickStageSpot(state, r, aimIdx!) : a;
  const tx = at ? at.x : atkX(r.teamIsHome, 0.5);
  const ty = at ? at.y : 0.5;
  const dxM = (tx - r.spotX) * PITCH_LENGTH_M;
  const dyM = (ty - r.spotY) * PITCH_WIDTH_M;
  const len = Math.max(1e-4, Math.hypot(dxM, dyM));
  return { ux: dxM / len, uy: dyM / len };
}

/** His run-up mark: behind the ball on the line of the kick, a step to the goal-centre side. */
export function resolveGoalKickRunUpMark(
  r: Pick<PitchRestartState, 'spotX' | 'spotY' | 'goalKickMode' | 'teamIsHome'>,
  ux: number,
  uy: number,
): { x: number; y: number } {
  const mode = r.goalKickMode ?? 'short_buildup';
  const back = GOAL_KICK_BACKSTEP_M[mode];
  const sideM = GOAL_KICK_BACKSTEP_SIDE_M[mode];
  // the side step goes toward his own goal line first (a ball played square is struck from behind it),
  // then toward the middle of the goal (a ball played up the pitch is struck from the inside)
  const dirX = r.teamIsHome ? 1 : -1;
  let px = -uy;
  let py = ux;
  const sideScore = (qx: number, qy: number) => -qx * dirX * 2 + qy * Math.sign(0.5 - r.spotY);
  if (sideScore(-px, -py) > sideScore(px, py)) {
    px = -px;
    py = -py;
  }
  const xM = -ux * back + px * sideM;
  const yM = -uy * back + py * sideM;
  // never behind his own goal line
  const minX = r.teamIsHome ? 0.012 : 0.012;
  const x = clamp(r.spotX + xM / PITCH_LENGTH_M, r.teamIsHome ? minX : 0.5, r.teamIsHome ? 0.5 : 1 - minX);
  return { x, y: clamp(r.spotY + yM / PITCH_WIDTH_M, 0.3, 0.7) };
}

/** The ready beat of a goal kick: he backs off to his mark facing the ball, and waits there scanning. */
function stepGoalKickSetup(
  state: PitchSimState,
  r: PitchRestartState,
  taker: PlayerAgentState,
  agents: PlayerAgentState[],
  doctrine: TeamTacticalDoctrine,
  dt: number,
): void {
  const { ux, uy } = goalKickAimDir(state, r, r.goalKickAimIdx, true);
  const mark = resolveGoalKickRunUpMark(r, ux, uy);
  const dist = Math.hypot(taker.x - mark.x, taker.y - mark.y);
  // steering resolves his gait every tick (a still man is never left on a frozen stride frame)
  applyAgentSteering({
    agent: taker,
    targetX: mark.x,
    targetY: mark.y,
    sprintDemand: 0.4,
    teammates: agents,
    jockeyBallPos: { x: r.spotX, y: r.spotY },
    doctrine,
    dt,
    skipSeparation: true,
  });
  if (dist <= 0.005) {
    // on his mark: stands up straight over it, eyes on the ball
    taker.vx = 0;
    taker.vy = 0;
    if (taker.spriteActionLockTimer <= 0) taker.spriteAction = 'idle';
    const face = Math.atan2(r.spotY - taker.y, r.spotX - taker.x);
    taker.heading = face;
    taker.facingAngle = face;
    if (Math.abs(Math.cos(face)) > 0.309) taker.facingRight = Math.cos(face) > 0;
  }
}

/** The decision is made: he runs onto the ball for the kick to `target`. */
function beginGoalKickRunUp(state: PitchSimState, r: PitchRestartState, taker: PlayerAgentState, target: PlayerAgentState): void {
  const { ux, uy } = goalKickAimDir(state, r, target.slotIndex);
  const strikeX = r.spotX - (ux * 0.55) / PITCH_LENGTH_M;
  const strikeY = r.spotY - (uy * 0.55) / PITCH_WIDTH_M;
  const distM = Math.hypot((taker.x - strikeX) * PITCH_LENGTH_M, (taker.y - strikeY) * PITCH_WIDTH_M);
  const vMs = Math.max(2.5, taker.profile.baseMaxSpeed * PITCH_LENGTH_M * 0.62);
  const lead = r.goalKickMode === 'short_buildup' ? GOAL_KICK_PASS_STRIKE_LEAD_SEC : GOAL_KICK_POWER_STRIKE_LEAD_SEC;
  const dur = clamp(distM / vMs, Math.max(GOAL_KICK_RUN_UP_MIN_SEC, lead + 0.05), GOAL_KICK_RUN_UP_MAX_SEC);
  r.goalKickRunUp = { timer: 0, dur, targetIdx: target.slotIndex, posed: false };
  state.stats.goalKickRunUps = (state.stats.goalKickRunUps ?? 0) + 1;
}

/** One tick of the run-up; true once he is on the ball (the strike frame) and it is struck now. */
function stepGoalKickRunUp(
  state: PitchSimState,
  r: PitchRestartState,
  taker: PlayerAgentState,
  agents: PlayerAgentState[],
  doctrine: TeamTacticalDoctrine,
  dt: number,
): boolean {
  const run = r.goalKickRunUp;
  if (!run) return true;
  run.timer += dt;
  resetBallToSpot(state, r.spotX, r.spotY, null, null, { isHome: r.teamIsHome, idx: r.takerIdx });
  const { ux, uy } = goalKickAimDir(state, r, run.targetIdx);
  const strikeX = r.spotX - (ux * 0.55) / PITCH_LENGTH_M;
  const strikeY = r.spotY - (uy * 0.55) / PITCH_WIDTH_M;
  const left = Math.max(dt, run.dur - run.timer);
  const dist = Math.hypot(strikeX - taker.x, strikeY - taker.y);
  const need = dist / (Math.max(0.08, taker.profile.baseMaxSpeed) * left);
  applyAgentSteering({
    agent: taker,
    targetX: strikeX,
    targetY: strikeY,
    sprintDemand: clamp(0.5 + need * 0.5, 0.5, 1),
    teammates: agents,
    jockeyBallPos: { x: r.spotX, y: r.spotY },
    doctrine,
    dt,
    skipSeparation: true,
    noArriveSlowdown: true,
    speedBoost: need > 1 ? clamp(need, 1, 1.3) : 1,
  });
  const lead = r.goalKickMode === 'short_buildup' ? GOAL_KICK_PASS_STRIKE_LEAD_SEC : GOAL_KICK_POWER_STRIKE_LEAD_SEC;
  // the strip starts when he is one strike-lead from the ball at his pace (so its strike frame lands on
  // the contact wherever his run-up has him), or once the run-up is overdue
  const speedMs = Math.hypot(taker.vx * PITCH_LENGTH_M, taker.vy * PITCH_WIDTH_M);
  const distM = Math.hypot((strikeX - taker.x) * PITCH_LENGTH_M, (strikeY - taker.y) * PITCH_WIDTH_M);
  const etaSec = distM / Math.max(0.8, speedMs);
  if (!run.posed && (etaSec <= lead || run.timer >= run.dur + 0.45)) {
    run.posed = true;
    run.poseAt = run.timer;
    const aim = Math.atan2(uy / PITCH_WIDTH_M, ux / PITCH_LENGTH_M);
    taker.heading = aim;
    taker.facingAngle = aim;
    if (Math.abs(Math.cos(aim)) > 0.309) taker.facingRight = Math.cos(aim) > 0;
    setAgentPose(taker, r.goalKickMode === 'short_buildup' ? 'pass_kick' : 'power_kick', lead + 0.3, 'none');
    taker.spriteAnimTimer = 0;
  }
  return run.posed && run.timer - (run.poseAt ?? run.timer) >= lead - 1e-9;
}

function planGoalKickMode(state: PitchSimState, r: PitchRestartState): void {
  const agents = teamOf(state, r.teamIsHome);
  const doctrine = r.teamIsHome ? state.homeDoctrine : state.awayDoctrine;
  const oppDoctrine = r.teamIsHome ? state.awayDoctrine : state.homeDoctrine;
  const keeper = agents[r.takerIdx];

  // Target man: the best header of the ball among the forwards (else the most advanced forward)
  let targetIdx = -1;
  let targetScore = -999;
  let hasTargetMan = false;
  let strongTargetMan = false;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const baseDepth = baseDepthOf(state, r.teamIsHome, i);
    if (baseDepth < 0.36) continue;
    const a = agents[i];
    const tall = a.profile.heightTier === 'L' ? 6 : a.profile.heightTier === 'S' ? -5 : 0;
    const isTarget = isLongBallTargetMan(a);
    if (isTarget) hasTargetMan = true;
    if (a.profile.attrs.aer >= STRONG_TARGET_MAN_AER || a.profile.assignedRole === 'target_man') strongTargetMan = true;
    const score =
      a.profile.attrs.aer + tall + a.profile.attrs.phy * 0.3 + baseDepth * 30 -
      Math.abs(baseYOf(state, r.teamIsHome, i, 0.5) - 0.5) * 30 +
      (isTarget ? 12 : 0) +
      (a.profile.assignedRole === 'target_man' ? 10 : 0);
    if (score > targetScore) {
      targetScore = score;
      targetIdx = i;
    }
  }
  // v12.47 the clip goes to the full-back / wing-back on the side their press leaves open
  const clipIdx = pickGoalKickClipTarget(state, r);
  const decision = chooseGoalKickMode({
    doctrine,
    oppDoctrine,
    keeperPlaystyles: keeper?.profile.playstyles ?? [],
    keeperRole: keeper?.profile.assignedRole ?? null,
    keeperKic: keeper?.profile.attrs.gk?.kic ?? 72,
    keeperIq: keeper ? resolveAgentFootballIq(keeper.profile) : 72,
    hasTargetMan,
    strongTargetMan,
    roll: nextSimRng(state),
  });
  r.goalKickMode = targetIdx < 0 ? 'short_buildup' : decision.mode;
  if (r.goalKickMode === 'medium_wide_clip' && clipIdx < 0) r.goalKickMode = 'short_buildup';
  r.goalKickLongIdx = targetIdx;

  if (r.goalKickMode === 'long_kick') {
    r.goalKickTargetIdx = targetIdx;
    // Forwards, wingers and midfielders push into the opponents' half
    const group: number[] = [];
    for (let i = 1; i < agents.length; i += 1) {
      if (agents[i].sentOff) continue; // v12.51 walking off after a red card
      if (baseDepthOf(state, r.teamIsHome, i) >= 0.25) group.push(i);
    }
    if (!group.includes(targetIdx)) group.push(targetIdx);
    r.offerIdxs = group;
    assignLongKickMarker(state, r, targetIdx);
    r.walkDuration = GOAL_KICK_LONG_WALK_SEC;
    r.readyDuration = RESTART_READY_SEC.goal_kick_long;
    state.stats.goalKicksLong += 1;
    return;
  }

  // Short build-up: the two most central defenders, the deepest midfielder, then the full-backs
  const defs: Array<{ idx: number; lateral: number; y: number }> = [];
  let holderIdx = -1;
  let holderDepth = 9;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const baseDepth = baseDepthOf(state, r.teamIsHome, i);
    const y = baseYOf(state, r.teamIsHome, i, 0.5);
    if (baseDepth < 0.25) {
      defs.push({ idx: i, lateral: Math.abs(y - 0.5), y });
    } else if (baseDepth + Math.abs(y - 0.5) * 0.3 < holderDepth) {
      holderDepth = baseDepth + Math.abs(y - 0.5) * 0.3;
      holderIdx = i;
    }
  }
  defs.sort((a, b) => a.lateral - b.lateral || a.idx - b.idx);
  const cbs = defs.slice(0, 2).sort((a, b) => a.y - b.y || a.idx - b.idx);
  const fulls = defs.slice(2, 4);
  const staged: number[] = cbs.map((d) => d.idx);
  while (staged.length < 2) staged.push(holderIdx > 0 ? holderIdx : 1);
  staged.push(holderIdx > 0 && !staged.includes(holderIdx) ? holderIdx : staged[0]);
  for (const f of fulls) staged.push(f.idx);
  r.offerIdxs = staged.filter((idx, k) => staged.indexOf(idx) === k);
  r.walkDuration = GOAL_KICK_SHORT_WALK_SEC;
  r.readyDuration = RESTART_READY_SEC.goal_kick_short;
  if (r.goalKickMode === 'medium_wide_clip') {
    // v12.47 the same build-up shape draws their press in; the wide man pushes up to the touchline
    r.goalKickTargetIdx = clipIdx;
    if (!r.offerIdxs.includes(clipIdx)) r.offerIdxs.push(clipIdx);
    r.walkDuration = GOAL_KICK_LONG_WALK_SEC;
    state.stats.goalKicksClip = (state.stats.goalKicksClip ?? 0) + 1;
    return;
  }
  state.stats.goalKicksShort += 1;
  if (cbs.length >= 2) getBuildupStats(state, r.teamIsHome).goalKickInBoxSplits += 1;
}

/** v12.37 the centre-back who goes up with the target man (goal side of him) for a long goal kick. */
function assignLongKickMarker(state: PitchSimState, r: PitchRestartState, targetIdx: number): void {
  const opps = teamOf(state, !r.teamIsHome);
  const target = teamOf(state, r.teamIsHome)[targetIdx];
  if (!target) return;
  let markerIdx = -1;
  let markerScore = 999;
  for (let i = 1; i < opps.length; i += 1) {
    const o = opps[i];
    if (o.sentOff) continue;
    const cb = o.profile.subPosition === 'CB' ? 0 : 0.2;
    const d = Math.hypot(o.x - atkX(r.teamIsHome, 0.7), o.y - target.y) + cb;
    if (d < markerScore) {
      markerScore = d;
      markerIdx = i;
    }
  }
  if (markerIdx > 0) {
    r.goalKickMarkerIdx = markerIdx;
    r.wallIdxs = [markerIdx];
  }
}

/**
 * v12.47 the wide full-back / wing-back for the medium clip: of the two (base y off the middle, back
 * line), the one on the side with fewer of their men (the side the press leaves).
 */
function pickGoalKickClipTarget(state: PitchSimState, r: PitchRestartState): number {
  const agents = teamOf(state, r.teamIsHome);
  const opps = teamOf(state, !r.teamIsHome);
  let best = -1;
  let bestScore = 999;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const sp = agents[i].profile.subPosition;
    const wideBack = sp === 'LB' || sp === 'RB' || sp === 'LWB' || sp === 'RWB';
    const baseY = baseYOf(state, r.teamIsHome, i, 0.5);
    if (!wideBack && !(baseDepthOf(state, r.teamIsHome, i) < 0.3 && Math.abs(baseY - 0.5) >= 0.22)) continue;
    const side = baseY < 0.5 ? -1 : 1;
    let crowd = 0;
    for (let j = 1; j < opps.length; j += 1) {
      const d = getAttackDepth(r.teamIsHome, opps[j].x);
      if (d > 0.55) continue;
      if ((opps[j].y - 0.5) * side > 0.08) crowd += 1;
    }
    const score = crowd + (wideBack ? 0 : 0.5) + i * 1e-3;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** v12.47 where the clip's wide man waits: high (depth 0.34-0.44) and on the touchline. */
export function resolveGoalKickClipSpot(
  state: PitchSimState,
  r: Pick<PitchRestartState, 'teamIsHome'>,
  idx: number,
): { x: number; y: number } {
  const baseY = baseYOf(state, r.teamIsHome, idx, 0.5);
  const depth = clamp(
    GOAL_KICK_CLIP_TARGET_MIN_DEPTH + (baseDepthOf(state, r.teamIsHome, idx) - 0.12) * 0.4,
    GOAL_KICK_CLIP_TARGET_MIN_DEPTH,
    GOAL_KICK_CLIP_TARGET_MAX_DEPTH,
  );
  return {
    x: atkX(r.teamIsHome, depth),
    y: baseY < 0.5 ? GOAL_KICK_CLIP_TOUCHLINE_Y : 1 - GOAL_KICK_CLIP_TOUCHLINE_Y,
  };
}
/** v12.47 long throw: the specialist comes from this far, the ball hangs higher into the near post. */
export const LONG_THROW_FETCH_RADIUS = 0.3;
export const LONG_THROW_MAX_WALK_SEC = 1.8;
export const LONG_THROW_ARC_MIN_Z = 0.34;
export const LONG_THROW_ARC_MAX_Z = 0.42;
export const LONG_THROW_SPEED = 0.42;
/** v12.47 long_throw_in strip length (8 frames at 12 fps). */
export const LONG_THROW_STRIP_SEC = 0.67;
/** Where the long throw's near-post flicker and far-post runner stand (attacking depth, near-side y). */
export const LONG_THROW_NEAR_POST = { depth: 0.935, y: 0.45 } as const;
export const LONG_THROW_FAR_POST = { depth: 0.925, y: 0.565 } as const;
/** Overhead throw arc peak height band. */
export const THROW_IN_ARC_MIN_Z = 0.22;
export const THROW_IN_ARC_MAX_Z = 0.32;
/** Ball height while the taker holds it behind his head (throw_in frame 1): v13.0 over it (~1.8 m), not at his chin. */
const THROW_IN_HOLD_Z = 0.28;
/** v12.36 throw_in strip: 6 frames over 0.56s (0 chest, 1 behind head, 2 coil, 3 release, 4 follow, 5 recover). */
export const THROW_IN_STRIP_SEC = 0.56;
export const THROW_IN_STRIP_FRAMES = 6;
export const THROW_IN_RELEASE_FRAME = 3;

/** v12.33 open-play free kick: whistle for a rough tackle at most once per this many sim seconds. */
// v12.56 24 -> 16: a half has room for the fouls it really has (the cards come from them)
export const FREE_KICK_COOLDOWN_SEC = 16;
/** The wall stands this far from the ball (m): ten yards and a step the referee allows for. */
export const FREE_KICK_WALL_M = 9.45;
/** ... shoulder to shoulder at this spacing (m). */
const FREE_KICK_WALL_GAP_M = 1.5;
/** From this attacking depth on the free kick is delivered into the box (otherwise a build-up pass). */
export const FREE_KICK_BOX_DELIVERY_DEPTH = 0.62;
/**
 * v12.39 free-kick tiers. Direct (shooting range, central enough): a wall of 3-4, the taker strikes at
 * goal or curls it in. Cross (from 0.62): runners on the offside line attack a curled ball into the box.
 * Build-up (deeper): forward / diagonal outlets only - never a pass back toward his own goal.
 */
export const FREE_KICK_DIRECT_DEPTH = 0.72;
export const FREE_KICK_DIRECT_MAX_Y_OFFSET = 0.24;
export const FREE_KICK_WALL4_DEPTH = 0.8;
export const FREE_KICK_RUNNER_LINE_MIN = 0.8;
export const FREE_KICK_RUNNER_LINE_MAX = 0.86;
/** How far beyond the line the runners attack, and how long before the kick they go. */
export const FREE_KICK_RUNNER_RUN_DEPTH = 0.075;
export const FREE_KICK_RUN_SEC = 0.45;
/** v12.42 direct / box free kick: 3-4 measured steps back from the ball, a pause, then a 0.38s run-up. */
export const FREE_KICK_BACKSTEP_DIST = 0.026;
export const FREE_KICK_BACKSTEP_SEC = 0.55;
export const FREE_KICK_RUN_UP_SEC = 0.38;
/** v12.42 the corner taker raises an arm to signal the routine at the start of his set. */
export const CORNER_SIGNAL_SEC = 0.45;
/** v12.42 the defending keeper waves his wall into line at a direct free kick. */
export const FREE_KICK_GK_GESTURE_SEC = 0.6;
/** v12.42 the thrower holds the ball overhead this long before the throw. */
export const THROW_IN_OVERHEAD_HOLD_SEC = 0.4;
/** v12.42 the two throw-in options swap sides (cross-switch) until this far into the set. */
export const THROW_IN_SWITCH_SEC = 0.3;
/** A build-up free kick is played at least this much forward of the spot. */
export const FREE_KICK_FORWARD_MIN_GAIN = 0.02;
/** Ctrl-point offset of a curled free-kick cross (bends toward goal, away from the keeper). */
export const FREE_KICK_CROSS_CURL_OFFSET = 0.05;
/** v12.39 attacking throw-ins (from this depth) are thrown forward only. */
export const ATTACKING_THROW_IN_DEPTH = 0.64;
/** v12.53 an attacking throw is moved forward of its man by at most this much (m). */
export const THROW_IN_MAX_FORWARD_SHIFT_M = 4;

/**
 * v12.39 corner routine. 75-80% are whipped in (arcZ 0.65-0.85, in- or out-swinging) to four zones:
 * penalty spot, far post, near post (the three best headers) and the box edge (the best shooter left);
 * a fifth man offers the short corner. Two weak headers of the back line stay home. The defenders
 * split into 5 zonal spots, 4 man-markers (goal side) and one outlet left upfield.
 */
export const CORNER_CROSS_SHARE = 0.8;
export const CORNER_INSWING_SHARE = 0.55;
export const CORNER_CROSS_MIN_ARC_Z = 0.65;
export const CORNER_CROSS_MAX_ARC_Z = 0.85;
export const CORNER_CROSS_SPEED = 0.44;
export const CORNER_SWING_CTRL_OFFSET = 0.06;
export const CORNER_ZONE_RUN_SEC = 0.6;
/** v12.53 a corner header target farther than this (normalised, ~8 m) from his mark sprints up to it. */
export const CORNER_CATCH_UP_DIST = 0.08;
export const CORNER_WALK_MIN_SEC = 1.15;
/** v12.42 open-play free kick walk window (the wall and the runners form while the taker places the ball). */
export const FREE_KICK_WALK_MIN_SEC = 1.05;
export const FREE_KICK_WALK_MAX_SEC = 1.45;
export const CORNER_WALK_MAX_SEC = 1.55;
/** v12.47 the quick surprise corner is only on with the kicker this close to the flag already. */
export const CORNER_QUICK_SURPRISE_MAX_TAKER_DIST = 0.09;
export const CORNER_QUICK_WALK_MIN_SEC = 0.6;
export const CORNER_QUICK_WALK_MAX_SEC = 0.8;
export const CORNER_REST_DEFENDERS = 2;
export const CORNER_OUTLET_DEPTH = 0.52;
export const CORNER_MARK_GOAL_SIDE = 0.014;
/** Attacking zones (attack depth, y for a corner taken from the y < 0.5 side). */
export const CORNER_ATTACK_ZONES: readonly { id: string; depth: number; y: number }[] = [
  { id: 'penalty_spot', depth: 0.892, y: 0.5 },
  { id: 'far_post', depth: 0.935, y: 0.565 },
  { id: 'near_post', depth: 0.94, y: 0.455 },
  { id: 'edge', depth: 0.815, y: 0.52 },
];
/**
 * v12.42 the three headers queue in a train by the penalty spot (front: far post, middle: penalty spot,
 * back: near post) and split three ways on the late run.
 */
export const CORNER_TRAIN_STARTS: readonly { depth: number; y: number }[] = [
  { depth: 0.862, y: 0.552 },
  { depth: 0.876, y: 0.545 },
  { depth: 0.848, y: 0.559 },
];
/** Defending zonal spots: near post, the 6-yard line x3, the edge of the box. */
export const CORNER_ZONAL_SPOTS: readonly { id: string; depth: number; y: number }[] = [
  { id: 'near_post', depth: 0.985, y: 0.455 },
  { id: 'six_yard_centre', depth: 0.952, y: 0.5 },
  { id: 'six_yard_near', depth: 0.952, y: 0.445 },
  { id: 'six_yard_far', depth: 0.952, y: 0.555 },
  { id: 'edge', depth: 0.83, y: 0.5 },
];
/** v12.47 a near-post delivery is looped at least this high (short flight, still over the front men). */
export const CORNER_NEAR_POST_MIN_ARC_Z = 0.8;
/** v12.47 how often a corner goes to the routine's own man (the rest: the freest header). */
export const CORNER_ROUTINE_AIM_SHARE = 0.72;
/** v12.47 which zone attacker each routine aims at (0 spot / 1 far post / 2 near post / 3 edge). */
export const CORNER_ROUTINE_AIM_ZONE: Readonly<Record<PitchCornerRoutineId, number>> = {
  inswing_six_yard_crowd: 0,
  near_post_flick_far_post: 2,
  screen_decoy_target_free: 1,
  short_corner_2v1_angle: 0,
  edge_box_volley: 3,
  quick_corner_surprise: 0,
};
/** v12.47 the second man of a short corner comes to the corner of the box for the 2v1. */
export const CORNER_2V1_ANGLE_SPOT = { depth: 0.9, y: 0.24 } as const;
/** v12.47 the six-yard crowd: the penalty-spot zone moves onto the 6-yard line for an in-swinger. */
export const CORNER_SIX_YARD_CROWD_ZONE = { depth: 0.94, y: 0.5 } as const;
/** v12.47 screeners stand this far in front of the keeper / beside the freed target's marker. */
export const CORNER_SCREEN_DEPTH = 0.962;
/** The short-corner option stands ~10m from the flag along the byline. */
const CORNER_SHORT_SPOT = { depth: 0.955, y: 0.15 } as const;
/** Base chance that a won physical tackle is whistled as a foul (average tackler, fresh legs). */
export const OPEN_PLAY_FOUL_BASE_CHANCE = 0.16;
/** Taker must be this close to his stand point before the restart can be taken. */
const RESTART_STAND_RADIUS = 0.02;
/**
 * v12.35: the thrower picks the dead ball up from the line at this speed (no jump into the hands).
 * v13.0 in pitch units / s: about 10-15 m/s of hands gathering it (it was 80-126 m/s, one tick).
 */
export const THROW_IN_PICKUP_SPEED = 0.14;
const THROW_IN_PICKUP_LIFT_SPEED = 1.6;
/**
 * v13.0 the dead ball is thrown / rolled back to the spot at a ball's pace (m/s): quick enough to be there
 * before the taker is set, never the ~55 m/s streak it was.
 */
const BALL_FETCH_MIN_MS = 7;
const BALL_FETCH_MAX_MS = 26;
/** ... and it is on the spot this long before the walk-up ends (s). */
const BALL_FETCH_SETTLE_SEC = 0.12;

export type BallOutOfPlayZone = 'sideline' | 'goal_line' | 'goal_mouth';

/** A ball higher than this between the posts went OVER the bar (not into the goal mouth). */
export const GOAL_MOUTH_MAX_Z = 0.38;

/**
 * Where (if anywhere) a ball at (x, y, z) is out of play. `goal_mouth` is only a ball between the
 * posts AND under the bar; over the bar is a plain `goal_line` exit.
 */
export function classifyBallOutOfPlay(x: number, y: number, z = 0): BallOutOfPlayZone | null {
  if (x < PITCH_LINE_OUT_X_MIN || x > PITCH_LINE_OUT_X_MAX) {
    return y >= GOAL_MOUTH_MIN_Y && y <= GOAL_MOUTH_MAX_Y && z <= GOAL_MOUTH_MAX_Z
      ? 'goal_mouth'
      : 'goal_line';
  }
  if (y < PITCH_LINE_OUT_Y_MIN || y > PITCH_LINE_OUT_Y_MAX) return 'sideline';
  return null;
}

export interface OutOfPlayRestartDecision {
  kind: 'throw_in' | 'goal_kick' | 'corner_kick';
  /** Side that restarts play. */
  teamIsHome: boolean;
  spotX: number;
  spotY: number;
  zone: BallOutOfPlayZone;
}

/**
 * v12.35 single source of truth for "whose ball is it" once the ball is out (pure, no state):
 * - touch line: throw-in for the side that did NOT touch it last
 * - goal line, last touch by the ATTACKING side: goal kick for the defending side
 * - goal line, last touch by the DEFENDING side (keeper included): corner for the attacking side
 * The home side defends x = 0, the away side x = 1. With no recorded touch the side in possession
 * is taken as the last to play the ball.
 */
export function resolveOutOfPlayRestartDecision(input: {
  x: number;
  y: number;
  z?: number;
  lastTouchTeamIsHome: boolean | null;
  possessionIsHome: boolean;
}): OutOfPlayRestartDecision | null {
  const zone = classifyBallOutOfPlay(input.x, input.y, input.z ?? 0);
  if (!zone) return null;
  const lastTouchHome = input.lastTouchTeamIsHome ?? input.possessionIsHome;
  if (zone === 'sideline') {
    return {
      kind: 'throw_in',
      teamIsHome: !lastTouchHome,
      spotX: clamp(input.x, 0.05, 0.95),
      spotY: input.y < 0.5 ? 0.012 : 0.988,
      zone,
    };
  }
  const defendingIsHome = input.x < 0.5;
  const attackingIsHome = !defendingIsHome;
  if (lastTouchHome === defendingIsHome) {
    return {
      kind: 'corner_kick',
      teamIsHome: attackingIsHome,
      // v12.38: on the arc at the flag (was 0.982 / 0.036-0.964, a metre inside the pitch)
      spotX: resolveCornerArcSpot(attackingIsHome, input.y < 0.5).x,
      spotY: resolveCornerArcSpot(attackingIsHome, input.y < 0.5).y,
      zone,
    };
  }
  return {
    kind: 'goal_kick',
    teamIsHome: defendingIsHome,
    spotX: atkX(defendingIsHome, 0.055),
    spotY: input.y < 0.5 ? 0.44 : 0.56,
    zone,
  };
}

/**
 * True when the whole ball is beyond a line. v12.52 Law 9: once it is over it is out, on the ground or
 * in the air, even if it curls or bounces back (it used to count a ball coming back in at pace as still
 * in play). A throw-in / corner struck from outside the lines is the one ball travelling INTO the
 * pitch from out there - callers rule it out with isRestartDeliveryEnteringPlay.
 */
export function isBallLeavingPlay(ball: Pick<BallState, 'x' | 'y'> & Partial<Pick<BallState, 'vx' | 'vy'>>): boolean {
  return isBallWhollyOverLine(ball.x, ball.y);
}

export function isBallOutOfPlay(ball: Pick<BallState, 'x' | 'y'>): boolean {
  return classifyBallOutOfPlay(ball.x, ball.y) !== null;
}

/**
 * v12.38 a restart delivery struck from outside the lines (a throw-in from the apron, a corner from
 * the arc) that is still on its first metres into the pitch: never a new out-of-play event, however
 * flat its line (a short corner along the byline included).
 */
export function isRestartDeliveryEnteringPlay(
  ball: Pick<
    BallState,
    'x' | 'y' | 'originX' | 'originY' | 'destX' | 'destY' | 'flightProgress' | 'ownerIdx' | 'flightType'
  >,
): boolean {
  if (ball.ownerIdx !== null || ball.flightProgress >= 1 || ball.flightType === 'shot') return false;
  if (classifyBallOutOfPlay(ball.originX, ball.originY) === null) return false;
  if (classifyBallOutOfPlay(ball.destX, ball.destY) !== null) return false;
  return Math.hypot(ball.x - ball.originX, ball.y - ball.originY) <= RESTART_DELIVERY_ENTRY_RADIUS;
}

/** v12.33: the throw_in strip frame the taker is on (one-shot, stationary timer rate). */
export function resolveThrowInLocalFrame(spriteAnimTimer: number): number {
  const progress =
    Math.max(0, spriteAnimTimer) / (THROW_IN_STRIP_SEC * PITCH_ANIM_TIMER_RATES.default.base);
  return Math.min(THROW_IN_STRIP_FRAMES - 1, Math.floor(progress * THROW_IN_STRIP_FRAMES));
}

/**
 * v12.33: where the ball sits in the taker's hands on each throw_in frame.
 * `behind` is the distance behind the taker toward the touch line, `z` the ball height.
 */
export function resolveThrowInHandHold(localFrame: number): { behind: number; z: number } {
  if (localFrame <= 0) return { behind: 0.003, z: 0.18 };
  if (localFrame === 1) return { behind: 0.013, z: THROW_IN_HOLD_Z };
  if (localFrame === 2) return { behind: 0.008, z: THROW_IN_HOLD_Z + 0.02 };
  return { behind: 0.004, z: 0.31 };
}

/**
 * v12.33: chance that a won physical tackle is a foul. Clumsy (low `def`) or tired tacklers foul more:
 * ~14-18% for an average defender, higher late in the game.
 */
export function resolveOpenPlayFoulChance(
  tackler: Pick<PlayerAgentState, 'staminaPct'> & {
    readonly profile: { readonly attrs: { readonly def: number } };
  },
): number {
  const def = tackler.profile.attrs.def;
  // staminaPct is 0..100: a tired tackler (fatigue load up to ~0.28) arrives late more often
  const tired = resolveFatigueLoad(tackler.staminaPct);
  return clamp(OPEN_PLAY_FOUL_BASE_CHANCE + (70 - def) * 0.0026 + tired * 0.36, 0.1, 0.26);
}

/**
 * v12.48 a shoulder-to-shoulder duel ends in a foul for a reason, not a dice roll:
 * - the defender who has been beaten drags / trips the man breaking away from him (tactical foul), more
 *   so when the carrier is running onto open space at pace, when he is tired or a weaker defender;
 * - the defender who wins the ball has fouled only when he went through the man from behind / the side.
 * A clean front-on tackle is (almost) never whistled.
 */
/** v12.48 share of the beaten defender's tactical foul left around his own box (~25 m out). */
export const DUEL_FOUL_NEAR_BOX_SHARE = 0.5;
/** v12.48 attack depth from which a duel counts as around the defender's own box. */
export const DUEL_FOUL_NEAR_BOX_DEPTH = 0.76;

export function resolveDuelFoulChance(params: {
  def: number;
  staminaPct: number;
  /** the carrier won the duel (the defender is beaten) */
  defenderBeaten: boolean;
  /** 0..1 how much the defender came from behind the carrier's running line */
  fromBehind: number;
  /** carrier pace in pitch units / s at the start of the duel */
  carrierPace: number;
  /** the carrier breaks through midfield into the opponents' half (a counter worth stopping) */
  breakingForward: boolean;
  /** the duel is around the defender's own box: a free kick there costs, so he stays on his feet */
  nearOwnBox?: boolean;
}): number {
  const tired = resolveFatigueLoad(params.staminaPct);
  const weakDef = clamp((70 - params.def) * 0.004, -0.06, 0.12);
  const behind = clamp(params.fromBehind, 0, 1);
  if (params.defenderBeaten) {
    const pace = clamp((params.carrierPace - 0.06) * 1.6, 0, 0.1);
    const chance = clamp(
      0.05 + (params.breakingForward ? 0.08 : 0) + behind * 0.1 + pace + weakDef + tired * 0.25,
      0.03,
      0.3,
    );
    return params.nearOwnBox ? chance * DUEL_FOUL_NEAR_BOX_SHARE : chance;
  }
  return clamp(0.012 + behind * 0.3 + weakDef * 0.6 + tired * 0.22, 0.005, 0.36);
}

/**
 * v12.33: inside the fouling side's own penalty area (no open-play penalties: those are Director-only).
 * Home defends x = 0, away defends x = 1.
 */
export function isInsideOwnPenaltyArea(defenderIsHome: boolean, x: number, y: number): boolean {
  // v12.54 the one Law 1 box (was 16.8 m deep x 35.4 m across, narrower than the white lines)
  return isInsidePenaltyBox(defenderIsHome ? x : 1 - x, y);
}

/** Dead ball where it lies (e.g. a shot dragged wide past the byline): no roll, no bounce. */
export function settleBallOutOfPlay(state: PitchSimState): void {
  const b = state.ball;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.z = 0;
  b.prevX = b.x;
  b.prevY = b.y;
  b.prevZ = 0;
  b.spinZ = 0;
  b.spinY = 0;
  b.wobbleAmp = 0;
  b.flightType = 'loose';
  b.flightProgress = 1;
  b.shotStyle = null;
  b.ownerTeamIsHome = null;
  b.ownerIdx = null;
  b.passTargetTeamIsHome = null;
  b.passTargetIdx = null;
  b.passPattern = null;
  b.receptionWindow = 0;
  b.trail = [];
}

/** v13.0 a man asked to give ten yards settles this far off the spot (m): just outside the 9.15 m. */
export const FREE_KICK_RETREAT_M = 9.6;

/**
 * v13.0 Law 13: at a free kick that is not taken quickly every opponent goes ten yards off, not only the
 * wall. A place inside the circle is slid straight out of it (a place on the spot itself: goal side).
 */
export function resolveFreeKickRetreat(
  r: Pick<PitchRestartState, 'kind' | 'quick' | 'phase' | 'teamIsHome' | 'spotX' | 'spotY'>,
  isHome: boolean,
  place: { readonly x: number; readonly y: number },
): { x: number; y: number } | null {
  if (r.kind !== 'free_kick' || r.quick || r.phase === 'release' || r.teamIsHome === isHome) return null;
  let dx = (place.x - r.spotX) * 105;
  let dy = (place.y - r.spotY) * 68;
  let d = Math.hypot(dx, dy);
  if (d >= FREE_KICK_RETREAT_M) return null;
  if (d < 0.5) {
    dx = r.teamIsHome ? 1 : -1;
    dy = 0;
    d = 1;
  }
  return {
    x: clamp(r.spotX + ((dx / d) * FREE_KICK_RETREAT_M) / 105, 0.015, 0.985),
    y: clamp(r.spotY + ((dy / d) * FREE_KICK_RETREAT_M) / 68, 0.02, 0.98),
  };
}

/** True when this agent is moved by the restart routine (tactical AI leaves him alone). */
export function isRestartActor(state: PitchSimState, isHome: boolean, idx: number): boolean {
  const r = state.restart;
  if (!r) return false;
  return isActorOfRestart(r, isHome, idx);
}

/**
 * v12.39: true for a player the restart routine already moved on this very tick (the restart was
 * released this tick) - the team update skips him once so no one is stepped twice in one tick.
 */
export function wasSteeredByRestartThisTick(state: PitchSimState, isHome: boolean, idx: number): boolean {
  const rel = state.restartReleasedAt;
  if (!rel || rel.simTime !== state.simTime) return false;
  return isActorOfRestart(rel.restart, isHome, idx);
}

function isActorOfRestart(r: PitchRestartState, isHome: boolean, idx: number): boolean {
  if (r.teamIsHome !== isHome) {
    return (
      (r.wallIdxs?.includes(idx) ?? false) ||
      (r.cornerZonal?.some((z) => z.idx === idx) ?? false) ||
      (r.cornerMarkers?.some((m) => m.defIdx === idx) ?? false) ||
      (idx > 0 && r.cornerOutletIdx === idx)
    );
  }
  // v12.48 the free-kick lay-off man and the screens are stepped by the restart routine too
  return (
    r.takerIdx === idx ||
    r.offerIdxs.includes(idx) ||
    (r.kind === 'free_kick' && r.fkLayoffIdx === idx && r.fkLayoffSpot !== undefined) ||
    (r.kind === 'free_kick' && (r.fkScreenIdxs?.includes(idx) ?? false)) ||
    (r.kind === 'corner_kick' && (r.cornerScreenIdxs?.includes(idx) ?? false))
  );
}

function teamOf(state: PitchSimState, isHome: boolean): PlayerAgentState[] {
  return isHome ? state.homeAgents : state.awayAgents;
}

function isWideRole(agent: PlayerAgentState): boolean {
  const sp = agent.profile.subPosition;
  return (
    sp === 'LB' ||
    sp === 'RB' ||
    sp === 'LWB' ||
    sp === 'RWB' ||
    sp === 'LM' ||
    sp === 'RM' ||
    sp === 'LW' ||
    sp === 'RW'
  );
}

function isMidfieldRole(agent: PlayerAgentState): boolean {
  const sp = agent.profile.subPosition;
  return sp === 'CM' || sp === 'CDM' || sp === 'CAM' || sp === 'LM' || sp === 'RM';
}

function nearestOutfield(
  agents: PlayerAgentState[],
  x: number,
  y: number,
  filter?: (a: PlayerAgentState) => boolean,
  exclude: readonly number[] = [],
): PlayerAgentState | null {
  let best: PlayerAgentState | null = null;
  let bestD = 999;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    const a = agents[i];
    if (exclude.includes(i) || a.sentOff) continue;
    if (filter && !filter(a)) continue;
    const d = Math.hypot(a.x - x, a.y - y);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

/** v12.38 where the corner kicker's run-up ends: just behind the ball on his line from the start. */
export function resolveCornerKickPoint(
  r: Pick<PitchRestartState, 'teamIsHome' | 'spotX' | 'spotY'>,
): { x: number; y: number } {
  const start = resolveCornerKickerStart(r.teamIsHome, r.spotY < 0.5);
  const dx = start.x - r.spotX;
  const dy = start.y - r.spotY;
  const d = Math.max(1e-6, Math.hypot(dx, dy));
  return { x: r.spotX + (dx / d) * 0.012, y: r.spotY + (dy / d) * 0.012 };
}

/** v12.38 only the throw-in taker and the corner kicker take their restart from the apron. */
export function isOutsideLinesRestart(kind: PitchRestartKind): boolean {
  return kind === 'throw_in' || kind === 'corner_kick';
}

/**
 * Where the taker stands to take the restart. v12.38: the throw-in taker stands on the apron behind
 * the touch line, the corner kicker behind the flag (both outside the lines); the others on the pitch.
 */
export function restartStandPoint(
  r: Pick<PitchRestartState, 'kind' | 'teamIsHome' | 'spotX' | 'spotY'>,
): { x: number; y: number } {
  if (r.kind === 'throw_in') {
    return { x: clamp(r.spotX, 0.04, 0.96), y: r.spotY < 0.5 ? THROW_IN_TAKER_Y_MIN : THROW_IN_TAKER_Y_MAX };
  }
  if (r.kind === 'corner_kick') {
    return resolveCornerKickerStart(r.teamIsHome, r.spotY < 0.5);
  }
  if (r.kind === 'free_kick') {
    // A short run-up behind the ball, on the line to the goal he attacks
    const goalX = r.teamIsHome ? 1 : 0;
    const gx = goalX - r.spotX;
    const gy = 0.5 - r.spotY;
    const g = Math.max(1e-5, Math.hypot(gx, gy));
    return {
      x: clamp(r.spotX - (gx / g) * 0.014, 0.032, 0.968),
      y: clamp(r.spotY - (gy / g) * 0.014, 0.04, 0.96),
    };
  }
  // Goal kick: keeper stands just behind the ball, facing upfield
  const dir = r.teamIsHome ? 1 : -1;
  return { x: clamp(r.spotX - dir * 0.012, 0.032, 0.968), y: r.spotY };
}

function offerSpot(r: PitchRestartState, k: number): { x: number; y: number } {
  const inward = r.spotY < 0.5 ? 1 : -1;
  const dir = r.teamIsHome ? 1 : -1;
  // v12.39: free kicks place runners on the line / forward outlets, corners their zones + short option
  const fkSpot = r.kind === 'free_kick' ? r.fkOfferSpots?.[k] : undefined;
  if (fkSpot) return fkSpot;
  if (r.kind === 'corner_kick') {
    const zone = r.cornerZones?.[k];
    if (zone) return r.cornerStarts?.[k] ?? zone;
    return resolveCornerShortSpot(r);
  }
  if (r.kind === 'free_kick') {
    // Short options either side of the ball, clear of the wall
    return {
      x: clamp(r.spotX - dir * 0.05, 0.06, 0.94),
      y: clamp(r.spotY + (k === 0 ? inward : -inward) * 0.11, 0.08, 0.92),
    };
  }
  if (r.kind === 'throw_in' && r.throwRoutine === 'long_throw' && k <= 1) {
    // v12.47 long throw: near-post flicker / far-post runner
    const post = k === 0 ? LONG_THROW_NEAR_POST : LONG_THROW_FAR_POST;
    return { x: atkX(r.teamIsHome, post.depth), y: r.spotY < 0.5 ? post.y : 1 - post.y };
  }
  if (r.kind === 'throw_in' && k === 2) {
    // v12.47 the third option: the safe ball infield (an attacking throw still only goes forward)
    const attacking = getAttackDepth(r.teamIsHome, r.spotX) >= ATTACKING_THROW_IN_DEPTH;
    return {
      x: clamp(r.spotX + dir * (attacking ? 0.05 : -0.08), 0.06, 0.94),
      y: clamp(r.spotY + inward * (attacking ? 0.26 : 0.12), 0.1, 0.9),
    };
  }
  if (k === 0 || (r.kind === 'throw_in' && r.throwRoutine === 'long_throw')) {
    // Short option down the line
    return { x: clamp(r.spotX + dir * 0.07, 0.06, 0.94), y: clamp(r.spotY + inward * 0.1, 0.08, 0.92) };
  }
  // Inside option, checking back toward the taker (v12.39: an attacking throw-in only goes forward)
  const attackingThrow = r.kind === 'throw_in' && getAttackDepth(r.teamIsHome, r.spotX) >= ATTACKING_THROW_IN_DEPTH;
  return {
    x: clamp(r.spotX + dir * (attackingThrow ? 0.03 : -0.03), 0.06, 0.94),
    y: clamp(r.spotY + inward * 0.17, 0.12, 0.88),
  };
}

/**
 * v12.33: wall slot k of n, ten yards from the ball on the line to the defended goal.
 * v13.0 measured in metres: across the pitch the wall used to stand only 6-7 m off.
 */
export function freeKickWallSpot(
  spotX: number,
  spotY: number,
  attackingIsHome: boolean,
  k: number,
  n: number,
): { x: number; y: number } {
  const goalX = attackingIsHome ? 1 : 0;
  const gx = (goalX - spotX) * 105;
  const gy = (0.5 - spotY) * 68;
  const g = Math.max(1e-5, Math.hypot(gx, gy));
  const ux = gx / g;
  const uy = gy / g;
  const off = (k - (n - 1) * 0.5) * FREE_KICK_WALL_GAP_M;
  return {
    x: clamp(spotX + (ux * FREE_KICK_WALL_M - uy * off) / 105, 0.03, 0.97),
    y: clamp(spotY + (uy * FREE_KICK_WALL_M + ux * off) / 68, 0.04, 0.96),
  };
}

function pressureAt(state: PitchSimState, teamIsHome: boolean, x: number, y: number): number {
  const opps = teamOf(state, !teamIsHome);
  let p = 0;
  for (let i = 1; i < opps.length; i += 1) {
    if (opps[i].sentOff) continue;
    const d = Math.hypot(opps[i].x - x, opps[i].y - y);
    if (d < 0.12) p += 0.12 - d;
  }
  return p;
}

/** v12.39 y of a corner landmark given for the y < 0.5 side, mirrored for a corner from the other side. */
function cornerYOf(r: Pick<PitchRestartState, 'spotY'>, nearY: number): number {
  return r.spotY < 0.5 ? nearY : 1 - nearY;
}

function cornerPoint(r: Pick<PitchRestartState, 'teamIsHome' | 'spotY'>, depth: number, nearY: number): { x: number; y: number } {
  return { x: atkX(r.teamIsHome, depth), y: cornerYOf(r, nearY) };
}

function isRestDefenceRole(agent: PlayerAgentState): boolean {
  const sp = agent.profile.subPosition;
  return sp === 'CB' || sp === 'LB' || sp === 'RB' || sp === 'LWB' || sp === 'RWB' || sp === 'CDM';
}

function isForwardRole(agent: PlayerAgentState): boolean {
  const sp = agent.profile.subPosition;
  return sp === 'ST' || sp === 'LW' || sp === 'RW' || sp === 'CAM';
}

/** v12.39 where the short-corner option shows for the ball. */
export function resolveCornerShortSpot(r: Pick<PitchRestartState, 'teamIsHome' | 'spotY'>): { x: number; y: number } {
  return cornerPoint(r, CORNER_SHORT_SPOT.depth, CORNER_SHORT_SPOT.y);
}

/**
 * v12.39 corner plan: delivery (cross 80% / short), swing, the four zone attackers + the short option,
 * two rest defenders kept home, and the defending shape (zonal / man-markers / one outlet).
 */
function planCornerKick(state: PitchSimState, r: PitchRestartState, quickOnly: boolean): void {
  const agents = teamOf(state, r.teamIsHome);
  const opps = teamOf(state, !r.teamIsHome);
  const doctrine = r.teamIsHome ? state.homeDoctrine : state.awayDoctrine;
  const oppDoctrine = r.teamIsHome ? state.awayDoctrine : state.homeDoctrine;
  const kicker = agents[r.takerIdx];

  // Rest defence: the two weakest headers of the back line / the holder stay home
  const rest = agents
    .filter((a) => a.slotIndex !== 0 && !a.sentOff && a.slotIndex !== r.takerIdx && isRestDefenceRole(a))
    .sort((a, b) => a.profile.attrs.aer - b.profile.attrs.aer || a.slotIndex - b.slotIndex)
    .slice(0, CORNER_REST_DEFENDERS)
    .map((a) => a.slotIndex);
  // v12.51 a man sent off (walking off) is in no set-piece plan
  const pool = agents.filter((a) => a.slotIndex !== 0 && !a.sentOff && a.slotIndex !== r.takerIdx && !rest.includes(a.slotIndex));
  const headers = [...pool].sort(
    (a, b) => b.profile.attrs.aer - a.profile.attrs.aer || a.slotIndex - b.slotIndex,
  );
  const offerIdxs: number[] = [];
  for (let k = 0; k < 3 && k < headers.length; k += 1) offerIdxs.push(headers[k].slotIndex);
  const edge = pool
    .filter((a) => !offerIdxs.includes(a.slotIndex))
    .sort((a, b) => b.profile.attrs.sho - a.profile.attrs.sho || a.slotIndex - b.slotIndex)[0];
  if (edge) offerIdxs.push(edge.slotIndex);

  // v12.47 the routine: the manager's identity, the kicker's delivery / IQ, the target in the air
  const quickRoll = nextSimRng(state);
  const kickerNearFlag =
    kicker !== undefined && Math.hypot(kicker.x - r.spotX, kicker.y - r.spotY) <= CORNER_QUICK_SURPRISE_MAX_TAKER_DIST;
  const plan = planCornerTacticalRoutine({
    tactic: doctrine.tactic,
    managerTraitId: doctrine.managerTraitId,
    kickerCro: kicker?.profile.attrs.cro ?? 70,
    kickerIq: kicker ? resolveAgentFootballIq(kicker.profile) : 70,
    bestTargetAer: headers[0]?.profile.attrs.aer ?? 70,
    setPieceFocus: doctrine.setPieceFocus,
    edgeShooterSho: edge?.profile.attrs.sho ?? 70,
    setPieceShift: doctrine.styleShift?.setPiece ?? 0,
    roll: nextSimRng(state),
    swingRoll: nextSimRng(state),
    // v12.47 the surprise needs the kicker already at the flag (else the roll can never pick it)
    quickRoll: kickerNearFlag ? quickRoll : 1,
  });
  const routine = quickOnly ? 'short_corner_2v1_angle' : plan.routine;
  r.cornerRoutine = routine;
  r.cornerDelivery = quickOnly ? 'short' : plan.delivery;
  r.cornerSwing = plan.swing;
  if (routine === 'quick_corner_surprise') {
    // taken before the box is set: a quick walk and a short ready beat, no wipe
    r.quick = true;
    r.walkDuration = Math.min(r.walkDuration, CORNER_QUICK_WALK_MAX_SEC);
    r.readyDuration = RESTART_READY_SEC.corner_kick_quick;
  }
  if (routine === 'screen_decoy_target_free' && offerIdxs.length >= 2) {
    // the best header attacks the far post while the decoys and screens drag the markers
    const t = offerIdxs[0];
    offerIdxs[0] = offerIdxs[1];
    offerIdxs[1] = t;
  }
  const routines = (state.stats.cornerRoutines ??= {});
  routines[routine] = (routines[routine] ?? 0) + 1;

  const zones = offerIdxs.map((_, k) =>
    k === 0 && routine === 'inswing_six_yard_crowd'
      ? cornerPoint(r, CORNER_SIX_YARD_CROWD_ZONE.depth, CORNER_SIX_YARD_CROWD_ZONE.y)
      : cornerPoint(r, CORNER_ATTACK_ZONES[k].depth, CORNER_ATTACK_ZONES[k].y),
  );
  const starts = offerIdxs.map((_, k) =>
    k < CORNER_TRAIN_STARTS.length ? cornerPoint(r, CORNER_TRAIN_STARTS[k].depth, CORNER_TRAIN_STARTS[k].y) : zones[k],
  );
  const shortOpt = nearestOutfield(agents, r.spotX, r.spotY, undefined, [r.takerIdx, ...offerIdxs, ...rest]);
  if (shortOpt) offerIdxs.push(shortOpt.slotIndex);
  r.offerIdxs = offerIdxs;
  r.cornerZones = zones;
  r.cornerStarts = starts;
  // v12.47 screeners: the spare attackers block the keeper's path / the freed target's marker
  const spare = pool
    .filter((a) => !offerIdxs.includes(a.slotIndex))
    .sort((a, b) => b.profile.attrs.phy - a.profile.attrs.phy || a.slotIndex - b.slotIndex);
  r.cornerScreenIdxs = r.cornerDelivery === 'cross' ? spare.slice(0, plan.screens).map((a) => a.slotIndex) : [];

  // Defending shape: one outlet upfield, the best headers mark the zone attackers, the rest go zonal
  let outlet: PlayerAgentState | null = null;
  let outletDepth = -1;
  for (const preferForward of [true, false]) {
    for (let i = 1; i < opps.length; i += 1) {
      const a = opps[i];
      if (a.sentOff || (preferForward && !isForwardRole(a))) continue;
      const depth = getAttackDepth(!r.teamIsHome, a.x);
      if (depth > outletDepth) {
        outletDepth = depth;
        outlet = a;
      }
    }
    if (outlet) break;
  }
  r.cornerOutletIdx = outlet?.slotIndex ?? null;
  // v12.47 the defending shape: zonal / man-to-man / hybrid, keeper depth by the swing, outlets
  const aerTop = opps
    .filter((a) => a.slotIndex !== 0 && !a.sentOff)
    .map((a) => a.profile.attrs.aer)
    .sort((a, b) => b - a)
    .slice(0, 6);
  const shape = planCornerDefensiveShape({
    tactic: oppDoctrine.tactic,
    managerTraitId: oppDoctrine.managerTraitId,
    defendersAer: aerTop.length > 0 ? aerTop.reduce((sum, v) => sum + v, 0) / aerTop.length : 70,
    swing: r.cornerSwing ?? 1,
    protectUrgency: oppDoctrine.protectUrgency,
    attackUrgency: oppDoctrine.attackUrgency,
  });
  r.cornerDefScheme = shape.scheme;
  r.cornerKeeperDepth = shape.keeperDepth;
  const shapes = (state.stats.cornerDefShapes ??= {});
  shapes[shape.scheme] = (shapes[shape.scheme] ?? 0) + 1;
  r.cornerExtraOutletIdx = null;
  if (shape.counterOutlets === 2) {
    let second: PlayerAgentState | null = null;
    let secondDepth = -1;
    for (let i = 1; i < opps.length; i += 1) {
      if (i === r.cornerOutletIdx || opps[i].sentOff || !isForwardRole(opps[i])) continue;
      const depth = getAttackDepth(!r.teamIsHome, opps[i].x);
      if (depth > secondDepth) {
        secondDepth = depth;
        second = opps[i];
      }
    }
    r.cornerExtraOutletIdx = second?.slotIndex ?? null;
  }
  const defPool = opps
    .filter((a) => a.slotIndex !== 0 && !a.sentOff && a.slotIndex !== r.cornerOutletIdx && a.slotIndex !== r.cornerExtraOutletIdx)
    .sort((a, b) => b.profile.attrs.aer - a.profile.attrs.aer || a.slotIndex - b.slotIndex);
  const markers: { defIdx: number; atkIdx: number }[] = [];
  const zoneAttackers = Math.min(zones.length, CORNER_ATTACK_ZONES.length);
  for (let k = 0; k < zoneAttackers && k < defPool.length; k += 1) {
    markers.push({ defIdx: defPool[k].slotIndex, atkIdx: offerIdxs[k] });
  }
  const zonal: { idx: number; x: number; y: number }[] = [];
  for (let k = 0; k < CORNER_ZONAL_SPOTS.length && markers.length + k < defPool.length; k += 1) {
    const spot = cornerPoint(r, CORNER_ZONAL_SPOTS[k].depth, CORNER_ZONAL_SPOTS[k].y);
    zonal.push({ idx: defPool[markers.length + k].slotIndex, x: spot.x, y: spot.y });
  }
  r.cornerMarkers = markers;
  r.cornerZonal = zonal;
}

/**
 * v12.39 control point of a curled corner / free-kick cross. `swing` 1 bends the ball toward the goal
 * (the path bulges back into the field), -1 away from it. The bend is the largest of `maxOffset`,
 * 3/4, 1/2, 1/4 of it (or none) whose real rigid-body flight stays inside the lines past the first
 * metres (an out-swinger from the arc must not run over the byline).
 */
export function resolveCurledCrossCtrl(params: {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  attackIsHome: boolean;
  swing: 1 | -1;
  maxArcZ: number;
  speed: number;
  maxOffset: number;
}): { x: number; y: number; offset: number } {
  const { fromX, fromY, toX, toY, attackIsHome, swing, maxArcZ, speed, maxOffset } = params;
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy);
  const midX = (fromX + toX) * 0.5;
  const midY = (fromY + toY) * 0.5;
  if (dist < 1e-4) return { x: midX, y: midY, offset: 0 };
  // Unit normal of the chord, pointing back into the field (away from the goal line attacked)
  let nx = -dy / dist;
  let ny = dx / dist;
  if (nx * (attackIsHome ? -1 : 1) < 0) {
    nx = -nx;
    ny = -ny;
  }
  // The same normal launchBallFlight measures the bend along
  const lnx = -dy / dist;
  const lny = dx / dist;
  const timing = resolvePassFlightTiming('cross', dist, speed, maxArcZ, meterDist(dx, dy));
  const margin = 0.004;
  for (const share of [1, 0.75, 0.5, 0.25, 0]) {
    const offset = maxOffset * share;
    const cx = midX + nx * offset * swing;
    const cy = midY + ny * offset * swing;
    if (offset <= 0) return { x: cx, y: cy, offset: 0 };
    const curve = clamp(0.5 * ((cx - midX) * lnx + (cy - midY) * lny), -0.06, 0.06);
    const launch = solvePassLaunch({
      fromX,
      fromY,
      fromZ: 0,
      toX,
      toY,
      duration: timing.duration,
      aerial: timing.aerial,
      curve,
    });
    let inside = true;
    for (let i = 0; i + 1 < launch.path.length; i += 3) {
      const px = launch.path[i];
      const py = launch.path[i + 1];
      if (Math.hypot(px - fromX, py - fromY) <= RESTART_DELIVERY_ENTRY_RADIUS) continue;
      if (
        px < CORNER_CURVE_LINE_CLEARANCE + margin ||
        px > 1 - CORNER_CURVE_LINE_CLEARANCE - margin ||
        py < CORNER_CURVE_LINE_CLEARANCE + margin ||
        py > 1 - CORNER_CURVE_LINE_CLEARANCE - margin
      ) {
        inside = false;
        break;
      }
    }
    if (inside) return { x: cx, y: cy, offset: offset * swing };
  }
  return { x: midX, y: midY, offset: 0 };
}

/** v12.39 the defending side of a corner: zonal spots, goal-side markers and the outlet. */
/** v13.0 the room a man takes on his spot in the box (m). */
const CORNER_ZONE_BODY_M = 1.05;

function stepCornerDefenders(state: PitchSimState, r: PitchRestartState, dt: number): void {
  const opps = teamOf(state, !r.teamIsHome);
  const agents = teamOf(state, r.teamIsHome);
  const oppDoctrine = r.teamIsHome ? state.awayDoctrine : state.homeDoctrine;
  const faceBall = (a: PlayerAgentState) => {
    const face = Math.atan2(state.ball.y - a.y, state.ball.x - a.x);
    a.heading = face;
    a.facingAngle = face;
    if (Math.abs(Math.cos(face)) > 0.309) a.facingRight = Math.cos(face) > 0;
  };
  for (const z of r.cornerZonal ?? []) {
    const d = opps[z.idx];
    if (!d) continue;
    // v13.0 a runner waiting on that very spot: he stands goal side of him, not inside him
    const taken = agents.some((a) => !a.sentOff && meterDist(a.x - z.x, a.y - z.y) < CORNER_ZONE_BODY_M);
    applyAgentSteering({
      agent: d,
      targetX: taken ? z.x + ((r.teamIsHome ? 1 : -1) * CORNER_ZONE_BODY_M) / 105 : z.x,
      targetY: z.y,
      sprintDemand: 0.85,
      teammates: opps,
      doctrine: oppDoctrine,
      dt,
      skipSeparation: true,
      isDefendingTeam: true,
    });
    if (Math.hypot(d.x - z.x, d.y - z.y) < 0.014) faceBall(d);
  }
  // v12.47 scheme: man-to-man stays tight on his man, zonal markers hold the space between their man
  // and the six-yard line, hybrid as v12.39. The target a screen frees is picked up late.
  const freedIdx = r.cornerRoutine === 'screen_decoy_target_free' ? r.offerIdxs[1] : undefined;
  const screened = (r.cornerScreenIdxs?.length ?? 0) > 0;
  for (const m of r.cornerMarkers ?? []) {
    const d = opps[m.defIdx];
    const a = agents[m.atkIdx];
    if (!d || !a) continue;
    const mark = resolveCornerMarkerSpot(r, a);
    // v13.0 ... and beside another of theirs who stands on his mark
    const taken = agents.some((o) => o !== a && !o.sentOff && meterDist(o.x - mark.x, o.y - mark.y) < CORNER_ZONE_BODY_M);
    applyAgentSteering({
      agent: d,
      targetX: taken ? mark.x + ((r.teamIsHome ? 1 : -1) * CORNER_ZONE_BODY_M) / 105 : mark.x,
      targetY: mark.y,
      sprintDemand: screened && m.atkIdx === freedIdx ? 0.55 : 0.95,
      teammates: opps,
      doctrine: oppDoctrine,
      dt,
      skipSeparation: true,
      isDefendingTeam: true,
    });
  }
  for (const outletIdx of [r.cornerOutletIdx, r.cornerExtraOutletIdx]) {
    const o = outletIdx !== null && outletIdx !== undefined ? opps[outletIdx] : null;
    if (!o) continue;
    const extra = outletIdx === r.cornerExtraOutletIdx;
    applyAgentSteering({
      agent: o,
      targetX: atkX(!r.teamIsHome, extra ? CORNER_OUTLET_DEPTH - 0.08 : CORNER_OUTLET_DEPTH),
      targetY: clamp(0.5 + (o.y - 0.5) * 0.4 + (extra ? (o.y < 0.5 ? -0.14 : 0.14) : 0), 0.18, 0.82),
      sprintDemand: 0.6,
      teammates: opps,
      doctrine: oppDoctrine,
      dt,
      skipSeparation: true,
    });
  }
  // v12.47 the keeper: on his line for an in-swinger, a step off it for an out-swinger, near-post side
  const gk = opps[0];
  if (gk && r.cornerKeeperDepth !== undefined && r.cornerDelivery === 'cross') {
    const near = r.spotY < 0.5 ? -1 : 1;
    applyAgentSteering({
      agent: gk,
      targetX: atkX(r.teamIsHome, r.cornerKeeperDepth),
      targetY: 0.5 + near * (r.cornerSwing === 1 ? 0.022 : 0.01),
      sprintDemand: 0.5,
      teammates: opps,
      doctrine: oppDoctrine,
      dt,
      skipSeparation: true,
      isDefendingTeam: true,
    });
    faceBall(gk);
  }
}

/** v12.47 attackers screening the keeper / a marker: they hold their block, arms out, eyes on the ball. */
function stepSetPieceScreens(state: PitchSimState, r: PitchRestartState, dt: number): void {
  const agents = teamOf(state, r.teamIsHome);
  const doctrine = r.teamIsHome ? state.homeDoctrine : state.awayDoctrine;
  const lay = r.kind === 'free_kick' && r.fkLayoffIdx !== undefined ? agents[r.fkLayoffIdx] : undefined;
  if (lay && r.fkLayoffSpot) {
    // v12.47 the lay-off man stands square beside the ball
    applyAgentSteering({
      agent: lay,
      targetX: r.fkLayoffSpot.x,
      targetY: r.fkLayoffSpot.y,
      sprintDemand: 0.7,
      teammates: agents,
      doctrine,
      dt,
      skipSeparation: true,
    });
  }
  const screens = r.kind === 'corner_kick' ? r.cornerScreenIdxs : r.kind === 'free_kick' ? r.fkScreenIdxs : undefined;
  if (!screens || screens.length === 0) return;
  for (let k = 0; k < screens.length; k += 1) {
    const a = agents[screens[k]];
    if (!a) continue;
    const spot = resolveSetPieceScreenSpot(state, r, k);
    applyAgentSteering({
      agent: a,
      targetX: spot.x,
      targetY: spot.y,
      sprintDemand: 0.75,
      teammates: agents,
      doctrine,
      dt,
      skipSeparation: true,
    });
    if (r.phase === 'ready' && Math.hypot(a.x - spot.x, a.y - spot.y) < 0.02 && a.spriteAction !== 'set_piece_screen_block') {
      setAgentPose(a, 'set_piece_screen_block', 0.75, 'none');
    }
  }
}

/** v12.47 where screen k stands: in front of the keeper (corner) / in his sightline beside the wall (free kick). */
export function resolveSetPieceScreenSpot(
  state: PitchSimState,
  r: PitchRestartState,
  k: number,
): { x: number; y: number } {
  if (r.kind === 'corner_kick') {
    const freedZone = r.cornerRoutine === 'screen_decoy_target_free' ? r.cornerZones?.[1] : undefined;
    if (freedZone && k === 1) {
      // between the freed target's zone and the goal, where his marker has to come through
      return { x: lerp01(freedZone.x, atkX(r.teamIsHome, 0.985), 0.45), y: lerp01(freedZone.y, 0.5, 0.25) };
    }
    return { x: atkX(r.teamIsHome, CORNER_SCREEN_DEPTH), y: 0.5 + (r.spotY < 0.5 ? -1 : 1) * (0.012 + k * 0.02) };
  }
  // Free kick: on the line from the ball to the goal, just goal side of the wall, never past the last man
  const wall = freeKickWallSpot(r.spotX, r.spotY, r.teamIsHome, 0, 1);
  const goalX = r.teamIsHome ? 1 : 0;
  const gx = goalX - r.spotX;
  const gy = 0.5 - r.spotY;
  const g = Math.max(1e-5, Math.hypot(gx, gy));
  const opps = teamOf(state, !r.teamIsHome);
  let lastDef = 0;
  for (let i = 1; i < opps.length; i += 1) {
    if (!opps[i].sentOff) lastDef = Math.max(lastDef, getAttackDepth(r.teamIsHome, opps[i].x));
  }
  const side = k === 0 ? 1 : -1;
  const rawX = wall.x + (gx / g) * 0.02 - (gy / g) * 0.018 * side;
  const depth = Math.min(getAttackDepth(r.teamIsHome, rawX), lastDef - 0.012);
  return { x: atkX(r.teamIsHome, depth), y: clamp(wall.y + (gy / g) * 0.02 + (gx / g) * 0.018 * side, 0.2, 0.8) };
}

/** v12.39 the shooting chance of a direct free kick: finishing, distance and angle. */
export function resolveDirectFreeKickShootChance(sho: number, depth: number, yOffset: number): number {
  return clamp(0.42 + (sho - 70) * 0.012 + (depth - FREE_KICK_DIRECT_DEPTH) * 1.2 - yOffset * 0.6, 0.25, 0.85);
}

/** v12.39 restart hooks owned by the match engine (the restart engine cannot import the tactical AI). */
export interface OpenPlayRestartHooks {
  /**
   * Strikes a direct free kick at goal through the honest open-play shot; true when it was struck.
   * v12.47 `style` 'chip' lifts it over the wall.
   */
  directFreeKickShot?: (state: PitchSimState, taker: PlayerAgentState, isHome: boolean, style?: 'strike' | 'chip') => boolean;
  /**
   * v12.47 reads a restart pass before it is played: lane safety, where a defender would cut it (null:
   * nobody) and the room the receiver has on arrival (the tactical AI's own lane / interception reads).
   */
  laneEvaluator?: (
    state: PitchSimState,
    from: { x: number; y: number },
    receiver: PlayerAgentState,
    teamIsHome: boolean,
    lofted: boolean,
  ) => { laneSafety: number; cutU: number | null; arrivalClearance: number };
}

/** v12.47 receivers come this share of the way toward the ball during the check-in beat. */
export const RESTART_CHECK_IN_PULL = 0.3;

function retagGoalKick(state: PitchSimState, r: PitchRestartState, mode: PitchGoalKickMode): void {
  if (r.goalKickMode === mode) return;
  const dec = (m: PitchGoalKickMode | undefined) => {
    if (m === 'long_kick') state.stats.goalKicksLong = Math.max(0, state.stats.goalKicksLong - 1);
    else if (m === 'medium_wide_clip') state.stats.goalKicksClip = Math.max(0, (state.stats.goalKicksClip ?? 0) - 1);
    else state.stats.goalKicksShort = Math.max(0, state.stats.goalKicksShort - 1);
  };
  dec(r.goalKickMode);
  if (mode === 'long_kick') state.stats.goalKicksLong += 1;
  else if (mode === 'medium_wide_clip') state.stats.goalKicksClip = (state.stats.goalKicksClip ?? 0) + 1;
  else state.stats.goalKicksShort += 1;
  r.goalKickMode = mode;
}

/**
 * v12.47 pre-kick read of a restart pass (short goal kick / clip, normal throw-in, build-up free kick,
 * short corner). A lane a defender cuts, or one under the safety bar, is not played: the taker switches
 * to the freest other option, else waits one beat for a check-in, else goes safe (a long goal kick to
 * the target man, the safest throw / outlet, a corner whipped into the box).
 */
function resolveSafeRestartTarget(
  state: PitchSimState,
  r: PitchRestartState,
  primary: PlayerAgentState | null,
  hooks: OpenPlayRestartHooks,
): { target: PlayerAgentState | null; wait: boolean } {
  const ev = hooks.laneEvaluator;
  if (!ev || !primary) return { target: primary, wait: false };
  const isClip = r.kind === 'goal_kick' && r.goalKickMode === 'medium_wide_clip';
  const shortGk = r.kind === 'goal_kick' && r.goalKickMode === 'short_buildup';
  const normalThrow = r.kind === 'throw_in' && r.throwRoutine !== 'long_throw';
  const buildupFk = r.kind === 'free_kick' && r.fkDelivery === 'buildup';
  const shortCorner = r.kind === 'corner_kick' && r.cornerDelivery === 'short';
  if (!isClip && !shortGk && !normalThrow && !buildupFk && !shortCorner) return { target: primary, wait: false };
  const agents = teamOf(state, r.teamIsHome);
  const min =
    r.kind === 'goal_kick' ? GOAL_KICK_LANE_SAFETY_MIN : r.kind === 'throw_in' ? THROW_IN_MIN_LANE_SAFETY : RESTART_MIN_LANE_SAFETY;
  const from = { x: r.spotX, y: r.spotY };
  const read = (a: PlayerAgentState, preference: number, lofted: boolean): RestartOptionRead => {
    const e = ev(state, from, a, r.teamIsHome, lofted);
    return { idx: a.slotIndex, laneSafety: e.laneSafety, cutU: e.cutU, arrivalClearance: e.arrivalClearance, preference };
  };
  const first = read(primary, 0.2, isClip);
  if (pickSafeRestartOption([first], min)) return { target: primary, wait: false };
  const reads: RestartOptionRead[] = [];
  for (const idx of r.offerIdxs) {
    if (idx === primary.slotIndex || idx === r.takerIdx || idx === 0) continue;
    const a = agents[idx];
    if (!a) continue;
    const clipMan = r.kind === 'goal_kick' && idx === r.goalKickTargetIdx && isClip;
    if (r.kind === 'goal_kick' && Math.hypot(a.x - r.spotX, a.y - r.spotY) > 0.42 && !clipMan) continue;
    reads.push(read(a, 0, clipMan));
  }
  const alt = pickSafeRestartOption(reads, min);
  if (alt) {
    if (r.kind === 'goal_kick') {
      if (isClip) retagGoalKick(state, r, 'short_buildup');
      state.stats.goalKickLaneSwaps = (state.stats.goalKickLaneSwaps ?? 0) + 1;
    }
    state.stats.restartLaneSwaps = (state.stats.restartLaneSwaps ?? 0) + 1;
    return { target: agents[alt.idx] ?? primary, wait: false };
  }
  const canWait =
    !r.checkInWaited &&
    !shortCorner &&
    !(r.kind === 'throw_in' && r.quick) &&
    (r.elapsed ?? 0) + RESTART_CHECK_IN_WAIT_SEC < MAX_RESTART_TOTAL_SEC - 0.4;
  if (canWait) return { target: null, wait: true };
  state.stats.restartLaneSwaps = (state.stats.restartLaneSwaps ?? 0) + 1;
  if (r.kind === 'goal_kick') {
    const longIdx = r.goalKickLongIdx ?? -1;
    const longMan = agents[longIdx];
    if (longMan && longIdx > 0) {
      retagGoalKick(state, r, 'long_kick');
      r.goalKickTargetIdx = longIdx;
      assignLongKickMarker(state, r, longIdx);
      state.stats.goalKickLaneSwaps = (state.stats.goalKickLaneSwaps ?? 0) + 1;
      return { target: longMan, wait: false };
    }
  }
  if (shortCorner) {
    r.cornerDelivery = 'cross';
    return { target: pickRestartTarget(state, r), wait: false };
  }
  // The safest of what is on (the back option / the freer outlet)
  let best = first;
  for (const o of reads) if (o.laneSafety > best.laneSafety) best = o;
  return { target: agents[best.idx] ?? primary, wait: false };
}

/** v12.56 a short goal kick with one of its two split centre-backs still out of the box. */
export function isShortGoalKickAwaitingCbs(state: PitchSimState, r: PitchRestartState): boolean {
  if (r.kind !== 'goal_kick' || r.goalKickMode !== 'short_buildup') return false;
  const agents = teamOf(state, r.teamIsHome);
  for (const idx of r.offerIdxs.slice(0, 2)) {
    const a = agents[idx];
    if (!a || idx === 0 || idx === r.takerIdx || a.sentOff) continue;
    if (getAttackDepth(r.teamIsHome, a.x) > PENALTY_BOX_DEPTH || Math.abs(a.y - 0.5) > PENALTY_BOX_HALF_WIDTH) return true;
  }
  return false;
}

/** v12.47 one beat for the receivers to check in (the thrower goes back to the overhead hold). */
function beginRestartCheckInWait(state: PitchSimState, r: PitchRestartState, taker: PlayerAgentState): void {
  r.checkInWaited = true;
  r.phase = 'ready';
  if (r.kind === 'throw_in') {
    const frameSec = THROW_IN_STRIP_SEC / THROW_IN_STRIP_FRAMES;
    taker.spriteAction = 'throw_in';
    taker.spriteAnimTimer =
      ((THROW_IN_RELEASE_FRAME - 0.5) / THROW_IN_STRIP_FRAMES) * THROW_IN_STRIP_SEC * PITCH_ANIM_TIMER_RATES.default.base;
    taker.spriteActionLockTimer = Math.max(taker.spriteActionLockTimer, RESTART_CHECK_IN_WAIT_SEC + frameSec);
    r.readyDuration = r.timer + RESTART_CHECK_IN_WAIT_SEC + frameSec;
  } else {
    r.readyDuration = r.timer + RESTART_CHECK_IN_WAIT_SEC;
  }
  state.stats.restartCheckInWaits = (state.stats.restartCheckInWaits ?? 0) + 1;
}

// ----------------------------------------------------------------------------
// v12.39 set-piece broadcast: wipe, prep pill, dead-ball focus + 9.15m spray arc (render-only reads)
// ----------------------------------------------------------------------------

export type SetPieceBroadcastKind = 'corner_kick' | 'free_kick' | 'penalty_kick' | 'goal_kick_long';
/** v12.42 length of the navy TV wipe that opens a corner / free kick / penalty / long goal kick (0.30s). */
export const SET_PIECE_WIPE_SEC: Readonly<Record<SetPieceBroadcastKind, number>> = {
  corner_kick: 0.3,
  free_kick: 0.3,
  penalty_kick: 0.3,
  goal_kick_long: 0.3,
};
export const SET_PIECE_PREP_STATUS = '세트피스 준비 중';
/** 9.15m (10 yards) on the 105 x 68 pitch, in normalized units per axis. */
export const SET_PIECE_SPRAY_RADIUS_M = 9.15;
export const SET_PIECE_SPRAY_RX = SET_PIECE_SPRAY_RADIUS_M / 105;
export const SET_PIECE_SPRAY_RY = SET_PIECE_SPRAY_RADIUS_M / 68;
export const SET_PIECE_SPRAY_COLOR = 'rgba(255,255,255,0.45)';

/** Which broadcast set piece an open-play restart is (null: no wipe for it). */
export function resolveRestartBroadcastKind(
  r: (Pick<PitchRestartState, 'kind' | 'goalKickMode' | 'quick'> & { muted?: boolean }) | null,
): SetPieceBroadcastKind | null {
  if (!r || r.quick || r.muted) return null;
  if (r.kind === 'corner_kick') return 'corner_kick';
  if (r.kind === 'free_kick') return 'free_kick';
  if (r.kind === 'goal_kick' && r.goalKickMode === 'long_kick') return 'goal_kick_long';
  return null;
}

/** Wipe progress 0..1 while it runs, null once it is over (pure: the same at 1x / 2x / 4x). */
export function resolveSetPieceWipeProgress(kind: SetPieceBroadcastKind | null, elapsed: number): number | null {
  if (!kind) return null;
  const dur = SET_PIECE_WIPE_SEC[kind];
  if (elapsed < 0 || elapsed >= dur) return null;
  return elapsed / dur;
}

/** The short status of the set piece being prepared (shown in the top pill while the players set). */
export function resolveSetPiecePrepLabel(input: {
  kind: PitchRestartKind | 'penalty_kick' | 'direct_free_kick';
  teamName: string;
  fkTier?: PitchFreeKickTier;
  goalKickMode?: PitchGoalKickMode;
}): string {
  switch (input.kind) {
    case 'corner_kick':
      return `코너킥 준비 · ${input.teamName}`;
    case 'direct_free_kick':
      return '직접 프리킥 준비 · 슈팅 사정권';
    case 'free_kick':
      return input.fkTier === 'direct'
        ? '직접 프리킥 준비 · 슈팅 사정권'
        : input.fkTier === 'cross'
          ? '프리킥 준비 · 크로스 대형'
          : '프리킥 준비';
    case 'penalty_kick':
      return '페널티킥 준비';
    case 'goal_kick':
      return input.goalKickMode === 'long_kick'
        ? '골킥 준비 · 롱볼 전개'
        : input.goalKickMode === 'medium_wide_clip'
          ? '골킥 준비 · 측면 전개'
          : '골킥 준비';
    default:
      return '스로인 준비';
  }
}

/**
 * The referee's 9.15m spray arc around a dead ball (pitch coordinates, metric radius): a half circle
 * facing the defended goal for a free kick, the quarter circle into the pitch for a corner.
 */
export function resolveSetPieceSprayArcPoints(
  r: { kind: PitchRestartKind | 'penalty_kick'; teamIsHome: boolean; spotX: number; spotY: number },
  segments = 28,
): { x: number; y: number }[] {
  let a0: number;
  let sweep: number;
  if (r.kind === 'free_kick') {
    const gx = ((r.teamIsHome ? 1 : 0) - r.spotX) * 105;
    const gy = (0.5 - r.spotY) * 68;
    const face = Math.atan2(gy, gx);
    a0 = face - Math.PI / 2;
    sweep = Math.PI;
  } else if (r.kind === 'corner_kick') {
    const intoX = r.spotX > 0.5 ? Math.PI : 0;
    const intoY = r.spotY > 0.5 ? -Math.PI / 2 : Math.PI / 2;
    a0 = intoX;
    sweep = Math.atan2(Math.sin(intoY - intoX), Math.cos(intoY - intoX));
  } else {
    return [];
  }
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = a0 + (sweep * i) / segments;
    const x = r.spotX + Math.cos(a) * SET_PIECE_SPRAY_RX;
    const y = r.spotY + Math.sin(a) * SET_PIECE_SPRAY_RY;
    if (x < 0 || x > 1 || y < 0 || y > 1) continue;
    pts.push({ x, y });
  }
  return pts;
}

/**
 * Detects a ball that has really crossed a line in open play and starts the matching restart.
 * `quickOnly` (a Director highlight is about to start) skips the showcase callouts.
 */
export function tryBeginOpenPlayRestart(state: PitchSimState, quickOnly: boolean): boolean {
  // v12.56 the ball resting in the net after a goal is not "out": the kick-off cut owns the restart
  if (state.director || state.restart || state.sceneCut) return false;
  const ball = state.ball;
  if (ball.ownerIdx !== null) {
    // v12.52 a ball run over the line at a player's feet is out as well: he played it last
    if (!isBallOutOfPlay(ball) || ball.ownerTeamIsHome === null) return false;
    recordBallTouch(ball, ball.ownerTeamIsHome, ball.ownerIdx);
  } else {
    // v12.35: out is out. The moment the ball is past a line (and not on its way back in from a
    // restart) play stops, mid-flight or not; who restarts is decided by the last real touch alone.
    if (!isBallLeavingPlay(ball)) return false;
    // v12.38: a throw-in / corner struck from outside the lines is coming IN (not a new exit)
    if (isRestartDeliveryEnteringPlay(ball)) return false;
  }
  const decision = resolveOutOfPlayRestartDecision({
    x: ball.x,
    y: ball.y,
    z: ball.z,
    lastTouchTeamIsHome: ball.lastTouchTeamIsHome,
    possessionIsHome: state.possessionIsHome,
  });
  if (!decision) return false;
  if (ball.flightProgress < 1) state.stats.inFlightLineExits += 1;
  const kind: PitchRestartKind = decision.kind;
  const { teamIsHome, spotX, spotY } = decision;

  const agents = teamOf(state, teamIsHome);
  let taker: PlayerAgentState | null;
  if (kind === 'goal_kick') {
    taker = agents[0] ?? null;
  } else if (kind === 'corner_kick') {
    const cornerId = (teamIsHome ? state.homeDoctrine : state.awayDoctrine).setPieceTakers
      ?.cornerFkPlayerId;
    taker =
      (cornerId ? agents.find((a) => a.profile.playerId === cornerId && a.slotIndex !== 0 && !a.sentOff) : null) ??
      nearestOutfield(agents, spotX, spotY, isWideRole) ??
      nearestOutfield(agents, spotX, spotY);
  } else {
    const wide = nearestOutfield(agents, spotX, spotY, isWideRole);
    const any = nearestOutfield(agents, spotX, spotY);
    taker =
      wide && any && Math.hypot(wide.x - spotX, wide.y - spotY) <= Math.hypot(any.x - spotX, any.y - spotY) + 0.12
        ? wide
        : any;
  }
  if (!taker) return false;
  // v12.47 deep in their half the long-throw specialist (phy 80+) comes over to take it
  let throwPlan: ReturnType<typeof planThrowInRoutine> | null = null;
  if (kind === 'throw_in' && !quickOnly) {
    const candidates: { idx: number; phy: number }[] = [];
    for (let i = 1; i < agents.length; i += 1) {
      if (agents[i].sentOff) continue; // v12.51 walking off after a red card
      if (Math.hypot(agents[i].x - spotX, agents[i].y - spotY) > LONG_THROW_FETCH_RADIUS) continue;
      candidates.push({ idx: i, phy: agents[i].profile.attrs.phy });
    }
    throwPlan = planThrowInRoutine({
      depth: getAttackDepth(teamIsHome, spotX),
      candidates,
      roll: nextSimRng(state),
    });
    if (throwPlan.routine === 'long_throw' && throwPlan.throwerIdx !== null) taker = agents[throwPlan.throwerIdx] ?? taker;
  }

  // v12.58 a corner is quick only before a highlight (or as the explicit surprise routine): inside the
  // showcase cooldown it is a full corner set like any other, just without the wipe / pill / callout
  const quick =
    kind === 'goal_kick'
      ? false
      : kind === 'corner_kick'
        ? quickOnly
        : quickOnly || state.throwInCooldown > 0;
  const muted = kind === 'corner_kick' && !quickOnly && state.cornerCooldown > 0;

  const offerIdxs: number[] = [];
  if (kind === 'throw_in' && throwPlan?.routine === 'long_throw') {
    // v12.47 long throw: the best header to the near post (flick-on), a runner at the far post, a short man
    const exclude = [taker.slotIndex];
    const headers = agents
      .filter((a) => a.slotIndex !== 0 && !a.sentOff && a.slotIndex !== taker.slotIndex)
      .sort((a, b) => b.profile.attrs.aer - a.profile.attrs.aer || a.slotIndex - b.slotIndex);
    for (let k = 0; k < 2 && k < headers.length; k += 1) {
      offerIdxs.push(headers[k].slotIndex);
      exclude.push(headers[k].slotIndex);
    }
    const o = nearestOutfield(agents, spotX, clamp(spotY, 0.1, 0.9), undefined, exclude);
    if (o) offerIdxs.push(o.slotIndex);
  } else if (kind === 'throw_in') {
    // v12.47 three options: down the line, inside checking back, and the safe one behind / infield
    const exclude = [taker.slotIndex];
    for (let k = 0; k < 3; k += 1) {
      const o = nearestOutfield(agents, spotX, clamp(spotY, 0.1, 0.9), undefined, exclude);
      if (o) {
        offerIdxs.push(o.slotIndex);
        exclude.push(o.slotIndex);
      }
    }
  }

  const takerDist = Math.hypot(taker.x - spotX, taker.y - spotY);
  const walkSpeed = Math.max(0.08, taker.profile.baseMaxSpeed);
  // v12.39: a corner gives the box time to set (0.9-1.3s, 0.6-0.8s inside the showcase cooldown)
  const walkDuration =
    kind === 'goal_kick'
      ? GOAL_KICK_RESTART_SEC * 0.6
      : kind === 'corner_kick' && !quickOnly
        ? quick
          ? clamp(takerDist / walkSpeed, CORNER_QUICK_WALK_MIN_SEC, CORNER_QUICK_WALK_MAX_SEC)
          : clamp(takerDist / walkSpeed, CORNER_WALK_MIN_SEC, CORNER_WALK_MAX_SEC)
        : quick
          ? clamp(takerDist / walkSpeed, 0.3, 0.45)
          : kind === 'throw_in'
            ? clamp(takerDist / walkSpeed, 0.55, throwPlan?.routine === 'long_throw' ? LONG_THROW_MAX_WALK_SEC : 0.85)
            : clamp(takerDist / walkSpeed, 0.6, 0.9);
  // v12.37 breathing room: the taker stands over the ball long enough to be read
  const readyDuration =
    kind === 'goal_kick'
      ? RESTART_READY_SEC.goal_kick_short
      : kind === 'throw_in'
        ? quick
          ? RESTART_READY_SEC.throw_in_quick
          : RESTART_READY_SEC.throw_in
        : quick
          ? RESTART_READY_SEC.corner_kick_quick
          : RESTART_READY_SEC.corner_kick;

  state.restart = {
    kind,
    teamIsHome,
    takerIdx: taker.slotIndex,
    spotX,
    spotY,
    timer: 0,
    phase: 'walk',
    walkDuration,
    readyDuration,
    targetIdx: null,
    offerIdxs,
    quick,
    elapsed: 0,
  };
  if (muted) state.restart.muted = true;
  if (kind === 'throw_in') {
    state.restart.throwRoutine = throwPlan?.routine ?? 'normal';
    if (throwPlan?.routine === 'long_throw') {
      state.restart.readyDuration = RESTART_READY_SEC.throw_in + 0.2;
      state.stats.longThrowIns = (state.stats.longThrowIns ?? 0) + 1;
    }
  }
  if (kind === 'goal_kick') planGoalKick(state, state.restart);
  else if (kind === 'corner_kick') planCornerKick(state, state.restart, quickOnly);

  stopLivePlayForRestart(state, teamIsHome);

  // One ribbon per restart tells whose ball it is (a quick restart before a highlight stays silent)
  if (kind === 'throw_in') {
    state.stats.throwIns += 1;
    if (!quick) state.throwInCooldown = THROW_IN_SHOWCASE_COOLDOWN_SEC;
    if (!quickOnly) showBroadcastBanner(state, 'throw_in', teamIsHome);
  } else if (kind === 'goal_kick') {
    state.stats.goalKicks += 1;
    if (!quickOnly) showBroadcastBanner(state, 'goal_kick', teamIsHome);
  } else {
    state.stats.openPlayCorners += 1;
    if (!quick && !muted) state.cornerCooldown = CORNER_SHOWCASE_COOLDOWN_SEC;
    if (!quickOnly) showBroadcastBanner(state, 'corner_kick', teamIsHome);
  }
  return true;
}

/** Dead ball: everything live stops, the restarting side owns the next phase. */
function stopLivePlayForRestart(state: PitchSimState, teamIsHome: boolean): void {
  settleBallOutOfPlay(state);
  // v12.37: a shot that ran out of play untouched went wide (a blocked one "off a defender and out")
  if (state.openPlayShot) noteOpenPlayShotResult(state, 'wide');
  state.openPlayShot = null;
  state.possessionIsHome = teamIsHome;
  state.activeDuel = null;
  state.activeSkillMove = null;
  state.thirdMan = null;
  state.oneTwoWall.active = false;
  state.laPausaActive = false;
  state.carrierHoldTimer = 0;
  state.stallPassCount = 0;
  state.possessionStallTime = 0;
  state.pressTriggerTimer = 0;
  state.boxStallTimer = 0;
  state.looseBallStallTimer = 0;
}

/**
 * v12.33 open-play free kick: a rough tackle outside the box is whistled. The ball is dead on the
 * exact spot of the foul, the fouled player stumbles, 2-3 defenders form a wall 9.15m away and the
 * designated free-kick taker (else the nearest midfielder) takes it. Attacking-third free kicks are
 * delivered into the box, deeper ones restart with a quick build-up pass. Never a penalty: fouls
 * inside the box are left to the Director's penalty cue.
 */
export function beginOpenPlayFreeKick(
  state: PitchSimState,
  fouledIsHome: boolean,
  fouledIdx: number,
  foulerIdx: number,
  /**
   * v12.37 `silent`: the foul was already whistled (booking) - no second ribbon, no second whistle, the
   * players walk into the free-kick shape while the card is up; `minWalkSec` keeps the kick behind the card.
   */
  opts: { silent?: boolean; minWalkSec?: number; foulStyle?: PitchFoulStyle } = {},
): boolean {
  if (state.director || state.restart || state.freeKickCooldown > 0) return false;
  const agents = teamOf(state, fouledIsHome);
  const opps = teamOf(state, !fouledIsHome);
  const fouled = agents[fouledIdx];
  const fouler = opps[foulerIdx];
  if (!fouled || !fouler || fouledIdx === 0) return false;
  if (isInsideOwnPenaltyArea(!fouledIsHome, fouled.x, fouled.y)) return false;

  const spotX = clamp(fouled.x, 0.03, 0.97);
  const spotY = clamp(fouled.y, 0.04, 0.96);
  const depth = getAttackDepth(fouledIsHome, spotX);
  const yOffset = Math.abs(spotY - 0.5);
  // v12.39 three tiers: direct (shooting range) / cross (runners on the line) / forward build-up
  const fkTier: PitchFreeKickTier =
    depth >= FREE_KICK_DIRECT_DEPTH && yOffset <= FREE_KICK_DIRECT_MAX_Y_OFFSET
      ? 'direct'
      : depth >= FREE_KICK_BOX_DELIVERY_DEPTH
        ? 'cross'
        : 'buildup';
  const fkDelivery: 'box' | 'buildup' = fkTier === 'buildup' ? 'buildup' : 'box';
  const dir = fouledIsHome ? 1 : -1;

  const fkId = (fouledIsHome ? state.homeDoctrine : state.awayDoctrine).setPieceTakers
    ?.directFkPlayerId;
  const taker =
    (fkId ? agents.find((a) => a.profile.playerId === fkId && a.slotIndex !== 0 && !a.sentOff) : null) ??
    nearestOutfield(agents, spotX, spotY, isMidfieldRole, [fouledIdx]) ??
    nearestOutfield(agents, spotX, spotY, undefined, [fouledIdx]);
  if (!taker) return false;

  // Wall: the defenders nearest the wall line (the fouler is usually one of them); 4 when it is close
  const wallCount = fkTier === 'direct' ? (depth >= FREE_KICK_WALL4_DEPTH ? 4 : 3) : depth >= 0.6 ? 3 : 2;
  const wallCenter = freeKickWallSpot(spotX, spotY, fouledIsHome, 0, 1);
  const wallIdxs: number[] = [];
  for (let k = 0; k < wallCount; k += 1) {
    const w = nearestOutfield(opps, wallCenter.x, wallCenter.y, undefined, wallIdxs);
    if (w) wallIdxs.push(w.slotIndex);
  }

  // Options: runners on the offside line (direct / cross) or two forward outlets (build-up)
  const offerIdxs: number[] = [];
  const fkOfferSpots: { x: number; y: number }[] = [];
  const fkRunSpots: { x: number; y: number }[] = [];
  const exclude = [taker.slotIndex, fouledIdx];
  if (fkDelivery === 'box') {
    const ranked = agents
      .filter((a) => a.slotIndex !== 0 && !a.sentOff && !exclude.includes(a.slotIndex))
      .map((a) => ({
        idx: a.slotIndex,
        score: a.profile.attrs.aer + getAttackDepth(fouledIsHome, a.x) * 30,
      }))
      .sort((a, b) => b.score - a.score || a.idx - b.idx);
    const runners = Math.min(fkTier === 'direct' ? 3 : 4, ranked.length);
    // The line they stand on: the last defender (the keeper aside), between 0.80 and 0.86
    let lastDefDepth = 0;
    for (let i = 1; i < opps.length; i += 1) {
      if (wallIdxs.includes(i) || opps[i].sentOff) continue;
      lastDefDepth = Math.max(lastDefDepth, getAttackDepth(fouledIsHome, opps[i].x));
    }
    const lineDepth = clamp(lastDefDepth, FREE_KICK_RUNNER_LINE_MIN, FREE_KICK_RUNNER_LINE_MAX);
    const farBias = (spotY < 0.5 ? 1 : -1) * 0.02;
    for (let k = 0; k < runners; k += 1) {
      offerIdxs.push(ranked[k].idx);
      const y = clamp(0.5 + (k - (runners - 1) * 0.5) * 0.075 + farBias, 0.3, 0.7);
      fkOfferSpots.push({ x: atkX(fouledIsHome, lineDepth), y });
      fkRunSpots.push({
        x: atkX(fouledIsHome, Math.min(0.94, lineDepth + FREE_KICK_RUNNER_RUN_DEPTH)),
        y: y * 0.85 + 0.5 * 0.15,
      });
    }
  } else {
    for (let k = 0; k < 2; k += 1) {
      const o = nearestOutfield(agents, spotX, spotY, undefined, [...exclude, ...offerIdxs]);
      if (o) offerIdxs.push(o.slotIndex);
    }
    // Forward / diagonal outlets: one toward the middle, one wide - never behind the ball
    const inward = spotY < 0.5 ? 1 : -1;
    fkOfferSpots.push(
      { x: clamp(spotX + dir * 0.1, 0.06, 0.94), y: clamp(spotY + inward * 0.11, 0.08, 0.92) },
      { x: clamp(spotX + dir * 0.07, 0.06, 0.94), y: clamp(spotY - inward * 0.09, 0.08, 0.92) },
    );
  }
  // v12.47 the routine: strike / chip over the wall / lay-off / two-stage / far-post overload
  const fkPlan = planFreeKickRoutine({
    tier: fkTier,
    depth,
    yOffset,
    takerSho: taker.profile.attrs.sho,
    takerIq: resolveAgentFootballIq(taker.profile),
    shootChance: resolveDirectFreeKickShootChance(taker.profile.attrs.sho, depth, yOffset),
    roll: nextSimRng(state),
    routineRoll: nextSimRng(state),
  });
  const fkShoot = fkTier === 'direct' && fkPlan.shoot;
  // Screens in the keeper's sightline (direct) / on the far side (cross), and the lay-off man
  const spareIdxs = agents
    .filter((a) => a.slotIndex !== 0 && !a.sentOff && !exclude.includes(a.slotIndex) && !offerIdxs.includes(a.slotIndex))
    .sort(
      (a, b) =>
        Math.hypot(a.x - spotX, a.y - spotY) - Math.hypot(b.x - spotX, b.y - spotY) || a.slotIndex - b.slotIndex,
    )
    .map((a) => a.slotIndex);
  let fkLayoffIdx: number | undefined;
  let fkLayoffSpot: { x: number; y: number } | undefined;
  if (fkPlan.routine === 'short_layoff' || fkPlan.routine === 'two_stage') {
    fkLayoffIdx = spareIdxs.shift();
    if (fkLayoffIdx !== undefined) {
      // square to the side with the better angle (toward the middle), a touch forward
      const inwardY = spotY < 0.5 ? 1 : -1;
      fkLayoffSpot = {
        x: clamp(spotX + dir * (fkPlan.routine === 'two_stage' ? 0.005 : 0.012), 0.05, 0.95),
        y: clamp(spotY + inwardY * (fkPlan.routine === 'two_stage' ? 0.075 : 0.06), 0.1, 0.9),
      };
    }
  }
  const fkScreenIdxs = fkDelivery === 'box' ? spareIdxs.slice(0, fkPlan.screens) : [];
  const fkRoutines = (state.stats.fkRoutines ??= {});
  fkRoutines[fkPlan.routine] = (fkRoutines[fkPlan.routine] ?? 0) + 1;
  if (fkScreenIdxs.length > 0) state.stats.fkScreens = (state.stats.fkScreens ?? 0) + fkScreenIdxs.length;

  const takerDist = Math.hypot(taker.x - spotX, taker.y - spotY);
  // v12.42 unhurried: the free-kick shape takes 1.05-1.45s to form
  const walkDuration = Math.max(
    opts.minWalkSec ?? 0,
    clamp(takerDist / Math.max(0.08, taker.profile.baseMaxSpeed), FREE_KICK_WALK_MIN_SEC, FREE_KICK_WALK_MAX_SEC),
  );

  state.restart = {
    kind: 'free_kick',
    teamIsHome: fouledIsHome,
    takerIdx: taker.slotIndex,
    spotX,
    spotY,
    timer: 0,
    phase: 'walk',
    walkDuration,
    readyDuration: fkTier === 'buildup' ? RESTART_READY_SEC.free_kick_buildup : RESTART_READY_SEC.free_kick,
    targetIdx: null,
    offerIdxs,
    quick: false,
    wallIdxs,
    fkDelivery,
    fkTier,
    fkShoot,
    fkOfferSpots,
    fkRunSpots: fkRunSpots.length > 0 ? fkRunSpots : undefined,
    elapsed: 0,
    fkRoutine: fkPlan.routine,
    fkScreenIdxs,
    fkLayoffIdx,
    fkLayoffSpot,
  };
  stopLivePlayForRestart(state, fouledIsHome);

  state.freeKickCooldown = FREE_KICK_COOLDOWN_SEC;
  state.stats.openPlayFreeKicks += 1;
  if (opts.silent) return true;
  // Whistle: v12.47 the foul's own picture - the fouler's late lunge / push, the fouled player tripped
  // onto the turf / staggered, a crimson ring on the spot and both men ringed while play is held
  const kx = fouled.x - fouler.x;
  const ky = fouled.y - fouler.y;
  const kd = Math.max(1e-5, Math.hypot(kx, ky));
  fouled.vx = (kx / kd) * 0.06;
  fouled.vy = (ky / kd) * 0.06;
  fouled.touchCooldown = Math.max(fouled.touchCooldown, 0.6);
  applyFoulContactMotions(state, {
    fouler,
    victim: fouled,
    victimIsHome: fouledIsHome,
    style: opts.foulStyle ?? 'tackle',
    spotX,
    spotY,
  });
  // v12.47 the ribbon names the foul and the fouled player ("파울 · 이름"), on the fouled side's colour,
  // held and whistled for as long as the free-kick ribbon it replaces
  showBroadcastBanner(state, 'foul', fouledIsHome, {
    subtitle: `${fouled.profile.name} · ${FOUL_STYLE_LABELS[opts.foulStyle ?? 'tackle']}`,
    ttl: BROADCAST_BANNER_SECONDS.free_kick,
    beat: WHISTLE_BEAT_SECONDS.free_kick,
  });
  return true;
}

/**
 * v12.42 Law 11: an offside offence is an indirect free kick to the defending side where the offender
 * became involved. Always a build-up restart (nobody may score from it directly), no wall, and it is
 * not limited by the foul free-kick cooldown. `silent`: the VAR verdict already announced it.
 */
export function beginOffsideIndirectFreeKick(
  state: PitchSimState,
  defendingIsHome: boolean,
  spotXRaw: number,
  spotYRaw: number,
  opts: { silent?: boolean; offenderIdx?: number } = {},
): boolean {
  if (state.director || state.restart) return false;
  const agents = teamOf(state, defendingIsHome);
  const spotX = clamp(spotXRaw, 0.03, 0.97);
  const spotY = clamp(spotYRaw, 0.04, 0.96);
  const dir = defendingIsHome ? 1 : -1;
  const taker =
    nearestOutfield(agents, spotX, spotY, (a) => !isForwardRole(a)) ?? nearestOutfield(agents, spotX, spotY);
  if (!taker) return false;
  // Two outlets: one into midfield, one wide - never behind the ball
  const offerIdxs: number[] = [];
  for (let k = 0; k < 2; k += 1) {
    const o = nearestOutfield(agents, spotX, spotY, undefined, [taker.slotIndex, ...offerIdxs]);
    if (o) offerIdxs.push(o.slotIndex);
  }
  const inward = spotY < 0.5 ? 1 : -1;
  const fkOfferSpots = [
    { x: clamp(spotX + dir * 0.11, 0.06, 0.94), y: clamp(spotY + inward * 0.12, 0.08, 0.92) },
    { x: clamp(spotX + dir * 0.08, 0.06, 0.94), y: clamp(spotY - inward * 0.1, 0.08, 0.92) },
  ];
  const takerDist = Math.hypot(taker.x - spotX, taker.y - spotY);
  const walkDuration = clamp(takerDist / Math.max(0.08, taker.profile.baseMaxSpeed), 0.7, 1.3);
  state.restart = {
    kind: 'free_kick',
    teamIsHome: defendingIsHome,
    takerIdx: taker.slotIndex,
    spotX,
    spotY,
    timer: 0,
    phase: 'walk',
    walkDuration,
    readyDuration: RESTART_READY_SEC.free_kick_buildup,
    targetIdx: null,
    offerIdxs,
    quick: true,
    wallIdxs: [],
    fkDelivery: 'buildup',
    fkTier: 'buildup',
    fkShoot: false,
    fkOfferSpots,
    elapsed: 0,
  };
  stopLivePlayForRestart(state, defendingIsHome);
  if (opts.silent) return true;
  state.impactRing = { x: spotX, y: spotY, alpha: 1, color: '#fbbf24' };
  const offender = opts.offenderIdx !== undefined ? teamOf(state, !defendingIsHome)[opts.offenderIdx] : undefined;
  showBroadcastBanner(state, 'offside', !defendingIsHome, {
    subtitle: offender?.profile.name,
  });
  return true;
}

/** Brings the dead ball back to the restart spot smoothly; true once it is there. */
function fetchDeadBallToward(
  state: PitchSimState,
  x: number,
  y: number,
  dt: number,
  restartTouch: { isHome: boolean; idx: number },
  leftSec: number,
): boolean {
  const b = state.ball;
  settleBallOutOfPlay(state);
  const gapM = meterDist(x - b.x, y - b.y);
  const ms = clamp(gapM / Math.max(dt, leftSec - BALL_FETCH_SETTLE_SEC), BALL_FETCH_MIN_MS, BALL_FETCH_MAX_MS);
  if (gapM <= ms * dt || gapM < 0.01) {
    resetBallToSpot(state, x, y, null, null, restartTouch);
    return true;
  }
  const k = (ms * dt) / gapM;
  const fromX = b.x;
  const fromY = b.y;
  b.x += (x - b.x) * k;
  b.y += (y - b.y) * k;
  b.prevX = fromX;
  b.prevY = fromY;
  return false;
}

function pickRestartTarget(state: PitchSimState, r: PitchRestartState): PlayerAgentState | null {
  const agents = teamOf(state, r.teamIsHome);
  if (r.kind === 'free_kick' && r.fkDelivery === 'box' && r.fkRunSpots && r.fkRunSpots.length > 0) {
    // v12.39: the curled ball goes into the run of the best header among the runners, least marked
    let best: PlayerAgentState | null = null;
    let bestScore = -999;
    for (let k = 0; k < r.offerIdxs.length; k += 1) {
      const a = agents[r.offerIdxs[k]];
      const run = r.fkRunSpots[k];
      if (!a || !run) continue;
      const score =
        a.profile.attrs.aer * 0.04 - pressureAt(state, r.teamIsHome, run.x, run.y) * 6 + nextSimRng(state) * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best) return best;
  }
  if (r.kind === 'free_kick' && r.fkDelivery === 'box') {
    // The best header of the ball attacking the box, least marked
    let best: PlayerAgentState | null = null;
    let bestScore = -999;
    for (let i = 1; i < agents.length; i += 1) {
      if (agents[i].sentOff) continue; // v12.51 walking off after a red card
      if (i === r.takerIdx) continue;
      const a = agents[i];
      const depth = getAttackDepth(r.teamIsHome, a.x);
      if (depth < 0.74 || Math.abs(a.y - 0.5) > 0.26) continue;
      const score =
        a.profile.attrs.aer * 0.04 +
        depth * 2 -
        pressureAt(state, r.teamIsHome, a.x, a.y) * 8 +
        nextSimRng(state) * 0.1;
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best) return best;
  }
  if (r.kind === 'throw_in' && r.throwRoutine === 'long_throw') {
    // v12.47 the long throw goes to the near-post flicker
    const flicker = agents[r.offerIdxs[0] ?? -1];
    if (flicker && flicker.slotIndex !== 0) return flicker;
  }
  if (r.kind === 'throw_in' || r.kind === 'free_kick') {
    if (r.kind === 'free_kick' && r.fkLayoffIdx !== undefined) {
      // v12.47 lay-off / two-stage: the square ball to the man beside it
      const lay = agents[r.fkLayoffIdx];
      if (lay && lay.slotIndex !== 0) return lay;
    }
    let best: PlayerAgentState | null = null;
    let bestScore = 999;
    // v12.53 an attacking throw goes forward: a man well behind the throw is the last choice (the ball
    // is thrown to a man, not onto the grass ahead of him)
    const fwdThrowMinDepth =
      r.kind === 'throw_in' && getAttackDepth(r.teamIsHome, r.spotX) >= ATTACKING_THROW_IN_DEPTH
        ? getAttackDepth(r.teamIsHome, r.spotX) + 0.01 - THROW_IN_MAX_FORWARD_SHIFT_M / 105
        : -1;
    for (const idx of r.offerIdxs) {
      const a = agents[idx];
      if (!a) continue;
      const behindThrow = getAttackDepth(r.teamIsHome, a.x + (r.teamIsHome ? 0.01 : -0.01)) < fwdThrowMinDepth;
      const score = pressureAt(state, r.teamIsHome, a.x, a.y) + nextSimRng(state) * 0.02 + (behindThrow ? 1 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best ?? nearestOutfield(agents, r.spotX, clamp(r.spotY, 0.1, 0.9), undefined, [r.takerIdx]);
  }
  if (r.kind === 'goal_kick' && (r.goalKickMode === 'long_kick' || r.goalKickMode === 'medium_wide_clip')) {
    const t = agents[r.goalKickTargetIdx ?? -1];
    if (t) return t;
  }
  if (r.kind === 'goal_kick' && r.goalKickMode === 'short_buildup') {
    // The free man among the split centre-backs / the holder / the full-backs
    let best: PlayerAgentState | null = null;
    let bestScore = 999;
    for (let k = 0; k < r.offerIdxs.length; k += 1) {
      const a = agents[r.offerIdxs[k]];
      if (!a || a.slotIndex === r.takerIdx) continue;
      const d = Math.hypot(a.x - r.spotX, a.y - r.spotY);
      if (d < 0.05 || d > 0.42) continue;
      const score = pressureAt(state, r.teamIsHome, a.x, a.y) * 6 + d * 0.5 + (k >= 3 ? 0.05 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best) return best;
  }
  if (r.kind === 'goal_kick') {
    // Long kick toward a midfielder / forward around the halfway line on the same side
    let best: PlayerAgentState | null = null;
    let bestScore = -999;
    for (let i = 1; i < agents.length; i += 1) {
      if (agents[i].sentOff) continue; // v12.51 walking off after a red card
      const a = agents[i];
      const depth = getAttackDepth(r.teamIsHome, a.x);
      if (depth < 0.32 || depth > 0.66) continue;
      const score = -Math.abs(depth - 0.5) - Math.abs(a.y - r.spotY) * 0.4 - pressureAt(state, r.teamIsHome, a.x, a.y);
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best ?? agents[6] ?? agents[5] ?? null;
  }
  // v12.39 corner: the short option, or the zone attacker the cross is aimed at (best header, least
  // marked, a little luck; the edge of the box only now and then)
  const zones = r.cornerZones ?? [];
  if (r.cornerDelivery === 'short' || (r.cornerDelivery === undefined && r.quick)) {
    const shortOpt = agents[r.offerIdxs[zones.length] ?? -1];
    return shortOpt && shortOpt.slotIndex !== 0
      ? shortOpt
      : nearestOutfield(agents, r.spotX, r.spotY, undefined, [r.takerIdx]);
  }
  if (zones.length > 0 && r.cornerRoutine !== undefined && nextSimRng(state) < CORNER_ROUTINE_AIM_SHARE) {
    // v12.47 the routine's man (near-post flicker / freed target / edge volley / six-yard crowd)
    const aim = CORNER_ROUTINE_AIM_ZONE[r.cornerRoutine] ?? 0;
    const a = agents[r.offerIdxs[aim] ?? -1];
    if (a && a.slotIndex !== 0) return a;
  }
  if (zones.length > 0) {
    let best: PlayerAgentState | null = null;
    let bestScore = -999;
    for (let k = 0; k < zones.length; k += 1) {
      const a = agents[r.offerIdxs[k]];
      if (!a) continue;
      const score =
        a.profile.attrs.aer * 0.04 -
        pressureAt(state, r.teamIsHome, zones[k].x, zones[k].y) * 6 +
        nextSimRng(state) * 0.6 -
        (k === 3 ? 0.9 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best) return best;
  }
  let best: PlayerAgentState | null = null;
  let bestDepth = -1;
  for (let i = 1; i < agents.length; i += 1) {
    if (agents[i].sentOff) continue; // v12.51 walking off after a red card
    if (i === r.takerIdx) continue;
    const a = agents[i];
    const depth = getAttackDepth(r.teamIsHome, a.x);
    if (Math.abs(a.y - 0.5) > 0.24) continue;
    if (depth > bestDepth) {
      bestDepth = depth;
      best = a;
    }
  }
  return best ?? nearestOutfield(agents, r.spotX, r.spotY, undefined, [r.takerIdx]);
}

// ----------------------------------------------------------------------------
// v12.58 set-piece formation gate: the run-up waits for the box (and the wall) to be set
// ----------------------------------------------------------------------------

/** A man is fully on his mark within this (m) and counts for nothing beyond the outer radius. */
export const SET_PIECE_MARK_IN_M = 1.2;
export const SET_PIECE_MARK_OUT_M = 3.4;
/** A marker is set goal side of his man within this (m) of him (nothing beyond the outer radius). */
export const SET_PIECE_MARKER_IN_M = 2.2;
export const SET_PIECE_MARKER_OUT_M = 4.6;
/** A wall man is set within this of his spot in the wall (m). */
export const SET_PIECE_WALL_IN_M = 0.6;
export const SET_PIECE_WALL_OUT_M = 2.4;
/** The kicker holds his run-up for the box at most this long (s) ... */
export const SET_PIECE_FORMATION_MAX_WAIT_SEC = 4.5;
/** While he waits for the box the match clock runs at this share (the referee lets it be set). */
export const SET_PIECE_FORMATION_CLOCK_SHARE = 0.25;

/** Is the restart's run-up being held for its shape right now (render / clock read)? */
export function isSetPieceFormationHolding(r: PitchRestartState | null): boolean {
  return r !== null && r.phase === 'ready' && !r.formationPassed && (r.formationWaitSec ?? 0) > 0;
}
/** ... and the longer he has waited, the less of the box he still waits for (all of it at first). */
export const SET_PIECE_FORMATION_RELAX = 0.22;
/** After this long waiting he waves the late men on (once). */
export const SET_PIECE_FORMATION_WAVE_SEC = 0.9;

/** Is this restart a set piece whose run-up waits for the shape (a full corner / free kick into the box)? */
export function isFormationGatedRestart(
  r: Pick<PitchRestartState, 'kind' | 'quick' | 'fkTier' | 'cornerRoutine'>,
): boolean {
  if (r.quick) return false;
  if (r.kind === 'corner_kick') return r.cornerRoutine !== 'quick_corner_surprise';
  return r.kind === 'free_kick' && r.fkTier !== undefined && r.fkTier !== 'buildup';
}

/** How long before the strike the late runs / run-up begin (the gate holds the beat just before it). */
export function resolveFormationLeadSec(r: Pick<PitchRestartState, 'kind'>): number {
  return r.kind === 'corner_kick' ? Math.max(CORNER_ZONE_RUN_SEC, CORNER_RUN_UP_SEC) : Math.max(FREE_KICK_RUN_SEC, FREE_KICK_RUN_UP_SEC);
}

/** 1 on the mark, easing to 0 at the outer radius (metres on the 105 x 68 pitch). */
function markSetFactor(dx: number, dy: number, inM: number, outM: number): number {
  const m = Math.hypot(dx * PITCH_LENGTH_M, dy * PITCH_WIDTH_M);
  if (m <= inM) return 1;
  if (m >= outM) return 0;
  const u = (m - inM) / (outM - inM);
  return 1 - u * u * (3 - 2 * u);
}

/** Where offer k holds before the late run (the same spot the restart steers him to). */
export function resolveRestartHoldSpot(r: PitchRestartState, k: number): { x: number; y: number } {
  if (r.kind === 'corner_kick' && r.cornerRoutine === 'short_corner_2v1_angle' && k === 3) {
    return cornerPoint(r, CORNER_2V1_ANGLE_SPOT.depth, CORNER_2V1_ANGLE_SPOT.y);
  }
  return offerSpot(r, k);
}

/**
 * v12.58 how much of the set piece's shape is set (0..1): the key attackers on their hold marks, the
 * screens and the lay-off man, the zonal defenders on their spots, each marker goal side of his man and
 * the wall at 9.15 m - a continuous share (each man eases from set to not set over a couple of metres).
 */
export interface SetPieceFormationPart {
  role: 'attacker' | 'screen' | 'layoff' | 'zonal' | 'marker' | 'wall';
  isHome: boolean;
  idx: number;
  /** 1 on his mark .. 0 at the outer radius */
  set: number;
  weight: number;
}

/** v12.58 where a corner marker holds: goal side of his man (zonal: drawn toward the six-yard line). */
export function resolveCornerMarkerSpot(
  r: Pick<PitchRestartState, 'teamIsHome' | 'cornerDefScheme'>,
  man: Pick<PlayerAgentState, 'x' | 'y'>,
): { x: number; y: number } {
  const goalX = atkX(r.teamIsHome, 1);
  const gx = goalX - man.x;
  const gy = 0.5 - man.y;
  const g = Math.max(1e-5, Math.hypot(gx, gy));
  const goalSide = r.cornerDefScheme === 'man_to_man' ? CORNER_MARK_GOAL_SIDE * 0.75 : CORNER_MARK_GOAL_SIDE;
  let tx = man.x + (gx / g) * goalSide;
  let ty = man.y + (gy / g) * goalSide;
  if (r.cornerDefScheme === 'zonal') {
    tx = lerp01(tx, atkX(r.teamIsHome, 0.952), 0.35);
    ty = lerp01(ty, 0.5, 0.2);
  }
  return { x: clamp(tx, 0.02, 0.98), y: clamp(ty, 0.03, 0.97) };
}

/** v12.58 each key man of the set piece and how set he is on his mark (the gate reads their share). */
export function resolveSetPieceFormationParts(state: PitchSimState, r: PitchRestartState): SetPieceFormationPart[] {
  const agents = teamOf(state, r.teamIsHome);
  const opps = teamOf(state, !r.teamIsHome);
  const parts: SetPieceFormationPart[] = [];
  const push = (role: SetPieceFormationPart['role'], isHome: boolean, a: PlayerAgentState, spot: { x: number; y: number }, inM: number, outM: number, weight: number) => {
    parts.push({ role, isHome, idx: a.slotIndex, set: markSetFactor(a.x - spot.x, a.y - spot.y, inM, outM), weight });
  };
  for (let k = 0; k < r.offerIdxs.length; k += 1) {
    const a = agents[r.offerIdxs[k]];
    if (!a || a.sentOff) continue;
    // the headers / runners are the point of it: they weigh more than the short option
    push('attacker', r.teamIsHome, a, resolveRestartHoldSpot(r, k), SET_PIECE_MARK_IN_M, SET_PIECE_MARK_OUT_M, k < 3 ? 1.4 : 1);
  }
  const screens = r.kind === 'corner_kick' ? r.cornerScreenIdxs : r.fkScreenIdxs;
  for (let k = 0; k < (screens?.length ?? 0); k += 1) {
    const a = agents[screens![k]];
    if (!a || a.sentOff) continue;
    push('screen', r.teamIsHome, a, resolveSetPieceScreenSpot(state, r, k), SET_PIECE_MARK_IN_M, SET_PIECE_MARK_OUT_M, 0.8);
  }
  if (r.kind === 'free_kick' && r.fkLayoffIdx !== undefined && r.fkLayoffSpot) {
    const lay = agents[r.fkLayoffIdx];
    if (lay && !lay.sentOff) push('layoff', r.teamIsHome, lay, r.fkLayoffSpot, SET_PIECE_MARK_IN_M, SET_PIECE_MARK_OUT_M, 1);
  }
  for (const z of r.cornerZonal ?? []) {
    const d = opps[z.idx];
    if (!d || d.sentOff) continue;
    push('zonal', !r.teamIsHome, d, z, SET_PIECE_MARK_IN_M, SET_PIECE_MARK_OUT_M, 1);
  }
  for (const mk of r.cornerMarkers ?? []) {
    const d = opps[mk.defIdx];
    const a = agents[mk.atkIdx];
    if (!d || !a || d.sentOff || a.sentOff) continue;
    push('marker', !r.teamIsHome, d, resolveCornerMarkerSpot(r, a), SET_PIECE_MARKER_IN_M, SET_PIECE_MARKER_OUT_M, 1);
  }
  if (r.kind === 'free_kick') {
    const wall = r.wallIdxs ?? [];
    for (let k = 0; k < wall.length; k += 1) {
      const w = opps[wall[k]];
      if (!w || w.sentOff) continue;
      push('wall', !r.teamIsHome, w, freeKickWallSpot(r.spotX, r.spotY, r.teamIsHome, k, wall.length), SET_PIECE_WALL_IN_M, SET_PIECE_WALL_OUT_M, 1.2);
    }
  }
  return parts;
}

/**
 * v12.58 how much of the set piece's shape is set (0..1): the key attackers on their hold marks, the
 * screens and the lay-off man, the zonal defenders on their spots, each marker goal side of his man and
 * the wall at 9.15 m - a continuous share (each man eases from set to not set over a couple of metres).
 */
export function resolveSetPieceFormationShare(state: PitchSimState, r: PitchRestartState): number {
  let sum = 0;
  let n = 0;
  for (const p of resolveSetPieceFormationParts(state, r)) {
    sum += p.set * p.weight;
    n += p.weight;
  }
  return n > 0 ? sum / n : 1;
}

/**
 * v12.58 the gate itself (ready phase): just before the late runs / the run-up, the beat is held while
 * the shape is short of what the kicker waits for. He waits for all of it at first and accepts a little
 * less the longer it takes; past the wait budget he goes anyway. The restart's total cap grows by the wait.
 */
function stepSetPieceFormationGate(state: PitchSimState, r: PitchRestartState, taker: PlayerAgentState, dt: number): void {
  if (r.phase !== 'ready' || r.formationPassed || !isFormationGatedRestart(r)) return;
  const gateAt = Math.max(0, r.readyDuration - resolveFormationLeadSec(r));
  if (r.timer < gateAt - 1e-4 - 1e-9) return;
  const waited = r.formationWaitSec ?? 0;
  const share = resolveSetPieceFormationShare(state, r);
  r.formationShare = share;
  const need = 1 - SET_PIECE_FORMATION_RELAX * Math.min(1, waited / SET_PIECE_FORMATION_MAX_WAIT_SEC);
  if (share >= need - 1e-9 || waited >= SET_PIECE_FORMATION_MAX_WAIT_SEC) {
    // set: the late runs and the run-up go from here
    r.formationPassed = true;
    state.stats.setPieceFormationGates = (state.stats.setPieceFormationGates ?? 0) + 1;
    state.stats.setPieceFormationShareSum = (state.stats.setPieceFormationShareSum ?? 0) + share;
    if (waited > 0) {
      state.stats.setPieceFormationWaits = (state.stats.setPieceFormationWaits ?? 0) + 1;
      state.stats.setPieceFormationWaitSec = (state.stats.setPieceFormationWaitSec ?? 0) + waited;
      if (waited >= SET_PIECE_FORMATION_MAX_WAIT_SEC) {
        state.stats.setPieceFormationTimeouts = (state.stats.setPieceFormationTimeouts ?? 0) + 1;
      }
    }
    return;
  }
  // not set yet: the beat is held just short of the runs (the late runs start at gateAt itself)
  r.timer = Math.max(0, gateAt - 1e-4);
  r.formationWaitSec = waited + dt;
  if (!r.formationSignalled && r.formationWaitSec >= SET_PIECE_FORMATION_WAVE_SEC) {
    r.formationSignalled = true;
    setAgentPose(taker, 'call_for_ball', CORNER_SIGNAL_SEC, 'none');
  }
}

/** v13.0 a free kick played short: the last step onto the ball (s). */
const SHORT_FREE_KICK_STEP_SEC = 0.35;

/** v13.0 the time a set taker still gets once the restart has run into its cap: his run-up / his throw (s). */
const CAP_RUN_UP_GRACE_SEC = 0.9;

/** ... and how much of the ready beat is that run-up. */
function capRunUpSec(r: PitchRestartState): number {
  if (r.kind === 'corner_kick') return CORNER_RUN_UP_SEC;
  if (r.kind === 'free_kick') return FREE_KICK_RUN_UP_SEC;
  return r.kind === 'throw_in' ? THROW_IN_STRIP_SEC : 0;
}

/** Advances the active restart: walk to the spot -> set -> take it (the taker is at the ball). */
export function stepOpenPlayRestart(state: PitchSimState, dt: number, hooks: OpenPlayRestartHooks = {}): void {
  const r = state.restart;
  if (!r) return;
  const agents = teamOf(state, r.teamIsHome);
  const doctrine = r.teamIsHome ? state.homeDoctrine : state.awayDoctrine;
  const taker = agents[r.takerIdx];
  if (!taker) {
    state.restart = null;
    return;
  }
  r.timer += dt;
  r.elapsed = (r.elapsed ?? 0) + dt;
  // v12.58 the run-up waits for the box / the wall to be set
  stepSetPieceFormationGate(state, r, taker, dt);
  const stand = restartStandPoint(r);
  const facing =
    r.kind === 'free_kick'
      ? Math.atan2(0.5 - r.spotY, (r.teamIsHome ? 1 : 0) - r.spotX)
      : Math.atan2(0.5 - r.spotY, 0.5 - r.spotX);

  // v12.37 long goal kick: the centre-back goes up the pitch with the target man (goal side of him)
  if (r.kind === 'goal_kick' && r.wallIdxs && r.wallIdxs.length > 0) {
    const opps = teamOf(state, !r.teamIsHome);
    const oppDoctrine = r.teamIsHome ? state.awayDoctrine : state.homeDoctrine;
    const marker = opps[r.wallIdxs[0]];
    const target = agents[r.goalKickTargetIdx ?? -1];
    if (marker && target) {
      const goalSide = r.teamIsHome ? 1 : -1;
      applyAgentSteering({
        agent: marker,
        targetX: clamp(target.x + goalSide * 0.022, 0.05, 0.95),
        targetY: clamp(target.y + (target.y < 0.5 ? 0.008 : -0.008), 0.06, 0.94),
        sprintDemand: 0.85,
        teammates: opps,
        doctrine: oppDoctrine,
        dt,
        skipSeparation: true,
        isDefendingTeam: true,
      });
    }
  } else if (r.wallIdxs && r.wallIdxs.length > 0) {
    const opps = teamOf(state, !r.teamIsHome);
    const oppDoctrine = r.teamIsHome ? state.awayDoctrine : state.homeDoctrine;
    for (let k = 0; k < r.wallIdxs.length; k += 1) {
      const w = opps[r.wallIdxs[k]];
      if (!w) continue;
      const spot = freeKickWallSpot(r.spotX, r.spotY, r.teamIsHome, k, r.wallIdxs.length);
      applyAgentSteering({
        agent: w,
        targetX: spot.x,
        targetY: spot.y,
        sprintDemand: 0.8,
        teammates: opps,
        doctrine: oppDoctrine,
        dt,
        skipSeparation: true,
      });
      if (Math.hypot(w.x - spot.x, w.y - spot.y) < 0.012) {
        const face = Math.atan2(r.spotY - w.y, r.spotX - w.x);
        w.heading = face;
        w.facingAngle = face;
        if (Math.abs(Math.cos(face)) > 0.309) w.facingRight = Math.cos(face) > 0;
      }
    }
  }

  if (r.kind === 'corner_kick') stepCornerDefenders(state, r, dt);
  stepSetPieceScreens(state, r, dt);

  // Offers make themselves available (v12.39: corner zone attackers and free-kick runners hold their
  // marks, then attack the box in the last beat before the kick)
  const lateRun =
    r.phase === 'ready' &&
    r.timer >= r.readyDuration - (r.kind === 'corner_kick' ? CORNER_ZONE_RUN_SEC : FREE_KICK_RUN_SEC);
  for (let k = 0; k < r.offerIdxs.length; k += 1) {
    const o = agents[r.offerIdxs[k]];
    if (!o) continue;
    const isGoalKick = r.kind === 'goal_kick';
    const runSpot =
      !lateRun
        ? undefined
        : r.kind === 'corner_kick'
          ? r.cornerZones?.[k]
          : r.kind === 'free_kick'
            ? r.fkRunSpots?.[k]
            : undefined;
    // v12.42 throw-in cross-switch: the two options start on each other's spot, then cross to lose markers
    const switchPair = r.kind === 'throw_in' && !r.quick && r.throwRoutine !== 'long_throw' && r.offerIdxs.length >= 2 && k < 2;
    const crossSwitch = switchPair && (r.phase === 'walk' || (r.phase === 'ready' && r.timer < THROW_IN_SWITCH_SEC));
    const switchedCross = switchPair && r.phase === 'ready' && !crossSwitch;
    let spot =
      runSpot ??
      (isGoalKick
        ? goalKickStageSpot(state, r, r.offerIdxs[k])
        : r.kind === 'corner_kick' && r.cornerRoutine === 'short_corner_2v1_angle' && k === 3
          ? cornerPoint(r, CORNER_2V1_ANGLE_SPOT.depth, CORNER_2V1_ANGLE_SPOT.y)
          : crossSwitch
              ? offerSpot(r, 1 - k)
              : offerSpot(r, k));
    // v12.47 check-in beat: the options come toward the ball to give the taker a lane
    if (r.checkInWaited && r.phase === 'ready' && r.kind !== 'corner_kick' && !runSpot) {
      spot = { x: lerp01(spot.x, r.spotX, RESTART_CHECK_IN_PULL), y: lerp01(spot.y, r.spotY, RESTART_CHECK_IN_PULL) };
    }
    // v12.53 a big man coming up from deep for a corner hurries to his mark (he is the header target)
    const cornerCatchUp =
      r.kind === 'corner_kick' && !runSpot && k < 3 && Math.hypot(o.x - spot.x, o.y - spot.y) > CORNER_CATCH_UP_DIST;
    applyAgentSteering({
      agent: o,
      targetX: spot.x,
      targetY: spot.y,
      sprintDemand:
        runSpot || switchedCross || cornerCatchUp ? 1 : isGoalKick && r.goalKickMode === 'long_kick' ? 0.92 : 0.7,
      teammates: agents,
      doctrine,
      dt,
      skipSeparation: !isGoalKick,
    });
  }

  // v12.37 hard cap: no restart outlives MAX_RESTART_TOTAL_SEC (taker put on his mark, ball released)
  const restartCapSec =
    MAX_RESTART_TOTAL_SEC + (r.formationWaitSec ?? 0) + (r.goalKickRunUp ? GOAL_KICK_RUN_UP_MAX_SEC + 0.7 : 0);
  let capForced = false;
  if ((r.elapsed ?? 0) >= restartCapSec && r.phase !== 'release') {
    if (r.kind === 'goal_kick' && r.phase === 'ready' && !r.goalKickRunUp) {
      // v12.58 a keeper set over his goal kick decides it now and runs onto it (never put on his mark)
      r.timer = Math.max(r.timer, r.readyDuration);
    } else if (r.phase === 'ready' && (r.elapsed ?? 0) < restartCapSec + CAP_RUN_UP_GRACE_SEC) {
      // v13.0 the wait is over: he takes his run-up and plays it (he used to be put on the mark behind the
      // flag, a metre away in one tick, and to strike the ball from there)
      r.formationPassed = true;
      r.timer = Math.max(r.timer, r.readyDuration - capRunUpSec(r));
    } else {
      // v12.53 a taker already set over the ball (the ready beat) just plays it now: a long walk at real
      // speed (a slower man coming over from deep) is not a stuck restart
      if (r.phase !== 'ready') state.stats.restartFailsafes += 1;
      if (r.phase !== 'ready') placeAgentForSetPiece(taker, stand.x, stand.y, facing, isOutsideLinesRestart(r.kind));
      resetBallToSpot(state, r.spotX, r.spotY, null, null, { isHome: r.teamIsHome, idx: r.takerIdx });
      r.phase = 'release';
      capForced = true;
    }
  }

  if (r.phase === 'walk') {
    const ballAtSpot = fetchDeadBallToward(
      state,
      r.spotX,
      r.spotY,
      dt,
      { isHome: r.teamIsHome, idx: r.takerIdx },
      r.walkDuration - r.timer,
    );
    const dist = Math.hypot(taker.x - stand.x, taker.y - stand.y);
    const remaining = Math.max(0.12, r.walkDuration - r.timer);
    const need = dist / (Math.max(0.08, taker.profile.baseMaxSpeed) * remaining);
    applyAgentSteering({
      agent: taker,
      targetX: stand.x,
      targetY: stand.y,
      sprintDemand: clamp(0.45 + need * 0.6, 0.45, 1),
      teammates: agents,
      doctrine,
      dt,
      skipSeparation: true,
      speedBoost: need > 1 ? clamp(need, 1, 1.28) : 1,
      allowOutsideLines: isOutsideLinesRestart(r.kind),
    });
    // v12.37: past walkDuration + 1.8s the restart is forced through once the taker has settled nearby
    // v12.50: a taker still running in at real speed is arriving, not stuck (the total cap still holds)
    const takerArriving =
      dist > RESTART_STAND_RADIUS && meterSpeed(taker.vx, taker.vy) > RESTART_ARRIVING_MIN_MS;
    const overtime = r.timer > r.walkDuration + RESTART_WALK_OVERTIME_SEC && !takerArriving;
    if (overtime && dist <= RESTART_STAND_RADIUS * 3 && !ballAtSpot) {
      resetBallToSpot(state, r.spotX, r.spotY, null, null, { isHome: r.teamIsHome, idx: r.takerIdx });
    }
    const settledOnMark = ballAtSpot && dist <= RESTART_STAND_RADIUS && r.timer >= r.walkDuration;
    const settled = settledOnMark || (overtime && dist <= RESTART_STAND_RADIUS * 3);
    if (settled) {
      if (overtime && !settledOnMark) state.stats.restartFailsafes += 1;
      r.phase = 'ready';
      r.timer = 0;
      // v12.50 a long run in eats into the beat over the ball, never past the restart's total budget
      r.readyDuration = Math.min(
        r.readyDuration,
        Math.max(RESTART_READY_MIN_SEC, MAX_RESTART_TOTAL_SEC - (r.elapsed ?? 0) - RESTART_READY_BUDGET_MARGIN_SEC),
      );
      // (his velocity is zeroed from the next tick on, in the ready phase - this tick he really moved)
      taker.heading = facing;
      taker.facingAngle = facing;
      if (Math.abs(Math.cos(facing)) > 0.309) taker.facingRight = Math.cos(facing) > 0;
      if (r.kind === 'throw_in') {
        setAgentPose(taker, 'throw_in', r.readyDuration + 0.4, 'none');
        taker.spriteAnimTimer = 0;
      }
    } else if (overtime && r.kind !== 'goal_kick' && r.timer > r.walkDuration + RESTART_WALK_OVERTIME_SEC + 0.6) {
      // Blocked taker: the next nearest outfield team-mate comes over instead (once, never a loop:
      // `elapsed` keeps running and MAX_RESTART_TOTAL_SEC ends the restart whatever happens)
      const alt = nearestOutfield(agents, r.spotX, r.spotY, undefined, [r.takerIdx, ...r.offerIdxs]);
      if (alt) r.takerIdx = alt.slotIndex;
      r.timer = r.walkDuration;
    }
    return;
  }

  // v12.58 goal kick: the run-up onto the decided ball, struck on its strike frame
  let goalKickStruck = false;
  if (r.phase === 'ready' && r.kind === 'goal_kick' && r.goalKickRunUp) {
    if (!stepGoalKickRunUp(state, r, taker, agents, doctrine, dt)) return;
    r.phase = 'release';
    goalKickStruck = true;
  }

  if (r.phase === 'ready') {
    const runUp = r.kind === 'corner_kick' && r.timer >= r.readyDuration - CORNER_RUN_UP_SEC;
    // v12.42 signals: the corner taker raises an arm; at a direct free kick the keeper waves his wall
    if (!r.signalled) {
      r.signalled = true;
      if (r.kind === 'corner_kick' && !r.quick) {
        // v12.47 a worked routine gets the two-arm signal, a plain whipped ball the raised arm
        const worked = r.cornerRoutine !== undefined && r.cornerRoutine !== 'inswing_six_yard_crowd';
        setAgentPose(taker, worked ? 'set_piece_signal_double' : 'call_for_ball', CORNER_SIGNAL_SEC, 'none');
      } else if (r.kind === 'free_kick' && r.fkTier === 'direct') {
        const gk = teamOf(state, !r.teamIsHome)[0];
        if (gk) setAgentPose(gk, 'call_for_ball', FREE_KICK_GK_GESTURE_SEC, 'none');
        if (r.fkRoutine === 'short_layoff' || r.fkRoutine === 'two_stage') {
          setAgentPose(taker, 'set_piece_signal_double', FREE_KICK_GK_GESTURE_SEC, 'none');
        }
      }
    }
    const setPieceFk = r.kind === 'free_kick' && !r.quick && r.fkTier !== undefined && r.fkTier !== 'buildup';
    if (setPieceFk) {
      // v12.42 3-4 steps back facing the ball, a pause over it, then a 0.38s run-up onto the strike
      const goalX = r.teamIsHome ? 1 : 0;
      const gx = goalX - r.spotX;
      const gy = 0.5 - r.spotY;
      const g = Math.max(1e-5, Math.hypot(gx, gy));
      const ux = gx / g;
      const uy = gy / g;
      const runUpStart = r.readyDuration - FREE_KICK_RUN_UP_SEC;
      const back = {
        x: clamp(stand.x - ux * FREE_KICK_BACKSTEP_DIST, 0.02, 0.98),
        y: clamp(stand.y - uy * FREE_KICK_BACKSTEP_DIST, 0.03, 0.97),
      };
      if (r.timer < FREE_KICK_BACKSTEP_SEC) {
        applyAgentSteering({
          agent: taker,
          targetX: back.x,
          targetY: back.y,
          sprintDemand: 0.3,
          teammates: agents,
          jockeyBallPos: { x: r.spotX, y: r.spotY },
          doctrine,
          dt,
          skipSeparation: true,
        });
        // v12.78 the steps back are a backpedal - his eyes stay on the ball and the goal behind it
        faceAgentToward(taker, facing, dt);
      } else if (r.timer < runUpStart) {
        taker.vx = 0;
        taker.vy = 0;
        faceAgentToward(taker, facing, dt);
      } else {
        const strikeX = r.spotX - ux * 0.006;
        const strikeY = r.spotY - uy * 0.006;
        const dist = Math.hypot(strikeX - taker.x, strikeY - taker.y);
        const left = Math.max(dt, r.readyDuration - r.timer);
        const need = dist / (Math.max(0.08, taker.profile.baseMaxSpeed) * left);
        applyAgentSteering({
          agent: taker,
          targetX: strikeX,
          targetY: strikeY,
          sprintDemand: clamp(0.55 + need * 0.5, 0.55, 1),
          teammates: agents,
          jockeyBallPos: { x: r.spotX, y: r.spotY },
          doctrine,
          dt,
          skipSeparation: true,
          noArriveSlowdown: true,
          speedBoost: need > 1 ? clamp(need, 1, 1.28) : 1,
        });
        // v12.78 an angled approach is fine, a sideways shuffle beside the ball never turns him off goal
        const moving = Math.hypot(taker.vx, taker.vy) > 1e-5;
        faceAgentToward(taker, resolveRunUpFacing(Math.atan2(taker.vy, taker.vx), facing, moving), dt);
      }
    } else if (runUp) {
      // v12.38: the diagonal run-up from behind the flag to the ball on the arc (a few strides)
      const kickPoint = resolveCornerKickPoint(r);
      applyAgentSteering({
        agent: taker,
        targetX: kickPoint.x,
        targetY: kickPoint.y,
        sprintDemand: 0.8,
        teammates: agents,
        jockeyBallPos: { x: r.spotX, y: r.spotY },
        doctrine,
        dt,
        skipSeparation: true,
        noArriveSlowdown: true,
        allowOutsideLines: true,
      });
    } else if (r.kind === 'corner_kick') {
      // He settles on his mark behind the flag (outside both lines), eyes on the ball
      applyAgentSteering({
        agent: taker,
        targetX: stand.x,
        targetY: stand.y,
        sprintDemand: 0.45,
        teammates: agents,
        jockeyBallPos: { x: r.spotX, y: r.spotY },
        doctrine,
        dt,
        skipSeparation: true,
        allowOutsideLines: true,
      });
    } else if (r.kind === 'goal_kick') {
      // v12.58 he backs off to his run-up mark facing the ball
      stepGoalKickSetup(state, r, taker, agents, doctrine, dt);
    } else if (r.kind === 'free_kick') {
      // v13.0 a free kick played short: he settles behind the ball, then steps onto it (he used to stand
      // still wherever his walk had ended, up to 2.7 m off it, and to pass it from there)
      const onIt = r.timer >= r.readyDuration - SHORT_FREE_KICK_STEP_SEC;
      const back = onIt ? 0.45 : 1;
      applyAgentSteering({
        agent: taker,
        targetX: r.spotX + (stand.x - r.spotX) * back,
        targetY: r.spotY + (stand.y - r.spotY) * back,
        sprintDemand: onIt ? 0.6 : 0.35,
        teammates: agents,
        jockeyBallPos: { x: r.spotX, y: r.spotY },
        doctrine,
        dt,
        skipSeparation: true,
      });
      faceAgentToward(taker, facing, dt);
    } else {
      taker.vx = 0;
      taker.vy = 0;
    }
    if (r.kind === 'throw_in') {
      // v12.33: the ball follows the hands on the throw_in strip (feet on the line): chest ->
      // behind the head (f1) -> overhead (f2) -> released on f3
      // v12.37: he holds the ball for a breath first, so the release lands on readyDuration
      // v12.42: the ball is held overhead (f2) for 0.4s before the throw (quick throws barely pause)
      const frameSec = THROW_IN_STRIP_SEC / THROW_IN_STRIP_FRAMES;
      const overheadHold = r.quick ? 0 : THROW_IN_OVERHEAD_HOLD_SEC;
      const stripLead = Math.max(0, r.readyDuration - frameSec * THROW_IN_RELEASE_FRAME - overheadHold);
      const holdingOverhead =
        overheadHold > 0 &&
        resolveThrowInLocalFrame(taker.spriteAnimTimer) === THROW_IN_RELEASE_FRAME - 1 &&
        r.timer < r.readyDuration - frameSec;
      if (r.timer >= stripLead && !holdingOverhead) taker.spriteAnimTimer += dt * PITCH_ANIM_TIMER_RATES.default.base;
      const frame = resolveThrowInLocalFrame(taker.spriteAnimTimer);
      const hold = resolveThrowInHandHold(frame);
      const b = state.ball;
      // v12.35: he picks the ball up - it travels from the line to his hands (never a jump)
      const handX = taker.x;
      const handY = taker.y + (r.spotY < 0.5 ? -hold.behind : hold.behind);
      const pickDist = Math.hypot(handX - b.x, handY - b.y);
      const pickStep = THROW_IN_PICKUP_SPEED * dt;
      if (pickDist <= pickStep) {
        b.x = handX;
        b.y = handY;
        b.z = hold.z;
      } else {
        b.x += ((handX - b.x) * pickStep) / pickDist;
        b.y += ((handY - b.y) * pickStep) / pickDist;
        b.z = Math.min(hold.z, b.z + THROW_IN_PICKUP_LIFT_SPEED * dt);
      }
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevZ = b.z;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      if (frame < THROW_IN_RELEASE_FRAME && r.timer < r.readyDuration + 0.6) return;
    } else {
      resetBallToSpot(state, r.spotX, r.spotY, null, null, { isHome: r.teamIsHome, idx: r.takerIdx });
      if (r.timer < r.readyDuration) return;
      // v12.56 a short goal kick is played to the centre-backs in the box (2019 law): the keeper waits
      // for the two of them to get in there, within the restart's total budget
      if (isShortGoalKickAwaitingCbs(state, r) && (r.elapsed ?? 0) < MAX_RESTART_TOTAL_SEC - RESTART_READY_BUDGET_MARGIN_SEC) {
        state.stats.goalKickCbWaits = (state.stats.goalKickCbWaits ?? 0) + 1;
        return;
      }
    }
    r.phase = 'release';
  }

  // v12.47 the pass is read before it is played (a cut lane is never played: switch / check-in / safe)
  let safeTarget: PlayerAgentState | null | undefined;
  if (goalKickStruck && r.goalKickRunUp) {
    safeTarget = agents[r.goalKickRunUp.targetIdx] ?? null;
  } else if (!(r.kind === 'free_kick' && r.fkShoot)) {
    const safe = resolveSafeRestartTarget(state, r, pickRestartTarget(state, r), hooks);
    if (safe.wait) {
      beginRestartCheckInWait(state, r, taker);
      return;
    }
    safeTarget = safe.target;
  }
  // a goal kick forced through by the hard cap is kicked now (no run-up on top of a stuck restart)
  if (r.kind === 'goal_kick' && !goalKickStruck && !capForced) {
    // v12.58 the ball is decided: now the run-up onto it (the kick follows on its strike frame)
    const decided = safeTarget !== undefined ? safeTarget : pickRestartTarget(state, r);
    if (decided) {
      beginGoalKickRunUp(state, r, taker, decided);
      r.phase = 'ready';
      return;
    }
  }
  const keepStrikePose = r.kind === 'goal_kick' && r.goalKickRunUp?.posed === true;

  // Release: the taker plays it from his own hands / feet
  state.restart = null;
  state.restartReleasedAt = { restart: r, simTime: state.simTime };
  if (r.kind === 'free_kick' && r.fkShoot) {
    // v12.47 the wall jumps on the strike
    const opps = teamOf(state, !r.teamIsHome);
    for (const w of r.wallIdxs ?? []) {
      const wa = opps[w];
      if (wa) setAgentPose(wa, 'wall_jump_block', 0.46, 'none');
    }
  }
  // v12.39 direct free kick: he goes for goal (the honest open-play shot: saves / wall / wide / frame)
  if (
    r.kind === 'free_kick' &&
    r.fkShoot &&
    hooks.directFreeKickShot?.(state, taker, r.teamIsHome, r.fkRoutine === 'chip_over_wall' ? 'chip' : 'strike')
  ) {
    setAgentPose(taker, 'power_kick', 0.42, taker.fxCue);
    state.stats.directFreeKickShots += 1;
    state.carrierHoldTimer = 0;
    state.carrierDecisionDelay = 0.3;
    return;
  }
  const target = safeTarget !== undefined ? safeTarget : pickRestartTarget(state, r);
  if (!target) return;
  r.targetIdx = target.slotIndex;
  const dir = r.teamIsHome ? 1 : -1;
  const spotDepth = getAttackDepth(r.teamIsHome, r.spotX);
  state.stats.passesAttempted += 1;
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.3;
  if (r.kind === 'throw_in' && r.throwRoutine === 'long_throw') {
    // v12.47 long throw: a flat, high throw (apex 0.34-0.42) into the near post for the flick-on
    const k = r.offerIdxs.indexOf(target.slotIndex);
    const post = k === 1 ? LONG_THROW_FAR_POST : LONG_THROW_NEAR_POST;
    const toX = atkX(r.teamIsHome, post.depth);
    const toY = r.spotY < 0.5 ? post.y : 1 - post.y;
    launchBallFlight({
      state,
      flightType: 'cross',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX,
      toY,
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      speedOverride: LONG_THROW_SPEED,
      maxArcZ: LONG_THROW_ARC_MIN_Z + nextSimRng(state) * (LONG_THROW_ARC_MAX_Z - LONG_THROW_ARC_MIN_Z),
    });
    markSetPieceDelivery(state, r.teamIsHome);
    setAgentPose(taker, 'long_throw_in', 0.5, 'none');
    // the body is already at the release key of the strip as the ball leaves the hands
    taker.spriteAnimTimer = 0.45 * LONG_THROW_STRIP_SEC * PITCH_ANIM_TIMER_RATES.default.base;
    const far = r.offerIdxs[1];
    if (k === 0 && far !== undefined) {
      state.setPieceFlick = {
        teamIsHome: r.teamIsHome,
        flickerIdx: target.slotIndex,
        farIdx: far,
        ttl: state.ball.flightDuration + 0.6,
        source: 'long_throw',
      };
    }
    return;
  }
  if (r.kind === 'throw_in') {
    const keepTimer = taker.spriteAnimTimer;
    let throwToX = clamp(target.x + dir * 0.01, 0.05, 0.95);
    // v12.39: an attacking throw-in is thrown forward, never back toward his own goal
    // v12.53 ... but only a step ahead of a man who has not got there yet: never onto empty grass
    // well ahead of him (then it goes to where he is)
    if (spotDepth >= ATTACKING_THROW_IN_DEPTH) {
      const forwardX = clamp(
        atkX(r.teamIsHome, Math.max(getAttackDepth(r.teamIsHome, throwToX), spotDepth + 0.01)),
        0.05,
        0.95,
      );
      if (meterDist(forwardX - throwToX, 0) <= THROW_IN_MAX_FORWARD_SHIFT_M) throwToX = forwardX;
    }
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: throwToX,
      toY: clamp(target.y, 0.06, 0.94),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      speedOverride: 0.3,
      maxArcZ: THROW_IN_ARC_MIN_Z + nextSimRng(state) * (THROW_IN_ARC_MAX_Z - THROW_IN_ARC_MIN_Z),
    });
    markSetPieceDelivery(state, r.teamIsHome);
    // Two-handed overhead throw keeps its own strip (not a kick pose)
    taker.spriteAction = 'throw_in';
    taker.spriteAnimTimer = keepTimer;
    taker.spriteActionLockTimer = Math.max(taker.spriteActionLockTimer, 0.3);
    return;
  }
  if (r.kind === 'free_kick' && r.fkLayoffIdx === target.slotIndex && r.fkLayoffSpot) {
    // v12.47 lay-off / two-stage: rolled square into his stride for the strike / the delivery
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: clamp(target.x + dir * 0.006, 0.05, 0.95),
      toY: clamp(target.y, 0.06, 0.94),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      speedOverride: 0.28,
    });
    markSetPieceDelivery(state, r.teamIsHome);
    return;
  }
  if (r.kind === 'free_kick') {
    const runK = r.offerIdxs.indexOf(target.slotIndex);
    const run = runK >= 0 ? r.fkRunSpots?.[runK] : undefined;
    if (r.fkDelivery === 'box' && (run || getAttackDepth(r.teamIsHome, target.x) >= 0.74)) {
      // v12.39: curled into the runner's path, ahead of him (a delivery, never a goal)
      const toX = run?.x ?? target.x;
      const toY = clamp(run?.y ?? target.y, 0.3, 0.7);
      const arcZ = 0.62 + nextSimRng(state) * 0.1;
      r.deliveryArcZ = arcZ;
      const ctrl = resolveCurledCrossCtrl({
        fromX: state.ball.x,
        fromY: state.ball.y,
        toX,
        toY,
        attackIsHome: r.teamIsHome,
        swing: 1,
        maxArcZ: arcZ,
        speed: 0.46,
        maxOffset: FREE_KICK_CROSS_CURL_OFFSET,
      });
      launchBallFlight({
        state,
        flightType: 'cross',
        fromX: state.ball.x,
        fromY: state.ball.y,
        toX,
        toY,
        ctrlX: ctrl.x,
        ctrlY: ctrl.y,
        targetTeamIsHome: r.teamIsHome,
        targetIdx: target.slotIndex,
        passerIsHome: r.teamIsHome,
        passerIdx: taker.slotIndex,
        speedOverride: 0.46,
        maxArcZ: arcZ,
      });
      markSetPieceDelivery(state, r.teamIsHome);
      return;
    }
    // Quick build-up pass to the free outlet - v12.39: always forward of the spot
    const passDepth = Math.max(
      getAttackDepth(r.teamIsHome, clamp(target.x + dir * 0.008, 0.05, 0.95)),
      spotDepth + FREE_KICK_FORWARD_MIN_GAIN,
    );
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: clamp(atkX(r.teamIsHome, passDepth), 0.05, 0.95),
      toY: clamp(target.y, 0.06, 0.94),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      speedOverride: 0.38,
    });
    markSetPieceDelivery(state, r.teamIsHome);
    return;
  }
  if (r.kind === 'goal_kick' && r.goalKickMode === 'short_buildup') {
    // v12.37 short build-up: a safe pass along the ground to the split centre-back / the holder
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: clamp(target.x, 0.04, 0.96),
      toY: clamp(target.y, 0.06, 0.94),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      keepStrikePose,
      speedOverride: 0.36,
    });
    state.tacticalLabel = '후방 빌드업';
    state.tacticalLabelTeamIsHome = r.teamIsHome;
    return;
  }
  if (r.kind === 'goal_kick' && r.goalKickMode === 'medium_wide_clip') {
    // v12.47 medium clip over their press: a lofted ball (apex 0.30-0.40) dropped on the wide man's
    // touchline, ahead of him so he runs onto it
    const gkExec = resolveGoalKickExecution(taker);
    const errAng = nextSimRng(state) * Math.PI * 2;
    const fromX = state.ball.x;
    const fromY = state.ball.y;
    const lead = r.teamIsHome ? 0.02 : -0.02;
    const toX = clamp(target.x + lead + Math.cos(errAng) * gkExec.error * 0.6, 0.05, 0.95);
    const toY = clamp(target.y + Math.sin(errAng) * gkExec.error * 0.4, 0.05, 0.95);
    const dist = Math.hypot(toX - fromX, toY - fromY);
    launchBallFlight({
      state,
      flightType: 'long_switch',
      fromX,
      fromY,
      toX,
      toY,
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      keepStrikePose,
      speedOverride: dist / GOAL_KICK_CLIP_FLIGHT_SEC,
      maxArcZ: GOAL_KICK_CLIP_MIN_ARC_Z + nextSimRng(state) * (GOAL_KICK_CLIP_MAX_ARC_Z - GOAL_KICK_CLIP_MIN_ARC_Z),
      arcColor: '#38bdf8',
    });
    if (!keepStrikePose) setAgentPose(taker, 'power_kick', 0.42, 'none');
    state.tacticalLabel = '측면 전환';
    state.tacticalLabelTeamIsHome = r.teamIsHome;
    return;
  }
  if (r.kind === 'goal_kick' && r.goalKickMode === 'long_kick') {
    // v12.37 long kick: 0.52-0.72 of the pitch, hanging 1.35s+, dropping on the target man and his marker
    const gkExec = resolveGoalKickExecution(taker);
    const errAng = nextSimRng(state) * Math.PI * 2;
    const fromX = state.ball.x;
    const fromY = state.ball.y;
    let toX = clamp(target.x + Math.cos(errAng) * gkExec.error, 0.05, 0.95);
    let toY = clamp(target.y + Math.sin(errAng) * gkExec.error, 0.1, 0.9);
    const rawDist = Math.max(1e-5, Math.hypot(toX - fromX, toY - fromY));
    const dist = clamp(rawDist, LONG_GOAL_KICK_MIN_DIST, LONG_GOAL_KICK_MAX_DIST);
    toX = clamp(fromX + ((toX - fromX) / rawDist) * dist, 0.05, 0.95);
    toY = clamp(fromY + ((toY - fromY) / rawDist) * dist, 0.1, 0.9);
    launchBallFlight({
      state,
      flightType: 'long_switch',
      fromX,
      fromY,
      toX,
      toY,
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      keepStrikePose,
      // Pace follows the hang time (the keeper's kic shows in how true it lands)
      speedOverride: dist / (LONG_GOAL_KICK_MIN_FLIGHT_SEC + 0.02),
      maxArcZ: LONG_GOAL_KICK_MIN_ARC_Z + nextSimRng(state) * (LONG_GOAL_KICK_MAX_ARC_Z - LONG_GOAL_KICK_MIN_ARC_Z),
      arcColor: '#38bdf8',
    });
    if (!keepStrikePose) setAgentPose(taker, 'power_kick', 0.42, 'none');
    if (r.goalKickMarkerIdx !== undefined && r.goalKickMarkerIdx > 0) {
      state.longKickDuel = {
        teamIsHome: r.teamIsHome,
        targetIdx: target.slotIndex,
        markerIdx: r.goalKickMarkerIdx,
        landX: toX,
        landY: toY,
        ttl: state.ball.flightDuration + 1.2,
        engaged: false,
      };
    }
    state.tacticalLabel = '역습 전환';
    state.tacticalLabelTeamIsHome = r.teamIsHome;
    return;
  }
  if (r.kind === 'goal_kick') {
    // v12.33: the keeper's kicking (kic) sets the pace and how true the long ball lands
    const gkExec = resolveGoalKickExecution(taker);
    const errAng = nextSimRng(state) * Math.PI * 2;
    launchBallFlight({
      state,
      flightType: 'long_switch',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: clamp(target.x + Math.cos(errAng) * gkExec.error, 0.05, 0.95),
      toY: clamp(target.y + Math.sin(errAng) * gkExec.error, 0.08, 0.92),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      keepStrikePose,
      speedOverride: gkExec.speed,
    });
    return;
  }
  // Corner
  if (r.cornerDelivery === 'short' || (r.cornerDelivery === undefined && r.quick)) {
    state.stats.cornerShorts += 1;
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: state.ball.x,
      fromY: state.ball.y,
      // v12.38: played off the arc it always runs INTO the pitch (never along / over the byline)
      toX: atkX(r.teamIsHome, Math.min(0.95, getAttackDepth(r.teamIsHome, clamp(target.x, 0.05, 0.95)))),
      toY: clamp(target.y, 0.06, 0.94),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      speedOverride: 0.36,
    });
    markSetPieceDelivery(state, r.teamIsHome);
    return;
  }
  // v12.39: whipped into the zone the attacker is running into, in- or out-swinging, arcZ 0.65-0.85
  const zoneK = r.offerIdxs.indexOf(target.slotIndex);
  const zone = zoneK >= 0 ? r.cornerZones?.[zoneK] : undefined;
  const crossToX = zone?.x ?? target.x;
  const crossToY = clamp(zone?.y ?? target.y, 0.3, 0.7);
  // v12.47 the near post is a short ball: it is looped higher so it still drops onto the near-post man's head
  const crossArcZ = lerp01(
    zoneK === 2 ? CORNER_NEAR_POST_MIN_ARC_Z : CORNER_CROSS_MIN_ARC_Z,
    CORNER_CROSS_MAX_ARC_Z,
    nextSimRng(state),
  );
  const curlInto = (swing: 1 | -1) =>
    resolveCurledCrossCtrl({
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: crossToX,
      toY: crossToY,
      attackIsHome: r.teamIsHome,
      swing,
      maxArcZ: crossArcZ,
      speed: CORNER_CROSS_SPEED,
      maxOffset: CORNER_SWING_CTRL_OFFSET,
    });
  let crossCtrl = curlInto(r.cornerSwing ?? 1);
  if (crossCtrl.offset === 0 && r.cornerSwing === -1) {
    // an out-swinger to the posts would bend over the goal line from the flag: the taker whips it in instead
    r.cornerSwing = 1;
    crossCtrl = curlInto(1);
  }
  state.stats.cornerCrosses += 1;
  r.deliveryArcZ = crossArcZ;
  launchBallFlight({
    state,
    flightType: 'cross',
    fromX: state.ball.x,
    fromY: state.ball.y,
    toX: crossToX,
    toY: crossToY,
    ctrlX: crossCtrl.x,
    ctrlY: crossCtrl.y,
    targetTeamIsHome: r.teamIsHome,
    targetIdx: target.slotIndex,
    passerIsHome: r.teamIsHome,
    passerIdx: taker.slotIndex,
    speedOverride: CORNER_CROSS_SPEED,
    maxArcZ: crossArcZ,
  });
  markSetPieceDelivery(state, r.teamIsHome);
  // v12.47 near-post flick-on: the near-post man glances it on to the far post
  if (r.cornerRoutine === 'near_post_flick_far_post' && zoneK === 2 && r.offerIdxs[1] !== undefined) {
    state.setPieceFlick = {
      teamIsHome: r.teamIsHome,
      flickerIdx: target.slotIndex,
      farIdx: r.offerIdxs[1],
      ttl: state.ball.flightDuration + 0.6,
      source: 'corner',
    };
  }
}
