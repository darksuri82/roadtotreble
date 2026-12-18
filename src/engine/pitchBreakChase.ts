/**
 * v12.76 the last-ditch chase. When a man breaks at goal with few defenders left goal-side of him, the
 * defending side's men behave like defenders who know the game is on the line:
 *  - the men he has gone past (or is level with) sprint flat out at his goal-side shoulder, not back
 *    to their places, and run with him once they are on him;
 *  - the last man still goal-side of him gives ground at a sprint on the line between him and the goal,
 *    the stand-off shrinking as he nears the box (closing the angle, ready to block).
 * Everything is a continuous weight of the danger (how deep he is, how fast he is running at goal, how
 * many are still goal-side) - no gates. No pace is added: a defender only puts in his full effort; the
 * quicker man still wins an open-grass race (elite pace stays elite).
 */
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import type { PitchSimState, PlayerAgentState, SimVec2 } from './pitchSimTypes';
import { getAttackDepth } from './pitchSkillBallPhysics';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Danger rises from this attack depth of the breaking carrier ... */
export const BREAK_CHASE_FROM_DEPTH = 0.4;
/** ... and is full this much deeper (the edge of the box). */
export const BREAK_CHASE_DEPTH_SPAN = 0.4;
/** The carrier's pace toward goal (m/s) at which the break is half on, and its softness. */
export const BREAK_CHASE_PACE_MID_MS = 4.5;
export const BREAK_CHASE_PACE_SOFT_MS = 1.1;
/** How many (soft-counted) men goal-side of him halve the danger. */
export const BREAK_CHASE_GOAL_SIDE_HALF = 1.8;
/** Chasers are weighed by their distance to him (m): e^(-d / this). */
export const BREAK_CHASE_REACH_M = 11;
/** At most this many of the men he has passed chase him (the rest recover their places). */
export const BREAK_CHASE_MAX_CHASERS = 2;
/** The chaser aims at his goal-side shoulder this far (m) ahead of his line, this far (s) on his run. */
export const BREAK_CHASE_SHOULDER_M = 1.4;
export const BREAK_CHASE_LEAD_SEC = 0.3;
/** The last man gives ground this far (m) in front of him far out ... this close at the box. */
export const BREAK_COVER_STAND_OFF_FAR_M = 6.5;
export const BREAK_COVER_STAND_OFF_NEAR_M = 3;

export interface BreakChaseFrame {
  /** 0..1 how much the break threatens the goal. */
  danger: number;
  carrierIdx: number;
  /** our slot -> 0..1 chase weight (the beaten men). */
  chase: Map<number, number>;
  /** our goal-side man nearest his line to goal (-1 none) and his 0..1 weight. */
  coverIdx: number;
  coverWeight: number;
  /** soft count of our men still goal-side of him. */
  goalSideCount: number;
}

const LINE_WEIGHT: Readonly<Record<PlayerAgentState['profile']['position'], number>> = {
  GK: 0,
  DF: 1,
  MF: 0.86,
  FW: 0.35,
};

/** 0.45..1 his will to run himself into the ground for it: legs, defending, strength, what is left in the tank. */
export function resolveBreakChaseWill(agent: PlayerAgentState): number {
  const a = agent.profile.attrs;
  const engine = (a.def ?? 55) * 0.4 + (a.phy ?? 65) * 0.3 + (a.pac ?? 65) * 0.3;
  const will = 1 / (1 + Math.exp(-(engine - 60) / 8));
  const tank = clamp(0.55 + (agent.staminaPct - 25) / 110, 0.55, 1);
  return clamp((0.55 + 0.45 * will) * tank, 0.3, 1);
}

/** The carrier's pace toward the goal the defending side protects (m/s; + toward it). */
function forwardPaceMs(carrier: PlayerAgentState, defendingIsHome: boolean): number {
  // the attacking side runs toward x = 0 when the home side defends, toward x = 1 otherwise
  return carrier.vx * (defendingIsHome ? -1 : 1) * PITCH_LENGTH_M;
}

/**
 * The break the defending side (`isHome`) faces this tick, or null when the other side does not have the
 * ball on a live run (or a scripted Director highlight owns the moment).
 */
