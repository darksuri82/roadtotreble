/**
 * v12.76 footing in the chase: the shoulder bump of two men racing side by side, and the rare
 * ankle-breaker - a wrong-footed defender caught on his heels who skids, or now and then goes down.
 *
 * Both are continuous reads of the moment, drawn from the sim's own RNG (1x / 2x / 4x identical):
 *  - the bump: how square they run beside each other, how fast, how keen the defender is; strength
 *    decides who keeps his pace and line (a strong forward holds him off, a strong centre-back knocks
 *    the run and the timing of the strike). No ball is won by a bump.
 *  - the stumble: his momentum when he bit, how far he has to turn back, how committed he was (on top of
 *    the man, a lunge), how much better the man on the ball moves than he does, how tired he is.
 * No attribute is buffed: the bump only spends pace already there, the stumble only takes a man out of the
 * play for a beat and he scrambles straight back into it.
 */
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import type { PitchSimState, PlayerAgentState } from './pitchSimTypes';
import {
  getAttackDepth,
  isLiveOpenPlay,
  nextSimRng,
  setAgentPose,
  STUMBLE_SKID_SEC,
  STUMBLE_SKID_TO_FALL_SEC,
  STUMBLE_DOWN_SEC,
  STUMBLE_RISE_SEC,
} from './pitchSkillBallPhysics';
import { getStaminaKinematicFactor } from './pitchTacticalParams';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

// ----------------------------------------------------------------------------
// The stumble
// ----------------------------------------------------------------------------

/** His remembered momentum (m/s) that makes a full-blooded bite (7 m/s ~ 1). */
export const STUMBLE_MOMENTUM_REF_MS = 7;
/** Commitment fades with his distance to the man (m). */
export const STUMBLE_COMMIT_REACH_M = 1.8;
/** P(skid) = scale x score^1.5 (capped), P(fall | skid) = base + slope x score (capped). */
export const STUMBLE_P_SCALE = 1.9;
export const STUMBLE_P_MAX = 0.5;
export const STUMBLE_FALL_BASE = 0.2;
export const STUMBLE_FALL_SLOPE = 0.8;
export const STUMBLE_FALL_MAX = 0.65;
/** Smoothing of the momentum memory (s): long enough to remember the stride before the bite. */
export const PACE_MEMORY_SEC = 0.22;

/**
 * 0..~1.5 how badly a wrong-footing catches him: momentum x how far he must turn back x commitment x the
 * mover's edge on his balance x the legs he has left.
 */
export function resolveStumbleScore(params: {
  memSpeedMs: number;
  /** 0 = the man went the way he was running .. 1 = straight back the other way */
  reversal01: number;
  distToManM: number;
  lunging: boolean;
  moverDri: number;
  def: number;
  pac: number;
  phy: number;
  staminaPct: number;
}): number {
  const mom = clamp(params.memSpeedMs / STUMBLE_MOMENTUM_REF_MS, 0, 1.4);
  const commit = clamp(
    0.35 + 0.65 * Math.exp(-params.distToManM / STUMBLE_COMMIT_REACH_M) + (params.lunging ? 0.25 : 0),
    0,
    1.3,
  );
  const balance = params.def * 0.45 + params.pac * 0.35 + params.phy * 0.2;
  const edge = sigmoid((params.moverDri - balance) / 7);
  const tank = 1 + 0.45 * (1 - getStaminaKinematicFactor(params.staminaPct));
  return mom * clamp(params.reversal01, 0, 1) * commit * edge * tank;
}

/** P(he skids) for a stumble score. */
export function resolveStumbleChance(score: number): number {
  return Math.min(STUMBLE_P_MAX, STUMBLE_P_SCALE * Math.pow(Math.max(0, score), 1.5));
}

/** P(the skid ends on the turf) for a stumble score. */
export function resolveFallGivenStumbleChance(score: number): number {
  return Math.min(STUMBLE_FALL_MAX, STUMBLE_FALL_BASE + STUMBLE_FALL_SLOPE * Math.max(0, score));
}

