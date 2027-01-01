/**
 * v15.5 a man really through on goal (live-resolved matches only).
 *
 * He is through when nobody but the keeper is between him and the goal and no chaser is on his
 * shoulder - read from where the men stand, never from the pass that was played. Then he runs on at the
 * keeper instead of hitting it from the box edge, and picks his finish once: placed past him, chipped
 * over him when he has come out, or taken round him and rolled into the empty net. Which one is his own
 * game (finishing, dribbling) and the picture in front of him; whether it comes off is still the ball,
 * the keeper's reach and the duel.
 */
import type { PitchOneOnOneState, PitchSimState, PlayerAgentState } from './pitchSimTypes';
import { meterDist, PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import { atkX, clamp, lerp, nextSimRng } from './pitchSkillBallPhysics';

/** No further out than this (m from the goal centre) is a break a 1v1 yet. */
export const ONE_ON_ONE_MAX_GOAL_M = 26;
/** The nearest chaser has to be this far off him (m) to be through / to stay through once he is. */
export const ONE_ON_ONE_CHASER_START_M = 2.4;
export const ONE_ON_ONE_CHASER_KEEP_M = 1.2;
/** A chaser this close (m) hurries him: in range he hits it now. */
export const ONE_ON_ONE_HURRIED_M = 1.6;
export const ONE_ON_ONE_HURRIED_MAX_GOAL_M = 14.5;
/** Widest he can be and still be running at the goal (pitch heights off the middle). */
export const ONE_ON_ONE_MAX_LATERAL = 0.21;
/** Half width (m) of the way to goal a defender has to stand in to be in front of him: at his feet, at the goal. */
const LANE_HALF_NEAR_M = 2.5;
const LANE_HALF_GOAL_M = 6.6;

export interface CleanThroughRead {
  clean: boolean;
  /** to the goal centre (m) */
  goalM: number;
  /** nearest outfield opponent (m) */
  chaserM: number;
  /** ball to keeper (m) */
  keeperGapM: number;
  /** how far the keeper is off his line (m) */
  keeperOutM: number;
}

/** What stands between this man and the goal right now. */
export function readCleanThrough(
  state: Pick<PitchSimState, 'homeAgents' | 'awayAgents' | 'ball'>,
  isHome: boolean,
  man: Pick<PlayerAgentState, 'x' | 'y'>,
  chaserMinM: number = ONE_ON_ONE_CHASER_START_M,
): CleanThroughRead {
  const defs = isHome ? state.awayAgents : state.homeAgents;
  const dir = isHome ? 1 : -1;
  const goalX = isHome ? 1 : 0;
  const toLineM = Math.max(0.5, Math.abs(goalX - man.x) * PITCH_LENGTH_M);
  const goalM = meterDist(goalX - man.x, 0.5 - man.y);
  const gk = defs[0];
  const keeperUp = Boolean(gk) && !gk.sentOff;
  const keeperGapM = keeperUp ? meterDist(gk.x - state.ball.x, gk.y - state.ball.y) : 99;
  const keeperOutM = keeperUp ? Math.abs(goalX - gk.x) * PITCH_LENGTH_M : 0;
  let chaserM = 99;
  let inWay = false;
  for (let i = 1; i < defs.length; i += 1) {
    const d = defs[i];
    if (d.sentOff) continue;
    chaserM = Math.min(chaserM, meterDist(d.x - man.x, d.y - man.y));
    const aheadM = (d.x - man.x) * dir * PITCH_LENGTH_M;
    if (aheadM <= 0.4) continue;
    const t = clamp(aheadM / toLineM, 0, 1);
    const offM = Math.abs(d.y - lerp(man.y, 0.5, t)) * PITCH_WIDTH_M;
    if (offM <= lerp(LANE_HALF_NEAR_M, LANE_HALF_GOAL_M, t)) inWay = true;
  }
  const clean =
    keeperUp &&
    !inWay &&
    goalM <= ONE_ON_ONE_MAX_GOAL_M &&
    Math.abs(man.y - 0.5) <= ONE_ON_ONE_MAX_LATERAL &&
    chaserM >= chaserMinM;
  return { clean, goalM, chaserM, keeperGapM, keeperOutM };
}

/** 0..1, half at `mid`, about three quarters 5 points over it. */
function rises(attr: number, mid: number): number {
  return 1 / (1 + Math.exp(-(attr - mid) / 4.6));
}

/** How often (weights) this man goes for each finish when he is through. */
export function resolveOneOnOneFinishWeights(attrs: { sho: number; dri: number }): { place: number; chip: number; round: number } {
  return {
    place: 1.25,
    chip: 0.08 + 0.72 * rises(attrs.sho * 0.55 + attrs.dri * 0.45, 82),
    round: 0.06 + 0.84 * rises(attrs.dri, 83),
  };
}

/** Keeper against the man who tries to go round him: the chance he is beaten. */
export function resolveKeeperRoundChance(attrs: { dri: number }, keeper: { div: number; ref: number } | undefined): number {
  const hands = keeper ? keeper.div * 0.5 + keeper.ref * 0.5 : 72;
  return clamp(0.62 + (attrs.dri - 82) * 0.011 - (hands - 80) * 0.009, 0.32, 0.86);
}

/** A placed finish is struck from about here (m): he looks up and picks his spot. */
export const ONE_ON_ONE_PLACE_MIN_M = 9;
export const ONE_ON_ONE_PLACE_MAX_M = 12.5;
/** The keeper is right on him (m): he cannot wait any longer. */
export const ONE_ON_ONE_KEEPER_ON_HIM_M = 3.4;
/** The chip needs the keeper off his line and a stretch away: not over his hands, not from the next town. */
export const ONE_ON_ONE_CHIP_KEEPER_OUT_M = 4.2;
export const ONE_ON_ONE_CHIP_GAP_MIN_M = 5;
export const ONE_ON_ONE_CHIP_GAP_MAX_M = 9.5;
export const ONE_ON_ONE_CHIP_MAX_GOAL_M = 16.5;
/** He goes round the keeper once he is this close (m), with room left before the line. */
export const ONE_ON_ONE_ROUND_GAP_M = 4.6;
export const ONE_ON_ONE_ROUND_MIN_GOAL_M = 6;

export type OneOnOneAct = 'run' | 'place' | 'chip' | 'round' | 'tap_in';

function startOneOnOne(state: PitchSimState, isHome: boolean, man: PlayerAgentState): PitchOneOnOneState {
  const w = resolveOneOnOneFinishWeights(man.profile.attrs);
  const roll = nextSimRng(state) * (w.place + w.chip + w.round);
  const plan = roll < w.place ? 'place' : roll < w.place + w.chip ? 'chip' : 'round';
  return {
    isHome,
    actorIdx: man.slotIndex,
    startedAt: state.simTime,
    plan,
    placeAtM: lerp(ONE_ON_ONE_PLACE_MIN_M, ONE_ON_ONE_PLACE_MAX_M, nextSimRng(state)),
  };
}

/** A keeper who has just been taken round: down, and no use until he is up again. */
export function isKeeperBeaten(state: Pick<PitchSimState, 'simTime'>, gk: Pick<PlayerAgentState, 'gkBeatenUntil'> | undefined): boolean {
  return gk !== undefined && (gk.gkBeatenUntil ?? -1) > state.simTime;
}

/**
 * What the man through on goal does this step; null when nobody is (the ordinary play decides). The
 * finish is picked once as he breaks clear and dropped for a plain strike when the picture no longer
 * allows it (a chaser back on him, the keeper staying on his line).
 */
export function resolveOneOnOneAct(state: PitchSimState, isHome: boolean, man: PlayerAgentState): OneOnOneAct | null {
  const cur = state.oneOnOne;
  const same = cur && cur.isHome === isHome && cur.actorIdx === man.slotIndex ? cur : null;
  const gk = (isHome ? state.awayAgents : state.homeAgents)[0];
  const read = readCleanThrough(state, isHome, man, same ? ONE_ON_ONE_CHASER_KEEP_M : ONE_ON_ONE_CHASER_START_M);
  if (isKeeperBeaten(state, gk) && read.goalM <= 18) return 'tap_in';
  if (!read.clean) {
    state.oneOnOne = null;
    return null;
  }
  const one = same ?? startOneOnOne(state, isHome, man);
  state.oneOnOne = one;
  const hurried = read.chaserM < ONE_ON_ONE_HURRIED_M && read.goalM <= ONE_ON_ONE_HURRIED_MAX_GOAL_M;
  const canChip =
    read.keeperOutM >= ONE_ON_ONE_CHIP_KEEPER_OUT_M &&
    read.keeperGapM >= ONE_ON_ONE_CHIP_GAP_MIN_M &&
    read.keeperGapM <= ONE_ON_ONE_CHIP_GAP_MAX_M &&
    read.goalM <= ONE_ON_ONE_CHIP_MAX_GOAL_M;
  if (one.plan === 'chip' && canChip) return 'chip';
  if (hurried) return 'place';
  if (one.plan === 'round' && read.goalM >= ONE_ON_ONE_ROUND_MIN_GOAL_M) {
    return read.keeperGapM <= ONE_ON_ONE_ROUND_GAP_M ? 'round' : 'run';
  }
  if (one.plan === 'chip' && read.goalM > ONE_ON_ONE_PLACE_MIN_M && read.keeperGapM > ONE_ON_ONE_KEEPER_ON_HIM_M) return 'run';
  return read.goalM <= one.placeAtM || read.keeperGapM <= ONE_ON_ONE_KEEPER_ON_HIM_M ? 'place' : 'run';
}

/** Where he runs while he waits: straight at the goal, easing toward the middle of it. */
export function resolveOneOnOneRunTarget(isHome: boolean, man: Pick<PlayerAgentState, 'x' | 'y'>): { x: number; y: number } {
  return { x: atkX(isHome, 0.965), y: lerp(man.y, 0.5, 0.62) };
}

/** Where a man going round the keeper comes out: past him on the side that leaves him more of the goal. */
export function resolveKeeperRoundExit(
  isHome: boolean,
  man: Pick<PlayerAgentState, 'x' | 'y'>,
  gk: Pick<PlayerAgentState, 'x' | 'y'>,
): { x: number; y: number; side: -1 | 1 } {
  const dir = isHome ? 1 : -1;
  const pastM = Math.max(3.4, (gk.x - man.x) * dir * PITCH_LENGTH_M + 1.4);
  const lineRoomM = Math.abs((isHome ? 1 : 0) - man.x) * PITCH_LENGTH_M - 3;
  const x = man.x + (dir * Math.min(pastM, Math.max(1.5, lineRoomM))) / PITCH_LENGTH_M;
  const outM = 2.9;
  const sideY = (side: -1 | 1): number => gk.y + (side * outM) / PITCH_WIDTH_M;
  const offMiddle = (side: -1 | 1): number => Math.abs(sideY(side) - 0.5);
  // the way he already leans, unless that takes him wide of the goal
  const lean: -1 | 1 = man.y >= gk.y ? 1 : -1;
  const other: -1 | 1 = lean === 1 ? -1 : 1;
  const side = offMiddle(lean) * PITCH_WIDTH_M <= 6 || offMiddle(lean) <= offMiddle(other) ? lean : other;
  return { x, y: clamp(sideY(side), 0.3, 0.7), side };
}
