/**
 * v15.5 the one-touch combination that opens a live attack: before the final ball the side plays it
 * quickly between men who are close to each other, each one laying it off as it reaches him. How many
 * balls it strings together is its own game (a possession side three, a counter side none).
 *
 * Pure choice only: the passes are launched and raced for on the pitch like any other.
 */
import type { AttackRouteId } from '../types/league';
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import type { PlayerAgentState, SimVec2 } from './pitchSimTypes';

/** Passes of a combination are this long (m). */
export const COMBO_PASS_MIN_M = 5;
export const COMBO_PASS_MAX_M = 20;
/** No further back than this (m): a wall pass may come short, the move never turns round. */
export const COMBO_MAX_BACK_M = 4;
/** The man it is played to has at least this much room (m) when it is struck. */
export const COMBO_MIN_ROOM_M = 1.5;
export const COMBO_MIN_LANE = 0.5;
/** He meets it on the move: aimed this far ahead of his run (s). */
export const COMBO_LEAD_SEC = 0.32;
/** The move starts from here on (attack depth); deeper than this the carrier brings it up first ... */
export const COMBO_START_DEPTH = 0.5;
/** ... for no longer than this (s). */
export const COMBO_CARRY_MAX_SEC = 1.4;
/** Every ball of the combination earns the attack this much more time (s). */
export const COMBO_EXTRA_SEC = 0.8;

/** How many lay-offs the side wants before the final ball of this kind of attack (u: one 0..1 draw). */
export function resolveComboPassCount(route: AttackRouteId, oneTouch: number, chainMax: number, u: number): number {
  if (route === 'solo_dribble' || route === 'early_cross') return 0;
  const appetite = route === 'tiki_taka_triangle' ? 1.35 * oneTouch + 0.45 : route === 'cutback' || route === 'through_ball' ? oneTouch * 0.9 - 0.2 : oneTouch * 0.5;
  const want = Math.max(0, appetite) * Math.max(1, chainMax - 1) * 0.75;
  const whole = Math.floor(want);
  return Math.min(4, whole + (u < want - whole ? 1 : 0));
}

/** The side waits this long for somebody to come and offer (s): before the first ball / between two. */
export const COMBO_SETUP_MAX_SEC = 0.9;
export const COMBO_HOLD_MAX_SEC = 0.4;
/** Men who come to offer: one on either side of the ball. */
export const COMBO_SUPPORT_EVERY_SEC = 0.18;

/**
 * Where the two nearest team-mates go to make the triangle: one each side of the man on the ball, a few
 * metres ahead of him, wherever there is room and a clear line.
 */
export function pickComboSupport(p: {
  around: SimVec2;
  holderIdx: number;
  runnerIdx: number;
  attackers: readonly PlayerAgentState[];
  defenders: readonly PlayerAgentState[];
  attackIsHome: boolean;
  maxDepthX: number;
  laneSafety: (to: SimVec2) => number;
}): { idx: number; to: SimVec2 }[] {
  const dir = p.attackIsHome ? 1 : -1;
  const out: { idx: number; to: SimVec2 }[] = [];
  const free = p.attackers.filter(
    (a) => a.slotIndex !== 0 && a.slotIndex !== p.holderIdx && a.slotIndex !== p.runnerIdx && !a.sentOff && a.profile.subPosition !== 'CB',
  );
  for (const side of [1, -1]) {
    let best: { to: SimVec2; score: number } | null = null;
    for (const aheadM of [1, 5, 9]) {
      for (const wideM of [7, 10]) {
        const x = p.around.x + (dir * aheadM) / PITCH_LENGTH_M;
        const to = {
          x: p.attackIsHome ? Math.min(x, p.maxDepthX) : Math.max(x, p.maxDepthX),
          y: p.around.y + (side * wideM) / PITCH_WIDTH_M,
        };
        if (to.y < 0.07 || to.y > 0.93) continue;
        let roomM = 6;
        for (const d of p.defenders) {
          if (d.slotIndex !== 0 && !d.sentOff) roomM = Math.min(roomM, gapM(d.x, d.y, to.x, to.y));
        }
        const score = roomM * 0.3 + p.laneSafety(to) * 1.1 + aheadM * 0.04;
        if (!best || score > best.score) best = { to, score };
      }
    }
    if (!best) continue;
    const spot = best.to;
    let man: PlayerAgentState | null = null;
    let manM = 30;
    for (const a of free) {
      if (out.some((o) => o.idx === a.slotIndex)) continue;
      const d = gapM(a.x, a.y, spot.x, spot.y);
      if (d < manM) {
        manM = d;
        man = a;
      }
    }
    if (man) out.push({ idx: man.slotIndex, to: spot });
  }
  return out;
}

const gapM = (ax: number, ay: number, bx: number, by: number) => Math.hypot((ax - bx) * PITCH_LENGTH_M, (ay - by) * PITCH_WIDTH_M);

/** The team-mate the next quick ball goes to, and where he meets it (null: nobody close is on). */
export function pickComboPass(p: {
  passer: PlayerAgentState;
  from: SimVec2;
  attackers: readonly PlayerAgentState[];
  defenders: readonly PlayerAgentState[];
  attackIsHome: boolean;
  /** the man who gave it to him: a return is fine once, not back and forth */
  cameFrom: number;
  returnsLeft: boolean;
  /** the runner of the move: kept free for the last ball when somebody else is on */
  runnerIdx: number;
  isOnside: (a: PlayerAgentState) => boolean;
  laneSafety: (to: SimVec2) => number;
}): { idx: number; to: SimVec2 } | null {
  const dir = p.attackIsHome ? 1 : -1;
  let best: { idx: number; to: SimVec2 } | null = null;
  let bestScore = -Infinity;
  for (const a of p.attackers) {
    if (a.slotIndex === 0 || a.slotIndex === p.passer.slotIndex || a.sentOff) continue;
    if (a.slotIndex === p.cameFrom && !p.returnsLeft) continue;
    const to = {
      x: Math.min(0.95, Math.max(0.05, a.x + a.vx * COMBO_LEAD_SEC)),
      y: Math.min(0.94, Math.max(0.06, a.y + a.vy * COMBO_LEAD_SEC)),
    };
    const distM = gapM(to.x, to.y, p.from.x, p.from.y);
    if (distM < COMBO_PASS_MIN_M || distM > COMBO_PASS_MAX_M) continue;
    const gainM = (to.x - p.from.x) * dir * PITCH_LENGTH_M;
    if (gainM < -COMBO_MAX_BACK_M || !p.isOnside(a)) continue;
    let roomM = 99;
    for (const d of p.defenders) {
      if (d.slotIndex === 0 || d.sentOff) continue;
      roomM = Math.min(roomM, gapM(d.x, d.y, to.x, to.y));
    }
    if (roomM < COMBO_MIN_ROOM_M) continue;
    const lane = p.laneSafety(to);
    if (lane < COMBO_MIN_LANE) continue;
    const score =
      gainM * 0.09 +
      Math.min(6, roomM) * 0.16 +
      lane * 1.2 -
      Math.abs(distM - 10) * 0.07 +
      (a.profile.attrs.pas - 75) * 0.02 -
      (a.slotIndex === p.cameFrom ? 0.45 : 0) -
      (a.slotIndex === p.runnerIdx ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = { idx: a.slotIndex, to };
    }
  }
  return best;
}
