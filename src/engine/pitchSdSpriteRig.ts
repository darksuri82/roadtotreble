import type {
  PlayerEyeStyleId,
  PlayerHairStyleId,
  PlayerHeightTier,
} from '../types/appearance';
import { PixelGrid } from './clubhouseCharacterSprites';
import type { PitchSpriteAction } from './pitchSimTypes';

// ============================================================================
// v12.31.0 — 52x52 Golden-Balance 2.2-Head SD Pitch Rig
// ----------------------------------------------------------------------------
// 3D-lite forward-kinematics skeleton (pelvis -> spine -> neck -> head,
// shoulder -> elbow -> hand, hip -> knee -> ankle -> boot) projected with a
// body yaw (8-direction capable), rasterised into a per-pixel z-buffer with
// rounded capsule limbs, a sphere-mapped head (14 hair styles x 5 eye styles),
// 3-tone cel shading, selective inner contours and a single 1px outer outline.
// ============================================================================

export const SD_SPRITE_CELL = 52;
export const SD_SPRITE_CENTER_X = 26;
export const SD_SPRITE_FOOT_Y = 47;
export const SD_SPRITE_OUTLINE = '#1e1a26';

const DEG = Math.PI / 180;
const BUF_W = SD_SPRITE_CELL;
const BUF_H = 96;
const BUF_BASE_Y = 58; // pelvis row inside the working buffer before grounding

// Light from top-left-front (screen space: x right, y down, z toward viewer)
const LIGHT = (() => {
  const lx = -0.55;
  const ly = -0.7;
  const lz = 0.45;
  const n = Math.hypot(lx, ly, lz);
  return { x: lx / n, y: ly / n, z: lz / n };
})();

// ----------------------------------------------------------------------------
// Pose description
// ----------------------------------------------------------------------------

/** Leg pose: hip = thigh angle from straight-down (+ forward), knee = flexion (shin bends back). */
export interface SdLegPose {
  readonly hip: number;
  readonly knee: number;
  readonly ab?: number;
  readonly toe?: number;
}

/** Arm pose: sh = upper-arm angle (0 down, 90 forward, 180 up, negative back), el = elbow flexion. */
export interface SdArmPose {
  readonly sh: number;
  readonly el: number;
  readonly ab?: number;
}

export type SdEyeMood = 'normal' | 'joy' | 'focus';

export interface SdPose {
  /** Body yaw in degrees. 0 = facing right, 90 = facing camera, 180 = left, 270 = away. */
  readonly yaw: number;
  /** Absolute head yaw in degrees (same convention as body yaw). */
  readonly headYaw: number;
  /** Nod in degrees (+ = chin down). */
  readonly headTilt?: number;
  /** Spine forward lean in degrees (negative = lean back). */
  readonly pitch: number;
  /** Optional absolute head-axis angle from vertical (+ forward), overriding spine follow. */
  readonly headAngle?: number;
  /** Extra arm depth (px) so stretched arms read in front of the head (GK dive). */
  readonly armFront?: number;
  /** Spine lateral lean in degrees (+ = toward the character's right side). */
  readonly roll?: number;
  /** Pelvis forward shift in pixels (body-forward axis). */
  readonly dx?: number;
  /** Airborne lift of the lowest pixel above the foot line. */
  readonly air?: number;
  /**
   * v12.33 vertical body bob in px for run / dribble / jockey cycles: -0.8 (landing squash, feet
   * stay planted and the upper body sinks) ... +1.8 (flight phase lift). Contact frames keep <= 0.
   */
  readonly bob?: number;
  /** v12.33 shoulder counter-rotation against the hips in degrees (+ = right shoulder back). */
  readonly torsoYaw?: number;
  readonly legR: SdLegPose;
  readonly legL: SdLegPose;
  readonly armR: SdArmPose;
  readonly armL: SdArmPose;
  readonly mood?: SdEyeMood;
}

export interface SdTierMetrics {
  readonly tier: PlayerHeightTier;
  readonly thigh: number;
  readonly shin: number;
  readonly spine: number;
  readonly headOffset: number;
  readonly shoulderHalf: number;
  readonly hipHalf: number;
  readonly upperArm: number;
  readonly foreArm: number;
  readonly chestA: number;
  readonly chestB: number;
  readonly waistA: number;
  readonly shortsA: number;
  readonly armR: number;
  readonly thighR: number;
  readonly shinR: number;
  readonly headRx: number;
  readonly headRy: number;
}

export const SD_TIER_METRICS: Readonly<Record<PlayerHeightTier, SdTierMetrics>> = {
  S: {
    tier: 'S',
    thigh: 4.4,
    shin: 4.3,
    spine: 8.4,
    headOffset: 6.9,
    shoulderHalf: 5.6,
    hipHalf: 2.5,
    upperArm: 3.3,
    foreArm: 3.1,
    chestA: 5.9,
    chestB: 3.8,
    waistA: 5.1,
    shortsA: 5.4,
    armR: 1.55,
    thighR: 2.05,
    shinR: 1.7,
    headRx: 8.2,
    headRy: 7.8,
  },
  M: {
    tier: 'M',
    thigh: 5.1,
    shin: 4.9,
    spine: 9.6,
    headOffset: 7.0,
    shoulderHalf: 5.9,
    hipHalf: 2.6,
    upperArm: 3.6,
    foreArm: 3.4,
    chestA: 6.3,
    chestB: 4.0,
    waistA: 5.3,
    shortsA: 5.6,
    armR: 1.6,
    thighR: 2.15,
    shinR: 1.75,
    headRx: 8.2,
    headRy: 7.8,
  },
  L: {
    tier: 'L',
    thigh: 5.9,
    shin: 5.8,
    spine: 10.8,
    headOffset: 7.0,
    shoulderHalf: 6.3,
    hipHalf: 2.8,
    upperArm: 4.0,
    foreArm: 3.8,
    chestA: 6.7,
    chestB: 4.2,
    waistA: 5.6,
    shortsA: 5.9,
    armR: 1.7,
    thighR: 2.3,
    shinR: 1.85,
    headRx: 8.2,
    headRy: 7.8,
  },
};

// ----------------------------------------------------------------------------
// Palette
// ----------------------------------------------------------------------------

export interface SdRamp {
  readonly hi: string;
  readonly base: string;
  readonly sh: string;
  readonly deep: string;
}

export type SdNumberGlyph = '8' | '11' | '0';

export interface SdPaintPalette {
  readonly skin: SdRamp;
  readonly hair: SdRamp;
  readonly hairTip: SdRamp | null;
  readonly stubble: SdRamp;
  readonly shirt: SdRamp;
  readonly shorts: SdRamp;
  readonly sock: SdRamp;
  readonly boot: SdRamp;
  readonly glove: SdRamp;
  readonly accent: string;
  readonly sockBand: string;
  readonly numberColor: string;
  readonly gloveTrim: string;
  readonly pupil: string;
  readonly catchlight: string;
  readonly brow: string;
  readonly hairTie: string;
  readonly isGk: boolean;
  readonly numberGlyph: SdNumberGlyph;
  /** v12.33 iris tone (eye body next to the pupil) and upper lid / lash line. */
  readonly iris?: string;
  readonly lash?: string;
}

/** v12.33 face silhouette (chosen from the height tier + a player-id hash, pitch sprites only). */
export type SdFaceShape = 'oval_soft' | 'athletic' | 'strong_jaw';
export const SD_FACE_SHAPES: readonly SdFaceShape[] = ['oval_soft', 'athletic', 'strong_jaw'];
/** v12.33 facial hair painted under the jaw (deterministic per player id). */
export type SdBeardStyle = 'none' | 'stubble' | 'goatee' | 'full_beard';
export const SD_BEARD_STYLES: readonly SdBeardStyle[] = ['none', 'stubble', 'goatee', 'full_beard'];

/** Head radius deltas and jaw pinch per face shape (chin taper below ny 0.35). */
export const SD_FACE_SHAPE_METRICS: Readonly<
  Record<SdFaceShape, { readonly dRx: number; readonly dRy: number; readonly jawPinch: number; readonly chinFlat: number }>
> = {
  oval_soft: { dRx: -0.4, dRy: 0.3, jawPinch: 0.26, chinFlat: 0 },
  athletic: { dRx: 0, dRy: 0, jawPinch: 0.15, chinFlat: 0.06 },
  strong_jaw: { dRx: 0.45, dRy: -0.1, jawPinch: 0.02, chinFlat: 0.22 },
};

export interface SdCharacterSpec {
  readonly metrics: SdTierMetrics;
  readonly hairStyle: PlayerHairStyleId;
  readonly eyeStyle: PlayerEyeStyleId;
  readonly palette: SdPaintPalette;
  readonly faceShape?: SdFaceShape;
  readonly beardStyle?: SdBeardStyle;
}

// ----------------------------------------------------------------------------
// Vector helpers
// ----------------------------------------------------------------------------

interface V3 {
  readonly f: number;
  readonly u: number;
  readonly r: number;
}

export interface SdScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function v3(f: number, u: number, r: number): V3 {
  return { f, u, r };
}

