// ============================================================================
// v12.42 Active goalkeeper: sweeping out to loose / slow balls, claiming crosses, the 1v1 rush, and
// angle tracking while the Director plays a highlight (never touching a confirmed outcome).
// ============================================================================

import { isBallOutOfPlay } from './pitchRestartEngine';
import {
  applyAgentSteering,
  atkX,
  claimBallForKeeper,
  clamp,
  getAttackDepth,
  GK_DIVE_CONTACT_RADIUS,
  INTERCEPT_MAX_Z,
  launchBallFlight,
  setAgentPose,
} from './pitchSkillBallPhysics';
import type { PitchSimState, PlayerAgentState, TeamTacticalDoctrine } from './pitchSimTypes';

/** A loose / slow ball the keeper sweeps out to must be this close to his goal line (sweeper keeper 0.26). */
export const GK_RUSH_MAX_DEPTH = 0.19;
export const GK_RUSH_MAX_DEPTH_SWEEPER = 0.26;
export const GK_RUSH_MAX_Y_OFFSET = 0.3;
/** He goes when he gets there no later than this after the quickest opponent. */
export const GK_RUSH_ETA_MARGIN = 0.06;
/** Flat out off the line (sprintDemand 1.0). */
export const GK_RUSH_SPEED_BOOST = 1.15;
/** A pass this slow (or slower) is one he can come for. */
export const GK_SLOW_PASS_MAX_SPEED = 0.22;
/** With an opponent this close to the ball he clears it first time (gk_sweep_clear). */
export const GK_FIRST_TIME_CLEAR_OPP_DIST = 0.06;
export const GK_FIRST_TIME_CLEAR_REACH = 0.026;
/** Crosses dropping into this zone (own depth <= 0.095, |y - 0.5| <= 0.16) are his. */
export const GK_CLAIM_MAX_DEPTH = 0.095;
export const GK_CLAIM_MAX_Y_OFFSET = 0.16;
export const GK_CLAIM_MAX_Z = 0.42;
export const GK_CLAIM_REACH = 0.034;
/** 1v1: a carrier through on goal inside this own depth brings him off his line along the bisector. */
export const GK_ONE_V_ONE_MAX_DEPTH = 0.2;
export const GK_ONE_V_ONE_DEPTH_MIN = 0.06;
export const GK_ONE_V_ONE_DEPTH_MAX = 0.12;
export const GK_ONE_V_ONE_DEPTH_MAX_SWEEPER = 0.15;
/** A touch this long (ball-to-carrier) with the ball this close to him: he dives / sweeps at it. */
export const GK_LONG_TOUCH_DIST = 0.022;
export const GK_LONG_TOUCH_REACH = 0.075;
/** Pressed keeper: an opponent within 0.15 makes him decide within 0.25s. */
export const GK_PRESSED_RADIUS = 0.15;
export const GK_PRESSED_DECISION_SEC = 0.25;
/** Inside his own penalty area (16.5m x 40.3m on 105 x 68). */
const OWN_BOX_DEPTH = 16.5 / 105;
const OWN_BOX_HALF_WIDTH = 20.16 / 68;

export interface GoalkeeperStepContext {
  state: PitchSimState;
  isHome: boolean;
  agents: PlayerAgentState[];
  oppAgents: PlayerAgentState[];
  doctrine: TeamTacticalDoctrine;
  dt: number;
}

export function isSweeperKeeper(gk: PlayerAgentState): boolean {
  return gk.profile.assignedRole === 'sweeper_keeper' || gk.profile.sweeperGkBias > 0.55;
}

/**
 * The point `depth` (in pitch-length units) out from the centre of his goal on the line to the ball,
 * measured in metres so the angle is the real one on a 105 x 68 pitch.
 */
export function resolveKeeperBisectorPoint(
  isHome: boolean,
  ballX: number,
  ballY: number,
  depth: number,
): { x: number; y: number } {
  const goalX = isHome ? 0 : 1;
  const mx = (ballX - goalX) * 105;
  const my = (ballY - 0.5) * 68;
  const len = Math.max(1e-6, Math.hypot(mx, my));
  const r = depth * 105;
  return {
    x: clamp(goalX + ((mx / len) * r) / 105, 0.02, 0.98),
    y: clamp(0.5 + ((my / len) * r) / 68, 0.3, 0.7),
  };
}

