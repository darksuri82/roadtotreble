import type {
  PlayerAgentState,
  RelationalRoleId,
  RelationalSlotAssignment,
  SimVec2,
  TeamRelationalPlanCache,
} from './pitchSimTypes';
import { RELATIONAL_ROLE_IDS } from './pitchSimTypes';
import { pointToSegmentDistance } from './pitchSkillBallPhysics';
import { resolveAgentFootballIq } from './pitchTacticalParams';

// ============================================================================
// v12.40 Relational spatial intelligence
// Off-ball players read the ball carrier, their team-mates and the opposing block together, and
// take complementary roles instead of each one only following his own formation anchor.
// Pure functions of the pitch state (no RNG), refreshed every RELATIONAL_REFRESH_TICKS.
// ============================================================================

/** A team-mate counts as an open pass option at or above this lane safety ... */
export const OPEN_LANE_SAFETY_MIN = 0.56;
/** ... and with at least this much room around him on arrival. */
export const OPEN_ARRIVAL_CLEARANCE_MIN = 0.36;
/** The carrier is under pressure with a defender this close ... */
export const CARRIER_PRESS_DIST = 0.055;
/** ... or with two defenders inside this radius. */
export const CARRIER_SWARM_RADIUS = 0.09;
/** The relief man checks in to this distance band from the carrier. */
export const RELIEF_RADII = [0.11, 0.14, 0.17] as const;
/** v12.40: the bounce-role passer offers the return within this distance band of the carrier */
export const BOUNCE_WALL_MIN_DIST = 0.055;
export const BOUNCE_WALL_MAX_DIST = 0.44;
export const BOUNCE_WALL_RADII = [0.12, 0.16, 0.2] as const;
export const BOUNCE_WALL_STRENGTH = 0.85;
/** Angles (rad) tried around the team-mate's own bearing when he looks for an open angle. */
/** (He stays on his own side of the carrier: coming round the back crosses the other lanes.) */
const OPEN_ANGLE_OFFSETS: readonly number[] = [0, -0.35, 0.35, -0.7, 0.7, -1.05, 1.05];
/** The pinning team-mate keeps at least this far from the relief spot. */
export const STRETCH_MIN_SEPARATION = 0.14;
/** 1v1 isolation: exactly one defender inside this radius of the carrier. */
export const ISO_DEFENDER_RADIUS = 0.1;
/** Team-mates inside this radius of an isolated dribbler clear out of his space. */
export const ISO_CLEAR_RADIUS = 0.13;
/** A cleared-out team-mate ends at least this far from the dribbler. */
export const ISO_CLEAR_MIN_DIST = 0.17;
export const ISO_DRIBBLE_MIN = 76;
/** Take-on score bonus for a dribbler whose 1v1 space his team-mates have cleared. */
export const ISO_CLEARED_TAKE_ON_BONUS = 0.08;
/** A presser this far off his zone leaves a gap behind him that a neighbour covers. */
export const VACATED_GAP_MIN_DISPLACEMENT = 0.06;
/** Gap cover runs while the ball is in our half / just beyond it (depth from our goal). */
export const VACATED_GAP_MAX_BALL_DEPTH = 0.58;
/** An attacker with no defender inside this distance is a free man. */
export const FREE_MAN_MARK_DIST = 0.08;
/** Defensive-third depth (from our goal) where crossing runners are handed over 1:1. */
export const HANDOFF_ZONE_DEPTH = 0.34;
/** The plan is re-read about every 0.2s (60 ticks/s). */
export const RELATIONAL_REFRESH_TICKS = 12;
/** A collaboration weight of 0 would react this many ticks late (weight 1 = at once). */
export const RELATIONAL_MAX_LATENCY_TICKS = 26;

const HANDOFF_MAX_COST = 0.36;
/** v12.85 box marking: the ball within this depth of our goal line (about 31 m) ... */
export const BOX_MARK_BALL_DEPTH = 0.3;
/** ... out wide (the cross on: |y - 0.5| from this) ... */
export const BOX_MARK_BALL_WIDE = 0.16;
/** ... a man in our box (16.5 m deep, 40 m wide) is picked up ... */
export const BOX_MARK_ZONE_DEPTH = 0.157;
export const BOX_MARK_ZONE_HALF_W = 0.3;
/** ... by a marker no further than this from him (normalized, about 15 - 20 m) */
export const BOX_MARK_MAX_COST = 0.2;
/** a midfielder or forward tracking back is the last choice for a box runner */
const BOX_MARK_NON_MARKER_COST = 0.05;
const HANDOFF_UNMATCHED_PENALTY = 0.5;

// ----------------------------------------------------------------------------
// IQ link
// ----------------------------------------------------------------------------

/** iqNorm = (football IQ - 40) / 59, clamped to 0..1. */
export function resolveRelationalIqNorm(iq: number): number {
  return clamp((iq - 40) / 59, 0, 1);
}

/**
 * Collaboration weight from IQ (piecewise on iqNorm): IQ 50 -> 0.42, 70 -> 0.65, 85 -> 0.85,
 * 99 -> 1.0. A high-IQ player reads a team-mate's problem quickly and goes all the way to the
 * right spot; a raw one gets there late and only part of the way.
 */
export function resolveRelationalCollabWeight(iq: number): number {
  const n = resolveRelationalIqNorm(iq);
  const n50 = 10 / 59;
  const n70 = 30 / 59;
  const n85 = 45 / 59;
  if (n <= n50) return clamp(0.42 - (n50 - n) * 0.35, 0.36, 0.42);
  if (n <= n70) return 0.42 + ((n - n50) / (n70 - n50)) * 0.23;
  if (n <= n85) return 0.65 + ((n - n70) / (n85 - n70)) * 0.2;
  return 0.85 + ((n - n85) / (1 - n85)) * 0.15;
}