function add3(a: V3, b: V3, s = 1): V3 {
  return { f: a.f + b.f * s, u: a.u + b.u * s, r: a.r + b.r * s };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smooth01(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function wrapPi(a: number): number {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

/** Limb direction in the body frame. angle 0 = down, 90 = forward, 180 = up. */
function limbDir(angleDeg: number, abDeg: number, side: 1 | -1): V3 {
  const a = angleDeg * DEG;
  const ab = abDeg * DEG;
  return v3(Math.sin(a) * Math.cos(ab), -Math.cos(a) * Math.cos(ab), side * Math.sin(ab));
}

// ----------------------------------------------------------------------------
// Rig: hierarchical pose anchors
// ----------------------------------------------------------------------------

export interface SdPoseAnchors {
  readonly yawRad: number;
  /** v12.33 shoulder twist relative to the hips (radians). */
  readonly torsoYawRad: number;
  readonly pelvis: SdScreenPoint;
  readonly crotch: SdScreenPoint;
  readonly torsoCenter: SdScreenPoint;
  readonly torsoTilt: number;
  readonly neck: SdScreenPoint;
  readonly headCenter: SdScreenPoint;
  readonly headRx: number;
  readonly headRy: number;
  readonly headUp: SdScreenPoint;
  readonly shoulderR: SdScreenPoint;
  readonly shoulderL: SdScreenPoint;
  readonly elbowR: SdScreenPoint;
  readonly elbowL: SdScreenPoint;
  readonly handR: SdScreenPoint;
  readonly handL: SdScreenPoint;
  readonly hipR: SdScreenPoint;
  readonly hipL: SdScreenPoint;
  readonly kneeR: SdScreenPoint;
  readonly kneeL: SdScreenPoint;
  readonly ankleR: SdScreenPoint;
  readonly ankleL: SdScreenPoint;
  readonly heelR: SdScreenPoint;
  readonly heelL: SdScreenPoint;
  readonly toeR: SdScreenPoint;
  readonly toeL: SdScreenPoint;
}

function projectPoint(p: V3, yawRad: number): SdScreenPoint {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  return {
    x: SD_SPRITE_CENTER_X + p.f * c - p.r * s,
    y: BUF_BASE_Y - p.u,
    z: p.f * s + p.r * c,
  };
}

function projectDir(d: V3, yawRad: number): SdScreenPoint {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  return { x: d.f * c - d.r * s, y: -d.u, z: d.f * s + d.r * c };
}

/**
 * Hierarchical FK: pelvis -> torsoCenter/torsoTilt -> neck -> headCenter,
 * shoulder -> elbow -> hand, hip -> knee -> ankle -> heel/toe.
 * Returned in working-buffer screen space (before grounding translation).
 */
export function computePoseAnchors(pose: SdPose, m: SdTierMetrics): SdPoseAnchors {
  const yawRad = pose.yaw * DEG;
  const pitch = pose.pitch * DEG;
  const roll = (pose.roll ?? 0) * DEG;
  const spineUp = (() => {
    const f = Math.sin(pitch);
    const u = Math.cos(pitch) * Math.cos(roll);
    const r = Math.cos(pitch) * Math.sin(roll);
    const n = Math.hypot(f, u, r);
    return v3(f / n, u / n, r / n);
  })();
  // v12.33 torso twist: shoulders counter-rotate against the hips around the spine
  const torsoYawRad = (pose.torsoYaw ?? 0) * DEG;
  const shoulderLateral = v3(
    -Math.sin(torsoYawRad) * Math.cos(roll),
    -Math.sin(roll),
    Math.cos(torsoYawRad) * Math.cos(roll),
  );
  // v12.33 landing squash: a negative bob sinks the upper body while the feet stay planted
  const squash = Math.min(0, pose.bob ?? 0);

  const pelvis = v3(pose.dx ?? 0, 0, 0);
  const upperBase = v3(pose.dx ?? 0, squash, 0);
  const crotch = add3(pelvis, spineUp, -1.9);
  const neck = add3(upperBase, spineUp, m.spine);
  const torsoCenter = add3(upperBase, spineUp, m.spine * 0.45);

  // Head follows spine partially; strongly aligned when the whole body is laid out (slide / dive)
  const headFollow = Math.abs(pose.pitch) > 32 ? 0.86 : 0.5;
  const hp = pose.headAngle !== undefined ? pose.headAngle * DEG : pitch * headFollow;
  const headUp = v3(Math.sin(hp), Math.cos(hp) * Math.cos(roll * 0.6), Math.cos(hp) * Math.sin(roll * 0.6));
  const headCenter = add3(neck, headUp, m.headOffset);

  const shoulderBase = add3(upperBase, spineUp, m.spine - 1.9);
  const shoulderR = add3(shoulderBase, shoulderLateral, m.shoulderHalf);
  const shoulderL = add3(shoulderBase, shoulderLateral, -m.shoulderHalf);

  const arm = (s: V3, a: SdArmPose, side: 1 | -1) => {
    const ab = a.ab ?? 10;
    const elbow = add3(s, limbDir(a.sh, ab, side), m.upperArm);
    const hand = add3(elbow, limbDir(a.sh + a.el, ab * 0.7, side), m.foreArm);
    return { elbow, hand };
  };
  const armR = arm(shoulderR, pose.armR, 1);
  const armL = arm(shoulderL, pose.armL, -1);

  const hipR = add3(pelvis, v3(0, 0, 1), m.hipHalf);
  const hipL = add3(pelvis, v3(0, 0, -1), m.hipHalf);
  const leg = (h: V3, l: SdLegPose, side: 1 | -1) => {
    const ab = l.ab ?? 3;
    const knee = add3(h, limbDir(l.hip, ab, side), m.thigh);
    const shinAngle = l.hip - l.knee;
    const ankle = add3(knee, limbDir(shinAngle, ab, side), m.shin);
    const footAngle = l.toe ?? clamp(shinAngle + 90, 35, 150);
    const footVec = limbDir(footAngle, ab * 0.4, side);
    const heel = add3(ankle, footVec, -0.45);
    const toe = add3(ankle, footVec, 2.3);
    return { knee, ankle, heel, toe };
  };
  const legR = leg(hipR, pose.legR, 1);
  const legL = leg(hipL, pose.legL, -1);

  const P = (p: V3) => projectPoint(p, yawRad);
  const pelvisS = P(pelvis);
  const neckS = P(neck);
  return {
    yawRad,
    torsoYawRad,
    pelvis: pelvisS,
    crotch: P(crotch),
    torsoCenter: P(torsoCenter),
    torsoTilt: Math.atan2(neckS.x - pelvisS.x, pelvisS.y - neckS.y),
    neck: neckS,
    headCenter: P(headCenter),
    headRx: m.headRx,
    headRy: m.headRy,
    headUp: projectDir(headUp, yawRad),
    shoulderR: P(shoulderR),
    shoulderL: P(shoulderL),
    elbowR: P(armR.elbow),
    elbowL: P(armL.elbow),
    handR: P(armR.hand),
    handL: P(armL.hand),
    hipR: P(hipR),
    hipL: P(hipL),
    kneeR: P(legR.knee),
    kneeL: P(legL.knee),
    ankleR: P(legR.ankle),
    ankleL: P(legL.ankle),
    heelR: P(legR.heel),
    heelL: P(legL.heel),
    toeR: P(legR.toe),
    toeL: P(legL.toe),
  };
}

// ----------------------------------------------------------------------------
// Z-buffered raster
// ----------------------------------------------------------------------------

const G_TORSO = 1;
const G_HEAD = 2;
const G_HAIR = 3;
const G_ARM_R = 4;
const G_ARM_L = 5;
const G_LEG_R = 6;
const G_LEG_L = 7;
const G_NECK = 8;
const G_DRAPE = 9;
const G_FEATURE = 10;

function isHeadFamily(g: number): boolean {
  return g === G_HEAD || g === G_HAIR || g === G_NECK || g === G_FEATURE || g === G_DRAPE;
}

class SdRaster {
  public readonly col: (string | null)[];
  public readonly deep: (string | null)[];
  public readonly zb: Float64Array;
  public readonly grp: Uint8Array;
  public readonly prot: Uint8Array;

  constructor() {
    const n = BUF_W * BUF_H;
    this.col = Array.from<string | null>({ length: n }).fill(null);
    this.deep = Array.from<string | null>({ length: n }).fill(null);
    this.zb = new Float64Array(n).fill(-1e9);
    this.grp = new Uint8Array(n);
    this.prot = new Uint8Array(n);
  }

  public plot(x: number, y: number, z: number, color: string, deep: string, group: number): void {
    if (x < 0 || y < 0 || x >= BUF_W || y >= BUF_H) return;
    const i = y * BUF_W + x;
    if (this.col[i]) {
      const eg = this.grp[i];
      const headNew = group === G_HEAD || group === G_HAIR;
      const headOld = eg === G_HEAD || eg === G_HAIR;
      // Chin always overlaps the collar / shoulders; limbs use true depth against the head
      if (headOld && (group === G_TORSO || group === G_NECK)) return;
      if (!(headNew && (eg === G_TORSO || eg === G_NECK)) && z <= this.zb[i]) return;
    }
    this.zb[i] = z;
    this.col[i] = color;
    this.deep[i] = deep;
    this.grp[i] = group;
    this.prot[i] = 0;
  }

  /** Feature pixels (eyes, brows, numbers) replace only pixels of the given host group. */
  public feature(x: number, y: number, color: string, hostGroups: readonly number[]): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= BUF_W || iy >= BUF_H) return;
    const i = iy * BUF_W + ix;
    if (!this.col[i] || !hostGroups.includes(this.grp[i])) return;
    this.col[i] = color;
    this.prot[i] = 1;
  }

}

function pickTone(r: SdRamp, nl: number, hiT = 0.5, shT = -0.12): string {
  return nl > hiT ? r.hi : nl > shT ? r.base : r.sh;
}

type CapsuleShader = (t: number, nl: number) => { readonly c: string; readonly d: string };

/** Rounded capsule limb (3D segment with interpolated radius, bulged z, cel-shaded). */
function paintRoundedCapsuleLimb(
  R: SdRaster,
  a: SdScreenPoint,
  b: SdScreenPoint,
  ra: number,
  rb: number,
  group: number,
  shader: CapsuleShader,
  zBias = 0,
): void {
  const rMax = Math.max(ra, rb);
  const x0 = Math.floor(Math.min(a.x, b.x) - rMax - 1);
  const x1 = Math.ceil(Math.max(a.x, b.x) + rMax + 1);
  const y0 = Math.floor(Math.min(a.y, b.y) - rMax - 1);
  const y1 = Math.ceil(Math.max(a.y, b.y) + rMax + 1);
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const len2 = ex * ex + ey * ey;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      let t = len2 > 1e-6 ? ((px - a.x) * ex + (py - a.y) * ey) / len2 : 0;
      t = clamp(t, 0, 1);
      const cx = a.x + ex * t;
      const cy = a.y + ey * t;
      const r = lerp(ra, rb, t);
      const dx = px - cx;
      const dy = py - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r + 0.1) continue;
      const nz = Math.sqrt(Math.max(0, 1 - d2 / (r * r)));
      const nx = dx / r;
      const ny = dy / r;
      const nl = nx * LIGHT.x + ny * LIGHT.y + nz * LIGHT.z;
      const z = lerp(a.z, b.z, t) + nz * r + zBias;
      const s = shader(t, nl);
      R.plot(x, y, z, s.c, s.d, group);
    }
  }
}

/** Round 3-4px joint disc (knee / elbow / hand / ankle). */
function paintJointDisc(
  R: SdRaster,
  c: SdScreenPoint,
  r: number,
  group: number,
  ramp: SdRamp,
  zBias = 0,
): void {
  paintRoundedCapsuleLimb(R, c, c, r, r, group, (_t, nl) => ({ c: pickTone(ramp, nl), d: ramp.deep }), zBias);
}

// ----------------------------------------------------------------------------
// Torso (swept elliptical cross-section along the spine)
// ----------------------------------------------------------------------------

const GLYPHS: Readonly<Record<SdNumberGlyph, readonly string[]>> = {
  '8': ['111', '101', '111', '101', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '11': ['101', '101', '101', '101', '101'],
};

function torsoProfile(m: SdTierMetrics, t: number): { a: number; b: number } {
  // t: 0 = crotch (shorts hem), 1 = neck
  const keys: readonly (readonly [number, number, number])[] = [
    [0.0, m.shortsA * 0.96, m.chestB * 0.86],
    [0.22, m.shortsA, m.chestB * 0.92],
    [0.42, m.waistA, m.chestB * 0.86],
    [0.72, m.chestA, m.chestB],
    [0.9, m.chestA * 1.02, m.chestB * 0.92],
    [1.0, m.chestA * 0.9, m.chestB * 0.78],
  ];
  for (let i = 1; i < keys.length; i += 1) {
    if (t <= keys[i][0]) {
      const k0 = keys[i - 1];
      const k1 = keys[i];
      const s = smooth01((t - k0[0]) / (k1[0] - k0[0]));
      return { a: lerp(k0[1], k1[1], s), b: lerp(k0[2], k1[2], s) };
    }
  }
  const last = keys[keys.length - 1];
  return { a: last[1], b: last[2] };
}

const SHORTS_TOP_T = 0.3;

function paintTorso(R: SdRaster, an: SdPoseAnchors, spec: SdCharacterSpec): void {
  const m = spec.metrics;
  const pal = spec.palette;
  const hipPsi = an.yawRad;
  // v12.33: the chest carries the shoulder twist, the shorts stay with the hips
  const psi = an.yawRad + an.torsoYawRad;
  const c0 = an.crotch;
  const n1 = an.neck;
  const vx = n1.x - c0.x;
  const vy = n1.y - c0.y;
  const L = Math.max(0.001, Math.hypot(vx, vy));
  const sx = vx / L;
  const sy = vy / L;
  const pxn = -sy;
  const pyn = sx;
  const capBot = 1.6;
  const capTop = 2.6;
  const reach = m.chestA + 3;
  const x0 = Math.floor(Math.min(c0.x, n1.x) - reach);
  const x1 = Math.ceil(Math.max(c0.x, n1.x) + reach);
  const y0 = Math.floor(Math.min(c0.y, n1.y) - reach);
  const y1 = Math.ceil(Math.max(c0.y, n1.y) + reach);
  const glyph = GLYPHS[pal.numberGlyph];
  const showNumber = Math.cos(psi - 1.5 * Math.PI) > 0.6;
  const showCrest = Math.sin(psi) > 0.45;

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const qx = x + 0.5 - c0.x;
      const qy = y + 0.5 - c0.y;
      const along = qx * sx + qy * sy;
      const perp = qx * pxn + qy * pyn;
      const t = along / L;
      let capTerm = 0;
      let capSign = 0;
      if (t < 0) {
        capTerm = -along / capBot;
        capSign = 1;
      } else if (t > 1) {
        capTerm = (along - L) / capTop;
        capSign = -1;
      }
      if (capTerm >= 1) continue;
      const tc = clamp(t, 0, 1);
      const { a, b } = torsoProfile(m, tc);
      const twistPsi = hipPsi + an.torsoYawRad * smooth01((tc - SHORTS_TOP_T) / 0.55);
      const cs = Math.cos(twistPsi);
      const sn = Math.sin(twistPsi);
      const A = b * cs;
      const B = -a * sn;
      const W0 = Math.hypot(A, B);
      const shrink = Math.sqrt(Math.max(0, 1 - capTerm * capTerm));
      const W = W0 * shrink;
      if (Math.abs(perp) > W + 0.15) continue;
      const u = clamp(perp / Math.max(0.001, W), -1, 1);
      const beta0 = Math.atan2(B, A);
      const ac = Math.acos(u);
      const C = b * sn;
      const D = a * cs;
      const bA = beta0 + ac;
      const bB = beta0 - ac;
      const zA = C * Math.cos(bA) + D * Math.sin(bA);
      const zB = C * Math.cos(bB) + D * Math.sin(bB);
      const beta = zA >= zB ? bA : bB;
      const zs = Math.max(zA, zB) * shrink;
      // Normal in body frame -> screen
      let nr = Math.sin(beta) / a;
      let nf = Math.cos(beta) / b;
      const nn = Math.hypot(nr, nf);
      nr /= nn;
      nf /= nn;
      let nX = nf * cs - nr * sn;
      let nZ = nf * sn + nr * cs;
      let nY = capSign !== 0 ? capSign * capTerm : 0;
      if (capSign === 0 && tc > 0.84) nY = -((tc - 0.84) / 0.16) * 0.55;
      const nlen = Math.hypot(nX, nY, nZ);
      nX /= nlen;
      nY /= nlen;
      nZ /= nlen;
      nX *= shrink;
      const nl = nX * LIGHT.x + nY * LIGHT.y + nZ * LIGHT.z;
      const z = lerp(c0.z, n1.z, tc) + zs;

      const front = Math.cos(beta);
      const lat = a * Math.sin(beta); // + = character's right
      const isShorts = t < SHORTS_TOP_T;
      const ramp = isShorts ? pal.shorts : pal.shirt;
      let color = pickTone(ramp, nl, 0.46, -0.1);

      if (!isShorts) {
        // Collar band just under the chin; V-neck notch at the front, rear collar at the back
        if (t > 0.84 && t < 0.97) {
          if (front > 0.55 && Math.abs(lat) < 1.1 && t > 0.88) color = pal.skin.sh;
          else color = pal.accent;
        }
        // Back number (mirror-safe glyphs) on the rear surface
        if (showNumber && front < 0 && t > 0.42 && t < 0.8 && !pal.isGk) {
          const gw = glyph[0].length;
          const col = Math.floor(lat + gw / 2);
          const row = Math.floor((0.8 - t) / (0.38 / 5));
          if (col >= 0 && col < gw && row >= 0 && row < 5 && glyph[row][col] === '1') {
            color = pal.numberColor;
          }
        }
        // Chest crest on the character's left breast
        if (showCrest && front > 0.6 && t > 0.64 && t < 0.75 && lat < -1.4 && lat > -3.0) {
          color = pal.accent;
        }
      } else if (t > SHORTS_TOP_T - 0.07 && front > -0.2) {
        // Waistband shadow line
        color = pal.shorts.sh;
      }
      R.plot(x, y, z, color, ramp.deep, G_TORSO);
    }
  }
}

