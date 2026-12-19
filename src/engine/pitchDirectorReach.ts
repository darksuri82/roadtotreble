/**
 * v12.49 who gets to the ball first during a Director highlight.
 *
 * The highlight's outcome is the match record's, but the route that leads to it has to be one a
 * defender or the keeper would really lose: a pass is played where the runner meets it before any
 * defender can reach its path, a parried shot bounces away from the keeper toward the poacher who
 * follows it in. Pure helpers (no state is changed): the Director asks before it kicks.
 */
import { meterDist, PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import { GK_CLAIM_MAX_DEPTH, GK_CLAIM_MAX_Y_OFFSET } from './pitchGoalkeeperEngine';
import type { BallFlightType, PlayerAgentState, SimVec2 } from './pitchSimTypes';
import {
  clamp,
  getAttackDepth,
  GK_DIVE_CONTACT_RADIUS,
  INTERCEPT_FOOT_RADIUS,
  INTERCEPT_MAX_Z,
  INTERCEPT_MIN_PROGRESS,
  resolvePassFlightTiming,
  STRETCH_REACH_M,
  AERIAL_PASS_MAX_SEC,
  GROUND_PASS_MAX_SEC,
  solvePassLaunch,
  SUBSTEP_DT,
} from './pitchSkillBallPhysics';

/** A defender needs this long to read the pass before he moves for it. */
export const DIRECTOR_REACH_REACTION_SEC = 0.16;
/** Flat-out pace a defender can attack a ball's path with (x his top speed). */
export const DIRECTOR_REACH_DEF_SPEED_MULT = 1.12;
/** Highest ball an outfield player can still cut out in flight (a block / a stretch up to the chest). */
export const DIRECTOR_REACH_OUTFIELD_MAX_Z = 0.22;
/** Highest ball the keeper reaches with his hands inside his own box. */
export const DIRECTOR_REACH_KEEPER_MAX_Z = 0.44;
/** Hand reach of the keeper around a ball inside his box. */
export const DIRECTOR_REACH_KEEPER_RADIUS = 0.034;
/** The runner must not be beaten to the ball by more than this (seconds; a duel at the spot is fine). */
export const DIRECTOR_SAFE_DELIVERY_MIN_MARGIN = -0.06;
/** Both already at the spot when the ball drops: who got there first only tips the duel. */
const END_DUEL_WEIGHT = 0.12;
/** A planned delivery already this safe is kept exactly as planned. */
export const DIRECTOR_SAFE_DELIVERY_KEEP_MARGIN = 0.3;
/** How long the passer may keep the ball waiting for a lane that is really open / a runner in range. */
export const DIRECTOR_SAFE_DELIVERY_MAX_HOLD_SEC = 1.1;
/** The runner may meet the ball this long after it arrives (it is a ball into his run, not a chase). */
export const DIRECTOR_SAFE_DELIVERY_MAX_LATE_SEC = 0.15;
/** A parried / blocked rebound lands at least this far from the keeper (5.5 m). */
export const DIRECTOR_REBOUND_MIN_KEEPER_GAP = 0.052;
/** ... and at most this far from where the first shot was stopped. */
export const DIRECTOR_REBOUND_MAX_TRAVEL = 0.11;
/** How long the keeper is down after the first save before he can push up again. */
export const DIRECTOR_REBOUND_KEEPER_DOWN_SEC = 0.42;

/**
 * v12.52 seconds the runner needs to get a foot to a ball at `c`: his real run (m) up to a stretched
 * leg's reach (the same reach the reception physics allows, not a 2 m normalized bubble).
 */
export function resolveRunnerReachSec(
  runner: SimVec2 & { readonly vx?: number; readonly vy?: number },
  c: SimVec2,
  runnerSpeed: number,
): number {
  const gapM = meterDist(c.x - runner.x, c.y - runner.y);
  const runM = Math.max(0, gapM - STRETCH_REACH_M * DIRECTOR_RUNNER_REACH_SHARE);
  const topMs = Math.max(1, runnerSpeed * PITCH_LENGTH_M);
  // v12.52 a man standing still has to get up to speed first; only the part of his run already
  // heading for the spot counts (a man running across it starts that run from scratch)
  const ux = gapM > 1e-6 ? ((c.x - runner.x) * PITCH_LENGTH_M) / gapM : 0;
  const uy = gapM > 1e-6 ? ((c.y - runner.y) * PITCH_WIDTH_M) / gapM : 0;
  const vxM = (runner.vx ?? 0) * PITCH_LENGTH_M;
  const vyM = (runner.vy ?? 0) * PITCH_WIDTH_M;
  const along = vxM * ux + vyM * uy;
  const v0 = clamp(along, 0, topMs);
  // the run he is on that does not head for the spot has to be braked and turned first (a man
  // sprinting across the line of the ball cannot be on it at once)
  const crossMs = Math.hypot(vxM - along * ux, vyM - along * uy) + Math.max(0, -along);
  const turnSec = (crossMs * DIRECTOR_RUNNER_TURN_SHARE) / DIRECTOR_RUNNER_ACCEL_MS2;
  const accelSec = (topMs - v0) / DIRECTOR_RUNNER_ACCEL_MS2;
  const accelRunM = ((v0 + topMs) / 2) * accelSec;
  if (runM >= accelRunM) return turnSec + accelSec + (runM - accelRunM) / topMs;
  // he gets there while still accelerating: runM = v0 t + a t^2 / 2
  const a = DIRECTOR_RUNNER_ACCEL_MS2;
  return turnSec + (-v0 + Math.sqrt(v0 * v0 + 2 * a * runM)) / a;
}
/**
 * v12.52 the acceleration the planner counts on for a runner getting up to speed (m/s^2): the mean
 * push from a jog to his top speed (the steering eases off as he nears it), not the first stride's.
 */
export const DIRECTOR_RUNNER_ACCEL_MS2 = 6;
/** v12.52 share of the braking of a run across the spot the planner adds (the turn overlaps the new run). */
export const DIRECTOR_RUNNER_TURN_SHARE = 0.35;
/** v12.52 a weighted delivery arrives this long after the runner can reach its spot. */
export const DIRECTOR_DELIVERY_WEIGHT_SLACK_SEC = 0.04;
/** v12.52 share of the stretch reach the planner counts on (the rest is the stretch lunge's margin). */
export const DIRECTOR_RUNNER_REACH_SHARE = 0.8;

/** Penalty area of the side defending `defendIsHome`'s goal. */
export function isInsideOwnBox(defendIsHome: boolean, x: number, y: number): boolean {
  return getAttackDepth(!defendIsHome, x) >= 1 - 0.157 && Math.abs(y - 0.5) <= 0.296;
}

/**
 * Reach of `agent` around a ball at height `z` (Infinity: he does not play it). The keeper smothers
 * a low ball anywhere in his box but only comes for a high one inside his claim zone (as he does in
 * open play) - a cross to the penalty spot is the centre-backs' ball, not his.
 */
function reachOf(agent: PlayerAgentState, defendIsHome: boolean, x: number, y: number, z: number): number {
  if (agent.slotIndex === 0 && isInsideOwnBox(defendIsHome, x, y)) {
    if (z <= INTERCEPT_MAX_Z) return GK_DIVE_CONTACT_RADIUS;
    const inClaimZone = getAttackDepth(defendIsHome, x) <= GK_CLAIM_MAX_DEPTH && Math.abs(y - 0.5) <= GK_CLAIM_MAX_Y_OFFSET;
    return inClaimZone && z <= DIRECTOR_REACH_KEEPER_MAX_Z ? DIRECTOR_REACH_KEEPER_RADIUS : Infinity;
  }
  return z <= DIRECTOR_REACH_OUTFIELD_MAX_Z ? INTERCEPT_FOOT_RADIUS : Infinity;
}

/** v12.52 the planner's acceleration in pitch units (x-equivalent) per s^2. */
const COVER_ACCEL = DIRECTOR_RUNNER_ACCEL_MS2 / PITCH_LENGTH_M;

/** Distance (pitch units) a man covers in `sec` from pace `v0` up to top pace `v`. */
function coverableDist(sec: number, v0: number, v: number): number {
  if (sec <= 0) return 0;
  const tAcc = Math.max(0, (v - v0) / COVER_ACCEL);
  if (sec <= tAcc) return v0 * sec + 0.5 * COVER_ACCEL * sec * sec;
  return (v0 + v) * 0.5 * tAcc + v * (sec - tAcc);
}

/** Seconds a man needs to cover `dist` (pitch units) from pace `v0` up to top pace `v`. */
function coverSec(dist: number, v0: number, v: number): number {
  if (dist <= 0) return 0;
  const tAcc = Math.max(0, (v - v0) / COVER_ACCEL);
  const accDist = (v0 + v) * 0.5 * tAcc;
  if (dist >= accDist) return tAcc + (dist - accDist) / Math.max(1e-6, v);
  return (-v0 + Math.sqrt(v0 * v0 + 2 * COVER_ACCEL * dist)) / COVER_ACCEL;
}

function sprintSpeedOf(agent: PlayerAgentState): number {
  return Math.max(0.06, agent.profile.baseMaxSpeed) * DIRECTOR_REACH_DEF_SPEED_MULT;
}

/**
 * How much earlier (s) the runner is on a ball travelling along `path` (x, y, z every SUBSTEP_DT,
 * `duration` long, ending at `endPoint`) than any of `defenders` - who may cut it out in flight or
 * be at the end point before him. Negative: a defender gets it first.
 */
export function resolveRunnerHeadStart(params: {
  defenders: PlayerAgentState[];
  defendIsHome: boolean;
  path: number[];
  duration: number;
  endPoint: SimVec2;
  /** When the runner can be on the end point. */
  runnerSec: number;
  /** Ignore the part of the flight at the kicker's boot (fraction of the path). */
  minProgress?: number;
  /** Extra time a player needs before he can move (the keeper getting up after a save). */
  delayOf?: (agent: PlayerAgentState) => number;
  /** Pace override (a defender the Director itself steers). */
  speedOf?: (agent: PlayerAgentState) => number;
}): { margin: number; idx: number } {
  const { defenders, defendIsHome, path, duration, endPoint, runnerSec, delayOf, speedOf } = params;
  const n = Math.floor(path.length / 3);
  const first = Math.max(1, Math.floor(n * (params.minProgress ?? INTERCEPT_MIN_PROGRESS)));
  const collectSec = Math.max(duration, runnerSec);
  let margin = Infinity;
  let idx = -1;
  for (const d of defenders) {
    const v = speedOf ? speedOf(d) : sprintSpeedOf(d);
    const react = DIRECTOR_REACH_REACTION_SEC + (delayOf ? delayOf(d) : 0);
    // v12.52 the same legs as the runner: from the pace he already has up to his top speed
    const v0 = Math.min(v, Math.hypot(d.vx ?? 0, d.vy ?? 0));
    const cover = (sec: number) => coverableDist(sec, v0, v);
    // cut out in flight (the last stretch is the end point's contest below)
    for (let j = first; j < n - 3; j += 1) {
      const t = j * SUBSTEP_DT;
      if (t - collectSec >= margin) break;
      const px = path[j * 3];
      const py = path[j * 3 + 1];
      const r = reachOf(d, defendIsHome, px, py, path[j * 3 + 2]);
      if (!Number.isFinite(r)) continue;
      if (Math.hypot(px - d.x, py - d.y) <= r + cover(t - react)) {
        if (t - collectSec < margin) {
          margin = t - collectSec;
          idx = d.slotIndex;
        }
        break;
      }
    }
    // the end point: whoever is there first plays it; both already waiting when it drops is a
    // shoulder-to-shoulder duel (the runner, set for it, is not beaten by a man who is merely there)
    const rEnd = reachOf(d, defendIsHome, endPoint.x, endPoint.y, 0);
    const tEnd = react + coverSec(Math.max(0, Math.hypot(endPoint.x - d.x, endPoint.y - d.y) - rEnd), v0, v);
    const endMargin =
      tEnd < duration && runnerSec < duration
        ? (tEnd - runnerSec) * END_DUEL_WEIGHT
        : Math.max(tEnd, duration) - Math.max(runnerSec, duration);
    if (endMargin < margin) {
      margin = endMargin;
      idx = d.slotIndex;
    }
  }
  return { margin, idx };
}

/** Flight path of a Director kick from `from` to `to` (the same solver `launchBallFlight` uses). */
export function previewDirectorFlight(params: {
  from: SimVec2;
  fromZ: number;
  to: SimVec2;
  flightType: BallFlightType;
  speedOverride?: number;
  maxArcZ?: number;
  /** v12.52 the delivery is weighted to arrive no sooner than this (s), as launchBallFlight plays it */
  minDuration?: number;
}): { path: number[]; duration: number } {
  const { from, to, flightType, speedOverride, maxArcZ } = params;
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const timing = resolvePassFlightTiming(flightType, dist, speedOverride, maxArcZ, meterDist(to.x - from.x, to.y - from.y));
  const launch = solvePassLaunch({
    fromX: from.x,
    fromY: from.y,
    fromZ: params.fromZ > 0.04 ? Math.min(0.95, params.fromZ) : 0,
    toX: to.x,
    toY: to.y,
    duration: Math.max(
      timing.duration,
      Math.min(params.minDuration ?? 0, timing.aerial ? AERIAL_PASS_MAX_SEC : GROUND_PASS_MAX_SEC),
    ),
    aerial: timing.aerial,
  });
  return { path: launch.path, duration: launch.duration };
}

export interface DirectorDeliveryPick {
  target: SimVec2;
  /** The runner still has to chase it this long after it arrives (> 0: he is not there yet). */
  late: number;
  /** Seconds the runner is on it before the first defender could be (negative: a defender first). */
  margin: number;
  /** The same for the delivery as it was planned. */
  plannedMargin: number;
  /** The defender who would get there first on the chosen delivery (-1: nobody can). */
  threatIdx: number;
}

/**
 * Where the Director plays its route pass / cross: the planned spot when the runner clearly gets
 * there first, otherwise the nearby spot (further into his stride, away from the covering man, a
 * cross away from the keeper) with the best head start for the runner.
 */
export function pickDirectorSafeDelivery(params: {
  from: SimVec2;
  fromZ: number;
  planned: SimVec2;
  flightType: BallFlightType;
  speedOverride?: number;
  receiver: PlayerAgentState;
  receiverSpeed: number;
  defenders: PlayerAgentState[];
  defendIsHome: boolean;
  attackIsHome: boolean;
  /** Rolled passes stay within this distance of the passer. */
  maxRollDist: number;
  speedOf?: (agent: PlayerAgentState) => number;
}): DirectorDeliveryPick {
  const { from, planned, flightType, receiver, receiverSpeed, defenders, defendIsHome, attackIsHome } = params;
  const evalAt = (c: SimVec2) => {
    const tRecv = resolveRunnerReachSec(receiver, c, receiverSpeed);
    // v12.52 the ball is weighted for him (see launchBallFlight minDuration): the defenders get that time too
    const fl = previewDirectorFlight({ from, fromZ: params.fromZ, to: c, flightType, speedOverride: params.speedOverride, minDuration: tRecv + DIRECTOR_DELIVERY_WEIGHT_SLACK_SEC });
    const h = resolveRunnerHeadStart({
      defenders,
      defendIsHome,
      path: fl.path,
      duration: fl.duration,
      endPoint: c,
      runnerSec: tRecv,
      speedOf: params.speedOf,
    });
    return { margin: h.margin, idx: h.idx, late: tRecv - fl.duration };
  };
  const plannedEval = evalAt(planned);
  if (plannedEval.margin >= DIRECTOR_SAFE_DELIVERY_KEEP_MARGIN && plannedEval.late <= DIRECTOR_SAFE_DELIVERY_MAX_LATE_SEC) {
    return { target: planned, late: plannedEval.late, margin: plannedEval.margin, plannedMargin: plannedEval.margin, threatIdx: plannedEval.idx };
  }
  const rolled = flightType === 'through_ball' || flightType === 'ground_pass';
  const goalDir = attackIsHome ? 1 : -1;
  // the runner's direction (toward the planned spot; at the spot already: toward goal)
  let ux = planned.x - receiver.x;
  let uy = planned.y - receiver.y;
  let ul = Math.hypot(ux, uy);
  if (ul < 0.02) {
    ux = goalDir;
    uy = 0;
    ul = 1;
  }
  ux /= ul;
  uy /= ul;
  const nx = -uy;
  const ny = ux;
  const cands: SimVec2[] = [];
  const push = (x: number, y: number) => cands.push({ x: Math.min(0.96, Math.max(0.04, x)), y: Math.min(0.95, Math.max(0.05, y)) });
  // into his stride: where he really is when the ball arrives (he starts from where he holds the line)
  for (const share of [0.85, 1]) {
    let c = { x: planned.x, y: planned.y };
    for (let it = 0; it < 2; it += 1) {
      const dur = previewDirectorFlight({ from, fromZ: params.fromZ, to: c, flightType, speedOverride: params.speedOverride }).duration;
      const run = Math.min(ul, receiverSpeed * dur * share);
      c = { x: receiver.x + ux * run, y: receiver.y + uy * run };
    }
    push(c.x, c.y);
    push(c.x + nx * 0.03, c.y + ny * 0.03);
    push(c.x - nx * 0.03, c.y - ny * 0.03);
  }
  for (const k of [0.025, 0.05, 0.075]) push(planned.x + ux * k, planned.y + uy * k);
  push(planned.x - ux * 0.025, planned.y - uy * 0.025);
  for (const k of [-0.06, -0.03, 0.03, 0.06]) push(planned.x + nx * k, planned.y + ny * k);
  for (const s of [-1, 1]) push(planned.x + ux * 0.04 + nx * 0.04 * s, planned.y + uy * 0.04 + ny * 0.04 * s);
  if (flightType === 'cross') {
    // a cross goes where the keeper cannot come: the penalty-spot band or beyond the far post
    for (const dd of [-0.03, -0.05]) push(planned.x + goalDir * dd, planned.y);
    for (const dy of [-0.07, 0.07]) push(planned.x - goalDir * 0.02, planned.y + dy);
  }
  const scoreOf = (margin: number, late: number, shift: number) =>
    Math.min(margin, 0.45) * 2.4 - shift * 3.2 - Math.max(0, late) * 1.2;
  let best: { c: SimVec2; margin: number; idx: number; late: number; score: number } = {
    c: planned,
    margin: plannedEval.margin,
    idx: plannedEval.idx,
    late: plannedEval.late,
    score: scoreOf(plannedEval.margin, plannedEval.late, 0),
  };
  for (const c of cands) {
    if (rolled && Math.hypot(c.x - from.x, c.y - from.y) > params.maxRollDist) continue;
    if (flightType === 'cross') {
      // still a ball into the box
      const depth = getAttackDepth(attackIsHome, c.x);
      if (depth < 0.82 || depth > 0.965 || Math.abs(c.y - 0.5) > 0.22) continue;
    }
    // never a ball played behind the runner's back toward his own goal
    if ((c.x - planned.x) * goalDir < -0.035) continue;
    const e = evalAt(c);
    const score = scoreOf(e.margin, e.late, Math.hypot(c.x - planned.x, c.y - planned.y));
    if (score > best.score) best = { c, margin: e.margin, idx: e.idx, late: e.late, score };
  }
  return { target: best.c, late: best.late, margin: best.margin, plannedMargin: plannedEval.margin, threatIdx: best.idx };
}

/**
 * v12.49 where a parried / blocked / woodwork rebound runs: toward the poacher who follows the shot
 * in, at least `DIRECTOR_REBOUND_MIN_KEEPER_GAP` from the keeper, at a point he reaches no later
 * than the ball and before the keeper (down for a moment) or any defender. Falls back to `planned`.
 */
export function pickDirectorReboundSpot(params: {
  from: SimVec2;
  planned: SimVec2;
  scorer: PlayerAgentState;
  scorerSpeed: number;
  keeper: PlayerAgentState | undefined;
  defenders: PlayerAgentState[];
  defendIsHome: boolean;
  attackIsHome: boolean;
  speedOverride: number;
  maxArcZ?: number;
  minShotDepth: number;
}): { target: SimVec2; margin: number } {
  const { from, planned, scorer, scorerSpeed, keeper, defenders, defendIsHome, attackIsHome } = params;
  const keeperDelay = (a: PlayerAgentState) => (a.slotIndex === 0 ? DIRECTOR_REBOUND_KEEPER_DOWN_SEC : 0);
  const evalAt = (c: SimVec2) => {
    const fl = previewDirectorFlight({ from, fromZ: 0.06, to: c, flightType: 'loose', speedOverride: params.speedOverride, maxArcZ: params.maxArcZ ?? 0.34 });
    const tRecv = resolveRunnerReachSec(scorer, c, scorerSpeed);
    return resolveRunnerHeadStart({
      defenders,
      defendIsHome,
      path: fl.path,
      duration: fl.duration,
      endPoint: c,
      runnerSec: tRecv,
      minProgress: 0.25,
      delayOf: keeperDelay,
    }).margin;
  };
  const keeperGapOk = (c: SimVec2) => !keeper || Math.hypot(c.x - keeper.x, c.y - keeper.y) >= DIRECTOR_REBOUND_MIN_KEEPER_GAP;
  const shotOk = (c: SimVec2) => getAttackDepth(attackIsHome, c.x) >= params.minShotDepth && Math.abs(c.y - 0.5) <= 0.2;
  let best = { c: planned, margin: evalAt(planned), score: -Infinity };
  best.score = (keeperGapOk(planned) ? 0 : -1) + Math.min(best.margin, 0.4) * 2;
  // along the line from the stop toward the poacher, and fanned a little either side of it
  const dx = scorer.x - from.x;
  const dy = scorer.y - from.y;
  const dl = Math.max(1e-4, Math.hypot(dx, dy));
  for (const travel of [0.05, 0.065, 0.08, 0.095, DIRECTOR_REBOUND_MAX_TRAVEL]) {
    const t = Math.min(travel, dl);
    for (const fan of [-0.35, 0, 0.35]) {
      const cs = Math.cos(fan);
      const sn = Math.sin(fan);
      const ex = (dx / dl) * cs - (dy / dl) * sn;
      const ey = (dx / dl) * sn + (dy / dl) * cs;
      const c = { x: Math.min(0.97, Math.max(0.03, from.x + ex * t)), y: Math.min(0.94, Math.max(0.06, from.y + ey * t)) };
      if (!shotOk(c) || !keeperGapOk(c)) continue;
      const m = evalAt(c);
      const score = Math.min(m, 0.4) * 2 - Math.abs(fan) * 0.15 - Math.hypot(c.x - planned.x, c.y - planned.y) * 0.8;
      if (score > best.score) best = { c, margin: m, score };
    }
  }
  return { target: best.c, margin: best.margin };
}

/** v12.55 a live attack's final ball: where it goes, to whom, and how far ahead of every defender. */
export interface LiveFinalBallPick {
  receiverIdx: number;
  target: SimVec2;
  flightType: BallFlightType;
  margin: number;
  xg: number;
}

/** v12.55 the final ball is looked at for men this deep (attack depth: the attacking half). */
export const LIVE_FINAL_BALL_MIN_RECEIVER_DEPTH = 0.5;
/** v12.55 a marker this close to the man the ball is played to is the one his run has to beat (m). */
export const LIVE_RUN_MARKER_RADIUS_M = 6;

/**
 * v12.55 how late a marker reacts to the ball being played into the man he is watching (s): the run off
 * his shoulder against his reading of it (the runner's pace / movement / IQ vs his defending / IQ).
 */
export function resolveLiveMarkerLagSec(marker: PlayerAgentState, runner: PlayerAgentState): number {
  const ra = runner.profile.attrs;
  const da = marker.profile.attrs;
  const runQ = ((ra.pac ?? ra.phy) + ra.dri + (ra.iq ?? ra.pas)) / 3;
  const readQ = (da.def * 2 + (da.iq ?? da.def)) / 3;
  const tired = clamp(1 - marker.staminaPct / 100, 0, 1);
  return clamp(0.16 + (runQ - readQ) * 0.006 + tired * 0.12, 0.05, 0.34);
}

/** v12.55 a ball that puts a man clean through (no outfield defender goal-side) is worth this chance. */
export const LIVE_FINAL_BALL_THROUGH_VALUE = 0.38;
/** v12.55 ... with one defender left to beat, this. */
export const LIVE_FINAL_BALL_ONE_LEFT_VALUE = 0.14;

/** v12.55 outfield defenders goal-side of a spot (deeper toward their goal and inside its corridor). */
function countGoalSideDefenders(defenders: PlayerAgentState[], attackIsHome: boolean, c: SimVec2): number {
  const depth = getAttackDepth(attackIsHome, c.x);
  let n = 0;
  for (const d of defenders) {
    if (d.slotIndex === 0 || d.sentOff) continue;
    if (getAttackDepth(attackIsHome, d.x) <= depth + 0.004) continue;
    // inside the corridor from the spot to the goal mouth (widening a little toward the spot)
    const share = clamp((getAttackDepth(attackIsHome, d.x) - depth) / Math.max(0.02, 1 - depth), 0, 1);
    const corridorY = lerpNum(c.y, 0.5, share);
    if (Math.abs(d.y - corridorY) <= 0.1 + (1 - share) * 0.06) n += 1;
  }
  return n;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * v12.82.0 the team's finishing focal point: the passer looks for him first among the men who are on
 * (the same reach and onside tests as anyone else; only the choice and the risk lean his way).
 */
export const LIVE_FINAL_BALL_FOCAL_FINISH_PREF = 1.15;
/** ... and he is played in a beat tighter than anyone else would be (s of head start given up). */
export const LIVE_FINAL_BALL_FOCAL_FINISH_MARGIN_SLACK = 0.14;

export function resolveLiveFinalBallFocalPref(profile: Pick<PlayerAgentState['profile'], 'isFocalPoint' | 'focalMode'>): number {
  return profile.isFocalPoint && profile.focalMode === 'finish' ? LIVE_FINAL_BALL_FOCAL_FINISH_PREF : 1;
}

/**
 * v12.55 the passer looks up and finds the man who is free: every team-mate in or around the box, into
 * his feet or a stride or two into his run, a ball he really meets before any defender can cut it out
 * or get to him (the same reach model as the Director's deliveries). The best of them by the chance it
 * gives (shot quality at the spot); none on: null (he keeps it).
 */
export function pickLiveFinalBall(params: {
  from: SimVec2;
  fromZ: number;
  passer: PlayerAgentState;
  attackers: PlayerAgentState[];
  defenders: PlayerAgentState[];
  attackIsHome: boolean;
  minMargin: number;
  maxRollDist: number;
  /** The man the move was built for is looked for a little more. */
  preferIdx: number;
  isOnside: (agent: PlayerAgentState) => boolean;
  chanceAt: (x: number, y: number, aerial: boolean) => number;
  receiverSpeedOf: (agent: PlayerAgentState) => number;
}): LiveFinalBallPick | null {
  const { from, passer, attackers, defenders, attackIsHome } = params;
  const goalX = attackIsHome ? 1 : 0;
  const passerDepth = getAttackDepth(attackIsHome, from.x);
  const passerWide = Math.abs(from.y - 0.5) >= 0.24;
  let best: LiveFinalBallPick | null = null;
  let bestScore = -Infinity;
  for (const a of attackers) {
    if (a.slotIndex === 0 || a.sentOff || a.slotIndex === passer.slotIndex) continue;
    if (getAttackDepth(attackIsHome, a.x) < LIVE_FINAL_BALL_MIN_RECEIVER_DEPTH) continue;
    if (!params.isOnside(a)) continue;
    // his run: toward the goal mouth from where he is
    let ux = goalX - a.x;
    let uy = 0.5 - a.y;
    const ul = Math.max(1e-6, Math.hypot(ux, uy));
    ux /= ul;
    uy /= ul;
    const spots: SimVec2[] = [{ x: a.x, y: a.y }];
    // into his feet, into his stride, or into the space in behind for him to run on to
    for (const k of [0.022, 0.045, 0.08, 0.12]) spots.push({ x: a.x + ux * k, y: a.y + uy * k });
    const speed = params.receiverSpeedOf(a);
    for (const raw of spots) {
      const c = { x: clamp(raw.x, 0.035, 0.965), y: clamp(raw.y, 0.2, 0.8) };
      const depth = getAttackDepth(attackIsHome, c.x);
      if (depth > 0.965) continue;
      const distM = meterDist(c.x - from.x, c.y - from.y);
      if (distM < 4) continue;
      const cross = passerWide && passerDepth >= 0.76 && depth >= 0.86 && Math.abs(c.y - from.y) >= 0.14;
      const flightType: BallFlightType = cross
        ? 'cross'
        : depth > passerDepth + 0.04
          ? 'through_ball'
          : 'ground_pass';
      if (!cross && Math.hypot(c.x - from.x, c.y - from.y) > params.maxRollDist) continue;
      const tRecv = resolveRunnerReachSec(a, c, speed);
      const fl = previewDirectorFlight({
        from,
        fromZ: params.fromZ,
        to: c,
        flightType,
        minDuration: tRecv + DIRECTOR_DELIVERY_WEIGHT_SLACK_SEC,
      });
      if (tRecv - fl.duration > DIRECTOR_SAFE_DELIVERY_MAX_LATE_SEC) continue;
      const h = resolveRunnerHeadStart({
        defenders,
        defendIsHome: !attackIsHome,
        path: fl.path,
        duration: fl.duration,
        endPoint: c,
        runnerSec: tRecv,
        // his marker reads the ball into him a beat late (the same beat the pitch then gives him)
        delayOf: (d) =>
          d.slotIndex !== 0 && meterDist(d.x - a.x, d.y - a.y) <= LIVE_RUN_MARKER_RADIUS_M ? resolveLiveMarkerLagSec(d, a) : 0,
      });
      const focalSlack =
        a.profile.isFocalPoint && a.profile.focalMode === 'finish' ? LIVE_FINAL_BALL_FOCAL_FINISH_MARGIN_SLACK : 0;
      if (h.margin < params.minMargin - focalSlack) continue;
      // what the ball is worth: the shot from that spot, or the run on goal it sets up
      const goalSide = cross ? 99 : countGoalSideDefenders(defenders, attackIsHome, c);
      const xg = Math.max(
        params.chanceAt(c.x, c.y, cross),
        goalSide === 0 && depth >= 0.62
          ? LIVE_FINAL_BALL_THROUGH_VALUE
          : goalSide === 1 && depth >= 0.74
            ? LIVE_FINAL_BALL_ONE_LEFT_VALUE
            : 0,
      );
      // a ball square or backwards to a man as far out as the passer is no final ball
      if (xg < 0.045) continue;
      // a clean ball is worth more than a 50-50 at the same spot; the planned runner a little more
      const score =
        xg *
        (0.7 + Math.min(0.4, h.margin) * 0.75) *
        (a.slotIndex === params.preferIdx ? 1.12 : 1) *
        resolveLiveFinalBallFocalPref(a.profile);
      if (score > bestScore) {
        bestScore = score;
        best = { receiverIdx: a.slotIndex, target: c, flightType, margin: h.margin, xg };
      }
    }
  }
  return best;
}
