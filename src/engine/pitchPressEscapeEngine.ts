/**
 * v12.46.0 press escape: the six press-breaking principles read live by all 22 players.
 *
 * Nothing here fires on a clock. Every principle starts from the pitch picture:
 *   - the opponent's shape memory (where each of them stood a moment ago, a slow average of his
 *     position) tells who has jumped out to press and which spot he left behind him;
 *   - cover shadows (a presser standing on the line from the ball to a team-mate) tell which pass is
 *     closed and who is free behind it;
 *   - lane safety and the offside line tell which of the open men can be found.
 * A team-mate only takes the job when he has *read* it: the chance and the delay come from his football
 * IQ, passing, composure and the side's chemistry (`resolveEscapeReadSkill`). The passer only values the
 * relay when he reads it too. A low-IQ side therefore stands still while the press closes, a sharp
 * side plays round it.
 *
 * Deterministic: shape memory is a pure filter of positions, every "did he read it" roll is a hash of
 * the situation (`hashUnit`), no sim RNG is drawn, so 1x / 2x / 4x runs stay identical.
 */
import type {
  PitchSimState,
  PlayerAgentState,
  SimVec2,
  TacticalMasteryRoleId,
  TeamTacticalDoctrine,
} from './pitchSimTypes';
import { hashUnit, computeOffsideLineX, isInOffsidePosition } from './pitchOffsideEngine';
import { relationalLaneSafety, relationalSpotClearance } from './pitchRelationalSpatialAi';
import { clamp, getAttackDepth, lerp, pointToSegmentDistance } from './pitchSkillBallPhysics';
import { resolveAgentComposure, resolveAgentFootballIq } from './pitchTacticalParams';
import { readDefensiveHeight } from './pitchTacticalGrammar';

// ----------------------------------------------------------------------------
// Principles, state and telemetry
// ----------------------------------------------------------------------------

export const PRESS_ESCAPE_PRINCIPLES = [
  'channeling_free_man',
  'follow_press_pocket',
  'skip_to_third_man',
  'exploit_jumped_mf_gap',
  'open_body_behind_one_touch',
  'diagonal_45_direct_behind',
] as const;
export type PressEscapePrinciple = (typeof PRESS_ESCAPE_PRINCIPLES)[number];

export interface PressEscapeSlot {
  principle: PressEscapePrinciple;
  role: TacticalMasteryRoleId;
  x: number;
  y: number;
  sprint: number;
}

export interface PressEscapePocket {
  principle: 'follow_press_pocket' | 'exploit_jumped_mf_gap';
  jumperIdx: number;
  x: number;
  y: number;
  followerIdx: number;
  /** Side centre-back / keeper the ball goes through when the straight lane to the pocket is shut (-1 none). */
  viaIdx: number;
  /** Advanced team-mate the ball skips to, who lays it into the gap (-1 none). */
  skipIdx: number;
  /** Jumpers the ball goes past when it reaches the pocket. */
  bypassed: number;
}

export interface PressEscapePicture {
  tick: number;
  carrierIdx: number;
  seq: number;
  carrierDepth: number;
  pressed: boolean;
  jumpers: number[];
  channel: { presserIdx: number; freeIdx: number; linkIdx: number } | null;
  pocket: PressEscapePocket | null;
  skip: { bIdx: number; cIdx: number } | null;
  diag: { supporterIdx: number; runnerIdx: number } | null;
  slots: (PressEscapeSlot | null)[];
}

export interface PendingPressEscape {
  principle: PressEscapePrinciple;
  passerIdx: number;
  receiverIdx: number;
  /** The man the move is meant to end with (-1: the receiver himself). */
  thirdIdx: number;
  startTime: number;
  startDepth: number;
  /** The receiver had the ball at some point (the first pass arrived). */
  received: boolean;
}

export interface PressEscapeSideState {
  /** Shape memory of the OPPONENTS (slot 0..10): where each of them has been standing. */
  oppMemX: number[];
  oppMemY: number[];
  memReady: boolean;
  picture: PressEscapePicture | null;
  /** Situation key -> sim time it was first seen (reaction latency). */
  seen: Record<string, number>;
  /** Situation keys already counted as detected (this carrier). */
  detectSeen: Record<string, true>;
  seenOwner: string;
  pending: PendingPressEscape | null;
  /** Pressed possession in the own half under way. */
  episode: { startTime: number; startDepth: number } | null;
}

export interface PressEscapeStats {
  detected: Record<PressEscapePrinciple, number>;
  roleTicks: Record<PressEscapePrinciple, number>;
  attempts: Record<PressEscapePrinciple, number>;
  success: Record<PressEscapePrinciple, number>;
  fail: Record<PressEscapePrinciple, number>;
  /** Possessions in the own half with a man on the ball, escaped past halfway / lost there. */
  pressedPossessions: number;
  escapedPossessions: number;
  lostUnderPress: number;
  openBodyReceptions: number;
  openBodyOneTouches: number;
  jumpReads: number;
  /** Ticks a jumper left a pocket that another opponent filled at once (well-drilled block). */
  pocketsClosed: number;
}

function principleRecord(): Record<PressEscapePrinciple, number> {
  return {
    channeling_free_man: 0,
    follow_press_pocket: 0,
    skip_to_third_man: 0,
    exploit_jumped_mf_gap: 0,
    open_body_behind_one_touch: 0,
    diagonal_45_direct_behind: 0,
  };
}

export function createPressEscapeStats(): PressEscapeStats {
  return {
    detected: principleRecord(),
    roleTicks: principleRecord(),
    attempts: principleRecord(),
    success: principleRecord(),
    fail: principleRecord(),
    pressedPossessions: 0,
    escapedPossessions: 0,
    lostUnderPress: 0,
    openBodyReceptions: 0,
    openBodyOneTouches: 0,
    jumpReads: 0,
    pocketsClosed: 0,
  };
}