// ----------------------------------------------------------------------------
// Head: sphere-mapped skull, ears, eyes, brows & 14 hair styles
// ----------------------------------------------------------------------------

interface HairShape {
  readonly shell: number;
  readonly front: number;
  readonly side: number;
  readonly back: number;
}

const HAIR_SHAPES: Readonly<Record<PlayerHairStyleId, HairShape | null>> = {
  bald: null,
  // v12.32 macro silhouettes: every style differs by a 2-4px block shape, not just texture
  buzz: { shell: 0.6, front: 0.62, side: 0.12, back: -0.4 },
  short_neat: { shell: 1.2, front: 0.4, side: 0.1, back: -0.42 },
  two_block: { shell: 2.0, front: 0.28, side: 0.3, back: 0.12 },
  parted: { shell: 1.3, front: 0.38, side: 0.08, back: -0.42 },
  spiky: { shell: 1.0, front: 0.5, side: 0.16, back: -0.4 },
  curly: { shell: 1.9, front: 0.36, side: -0.02, back: -0.48 },
  afro: { shell: 3.5, front: 0.38, side: -0.2, back: -0.58 },
  braids: { shell: 0.55, front: 0.56, side: 0.12, back: -0.5 },
  dreads: { shell: 1.5, front: 0.42, side: -0.05, back: -0.32 },
  long_flow: { shell: 1.5, front: 0.4, side: -0.08, back: -0.3 },
  ponytail: { shell: 0.9, front: 0.52, side: 0.14, back: -0.36 },
  fade_top: { shell: 2.6, front: 0.5, side: 0.35, back: 0.35 },
  swept_back: { shell: 1.1, front: 0.7, side: 0.12, back: -0.42 },
};

/** Latitude of the hairline at head-local longitude lam (0 = face front, + = character's right). */
function hairlineLat(style: PlayerHairStyleId, shape: HairShape, lam: number): number {
  const al = Math.abs(lam);
  const half = Math.PI / 2;
  let h =
    al < half
      ? lerp(shape.front, shape.side, smooth01(al / half))
      : lerp(shape.side, shape.back, smooth01((al - half) / half));
  if (al < 0.95) {
    if (style === 'short_neat' || style === 'curly') {
      // Serrated bangs
      const k = Math.floor((lam + 3) * 7.5);
      h += (k % 2 === 0 ? 0.07 : -0.03) * (1 - al / 0.95);
    } else if (style === 'parted') {
      // Asymmetric sweep: low fringe on the character's left, high on the right
      h += lam < 0 ? -0.12 * (1 - al / 0.95) : 0.14 * smooth01(lam / 0.5);
    } else if (style === 'spiky') {
      const k = Math.floor((lam + 3) * 6);
      h += k % 2 === 0 ? -0.1 : 0.06;
    } else if (style === 'long_flow') {
      // Centre part with curtains
      h += 0.16 * Math.max(0, 1 - al / 0.32);
    }
  }
  return h;
}

/** Triangle wave 0..1..0 over one period (chunky pixel spikes / clusters). */
function triWave(t: number): number {
  const f = t - Math.floor(t);
  return 1 - Math.abs(2 * f - 1);
}

/**
 * Extra outward hair volume (px) at head-local (lam, phi). `ang` is the screen polar angle of the
 * pixel around the head centre (-PI/2 = straight up) so spikes / curls also break the silhouette.
 */
function hairExtraThickness(style: PlayerHairStyleId, lam: number, phi: number, ang: number): number {
  const up = Math.max(0, -Math.sin(ang)); // 1 at the top of the silhouette
  // 0..1 across the upper half-circle of the silhouette (left -> right)
  const arc = clamp((ang + Math.PI) / Math.PI, 0, 1);
  switch (style) {
    case 'buzz':
      return phi > 0.25 ? 0.2 : -0.2;
    case 'spiky': {
      // 4-5 chunky triangular spikes, 2-3px tall, only on the crown
      if (phi < 0.2 || up < 0.22) return 0;
      const spike = Math.pow(triWave(arc * 4.6 + 0.25), 1.35);
      return (0.5 + 2.5 * spike) * smooth01((up - 0.22) / 0.35);
    }
    case 'curly': {
      // 2.2-2.8px knobbly clusters
      const cluster = triWave(arc * 5.5 + lam * 0.35);
      return 0.3 + (cluster > 0.45 ? 0.6 : 0.05) * smooth01((phi + 0.2) / 0.5);
    }
    case 'afro': {
      // Big round dome (3.4-3.8 crown): thinner at the temples, scalloped rim
      const dome = -1.1 + 1.4 * smooth01((phi + 0.25) / 1.05);
      return dome + (triWave(arc * 6.5) > 0.7 ? 0.35 : 0);
    }
    case 'two_block':
      // Heavy mushroom top with a 1px ledge over the undercut
      return phi > 0.3 && phi < 0.5 ? 0.5 : phi >= 0.5 ? 0.15 : -2.2;
    case 'fade_top':
      // Angular flat top: thicker at the shoulders of the block so the crown reads square
      return phi < 0.35 ? -3 : 0.2 + 1.9 * (1 - up);
    case 'swept_back': {
      // Slick flat front, long volume streaming back over the crown to a nape lip
      const backness = smooth01((Math.abs(lam) - 0.9) / 1.4);
      return -0.6 + 2.9 * backness * smooth01((phi + 0.35) / 0.5);
    }
    case 'parted': {
      // Side quiff: the low-fringe (swept) side rises ~2px over the front of the crown
      if (lam < -0.15 && lam > -1.7) return -0.2 + 2.1 * smooth01((phi - 0.3) / 0.4);
      return lam > 0.3 ? -0.3 : 0;
    }
    case 'dreads':
      return triWave(arc * 6 + 0.1) > 0.55 ? 0.6 : 0.05;
    case 'ponytail':
      return phi > 0.4 ? -0.2 : 0;
    default:
      return 0;
  }
}

/** Shaved / stubble zone painted directly on the skull. */
function isStubbleZone(style: PlayerHairStyleId, lam: number, phi: number, hl: number): boolean {
  const al = Math.abs(lam);
  if (style === 'buzz') return phi >= hl;
  if (style === 'two_block') return phi < hl && phi > -0.3 && al > 0.5;
  // High skin fade: short stubble band just under the block, bare skin below phi 0.18
  if (style === 'fade_top') return phi < hl && phi > 0.18 && al > 0.62;
  return false;
}

interface DrapeSeg {
  readonly lam: number;
  readonly phi: number;
  readonly out: number;
  readonly down: number;
  readonly back: number;
  readonly r0: number;
  readonly r1: number;
}

function hairDrapes(style: PlayerHairStyleId): readonly DrapeSeg[] {
  switch (style) {
    case 'long_flow':
      // Smooth curtain falling to the shoulders
      return [90, 118, 146, 180, -146, -118, -90].map((d) => ({
        lam: d * DEG,
        phi: 0.02,
        out: 1.0,
        down: Math.abs(d) < 110 ? 8.5 : 10,
        back: 0.6,
        r0: 2.1,
        r1: 1.8,
      }));
    case 'dreads':
      // Separated thick ropes of uneven length (gaps between them)
      return [62, 100, 140, 180, -140, -100, -62].map((d, i) => ({
        lam: d * DEG,
        phi: -0.05,
        out: 0.9,
        down: i % 3 === 0 ? 9.5 : i % 3 === 1 ? 7.2 : 8.4,
        back: 0.4,
        r0: 1.35,
        r1: 1.15,
      }));
    default:
      return [];
  }
}

function hairTone(
  style: PlayerHairStyleId,
  pal: SdPaintPalette,
  nl: number,
  lam: number,
  phi: number,
  outer: boolean,
  hl: number,
): { c: string; d: string } {
  if (style === 'buzz') {
    return { c: pickTone(pal.stubble, nl, 0.5, -0.1), d: pal.hair.deep };
  }
  const al = Math.abs(lam);
  const useTip = pal.hairTip !== null && ((outer && phi > 0.62) || phi > 0.84);
  const ramp = useTip && pal.hairTip ? pal.hairTip : pal.hair;
  let c = pickTone(ramp, nl, 0.48, -0.05);
  if (style === 'braids') {
    const row = Math.floor((lam + 4) * 5.2);
    if (row % 2 === 0) c = ramp.sh;
  } else if (style === 'parted') {
    if (lam > 0.36 && lam < 0.5 && phi > 0.3) c = ramp.deep;
  } else if (style === 'swept_back' || style === 'long_flow') {
    const k = Math.floor((lam + 4) * 6.5);
    if (k % 3 === 0 && c === ramp.base) c = ramp.sh;
  } else if (style === 'curly' || style === 'afro') {
    if (Math.sin(lam * 9) * Math.sin(phi * 9) > 0.55 && c !== ramp.sh) c = ramp.sh;
  } else if (style === 'dreads') {
    const k = Math.floor((lam + 4) * 4.4);
    if (k % 2 === 0 && c === ramp.base) c = ramp.sh;
  }
  // v12.33 crisper silhouettes: a 1px shaded hairline edge over the forehead / temples and a
  // glossy highlight band on the lit upper-left of sleek styles (textured styles keep clusters)
  if (al < 1.35 && phi < hl + 0.08 && style !== 'afro') {
    c = ramp.sh;
  } else if (
    style !== 'curly' &&
    style !== 'afro' &&
    style !== 'dreads' &&
    phi > 0.48 &&
    phi < 0.66 &&
    lam > -1.25 &&
    lam < 0.15 &&
    nl > 0.18
  ) {
    c = ramp.hi;
  }
  return { c, d: ramp.deep };
}

