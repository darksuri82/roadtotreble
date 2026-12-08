import type {
  PlayerEyeStyleId,
  PlayerHairStyleId,
  PlayerHeightTier,
} from '../types/appearance';
import { PixelGrid } from './clubhouseCharacterSprites';
import type { PitchSpriteAction } from './pitchSimTypes';

// ============================================================================
// v12.34.0 — 52x52 2.2-Head SD Pitch Rig, hand-crafted 2D pixel clusters
// ----------------------------------------------------------------------------
// A small pose skeleton (pelvis -> spine -> neck -> head, shoulder -> elbow ->
// hand, hip -> knee -> ankle -> boot, 8 body directions) only places integer
// joints. Everything visible is drawn as flat 2D pixel art in painter's order:
// far arm -> far leg -> shorts / shirt -> near leg -> neck -> head -> beard ->
// eyes -> hair -> near arm. Heads are authored span tables (5 views, 5 eye
// bitmaps, 14 hairstyles, 4 beards), limbs are tapered whole-pixel spans, tones
// are 3-step hue-shifted cel shading and the figure closes with one 1px outline.
// The art direction follows clubhouseCharacterSprites.ts (same PixelGrid).
// ============================================================================

export const SD_SPRITE_CELL = 52;
export const SD_SPRITE_CENTER_X = 26;
export const SD_SPRITE_FOOT_Y = 47;
export const SD_SPRITE_OUTLINE = '#1e1a26';
export const SD_HEAD_W = 20;
export const SD_HEAD_H = 17;

const DEG = Math.PI / 180;
const BUF_BASE_Y = 58; // pelvis row inside the working buffer before grounding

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
export type SdFaceMood = 'confident' | 'determined' | 'shout' | 'joy';

/** Maps each action + local frame index onto the 4 JRPG facial expressions. */
export function resolveActionFaceMood(action: PitchSpriteAction, localFrame = 0): SdFaceMood {
  switch (action) {
    case 'celebrate':
      return 'joy';
    case 'power_kick':
    case 'volley_kick':
    case 'header_jump':
      return localFrame >= 2 && localFrame <= 5 ? 'shout' : 'determined';
    case 'duel_clash':
      return localFrame >= 1 && localFrame <= 4 ? 'shout' : 'determined';
    case 'slide_tackle':
    case 'gk_dive':
      return localFrame >= 2 && localFrame <= 6 ? 'shout' : 'determined';
    case 'call_for_ball':
      return localFrame >= 1 && localFrame <= 4 ? 'shout' : 'confident';
    case 'sprint':
    case 'jockey_defend':
    case 'shield_scan':
    case 'skill_spin':
    case 'skill_feint':
    case 'skill_stepover':
    case 'throw_in':
      return 'determined';
    default:
      return 'confident';
  }
}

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
  readonly faceMood?: SdFaceMood;
  /**
   * v12.34 smear frame: the named leg sweeps in from this previous hip / knee pose, drawn as a
   * tapering arc behind the boot on the strike frame of a kick.
   */
  readonly smear?: { readonly leg: 'R' | 'L'; readonly hip: number; readonly knee: number };
  /** v12.34 loose-hair lag in px (default: derived from bob / air). */
  readonly hairLag?: { readonly x: number; readonly y: number };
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
    thigh: 4.3,
    shin: 4.2,
    spine: 8.1,
    headOffset: 7.4,
    shoulderHalf: 6.0,
    hipHalf: 2.7,
    upperArm: 3.4,
    foreArm: 3.2,
    chestA: 6.3,
    chestB: 4.0,
    waistA: 5.4,
    shortsA: 5.7,
    armR: 1.65,
    thighR: 2.2,
    shinR: 1.85,
    headRx: 9.5,
    headRy: 8.5,
  },
  M: {
    tier: 'M',
    thigh: 5.1,
    shin: 4.9,
    spine: 9.3,
    headOffset: 7.4,
    shoulderHalf: 6.3,
    hipHalf: 2.85,
    upperArm: 3.7,
    foreArm: 3.5,
    chestA: 6.7,
    chestB: 4.2,
    waistA: 5.7,
    shortsA: 6.0,
    armR: 1.75,
    thighR: 2.3,
    shinR: 1.9,
    headRx: 9.5,
    headRy: 8.5,
  },
  L: {
    tier: 'L',
    thigh: 6.0,
    shin: 5.8,
    spine: 10.8,
    headOffset: 7.4,
    shoulderHalf: 6.6,
    hipHalf: 3.0,
    upperArm: 4.0,
    foreArm: 3.8,
    chestA: 7.1,
    chestB: 4.4,
    waistA: 6.0,
    shortsA: 6.3,
    armR: 1.85,
    thighR: 2.45,
    shinR: 2.0,
    headRx: 9.5,
    headRy: 8.5,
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
  /** v12.36 lower-iris gleam and warm facial mouth tones (zero dark black outlines on mouth). */
  readonly eyeGleam?: string;
  readonly lipTone?: string;
  readonly mouthInside?: string;
  readonly teeth?: string;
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
// 2D layered pixel buffer (painter's order, back to front)
// ----------------------------------------------------------------------------

const BUF_PAD = 16;
const BUF_W = SD_SPRITE_CELL + BUF_PAD * 2;
const BUF_H = 104;
const BUF_N = BUF_W * BUF_H;

const TONE_HI = 0;
const TONE_BASE = 1;
const TONE_SH = 2;
const TONE_DEEP = 3;

// Painter's order (higher = drawn later = in front)
const L_SMEAR = 1;
const L_FAR_ARM = 2;
const L_FAR_LEG = 3;
const L_TORSO = 4;
const L_NEAR_LEG = 5;
const L_NECK = 6;
const L_HEAD = 7;
const L_HAIR = 8;
const L_NEAR_ARM = 9;

function toneColor(r: SdRamp, tone: number): string {
  return tone <= TONE_HI ? r.hi : tone === TONE_BASE ? r.base : tone === TONE_SH ? r.sh : r.deep;
}

function isHeadLayer(layer: number): boolean {
  return layer === L_HEAD || layer === L_HAIR || layer === L_NECK;
}

/** Flat 2D cell buffer: one ramp + tone per pixel, the layer that painted it and a detail lock. */
class SdLayerBuffer {
  readonly ramp: (SdRamp | null)[] = Array.from<SdRamp | null>({ length: BUF_N }).fill(null);
  readonly raw: (string | null)[] = Array.from<string | null>({ length: BUF_N }).fill(null);
  readonly tone = new Int8Array(BUF_N);
  readonly layer = new Uint8Array(BUF_N);
  readonly lock = new Uint8Array(BUF_N);

  index(x: number, y: number): number {
    const bx = x + BUF_PAD;
    if (bx < 0 || bx >= BUF_W || y < 0 || y >= BUF_H) return -1;
    return y * BUF_W + bx;
  }

  put(x: number, y: number, ramp: SdRamp, tone: number, layer: number): void {
    const i = this.index(x, y);
    if (i < 0) return;
    this.ramp[i] = ramp;
    this.raw[i] = null;
    this.tone[i] = tone;
    this.layer[i] = layer;
    this.lock[i] = 0;
  }

  /** Locked detail pixel (eyes, brows, collar, number, sock band): never re-toned. */
  detail(x: number, y: number, color: string, layer: number): void {
    const i = this.index(x, y);
    if (i < 0) return;
    this.ramp[i] = null;
    this.raw[i] = color;
    this.layer[i] = layer;
    this.lock[i] = 1;
  }

  filled(x: number, y: number): boolean {
    const i = this.index(x, y);
    return i >= 0 && this.layer[i] !== 0;
  }

  colorAt(i: number): string | null {
    if (this.layer[i] === 0) return null;
    const raw = this.raw[i];
    if (raw) return raw;
    const r = this.ramp[i];
    return r ? toneColor(r, this.tone[i]) : null;
  }
}

/**
 * Cel-shaded layer separation: a part drawn in front drops a one-tone shadow on the part behind
 * it, on the side away from the top-left light (right and below). No dark inner contour lines.
 */
function castLayerShadows(B: SdLayerBuffer): void {
  const marks = new Uint8Array(BUF_N);
  for (let y = 0; y < BUF_H - 1; y += 1) {
    for (let x = 0; x < BUF_W - 1; x += 1) {
      const i = y * BUF_W + x;
      const la = B.layer[i];
      if (la === 0 || la === L_SMEAR) continue;
      const right = i + 1;
      const below = i + BUF_W;
      for (const j of [right, below]) {
        const lb = B.layer[j];
        if (lb === 0 || lb >= la || lb === L_SMEAR || B.lock[j]) continue;
        if (isHeadLayer(la) && isHeadLayer(lb)) {
          if (la === L_HEAD && lb === L_NECK && j === below) marks[j] = 2;
          continue;
        }
        marks[j] = 1;
      }
    }
  }
  for (let i = 0; i < BUF_N; i += 1) {
    if (marks[i] === 2) B.tone[i] = TONE_DEEP;
    else if (marks[i] === 1 && B.tone[i] < TONE_DEEP) B.tone[i] += 1;
  }
}

// ----------------------------------------------------------------------------
// Tapered pixel limb (hand-drawn style spans between two joints)
// ----------------------------------------------------------------------------

interface LimbPixel {
  readonly ramp: SdRamp;
  readonly tone?: number;
  readonly detail?: string;
}

type LimbZone = (t: number) => LimbPixel;

/**
 * Fills a tapered limb between two integer joints. Width is in whole pixels and the under / right
 * edge takes one shadow tone (far-side limbs are passed an already darkened ramp).
 */
function drawTaperedPixelLimb(
  B: SdLayerBuffer,
  layer: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  wa: number,
  wb: number,
  zone: LimbZone,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const paint = (x: number, y: number, t: number, shadowEdge: boolean) => {
    const z = zone(t);
    if (z.detail) {
      B.detail(x, y, z.detail, layer);
      return;
    }
    const tone = Math.min(TONE_DEEP, (z.tone ?? TONE_BASE) + (shadowEdge ? 1 : 0));
    B.put(x, y, z.ramp, tone, layer);
  };
  if (len < 0.6) {
    const r = wa / 2 - 0.15;
    for (let y = Math.floor(ay - r); y <= Math.ceil(ay + r); y += 1) {
      for (let x = Math.floor(ax - r); x <= Math.ceil(ax + r); x += 1) {
        if (Math.hypot(x - ax, y - ay) <= r) paint(x, y, 0, y - ay >= r - 0.9 && wa >= 3);
      }
    }
    return;
  }
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  // +s side faces away from the top-left light when its normal points right / down
  const shadowPositive = nx * 0.6 + ny * 0.8 > 0;
  const rMax = Math.max(wa, wb) / 2 + 1;
  const x0 = Math.floor(Math.min(ax, bx) - rMax);
  const x1 = Math.ceil(Math.max(ax, bx) + rMax);
  const y0 = Math.floor(Math.min(ay, by) - rMax);
  const y1 = Math.ceil(Math.max(ay, by) + rMax);
  const EPS = 1e-6;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const px = x - ax;
      const py = y - ay;
      const tRaw = (px * ux + py * uy) / len;
      const s = px * nx + py * ny;
      if (tRaw < 0) {
        const r = wa / 2 - 0.15;
        if (Math.hypot(px, py) > r) continue;
        paint(x, y, 0, wa >= 3 && (shadowPositive ? s >= wa / 2 - 1 - EPS : s < -wa / 2 + 1 - EPS));
      } else if (tRaw > 1) {
        const r = wb / 2 - 0.15;
        if (Math.hypot(x - bx, y - by) > r) continue;
        paint(x, y, 1, wb >= 3 && (shadowPositive ? s >= wb / 2 - 1 - EPS : s < -wb / 2 + 1 - EPS));
      } else {
        const w = lerp(wa, wb, tRaw);
        if (s < -w / 2 - EPS || s >= w / 2 - EPS) continue;
        paint(x, y, tRaw, w >= 3 && (shadowPositive ? s >= w / 2 - 1 - EPS : s < -w / 2 + 1 - EPS));
      }
    }
  }
}

// ----------------------------------------------------------------------------
// Hand-authored head art: skull spans, eye bitmaps, 14 hairstyles, 4 beards
// ----------------------------------------------------------------------------

type HeadBaseView = 'front' | 'q' | 'side' | 'bq' | 'back';

const HEAD_W = SD_HEAD_W;
const HEAD_H = SD_HEAD_H;
const HG_W = 44;
const HG_H = 48;
const HG_OX = 12;
const HG_OY = 12;

const K_SKIN = 1;
const K_HAIR = 2;
const K_DETAIL = 3;
const K_BEARD = 4;

type RowSpan = readonly [number, number];

/** Skull silhouettes (20 x 17) as inclusive row spans; right-facing for q / side / bq (with 1px side nose). */
const SKULL_SPANS: Readonly<Record<HeadBaseView, readonly RowSpan[]>> = {
  front: [
    [5, 14], [3, 16], [2, 17], [1, 18], [0, 19], [0, 19], [0, 19], [0, 19],
    [0, 19], [0, 19], [0, 19], [0, 19], [1, 18], [2, 17], [3, 16], [5, 14], [7, 12],
  ],
  q: [
    [5, 13], [3, 15], [2, 17], [1, 18], [0, 18], [0, 19], [0, 19], [0, 19],
    [0, 19], [0, 19], [0, 19], [0, 19], [1, 19], [2, 18], [3, 17], [5, 15], [7, 14],
  ],
  side: [
    [4, 13], [2, 15], [1, 16], [0, 17], [0, 18], [0, 18], [0, 18], [0, 18],
    [0, 18], [0, 18], [0, 19], [0, 18], [1, 18], [2, 17], [3, 17], [5, 15], [8, 13],
  ],
  bq: [
    [5, 13], [3, 15], [2, 17], [1, 18], [0, 19], [0, 19], [0, 19], [0, 19],
    [0, 19], [0, 19], [0, 19], [0, 19], [1, 19], [2, 18], [3, 16], [5, 14], [7, 13],
  ],
  back: [
    [5, 14], [3, 16], [2, 17], [1, 18], [0, 19], [0, 19], [0, 19], [0, 19],
    [0, 19], [0, 19], [0, 19], [0, 19], [1, 18], [2, 17], [3, 16], [5, 14], [7, 12],
  ],
};