export function getPressEscapeStats(state: PitchSimState, isHome: boolean): PressEscapeStats {
  if (isHome) {
    if (!state.stats.pressEscapeHome) state.stats.pressEscapeHome = createPressEscapeStats();
    return state.stats.pressEscapeHome;
  }
  if (!state.stats.pressEscapeAway) state.stats.pressEscapeAway = createPressEscapeStats();
  return state.stats.pressEscapeAway;
}

function createSideState(): PressEscapeSideState {
  return {
    oppMemX: Array.from<number>({ length: 11 }).fill(0.5),
    oppMemY: Array.from<number>({ length: 11 }).fill(0.5),
    memReady: false,
    picture: null,
    seen: {},
    detectSeen: {},
    seenOwner: '',
    pending: null,
    episode: null,
  };
}

export function getPressEscapeSide(state: PitchSimState, isHome: boolean): PressEscapeSideState {
  if (isHome) {
    if (!state.pressEscapeHome) state.pressEscapeHome = createSideState();
    return state.pressEscapeHome;
  }
  if (!state.pressEscapeAway) state.pressEscapeAway = createSideState();
  return state.pressEscapeAway;
}

// ----------------------------------------------------------------------------
// Tuning
// ----------------------------------------------------------------------------

/** Shape memory time constant: the block's normal slide is followed, a sprint out of it is not. */
export const SHAPE_MEMORY_TAU_SEC = 1.4;
/** A presser this far out of his remembered spot toward the ball has jumped (`jumpDisp`). */
export const JUMP_MIN_DISPLACEMENT = 0.055;
/** ... while closing the ball down at least this fast (or this far out regardless). */
export const JUMP_MIN_APPROACH_SPEED = 0.04;
export const JUMP_CLEAR_DISPLACEMENT = 0.085;
/** Only a man near the ball is pressing it. */
export const JUMP_MAX_BALL_DIST = 0.26;
/** Another opponent this close to the vacated spot has closed it (chain cover). */
export const POCKET_CLOSED_RADIUS = 0.055;
/** The follower comes from this far at most. */
export const POCKET_FOLLOW_MAX_DIST = 0.26;
/** A lane below this is closed for the direct ball (skip to the third man). */
export const SKIP_DIRECT_LANE_MAX = 0.42;
/** The skip ball and the lay-off need at least this lane (v12.54 0.50 -> 0.44: the relays fire). */
export const SKIP_LANE_MIN = 0.44;
/** v12.54 the channelling link's two lanes need at least this (was a hard 0.55 that almost never held). */
export const CHANNEL_LINK_LANE_MIN = 0.45;
/** Channelling: the presser stands this close to the line to the shadowed team-mate. */
export const CHANNEL_SHADOW_DIST = 0.04;
/** The shadowed man is free with nobody within this distance. */
export const CHANNEL_FREE_RADIUS = 0.1;
/** 45-degree support distance behind-inside the pressed wide man (each axis; ~12 m off him). */
export const DIAG45_OFFSET = 0.092;
/** An escape job stands at least this far from the ball: the support ring every off-ball team-mate keeps
 *  (`BALL_ZONE_SUPPORT_CLEAR`) - its pocket is by the ball, not in the crowd on it. */
export const ESCAPE_SPOT_MIN_BALL_DIST = 0.19;
/** Their back line this high (mean depth of their back four from their goal) leaves room behind. */
export const DIAG45_HIGH_LINE = 0.27;
/** The press picture is re-read every this many ticks (0.1 s). */
export const PRESS_ESCAPE_REFRESH_TICKS = 6;
/** The picture is kept through our own pass flight for at most this many ticks (2.5 s). */
export const PICTURE_FLIGHT_HOLD_TICKS = 150;
/** Slowest reaction to a read (a read skill of 0): seconds after it appeared. */
export const ESCAPE_MAX_LATENCY_SEC = 0.5;
/** A pending escape is judged within this window. */
export const ESCAPE_WINDOW_SEC = 5;
/** ... it succeeds when the third man gets it or the ball travels this far up the pitch, kept. */
export const ESCAPE_SUCCESS_GAIN = 0.15;
/** A pressed possession in the own half ends escaped at this depth (kept) within this time. */
export const PRESSED_EPISODE_DEPTH = 0.45;
export const PRESSED_EPISODE_ESCAPE_DEPTH = 0.56;
export const PRESSED_EPISODE_MAX_SEC = 8;
export const PRESSED_CARRIER_DIST = 0.08;

const MID_SUBS = new Set(['CM', 'CDM', 'CAM', 'LM', 'RM']);
const BACK_SUBS = new Set(['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM']);
const WIDE_SUBS = new Set(['LB', 'RB', 'LWB', 'RWB', 'LM', 'RM', 'LW', 'RW']);
const OPP_MF_W_SUBS = new Set(['CM', 'CDM', 'CAM', 'LM', 'RM', 'LW', 'RW']);
const FRONT_SUBS = new Set(['ST', 'LW', 'RW', 'CAM']);

// ----------------------------------------------------------------------------
// Reading skill
// ----------------------------------------------------------------------------

/**
 * 0..1 how well a player reads a press picture and acts on it: football IQ (half), passing vision,
 * composure under the press, then the side's chemistry (how well he knows where his team-mates go).
 */
export function resolveEscapeReadSkill(
  agent: Pick<PlayerAgentState, 'profile' | 'staminaPct'>,
  doctrine: Pick<TeamTacticalDoctrine, 'composure' | 'teamChemistry'>,
): number {
  const iq = resolveAgentFootballIq(agent.profile);
  const comp = resolveAgentComposure(agent.profile, {
    staminaPct: agent.staminaPct,
    teamComposure: doctrine.composure,
  });
  const pas = agent.profile.attrs.pas;
  const ind = clamp((iq * 0.5 + pas * 0.25 + comp * 0.25 - 60) / 30, 0, 1);
  const chem = clamp((doctrine.teamChemistry - 45) / 50, 0, 1);
  return clamp(ind * 0.8 + chem * 0.2, 0, 1);
}

/** v12.47: even the rawest side sees the obvious relay now and then (floor 0.05 -> 0.09). */
export const ESCAPE_READ_FLOOR = 0.09;

