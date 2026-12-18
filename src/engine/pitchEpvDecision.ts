/**
 * v12.39 EPV decision engine.
 *
 * Every carrier action (shoot, carry along 3 corridors, 1v1 take-on, each pass to feet / into stride)
 * is valued on ONE football scale:
 *
 *   Action = P(success) * V_next - (1 - P(success)) * C_turn
 *
 * - P (P_comp for passes): an honest time race along the ball path (the v12.38 4-point
 *   `evaluatePassPathInterception`), the passer's technique (`pas` / `cro`, `kic` for keepers) for the
 *   distance and precision, the arrival clearance for the first touch, pressure x composure and legs.
 * - V_next: expected threat (xT) at the arrival spot plus the "two moves ahead" value: time on the
 *   ball, defenders taken out of the game, what the receiver can do next. Hospital passes cost.
 * - C_turn: how lethal a turnover at that spot is (opponent xT there x missing rest defence).
 *
 * Pattern bonuses do not exist here. Tactics and roles act only through C_turn (risk appetite),
 * V_next (what a side values) and execution. Football IQ (decision quality) is separate from `pas`
 * (vision + technique): IQ calibrates the perceived risk, the 2-move lookahead and the softmax
 * temperature; composure resists tunnel vision and pressure errors.
 */
import type { PlayerRoleId } from '../types/tactics';
import type { BallFlightType, PlayerAgentState, TeamTacticalDoctrine } from './pitchSimTypes';
import {
  resolveAgentComposure,
  resolveAgentFootballIq,
  sampleExpectedThreat,
} from './pitchTacticalParams';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function depthOf(isHome: boolean, x: number): number {
  return isHome ? x : 1 - x;
}

/** EPV is expressed in xT units (probability of a goal from the next sequence). */
export const EPV_SCORE_SCALE = 10;
/** Offset that keeps every legal action positive for `selectSoftmax` (rawScore <= 0 vetoes). */
export const EPV_SOFTMAX_OFFSET = 1.2;
/** A short safe pass: these three hold, so P_comp stays ~0.90-0.96 even for a pas 60-68 passer. */
export const EPV_SHORT_SAFE_DIST = 0.2;
export const EPV_SHORT_SAFE_LANE = 0.72;
export const EPV_SHORT_SAFE_CLEARANCE = 0.5;
/** v12.42: the ball side a switch leaves - the shifted block around the carrier (it holds 0.155 off the ball). */
export const EPV_BALL_SIDE_BLOCK_RADIUS = 0.22;

export function norm40to99(v: number): number {
  return clamp((v - 40) / 59, 0, 1);
}

/** Normalised (0..1) IQ and composure for an agent, composure live (legs + team composure). */
export function resolveAgentDecisionSockets(
  agent: Pick<PlayerAgentState, 'profile' | 'staminaPct'>,
  teamComposure?: number,
  bigMatch?: boolean,
): { iq: number; composure: number; iqNorm: number; composureNorm: number } {
  const iq = resolveAgentFootballIq(agent.profile);
  const composure = resolveAgentComposure(agent.profile, {
    staminaPct: agent.staminaPct,
    teamComposure,
    bigMatch,
  });
  return { iq, composure, iqNorm: norm40to99(iq), composureNorm: norm40to99(composure) };
}

/**
 * Pressure on the carrier: 0 (free) .. 1 (a man on him). `nearestDefDist < 0.08` is the pressure zone.
 */
export function resolveCarrierPressure01(nearestDefDist: number): number {
  return nearestDefDist >= 0.08 ? 0 : clamp((0.08 - nearestDefDist) / 0.06, 0, 1);
}

/**
 * Softmax temperature: a high-IQ, composed player picks the best action almost every time; a low-IQ
 * player under pressure spreads his choices (more random, more mistakes).
 */
/** v12.47: ceiling of the decision softmax temperature (was 0.36). */
export const DECISION_TEMPERATURE_MAX = 0.25;
/** v12.47: how strongly a low-IQ passer over-rates a risky ball (was 0.45). */
export const LOW_IQ_PASS_OVERRATE = 0.28;
/**
 * v12.76 a passer deep in his own half with time on the ball looks twice at the risky ball (forward,
 * long, in the air): its perceived completion is shaded toward the miss, most for the deepest man and
 * not at all once he is pressed (then he snatches at it, the risk stays) or past halfway.
 */
export const DEEP_CALM_RISK_CAUTION = 0.32;
/** Depth (own goal 0 .. their goal 1) where that caution is full / where it has gone. */
export const DEEP_CALM_RISK_FULL_DEPTH = 0.15;
export const DEEP_CALM_RISK_ZERO_DEPTH = 0.52;

/** 0..1 how much of the deep, unhurried caution a passer at `depth` under `pressure01` has. */
export function resolveDeepCalmRiskCaution(depth: number, pressure01: number): number {
  const t = clamp((DEEP_CALM_RISK_ZERO_DEPTH - depth) / (DEEP_CALM_RISK_ZERO_DEPTH - DEEP_CALM_RISK_FULL_DEPTH), 0, 1);
  const deep = t * t * (3 - 2 * t);
  const calm = 1 - clamp(pressure01, 0, 1);
  return deep * calm * calm;
}
/** v12.47: tunnel-vision shrink of the passer's reach under stress (was 0.42). */
export const VISION_TUNNEL_FACTOR = 0.28;

