import type {
  BallState,
  PitchRestartKind,
  PitchRestartState,
  PitchSimState,
  PlayerAgentState,
} from './pitchSimTypes';
import {
  applyAgentSteering,
  atkX,
  clamp,
  getAttackDepth,
  launchBallFlight,
  nextSimRng,
  resetBallToSpot,
  setAgentPose,
  triggerPitchCallout,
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
/** A full throw-in showcase (callout + staged offers) at most once per this many sim seconds. */
export const THROW_IN_SHOWCASE_COOLDOWN_SEC = 16;
/** A full corner showcase (callout + delivery into the box) at most once per this many sim seconds. */
export const CORNER_SHOWCASE_COOLDOWN_SEC = 20;
export const THROW_IN_CALLOUT_SEC = 0.7;
export const GOAL_KICK_RESTART_SEC = 0.6;
/** Overhead throw arc peak height band. */
export const THROW_IN_ARC_MIN_Z = 0.22;
export const THROW_IN_ARC_MAX_Z = 0.32;
/** Ball height while the taker holds it above his head. */
const THROW_IN_HOLD_Z = 0.2;
/** Taker must be this close to his stand point before the restart can be taken. */
const RESTART_STAND_RADIUS = 0.02;
/** The dead ball is brought back to the restart spot at this speed (never teleported). */
const BALL_FETCH_SPEED = 0.55;

export type BallOutOfPlayZone = 'sideline' | 'goal_line' | 'goal_mouth';

/** Where (if anywhere) a ball at (x, y) is out of play. */
export function classifyBallOutOfPlay(x: number, y: number): BallOutOfPlayZone | null {
  if (x < PITCH_LINE_OUT_MIN || x > PITCH_LINE_OUT_MAX) {
    return y >= GOAL_MOUTH_MIN_Y && y <= GOAL_MOUTH_MAX_Y ? 'goal_mouth' : 'goal_line';
  }
  if (y < PITCH_LINE_OUT_MIN || y > PITCH_LINE_OUT_MAX) return 'sideline';
  return null;
}

export function isBallOutOfPlay(ball: Pick<BallState, 'x' | 'y'>): boolean {
  return classifyBallOutOfPlay(ball.x, ball.y) !== null;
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
  if (!r || r.teamIsHome !== isHome) return false;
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

/** Where the taker stands to take the restart (agents can't step past the pitch margin). */
function restartStandPoint(r: PitchRestartState): { x: number; y: number } {
  if (r.kind === 'throw_in') {
    return { x: clamp(r.spotX, 0.04, 0.96), y: r.spotY < 0.5 ? 0.04 : 0.96 };
  }
  if (r.kind === 'corner_kick') {
    const back = r.spotX > 0.5 ? 1 : -1;
    return { x: clamp(r.spotX + back * 0.01, 0.032, 0.968), y: clamp(r.spotY, 0.04, 0.96) };
  }
  // Goal kick: keeper stands just behind the ball, facing upfield
  const dir = r.teamIsHome ? 1 : -1;
  return { x: clamp(r.spotX - dir * 0.012, 0.032, 0.968), y: r.spotY };
}

function offerSpot(r: PitchRestartState, k: number): { x: number; y: number } {
  const inward = r.spotY < 0.5 ? 1 : -1;
  const dir = r.teamIsHome ? 1 : -1;
  if (k === 0) {
    // Short option down the line
    return { x: clamp(r.spotX + dir * 0.07, 0.06, 0.94), y: clamp(r.spotY + inward * 0.1, 0.08, 0.92) };
  }
  // Inside option, checking back toward the taker
  return { x: clamp(r.spotX - dir * 0.03, 0.06, 0.94), y: clamp(r.spotY + inward * 0.17, 0.12, 0.88) };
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

/**
 * Detects a ball that has really crossed a line in open play and starts the matching restart.
 * `quickOnly` (a Director highlight is about to start) skips the showcase callouts.
 */
export function tryBeginOpenPlayRestart(state: PitchSimState, quickOnly: boolean): boolean {
  if (state.director || state.restart) return false;
  const ball = state.ball;
  if (ball.ownerIdx !== null) return false;
  if (ball.flightProgress < 1 && ball.flightType !== 'shot') return false;
  const zone = classifyBallOutOfPlay(ball.x, ball.y);
  if (!zone) return false;

  const lastTouchHome = ball.lastTouchTeamIsHome ?? !state.possessionIsHome;
  let kind: PitchRestartKind;
  let teamIsHome: boolean;
  let spotX: number;
  let spotY: number;
  if (zone === 'sideline') {
    kind = 'throw_in';
    teamIsHome = !lastTouchHome;
    spotX = clamp(ball.x, 0.05, 0.95);
    spotY = ball.y < 0.5 ? 0.012 : 0.988;
  } else {
    // Home defends x = 0, away defends x = 1
    const defendingIsHome = ball.x < 0.5;
    const attackingIsHome = !defendingIsHome;
    if (zone === 'goal_line' && lastTouchHome === defendingIsHome) {
      kind = 'corner_kick';
      teamIsHome = attackingIsHome;
      spotX = atkX(attackingIsHome, 0.982);
      spotY = ball.y < 0.5 ? 0.036 : 0.964;
    } else {
      kind = 'goal_kick';
      teamIsHome = defendingIsHome;
      spotX = atkX(defendingIsHome, 0.055);
      spotY = ball.y < 0.5 ? 0.44 : 0.56;
    }
  }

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
  const walkDuration =
    kind === 'goal_kick'
      ? GOAL_KICK_RESTART_SEC * 0.6
      : quick
        ? clamp(takerDist / walkSpeed, 0.3, 0.45)
        : kind === 'throw_in'
          ? clamp(takerDist / walkSpeed, 0.55, 0.85)
          : clamp(takerDist / walkSpeed, 0.6, 0.9);
  const readyDuration =
    kind === 'goal_kick'
      ? GOAL_KICK_RESTART_SEC * 0.4
      : kind === 'throw_in'
        ? quick
          ? 0.16
          : 0.26
        : quick
          ? 0.12
          : 0.34;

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
  };

  // Dead ball: everything live stops, the restarting side owns the next phase
  settleBallOutOfPlay(state);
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

  if (kind === 'throw_in') {
    state.stats.throwIns += 1;
    if (!quick) {
      state.throwInCooldown = THROW_IN_SHOWCASE_COOLDOWN_SEC;
      triggerPitchCallout(state, '스로인', spotX, clamp(spotY, 0.06, 0.94), teamIsHome, 'none', THROW_IN_CALLOUT_SEC);
    }
  } else if (kind === 'goal_kick') {
    state.stats.goalKicks += 1;
  } else {
    state.stats.openPlayCorners += 1;
    if (!quick) {
      state.cornerCooldown = CORNER_SHOWCASE_COOLDOWN_SEC;
      triggerPitchCallout(state, '코너킥', spotX, clamp(spotY, 0.06, 0.94), teamIsHome, 'none', 1.0);
    }
  }
  return true;
}

/** Brings the dead ball back to the restart spot smoothly; true once it is there. */
function fetchDeadBallToward(state: PitchSimState, x: number, y: number, dt: number): boolean {
  const b = state.ball;
  settleBallOutOfPlay(state);
  const d = Math.hypot(x - b.x, y - b.y);
  const step = BALL_FETCH_SPEED * dt;
  if (d <= step || d < 1e-5) {
    resetBallToSpot(state, x, y, null, null);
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
  if (r.kind === 'throw_in') {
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
  // Corner: delivered to the most advanced attacker in the box (showcase) or played short (quick)
  if (r.quick) {
    return nearestOutfield(agents, r.spotX, r.spotY, undefined, [r.takerIdx]);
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
export function stepOpenPlayRestart(state: PitchSimState, dt: number): void {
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
  const stand = restartStandPoint(r);
  const facing = Math.atan2(0.5 - r.spotY, 0.5 - r.spotX);

  // Offers make themselves available
  for (let k = 0; k < r.offerIdxs.length; k += 1) {
    const o = agents[r.offerIdxs[k]];
    if (!o) continue;
    const spot = offerSpot(r, k);
    applyAgentSteering({
      agent: o,
      targetX: spot.x,
      targetY: spot.y,
      sprintDemand: 0.7,
      teammates: agents,
      doctrine,
      dt,
      skipSeparation: true,
    });
  }

  if (r.phase === 'walk') {
    const ballAtSpot = fetchDeadBallToward(state, r.spotX, r.spotY, dt);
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
    });
    if (ballAtSpot && dist <= RESTART_STAND_RADIUS && r.timer >= r.walkDuration) {
      r.phase = 'ready';
      r.timer = 0;
      taker.vx = 0;
      taker.vy = 0;
      taker.heading = facing;
      taker.facingAngle = facing;
      if (Math.abs(Math.cos(facing)) > 0.309) taker.facingRight = Math.cos(facing) > 0;
      if (r.kind === 'throw_in') {
        setAgentPose(taker, 'throw_in', r.readyDuration + 0.3, 'none');
      }
    } else if (r.timer > r.walkDuration + 2.4) {
      // Blocked taker: the next nearest outfield team-mate comes over instead
      const alt = nearestOutfield(agents, r.spotX, r.spotY, undefined, [r.takerIdx, ...r.offerIdxs]);
      if (alt && r.kind !== 'goal_kick') r.takerIdx = alt.slotIndex;
      r.timer = r.walkDuration * 0.5;
    }
    return;
  }

  if (r.phase === 'ready') {
    taker.vx = 0;
    taker.vy = 0;
    if (r.kind === 'throw_in') {
      // Ball held above the head, feet on the line
      const b = state.ball;
      b.x = taker.x;
      b.y = taker.y + (r.spotY < 0.5 ? -0.012 : 0.012);
      b.z = THROW_IN_HOLD_Z;
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevZ = b.z;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
    } else {
      resetBallToSpot(state, r.spotX, r.spotY, null, null);
    }
    if (r.timer < r.readyDuration) return;
    r.phase = 'release';
  }

  // Release: the taker plays it from his own hands / feet
  const target = pickRestartTarget(state, r);
  state.restart = null;
  if (!target) return;
  r.targetIdx = target.slotIndex;
  const dir = r.teamIsHome ? 1 : -1;
  state.stats.passesAttempted += 1;
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.3;
  if (r.kind === 'throw_in') {
    const keepTimer = taker.spriteAnimTimer;
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: clamp(target.x + dir * 0.01, 0.05, 0.95),
      toY: clamp(target.y, 0.06, 0.94),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      speedOverride: 0.3,
      maxArcZ: THROW_IN_ARC_MIN_Z + nextSimRng(state) * (THROW_IN_ARC_MAX_Z - THROW_IN_ARC_MIN_Z),
    });
    // Two-handed overhead throw keeps its own strip (not a kick pose)
    taker.spriteAction = 'throw_in';
    taker.spriteAnimTimer = keepTimer;
    taker.spriteActionLockTimer = Math.max(taker.spriteActionLockTimer, 0.3);
    return;
  }
  if (r.kind === 'goal_kick') {
    launchBallFlight({
      state,
      flightType: 'long_switch',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: target.x,
      toY: clamp(target.y, 0.08, 0.92),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      speedOverride: 0.46,
    });
    return;
  }
  // Corner
  if (r.quick) {
    launchBallFlight({
      state,
      flightType: 'ground_pass',
      fromX: state.ball.x,
      fromY: state.ball.y,
      toX: clamp(target.x, 0.05, 0.95),
      toY: clamp(target.y, 0.06, 0.94),
      targetTeamIsHome: r.teamIsHome,
      targetIdx: target.slotIndex,
      passerIsHome: r.teamIsHome,
      passerIdx: taker.slotIndex,
      speedOverride: 0.36,
    });
    return;
  }
  launchBallFlight({
    state,
    flightType: 'cross',
    fromX: state.ball.x,
    fromY: state.ball.y,
    toX: target.x,
    toY: clamp(target.y, 0.3, 0.7),
    ctrlX: atkX(r.teamIsHome, 0.93),
    ctrlY: (state.ball.y + target.y) * 0.5,
    targetTeamIsHome: r.teamIsHome,
    targetIdx: target.slotIndex,
    passerIsHome: r.teamIsHome,
    passerIdx: taker.slotIndex,
    speedOverride: 0.44,
    maxArcZ: 0.8,
  });
}