function agentCollabWeight(agent: PlayerAgentState): number {
  return resolveRelationalCollabWeight(resolveAgentFootballIq(agent.profile));
}

// ----------------------------------------------------------------------------
// Geometry helpers (same lane/clearance reading as the support-spot search)
// ----------------------------------------------------------------------------

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function dist(a: SimVec2, b: SimVec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clampToPitch(p: SimVec2): SimVec2 {
  return { x: clamp(p.x, 0.05, 0.95), y: clamp(p.y, 0.06, 0.94) };
}

/** Lane safety 0..1 of a ground pass from -> to against the interceptors (index 0 = keeper, skipped). */
export function relationalLaneSafety(
  from: SimVec2,
  to: SimVec2,
  interceptors: readonly PlayerAgentState[],
  lineDiscipline: number,
): number {
  if (dist(from, to) < 0.025) return 0.95;
  let minSafety = 1;
  for (let i = 1; i < interceptors.length; i += 1) {
    const d = interceptors[i];
    const { dist: segDist, proj } = pointToSegmentDistance(d.x, d.y, from.x, from.y, to.x, to.y);
    if (proj < 0.08 || proj > 0.96) continue;
    const defFactor = clamp((d.profile.attrs.def - 60) / 38, 0, 1);
    const r = (0.042 + defFactor * 0.022 + lineDiscipline * 0.014) * (0.82 + 0.32 * proj);
    const safety = clamp((segDist - r * 0.45) / (r * 1.15), 0, 1);
    if (safety < minSafety) minSafety = safety;
  }
  return minSafety;
}

/** Room 0..1 around a spot (nearest outfield opponent). */
export function relationalSpotClearance(spot: SimVec2, opponents: readonly PlayerAgentState[]): number {
  let minDist = 1;
  for (let i = 1; i < opponents.length; i += 1) {
    const d = Math.hypot(opponents[i].x - spot.x, opponents[i].y - spot.y);
    if (d < minDist) minDist = d;
  }
  return clamp((minDist - 0.03) / 0.14, 0, 1);
}

function countWithin(p: SimVec2, others: readonly PlayerAgentState[], radius: number): number {
  let n = 0;
  for (let i = 1; i < others.length; i += 1) {
    if (Math.hypot(others[i].x - p.x, others[i].y - p.y) <= radius) n += 1;
  }
  return n;
}

function nearestIdx(p: SimVec2, others: readonly PlayerAgentState[], skipKeeper = true): { idx: number; d: number } {
  let idx = -1;
  let best = 999;
  for (let i = skipKeeper ? 1 : 0; i < others.length; i += 1) {
    const d = Math.hypot(others[i].x - p.x, others[i].y - p.y);
    if (d < best) {
      best = d;
      idx = i;
    }
  }
  return { idx, d: best };
}

function assignment(
  role: RelationalRoleId,
  agent: PlayerAgentState,
  target: SimVec2,
  strength: number,
  refIdx = -1,
): RelationalSlotAssignment {
  const p = clampToPitch(target);
  return { role, x: p.x, y: p.y, refIdx, strength, weight: agentCollabWeight(agent), sinceTick: 0 };
}

const MIDFIELD_SUBS = new Set(['CDM', 'CM', 'CAM', 'LM', 'RM']);
const FORWARD_SUBS = new Set(['ST', 'CF', 'LW', 'RW', 'CAM']);
const POCKET_RUNNER_SUBS = new Set(['CM', 'CAM', 'LM', 'RM', 'LW', 'RW']);
const MARKER_SUBS = new Set(['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM']);
const WIDE_SUBS = new Set(['LW', 'RW', 'LM', 'RM', 'LB', 'RB', 'LWB', 'RWB']);

/**
 * Best open angle around the carrier for a team-mate coming to him: rings of the given radii,
 * angles around the team-mate's own bearing; scored on lane safety (outside every cover shadow),
 * room on arrival, a little forwardness and the travel it costs him.
 */
function findOpenAngleSpot(params: {
  carrier: SimVec2;
  mate: SimVec2;
  radii: readonly number[];
  opponents: readonly PlayerAgentState[];
  lineDiscipline: number;
  dir: number;
  travelCost: number;
}): { spot: SimVec2; lane: number } {
  const { carrier, mate, radii, opponents, lineDiscipline, dir, travelCost } = params;
  const baseAngle = Math.atan2(mate.y - carrier.y, mate.x - carrier.x);
  let best: SimVec2 = clampToPitch(mate);
  let bestLane = 0;
  let bestScore = -999;
  for (const r of radii) {
    for (const off of OPEN_ANGLE_OFFSETS) {
      const a = baseAngle + off;
      const cand = clampToPitch({ x: carrier.x + Math.cos(a) * r, y: carrier.y + Math.sin(a) * r });
      const lane = relationalLaneSafety(carrier, cand, opponents, lineDiscipline);
      const room = relationalSpotClearance(cand, opponents);
      const fwd = ((cand.x - carrier.x) * dir) / r;
      const score =
        lane * 1.0 +
        room * 0.55 +
        fwd * 0.12 -
        Math.abs(off) * 0.035 -
        dist(cand, mate) * travelCost +
        (lane >= OPEN_LANE_SAFETY_MIN ? 0.2 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = cand;
        bestLane = lane;
      }
    }
  }
  return { spot: best, lane: bestLane };
}

// ----------------------------------------------------------------------------
// Attacking plan
// ----------------------------------------------------------------------------

export interface AttackingRelationalInput {
  agents: readonly PlayerAgentState[];
  opponents: readonly PlayerAgentState[];
  carrierIdx: number;
  isHome: boolean;
  /** The opposing back line x (last outfield defender). */
  oppBacklineX: number;
  /** The defending side's line discipline (pass-lane interceptor reach). */
  defLineDiscipline: number;
  /** Slots that already run a scripted pattern (never given a relational role). */
  excluded?: ReadonlySet<number>;
  /**
   * The team-mate who just passed to the carrier when he plays a bounce role (regista / free 10 /
   * target man): he offers the A -> B -> A return at an open angle before anyone else moves.
   */
  bounceIdx?: number;
}

export interface AttackingRelationalPlan {
  carrierIdx: number;
  openPassOptionCount: number;
  carrierPressed: boolean;
  isoActive: boolean;
  defendersNearCarrier: number;
  openLaneBySlot: boolean[];
  assignments: (RelationalSlotAssignment | null)[];
}

function isIsoDribbler(carrier: PlayerAgentState): boolean {
  const p = carrier.profile;
  return (
    p.attrs.dri >= ISO_DRIBBLE_MIN ||
    p.playstyles.includes('inverted_winger') ||
    p.playstyles.includes('classic_winger') ||
    p.focalMode === 'iso_crack' ||
    carrier.carrierPhase === 'engage_1v1'
  );
}

export function computeAttackingRelationalPlan(input: AttackingRelationalInput): AttackingRelationalPlan {
  const { agents, opponents, carrierIdx, isHome, oppBacklineX, defLineDiscipline, excluded, bounceIdx } = input;
  const dir = isHome ? 1 : -1;
  const depth = (x: number) => (isHome ? x : 1 - x);
  const atX = (d: number) => (isHome ? d : 1 - d);
  const carrier = agents[carrierIdx];
  const cDepth = depth(carrier.x);
  const backDepth = depth(oppBacklineX);
  const onsideDepth = Math.max(cDepth, backDepth - 0.01);
  const assignments: (RelationalSlotAssignment | null)[] = agents.map(() => null);
  const isFree = (i: number) =>
    i !== 0 && i !== carrierIdx && !(excluded?.has(i) ?? false) && assignments[i] === null;

  // 1) The carrier's real passing options and the pressure on him
  const openLaneBySlot: boolean[] = agents.map(() => false);
  let openPassOptionCount = 0;
  for (let j = 0; j < agents.length; j += 1) {
    if (j === carrierIdx) continue;
    const mate = agents[j];
    const lane = relationalLaneSafety(carrier, mate, opponents, defLineDiscipline);
    const room = relationalSpotClearance(mate, opponents);
    if (lane >= OPEN_LANE_SAFETY_MIN && room >= OPEN_ARRIVAL_CLEARANCE_MIN) {
      openLaneBySlot[j] = true;
      openPassOptionCount += 1;
    }
  }
  const nearestDef = nearestIdx(carrier, opponents);
  const carrierPressed =
    nearestDef.d <= CARRIER_PRESS_DIST || countWithin(carrier, opponents, CARRIER_SWARM_RADIUS) >= 2;
  const defendersNearCarrier = countWithin(carrier, opponents, ISO_DEFENDER_RADIUS);
  const isoActive =
    defendersNearCarrier === 1 &&
    Math.abs(carrier.y - 0.5) >= 0.12 &&
    cDepth >= 0.3 &&
    isIsoDribbler(carrier);
  const ballSide = carrier.y >= 0.5 ? 1 : -1;

  // 2) 1v1 isolation: team-mates near the dribbler clear his space and take their markers along
  if (isoActive) {
    for (let j = 1; j < agents.length; j += 1) {
      if (!isFree(j)) continue;
      const mate = agents[j];
      if (dist(mate, carrier) > ISO_CLEAR_RADIUS) continue;
      let target: SimVec2 =
        cDepth >= 0.58
          ? { x: atX(0.86), y: 0.5 - ballSide * 0.11 } // far post, ready for the cut-back / cross
          : { x: atX(clamp(cDepth + 0.05, 0.2, Math.min(0.8, backDepth - 0.02))), y: carrier.y - ballSide * 0.22 };
      const away = dist(target, carrier);
      if (away < ISO_CLEAR_MIN_DIST) {
        const ux = (target.x - carrier.x) / (away || 1);
        const uy = (target.y - carrier.y) / (away || 1);
        target = { x: carrier.x + ux * ISO_CLEAR_MIN_DIST, y: carrier.y + uy * ISO_CLEAR_MIN_DIST };
      }
      assignments[j] = assignment('clear_for_iso', mate, target, 0.9, nearestIdx(mate, opponents).idx);
    }
  }

  // 2b) The bounce wall: the regista / free 10 / target man who just played the ball in steps
  //     to an open angle for the return instead of drifting into a cover shadow
  if (
    !isoActive &&
    bounceIdx !== undefined &&
    bounceIdx > 0 &&
    bounceIdx < agents.length &&
    isFree(bounceIdx)
  ) {
    const wall = agents[bounceIdx];
    const d = dist(wall, carrier);
    if (d >= BOUNCE_WALL_MIN_DIST && d <= BOUNCE_WALL_MAX_DIST) {
      const spot = findOpenAngleSpot({
        carrier,
        mate: wall,
        radii: BOUNCE_WALL_RADII,
        opponents,
        lineDiscipline: defLineDiscipline,
        dir,
        travelCost: 0.55,
      });
      assignments[bounceIdx] = assignment('relief_check_to_ball', wall, spot.spot, BOUNCE_WALL_STRENGTH);
    }
  }

  // 3) Few exits or a pressed carrier: one man checks in outside the cover shadows, the next
  //    one pins his marker away from that new lane (never both coming short)
  let reliefSpot: SimVec2 | null = null;
  if (!isoActive && (openPassOptionCount <= 1 || carrierPressed)) {
    let bestIdx = -1;
    let bestScore = -999;
    for (let j = 1; j < agents.length; j += 1) {
      if (!isFree(j)) continue;
      const mate = agents[j];
      const d = dist(mate, carrier);
      if (d < 0.04 || d > 0.36) continue;
      const sub = mate.profile.subPosition;
      const score =
        -Math.abs(d - 0.15) * 2.2 +
        (MIDFIELD_SUBS.has(sub) ? 0.25 : sub === 'CB' && cDepth < 0.35 ? 0.06 : sub === 'ST' ? -0.05 : 0.1) +
        ((carrier.x - mate.x) * dir >= -0.02 ? 0.05 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0) {
      const relief = findOpenAngleSpot({
        carrier,
        mate: agents[bestIdx],
        radii: RELIEF_RADII,
        opponents,
        lineDiscipline: defLineDiscipline,
        dir,
        travelCost: 0.55,
      });
      reliefSpot = relief.spot;
      assignments[bestIdx] = assignment('relief_check_to_ball', agents[bestIdx], relief.spot, 0.92);

      // The pinning team-mate: the free man closest to the relief spot (the one who would crowd it)
      let pinIdx = -1;
      let pinD = 999;
      for (let j = 1; j < agents.length; j += 1) {
        if (!isFree(j)) continue;
        if (dist(agents[j], carrier) > 0.42) continue;
        const d = dist(agents[j], relief.spot);
        if (d < pinD) {
          pinD = d;
          pinIdx = j;
        }
      }
      if (pinIdx >= 0) {
        const mate = agents[pinIdx];
        let ax = mate.x - relief.spot.x;
        let ay = mate.y - relief.spot.y;
        let al = Math.hypot(ax, ay);
        if (al < 1e-4) {
          ax = 0;
          ay = mate.y >= 0.5 ? 1 : -1;
          al = 1;
        }
        // Outwards and deeper (towards the opposing goal) with his marker in tow
        let target: SimVec2 = {
          x: mate.x + (ax / al) * 0.09 + dir * 0.04,
          y: mate.y + (ay / al) * 0.09,
        };
        if (depth(target.x) > onsideDepth) target.x = atX(onsideDepth);
        const sep = dist(target, relief.spot);
        if (sep < STRETCH_MIN_SEPARATION) {
          const k = STRETCH_MIN_SEPARATION / (sep || 1);
          target = {
            x: relief.spot.x + (target.x - relief.spot.x) * k,
            y: relief.spot.y + (target.y - relief.spot.y) * k,
          };
        }
        // Keep off the new carrier -> relief lane
        const onLane = pointToSegmentDistance(target.x, target.y, carrier.x, carrier.y, relief.spot.x, relief.spot.y);
        if (onLane.proj > 0.05 && onLane.proj < 0.95 && onLane.dist < 0.06) {
          const nx = -(relief.spot.y - carrier.y);
          const ny = relief.spot.x - carrier.x;
          const nl = Math.hypot(nx, ny) || 1;
          const s = (mate.x - carrier.x) * nx + (mate.y - carrier.y) * ny >= 0 ? 1 : -1;
          target = { x: target.x + (nx / nl) * 0.06 * s, y: target.y + (ny / nl) * 0.06 * s };
        }
        assignments[pinIdx] = assignment('stretch_pin_away', mate, target, 0.85, nearestIdx(mate, opponents).idx);
      }
    }
  }

  // 4) Complementary slots so the men around the ball never all do the same thing
  // 4a) Near outlets (1-2 including the relief man)
  const outletsWanted = Math.max(0, (openPassOptionCount >= 2 ? 1 : 2) - (reliefSpot ? 1 : 0));
  const outletCands: { idx: number; d: number }[] = [];
  for (let j = 1; j < agents.length; j += 1) {
    if (!isFree(j)) continue;
    const d = dist(agents[j], carrier);
    if (d <= 0.3 && !FORWARD_SUBS.has(agents[j].profile.subPosition)) outletCands.push({ idx: j, d });
  }
  outletCands.sort((a, b) => a.d - b.d || a.idx - b.idx);
  for (let k = 0; k < Math.min(outletsWanted, outletCands.length); k += 1) {
    const j = outletCands[k].idx;
    const spot = findOpenAngleSpot({
      carrier,
      mate: agents[j],
      radii: [0.15, 0.19, 0.23],
      opponents,
      lineDiscipline: defLineDiscipline,
      dir,
      travelCost: 0.9,
    }).spot;
    if (reliefSpot && dist(spot, reliefSpot) < 0.1) continue;
    assignments[j] = assignment('support_outlet', agents[j], spot, 0.42);
  }

  // 4b) Depth: 1-2 most advanced men pin the back line (onside) and push it back
  const depthCands: { idx: number; d: number }[] = [];
  for (let j = 1; j < agents.length; j += 1) {
    if (!isFree(j)) continue;
    const a = agents[j];
    const d = depth(a.x);
    if (d < cDepth + 0.04) continue;
    if (!(FORWARD_SUBS.has(a.profile.subPosition) || a.profile.runBehindBias > 0.5)) continue;
    depthCands.push({ idx: j, d });
  }
  depthCands.sort((a, b) => b.d - a.d || a.idx - b.idx);
  const depthTargets: SimVec2[] = [];
  const pinners: PlayerAgentState[] = [];
  for (let k = 0; k < Math.min(2, depthCands.length); k += 1) {
    const a = agents[depthCands[k].idx];
    let ty = clamp(a.y, 0.18, 0.82);
    for (const other of depthTargets) {
      if (Math.abs(other.y - ty) < 0.16) ty = clamp(other.y + (ty >= other.y ? 0.16 : -0.16), 0.14, 0.86);
    }
    const t = { x: atX(Math.min(backDepth - 0.012, 0.9)), y: ty };
    depthTargets.push(t);
    pinners.push(a);
    assignments[depthCands[k].idx] = assignment('depth_stretch', a, t, 0.4, nearestIdx(a, opponents).idx);
  }

  // 4c) Pinned centre-backs free the central pocket in front of them: a mezzala / winger attacks it
  const pinsCentre = pinners.some((p) => Math.abs(p.y - 0.5) <= 0.14 && Math.abs(depth(p.x) - backDepth) <= 0.05);
  const strikerDrifted = pinners.some(
    (p) => Math.abs(p.y - 0.5) > 0.14 && Math.abs(p.y - 0.5) <= 0.3 && depth(p.x) >= backDepth - 0.06,
  );
  if (pinsCentre || strikerDrifted) {
    const drift = pinners.find((p) => Math.abs(p.y - 0.5) > 0.14);
    const pocket: SimVec2 = {
      x: atX(clamp(backDepth - 0.075, 0.3, 0.8)),
      y: 0.5 + (strikerDrifted && drift ? -(drift.y >= 0.5 ? 1 : -1) * 0.04 : 0),
    };
    const pocketDepth = depth(pocket.x);
    if (
      pocketDepth >= cDepth - 0.05 &&
      relationalSpotClearance(pocket, opponents) >= OPEN_ARRIVAL_CLEARANCE_MIN
    ) {
      let runIdx = -1;
      let runD = 999;
      for (let j = 1; j < agents.length; j += 1) {
        if (!isFree(j)) continue;
        if (!POCKET_RUNNER_SUBS.has(agents[j].profile.subPosition)) continue;
        const d = dist(agents[j], pocket);
        if (d < runD && d <= 0.3) {
          runD = d;
          runIdx = j;
        }
      }
      if (runIdx >= 0) assignments[runIdx] = assignment('central_pocket_run', agents[runIdx], pocket, 0.6);
    }
  }

  // 4d) Width: the widest free man on each flank holds the touchline
  for (const flank of [-1, 1]) {
    let wIdx = -1;
    let wAbs = 0.2;
    for (let j = 1; j < agents.length; j += 1) {
      if (!isFree(j)) continue;
      const a = agents[j];
      if ((a.y >= 0.5 ? 1 : -1) !== flank) continue;
      if (!WIDE_SUBS.has(a.profile.subPosition)) continue;
      const ab = Math.abs(a.y - 0.5);
      if (ab > wAbs) {
        wAbs = ab;
        wIdx = j;
      }
    }
    if (wIdx >= 0) {
      const a = agents[wIdx];
      const tDepth = clamp(depth(a.x), Math.max(0.2, cDepth - 0.06), Math.max(0.24, backDepth - 0.03));
      assignments[wIdx] = assignment('width_stretch', a, { x: atX(tDepth), y: 0.5 + flank * 0.37 }, 0.3);
    }
  }

  // 4e) Weak-side balance: one man on the far side waits for the switch / the far post
  let bIdx = -1;
  let bGap = 0;
  for (let j = 1; j < agents.length; j += 1) {
    if (!isFree(j)) continue;
    const a = agents[j];
    if ((a.y >= 0.5 ? 1 : -1) === ballSide) continue;
    if (a.profile.subPosition === 'CB') continue;
    const g = Math.abs(a.y - carrier.y);
    if (g > bGap) {
      bGap = g;
      bIdx = j;
    }
  }
  if (bIdx >= 0) {
    const target: SimVec2 =
      cDepth >= 0.6
        ? { x: atX(0.83), y: 0.5 - ballSide * 0.13 }
        : { x: atX(clamp(cDepth + 0.1, 0.3, Math.max(0.32, backDepth - 0.05))), y: 0.5 - ballSide * 0.2 };
    assignments[bIdx] = assignment('weak_side_balance', agents[bIdx], target, 0.32);
  }

  return {
    carrierIdx,
    openPassOptionCount,
    carrierPressed,
    isoActive,
    defendersNearCarrier,
    openLaneBySlot,
    assignments,
  };
}

// ----------------------------------------------------------------------------
// Defensive plan
// ----------------------------------------------------------------------------

export interface DefensiveRelationalInput {
  /** The defending team (index 0 = keeper). */
  agents: readonly PlayerAgentState[];
  /** The attacking team. */
  opponents: readonly PlayerAgentState[];
  /** The defending team's side. */
  isHome: boolean;
  /** The defending team's zone anchors this tick. */
  anchors: readonly SimVec2[];
  ball: SimVec2;
  /** The attacking carrier's index, -1 when the ball is loose / travelling. */
  oppCarrierIdx: number;
  /** Team-mates who left their zone to press (primary first). */
  presserIdxs: readonly number[];
  /** Slots busy with another job (pressers, cover, man-marker...). */
  excluded?: ReadonlySet<number>;
  lineDiscipline: number;
}

export interface DefensiveRelationalPlan {
  vacatedGaps: SimVec2[];
  freeMenIdxs: number[];
  handoffPairs: { defIdx: number; oppIdx: number }[];
  assignments: (RelationalSlotAssignment | null)[];
}

/** Goal-side marking point of a runner: between him and our goal. */
export function goalSideMarkPoint(runner: SimVec2, isHome: boolean, offset = 0.024): SimVec2 {
  const ownGoal = { x: isHome ? 0.02 : 0.98, y: 0.5 };
  const d = dist(runner, ownGoal) || 1;
  return clampToPitch({
    x: runner.x + ((ownGoal.x - runner.x) / d) * offset,
    y: runner.y + ((ownGoal.y - runner.y) / d) * offset,
  });
}

/** Lane block point between the ball and a free man, a touch goal-side. */
export function dangerBlockPoint(focus: SimVec2, threat: SimVec2, isHome: boolean): SimVec2 {
  const p = { x: lerp(focus.x, threat.x, 0.78), y: lerp(focus.y, threat.y, 0.78) };
  return goalSideMarkPoint(p, isHome, 0.012);
}

/**
 * Exact minimum-cost 1:1 matching of markers to threats (bitmask DP; small sets only).
 * Returns pairs [markerListIndex, threatListIndex].
 */
export function solveMinCostMatching(cost: readonly (readonly number[])[], unmatchedPenalty: number): [number, number][] {
  const m = cost.length;
  const t = m > 0 ? cost[0].length : 0;
  if (m === 0 || t === 0) return [];
  const full = 1 << t;
  // dp[i][mask] = best cost using markers i.. with threats in mask already taken
  const dp: number[][] = [];
  const choice: number[][] = [];
  for (let i = 0; i <= m; i += 1) {
    dp.push(Array.from<number>({ length: full }).fill(0));
    choice.push(Array.from<number>({ length: full }).fill(-1));
  }
  for (let mask = 0; mask < full; mask += 1) {
    let taken = 0;
    for (let k = 0; k < t; k += 1) if (mask & (1 << k)) taken += 1;
    dp[m][mask] = (t - taken) * unmatchedPenalty;
  }
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let mask = 0; mask < full; mask += 1) {
      let best = dp[i + 1][mask];
      let pick = -1;
      for (let k = 0; k < t; k += 1) {
        if (mask & (1 << k)) continue;
        const v = cost[i][k] + dp[i + 1][mask | (1 << k)];
        if (v < best - 1e-9) {
          best = v;
          pick = k;
        }
      }
      dp[i][mask] = best;
      choice[i][mask] = pick;
    }
  }
  const pairs: [number, number][] = [];
  let mask = 0;
  for (let i = 0; i < m; i += 1) {
    const k = choice[i][mask];
    if (k >= 0) {
      pairs.push([i, k]);
      mask |= 1 << k;
    }
  }
  return pairs;
}