/** Chance (0.09..0.95) that a player with this read skill sees a given picture at all. */
export function resolveEscapeReadChance(skill: number): number {
  return Math.max(ESCAPE_READ_FLOOR, 0.05 + 0.9 * Math.pow(clamp(skill, 0, 1), 1.3));
}

/** Seconds after the picture appeared before he acts on it. */
export function resolveEscapeLatencySec(skill: number): number {
  return (1 - clamp(skill, 0, 1)) * ESCAPE_MAX_LATENCY_SEC;
}

function teamOf(state: PitchSimState, isHome: boolean): PlayerAgentState[] {
  return isHome ? state.homeAgents : state.awayAgents;
}

function doctrineOf(state: PitchSimState, isHome: boolean): TeamTacticalDoctrine {
  return isHome ? state.homeDoctrine : state.awayDoctrine;
}

function nearestOppDist(p: SimVec2, opps: readonly PlayerAgentState[], skip = -1): number {
  let best = 9;
  for (let i = 1; i < opps.length; i += 1) {
    if (i === skip) continue;
    const d = Math.hypot(opps[i].x - p.x, opps[i].y - p.y);
    if (d < best) best = d;
  }
  return best;
}

function noteDetected(side: PressEscapeSideState, stats: PressEscapeStats, principle: PressEscapePrinciple, key: string): void {
  if (side.detectSeen[key]) return;
  side.detectSeen[key] = true;
  stats.detected[principle] += 1;
}

/** True when this player reads the situation and his reaction delay has run out. */
function readsIt(
  state: PitchSimState,
  side: PressEscapeSideState,
  agent: PlayerAgentState,
  doctrine: TeamTacticalDoctrine,
  key: string,
): boolean {
  const skill = resolveEscapeReadSkill(agent, doctrine);
  const roll = hashUnit(`pe|${state.homeTeamId}|${state.awayTeamId}|${side.seenOwner}|${key}|${agent.slotIndex}`);
  if (roll >= resolveEscapeReadChance(skill)) return false;
  const first = side.seen[key];
  if (first === undefined) {
    side.seen[key] = state.simTime;
    return resolveEscapeLatencySec(skill) <= 0;
  }
  return state.simTime - first >= resolveEscapeLatencySec(skill);
}

// ----------------------------------------------------------------------------
// Opponent shape memory and jump detection
// ----------------------------------------------------------------------------

/** Once per step: each side's memory of where the opponents have been standing. */
export function updateOpponentShapeMemory(state: PitchSimState, dt: number): void {
  const alpha = 1 - Math.exp(-dt / SHAPE_MEMORY_TAU_SEC);
  for (const isHome of [true, false]) {
    const side = getPressEscapeSide(state, isHome);
    const opps = teamOf(state, !isHome);
    const reset = !side.memReady || state.kickoffPending !== null || state.restart !== null;
    for (let i = 0; i < opps.length && i < 11; i += 1) {
      if (reset) {
        side.oppMemX[i] = opps[i].x;
        side.oppMemY[i] = opps[i].y;
      } else {
        side.oppMemX[i] += (opps[i].x - side.oppMemX[i]) * alpha;
        side.oppMemY[i] += (opps[i].y - side.oppMemY[i]) * alpha;
      }
    }
    side.memReady = true;
  }
}

export interface JumpRead {
  idx: number;
  /** How far he has come out of his spot toward the ball. */
  along: number;
  approach: number;
  fromX: number;
  fromY: number;
}

/**
 * The opponents who have jumped out of their spot to press the ball (`jumpDisp`): out toward the ball by
 * `JUMP_MIN_DISPLACEMENT` while closing it down, or by `JUMP_CLEAR_DISPLACEMENT` at all.
 */
export function readJumpedPressers(
  side: Pick<PressEscapeSideState, 'oppMemX' | 'oppMemY' | 'memReady'>,
  opps: readonly PlayerAgentState[],
  ball: SimVec2,
): JumpRead[] {
  const out: JumpRead[] = [];
  if (!side.memReady) return out;
  for (let i = 1; i < opps.length; i += 1) {
    const o = opps[i];
    const dBall = Math.hypot(o.x - ball.x, o.y - ball.y);
    if (dBall > JUMP_MAX_BALL_DIST) continue;
    const mx = side.oppMemX[i];
    const my = side.oppMemY[i];
    const ux = ball.x - mx;
    const uy = ball.y - my;
    const ul = Math.hypot(ux, uy);
    if (ul < 1e-4) continue;
    const along = ((o.x - mx) * ux + (o.y - my) * uy) / ul;
    const toBallX = ball.x - o.x;
    const toBallY = ball.y - o.y;
    const tl = Math.max(1e-4, Math.hypot(toBallX, toBallY));
    const approach = (o.vx * toBallX + o.vy * toBallY) / tl;
    if ((along >= JUMP_MIN_DISPLACEMENT && approach >= JUMP_MIN_APPROACH_SPEED) || along >= JUMP_CLEAR_DISPLACEMENT) {
      out.push({ idx: i, along, approach, fromX: mx, fromY: my });
    }
  }
  out.sort((a, b) => b.along - a.along);
  return out;
}

// ----------------------------------------------------------------------------
// The press picture (refreshed every 0.1 s while the side builds against a press)
// ----------------------------------------------------------------------------

function laneSafe(from: SimVec2, to: SimVec2, opps: readonly PlayerAgentState[], disc: number): number {
  return relationalLaneSafety(from, to, opps, disc);
}

function isOnside(state: PitchSimState, isHome: boolean, mate: PlayerAgentState): boolean {
  const lineX = computeOffsideLineX(teamOf(state, !isHome), state.ball.x, isHome);
  return !isInOffsidePosition(mate.x, lineX, isHome);
}

/** Point out of a presser's shadow on the line from the ball (he cannot reach a ball played round him). */
function outOfShadow(from: SimVec2, spot: SimVec2, shadow: PlayerAgentState): SimVec2 {
  const seg = pointToSegmentDistance(shadow.x, shadow.y, from.x, from.y, spot.x, spot.y);
  if (seg.proj <= 0.05 || seg.proj >= 0.95 || seg.dist >= 0.04) return spot;
  const side = spot.y >= shadow.y ? 1 : -1;
  return { x: spot.x, y: clamp(spot.y + side * (0.05 - seg.dist), 0.07, 0.93) };
}

