/**
 * v13.0 the feel of a hit: how long the picture holds on the contact, which way the frame is pushed, the
 * scars a slide leaves in the grass, the trail each kind of ball draws, the bar still ringing after it has
 * been struck. Render-only and allocation-free per frame; everything here is off at 4x, restrained at 2x
 * and still for anyone who asked their device for less motion.
 */
import type { PitchShotStyleId, PitchSpriteAction } from './pitchSimTypes';

export type ImpactSpeedMult = 1 | 2 | 4;

// ============================================================================
// Hitstop
// ============================================================================

export type ImpactHitstopKind = 'strike' | 'acrobatic' | 'header' | 'save' | 'woodwork' | 'tackle' | 'goal';

const FRAME_SEC = 1 / 60;
const HITSTOP_FRAMES: Readonly<Record<ImpactHitstopKind, number>> = {
  strike: 3,
  acrobatic: 5,
  header: 3,
  save: 5,
  woodwork: 5,
  tackle: 3,
  goal: 5,
};
/** Two contacts this close together share one hold: the picture never stutters. */
export const IMPACT_HITSTOP_GAP_SEC = 0.4;
/** ... but how a shot ended is always felt, however soon after the strike it came. */
export const IMPACT_OUTCOME_GAP_SEC = 0.14;
export const IMPACT_HITSTOP_MAX_FRAMES = 5;
/** A strike this hard (m/s) holds one frame longer. */
const HARD_STRIKE_MS = 27;

/** Seconds the drawn picture holds on this contact (the fixed-step play behind it is only shown later, never changed). */
export function resolveImpactHitstopSec(
  kind: ImpactHitstopKind,
  speedMult: ImpactSpeedMult,
  calm: boolean,
  paceMs = 0,
): number {
  if (speedMult === 4 || calm) return 0;
  const frames = Math.min(IMPACT_HITSTOP_MAX_FRAMES, HITSTOP_FRAMES[kind] + (kind === 'strike' && paceMs >= HARD_STRIKE_MS ? 1 : 0));
  return (speedMult === 2 ? Math.ceil(frames / 2) : frames) * FRAME_SEC;
}

export function resolveImpactHoldGapSec(kind: ImpactHitstopKind): number {
  return kind === 'save' || kind === 'goal' || kind === 'woodwork' ? IMPACT_OUTCOME_GAP_SEC : IMPACT_HITSTOP_GAP_SEC;
}

// ============================================================================
// The body and the ball that were hit
// ============================================================================

export const BODY_JOLT_SEC = 0.2;
const BODY_JOLT_FLIP_SEC = 1 / 30;
/** Whole art pixels a body that took a hit is off its place: a hard shiver, over in a fifth of a second. */
export function resolveBodyJoltPx(ageSec: number, amp: number): number {
  if (ageSec < 0 || ageSec >= BODY_JOLT_SEC || amp <= 0) return 0;
  const px = Math.round(amp * (1 - ageSec / BODY_JOLT_SEC));
  if (px === 0) return 0;
  return Math.floor(ageSec / BODY_JOLT_FLIP_SEC) % 2 === 0 ? px : -px;
}

export const BODY_FLASH_SEC = 0.075;
/** How brightly the struck body is lit for the first instants (0 .. 0.95). */
export function resolveBodyFlashAlpha(ageSec: number): number {
  return ageSec < 0 || ageSec >= BODY_FLASH_SEC ? 0 : 0.95 * (1 - (ageSec / BODY_FLASH_SEC) * 0.6);
}

export const BALL_PUNCH_SEC = 0.15;
/** How hard a ball struck at `paceMs` is hit, 0 .. 1. */
export function resolveStrikePower(paceMs: number): number {
  return Math.min(1, Math.max(0, (paceMs - 13) / 18));
}
/**
 * The ball's shape after a hit: flat against the boot while the picture holds, then drawn out along its
 * flight and round again. `along` / `across` are shares of its size the way it goes and square to it.
 */