export interface EyeBitmap {
  /** Skull row of the top eye row. */
  readonly top: number;
  /** Near / left eye rows, outer side first: W white, w soft white, P pupil, C catchlight, I iris, G lower gleam, L lash. */
  readonly rows: readonly string[];
  /** Brow rows above the eye (row offsets relative to `top`), B = brow pixel. */
  readonly brow: readonly (readonly [number, string])[];
  readonly blush?: boolean;
}

/** v12.36 bright 16-bit JRPG footballer eyes: tight 2px front gap, crisp sclera + deep pupil + top-left catchlight + lower gleam. */
export const SD_EYE_BITMAPS: Readonly<Record<PlayerEyeStyleId, EyeBitmap>> = {
  normal: { top: 6, rows: ['WCP', 'WPP', 'WPI', 'wIG'], brow: [[-1, 'BBB']] },
  wide: { top: 6, rows: ['WCPP', 'WPPP', 'WPIG', 'wIIw'], brow: [[-1, '.BBB']] },
  gentle: { top: 6, rows: ['WCP', 'WPP', 'WPI', 'wIG'], brow: [[-2, '..B'], [-1, 'BB.']], blush: true },
  sharp: { top: 7, rows: ['WCPP', 'WPPI', 'wIGw'], brow: [[-2, 'B...'], [-1, '.BBB']] },
  narrow: { top: 8, rows: ['WCPP', 'wPIG'], brow: [[-1, 'BBBB']] },
};

interface HairDef {
  readonly top: number;
  readonly side: number;
  readonly back: number;
  readonly front?: number;
  readonly flat?: boolean;
  /** First skin row per skull column (front view, 20 columns). */
  readonly F: readonly number[];
  /** First skin row for the face columns 8..19 of the three-quarter view (12 columns). */
  readonly Q: readonly number[];
  /** First skin row for the face columns 11..19 of the side view (9 columns). */
  readonly S: readonly number[];
  readonly sb: number;
  readonly nape: number;
  readonly coverEar?: boolean;
  readonly bumpy?: boolean;
  readonly spikes?: readonly number[];
}

/** v12.36 authentic 14 hairstyles on the 20x17 skull — strictly differentiated (zero spiky homogenization on short/flat/bald cuts). */
const HAIR_DEFS: Readonly<Record<PlayerHairStyleId, HairDef | null>> = {
  bald: null,
  buzz: {
    top: 0, side: 0, back: 0,
    F: [7, 6, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 6, 7],
    Q: [5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5],
    S: [5, 4, 4, 4, 4, 4, 4, 5, 5],
    sb: 7, nape: 11,
  },
  fade_top: {
    top: 2, side: 0, back: 0, flat: true,
    F: [6, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 6],
    Q: [5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5],
    S: [5, 4, 4, 4, 4, 4, 4, 5, 5],
    sb: 7, nape: 10,
  },
  two_block: {
    top: 1, side: 1, back: 1,
    F: [7, 7, 6, 6, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 6, 6, 7, 7],
    Q: [7, 6, 5, 5, 5, 5, 5, 5, 5, 5, 6, 6],
    S: [7, 6, 5, 5, 5, 5, 5, 6, 6],
    sb: 8, nape: 8,
  },
  short_neat: {
    top: 1, side: 1, back: 1,
    F: [7, 6, 5, 4, 4, 5, 4, 4, 4, 4, 4, 4, 4, 4, 5, 4, 4, 5, 6, 7],
    Q: [6, 5, 4, 4, 5, 4, 4, 4, 4, 5, 4, 5],
    S: [6, 5, 4, 4, 5, 4, 4, 5, 5],
    sb: 8, nape: 12,
  },
  parted: {
    top: 1, side: 1, back: 1,
    F: [7, 6, 6, 5, 5, 5, 5, 4, 4, 4, 4, 3, 3, 5, 6, 6, 6, 6, 6, 7],
    Q: [6, 6, 5, 5, 4, 4, 3, 3, 5, 6, 5, 5],
    S: [6, 5, 5, 4, 3, 3, 5, 5, 5],
    sb: 8, nape: 12,
  },
  swept_back: {
    top: 2, side: 0, back: 2,
    F: [6, 5, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 5, 6],
    Q: [5, 4, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4],
    S: [5, 4, 3, 3, 3, 3, 3, 4, 4],
    sb: 7, nape: 13,
  },
  spiky: {
    top: 1, side: 1, back: 1,
    F: [7, 5, 6, 4, 5, 3, 5, 4, 5, 3, 4, 5, 3, 5, 4, 5, 4, 6, 5, 7],
    Q: [6, 4, 5, 3, 5, 4, 5, 3, 5, 4, 5, 5],
    S: [6, 4, 5, 3, 5, 4, 5, 4, 5],
    sb: 8, nape: 12,
    spikes: [0, 1, 2, 2, 0, 1, 2, 0, 2, 3, 2, 0, 1, 2, 0, 2, 1, 0, 1, 0],
  },
  curly: {
    top: 2, side: 2, back: 2, bumpy: true,
    F: [8, 7, 5, 5, 6, 5, 5, 6, 5, 5, 5, 6, 5, 5, 6, 5, 5, 5, 7, 8],
    Q: [7, 5, 5, 6, 5, 5, 6, 5, 5, 6, 6, 6],
    S: [7, 5, 6, 5, 5, 6, 5, 6, 6],
    sb: 9, nape: 12,
  },
  afro: {
    top: 3, side: 4, back: 4, front: 1, bumpy: true, coverEar: true,
    F: [9, 8, 6, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 6, 8, 9],
    Q: [8, 6, 5, 5, 5, 5, 5, 5, 5, 5, 6, 6],
    S: [8, 6, 5, 5, 5, 5, 5, 6, 6],
    sb: 11, nape: 12,
  },
  braids: {
    top: 0, side: 0, back: 0,
    F: [7, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 7],
    Q: [5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5],
    S: [5, 4, 4, 4, 4, 4, 4, 5, 5],
    sb: 7, nape: 12,
  },
  dreads: {
    top: 1, side: 2, back: 2, coverEar: true,
    F: [8, 7, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 7, 8],
    Q: [7, 5, 5, 4, 4, 4, 4, 4, 4, 4, 5, 5],
    S: [7, 5, 4, 4, 4, 4, 4, 5, 5],
    sb: 10, nape: 13,
  },
  long_flow: {
    top: 1, side: 1, back: 2, coverEar: true,
    F: [12, 10, 8, 6, 5, 5, 4, 4, 3, 3, 3, 3, 4, 4, 5, 5, 6, 8, 10, 12],
    Q: [9, 7, 6, 5, 4, 4, 3, 4, 4, 5, 6, 6],
    S: [9, 7, 5, 4, 4, 4, 4, 5, 5],
    sb: 11, nape: 13,
  },
  ponytail: {
    top: 1, side: 0, back: 1,
    F: [6, 5, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 5, 6],
    Q: [5, 4, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4],
    S: [5, 4, 3, 3, 3, 3, 3, 4, 4],
    sb: 7, nape: 12,
  },
};

/** One baked head view: skull-local cells (skin, hair, beard, details) plus loose hair parts. */
class SdHeadArt {
  readonly ramp: (SdRamp | null)[] = Array.from<SdRamp | null>({ length: HG_W * HG_H }).fill(null);
  readonly raw: (string | null)[] = Array.from<string | null>({ length: HG_W * HG_H }).fill(null);
  readonly tone = new Int8Array(HG_W * HG_H);
  readonly kind = new Uint8Array(HG_W * HG_H);
  readonly loose = new Uint8Array(HG_W * HG_H);

  idx(x: number, y: number): number {
    const gx = x + HG_OX;
    const gy = y + HG_OY;
    if (gx < 0 || gx >= HG_W || gy < 0 || gy >= HG_H) return -1;
    return gy * HG_W + gx;
  }

  kindAt(x: number, y: number): number {
    const i = this.idx(x, y);
    return i < 0 ? 0 : this.kind[i];
  }

  put(x: number, y: number, ramp: SdRamp, tone: number, kind: number, loose = 0): void {
    const i = this.idx(x, y);
    if (i < 0) return;
    this.ramp[i] = ramp;
    this.raw[i] = null;
    this.tone[i] = tone;
    this.kind[i] = kind;
    this.loose[i] = loose;
  }

  detail(x: number, y: number, color: string): void {
    const i = this.idx(x, y);
    if (i < 0) return;
    this.ramp[i] = null;
    this.raw[i] = color;
    this.kind[i] = K_DETAIL;
    this.loose[i] = 0;
  }

  setTone(x: number, y: number, tone: number): void {
    const i = this.idx(x, y);
    if (i >= 0 && this.ramp[i]) this.tone[i] = tone;
  }

  span(y: number, x0: number, x1: number, ramp: SdRamp, tone: number, kind: number, loose = 0): void {
    for (let x = x0; x <= x1; x += 1) this.put(x, y, ramp, tone, kind, loose);
  }
}

function skullSpans(view: HeadBaseView, shape: SdFaceShape): RowSpan[] {
  const rows = SKULL_SPANS[view].map((s) => [s[0], s[1]] as [number, number]);
  if (shape === 'oval_soft') {
    for (const r of [14, 15, 16]) {
      rows[r][0] += 1;
      rows[r][1] -= 1;
    }
  } else if (shape === 'strong_jaw') {
    for (const r of [14, 15, 16]) {
      rows[r][0] = Math.max(rows[r - 1][0], rows[r][0] - 1);
      rows[r][1] = Math.min(rows[r - 1][1], rows[r][1] + 1);
    }
  }
  return rows;
}

function hairlineRow(def: HairDef, view: HeadBaseView, x: number): number {
  if (view === 'front') return def.F[clamp(x, 0, HEAD_W - 1)];
  if (view === 'q') return x <= 5 ? def.nape : x <= 7 ? def.sb : def.Q[clamp(x - 8, 0, 11)];
  if (view === 'side') return x <= 8 ? def.nape : x <= 10 ? def.sb : def.S[clamp(x - 11, 0, 8)];
  if (view === 'bq') return x <= 15 ? def.nape : Math.min(def.nape, def.sb);
  return def.nape;
}

const HAIR_HIGHLIGHT_SPANS: Readonly<Record<HeadBaseView, readonly RowSpan[]>> = {
  front: [[4, 8], [11, 13]],
  q: [[5, 10], [13, 15]],
  side: [[5, 9], [12, 14]],
  bq: [[4, 8], [11, 13]],
  back: [[4, 8], [11, 13]],
};