/** Starts the skid (and, when it is a fall, the fall after it). */
export function beginDefenderStumble(state: PitchSimState, agent: PlayerAgentState, falls: boolean, kind: 'sit' | 'sprawl'): void {
  agent.stumblePhase = 'skid';
  agent.stumbleTimer = falls ? STUMBLE_SKID_TO_FALL_SEC : STUMBLE_SKID_SEC;
  agent.stumbleFalls = falls;
  agent.stumbleFallKind = kind;
  const total = falls ? STUMBLE_SKID_TO_FALL_SEC + STUMBLE_DOWN_SEC + STUMBLE_RISE_SEC : STUMBLE_SKID_SEC;
  agent.wrongFootedTimer = Math.max(agent.wrongFootedTimer, total);
  agent.touchCooldown = Math.max(agent.touchCooldown, total);
  setAgentPose(agent, 'stumble_skid', agent.stumbleTimer + 0.02, 'none');
  agent.spriteAnimTimer = 0;
  state.stats.defenderStumbles = (state.stats.defenderStumbles ?? 0) + 1;
  if (falls) state.stats.defenderFalls = (state.stats.defenderFalls ?? 0) + 1;
}

function rollStumbleFor(state: PitchSimState, agent: PlayerAgentState, opps: readonly PlayerAgentState[]): void {
  const b = state.ball;
  const mover =
    b.ownerIdx !== null && b.ownerTeamIsHome === !agent.isHome && b.ownerIdx > 0 ? opps[b.ownerIdx] : null;
  const tx = mover ? mover.x + mover.vx * 0.25 : b.x;
  const ty = mover ? mover.y + mover.vy * 0.25 : b.y;
  const toX = (tx - agent.x) * PITCH_LENGTH_M;
  const toY = (ty - agent.y) * PITCH_WIDTH_M;
  const toD = Math.hypot(toX, toY);
  const mvx = (agent.paceMemVx ?? agent.vx) * PITCH_LENGTH_M;
  const mvy = (agent.paceMemVy ?? agent.vy) * PITCH_WIDTH_M;
  const memSpeedMs = Math.hypot(mvx, mvy);
  if (memSpeedMs < 0.5 || toD < 1e-3) return;
  const cos = (mvx * toX + mvy * toY) / (memSpeedMs * toD);
  const reversal01 = (1 - cos) / 2;
  const distToManM = mover
    ? Math.hypot((mover.x - agent.x) * PITCH_LENGTH_M, (mover.y - agent.y) * PITCH_WIDTH_M)
    : toD;
  const lunging = agent.spriteAction === 'slide_tackle' || agent.spriteAction === 'block_lunge' || agent.spriteAction === 'duel_clash';
  const a = agent.profile.attrs;
  const score = resolveStumbleScore({
    memSpeedMs,
    reversal01,
    distToManM,
    lunging,
    moverDri: mover ? mover.profile.attrs.dri : 70,
    def: a.def ?? 60,
    pac: a.pac ?? 65,
    phy: a.phy ?? 65,
    staminaPct: agent.staminaPct,
  });
  if (score <= 0.02) return;
  if (nextSimRng(state) >= resolveStumbleChance(score)) return;
  const falls = nextSimRng(state) < resolveFallGivenStumbleChance(score);
  // turned right round he sits back on the turf; caught across he sprawls forward over his own feet
  beginDefenderStumble(state, agent, falls, reversal01 >= 0.78 ? 'sit' : 'sprawl');
}

// ----------------------------------------------------------------------------
// The shoulder bump
// ----------------------------------------------------------------------------

