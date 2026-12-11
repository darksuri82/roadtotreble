import type {
  BallState,
  PitchFreeKickTier,
  PitchGoalKickMode,
  PitchRestartKind,
  PitchRestartState,
  PitchSimState,
  PlayerAgentState,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import { PITCH_ANIM_TIMER_RATES } from './pitchSimTypes';
import { getBuildupStats, resolveGoalKickCbSplit } from './pitchBuildupIntelligence';
import {
  applyAgentSteering,
  atkX,
  clamp,
  getAttackDepth,
  launchBallFlight,
  markSetPieceDelivery,
  nextSimRng,
  noteOpenPlayShotResult,
  placeAgentForSetPiece,
  resetBallToSpot,
  resolveFatigueLoad,
  resolveGoalKickExecution,
  resolvePassFlightTiming,
  setAgentPose,
  showBroadcastBanner,
  solvePassLaunch,
} from './pitchSkillBallPhysics';

// ============================================================================
// v12.32 Open-Play Restarts (isolated from the Director)
// Ball really crosses a line -> throw-in / goal kick / corner, taken by a player who walks to the spot.
// ============================================================================

/** Sidelines (y) and goal lines (x): the ball is out once its centre is past these. */
export const PITCH_LINE_OUT_MIN = 0.008;
export const PITCH_LINE_OUT_MAX = 0.992;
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
/** v12.38 the last part of the corner's ready beat is the kicker's run-up to the ball. */
export const CORNER_RUN_UP_SEC = 0.3;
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
export const MAX_RESTART_TOTAL_SEC = 5.5;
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

/**
 * v12.37 goal kick decision. A patient / possession side with a sweeper keeper and nobody pressing
 * builds short; a long-ball / counter side, a shot-stopper, a strong high press or a target man up
 * front send it long. Default balanced tactics go long 44% of the time (54% with a target man).
 */
export function chooseGoalKickMode(params: {
  doctrine: Pick<
    TeamTacticalDoctrine,
    'tactic' | 'buildUpPatience' | 'passLengthBias' | 'counterSprintUrgency'
  >;
  oppDoctrine: Pick<TeamTacticalDoctrine, 'pressersCount' | 'pressTriggerRadius'>;
  keeperPlaystyles: readonly string[];
  hasTargetMan: boolean;
  /** Opponents inside the kicking side's defensive third (0 = nobody pressing the build-up) */
  pressersNearBox: number;
  /** Uniform roll in [0, 1) */
  roll: number;
}): { mode: PitchGoalKickMode; longChance: number } {
  const { doctrine, oppDoctrine, keeperPlaystyles, hasTargetMan, pressersNearBox, roll } = params;
  let chance = 0.44;
  chance += doctrine.passLengthBias * 0.32;
  chance -= (doctrine.buildUpPatience - 0.56) * 0.5;
  chance += (doctrine.counterSprintUrgency - 0.45) * 0.3;
  if (doctrine.tactic === 'possession') chance -= 0.08;
  if (doctrine.tactic === 'counter') chance += 0.08;
  if (keeperPlaystyles.includes('sweeper_keeper')) chance -= 0.14;
  if (keeperPlaystyles.includes('shot_stopper')) chance += 0.12;
  if (oppDoctrine.pressersCount >= 3 || oppDoctrine.pressTriggerRadius >= 0.28) chance += 0.14;
  if (pressersNearBox >= 3) chance += 0.12;
  else if (pressersNearBox === 0) chance -= 0.08;
  if (hasTargetMan) chance += 0.1;
  const longChance = clamp(chance, 0.06, 0.94);
  return { mode: roll < longChance ? 'long_kick' : 'short_buildup', longChance };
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
  const agents = teamOf(state, r.teamIsHome);
  const opps = teamOf(state, !r.teamIsHome);
  const doctrine = r.teamIsHome ? state.homeDoctrine : state.awayDoctrine;
  const oppDoctrine = r.teamIsHome ? state.awayDoctrine : state.homeDoctrine;
  const keeper = agents[r.takerIdx];

  // Target man: the best header of the ball among the forwards (else the most advanced forward)
  let targetIdx = -1;
  let targetScore = -999;
  let hasTargetMan = false;
  for (let i = 1; i < agents.length; i += 1) {
    const baseDepth = baseDepthOf(state, r.teamIsHome, i);
    if (baseDepth < 0.36) continue;
    const a = agents[i];
    const tall = a.profile.heightTier === 'L' ? 6 : a.profile.heightTier === 'S' ? -5 : 0;
    const isTarget = isLongBallTargetMan(a);
    if (isTarget) hasTargetMan = true;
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
  let pressersNearBox = 0;
  for (let i = 1; i < opps.length; i += 1) {
    if (getAttackDepth(r.teamIsHome, opps[i].x) <= 0.34) pressersNearBox += 1;
  }
  const decision = chooseGoalKickMode({
    doctrine,
    oppDoctrine,
    keeperPlaystyles: keeper?.profile.playstyles ?? [],
    hasTargetMan,
    pressersNearBox,
    roll: nextSimRng(state),
  });
  r.goalKickMode = targetIdx < 0 ? 'short_buildup' : decision.mode;

  if (r.goalKickMode === 'long_kick') {
    r.goalKickTargetIdx = targetIdx;
    // Forwards, wingers and midfielders push into the opponents' half
    const group: number[] = [];
    for (let i = 1; i < agents.length; i += 1) {
      if (baseDepthOf(state, r.teamIsHome, i) >= 0.25) group.push(i);
    }
    if (!group.includes(targetIdx)) group.push(targetIdx);
    r.offerIdxs = group;
    // The centre-back who goes up with the target man
    const target = agents[targetIdx];
    let markerIdx = -1;
    let markerScore = 999;
    for (let i = 1; i < opps.length; i += 1) {
      const o = opps[i];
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
  state.stats.goalKicksShort += 1;
  if (cbs.length >= 2) getBuildupStats(state, r.teamIsHome).goalKickInBoxSplits += 1;
}
/** Overhead throw arc peak height band. */
export const THROW_IN_ARC_MIN_Z = 0.22;
export const THROW_IN_ARC_MAX_Z = 0.32;
/** Ball height while the taker holds it behind his head (throw_in frame 1). */
const THROW_IN_HOLD_Z = 0.2;
/** v12.36 throw_in strip: 6 frames over 0.56s (0 chest, 1 behind head, 2 coil, 3 release, 4 follow, 5 recover). */
export const THROW_IN_STRIP_SEC = 0.56;
export const THROW_IN_STRIP_FRAMES = 6;
export const THROW_IN_RELEASE_FRAME = 3;

/** v12.33 open-play free kick: whistle for a rough tackle at most once per this many sim seconds. */
export const FREE_KICK_COOLDOWN_SEC = 24;
/** Wall 9.15m from the ball. */
export const FREE_KICK_WALL_DISTANCE = 0.09;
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
export const CORNER_WALK_MIN_SEC = 1.15;
/** v12.42 open-play free kick walk window (the wall and the runners form while the taker places the ball). */
export const FREE_KICK_WALK_MIN_SEC = 1.05;
export const FREE_KICK_WALK_MAX_SEC = 1.45;
export const CORNER_WALK_MAX_SEC = 1.55;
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
/** The short-corner option stands ~10m from the flag along the byline. */
const CORNER_SHORT_SPOT = { depth: 0.955, y: 0.15 } as const;
/** Base chance that a won physical tackle is whistled as a foul (average tackler, fresh legs). */
export const OPEN_PLAY_FOUL_BASE_CHANCE = 0.16;
/** Taker must be this close to his stand point before the restart can be taken. */
const RESTART_STAND_RADIUS = 0.02;
/** v12.35: the thrower picks the dead ball up from the line at this speed (no jump into the hands). */
export const THROW_IN_PICKUP_SPEED = 1.2;
const THROW_IN_PICKUP_LIFT_SPEED = 1.6;
/** The dead ball is brought back to the restart spot at this speed (never teleported). */
const BALL_FETCH_SPEED = 0.55;

export type BallOutOfPlayZone = 'sideline' | 'goal_line' | 'goal_mouth';

/** A ball higher than this between the posts went OVER the bar (not into the goal mouth). */
export const GOAL_MOUTH_MAX_Z = 0.38;

/**
 * Where (if anywhere) a ball at (x, y, z) is out of play. `goal_mouth` is only a ball between the
 * posts AND under the bar; over the bar is a plain `goal_line` exit.
 */
export function classifyBallOutOfPlay(x: number, y: number, z = 0): BallOutOfPlayZone | null {
  if (x < PITCH_LINE_OUT_MIN || x > PITCH_LINE_OUT_MAX) {
    return y >= GOAL_MOUTH_MIN_Y && y <= GOAL_MOUTH_MAX_Y && z <= GOAL_MOUTH_MAX_Z
      ? 'goal_mouth'
      : 'goal_line';
  }
  if (y < PITCH_LINE_OUT_MIN || y > PITCH_LINE_OUT_MAX) return 'sideline';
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
 * True when the ball is beyond a line and NOT on its way back in (a throw-in released from behind
 * the touch line, or a corner swung in from the quadrant, is travelling INTO the pitch).
 */
export function isBallLeavingPlay(ball: Pick<BallState, 'x' | 'y' | 'vx' | 'vy'>): boolean {
  const REENTRY_SPEED = 0.02;
  if (ball.x < PITCH_LINE_OUT_MIN) return ball.vx <= REENTRY_SPEED;
  if (ball.x > PITCH_LINE_OUT_MAX) return ball.vx >= -REENTRY_SPEED;
  if (ball.y < PITCH_LINE_OUT_MIN) return ball.vy <= REENTRY_SPEED;
  if (ball.y > PITCH_LINE_OUT_MAX) return ball.vy >= -REENTRY_SPEED;
  return false;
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
  if (localFrame <= 0) return { behind: 0.003, z: 0.14 };
  if (localFrame === 1) return { behind: 0.013, z: THROW_IN_HOLD_Z };
  if (localFrame === 2) return { behind: 0.008, z: THROW_IN_HOLD_Z + 0.02 };
  return { behind: 0.004, z: 0.25 };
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
 * v12.33: inside the fouling side's own penalty area (no open-play penalties: those are Director-only).
 * Home defends x = 0, away defends x = 1.
 */
export function isInsideOwnPenaltyArea(defenderIsHome: boolean, x: number, y: number): boolean {
  const defDepth = defenderIsHome ? x : 1 - x;
  return defDepth <= 0.16 && Math.abs(y - 0.5) <= 0.26;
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
  return r.takerIdx === idx || r.offerIdxs.includes(idx);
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
    const a = agents[i];
    if (exclude.includes(i)) continue;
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
  if (k === 0) {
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

/** v12.33: wall slot k of n, 9.15m (0.09) from the ball on the line to the defended goal. */
export function freeKickWallSpot(
  spotX: number,
  spotY: number,
  attackingIsHome: boolean,
  k: number,
  n: number,
): { x: number; y: number } {
  const goalX = attackingIsHome ? 1 : 0;
  const gx = goalX - spotX;
  const gy = 0.5 - spotY;
  const g = Math.max(1e-5, Math.hypot(gx, gy));
  const ux = gx / g;
  const uy = gy / g;
  const off = (k - (n - 1) * 0.5) * 0.022;
  return {
    x: clamp(spotX + ux * FREE_KICK_WALL_DISTANCE - uy * off, 0.03, 0.97),
    y: clamp(spotY + uy * FREE_KICK_WALL_DISTANCE + ux * off, 0.04, 0.96),
  };
}

function pressureAt(state: PitchSimState, teamIsHome: boolean, x: number, y: number): number {
  const opps = teamOf(state, !teamIsHome);
  let p = 0;
  for (let i = 1; i < opps.length; i += 1) {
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
  r.cornerDelivery = quickOnly ? 'short' : nextSimRng(state) < CORNER_CROSS_SHARE ? 'cross' : 'short';
  r.cornerSwing = nextSimRng(state) < CORNER_INSWING_SHARE ? 1 : -1;

  // Rest defence: the two weakest headers of the back line / the holder stay home
  const rest = agents
    .filter((a) => a.slotIndex !== 0 && a.slotIndex !== r.takerIdx && isRestDefenceRole(a))
    .sort((a, b) => a.profile.attrs.aer - b.profile.attrs.aer || a.slotIndex - b.slotIndex)
    .slice(0, CORNER_REST_DEFENDERS)
    .map((a) => a.slotIndex);
  const pool = agents.filter((a) => a.slotIndex !== 0 && a.slotIndex !== r.takerIdx && !rest.includes(a.slotIndex));
  const headers = [...pool].sort(
    (a, b) => b.profile.attrs.aer - a.profile.attrs.aer || a.slotIndex - b.slotIndex,
  );
  const offerIdxs: number[] = [];
  for (let k = 0; k < 3 && k < headers.length; k += 1) offerIdxs.push(headers[k].slotIndex);
  const edge = pool
    .filter((a) => !offerIdxs.includes(a.slotIndex))
    .sort((a, b) => b.profile.attrs.sho - a.profile.attrs.sho || a.slotIndex - b.slotIndex)[0];
  if (edge) offerIdxs.push(edge.slotIndex);
  const zones = offerIdxs.map((_, k) => cornerPoint(r, CORNER_ATTACK_ZONES[k].depth, CORNER_ATTACK_ZONES[k].y));
  const starts = offerIdxs.map((_, k) =>
    k < CORNER_TRAIN_STARTS.length ? cornerPoint(r, CORNER_TRAIN_STARTS[k].depth, CORNER_TRAIN_STARTS[k].y) : zones[k],
  );
  const shortOpt = nearestOutfield(agents, r.spotX, r.spotY, undefined, [r.takerIdx, ...offerIdxs, ...rest]);
  if (shortOpt) offerIdxs.push(shortOpt.slotIndex);
  r.offerIdxs = offerIdxs;
  r.cornerZones = zones;
  r.cornerStarts = starts;

  // Defending shape: one outlet upfield, the best headers mark the zone attackers, the rest go zonal
  let outlet: PlayerAgentState | null = null;
  let outletDepth = -1;
  for (const preferForward of [true, false]) {
    for (let i = 1; i < opps.length; i += 1) {
      const a = opps[i];
      if (preferForward && !isForwardRole(a)) continue;
      const depth = getAttackDepth(!r.teamIsHome, a.x);
      if (depth > outletDepth) {
        outletDepth = depth;
        outlet = a;
      }
    }
    if (outlet) break;
  }
  r.cornerOutletIdx = outlet?.slotIndex ?? null;
  const defPool = opps
    .filter((a) => a.slotIndex !== 0 && a.slotIndex !== r.cornerOutletIdx)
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
  const timing = resolvePassFlightTiming('cross', dist, speed, maxArcZ);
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
        px < PITCH_LINE_OUT_MIN + margin ||
        px > PITCH_LINE_OUT_MAX - margin ||
        py < PITCH_LINE_OUT_MIN + margin ||
        py > PITCH_LINE_OUT_MAX - margin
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
function stepCornerDefenders(state: PitchSimState, r: PitchRestartState, dt: number): void {
  const opps = teamOf(state, !r.teamIsHome);
  const agents = teamOf(state, r.teamIsHome);
  const oppDoctrine = r.teamIsHome ? state.awayDoctrine : state.homeDoctrine;
  const goalX = atkX(r.teamIsHome, 1);
  const faceBall = (a: PlayerAgentState) => {
    const face = Math.atan2(state.ball.y - a.y, state.ball.x - a.x);
    a.heading = face;
    a.facingAngle = face;
    if (Math.abs(Math.cos(face)) > 0.309) a.facingRight = Math.cos(face) > 0;
  };
  for (const z of r.cornerZonal ?? []) {
    const d = opps[z.idx];
    if (!d) continue;
    applyAgentSteering({
      agent: d,
      targetX: z.x,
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
  for (const m of r.cornerMarkers ?? []) {
    const d = opps[m.defIdx];
    const a = agents[m.atkIdx];
    if (!d || !a) continue;
    const gx = goalX - a.x;
    const gy = 0.5 - a.y;
    const g = Math.max(1e-5, Math.hypot(gx, gy));
    applyAgentSteering({
      agent: d,
      targetX: clamp(a.x + (gx / g) * CORNER_MARK_GOAL_SIDE, 0.02, 0.98),
      targetY: clamp(a.y + (gy / g) * CORNER_MARK_GOAL_SIDE, 0.03, 0.97),
      sprintDemand: 0.95,
      teammates: opps,
      doctrine: oppDoctrine,
      dt,
      skipSeparation: true,
      isDefendingTeam: true,
    });
  }
  const o = r.cornerOutletIdx !== null && r.cornerOutletIdx !== undefined ? opps[r.cornerOutletIdx] : null;
  if (o) {
    applyAgentSteering({
      agent: o,
      targetX: atkX(!r.teamIsHome, CORNER_OUTLET_DEPTH),
      targetY: clamp(0.5 + (o.y - 0.5) * 0.4, 0.3, 0.7),
      sprintDemand: 0.6,
      teammates: opps,
      doctrine: oppDoctrine,
      dt,
      skipSeparation: true,
    });
  }
}

/** v12.39 the shooting chance of a direct free kick: finishing, distance and angle. */
export function resolveDirectFreeKickShootChance(sho: number, depth: number, yOffset: number): number {
  return clamp(0.42 + (sho - 70) * 0.012 + (depth - FREE_KICK_DIRECT_DEPTH) * 1.2 - yOffset * 0.6, 0.25, 0.85);
}

/** v12.39 restart hooks owned by the match engine (the restart engine cannot import the tactical AI). */
export interface OpenPlayRestartHooks {
  /** Strikes a direct free kick at goal through the honest open-play shot; true when it was struck. */
  directFreeKickShot?: (state: PitchSimState, taker: PlayerAgentState, isHome: boolean) => boolean;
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
  r: Pick<PitchRestartState, 'kind' | 'goalKickMode' | 'quick'> | null,
): SetPieceBroadcastKind | null {
  if (!r || r.quick) return null;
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
      return input.goalKickMode === 'long_kick' ? '골킥 준비 · 롱볼 전개' : '골킥 준비';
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
  if (state.director || state.restart) return false;
  const ball = state.ball;
  if (ball.ownerIdx !== null) return false;
  // v12.35: out is out. The moment the ball is past a line (and not on its way back in from a
  // restart) play stops, mid-flight or not; who restarts is decided by the last real touch alone.
  if (!isBallLeavingPlay(ball)) return false;
  // v12.38: a throw-in / corner struck from outside the lines is coming IN (not a new exit)
  if (isRestartDeliveryEnteringPlay(ball)) return false;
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
      (cornerId ? agents.find((a) => a.profile.playerId === cornerId && a.slotIndex !== 0) : null) ??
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

  const quick =
    kind === 'goal_kick'
      ? false
      : quickOnly ||
        (kind === 'throw_in' ? state.throwInCooldown > 0 : state.cornerCooldown > 0);

  const offerIdxs: number[] = [];
  if (kind === 'throw_in') {
    const exclude = [taker.slotIndex];
    for (let k = 0; k < 2; k += 1) {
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
            ? clamp(takerDist / walkSpeed, 0.55, 0.85)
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
    if (!quick) state.cornerCooldown = CORNER_SHOWCASE_COOLDOWN_SEC;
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
  opts: { silent?: boolean; minWalkSec?: number } = {},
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
    (fkId ? agents.find((a) => a.profile.playerId === fkId && a.slotIndex !== 0) : null) ??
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
      .filter((a) => a.slotIndex !== 0 && !exclude.includes(a.slotIndex))
      .map((a) => ({
        idx: a.slotIndex,
        score: a.profile.attrs.aer + getAttackDepth(fouledIsHome, a.x) * 30,
      }))
      .sort((a, b) => b.score - a.score || a.idx - b.idx);
    const runners = Math.min(fkTier === 'direct' ? 3 : 4, ranked.length);
    // The line they stand on: the last defender (the keeper aside), between 0.80 and 0.86
    let lastDefDepth = 0;
    for (let i = 1; i < opps.length; i += 1) {
      if (wallIdxs.includes(i)) continue;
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
  const fkShoot =
    fkTier === 'direct' &&
    nextSimRng(state) < resolveDirectFreeKickShootChance(taker.profile.attrs.sho, depth, yOffset);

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
  };
  stopLivePlayForRestart(state, fouledIsHome);

  state.freeKickCooldown = FREE_KICK_COOLDOWN_SEC;
  state.stats.openPlayFreeKicks += 1;
  if (opts.silent) return true;
  // Whistle: foul ring on the spot, the tackler down in his slide, the fouled player stumbles
  state.impactRing = { x: spotX, y: spotY, alpha: 1, color: '#f87171' };
  setAgentPose(fouler, 'slide_tackle', 0.42, 'duel_spark');
  const kx = fouled.x - fouler.x;
  const ky = fouled.y - fouler.y;
  const kd = Math.max(1e-5, Math.hypot(kx, ky));
  fouled.vx = (kx / kd) * 0.06;
  fouled.vy = (ky / kd) * 0.06;
  fouled.touchCooldown = Math.max(fouled.touchCooldown, 0.6);
  setAgentPose(fouled, 'duel_clash', 0.55, 'duel_spark');
  showBroadcastBanner(state, 'free_kick', fouledIsHome);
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
): boolean {
  const b = state.ball;
  settleBallOutOfPlay(state);
  const d = Math.hypot(x - b.x, y - b.y);
  const step = BALL_FETCH_SPEED * dt;
  if (d <= step || d < 1e-5) {
    resetBallToSpot(state, x, y, null, null, restartTouch);
    return true;
  }
  b.x += ((x - b.x) * step) / d;
  b.y += ((y - b.y) * step) / d;
  b.prevX = b.x;
  b.prevY = b.y;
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
  if (r.kind === 'throw_in' || r.kind === 'free_kick') {
    let best: PlayerAgentState | null = null;
    let bestScore = 999;
    for (const idx of r.offerIdxs) {
      const a = agents[idx];
      if (!a) continue;
      const score = pressureAt(state, r.teamIsHome, a.x, a.y) + nextSimRng(state) * 0.02;
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best ?? nearestOutfield(agents, r.spotX, clamp(r.spotY, 0.1, 0.9), undefined, [r.takerIdx]);
  }
  if (r.kind === 'goal_kick' && r.goalKickMode === 'long_kick') {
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
    const crossSwitch =
      r.kind === 'throw_in' &&
      !r.quick &&
      r.offerIdxs.length === 2 &&
      (r.phase === 'walk' || (r.phase === 'ready' && r.timer < THROW_IN_SWITCH_SEC));
    const switchedCross =
      r.kind === 'throw_in' && !r.quick && r.offerIdxs.length === 2 && r.phase === 'ready' && !crossSwitch;
    const spot =
      runSpot ??
      (isGoalKick
        ? goalKickStageSpot(state, r, r.offerIdxs[k])
        : crossSwitch
          ? offerSpot(r, 1 - k)
          : offerSpot(r, k));
    applyAgentSteering({
      agent: o,
      targetX: spot.x,
      targetY: spot.y,
      sprintDemand: runSpot || switchedCross ? 1 : isGoalKick && r.goalKickMode === 'long_kick' ? 0.92 : 0.7,
      teammates: agents,
      doctrine,
      dt,
      skipSeparation: !isGoalKick,
    });
  }

  // v12.37 hard cap: no restart outlives MAX_RESTART_TOTAL_SEC (taker put on his mark, ball released)
  if ((r.elapsed ?? 0) >= MAX_RESTART_TOTAL_SEC && r.phase !== 'release') {
    state.stats.restartFailsafes += 1;
    placeAgentForSetPiece(taker, stand.x, stand.y, facing, isOutsideLinesRestart(r.kind));
    resetBallToSpot(state, r.spotX, r.spotY, null, null, { isHome: r.teamIsHome, idx: r.takerIdx });
    r.phase = 'release';
  }

  if (r.phase === 'walk') {
    const ballAtSpot = fetchDeadBallToward(state, r.spotX, r.spotY, dt, {
      isHome: r.teamIsHome,
      idx: r.takerIdx,
    });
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
    const overtime = r.timer > r.walkDuration + RESTART_WALK_OVERTIME_SEC;
    if (overtime && dist <= RESTART_STAND_RADIUS * 3 && !ballAtSpot) {
      resetBallToSpot(state, r.spotX, r.spotY, null, null, { isHome: r.teamIsHome, idx: r.takerIdx });
    }
    const settled =
      (ballAtSpot && dist <= RESTART_STAND_RADIUS && r.timer >= r.walkDuration) ||
      (overtime && dist <= RESTART_STAND_RADIUS * 3);
    if (settled) {
      if (overtime) state.stats.restartFailsafes += 1;
      r.phase = 'ready';
      r.timer = 0;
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

  if (r.phase === 'ready') {
    const runUp = r.kind === 'corner_kick' && r.timer >= r.readyDuration - CORNER_RUN_UP_SEC;
    // v12.42 signals: the corner taker raises an arm; at a direct free kick the keeper waves his wall
    if (!r.signalled) {
      r.signalled = true;
      if (r.kind === 'corner_kick' && !r.quick) {
        setAgentPose(taker, 'call_for_ball', CORNER_SIGNAL_SEC, 'none');
      } else if (r.kind === 'free_kick' && r.fkTier === 'direct') {
        const gk = teamOf(state, !r.teamIsHome)[0];
        if (gk) setAgentPose(gk, 'call_for_ball', FREE_KICK_GK_GESTURE_SEC, 'none');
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
      } else if (r.timer < runUpStart) {
        taker.vx = 0;
        taker.vy = 0;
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
      }
    } else if (runUp) {
      // v12.38: the diagonal run-up from behind the flag to the ball on the arc (a few strides)
      const kickPoint = resolveCornerKickPoint(r);
      applyAgentSteering({
        agent: taker,
        targetX: kickPoint.x,
        targetY: kickPoint.y,
        sprintDemand: 0.7,
        teammates: agents,
        jockeyBallPos: { x: r.spotX, y: r.spotY },
        doctrine,
        dt,
        skipSeparation: true,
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
    }
    r.phase = 'release';
  }

  // Release: the taker plays it from his own hands / feet
  state.restart = null;
  state.restartReleasedAt = { restart: r, simTime: state.simTime };
  // v12.39 direct free kick: he goes for goal (the honest open-play shot: saves / wall / wide / frame)
  if (r.kind === 'free_kick' && r.fkShoot && hooks.directFreeKickShot?.(state, taker, r.teamIsHome)) {
    setAgentPose(taker, 'power_kick', 0.42, taker.fxCue);
    state.stats.directFreeKickShots += 1;
    state.carrierHoldTimer = 0;
    state.carrierDecisionDelay = 0.3;
    return;
  }
  const target = pickRestartTarget(state, r);
  if (!target) return;
  r.targetIdx = target.slotIndex;
  const dir = r.teamIsHome ? 1 : -1;
  const spotDepth = getAttackDepth(r.teamIsHome, r.spotX);
  state.stats.passesAttempted += 1;
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.3;
  if (r.kind === 'throw_in') {
    const keepTimer = taker.spriteAnimTimer;
    let throwToX = clamp(target.x + dir * 0.01, 0.05, 0.95);
    // v12.39: an attacking throw-in is thrown forward, never back toward his own goal
    if (spotDepth >= ATTACKING_THROW_IN_DEPTH) {
      throwToX = clamp(
        atkX(r.teamIsHome, Math.max(getAttackDepth(r.teamIsHome, throwToX), spotDepth + 0.01)),
        0.05,
        0.95,
      );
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
      speedOverride: 0.36,
    });
    state.tacticalLabel = '후방 빌드업';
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
      // Pace follows the hang time (the keeper's kic shows in how true it lands)
      speedOverride: dist / (LONG_GOAL_KICK_MIN_FLIGHT_SEC + 0.02),
      maxArcZ: LONG_GOAL_KICK_MIN_ARC_Z + nextSimRng(state) * (LONG_GOAL_KICK_MAX_ARC_Z - LONG_GOAL_KICK_MIN_ARC_Z),
      arcColor: '#38bdf8',
    });
    setAgentPose(taker, 'power_kick', 0.42, 'none');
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
  const crossArcZ = lerp01(CORNER_CROSS_MIN_ARC_Z, CORNER_CROSS_MAX_ARC_Z, nextSimRng(state));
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
}