/**
 * Builds (or reuses) the side's press picture. Returns null when the side is not building against
 * a press (no carrier, a dead ball, the ball past the middle third).
 */
export function refreshPressEscapePicture(params: {
  state: PitchSimState;
  isHome: boolean;
  agents: PlayerAgentState[];
  oppAgents: PlayerAgentState[];
  carrier: PlayerAgentState | null;
  tickIdx: number;
}): PressEscapePicture | null {
  const { state, isHome, agents, oppAgents, carrier, tickIdx } = params;
  const side = getPressEscapeSide(state, isHome);
  if (state.director || state.restart || state.kickoffPending || state.varReview) {
    side.picture = null;
    return null;
  }
  if (!carrier) {
    // our own pass in flight: the relay picture holds until the receiver has it
    const ownFlight = state.ball.ownerIdx === null && state.ball.passTargetTeamIsHome === isHome;
    if (ownFlight && side.picture && tickIdx - side.picture.tick < PICTURE_FLIGHT_HOLD_TICKS) return side.picture;
    side.picture = null;
    return null;
  }
  const carrierDepth = getAttackDepth(isHome, carrier.x);
  if (carrierDepth > 0.7) {
    side.picture = null;
    return null;
  }
  const seq = state.ball.touchSeq ?? 0;
  const ownerKey = `${isHome ? 'h' : 'a'}${carrier.slotIndex}`;
  if (side.seenOwner !== ownerKey) {
    side.seenOwner = ownerKey;
    side.seen = {};
    side.detectSeen = {};
  }
  const prev = side.picture;
  if (prev && prev.carrierIdx === carrier.slotIndex && tickIdx - prev.tick < PRESS_ESCAPE_REFRESH_TICKS) return prev;

  const doctrine = doctrineOf(state, isHome);
  const oppDoctrine = doctrineOf(state, !isHome);
  const disc = oppDoctrine.lineDiscipline;
  const stats = getPressEscapeStats(state, isHome);
  const dir = isHome ? 1 : -1;
  const ball: SimVec2 = { x: carrier.x, y: carrier.y };
  const nearCarrier = nearestOppDist(ball, oppAgents);
  const pressed = nearCarrier < PRESSED_CARRIER_DIST;
  const jumps = readJumpedPressers(side, oppAgents, ball);
  const slots: (PressEscapeSlot | null)[] = Array.from<PressEscapeSlot | null>({ length: 11 }).fill(null);
  const taken = new Set<number>([carrier.slotIndex, 0]);
  const picture: PressEscapePicture = {
    tick: tickIdx,
    carrierIdx: carrier.slotIndex,
    seq,
    carrierDepth,
    pressed,
    jumpers: jumps.map((j) => j.idx),
    channel: null,
    pocket: null,
    skip: null,
    diag: null,
    slots,
  };
  if (jumps.length > 0 && (!prev || prev.jumpers.length === 0)) stats.jumpReads += 1;
  // one escape pattern at a time (pocket > channel > skip > 45-degree): the rest keep their shape
  const patternTaken = (): boolean =>
    picture.pocket !== null || picture.channel !== null || picture.skip !== null || picture.diag !== null;

  // ── #2 / #4 the jumped presser's pocket ────────────────────────────────────────────────
  for (const j of jumps) {
    const pocketDepth = getAttackDepth(isHome, j.fromX);
    if (pocketDepth < carrierDepth + 0.04) continue;
    const pocket: SimVec2 = { x: j.fromX, y: j.fromY };
    if (nearestOppDist(pocket, oppAgents, j.idx) < POCKET_CLOSED_RADIUS) {
      stats.pocketsClosed += 1;
      continue;
    }
    const jumper = oppAgents[j.idx];
    const freeCb =
      (carrier.profile.subPosition === 'CB' || carrier.slotIndex === 0) &&
      OPP_MF_W_SUBS.has(jumper.profile.subPosition);
    const principle: PressEscapePocket['principle'] = freeCb ? 'exploit_jumped_mf_gap' : 'follow_press_pocket';
    let followerIdx = -1;
    let bestD = POCKET_FOLLOW_MAX_DIST;
    for (let k = 1; k < agents.length; k += 1) {
      if (taken.has(k)) continue;
      const a = agents[k];
      const sub = a.profile.subPosition;
      if (!MID_SUBS.has(sub) && !(principle === 'exploit_jumped_mf_gap' && FRONT_SUBS.has(sub))) continue;
      const d = Math.hypot(a.x - pocket.x, a.y - pocket.y);
      if (d < bestD) {
        bestD = d;
        followerIdx = k;
      }
    }
    if (followerIdx < 0) continue;
    noteDetected(side, stats, principle, `pocket|${j.idx}`);
    const follower = agents[followerIdx];
    if (!readsIt(state, side, follower, doctrine, `pocket|${j.idx}`)) continue;
    const spot = outOfShadow(ball, { x: clamp(pocket.x, 0.06, 0.94), y: clamp(pocket.y, 0.07, 0.93) }, jumper);
    let bypassed = 0;
    for (const jj of jumps) {
      const jd = getAttackDepth(isHome, oppAgents[jj.idx].x);
      if (jd > carrierDepth - 0.01 && jd < getAttackDepth(isHome, spot.x)) bypassed += 1;
    }
    let viaIdx = -1;
    let skipIdx = -1;
    const direct = laneSafe(ball, spot, oppAgents, disc);
    if (direct < SKIP_LANE_MIN) {
      // the straight ball is gone: round him through the side centre-back, or skip a line and lay it back
      let bestVia = 0;
      for (let k = 0; k < agents.length; k += 1) {
        if (k === carrier.slotIndex || k === followerIdx) continue;
        const a = agents[k];
        if (principle === 'follow_press_pocket') {
          if (!BACK_SUBS.has(a.profile.subPosition)) continue;
          if (getAttackDepth(isHome, a.x) > carrierDepth + 0.08) continue;
        } else {
          if (getAttackDepth(isHome, a.x) < getAttackDepth(isHome, spot.x) + 0.03) continue;
          if (!isOnside(state, isHome, a)) continue;
        }
        const dd = Math.hypot(a.x - ball.x, a.y - ball.y);
        if (dd < 0.08 || dd > 0.45) continue;
        const l1 = laneSafe(ball, a, oppAgents, disc);
        const l2 = laneSafe(a, spot, oppAgents, disc);
        const q = Math.min(l1, l2);
        if (q >= SKIP_LANE_MIN && q > bestVia) {
          bestVia = q;
          if (principle === 'follow_press_pocket') viaIdx = k;
          else skipIdx = k;
        }
      }
      if (viaIdx < 0 && skipIdx < 0) continue;
    }
    picture.pocket = { principle, jumperIdx: j.idx, x: spot.x, y: spot.y, followerIdx, viaIdx, skipIdx, bypassed };
    slots[followerIdx] = {
      principle,
      role: principle === 'exploit_jumped_mf_gap' ? 'gap_call' : 'follow_press_pocket',
      x: spot.x,
      y: spot.y,
      sprint: 0.92,
    };
    taken.add(followerIdx);
    if (principle === 'exploit_jumped_mf_gap' && follower.callForBallTimer <= 0 && follower.spriteActionLockTimer <= 0) {
      // the hand up: "in the gap, skip it to me"
      follower.callForBallTimer = 0.6;
    }
    break;
  }

  // ── #1 channelling: the presser's curved run shuts one side, the man behind it is free ──────────
  if (nearCarrier < 0.15) {
    let presserIdx = -1;
    let presserD = 0.15;
    for (let i = 1; i < oppAgents.length; i += 1) {
      const d = Math.hypot(oppAgents[i].x - ball.x, oppAgents[i].y - ball.y);
      if (d < presserD) {
        presserD = d;
        presserIdx = i;
      }
    }
    const presser = presserIdx > 0 ? oppAgents[presserIdx] : null;
    if (presser) {
      for (let k = 0; k < agents.length; k += 1) {
        if (k === carrier.slotIndex) continue;
        const m = agents[k];
        if (!BACK_SUBS.has(m.profile.subPosition)) continue;
        if (getAttackDepth(isHome, m.x) > carrierDepth + 0.08) continue;
        if (Math.abs(m.y - carrier.y) < 0.12) continue;
        const dm = Math.hypot(m.x - ball.x, m.y - ball.y);
        if (dm > 0.48) continue;
        const seg = pointToSegmentDistance(presser.x, presser.y, ball.x, ball.y, m.x, m.y);
        if (seg.dist >= CHANNEL_SHADOW_DIST || seg.proj < 0.06 || seg.proj > 0.72) continue;
        if (nearestOppDist(m, oppAgents) < CHANNEL_FREE_RADIUS) continue;
        noteDetected(side, stats, 'channeling_free_man', `channel|${presserIdx}|${k}`);
        if (patternTaken()) break;
        // the link: a midfielder steps outside the presser's angle between the ball and the free man
        let bestLink = -1;
        let bestSpot: SimVec2 | null = null;
        let bestQ = CHANNEL_LINK_LANE_MIN - 0.1;
        for (let l = 1; l < agents.length; l += 1) {
          if (taken.has(l) || l === k) continue;
          const lm = agents[l];
          if (!MID_SUBS.has(lm.profile.subPosition)) continue;
          if (Math.hypot(lm.x - (ball.x + m.x) / 2, lm.y - (ball.y + m.y) / 2) > 0.3) continue;
          for (const fwd of [0.08, 0.11, 0.14]) {
            for (const lat of [0, -0.04, 0.04]) {
              const cand: SimVec2 = {
                x: clamp((ball.x + m.x) / 2 + dir * fwd, 0.06, 0.94),
                y: clamp((ball.y + m.y) / 2 + lat, 0.08, 0.92),
              };
              const q = Math.min(laneSafe(ball, cand, oppAgents, disc), laneSafe(cand, m, oppAgents, disc));
              const travel = Math.hypot(lm.x - cand.x, lm.y - cand.y);
              const score = q - travel * 0.4;
              if (q >= CHANNEL_LINK_LANE_MIN && score > bestQ) {
                bestQ = score;
                bestLink = l;
                bestSpot = cand;
              }
            }
          }
        }
        if (bestLink < 0 || !bestSpot) break;
        if (!readsIt(state, side, agents[bestLink], doctrine, `channel|${presserIdx}|${k}`)) break;
        picture.channel = { presserIdx, freeIdx: k, linkIdx: bestLink };
        slots[bestLink] = { principle: 'channeling_free_man', role: 'channel_link', x: bestSpot.x, y: bestSpot.y, sprint: 0.9 };
        taken.add(bestLink);
        break;
      }
    }
  }

  // ── #3 skip to the third man: the pivot is shadowed, a man one line up drops and lays it back ───
  if (carrierDepth <= 0.44 && BACK_SUBS.has(carrier.profile.subPosition)) {
    let bIdx = -1;
    let bD = 0.32;
    for (let k = 1; k < agents.length; k += 1) {
      if (taken.has(k)) continue;
      const a = agents[k];
      if (a.profile.subPosition !== 'CM' && a.profile.subPosition !== 'CDM') continue;
      if ((a.x - carrier.x) * dir < 0.02) continue;
      const d = Math.hypot(a.x - ball.x, a.y - ball.y);
      if (d < bD) {
        bD = d;
        bIdx = k;
      }
    }
    if (bIdx > 0 && laneSafe(ball, agents[bIdx], oppAgents, disc) < SKIP_DIRECT_LANE_MAX) {
      const b = agents[bIdx];
      const bDepth = getAttackDepth(isHome, b.x);
      let cIdx = -1;
      let cQ = SKIP_LANE_MIN;
      for (let k = 1; k < agents.length; k += 1) {
        if (taken.has(k) || k === bIdx) continue;
        const c = agents[k];
        const cDepth = getAttackDepth(isHome, c.x);
        if (cDepth < bDepth + 0.05) continue;
        const d = Math.hypot(c.x - ball.x, c.y - ball.y);
        if (d < 0.16 || d > 0.44) continue;
        if (!isOnside(state, isHome, c)) continue;
        const dropSpot: SimVec2 = { x: c.x - dir * 0.04, y: c.y };
        const q = laneSafe(ball, dropSpot, oppAgents, disc);
        if (q > cQ && relationalSpotClearance(dropSpot, oppAgents) > 0.25) {
          cQ = q;
          cIdx = k;
        }
      }
      if (cIdx > 0) {
        noteDetected(side, stats, 'skip_to_third_man', `skip|${bIdx}|${cIdx}`);
        const c = agents[cIdx];
        const free = !patternTaken();
        const cReads = readsIt(state, side, c, doctrine, `skipC|${bIdx}`);
        const bReads = readsIt(state, side, b, doctrine, `skipB|${cIdx}`);
        if (free && cReads && bReads) {
          picture.skip = { bIdx, cIdx };
          slots[cIdx] = {
            principle: 'skip_to_third_man',
            role: 'skip_drop',
            x: clamp(c.x - dir * 0.04, 0.06, 0.94),
            y: c.y,
            sprint: 0.82,
          };
          // B goes round his shadow to take the lay-off facing forward, a step behind-inside C
          const inside = c.y < 0.5 ? 1 : -1;
          slots[bIdx] = {
            principle: 'skip_to_third_man',
            role: 'skip_follow',
            x: clamp(c.x - dir * 0.085, 0.06, 0.94),
            y: clamp(c.y + inside * 0.05, 0.08, 0.92),
            sprint: 0.9,
          };
          taken.add(cIdx);
          taken.add(bIdx);
        }
      }
    }
  }

  // ── #6 a wide man pressed on the touchline: a 45-degree supporter facing forward, a runner beyond ──
  if (
    pressed &&
    WIDE_SUBS.has(carrier.profile.subPosition) &&
    Math.abs(carrier.y - 0.5) >= 0.25 &&
    carrierDepth >= 0.2 &&
    carrierDepth <= 0.72
  ) {
    const inward = carrier.y < 0.5 ? 1 : -1;
    const spot: SimVec2 = {
      x: clamp(carrier.x - dir * DIAG45_OFFSET, 0.06, 0.94),
      y: clamp(carrier.y + inward * DIAG45_OFFSET, 0.08, 0.92),
    };
    let sIdx = -1;
    let sD = 0.32;
    for (let k = 1; k < agents.length; k += 1) {
      if (taken.has(k)) continue;
      const a = agents[k];
      if (!MID_SUBS.has(a.profile.subPosition) && a.profile.subPosition !== 'CDM') continue;
      const d = Math.hypot(a.x - spot.x, a.y - spot.y);
      if (d < sD) {
        sD = d;
        sIdx = k;
      }
    }
    const oppHeight = readDefensiveHeight(oppAgents, !isHome);
    let runnerIdx = -1;
    if (oppHeight >= DIAG45_HIGH_LINE) {
      let bestSpace = 0.1;
      for (let k = 1; k < agents.length; k += 1) {
        if (k === carrier.slotIndex || k === sIdx) continue;
        const r = agents[k];
        const sub = r.profile.subPosition;
        if (sub !== 'ST' && sub !== 'LW' && sub !== 'RW' && r.profile.runBehindBias < 0.5) continue;
        if (getAttackDepth(isHome, r.x) < carrierDepth + 0.12) continue;
        if (!isOnside(state, isHome, r)) continue;
        // room behind their line in his channel
        const behind: SimVec2 = { x: clamp(r.x + dir * 0.12, 0.04, 0.96), y: r.y };
        const space = relationalSpotClearance(behind, oppAgents);
        if (space > bestSpace) {
          bestSpace = space;
          runnerIdx = k;
        }
      }
    }
    if (sIdx > 0) {
      noteDetected(side, stats, 'diagonal_45_direct_behind', `diag|${carrier.slotIndex}`);
      if (!patternTaken() && readsIt(state, side, agents[sIdx], doctrine, `diag|${carrier.slotIndex}`)) {
        picture.diag = { supporterIdx: sIdx, runnerIdx };
        slots[sIdx] = { principle: 'diagonal_45_direct_behind', role: 'diag45_support', x: spot.x, y: spot.y, sprint: 0.95 };
        taken.add(sIdx);
      }
    }
  }

  // nobody's job is in the crowd on the ball: a spot nearer than that slides out along its own line
  for (let k = 1; k < slots.length; k += 1) {
    const sl = slots[k];
    if (!sl) continue;
    const dx = sl.x - ball.x;
    const dy = sl.y - ball.y;
    const d = Math.hypot(dx, dy);
    if (d >= ESCAPE_SPOT_MIN_BALL_DIST) continue;
    const ux = d > 1e-4 ? dx / d : isHome ? 1 : -1;
    const uy = d > 1e-4 ? dy / d : 0;
    sl.x = clamp(ball.x + ux * ESCAPE_SPOT_MIN_BALL_DIST, 0.06, 0.94);
    sl.y = clamp(ball.y + uy * ESCAPE_SPOT_MIN_BALL_DIST, 0.07, 0.93);
  }
  side.picture = picture;
  return picture;
}