/**
 * Crossing runs: two runners in our third close together (<= CROSSOVER_PAIR_DIST) whose lateral
 * gap is closing (a winger cutting in while the full-back goes round him, or two forwards
 * swapping lanes). That is when two defenders tend to follow the same man.
 */
export const CROSSOVER_PAIR_DIST = 0.18;
export function detectCrossoverRun(runners: readonly PlayerAgentState[]): boolean {
  for (let a = 0; a < runners.length; a += 1) {
    for (let b = a + 1; b < runners.length; b += 1) {
      const ra = runners[a];
      const rb = runners[b];
      if (Math.hypot(ra.x - rb.x, ra.y - rb.y) > CROSSOVER_PAIR_DIST) continue;
      const closing = (ra.y - rb.y) * (ra.vy - rb.vy) < 0;
      if (closing || Math.abs(ra.y - rb.y) < 0.03) return true;
    }
  }
  return false;
}

export function computeDefensiveRelationalPlan(input: DefensiveRelationalInput): DefensiveRelationalPlan {
  const { agents, opponents, isHome, anchors, ball, oppCarrierIdx, presserIdxs, excluded, lineDiscipline } = input;
  const ownDepth = (x: number) => (isHome ? x : 1 - x);
  const towardOwnGoal = isHome ? -1 : 1;
  const assignments: (RelationalSlotAssignment | null)[] = agents.map(() => null);
  const presserSet = new Set(presserIdxs);
  const isFree = (i: number) =>
    i !== 0 && !presserSet.has(i) && !(excluded?.has(i) ?? false) && assignments[i] === null;
  const focus: SimVec2 =
    oppCarrierIdx >= 0 && oppCarrierIdx < opponents.length
      ? { x: opponents[oppCarrierIdx].x, y: opponents[oppCarrierIdx].y }
      : ball;

  // 1) Cover & balance: a presser who left his zone leaves a gap - the nearest neighbour squeezes
  //    into it and the next one slides across into the neighbour's slot
  const vacatedGaps: SimVec2[] = [];
  for (const p of ownDepth(focus.x) <= VACATED_GAP_MAX_BALL_DEPTH ? presserIdxs.slice(0, 2) : []) {
    if (p <= 0 || p >= agents.length) continue;
    const pr = agents[p];
    const home = anchors[p];
    if (!home || dist(pr, home) < VACATED_GAP_MIN_DISPLACEMENT) continue;
    // Only a gap he left BEHIND the ball (stepped up or out wide) is a through-ball channel
    const gap: SimVec2 = { x: home.x + towardOwnGoal * 0.015, y: home.y };
    const steppedOut = ownDepth(pr.x) - ownDepth(home.x) >= 0.02 || Math.abs(pr.y - home.y) >= 0.07;
    if (!steppedOut || ownDepth(gap.x) >= ownDepth(focus.x) - 0.02) continue;
    vacatedGaps.push(gap);
    const presserIsBackline = MARKER_SUBS.has(pr.profile.subPosition) && pr.profile.subPosition !== 'CDM';
    const cands: { idx: number; d: number }[] = [];
    for (let j = 1; j < agents.length; j += 1) {
      if (!isFree(j) || !anchors[j]) continue;
      const raw = dist(anchors[j], gap);
      // v12.41.0: a covering stopper reads the gap first (his job is the man behind the step-up)
      const d = agents[j].profile.assignedRole === 'covering_stopper' ? raw * 0.6 : raw;
      if (raw <= 0.3) cands.push({ idx: j, d });
    }
    cands.sort((a, b) => a.d - b.d || a.idx - b.idx);
    if (cands.length === 0) continue;
    const first = cands[0].idx;
    const isCoveringStopper = agents[first].profile.assignedRole === 'covering_stopper';
    // ...one tempo behind on the diagonal: goal-side of the gap, cutting the ball in behind
    const firstTarget = isCoveringStopper
      ? {
          x: lerp(anchors[first].x, gap.x + towardOwnGoal * 0.03, 0.6),
          y: lerp(anchors[first].y, gap.y, 0.6),
        }
      : {
          x: lerp(anchors[first].x, gap.x, 0.5),
          y: lerp(anchors[first].y, gap.y, 0.5),
        };
    assignments[first] = assignment(
      'cover_vacated_gap',
      agents[first],
      firstTarget,
      isCoveringStopper ? 0.72 : 0.62,
    );
    // A back-line presser pulls the line across: the next man slides into the coverer's slot
    if (presserIsBackline && cands.length > 1 && cands[1].d <= 0.34) {
      const second = cands[1].idx;
      const slideTarget = {
        x: lerp(anchors[second].x, anchors[first].x, 0.42),
        y: lerp(anchors[second].y, anchors[first].y, 0.42),
      };
      assignments[second] = assignment('cover_vacated_gap', agents[second], slideTarget, 0.5);
    }
  }

  // 2) Crossing runs in our third: markers and runners matched 1:1 at minimum cost, so two
  //    defenders never chase the same man and leave the other one free
  const threats: number[] = [];
  for (let j = 1; j < opponents.length; j += 1) {
    if (j === oppCarrierIdx) continue;
    if (ownDepth(opponents[j].x) <= HANDOFF_ZONE_DEPTH) threats.push(j);
  }
  threats.sort((a, b) => ownDepth(opponents[a].x) - ownDepth(opponents[b].x) || a - b);
  const threatList = threats.slice(0, 5);
  const markers: number[] = [];
  for (let j = 1; j < agents.length; j += 1) {
    if (!isFree(j) || !anchors[j]) continue;
    const p = agents[j].profile;
    if (
      MARKER_SUBS.has(p.subPosition) ||
      p.assignedRole === 'covering_stopper' ||
      p.assignedRole === 'ball_winner_anchor'
    ) {
      markers.push(j);
    }
  }
  const markerList = markers.slice(0, 8);
  const handoffPairs: { defIdx: number; oppIdx: number }[] = [];
  const handledThreats = new Set<number>();
  const crossover = detectCrossoverRun(threatList.map((k) => opponents[k]));
  if (crossover && threatList.length >= 2 && markerList.length >= 2) {
    const cost = markerList.map((mIdx) =>
      threatList.map((tIdx) => {
        const t = opponents[tIdx];
        const c = dist(anchors[mIdx], t) + dist(agents[mIdx], t) * 0.35;
        return c <= HANDOFF_MAX_COST ? c : HANDOFF_UNMATCHED_PENALTY + 1;
      }),
    );
    for (const [mi, ti] of solveMinCostMatching(cost, HANDOFF_UNMATCHED_PENALTY)) {
      if (cost[mi][ti] > HANDOFF_MAX_COST) continue;
      const defIdx = markerList[mi];
      const oppIdx = threatList[ti];
      handoffPairs.push({ defIdx, oppIdx });
      handledThreats.add(oppIdx);
      assignments[defIdx] = assignment(
        'handoff_mark',
        agents[defIdx],
        goalSideMarkPoint(opponents[oppIdx], isHome),
        0.45,
        oppIdx,
      );
    }
  }

  // 2b) v12.85 men in our box with the ball out wide in our third (the cross on): each is picked up goal-side by a free
  //     marker, 1:1 at minimum cost (a runner left free in the box was the cheap goal). The back-line
  //     men and the holding midfielder go first; a man already tight on his runner keeps him.
  if (ownDepth(focus.x) <= BOX_MARK_BALL_DEPTH && Math.abs(focus.y - 0.5) >= BOX_MARK_BALL_WIDE) {
    const runners: number[] = [];
    for (let j = 1; j < opponents.length; j += 1) {
      if (j === oppCarrierIdx || handledThreats.has(j) || opponents[j].sentOff) continue;
      const o = opponents[j];
      if (ownDepth(o.x) <= BOX_MARK_ZONE_DEPTH && Math.abs(o.y - 0.5) <= BOX_MARK_ZONE_HALF_W) runners.push(j);
    }
    runners.sort((a, b) => ownDepth(opponents[a].x) - ownDepth(opponents[b].x) || a - b);
    const runnerList = runners.slice(0, 4);
    const boxMarkers: number[] = [];
    for (let j = 1; j < agents.length; j += 1) {
      if (isFree(j) && anchors[j] && !agents[j].sentOff && ownDepth(agents[j].x) <= BOX_MARK_ZONE_DEPTH + 0.14) boxMarkers.push(j);
    }
    const boxMarkerList = boxMarkers.slice(0, 7);
    if (runnerList.length > 0 && boxMarkerList.length > 0) {
      const cost = boxMarkerList.map((mIdx) =>
        runnerList.map((tIdx) => {
          const c =
            dist(agents[mIdx], opponents[tIdx]) + (MARKER_SUBS.has(agents[mIdx].profile.subPosition) ? 0 : BOX_MARK_NON_MARKER_COST);
          return c <= BOX_MARK_MAX_COST ? c : HANDOFF_UNMATCHED_PENALTY + 1;
        }),
      );
      for (const [mi, ti] of solveMinCostMatching(cost, HANDOFF_UNMATCHED_PENALTY)) {
        if (cost[mi][ti] > BOX_MARK_MAX_COST) continue;
        const defIdx = boxMarkerList[mi];
        const oppIdx = runnerList[ti];
        handoffPairs.push({ defIdx, oppIdx });
        handledThreats.add(oppIdx);
        assignments[defIdx] = assignment('handoff_mark', agents[defIdx], goalSideMarkPoint(opponents[oppIdx], isHome), 0.42, oppIdx);
      }
    }
  }

  // 3) Danger pockets: a free man in Zone 14, a half-space or at the far post with an open lane
  //    from the ball is screened by a defender who is idle away from the ball
  const dangers: { idx: number; prio: number }[] = [];
  for (let j = 1; j < opponents.length; j += 1) {
    if (j === oppCarrierIdx || handledThreats.has(j)) continue;
    const o = opponents[j];
    const od = ownDepth(o.x);
    const ay = Math.abs(o.y - 0.5);
    const zone14 = od >= 0.15 && od <= 0.32 && ay <= 0.13;
    const halfSpace = od >= 0.08 && od <= 0.3 && ay > 0.13 && ay <= 0.27;
    const farPost =
      od <= 0.13 &&
      ay <= 0.22 &&
      ((o.y >= 0.5 ? 1 : -1) !== (focus.y >= 0.5 ? 1 : -1) || Math.abs(o.y - focus.y) >= 0.16);
    if (!zone14 && !halfSpace && !farPost) continue;
    if (nearestIdx(o, agents).d <= FREE_MAN_MARK_DIST) continue;
    if (relationalLaneSafety(focus, o, agents, lineDiscipline) < 0.45) continue;
    dangers.push({ idx: j, prio: (zone14 ? 1 : farPost ? 0.95 : 0.85) * (1 - od) });
  }
  dangers.sort((a, b) => b.prio - a.prio || a.idx - b.idx);
  const freeMenIdxs = dangers.map((d) => d.idx);
  for (const dgr of dangers.slice(0, 2)) {
    const block = dangerBlockPoint(focus, opponents[dgr.idx], isHome);
    let best = -1;
    let bestCost = 0.34;
    for (let j = 1; j < agents.length; j += 1) {
      if (!isFree(j)) continue;
      const idleAway = dist(agents[j], focus) > 0.22 ? 0.06 : 0;
      const c = dist(agents[j], block) - idleAway;
      if (c < bestCost) {
        bestCost = c;
        best = j;
      }
    }
    if (best >= 0) {
      assignments[best] = assignment('protect_danger_pocket', agents[best], block, 0.72, dgr.idx);
    }
  }

  return { vacatedGaps, freeMenIdxs, handoffPairs, assignments };
}