function headLocal(
  nx: number,
  ny: number,
  nz: number,
  theta: number,
  tilt: number,
): { lam: number; phi: number } {
  const alpha = Math.atan2(nz, nx);
  return { lam: wrapPi(alpha - theta), phi: Math.asin(clamp(-ny, -1, 1)) + tilt };
}

function headSurfacePoint(
  hc: SdScreenPoint,
  rx: number,
  ry: number,
  theta: number,
  lam: number,
  phi: number,
  scale = 1,
): SdScreenPoint {
  const a = lam + theta;
  return {
    x: hc.x + rx * scale * Math.cos(phi) * Math.cos(a),
    y: hc.y - ry * scale * Math.sin(phi),
    z: hc.z + rx * scale * Math.cos(phi) * Math.sin(a),
  };
}

/**
 * v12.33 facial hair zone under the jaw (head-local lam / phi). Returns the 3-tone cel ramp
 * to paint with, or null. Beards live on the skull surface only (never a floating component).
 */
function beardTone(
  beard: SdBeardStyle,
  pal: SdPaintPalette,
  lam: number,
  phi: number,
  nl: number,
): { c: string; d: string } | null {
  if (beard === 'none') return null;
  const al = Math.abs(lam);
  if (al > 1.55 || phi > -0.16 || phi < -0.78) return null;
  let ramp: SdRamp | null = null;
  if (beard === 'stubble') {
    // Short shadow along the jawline and chin (cheeks stay clean)
    if ((phi <= -0.5 && al < 1.25) || (phi <= -0.36 && al > 0.85 && al < 1.4)) ramp = pal.stubble;
  } else if (beard === 'goatee') {
    // Chin tuft only (no mouth line: the SD face has no mouth)
    if (phi <= -0.52 && al < 0.36) ramp = pal.hair;
  } else if ((phi <= -0.5 && al < 1.42) || (al > 0.88 && al < 1.5)) {
    // Full beard: jaw band joined to the sideburns, framing a clean cheek
    ramp = pal.hair;
  }
  if (!ramp) return null;
  // 3-tone cel: highlight on the lit cheek, base, shadow tucked under the chin
  const c = phi < -0.66 ? ramp.sh : nl > 0.62 ? ramp.hi : nl > 0.2 ? ramp.base : ramp.sh;
  return { c, d: ramp.deep };
}

function paintHead(R: SdRaster, an: SdPoseAnchors, spec: SdCharacterSpec, pose: SdPose): void {
  const pal = spec.palette;
  const hc = an.headCenter;
  const faceMetrics = SD_FACE_SHAPE_METRICS[spec.faceShape ?? 'athletic'];
  const rx = an.headRx + faceMetrics.dRx;
  const ry = an.headRy + faceMetrics.dRy;
  const theta = pose.headYaw * DEG;
  const tilt = -(pose.headTilt ?? 0) * DEG * 0.55;
  const style = spec.hairStyle;
  const shape = HAIR_SHAPES[style];
  const beard = spec.beardStyle ?? 'none';

  // 1) Skull (round chibi head; v12.33 jaw curve per face shape below ny 0.35)
  const pad = 6;
  for (let y = Math.floor(hc.y - ry - pad); y <= Math.ceil(hc.y + ry + pad); y += 1) {
    for (let x = Math.floor(hc.x - rx - pad); x <= Math.ceil(hc.x + rx + pad); x += 1) {
      const dx = x + 0.5 - hc.x;
      const dy = y + 0.5 - hc.y;
      let ny = dy / ry;
      let nx = dx / rx;
      if (ny > 0.35) {
        const jt = (ny - 0.35) / 0.65;
        const k = 1 - faceMetrics.jawPinch * Math.pow(jt, 2);
        nx /= k;
        // Squarer chin: the bottom of the jaw flattens instead of rounding off
        if (faceMetrics.chinFlat > 0 && ny > 0.82) ny += faceMetrics.chinFlat * ((ny - 0.82) / 0.18);
      }
      const rho2 = nx * nx + ny * ny;
      if (rho2 > 1.04) continue;
      const nz = Math.sqrt(Math.max(0, 1 - rho2));
      ny = clamp(ny, -1, 1);
      const nl = nx * LIGHT.x + ny * LIGHT.y + nz * LIGHT.z;
      const { lam, phi } = headLocal(nx, ny, nz, theta, tilt);
      let c = pickTone(pal.skin, nl, 0.56, -0.18);
      let d = pal.skin.deep;
      const bt = beardTone(beard, pal, lam, phi, nl);
      if (bt) {
        c = bt.c;
        d = bt.d;
      }
      if (shape && !bt) {
        const hl = hairlineLat(style, shape, lam);
        if (isStubbleZone(style, lam, phi, hl)) {
          c = pickTone(pal.stubble, nl, 0.5, -0.1);
          d = pal.stubble.deep;
        } else if (phi < hl && phi > hl - 0.14 && Math.abs(lam) < 1.25 && shape.shell > 0.5) {
          // Soft hair shadow cast on the forehead under the fringe
          c = nl > 0.56 ? pal.skin.base : pal.skin.sh;
        }
      }
      R.plot(x, y, hc.z + nz * rx, c, d, G_HEAD);
    }
  }

  // 2) Ears at longitude +-90deg (visible from the side / 3-4 views)
  for (const side of [1, -1] as const) {
    const ep = headSurfacePoint(hc, rx, ry, theta, side * (Math.PI / 2), -0.14 + tilt, 0.98);
    const facing = (ep.z - hc.z) / rx;
    if (facing < -0.1) continue;
    const er = 1.55;
    for (let y = Math.floor(ep.y - er - 1); y <= Math.ceil(ep.y + er + 1); y += 1) {
      for (let x = Math.floor(ep.x - er - 1); x <= Math.ceil(ep.x + er + 1); x += 1) {
        const dx = x + 0.5 - ep.x;
        const dy = y + 0.5 - ep.y;
        if ((dx * dx) / (er * er * 0.7) + (dy * dy) / (er * er) > 1.05) continue;
        const inner = facing > 0.55 && Math.abs(dx) < 0.6 && Math.abs(dy) < 0.9;
        const c = inner ? pal.skin.sh : dx < 0 ? pal.skin.base : pal.skin.sh;
        R.plot(x, y, ep.z + 0.6, c, pal.skin.deep, G_HEAD);
      }
    }
  }

  // 3) Eyes & brows
  paintEyes(R, hc, rx, ry, theta, tilt, spec, pose.mood ?? 'normal');

  // 4) Hair shell
  if (shape) {
    const T = shape.shell + 3.6;
    for (let y = Math.floor(hc.y - ry - T - 1); y <= Math.ceil(hc.y + ry + T + 1); y += 1) {
      for (let x = Math.floor(hc.x - rx - T - 1); x <= Math.ceil(hc.x + rx + T + 1); x += 1) {
        const dx = x + 0.5 - hc.x;
        const dy = y + 0.5 - hc.y;
        const nx0 = dx / rx;
        const ny0 = dy / ry;
        const rho = Math.hypot(nx0, ny0);
        let nx: number;
        let ny: number;
        let nz: number;
        if (rho < 1) {
          nx = nx0;
          ny = ny0;
          nz = Math.sqrt(1 - rho * rho);
        } else {
          nx = nx0 / rho;
          ny = ny0 / rho;
          nz = 0;
        }
        const { lam, phi } = headLocal(nx, ny, nz, theta, tilt);
        const hl = hairlineLat(style, shape, lam);
        if (phi < hl) continue;
        if (style !== 'buzz' && isStubbleZone(style, lam, phi, hl)) continue;
        const th = Math.max(0, shape.shell + hairExtraThickness(style, lam, phi, Math.atan2(dy, dx)));
        if (th <= 0.05 && rho >= 1) continue;
        const ex = dx / (rx + th);
        const ey = dy / (ry + th);
        const er2 = ex * ex + ey * ey;
        if (er2 > 1.02) continue;
        if (rho < 1 && th <= 0.05) continue;
        const hnz = Math.sqrt(Math.max(0, 1 - er2));
        const nl = ex * LIGHT.x + ey * LIGHT.y + hnz * LIGHT.z;
        const tone = hairTone(style, pal, nl, lam, phi, rho >= 0.97, hl);
        R.plot(x, y, hc.z + hnz * (rx + th) + 0.5, tone.c, tone.d, G_HAIR);
      }
    }
  }

  // 5) Hanging locks / ponytail / braid tails
  const drapes = hairDrapes(style);
  for (let i = 0; i < drapes.length; i += 1) {
    const dseg = drapes[i];
    const start = headSurfacePoint(hc, rx, ry, theta, dseg.lam, dseg.phi + tilt, 1.0);
    const outAng = dseg.lam + theta;
    const end = {
      x: start.x + Math.cos(outAng) * dseg.out,
      y: start.y + dseg.down,
      z: start.z + Math.sin(outAng) * dseg.out - dseg.back,
    };
    const onViewerSide = start.z > hc.z + 0.5;
    paintRoundedCapsuleLimb(
      R,
      start,
      end,
      dseg.r0,
      dseg.r1,
      G_DRAPE,
      (t, nl) => {
        const tip = pal.hairTip !== null && t > 0.6;
        const ramp = tip && pal.hairTip ? pal.hairTip : pal.hair;
        return { c: pickTone(ramp, nl, 0.48, -0.08), d: ramp.deep };
      },
      onViewerSide ? 0.4 : 0,
    );
  }

  // 6) Ponytail / braid tails anchored on the screen silhouette edge so they read in 3/4 views
  if (style === 'ponytail' || style === 'braids') {
    paintSilhouetteTails(R, hc, rx, ry, theta, style, pal);
  }
}

/** Hair tails hung from the visible back edge of the head silhouette (not hidden behind the skull). */
function paintSilhouetteTails(
  R: SdRaster,
  hc: SdScreenPoint,
  rx: number,
  ry: number,
  theta: number,
  style: PlayerHairStyleId,
  pal: SdPaintPalette,
): void {
  const faceX = Math.cos(theta);
  const backSide = faceX > 0.25 ? -1 : faceX < -0.25 ? 1 : 0;
  const hairShade = (t: number, nl: number) => {
    const tip = pal.hairTip !== null && t > 0.6;
    const ramp = tip && pal.hairTip ? pal.hairTip : pal.hair;
    return { c: pickTone(ramp, nl, 0.48, -0.08), d: ramp.deep };
  };
  if (style === 'ponytail') {
    const side = backSide === 0 ? 0 : backSide;
    const root = {
      x: hc.x + side * (rx - 0.8),
      y: hc.y - ry * 0.4,
      z: hc.z - rx * (side === 0 ? 0.9 : 0.35),
    };
    const bend = { x: root.x + side * 2.8, y: root.y + 1.1, z: root.z };
    const tip = { x: bend.x + side * 0.9, y: bend.y + 6.2, z: root.z };
    paintRoundedCapsuleLimb(R, root, bend, 1.9, 1.7, G_DRAPE, hairShade, 0);
    paintRoundedCapsuleLimb(R, bend, tip, 1.7, 1.0, G_DRAPE, hairShade, 0);
    const tie = { x: lerp(root.x, bend.x, 0.42), y: lerp(root.y, bend.y, 0.42), z: root.z + 0.4 };
    paintRoundedCapsuleLimb(R, tie, tie, 1.1, 1.1, G_DRAPE, () => ({ c: pal.hairTie, d: pal.hair.deep }), 0.5);
    return;
  }
  // Braids: two cornrow tails per side hanging from behind the ears to the shoulders
  for (const side of [-1, 1] as const) {
    for (let k = 0; k < 2; k += 1) {
      const inset = k === 0 ? 0.9 : 2.6;
      const root = { x: hc.x + side * (rx - inset), y: hc.y + 0.6, z: hc.z - rx * 0.5 };
      const tip = { x: root.x + side * 0.6, y: root.y + (k === 0 ? 6.2 : 5.0), z: root.z };
      paintRoundedCapsuleLimb(R, root, tip, 0.95, 0.85, G_DRAPE, hairShade, 0);
    }
  }
}