export function resolveDecisionTemperature(params: {
  iqNorm: number;
  composureNorm: number;
  pressure01: number;
  clutch?: number;
}): number {
  const { iqNorm, composureNorm, pressure01 } = params;
  const clutch = params.clutch ?? 0;
  // v12.47: softened (max 0.36 -> 0.25) - a weak side still errs more, but no longer gifts the ball
  // away every other phase
  return clamp(
    0.06 + (1 - iqNorm) * 0.11 + (pressure01 + clutch * 0.5) * (1 - composureNorm) * 0.09,
    0.05,
    DECISION_TEMPERATURE_MAX,
  );
}

/**
 * Vision reach (normalised pitch units): `pas` (and `cro` for aerial balls, `kic` for the keeper)
 * decides how far a passer sees. Under pressure a low-composure passer gets tunnel vision.
 */
export function resolveVisionReach(params: {
  carrier: Pick<PlayerAgentState, 'profile' | 'slotIndex'>;
  aerial: boolean;
  pressure01: number;
  composureNorm: number;
  clutch?: number;
}): number {
  const a = params.carrier.profile.attrs;
  const isGk = params.carrier.slotIndex === 0;
  const pasN = clamp((a.pas - 55) / 40, 0, 1);
  const croN = clamp((a.cro - 55) / 40, 0, 1);
  const kicN = clamp(((a.gk?.kic ?? 74) - 55) / 40, 0, 1);
  // A deep playmaker who scans the far side (regista: longSwitchBias) simply sees further
  const scan = isGk ? 0 : Math.max(0, params.carrier.profile.longSwitchBias - 0.3) * 0.08;
  const base = isGk
    ? 0.3 + kicN * 0.34
    : 0.27 + pasN * 0.33 + (params.aerial ? croN * 0.12 : 0) + scan;
  const stress = clamp(params.pressure01 + (params.clutch ?? 0) * 0.5, 0, 1.2);
  const tunnel = stress * (1 - params.composureNorm) * VISION_TUNNEL_FACTOR;
  return base * (1 - tunnel);
}

export interface PassEpvParams {
  carrier: PlayerAgentState;
  receiver: PlayerAgentState;
  isHome: boolean;
  destX: number;
  destY: number;
  flightType: BallFlightType;
  /** 0..1 geometric lane openness (`evaluatePassLaneSafety`). */
  laneSafety: number;
  /** First point a defender reaches before the ball (`evaluatePassPathInterception().cutU`). */
  cutU: number | null;
  /**
   * Largest lead (ball time - defender time, s) any defender has on the path (`worstMargin`): a man
   * who is only just too late still gets a toe to it.
   */
  worstMargin?: number;
  /** 0..1 free space at the arrival spot (`evaluateSpotClearance`). */
  arrivalClearance: number;
  defenders: readonly PlayerAgentState[];
  teammates: readonly PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
  pressure01: number;
  iqNorm: number;
  composureNorm: number;
  /** Transition (counter) window open for the passing side. */
  transition?: boolean;
  /**
   * v12.42 Law 11: the receiver stands in an offside position right now - the ball to him is flagged
   * (a free kick to them). A high-IQ passer sees it; a low-IQ one partly misses the flag.
   */
  receiverOffside?: boolean;
  /** v12.42 how far beyond the line he stands (pitch units): a tight one is hard to see from the ball. */
  receiverOffsideExcess?: number;
  /**
   * v12.42.1 how far beyond the line he was on the passer's last look up (his scan lag ago): a runner
   * who has gone early since then still looks onside to him.
   */
  receiverSeenOffsideExcess?: number;
}

/** v12.42 an offside up to this far (1.7 m) is tight: the passer often cannot see it. */
export const OFFSIDE_TIGHT_EXCESS = 0.016;

/** v12.42.1 a runner who looked onside on the passer's last look up: the flag is a surprise to him. */
export const OFFSIDE_UNSEEN_READ = 0.03;

/** v12.42 completion of a pass to an offside team-mate (it is whistled: possession is lost). */
export const OFFSIDE_PASS_COMPLETION = 0.04;

export interface PassEpvResult {
  /** True completion probability (time race + technique + first touch + pressure + legs). */
  pComp: number;
  /** What the passer believes (low IQ over-rates risky balls). */
  pPerceived: number;
  vNext: number;
  /** V_next as the passer reads it (2-move terms scaled by IQ). */
  vPerceived: number;
  cTurn: number;
  /** True EPV and the passer's perceived EPV (the one he decides on). */
  epv: number;
  epvPerceived: number;
  bypassed: number;
}

/** Passing technique for a flight type: cross = cro .75 + pas .25, long ball = pas .6 + cro .4. */
export function resolvePassTechnique(
  carrier: Pick<PlayerAgentState, 'profile' | 'slotIndex'>,
  flightType: BallFlightType,
): number {
  const a = carrier.profile.attrs;
  if (carrier.slotIndex === 0) return a.gk?.kic ?? a.pas;
  if (flightType === 'cross') return a.cro * 0.75 + a.pas * 0.25;
  if (flightType === 'long_switch') return a.pas * 0.6 + a.cro * 0.4;
  return a.pas;
}

/**
 * P_comp of a pass. Short safe balls are near-automatic for any professional; distance, a tight lane
 * and a defender who wins the race are where `pas` / `cro` really matter.
 */