/** Angle-tracking depth off the line: 0.035 with the ball close, 0.065 with it far away. */
export function resolveKeeperTrackingDepth(ballOwnDepth: number): number {
  return 0.035 + clamp((ballOwnDepth - 0.1) / 0.4, 0, 1) * 0.03;
}

function etaOf(agent: PlayerAgentState, x: number, y: number, boost = 1): number {
  return Math.hypot(agent.x - x, agent.y - y) / Math.max(0.06, agent.profile.baseMaxSpeed * boost);
}

function nearestOutfieldDist(agents: readonly PlayerAgentState[], x: number, y: number): number {
  let best = 9;
  for (let i = 1; i < agents.length; i += 1) {
    const d = Math.hypot(agents[i].x - x, agents[i].y - y);
    if (d < best) best = d;
  }
  return best;
}

/** First-time clearance toward the touchline on the ball's side (a team-mate there if there is one). */
function keeperFirstTimeClear(ctx: GoalkeeperStepContext, gk: PlayerAgentState): void {
  const { state, isHome, agents } = ctx;
  const ball = state.ball;
  const toY = ball.y < 0.5 ? 0.14 : 0.86;
  const toX = atkX(isHome, 0.42);
  let target = agents[1];
  let bestD = 9;
  for (let i = 1; i < agents.length; i += 1) {
    const d = Math.hypot(agents[i].x - toX, agents[i].y - toY);
    if (d < bestD) {
      bestD = d;
      target = agents[i];
    }
  }
  state.carrierHoldTimer = 0;
  state.carrierDecisionDelay = 0.36;
  state.stats.passesAttempted += 1;
  launchBallFlight({
    state,
    flightType: 'long_switch',
    fromX: ball.x,
    fromY: ball.y,
    toX,
    toY,
    targetTeamIsHome: isHome,
    targetIdx: target.slotIndex,
    passerIsHome: isHome,
    passerIdx: gk.slotIndex,
    speedOverride: 0.5,
    maxArcZ: 0.6,
  });
  setAgentPose(gk, 'gk_sweep_clear', 0.4, 'none');
  state.stats.gkFirstTimeClears = (state.stats.gkFirstTimeClears ?? 0) + 1;
}

function setKeeperMode(state: PitchSimState, gk: PlayerAgentState, mode: PlayerAgentState['gkMode']): void {
  if (gk.gkMode === mode) return;
  gk.gkMode = mode;
  if (mode === 'sweep') state.stats.gkSweeps = (state.stats.gkSweeps ?? 0) + 1;
  else if (mode === 'one_v_one') state.stats.gkRushes = (state.stats.gkRushes ?? 0) + 1;
}

/**
 * v12.42 the defending keeper's decisions for this tick. Returns true when it moved him (the caller
 * then leaves him alone), false to fall back to his ordinary positioning.
 */
