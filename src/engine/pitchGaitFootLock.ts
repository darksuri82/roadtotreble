/**
 * v13.0 the planted boot stays where it was put down.
 *
 * A strip shows 16 poses a stride while the man glides on every frame, and each view draws the lowest boot
 * on the foot line whatever its depth. This works out, for the frame about to be drawn, how far the whole
 * figure has to move (sprite px) so the boot on the ground neither slides nor hops. Render-only.
 */
import { GROUND_DEPTH_RATIO, resolveGaitTravel, VIEW_HEADING } from './pitchGaitStrips';
import { computePoseAnchors, resolveSdPoseLift, SD_SPRITE_CENTER_X, SD_TIER_METRICS } from './pitchSdSpriteRig';
import type { SdPose } from './pitchSdSpriteRig';
import { PITCH_SPRITE_ACTION_SPECS, PITCH_SPRITE_VIEW_ACTIONS, poseForFrameView } from './pitchPixelSprites';
import type { MotionDrawView, ResolvedAgentSpriteFrame } from './pitchPixelSprites';
import type { GaitDressState } from './pitchGaitDress';
import { resolveGaitPlayDirection } from './pitchGaitDress';
import { PITCH_WORLD_TURF_W } from './pitchCameraEngine';
import { resolveLocomotionStrideLength } from './pitchSimTypes';
import type { PitchSpriteAction } from './pitchSimTypes';

/** The figure is never moved further than this off its ground point (sprite px). */
export const FOOT_LOCK_MAX_PX = 5;
/** How much of a stride that does not match his run (its direction, the drawn scale) is taken out. */
export const FOOT_LOCK_GAIN = 0.8;
/** ... and of the step between two poses: half on the body, half on the boot, so neither judders. */
export const FOOT_LOCK_POSE_GAIN = 0.5;
/** Sprite px of a stride unit as the strips are drawn (the turf was 1500 px long when the strides were solved). */
const TURF_PX_PER_STRIDE_UNIT = 1500;
const TRAVEL_DEG = { forward: 0, back: 180, side: 90 } as const;
/** Boots within this much (px) of the lowest one are on the ground. */
const PLANT_TOLERANCE_PX = 0.8;

interface Stance {
  /** middle of the plant in the cycle (0..1), and half its length */
  readonly mid: number;
  readonly half: number;
  /** the boot's mean place under the body (sprite px, side strip facing right) */
  readonly x: number;
  readonly y: number;
}

export interface GaitGroundGeometry {
  readonly frames: number;
  /** per frame: how far the drawn boots sit below the man's own ground point (px, + down) */
  readonly baseShiftY: readonly number[];
  /** per frame and foot (right, left): the boot's place, or null in the air */
  readonly feet: readonly (readonly [{ x: number; y: number } | null, { x: number; y: number } | null])[];
  readonly stances: readonly (readonly Stance[])[];
  /** per frame and foot: which stance it belongs to (-1 in the air) */
  readonly stanceOf: readonly (readonly [number, number])[];
  /** the flights between plants (cycle start, length, and half the plants either side) */
  readonly flights: readonly { from: number; len: number; halfBefore: number; halfAfter: number }[];
}

const GEOMETRY = new Map<string, GaitGroundGeometry>();

function soleLow(a: ReturnType<typeof computePoseAnchors>): number {
  return Math.max(a.heelR.y, a.toeR.y, a.heelL.y, a.toeL.y);
}