export function resolvePassCompletionProbability(params: {
  techNorm: number;
  dist: number;
  laneSafety: number;
  cutU: number | null;
  worstMargin?: number;
  arrivalClearance: number;
  aerial: boolean;
  receiverAer?: number;
  pressure01: number;
  composureNorm: number;
  staminaPct: number;
}): number {
  const { techNorm, dist, laneSafety, cutU, arrivalClearance, aerial, pressure01, composureNorm } =
    params;
  let pExec = 0.975 - (1 - techNorm) * 0.035;
  if (dist > 0.18) {
    pExec -= Math.pow((dist - 0.18) / 0.3, 1.2) * (0.62 - techNorm * 0.5);
  }
  pExec -= Math.pow(1 - clamp(laneSafety, 0, 1), 1.5) * (aerial ? 0.12 : 0.22 - techNorm * 0.16);
  let pathFactor: number;
  if (cutU !== null) {
    // A defender gets there first: mid-path it is cut out, at the arrival spot it is a 50:50
    pathFactor = cutU < 1 ? 0.45 : 0.65;
  } else {
    pathFactor = 1 - 0.15 * Math.pow(1 - clamp(laneSafety, 0, 1), 2);
    // Only just too late (within ~0.25s): a stretched leg, a deflection, a rushed first touch
    const nearMiss = clamp(((params.worstMargin ?? -9) + 0.25) / 0.25, 0, 1);
    pathFactor *= 1 - nearMiss * (aerial ? 0.12 : 0.24);
  }
  const clear = clamp(arrivalClearance, 0, 1);
  const pRecv = aerial
    ? clamp(0.5 + clear * 0.42 + ((params.receiverAer ?? 72) - 70) * 0.006, 0.3, 0.96)
    : clamp(0.78 + clear * 0.44, 0.5, 1);
  const pressurePen = pressure01 * (1 - composureNorm * 0.7) * 0.12;
  const fatiguePen = params.staminaPct < 55 ? (55 - params.staminaPct) * 0.002 : 0;
  return clamp(clamp(pExec, 0.05, 0.99) * pathFactor * pRecv - pressurePen - fatiguePen, 0.03, 0.985);
}

/**
 * C_turn: how dangerous it is to lose the ball at (x, y). Opponent xT at that spot, scaled up by the
 * rest defence that is missing behind it (fewer of ours goal-side than their attackers), and by the
 * side's risk appetite (protecting a lead / possession side = higher, chasing = lower).
 */
export function resolveTurnoverCost(params: {
  isHome: boolean;
  x: number;
  y: number;
  teammates: readonly PlayerAgentState[];
  defenders: readonly PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
}): number {
  const { isHome, x, y, teammates, defenders, atkDoctrine } = params;
  const oppXt = sampleExpectedThreat(!isHome, x, y);
  const spotDepth = depthOf(isHome, x);
  let goalSide = 0;
  for (let i = 1; i < teammates.length; i += 1) {
    if (depthOf(isHome, teammates[i].x) < spotDepth - 0.02) goalSide += 1;
  }
  let theirRunners = 0;
  for (let i = 1; i < defenders.length; i += 1) {
    // Opponents already on our side of the turnover spot become runners when it turns over
    if (depthOf(isHome, defenders[i].x) < spotDepth + 0.04) theirRunners += 1;
  }
  const deficit = clamp((theirRunners + 1 - goalSide) / 4, 0, 1);
  const zoneBase = spotDepth < 0.33 ? 0.055 : spotDepth < 0.66 ? 0.03 : 0.012;
  const appetite =
    1 +
    atkDoctrine.protectUrgency * 0.8 -
    atkDoctrine.attackUrgency * 0.5 +
    (atkDoctrine.buildUpPatience - 0.5) * 0.7 +
    (atkDoctrine.tactic === 'possession' ? 0.25 : 0) -
    (atkDoctrine.tactic === 'counter' ? 0.12 : 0) +
    // v12.60.0 team style / live focus: free sides fear losing it less, a `hold` order fears it more
    (atkDoctrine.styleRiskShift ?? 0);
  return (oppXt * (1 + deficit * 2.0) + zoneBase) * clamp(appetite, 0.45, 1.9);
}

/** Opponents taken out of the game by a pass (goal-side of the ball before it, behind it after). */
export function countBypassedDefenders(
  isHome: boolean,
  fromX: number,
  toX: number,
  defenders: readonly PlayerAgentState[],
): number {
  const from = depthOf(isHome, fromX);
  const to = depthOf(isHome, toX);
  if (to <= from + 0.01) return 0;
  let n = 0;
  for (let i = 1; i < defenders.length; i += 1) {
    const d = depthOf(isHome, defenders[i].x);
    if (d > from + 0.005 && d < to - 0.005) n += 1;
  }
  return n;
}

// ── v12.41.0 role reads ───────────────────────────────────────────────────────────────────
// An assigned role changes what a player *sees* in an option (perceived V_next only). The true
// P / V / C stay physical, so roles change choices and shapes, never outcomes by fiat.