// ----------------------------------------------------------------------------
// Cache, blend and telemetry
// ----------------------------------------------------------------------------

/** Keeps each slot's "since" tick while it keeps the same role (reaction latency ramps from it). */
export function buildRelationalCache(params: {
  prev: TeamRelationalPlanCache | null | undefined;
  phase: 'attack' | 'defense';
  ownerKey: number;
  tickIdx: number;
  assignments: readonly (RelationalSlotAssignment | null)[];
  openPassOptionCount?: number;
  carrierPressed?: boolean;
  isoActive?: boolean;
}): TeamRelationalPlanCache {
  const { prev, phase, ownerKey, tickIdx } = params;
  const samePhase = prev && prev.phase === phase;
  const assignments = params.assignments.map((a, i) => {
    if (!a) return null;
    const old = samePhase ? prev.assignments[i] : null;
    return { ...a, sinceTick: old && old.role === a.role ? old.sinceTick : tickIdx };
  });
  return {
    phase,
    ownerKey,
    computedTick: tickIdx,
    assignments,
    openPassOptionCount: params.openPassOptionCount ?? 0,
    carrierPressed: params.carrierPressed ?? false,
    isoActive: params.isoActive ?? false,
  };
}

export function shouldRefreshRelationalCache(
  prev: TeamRelationalPlanCache | null | undefined,
  phase: 'attack' | 'defense',
  ownerKey: number,
  tickIdx: number,
): boolean {
  return (
    !prev ||
    prev.phase !== phase ||
    prev.ownerKey !== ownerKey ||
    tickIdx < prev.computedTick ||
    tickIdx - prev.computedTick >= RELATIONAL_REFRESH_TICKS
  );
}

/** Complementary slots shape the support spot; the others (relief / pin / iso clear) steer directly. */
export function isComplementaryRelationalRole(role: RelationalRoleId): boolean {
  return (
    role === 'support_outlet' ||
    role === 'depth_stretch' ||
    role === 'width_stretch' ||
    role === 'weak_side_balance' ||
    role === 'central_pocket_run'
  );
}

/** How far (0..1) a slot moves its target onto the relational spot this tick. */
export function resolveRelationalBlend(a: RelationalSlotAssignment, tickIdx: number): number {
  const latency = Math.round((1 - a.weight) * RELATIONAL_MAX_LATENCY_TICKS);
  const ramp = latency <= 0 ? 1 : clamp((tickIdx - a.sinceTick) / latency, 0, 1);
  return clamp(a.strength * a.weight * ramp, 0, 1);
}

export function createEmptyRelationalRoleRecord(): Record<RelationalRoleId, number> {
  const rec = {} as Record<RelationalRoleId, number>;
  for (const id of RELATIONAL_ROLE_IDS) rec[id] = 0;
  return rec;
}