/** The press-escape slot of a player this tick (null when he has none). */
export function readPressEscapeSlot(state: PitchSimState, isHome: boolean, idx: number): PressEscapeSlot | null {
  const side = isHome ? state.pressEscapeHome : state.pressEscapeAway;
  const pic = side?.picture;
  if (!pic) return null;
  return pic.slots[idx] ?? null;
}

/**
 * Off-ball target of a player with a press-escape job: the pocket, the link spot, the drop, the
 * 45-degree angle. His role is noted for telemetry; the ball-zone spacing leaves these men alone
 * (they come short on purpose).
 */
export function applyPressEscapeToSupportTarget(params: {
  state: PitchSimState;
  isHome: boolean;
  agent: PlayerAgentState;
  idx: number;
  targetX: number;
  targetY: number;
  sprintDemand: number;
}): { x: number; y: number; sprintDemand: number; active: boolean } {
  const { state, isHome, agent, idx } = params;
  const slot = readPressEscapeSlot(state, isHome, idx);
  if (!slot) return { x: params.targetX, y: params.targetY, sprintDemand: params.sprintDemand, active: false };
  agent.masteryRole = slot.role;
  getPressEscapeStats(state, isHome).roleTicks[slot.principle] += 1;
  if (slot.principle === 'diagonal_45_direct_behind' || slot.role === 'skip_follow') {
    // he arrives already looking forward (body open toward the attack)
    agent.openBodyTimer = Math.max(agent.openBodyTimer ?? 0, 0.3);
  }
  return { x: slot.x, y: slot.y, sprintDemand: Math.max(params.sprintDemand, slot.sprint), active: true };
}