function paintHairCap(
  art: SdHeadArt,
  view: HeadBaseView,
  style: PlayerHairStyleId,
  def: HairDef,
  skull: readonly RowSpan[],
  pal: SdPaintPalette,
): void {
  const inSkull = (x: number, y: number) => y >= 0 && y < HEAD_H && x >= skull[y][0] && x <= skull[y][1];
  // 1) hair that sits on the skull (above the hairline of each column)
  const seeds: [number, number][] = [];
  for (let y = 0; y < HEAD_H; y += 1) {
    for (let x = skull[y][0]; x <= skull[y][1]; x += 1) {
      if (y < hairlineRow(def, view, x)) seeds.push([x, y]);
    }
  }
  const profile = view === 'front' || view === 'back';
  const volLeft = profile ? def.side : def.back;
  const volRight = profile ? def.side : view === 'bq' ? def.side : def.front ?? 0;
  const isHair = new Uint8Array(HG_W * HG_H);
  for (const [x, y] of seeds) isHair[art.idx(x, y)] = 1;
  // 2) volume outside the skull: upward / sideways growth with a rounded (or flat-top) profile
  if (def.top > 0 || volLeft > 0 || volRight > 0) {
    for (let y = -def.top - 1; y < HEAD_H; y += 1) {
      for (let x = -volLeft - 1; x <= HEAD_W + volRight; x += 1) {
        if (inSkull(x, y)) continue;
        let hit = false;
        for (let k = 0; k < seeds.length && !hit; k += 1) {
          const sx = seeds[k][0];
          const sy = seeds[k][1];
          const dy = sy - y;
          if (dy < 0 || dy > def.top) continue;
          const dx = x - sx;
          const ax = dx < 0 ? volLeft : volRight;
          if (Math.abs(dx) > ax) continue;
          if (def.flat) {
            hit = true;
          } else {
            const ex = ax > 0 ? (dx / (ax + 0.35)) ** 2 : 0;
            const ey = def.top > 0 ? (dy / (def.top + 0.35)) ** 2 : 0;
            hit = ex + ey <= 1;
          }
        }
        if (hit) isHair[art.idx(x, y)] = 1;
      }
    }
  }
  // 3) spikes: extra tufts above the crown, 2px wide (only on `spiky`)
  if (def.spikes) {
    for (let x = 0; x < HEAD_W; x += 1) {
      const sx = view === 'front' || view === 'back' ? x : Math.min(HEAD_W - 1, x + 1);
      const extra = def.spikes[sx];
      if (extra <= 0) continue;
      let topY = -1;
      for (let y = -def.top - 1; y < HEAD_H; y += 1) {
        if (isHair[art.idx(x, y)]) {
          topY = y;
          break;
        }
      }
      if (topY === -1 && !inSkull(x, 0) && !isHair[art.idx(x, 0)]) continue;
      for (let k = 1; k <= extra; k += 1) isHair[art.idx(x, topY - k)] = 1;
    }
  }
  // 4) scalloped outline for curly / afro volume (2px bumps)
  if (def.bumpy) {
    const add: number[] = [];
    const minBumpY = style === 'afro' ? -def.top - 1 : -def.top - 2;
    for (let y = minBumpY; y < HEAD_H; y += 1) {
      for (let x = -volLeft - 2; x <= HEAD_W + volRight + 1; x += 1) {
        const i = art.idx(x, y);
        if (i < 0 || isHair[i] || inSkull(x, y)) continue;
        const below = art.idx(x, y + 1);
        const left = art.idx(x - 1, y);
        const right = art.idx(x + 1, y);
        const touches =
          (below >= 0 && isHair[below] === 1) || (left >= 0 && isHair[left] === 1) || (right >= 0 && isHair[right] === 1);
        if (touches && ((x >> 1) + (y >> 1) * 2) % 3 === 0) add.push(i);
      }
    }
    for (const i of add) isHair[i] = 1;
  }

  const tip = pal.hairTip;
  const fadeStyle = style === 'fade_top';
  for (let y = -HG_OY; y < HG_H - HG_OY; y += 1) {
    for (let x = -HG_OX; x < HG_W - HG_OX; x += 1) {
      const i = art.idx(x, y);
      if (i < 0 || !isHair[i]) continue;
      let ramp = pal.hair;
      let tone = TONE_BASE;
      if (style === 'buzz') ramp = pal.stubble;
      // skin-fade temples / undercut: the lower side rows blend into the skin
      if (fadeStyle && y >= 4) ramp = pal.stubble;
      if (style === 'two_block' && y >= 7) ramp = pal.stubble;
      if (tip && ramp === pal.hair) {
        const up = art.idx(x, y - 1);
        const up2 = art.idx(x, y - 2);
        const isTopTip = y <= 0 && (up < 0 || !isHair[up] || up2 < 0 || !isHair[up2]);
        if (isTopTip || y < -def.top) ramp = tip;
      }
      art.put(x, y, ramp, tone, K_HAIR);
      // right / back-lower form shadow
      if (profile) {
        const next = art.idx(x + 1, y);
        const next2 = art.idx(x + 2, y);
        const edge = next < 0 || !isHair[next];
        const nearEdge = next2 < 0 || !isHair[next2];
        if (y >= 1 && (edge || (nearEdge && def.side >= 2))) tone = TONE_SH;
      } else if (x <= 6 && y >= def.nape - 3 && y >= 5) {
        tone = TONE_SH;
      }
      if (tone !== TONE_BASE) art.setTone(x, y, tone);
    }
  }
  // 5) undercut band under the two-block bowl and the swept nape (stubble tone on the skull)
  if (style === 'two_block') {
    for (let y = def.nape; y <= def.nape + 2; y += 1) {
      for (let x = skull[y][0]; x <= skull[y][1]; x += 1) {
        const covered =
          view === 'back' || (view === 'bq' && x <= 15) || (view === 'q' && x <= 6) || (view === 'side' && x <= 9);
        const sideCol = view === 'front' && (x <= 1 || x >= 18);
        if (covered || sideCol) art.put(x, y, pal.stubble, TONE_BASE, K_HAIR);
      }
    }
  }
  // 6) highlight clusters (two crisp glossy ovals, never a flat line)
  const hiRow = 1 - def.top + (def.top >= 3 ? 1 : 0);
  if (style !== 'buzz') {
    for (const [x0, x1] of HAIR_HIGHLIGHT_SPANS[view]) {
      for (let x = x0; x <= x1; x += 1) {
        const i = art.idx(x, hiRow);
        const above = art.idx(x, hiRow - 1);
        if (i >= 0 && isHair[i] && above >= 0 && isHair[above] && art.ramp[i] !== pal.stubble) art.setTone(x, hiRow, TONE_HI);
      }
    }
  }
  // 7) per-style texture marks
  if (style === 'swept_back' || style === 'ponytail') {
    for (const [x0, x1] of HAIR_HIGHLIGHT_SPANS[view]) {
      for (let x = x0 + 1; x <= x1 + 1; x += 1) {
        const i = art.idx(x, hiRow + 2);
        if (i >= 0 && isHair[i] && y2IsInterior(art, isHair, x, hiRow + 2)) art.setTone(x, hiRow + 2, TONE_HI);
      }
    }
  }
  if (style === 'curly' || style === 'afro') {
    for (let y = -def.top; y < HEAD_H; y += 1) {
      for (let x = -volLeft; x <= HEAD_W + volRight; x += 1) {
        const i = art.idx(x, y);
        if (i < 0 || !isHair[i] || !y2IsInterior(art, isHair, x, y)) continue;
        const k = (((x + y * 3) % 6) + 6) % 6;
        if (k === 0 || k === 1) art.setTone(x, y, y <= hiRow + 1 ? TONE_HI : TONE_SH);
      }
    }
  }
  if (style === 'braids') {
    for (let y = -def.top; y < HEAD_H; y += 1) {
      for (let x = 0; x < HEAD_W; x += 1) {
        const i = art.idx(x, y);
        if (i < 0 || !isHair[i]) continue;
        const ridge = profile ? x % 3 === 1 : y % 2 === 1;
        if (ridge) art.setTone(x, y, TONE_SH);
      }
    }
  }
  if (def.spikes) {
    for (let x = 0; x < HEAD_W; x += 1) {
      for (let y = -def.top - 4; y < 0 - def.top; y += 1) {
        const i = art.idx(x, y);
        if (i >= 0 && isHair[i]) {
          art.setTone(x, y, TONE_HI);
          break;
        }
      }
    }
  }
  if (style === 'parted') {
    const px = view === 'front' ? 12 : view === 'q' ? 14 : view === 'side' ? 14 : view === 'back' ? 7 : 10;
    for (let y = -def.top; y <= 2; y += 1) {
      const i = art.idx(px, y);
      if (i >= 0 && isHair[i]) art.setTone(px, y, TONE_SH);
    }
  }
}

function y2IsInterior(art: SdHeadArt, isHair: Uint8Array, x: number, y: number): boolean {
  const n = [art.idx(x - 1, y), art.idx(x + 1, y), art.idx(x, y - 1), art.idx(x, y + 1)];
  return n.every((i) => i >= 0 && isHair[i] === 1);
}

/** Loose hair that hangs off the cap (lags one pixel behind the body in motion). */
function paintHairDrapes(art: SdHeadArt, view: HeadBaseView, style: PlayerHairStyleId, pal: SdPaintPalette): void {
  const H = pal.hair;
  const block = (x0: number, x1: number, y0: number, y1: number, tone = TONE_BASE) => {
    for (let y = y0; y <= y1; y += 1) art.span(y, x0, x1, H, tone, K_HAIR, 1);
  };
  if (style === 'long_flow') {
    if (view === 'front') {
      block(-2, 0, 5, 17);
      block(19, 21, 5, 17, TONE_SH);
      art.put(-1, 18, H, TONE_SH, K_HAIR, 1);
      art.put(0, 18, H, TONE_SH, K_HAIR, 1);
      art.put(19, 18, H, TONE_DEEP, K_HAIR, 1);
      art.put(20, 18, H, TONE_DEEP, K_HAIR, 1);
      art.put(-1, 19, H, TONE_SH, K_HAIR, 1);
      art.put(19, 19, H, TONE_DEEP, K_HAIR, 1);
      for (let y = 7; y <= 15; y += 1) art.setTone(-1, y, TONE_HI);
    } else if (view === 'back') {
      block(-2, 21, 4, 17);
      block(-1, 20, 18, 18, TONE_SH);
      art.span(19, 1, 5, H, TONE_SH, K_HAIR, 1);
      art.span(19, 8, 12, H, TONE_SH, K_HAIR, 1);
      art.span(19, 15, 18, H, TONE_SH, K_HAIR, 1);
      for (let y = 6; y <= 16; y += 1) {
        art.setTone(4, y, TONE_HI);
        art.setTone(14, y, TONE_SH);
        art.setTone(21, y, TONE_SH);
      }
    } else {
      const x1 = view === 'bq' ? 14 : view === 'q' ? 4 : 6;
      block(-3, x1, 5, 17);
      block(-2, x1 - 1, 18, 18, TONE_SH);
      art.span(19, -1, Math.max(0, x1 - 2), H, TONE_SH, K_HAIR, 1);
      for (let y = 7; y <= 16; y += 1) {
        art.setTone(-1, y, TONE_HI);
        art.setTone(x1, y, TONE_SH);
      }
    }
  } else if (style === 'dreads') {
    const bundle = (x0: number, x1: number, y0: number, y1: number) => {
      for (let x = x0; x <= x1; x += 1) {
        const startY = x === x0 || x === x1 ? y0 + 2 : y0;
        const len = y1 - ((x - x0) % 2 === 0 ? 0 : 2);
        for (let y = startY; y <= len; y += 1) art.put(x, y, H, (x - x0) % 2 === 1 ? TONE_SH : TONE_BASE, K_HAIR, 1);
        art.setTone(x, len, (x - x0) % 2 === 1 ? TONE_DEEP : TONE_HI);
      }
    };
    if (view === 'front') {
      bundle(-3, 0, 3, 18);
      bundle(19, 22, 3, 18);
    } else if (view === 'back') {
      bundle(-3, 22, 3, 18);
    } else {
      bundle(-4, view === 'bq' ? 14 : view === 'q' ? 4 : 6, 4, 18);
    }
  } else if (style === 'braids') {
    const braid = (x: number, y0: number, y1: number) => {
      for (let y = y0; y <= y1; y += 1) {
        art.put(x, y, H, (y - y0) % 2 === 0 ? TONE_BASE : TONE_SH, K_HAIR, 1);
        art.put(x + 1, y, H, (y - y0) % 2 === 0 ? TONE_SH : TONE_BASE, K_HAIR, 1);
      }
      art.put(x, y1, H, TONE_HI, K_HAIR, 1);
      art.put(x + 1, y1, H, TONE_HI, K_HAIR, 1);
    };
    if (view === 'front') {
      braid(-2, 5, 16);
      braid(20, 5, 16);
    } else if (view === 'back') {
      braid(0, 8, 17);
      braid(5, 9, 18);
      braid(9, 9, 19);
      braid(13, 9, 18);
      braid(18, 8, 17);
    } else {
      const shift = view === 'bq' ? 7 : 0;
      braid(-1 + shift, 8, 17);
      braid(2 + shift, 9, 18);
      if (view === 'bq') braid(-1, 8, 17);
    }
  } else if (style === 'ponytail') {
    if (view === 'front') {
      block(19, 21, 5, 13);
      block(20, 21, 14, 15, TONE_SH);
      art.put(19, 5, H, TONE_SH, K_HAIR, 1);
      art.detail(19, 4, pal.hairTie);
    } else if (view === 'back') {
      block(8, 11, 3, 17);
      block(9, 10, 18, 19, TONE_SH);
      for (let y = 6; y <= 15; y += 1) art.setTone(9, y, TONE_HI);
      art.span(3, 8, 11, H, TONE_SH, K_HAIR, 1);
      art.detail(9, 4, pal.hairTie);
      art.detail(10, 4, pal.hairTie);
    } else {
      // tail swings out of the back of the crown, down past the nape
      block(-3, -1, 3, 5);
      block(-5, -2, 6, 14);
      block(-5, -3, 15, 16, TONE_SH);
      for (let y = 7; y <= 13; y += 1) art.setTone(-4, y, TONE_HI);
      for (let y = 6; y <= 14; y += 1) art.setTone(-2, y, TONE_SH);
      art.detail(-1, 4, pal.hairTie);
      art.detail(0, 4, pal.hairTie);
    }
  }
}

function paintEye(
  art: SdHeadArt,
  bitmap: EyeBitmap,
  x0: number,
  mirror: boolean,
  cols: number,
  mood: SdEyeMood,
  nod: number,
  pal: SdPaintPalette,
): void {
  const top = bitmap.top + nod;
  const w = bitmap.rows[0].length;
  const gleam = pal.eyeGleam ?? pal.iris ?? pal.pupil;
  const colorOf = (ch: string): string | null => {
    switch (ch) {
      case 'W':
        return '#ffffff';
      case 'w':
        return '#dfe7f2';
      case 'P':
        return pal.pupil;
      case 'C':
        return pal.catchlight;
      case 'I':
        return pal.iris ?? pal.pupil;
      case 'G':
        return gleam;
      case 'L':
        return pal.lash ?? pal.pupil;
      default:
        return null;
    }
  };
  // column mapping: bitmaps are authored outer side first; `cols` < `w` drops the outer white
  const dropOuter = w - cols;
  const place = (k: number): number => {
    const kk = k - dropOuter;
    return mirror ? x0 + (cols - 1 - kk) : x0 + kk;
  };
  if (mood === 'joy') {
    // closed happy crescent
    const lash = pal.lash ?? pal.pupil;
    const baseRow = top + (bitmap.rows.length > 2 ? 2 : 1);
    for (let k = 0; k < cols; k += 1) {
      const arch = k > 0 && k < cols - 1 ? -1 : 0;
      art.detail(x0 + k, baseRow + arch, lash);
    }
  } else {
    for (let r = 0; r < bitmap.rows.length; r += 1) {
      const row = bitmap.rows[r];
      for (let k = dropOuter; k < w; k += 1) {
        const c = colorOf(row[k]);
        if (c) art.detail(place(k), top + r, c);
      }
    }
  }
  for (const [dy, row] of bitmap.brow) {
    const focusDrop = mood === 'focus' && dy <= -2 ? 1 : 0;
    for (let k = dropOuter; k < w; k += 1) {
      if (row[k] !== 'B') continue;
      const bx = place(k);
      const by = top + dy + focusDrop;
      if (art.kindAt(bx, by) === K_SKIN) art.detail(bx, by, pal.brow);
    }
  }
  if (mood === 'focus' && bitmap.rows.length >= 3) {
    // inner brow edge angles cleanly down for a focused gaze without burying narrow eyes
    const inner = place(w - 1);
    art.detail(inner, top, pal.brow);
  }
}