/** Perceived-value lean of one pass for the passer's and the receiver's assigned roles. */
export function resolveRolePassLean(params: {
  passerRole: PlayerRoleId | null | undefined;
  receiverRole: PlayerRoleId | null | undefined;
  isHome: boolean;
  fromX: number;
  fromY: number;
  destX: number;
  destY: number;
  flightType: BallFlightType;
  bypassed: number;
  transition?: boolean;
}): number {
  const { passerRole, receiverRole, isHome, fromX, fromY, destX, destY, flightType } = params;
  if (!passerRole && !receiverRole) return 0;
  const dir = isHome ? 1 : -1;
  const dist = Math.hypot(destX - fromX, destY - fromY);
  const fwd = (destX - fromX) * dir;
  const lateral = Math.abs(destY - fromY);
  const fromDepth = depthOf(isHome, fromX);
  const destDepth = depthOf(isHome, destX);
  const central = Math.abs(destY - 0.5) < 0.2;
  const aerial = flightType === 'cross' || flightType === 'long_switch';
  const bypassed = Math.min(4, params.bypassed);
  let lean = 0;
  switch (passerRole) {
    case 'sweeper_keeper':
      // recover and restart short: the keeper is the first build-up man
      if (dist <= EPV_SHORT_SAFE_DIST && !aerial) lean += 0.01;
      else if (dist > 0.32) lean -= 0.006;
      break;
    case 'line_shot_stopper':
      // safety first: a long clearance over the press, never a short ball across his own box
      if (dist > 0.3 || flightType === 'long_switch') lean += 0.008;
      else if (dist <= 0.18 && fromDepth < 0.2) lean -= 0.006;
      break;
    case 'regista':
      if (flightType === 'long_switch' || (lateral > 0.25 && dist > 0.24)) lean += 0.008;
      if (bypassed >= 2) lean += bypassed * 0.003;
      break;
    case 'ball_playing_cb':
      // v12.51 a line-breaking ball into midfield or a diagonal to the far side is what he is picked for
      if (bypassed >= 1 && fwd > 0.08) lean += 0.004 + bypassed * 0.004;
      if (flightType === 'long_switch' || (lateral > 0.3 && dist > 0.3)) lean += 0.006;
      break;
    case 'ball_winner_anchor':
      // win it, give it: one simple forward-facing ball to start the break
      if (params.transition && dist <= 0.2 && fwd >= 0) lean += 0.006;
      break;
    case 'covering_stopper':
      if (dist <= 0.18) lean += 0.003;
      else if (fwd > 0.25) lean -= 0.004;
      break;
    case 'inverted_fb':
      if (central && dist <= 0.22) lean += 0.004;
      break;
    case 'overlapping_wb':
    case 'touchline_winger': {
      const cutback = destDepth > 0.82 && central && fwd < 0.02;
      // v12.44: under wing play every full-back overlaps, so the specialist wing-back's delivery leans harder
      if (flightType === 'cross' || cutback) lean += passerRole === 'overlapping_wb' ? 0.012 : 0.008;
      break;
    }
    case 'free_roam_10':
      if (bypassed >= 1 && destDepth > 0.72) lean += 0.006;
      else if (dist <= 0.14) lean += 0.002;
      break;
    case 'mezzala':
      if (destDepth > 0.8) lean += 0.003;
      break;
    case 'target_man':
      // up-back-through: the wall lays it off to the runner facing the play
      if (fwd < 0 && dist <= 0.16) lean += 0.007;
      break;
    // v12.54.0 the false nine slips the runner in behind; the tuck-in full-back keeps it simple
    case 'false_nine':
      if (fwd > 0.06 && (flightType === 'through_ball' || bypassed >= 1)) lean += 0.008;
      break;
    case 'tuck_in_fb':
      if (dist <= 0.2 && !aerial) lean += 0.003;
      else if (fwd > 0.3) lean -= 0.003;
      break;
    default:
      break;
  }
  switch (receiverRole) {
    case 'ball_playing_cb':
      // recycle through him: the build-up looks for the centre-back who can play the next ball
      if (fwd <= 0.02 && dist <= 0.26 && fromDepth < 0.6) lean += 0.004;
      break;
    case 'line_breaker_st':
      if (fwd > 0.08 && (flightType === 'through_ball' || bypassed >= 1)) lean += 0.006;
      break;
    case 'target_man':
      if (aerial) lean += 0.006;
      break;
    case 'mezzala':
      if (destDepth > 0.82) lean += 0.003;
      break;
    // v12.54.0 the shadow striker is found on his late run; the false nine to feet in the pocket
    case 'shadow_striker':
      if (destDepth > 0.78 && fwd > 0.02) lean += 0.005;
      break;
    case 'false_nine':
      if (destDepth >= 0.55 && destDepth <= 0.78 && central) lean += 0.003;
      break;
    default:
      break;
  }
  return lean;
}

/** Perceived-value lean of a carry corridor for the carrier's role. */
export function resolveRoleCarryLean(params: {
  role: PlayerRoleId | null | undefined;
  isHome: boolean;
  fromX: number;
  toX: number;
  corridorSpace: number;
}): number {
  const { role, isHome, fromX, toX, corridorSpace } = params;
  if (!role) return 0;
  const dir = isHome ? 1 : -1;
  const fwd = (toX - fromX) * dir;
  const fromDepth = depthOf(isHome, fromX);
  const toDepth = depthOf(isHome, toX);
  switch (role) {
    case 'ball_playing_cb':
      // progressive carry: an open lane ahead invites him out of the line to the halfway line
      return fwd > 0.04 && fromDepth < 0.55 && corridorSpace > 0.5 ? 0.01 : 0;
    case 'free_roam_10':
      return corridorSpace > 0.4 && toDepth >= 0.6 && toDepth <= 0.85 ? 0.004 : 0;
    case 'regista':
      return -0.003;
    case 'target_man':
      return -0.004;
    default:
      return 0;
  }
}

