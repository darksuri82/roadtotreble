/**
 * v12.46.0 build-up intelligence: the +1 back unit, centre-back width, the five build-up shapes, the
 * keeper's triangle, the press-bait pause and the short-to-long bypass.
 *
 * All of it is read off the pitch each moment, never off a clock:
 *   - their pressers are counted where they stand (opponents inside our first 46% while the ball is in
 *     our first 42%), and the back unit is that number plus one (`resolveBuildupBackUnit`);
 *   - the centre-backs split or narrow by where those pressers stand (central or wide);
 *   - the bait pause only happens when nobody is pressing the man on the ball and he has the head
 *     (IQ, composure) and the side the style for it;
 *   - the long ball over a man-to-man press only goes when the short lanes really are marked, and only
 *     a passer who reads it plays it (low-IQ / nervous sides keep passing short into the trap).
 * Deterministic: every read is a hash of the situation (`hashUnit`), no sim RNG is drawn.
 */
import type {
  PitchSimState,
  PlayerAgentState,
  SimVec2,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import { hashUnit, computeOffsideLineX, isInOffsidePosition } from './pitchOffsideEngine';
import { relationalSpotClearance } from './pitchRelationalSpatialAi';
import { atkX, clamp, getAttackDepth, lerp } from './pitchSkillBallPhysics';
import { resolveAgentComposure, resolveAgentFootballIq } from './pitchTacticalParams';

// ----------------------------------------------------------------------------
// Types, state, telemetry
// ----------------------------------------------------------------------------

export const BUILDUP_VARIANTS = ['two_cb', 'three_back', 'lavolpiana', 'asymmetric_fb', 'gk_plus_one', 'stones_pivot'] as const;
export type BuildupVariant = (typeof BUILDUP_VARIANTS)[number];

export interface BuildupBackUnit {
  /** Opponents pressing the build-up (inside our first 46%). */
  oppPressCount: number;
  /** Back unit asked for: their pressers + 1 (at most 4), the keeper counted when he plays. */
  target: number;
  gkCounts: boolean;
  /** Outfielders held back (carrier included when he is one of them). */
  backIdxs: number[];
  /** Outfielders pushed up between the lines. */
  releasedIdxs: number[];
  variant: BuildupVariant;
  stonesIdx: number;
  /** Their pressers sit central: the centre-backs split wide; else they narrow and the full-backs go. */
  cbWide: boolean;
}

export interface BuildupFrame extends BuildupBackUnit {
  tick: number;
  carrierIdx: number;
  ballDepth: number;
  /** How strictly the side keeps the shape (team IQ / chemistry): 0.45 .. 1. */
  discipline: number;
  /** Keeper's triangle spot when the man on the ball is pressed (null: his normal spot). */
  gkTriangle: SimVec2 | null;
  /** Spots per slot (null: none). */
  spots: (SimVec2 | null)[];
}

export interface BuildupSideState {
  frame: BuildupFrame | null;
  baitCooldownUntil: number;
  bait: {
    carrierIdx: number;
    startTime: number;
    until: number;
    oppIdx: number;
    startOppDist: number;
    minOppDist: number;
    drawn: boolean;
    /** The ball left the carrier: receiver slot, and the drawn presser's depth when it was played. */
    receiverIdx: number;
    presserDepthAtRelease: number;
  } | null;
  bypass: { until: number; targets: number[]; dropNineIdx: number; runnerIdx: number } | null;
  /** A short ball from the keeper / a centre-back to another of them (the lure), sim time. */
  lureAt: number;
  pendingLong: { receiverIdx: number; startTime: number; startDepth: number } | null;
  /** Stones centre-back stepped up most recently (and when), for his run back on a turnover. */
  stonesIdx: number;
  stonesAt: number;
  /** The first-line man on the ball and since when (the +1 is judged once the build-up has settled). */
  holderIdx: number;
  holderSince: number;
}

export interface BuildupIntelStats {
  /** Live build-up ticks observed (we have the ball in our first 42%). */
  frames: number;
  compliantTicks: number;
  underTicks: number;
  overloadTicks: number;
  oppPressSum: number;
  backCountSum: number;
  targetSum: number;
  variantTicks: Record<BuildupVariant, number>;
  gkTriangleTicks: number;
  stonesTicks: number;
  releasedTicks: number;
  cbWideTicks: number;
  cbNarrowTicks: number;
  baitAttempts: number;
  baitDrawn: number;
  baitPlayedBehind: number;
  baitLost: number;
  bypassReads: number;
  bypassLongPlayed: number;
  bypassLongKept: number;
  bypassLongLost: number;
  dropNineTicks: number;
  /** A short ball played into the marked lanes while the long one was on (not read). */
  shortPersist: number;
  goalKickInBoxSplits: number;
  /** v12.47 a raw passer in danger hit the safe long ball to the 9 / a flank. */
  dangerClears: number;
}

function variantRecord(): Record<BuildupVariant, number> {
  return { two_cb: 0, three_back: 0, lavolpiana: 0, asymmetric_fb: 0, gk_plus_one: 0, stones_pivot: 0 };
}

export function createBuildupIntelStats(): BuildupIntelStats {
  return {
    frames: 0,
    compliantTicks: 0,
    underTicks: 0,
    overloadTicks: 0,
    oppPressSum: 0,
    backCountSum: 0,
    targetSum: 0,
    variantTicks: variantRecord(),
    gkTriangleTicks: 0,
    stonesTicks: 0,
    releasedTicks: 0,
    cbWideTicks: 0,
    cbNarrowTicks: 0,
    baitAttempts: 0,
    baitDrawn: 0,
    baitPlayedBehind: 0,
    baitLost: 0,
    bypassReads: 0,
    bypassLongPlayed: 0,
    bypassLongKept: 0,
    bypassLongLost: 0,
    dropNineTicks: 0,
    shortPersist: 0,
    goalKickInBoxSplits: 0,
    dangerClears: 0,
  };
}

export function getBuildupStats(state: PitchSimState, isHome: boolean): BuildupIntelStats {
  if (isHome) {
    if (!state.stats.buildupHome) state.stats.buildupHome = createBuildupIntelStats();
    return state.stats.buildupHome;
  }
  if (!state.stats.buildupAway) state.stats.buildupAway = createBuildupIntelStats();
  return state.stats.buildupAway;
}

export function getBuildupSide(state: PitchSimState, isHome: boolean): BuildupSideState {
  const make = (): BuildupSideState => ({
    frame: null,
    baitCooldownUntil: 0,
    bait: null,
    bypass: null,
    lureAt: -99,
    pendingLong: null,
    stonesIdx: -1,
    stonesAt: -99,
    holderIdx: -1,
    holderSince: 0,
  });
  if (isHome) {
    if (!state.buildupHome) state.buildupHome = make();
    return state.buildupHome;
  }
  if (!state.buildupAway) state.buildupAway = make();
  return state.buildupAway;
}

// ----------------------------------------------------------------------------
// Tuning
// ----------------------------------------------------------------------------

/** Their man counts as pressing the build-up inside our first 46% ... */
export const BUILDUP_PRESSER_MAX_DEPTH = 0.46;
/** ... while the ball is in our first 42%. */
export const BUILDUP_BALL_MAX_DEPTH = 0.42;
export const BUILDUP_MAX_BACK = 4;
export const BUILDUP_MIN_OUTFIELD_BACK = 2;
/** The keeper is the +1 when he plays: a sweeper keeper or a side that builds through him. */
export const GK_PLUS_ONE_MIN_SUPPORT = 0.55;
/** A released man level with or behind the ball steps up past it, into the clearest pocket between their lines. */
export const RELEASED_MIN_AHEAD = 0.05;
export const RELEASED_POCKET_AHEAD = [0.05, 0.09, 0.13, 0.17] as const;
export const RELEASED_POCKET_LATERAL = [-0.05, 0, 0.05] as const;
/** ...but never into the ball's own zone (that is the short option's, not his). */
export const RELEASED_BALL_ZONE_CLEAR = 0.15;
/** The +1 is judged once the same first-line man has had the ball this long (the shape has had time). */
export const BUILDUP_SETTLED_SEC = 0.8;
/** A back-unit man is "behind the ball" up to this far ahead of it. */
export const BACK_UNIT_AHEAD_TOLERANCE = 0.03;
/** Their pressers this central (mean lateral off the middle) -> the centre-backs split wide. */
export const PRESSERS_CENTRAL_LATERAL = 0.13;
export const CB_SPLIT_WIDE_Y = 0.23;
export const CB_SPLIT_NARROW_Y = 0.13;
/** Narrow centre-backs draw their strikers in: the full-backs go up this much. */
export const FB_PUSH_ON_NARROW = 0.04;
/** Stones-style centre-back steps up beside the pivot (3-2-4-1 box). */
export const STONES_STEP_AHEAD = 0.12;
export const STONES_STEP_LATERAL = 0.08;
export const STONES_MAX_PRESSERS = 2;
/** Keeper's triangle: 5 m (0.048) behind the pressed man on the ball. */
export const GK_TRIANGLE_BEHIND = 0.048;
export const GK_TRIANGLE_PRESS_RADIUS = 0.12;
export const BUILDUP_FRAME_REFRESH_TICKS = 12;

/** Bait: the man on the ball stops it under his sole while their nearest man stands this far off ... */
export const BAIT_MIN_OPP_DIST = 0.1;
export const BAIT_MAX_OPP_DIST = 0.22;
/** ... and is not closing him down this fast already. */
export const BAIT_MAX_APPROACH = 0.05;
export const BAIT_MIN_IQ = 76;
export const BAIT_MIN_COMPOSURE = 75;
export const BAIT_PAUSE_MIN_SEC = 0.55;
export const BAIT_PAUSE_MAX_SEC = 0.95;
export const BAIT_COOLDOWN_SEC = 6;
/** The bait worked: their man came this much closer while he waited. */
export const BAIT_DRAWN_CLOSE = 0.035;

/** Short-to-long: this share of the short options are marked ... */
export const BYPASS_MARKED_SHARE = 0.6;
export const BYPASS_SHORT_RADIUS = 0.25;
export const BYPASS_MARK_RADIUS = 0.05;
/** ... with at least this many of them up in our third. */
export const BYPASS_MIN_HIGH_PRESSERS = 3;
export const BYPASS_HIGH_PRESS_DEPTH = 0.36;
/** A lure (short ball between the keeper and a centre-back) is fresh this long. */
export const BYPASS_LURE_SEC = 3;
export const BYPASS_ACTIVE_SEC = 2.5;
export const BYPASS_MIN_LONG_DIST = 0.26;
/** EPV of the ball over the press for a passer who reads it (before his read weight). */
export const BYPASS_EPV_BONUS = 0.008;
/**
 * v12.47 danger clear: a back-unit man closed down this tight in his own third with this many of them up
 * hits it long to the 9 / a wide man even when he does not read the press - the safe ball of a side
 * that cannot play through it.
 */
export const BYPASS_DANGER_CARRIER_DIST = 0.07;
export const BYPASS_DANGER_MAX_DEPTH = 0.34;
export const BYPASS_DANGER_MIN_HIGH = 2;
/** Chance a raw passer still sees the safe long ball (scaled down as he gets sharper - he reads it instead). */
export const BYPASS_CLEAR_CHANCE = 0.62;
/** EPV pull of that safe long ball (a panic ball: less than the read one at the top end). */
export const BYPASS_CLEAR_EPV_BONUS = 0.011;
/** The dropping 9 comes this far toward the ball (drags his centre-back with him). */
export const DROP_NINE_COME_SHORT = 0.07;

/** 2019 goal-kick law: both centre-backs take it inside the box, split wide (wider under a press). */
export const GOAL_KICK_CB_DEPTH = 0.085;
export const GOAL_KICK_CB_HALF_WIDTH = 0.22;
export const GOAL_KICK_CB_HALF_WIDTH_PRESSED = 0.25;

const CB_SUBS = new Set(['CB']);
const FB_SUBS = new Set(['LB', 'RB', 'LWB', 'RWB']);
const WIDE_ATTACK_SUBS = new Set(['LW', 'RW', 'LM', 'RM', 'LWB', 'RWB']);

// ----------------------------------------------------------------------------
// Reading
// ----------------------------------------------------------------------------

/** 0..1 how well the side as a whole knows the build-up shape (mean IQ and the chemistry). */
export function resolveTeamBuildupDiscipline(agents: readonly PlayerAgentState[], doctrine: Pick<TeamTacticalDoctrine, 'teamChemistry'>): number {
  let s = 0;
  let n = 0;
  for (let i = 1; i < agents.length; i += 1) {
    s += resolveAgentFootballIq(agents[i].profile);
    n += 1;
  }
  const iq = n > 0 ? s / n : 70;
  const iqN = clamp((iq - 55) / 35, 0, 1);
  const chem = clamp((doctrine.teamChemistry - 45) / 50, 0, 1);
  return clamp(0.45 + (iqN * 0.75 + chem * 0.25) * 0.55, 0.45, 1);
}

/** Opponents pressing our build-up: outfielders inside our first 46%. */
export function countBuildupPressers(oppAgents: readonly PlayerAgentState[], isHome: boolean): number {
  let n = 0;
  for (let i = 1; i < oppAgents.length; i += 1) {
    if (getAttackDepth(isHome, oppAgents[i].x) <= BUILDUP_PRESSER_MAX_DEPTH) n += 1;
  }
  return n;
}

export function keeperCountsAsPlusOne(
  keeper: Pick<PlayerAgentState, 'profile'> | undefined,
  doctrine: Pick<TeamTacticalDoctrine, 'gkBuildupSupport'>,
): boolean {
  if (!keeper) return false;
  return (
    keeper.profile.playstyles.includes('sweeper_keeper') ||
    keeper.profile.assignedRole === 'sweeper_keeper' ||
    doctrine.gkBuildupSupport >= GK_PLUS_ONE_MIN_SUPPORT
  );
}

function isStonesCandidate(a: PlayerAgentState, doctrine: Pick<TeamTacticalDoctrine, 'tactic'>): boolean {
  if (a.profile.subPosition !== 'CB') return false;
  if (doctrine.tactic !== 'possession' && doctrine.tactic !== 'balanced') return false;
  if (a.profile.playstyles.includes('ball_playing_cb') || a.profile.assignedRole === 'ball_playing_cb') return true;
  return resolveAgentFootballIq(a.profile) >= 80 && a.profile.attrs.pas >= 78;
}

/**
 * The +1 back unit for this build-up picture: their pressers + 1 (the keeper counted when he plays,
 * at least two and at most four outfielders), who it is, and the shape it takes.
 */
export function resolveBuildupBackUnit(params: {
  agents: readonly PlayerAgentState[];
  oppAgents: readonly PlayerAgentState[];
  isHome: boolean;
  doctrine: Pick<TeamTacticalDoctrine, 'gkBuildupSupport' | 'tactic'>;
  carrierIdx: number;
  lavolpianaSlot: number;
}): BuildupBackUnit {
  const { agents, oppAgents, isHome, doctrine, carrierIdx, lavolpianaSlot } = params;
  const oppPressCount = countBuildupPressers(oppAgents, isHome);
  const target = Math.min(BUILDUP_MAX_BACK, oppPressCount + 1);
  const gkCounts = keeperCountsAsPlusOne(agents[0], doctrine);
  const outfieldBack = clamp(target - (gkCounts ? 1 : 0), BUILDUP_MIN_OUTFIELD_BACK, BUILDUP_MAX_BACK);

  // their pressers central or wide
  let latSum = 0;
  let latN = 0;
  for (let i = 1; i < oppAgents.length; i += 1) {
    if (getAttackDepth(isHome, oppAgents[i].x) <= BUILDUP_PRESSER_MAX_DEPTH) {
      latSum += Math.abs(oppAgents[i].y - 0.5);
      latN += 1;
    }
  }
  const cbWide = latN > 0 && latSum / latN < PRESSERS_CENTRAL_LATERAL;

  const cbs: number[] = [];
  const fbs: number[] = [];
  for (let i = 1; i < agents.length; i += 1) {
    const sp = agents[i].profile.subPosition;
    if (CB_SUBS.has(sp)) cbs.push(i);
    else if (FB_SUBS.has(sp)) fbs.push(i);
  }
  // Stones step: a ball-playing centre-back walks into midfield when the press is light
  let stonesIdx = -1;
  if (cbs.length === 2 && lavolpianaSlot < 0 && oppPressCount <= STONES_MAX_PRESSERS) {
    let best = -1;
    for (const c of cbs) {
      if (c === carrierIdx) continue;
      if (!isStonesCandidate(agents[c], doctrine)) continue;
      const q = resolveAgentFootballIq(agents[c].profile) + agents[c].profile.attrs.pas * 0.5;
      if (q > best) {
        best = q;
        stonesIdx = c;
      }
    }
  }
  // the full-back who stays (asymmetric three): the less attacking one
  let stayFb = -1;
  if (fbs.length >= 2) {
    stayFb = fbs.reduce((b, f) =>
      agents[f].profile.overlapBias < agents[b].profile.overlapBias ||
      (agents[f].profile.overlapBias === agents[b].profile.overlapBias && f < b)
        ? f
        : b,
    );
  }
  const scored: { idx: number; score: number }[] = [];
  for (let i = 1; i < agents.length; i += 1) {
    if (i === stonesIdx) continue;
    const p = agents[i].profile;
    let score = 0;
    if (CB_SUBS.has(p.subPosition)) score = 3;
    else if (i === lavolpianaSlot) score = 2.8;
    else if (p.subPosition === 'CDM') score = 2;
    else if (i === stayFb) score = 1.8;
    else if (FB_SUBS.has(p.subPosition)) score = 1;
    else if (p.subPosition === 'CM') score = 0.5;
    else score = 0;
    scored.push({ idx: i, score: score - getAttackDepth(isHome, agents[i].x) * 0.2 });
  }
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const backIdxs = scored.slice(0, outfieldBack).map((s) => s.idx);
  const releasedIdxs = scored.slice(outfieldBack).map((s) => s.idx).filter((i) => i !== carrierIdx);
  if (stonesIdx > 0) releasedIdxs.push(stonesIdx);

  let variant: BuildupVariant;
  if (cbs.length >= 3) variant = 'three_back';
  else if (lavolpianaSlot >= 0 && backIdxs.includes(lavolpianaSlot)) variant = 'lavolpiana';
  else if (stonesIdx > 0) variant = 'stones_pivot';
  else if (stayFb > 0 && backIdxs.includes(stayFb) && backIdxs.length >= 3) variant = 'asymmetric_fb';
  else if (gkCounts) variant = 'gk_plus_one';
  else variant = 'two_cb';

  return { oppPressCount, target, gkCounts, backIdxs, releasedIdxs, variant, stonesIdx, cbWide };
}

function nearestOpp(p: SimVec2, opps: readonly PlayerAgentState[]): { idx: number; d: number } {
  let idx = -1;
  let d = 9;
  for (let i = 1; i < opps.length; i += 1) {
    const dd = Math.hypot(opps[i].x - p.x, opps[i].y - p.y);
    if (dd < d) {
      d = dd;
      idx = i;
    }
  }
  return { idx, d };
}

/**
 * The side's build-up frame (refreshed every 0.2 s): the back unit, the spots it takes (split / narrow
 * centre-backs, the shape of the variant), the released men's floor and the keeper's triangle.
 * Null when the side is not building from the back.
 */
export function buildBuildupFrame(params: {
  state: PitchSimState;
  isHome: boolean;
  agents: PlayerAgentState[];
  oppAgents: PlayerAgentState[];
  doctrine: TeamTacticalDoctrine;
  carrier: PlayerAgentState | null;
  lavolpianaSlot: number;
  tickIdx: number;
}): BuildupFrame | null {
  const { state, isHome, agents, oppAgents, doctrine, carrier, lavolpianaSlot, tickIdx } = params;
  const side = getBuildupSide(state, isHome);
  if (state.director || state.restart || state.kickoffPending || state.varReview) {
    side.frame = null;
    return null;
  }
  if (!carrier) {
    // our own pass in flight: the shape holds until the receiver has it
    const ownFlight = state.ball.ownerIdx === null && state.ball.passTargetTeamIsHome === isHome;
    if (ownFlight && side.frame && tickIdx - side.frame.tick < 150) return side.frame;
    side.frame = null;
    return null;
  }
  const ballDepth = getAttackDepth(isHome, state.ball.x);
  if (ballDepth > BUILDUP_BALL_MAX_DEPTH) {
    side.frame = null;
    return null;
  }
  const prev = side.frame;
  if (prev && prev.carrierIdx === carrier.slotIndex && tickIdx - prev.tick < BUILDUP_FRAME_REFRESH_TICKS) {
    // keep the keeper's triangle on the live carrier
    prev.gkTriangle = resolveGkTriangle(isHome, carrier, oppAgents, prev.gkCounts);
    return prev;
  }
  const unit = resolveBuildupBackUnit({
    agents,
    oppAgents,
    isHome,
    doctrine,
    carrierIdx: carrier.slotIndex,
    lavolpianaSlot,
  });
  // the first line's job only: once a released man has it, the ball is past the first line (phase 2)
  if (carrier.slotIndex !== 0 && !unit.backIdxs.includes(carrier.slotIndex)) {
    side.frame = null;
    return null;
  }
  const discipline = resolveTeamBuildupDiscipline(agents, doctrine);
  const spots: (SimVec2 | null)[] = Array.from<SimVec2 | null>({ length: 11 }).fill(null);
  const backDepth = clamp(Math.min(ballDepth, 0.3), 0.08, 0.3);

  // centre-backs: split wide against central pressers, narrow against wide ones
  const cbsInUnit = unit.backIdxs.filter((i) => agents[i].profile.subPosition === 'CB');
  const halfW = unit.variant === 'lavolpiana' ? 0.2 : unit.cbWide ? CB_SPLIT_WIDE_Y : CB_SPLIT_NARROW_Y;
  if (cbsInUnit.length === 2 && unit.variant !== 'three_back') {
    const sorted = [...cbsInUnit].sort((a, b) => agents[a].y - agents[b].y || a - b);
    spots[sorted[0]] = { x: atkX(isHome, backDepth), y: 0.5 - halfW };
    spots[sorted[1]] = { x: atkX(isHome, backDepth), y: 0.5 + halfW };
  } else if (cbsInUnit.length >= 3) {
    const sorted = [...cbsInUnit].sort((a, b) => agents[a].y - agents[b].y || a - b);
    const w = unit.cbWide ? 0.25 : 0.2;
    sorted.forEach((c, k) => {
      const t = sorted.length > 1 ? k / (sorted.length - 1) : 0.5;
      spots[c] = { x: atkX(isHome, backDepth + (k === 1 ? -0.02 : 0)), y: 0.5 - w + t * 2 * w };
    });
  }
  // La Volpiana pivot between the split centre-backs
  if (unit.variant === 'lavolpiana' && lavolpianaSlot > 0) {
    spots[lavolpianaSlot] = { x: atkX(isHome, Math.max(0.06, backDepth - 0.015)), y: 0.5 };
  }
  // asymmetric three: the staying full-back tucks in beside his centre-back
  if (unit.variant === 'asymmetric_fb') {
    for (const i of unit.backIdxs) {
      const sp = agents[i].profile.subPosition;
      if (!FB_SUBS.has(sp)) continue;
      const s = agents[i].y < 0.5 ? -1 : 1;
      spots[i] = { x: atkX(isHome, backDepth + 0.01), y: 0.5 + s * 0.3 };
    }
  }
  // Stones: into midfield beside the pivot (3-2-4-1 box)
  if (unit.stonesIdx > 0) {
    const s = agents[unit.stonesIdx].y < 0.5 ? -1 : 1;
    spots[unit.stonesIdx] = {
      x: atkX(isHome, clamp(ballDepth + STONES_STEP_AHEAD, 0.24, 0.5)),
      y: 0.5 + s * STONES_STEP_LATERAL,
    };
    side.stonesIdx = unit.stonesIdx;
    side.stonesAt = state.simTime;
  }
  // released men left level with / behind the ball: the clearest pocket a step past it, out of the
  // ball's zone (between their lines, not in the traffic round the ball)
  for (const r of unit.releasedIdxs) {
    if (r === unit.stonesIdx || r === carrier.slotIndex) continue;
    const a = agents[r];
    const push = !unit.cbWide && FB_SUBS.has(a.profile.subPosition) ? FB_PUSH_ON_NARROW : 0;
    if (getAttackDepth(isHome, a.x) >= ballDepth + RELEASED_MIN_AHEAD + push) continue;
    let best: SimVec2 | null = null;
    let bestScore = -9;
    for (const ahead of RELEASED_POCKET_AHEAD) {
      for (const dy of RELEASED_POCKET_LATERAL) {
        const p = { x: atkX(isHome, clamp(ballDepth + ahead + push, 0.06, 0.62)), y: clamp(a.y + dy, 0.06, 0.94) };
        if (Math.hypot(p.x - carrier.x, p.y - carrier.y) < RELEASED_BALL_ZONE_CLEAR) continue;
        const score = relationalSpotClearance(p, oppAgents) - ahead * 0.4 - Math.abs(dy) * 0.5;
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
    }
    spots[r] = best;
  }
  const frame: BuildupFrame = {
    ...unit,
    tick: tickIdx,
    carrierIdx: carrier.slotIndex,
    ballDepth,
    discipline,
    gkTriangle: resolveGkTriangle(isHome, carrier, oppAgents, unit.gkCounts),
    spots,
  };
  side.frame = frame;
  return frame;
}

function resolveGkTriangle(
  isHome: boolean,
  carrier: PlayerAgentState,
  oppAgents: readonly PlayerAgentState[],
  gkCounts: boolean,
): SimVec2 | null {
  if (!gkCounts || carrier.slotIndex === 0) return null;
  const cd = getAttackDepth(isHome, carrier.x);
  if (cd > 0.34) return null;
  if (nearestOpp(carrier, oppAgents).d > GK_TRIANGLE_PRESS_RADIUS) return null;
  const depth = clamp(cd - GK_TRIANGLE_BEHIND, 0.02, 0.16);
  return { x: atkX(isHome, depth), y: clamp(lerp(0.5, carrier.y, 0.5), 0.36, 0.64) };
}

/**
 * Off-ball target under the build-up frame. Back-unit men hold their spot behind the ball; the
 * released men get up between the lines (nobody else hangs behind the ball). The weight is the side's
 * discipline: a sharp side keeps it, a raw one leaves men loitering behind the ball.
 */
export function applyBuildupToSupportTarget(params: {
  state: PitchSimState;
  isHome: boolean;
  frame: BuildupFrame | null;
  agent: PlayerAgentState;
  idx: number;
  targetX: number;
  targetY: number;
  sprintDemand: number;
}): { x: number; y: number; sprintDemand: number } {
  const { state, isHome, frame, agent, idx } = params;
  let { targetX, targetY, sprintDemand } = params;
  if (!frame || idx === 0 || idx === frame.carrierIdx) return { x: targetX, y: targetY, sprintDemand };
  const stats = getBuildupStats(state, isHome);
  const w = frame.discipline;
  const spot = frame.spots[idx];
  if (frame.backIdxs.includes(idx)) {
    agent.masteryRole = 'back_unit';
    if (spot) {
      targetX = lerp(targetX, spot.x, w);
      targetY = lerp(targetY, spot.y, w);
    }
    // behind the ball (a level step at most)
    const maxDepth = frame.ballDepth + BACK_UNIT_AHEAD_TOLERANCE;
    if (getAttackDepth(isHome, targetX) > maxDepth) {
      targetX = lerp(targetX, atkX(isHome, maxDepth), w);
    }
    return { x: targetX, y: targetY, sprintDemand };
  }
  if (idx === frame.stonesIdx && spot) {
    agent.masteryRole = 'stones_step';
    stats.stonesTicks += 1;
    return { x: lerp(targetX, spot.x, w), y: lerp(targetY, spot.y, w), sprintDemand: Math.max(sprintDemand, 0.78) };
  }
  if (frame.releasedIdxs.includes(idx)) {
    agent.masteryRole = 'released_between_lines';
    stats.releasedTicks += 1;
    // the pocket between their lines picked in the frame (only a man left level with / behind the ball)
    if (spot) {
      targetX = lerp(targetX, spot.x, w);
      targetY = lerp(targetY, spot.y, w);
    }
  }
  return { x: targetX, y: targetY, sprintDemand };
}

/** The keeper's build-up spot (his triangle under a press), or null to leave him. */
export function readBuildupKeeperSpot(state: PitchSimState, isHome: boolean): SimVec2 | null {
  const side = isHome ? state.buildupHome : state.buildupAway;
  const f = side?.frame;
  if (!f || !f.gkTriangle) return null;
  getBuildupStats(state, isHome).gkTriangleTicks += 1;
  return f.gkTriangle;
}

// ----------------------------------------------------------------------------
// Press-bait pause (De Zerbi)
// ----------------------------------------------------------------------------

export interface PressBaitDecision {
  pauseSec: number;
  pose: 'trap_sole_kill' | 'dribble_slow_stalk';
  oppIdx: number;
  oppDist: number;
}

/**
 * The man on the ball (a centre-back or pivot with the head for it, in a side that plays) stops it
 * under his sole while their nearest man stands off: he waits for him to jump, then plays behind him.
 */
export function evaluatePressBaitPause(params: {
  state: PitchSimState;
  isHome: boolean;
  carrier: PlayerAgentState;
  oppAgents: readonly PlayerAgentState[];
  doctrine: TeamTacticalDoctrine;
}): PressBaitDecision | null {
  const { state, isHome, carrier, oppAgents, doctrine } = params;
  if (carrier.slotIndex === 0 || state.director || state.restart || state.thirdMan || state.oneTwoWall.active) return null;
  const side = getBuildupSide(state, isHome);
  if (state.simTime < side.baitCooldownUntil) return null;
  const depth = getAttackDepth(isHome, carrier.x);
  if (depth > 0.45) return null;
  const sp = carrier.profile.subPosition;
  const role = carrier.profile.assignedRole;
  const isPivot = sp === 'CDM' || role === 'regista' || role === 'ball_winner_anchor';
  if (sp !== 'CB' && !isPivot) return null;
  const styleFits =
    doctrine.tactic === 'possession' ||
    doctrine.tactic === 'balanced' ||
    carrier.profile.playstyles.includes('ball_playing_cb') ||
    role === 'ball_playing_cb' ||
    role === 'regista';
  if (!styleFits) return null;
  const iq = resolveAgentFootballIq(carrier.profile);
  const comp = resolveAgentComposure(carrier.profile, { staminaPct: carrier.staminaPct, teamComposure: doctrine.composure });
  if (iq < BAIT_MIN_IQ || comp < BAIT_MIN_COMPOSURE) return null;
  const near = nearestOpp(carrier, oppAgents);
  if (near.idx < 0 || near.d < BAIT_MIN_OPP_DIST || near.d > BAIT_MAX_OPP_DIST) return null;
  const o = oppAgents[near.idx];
  const tx = carrier.x - o.x;
  const ty = carrier.y - o.y;
  const tl = Math.max(1e-4, Math.hypot(tx, ty));
  const approach = (o.vx * tx + o.vy * ty) / tl;
  if (approach > BAIT_MAX_APPROACH) return null;
  // he sees the chance by his head for it
  const skill = clamp(((iq - BAIT_MIN_IQ) / 20) * 0.6 + ((comp - BAIT_MIN_COMPOSURE) / 20) * 0.4, 0, 1);
  const key = `bait|${state.homeTeamId}|${state.awayTeamId}|${isHome ? 1 : 0}|${state.ball.touchSeq ?? 0}|${carrier.slotIndex}`;
  if (hashUnit(key) >= 0.35 + skill * 0.5) return null;
  const pauseSec = lerp(BAIT_PAUSE_MIN_SEC, BAIT_PAUSE_MAX_SEC, hashUnit(`${key}|len`));
  return {
    pauseSec,
    pose: hashUnit(`${key}|pose`) < 0.55 ? 'trap_sole_kill' : 'dribble_slow_stalk',
    oppIdx: near.idx,
    oppDist: near.d,
  };
}

/** The bait pause starts (the carrier decision holds the ball for `pauseSec`). */
export function notePressBaitStart(state: PitchSimState, isHome: boolean, carrierIdx: number, bait: PressBaitDecision): void {
  const side = getBuildupSide(state, isHome);
  side.baitCooldownUntil = state.simTime + BAIT_COOLDOWN_SEC;
  side.bait = {
    carrierIdx,
    startTime: state.simTime,
    until: state.simTime + bait.pauseSec,
    oppIdx: bait.oppIdx,
    startOppDist: bait.oppDist,
    minOppDist: bait.oppDist,
    drawn: false,
    receiverIdx: -1,
    presserDepthAtRelease: 0,
  };
  getBuildupStats(state, isHome).baitAttempts += 1;
}

/** True while this carrier's bait pause is running (he does not decide yet). */
export function isPressBaitHolding(state: PitchSimState, isHome: boolean, carrierIdx: number): boolean {
  const side = isHome ? state.buildupHome : state.buildupAway;
  const b = side?.bait;
  return Boolean(b && b.carrierIdx === carrierIdx && b.receiverIdx < 0 && state.simTime < b.until);
}

// ----------------------------------------------------------------------------
// Short-to-long bypass
// ----------------------------------------------------------------------------

export interface ShortToLongBypass {
  /** The passer reads it (a raw / nervous one keeps playing short). */
  read: boolean;
  /** v12.47 he does not read it but, in danger, still clears it long to the 9 / a flank. */
  clear: boolean;
  targets: number[];
  dropNineIdx: number;
  runnerIdx: number;
  bonus: number;
}

/**
 * Their man-to-man press has marked the short lanes (or the side has just lured it in with a short
 * ball): the next ball goes long over it, to a dropping 9, a wide man or a runner beyond. Only a passer
 * with the head and the nerve for it plays it; the rest keep passing short into the trap.
 */
export function evaluateShortToLongBypass(params: {
  state: PitchSimState;
  isHome: boolean;
  carrier: PlayerAgentState;
  agents: readonly PlayerAgentState[];
  oppAgents: readonly PlayerAgentState[];
  doctrine: TeamTacticalDoctrine;
}): ShortToLongBypass | null {
  const { state, isHome, carrier, agents, oppAgents, doctrine } = params;
  if (state.director || state.restart) return null;
  const sp = carrier.profile.subPosition;
  const backUnit = carrier.slotIndex === 0 || sp === 'CB' || sp === 'CDM' || FB_SUBS.has(sp);
  const depth = getAttackDepth(isHome, carrier.x);
  // v12.47 the danger clear is open to anyone caught in the own third, the read press bypass to the back unit
  if (depth > (backUnit ? 0.32 : BYPASS_DANGER_MAX_DEPTH)) return null;
  let shortN = 0;
  let marked = 0;
  for (let i = 1; i < agents.length; i += 1) {
    if (i === carrier.slotIndex) continue;
    const d = Math.hypot(agents[i].x - carrier.x, agents[i].y - carrier.y);
    if (d > BYPASS_SHORT_RADIUS) continue;
    shortN += 1;
    if (nearestOpp(agents[i], oppAgents).d < BYPASS_MARK_RADIUS) marked += 1;
  }
  let high = 0;
  for (let i = 1; i < oppAgents.length; i += 1) {
    if (getAttackDepth(isHome, oppAgents[i].x) <= BYPASS_HIGH_PRESS_DEPTH) high += 1;
  }
  const side = getBuildupSide(state, isHome);
  const lure =
    backUnit && state.simTime - side.lureAt <= BYPASS_LURE_SEC && high >= BYPASS_MIN_HIGH_PRESSERS - 1;
  const marking =
    backUnit && shortN > 0 && marked / shortN >= BYPASS_MARKED_SHARE && high >= BYPASS_MIN_HIGH_PRESSERS;
  const danger =
    depth <= BYPASS_DANGER_MAX_DEPTH &&
    high >= BYPASS_DANGER_MIN_HIGH &&
    nearestOpp(carrier, oppAgents).d < BYPASS_DANGER_CARRIER_DIST;
  if (!marking && !lure && !danger) return null;

  // the targets: a 9 who comes short (drags his centre-back), the wide men, a runner beyond
  const lineX = computeOffsideLineX(oppAgents, state.ball.x, isHome);
  const targets: number[] = [];
  let dropNineIdx = -1;
  let dropScore = -1;
  let runnerIdx = -1;
  let runnerScore = -1;
  for (let i = 1; i < agents.length; i += 1) {
    if (i === carrier.slotIndex) continue;
    const a = agents[i];
    const d = Math.hypot(a.x - carrier.x, a.y - carrier.y);
    if (d < BYPASS_MIN_LONG_DIST) continue;
    if (isInOffsidePosition(a.x, lineX, isHome)) continue;
    const p = a.profile;
    const nineish =
      p.subPosition === 'ST' &&
      (p.assignedRole === 'target_man' || p.playstyles.includes('complete_forward') || p.attrs.aer >= 80 || p.attrs.phy >= 80);
    if (nineish) {
      const s = p.attrs.aer + p.attrs.phy * 0.5;
      if (s > dropScore) {
        dropScore = s;
        dropNineIdx = i;
      }
      targets.push(i);
      continue;
    }
    if (WIDE_ATTACK_SUBS.has(p.subPosition) && Math.abs(a.y - 0.5) > 0.22) {
      targets.push(i);
      continue;
    }
    if (p.runBehindBias >= 0.5 || p.subPosition === 'ST') {
      const space = relationalSpotClearance({ x: atkX(isHome, Math.min(0.9, getAttackDepth(isHome, a.x) + 0.1)), y: a.y }, oppAgents);
      if (space > runnerScore) {
        runnerScore = space;
        runnerIdx = i;
      }
      targets.push(i);
    }
  }
  if (targets.length === 0) return null;
  // the read: IQ and composure of the passer (and the side's style for it)
  const iq = resolveAgentFootballIq(carrier.profile);
  const comp = resolveAgentComposure(carrier.profile, { staminaPct: carrier.staminaPct, teamComposure: doctrine.composure });
  const skill = clamp(((iq - 62) / 30) * 0.6 + ((comp - 62) / 30) * 0.4, 0, 1);
  const key = `bypass|${state.homeTeamId}|${state.awayTeamId}|${isHome ? 1 : 0}|${state.ball.touchSeq ?? 0}|${carrier.slotIndex}`;
  const read = (marking || lure) && hashUnit(key) < 0.08 + 0.87 * Math.pow(skill, 1.2);
  // v12.47 the raw passer in danger: no read, but the safe ball long to the 9 / flank
  const clear =
    !read && (danger || marking) && hashUnit(`${key}|clear`) < BYPASS_CLEAR_CHANCE * (0.3 + 0.7 * (1 - skill));
  const bonus = read ? BYPASS_EPV_BONUS * (0.4 + skill * 0.6) : clear ? BYPASS_CLEAR_EPV_BONUS : 0;
  return { read, clear, targets, dropNineIdx, runnerIdx, bonus };
}

/** The bypass is read: the dropping 9 / runner act on it for a moment. */
export function noteBypassRead(state: PitchSimState, isHome: boolean, bypass: ShortToLongBypass): void {
  const side = getBuildupSide(state, isHome);
  const fresh = !side.bypass || state.simTime >= side.bypass.until;
  side.bypass = {
    until: state.simTime + BYPASS_ACTIVE_SEC,
    targets: bypass.targets,
    dropNineIdx: bypass.dropNineIdx,
    runnerIdx: bypass.runnerIdx,
  };
  if (fresh) getBuildupStats(state, isHome).bypassReads += 1;
}

/** Off-ball target of the dropping 9 (comes short, drags his man) and the runner beyond him. */
export function applyBypassToSupportTarget(params: {
  state: PitchSimState;
  isHome: boolean;
  agent: PlayerAgentState;
  idx: number;
  targetX: number;
  targetY: number;
  sprintDemand: number;
}): { x: number; y: number; sprintDemand: number; active: boolean } {
  const { state, isHome, agent, idx } = params;
  const side = isHome ? state.buildupHome : state.buildupAway;
  const b = side?.bypass;
  if (!b || state.simTime >= b.until) return { x: params.targetX, y: params.targetY, sprintDemand: params.sprintDemand, active: false };
  if (idx === b.dropNineIdx) {
    agent.masteryRole = 'drop_nine';
    getBuildupStats(state, isHome).dropNineTicks += 1;
    const d = getAttackDepth(isHome, agent.x);
    return {
      x: atkX(isHome, clamp(d - DROP_NINE_COME_SHORT, 0.4, 0.8)),
      y: clamp(lerp(agent.y, 0.5, 0.3), 0.2, 0.8),
      sprintDemand: Math.max(params.sprintDemand, 0.86),
      active: true,
    };
  }
  return { x: params.targetX, y: params.targetY, sprintDemand: params.sprintDemand, active: false };
}

/** A pass was struck in the build-up: lure / long-over-the-press / short-into-the-trap bookkeeping. */
export function noteBuildupPass(params: {
  state: PitchSimState;
  isHome: boolean;
  passer: PlayerAgentState;
  receiver: PlayerAgentState;
  isLong: boolean;
  bypass: ShortToLongBypass | null;
}): void {
  const { state, isHome, passer, receiver, isLong, bypass } = params;
  const side = getBuildupSide(state, isHome);
  const stats = getBuildupStats(state, isHome);
  const deep = (a: PlayerAgentState) => a.slotIndex === 0 || a.profile.subPosition === 'CB';
  if (!isLong && deep(passer) && deep(receiver) && getAttackDepth(isHome, receiver.x) <= 0.3) {
    side.lureAt = state.simTime;
  }
  if (bypass) {
    if (isLong && bypass.clear && bypass.targets.includes(receiver.slotIndex)) {
      stats.dangerClears += 1;
    } else if (isLong && bypass.read && bypass.targets.includes(receiver.slotIndex)) {
      stats.bypassLongPlayed += 1;
      side.pendingLong = {
        receiverIdx: receiver.slotIndex,
        startTime: state.simTime,
        startDepth: getAttackDepth(isHome, state.ball.x),
      };
    } else if (!isLong && Math.hypot(receiver.x - passer.x, receiver.y - passer.y) < BYPASS_SHORT_RADIUS) {
      stats.shortPersist += 1;
    }
  }
  const bait = side.bait;
  if (bait && bait.carrierIdx === passer.slotIndex && bait.receiverIdx < 0) {
    const opps = isHome ? state.awayAgents : state.homeAgents;
    const o = opps[bait.oppIdx];
    bait.receiverIdx = receiver.slotIndex;
    bait.presserDepthAtRelease = o ? getAttackDepth(isHome, o.x) : 0;
  }
}

// ----------------------------------------------------------------------------
// Goal kick (2019 law)
// ----------------------------------------------------------------------------

/** Where the two centre-backs take a short goal kick: inside the box, split wide (wider when pressed). */
export function resolveGoalKickCbSplit(pressersNearBox: number): { depth: number; halfWidth: number } {
  return {
    depth: GOAL_KICK_CB_DEPTH,
    halfWidth: pressersNearBox >= 2 ? GOAL_KICK_CB_HALF_WIDTH_PRESSED : GOAL_KICK_CB_HALF_WIDTH,
  };
}

// ----------------------------------------------------------------------------
// Observer
// ----------------------------------------------------------------------------

/** Once per step after the team updates: +1 compliance, bait and long-ball outcomes. */
export function observeBuildup(state: PitchSimState): void {
  const owner = state.ball.ownerTeamIsHome;
  const ownerIdx = state.ball.ownerIdx;
  for (const isHome of [true, false]) {
    const side = getBuildupSide(state, isHome);
    const stats = getBuildupStats(state, isHome);
    const agents = isHome ? state.homeAgents : state.awayAgents;
    const opps = isHome ? state.awayAgents : state.homeAgents;
    const f = side.frame;
    // the +1 is judged while the first line has it (keeper or a back-unit man on the ball), once the
    // build-up has settled (the same man on it for a moment: the released men have had time to go)
    const firstLine =
      f !== null && owner === isHome && ownerIdx !== null && (ownerIdx === 0 || f.backIdxs.includes(ownerIdx));
    if (!firstLine) side.holderIdx = -1;
    else if (side.holderIdx !== ownerIdx) {
      side.holderIdx = ownerIdx;
      side.holderSince = state.simTime;
    }
    if (
      f &&
      firstLine &&
      state.simTime - side.holderSince >= BUILDUP_SETTLED_SEC &&
      !state.director &&
      !state.restart
    ) {
      const ballDepth = getAttackDepth(isHome, state.ball.x);
      if (ballDepth <= BUILDUP_BALL_MAX_DEPTH) {
        stats.frames += 1;
        let back = 0;
        for (let i = 1; i < agents.length; i += 1) {
          if (getAttackDepth(isHome, agents[i].x) <= ballDepth + BACK_UNIT_AHEAD_TOLERANCE) back += 1;
        }
        const total = back + (f.gkCounts ? 1 : 0);
        const want = clamp(f.target - (f.gkCounts ? 1 : 0), BUILDUP_MIN_OUTFIELD_BACK, BUILDUP_MAX_BACK) + (f.gkCounts ? 1 : 0);
        stats.oppPressSum += f.oppPressCount;
        stats.backCountSum += total;
        stats.targetSum += want;
        if (total < want) stats.underTicks += 1;
        else if (total <= want + 1) stats.compliantTicks += 1;
        if (total >= want + 3) stats.overloadTicks += 1;
        stats.variantTicks[f.variant] += 1;
        if (f.cbWide) stats.cbWideTicks += 1;
        else stats.cbNarrowTicks += 1;
      }
    }
    // bait: did their man come, and did the ball go behind him?
    const b = side.bait;
    if (b) {
      const o = opps[b.oppIdx];
      const carrier = agents[b.carrierIdx];
      if (o && carrier && b.receiverIdx < 0) {
        const d = Math.hypot(o.x - carrier.x, o.y - carrier.y);
        if (d < b.minOppDist) b.minOppDist = d;
        if (!b.drawn && b.startOppDist - b.minOppDist >= BAIT_DRAWN_CLOSE) {
          b.drawn = true;
          stats.baitDrawn += 1;
        }
      }
      if (owner === !isHome || (state.restart && state.restart.teamIsHome !== isHome)) {
        stats.baitLost += 1;
        side.bait = null;
      } else if (b.receiverIdx >= 0 && owner === isHome && ownerIdx === b.receiverIdx) {
        const rd = getAttackDepth(isHome, agents[b.receiverIdx].x);
        if (rd > b.presserDepthAtRelease) stats.baitPlayedBehind += 1;
        side.bait = null;
      } else if (state.simTime - b.startTime > 6) {
        side.bait = null;
      }
    }
    // the long ball over the press: kept (we have it 3 s on, or it was won) or lost
    const pl = side.pendingLong;
    if (pl) {
      if (owner === !isHome || (state.restart && state.restart.teamIsHome !== isHome)) {
        stats.bypassLongLost += 1;
        side.pendingLong = null;
      } else if (owner === isHome && ownerIdx !== null && state.simTime - pl.startTime >= 0.4) {
        stats.bypassLongKept += 1;
        side.pendingLong = null;
      } else if (state.simTime - pl.startTime > 5) {
        side.pendingLong = null;
      }
    }
    if (side.bypass && state.simTime >= side.bypass.until) side.bypass = null;
  }
}