/** v12.36 sculpted 3-angle nose and 4-mood expression mouth — strictly zero #1e1a26 outline on facial features. */
function paintSdNoseAndMouth(
  art: SdHeadArt,
  skull: readonly RowSpan[],
  view: HeadBaseView,
  faceMood: SdFaceMood,
  nod: number,
  pal: SdPaintPalette,
): void {
  const lip = pal.lipTone ?? mixTone(pal.skin.sh, '#b85c58');
  const inside = pal.mouthInside ?? '#7c2b33';
  const teeth = pal.teeth ?? '#fff8f0';
  const safeDetail = (x: number, y: number, color: string): void => {
    if (y >= 0 && y < HEAD_H && x >= skull[y][0] && x <= skull[y][1]) {
      art.detail(x, y, color);
    }
  };
  const ny = 10 + nod;
  const my = 12 + nod;

  if (view === 'front') {
    // subtle 3D nose bridge: top-left hi glint + warm center-right sh shadow
    safeDetail(9, ny, pal.skin.hi);
    safeDetail(10, ny, pal.skin.sh);
    safeDetail(10, ny + 1, pal.skin.sh);

    if (faceMood === 'confident') {
      safeDetail(8, my + 1, lip);
      safeDetail(9, my + 1, lip);
      safeDetail(10, my, lip);
    } else if (faceMood === 'determined') {
      safeDetail(8, my + 1, lip);
      safeDetail(9, my + 1, lip);
      safeDetail(10, my + 1, lip);
      safeDetail(9, my + 2, pal.skin.sh);
    } else if (faceMood === 'shout') {
      for (let x = 8; x <= 10; x += 1) {
        safeDetail(x, my, teeth);
        safeDetail(x, my + 1, inside);
      }
    } else {
      safeDetail(8, my, lip);
      safeDetail(9, my, teeth);
      safeDetail(10, my, teeth);
      safeDetail(11, my, lip);
      safeDetail(9, my + 1, inside);
      safeDetail(10, my + 1, inside);
    }
  } else if (view === 'q') {
    // 3/4 view mini L-nose shifted toward gaze
    safeDetail(13, ny, pal.skin.hi);
    safeDetail(14, ny, pal.skin.sh);
    safeDetail(13, ny + 1, pal.skin.sh);
    safeDetail(14, ny + 1, pal.skin.sh);

    if (faceMood === 'confident') {
      safeDetail(12, my + 1, lip);
      safeDetail(13, my + 1, lip);
      safeDetail(14, my, lip);
    } else if (faceMood === 'determined') {
      safeDetail(12, my + 1, lip);
      safeDetail(13, my + 1, lip);
      safeDetail(14, my + 1, lip);
      safeDetail(13, my + 2, pal.skin.sh);
    } else if (faceMood === 'shout') {
      for (let x = 12; x <= 14; x += 1) {
        safeDetail(x, my, teeth);
        safeDetail(x, my + 1, inside);
      }
    } else {
      safeDetail(12, my, lip);
      safeDetail(13, my, teeth);
      safeDetail(14, my, teeth);
      safeDetail(15, my, lip);
      safeDetail(13, my + 1, inside);
      safeDetail(14, my + 1, inside);
    }
  } else if (view === 'side') {
    // Sculpted side-profile protruding nose at skull ridge (19, 10)
    safeDetail(18, 9, pal.skin.hi);
    safeDetail(19, 10, pal.skin.base);
    safeDetail(18, 11, pal.skin.sh);

    const mx = nod > 0 ? -1 : 0;
    if (faceMood === 'confident') {
      safeDetail(16 + mx, my + 1, lip);
      safeDetail(17 + mx, my + 1, lip);
      safeDetail(18 + mx, my, lip);
    } else if (faceMood === 'determined') {
      safeDetail(16 + mx, my + 1, lip);
      safeDetail(17 + mx, my + 1, lip);
      safeDetail(17 + mx, my + 2, pal.skin.sh);
    } else if (faceMood === 'shout') {
      safeDetail(17 + mx, my, teeth);
      safeDetail(18 + mx, my, teeth);
      safeDetail(17 + mx, my + 1, inside);
      safeDetail(18 + mx, my + 1, inside);
    } else {
      safeDetail(16 + mx, my, lip);
      safeDetail(17 + mx, my, teeth);
      safeDetail(18 + mx, my, teeth);
      safeDetail(17 + mx, my + 1, inside);
      safeDetail(18 + mx, my + 1, inside);
    }
  }
}

function paintFace(
  art: SdHeadArt,
  skull: readonly RowSpan[],
  view: HeadBaseView,
  eyeStyle: PlayerEyeStyleId,
  eyeMood: SdEyeMood,
  faceMood: SdFaceMood,
  nod: number,
  pal: SdPaintPalette,
): void {
  if (view === 'back' || view === 'bq') return;
  const bitmap = SD_EYE_BITMAPS[eyeStyle];
  const w = bitmap.rows[0].length;
  const cheekTone = mixTone(pal.skin.base, '#e47a78');

  if (view === 'front') {
    paintEye(art, bitmap, 9 - w, false, w, eyeMood, nod, pal);
    paintEye(art, bitmap, 11, true, w, eyeMood, nod, pal);
    if (bitmap.blush) {
      art.detail(2, 11 + nod, cheekTone);
      art.detail(3, 11 + nod, cheekTone);
      art.detail(16, 11 + nod, cheekTone);
      art.detail(17, 11 + nod, cheekTone);
    }
  } else if (view === 'q') {
    paintEye(art, bitmap, 12 - w, false, w, eyeMood, nod, pal);
    paintEye(art, bitmap, 15, false, w === 4 ? 3 : 2, eyeMood, nod, pal);
    if (bitmap.blush) {
      art.detail(7, 11 + nod, cheekTone);
      art.detail(8, 11 + nod, cheekTone);
    }
  } else {
    paintEye(art, bitmap, 15 - w, false, w, eyeMood, nod, pal);
    if (bitmap.blush) art.detail(10, 11 + nod, cheekTone);
  }
  paintSdNoseAndMouth(art, skull, view, faceMood, nod, pal);
}