/** Perceived-value lean of a 1v1 take-on for the carrier's role. */
export function resolveRoleTakeOnLean(params: {
  role: PlayerRoleId | null | undefined;
  isHome: boolean;
  x: number;
  y: number;
}): number {
  const { role, isHome, x, y } = params;
  if (!role) return 0;
  const depth = depthOf(isHome, x);
  const off = Math.abs(y - 0.5);
  switch (role) {
    case 'touchline_winger':
      return off > 0.3 ? 0.008 : 0;
    case 'inside_forward':
      return depth > 0.7 && off >= 0.12 && off <= 0.32 ? 0.007 : 0;
    case 'free_roam_10':
      return depth > 0.6 ? 0.004 : 0;
    // v12.54.0 the false nine turns and runs at the back line from the pocket
    case 'false_nine':
      return depth > 0.55 && off < 0.2 ? 0.004 : 0;
    default:
      return 0;
  }
}

/** Perceived-value lean of an open-play shot for the shooter's role. */
export function resolveRoleShotLean(params: {
  role: PlayerRoleId | null | undefined;
  isHome: boolean;
  x: number;
  y: number;
}): number {
  const { role, isHome, x, y } = params;
  if (!role) return 0;
  const depth = depthOf(isHome, x);
  const off = Math.abs(y - 0.5);
  switch (role) {
    case 'inside_forward':
      // the far-post curler from the corner of the box
      return depth >= 0.78 && depth <= 0.9 && off >= 0.08 && off <= 0.22 ? 0.012 : 0;
    case 'line_breaker_st':
      return depth > 0.85 && off < 0.15 ? 0.008 : 0;
    case 'target_man':
      return depth > 0.88 ? 0.006 : 0;
    case 'regista':
    case 'ball_winner_anchor':
      return -0.006;
    // v12.54.0 the late arrival finishes, the box-to-box hits it from the edge, the false nine plays in
    case 'shadow_striker':
      return depth >= 0.8 && off < 0.2 ? 0.01 : 0;
    case 'box_to_box':
      return depth >= 0.75 && depth <= 0.88 && off < 0.22 ? 0.005 : 0;
    case 'false_nine':
      return depth < 0.8 ? -0.004 : 0;
    default:
      return 0;
  }
}

/**
 * Full EPV of one pass option. True values (for tests and the replay of the decision) and the
 * passer's perceived ones (IQ calibration + 2-move lookahead, composure tunnel vision).
 */
/** v12.51 tactic style weights of a pass option (perceived and true value alike). */
const EPV_STYLE_WIDE = 0.016;
const EPV_STYLE_CROSS = 0.045;
const EPV_STYLE_DIRECT = 0.12;
const EPV_STYLE_LONG_DIST = 0.28;
const EPV_STYLE_LONG_BALL = 0.012;
const EPV_STYLE_SHORT = 0.018;
/** v12.60.0 live flank focus weight (per unit of lateral offset toward the chosen side). */
export const EPV_STYLE_SIDE_FOCUS = 0.03;
/** v12.60.0 live `behind` focus weight of a ball in behind. */
export const EPV_STYLE_BEHIND = 0.012;
/** v12.60.0 perceived take-on / carry lean of the freedom style per unit (-1..+1). */
export const EPV_STYLE_FREEDOM_TAKE_ON = 0.012;
export const EPV_STYLE_FREEDOM_CARRY = 0.005;
// v12.51 the turnover push is steeper by tactic: a counter side (urgency 0.94) looks forward at once,
// a possession side (0.28) secures it first (v12.50 0.006 + u*0.012 kept them within 0.01 of each other)
const EPV_MOMENTUM_BASE = 0.004;
const EPV_MOMENTUM_URGENCY = 0.02;