// ----------------------------------------------------------------------------
// The passer's read: relay value of a pass that starts an escape
// ----------------------------------------------------------------------------

export interface PressEscapePassRead {
  principle: PressEscapePrinciple;
  /** EPV added to the pass (xT units). */
  bonus: number;
  thirdIdx: number;
}

/** EPV of the relay a passer who reads the picture sees in a pass (before his own read weight). */
// v12.54 doubled: at the v12.46 values the relay lost to the safe square ball almost every time (the six
// principles were read 30-240 times a side over 18 halves and played 0-3 times)
export const ESCAPE_RELAY_EPV = {
  pocketDirect: 0.009,
  pocketPerBypassed: 0.007,
  pocketVia: 0.007,
  gapSkip: 0.009,
  channelLink: 0.01,
  skipC: 0.009,
  diagSupport: 0.007,
  diagRunnerSpace: 0.008,
  completeThird: 0.012,
} as const;

/**
 * The relay a pass starts in the side's press picture, valued by the passer's own read of it: a sharp
 * passer sees the free man behind the presser and plays the man who can reach him; a raw one plays
 * what is in front of him.
 */
export function resolvePressEscapePassBonus(params: {
  state: PitchSimState;
  isHome: boolean;
  carrier: PlayerAgentState;
  receiverIdx: number;
  laneSafety: number;
}): PressEscapePassRead | null {
  const { state, isHome, carrier, receiverIdx, laneSafety } = params;
  const side = isHome ? state.pressEscapeHome : state.pressEscapeAway;
  if (!side) return null;
  const doctrine = doctrineOf(state, isHome);
  const read = resolveEscapeReadSkill(carrier, doctrine);
  const weight = 0.25 + read * 0.75;
  // the second ball of a relay already under way: the link / wall finds the man it was meant for
  const pend = side.pending;
  if (
    pend &&
    pend.received &&
    pend.receiverIdx === carrier.slotIndex &&
    pend.thirdIdx === receiverIdx &&
    state.simTime - pend.startTime < ESCAPE_WINDOW_SEC &&
    laneSafety >= 0.4
  ) {
    return { principle: pend.principle, bonus: ESCAPE_RELAY_EPV.completeThird * weight, thirdIdx: -1 };
  }
  const pic = side.picture;
  if (!pic || pic.carrierIdx !== carrier.slotIndex) return null;
  if (hashUnit(`pr|${state.homeTeamId}|${pic.seq}|${carrier.slotIndex}|${isHome ? 1 : 0}`) >= resolveEscapeReadChance(read)) {
    return null;
  }
  const pk = pic.pocket;
  if (pk) {
    if (receiverIdx === pk.followerIdx && laneSafety >= SKIP_LANE_MIN) {
      return {
        principle: pk.principle,
        bonus: (ESCAPE_RELAY_EPV.pocketDirect + pk.bypassed * ESCAPE_RELAY_EPV.pocketPerBypassed) * weight,
        thirdIdx: -1,
      };
    }
    if (receiverIdx === pk.viaIdx) {
      return { principle: pk.principle, bonus: ESCAPE_RELAY_EPV.pocketVia * weight, thirdIdx: pk.followerIdx };
    }
    if (receiverIdx === pk.skipIdx) {
      return { principle: pk.principle, bonus: ESCAPE_RELAY_EPV.gapSkip * weight, thirdIdx: pk.followerIdx };
    }
  }
  if (pic.channel && receiverIdx === pic.channel.linkIdx) {
    return { principle: 'channeling_free_man', bonus: ESCAPE_RELAY_EPV.channelLink * weight, thirdIdx: pic.channel.freeIdx };
  }
  if (pic.skip && receiverIdx === pic.skip.cIdx) {
    return { principle: 'skip_to_third_man', bonus: ESCAPE_RELAY_EPV.skipC * weight, thirdIdx: pic.skip.bIdx };
  }
  if (pic.diag && receiverIdx === pic.diag.supporterIdx) {
    const runnerBonus = pic.diag.runnerIdx > 0 ? ESCAPE_RELAY_EPV.diagRunnerSpace : 0;
    return {
      principle: 'diagonal_45_direct_behind',
      bonus: (ESCAPE_RELAY_EPV.diagSupport + runnerBonus) * weight,
      thirdIdx: pic.diag.runnerIdx,
    };
  }
  return null;
}