export function resolveBallPunchScale(ageSec: number, holdSec: number, power: number): { along: number; across: number } {
  if (ageSec < 0 || power <= 0) return { along: 1, across: 1 };
  if (ageSec < holdSec) return { along: 1 - 0.3 * power, across: 1 + 0.2 * power };
  const f = (ageSec - holdSec) / BALL_PUNCH_SEC;
  if (f >= 1) return { along: 1, across: 1 };
  const s = (1 - f) * (1 - f) * power;
  return { along: 1 + 0.55 * s, across: 1 - 0.22 * s };
}

/** Two men this close (m) when the ball changes sides met over it: a tackle, not a pass cut out. */
export const TACKLE_CONTACT_M = 2.6;

// ============================================================================
// The ringing frame
// ============================================================================

const WOODWORK_RING_HZ = 9;
const WOODWORK_RING_SEC = 0.5;

/** Whole pixels the struck goal frame's top is off its place `ageSec` after the hit (it is planted in the turf). */
export function resolveWoodworkShakePx(ageSec: number, speedMult: ImpactSpeedMult, calm: boolean): number {
  if (speedMult === 4 || calm || ageSec < 0 || ageSec >= WOODWORK_RING_SEC) return 0;
  const amp = (speedMult === 2 ? 1.4 : 2.4) * Math.exp(-ageSec * 5.2);
  const px = Math.round(amp * Math.cos(ageSec * WOODWORK_RING_HZ * Math.PI * 2));
  return px === 0 ? 0 : px;
}

// ============================================================================
// The net
// ============================================================================

const NET_WAVE_HZ = 2.3;
const NET_WAVE_TRAVEL = 2.4;

/**
 * How far (world px, + = away from the pitch) a knot of the net is pushed, `ageSec` after the ball ran into
 * it: the pocket the ball makes, and the wave running out from it through the mesh and back.
 * `u` far post .. near post, `v` top .. ground; the impact is given in the same two.
 */
export function computeNetWaveOffset(
  ageSec: number,
  u: number,
  v: number,
  impactU: number,
  impactV: number,
  power: number,
): number {
  if (ageSec < 0) return 0;
  const du = (u - impactU) * 1.55;
  const dv = v - impactV;
  const d = Math.sqrt(du * du + dv * dv);
  // the hems are tied down: the mesh gives most in the middle of the panel
  const tied = Math.sin(Math.PI * Math.min(1, Math.max(0.04, v * 0.94 + 0.05))) * Math.min(1, 0.35 + 4 * Math.min(u, 1 - u));
  const pocket = Math.exp(-(d * d) / 0.075) * Math.exp(-ageSec * 2.7) * (0.45 + 0.55 * Math.cos(ageSec * 9.5));
  const front = ageSec * NET_WAVE_TRAVEL;
  const ring = Math.exp(-((d - front) * (d - front)) / 0.05) * Math.exp(-ageSec * 1.9);
  const after = Math.cos((d * 3.1 - ageSec * NET_WAVE_HZ) * Math.PI * 2) * Math.exp(-ageSec * 2.2) * Math.exp(-d * 1.6) * Math.min(1, ageSec * 8);
  const p = 0.55 + 0.75 * Math.min(1, Math.max(0, power));
  return (11 * pocket + 3.4 * ring + 2.2 * after) * tied * p;
}

/** Seconds since the ball hit the net, read off the engine's fading ripple (1 -> 0 at this rate). */
export const NET_RIPPLE_FADE_PER_SEC = 0.85;
export function netRippleAgeSec(intensity: number): number {
  return Math.max(0, (1 - Math.min(1, intensity)) / NET_RIPPLE_FADE_PER_SEC);
}

// ============================================================================
// Scars in the turf
// ============================================================================

export const TURF_SCAR_CAPACITY = 24;
export const TURF_SCAR_POINTS = 6;
const TURF_SCAR_TTL_SEC = 7;
const TURF_SCAR_STEP = 0.0075;

interface TurfScar {
  man: number;
  live: boolean;
  age: number;
  count: number;
  wide: boolean;
  readonly xs: Float32Array;
  readonly ys: Float32Array;
}

/** The marks slides and hard stops tear in the grass: a fixed ring of them, each fading over a few seconds. */
export class TurfScarLayer {
  private readonly scars: TurfScar[];
  private cursor = 0;
  private readonly open = new Int16Array(23).fill(-1);