export function evaluatePassEpv(params: PassEpvParams): PassEpvResult {
  const { carrier, receiver, isHome, destX, destY, flightType, defenders, teammates } = params;
  const dist = Math.hypot(destX - carrier.x, destY - carrier.y);
  const aerial = flightType === 'cross' || flightType === 'long_switch';
  const techNorm = clamp((resolvePassTechnique(carrier, flightType) - 55) / 40, 0, 1);
  const pComp = resolvePassCompletionProbability({
    techNorm,
    dist,
    laneSafety: params.laneSafety,
    cutU: params.cutU,
    worstMargin: params.worstMargin,
    arrivalClearance: params.arrivalClearance,
    aerial,
    receiverAer: receiver.profile.attrs.aer,
    pressure01: params.pressure01,
    composureNorm: params.composureNorm,
    staminaPct: carrier.staminaPct,
  });

  // ── V_next ──────────────────────────────────────────────────────────────────────────────
  const destXt = sampleExpectedThreat(isHome, destX, destY);
  const clear = clamp(params.arrivalClearance, 0, 1);
  const bypassed = countBypassedDefenders(isHome, carrier.x, destX, defenders);
  const dir = isHome ? 1 : -1;
  // What the receiver can do next: the threat one carry / one pass further on, by his quality
  const ra = receiver.profile.attrs;
  const recvQuality = clamp(((ra.dri + ra.pas + ra.sho) / 3 - 55) / 40, 0, 1);
  // Space to progress: open grass ahead of him (a switch to the free side, a man between the lines)
  const aheadX = clamp(destX + dir * 0.1, 0.02, 0.98);
  let nearAhead = 9;
  for (let i = 1; i < defenders.length; i += 1) {
    const dd = Math.hypot(defenders[i].x - aheadX, defenders[i].y - destY);
    if (dd < nearAhead) nearAhead = dd;
  }
  const aheadClear = clamp((nearAhead - 0.03) / 0.14, 0, 1);
  const nextXt = sampleExpectedThreat(isHome, clamp(destX + dir * 0.12, 0.02, 0.98), destY);
  const potential =
    (Math.max(0, nextXt - destXt) * 1.0 + aheadClear * 0.006) *
    (0.35 + recvQuality * 0.65) *
    (0.4 + clear * 0.3 + aheadClear * 0.3);
  // Hospital pass: the ball arrives with a man on him and nobody to lay it off to
  let nearDefToDest = 9;
  for (let i = 1; i < defenders.length; i += 1) {
    const d = Math.hypot(defenders[i].x - destX, defenders[i].y - destY);
    if (d < nearDefToDest) nearDefToDest = d;
  }
  const hospital = nearDefToDest < 0.05 ? (0.05 - nearDefToDest) * 0.55 : 0;
  // v12.42 how hard a side goes forward on the turnover is its tactic (counter 0.94 ... possession 0.28)
  const momentum =
    params.transition && (destX - carrier.x) * dir > 0.05
      ? (EPV_MOMENTUM_BASE +
          params.atkDoctrine.counterSprintUrgency * params.atkDoctrine.counterSprintUrgency * EPV_MOMENTUM_URGENCY) *
        (1 + bypassed * 0.33)
      : 0;
  // Tactic weights act through what a side values next (not pattern bonuses)
  const d = params.atkDoctrine;
  const wide = Math.abs(destY - 0.5) > 0.28;
  const fwdGain = Math.max(0, (destX - carrier.x) * dir);
  // v12.51 the tactic is now visible in the ball: wing play goes wide and crosses, a direct side plays
  // it long and forward early, a patient side keeps it on the deck in short passes (v12.50 weights
  // were too small next to the threat map: every tactic played ~16 passes, 10-17% long, ~1 cross)
  const styleValue =
    (wide ? (d.flankBias - 0.5) * EPV_STYLE_WIDE : (d.centralBias - 0.5) * 0.008) +
    (flightType === 'cross' ? Math.max(0, d.flankBias - 0.5) * EPV_STYLE_CROSS : 0) +
    // direct sides value territory, patient sides value the short combination that keeps it
    fwdGain * Math.max(0, d.passLengthBias) * EPV_STYLE_DIRECT +
    (dist > EPV_STYLE_LONG_DIST && fwdGain > 0.12 ? Math.max(0, d.passLengthBias) * EPV_STYLE_LONG_BALL : 0) +
    (dist <= EPV_SHORT_SAFE_DIST ? Math.max(0, -d.passLengthBias) * EPV_STYLE_SHORT : 0) +
    // v12.60.0 live flank focus: the ball goes to the flank the manager points at (pitch y side)
    (d.attackSideBias ? d.attackSideBias * (destY - 0.5) * EPV_STYLE_SIDE_FOCUS : 0) +
    // v12.60.0 live `behind` focus: balls in behind the back line
    ((d.behindFocus ?? 0) > 0 && (flightType === 'through_ball' || (fwdGain > 0.14 && bypassed >= 2))
      ? (d.behindFocus ?? 0) * EPV_STYLE_BEHIND
      : 0);
  // Weak side: leaving an overloaded ball side for a sparse far side (they cannot shift in time)
  let defsNearBall = 0;
  let defsNearDest = 0;
  for (let i = 1; i < defenders.length; i += 1) {
    // v12.42: the shifted block holds 16 m off the ball (ball-zone spacing), so the ball side reaches further
    if (Math.hypot(defenders[i].x - carrier.x, defenders[i].y - carrier.y) < EPV_BALL_SIDE_BLOCK_RADIUS) {
      defsNearBall += 1;
    }
    if (Math.hypot(defenders[i].x - destX, defenders[i].y - destY) < 0.2) defsNearDest += 1;
  }
  const weakSide =
    dist > 0.25 ? Math.max(0, defsNearBall - defsNearDest) * 0.004 * (0.5 + d.flankBias) : 0;
  const firstOrder = destXt + clear * 0.012 + momentum + styleValue - hospital;
  const secondOrder = bypassed * 0.0035 + potential + weakSide;
  const vNext = firstOrder + secondOrder;
  const lookahead = 0.35 + params.iqNorm * 0.65;
  // The weak side is only valued by someone who has looked at it (a scanning deep playmaker does)
  const weakSideRead = 0.7 + clamp(carrier.profile.longSwitchBias, 0, 1) * 0.9;
  const roleLean = resolveRolePassLean({
    passerRole: carrier.profile.assignedRole,
    receiverRole: receiver.profile.assignedRole,
    isHome,
    fromX: carrier.x,
    fromY: carrier.y,
    destX,
    destY,
    flightType,
    bypassed,
    transition: params.transition,
  });
  const vPerceived =
    firstOrder + (secondOrder + weakSide * (weakSideRead - 1)) * lookahead + roleLean;

  // ── C_turn ──────────────────────────────────────────────────────────────────────────────
  // Lost where the defender cuts it (mid-path) or at the arrival spot
  const lossU = params.cutU !== null && params.cutU < 1 ? params.cutU : 1;
  const lossX = carrier.x + (destX - carrier.x) * lossU;
  const lossY = carrier.y + (destY - carrier.y) * lossU;
  const cTurn = resolveTurnoverCost({
    isHome,
    x: lossX,
    y: lossY,
    teammates,
    defenders,
    atkDoctrine: params.atkDoctrine,
  });

  // ── IQ self-calibration: a low-IQ passer over-rates risky balls ─────────────────────────
  const fwd = (destX - carrier.x) * dir;
  const riskiness = clamp((fwd > 0.06 ? 0.6 : 0.2) + (dist > 0.26 ? 0.4 : 0) + (aerial ? 0.2 : 0), 0, 1);
  const deepCaution =
    DEEP_CALM_RISK_CAUTION * resolveDeepCalmRiskCaution(depthOf(isHome, carrier.x), params.pressure01);
  let pPerceived = clamp(
    pComp + ((1 - params.iqNorm) * LOW_IQ_PASS_OVERRATE - deepCaution) * (1 - pComp) * riskiness,
    0.03,
    0.99,
  );
  let pTrue = pComp;
  if (params.receiverOffside) {
    // He reads the flag by his IQ: 55% of it for the worst reader, all of it for the best; a tight one
    // (<= 1.7 m) is mostly hidden from the ball - 5% ... 35% of it.
    // v12.42.1 he judges it on his last look up: a runner who was onside then (he went early since) or
    // only tightly beyond it looks onside or tight to him
    pTrue = OFFSIDE_PASS_COMPLETION;
    const iqN = clamp(params.iqNorm, 0, 1);
    const seen = Math.min(params.receiverOffsideExcess ?? 1, params.receiverSeenOffsideExcess ?? 1);
    const tight = seen <= OFFSIDE_TIGHT_EXCESS;
    const read = seen <= 0 ? OFFSIDE_UNSEEN_READ : tight ? 0.05 + iqN * 0.3 : 0.55 + iqN * 0.45;
    pPerceived = clamp(pPerceived + (OFFSIDE_PASS_COMPLETION - pPerceived) * read, 0.02, 0.99);
  }

  const epv = pTrue * vNext - (1 - pTrue) * cTurn;
  const epvPerceived = pPerceived * vPerceived - (1 - pPerceived) * cTurn;
  return { pComp: pTrue, pPerceived, vNext, vPerceived, cTurn, epv, epvPerceived, bypassed };
}