/**
 * v12.54 the read relay wins the tie: a passer whose own read made the offer plays it when it is worth
 * within this much (xT) of the best ball on, and is likely enough to arrive.
 */
export const ESCAPE_PICK_SLACK = 0.006;
export const ESCAPE_PICK_MIN_PCOMP = 0.6;

/** A pass that starts (or completes) an escape was played. */
export function notePressEscapePass(params: {
  state: PitchSimState;
  isHome: boolean;
  passerIdx: number;
  receiverIdx: number;
  read: PressEscapePassRead;
}): void {
  const { state, isHome, passerIdx, receiverIdx, read } = params;
  const side = getPressEscapeSide(state, isHome);
  const stats = getPressEscapeStats(state, isHome);
  const pend = side.pending;
  if (pend && pend.receiverIdx === passerIdx && pend.thirdIdx === receiverIdx) {
    // the relay goes on to the man it was meant for (judged when he gets it)
    return;
  }
  stats.attempts[read.principle] += 1;
  side.pending = {
    principle: read.principle,
    passerIdx,
    receiverIdx,
    thirdIdx: read.thirdIdx,
    startTime: state.simTime,
    startDepth: getAttackDepth(isHome, state.ball.x),
    received: false,
  };
}

/** Pending relay hint for the receiver's first-time read (null when the ball is not part of one). */
export function readPendingEscapeHint(
  state: PitchSimState,
  isHome: boolean,
  receiverIdx: number,
): PendingPressEscape | null {
  const side = isHome ? state.pressEscapeHome : state.pressEscapeAway;
  const pend = side?.pending;
  if (!pend || pend.receiverIdx !== receiverIdx) return null;
  if (state.simTime - pend.startTime > ESCAPE_WINDOW_SEC) return null;
  return pend;
}