function mixTone(a: string, b: string): string {
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round((((pa >> shift) & 255) * 3 + ((pb >> shift) & 255)) / 4);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

type BeardRow = readonly [number, number, number, number?]; // [row, x0, x1, tone]

const BEARD_ROWS: Readonly<
  Record<Exclude<SdBeardStyle, 'none'>, Readonly<Partial<Record<HeadBaseView, readonly BeardRow[]>>>>
> = {
  stubble: {
    front: [
      [11, 7, 8], [11, 11, 12], [12, 1, 4], [12, 15, 18], [13, 2, 7], [13, 12, 17],
      [14, 3, 16], [15, 5, 14, TONE_SH],
    ],
    q: [
      [11, 11, 12], [11, 15, 16], [12, 5, 8], [12, 17, 19], [13, 4, 11], [13, 16, 18],
      [14, 5, 17], [15, 6, 15, TONE_SH],
    ],
    side: [[11, 15, 16], [12, 9, 13], [13, 8, 15], [14, 7, 15], [15, 8, 14, TONE_SH]],
    bq: [[12, 16, 19], [13, 16, 18]],
  },
  goatee: {
    front: [
      [11, 7, 8, TONE_SH], [11, 11, 12, TONE_SH], [12, 7, 7], [12, 12, 12],
      [13, 7, 7], [13, 12, 12], [14, 7, 12], [15, 7, 12], [16, 8, 11, TONE_SH],
    ],
    q: [
      [11, 11, 12, TONE_SH], [11, 15, 16, TONE_SH], [12, 11, 11], [12, 16, 16],
      [13, 11, 11], [13, 16, 16], [14, 11, 16], [15, 11, 15], [16, 12, 14, TONE_SH],
    ],
    side: [[11, 14, 16, TONE_SH], [12, 15, 15], [13, 14, 15], [14, 12, 16], [15, 11, 15, TONE_SH]],
  },
  full_beard: {
    front: [
      [9, 0, 1], [9, 18, 19], [10, 0, 1], [10, 18, 19], [11, 0, 2], [11, 17, 19],
      [11, 7, 8, TONE_SH], [11, 11, 12, TONE_SH],
      [12, 1, 7], [12, 12, 18], [13, 2, 7], [13, 12, 17],
      [14, 3, 16], [15, 4, 15], [16, 6, 13], [17, 8, 11, TONE_SH],
    ],
    q: [
      [9, 5, 6], [10, 5, 6], [11, 5, 7], [11, 11, 12, TONE_SH], [11, 15, 17, TONE_SH], [11, 18, 19],
      [12, 5, 11], [12, 16, 19], [13, 4, 11], [13, 16, 18],
      [14, 4, 17], [15, 5, 15], [16, 7, 14], [17, 9, 13, TONE_SH],
    ],
    side: [
      [9, 8, 9], [10, 8, 9], [11, 8, 10], [11, 14, 16, TONE_SH],
      [12, 8, 15], [13, 7, 15], [14, 6, 16], [15, 6, 15], [16, 8, 13], [17, 9, 12, TONE_SH],
    ],
    bq: [[11, 16, 19], [12, 16, 19], [13, 16, 18], [14, 15, 17]],
  },
};

function paintBeard(
  art: SdHeadArt,
  view: HeadBaseView,
  beard: SdBeardStyle,
  skull: readonly RowSpan[],
  pal: SdPaintPalette,
): void {
  if (beard === 'none') return;
  const rows = BEARD_ROWS[beard][view];
  if (!rows) return;
  const ramp = beard === 'stubble' ? pal.stubble : pal.hair;
  for (const [row, x0, x1, tone] of rows) {
    for (let x = x0; x <= x1; x += 1) {
      const onSkull = row < HEAD_H && x >= skull[row][0] && x <= skull[row][1];
      // the row under the chin extends the silhouette (full beard only)
      if (!onSkull && row < HEAD_H) continue;
      const k = art.kindAt(x, row);
      if (k === K_HAIR || k === K_DETAIL) continue;
      art.put(x, row, ramp, tone ?? TONE_BASE, K_BEARD);
    }
  }
  // right edge of a full beard picks up the form shadow
  if (beard === 'full_beard') {
    for (let y = 9; y <= 16; y += 1) {
      for (let x = HEAD_W; x >= 0; x -= 1) {
        if (art.kindAt(x, y) === K_BEARD) {
          art.setTone(x, y, TONE_SH);
          break;
        }
      }
    }
  }
}

function resolveEyeMoodFromFaceMood(faceMood: SdFaceMood): SdEyeMood {
  if (faceMood === 'joy') return 'joy';
  if (faceMood === 'determined' || faceMood === 'shout') return 'focus';
  return 'normal';
}

function buildHeadArt(
  spec: SdCharacterSpec,
  view: HeadBaseView,
  faceMood: SdFaceMood,
  eyeMoodOverride: SdEyeMood | undefined,
  nod: number,
): SdHeadArt {
  const art = new SdHeadArt();
  const pal = spec.palette;
  const skull = skullSpans(view, spec.faceShape ?? 'athletic');
  const def = HAIR_DEFS[spec.hairStyle];
  // 1) skull + skin form tones (light from the top-left)
  for (let y = 0; y < HEAD_H; y += 1) {
    const [x0, x1] = skull[y];
    for (let x = x0; x <= x1; x += 1) {
      let tone = TONE_BASE;
      if (y === HEAD_H - 1 || (x === x1 && y >= 4 && y <= 15) || (y === HEAD_H - 2 && x >= x1 - 1)) tone = TONE_SH;
      art.put(x, y, pal.skin, tone, K_SKIN);
    }
  }
  // cheek / brow-bone light cluster
  const cheekX = view === 'front' ? 3 : view === 'q' ? 7 : view === 'side' ? 10 : -1;
  if (cheekX >= 0) {
    art.setTone(cheekX, 10, TONE_HI);
    art.setTone(cheekX + 1, 10, TONE_HI);
    art.setTone(cheekX, 9, TONE_HI);
  }
  if (spec.hairStyle === 'bald') {
    const sx = view === 'front' || view === 'back' ? 6 : 7;
    art.span(1, sx, sx + 3, pal.skin, TONE_HI, K_SKIN);
    art.span(2, sx - 1, sx + 1, pal.skin, TONE_HI, K_SKIN);
  }
  // 2) hair cap + volume, then the loose drapes
  if (def) {
    paintHairCap(art, view, spec.hairStyle, def, skull, pal);
    paintHairDrapes(art, view, spec.hairStyle, pal);
  }
  // 3) ears (skin) on top of short side hair
  if (!def?.coverEar) {
    const ear = (x: number, shadowLeft: boolean) => {
      art.put(x, 8, pal.skin, TONE_BASE, K_SKIN);
      art.put(x, 9, pal.skin, TONE_BASE, K_SKIN);
      art.put(x, 10, pal.skin, TONE_SH, K_SKIN);
      art.put(x + 1, 8, pal.skin, shadowLeft ? TONE_BASE : TONE_SH, K_SKIN);
      art.put(x + 1, 9, pal.skin, TONE_SH, K_SKIN);
      art.put(x + 1, 10, pal.skin, TONE_SH, K_SKIN);
    };
    if (view === 'front' || view === 'back') {
      for (let y = 8; y <= 10; y += 1) {
        art.put(-1, y, pal.skin, y === 10 ? TONE_SH : TONE_BASE, K_SKIN);
        art.put(HEAD_W, y, pal.skin, TONE_SH, K_SKIN);
      }
    } else if (view === 'q') {
      ear(5, true);
    } else if (view === 'side') {
      ear(8, true);
    } else {
      ear(13, false);
    }
  }
  // 4) forehead shadow under the fringe
  for (let y = 1; y < HEAD_H - 4; y += 1) {
    for (let x = skull[y][0]; x <= skull[y][1]; x += 1) {
      if (art.kindAt(x, y) === K_SKIN && art.kindAt(x, y - 1) === K_HAIR) art.setTone(x, y, TONE_SH);
    }
  }
  // 5) facial hair frames the jaw cleanly, then sculpted eyes/nose/mouth paint over top
  paintBeard(art, view, spec.beardStyle ?? 'none', skull, pal);
  const eyeMood = eyeMoodOverride ?? resolveEyeMoodFromFaceMood(faceMood);
  paintFace(art, skull, view, spec.eyeStyle, eyeMood, faceMood, nod, pal);
  return art;
}

const HEAD_ART_CACHE = new WeakMap<SdCharacterSpec, Map<string, SdHeadArt>>();

function getHeadArt(
  spec: SdCharacterSpec,
  view: HeadBaseView,
  faceMood: SdFaceMood,
  eyeMoodOverride: SdEyeMood | undefined,
  nod: number,
): SdHeadArt {
  let byKey = HEAD_ART_CACHE.get(spec);
  if (!byKey) {
    byKey = new Map();
    HEAD_ART_CACHE.set(spec, byKey);
  }
  const key = `${view}|${faceMood}|${eyeMoodOverride ?? 'auto'}|${nod}`;
  let art = byKey.get(key);
  if (!art) {
    art = buildHeadArt(spec, view, faceMood, eyeMoodOverride, nod);
    byKey.set(key, art);
  }
  return art;
}

/** 8 head directions folded onto 5 authored views (+ mirror). */
function resolveHeadBaseView(headYawDeg: number): { readonly view: HeadBaseView; readonly flip: boolean } {
  const bin = ((Math.round(headYawDeg / 45) % 8) + 8) % 8;
  switch (bin) {
    case 0:
      return { view: 'side', flip: false };
    case 1:
      return { view: 'q', flip: false };
    case 2:
      return { view: 'front', flip: false };
    case 3:
      return { view: 'q', flip: true };
    case 4:
      return { view: 'side', flip: true };
    case 5:
      return { view: 'bq', flip: true };
    case 6:
      return { view: 'back', flip: false };
    default:
      return { view: 'bq', flip: false };
  }
}

function stampHead(
  B: SdLayerBuffer,
  art: SdHeadArt,
  cx: number,
  cy: number,
  flip: boolean,
  shear: number,
  lagX: number,
  lagY: number,
): void {
  const ox = cx - Math.floor(HEAD_W / 2);
  const oy = cy - Math.floor(HEAD_H / 2) - 1;
  const cLagX = clamp(lagX, -1, 1);
  const cLagY = clamp(lagY, -1, 1);
  for (let pass = 0; pass < 2; pass += 1) {
    for (let gy = 0; gy < HG_H; gy += 1) {
      const y = gy - HG_OY;
      for (let gx = 0; gx < HG_W; gx += 1) {
        const i = gy * HG_W + gx;
        const kind = art.kind[i];
        if (kind === 0) continue;
        const loose = art.loose[i] === 1;
        // loose hair first (behind the cap), then the head itself
        if ((pass === 0) !== loose) continue;
        const x = gx - HG_OX;
        const rowShift = Math.round((8 - clamp(y, 0, HEAD_H - 1)) * shear);
        const lx = flip ? HEAD_W - 1 - x : x;
        const tx = ox + lx + rowShift + (loose ? (flip ? -cLagX : cLagX) : 0);
        const ty = oy + y + (loose ? cLagY : 0);
        const layer = kind === K_HAIR ? L_HAIR : L_HEAD;
        const raw = art.raw[i];
        if (raw) {
          B.detail(tx, ty, raw, layer);
        } else {
          const r = art.ramp[i];
          if (r) B.put(tx, ty, r, art.tone[i], layer);
        }
      }
    }
  }
}

// ----------------------------------------------------------------------------
// Body painters (shirt, shorts, limbs, boots, gloves)
// ----------------------------------------------------------------------------

const GLYPHS: Readonly<Record<SdNumberGlyph, readonly string[]>> = {
  '8': ['111', '101', '111', '101', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '11': ['101', '101', '101', '101', '101'],
};

interface IPoint {
  readonly x: number;
  readonly y: number;
}

function ip(p: SdScreenPoint): IPoint {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

function darker(r: SdRamp): SdRamp {
  return { hi: r.base, base: r.sh, sh: r.deep, deep: r.deep };
}

function paintTorso(B: SdLayerBuffer, an: SdPoseAnchors, spec: SdCharacterSpec): void {
  const pal = spec.palette;
  const m = spec.metrics;
  const P = ip(an.pelvis);
  const N = ip(an.neck);
  const dx = N.x - P.x;
  const dy = N.y - P.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const front = Math.abs(Math.sin(an.yawRad));
  const shoulderW = Math.round(lerp(9, m.shoulderHalf * 2 + 1.4, front));
  const waistW = Math.round(lerp(8, 10.4, front));
  const hipW = Math.round(lerp(9, 11.2, front));
  const tHem = -2.4 / len;
  const tShorts = 0.27;
  const halfAt = (t: number): number => {
    if (t <= 0) return hipW / 2;
    if (t < 0.3) return lerp(hipW, waistW, t / 0.3) / 2;
    if (t < 0.78) return lerp(waistW, shoulderW, (t - 0.3) / 0.48) / 2;
    return lerp(shoulderW, shoulderW - 2, (t - 0.78) / 0.22) / 2;
  };
  // screen-right is the shaded side; on a leaning torso the normal picks the lower-right edge
  const shadowPositive = nx * 0.6 + ny * 0.8 > 0;
  const r = shoulderW / 2 + 2;
  const EPS = 1e-6;
  for (let y = Math.min(P.y, N.y) - 4; y <= Math.max(P.y, N.y) + 4; y += 1) {
    for (let x = Math.floor(Math.min(P.x, N.x) - r); x <= Math.ceil(Math.max(P.x, N.x) + r); x += 1) {
      const px = x - P.x;
      const py = y - P.y;
      const t = (px * ux + py * uy) / len;
      if (t < tHem - EPS || t > 1 + EPS) continue;
      const s = px * nx + py * ny;
      const hw = halfAt(t);
      if (s < -hw - EPS || s >= hw - EPS) continue;
      const shadowSide = shadowPositive ? s >= hw - 2 - EPS : s < -hw + 2 - EPS;
      const litSide = shadowPositive ? s < -hw + 3 - EPS && s >= -hw + 1 - EPS : s >= hw - 3 - EPS && s < hw - 1 - EPS;
      if (t < tShorts) {
        const split = front > 0.55 && t < tHem + 1.6 / len && Math.abs(s + 0.5) < 0.6;
        B.put(x, y, pal.shorts, split ? TONE_DEEP : shadowSide ? TONE_SH : TONE_BASE, L_TORSO);
      } else {
        const hem = t < tShorts + 1 / len;
        const tone = hem || shadowSide ? TONE_SH : litSide && t > 0.56 && t < 0.88 ? TONE_HI : TONE_BASE;
        B.put(x, y, pal.shirt, tone, L_TORSO);
      }
    }
  }
  // kit details: collar, club badge on the chest, number on the back
  const facing = Math.sin(an.yawRad);
  const lean = Math.cos(an.yawRad);
  const at = (t: number, s: number): IPoint => ({
    x: Math.round(P.x + ux * len * t + nx * s),
    y: Math.round(P.y + uy * len * t + ny * s),
  });
  const collar = at(0.97, 0);
  const collarShift = Math.round(lean * 1.2);
  for (let k = -1; k <= 1; k += 1) {
    if (B.filled(collar.x + k + collarShift, collar.y)) B.detail(collar.x + k + collarShift, collar.y, pal.accent, L_TORSO);
  }
  if (facing > 0.35) {
    const badge = at(0.7, shadowPositive ? 2 : -2);
    if (B.filled(badge.x, badge.y)) B.detail(badge.x, badge.y, '#facc15', L_TORSO);
  } else if (facing < -0.5) {
    const glyph = GLYPHS[pal.numberGlyph];
    const c = at(0.72, 0);
    for (let gy = 0; gy < 5; gy += 1) {
      for (let gx = 0; gx < 3; gx += 1) {
        if (glyph[gy][gx] !== '1') continue;
        const x = c.x - 1 + gx;
        const y = c.y + gy - 1;
        if (B.filled(x, y)) B.detail(x, y, pal.numberColor, L_TORSO);
      }
    }
  }
}

function paintLeg(
  B: SdLayerBuffer,
  an: SdPoseAnchors,
  spec: SdCharacterSpec,
  side: 1 | -1,
  far: boolean,
): void {
  const pal = spec.palette;
  const layer = far ? L_FAR_LEG : L_NEAR_LEG;
  const hip = ip(side === 1 ? an.hipR : an.hipL);
  const knee = ip(side === 1 ? an.kneeR : an.kneeL);
  const ankle = ip(side === 1 ? an.ankleR : an.ankleL);
  const heel = ip(side === 1 ? an.heelR : an.heelL);
  const toe = ip(side === 1 ? an.toeR : an.toeL);
  const tone = (r: SdRamp) => (far ? darker(r) : r);
  const shorts = tone(pal.shorts);
  const skin = tone(pal.skin);
  const sock = tone(pal.sock);
  const thighLen = Math.max(1, Math.hypot(knee.x - hip.x, knee.y - hip.y));
  const shinLen = Math.max(1, Math.hypot(ankle.x - knee.x, ankle.y - knee.y));
  // thigh: shorts leg, then a hem shadow and the bare knee
  drawTaperedPixelLimb(B, layer, hip.x, hip.y, knee.x, knee.y, 6, 5, (t) => {
    const d = t * thighLen;
    if (d < thighLen * 0.62) return { ramp: shorts };
    if (d < thighLen * 0.62 + 1) return { ramp: skin, tone: TONE_SH };
    return { ramp: skin };
  });
  // shin: knee, sock band, sock
  drawTaperedPixelLimb(B, layer, knee.x, knee.y, ankle.x, ankle.y, 5, 4, (t) => {
    const d = t * shinLen;
    if (d < 1) return { ramp: skin };
    if (d < 2) return { ramp: sock, detail: far ? undefined : pal.sockBand };
    return { ramp: sock };
  });
  // boot: chunky grounded JRPG silhouette (heel -> rounded toe-cap, sole depth, crisp toe highlight)
  const boot = tone(pal.boot);
  const flat = Math.abs(toe.x - heel.x) >= Math.abs(toe.y - heel.y);
  drawTaperedPixelLimb(B, layer, heel.x, heel.y, toe.x, toe.y, 4.6, 4.8, () => ({ ramp: boot }));
  B.put(heel.x, heel.y + 1, boot, TONE_DEEP, layer);
  B.put(toe.x, toe.y + 1, boot, TONE_DEEP, layer);
  if (!far) B.put(toe.x, toe.y - (flat ? 1 : 0), pal.boot, TONE_HI, layer);
}

function paintArm(
  B: SdLayerBuffer,
  an: SdPoseAnchors,
  spec: SdCharacterSpec,
  side: 1 | -1,
  far: boolean,
  layer: number,
): void {
  const pal = spec.palette;
  const sh = ip(side === 1 ? an.shoulderR : an.shoulderL);
  const el = ip(side === 1 ? an.elbowR : an.elbowL);
  const hand = ip(side === 1 ? an.handR : an.handL);
  const tone = (r: SdRamp) => (far ? darker(r) : r);
  const shirt = tone(pal.shirt);
  const skin = tone(pal.skin);
  const upperLen = Math.max(1, Math.hypot(el.x - sh.x, el.y - sh.y));
  drawTaperedPixelLimb(B, layer, sh.x, sh.y, el.x, el.y, 4, 3, (t) => {
    if (pal.isGk) return { ramp: shirt };
    const d = t * upperLen;
    if (d < upperLen * 0.7 - 1) return { ramp: shirt };
    if (d < upperLen * 0.7) return { ramp: shirt, detail: far ? undefined : pal.accent };
    return { ramp: skin };
  });
  drawTaperedPixelLimb(B, layer, el.x, el.y, hand.x, hand.y, 3, 3, () => ({ ramp: pal.isGk ? shirt : skin }));
  if (pal.isGk) {
    const glove = tone(pal.glove);
    drawTaperedPixelLimb(B, layer, hand.x, hand.y, hand.x, hand.y, 5.2, 5.2, () => ({ ramp: glove }));
    B.detail(hand.x, hand.y, pal.gloveTrim, layer);
    B.put(hand.x - 1, hand.y - 1, pal.glove, TONE_HI, layer);
  } else {
    drawTaperedPixelLimb(B, layer, hand.x, hand.y, hand.x, hand.y, 3.4, 3.4, () => ({ ramp: skin }));
  }
}

function paintNeck(B: SdLayerBuffer, an: SdPoseAnchors, spec: SdCharacterSpec): void {
  const n = ip(an.neck);
  const h = ip(an.headCenter);
  const skin = darker(spec.palette.skin);
  drawTaperedPixelLimb(B, L_NECK, n.x, n.y + 1, h.x, h.y, 4, 4, () => ({ ramp: skin }));
}

/** Motion smear: a tapering arc that trails the boot from the previous leg pose into this one. */
function paintLegSmear(
  B: SdLayerBuffer,
  pose: SdPose,
  m: SdTierMetrics,
  shiftX: number,
  shiftY: number,
  spec: SdCharacterSpec,
): void {
  const smear = pose.smear;
  if (!smear) return;
  const cur = smear.leg === 'R' ? pose.legR : pose.legL;
  const steps = 7;
  let prev: IPoint | null = null;
  for (let k = 0; k < steps; k += 1) {
    const f = k / steps;
    const leg: SdLegPose = {
      hip: lerp(smear.hip, cur.hip, f),
      knee: lerp(smear.knee, cur.knee, f),
      ab: cur.ab,
      toe: cur.toe,
    };
    const a = computePoseAnchors(smear.leg === 'R' ? { ...pose, legR: leg } : { ...pose, legL: leg }, m);
    const toe = smear.leg === 'R' ? a.toeR : a.toeL;
    const p: IPoint = { x: Math.round(toe.x + shiftX), y: Math.round(toe.y + shiftY) };
    if (prev) {
      const n = Math.max(Math.abs(p.x - prev.x), Math.abs(p.y - prev.y), 1);
      for (let i = 0; i <= n; i += 1) {
        const x = Math.round(lerp(prev.x, p.x, i / n));
        const y = Math.round(lerp(prev.y, p.y, i / n));
        B.detail(x, y, f > 0.45 ? '#ffffff' : spec.palette.boot.hi, L_SMEAR);
        if (f > 0.3) B.detail(x, y - 1, spec.palette.boot.hi, L_SMEAR);
      }
    }
    prev = p;
  }
}

// ----------------------------------------------------------------------------
// Frame assembly
// ----------------------------------------------------------------------------

const CELL_N = SD_SPRITE_CELL * SD_SPRITE_CELL;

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

function shiftAnchors(an: SdPoseAnchors, dx: number, dy: number): SdPoseAnchors {
  const s = (p: SdScreenPoint): SdScreenPoint => ({ x: p.x + dx, y: p.y + dy, z: p.z });
  return {
    ...an,
    pelvis: s(an.pelvis),
    crotch: s(an.crotch),
    torsoCenter: s(an.torsoCenter),
    neck: s(an.neck),
    headCenter: s(an.headCenter),
    shoulderR: s(an.shoulderR),
    shoulderL: s(an.shoulderL),
    elbowR: s(an.elbowR),
    elbowL: s(an.elbowL),
    handR: s(an.handR),
    handL: s(an.handL),
    hipR: s(an.hipR),
    hipL: s(an.hipL),
    kneeR: s(an.kneeR),
    kneeL: s(an.kneeL),
    ankleR: s(an.ankleR),
    ankleL: s(an.ankleL),
    heelR: s(an.heelR),
    heelL: s(an.heelL),
    toeR: s(an.toeR),
    toeL: s(an.toeL),
  };
}

/**
 * Paint one complete 52x52 SD frame as layered 2D pixel art: far arm -> far leg -> shorts / shirt
 * -> near leg -> neck -> head / beard / eyes -> hair -> near arm, cel-shaded in three hue-shifted
 * tones and closed with a single 1px outline.
 */
export function renderSdCharacterFrame(spec: SdCharacterSpec, pose: SdPose): SdFrameRenderInfo {
  const raw = computePoseAnchors(pose, spec.metrics);
  // pre-ground on the skeleton so every joint snaps to the pixel grid in its final place
  const soleRaw = Math.max(raw.heelR.y, raw.heelL.y, raw.toeR.y, raw.toeL.y) + 1;
  const preShift = Math.round(70 - soleRaw);
  const an = shiftAnchors(raw, 0, preShift);
  const B = new SdLayerBuffer();

  // the side of the body turned to the camera is drawn in front; keep near-frontal poses symmetric
  const depthDiff = an.shoulderR.z - an.shoulderL.z;
  const rightNear = depthDiff >= 0;
  const farShadow = Math.abs(Math.cos(an.yawRad)) > 0.52;
  const nearSide: 1 | -1 = rightNear ? 1 : -1;
  const farSide: 1 | -1 = rightNear ? -1 : 1;
  const armsInFront = (pose.armFront ?? 0) > 0;

  paintLegSmear(B, pose, spec.metrics, 0, preShift, spec);
  if (!armsInFront) paintArm(B, an, spec, farSide, farShadow, L_FAR_ARM);
  paintLeg(B, an, spec, farSide, farShadow);
  paintTorso(B, an, spec);
  paintLeg(B, an, spec, nearSide, false);
  paintNeck(B, an, spec);

  const head = resolveHeadBaseView(pose.headYaw);
  const tilt = pose.headTilt ?? 0;
  const nod = tilt >= 9 ? 1 : tilt <= -9 ? -1 : 0;
  const faceMood: SdFaceMood =
    pose.faceMood ?? (pose.mood === 'joy' ? 'joy' : pose.mood === 'focus' ? 'determined' : 'confident');
  const art = getHeadArt(spec, head.view, faceMood, pose.mood, nod);
  const shear = clamp(an.headUp.x / Math.max(0.5, Math.abs(an.headUp.y)), -0.34, 0.34);
  const bob = pose.bob ?? 0;
  const lagY = pose.hairLag?.y ?? (bob < 0 ? 1 : bob >= 1 || (pose.air ?? 0) > 0 ? -1 : 0);
  const lagX = pose.hairLag?.x ?? (bob >= 1 ? -1 : 0);
  const hc = ip(an.headCenter);
  stampHead(B, art, hc.x, hc.y, head.flip, shear, lagX, lagY);

  if (armsInFront) paintArm(B, an, spec, farSide, false, L_NEAR_ARM);
  paintArm(B, an, spec, nearSide, false, L_NEAR_ARM);
  castLayerShadows(B);

  // Measure painted extents (smear streaks never ground the figure)
  let minX = BUF_W;
  let maxX = -1;
  let minY = BUF_H;
  let maxY = -1;
  for (let y = 0; y < BUF_H; y += 1) {
    for (let bx = 0; bx < BUF_W; bx += 1) {
      const layer = B.layer[y * BUF_W + bx];
      if (layer === 0) continue;
      const x = bx - BUF_PAD;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (layer !== L_SMEAR && y > maxY) maxY = y;
    }
  }

  // Grounding: lowest pixel sits on the foot line (airborne frames lifted, never clipped at the top).
  // A positive bob lifts flight-phase gait frames off the line; contact frames stay on it.
  let shiftY = SD_SPRITE_FOOT_Y - Math.max(0, Math.round(pose.air ?? 0)) - resolveSdPoseLift(pose) - maxY;
  // tall hair on a jump never clips: each tier keeps its own head-room row so L < M < S still reads
  const topMin = spec.metrics.tier === 'L' ? 1 : spec.metrics.tier === 'M' ? 2 : 3;
  const lifted = (pose.air ?? 0) > 0 || resolveSdPoseLift(pose) > 0;
  if (lifted && minY + shiftY < topMin) shiftY = topMin - minY;
  if (minY + shiftY < 1) shiftY = 1 - minY;
  let shiftX = 0;
  if (minX < 1) shiftX = 1 - minX;
  else if (maxX > SD_SPRITE_CELL - 2) shiftX = SD_SPRITE_CELL - 2 - maxX;

  const cells: (string | null)[] = Array.from<string | null>({ length: CELL_N }).fill(null);
  for (let y = 0; y < BUF_H; y += 1) {
    const ty = y + shiftY;
    if (ty < 1 || ty >= SD_SPRITE_CELL - 1) continue;
    for (let bx = 0; bx < BUF_W; bx += 1) {
      const c = B.colorAt(y * BUF_W + bx);
      if (!c) continue;
      const tx = bx - BUF_PAD + shiftX;
      if (tx < 1 || tx >= SD_SPRITE_CELL - 1) continue;
      cells[ty * SD_SPRITE_CELL + tx] = c;
    }
  }
  keepLargestComponent(cells);
  const g = new PixelGrid(SD_SPRITE_CELL, SD_SPRITE_CELL);
  for (let i = 0; i < CELL_N; i += 1) {
    const c = cells[i];
    if (c) g.set(i % SD_SPRITE_CELL, Math.floor(i / SD_SPRITE_CELL), c);
  }
  g.applyOuterOutline(SD_SPRITE_OUTLINE);

  return { grid: g, shiftX, shiftY: shiftY + preShift, anchors: shiftAnchors(an, shiftX, shiftY) };
}

// ============================================================================
// 20 Actions x 146 Frames (13 x 8f + 7 x 6f) — pose tables (v12.36)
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
    readonly faceMood: SdFaceMood;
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
      faceMood: opts.faceMood,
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
      faceMood: 'determined',
      hairLag: { x: even ? -1 : 1, y: k % 4 === 1 ? -1 : 0 },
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
  const idle: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: 28,
    headYaw: [56, 60, 64, 62, 58, 52][k],
    headTilt: [0, 4, 8, 2, -4, -2][k],
    pitch: [3, 3, 4, 3, 2, 3][k],
    dx: [0, 0.6, 1.0, 0.3, -0.7, -1.0][k],
    roll: [0, 2, 3, 1, -2, -3][k],
    faceMood: 'confident' as const,
    hairLag: { x: 0, y: k === 2 ? 1 : 0 },
    legR: { hip: 5, knee: [6, 14, 22, 18, 10, 4][k], ab: 6 },
    legL: { hip: -5, knee: [10, 14, 18, 14, 10, 8][k], ab: 6 },
    armR: { sh: [8, 2, -6, -12, -4, 14][k], el: [14, 24, 30, 20, 10, 26][k], ab: 12 },
    armL: { sh: [-4, 4, 10, 6, -8, -2][k], el: [12, 20, 26, 16, 8, 22][k], ab: 12 },
  }));

  // v12.33 bob per half-cycle: [foot strike squash, load, push-off, flight lift]
  const jog = gaitFrames(JOG_KEYS, 8, {
    ...loco,
    pitch: 8,
    armGain: 0.85,
    elbow: 78,
    armAb: 10,
    faceMood: 'confident',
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
    faceMood: 'determined',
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
    faceMood: 'confident',
    headTilt: (k) => (k <= 2 ? 10 : k >= 5 ? -4 : 2),
    touchToe: 118,
    bob: [-0.6, 0, 0.6, 1.4],
    torsoGain: 0.24,
  });

  // 6f shield scan — stays strictly inside the 3/4 q bin (headYaw 32..62) for steady gaze framing
  const shieldScan: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: 38,
    headYaw: [34, 46, 58, 60, 48, 36][k],
    headTilt: [6, 4, 0, -2, 2, 4][k],
    pitch: 17,
    dx: [0, 0.4, 0.8, 0.4, -0.4, -0.6][k],
    faceMood: 'determined' as const,
    hairLag: { x: k <= 2 ? -1 : 1, y: 0 },
    legR: { hip: 14, knee: [34, 38, 42, 38, 34, 30][k], ab: 12 },
    legL: { hip: -14, knee: [30, 32, 36, 38, 34, 32][k], ab: 12 },
    armR: { sh: [-58, -62, -66, -62, -56, -54][k], el: 14, ab: 32 },
    armL: { sh: [24, 28, 30, 22, 20, 26][k], el: 52, ab: 22 },
  }));

  // 8f smooth defensive jockey shuffle
  const jockey: SdPose[] = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
    const s = Math.sin((k / 8) * Math.PI * 2);
    const c = Math.cos((k / 8) * Math.PI * 2);
    return {
      yaw: 34,
      headYaw: 44,
      headTilt: 6,
      pitch: 18,
      dx: s * 0.8,
      bob: [-0.5, 0.2, 0.9, 0.3, -0.5, 0.2, 0.9, 0.3][k],
      torsoYaw: s * 8,
      faceMood: 'determined' as const,
      hairLag: { x: s > 0 ? -1 : 1, y: k % 4 === 2 ? -1 : 0 },
      legR: { hip: 16 + s * 6, knee: 46 + c * 6, ab: 13 + s * 5 },
      legL: { hip: -12 + s * 5, knee: 40 - c * 6, ab: 13 - s * 5 },
      armR: { sh: 14 + c * 6, el: 36, ab: 36 },
      armL: { sh: 20 - c * 6, el: 34, ab: 34 },
    };
  });

  // 6f call_for_ball: raise arm -> energetic beckon shout -> hold crest -> lower recover
  const callForBall: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: 58,
    headYaw: 66,
    headTilt: [-4, -8, -12, -10, -8, -2][k],
    pitch: 2,
    faceMood: k >= 1 && k <= 4 ? ('shout' as const) : ('confident' as const),
    hairLag: { x: 0, y: k === 2 || k === 3 ? -1 : 0 },
    legR: { hip: 6, knee: 10, ab: 6 },
    legL: { hip: -6, knee: 12, ab: 6 },
    roll: [-2, 0, 3, 2, 0, -1][k],
    armR: { sh: [120, 148, 174, 170, 152, 134][k], el: [50, 26, 6, 14, 24, 38][k], ab: [24, 38, 46, 36, 26, 20][k] },
    armL: { sh: [4, 10, 16, 6, 12, 6][k], el: [16, 22, 26, 18, 22, 18][k], ab: [10, 14, 18, 14, 16, 12][k] },
  }));

  // 6f crisp pass kick: anticipation -> whip load -> smear strike (f=2) -> extension -> follow -> recover
  const passKick: SdPose[] = [
    {
      yaw: 24, headYaw: 52, headTilt: 10, pitch: 7, faceMood: 'confident', hairLag: { x: -1, y: 0 },
      legR: { hip: -28, knee: 72, ab: 4 }, legL: { hip: 8, knee: 22, ab: 4 },
      armR: { sh: -22, el: 26, ab: 26 }, armL: { sh: 36, el: 30, ab: 36 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 12, pitch: 7, faceMood: 'confident', hairLag: { x: -1, y: 0 },
      legR: { hip: -4, knee: 58, ab: 2 }, legL: { hip: 4, knee: 26, ab: 4 },
      armR: { sh: -10, el: 30, ab: 30 }, armL: { sh: 28, el: 32, ab: 38 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 10, pitch: 5, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: 32, knee: 12, ab: -8, toe: 96 }, legL: { hip: 0, knee: 24, ab: 4 },
      smear: { leg: 'R', hip: -4, knee: 58 },
      armR: { sh: 8, el: 34, ab: 34 }, armL: { sh: 16, el: 30, ab: 40 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 4, pitch: 2, faceMood: 'confident', hairLag: { x: 1, y: 0 },
      legR: { hip: 56, knee: 8, ab: -4 }, legL: { hip: -4, knee: 18, ab: 4 },
      armR: { sh: 22, el: 30, ab: 30 }, armL: { sh: -6, el: 28, ab: 36 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 2, pitch: 4, faceMood: 'confident', hairLag: { x: 0, y: 1 },
      legR: { hip: 34, knee: 20, ab: -2 }, legL: { hip: -8, knee: 20, ab: 4 },
      armR: { sh: 14, el: 36, ab: 24 }, armL: { sh: 0, el: 32, ab: 28 },
    },
    {
      yaw: 24, headYaw: 56, headTilt: 0, pitch: 6, bob: -0.4, faceMood: 'confident',
      legR: { hip: 12, knee: 26, ab: 2 }, legL: { hip: -10, knee: 22, ab: 4 },
      armR: { sh: 8, el: 34, ab: 16 }, armL: { sh: 6, el: 32, ab: 20 },
    },
  ];

  // 8f power kick: approach -> max windup -> whip accel -> strike smear (f=3) -> arch follow -> peak lift -> absorb -> recover
  const powerKick: SdPose[] = [
    {
      yaw: 20, headYaw: 52, headTilt: 6, pitch: 11, torsoYaw: 6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -22, knee: 62 }, legL: { hip: 24, knee: 20 },
      armR: { sh: 24, el: 80, ab: 12 }, armL: { sh: -20, el: 70, ab: 12 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 10, pitch: 4, roll: -6, torsoYaw: 14, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -58, knee: 120, ab: 6 }, legL: { hip: 6, knee: 28, ab: 4 },
      armR: { sh: -48, el: 24, ab: 32 }, armL: { sh: 78, el: 20, ab: 50 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 14, pitch: 8, roll: -4, torsoYaw: 8, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: -18, knee: 104, ab: 4 }, legL: { hip: 2, knee: 32, ab: 4 },
      armR: { sh: -22, el: 28, ab: 36 }, armL: { sh: 56, el: 24, ab: 48 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 14, pitch: 11, torsoYaw: -6, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 36, knee: 8, ab: 2, toe: 124 }, legL: { hip: -2, knee: 26, ab: 4 },
      smear: { leg: 'R', hip: -18, knee: 104 },
      armR: { sh: 40, el: 32, ab: 32 }, armL: { sh: -24, el: 30, ab: 44 },
    },
    {
      yaw: 20, headYaw: 54, headTilt: 4, pitch: -5, torsoYaw: -14, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 86, knee: 8, ab: 2 }, legL: { hip: -12, knee: 14, ab: 4 },
      armR: { sh: 30, el: 40, ab: 40 }, armL: { sh: -38, el: 26, ab: 48 },
    },
    {
      yaw: 20, headYaw: 54, headTilt: 2, pitch: -2, torsoYaw: -10, faceMood: 'shout', hairLag: { x: 1, y: 0 },
      legR: { hip: 64, knee: 18, ab: 2 }, legL: { hip: -14, knee: 18, ab: 4 },
      armR: { sh: 22, el: 44, ab: 34 }, armL: { sh: -26, el: 32, ab: 38 },
    },
    {
      yaw: 20, headYaw: 56, headTilt: 0, pitch: 6, torsoYaw: -4, bob: -0.7, faceMood: 'determined',
      legR: { hip: 28, knee: 40 }, legL: { hip: -16, knee: 22 },
      armR: { sh: 10, el: 50, ab: 22 }, armL: { sh: -10, el: 44, ab: 24 },
    },
    {
      yaw: 20, headYaw: 56, headTilt: 0, pitch: 8, torsoYaw: 0, bob: 0, faceMood: 'determined',
      legR: { hip: 10, knee: 26 }, legL: { hip: -10, knee: 20 },
      armR: { sh: 4, el: 44, ab: 14 }, armL: { sh: 4, el: 40, ab: 16 },
    },
  ];

  // 8f skill_feint: weight drop left -> deep shoulder sell -> snappy cut -> explosive exit stride
  const feint: SdPose[] = [
    {
      yaw: 28, headYaw: 56, headTilt: 6, pitch: 12, roll: -10, dx: -0.8, torsoYaw: -6, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 12, knee: 40, ab: 14 }, legL: { hip: -6, knee: 32, ab: 12 },
      armR: { sh: 18, el: 40, ab: 30 }, armL: { sh: 6, el: 36, ab: 38 },
    },
    {
      yaw: 30, headYaw: 66, headTilt: 4, pitch: 14, roll: -20, dx: -1.6, torsoYaw: -12, faceMood: 'determined', hairLag: { x: 1, y: 1 },
      legR: { hip: 16, knee: 46, ab: 18 }, legL: { hip: -4, knee: 38, ab: 10 },
      armR: { sh: 30, el: 36, ab: 26 }, armL: { sh: -6, el: 30, ab: 50 },
    },
    {
      yaw: 28, headYaw: 54, headTilt: 6, pitch: 14, roll: -6, dx: -0.2, torsoYaw: 0, faceMood: 'determined',
      legR: { hip: 8, knee: 42, ab: 12 }, legL: { hip: -8, knee: 40, ab: 12 },
      armR: { sh: 12, el: 40, ab: 36 }, armL: { sh: 10, el: 40, ab: 36 },
    },
    {
      yaw: 26, headYaw: 42, headTilt: 6, pitch: 15, roll: 18, dx: 1.5, torsoYaw: 12, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -4, knee: 34, ab: 8 }, legL: { hip: 14, knee: 44, ab: 18 },
      armR: { sh: -4, el: 32, ab: 48 }, armL: { sh: 28, el: 36, ab: 26 },
    },
    {
      yaw: 22, headYaw: 50, headTilt: 2, pitch: 17, roll: 10, dx: 2.0, torsoYaw: 8, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: -34, knee: 24 }, legL: { hip: 38, knee: 72 },
      armR: { sh: 38, el: 86, ab: 14 }, armL: { sh: -34, el: 78, ab: 14 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: -2, pitch: 15, roll: 4, dx: 1.4, torsoYaw: 4, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 30, knee: 90 }, legL: { hip: -30, knee: 24 },
      armR: { sh: -30, el: 80, ab: 10 }, armL: { sh: 30, el: 90, ab: 10 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: -4, pitch: 13, roll: 2, dx: 0.8, torsoYaw: 2, faceMood: 'determined',
      legR: { hip: 42, knee: 46 }, legL: { hip: -24, knee: 34 },
      armR: { sh: -18, el: 68, ab: 12 }, armL: { sh: 22, el: 74, ab: 12 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 0, pitch: 11, roll: 0, dx: 0, torsoYaw: 0, faceMood: 'determined',
      legR: { hip: 18, knee: 24 }, legL: { hip: -12, knee: 22 },
      armR: { sh: 6, el: 48, ab: 16 }, armL: { sh: -4, el: 44, ab: 16 },
    },
  ];

  // 8f skill_stepover: crisp rapid bilateral scissor loops over the ball
  const stepover: SdPose[] = [
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 14, roll: -8, torsoYaw: -8, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 40, knee: 72, ab: -16 }, legL: { hip: -6, knee: 26, ab: 8 },
      armR: { sh: 10, el: 40, ab: 44 }, armL: { sh: 20, el: 40, ab: 40 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 14, roll: -4, torsoYaw: -4, faceMood: 'determined', hairLag: { x: 1, y: -1 },
      legR: { hip: 32, knee: 62, ab: 24 }, legL: { hip: -8, knee: 28, ab: 8 },
      armR: { sh: 16, el: 38, ab: 50 }, armL: { sh: 14, el: 40, ab: 36 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 13, roll: 4, torsoYaw: 4, faceMood: 'determined',
      legR: { hip: 16, knee: 40, ab: 26 }, legL: { hip: -10, knee: 32, ab: 6 },
      armR: { sh: 20, el: 40, ab: 42 }, armL: { sh: 10, el: 40, ab: 44 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 12, roll: 8, torsoYaw: 6, faceMood: 'determined',
      legR: { hip: 4, knee: 26, ab: 14 }, legL: { hip: 14, knee: 44, ab: 4 },
      armR: { sh: 18, el: 42, ab: 38 }, armL: { sh: 12, el: 42, ab: 42 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 14, roll: 8, torsoYaw: 8, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: -6, knee: 26, ab: 8 }, legL: { hip: 40, knee: 72, ab: -16 },
      armR: { sh: 20, el: 40, ab: 40 }, armL: { sh: 10, el: 40, ab: 44 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 14, roll: 4, torsoYaw: 4, faceMood: 'determined', hairLag: { x: -1, y: -1 },
      legR: { hip: -8, knee: 28, ab: 8 }, legL: { hip: 32, knee: 62, ab: 24 },
      armR: { sh: 14, el: 40, ab: 36 }, armL: { sh: 16, el: 38, ab: 50 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 13, roll: -4, torsoYaw: -4, faceMood: 'determined',
      legR: { hip: -10, knee: 32, ab: 6 }, legL: { hip: 16, knee: 40, ab: 26 },
      armR: { sh: 10, el: 40, ab: 44 }, armL: { sh: 20, el: 40, ab: 42 },
    },
    {
      yaw: 30, headYaw: 54, headTilt: 10, pitch: 12, roll: -6, torsoYaw: -6, faceMood: 'determined',
      legR: { hip: 14, knee: 44, ab: 4 }, legL: { hip: 4, knee: 26, ab: 14 },
      armR: { sh: 12, el: 42, ab: 42 }, armL: { sh: 18, el: 42, ab: 38 },
    },
  ];

  // 6f fierce shoulder-to-shoulder 50:50 duel clash
  const duel: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: 30,
    headYaw: [44, 48, 52, 44, 40, 46][k],
    headTilt: 8,
    pitch: [15, 19, 20, 17, 15, 14][k],
    roll: [-8, -14, -16, -12, -8, -6][k],
    dx: [0, 0.7, 1.0, 0.3, -0.5, -0.2][k],
    faceMood: k >= 1 && k <= 4 ? ('shout' as const) : ('determined' as const),
    hairLag: { x: k >= 1 && k <= 3 ? -1 : 0, y: 0 },
    legR: { hip: [20, 24, 26, 20, 16, 18][k], knee: [38, 44, 46, 38, 34, 36][k], ab: 12 },
    legL: { hip: [-18, -14, -12, -20, -22, -16][k], knee: [30, 34, 36, 30, 28, 30][k], ab: 12 },
    armR: { sh: [30, 38, 42, 32, 26, 28][k], el: 84, ab: 36 },
    armL: { sh: [-10, -4, -2, -10, -14, -8][k], el: 50, ab: 28 },
  }));

  // 8f slide tackle: approach stride -> drop -> extend -> low lunge -> full hook stretch -> skid -> pull back -> brace up
  const slide: SdPose[] = [
    {
      yaw: 14, headYaw: 46, headTilt: 6, pitch: 8, dx: -1, torsoYaw: 6, faceMood: 'determined',
      legR: { hip: 34, knee: 26 }, legL: { hip: -30, knee: 50 },
      armR: { sh: -20, el: 50, ab: 20 }, armL: { sh: 26, el: 50, ab: 20 },
    },
    {
      yaw: 14, headYaw: 46, headTilt: 10, pitch: -14, dx: -2, torsoYaw: 4, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 58, knee: 16 }, legL: { hip: 0, knee: 82 },
      armR: { sh: 48, el: 32, ab: 26 }, armL: { sh: -38, el: 22, ab: 28 },
    },
    {
      yaw: 12, headYaw: 44, headTilt: 12, pitch: -34, dx: -2.5, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 78, knee: 8, toe: 106 }, legL: { hip: 54, knee: 108 },
      armR: { sh: 42, el: 38, ab: 24 }, armL: { sh: -64, el: 14, ab: 24 },
    },
    {
      yaw: 12, headYaw: 44, headTilt: 14, pitch: -42, dx: -3, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 88, knee: 2, toe: 102 }, legL: { hip: 68, knee: 114 },
      armR: { sh: 36, el: 42, ab: 22 }, armL: { sh: -74, el: 10, ab: 22 },
    },
    {
      yaw: 12, headYaw: 44, headTilt: 16, pitch: -46, dx: -3, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 92, knee: 0, toe: 100 }, legL: { hip: 74, knee: 118 },
      armR: { sh: 28, el: 46, ab: 22 }, armL: { sh: -78, el: 8, ab: 20 },
    },
    {
      yaw: 14, headYaw: 46, headTilt: 12, pitch: -34, dx: -2.2, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 80, knee: 26, toe: 118 }, legL: { hip: 58, knee: 110 },
      armR: { sh: 24, el: 50, ab: 22 }, armL: { sh: -66, el: 18, ab: 22 },
    },
    {
      yaw: 15, headYaw: 48, headTilt: 8, pitch: -16, dx: -1.4, faceMood: 'shout',
      legR: { hip: 56, knee: 72 }, legL: { hip: 32, knee: 112 },
      armR: { sh: 18, el: 50, ab: 22 }, armL: { sh: -48, el: 28, ab: 24 },
    },
    {
      yaw: 16, headYaw: 48, headTilt: 4, pitch: 0, dx: -0.6, faceMood: 'determined',
      legR: { hip: 34, knee: 66 }, legL: { hip: 10, knee: 74 },
      armR: { sh: 12, el: 48, ab: 22 }, armL: { sh: -26, el: 34, ab: 26 },
    },
  ];

  // 8f header: crouch load -> leap takeoff -> ascending coil -> peak arch -> explosive head snap (f=4) -> follow arc -> drop -> soft cushion
  const header: SdPose[] = [
    {
      yaw: 22, headYaw: 54, headTilt: -6, pitch: 16, bob: -0.8, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 30, knee: 64 }, legL: { hip: 26, knee: 58 },
      armR: { sh: -40, el: 30, ab: 16 }, armL: { sh: -34, el: 30, ab: 16 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: -14, pitch: 4, air: 2, faceMood: 'determined', hairLag: { x: 0, y: 1 },
      legR: { hip: 8, knee: 18 }, legL: { hip: -8, knee: 30 },
      armR: { sh: 106, el: 42, ab: 28 }, armL: { sh: 96, el: 46, ab: 28 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: -16, pitch: -10, air: 4, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 38, knee: 76 }, legL: { hip: -12, knee: 44 },
      armR: { sh: 86, el: 32, ab: 44 }, armL: { sh: 76, el: 36, ab: 44 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: -18, pitch: -14, air: 5, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 48, knee: 88 }, legL: { hip: -16, knee: 50 },
      armR: { sh: 68, el: 28, ab: 52 }, armL: { sh: 58, el: 32, ab: 52 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 18, pitch: 18, air: 5, faceMood: 'shout', hairLag: { x: -1, y: -1 },
      legR: { hip: 30, knee: 70 }, legL: { hip: -20, knee: 52 },
      armR: { sh: 34, el: 20, ab: 54 }, armL: { sh: 26, el: 24, ab: 54 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 10, pitch: 14, air: 3, faceMood: 'shout', hairLag: { x: 0, y: -1 },
      legR: { hip: 20, knee: 44 }, legL: { hip: -10, knee: 36 },
      armR: { sh: 30, el: 34, ab: 42 }, armL: { sh: 20, el: 36, ab: 42 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 6, pitch: 12, air: 1, faceMood: 'determined', hairLag: { x: 0, y: -1 },
      legR: { hip: 16, knee: 36 }, legL: { hip: -6, knee: 28 },
      armR: { sh: 28, el: 40, ab: 34 }, armL: { sh: 18, el: 40, ab: 34 },
    },
    {
      yaw: 22, headYaw: 54, headTilt: 4, pitch: 14, bob: -0.8, faceMood: 'determined',
      legR: { hip: 22, knee: 52 }, legL: { hip: -12, knee: 44 },
      armR: { sh: 26, el: 44, ab: 30 }, armL: { sh: 16, el: 44, ab: 30 },
    },
  ];

  // 8f volley kick: track -> knee chamber -> airborne twist -> full scissor smear (f=3) -> whip cross -> drop -> cushion -> recover
  const volleyKick: SdPose[] = [
    {
      yaw: 20, headYaw: 50, headTilt: -8, pitch: 8, roll: -6, torsoYaw: 8, faceMood: 'determined',
      legR: { hip: -20, knee: 60 }, legL: { hip: 12, knee: 30 },
      armR: { sh: 30, el: 40, ab: 50 }, armL: { sh: 40, el: 30, ab: 60 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: -6, pitch: -4, roll: -16, torsoYaw: 14, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 40, knee: 96, ab: 24 }, legL: { hip: 6, knee: 34 },
      armR: { sh: -12, el: 34, ab: 44 }, armL: { sh: 64, el: 22, ab: 74 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: 4, pitch: -16, roll: -24, air: 2, torsoYaw: 4, faceMood: 'shout', hairLag: { x: -1, y: 1 },
      legR: { hip: 62, knee: 88, ab: 30 }, legL: { hip: -8, knee: 44 },
      armR: { sh: -28, el: 30, ab: 48 }, armL: { sh: 82, el: 16, ab: 84 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: 12, pitch: -24, roll: -28, air: 4, torsoYaw: -10, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: 96, knee: 8, ab: 34, toe: 104 }, legL: { hip: -26, knee: 62 },
      smear: { leg: 'R', hip: 62, knee: 88 },
      armR: { sh: -40, el: 30, ab: 50 }, armL: { sh: 92, el: 10, ab: 88 },
    },
    {
      yaw: 20, headYaw: 50, headTilt: 10, pitch: -12, roll: -22, air: 3, torsoYaw: -16, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 56, knee: 28, ab: -18 }, legL: { hip: 26, knee: 70, ab: 10 },
      armR: { sh: 16, el: 38, ab: 48 }, armL: { sh: 64, el: 22, ab: 74 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 8, pitch: 4, roll: -14, air: 1, torsoYaw: -10, faceMood: 'shout', hairLag: { x: 1, y: -1 },
      legR: { hip: 20, knee: 42, ab: -8 }, legL: { hip: 28, knee: 68, ab: 6 },
      armR: { sh: 24, el: 40, ab: 44 }, armL: { sh: 48, el: 28, ab: 58 },
    },
    {
      yaw: 20, headYaw: 52, headTilt: 6, pitch: 18, roll: -6, torsoYaw: -4, bob: -0.8, faceMood: 'determined',
      legR: { hip: -8, knee: 48 }, legL: { hip: 22, knee: 62 },
      armR: { sh: 26, el: 40, ab: 36 }, armL: { sh: 36, el: 32, ab: 46 },
    },
    {
      yaw: 20, headYaw: 54, headTilt: 2, pitch: 8, roll: -2, faceMood: 'determined',
      legR: { hip: 10, knee: 30 }, legL: { hip: -8, knee: 26 },
      armR: { sh: 10, el: 44, ab: 22 }, armL: { sh: -6, el: 40, ab: 24 },
    },
  ];

  // 6f poised GK ready bounce
  const gkReady: SdPose[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    yaw: 62,
    headYaw: 72,
    headTilt: 4,
    pitch: 14,
    dx: [0, 0.7, 1.2, 0.4, -0.7, -1.2][k],
    roll: [0, 2, 4, 1, -3, -5][k],
    bob: [0, -0.3, 0.3, 0, -0.3, 0.3][k],
    faceMood: 'confident' as const,
    legR: { hip: 16, knee: [32, 42, 50, 38, 28, 46][k], ab: 16 },
    legL: { hip: 10, knee: [30, 38, 48, 42, 34, 44][k], ab: 16 },
    armR: { sh: [38, 48, 58, 44, 32, 52][k], el: 64, ab: 38 },
    armL: { sh: [52, 42, 34, 48, 60, 40][k], el: 66, ab: 38 },
  }));

  // 8f GK flying dive: crouch load -> takeoff -> rise -> horizontal flight -> max stretch -> drop -> turf impact (5..7)
  const gkDive: SdPose[] = [
    {
      yaw: 30, headYaw: 52, headTilt: 4, pitch: 20, bob: -0.6, faceMood: 'determined',
      legR: { hip: 24, knee: 58, ab: 16 }, legL: { hip: 8, knee: 50, ab: 16 },
      armR: { sh: 54, el: 50, ab: 34 }, armL: { sh: 50, el: 54, ab: 34 },
    },
    {
      yaw: 26, headYaw: 48, headTilt: 2, pitch: 38, headAngle: 16, air: 2, armFront: 2, torsoYaw: -6, faceMood: 'determined',
      legR: { hip: 28, knee: 70 }, legL: { hip: -26, knee: 14 },
      armR: { sh: 96, el: 12, ab: 14 }, armL: { sh: 90, el: 14, ab: 16 },
    },
    {
      yaw: 22, headYaw: 46, headTilt: 4, pitch: 56, headAngle: 22, air: 4, armFront: 4, torsoYaw: -8, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: -14, knee: 56 }, legL: { hip: -38, knee: 30 },
      armR: { sh: 94, el: 4, ab: 10 }, armL: { sh: 88, el: 4, ab: 12 },
    },
    {
      yaw: 20, headYaw: 44, headTilt: 6, pitch: 70, headAngle: 26, air: 6, armFront: 4, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: -50, knee: 32 }, legL: { hip: -66, knee: 44 },
      armR: { sh: 92, el: 2, ab: 8 }, armL: { sh: 86, el: 2, ab: 10 },
    },
    {
      yaw: 20, headYaw: 44, headTilt: 6, pitch: 78, headAngle: 28, air: 6, armFront: 4, faceMood: 'shout', hairLag: { x: -1, y: 0 },
      legR: { hip: -62, knee: 28 }, legL: { hip: -76, knee: 46 },
      armR: { sh: 88, el: 2, ab: 8 }, armL: { sh: 82, el: 2, ab: 10 },
    },
    {
      yaw: 20, headYaw: 44, headTilt: 6, pitch: 82, headAngle: 34, air: 3, armFront: 4, faceMood: 'shout', hairLag: { x: -1, y: -1 },
      legR: { hip: -68, knee: 34 }, legL: { hip: -80, knee: 50 },
      armR: { sh: 84, el: 6, ab: 8 }, armL: { sh: 78, el: 8, ab: 10 },
    },
    {
      yaw: 20, headYaw: 46, headTilt: 4, pitch: 86, headAngle: 38, air: 0, armFront: 4, faceMood: 'shout', hairLag: { x: -1, y: -1 },
      legR: { hip: -74, knee: 38 }, legL: { hip: -84, knee: 54 },
      armR: { sh: 80, el: 12, ab: 8 }, armL: { sh: 74, el: 14, ab: 10 },
    },
    {
      yaw: 20, headYaw: 46, headTilt: 4, pitch: 88, headAngle: 42, air: 0, armFront: 4, faceMood: 'determined',
      legR: { hip: -78, knee: 42 }, legL: { hip: -86, knee: 58 },
      armR: { sh: 76, el: 16, ab: 8 }, armL: { sh: 70, el: 18, ab: 10 },
    },
  ];

  // 8f celebrate: joyous strut -> fist launch -> star leap (air 5) -> open crest -> double pump -> slide step -> triumph -> bow beam
  const celebrate: SdPose[] = [
    {
      yaw: 66, headYaw: 76, headTilt: -6, pitch: 6, faceMood: 'joy',
      legR: { hip: 20, knee: 30, ab: 8 }, legL: { hip: -16, knee: 20, ab: 8 },
      armR: { sh: 60, el: 70, ab: 30 }, armL: { sh: 40, el: 80, ab: 30 },
    },
    {
      yaw: 70, headYaw: 80, headTilt: -12, pitch: 0, air: 2, faceMood: 'joy', hairLag: { x: 0, y: 1 },
      legR: { hip: 30, knee: 70, ab: 10 }, legL: { hip: -6, knee: 20, ab: 8 },
      armR: { sh: 158, el: 12, ab: 40 }, armL: { sh: 20, el: 100, ab: 24 },
    },
    {
      yaw: 72, headYaw: 82, headTilt: -16, pitch: -4, air: 5, faceMood: 'joy', hairLag: { x: -1, y: 1 },
      legR: { hip: 40, knee: 90, ab: 10 }, legL: { hip: 4, knee: 30, ab: 8 },
      armR: { sh: 164, el: 6, ab: 44 }, armL: { sh: 30, el: 110, ab: 26 },
    },
    {
      yaw: 74, headYaw: 84, headTilt: -12, pitch: -2, air: 4, faceMood: 'joy', hairLag: { x: -1, y: -1 },
      legR: { hip: 26, knee: 60, ab: 12 }, legL: { hip: -2, knee: 28, ab: 10 },
      armR: { sh: 154, el: 12, ab: 48 }, armL: { sh: 90, el: 60, ab: 44 },
    },
    {
      yaw: 72, headYaw: 82, headTilt: -8, pitch: 4, air: 1, faceMood: 'joy', hairLag: { x: 0, y: -1 },
      legR: { hip: 14, knee: 36, ab: 10 }, legL: { hip: -4, knee: 30, ab: 10 },
      armR: { sh: 146, el: 20, ab: 38 }, armL: { sh: 20, el: 90, ab: 24 },
    },
    {
      yaw: 76, headYaw: 84, headTilt: -10, pitch: 2, faceMood: 'joy',
      legR: { hip: 8, knee: 14, ab: 12 }, legL: { hip: -8, knee: 16, ab: 12 },
      armR: { sh: 20, el: 6, ab: 82 }, armL: { sh: 20, el: 6, ab: 82 },
    },
    {
      yaw: 80, headYaw: 88, headTilt: -14, pitch: -2, air: 1, faceMood: 'joy', hairLag: { x: 0, y: 1 },
      legR: { hip: 10, knee: 18, ab: 12 }, legL: { hip: -6, knee: 16, ab: 12 },
      armR: { sh: 158, el: 12, ab: 46 }, armL: { sh: 154, el: 14, ab: 46 },
    },
    {
      yaw: 84, headYaw: 90, headTilt: -8, pitch: 4, faceMood: 'joy',
      legR: { hip: 6, knee: 12, ab: 10 }, legL: { hip: -6, knee: 14, ab: 10 },
      armR: { sh: 140, el: 20, ab: 38 }, armL: { sh: 136, el: 22, ab: 38 },
    },
  ];

  // 6f throw-in: anticipation -> arch behind crown -> coil -> overhead release (f=3) -> whip follow -> grounded recover
  // (both feet stay planted on the touchline: zero air/lift)
  const throwIn: SdPose[] = [
    {
      yaw: 24, headYaw: 50, headTilt: -2, pitch: 8, dx: 0.2, faceMood: 'determined',
      legR: { hip: 14, knee: 30, ab: 6 }, legL: { hip: -12, knee: 26, ab: 6 },
      armR: { sh: 74, el: 84, ab: 30 }, armL: { sh: 68, el: 88, ab: 30 },
    },
    {
      yaw: 24, headYaw: 50, headTilt: -10, pitch: -14, dx: -0.6, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 8, knee: 20, ab: 6 }, legL: { hip: -16, knee: 24, ab: 6 },
      armR: { sh: 150, el: 40, ab: 72 }, armL: { sh: 146, el: 44, ab: 72 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: -8, pitch: -8, dx: -0.3, faceMood: 'determined', hairLag: { x: -1, y: 0 },
      legR: { hip: 10, knee: 18, ab: 6 }, legL: { hip: -16, knee: 20, ab: 6 },
      armR: { sh: 162, el: 18, ab: 58 }, armL: { sh: 158, el: 20, ab: 58 },
    },
    {
      yaw: 24, headYaw: 52, headTilt: 2, pitch: 8, dx: 0.3, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 14, knee: 20, ab: 6 }, legL: { hip: -18, knee: 16, ab: 6 },
      armR: { sh: 132, el: 8, ab: 26 }, armL: { sh: 126, el: 10, ab: 26 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 6, pitch: 16, dx: 0.7, faceMood: 'determined', hairLag: { x: 1, y: 0 },
      legR: { hip: 20, knee: 24, ab: 6 }, legL: { hip: -20, knee: 14, ab: 6 },
      armR: { sh: 94, el: 8, ab: 16 }, armL: { sh: 88, el: 10, ab: 16 },
    },
    {
      yaw: 24, headYaw: 54, headTilt: 2, pitch: 10, dx: 0.2, faceMood: 'determined',
      legR: { hip: 14, knee: 22, ab: 6 }, legL: { hip: -12, knee: 18, ab: 6 },
      armR: { sh: 64, el: 16, ab: 14 }, armL: { sh: 58, el: 18, ab: 14 },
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