/**
 * Open-play shot EPV: xG from distance / angle / bodies in the cone and the shooter's finishing,
 * minus a small turnover cost (the keeper or a goal kick restarts their play).
 */
export function evaluateShotEpv(params: {
  isHome: boolean;
  x: number;
  y: number;
  sho: number;
  /** 0..1 clear sight of goal (`evaluateShotSight`). */
  sight: number;
  pressure01: number;
  composureNorm: number;
  iqNorm: number;
  /** v12.41.0: the shooter's assigned role (perceived value only). */
  role?: PlayerRoleId | null;
}): { xg: number; epv: number; epvPerceived: number } {
  const depth = depthOf(params.isHome, params.x);
  const distM = Math.hypot((1 - depth) * 105, (params.y - 0.5) * 68);
  const angle = Math.abs(params.y - 0.5) * 68;
  const shoN = clamp((params.sho - 55) / 40, 0, 1);
  let xg = 0.62 * Math.exp(-distM / 9.5) * clamp(1.15 - angle / 30, 0.25, 1);
  xg *= 0.7 + shoN * 0.45;
  xg *= clamp(0.35 + params.sight * 0.65, 0.2, 1);
  xg *= 1 - params.pressure01 * (1 - params.composureNorm * 0.6) * 0.35;
  xg = clamp(xg, 0.004, 0.75);
  const cTurn = 0.006;
  const epv = xg - (1 - xg) * cTurn;
  // Low IQ shooters over-rate long shots (they shoot from anywhere)
  const xgPerceived = xg + (1 - params.iqNorm) * 0.03 * clamp((distM - 16) / 14, 0, 1);
  const epvPerceived =
    xgPerceived -
    (1 - xgPerceived) * cTurn +
    resolveRoleShotLean({ role: params.role, isHome: params.isHome, x: params.x, y: params.y });
  return { xg, epv, epvPerceived };
}

/**
 * Carry EPV along one corridor: P = the corridor stays free (space + dri + pressure x composure),
 * V_next = xT at the end, C_turn = losing it on the way.
 */
export function evaluateCarryEpv(params: {
  isHome: boolean;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** 0..1 worst clearance along the corridor. */
  corridorSpace: number;
  dri: number;
  pressure01: number;
  composureNorm: number;
  iqNorm: number;
  teammates: readonly PlayerAgentState[];
  defenders: readonly PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
  transition?: boolean;
  /** v12.41.0: the carrier's assigned role (perceived value only). */
  role?: PlayerRoleId | null;
}): {
  pKeep: number;
  pPerceived: number;
  vNext: number;
  /** V_next as the carrier's role reads it (v12.41.0). */
  vPerceived: number;
  cTurn: number;
  epv: number;
  epvPerceived: number;
} {
  const driN = clamp((params.dri - 55) / 40, 0, 1);
  const reach = Math.hypot(params.toX - params.fromX, params.toY - params.fromY);
  const pKeep = clamp(
    0.52 +
      params.corridorSpace * 0.4 +
      driN * 0.12 -
      reach * 0.35 -
      params.pressure01 * (1 - params.composureNorm * 0.6) * 0.22,
    0.08,
    0.96,
  );
  const xt = sampleExpectedThreat(params.isHome, params.toX, params.toY);
  const vNext = xt + params.corridorSpace * 0.01 + (params.transition ? 0.01 : 0);
  const cTurn = resolveTurnoverCost({
    isHome: params.isHome,
    x: (params.fromX + params.toX) * 0.5,
    y: (params.fromY + params.toY) * 0.5,
    teammates: params.teammates,
    defenders: params.defenders,
    atkDoctrine: params.atkDoctrine,
  });
  const epv = pKeep * vNext - (1 - pKeep) * cTurn;
  const pPerc = clamp(pKeep + (1 - params.iqNorm) * 0.3 * (1 - pKeep), 0.08, 0.98);
  const vPerceived =
    vNext +
    resolveRoleCarryLean({
      role: params.role,
      isHome: params.isHome,
      fromX: params.fromX,
      toX: params.toX,
      corridorSpace: params.corridorSpace,
    }) +
    // v12.60.0 a free side runs with it more (perceived only: the keep chance is still his dribbling)
    (params.atkDoctrine.styleFreedom ?? 0) * EPV_STYLE_FREEDOM_CARRY;
  return {
    pKeep,
    pPerceived: pPerc,
    vNext,
    vPerceived,
    cTurn,
    epv,
    epvPerceived: pPerc * vPerceived - (1 - pPerc) * cTurn,
  };
}