/** Pace (m/s) of the carrier at which a race is half on. */
export const SHOULDER_BUMP_PACE_MID_MS = 5.2;
/** Side-by-side: shoulder gap (m) the bump is likeliest at, and its spread; along-run spread (m). */
export const SHOULDER_BUMP_SIDE_M = 0.95;
export const SHOULDER_BUMP_SIDE_SPREAD_M = 0.45;
export const SHOULDER_BUMP_ALONG_SPREAD_M = 0.9;
/** Bumps per second at a square, flat-out race with a keen defender. */
export const SHOULDER_BUMP_HAZARD_PER_SEC = 2.4;
/** The same man can bump again after this long (s). */
export const SHOULDER_BUMP_COOLDOWN_SEC = 0.9;
/** PHY difference across which the bump goes from one man's to the other's. */
export const SHOULDER_BUMP_PHY_SPAN = 24;
/** The strike / decision is knocked back by up to this (s) for the weaker carrier near goal. */
export const SHOULDER_BUMP_TIMING_SEC = 0.26;

/**
 * -1..+1 who wins the bump: + the carrier holds him off (strength, a lower centre of gravity on the ball),
 * - the defender knocks him.
 */
export function resolveShoulderBumpEdge(carrierPhy: number, carrierDri: number, defPhy: number, defDef: number): number {
  const atk = carrierPhy * 0.75 + carrierDri * 0.25;
  const def = defPhy * 0.75 + defDef * 0.25;
  return clamp((atk - def) / SHOULDER_BUMP_PHY_SPAN, -1, 1);
}

/** Share of his pace each man keeps through the bump (the loser loses more). */
export function resolveShoulderBumpKeep(edge: number): { carrier: number; defender: number } {
  return {
    carrier: clamp(0.92 + 0.055 * edge, 0.86, 0.985),
    defender: clamp(0.95 - 0.045 * edge, 0.88, 0.99),
  };
}

function stepShoulderBumps(state: PitchSimState, dt: number): void {
  const b = state.ball;
  if (b.ownerIdx === null || b.ownerIdx === 0 || state.activeDuel || state.activeSkillMove) return;
  const atk = b.ownerTeamIsHome ? state.homeAgents : state.awayAgents;
  const defs = b.ownerTeamIsHome ? state.awayAgents : state.homeAgents;
  const carrier = atk[b.ownerIdx];
  if (!carrier || carrier.stumblePhase || (carrier.foulDownTimer ?? 0) > 0) return;
  const cvx = carrier.vx * PITCH_LENGTH_M;
  const cvy = carrier.vy * PITCH_WIDTH_M;
  const cPace = Math.hypot(cvx, cvy);
  const paceW = sigmoid((cPace - SHOULDER_BUMP_PACE_MID_MS) / 0.8);
  if (paceW < 0.03) return;
  const rx = cvx / Math.max(1e-6, cPace);
  const ry = cvy / Math.max(1e-6, cPace);
  for (let j = 1; j < defs.length; j += 1) {
    const d = defs[j];
    if (d.sentOff || d.stumblePhase || (d.foulDownTimer ?? 0) > 0 || (d.slideCommitTimer ?? 0) > 0) continue;
    if ((d.shoulderBumpCooldown ?? 0) > 0) continue;
    const dxM = (d.x - carrier.x) * PITCH_LENGTH_M;
    const dyM = (d.y - carrier.y) * PITCH_WIDTH_M;
    if (Math.abs(dxM) > 2.4 || Math.abs(dyM) > 2.4) continue;
    const along = dxM * rx + dyM * ry;
    const side = dxM * -ry + dyM * rx;
    const dvx = d.vx * PITCH_LENGTH_M;
    const dvy = d.vy * PITCH_WIDTH_M;
    const dPace = Math.hypot(dvx, dvy);
    if (dPace < 1) continue;
    const sameWay = clamp((dvx * rx + dvy * ry) / dPace, 0, 1);
    const square =
      Math.exp(-((along / SHOULDER_BUMP_ALONG_SPREAD_M) ** 2)) *
      Math.exp(-(((Math.abs(side) - SHOULDER_BUMP_SIDE_M) / SHOULDER_BUMP_SIDE_SPREAD_M) ** 2));
    const keen = 0.55 + 0.45 * clamp(d.profile.pressEagerness, 0, 1);
    const hazard = SHOULDER_BUMP_HAZARD_PER_SEC * square * sameWay * paceW * keen;
    if (hazard < 0.02) continue;
    if (nextSimRng(state) >= hazard * dt) continue;
    const ca = carrier.profile.attrs;
    const da = d.profile.attrs;
    const edge = resolveShoulderBumpEdge(ca.phy ?? 65, ca.dri ?? 65, da.phy ?? 65, da.def ?? 60);
    const keep = resolveShoulderBumpKeep(edge);
    carrier.vx *= keep.carrier;
    carrier.vy *= keep.carrier;
    d.vx *= keep.defender;
    d.vy *= keep.defender;
    // the weaker man is knocked off his line (a few tens of cm across the run)
    const sgn = side >= 0 ? 1 : -1;
    const pushC = 0.22 * (1 - edge) * 0.5;
    const pushD = 0.22 * (1 + edge) * 0.5;
    carrier.x = clamp(carrier.x + (-sgn * -ry * pushC) / PITCH_LENGTH_M, 0.03, 0.97);
    carrier.y = clamp(carrier.y + (-sgn * rx * pushC) / PITCH_WIDTH_M, 0.04, 0.96);
    d.x = clamp(d.x + (sgn * -ry * pushD) / PITCH_LENGTH_M, 0.03, 0.97);
    d.y = clamp(d.y + (sgn * rx * pushD) / PITCH_WIDTH_M, 0.04, 0.96);
    // near goal the bump knocks his timing: the strike / the pass comes a beat later
    const depth = getAttackDepth(carrier.isHome, carrier.x);
    const nearGoal = clamp((depth - 0.62) / 0.2, 0, 1);
    if (nearGoal > 0) {
      const late = SHOULDER_BUMP_TIMING_SEC * nearGoal * (1 - (edge + 1) / 2);
      state.carrierDecisionDelay = Math.max(state.carrierDecisionDelay, state.carrierHoldTimer + late);
    }
    d.shoulderBumpCooldown = SHOULDER_BUMP_COOLDOWN_SEC;
    carrier.shoulderBumpCooldown = SHOULDER_BUMP_COOLDOWN_SEC * 0.6;
    setAgentPose(d, 'shoulder_bump_impact', 0.34, 'none');
    if (edge < 0.3) setAgentPose(carrier, 'shoulder_bump_impact', 0.28, 'none');
    state.stats.shoulderBumps = (state.stats.shoulderBumps ?? 0) + 1;
    return;
  }
}