  constructor(capacity = TURF_SCAR_CAPACITY) {
    this.scars = Array.from({ length: Math.max(1, capacity) }, () => ({
      man: -1,
      live: false,
      age: 0,
      count: 0,
      wide: false,
      xs: new Float32Array(TURF_SCAR_POINTS),
      ys: new Float32Array(TURF_SCAR_POINTS),
    }));
  }

  /** He is on the turf at (x, y) this step: his mark grows with him. */
  public drag(man: number, x: number, y: number, wide: boolean): void {
    let at = this.open[man];
    if (at < 0 || this.scars[at].man !== man) {
      at = this.cursor;
      this.cursor = (this.cursor + 1) % this.scars.length;
      const s = this.scars[at];
      if (s.man >= 0 && this.open[s.man] === at) this.open[s.man] = -1;
      s.man = man;
      s.live = true;
      s.age = 0;
      s.count = 1;
      s.wide = wide;
      s.xs[0] = x;
      s.ys[0] = y;
      this.open[man] = at;
      return;
    }
    const s = this.scars[at];
    const n = s.count - 1;
    s.age = 0;
    if (Math.hypot(x - s.xs[n], y - s.ys[n]) < TURF_SCAR_STEP) return;
    if (s.count < TURF_SCAR_POINTS) {
      s.xs[s.count] = x;
      s.ys[s.count] = y;
      s.count += 1;
    } else {
      s.xs[n] = x;
      s.ys[n] = y;
    }
  }

  /** He is up again: the next slide starts a mark of its own. */
  public lift(man: number): void {
    this.open[man] = -1;
  }

  public step(dt: number): void {
    for (const s of this.scars) {
      if (!s.live) continue;
      s.age += dt;
      if (s.age >= TURF_SCAR_TTL_SEC) {
        s.live = false;
        if (s.man >= 0 && this.scars[this.open[s.man]] === s) this.open[s.man] = -1;
        s.man = -1;
      }
    }
  }

  public clear(): void {
    for (const s of this.scars) {
      s.live = false;
      s.man = -1;
      s.count = 0;
    }
    this.open.fill(-1);
  }

  public activeCount(): number {
    let n = 0;
    for (const s of this.scars) if (s.live && s.count > 1) n += 1;
    return n;
  }

  /** Broken whole-pixel furrows: torn earth with a line of upturned grass along it. */
  public draw(
    ctx: CanvasRenderingContext2D,
    project: (nx: number, ny: number) => { readonly x: number; readonly y: number },
    dot = 1,
  ): void {
    for (const s of this.scars) {
      if (!s.live || s.count < 2) continue;
      const life = 1 - s.age / TURF_SCAR_TTL_SEC;
      const alpha = Math.min(1, life * 1.6);
      for (let i = 1; i < s.count; i += 1) {
        const a = project(s.xs[i - 1], s.ys[i - 1]);
        const b = project(s.xs[i], s.ys[i]);
        const len = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / dot));
        for (let k = 0; k <= len; k += 1) {
          const seed = (i * 31 + k * 17) % 7;
          if (seed === 3) continue;
          const x = Math.round(a.x + ((b.x - a.x) * k) / len);
          const y = Math.round(a.y + ((b.y - a.y) * k) / len);
          ctx.fillStyle = `rgba(62, 48, 28, ${(alpha * 0.42).toFixed(2)})`;
          ctx.fillRect(x, y, dot, dot);
          if (s.wide) ctx.fillRect(x, y + dot * 2, dot, dot);
          if (seed === 1) {
            ctx.fillStyle = `rgba(150, 190, 110, ${(alpha * 0.4).toFixed(2)})`;
            ctx.fillRect(x, y - dot, dot, dot);
          }
        }
      }
    }
  }
}

/** The bodies that tear the turf as they go through it. */
export const TURF_SCAR_BODIES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'slide_tackle',
  'pass_sliding_save',
  'shot_stretch_slide_finish',
  'recovery_hook_tackle',
  'trap_sliding_toe_rescue',
  'pass_slide_cross_byline',
  'def_recovery_slide_long',
  'def_slide_hook_sweep',
  'story_late_winner_slide',
]);

// ============================================================================
// Trails
// ============================================================================

export type BallTrailStyle = 'laser' | 'power' | 'knuckle' | 'lob' | 'switch' | 'dip';