export function resolveBreakChaseFrame(
  state: PitchSimState,
  isHome: boolean,
  agents: readonly PlayerAgentState[],
  oppAgents: readonly PlayerAgentState[],
): BreakChaseFrame | null {
  const b = state.ball;
  if (state.restart || b.ownerIdx === null || b.ownerIdx === 0 || b.ownerTeamIsHome !== !isHome) return null;
  if (state.director && !state.director.live) return null;
  const carrier = oppAgents[b.ownerIdx];
  if (!carrier || carrier.sentOff) return null;
  const atkDepth = getAttackDepth(!isHome, carrier.x);
  const dz = smoothstep01((atkDepth - BREAK_CHASE_FROM_DEPTH) / BREAK_CHASE_DEPTH_SPAN);
  if (dz <= 0) return null;
  const sp = 1 / (1 + Math.exp(-(forwardPaceMs(carrier, isHome) - BREAK_CHASE_PACE_MID_MS) / BREAK_CHASE_PACE_SOFT_MS));
  // soft count of the men still goal-side of him (a man wide of his line counts less)
  let goalSide = 0;
  for (let j = 1; j < agents.length; j += 1) {
    const a = agents[j];
    if (a.sentOff) continue;
    const ahead = getAttackDepth(!isHome, a.x) - atkDepth;
    if (ahead <= 0.008) continue;
    const dyM = (a.y - carrier.y) * PITCH_WIDTH_M;
    goalSide += Math.exp(-((dyM / 15) ** 2)) * smoothstep01((ahead - 0.008) / 0.02);
  }
  const gs = 1 / (1 + (goalSide / BREAK_CHASE_GOAL_SIDE_HALF) ** 2.2);
  const danger = dz * sp * gs;
  if (danger < 0.01) return null;

  // the men he is past or level with, weighed by how close they are, their line and their will
  const cand: { idx: number; w: number }[] = [];
  let coverIdx = -1;
  let coverLane = Infinity;
  const goalX = isHome ? 0 : 1;
  const gdx = (goalX - carrier.x) * PITCH_LENGTH_M;
  const gdy = (0.5 - carrier.y) * PITCH_WIDTH_M;
  const gLen = Math.max(1e-3, Math.hypot(gdx, gdy));
  for (let j = 1; j < agents.length; j += 1) {
    const a = agents[j];
    if (a.sentOff) continue;
    const ahead = getAttackDepth(!isHome, a.x) - atkDepth;
    const dxM = (a.x - carrier.x) * PITCH_LENGTH_M;
    const dyM = (a.y - carrier.y) * PITCH_WIDTH_M;
    const distM = Math.hypot(dxM, dyM);
    if (ahead <= 0.008) {
      const w = danger * Math.exp(-distM / BREAK_CHASE_REACH_M) * LINE_WEIGHT[a.profile.position] * resolveBreakChaseWill(a);
      if (w > 0.005) cand.push({ idx: j, w });
    } else {
      // distance from his line to goal (m), for the men in front of him
      const along = (dxM * gdx + dyM * gdy) / gLen;
      if (along <= 0) continue;
      const lane = Math.abs(dxM * gdy - dyM * gdx) / gLen;
      if (lane < coverLane) {
        coverLane = lane;
        coverIdx = j;
      }
    }
  }
  cand.sort((p, q) => q.w - p.w);
  const chase = new Map<number, number>();
  for (let k = 0; k < Math.min(BREAK_CHASE_MAX_CHASERS, cand.length); k += 1) {
    chase.set(cand[k].idx, clamp(cand[k].w, 0, 1));
  }
  const coverWeight =
    coverIdx > 0 ? danger * Math.exp(-coverLane / 9) * resolveBreakChaseWill(agents[coverIdx]) : 0;
  return { danger, carrierIdx: b.ownerIdx, chase, coverIdx: coverWeight > 0.01 ? coverIdx : -1, coverWeight, goalSideCount: goalSide };
}