/**
 * v12.33 eye bitmap, column 0 = inner corner (toward the nose). Legend: L = upper lid / lash line,
 * P = pupil, I = iris, . = skin. A white catchlight is added on the top-left eye-body pixel.
 */
export interface EyeBitmap {
  readonly rows: readonly string[];
  readonly browLift: number;
  /** Brow pixel offsets (+ = lower) from the inner end outward. */
  readonly brow: readonly number[];
}

export const SD_EYE_BITMAPS: Readonly<Record<PlayerEyeStyleId, EyeBitmap>> = {
  // Balanced round eyes, level brows
  normal: { rows: ['LLL', 'PPI', 'PPI'], browLift: 2, brow: [0, 0, 0] },
  // Upswept outer lash flick, brow angled down toward the nose
  sharp: { rows: ['LLLL', 'PPIL', '.PP.'], browLift: 2, brow: [1, 0, 0, -1] },
  // Soft droop at the outer corner, raised arched brow
  gentle: { rows: ['LL.', 'PPL', 'PPI'], browLift: 3, brow: [0, -1, 0] },
  // Squint: heavy lid over a slit with a lower lid line, low straight brow
  narrow: { rows: ['LLLL', 'PPPI', '.LL.'], browLift: 2, brow: [0, 0, 1, 1] },
  // Big open eyes, high brows
  wide: { rows: ['LLLL', 'PPPI', 'PPPI'], browLift: 3, brow: [0, -1, -1] },
};

function paintEyes(
  R: SdRaster,
  hc: SdScreenPoint,
  rx: number,
  ry: number,
  theta: number,
  tilt: number,
  spec: SdCharacterSpec,
  mood: SdEyeMood,
): void {
  const pal = spec.palette;
  const bmp = SD_EYE_BITMAPS[spec.eyeStyle];
  const lash = pal.lash ?? pal.pupil;
  const iris = pal.iris ?? pal.pupil;
  const face = headSurfacePoint(hc, rx, ry, theta, 0, -0.1 + tilt, 0.96);
  const host = [G_HEAD];
  const fullW = bmp.rows[0].length;
  const h = bmp.rows.length;
  for (const side of [1, -1] as const) {
    const lamE = side * 0.47;
    const phiE = -0.1 + tilt;
    const e = headSurfacePoint(hc, rx, ry, theta, lamE, phiE, 0.95);
    const facing = (e.z - hc.z) / rx;
    if (facing < 0.2) continue;
    const narrowView = facing < 0.5;
    const w = narrowView ? 2 : fullW;
    const left = Math.round(e.x - w / 2);
    const top = Math.round(e.y - h / 2);
    const innerDir = face.x - e.x >= 0 ? 1 : -1;
    // bitmap column -> screen column (inner corner faces the nose on both eyes)
    const colX = (c: number) => (innerDir > 0 ? left + (w - 1 - c) : left + c);

    if (mood === 'joy') {
      // Happy closed ^ ^ eyes drawn with the lash line
      R.feature(left, top + 1, lash, host);
      R.feature(left + (w > 1 ? 1 : 0), top, lash, host);
      if (w > 2) R.feature(left + 2, top + 1, lash, host);
    } else {
      let catchDone = narrowView;
      for (let ry2 = 0; ry2 < h; ry2 += 1) {
        const row = bmp.rows[ry2];
        for (let c = 0; c < w; c += 1) {
          const ch = row[c];
          if (ch === '.') continue;
          R.feature(colX(c), top + ry2, ch === 'L' ? lash : ch === 'I' ? iris : pal.pupil, host);
        }
      }
      // Catchlight: top-left pixel of the eye body (first non-lid row, leftmost on screen)
      for (let ry2 = 1; ry2 < h && !catchDone; ry2 += 1) {
        for (let sx = 0; sx < w && !catchDone; sx += 1) {
          const c = innerDir > 0 ? w - 1 - sx : sx;
          const ch = bmp.rows[ry2][c];
          if (ch === 'P' || ch === 'I') {
            R.feature(left + sx, top + ry2, pal.catchlight, host);
            catchDone = true;
          }
        }
      }
    }

    // Brows: per-style height / angle (inner end follows the nose side)
    const by = top - bmp.browLift;
    const bw = narrowView ? 2 : bmp.brow.length;
    for (let i = 0; i < bw; i += 1) {
      const dyBase = bmp.brow[i] ?? 0;
      const dy = dyBase + (mood === 'focus' && i === 0 ? 1 : 0);
      const bx = innerDir > 0 ? Math.round(e.x + bw / 2) - 1 - i : Math.round(e.x - bw / 2) + i;
      R.feature(bx, by + dy, pal.brow, [G_HEAD, G_HAIR]);
    }
  }
}

// ----------------------------------------------------------------------------
// Limbs
// ----------------------------------------------------------------------------

function paintArm(
  R: SdRaster,
  side: 1 | -1,
  an: SdPoseAnchors,
  spec: SdCharacterSpec,
  zFront: number,
): void {
  const m = spec.metrics;
  const pal = spec.palette;
  const group = side === 1 ? G_ARM_R : G_ARM_L;
  const s = side === 1 ? an.shoulderR : an.shoulderL;
  const e = side === 1 ? an.elbowR : an.elbowL;
  const h = side === 1 ? an.handR : an.handL;
  const sleeve = pal.isGk ? 1.1 : 0.58;
  paintRoundedCapsuleLimb(R, s, e, m.armR + 0.25, m.armR, group, (t, nl) => {
    const ramp = t < sleeve ? pal.shirt : pal.skin;
    return { c: pickTone(ramp, nl, 0.46, -0.1), d: ramp.deep };
  }, zFront);
  paintRoundedCapsuleLimb(R, e, h, m.armR * 0.95, m.armR * 0.88, group, (_t, nl) => {
    const ramp = pal.isGk ? pal.shirt : pal.skin;
    return { c: pickTone(ramp, nl, 0.46, -0.12), d: ramp.deep };
  }, zFront);
  if (pal.isGk) {
    paintRoundedCapsuleLimb(R, h, h, 2.15, 2.15, group, (_t, nl) => ({
      c: nl < -0.25 ? pal.gloveTrim : pickTone(pal.glove, nl, 0.4, -0.05),
      d: pal.glove.deep,
    }), 0.4 + zFront);
  } else {
    paintJointDisc(R, h, m.armR * 1.02, group, pal.skin, 0.3 + zFront);
  }
}

function paintLeg(
  R: SdRaster,
  side: 1 | -1,
  an: SdPoseAnchors,
  spec: SdCharacterSpec,
): void {
  const m = spec.metrics;
  const pal = spec.palette;
  const group = side === 1 ? G_LEG_R : G_LEG_L;
  const hip = side === 1 ? an.hipR : an.hipL;
  const knee = side === 1 ? an.kneeR : an.kneeL;
  const ankle = side === 1 ? an.ankleR : an.ankleL;
  const heel = side === 1 ? an.heelR : an.heelL;
  const toe = side === 1 ? an.toeR : an.toeL;
  paintRoundedCapsuleLimb(R, hip, knee, m.thighR, m.thighR * 0.9, group, (t, nl) => {
    const ramp = t < 0.3 ? pal.shorts : pal.skin;
    return { c: pickTone(ramp, nl, 0.46, -0.1), d: ramp.deep };
  });
  paintJointDisc(R, knee, m.thighR * 0.88, group, pal.skin);
  paintRoundedCapsuleLimb(R, knee, ankle, m.shinR, m.shinR * 0.82, group, (t, nl) => {
    if (t < 0.12) return { c: pickTone(pal.skin, nl, 0.46, -0.1), d: pal.skin.deep };
    if (t < 0.26) return { c: pal.sockBand, d: pal.sock.deep };
    return { c: pickTone(pal.sock, nl, 0.46, -0.1), d: pal.sock.deep };
  });
  paintRoundedCapsuleLimb(R, heel, toe, 1.32, 1.22, group, (t, nl) => {
    const c = nl > 0.42 && t > 0.3 ? pal.boot.hi : nl < -0.35 ? pal.boot.sh : pal.boot.base;
    return { c, d: pal.boot.deep };
  }, 0.2);
}

function paintNeck(R: SdRaster, an: SdPoseAnchors, spec: SdCharacterSpec): void {
  const pal = spec.palette;
  const top = {
    x: an.neck.x + an.headUp.x * 3,
    y: an.neck.y + an.headUp.y * 3,
    z: an.neck.z + an.headUp.z * 3,
  };
  const bottom = {
    x: an.neck.x - an.headUp.x * 0.6,
    y: an.neck.y - an.headUp.y * 0.6,
    z: an.neck.z - an.headUp.z * 0.6,
  };
  paintRoundedCapsuleLimb(R, bottom, top, 2.1, 2.1, G_NECK, (_t, nl) => ({
    c: nl > 0.62 ? pal.skin.base : pal.skin.sh,
    d: pal.skin.deep,
  }), -0.6);
}

// ----------------------------------------------------------------------------
// Compositing: selective inner contour, grounding, despeckle, outline
// ----------------------------------------------------------------------------

function contourPair(gp: number, gq: number): boolean {
  if (gp === gq) return false;
  return !(isHeadFamily(gp) && isHeadFamily(gq));
}

function applySelectiveContour(R: SdRaster): void {
  const toDarken: number[] = [];
  for (let y = 0; y < BUF_H; y += 1) {
    for (let x = 0; x < BUF_W; x += 1) {
      const i = y * BUF_W + x;
      if (!R.col[i] || R.prot[i]) continue;
      const gp = R.grp[i];
      const zp = R.zb[i];
      const nb = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (const [qx, qy] of nb) {
        if (qx < 0 || qy < 0 || qx >= BUF_W || qy >= BUF_H) continue;
        const j = qy * BUF_W + qx;
        if (!R.col[j]) continue;
        const gq = R.grp[j];
        if (!contourPair(gp, gq)) continue;
        if (R.zb[j] > zp + 1.4) {
          toDarken.push(i);
          break;
        }
      }
    }
  }
  for (const i of toDarken) {
    const d = R.deep[i];
    if (d) R.col[i] = d;
  }
}

const CELL_N = SD_SPRITE_CELL * SD_SPRITE_CELL;

function despeckleCells(cells: (string | null)[], protectedMask: Uint8Array): void {
  const w = SD_SPRITE_CELL;
  const fixes: [number, string][] = [];
  for (let y = 1; y < w - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      if (protectedMask[i]) continue;
      const c = cells[i];
      if (!c) continue;
      const l = cells[i - 1];
      if (l && l !== c && l === cells[i + 1] && l === cells[i - w] && l === cells[i + w]) {
        fixes.push([i, l]);
      }
    }
  }
  for (const [i, c] of fixes) cells[i] = c;
}

/** Drop pixels that are not 4-connected to the main body (one solid silhouette). */
function keepLargestComponent(cells: (string | null)[]): void {
  const w = SD_SPRITE_CELL;
  const label = new Int32Array(CELL_N).fill(-1);
  let best = -1;
  let bestSize = 0;
  let next = 0;
  for (let i = 0; i < CELL_N; i += 1) {
    if (label[i] !== -1 || !cells[i]) continue;
    const id = next;
    next += 1;
    let size = 0;
    const stack = [i];
    label[i] = id;
    while (stack.length > 0) {
      const k = stack.pop() as number;
      size += 1;
      const kx = k % w;
      const ky = (k - kx) / w;
      if (kx > 0 && label[k - 1] === -1 && cells[k - 1]) {
        label[k - 1] = id;
        stack.push(k - 1);
      }
      if (kx < w - 1 && label[k + 1] === -1 && cells[k + 1]) {
        label[k + 1] = id;
        stack.push(k + 1);
      }
      if (ky > 0 && label[k - w] === -1 && cells[k - w]) {
        label[k - w] = id;
        stack.push(k - w);
      }
      if (ky < w - 1 && label[k + w] === -1 && cells[k + w]) {
        label[k + w] = id;
        stack.push(k + w);
      }
    }
    if (size > bestSize) {
      bestSize = size;
      best = id;
    }
  }
  if (next <= 1) return;
  for (let i = 0; i < CELL_N; i += 1) {
    if (label[i] !== -1 && label[i] !== best) cells[i] = null;
  }
}

