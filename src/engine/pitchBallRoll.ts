/**
 * v12.50 rolling ball in metres. A ball on the grass slows by rolling resistance plus air drag,
 * `ds/dt = -(ROLL_RESIST + ROLL_AIR_QUAD * s^2)` with `s` the real speed on the 105 x 68 pitch, so a
 * hard pass keeps its pace and a slow one rolls on - no rocket-then-brake (the old exponential grass
 * drag braked a 25 m/s pass at ~35 m/s^2 and every slow ball at ~7 m/s^2).
 *
 * Closed form (exact over any step, so 1x / 2x / 4x land on the same spot):
 *   s(t) = sqrt(a/c) * tan(phi0 - sqrt(a c) t),   phi0 = atan(s0 * sqrt(c/a))
 *   d(t) = ln(cos(phi0 - sqrt(a c) t) / cos(phi0)) / c
 * The drag acts along the velocity, so the direction never changes on its own: the normalized
 * components are scaled together.
 *
 * Units: speeds in m/s, distances in m, sim seconds. The sim plays a touch quicker than real time
 * (about x1.2 at 1x playback) - the ratios between ball and players stay the real ones.
 */
export const PITCH_LENGTH_M = 105;
export const PITCH_WIDTH_M = 68;
/** v12.52 ball radius (m): a size-5 ball is 22 cm across. */
export const BALL_RADIUS_M = 0.11;
/**
 * v12.52 Law 9: the ball is out only when the WHOLE of it has crossed the goal line / touch line, on
 * the ground or in the air. The lines are drawn at 0 and 1 (their width is part of the pitch), so the
 * centre must be one radius past them (was 0.84 m / 0.54 m INSIDE the lines: whistled while in play).
 */
export const PITCH_LINE_OUT_X_MIN = -BALL_RADIUS_M / PITCH_LENGTH_M;
export const PITCH_LINE_OUT_X_MAX = 1 + BALL_RADIUS_M / PITCH_LENGTH_M;
export const PITCH_LINE_OUT_Y_MIN = -BALL_RADIUS_M / PITCH_WIDTH_M;
export const PITCH_LINE_OUT_Y_MAX = 1 + BALL_RADIUS_M / PITCH_WIDTH_M;

/**
 * v12.54 the penalty area, one size for every rule that reads it (Law 1: 16.5 m from the goal line,
 * 20.16 m either side of the centre - 40.32 m across). Depth is counted from the goal the area guards.
 */
export const PENALTY_BOX_DEPTH = 16.5 / PITCH_LENGTH_M;
export const PENALTY_BOX_HALF_WIDTH = 20.16 / PITCH_WIDTH_M;
/**
 * v12.54 a penalty is only given a clear step inside the white line (about 0.6 m deep, 0.8 m in from
 * the side lines), so no foul on the line - or a pixel outside it - ever reads as a penalty.
 */
export const PENALTY_FOUL_DEPTH_MARGIN = 0.006;
export const PENALTY_FOUL_WIDTH_MARGIN = 0.012;

/** v12.54 inside the penalty area of the goal it guards (`ownDepth` 0 = that goal line). */
export function isInsidePenaltyBox(ownDepth: number, y: number): boolean {
  return ownDepth <= PENALTY_BOX_DEPTH && Math.abs(y - 0.5) <= PENALTY_BOX_HALF_WIDTH;
}

/** v12.54 a foul here is a penalty: clearly inside the box the attack is facing (`attackDepth` 1 = goal line). */
export function isInsidePenaltyBoxForPenalty(attackDepth: number, y: number): boolean {
  return (
    attackDepth >= 1 - PENALTY_BOX_DEPTH + PENALTY_FOUL_DEPTH_MARGIN &&
    Math.abs(y - 0.5) <= PENALTY_BOX_HALF_WIDTH - PENALTY_FOUL_WIDTH_MARGIN
  );
}

/** v12.52 the whole ball is over a goal line or a touch line (Law 9). */
export function isBallWhollyOverLine(x: number, y: number): boolean {
  return x < PITCH_LINE_OUT_X_MIN || x > PITCH_LINE_OUT_X_MAX || y < PITCH_LINE_OUT_Y_MIN || y > PITCH_LINE_OUT_Y_MAX;
}

/** Rolling resistance on the grass (m/s^2, in sim seconds). */
export const ROLL_RESIST = 2.2;
/** Air drag on a rolling ball (1/m): about 0.014 v^2. */
export const ROLL_AIR_QUAD = 0.014;
/** Below this the ball has stopped (m/s). */
export const ROLL_STOP_SPEED = 0.05;

const OMEGA = Math.sqrt(ROLL_RESIST * ROLL_AIR_QUAD);
const K_SC = Math.sqrt(ROLL_AIR_QUAD / ROLL_RESIST);
const V_SC = Math.sqrt(ROLL_RESIST / ROLL_AIR_QUAD);

