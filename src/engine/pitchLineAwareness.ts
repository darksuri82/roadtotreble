/**
 * v12.85 line awareness for the man on the ball.
 *
 * A footballer knows where the touch line and the goal line are. He rides the line (the Olise run with
 * the ball a foot inside the paint), folds back inside, or pulls the ball back for a cut-back - he does
 * not knock it over the line on his own. Every touch the carrier (or a receiver taking his first touch)
 * makes is read here once: if the ball would roll to rest beyond his safe band from the line, the part
 * of the touch that pushes it out is taken off (the along-line part stays: he keeps running with it),
 * and on the goal line a wide carrier turns the lost pace into a cut inside along the byline.
 *
 * Pure functions on numbers only (no sim state, no RNG): the caller decides when a touch was made.
 * Velocity is all it changes - never the ball's position.
 */
import { meterSpeed, PITCH_LENGTH_M, PITCH_WIDTH_M, rollStopDistance } from './pitchBallRoll';

/** Exponential drag of an owned ball between touches (same value as GRASS_DRAG). */
export const LINE_GUARD_CARRY_DRAG = 1.35;
/** Safe band from the touch line (m): a clumsy carrier keeps ~1.7 m, an elite line-rider 0.7 m. */
export const LINE_GUARD_SIDE_MAX_M = 1.7;
export const LINE_GUARD_SIDE_MIN_M = 0.7;
/** Safe band from the goal line (m). */
export const LINE_GUARD_END_MAX_M = 1.6;
export const LINE_GUARD_END_MIN_M = 0.8;
/** Outward pace the guard took off (m/s) at or above which the touch reads as a fold (the cut pose). */
export const LINE_GUARD_FOLD_POSE_MS = 1.4;
/**
 * Share of the pace taken off a touch toward the goal line that a wide carrier turns into a cut inside
 * along the byline (toward the near post).
 */
export const LINE_GUARD_BYLINE_FOLD_SHARE = 0.62;
/** The byline fold only for a carrier this wide of the goal (|y - 0.5|): central, it is the shot / box. */
export const LINE_GUARD_BYLINE_FOLD_MIN_WIDTH = 0.16;
/** ... and only with the ball really at the byline (within ~6.3 m of it): further out he just keeps it short. */
export const LINE_GUARD_BYLINE_FOLD_MAX_GAP = 0.06;
/** A ball already inside the band rolling back in is never slowed; one already over it is eased back in at most this (m/s). */
export const LINE_GUARD_MAX_INWARD_MS = 2.2;

export interface LineGuardMargins {
  /** normalized distance from y = 0 / y = 1 */
  side: number;
  /** normalized distance from x = 0 / x = 1 */
  end: number;
}

/** 0..1 how close to the paint a carrier dares ride the ball (dribbling and reading of the game). */
export function resolveLineRideSkill01(dri: number, iq: number): number {
  const s = (dri * 0.62 + iq * 0.38 - 62) / 30;
  return s <= 0 ? 0 : s >= 1 ? 1 : s * s * (3 - 2 * s);
}

export function resolveLineGuardMargins(dri: number, iq: number): LineGuardMargins {
  const k = resolveLineRideSkill01(dri, iq);
  const sideM = LINE_GUARD_SIDE_MAX_M + (LINE_GUARD_SIDE_MIN_M - LINE_GUARD_SIDE_MAX_M) * k;
  const endM = LINE_GUARD_END_MAX_M + (LINE_GUARD_END_MIN_M - LINE_GUARD_END_MAX_M) * k;
  return { side: sideM / PITCH_WIDTH_M, end: endM / PITCH_LENGTH_M };
}

/**
 * Where a ball touched at (vx, vy) would come to rest (normalized). The owned ball slows exponentially;
 * a ball that gets away from him rolls on the grass model - the longer of the two is used, so the guard
 * holds whichever way the ball ends up.
 */
export function predictTouchRestPoint(x: number, y: number, vx: number, vy: number): { x: number; y: number } {
  const sp = Math.hypot(vx, vy);
  if (sp < 1e-9) return { x, y };
  const expX = vx / LINE_GUARD_CARRY_DRAG;
  const expY = vy / LINE_GUARD_CARRY_DRAG;
  const sM = meterSpeed(vx, vy);
  const rollM = rollStopDistance(sM);
  const expM = Math.hypot(expX * PITCH_LENGTH_M, expY * PITCH_WIDTH_M);
  if (rollM <= expM || sM < 1e-9) return { x: x + expX, y: y + expY };
  const scale = rollM / expM;
  return { x: x + expX * scale, y: y + expY * scale };
}

export interface LineGuardResult {
  vx: number;
  vy: number;
  /** which line the touch was folded off (null: the touch was already safe) */
  line: 'side' | 'end' | 'corner' | null;
  /** outward pace taken off (m/s) */
  removedMs: number;
  /** a wide byline touch turned inside along the goal line */
  bylineFold: boolean;
}

function restInside(x: number, y: number, vx: number, vy: number, m: LineGuardMargins): { sideOk: boolean; endOk: boolean } {
  const r = predictTouchRestPoint(x, y, vx, vy);
  return {
    sideOk: r.y >= m.side && r.y <= 1 - m.side,
    endOk: r.x >= m.end && r.x <= 1 - m.end,
  };
}

/**
 * Bisection on the outward share of one axis: the largest share of that component that still leaves
 * the rest point inside the band (the other component untouched). 10 steps: < 0.1% of the component.
 */