export interface BreakChaseSteer {
  x: number;
  y: number;
  sprintDemand: number;
  /** run with him (velocity matched) once on him */
  pursuitVel: SimVec2 | null;
  /** the last man turns and runs instead of a backpedal jockey */
  noJockey: boolean;
  role: 'chase' | 'cover' | null;
}

/**
 * The target a defender takes in the break (blended into the one he had by his weight), or the one he had.
 */
export function applyBreakChaseToDefender(params: {
  frame: BreakChaseFrame | null;
  isHome: boolean;
  idx: number;
  agent: PlayerAgentState;
  carrier: PlayerAgentState | null;
  targetX: number;
  targetY: number;
  sprintDemand: number;
}): BreakChaseSteer {
  const { frame, isHome, idx, agent, carrier } = params;
  const keep: BreakChaseSteer = {
    x: params.targetX,
    y: params.targetY,
    sprintDemand: params.sprintDemand,
    pursuitVel: null,
    noJockey: false,
    role: null,
  };
  if (!frame || !carrier || idx === 0) return keep;
  const goalX = isHome ? 0 : 1;
  const gdx = (goalX - carrier.x) * PITCH_LENGTH_M;
  const gdy = (0.5 - carrier.y) * PITCH_WIDTH_M;
  const gLen = Math.max(1e-3, Math.hypot(gdx, gdy));
  const ux = gdx / gLen;
  const uy = gdy / gLen;
  const chaseW = frame.chase.get(idx);
  if (chaseW !== undefined && chaseW > 0) {
    // his goal-side shoulder a beat ahead on his run
    const leadX = carrier.x + carrier.vx * BREAK_CHASE_LEAD_SEC;
    const leadY = carrier.y + carrier.vy * BREAK_CHASE_LEAD_SEC;
    const px = clamp(leadX + (ux * BREAK_CHASE_SHOULDER_M) / PITCH_LENGTH_M, 0.02, 0.98);
    const py = clamp(leadY + (uy * BREAK_CHASE_SHOULDER_M) / PITCH_WIDTH_M, 0.04, 0.96);
    const blend = clamp(chaseW * 1.8, 0, 1);
    const distM = Math.hypot((agent.x - carrier.x) * PITCH_LENGTH_M, (agent.y - carrier.y) * PITCH_WIDTH_M);
    return {
      x: lerp(params.targetX, px, blend),
      y: lerp(params.targetY, py, blend),
      sprintDemand: Math.max(params.sprintDemand, lerp(params.sprintDemand, 1, clamp(chaseW * 2.2, 0, 1))),
      // on him: run with him (the arrive brake would park him a stride behind)
      pursuitVel: distM < 5 ? { x: carrier.vx, y: carrier.vy } : null,
      noJockey: true,
      role: 'chase',
    };
  }
  if (idx === frame.coverIdx && frame.coverWeight > 0) {
    const atkDepth = getAttackDepth(!isHome, carrier.x);
    const nearBox = smoothstep01((atkDepth - 0.62) / 0.22);
    const standM = lerp(BREAK_COVER_STAND_OFF_FAR_M, BREAK_COVER_STAND_OFF_NEAR_M, nearBox);
    const leadX = carrier.x + carrier.vx * BREAK_CHASE_LEAD_SEC;
    const leadY = carrier.y + carrier.vy * BREAK_CHASE_LEAD_SEC;
    const px = clamp(leadX + (ux * standM) / PITCH_LENGTH_M, 0.02, 0.98);
    const py = clamp(leadY + (uy * standM) / PITCH_WIDTH_M, 0.04, 0.96);
    const w = clamp(frame.coverWeight * 1.6, 0, 1);
    return {
      x: lerp(params.targetX, px, w),
      y: lerp(params.targetY, py, w),
      sprintDemand: Math.max(params.sprintDemand, lerp(params.sprintDemand, 1, clamp(frame.coverWeight * 2, 0, 1))),
      pursuitVel: { x: carrier.vx, y: carrier.vy },
      // far out and quick he turns and runs; close in he squares up to block
      noJockey: frame.coverWeight > 0.25 && nearBox < 0.6,
      role: 'cover',
    };
  }
  return keep;
}