/** The trail this ball draws (null: the curl ribbon, a pass's own streak or a plain one). */
export function resolveBallTrailStyle(
  shotStyle: PitchShotStyleId | null,
  flightType: string,
  flightM: number,
  arcZ: number,
): BallTrailStyle | null {
  switch (shotStyle) {
    case 'low_driven':
      return 'laser';
    case 'power_drive':
      return 'power';
    case 'knuckleball':
      return 'knuckle';
    case 'chip_lob':
      return 'lob';
    case 'first_time_volley':
      return 'dip';
    case null:
      return (flightType === 'long_switch' || flightType === 'cross') && flightM > 24 && arcZ > 0.12 ? 'switch' : null;
    default:
      return null;
  }
}

export interface TrailScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly groundY: number;
  readonly gap: boolean;
}

function dotLine(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  w: number,
  skip: number,
  phase: number,
): void {
  const n = Math.max(1, Math.round(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / w));
  const h = Math.floor(w / 2);
  for (let k = 0; k < n; k += 1) {
    if (skip > 0 && (k + phase) % (skip + 1) === skip) continue;
    ctx.fillRect(Math.round(ax + ((bx - ax) * k) / n) - h, Math.round(ay + ((by - ay) * k) / n) - h, w, w);
  }
}

/**
 * A solid band from a (`wa` wide) to b (`wb` wide), sliced square to the way it mostly runs: no slice lies on
 * another, so a see-through band keeps one even tone.
 */
export function bandLine(
  ctx: Pick<CanvasRenderingContext2D, 'fillRect'>,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  wa: number,
  wb: number,
  unit: number,
): void {
  const flat = Math.abs(bx - ax) >= Math.abs(by - ay);
  const from = Math.round((flat ? ax : ay) / unit);
  const to = Math.round((flat ? bx : by) / unit);
  const n = Math.abs(to - from);
  const dir = to >= from ? 1 : -1;
  for (let k = 0; k < n; k += 1) {
    const f = k / n;
    const w = Math.max(1, Math.round((wa + (wb - wa) * f) / unit)) * unit;
    const across = Math.round(((flat ? ay + (by - ay) * f : ax + (bx - ax) * f) - w / 2) / unit) * unit;
    const at = (from + dir * k) * unit;
    if (flat) ctx.fillRect(at, across, unit, w);
    else ctx.fillRect(across, at, w, unit);
  }
}

/** One length of a struck ball's comet, f0 .. f1 of the way from its tail to the ball. */
function comet(
  ctx: CanvasRenderingContext2D,
  a: TrailScreenPoint,
  b: TrailScreenPoint,
  f0: number,
  f1: number,
  width: number,
  px: number,
  rim: string,
  body: string,
): void {
  const w0 = width * f0 * f0;
  const w1 = width * f1 * f1;
  ctx.fillStyle = `rgba(${rim}, ${(0.1 + f1 * 0.42).toFixed(2)})`;
  bandLine(ctx, a.x, a.y, b.x, b.y, w0, w1, px);
  ctx.fillStyle = `rgba(${body}, ${(0.12 + f1 * 0.6).toFixed(2)})`;
  bandLine(ctx, a.x, a.y, b.x, b.y, w0 * 0.62, w1 * 0.62, px);
  if (f1 < 0.4) return;
  ctx.fillStyle = `rgba(255, 255, 255, ${(f1 * 0.85).toFixed(2)})`;
  bandLine(ctx, a.x, a.y, b.x, b.y, w0 * 0.26, w1 * 0.26, px);
}