function shrinkAxis(
  x: number,
  y: number,
  vx: number,
  vy: number,
  m: LineGuardMargins,
  axis: 'x' | 'y',
): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 10; i += 1) {
    const mid = (lo + hi) / 2;
    const tvx = axis === 'x' ? vx * mid : vx;
    const tvy = axis === 'y' ? vy * mid : vy;
    const ok = restInside(x, y, tvx, tvy, m);
    if (axis === 'x' ? ok.endOk : ok.sideOk) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Inward pace (normalized, signed) that eases a ball sitting outside the band back to it. */
function inwardPace(pos: number, bound: number, lowSide: boolean, unitM: number): number {
  const gap = lowSide ? bound - pos : pos - (1 - bound);
  if (gap <= 0) return 0;
  const v = Math.min(gap * LINE_GUARD_CARRY_DRAG, LINE_GUARD_MAX_INWARD_MS / unitM);
  return lowSide ? v : -v;
}

/**
 * The carrier's touch, kept on the pitch. `attackDir` is +1 when his side attacks x = 1. Only the
 * component that carries the ball out past the band is reduced (to zero at most, or a gentle inward
 * roll when the ball is already outside it); a wide touch toward the goal line he is attacking gives
 * part of the lost pace back as a cut inside along the byline.
 */
export function guardTouchVelocityInsideLines(params: {
  x: number;
  y: number;
  vx: number;
  vy: number;
  margins: LineGuardMargins;
  attackDir: 1 | -1;
}): LineGuardResult {
  const { x, y, margins: m, attackDir } = params;
  let vx = params.vx;
  let vy = params.vy;
  const first = restInside(x, y, vx, vy, m);
  if (first.sideOk && first.endOk) return { vx, vy, line: null, removedMs: 0, bylineFold: false };
  const before = { vx, vy };
  let sideHit = false;
  let endHit = false;
  if (!first.sideOk) {
    const lowSide = y < 0.5;
    const outward = lowSide ? vy < 0 : vy > 0;
    if (outward) {
      vy *= shrinkAxis(x, y, vx, vy, m, 'y');
    }
    if (!restInside(x, y, vx, vy, m).sideOk) {
      // already outside the band (or rolling along it): a soft touch back in
      vy = inwardPace(y, m.side, lowSide, PITCH_WIDTH_M);
    }
    sideHit = true;
  }
  if (!restInside(x, y, vx, vy, m).endOk) {
    const lowEnd = x < 0.5;
    const outward = lowEnd ? vx < 0 : vx > 0;
    const vxBefore = vx;
    if (outward) {
      vx *= shrinkAxis(x, y, vx, vy, m, 'x');
    }
    if (!restInside(x, y, vx, vy, m).endOk) {
      vx = inwardPace(x, m.end, lowEnd, PITCH_LENGTH_M);
    }
    endHit = true;
    // the goal line he is attacking, out wide: the pace he took off it goes inside along the byline
    const attacking = (attackDir > 0 && !lowEnd) || (attackDir < 0 && lowEnd);
    const width = Math.abs(y - 0.5);
    const gapToLine = lowEnd ? x : 1 - x;
    if (attacking && width >= LINE_GUARD_BYLINE_FOLD_MIN_WIDTH && gapToLine <= LINE_GUARD_BYLINE_FOLD_MAX_GAP) {
      const lostM = Math.abs(vxBefore - vx) * PITCH_LENGTH_M;
      const inSign = y < 0.5 ? 1 : -1;
      const addM = lostM * LINE_GUARD_BYLINE_FOLD_SHARE;
      const curInM = vy * inSign * PITCH_WIDTH_M;
      if (curInM < addM) {
        let nvy = (inSign * addM) / PITCH_WIDTH_M;
        // never fold it across the goal mouth past the near post's side of the box
        const r = predictTouchRestPoint(x, y, vx, nvy);
        const far = 0.5 - inSign * 0.12;
        if ((inSign > 0 && r.y > far) || (inSign < 0 && r.y < far)) {
          const room = Math.max(0, (far - y) * inSign);
          nvy = (inSign * room * LINE_GUARD_CARRY_DRAG) * 0.9;
        }
        vy = nvy;
        if (!restInside(x, y, vx, vy, m).sideOk) vy = before.vy;
      }
    }
  }
  const removedMs = meterSpeed(before.vx - vx, before.vy - vy);
  const line: LineGuardResult['line'] = sideHit && endHit ? 'corner' : sideHit ? 'side' : 'end';
  const bylineFold =
    endHit && Math.abs(vy - before.vy) * PITCH_WIDTH_M > 0.3 && Math.sign(vy) === (y < 0.5 ? 1 : -1);
  return { vx, vy, line, removedMs, bylineFold };
}

/**
 * Seconds until a carrier at (x, y) running at (vx, vy) reaches his safe band of a line (Infinity when
 * he is not heading for one). Read by the decision timer: the nearer the line, the sooner he decides.
 */
export function resolveSecondsToLineBand(
  x: number,
  y: number,
  vx: number,
  vy: number,
  m: LineGuardMargins,
): number {
  let t = Number.POSITIVE_INFINITY;
  if (vy < -1e-6) t = Math.min(t, Math.max(0, (y - m.side) / -vy));
  if (vy > 1e-6) t = Math.min(t, Math.max(0, (1 - m.side - y) / vy));
  if (vx < -1e-6) t = Math.min(t, Math.max(0, (x - m.end) / -vx));
  if (vx > 1e-6) t = Math.min(t, Math.max(0, (1 - m.end - x) / vx));
  return t;
}

/** Decision lead (s) before the band: he plays it (cross, cut-back, turn, pass) about this early. */
export const LINE_DECISION_LEAD_SEC = 0.42;
/** He reads the line earlier with a better football brain (IQ 40 -> x0.75, IQ 95 -> x1.25). */
export function resolveLineDecisionLeadSec(iq: number): number {
  const t = Math.min(1, Math.max(0, (iq - 40) / 55));
  return LINE_DECISION_LEAD_SEC * (0.75 + 0.5 * t);
}