/** Real speed (m/s) of a normalized velocity on the 105 x 68 pitch. */
export function meterSpeed(vx: number, vy: number): number {
  return Math.hypot(vx * PITCH_LENGTH_M, vy * PITCH_WIDTH_M);
}

/** Real length (m) of a normalized displacement. */
export function meterDist(dx: number, dy: number): number {
  return Math.hypot(dx * PITCH_LENGTH_M, dy * PITCH_WIDTH_M);
}

/** How far a ball rolling at `s0` m/s goes before it stops (m). */
export function rollStopDistance(s0: number): number {
  if (s0 <= 0) return 0;
  return Math.log(1 + (ROLL_AIR_QUAD * s0 * s0) / ROLL_RESIST) / (2 * ROLL_AIR_QUAD);
}

/** How long a ball rolling at `s0` m/s takes to stop (s). */
export function rollStopTime(s0: number): number {
  if (s0 <= 0) return 0;
  return Math.atan(s0 * K_SC) / OMEGA;
}

/** Distance covered (m) and speed left (m/s) after rolling `t` seconds from `s0`. */
export function rollAdvance(s0: number, t: number): { d: number; s: number } {
  if (t <= 0) return { d: 0, s: s0 };
  if (s0 <= ROLL_STOP_SPEED) return { d: 0, s: 0 };
  const phi0 = Math.atan(s0 * K_SC);
  const phi = phi0 - OMEGA * t;
  if (phi <= 0) return { d: rollStopDistance(s0), s: 0 };
  const d = Math.log(Math.cos(phi) / Math.cos(phi0)) / ROLL_AIR_QUAD;
  return { d, s: V_SC * Math.tan(phi) };
}

/** Speed left (m/s) once the ball has rolled `d` metres from `s0` (0 if it stops first). */
export function rollSpeedAtDistance(s0: number, d: number): number {
  const q = ((ROLL_RESIST + ROLL_AIR_QUAD * s0 * s0) * Math.exp(-2 * ROLL_AIR_QUAD * d) - ROLL_RESIST) / ROLL_AIR_QUAD;
  return q > 0 ? Math.sqrt(q) : 0;
}

/** Time (s) to roll `d` metres from `s0`, Infinity if it stops short. */
export function rollTimeToDistance(s0: number, d: number): number {
  if (d <= 0) return 0;
  if (d >= rollStopDistance(s0) - 1e-9) return Number.POSITIVE_INFINITY;
  const s = rollSpeedAtDistance(s0, d);
  return (Math.atan(s0 * K_SC) - Math.atan(s * K_SC)) / OMEGA;
}

/** Launch speed (m/s) that still carries `sEnd` m/s after `d` metres. */
export function rollLaunchSpeedForEnd(d: number, sEnd: number): number {
  const q =
    ((ROLL_RESIST + ROLL_AIR_QUAD * sEnd * sEnd) * Math.exp(2 * ROLL_AIR_QUAD * Math.max(0, d)) - ROLL_RESIST) /
    ROLL_AIR_QUAD;
  return Math.sqrt(Math.max(0, q));
}

/** Launch speed (m/s) that covers `d` metres in exactly `t` seconds (bisection on the closed form). */
export function rollLaunchSpeedForTime(d: number, t: number): number {
  if (d <= 0) return 0;
  const tt = Math.max(1e-3, t);
  let lo = 0;
  let hi = Math.max(1, (2 * d) / tt) + 4;
  while (rollAdvance(hi, tt).d < d) hi *= 1.6;
  for (let i = 0; i < 48; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (rollAdvance(mid, tt).d < d) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** Minimal kinematics the rolling step reads and writes (normalized pitch units). */
export interface RollKinematics {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** One exact rolling step of `h` seconds (position + velocity, normalized units). */
export function stepRollingBall(k: RollKinematics, h: number): void {
  const s0 = meterSpeed(k.vx, k.vy);
  if (s0 <= ROLL_STOP_SPEED) {
    k.vx = 0;
    k.vy = 0;
    return;
  }
  const r = rollAdvance(s0, h);
  const f = r.d / s0;
  k.x += k.vx * f;
  k.y += k.vy * f;
  const keep = r.s <= ROLL_STOP_SPEED ? 0 : r.s / s0;
  k.vx *= keep;
  k.vy *= keep;
}

/** Share of its speed a rolling ball keeps over `h` seconds (for integrators that scale velocity). */
export function rollSpeedKeep(vx: number, vy: number, h: number): number {
  const s0 = meterSpeed(vx, vy);
  if (s0 <= ROLL_STOP_SPEED) return 0;
  const s = rollAdvance(s0, h).s;
  return s <= ROLL_STOP_SPEED ? 0 : s / s0;
}