/** The ground geometry of a strip in a view, from the very poses it is painted from (M tier). */
export function resolveGaitGroundGeometry(action: PitchSpriteAction, view: number): GaitGroundGeometry {
  const key = `${action}:${view}`;
  const hit = GEOMETRY.get(key);
  if (hit) return hit;
  const spec = PITCH_SPRITE_ACTION_SPECS[action];
  const n = spec.frameCount;
  const m = SD_TIER_METRICS.M;
  const baseShiftY: number[] = [];
  const feet: [{ x: number; y: number } | null, { x: number; y: number } | null][] = [];
  for (let k = 0; k < n; k += 1) {
    const pose: SdPose = poseForFrameView(spec.startFrame + k, view);
    const flat = computePoseAnchors({ ...pose, elev: 0, legElev: 0 }, m);
    const seen = computePoseAnchors(pose, m);
    baseShiftY.push(soleLow(seen) - soleLow(flat));
    const low = soleLow(flat);
    const airborne = Math.round(pose.air ?? 0) > 0 || resolveSdPoseLift(pose) > 0;
    const tilt = pose.legElev ?? pose.elev ?? 0;
    const at = (right: boolean): { x: number; y: number } | null => {
      const heel = right ? seen.heelR : seen.heelL;
      const toe = right ? seen.toeR : seen.toeL;
      const y = Math.max(right ? flat.heelR.y : flat.heelL.y, right ? flat.toeR.y : flat.toeL.y);
      if (airborne || low - y > PLANT_TOLERANCE_PX) return null;
      return { x: (heel.x + toe.x) / 2 - SD_SPRITE_CENTER_X, y: ((heel.z + toe.z) / 2) * tilt };
    };
    feet.push([at(true), at(false)]);
  }
  const stances: Stance[][] = [[], []];
  const stanceOf: [number, number][] = feet.map(() => [-1, -1]);
  for (const s of [0, 1] as const) {
    for (let i = 0; i < n; i += 1) {
      if (!feet[i][s] || (feet[(i - 1 + n) % n][s] && i > 0)) continue;
      // a plant that wraps the seam starts at its first frame before it
      let start = i;
      if (i === 0) while (start > -n && feet[(start - 1 + n) % n][s]) start -= 1;
      let len = 0;
      let x = 0;
      let y = 0;
      while (len < n) {
        const f = feet[(((start + len) % n) + n) % n][s];
        if (!f) break;
        x += f.x;
        y += f.y;
        len += 1;
      }
      const first = ((start % n) + n) % n;
      if (stanceOf[first][s] >= 0) continue;
      for (let q = 0; q < len; q += 1) stanceOf[(first + q) % n][s] = stances[s].length;
      stances[s].push({ mid: (((start + len / 2) / n) % 1 + 1) % 1, half: len / 2 / n, x: x / len, y: y / len });
    }
  }
  const down = feet.map((f) => f[0] !== null || f[1] !== null);
  const flights: { from: number; len: number; halfBefore: number; halfAfter: number }[] = [];
  const halfOf = (k: number): number => {
    const s = stanceOf[k][0] >= 0 ? 0 : 1;
    return stances[s][stanceOf[k][s]].half;
  };
  for (let i = 0; i < n; i += 1) {
    const before = (i - 1 + n) % n;
    if (down[i] || !down[before]) continue;
    let len = 1;
    while (!down[(i + len) % n]) len += 1;
    flights.push({ from: i / n, len: len / n, halfBefore: halfOf(before), halfAfter: halfOf((i + len) % n) });
  }
  const geo: GaitGroundGeometry = { frames: n, baseShiftY, feet, stances, stanceOf, flights };
  GEOMETRY.set(key, geo);
  return geo;
}

export interface GaitFootLockInput {
  readonly action: PitchSpriteAction;
  readonly localFrame: number;
  /** the drawn sprite row (view * 2 + mirrored) */
  readonly row: number;
  /** the stride phase he is at right now (cycles) and which way it runs (-1: the strip plays backwards) */
  readonly cycle: number;
  readonly dir: 1 | -1;
  /** the way he moves over the ground (metres, any length) */
  readonly moveX: number;
  readonly moveY: number;
  /** sprite px per turf px as drawn (1 when the figure is at the pitch's own scale) */
  readonly spritePxPerTurfPx: number;
}

export interface GaitFootLockShift {
  x: number;
  y: number;
}

const wrapHalf = (v: number): number => {
  const w = ((v % 1) + 1) % 1;
  return w > 0.5 ? w - 1 : w;
};
const clampPx = (v: number): number => (v < -FOOT_LOCK_MAX_PX ? -FOOT_LOCK_MAX_PX : v > FOOT_LOCK_MAX_PX ? FOOT_LOCK_MAX_PX : v);

/** The boots' depth on the foot line for a frame drawn in a view (px down the screen). */
export function resolveGaitBaseShiftY(action: PitchSpriteAction, localFrame: number, row: number): number {
  const geo = resolveGaitGroundGeometry(action, row >> 1);
  return geo.baseShiftY[localFrame] ?? 0;
}