/**
 * Once per step after the team updates: the momentum memory, the footing roll of a fresh wrong-footing,
 * the shoulder bumps of a race.
 */
export function stepDefenderFooting(state: PitchSimState, dt: number): void {
  const live = !state.restart && isLiveOpenPlay(state);
  const k = 1 - Math.exp(-dt / PACE_MEMORY_SEC);
  for (let side = 0; side < 2; side += 1) {
    const agents = side === 0 ? state.homeAgents : state.awayAgents;
    const opps = side === 0 ? state.awayAgents : state.homeAgents;
    for (let i = 1; i < agents.length; i += 1) {
      const a = agents[i];
      if ((a.shoulderBumpCooldown ?? 0) > 0) a.shoulderBumpCooldown = Math.max(0, (a.shoulderBumpCooldown ?? 0) - dt);
      if (a.wrongFootedTimer <= 0) {
        a.wrongFootRolled = false;
      } else if (!a.wrongFootRolled && !a.stumblePhase && !a.sentOff) {
        a.wrongFootRolled = true;
        if (live) rollStumbleFor(state, a, opps);
      }
      // remember the stride after the roll: a bite that killed his pace this tick is read off the stride before it
      a.paceMemVx = (a.paceMemVx ?? a.vx) + (a.vx - (a.paceMemVx ?? a.vx)) * k;
      a.paceMemVy = (a.paceMemVy ?? a.vy) + (a.vy - (a.paceMemVy ?? a.vy)) * k;
    }
  }
  if (live) stepShoulderBumps(state, dt);
}