/** Whole-pixel trails: each kind of strike is told by its line alone. */
export function drawBallTrail(
  ctx: CanvasRenderingContext2D,
  pts: readonly TrailScreenPoint[],
  style: BallTrailStyle,
  scale: number,
  clock: number,
): void {
  const n = pts.length;
  if (n < 2) return;
  const unit = Math.max(1, Math.round(scale));
  const px = Math.max(1, Math.round(scale / 1.5));
  for (let i = 1; i < n; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    if (b.gap) continue;
    const f = i / n;
    switch (style) {
      case 'laser': {
        // skimming the grass: one long thin line of light, the blades parting under it
        comet(ctx, a, b, (i - 1) / n, f, 6.5 * scale, px, '56, 150, 226', '178, 230, 255');
        if (i % 2 === 0) {
          ctx.fillStyle = `rgba(164, 209, 120, ${(f * 0.7).toFixed(2)})`;
          ctx.fillRect(Math.round(b.x), Math.round(b.groundY) + unit, unit, unit);
        }
        break;
      }
      case 'power': {
        // a comet: a white core in a yellow band in an ember rim, as wide as the ball at its head
        comet(ctx, a, b, (i - 1) / n, f, 12 * scale, px, '244, 108, 32', '255, 214, 92');
        break;
      }
      case 'knuckle': {
        // no spin, no line to follow: the dots jump from side to side of the flight
        const j0 = ((i - 1) % 2 === 0 ? 1 : -1) * Math.round(2.2 * scale);
        const j1 = (i % 2 === 0 ? 1 : -1) * Math.round(2.2 * scale);
        ctx.fillStyle = `rgba(192, 132, 252, ${(f * 0.8).toFixed(2)})`;
        dotLine(ctx, a.x, a.y + j0, b.x, b.y + j1, unit, 1, i);
        ctx.fillStyle = `rgba(245, 243, 255, ${(f * 0.85).toFixed(2)})`;
        ctx.fillRect(Math.round(b.x) - unit, Math.round(b.y + j1) - unit, unit * 2, unit * 2);
        break;
      }
      case 'dip': {
        comet(ctx, a, b, (i - 1) / n, f, 9.5 * scale, px, '226, 74, 48', '253, 216, 84');
        break;
      }
      case 'lob':
      case 'switch': {
        // beads on the arc, running along it, and the arc's foot on the grass
        const run = Math.floor(clock * 14);
        ctx.fillStyle = `rgba(241, 245, 249, ${(f * (style === 'lob' ? 0.8 : 0.62)).toFixed(2)})`;
        dotLine(ctx, a.x, a.y, b.x, b.y, unit, 2, i * 3 + run);
        if (style === 'switch' && i % 3 === 0) {
          ctx.fillStyle = `rgba(8, 18, 14, ${(f * 0.26).toFixed(2)})`;
          ctx.fillRect(Math.round(b.x) - unit, Math.round(b.groundY), unit * 2, unit);
        }
        break;
      }
    }
  }
}

// ============================================================================
// A final
// ============================================================================

export interface FinalSkyBurst {
  /** Pitch x, and how long after the goal / the whistle it goes up (s). */
  readonly x: number;
  readonly delaySec: number;
  readonly color: string;
}

/** A goal in a final: two small bursts over the far stand, one after the other, never a barrage. */
export function planFinalGoalBursts(goalX: number, theme: 'cup_final' | 'ucl_final'): readonly FinalSkyBurst[] {
  const inX = goalX > 0.5 ? -1 : 1;
  const tones = theme === 'ucl_final' ? ['#bfdbfe', '#f8fafc'] : ['#fde68a', '#fca5a5'];
  return [
    { x: goalX + inX * 0.1, delaySec: 0.22, color: tones[0] },
    { x: goalX + inX * 0.24, delaySec: 0.62, color: tones[1] },
  ];
}
/** The strips of paper falling at the end of a final: one this often (s), for this long. */
export const FINAL_PAPER_EVERY_SEC = 0.16;
export const FINAL_PAPER_SEC = 7;

/**
 * v15.0 how much (0..1) a ball at head height is drawn up to the head of the man who goes for it: the figures
 * stand taller than the turf's own scale, so a ball at the forehead in the sim was drawn at his chest.
 * Picture only. `distM` from the man to the ball, `z` the ball's sim height (0.05..0.2 is a header).
 */
export const HEADED_BALL_MIN_Z = 0.04;
export const HEADED_BALL_REACH_M = 2.2;
export function resolveHeadedBallPull(distM: number, z: number): number {
  const near = Math.max(0, Math.min(1, (HEADED_BALL_REACH_M - distM) / (HEADED_BALL_REACH_M - 1)));
  const high = Math.max(0, Math.min(1, (z - HEADED_BALL_MIN_Z) / 0.035));
  return near * high * high * (3 - 2 * high);
}