export function stepGoalkeeperIntelligence(ctx: GoalkeeperStepContext): boolean {
  const { state, isHome, agents, oppAgents, doctrine, dt } = ctx;
  const gk = agents[0];
  const ball = state.ball;
  if (!gk) return false;
  const gkIsCarrier = ball.ownerTeamIsHome === isHome && ball.ownerIdx === 0;
  if (gkIsCarrier) {
    setKeeperMode(state, gk, null);
    return false;
  }
  const ballOwnDepth = getAttackDepth(isHome, ball.x);

  // Director highlight: he tracks the angle and stays out of the way (the outcome is the record's)
  const dir = state.director;
  if (dir) {
    setKeeperMode(state, gk, null);
    if (dir.isHomeAttack === isHome) return false;
    if (gk.directorSteerAt === state.simTime) return true;
    if (dir.stage === 'shot_flight' || dir.stage === 'set_piece_setup') return true;
    const p = resolveKeeperBisectorPoint(isHome, ball.x, ball.y, resolveKeeperTrackingDepth(ballOwnDepth));
    applyAgentSteering({
      agent: gk,
      targetX: p.x,
      targetY: p.y,
      sprintDemand: 0.55,
      teammates: agents,
      jockeyBallPos: { x: ball.x, y: ball.y },
      doctrine,
      dt,
      skipSeparation: true,
      isDefendingTeam: true,
    });
    gk.roleAction = 'keeper';
    return true;
  }

  if (state.restart || state.kickoffPending || state.varReview || isBallOutOfPlay(ball)) {
    setKeeperMode(state, gk, null);
    return false;
  }
  if (ball.ownerTeamIsHome === isHome) {
    setKeeperMode(state, gk, null);
    return false;
  }
  const sweeper = isSweeperKeeper(gk);

  // (1) Cross claim: a cross / long ball from the opponents dropping into his zone
  if (
    ball.ownerIdx === null &&
    (ball.flightType === 'cross' || ball.flightType === 'long_switch') &&
    ball.flightProgress < 1 &&
    ball.lastTouchTeamIsHome === !isHome &&
    getAttackDepth(isHome, ball.destX) <= GK_CLAIM_MAX_DEPTH &&
    Math.abs(ball.destY - 0.5) <= GK_CLAIM_MAX_Y_OFFSET
  ) {
    setKeeperMode(state, gk, 'claim');
    gk.roleAction = 'keeper';
    applyAgentSteering({
      agent: gk,
      targetX: ball.destX,
      targetY: ball.destY,
      sprintDemand: 1,
      teammates: agents,
      jockeyBallPos: { x: ball.x, y: ball.y },
      doctrine,
      dt,
      skipSeparation: true,
      speedBoost: GK_RUSH_SPEED_BOOST,
      isDefendingTeam: true,
    });
    const reach = Math.hypot(ball.x - gk.x, ball.y - gk.y);
    if (ball.flightProgress >= 0.55 && ball.z <= GK_CLAIM_MAX_Z && reach <= GK_CLAIM_REACH) {
      claimBallForKeeper(state, gk, isHome);
      setAgentPose(gk, 'header_jump', 0.4, 'none');
      state.stats.gkClaims = (state.stats.gkClaims ?? 0) + 1;
      setKeeperMode(state, gk, null);
    }
    return true;
  }

  // (2) 1v1: an opponent through on goal - off his line along the bisector, at the ball on a long touch
  const carrier =
    ball.ownerTeamIsHome === !isHome && ball.ownerIdx !== null ? oppAgents[ball.ownerIdx] : undefined;
  if (carrier && !state.activeSkillMove && !state.activeDuel) {
    const carrierOwnDepth = getAttackDepth(isHome, carrier.x);
    let through = carrierOwnDepth <= GK_ONE_V_ONE_MAX_DEPTH && Math.abs(carrier.y - 0.5) <= 0.3;
    if (through) {
      for (let i = 1; i < agents.length; i += 1) {
        const a = agents[i];
        if (getAttackDepth(isHome, a.x) < carrierOwnDepth - 0.005 && Math.abs(a.y - carrier.y) <= 0.12) {
          through = false;
          break;
        }
      }
    }
    if (through) {
      setKeeperMode(state, gk, 'one_v_one');
      gk.roleAction = 'keeper';
      const maxDepth = sweeper ? GK_ONE_V_ONE_DEPTH_MAX_SWEEPER : GK_ONE_V_ONE_DEPTH_MAX;
      const depth = clamp(carrierOwnDepth - 0.05, GK_ONE_V_ONE_DEPTH_MIN, maxDepth);
      const ballToCarrier = Math.hypot(ball.x - carrier.x, ball.y - carrier.y);
      const gkToBall = Math.hypot(ball.x - gk.x, ball.y - gk.y);
      if (ballToCarrier > GK_LONG_TOUCH_DIST && gkToBall < GK_LONG_TOUCH_REACH && ball.z < INTERCEPT_MAX_Z) {
        // The touch is too long: he goes at the ball - smothers it in his box, sweeps it away outside
        applyAgentSteering({
          agent: gk,
          targetX: ball.x,
          targetY: ball.y,
          sprintDemand: 1,
          teammates: agents,
          jockeyBallPos: { x: ball.x, y: ball.y },
          doctrine,
          dt,
          skipSeparation: true,
          noArriveSlowdown: true,
          speedBoost: 1.2,
          isDefendingTeam: true,
        });
        if (Math.hypot(ball.x - gk.x, ball.y - gk.y) <= GK_DIVE_CONTACT_RADIUS) {
          const inBox =
            getAttackDepth(isHome, gk.x) <= OWN_BOX_DEPTH && Math.abs(gk.y - 0.5) <= OWN_BOX_HALF_WIDTH;
          if (inBox) {
            claimBallForKeeper(state, gk, isHome);
            setAgentPose(gk, 'gk_dive', 0.4, 'none');
          } else {
            keeperFirstTimeClear(ctx, gk);
          }
          setKeeperMode(state, gk, null);
        }
        return true;
      }
      const p = resolveKeeperBisectorPoint(isHome, ball.x, ball.y, depth);
      applyAgentSteering({
        agent: gk,
        targetX: p.x,
        targetY: p.y,
        sprintDemand: 1,
        teammates: agents,
        jockeyBallPos: { x: ball.x, y: ball.y },
        doctrine,
        dt,
        skipSeparation: true,
        speedBoost: GK_RUSH_SPEED_BOOST,
        isDefendingTeam: true,
      });
      return true;
    }
  }

  // (3) A loose ball / a slow pass into his zone that he reaches first: off his line, flat out
  if (ball.ownerIdx === null && ball.flightType !== 'shot' && ball.flightType !== 'cross') {
    const loose = ball.flightType === 'loose' || ball.flightProgress >= 1;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const slowPass =
      !loose &&
      (ball.flightType === 'ground_pass' || ball.flightType === 'through_ball') &&
      ball.lastTouchTeamIsHome === !isHome &&
      ball.z < INTERCEPT_MAX_Z &&
      ballSpeed <= GK_SLOW_PASS_MAX_SPEED;
    if (loose || slowPass) {
      const px = loose ? clamp(ball.x + ball.vx * 0.25, 0.01, 0.99) : ball.destX;
      const py = loose ? clamp(ball.y + ball.vy * 0.25, 0.02, 0.98) : ball.destY;
      const maxDepth = sweeper ? GK_RUSH_MAX_DEPTH_SWEEPER : GK_RUSH_MAX_DEPTH;
      if (getAttackDepth(isHome, px) <= maxDepth && Math.abs(py - 0.5) <= GK_RUSH_MAX_Y_OFFSET) {
        const gkEta = etaOf(gk, px, py, GK_RUSH_SPEED_BOOST);
        let oppEta = 99;
        for (let i = 1; i < oppAgents.length; i += 1) oppEta = Math.min(oppEta, etaOf(oppAgents[i], px, py));
        let mateEta = 99;
        for (let i = 1; i < agents.length; i += 1) mateEta = Math.min(mateEta, etaOf(agents[i], px, py));
        const goes = gkEta < oppEta + GK_RUSH_ETA_MARGIN && !(mateEta < gkEta - 0.15 && mateEta < oppEta);
        if (goes || gk.gkMode === 'sweep') {
          if (!goes && gkEta > oppEta + GK_RUSH_ETA_MARGIN + 0.25) {
            // Beaten to it: back to his goal
            setKeeperMode(state, gk, null);
            return false;
          }
          setKeeperMode(state, gk, 'sweep');
          gk.roleAction = 'keeper';
          const gkToBall = Math.hypot(ball.x - gk.x, ball.y - gk.y);
          if (loose && gkToBall <= GK_FIRST_TIME_CLEAR_REACH && ball.z < INTERCEPT_MAX_Z) {
            if (nearestOutfieldDist(oppAgents, ball.x, ball.y) <= GK_FIRST_TIME_CLEAR_OPP_DIST) {
              keeperFirstTimeClear(ctx, gk);
              setKeeperMode(state, gk, null);
              return true;
            }
          }
          applyAgentSteering({
            agent: gk,
            targetX: px,
            targetY: py,
            sprintDemand: 1,
            teammates: agents,
            jockeyBallPos: { x: ball.x, y: ball.y },
            doctrine,
            dt,
            skipSeparation: true,
            noArriveSlowdown: gkToBall > 0.03,
            speedBoost: GK_RUSH_SPEED_BOOST,
            isDefendingTeam: true,
          });
          return true;
        }
      }
    }
  }

  setKeeperMode(state, gk, null);
  return false;
}

/** v12.42 a keeper on the ball with an opponent within 0.15 decides inside 0.25s. */
export function capPressedKeeperDecision(state: PitchSimState, isHome: boolean): void {
  const ball = state.ball;
  if (ball.ownerTeamIsHome !== isHome || ball.ownerIdx !== 0) return;
  const gk = (isHome ? state.homeAgents : state.awayAgents)[0];
  const opps = isHome ? state.awayAgents : state.homeAgents;
  if (!gk) return;
  if (nearestOutfieldDist(opps, gk.x, gk.y) <= GK_PRESSED_RADIUS) {
    state.carrierDecisionDelay = Math.min(state.carrierDecisionDelay, GK_PRESSED_DECISION_SEC);
  }
}