/**
 * 1v1 take-on EPV: P from dri (+ the speed gap, v12.53) vs the marker's def / phy and the cover behind him, V_next = the
 * threat once he is past (the marker is out of the game), C_turn = losing it here.
 */
export function evaluateTakeOnEpv(params: {
  isHome: boolean;
  x: number;
  y: number;
  dri: number;
  markerDef: number;
  markerPhy: number;
  /** v12.53: carrier / marker speed (PAC) — a quick carrier against a slow marker gets away */
  pac?: number;
  markerPac?: number;
  covered: boolean;
  pressure01: number;
  composureNorm: number;
  iqNorm: number;
  teammates: readonly PlayerAgentState[];
  defenders: readonly PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
  /** v12.41.0: the carrier's assigned role (perceived value only). */
  role?: PlayerRoleId | null;
}): {
  pBeat: number;
  pPerceived: number;
  vNext: number;
  /** V_next as the carrier's role reads it (v12.41.0). */
  vPerceived: number;
  cTurn: number;
  epv: number;
  epvPerceived: number;
} {
  const paceEdge =
    typeof params.pac === 'number' && typeof params.markerPac === 'number'
      ? clamp((params.pac - params.markerPac) * 0.3, -9, 9)
      : 0;
  const edge = (params.dri + paceEdge - (params.markerDef * 0.7 + params.markerPhy * 0.3)) / 40;
  const pBeat = clamp(
    0.42 + edge * 0.38 - (params.covered ? 0.18 : 0) + params.composureNorm * 0.06 - params.pressure01 * 0.04,
    0.08,
    0.86,
  );
  const dir = params.isHome ? 1 : -1;
  const past = sampleExpectedThreat(params.isHome, clamp(params.x + dir * 0.08, 0.02, 0.98), params.y);
  // Past him: one man out of the game (as a pass that bypasses him) and the space he guarded
  const vNext = past + 0.012 + 0.007 + (depthOf(params.isHome, params.x) >= 0.6 ? 0.006 : 0);
  const cTurn = resolveTurnoverCost({
    isHome: params.isHome,
    x: params.x,
    y: params.y,
    teammates: params.teammates,
    defenders: params.defenders,
    atkDoctrine: params.atkDoctrine,
  });
  const epv = pBeat * vNext - (1 - pBeat) * cTurn;
  const pPerc = clamp(pBeat + (1 - params.iqNorm) * 0.35 * (1 - pBeat), 0.08, 0.95);
  const vPerceived =
    vNext +
    resolveRoleTakeOnLean({ role: params.role, isHome: params.isHome, x: params.x, y: params.y }) +
    // v12.60.0 a free side takes its man on more (perceived only: beating him is still dri vs def)
    (params.atkDoctrine.styleFreedom ?? 0) * EPV_STYLE_FREEDOM_TAKE_ON;
  return {
    pBeat,
    pPerceived: pPerc,
    vNext,
    vPerceived,
    cTurn,
    epv,
    epvPerceived: pPerc * vPerceived - (1 - pPerc) * cTurn,
  };
}

/** Maps an EPV (xT units) to a positive softmax score. */
export function epvToSoftmaxScore(epv: number): number {
  return Math.max(0.001, EPV_SOFTMAX_OFFSET + epv * EPV_SCORE_SCALE);
}

/**
 * Shield and wait (check and hold): no progress, but the ball is kept while support arrives.
 * P = holding him off (phy + dri, composure) against the pressure, V = the threat already here (a
 * little less: the block gets set), C_turn = losing it right here.
 */
export function evaluateHoldEpv(params: {
  isHome: boolean;
  x: number;
  y: number;
  phy: number;
  dri: number;
  pressure01: number;
  composureNorm: number;
  teammates: readonly PlayerAgentState[];
  defenders: readonly PlayerAgentState[];
  atkDoctrine: TeamTacticalDoctrine;
}): { pKeep: number; vNext: number; cTurn: number; epv: number } {
  const strength = clamp((params.phy * 0.5 + params.dri * 0.5 - 55) / 40, 0, 1);
  const pKeep = clamp(
    0.97 - params.pressure01 * (0.5 - strength * 0.28 - params.composureNorm * 0.08),
    0.35,
    0.98,
  );
  const vNext = sampleExpectedThreat(params.isHome, params.x, params.y) * 0.9 + 0.004;
  const cTurn = resolveTurnoverCost({
    isHome: params.isHome,
    x: params.x,
    y: params.y,
    teammates: params.teammates,
    defenders: params.defenders,
    atkDoctrine: params.atkDoctrine,
  });
  return { pKeep, vNext, cTurn, epv: pKeep * vNext - (1 - pKeep) * cTurn };
}