// ----------------------------------------------------------------------------
// #5 half-turn open body
// ----------------------------------------------------------------------------

/** He opens his hips when he receives between these depths with a man this close to the ball's arrival. */
export const OPEN_BODY_MIN_DEPTH = 0.22;
export const OPEN_BODY_MAX_DEPTH = 0.78;
export const OPEN_BODY_PRESSURE_RADIUS = 0.13;

/**
 * Before the ball reaches him a midfielder who has scanned the press opens his body toward the attack
 * (away from the man closing him), so the first touch already faces forward. True when he does.
 */
export function resolveOpenBodyReception(params: {
  state: PitchSimState;
  isHome: boolean;
  receiver: PlayerAgentState;
  at: SimVec2;
  timeLeft: number;
}): boolean {
  const { state, isHome, receiver, at, timeLeft } = params;
  if (receiver.slotIndex === 0) return false;
  const depth = getAttackDepth(isHome, at.x);
  if (depth < OPEN_BODY_MIN_DEPTH || depth > OPEN_BODY_MAX_DEPTH) return false;
  const sub = receiver.profile.subPosition;
  const hasRole = readPressEscapeSlot(state, isHome, receiver.slotIndex) !== null;
  if (!MID_SUBS.has(sub) && !hasRole) return false;
  const opps = teamOf(state, !isHome);
  if (nearestOppDist(at, opps) > OPEN_BODY_PRESSURE_RADIUS) return false;
  const doctrine = doctrineOf(state, isHome);
  const skill = resolveEscapeReadSkill(receiver, doctrine);
  const key = `ob|${state.homeTeamId}|${state.awayTeamId}|${state.ball.touchSeq ?? 0}|${receiver.slotIndex}`;
  if (hashUnit(key) >= resolveEscapeReadChance(skill)) return false;
  receiver.openBodyTimer = Math.max(receiver.openBodyTimer ?? 0, timeLeft + 0.25);
  getPressEscapeStats(state, isHome).openBodyReceptions += 1;
  return true;
}

// ----------------------------------------------------------------------------
// Observer: pending relays, pressed possessions, open-body timers
// ----------------------------------------------------------------------------

/** Once per step after the team updates: judges escapes and pressed possessions. */
export function observePressEscape(state: PitchSimState, dt: number): void {
  for (const team of [state.homeAgents, state.awayAgents]) {
    for (const a of team) {
      if ((a.openBodyTimer ?? 0) > 0) a.openBodyTimer = Math.max(0, (a.openBodyTimer ?? 0) - dt);
    }
  }
  const owner = state.ball.ownerTeamIsHome;
  const ownerIdx = state.ball.ownerIdx;
  for (const isHome of [true, false]) {
    const side = getPressEscapeSide(state, isHome);
    const stats = getPressEscapeStats(state, isHome);
    const pend = side.pending;
    if (pend) {
      const age = state.simTime - pend.startTime;
      if (owner === isHome && ownerIdx === pend.receiverIdx) pend.received = true;
      const depth = getAttackDepth(isHome, state.ball.x);
      if (owner === !isHome || (state.restart && state.restart.teamIsHome !== isHome)) {
        stats.fail[pend.principle] += 1;
        side.pending = null;
      } else if (
        owner === isHome &&
        ownerIdx !== null &&
        ((pend.thirdIdx >= 0 && ownerIdx === pend.thirdIdx) ||
          (pend.received && depth >= pend.startDepth + ESCAPE_SUCCESS_GAIN))
      ) {
        stats.success[pend.principle] += 1;
        side.pending = null;
      } else if (age > ESCAPE_WINDOW_SEC || state.director) {
        side.pending = null;
      }
    }
    // pressed possessions in the own half
    if (state.director || state.kickoffPending) {
      side.episode = null;
      continue;
    }
    const ep = side.episode;
    if (ep) {
      const depth = getAttackDepth(isHome, state.ball.x);
      if (owner === !isHome || (state.restart && state.restart.teamIsHome !== isHome)) {
        stats.lostUnderPress += 1;
        side.episode = null;
      } else if (owner === isHome && depth >= PRESSED_EPISODE_ESCAPE_DEPTH) {
        stats.escapedPossessions += 1;
        side.episode = null;
      } else if (state.simTime - ep.startTime > PRESSED_EPISODE_MAX_SEC) {
        side.episode = null;
      }
    } else if (owner === isHome && ownerIdx !== null && !state.restart) {
      const carrier = teamOf(state, isHome)[ownerIdx];
      const depth = getAttackDepth(isHome, carrier.x);
      if (depth <= PRESSED_EPISODE_DEPTH && nearestOppDist(carrier, teamOf(state, !isHome)) < PRESSED_CARRIER_DIST) {
        side.episode = { startTime: state.simTime, startDepth: depth };
        stats.pressedPossessions += 1;
      }
    }
  }
}

/** Lerp helper for callers that blend a slot into their own target. */
export function blendToward(a: number, b: number, t: number): number {
  return lerp(a, b, t);
}