export interface SdFrameRenderInfo {
  readonly grid: PixelGrid;
  readonly shiftY: number;
  readonly shiftX: number;
  readonly anchors: SdPoseAnchors;
}

/** v12.33: whole-pixel lift of a gait frame from its bob (0 for contact / squash frames). */
export function resolveSdPoseLift(pose: SdPose): number {
  return Math.max(0, Math.round(pose.bob ?? 0));
}

/** Paint one complete 52x52 SD frame (grounded or airborne) with outline. */
export function renderSdCharacterFrame(spec: SdCharacterSpec, pose: SdPose): SdFrameRenderInfo {
  const an = computePoseAnchors(pose, spec.metrics);
  const R = new SdRaster();

  paintLeg(R, 1, an, spec);
  paintLeg(R, -1, an, spec);
  paintTorso(R, an, spec);
  paintNeck(R, an, spec);
  paintArm(R, 1, an, spec, pose.armFront ?? 0);
  paintArm(R, -1, an, spec, pose.armFront ?? 0);
  paintHead(R, an, spec, pose);
  applySelectiveContour(R);

  // Measure painted extents
  let minX = BUF_W;
  let maxX = -1;
  let minY = BUF_H;
  let maxY = -1;
  for (let y = 0; y < BUF_H; y += 1) {
    for (let x = 0; x < BUF_W; x += 1) {
      if (!R.col[y * BUF_W + x]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  // Grounding: lowest pixel sits on the foot line (airborne frames lifted, never clipped at the top).
  // v12.33: a positive bob lifts flight-phase gait frames off the line; contact frames stay on it.
  let shiftY = SD_SPRITE_FOOT_Y - Math.max(0, Math.round(pose.air ?? 0)) - resolveSdPoseLift(pose) - maxY;
  if (minY + shiftY < 1) shiftY = 1 - minY;
  let shiftX = 0;
  if (minX < 1) shiftX = 1 - minX;
  else if (maxX > SD_SPRITE_CELL - 2) shiftX = SD_SPRITE_CELL - 2 - maxX;

  const cells: (string | null)[] = Array.from<string | null>({ length: CELL_N }).fill(null);
  const protMask = new Uint8Array(CELL_N);
  for (let y = 0; y < BUF_H; y += 1) {
    const ty = y + shiftY;
    if (ty < 0 || ty >= SD_SPRITE_CELL) continue;
    for (let x = 0; x < BUF_W; x += 1) {
      const c = R.col[y * BUF_W + x];
      if (!c) continue;
      const tx = x + shiftX;
      if (tx < 0 || tx >= SD_SPRITE_CELL) continue;
      cells[ty * SD_SPRITE_CELL + tx] = c;
      if (R.prot[y * BUF_W + x]) protMask[ty * SD_SPRITE_CELL + tx] = 1;
    }
  }
  despeckleCells(cells, protMask);
  keepLargestComponent(cells);
  const g = new PixelGrid(SD_SPRITE_CELL, SD_SPRITE_CELL);
  for (let i = 0; i < CELL_N; i += 1) {
    const c = cells[i];
    if (c) g.set(i % SD_SPRITE_CELL, Math.floor(i / SD_SPRITE_CELL), c);
  }
  g.applyOuterOutline(SD_SPRITE_OUTLINE);

  const shiftPt = (p: SdScreenPoint): SdScreenPoint => ({ x: p.x + shiftX, y: p.y + shiftY, z: p.z });
  const shifted: SdPoseAnchors = {
    ...an,
    pelvis: shiftPt(an.pelvis),
    crotch: shiftPt(an.crotch),
    torsoCenter: shiftPt(an.torsoCenter),
    neck: shiftPt(an.neck),
    headCenter: shiftPt(an.headCenter),
    shoulderR: shiftPt(an.shoulderR),
    shoulderL: shiftPt(an.shoulderL),
    elbowR: shiftPt(an.elbowR),
    elbowL: shiftPt(an.elbowL),
    handR: shiftPt(an.handR),
    handL: shiftPt(an.handL),
    hipR: shiftPt(an.hipR),
    hipL: shiftPt(an.hipL),
    kneeR: shiftPt(an.kneeR),
    kneeL: shiftPt(an.kneeL),
    ankleR: shiftPt(an.ankleR),
    ankleL: shiftPt(an.ankleL),
    heelR: shiftPt(an.heelR),
    heelL: shiftPt(an.heelL),
    toeR: shiftPt(an.toeR),
    toeL: shiftPt(an.toeL),
  };
  return { grid: g, shiftX, shiftY, anchors: shifted };
}

// ============================================================================
// 20 Actions x 115 Frames — pose tables (v12.33)
// ============================================================================

type GaitKey = readonly [number, number, number]; // [phase, hip, knee]

function sampleGait(keys: readonly GaitKey[], phase: number): { hip: number; knee: number } {
  const p = ((phase % 1) + 1) % 1;
  for (let i = 1; i < keys.length; i += 1) {
    if (p <= keys[i][0]) {
      const k0 = keys[i - 1];
      const k1 = keys[i];
      const s = (1 - Math.cos(((p - k0[0]) / (k1[0] - k0[0])) * Math.PI)) / 2;
      return { hip: lerp(k0[1], k1[1], s), knee: lerp(k0[2], k1[2], s) };
    }
  }
  return { hip: keys[0][1], knee: keys[0][2] };
}

const SPRINT_KEYS: readonly GaitKey[] = [
  [0.0, 34, 16],
  [0.125, 14, 40],
  [0.25, -10, 30],
  [0.375, -40, 20],
  [0.5, -32, 82],
  [0.625, -6, 118],
  [0.75, 46, 100],
  [0.875, 60, 46],
  [1.0, 34, 16],
];

const JOG_KEYS: readonly GaitKey[] = [
  [0.0, 24, 14],
  [0.125, 9, 30],
  [0.25, -7, 22],
  [0.375, -26, 16],
  [0.5, -20, 60],
  [0.625, -2, 80],
  [0.75, 26, 66],
  [0.875, 34, 30],
  [1.0, 24, 14],
];

const DRIBBLE_KEYS: readonly GaitKey[] = [
  [0.0, 30, 8],
  [0.125, 16, 30],
  [0.25, -6, 28],
  [0.375, -30, 18],
  [0.5, -24, 70],
  [0.625, -4, 96],
  [0.75, 30, 80],
  [0.875, 40, 34],
  [1.0, 30, 8],
];

function gaitFrames(
  keys: readonly GaitKey[],
  count: number,
  opts: {
    readonly yaw: number;
    readonly headYaw: number;
    readonly pitch: number;
    readonly armGain: number;
    readonly elbow: number;
    readonly armAb: number;
    readonly headTilt?: (k: number) => number;
    readonly touchToe?: number;
    /** v12.33 per-frame vertical bob over one half-cycle (contact, load, push, flight). */
    readonly bob?: readonly number[];
    /** v12.33 shoulder counter-rotation gain against the right hip angle (clamped to +-16deg). */
    readonly torsoGain?: number;
  },
): SdPose[] {
  const frames: SdPose[] = [];
  for (let k = 0; k < count; k += 1) {
    const p = k / count;
    const r = sampleGait(keys, p);
    const l = sampleGait(keys, p + 0.5);
    const armRsh = -r.hip * opts.armGain + 4;
    const armLsh = -l.hip * opts.armGain + 4;
    const bob = opts.bob ? opts.bob[k % opts.bob.length] : undefined;
    const torsoYaw =
      opts.torsoGain !== undefined ? clamp((r.hip - l.hip) * 0.5 * opts.torsoGain, -16, 16) : undefined;
    frames.push({
      yaw: opts.yaw,
      headYaw: opts.headYaw,
      headTilt: opts.headTilt ? opts.headTilt(k) : -2,
      pitch: opts.pitch,
      bob,
      torsoYaw,
      legR: { hip: r.hip, knee: r.knee, ab: 3, toe: k === 0 && opts.touchToe !== undefined ? opts.touchToe : undefined },
      legL: { hip: l.hip, knee: l.knee, ab: 3 },
      armR: { sh: armRsh, el: opts.elbow + Math.max(0, armRsh) * 0.25, ab: opts.armAb },
      armL: { sh: armLsh, el: opts.elbow + Math.max(0, armLsh) * 0.25, ab: opts.armAb },
    });
  }
  return frames;
}

const SIDE_BIAS = 25;

function spinFrames(): SdPose[] {
  const frames: SdPose[] = [];
  for (let k = 0; k < 8; k += 1) {
    const yaw = (((-45 * k) % 360) + 360) % 360;
    // Side frames (0 & 4) bias the face slightly toward the camera so a profile eye reads
    const headYaw = k === 0 ? SIDE_BIAS : k === 4 ? 180 - SIDE_BIAS : yaw;
    const even = k % 2 === 0;
    frames.push({
      yaw,
      headYaw,
      headTilt: 4,
      pitch: 10,
      roll: even ? 4 : -4,
      legR: even ? { hip: 18, knee: 30, ab: 8 } : { hip: -8, knee: 44, ab: 10 },
      legL: even ? { hip: -12, knee: 24, ab: 8 } : { hip: 12, knee: 20, ab: 6 },
      armR: { sh: even ? 24 : 10, el: 44, ab: 42 },
      armL: { sh: even ? 8 : 26, el: 40, ab: 40 },
    });
  }
  return frames;
}

function buildActionPoses(): Readonly<Record<PitchSpriteAction, readonly SdPose[]>> {
  const loco = { yaw: 20, headYaw: 56 };
  const idle: SdPose[] = [0, 1, 2, 3].map((k) => ({
    yaw: 28,
    headYaw: k === 2 ? 66 : 58,
    headTilt: k === 1 ? 4 : k === 2 ? -2 : 0,
    pitch: 3,
    dx: k === 1 ? 0.4 : k === 3 ? -0.4 : 0,
    legR: { hip: 5, knee: [8, 16, 10, 6][k], ab: 6 },
    legL: { hip: -5, knee: [10, 18, 12, 8][k], ab: 6 },
    armR: { sh: [4, 0, -4, 2][k], el: [16, 22, 14, 10][k], ab: 12 },
    armL: { sh: [-2, 2, 6, 0][k], el: [14, 20, 18, 12][k], ab: 12 },
  }));

  // v12.33 bob per half-cycle: [foot strike squash, load, push-off, flight lift]
  const jog = gaitFrames(JOG_KEYS, 8, {
    ...loco,
    pitch: 8,
    armGain: 0.85,
    elbow: 78,
    armAb: 10,
    bob: [-0.6, 0, 0.4, 1.2],
    torsoGain: 0.26,
  });
  const sprint = gaitFrames(SPRINT_KEYS, 8, {
    yaw: 16,
    headYaw: 52,
    pitch: 15,
    armGain: 1.0,
    elbow: 92,
    armAb: 8,
    headTilt: () => -4,
    bob: [-0.8, -0.2, 0.6, 1.8],
    torsoGain: 0.32,
  });
  const dribbleRun = gaitFrames(DRIBBLE_KEYS, 8, {
    yaw: 22,
    headYaw: 54,
    pitch: 12,
    armGain: 0.7,
    elbow: 62,
    armAb: 24,
    headTilt: (k) => (k <= 2 ? 10 : k >= 5 ? -4 : 2),
    touchToe: 118,
    bob: [-0.6, 0, 0.6, 1.4],
    torsoGain: 0.24,
  });

  const shieldScan: SdPose[] = [0, 1, 2, 3].map((k) => ({
    yaw: 40,
    headYaw: [26, 58, 84, 54][k],
    headTilt: [6, 2, -2, 4][k],
    pitch: 17,
    dx: [0, 0.6, 0, -0.6][k],
    legR: { hip: 14, knee: [34, 40, 36, 30][k], ab: 12 },
    legL: { hip: -14, knee: [30, 34, 38, 32][k], ab: 12 },
    armR: { sh: [-58, -64, -60, -54][k], el: 14, ab: 32 },
    armL: { sh: [24, 30, 20, 26][k], el: 52, ab: 22 },
  }));

  const jockey: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => {
    const s = Math.sin((k / 6) * Math.PI * 2);
    const c = Math.cos((k / 6) * Math.PI * 2);
    return {
      yaw: 34,
      headYaw: 44,
      headTilt: 6,
      pitch: 18,
      dx: s * 0.8,
      // v12.33 small shuffle hops on the jockey: plant (squash) -> hop -> plant
      bob: [-0.5, 0.4, 1.0, -0.5, 0.4, 1.0][k],
      torsoYaw: s * 8,
      legR: { hip: 16 + s * 6, knee: 46 + c * 6, ab: 13 + s * 5 },
      legL: { hip: -12 + s * 5, knee: 40 - c * 6, ab: 13 - s * 5 },
      armR: { sh: 14 + c * 6, el: 36, ab: 36 },
      armL: { sh: 20 - c * 6, el: 34, ab: 34 },
      mood: 'focus' as const,
    };
  });

  const callForBall: SdPose[] = [0, 1, 2, 3].map((k) => ({
    yaw: 58,
    headYaw: 66,
    headTilt: -10,
    pitch: 2,
    legR: { hip: 6, knee: 10, ab: 6 },
    legL: { hip: -6, knee: 12, ab: 6 },
    armR: { sh: [150, 166, 172, 160][k], el: [24, 12, 6, 18][k], ab: [36, 42, 38, 32][k] },
    armL: { sh: [8, 12, 6, 10][k], el: 20, ab: 14 },
  }));

  const passKick: SdPose[] = [
    {
      yaw: 24, headYaw: 52, headTilt: 12, pitch: 7,
      legR: { hip: -30, knee: 74, ab: 4 }, legL: { hip: 8, knee: 22, ab: 4 },
      armR: { sh: -24, el: 26, ab: 26 }, armL: { sh: 38, el: 30, ab: 36 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 12, pitch: 7,
      legR: { hip: -2, knee: 56, ab: 2 }, legL: { hip: 4, knee: 26, ab: 4 },
      armR: { sh: -12, el: 30, ab: 30 }, armL: { sh: 30, el: 32, ab: 38 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 10, pitch: 5,
      legR: { hip: 30, knee: 12, ab: -8, toe: 96 }, legL: { hip: 0, knee: 24, ab: 4 },
      armR: { sh: 6, el: 34, ab: 34 }, armL: { sh: 16, el: 30, ab: 40 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 2, pitch: 2,
      legR: { hip: 54, knee: 8, ab: -4 }, legL: { hip: -4, knee: 18, ab: 4 },
      armR: { sh: 22, el: 30, ab: 30 }, armL: { sh: -6, el: 28, ab: 36 },
    },
  ];

  // v12.33 refined power kick: wind-up -> open-hip backswing -> plant -> strike -> extension -> recover
  const powerKick: SdPose[] = [
    {
      yaw: 20, headYaw: 52, headTilt: 6, pitch: 11, torsoYaw: 6,
      legR: { hip: -22, knee: 62 }, legL: { hip: 24, knee: 20 },
      armR: { sh: 24, el: 80, ab: 12 }, armL: { sh: -20, el: 70, ab: 12 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 12, pitch: 4, roll: -6, torsoYaw: 14,
      legR: { hip: -54, knee: 118, ab: 6 }, legL: { hip: 6, knee: 28, ab: 4 },
      armR: { sh: -46, el: 24, ab: 32 }, armL: { sh: 76, el: 20, ab: 50 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 14, pitch: 8, roll: -4, torsoYaw: 8,
      legR: { hip: -10, knee: 98, ab: 4 }, legL: { hip: 2, knee: 32, ab: 4 },
      armR: { sh: -20, el: 28, ab: 36 }, armL: { sh: 54, el: 24, ab: 48 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 14, pitch: 11, torsoYaw: -6,
      legR: { hip: 36, knee: 8, ab: 2, toe: 124 }, legL: { hip: -2, knee: 26, ab: 4 },
      armR: { sh: 40, el: 32, ab: 32 }, armL: { sh: -24, el: 30, ab: 44 },
    },
    {
      yaw: 20, headYaw: 54, headTilt: 4, pitch: -4, torsoYaw: -14,
      legR: { hip: 84, knee: 8, ab: 2 }, legL: { hip: -12, knee: 14, ab: 4 },
      armR: { sh: 30, el: 40, ab: 40 }, armL: { sh: -38, el: 26, ab: 48 },
    },
    {
      yaw: 20, headYaw: 56, headTilt: 0, pitch: 6, torsoYaw: -4, bob: -0.6,
      legR: { hip: 30, knee: 40 }, legL: { hip: -16, knee: 22 },
      armR: { sh: 10, el: 50, ab: 22 }, armL: { sh: -10, el: 44, ab: 24 },
    },
  ];

  const feint: SdPose[] = [
    {
      yaw: 28, headYaw: 56, headTilt: 6, pitch: 12, roll: -12, dx: -1, torsoYaw: -6,
      legR: { hip: 12, knee: 40, ab: 14 }, legL: { hip: -6, knee: 32, ab: 12 },
      armR: { sh: 18, el: 40, ab: 30 }, armL: { sh: 6, el: 36, ab: 38 },
    },
    {
      yaw: 30, headYaw: 66, headTilt: 4, pitch: 14, roll: -20, dx: -1.6, torsoYaw: -12,
      legR: { hip: 16, knee: 46, ab: 18 }, legL: { hip: -4, knee: 38, ab: 10 },
      armR: { sh: 30, el: 36, ab: 26 }, armL: { sh: -6, el: 30, ab: 50 },
    },
    {
      yaw: 28, headYaw: 52, headTilt: 6, pitch: 13, roll: -4, dx: 0, torsoYaw: 0,
      legR: { hip: 8, knee: 40, ab: 10 }, legL: { hip: -8, knee: 40, ab: 10 },
      armR: { sh: 10, el: 40, ab: 36 }, armL: { sh: 10, el: 40, ab: 36 },
    },
    {
      yaw: 26, headYaw: 44, headTilt: 6, pitch: 14, roll: 16, dx: 1.4, torsoYaw: 10,
      legR: { hip: -4, knee: 34, ab: 8 }, legL: { hip: 14, knee: 44, ab: 18 },
      armR: { sh: -4, el: 32, ab: 48 }, armL: { sh: 28, el: 36, ab: 26 },
    },
    {
      yaw: 22, headYaw: 52, headTilt: -2, pitch: 17, roll: 8, dx: 2, torsoYaw: 8,
      legR: { hip: -36, knee: 22 }, legL: { hip: 40, knee: 70 },
      armR: { sh: 40, el: 90, ab: 12 }, armL: { sh: -36, el: 80, ab: 12 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: -4, pitch: 15, roll: 2, dx: 1, torsoYaw: 4,
      legR: { hip: 30, knee: 90 }, legL: { hip: -30, knee: 24 },
      armR: { sh: -30, el: 80, ab: 10 }, armL: { sh: 30, el: 90, ab: 10 },
    },
  ];

  const stepover: SdPose[] = [
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 14, roll: -8, torsoYaw: -8,
      legR: { hip: 40, knee: 72, ab: -16 }, legL: { hip: -6, knee: 26, ab: 8 },
      armR: { sh: 10, el: 40, ab: 44 }, armL: { sh: 20, el: 40, ab: 40 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 14, roll: -4, torsoYaw: -4,
      legR: { hip: 32, knee: 62, ab: 24 }, legL: { hip: -8, knee: 28, ab: 8 },
      armR: { sh: 16, el: 38, ab: 50 }, armL: { sh: 14, el: 40, ab: 36 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 13, roll: 6, torsoYaw: 6,
      legR: { hip: 10, knee: 32, ab: 24 }, legL: { hip: -10, knee: 34, ab: 6 },
      armR: { sh: 20, el: 40, ab: 40 }, armL: { sh: 8, el: 40, ab: 46 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 14, roll: 8, torsoYaw: 8,
      legR: { hip: -6, knee: 26, ab: 8 }, legL: { hip: 40, knee: 72, ab: -16 },
      armR: { sh: 20, el: 40, ab: 40 }, armL: { sh: 10, el: 40, ab: 44 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 14, roll: 4, torsoYaw: 4,
      legR: { hip: -8, knee: 28, ab: 8 }, legL: { hip: 32, knee: 62, ab: 24 },
      armR: { sh: 14, el: 40, ab: 36 }, armL: { sh: 16, el: 38, ab: 50 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 13, roll: -6, torsoYaw: -6,
      legR: { hip: -10, knee: 34, ab: 6 }, legL: { hip: 10, knee: 32, ab: 24 },
      armR: { sh: 8, el: 40, ab: 46 }, armL: { sh: 20, el: 40, ab: 40 },
    },
  ];

  const duel: SdPose[] = [0, 1, 2, 3].map((k) => ({
    yaw: 30,
    headYaw: [44, 50, 42, 48][k],
    headTilt: 8,
    pitch: [16, 19, 15, 18][k],
    roll: [-10, -14, -8, -12][k],
    dx: [0, 0.8, 0, -0.8][k],
    legR: { hip: [20, 24, 16, 22][k], knee: [38, 44, 34, 40][k], ab: 12 },
    legL: { hip: [-18, -14, -22, -16][k], knee: [30, 34, 28, 32][k], ab: 12 },
    armR: { sh: [30, 38, 26, 34][k], el: 84, ab: 36 },
    armL: { sh: [-10, -4, -14, -8][k], el: 50, ab: 28 },
    mood: 'focus' as const,
  }));

  // v12.33 slide tackle (6f): approach lean -> drop -> hip-down slide -> full extension ->
  // skid end with the ball hooked -> push up off the turf
  const slide: SdPose[] = [
    {
      yaw: 14, headYaw: 46, headTilt: 6, pitch: 8, dx: -1, torsoYaw: 6,
      legR: { hip: 34, knee: 26 }, legL: { hip: -30, knee: 50 },
      armR: { sh: -20, el: 50, ab: 20 }, armL: { sh: 26, el: 50, ab: 20 },
      mood: 'focus' as const,
    },
    {
      yaw: 14, headYaw: 46, headTilt: 10, pitch: -16, dx: -2, torsoYaw: 4,
      legR: { hip: 62, knee: 14 }, legL: { hip: 4, knee: 86 },
      armR: { sh: 54, el: 30, ab: 26 }, armL: { sh: -42, el: 20, ab: 28 },
      mood: 'focus' as const,
    },
    {
      yaw: 12, headYaw: 44, headTilt: 14, pitch: -38, dx: -3,
      legR: { hip: 86, knee: 4, toe: 104 }, legL: { hip: 66, knee: 112 },
      armR: { sh: 40, el: 40, ab: 22 }, armL: { sh: -70, el: 12, ab: 22 },
      mood: 'focus' as const,
    },
    {
      yaw: 12, headYaw: 44, headTilt: 16, pitch: -44, dx: -3,
      legR: { hip: 90, knee: 0, toe: 100 }, legL: { hip: 72, knee: 118 },
      armR: { sh: 30, el: 46, ab: 22 }, armL: { sh: -78, el: 8, ab: 20 },
      mood: 'focus' as const,
    },
    {
      yaw: 14, headYaw: 46, headTilt: 12, pitch: -30, dx: -2,
      legR: { hip: 78, knee: 30, toe: 120 }, legL: { hip: 56, knee: 108 },
      armR: { sh: 24, el: 50, ab: 22 }, armL: { sh: -66, el: 20, ab: 22 },
    },
    {
      yaw: 16, headYaw: 48, headTilt: 6, pitch: -6, dx: -1,
      legR: { hip: 46, knee: 86 }, legL: { hip: 20, knee: 112 },
      armR: { sh: 16, el: 50, ab: 22 }, armL: { sh: -40, el: 30, ab: 26 },
    },
  ];

  // v12.33 header (6f): crouch load -> take-off -> arched peak -> head snap through the ball ->
  // descent -> landing cushion
  const header: SdPose[] = [
    {
      yaw: 22, headYaw: 54, headTilt: -6, pitch: 16, bob: -0.8,
      legR: { hip: 30, knee: 64 }, legL: { hip: 26, knee: 58 },
      armR: { sh: -40, el: 30, ab: 16 }, armL: { sh: -34, el: 30, ab: 16 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: -14, pitch: 4, air: 3,
      legR: { hip: 6, knee: 14 }, legL: { hip: -10, knee: 32 },
      armR: { sh: 110, el: 40, ab: 30 }, armL: { sh: 100, el: 44, ab: 30 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: -18, pitch: -12, air: 7,
      legR: { hip: 46, knee: 86 }, legL: { hip: -14, knee: 48 },
      armR: { sh: 74, el: 30, ab: 50 }, armL: { sh: 64, el: 34, ab: 50 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 18, pitch: 18, air: 6,
      legR: { hip: 30, knee: 70 }, legL: { hip: -20, knee: 52 },
      armR: { sh: 34, el: 20, ab: 54 }, armL: { sh: 26, el: 24, ab: 54 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 8, pitch: 12, air: 3,
      legR: { hip: 18, knee: 38 }, legL: { hip: -6, knee: 30 },
      armR: { sh: 30, el: 40, ab: 36 }, armL: { sh: 20, el: 40, ab: 36 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 4, pitch: 14, bob: -0.8,
      legR: { hip: 22, knee: 52 }, legL: { hip: -12, knee: 44 },
      armR: { sh: 26, el: 44, ab: 30 }, armL: { sh: 16, el: 44, ab: 30 },
    },
  ];

  // v12.33 volley (6f): eye-on-ball prep -> side lean (roll / pitch) -> airborne scissor strike ->
  // crossed-leg follow-through -> landing cushion -> recover
  const volleyKick: SdPose[] = [
    {
      yaw: 20, headYaw: 50, headTilt: -8, pitch: 8, roll: -6, torsoYaw: 8,
      legR: { hip: -20, knee: 60 }, legL: { hip: 12, knee: 30 },
      armR: { sh: 30, el: 40, ab: 50 }, armL: { sh: 40, el: 30, ab: 60 },
      mood: 'focus' as const,
    },
    {
      yaw: 20, headYaw: 50, headTilt: -4, pitch: -10, roll: -18, torsoYaw: 14,
      legR: { hip: 48, knee: 92, ab: 26 }, legL: { hip: 4, knee: 34 },
      armR: { sh: -20, el: 30, ab: 44 }, armL: { sh: 70, el: 20, ab: 80 },
      mood: 'focus' as const,
    },
    {
      yaw: 20, headYaw: 50, headTilt: 12, pitch: -24, roll: -26, air: 4, torsoYaw: -10,
      legR: { hip: 94, knee: 8, ab: 34, toe: 104 }, legL: { hip: -26, knee: 62 },
      armR: { sh: -40, el: 30, ab: 50 }, armL: { sh: 92, el: 10, ab: 88 },
      mood: 'focus' as const,
    },
    {
      yaw: 20, headYaw: 50, headTilt: 10, pitch: -10, roll: -20, air: 3, torsoYaw: -16,
      legR: { hip: 52, knee: 30, ab: -18 }, legL: { hip: 30, knee: 72, ab: 10 },
      armR: { sh: 20, el: 40, ab: 46 }, armL: { sh: 60, el: 24, ab: 70 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 6, pitch: 18, roll: -8, torsoYaw: -6, bob: -0.8,
      legR: { hip: -10, knee: 50 }, legL: { hip: 24, knee: 64 },
      armR: { sh: 30, el: 40, ab: 40 }, armL: { sh: 40, el: 30, ab: 50 },
    },
    {
      yaw: 20, headYaw: 54, headTilt: 2, pitch: 8, roll: -2,
      legR: { hip: 10, knee: 30 }, legL: { hip: -8, knee: 26 },
      armR: { sh: 10, el: 44, ab: 22 }, armL: { sh: -6, el: 40, ab: 24 },
    },
  ];

  const gkReady: SdPose[] = [0, 1, 2, 3].map((k) => ({
    yaw: 62,
    headYaw: 72,
    headTilt: 4,
    pitch: 14,
    dx: [0, 0.4, 0, -0.4][k],
    legR: { hip: 16, knee: [38, 44, 40, 34][k], ab: 16 },
    legL: { hip: 10, knee: [36, 42, 44, 38][k], ab: 16 },
    armR: { sh: [44, 48, 40, 46][k], el: 64, ab: 38 },
    armL: { sh: [40, 46, 48, 42][k], el: 66, ab: 38 },
    mood: 'focus' as const,
  }));

  // Flying save: body stretched out behind, head up watching the ball, gloves reaching forward
  // under the chin (2.2-head arms cannot clear the skull, so the hands lead below the face)
  const gkDive: SdPose[] = [
    {
      yaw: 30, headYaw: 52, headTilt: 4, pitch: 20, bob: -0.6,
      legR: { hip: 24, knee: 58, ab: 16 }, legL: { hip: 8, knee: 50, ab: 16 },
      armR: { sh: 54, el: 50, ab: 34 }, armL: { sh: 50, el: 54, ab: 34 },
      mood: 'focus' as const,
    },
    {
      yaw: 26, headYaw: 48, headTilt: 2, pitch: 40, headAngle: 16, air: 2, armFront: 2, torsoYaw: -6,
      legR: { hip: 30, knee: 72 }, legL: { hip: -28, knee: 12 },
      armR: { sh: 98, el: 10, ab: 14 }, armL: { sh: 92, el: 12, ab: 16 },
      mood: 'focus' as const,
    },
    {
      yaw: 22, headYaw: 46, headTilt: 4, pitch: 60, headAngle: 22, air: 6, armFront: 4, torsoYaw: -8,
      legR: { hip: -16, knee: 56 }, legL: { hip: -40, knee: 30 },
      armR: { sh: 94, el: 4, ab: 10 }, armL: { sh: 88, el: 4, ab: 12 },
      mood: 'focus' as const,
    },
    {
      yaw: 20, headYaw: 44, headTilt: 6, pitch: 74, headAngle: 28, air: 7, armFront: 4,
      legR: { hip: -58, knee: 28 }, legL: { hip: -72, knee: 44 },
      armR: { sh: 90, el: 2, ab: 8 }, armL: { sh: 84, el: 2, ab: 10 },
      mood: 'focus' as const,
    },
    {
      yaw: 20, headYaw: 44, headTilt: 6, pitch: 82, headAngle: 34, air: 3, armFront: 4,
      legR: { hip: -68, knee: 34 }, legL: { hip: -80, knee: 50 },
      armR: { sh: 86, el: 6, ab: 8 }, armL: { sh: 80, el: 8, ab: 10 },
      mood: 'focus' as const,
    },
    {
      yaw: 20, headYaw: 46, headTilt: 4, pitch: 86, headAngle: 40, air: 0, armFront: 4,
      legR: { hip: -76, knee: 40 }, legL: { hip: -84, knee: 56 },
      armR: { sh: 80, el: 14, ab: 8 }, armL: { sh: 74, el: 16, ab: 10 },
    },
  ];

  const celebrate: SdPose[] = [
    {
      yaw: 66, headYaw: 76, headTilt: -6, pitch: 6,
      legR: { hip: 20, knee: 30, ab: 8 }, legL: { hip: -16, knee: 20, ab: 8 },
      armR: { sh: 60, el: 70, ab: 30 }, armL: { sh: 40, el: 80, ab: 30 },
      mood: 'joy' as const,
    },
    {
      yaw: 70, headYaw: 80, headTilt: -12, pitch: 0, air: 3,
      legR: { hip: 30, knee: 70, ab: 10 }, legL: { hip: -6, knee: 20, ab: 8 },
      armR: { sh: 158, el: 12, ab: 40 }, armL: { sh: 20, el: 100, ab: 24 },
      mood: 'joy' as const,
    },
    {
      yaw: 72, headYaw: 82, headTilt: -16, pitch: -4, air: 5,
      legR: { hip: 40, knee: 90, ab: 10 }, legL: { hip: 4, knee: 30, ab: 8 },
      armR: { sh: 164, el: 6, ab: 44 }, armL: { sh: 30, el: 110, ab: 26 },
      mood: 'joy' as const,
    },
    {
      yaw: 72, headYaw: 82, headTilt: -8, pitch: 4, air: 1,
      legR: { hip: 14, knee: 36, ab: 10 }, legL: { hip: -4, knee: 30, ab: 10 },
      armR: { sh: 146, el: 20, ab: 38 }, armL: { sh: 20, el: 90, ab: 24 },
      mood: 'joy' as const,
    },
    {
      yaw: 76, headYaw: 84, headTilt: -10, pitch: 2,
      legR: { hip: 8, knee: 14, ab: 12 }, legL: { hip: -8, knee: 16, ab: 12 },
      armR: { sh: 20, el: 6, ab: 82 }, armL: { sh: 20, el: 6, ab: 82 },
      mood: 'joy' as const,
    },
    {
      yaw: 80, headYaw: 88, headTilt: -14, pitch: -2,
      legR: { hip: 6, knee: 12, ab: 12 }, legL: { hip: -6, knee: 14, ab: 12 },
      armR: { sh: 156, el: 14, ab: 44 }, armL: { sh: 152, el: 16, ab: 44 },
      mood: 'joy' as const,
    },
  ];

  // Throw-in: anticipation -> arch behind the head -> snap -> overhead release -> follow-through
  // (both feet stay planted on the touchline: never airborne)
  const throwIn: SdPose[] = [
    {
      yaw: 24, headYaw: 50, headTilt: -2, pitch: 8, dx: 0.2,
      legR: { hip: 14, knee: 30, ab: 6 }, legL: { hip: -12, knee: 26, ab: 6 },
      armR: { sh: 74, el: 84, ab: 30 }, armL: { sh: 68, el: 88, ab: 30 },
      mood: 'focus' as const,
    },
    {
      yaw: 24, headYaw: 50, headTilt: -10, pitch: -14, dx: -0.6,
      legR: { hip: 8, knee: 20, ab: 6 }, legL: { hip: -16, knee: 24, ab: 6 },
      armR: { sh: 150, el: 40, ab: 72 }, armL: { sh: 146, el: 44, ab: 72 },
      mood: 'focus' as const,
    },
    {
      yaw: 24, headYaw: 52, headTilt: -6, pitch: -4, dx: -0.2,
      legR: { hip: 10, knee: 18, ab: 6 }, legL: { hip: -16, knee: 20, ab: 6 },
      armR: { sh: 160, el: 16, ab: 56 }, armL: { sh: 156, el: 18, ab: 56 },
      mood: 'focus' as const,
    },
    {
      yaw: 24, headYaw: 52, headTilt: 2, pitch: 10, dx: 0.3,
      legR: { hip: 14, knee: 20, ab: 6 }, legL: { hip: -18, knee: 16, ab: 6 },
      armR: { sh: 132, el: 8, ab: 26 }, armL: { sh: 126, el: 10, ab: 26 },
      mood: 'focus' as const,
    },
    {
      yaw: 24, headYaw: 54, headTilt: 6, pitch: 18, dx: 0.7,
      legR: { hip: 20, knee: 24, ab: 6 }, legL: { hip: -20, knee: 14, ab: 6 },
      armR: { sh: 92, el: 8, ab: 16 }, armL: { sh: 86, el: 10, ab: 16 },
    },
  ];

  return {
    idle,
    jog,
    sprint,
    dribble_run: dribbleRun,
    shield_scan: shieldScan,
    jockey_defend: jockey,
    call_for_ball: callForBall,
    pass_kick: passKick,
    power_kick: powerKick,
    skill_spin: spinFrames(),
    skill_feint: feint,
    skill_stepover: stepover,
    duel_clash: duel,
    slide_tackle: slide,
    header_jump: header,
    gk_ready: gkReady,
    gk_dive: gkDive,
    celebrate,
    throw_in: throwIn,
    volley_kick: volleyKick,
  };
}

export const SD_ACTION_POSES: Readonly<Record<PitchSpriteAction, readonly SdPose[]>> =
  buildActionPoses();