/** Where to draw the figure off its ground point (sprite px) so its planted boot holds the turf. */
export function resolveGaitFootLock(c: GaitFootLockInput, out: GaitFootLockShift): GaitFootLockShift {
  const geo = resolveGaitGroundGeometry(c.action, c.row >> 1);
  const k = c.localFrame;
  out.x = 0;
  out.y = geo.baseShiftY[k] ?? 0;
  const len = Math.hypot(c.moveX, c.moveY);
  const feet = geo.feet[k];
  if (len < 1e-6 || !feet) return out;
  const mirror = (c.row & 1) === 1 ? -1 : 1;
  const stride = resolveLocomotionStrideLength(c.action) * TURF_PX_PER_STRIDE_UNIT;
  // the ground a cycle covers: as the strip is drawn, and as he really goes
  const way = (VIEW_HEADING[c.row >> 1] + TRAVEL_DEG[resolveGaitTravel(c.action)]) * (Math.PI / 180);
  const cx = stride * Math.cos(way) * mirror;
  const cy = stride * Math.sin(way) * GROUND_DEPTH_RATIO;
  const real = resolveLocomotionStrideLength(c.action) * PITCH_WORLD_TURF_W * c.spritePxPerTurfPx * c.dir;
  const ex = cx - (real * c.moveX) / len;
  const ey = cy - ((real * c.moveY) / len) * GROUND_DEPTH_RATIO;
  let w = 0;
  let off = 0;
  let px = 0;
  let py = 0;
  for (const s of [0, 1] as const) {
    const at = feet[s];
    const si = geo.stanceOf[k][s];
    if (!at || si < 0) continue;
    const st = geo.stances[s][si];
    // a boot that never leaves the ground has no plant to hold
    if (st.half >= 0.499) continue;
    const o = wrapHalf(c.cycle - st.mid);
    const weight = Math.max(0.02, 1 - Math.abs(o) / (st.half + 0.5 / geo.frames));
    off += weight * o;
    px += weight * (st.x * mirror - cx * o - at.x * mirror);
    py += weight * (st.y - cy * o - at.y);
    w += weight;
  }
  if (w > 0) {
    out.x += clampPx((off / w) * ex * FOOT_LOCK_GAIN + (px / w) * FOOT_LOCK_POSE_GAIN);
    out.y += clampPx((off / w) * ey * FOOT_LOCK_GAIN + (py / w) * FOOT_LOCK_POSE_GAIN);
    return out;
  }
  // in the air: carried over from one plant to the next, no hop
  for (const f of geo.flights) {
    const into = (((c.cycle - f.from) % 1) + 1) % 1;
    if (into > f.len) continue;
    const o = f.halfBefore - (f.halfBefore + f.halfAfter) * (into / f.len);
    out.x += clampPx(o * ex * FOOT_LOCK_GAIN);
    out.y += clampPx(o * ey * FOOT_LOCK_GAIN);
    break;
  }
  return out;
}

/**
 * What the broadcast moves a drawn body by (sprite px): a gait is held on its planted boot, any other pose
 * of the 8-direction views only stands at the depth its boots are drawn at. At 4x the steps are sampled
 * too thinly to hold a boot, so only the depth is kept.
 */
export function resolveAgentFootLock(
  frame: Pick<ResolvedAgentSpriteFrame, 'action' | 'localFrame'>,
  row: number,
  view: MotionDrawView | null,
  gait: GaitDressState | undefined,
  spritePxPerTurfPx: number,
  speedMult: 1 | 2 | 4,
  out: GaitFootLockShift,
): GaitFootLockShift {
  out.x = 0;
  out.y = 0;
  if (!PITCH_SPRITE_VIEW_ACTIONS.has(frame.action)) return out;
  if (!view || !gait || view.animPhase === undefined || gait.action !== frame.action || speedMult === 4) {
    out.y = resolveGaitBaseShiftY(frame.action, frame.localFrame, row);
    return out;
  }
  return resolveGaitFootLock(
    {
      action: frame.action,
      localFrame: frame.localFrame,
      row,
      cycle: view.animPhase,
      dir: resolveGaitPlayDirection(frame.action, row, gait.vx, gait.vy),
      moveX: gait.vx,
      moveY: gait.vy,
      spritePxPerTurfPx,
    },
    out,
  );
}
