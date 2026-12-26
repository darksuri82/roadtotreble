import type { PlayerHeightTier } from '../types/appearance';
import { hexToRgba, mixHex } from './clubhousePixelAtlas';
import {
  PITCH_WORLD_H,
  PITCH_WORLD_LEGACY_SCALE,
  PITCH_WORLD_PAD_X,
  PITCH_WORLD_PAD_Y,
  PITCH_WORLD_TURF_H,
  PITCH_WORLD_TURF_W,
  PITCH_WORLD_W,
  PITCH_GOAL_CROSSBAR_LIFT_PX,
  PITCH_GOAL_CROSSBAR_Z,
  resolvePitchBallLiftPx,
  type PitchCameraProjection,
} from './pitchCameraEngine';
import { computeNetWaveOffset, netRippleAgeSec } from './pitchImpactFx';
import { V13_AIRBORNE_BODIES, V13_ALONG_LINE_BODIES, V13_GROUNDED_SLIDE_BODIES } from './pitchMotionV2Timing';
import type { PitchFinalTheme, PitchSpriteAction } from './pitchSimTypes';

// ============================================================================
// 1. Constants, Bayer 4x4 Ordered Dithering & Theme Lighting Profiles
// ============================================================================

export const STADIUM_TURF_STRIPE_COUNT = 16;
export const STADIUM_LIGHT_ANGLE_DEG = 42;
export const STADIUM_SHADOW_CAST_DX = 0.85;
export const STADIUM_SHADOW_CAST_DY = 0.36;
/** v12.39: at or below this height the ball rolls on the turf (bottom on the boot line, contact AO). */
export const PITCH_BALL_GROUND_Z = 0.015;
/** v12.39: above this height the ball's shadow separates and casts away from it. */
export const PITCH_BALL_SHADOW_SPLIT_Z = 0.02;
/** v12.39: dark contact occlusion right under a grounded ball (0px offset). */
export const PITCH_BALL_CONTACT_AO = 'rgba(10, 18, 12, 0.48)';

/**
 * v12.38 green run-off apron: real grass between the white lines and the perimeter (world px).
 * Throw-in takers and corner kickers stand on it; LED boards and dugouts sit beyond it, in the
 * outer perimeter band. v15.1: world 1856x904 (pad 58/46 = apron 54/40 + band 4/6).
 */
export const STADIUM_RUNOFF_APRON_X_PX = 54;
export const STADIUM_RUNOFF_APRON_Y_PX = 40;
/** v12.42 goal mouth half-height (world px): the GOAL_POST_Y 0.405..0.595 mouth on the turf. */
export const STADIUM_GOAL_HALF_H_PX = Math.round(55 * PITCH_WORLD_LEGACY_SCALE);
/** v12.42 goal net depth (world px). */
export const STADIUM_GOAL_DEPTH_PX = Math.round(24 * PITCH_WORLD_LEGACY_SCALE);
/** Perimeter band beyond the apron: LED boards, dugouts and the front terrace row (world px). */
export const STADIUM_PERIMETER_BAND_X_PX = PITCH_WORLD_PAD_X - STADIUM_RUNOFF_APRON_X_PX; // 4
export const STADIUM_PERIMETER_BAND_Y_PX = PITCH_WORLD_PAD_Y - STADIUM_RUNOFF_APRON_Y_PX; // 6

/** v12.38 the run-off apron rectangle in world px (outer edge; the turf sits inside it). */
export function resolveStadiumRunoffApronRect(): { x: number; y: number; w: number; h: number } {
  return {
    x: STADIUM_PERIMETER_BAND_X_PX,
    y: STADIUM_PERIMETER_BAND_Y_PX,
    w: PITCH_WORLD_W - STADIUM_PERIMETER_BAND_X_PX * 2,
    h: PITCH_WORLD_H - STADIUM_PERIMETER_BAND_Y_PX * 2,
  };
}

export const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function sampleBayer4x4(x: number, y: number): number {
  const ix = ((Math.floor(x) % 4) + 4) % 4;
  const iy = ((Math.floor(y) % 4) + 4) % 4;
  return BAYER_4X4[iy][ix] / 16;
}

export function computeTurfWearIntensity(wx: number, wy: number): number {
  const padX = PITCH_WORLD_PAD_X;
  const padY = PITCH_WORLD_PAD_Y;
  const pw = PITCH_WORLD_TURF_W;
  const ph = PITCH_WORLD_TURF_H;
  if (wx < padX || wx > padX + pw || wy < padY || wy > padY + ph) {
    return 0;
  }

  const midX = padX + pw * 0.5;
  const midY = padY + ph * 0.5;
  const spotOffset = Math.round(pw * 0.105);

  let wear = 0;

  // Goalmouth heavy keeper wear boxes (left & right)
  // v12.42: wear radii follow the turf (1200 -> 1500px)
  const ws = PITCH_WORLD_LEGACY_SCALE;
  const goalR = 52 * ws;
  const goalInset = 18 * ws;
  const leftGoalDist = Math.hypot((wx - (padX + goalInset)) * 0.65, wy - midY);
  if (leftGoalDist < goalR) {
    wear = Math.max(wear, (1 - leftGoalDist / goalR) * 0.78);
  }
  const rightGoalDist = Math.hypot((wx - (padX + pw - goalInset)) * 0.65, wy - midY);
  if (rightGoalDist < goalR) {
    wear = Math.max(wear, (1 - rightGoalDist / goalR) * 0.78);
  }

  // Penalty spots wear
  const spotR = 24 * ws;
  const lSpotDist = Math.hypot(wx - (padX + spotOffset), wy - midY);
  if (lSpotDist < spotR) {
    wear = Math.max(wear, (1 - lSpotDist / spotR) * 0.45);
  }
  const rSpotDist = Math.hypot(wx - (padX + pw - spotOffset), wy - midY);
  if (rSpotDist < spotR) {
    wear = Math.max(wear, (1 - rSpotDist / spotR) * 0.45);
  }

  // Center circle kickoff spot wear
  const centerR = 26 * ws;
  const centerDist = Math.hypot(wx - midX, wy - midY);
  if (centerDist < centerR) {
    wear = Math.max(wear, (1 - centerDist / centerR) * 0.40);
  }

  // Top & bottom touchline linesman / winger wear tracks
  const edgeR = 12 * ws;
  const edgeDist = Math.min(wy - padY, padY + ph - wy);
  if (edgeDist < edgeR) {
    wear = Math.max(wear, (1 - edgeDist / edgeR) * 0.34);
  }

  return Math.max(0, Math.min(1, wear));
}

export interface StadiumCanvasLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): CanvasRenderingContext2D | null;
}

export interface StadiumThemeLightingProfile {
  readonly theme: PitchFinalTheme;
  readonly isNightMatch: boolean;
  readonly surroundBg: string;
  readonly apronBg: string;
  readonly stripeLight: string;
  readonly stripeDark: string;
  readonly wearDirtColor: string;
  readonly wearMidColor: string;
  readonly wearScuffColor: string;
  readonly lineColor: string;
  readonly vignetteEdgeColor: string;
  readonly floodlightPrimary: string;
  readonly floodlightSecondary: string;
  readonly floodlightAlpha: number;
  readonly ledAccentA: string;
  readonly ledAccentB: string;
}

export function resolveStadiumThemeProfile(
  theme: PitchFinalTheme,
  isBigMatch = false,
): StadiumThemeLightingProfile {
  if (theme === 'ucl_final') {
    return {
      theme,
      isNightMatch: true,
      surroundBg: '#070f20',
      apronBg: '#091b27',
      stripeLight: '#176c4a',
      stripeDark: '#12593d',
      wearDirtColor: '#2d5133',
      wearMidColor: '#214c33',
      wearScuffColor: '#19452f',
      lineColor: 'rgba(248, 250, 252, 0.80)',
      vignetteEdgeColor: '#b4c6db',
      floodlightPrimary: 'rgba(186, 230, 253, 0.24)',
      floodlightSecondary: 'rgba(251, 191, 36, 0.16)',
      floodlightAlpha: 0.92,
      ledAccentA: '#38bdf8',
      ledAccentB: '#fbbf24',
    };
  }
  if (theme === 'cup_final') {
    return {
      theme,
      isNightMatch: true,
      surroundBg: '#0b1018',
      apronBg: '#0c1f1b',
      stripeLight: '#186d48',
      stripeDark: '#135a3b',
      wearDirtColor: '#325330',
      wearMidColor: '#254e32',
      wearScuffColor: '#1c462f',
      lineColor: 'rgba(248, 250, 252, 0.78)',
      vignetteEdgeColor: '#c6d1d9',
      floodlightPrimary: 'rgba(254, 243, 199, 0.22)',
      floodlightSecondary: 'rgba(147, 197, 253, 0.16)',
      floodlightAlpha: 0.88,
      ledAccentA: '#f59e0b',
      ledAccentB: '#e2e8f0',
    };
  }
  if (isBigMatch) {
    return {
      theme,
      isNightMatch: true,
      surroundBg: '#081316',
      apronBg: '#09211c',
      stripeLight: '#196f4a',
      stripeDark: '#145c3c',
      wearDirtColor: '#30522f',
      wearMidColor: '#244e32',
      wearScuffColor: '#1b472f',
      lineColor: 'rgba(248, 250, 252, 0.76)',
      vignetteEdgeColor: '#c0cfd6',
      floodlightPrimary: 'rgba(224, 242, 254, 0.20)',
      floodlightSecondary: 'rgba(254, 240, 138, 0.13)',
      floodlightAlpha: 0.84,
      ledAccentA: '#34d399',
      ledAccentB: '#38bdf8',
    };
  }
  // v12.31.0: regular league match in warm afternoon sun (sunlit emerald turf, 42-deg sun)
  return {
    theme,
    isNightMatch: false,
    surroundBg: '#0c1a14',
    apronBg: '#2f7a35',
    stripeLight: '#449a46',
    stripeDark: '#3b8b3d',
    wearDirtColor: '#6a8a40',
    wearMidColor: '#53913f',
    wearScuffColor: '#47863a',
    lineColor: 'rgba(250, 252, 246, 0.86)',
    vignetteEdgeColor: '#e8efd8',
    floodlightPrimary: 'rgba(255, 246, 214, 0.16)',
    floodlightSecondary: 'rgba(214, 238, 255, 0.08)',
    floodlightAlpha: 0.62,
    ledAccentA: '#10b981',
    ledAccentB: '#94a3b8',
  };
}

function defaultCreateCanvas(w: number, h: number): StadiumCanvasLike | null {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h) as unknown as StadiumCanvasLike;
  }
  return null;
}

function drawPixelEllipseOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  thickness = 1,
  shouldPlot?: (px: number, py: number) => boolean,
): void {
  ctx.fillStyle = color;
  const steps = Math.max(24, Math.ceil(Math.max(rx, ry) * Math.PI * 2.5));
  const plotted = new Set<number>();
  for (let i = 0; i < steps; i += 1) {
    const theta = (i / steps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(theta) * rx);
    const py = Math.round(cy + Math.sin(theta) * ry);
    if (shouldPlot && !shouldPlot(px, py)) continue;
    const key = py * 2048 + px;
    if (plotted.has(key)) continue;
    plotted.add(key);
    ctx.fillRect(px, py, thickness, thickness);
  }
}

function drawPixelRectOutline(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  t = 2,
): void {
  ctx.fillRect(rx, ry, rw, t);
  ctx.fillRect(rx, ry + rh - t, rw, t);
  ctx.fillRect(rx, ry, t, rh);
  ctx.fillRect(rx + rw - t, ry, t, rh);
}

// ============================================================================
// 2. Prebaked 1280x624 Stadium Base & Multi-Pass Lightmap Generator
// ============================================================================

/** v12.57 how the home ground's groundstaff cut the grass (one per home club, the same every match there). */
export type StadiumMowPattern =
  | 'classic'
  | 'cross'
  | 'diamond'
  | 'wide'
  | 'checker_fine'
  | 'chevron_royal'
  | 'rings_arena';
/** The cuts a ground can have of its own. The length is the hash modulus below, so nothing is ever added here. */
export const STADIUM_MOW_PATTERNS: readonly StadiumMowPattern[] = ['classic', 'cross', 'diamond', 'wide'];
/** v14.0 the cuts earned in the mastery codex: laid only when the manager chose one, never by a club's hash. */
export const STADIUM_MASTERY_MOW_PATTERNS: readonly StadiumMowPattern[] = [
  'checker_fine',
  'chevron_royal',
  'rings_arena',
];

/** The home ground's mow pattern from its club id (a stable string hash; finals always get the cross-cut). */
export function resolveStadiumMowPattern(homeKey: string, theme: PitchFinalTheme = 'none'): StadiumMowPattern {
  if (theme !== 'none') return 'cross';
  let h = 2166136261;
  for (let i = 0; i < homeKey.length; i += 1) {
    h ^= homeKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return STADIUM_MOW_PATTERNS[h % STADIUM_MOW_PATTERNS.length];
}

/** The light-to-dark tone (0 light .. 1 dark) of the mown turf at turf-local (u, v) for a pattern. Two cuts
 * crossing give four tones (with the grain both ways lightest, against it both ways darkest). */
export function resolveStadiumMowTone(pattern: StadiumMowPattern, u: number, v: number): number {
  const stripeW = PITCH_WORLD_TURF_W / STADIUM_TURF_STRIPE_COUNT;
  if (pattern === 'classic') return Math.floor(u / stripeW) % 2;
  if (pattern === 'wide') {
    const wide = PITCH_WORLD_TURF_W / 10;
    const band = Math.floor(u / wide) % 2;
    // a narrow second pass at each band's edge (the mower's turn) - a half-tone pin line
    const inBand = u - Math.floor(u / wide) * wide;
    return inBand < 6 || inBand > wide - 6 ? 0.5 : band;
  }
  if (pattern === 'cross') {
    const a = Math.floor(u / stripeW) % 2;
    const b = Math.floor(v / (PITCH_WORLD_TURF_H / 8)) % 2;
    return a === 0 ? (b === 0 ? 0 : 0.42) : b === 0 ? 0.58 : 1;
  }
  if (pattern === 'checker_fine') {
    // v14.0 small squares; a row is one sheen period (56px) high, so every row takes the same light
    const a = Math.floor(u / 50) % 2;
    const b = Math.floor(v / 56) % 2;
    return a === b ? 0.1 : 0.7;
  }
  if (pattern === 'chevron_royal') {
    // v14.0 bands folded along the halfway line and the pitch's axis: arrowheads toward each goal
    const du = Math.abs(u - PITCH_WORLD_TURF_W / 2);
    const dv = Math.abs(v - PITCH_WORLD_TURF_H / 2);
    return Math.floor((du + dv * 0.72) / stripeW) % 2 === 0 ? 0.08 : 0.86;
  }
  if (pattern === 'rings_arena') {
    // v14.0 rings half a centre circle wide: the painted circle runs along the edge of one
    const du = (u - PITCH_WORLD_TURF_W / 2) / Math.round(PITCH_WORLD_TURF_W * 0.087);
    const dv = (v - PITCH_WORLD_TURF_H / 2) / Math.round(PITCH_WORLD_TURF_H * 0.135);
    return Math.floor(Math.sqrt(du * du + dv * dv) * 2) % 2 === 0 ? 0.08 : 0.86;
  }
  // diamond: two diagonal cuts at 45 degrees
  const period = 88;
  const d1 = Math.floor((u + v) / period) % 2;
  const d2 = Math.floor((u - v + PITCH_WORLD_TURF_H * 2) / period) % 2;
  return d1 === d2 ? (d1 === 0 ? 0 : 1) : d1 === 0 ? 0.42 : 0.58;
}

export interface StadiumBaseBakeParams {
  readonly theme: PitchFinalTheme;
  readonly homeColor?: string;
  readonly awayColor?: string;
  readonly isBigMatch?: boolean;
  /** v12.57 the home ground's mow pattern (default the classic vertical stripes) */
  readonly mowPattern?: StadiumMowPattern;
}

export interface StadiumLightmapPair {
  readonly multiplyCanvas: StadiumCanvasLike | null;
  readonly screenCanvas: StadiumCanvasLike | null;
  readonly profile: StadiumThemeLightingProfile;
}

/** Bakes a non-classic mow pattern onto the turf: each 2px row as runs of one tone (a pixel staircase on the
 * diagonals), four tones mixed between the theme's light and dark stripe colours. */
function bakeStadiumMowPattern(
  wctx: CanvasRenderingContext2D,
  pattern: StadiumMowPattern,
  light: string,
  dark: string,
): void {
  const tones = new Map<number, string>();
  const toneColor = (t: number): string => {
    let c = tones.get(t);
    if (!c) {
      c = mixHex(light, dark, t);
      tones.set(t, c);
    }
    return c;
  };
  const STEP = 2;
  for (let v = 0; v < PITCH_WORLD_TURF_H; v += STEP) {
    let runStart = 0;
    let runTone = resolveStadiumMowTone(pattern, 0, v + 1);
    for (let u = STEP; u <= PITCH_WORLD_TURF_W; u += STEP) {
      const t = u < PITCH_WORLD_TURF_W ? resolveStadiumMowTone(pattern, u + 1, v + 1) : -1;
      if (t !== runTone) {
        wctx.fillStyle = toneColor(runTone);
        wctx.fillRect(PITCH_WORLD_PAD_X + runStart, PITCH_WORLD_PAD_Y + v, u - runStart, STEP);
        runStart = u;
        runTone = t;
      }
    }
  }
}

/** Home & away dugouts sit in the top band over the boards (world px x, width) */
/** v15.1 either side of the halfway line again (they had stayed where the 1280 px world had it). */
export const STADIUM_DUGOUT_XS: readonly number[] = [PITCH_WORLD_W / 2 - 214, PITCH_WORLD_W / 2 + 156];
export const STADIUM_DUGOUT_W = 58;

export class PitchStadiumRenderer {
  private readonly createCanvas: (w: number, h: number) => StadiumCanvasLike | null;
  private baseCanvas: StadiumCanvasLike | null = null;
  private multiplyCanvas: StadiumCanvasLike | null = null;
  private screenCanvas: StadiumCanvasLike | null = null;
  private farStandCanvas: StadiumCanvasLike | null = null;
  private farStandKey = '';
  private baseKey = '';
  private lightKey = '';
  private lastProfile: StadiumThemeLightingProfile = resolveStadiumThemeProfile('none', false);

  constructor(options?: {
    createCanvas?: (w: number, h: number) => StadiumCanvasLike | null;
  }) {
    this.createCanvas = options?.createCanvas ?? defaultCreateCanvas;
  }

  public ensureBaseCanvas(params: StadiumBaseBakeParams): StadiumCanvasLike | null {
    const homeColor = params.homeColor ?? '#10b981';
    const awayColor = params.awayColor ?? '#38bdf8';
    const isBigMatch = Boolean(params.isBigMatch);
    const mowPattern = params.mowPattern ?? 'classic';
    const nextKey = `${params.theme}|${homeColor}|${awayColor}|${isBigMatch}|${mowPattern}`;

    if (this.baseCanvas && this.baseKey === nextKey) {
      return this.baseCanvas;
    }

    if (!this.baseCanvas) {
      this.baseCanvas = this.createCanvas(PITCH_WORLD_W, PITCH_WORLD_H);
    } else {
      this.baseCanvas.width = PITCH_WORLD_W;
      this.baseCanvas.height = PITCH_WORLD_H;
    }

    if (this.baseCanvas) {
      const ctx = this.baseCanvas.getContext('2d');
      if (ctx) {
        this.bakeStaticStadiumBase(ctx, {
          theme: params.theme,
          homeColor,
          awayColor,
          isBigMatch,
          mowPattern,
        });
        this.baseKey = nextKey;
      }
    }
    return this.baseCanvas;
  }

  /** v13.0 the stand past the far touchline (baked the first time the frame rises to it). */
  public ensureFarStandCanvas(params: StadiumBaseBakeParams): StadiumCanvasLike | null {
    const homeColor = params.homeColor ?? '#10b981';
    const awayColor = params.awayColor ?? '#38bdf8';
    const isBigMatch = Boolean(params.isBigMatch);
    const nextKey = `${params.theme}|${homeColor}|${awayColor}|${isBigMatch}`;
    if (this.farStandCanvas && this.farStandKey === nextKey) return this.farStandCanvas;
    this.farStandCanvas ??= this.createCanvas(PITCH_WORLD_W, FAR_STAND_H_PX);
    const ctx = this.farStandCanvas?.getContext('2d');
    if (ctx) {
      bakeFarStand(ctx, resolveStadiumThemeProfile(params.theme, isBigMatch), homeColor, awayColor);
      this.farStandKey = nextKey;
    }
    return this.farStandCanvas;
  }

  public ensureLightmapCanvases(params: {
    readonly theme: PitchFinalTheme;
    readonly isBigMatch?: boolean;
  }): StadiumLightmapPair {
    const isBigMatch = Boolean(params.isBigMatch);
    const nextKey = `${params.theme}|${isBigMatch}`;
    const profile = resolveStadiumThemeProfile(params.theme, isBigMatch);
    this.lastProfile = profile;

    if (this.multiplyCanvas && this.screenCanvas && this.lightKey === nextKey) {
      return {
        multiplyCanvas: this.multiplyCanvas,
        screenCanvas: this.screenCanvas,
        profile,
      };
    }

    if (!this.multiplyCanvas) {
      this.multiplyCanvas = this.createCanvas(PITCH_WORLD_W, PITCH_WORLD_H);
    } else {
      this.multiplyCanvas.width = PITCH_WORLD_W;
      this.multiplyCanvas.height = PITCH_WORLD_H;
    }
    if (!this.screenCanvas) {
      this.screenCanvas = this.createCanvas(PITCH_WORLD_W, PITCH_WORLD_H);
    } else {
      this.screenCanvas.width = PITCH_WORLD_W;
      this.screenCanvas.height = PITCH_WORLD_H;
    }

    if (this.multiplyCanvas) {
      const mctx = this.multiplyCanvas.getContext('2d');
      if (mctx) {
        this.bakeMultiplyLightmap(mctx, profile);
      }
    }
    if (this.screenCanvas) {
      const sctx = this.screenCanvas.getContext('2d');
      if (sctx) {
        this.bakeScreenFloodlightMap(sctx, profile);
      }
    }

    this.lightKey = nextKey;
    return {
      multiplyCanvas: this.multiplyCanvas,
      screenCanvas: this.screenCanvas,
      profile,
    };
  }

  public getLastProfile(): StadiumThemeLightingProfile {
    return this.lastProfile;
  }

  /** v12.57 whether the last lit profile is a floodlit night (the shadow pass casts four soft shadows then) */
  public isNightProfile(): boolean {
    return this.lastProfile.isNightMatch;
  }

  public dispose(): void {
    if (this.baseCanvas) {
      this.baseCanvas.width = 0;
      this.baseCanvas.height = 0;
      this.baseCanvas = null;
    }
    if (this.multiplyCanvas) {
      this.multiplyCanvas.width = 0;
      this.multiplyCanvas.height = 0;
      this.multiplyCanvas = null;
    }
    if (this.screenCanvas) {
      this.screenCanvas.width = 0;
      this.screenCanvas.height = 0;
      this.screenCanvas = null;
    }
    if (this.farStandCanvas) {
      this.farStandCanvas.width = 0;
      this.farStandCanvas.height = 0;
      this.farStandCanvas = null;
    }
    this.baseKey = '';
    this.lightKey = '';
    this.farStandKey = '';
  }

  private bakeStaticStadiumBase(
    wctx: CanvasRenderingContext2D,
    params: Required<StadiumBaseBakeParams>,
  ): void {
    const profile = resolveStadiumThemeProfile(params.theme, params.isBigMatch);
    wctx.imageSmoothingEnabled = false;

    // 1. Stadium track & dark perimeter surround
    wctx.fillStyle = profile.surroundBg;
    wctx.fillRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_H);

    // v12.38 perimeter band beyond the run-off apron (front terrace row + LED boards + dugouts)
    const bandY = STADIUM_PERIMETER_BAND_Y_PX;
    const bandX = STADIUM_PERIMETER_BAND_X_PX;
    wctx.fillStyle = '#0c121e';
    wctx.fillRect(0, 0, PITCH_WORLD_W, bandY);
    wctx.fillRect(0, PITCH_WORLD_H - bandY, PITCH_WORLD_W, bandY);

    // Deterministic front terrace row (home end on left, away end on right) peeking over the boards
    const neutralCrowd = ['#e2e8f0', '#94a3b8', '#cbd5e1', '#fbbf24', '#334155'];
    for (let cx = 6; cx < PITCH_WORLD_W - 6; cx += 5) {
      const h = ((cx * 73 + 19) >>> 0) % 13;
      if (h === 0) continue; // natural aisle gaps
      const homeBias = cx < PITCH_WORLD_W * 0.56 ? 0.55 : 0.25;
      const awayBias = cx > PITCH_WORLD_W * 0.44 ? 0.55 : 0.25;
      const teamPick = (cx * 31) % 10;
      const jacketTop =
        teamPick < Math.round(homeBias * 10)
          ? params.homeColor
          : teamPick > 9 - Math.round(awayBias * 10)
            ? params.awayColor
            : neutralCrowd[h % neutralCrowd.length];
      const jacketBot =
        (cx + 17) % 11 < 4
          ? params.awayColor
          : (cx + 17) % 11 < 7
            ? params.homeColor
            : neutralCrowd[(h + 2) % neutralCrowd.length];
      wctx.fillStyle = jacketTop;
      wctx.fillRect(cx, 0, 3, 1);
      wctx.fillStyle = '#e2bfa3';
      wctx.fillRect(cx + 1 + (cx % 2), 0, 1, 1);
      wctx.fillStyle = jacketBot;
      wctx.fillRect(cx, PITCH_WORLD_H - 1, 3, 1);
      wctx.fillStyle = '#d4a37f';
      wctx.fillRect(cx + 1 + ((cx + 1) % 2), PITCH_WORLD_H - 1, 1, 1);
    }

    // 2. Run-off apron: real grass from the white lines out to the boards, the mow stripes running on
    const apron = resolveStadiumRunoffApronRect();
    const runoffLight = mixHex(profile.stripeLight, profile.surroundBg, 0.14);
    const runoffDark = mixHex(profile.stripeDark, profile.surroundBg, 0.14);
    wctx.fillStyle = runoffDark;
    wctx.fillRect(apron.x, apron.y, apron.w, apron.h);
    const apronStripeW = PITCH_WORLD_TURF_W / STADIUM_TURF_STRIPE_COUNT;
    for (let i = 0; i < STADIUM_TURF_STRIPE_COUNT; i += 2) {
      wctx.fillStyle = runoffLight;
      wctx.fillRect(PITCH_WORLD_PAD_X + i * apronStripeW, apron.y, apronStripeW, STADIUM_RUNOFF_APRON_Y_PX);
      wctx.fillRect(
        PITCH_WORLD_PAD_X + i * apronStripeW,
        PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H,
        apronStripeW,
        STADIUM_RUNOFF_APRON_Y_PX,
      );
    }
    // Board-side kerb of the apron (1px darker grass edge)
    wctx.fillStyle = mixHex(runoffDark, profile.apronBg, 0.5);
    wctx.fillRect(apron.x, apron.y, apron.w, 1);
    wctx.fillRect(apron.x, apron.y + apron.h - 1, apron.w, 1);
    wctx.fillRect(apron.x, apron.y, 1, apron.h);
    wctx.fillRect(apron.x + apron.w - 1, apron.y, 1, apron.h);

    // 3. Top & bottom LED advertising boards (in the band, beyond the apron) + 1px glow on the grass
    const ledColors = [
      profile.ledAccentA,
      params.homeColor,
      profile.ledAccentB,
      params.awayColor,
    ];
    const dugoutXs = STADIUM_DUGOUT_XS;
    const dugoutW = STADIUM_DUGOUT_W;
    for (let sx = 52; sx < PITCH_WORLD_W - 52; sx += 76) {
      const col = ledColors[((sx - 52) / 76) % ledColors.length];
      const boardW = Math.min(68, PITCH_WORLD_W - 52 - sx);
      if (boardW < 18) break;

      // Top board (the dugouts are drawn over it afterwards)
      wctx.fillStyle = '#090d16';
      wctx.fillRect(sx - 1, 1, boardW + 2, bandY - 1);
      wctx.fillStyle = mixHex('#0e1726', col, 0.46);
      wctx.fillRect(sx, 2, boardW, bandY - 3);
      wctx.fillStyle = hexToRgba(col, 0.78);
      wctx.fillRect(sx + 2, 2, boardW - 4, 1);
      wctx.fillStyle = '#f8fafc';
      wctx.fillRect(sx + 4, 3, 6, 1);
      wctx.fillStyle = hexToRgba(col, 0.52);
      wctx.fillRect(sx + 14, 3, Math.max(4, boardW - 20), 1);
      wctx.fillStyle = hexToRgba(col, 0.12);
      wctx.fillRect(sx, bandY, boardW, 1);

      // Bottom board
      wctx.fillStyle = '#090d16';
      wctx.fillRect(sx - 1, PITCH_WORLD_H - bandY, boardW + 2, bandY - 1);
      wctx.fillStyle = mixHex('#0e1726', col, 0.44);
      wctx.fillRect(sx, PITCH_WORLD_H - bandY + 1, boardW, bandY - 3);
      wctx.fillStyle = hexToRgba(col, 0.74);
      wctx.fillRect(sx + 2, PITCH_WORLD_H - bandY + 1, boardW - 4, 1);
      wctx.fillStyle = '#f8fafc';
      wctx.fillRect(sx + 4, PITCH_WORLD_H - bandY + 2, 6, 1);
      wctx.fillStyle = hexToRgba(col, 0.48);
      wctx.fillRect(sx + 14, PITCH_WORLD_H - bandY + 2, Math.max(4, boardW - 20), 1);
      wctx.fillStyle = hexToRgba(col, 0.12);
      wctx.fillRect(sx, PITCH_WORLD_H - bandY - 1, boardW, 1);
    }
    // End boards behind the goals (thin side band)
    for (let sy = 52; sy < PITCH_WORLD_H - 52; sy += 64) {
      const col = ledColors[((sy - 52) / 64) % ledColors.length];
      const boardH = Math.min(56, PITCH_WORLD_H - 52 - sy);
      if (boardH < 16) break;
      for (const bx of [0, PITCH_WORLD_W - bandX]) {
        wctx.fillStyle = '#090d16';
        wctx.fillRect(bx, sy - 1, bandX, boardH + 2);
        wctx.fillStyle = mixHex('#0e1726', col, 0.44);
        wctx.fillRect(bx + 1, sy, bandX - 2, boardH);
      }
    }

    // Home & Away dugouts in the band (canopy + seated subs); technical area marked on the apron
    const drawDugout = (dx: number, teamColor: string, managerOnRight: boolean) => {
      wctx.fillStyle = '#141016';
      wctx.fillRect(dx, 0, dugoutW, bandY);
      wctx.fillStyle = '#1e293b';
      wctx.fillRect(dx + 1, 1, dugoutW - 2, bandY - 2);
      wctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
      wctx.fillRect(dx + 2, 1, dugoutW - 4, 1);
      wctx.fillStyle = '#64748b';
      wctx.fillRect(dx + 19, 1, 1, bandY - 2);
      wctx.fillRect(dx + 38, 1, 1, bandY - 2);
      // 4 seated substitutes (team bibs + heads)
      for (let seat = 0; seat < 4; seat += 1) {
        const sxSub = dx + 6 + seat * 12;
        wctx.fillStyle = seat % 2 === 0 ? '#f1c27d' : '#8d5524';
        wctx.fillRect(sxSub + 2, 2, 2, 1);
        wctx.fillStyle = seat === 2 ? '#e2e8f0' : teamColor;
        wctx.fillRect(sxSub, 3, 6, 2);
      }
      // Canopy shadow on the apron grass (42-deg sun)
      wctx.fillStyle = 'rgba(4, 9, 8, 0.30)';
      wctx.fillRect(dx + 3, bandY, dugoutW, 2);
      // Water bottle carrier at the apron edge
      const trayX = managerOnRight ? dx - 7 : dx + dugoutW + 2;
      wctx.fillStyle = '#0f172a';
      wctx.fillRect(trayX, bandY + 1, 5, 3);
      wctx.fillStyle = '#38bdf8';
      wctx.fillRect(trayX + 1, bandY, 1, 1);
      wctx.fillRect(trayX + 3, bandY, 1, 1);
      // Manager standing in his technical area on the apron
      const mgrX = managerOnRight ? dx + dugoutW + 5 : dx - 9;
      wctx.fillStyle = 'rgba(4, 9, 8, 0.45)';
      wctx.fillRect(mgrX + 1, bandY + 8, 6, 2);
      wctx.fillStyle = '#0f172a';
      wctx.fillRect(mgrX, bandY + 3, 4, 5);
      wctx.fillStyle = teamColor;
      wctx.fillRect(mgrX + 1, bandY + 4, 2, 1);
      wctx.fillStyle = '#e2bfa3';
      wctx.fillRect(mgrX + 1, bandY + 1, 2, 2);
      // Dashed technical area boundary on the grass
      wctx.fillStyle = 'rgba(248, 250, 252, 0.40)';
      for (let tx = dx - 12; tx <= dx + dugoutW + 10; tx += 6) {
        wctx.fillRect(tx, bandY + 12, 3, 1);
      }
      for (let ty = bandY + 1; ty < bandY + 12; ty += 4) {
        wctx.fillRect(dx - 12, ty, 1, 2);
        wctx.fillRect(dx + dugoutW + 12, ty, 1, 2);
      }
    };
    drawDugout(dugoutXs[0], params.homeColor, true);
    drawDugout(dugoutXs[1], params.awayColor, false);

    // Midline broadcast TV camera & operator on the apron, against the boards
    const tvX = PITCH_WORLD_W / 2 - 6;
    wctx.fillStyle = '#0f172a';
    wctx.fillRect(tvX, bandY + 1, 5, 5);
    wctx.fillStyle = '#94a3b8';
    wctx.fillRect(tvX + 1, bandY + 2, 4, 2);
    wctx.fillStyle = '#38bdf8';
    wctx.fillRect(tvX + 4, bandY + 2, 1, 1);
    wctx.fillStyle = '#1e293b';
    wctx.fillRect(tvX - 1, bandY + 6, 2, 2);
    wctx.fillRect(tvX + 4, bandY + 6, 2, 2);

    // Corner high-vis stewards in the band & spare match balls against the boards
    for (const stX of [24, PITCH_WORLD_W - 28]) {
      wctx.fillStyle = '#facc15';
      wctx.fillRect(stX, 2, 4, bandY - 2);
      wctx.fillStyle = '#0f172a';
      wctx.fillRect(stX + 1, 0, 2, 2);
      wctx.fillStyle = '#facc15';
      wctx.fillRect(stX, PITCH_WORLD_H - bandY, 4, bandY - 2);
      wctx.fillStyle = '#0f172a';
      wctx.fillRect(stX + 1, PITCH_WORLD_H - 2, 2, 2);
    }
    for (const [bx, by] of [
      [58, bandY + 1],
      [PITCH_WORLD_W - 62, bandY + 1],
      [68, PITCH_WORLD_H - bandY - 4],
      [PITCH_WORLD_W - 72, PITCH_WORLD_H - bandY - 4],
    ]) {
      wctx.fillStyle = '#141016';
      wctx.fillRect(bx - 1, by - 1, 5, 5);
      wctx.fillStyle = '#f8fafc';
      wctx.fillRect(bx, by, 3, 3);
      wctx.fillStyle = '#334155';
      wctx.fillRect(bx + 1, by + 1, 1, 1);
    }

    // 4. 16 Mowed Vertical Turf Stripes + 1px Blend Seams + Cross-Mow Sheen
    // (v12.57: or the home ground's own cut - cross-cut, diamonds or wide bands - baked row by row in 2px runs)
    const stripeW = PITCH_WORLD_TURF_W / STADIUM_TURF_STRIPE_COUNT; // 75
    const seamBlendHex = mixHex(profile.stripeLight, profile.stripeDark, 0.5);
    if (params.mowPattern !== 'classic') {
      bakeStadiumMowPattern(wctx, params.mowPattern, profile.stripeLight, profile.stripeDark);
    }
    for (let i = 0; params.mowPattern === 'classic' && i < STADIUM_TURF_STRIPE_COUNT; i += 1) {
      wctx.fillStyle = i % 2 === 0 ? profile.stripeLight : profile.stripeDark;
      wctx.fillRect(
        PITCH_WORLD_PAD_X + i * stripeW,
        PITCH_WORLD_PAD_Y,
        stripeW,
        PITCH_WORLD_TURF_H,
      );
      if (i > 0) {
        wctx.fillStyle = seamBlendHex;
        wctx.fillRect(
          PITCH_WORLD_PAD_X + i * stripeW,
          PITCH_WORLD_PAD_Y,
          1,
          PITCH_WORLD_TURF_H,
        );
      }
    }

    // Horizontal cross-mow broadcast sheen bands every 28px
    for (let my = PITCH_WORLD_PAD_Y; my < PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H; my += 56) {
      wctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
      wctx.fillRect(
        PITCH_WORLD_PAD_X,
        my,
        PITCH_WORLD_TURF_W,
        Math.min(28, PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H - my),
      );
    }

    // 5. 3-Tone Bayer 4x4 Ordered Dithering Turf Wear (goalmouths, spots, touchlines)
    const xStart = PITCH_WORLD_PAD_X;
    const yStart = PITCH_WORLD_PAD_Y;
    const xEnd = PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W;
    const yEnd = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H;
    // v15.1 only the rows that can be worn: along the touchlines and across the goalmouths, spots and centre
    const wornRows = 52 * PITCH_WORLD_LEGACY_SCALE;
    const wornEdge = 12 * PITCH_WORLD_LEGACY_SCALE;
    for (let wy = yStart; wy < yEnd; wy += 2) {
      if (Math.abs(wy - (yStart + yEnd) / 2) >= wornRows && Math.min(wy - yStart, yEnd - wy) >= wornEdge) continue;
      for (let wx = xStart; wx < xEnd; wx += 2) {
        const wear = computeTurfWearIntensity(wx, wy);
        if (wear <= 0.08) continue;
        const threshold = sampleBayer4x4(wx / 2, wy / 2);
        if (wear > threshold * 0.92 + 0.14) {
          wctx.fillStyle =
            wear > 0.50
              ? profile.wearDirtColor
              : wear > 0.28
                ? profile.wearMidColor
                : profile.wearScuffColor;
          wctx.fillRect(wx, wy, 2, 2);
        }
      }
    }

    // 6. Subtle deterministic grass blade pixel texture + chalk speckles
    for (let y = yStart + 4; y < yEnd - 3; y += 9) {
      for (let x = xStart + 6; x < xEnd - 4; x += 11) {
        const h = ((x * 37 + y * 17) >>> 0) % 9;
        if (h < 3) {
          wctx.fillStyle =
            h === 0
              ? 'rgba(255, 250, 210, 0.08)'
              : h === 1
                ? 'rgba(8, 22, 16, 0.16)'
                : 'rgba(74, 222, 128, 0.07)';
          wctx.fillRect(x + h * 2, y + (h % 2), h === 0 ? 2 : 1, 1);
        }
      }
    }

    // Chalk dust micro-speckles near high-wear FIFA penalty box/center lines
    for (let sx = xStart + 8; sx < xEnd - 8; sx += 18) {
      const syTop = yStart + ((sx * 13) % 3);
      const syBot = yEnd - 2 - ((sx * 7) % 3);
      wctx.fillStyle = 'rgba(248, 250, 252, 0.22)';
      wctx.fillRect(sx, syTop, 1, 1);
      wctx.fillRect(sx + 4, syBot, 1, 1);
    }

    // 7. Faint pixel tactical third & half-space reference guides
    wctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    for (const tx of [1 / 3, 2 / 3]) {
      const lx = Math.round(xStart + PITCH_WORLD_TURF_W * tx);
      for (let py = yStart + 4; py < yEnd - 4; py += 10) {
        wctx.fillRect(lx, py, 1, 4);
      }
    }
    for (const ty of [0.22, 0.78]) {
      const ly = Math.round(yStart + PITCH_WORLD_TURF_H * ty);
      for (let px = xStart + 4; px < xEnd - 4; px += 10) {
        wctx.fillRect(px, ly, 4, 1);
      }
    }

    // 8. Crisp FIFA 105x68m Proportional Lines (2px chalk + dark turf contrast rim)
    const midX = xStart + PITCH_WORLD_TURF_W / 2;
    const midY = yStart + PITCH_WORLD_TURF_H / 2;

    wctx.fillStyle = 'rgba(8, 22, 16, 0.24)';
    drawPixelRectOutline(wctx, xStart - 1, yStart - 1, PITCH_WORLD_TURF_W + 2, PITCH_WORLD_TURF_H + 2, 1);

    wctx.fillStyle = profile.lineColor;
    drawPixelRectOutline(wctx, xStart, yStart, PITCH_WORLD_TURF_W, PITCH_WORLD_TURF_H, 2);
    wctx.fillRect(midX - 1, yStart, 2, PITCH_WORLD_TURF_H);

    // 2.5D elliptical center circle (9.15m radius projected on 1200x560 turf)
    const centerRx = Math.round(PITCH_WORLD_TURF_W * 0.087); // 104
    const centerRy = Math.round(PITCH_WORLD_TURF_H * 0.135); // 76
    drawPixelEllipseOutline(wctx, midX, midY, centerRx, centerRy, profile.lineColor, 2);
    if (params.theme !== 'none') {
      drawPixelEllipseOutline(
        wctx,
        midX,
        midY,
        centerRx - 4,
        centerRy - 3,
        params.theme === 'ucl_final'
          ? 'rgba(251, 191, 36, 0.44)'
          : 'rgba(245, 158, 11, 0.36)',
        1,
      );
    }
    wctx.fillStyle = '#0a2b1d';
    wctx.fillRect(midX - 3, midY - 3, 6, 6);
    wctx.fillStyle = '#f8fafc';
    wctx.fillRect(midX - 2, midY - 2, 4, 4);

    // Penalty boxes (16.5/105, 40.3/68) & 6-yard boxes (5.5/105, 18.3/68)
    const penW = Math.round(PITCH_WORLD_TURF_W * 0.157); // 188
    const penH = Math.round(PITCH_WORLD_TURF_H * 0.593); // 332
    const sixW = Math.round(PITCH_WORLD_TURF_W * 0.052); // 62
    const sixH = Math.round(PITCH_WORLD_TURF_H * 0.269); // 151
    const spotOffset = Math.round(PITCH_WORLD_TURF_W * 0.105); // 126
    const leftPenX = xStart;
    const rightPenX = xEnd - penW;
    const penTop = midY - Math.floor(penH / 2);
    const sixTop = midY - Math.floor(sixH / 2);

    wctx.fillStyle = profile.lineColor;
    drawPixelRectOutline(wctx, leftPenX, penTop, penW, penH, 2);
    drawPixelRectOutline(wctx, leftPenX, sixTop, sixW, sixH, 2);
    drawPixelRectOutline(wctx, rightPenX, penTop, penW, penH, 2);
    drawPixelRectOutline(wctx, xEnd - sixW, sixTop, sixW, sixH, 2);

    // Penalty spots & matched 2.5D elliptical D-arcs
    const leftSpotX = xStart + spotOffset;
    const rightSpotX = xEnd - spotOffset;
    wctx.fillStyle = '#0a2b1d';
    wctx.fillRect(leftSpotX - 3, midY - 3, 6, 6);
    wctx.fillRect(rightSpotX - 3, midY - 3, 6, 6);
    wctx.fillStyle = '#f8fafc';
    wctx.fillRect(leftSpotX - 2, midY - 2, 4, 4);
    wctx.fillRect(rightSpotX - 2, midY - 2, 4, 4);
    drawPixelEllipseOutline(
      wctx,
      leftSpotX,
      midY,
      centerRx,
      centerRy,
      profile.lineColor,
      2,
      (px) => px >= leftPenX + penW,
    );
    drawPixelEllipseOutline(
      wctx,
      rightSpotX,
      midY,
      centerRx,
      centerRy,
      profile.lineColor,
      2,
      (px) => px <= rightPenX,
    );

    // Elliptical corner arcs
    const cornerRx = 14;
    const cornerRy = 10;
    const x1 = xEnd - 1;
    const y1 = yEnd - 1;
    drawPixelEllipseOutline(
      wctx,
      xStart,
      yStart,
      cornerRx,
      cornerRy,
      profile.lineColor,
      2,
      (px, py) => px >= xStart && py >= yStart,
    );
    drawPixelEllipseOutline(
      wctx,
      x1,
      yStart,
      cornerRx,
      cornerRy,
      profile.lineColor,
      2,
      (px, py) => px <= x1 && py >= yStart,
    );
    drawPixelEllipseOutline(
      wctx,
      xStart,
      y1,
      cornerRx,
      cornerRy,
      profile.lineColor,
      2,
      (px, py) => px >= xStart && py <= y1,
    );
    drawPixelEllipseOutline(
      wctx,
      x1,
      y1,
      cornerRx,
      cornerRy,
      profile.lineColor,
      2,
      (px, py) => px <= x1 && py <= y1,
    );

    // 9. Wind-swept pixel corner flags with 42° shadow & base pennant
    const corners: ReadonlyArray<[number, number]> = [
      [xStart, yStart],
      [x1, yStart],
      [xStart, y1],
      [x1, y1],
    ];
    for (const [cxFlag, cyFlag] of corners) {
      wctx.fillStyle = 'rgba(6, 14, 10, 0.36)';
      wctx.fillRect(cxFlag + 1, cyFlag, 7, 2);
      wctx.fillStyle = '#141016';
      wctx.fillRect(cxFlag - 1, cyFlag - 9, 3, 10);
      wctx.fillStyle = '#f8fafc';
      wctx.fillRect(cxFlag, cyFlag - 8, 1, 8);
      wctx.fillStyle = params.theme !== 'none' ? '#fbbf24' : '#ef4444';
      wctx.fillRect(cxFlag + 1, cyFlag - 8, 5, 2);
      wctx.fillStyle = params.theme !== 'none' ? '#f59e0b' : '#f97316';
      wctx.fillRect(cxFlag + 2, cyFlag - 6, 4, 1);
    }

    // 10. Championship final restrained gold corner brackets
    if (params.theme !== 'none') {
      const bracketLen = 18;
      const inset = 6;
      wctx.fillStyle =
        params.theme === 'ucl_final'
          ? 'rgba(251, 191, 36, 0.74)'
          : 'rgba(245, 158, 11, 0.68)';
      wctx.fillRect(inset, inset, bracketLen, 2);
      wctx.fillRect(inset, inset, 2, bracketLen);
      wctx.fillRect(PITCH_WORLD_W - inset - bracketLen, inset, bracketLen, 2);
      wctx.fillRect(PITCH_WORLD_W - inset - 2, inset, 2, bracketLen);
      wctx.fillRect(inset, PITCH_WORLD_H - inset - 2, bracketLen, 2);
      wctx.fillRect(inset, PITCH_WORLD_H - inset - bracketLen, 2, bracketLen);
      wctx.fillRect(
        PITCH_WORLD_W - inset - bracketLen,
        PITCH_WORLD_H - inset - 2,
        bracketLen,
        2,
      );
      wctx.fillRect(
        PITCH_WORLD_W - inset - 2,
        PITCH_WORLD_H - inset - bracketLen,
        2,
        bracketLen,
      );
    }
  }

  private bakeMultiplyLightmap(
    mctx: CanvasRenderingContext2D,
    profile: StadiumThemeLightingProfile,
  ): void {
    mctx.imageSmoothingEnabled = false;
    mctx.fillStyle = '#ffffff';
    mctx.fillRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_H);

    // Gentler stand-shadow edge falloff so vivid emerald turf pops clearly
    const cx = PITCH_WORLD_W * 0.5;
    const cy = PITCH_WORLD_H * 0.5;
    const grad = mctx.createRadialGradient(
      cx,
      cy,
      PITCH_WORLD_TURF_H * 0.46,
      cx,
      cy,
      PITCH_WORLD_W * 0.68,
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.74, mixHex('#ffffff', profile.vignetteEdgeColor, 0.30));
    grad.addColorStop(1, profile.vignetteEdgeColor);
    mctx.fillStyle = grad;
    mctx.fillRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_H);

    // Subtle upper stand roof shadow band along top apron
    const topBand = mctx.createLinearGradient(0, 0, 0, PITCH_WORLD_PAD_Y + 32);
    topBand.addColorStop(0, mixHex('#ffffff', profile.vignetteEdgeColor, 0.45));
    topBand.addColorStop(1, 'rgba(255, 255, 255, 0)');
    mctx.fillStyle = topBand;
    mctx.fillRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_PAD_Y + 32);
  }

  private bakeScreenFloodlightMap(
    sctx: CanvasRenderingContext2D,
    profile: StadiumThemeLightingProfile,
  ): void {
    sctx.imageSmoothingEnabled = false;
    sctx.clearRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_H);

    const drawFloodBeam = (
      sx: number,
      sy: number,
      legacyTx: number,
      legacyTy: number,
      legacyWidthSpread: number,
      color: string,
    ) => {
      // v12.42: beam targets were authored for the 1280x624 world; scale them with the 1.25x world
      const tx = legacyTx * PITCH_WORLD_LEGACY_SCALE;
      const ty = legacyTy * PITCH_WORLD_LEGACY_SCALE;
      const widthSpread = legacyWidthSpread * PITCH_WORLD_LEGACY_SCALE;
      sctx.save();
      const grad = sctx.createLinearGradient(sx, sy, tx, ty);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sctx.fillStyle = grad;

      const ang = Math.atan2(ty - sy, tx - sx);
      const px = -Math.sin(ang);
      const py = Math.cos(ang);
      sctx.beginPath();
      sctx.moveTo(sx + px * 16, sy + py * 16);
      sctx.lineTo(tx + px * widthSpread, ty + py * widthSpread);
      sctx.lineTo(tx - px * widthSpread, ty - py * widthSpread);
      sctx.lineTo(sx - px * 16, sy - py * 16);
      sctx.closePath();
      sctx.fill();
      sctx.restore();
    };

    sctx.globalAlpha = profile.floodlightAlpha;
    if (profile.isNightMatch) {
      // 4 Stadium Floodlight Towers sweeping across pitch
      drawFloodBeam(0, 0, 560, 320, 175, profile.floodlightPrimary);
      drawFloodBeam(PITCH_WORLD_W, 0, 720, 320, 175, profile.floodlightSecondary);
      drawFloodBeam(0, PITCH_WORLD_H, 540, 310, 165, profile.floodlightSecondary);
      drawFloodBeam(
        PITCH_WORLD_W,
        PITCH_WORLD_H,
        740,
        310,
        165,
        profile.floodlightPrimary,
      );
    } else {
      // 42° warm top-left sunlight shaft + subtle sky bounce fill
      drawFloodBeam(0, 0, 780, 440, 260, profile.floodlightPrimary);
      drawFloodBeam(PITCH_WORLD_W, 0, 820, 340, 180, profile.floodlightSecondary);
    }

    // Subtle center pitch illumination pool
    const centerGlow = sctx.createRadialGradient(
      PITCH_WORLD_W * 0.5,
      PITCH_WORLD_H * 0.5,
      40,
      PITCH_WORLD_W * 0.5,
      PITCH_WORLD_H * 0.5,
      PITCH_WORLD_TURF_W * 0.44,
    );
    centerGlow.addColorStop(0, profile.isNightMatch ? 'rgba(226, 232, 240, 0.08)' : 'rgba(255, 251, 224, 0.07)');
    centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = centerGlow;
    sctx.fillRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_H);
    sctx.globalAlpha = 1;
  }
}

// ============================================================================
// 3. World-Pass 42° Directional Cast Shadows & Contact AO
// ============================================================================

export interface StadiumShadowPlayerInput {
  readonly nx: number;
  readonly ny: number;
  readonly heightTier: PlayerHeightTier;
  readonly spriteAction: PitchSpriteAction;
  readonly facingRight: boolean;
  /** v12.78 a keeper's dive along his line (-1 / +1): his shadow lies along it too */
  readonly diveSide?: number;
  /** v13.0 how high (sprite px) his boots are off the turf in the frame he is drawn in; absent: told by the action. */
  readonly liftPx?: number;
  /** v13.0 screen px the figure is set off its spot by the foot lock: the shadow stays under the boots. */
  readonly shiftX?: number;
  readonly shiftY?: number;
}

/** v13.0 boots this high (sprite px) count as off the turf: a jump, not a running stride. */
export const STADIUM_SHADOW_AIR_LIFT_PX = 3;

export interface StadiumShadowPassParams {
  readonly players: readonly StadiumShadowPlayerInput[];
  readonly ball: { readonly nx: number; readonly ny: number; readonly bz: number };
  readonly spriteScale: number;
  readonly speedMult: 1 | 2 | 4;
  /** v12.57 a floodlit night: four soft shadows in an X from the corner towers instead of the one sun shadow */
  readonly floodlightShadows?: boolean;
}

/** v12.57 the four corner floodlight towers' shadow directions (screen x/y signs) and their share of darkness */
export const STADIUM_FLOODLIGHT_SHADOW_DIRS: readonly { sx: number; sy: number; alpha: number; len: number }[] = [
  { sx: 1, sy: 1, alpha: 0.15, len: 0.9 },
  { sx: -1, sy: 1, alpha: 0.13, len: 0.9 },
  { sx: 1, sy: -1, alpha: 0.09, len: 0.62 },
  { sx: -1, sy: -1, alpha: 0.08, len: 0.62 },
];

export function drawStadiumWorldShadows(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  params: StadiumShadowPassParams,
): void {
  const { players, ball, spriteScale, speedMult } = params;
  const floodlit = Boolean(params.floodlightShadows) && speedMult !== 4;
  ctx.save();

  // 1) (v12.57 the goal frame casts its own shadow in drawPixelGoalsBackLayer)

  // 2) Player Contact AO + 42° Directional Cast Shadows
  for (let i = 0; i < players.length; i += 1) {
    const pl = players[i];
    const sp = proj.pitchToScreen(pl.nx, pl.ny);
    const fx = Math.round(sp.x + (pl.shiftX ?? 0));
    const fy = Math.round(sp.y + (pl.shiftY ?? 0));
    const lift = pl.liftPx;
    const listedAirborne =
      V13_AIRBORNE_BODIES.has(pl.spriteAction) ||
      pl.spriteAction === 'header_jump' ||
      pl.spriteAction === 'gk_dive' ||
      pl.spriteAction === 'gk_dive_catch' ||
      pl.spriteAction === 'knockdown_header' ||
      // v12.85 the library's headers and the keeper's leaps off the ground
      pl.spriteAction === 'shot_header_downward' ||
      pl.spriteAction === 'shot_glancing_header' ||
      pl.spriteAction === 'clearance_header_power' ||
      pl.spriteAction === 'gk_starfish_jump' ||
      pl.spriteAction === 'gk_fingertip_post' ||
      pl.spriteAction === 'gk_double_punch';
    // the frame he is drawn in knows better than the name of the pose: the shadow parts as he leaves the turf
    const isAirborne = lift !== undefined ? lift >= STADIUM_SHADOW_AIR_LIFT_PX : listedAirborne;
    const rise = lift !== undefined ? Math.min(1, Math.max(0, lift) / 18) : 0;
    const isSlide =
      !isAirborne &&
      (pl.spriteAction === 'slide_tackle' ||
        pl.spriteAction === 'shot_stretch_slide_finish' ||
        V13_GROUNDED_SLIDE_BODIES.has(pl.spriteAction));
    // v12.78 the keeper laid out along his goal line: the shadow runs up / down the screen with him
    const alongLine =
      Boolean(pl.diveSide) &&
      (pl.spriteAction === 'gk_dive' ||
        pl.spriteAction === 'gk_dive_catch' ||
        pl.spriteAction === 'gk_fingertip_post' ||
        pl.spriteAction === 'gk_strong_parry' ||
        V13_ALONG_LINE_BODIES.has(pl.spriteAction));

    // Tight ground contact AO directly under boots
    const aoRx = Math.max(
      4,
      Math.round((isSlide ? 12.5 : isAirborne ? 6.2 : 7.8) * (1 - rise * 0.34) * spriteScale),
    );
    const aoRy = Math.max(2, Math.round(aoRx * 0.36));
    ctx.fillStyle = isAirborne ? 'rgba(8, 16, 12, 0.24)' : 'rgba(8, 16, 12, 0.42)';
    ctx.beginPath();
    if (alongLine) {
      ctx.ellipse(fx, fy + Math.round(1 * spriteScale), Math.max(2, Math.round(aoRx * 0.55)), Math.round(aoRx * 1.6), 0, 0, Math.PI * 2);
    } else {
      ctx.ellipse(fx, fy + Math.round(1 * spriteScale), aoRx, aoRy, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    // Directional 42° cast shadow projected toward lower-right (+DX, +DY)
    if (speedMult !== 4) {
      const tierMult = pl.heightTier === 'L' ? 1.12 : pl.heightTier === 'S' ? 0.90 : 1.0;
      const castLen = (isSlide ? 13 : isAirborne ? 14 : 15.5) * tierMult * spriteScale;
      const castOffX = Math.round(
        castLen * STADIUM_SHADOW_CAST_DX * (isAirborne && lift === undefined ? 1.15 : 0.72) +
          (lift ?? 0) * spriteScale * STADIUM_SHADOW_CAST_DX * 1.4,
      );
      const castOffY = Math.round(
        castLen * STADIUM_SHADOW_CAST_DY * (isAirborne && lift === undefined ? 1.15 : 0.72) +
          (lift ?? 0) * spriteScale * STADIUM_SHADOW_CAST_DY * 1.4,
      );
      const bodyRx = Math.max(
        5,
        Math.round((isSlide ? 15 : 9.5) * (1 - rise * 0.28) * tierMult * spriteScale),
      );
      const bodyRy = Math.max(2.5, Math.round(bodyRx * 0.40));
      const tiltRad = isSlide ? (pl.facingRight ? 0.14 : -0.14) : 0.26;
      if (floodlit) {
        // under the floodlights: a soft X of four shadows (the near towers' a little darker and longer)
        for (const d of STADIUM_FLOODLIGHT_SHADOW_DIRS) {
          ctx.fillStyle = `rgba(8, 18, 14, ${(isAirborne ? d.alpha * 0.6 : d.alpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(
            fx + Math.round(Math.abs(castOffX) * d.sx * d.len),
            fy + Math.round(Math.abs(castOffY) * d.sy * d.len),
            Math.max(4, Math.round(bodyRx * (0.55 + 0.4 * d.len))),
            bodyRy,
            isSlide ? tiltRad : 0.26 * d.sx * d.sy,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      } else {
        ctx.fillStyle = isAirborne ? 'rgba(8, 18, 14, 0.14)' : 'rgba(8, 18, 14, 0.24)';
        ctx.beginPath();
        ctx.ellipse(
          fx + castOffX,
          fy + castOffY,
          bodyRx,
          bodyRy,
          tiltRad,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }

  // 3) 2.5D Height-Coupled Ball Contact AO + Z-Offset Directional Shadow
  const bp = proj.pitchToScreen(ball.nx, ball.ny);
  const bz = Math.max(0, ball.bz);
  if (bz <= PITCH_BALL_SHADOW_SPLIT_Z) {
    // v12.39 on the turf: a tight contact AO exactly under the ball's bottom pixel (0px offset), so the
    // ball sits on the grass like the players' boots; between 0.015 and 0.02 it starts to soften
    const t = bz <= PITCH_BALL_GROUND_Z ? 0 : (bz - PITCH_BALL_GROUND_Z) / (PITCH_BALL_SHADOW_SPLIT_Z - PITCH_BALL_GROUND_Z);
    const aoRx = Math.max(2.5, Math.round((4.6 + t * 0.6) * proj.pixelScale));
    const aoRy = Math.max(1.2, Math.round(aoRx * 0.34));
    ctx.fillStyle = PITCH_BALL_CONTACT_AO;
    ctx.beginPath();
    ctx.ellipse(Math.round(bp.x), Math.round(bp.y), aoRx, aoRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  // v12.57 the shadow slides with the ball's drawn lift (26 / 28 of it, as before)
  const shiftPx = resolvePitchBallLiftPx(bz) * (26 / 28) * proj.pixelScale;
  const ballShadowX = Math.round(bp.x + shiftPx * STADIUM_SHADOW_CAST_DX);
  const ballShadowY = Math.round(
    bp.y + 2.5 * proj.pixelScale + shiftPx * STADIUM_SHADOW_CAST_DY,
  );
  const shadowRx = Math.max(2.5, Math.round((5.4 - bz * 1.6) * proj.pixelScale));
  const shadowRy = Math.max(1.4, Math.round(shadowRx * 0.45));
  ctx.fillStyle = `rgba(8, 16, 12, ${Math.max(0.12, 0.42 - bz * 0.20).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(ballShadowX, ballShadowY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ============================================================================
// 4. Live Stadium Details (Corner Flag 2f Flutter & Crowd Camera Flashes, 4x Skip)
// ============================================================================

export interface StadiumLiveDetailsParams {
  readonly simTime: number;
  readonly theme: PitchFinalTheme;
  readonly speedMult: 1 | 2 | 4;
  /** 0..1 crowd excitement (goal 1.0, super save ~0.8, big chance ~0.6), decays in the caller */
  readonly crowdExcitement?: number;
  /** v12.85 the kit colours and match tier the base was baked with (the LED boards rotate those panels) */
  readonly homeColor?: string;
  readonly awayColor?: string;
  readonly isBigMatch?: boolean;
  /** v12.85 a goal on the boards: the scoring side's colour and seconds since the goal (null: none) */
  readonly goalBoard?: { readonly color: string; readonly age: number } | null;
}

/** v12.85 the top & bottom LED boards move on one campaign slot every 8 s (a 0.4 s wipe from the left) */
export const LED_ROTATE_SEC = 8;
export const LED_WIPE_SEC = 0.4;
/** v12.85 how long the boards show the scoring side's colour after a goal */
export const LED_GOAL_BOARD_SEC = 6;
const LED_BOARD_X0 = 52;
const LED_BOARD_PITCH = 76;
const LED_PANEL_COUNT = 4;

/** Campaign slot (0..3; 0 = the baked boards) and wipe progress (0..1, 1 = settled) at simTime */
export function resolveLedRotation(simTime: number): { step: number; prevStep: number; wipe: number } {
  const t = Math.max(0, simTime);
  const n = Math.floor(t / LED_ROTATE_SEC);
  const into = t - n * LED_ROTATE_SEC;
  const step = n % LED_PANEL_COUNT;
  const prevStep = (step + LED_PANEL_COUNT - 1) % LED_PANEL_COUNT;
  const wipe = n === 0 ? 1 : Math.min(1, into / LED_WIPE_SEC);
  return { step, prevStep, wipe };
}

/** Colour of board boardIdx at campaign slot step (slot 0 matches the baked base) */
export function resolveLedBoardColor(colors: readonly string[], boardIdx: number, step: number): string {
  return colors[(boardIdx + step) % colors.length];
}

const ledToneCache = new Map<string, { body: string; topLine: string; mid: string; body2: string }>();
function ledTones(col: string): { body: string; topLine: string; mid: string; body2: string } {
  let tones = ledToneCache.get(col);
  if (!tones) {
    if (ledToneCache.size > 32) ledToneCache.clear();
    tones = {
      body: mixHex('#0e1726', col, 0.46),
      body2: mixHex('#0e1726', col, 0.2),
      topLine: hexToRgba(col, 0.78),
      mid: hexToRgba(col, 0.52),
    };
    ledToneCache.set(col, tones);
  }
  return tones;
}

/**
 * Board-local start (start=true) or end of the dugout that stands over a top board, so the live panels leave
 * the dugout open: boardW / boardW when no dugout overlaps the board.
 */
export function resolveDugoutCut(sx: number, boardW: number, start: boolean): number {
  for (let i = 0; i < STADIUM_DUGOUT_XS.length; i += 1) {
    const a = STADIUM_DUGOUT_XS[i] - sx;
    const b = a + STADIUM_DUGOUT_W;
    if (b > 0 && a < boardW) return start ? Math.max(0, a) : Math.min(boardW, b);
  }
  return boardW;
}

/** World-px rect to screen, no allocation */
function fillWorldRect(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
): void {
  const s = proj.pixelScale;
  const x0 = Math.round(proj.originWorldX + wx * s);
  const y0 = Math.round(proj.originWorldY + wy * s);
  const x1 = Math.round(proj.originWorldX + (wx + ww) * s);
  const y1 = Math.round(proj.originWorldY + (wy + wh) * s);
  if (x1 > x0 && y1 > y0) ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
}

/** One campaign panel on a board, from wx over ww world px (body + top bright line + tag + strip) */
function drawLedPanel(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  sx: number,
  boardW: number,
  wy: number,
  h: number,
  from: number,
  to: number,
  col: string,
): void {
  const a = Math.max(0, Math.min(boardW, from));
  const b = Math.max(a, Math.min(boardW, to));
  if (b - a < 0.5) return;
  const tones = ledTones(col);
  ctx.fillStyle = tones.body;
  fillWorldRect(ctx, proj, sx + a, wy, b - a, h);
  const lineA = Math.max(a, 2);
  const lineB = Math.min(b, boardW - 2);
  if (lineB > lineA) {
    ctx.fillStyle = tones.topLine;
    fillWorldRect(ctx, proj, sx + lineA, wy, lineB - lineA, 1);
  }
  const tagA = Math.max(a, 4);
  const tagB = Math.min(b, 10);
  if (tagB > tagA) {
    ctx.fillStyle = '#f8fafc';
    fillWorldRect(ctx, proj, sx + tagA, wy + 1, tagB - tagA, 1);
  }
  const midA = Math.max(a, 14);
  const midB = Math.min(b, 14 + Math.max(4, boardW - 20));
  if (midB > midA) {
    ctx.fillStyle = tones.mid;
    fillWorldRect(ctx, proj, sx + midA, wy + 1, midB - midA, 1);
  }
}

/** The 4 panel colours of the last drawn match (same order as the base bake), refreshed when the match moves */
const ledPanelColors: string[] = ['#10b981', '#10b981', '#94a3b8', '#38bdf8'];
const ledPanelFor: { theme: PitchFinalTheme | ''; big: boolean; home: string; away: string } = {
  theme: '',
  big: false,
  home: '',
  away: '',
};

/**
 * v12.85 the LED boards run campaigns like a real ground: every LED_ROTATE_SEC the panels move on one slot
 * with a short wipe, and after a goal every board shows the scoring side's colour as marching chevrons.
 * Render-only, no allocation per frame beyond the tone cache.
 */
function drawLedBoardCampaigns(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  params: StadiumLiveDetailsParams,
  t: number,
): void {
  const bandY = STADIUM_PERIMETER_BAND_Y_PX;
  const h = bandY - 3;
  const topY = 2;
  const botY = PITCH_WORLD_H - bandY + 1;
  const goal = params.goalBoard && params.goalBoard.age >= 0 && params.goalBoard.age < LED_GOAL_BOARD_SEC
    ? params.goalBoard
    : null;
  if (goal) {
    const tones = ledTones(goal.color);
    const march = Math.floor(goal.age * 18) % 6;
    const blink = goal.age < 2 && Math.floor(goal.age * 4) % 2 === 0;
    for (let sx = LED_BOARD_X0; sx < PITCH_WORLD_W - LED_BOARD_X0; sx += LED_BOARD_PITCH) {
      const boardW = Math.min(68, PITCH_WORLD_W - LED_BOARD_X0 - sx);
      if (boardW < 18) break;
      for (let r = 0; r < 2; r += 1) {
        const wy = r === 0 ? topY : botY;
        const cutA = r === 0 ? resolveDugoutCut(sx, boardW, true) : boardW;
        const cutB = r === 0 ? resolveDugoutCut(sx, boardW, false) : boardW;
        ctx.fillStyle = blink ? tones.body : tones.body2;
        fillWorldRect(ctx, proj, sx, wy, cutA, h);
        if (cutB < boardW) fillWorldRect(ctx, proj, sx + cutB, wy, boardW - cutB, h);
        ctx.fillStyle = blink ? '#f8fafc' : tones.topLine;
        for (let cx = march; cx < boardW - 2; cx += 6) {
          if (cx + 3 > cutA && cx < cutB) continue;
          fillWorldRect(ctx, proj, sx + cx, wy, 2, 1);
          fillWorldRect(ctx, proj, sx + cx + 1, wy + 1, 2, 1);
        }
      }
    }
    return;
  }
  const { step, prevStep, wipe } = resolveLedRotation(t);
  if (step === 0 && wipe >= 1) return;
  const big = Boolean(params.isBigMatch);
  const homeColor = params.homeColor ?? '#10b981';
  const awayColor = params.awayColor ?? '#38bdf8';
  if (ledPanelFor.theme !== params.theme || ledPanelFor.big !== big || ledPanelFor.home !== homeColor || ledPanelFor.away !== awayColor) {
    const profile = resolveStadiumThemeProfile(params.theme, big);
    ledPanelColors[0] = profile.ledAccentA;
    ledPanelColors[1] = homeColor;
    ledPanelColors[2] = profile.ledAccentB;
    ledPanelColors[3] = awayColor;
    ledPanelFor.theme = params.theme;
    ledPanelFor.big = big;
    ledPanelFor.home = homeColor;
    ledPanelFor.away = awayColor;
  }
  let boardIdx = 0;
  for (let sx = LED_BOARD_X0; sx < PITCH_WORLD_W - LED_BOARD_X0; sx += LED_BOARD_PITCH) {
    const boardW = Math.min(68, PITCH_WORLD_W - LED_BOARD_X0 - sx);
    if (boardW < 18) break;
    const edge = wipe * boardW;
    const now = resolveLedBoardColor(ledPanelColors, boardIdx, step);
    const before = resolveLedBoardColor(ledPanelColors, boardIdx, prevStep);
    for (let r = 0; r < 2; r += 1) {
      const wy = r === 0 ? topY : botY;
      const cutA = r === 0 ? resolveDugoutCut(sx, boardW, true) : boardW;
      const cutB = r === 0 ? resolveDugoutCut(sx, boardW, false) : boardW;
      if (wipe < 1) {
        drawLedPanel(ctx, proj, sx, boardW, wy, h, edge, Math.min(boardW, cutA), before);
        drawLedPanel(ctx, proj, sx, boardW, wy, h, Math.max(edge, cutB), boardW, before);
      }
      drawLedPanel(ctx, proj, sx, boardW, wy, h, 0, Math.min(edge, cutA), now);
      drawLedPanel(ctx, proj, sx, boardW, wy, h, cutB, edge, now);
    }
    boardIdx += 1;
  }
}

/** Corner flags flutter through 4 cloth frames (staggered per corner) */
export const STADIUM_FLAG_FRAME_COUNT = 4;
const FLAG_FLUTTER_HZ = 6.5;
/** Cloth tip length (world px) and droop (world px) for each of the 4 flutter frames */
const FLAG_FRAMES: ReadonlyArray<{ tip: number; droop: number; fold: number }> = [
  { tip: 5, droop: 0, fold: 0 },
  { tip: 4, droop: 1, fold: 2 },
  { tip: 3, droop: 1, fold: 1 },
  { tip: 4, droop: 0, fold: 3 },
];

export function resolveCornerFlagFrame(simTime: number, cornerIdx: number): number {
  const base = Math.floor(Math.max(0, simTime) * FLAG_FLUTTER_HZ);
  return (base + cornerIdx) % STADIUM_FLAG_FRAME_COUNT;
}

/** Number of terrace camera flashes this beat: a calm 3, rising to 12 on a goal */
export function resolveCrowdFlashCount(excitement: number): number {
  return 3 + Math.round(Math.min(1, Math.max(0, excitement)) * 9);
}

/** Cheer wave: is terrace column cx (world px) raising arms at simTime? */
export function isCrowdColumnCheering(cx: number, simTime: number, excitement: number): boolean {
  if (excitement <= 0.05) return false;
  const wave = ((cx / 5) * 0.31 - Math.max(0, simTime) * 9.5) % 12;
  const w = wave < 0 ? wave + 12 : wave;
  return w < 2 + excitement * 7;
}

export function drawStadiumLiveDetails(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  params: StadiumLiveDetailsParams,
): void {
  if (params.speedMult === 4) {
    return;
  }

  const xStart = PITCH_WORLD_PAD_X;
  const yStart = PITCH_WORLD_PAD_Y;
  const xEnd = PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W - 1;
  const yEnd = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H - 1;
  const t = Math.max(0, params.simTime);
  const excitement = Math.min(1, Math.max(0, params.crowdExcitement ?? 0));
  const scale = Math.max(0.5, proj.pixelScale);
  const u = Math.max(1, Math.round(scale));

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Live 4-frame fluttering pixel corner flags (sun-lit cloth + shade fold, 42-deg pole shadow)
  const flagMain = params.theme !== 'none' ? '#fbbf24' : '#ef4444';
  const flagShade = params.theme !== 'none' ? '#d97706' : '#b91c1c';
  const corners: ReadonlyArray<readonly [number, number]> = [
    [xStart, yStart],
    [xEnd, yStart],
    [xStart, yEnd],
    [xEnd, yEnd],
  ];
  for (let i = 0; i < corners.length; i += 1) {
    const [wx, wy] = corners[i];
    const sp = proj.worldToScreen(wx, wy);
    const px = Math.round(sp.x);
    const py = Math.round(sp.y);
    const poleH = Math.round(9 * scale);
    const fr = FLAG_FRAMES[resolveCornerFlagFrame(t, i)];
    // Pole cast shadow on the turf (42-deg sun)
    ctx.fillStyle = 'rgba(8, 20, 12, 0.28)';
    ctx.fillRect(px + u, py, Math.round(5 * scale), u);
    // Pole
    ctx.fillStyle = '#141016';
    ctx.fillRect(px - 1, py - poleH - 1, u + 2, poleH + 1);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px, py - poleH, u, poleH);
    // Cloth
    const clothTop = py - poleH + Math.round(fr.droop * scale * 0.5);
    const clothW = Math.round(fr.tip * scale);
    const clothH = Math.max(2, Math.round(3 * scale));
    ctx.fillStyle = '#141016';
    ctx.fillRect(px + u, clothTop - 1, clothW + 1, clothH + 2);
    ctx.fillStyle = flagMain;
    ctx.fillRect(px + u, clothTop, clothW, clothH);
    if (fr.fold > 0) {
      ctx.fillStyle = flagShade;
      const foldX = px + u + Math.min(clothW - u, Math.round(fr.fold * scale));
      ctx.fillRect(foldX, clothTop, u, clothH);
    }
  }

  // 2a. v12.85 LED campaigns rotate (and a goal takes every board)
  drawLedBoardCampaigns(ctx, proj, params, t);

  // 2. LED advertising board shimmer: a bright scan sweeps along the top & bottom boards
  const ledX0 = 52;
  const ledX1 = PITCH_WORLD_W - 52;
  const sweepSpan = ledX1 - ledX0;
  const sweepX = ledX0 + ((t * 96) % sweepSpan);
  const sweepW = 10;
  for (const [wy, h] of [
    [2, STADIUM_PERIMETER_BAND_Y_PX - 3],
    [PITCH_WORLD_H - STADIUM_PERIMETER_BAND_Y_PX + 1, STADIUM_PERIMETER_BAND_Y_PX - 3],
  ] as const) {
    const a = proj.worldToScreen(sweepX, wy);
    const b = proj.worldToScreen(Math.min(ledX1, sweepX + sweepW), wy + h);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.32 + excitement * 0.3).toFixed(2)})`;
    ctx.fillRect(Math.round(a.x), Math.round(a.y), Math.max(u, Math.round(b.x - a.x)), Math.max(u, Math.round(b.y - a.y)));
  }

  // 3. Crowd cheer wave (arms raised above the terrace rows) on goals / super saves / big chances
  if (excitement > 0.05) {
    for (let cx = 6; cx < PITCH_WORLD_W - 6; cx += 5) {
      if (((cx * 73 + 19) >>> 0) % 13 === 0) continue;
      if (!isCrowdColumnCheering(cx, t, excitement)) continue;
      // Arms raised in the front terrace row (alternating hands on the beat)
      const hop = Math.floor(t * 8 + cx * 0.37) % 2;
      const top = proj.worldToScreen(cx, 0);
      const bot = proj.worldToScreen(cx, PITCH_WORLD_H - 1);
      ctx.fillStyle = '#e2bfa3';
      ctx.fillRect(Math.round(top.x) + hop * 2 * u, Math.round(top.y), u, u);
      ctx.fillStyle = '#d4a37f';
      ctx.fillRect(Math.round(bot.x) + (1 - hop) * 2 * u, Math.round(bot.y), u, u);
    }
  }

  // 4. Deterministic crowd camera flashes along the terrace strips (a storm on big moments)
  const beatHz = 2.5 + excitement * 5;
  const beat = Math.floor(t * beatHz);
  const subBeat = t * beatHz - beat;
  if (subBeat < 0.45) {
    const flashAlpha = subBeat < 0.18 ? 0.92 : 0.48;
    const dotSize = Math.max(2, Math.round(2 * scale));
    const flashes = resolveCrowdFlashCount(excitement);
    for (let f = 0; f < flashes; f += 1) {
      const seed = (beat * 97 + f * 313 + 17) >>> 0;
      const wx = 44 + (seed % (PITCH_WORLD_W - 88));
      const isTop = seed % 2 === 0;
      const wy = isTop ? 0 : PITCH_WORLD_H - 2;
      const fp = proj.worldToScreen(wx, wy);
      ctx.fillStyle =
        f % 3 === 0
          ? `rgba(255, 255, 255, ${flashAlpha})`
          : `rgba(254, 240, 138, ${(flashAlpha * 0.85).toFixed(2)})`;
      ctx.fillRect(Math.round(fp.x), Math.round(fp.y), dotSize, dotSize);
    }
  }

  ctx.restore();
}

// ============================================================================
// 5. Two-Layer 3D Pixel Goals (Diamond Mesh Back Net + Metallic Front Posts)
// ============================================================================

/** Goal ripple state: side, decaying intensity (1 -> 0) and the normalized pitch Y where the ball hit */
export interface PitchGoalRippleLike {
  readonly side: 'left' | 'right';
  readonly intensity: number;
  readonly impactY?: number;
  /** v13.0 the height it went in at (sim z) and how hard (0 .. 1): where the pocket is and how deep. */
  readonly impactZ?: number;
  readonly power?: number;
}

/** v13.0 a struck frame still ringing: whole px its top stands off its place. */
export interface PitchGoalFrameShake {
  readonly side: 'left' | 'right';
  readonly px: number;
}

/** Spring-net bulge (world px, >= 0) of the back-net slice at rowFrac (0 top .. 1 bottom of the goal) */
export function computeNetRippleOffset(
  intensity: number,
  rowFrac: number,
  impactFrac = 0.5,
): number {
  if (intensity <= 0) return 0;
  const t = 1 - Math.min(1, intensity);
  // Damped spring: the strike drives the mesh outward, then it rebounds a few times and settles
  const spring = Math.exp(-t * 2.4) * Math.abs(Math.cos(t * 15.5));
  const d = (rowFrac - impactFrac) / 0.3;
  const falloff = Math.exp(-d * d);
  return 7.5 * spring * falloff * Math.min(1, intensity * 1.6);
}

// v12.57 the TV-view goal: two posts and a crossbar standing up off the goal line (the crossbar at the
// ball's drawn height for the bar, so a ball over it is drawn over it), side nets, a roof, a sloping back
// net on rear supports, a soft shadow on the grass, and a back net that bulges where a goal hits it.

interface GoalScreenFrame {
  /** ground and top of the far post (upper on screen) and the near post */
  fg: { x: number; y: number };
  ft: { x: number; y: number };
  ng: { x: number; y: number };
  nt: { x: number; y: number };
  /** the rear top bar ends and the rear ground bar ends */
  fbt: { x: number; y: number };
  nbt: { x: number; y: number };
  fbg: { x: number; y: number };
  nbg: { x: number; y: number };
  out: number;
  post: number;
  scale: number;
}

/** How high (screen px) the drawn ball centre sits at rest: half the ball cell (mirrors the sprite helper). */
export function resolveGoalBallRestLiftPx(pixelScale: number): number {
  return Math.max(8, Math.round(16 * pixelScale)) * 0.5;
}

/** The crossbar's height above the goal line in screen px (where a ball at the bar's height is drawn). */
export function resolveGoalCrossbarScreenLiftPx(pixelScale: number): number {
  return PITCH_GOAL_CROSSBAR_LIFT_PX * pixelScale + resolveGoalBallRestLiftPx(pixelScale);
}

/** The rear top bar: half the depth back, a little lower than the crossbar (the net slopes to the ground). */
export const GOAL_REAR_TOP_DEPTH_FRAC = 0.5;
export const GOAL_REAR_TOP_HEIGHT_FRAC = 0.8;
/** The broadcast camera's keystone: the frame's tops lean a little away from the centre (screen px per px of
 * height), so the crossbar stands clear of the goal line and the box reads as 3D - small enough that a ball
 * striking the bar still meets it (about a ball's width at the bar's height). */
export const GOAL_FRAME_LEAN = 0.085;

function resolveGoalScreenFrame(proj: PitchCameraProjection, side: 'left' | 'right'): GoalScreenFrame {
  const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H / 2;
  const goalTop = midY - STADIUM_GOAL_HALF_H_PX;
  const goalBot = midY + STADIUM_GOAL_HALF_H_PX;
  const mouthX = side === 'left' ? PITCH_WORLD_PAD_X : PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W;
  const out = side === 'left' ? -1 : 1;
  const sc = proj.pixelScale;
  const hc = resolveGoalCrossbarScreenLiftPx(sc);
  const hb = hc * GOAL_REAR_TOP_HEIGHT_FRAC;
  const rearX = mouthX + out * STADIUM_GOAL_DEPTH_PX * GOAL_REAR_TOP_DEPTH_FRAC;
  const backX = mouthX + out * STADIUM_GOAL_DEPTH_PX;
  const fg = proj.worldToScreen(mouthX, goalTop);
  const ng = proj.worldToScreen(mouthX, goalBot);
  const fr = proj.worldToScreen(rearX, goalTop);
  const nr = proj.worldToScreen(rearX, goalBot);
  const leanTop = out * hc * GOAL_FRAME_LEAN;
  const leanRear = out * hb * GOAL_FRAME_LEAN;
  return {
    fg: { x: fg.x, y: fg.y },
    ft: { x: fg.x + leanTop, y: fg.y - hc },
    ng: { x: ng.x, y: ng.y },
    nt: { x: ng.x + leanTop, y: ng.y - hc },
    fbt: { x: fr.x + leanRear, y: fr.y - hb },
    nbt: { x: nr.x + leanRear, y: nr.y - hb },
    fbg: proj.worldToScreen(backX, goalTop),
    nbg: proj.worldToScreen(backX, goalBot),
    out,
    post: Math.max(2, Math.round(2.2 * sc)),
    scale: sc,
  };
}

type Pt = { x: number; y: number };
const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** A point on a quad by its two parameters (u from a to b along both edges, v from the a-b edge to the d-c edge). */
const quadPt = (a: Pt, b: Pt, c: Pt, d: Pt, u: number, v: number): Pt => lerpPt(lerpPt(a, b, u), lerpPt(d, c, u), v);

function fillQuad(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, c: Pt, d: Pt, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fill();
}

/** A crisp pixel line (whole pixels, `w` thick) - the net strands and the frame. */
export function pixelLine(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, color: string, w = 1): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  ctx.fillStyle = color;
  const half = Math.floor(w / 2);
  if (w > 1) {
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      ctx.fillRect(Math.round(a.x + dx * t) - half, Math.round(a.y + dy * t) - half, w, w);
    }
    return;
  }
  // v14.0.1 the same pixels, but neighbours in a row or a column go down as one rectangle (a pixel the
  // line steps on twice is still painted twice, as before)
  let x0 = Math.round(a.x);
  let y0 = Math.round(a.y);
  let x1 = x0;
  let y1 = y0;
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    const x = Math.round(a.x + dx * t);
    const y = Math.round(a.y + dy * t);
    const alongY = x === x1 && x0 === x1 && Math.abs(y - y1) === 1 && (y1 === y0 || y - y1 === Math.sign(y1 - y0));
    const alongX = y === y1 && y0 === y1 && Math.abs(x - x1) === 1 && (x1 === x0 || x - x1 === Math.sign(x1 - x0));
    if (!alongX && !alongY) {
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1);
      x0 = x;
      y0 = y;
    }
    x1 = x;
    y1 = y;
  }
  ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1);
}

/** The mesh of a net panel: strands along both of its parameters, about every 5 screen px. */
function drawNetMesh(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  c: Pt,
  d: Pt,
  color: string,
  bulge?: (u: number, v: number) => Pt,
  SEG = 6,
): void {
  const lenU = Math.max(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - d.x, c.y - d.y));
  const lenV = Math.max(Math.hypot(d.x - a.x, d.y - a.y), Math.hypot(c.x - b.x, c.y - b.y));
  const nU = Math.max(2, Math.min(28, Math.round(lenU / 5)));
  const nV = Math.max(2, Math.min(18, Math.round(lenV / 5)));
  const at = (u: number, v: number): Pt => {
    const p = quadPt(a, b, c, d, u, v);
    if (!bulge) return p;
    const o = bulge(u, v);
    return { x: p.x + o.x, y: p.y + o.y };
  };
  for (let i = 1; i < nU; i += 1) {
    const u = i / nU;
    let from = at(u, 0);
    for (let k = 0; k < SEG; k += 1) {
      const to = at(u, (k + 1) / SEG);
      pixelLine(ctx, from, to, color);
      from = to;
    }
  }
  for (let j = 1; j < nV; j += 1) {
    const v = j / nV;
    let from = at(0, v);
    for (let k = 0; k < SEG; k += 1) {
      const to = at((k + 1) / SEG, v);
      pixelLine(ctx, from, to, color);
      from = to;
    }
  }
}

/** A metal tube: a dark pixel outline, a white face and a cool shaded edge. */
/** v12.88 a tube as one straight band (a quad along the segment), so a leaning post is a clean slanted edge
 * instead of the staircase that stacked pixel squares make */
function tubeBand(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, w: number, color: string): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const hw = w / 2;
  const nx = (-dy / len) * hw;
  const ny = (dx / len) * hw;
  // the band also runs half a width past both ends so joints (post to bar) stay closed
  const ex = (dx / len) * hw;
  const ey = (dy / len) * hw;
  fillQuad(
    ctx,
    { x: a.x - ex + nx, y: a.y - ey + ny },
    { x: b.x + ex + nx, y: b.y + ey + ny },
    { x: b.x + ex - nx, y: b.y + ey - ny },
    { x: a.x - ex - nx, y: a.y - ey - ny },
    color,
  );
}

function drawFrameTube(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, w: number, flash: number): void {
  tubeBand(ctx, a, b, w + 2, '#141016');
  tubeBand(ctx, a, b, w, flash > 0 ? mixHex('#e2e8f0', '#fffbeb', flash) : '#e2e8f0');
  const vertical = Math.abs(b.x - a.x) < Math.abs(b.y - a.y);
  const hx = vertical ? -Math.floor(w / 2) + 0.5 : 0;
  const hy = vertical ? 0 : -Math.floor(w / 2) + 0.5;
  tubeBand(ctx, { x: a.x + hx, y: a.y + hy }, { x: b.x + hx, y: b.y + hy }, 1, '#ffffff');
}

function resolveGoalRipple(goalRipple: PitchGoalRippleLike | null, side: 'left' | 'right') {
  const active = Boolean(goalRipple && goalRipple.side === side);
  const intensity = active && goalRipple ? goalRipple.intensity : 0;
  const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H / 2;
  const goalTop = midY - STADIUM_GOAL_HALF_H_PX;
  const impactWorldY =
    active && goalRipple && goalRipple.impactY !== undefined ? PITCH_WORLD_PAD_Y + goalRipple.impactY * PITCH_WORLD_TURF_H : midY;
  const impactFrac = Math.min(0.95, Math.max(0.05, (impactWorldY - goalTop) / (STADIUM_GOAL_HALF_H_PX * 2)));
  // up the sloping panel: 0 at the rear bar, 1 on the turf
  const z = active && goalRipple ? goalRipple.impactZ ?? 0.12 : 0.12;
  const impactV = Math.min(0.95, Math.max(0.06, 1 - z / (PITCH_GOAL_CROSSBAR_Z * GOAL_REAR_TOP_HEIGHT_FRAC)));
  const power = active && goalRipple ? goalRipple.power ?? 0.6 : 0;
  return { active, intensity, impactFrac, impactV, power, ageSec: netRippleAgeSec(intensity) };
}

/** v13.0 the ringing frame: the bars' tops move, the feet stay in the turf. */
function shakeGoalFrame(g: GoalScreenFrame, side: 'left' | 'right', shake: PitchGoalFrameShake | null | undefined): GoalScreenFrame {
  if (!shake || shake.side !== side || shake.px === 0) return g;
  const off = (p: Pt, k: number): Pt => ({ x: p.x + Math.round(shake.px * k), y: p.y });
  return { ...g, ft: off(g.ft, 1), nt: off(g.nt, 1), fbt: off(g.fbt, 0.5), nbt: off(g.nbt, 0.5) };
}

/** v14.0.1 whether any part of this goal (its shadow, the leaning frame, a net blown out by a goal) can be on screen. */
function isGoalInView(g: GoalScreenFrame, proj: PitchCameraProjection): boolean {
  const viewW = proj.halfViewX * 2 * proj.pixelScale * PITCH_WORLD_W;
  const viewH = proj.halfViewY * 2 * proj.pixelScale * PITCH_WORLD_H;
  // a net's height of room on every side: more than the shadow, the shake and the deepest bulge reach
  const room = g.fg.y - g.ft.y + STADIUM_GOAL_DEPTH_PX * g.scale + 12;
  const minX = Math.min(g.fg.x, g.fbg.x) - room;
  const maxX = Math.max(g.fg.x, g.fbg.x) + room;
  return maxX > 0 && minX < viewW && g.ng.y + room > 0 && g.ft.y - room < viewH;
}

export function drawPixelGoalsBackLayer(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  goalRipple: PitchGoalRippleLike | null,
  shake?: PitchGoalFrameShake | null,
): void {
  for (const side of ['left', 'right'] as const) {
    const g = shakeGoalFrame(resolveGoalScreenFrame(proj, side), side, shake);
    if (!isGoalInView(g, proj)) continue;
    const rip = resolveGoalRipple(goalRipple, side);
    const flash = rip.active ? Math.min(1, rip.intensity * 1.2) : 0;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // the frame's shadow on the grass (the sun / the floodlights from the near side, down-right)
    const shX = (g.ft.y - g.fg.y) * -STADIUM_SHADOW_CAST_DX * 0.42;
    const shY = (g.ft.y - g.fg.y) * -STADIUM_SHADOW_CAST_DY * 0.42;
    fillQuad(
      ctx,
      g.fg,
      g.ng,
      { x: g.ng.x + shX, y: g.ng.y + shY },
      { x: g.fg.x + shX, y: g.fg.y + shY },
      'rgba(6, 16, 10, 0.10)',
    );
    pixelLine(ctx, { x: g.fg.x + shX, y: g.fg.y + shY }, { x: g.ng.x + shX, y: g.ng.y + shY }, 'rgba(6, 16, 10, 0.22)', Math.max(1, g.post - 1));

    // the inside of the goal: a darker pocket of grass under the net
    fillQuad(ctx, g.fg, g.fbg, g.nbg, g.ng, 'rgba(6, 14, 22, 0.22)');

    // the back net slopes from the rear top bar to the ground; a goal bulges it outward at the impact
    const bulge = (u: number, v: number): Pt => {
      if (!rip.active) return { x: 0, y: 0 };
      // v13.0 a pocket where the ball went in and a wave running out from it through the whole mesh
      const push = computeNetWaveOffset(rip.ageSec, u, v, rip.impactFrac, rip.impactV, rip.power) * g.scale;
      return { x: g.out * push, y: -push * 0.22 };
    };
    /** the roof and the side nets are laced to the back net: they shiver with it, less and a beat later */
    const shiver = (edge: number): ((u: number, v: number) => Pt) | undefined =>
      rip.active
        ? (u, v) => {
            const w = computeNetWaveOffset(rip.ageSec - 0.07, edge, u, rip.impactFrac, rip.impactV, rip.power) * g.scale * 0.34 * Math.sin(Math.PI * v);
            return { x: g.out * w * 0.5, y: w };
          }
        : undefined;
    const backFill = rip.active ? `rgba(255, 251, 235, ${(0.08 + flash * 0.05).toFixed(2)})` : 'rgba(241, 245, 249, 0.07)';
    const SL = 12;
    for (let k = 0; k < SL; k += 1) {
      const u0 = k / SL;
      const u1 = (k + 1) / SL;
      const a0 = quadPt(g.fbt, g.nbt, g.nbg, g.fbg, u0, 0);
      const a1 = quadPt(g.fbt, g.nbt, g.nbg, g.fbg, u1, 0);
      const b0 = quadPt(g.fbt, g.nbt, g.nbg, g.fbg, u0, 1);
      const b1 = quadPt(g.fbt, g.nbt, g.nbg, g.fbg, u1, 1);
      const m0 = bulge(u0, 0.5);
      const m1 = bulge(u1, 0.5);
      fillQuad(ctx, { x: a0.x + m0.x * 0.6, y: a0.y }, { x: a1.x + m1.x * 0.6, y: a1.y }, { x: b1.x + m1.x * 0.2, y: b1.y }, { x: b0.x + m0.x * 0.2, y: b0.y }, backFill);
    }
    const strand = rip.active ? `rgba(255, 251, 235, ${(0.38 + flash * 0.16).toFixed(2)})` : 'rgba(241, 245, 249, 0.34)';
    drawNetMesh(ctx, g.fbt, g.nbt, g.nbg, g.fbg, strand, rip.active ? bulge : undefined, rip.active ? 12 : 6);

    // the far side net and the roof (both behind anything in the goal mouth)
    fillQuad(ctx, g.fg, g.ft, g.fbt, g.fbg, 'rgba(241, 245, 249, 0.06)');
    drawNetMesh(ctx, g.ft, g.fbt, g.fbg, g.fg, 'rgba(241, 245, 249, 0.3)', shiver(0.08));
    fillQuad(ctx, g.ft, g.nt, g.nbt, g.fbt, 'rgba(241, 245, 249, 0.05)');
    drawNetMesh(ctx, g.ft, g.nt, g.nbt, g.fbt, 'rgba(241, 245, 249, 0.22)', shiver(rip.impactFrac));

    // rear supports: the far side's top bar and stay, the rear top bar, the rear ground bar
    const sup = Math.max(1, g.post - 1);
    pixelLine(ctx, g.ft, g.fbt, '#94a3b8', sup);
    pixelLine(ctx, g.fbt, g.fbg, '#64748b', sup);
    pixelLine(ctx, g.fbt, g.nbt, '#94a3b8', sup);
    pixelLine(ctx, g.fbg, g.nbg, '#64748b', sup);
    pixelLine(ctx, g.fg, g.fbg, 'rgba(148, 163, 184, 0.7)', 1);

    // the far post (anything in front of it in the goal mouth covers it)
    drawFrameTube(ctx, g.fg, g.ft, g.post, flash);
    ctx.restore();
  }
}

export function drawPixelGoalsFrontLayer(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  goalRipple: PitchGoalRippleLike | null,
  shake?: PitchGoalFrameShake | null,
): void {
  for (const side of ['left', 'right'] as const) {
    const g = shakeGoalFrame(resolveGoalScreenFrame(proj, side), side, shake);
    if (!isGoalInView(g, proj)) continue;
    const rip = resolveGoalRipple(goalRipple, side);
    const flash = rip.active ? Math.min(1, rip.intensity * 1.2) : 0;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // the near side net (nearer the camera than anything inside the goal)
    fillQuad(ctx, g.ng, g.nt, g.nbt, g.nbg, 'rgba(241, 245, 249, 0.07)');
    drawNetMesh(ctx, g.nt, g.nbt, g.nbg, g.ng, rip.active ? 'rgba(255, 251, 235, 0.5)' : 'rgba(241, 245, 249, 0.36)');
    const sup = Math.max(1, g.post - 1);
    pixelLine(ctx, g.nt, g.nbt, '#94a3b8', sup);
    pixelLine(ctx, g.nbt, g.nbg, '#64748b', sup);
    pixelLine(ctx, g.ng, g.nbg, 'rgba(148, 163, 184, 0.75)', 1);
    // the crossbar and the near post: white tubes with a dark rim
    drawFrameTube(ctx, g.ft, g.nt, g.post, flash);
    drawFrameTube(ctx, g.ng, g.nt, g.post, flash);
    // the post feet on the line
    ctx.fillStyle = 'rgba(6, 16, 10, 0.35)';
    ctx.fillRect(Math.round(g.ng.x) - g.post, Math.round(g.ng.y), g.post * 2 + 1, 1);
    ctx.fillRect(Math.round(g.fg.x) - g.post, Math.round(g.fg.y), g.post * 2 + 1, 1);
    ctx.restore();
  }
}

// ============================================================================
// 6. Multi-Pass Stadium Lightmap Compositor (multiply + screen, 4x Skipped)
// ============================================================================

/** v13.0 the far stand (world px): rows of seats climbing away from the boards. */
export const FAR_STAND_H_PX = 64;
const FAR_STAND_ROW_PX = 11;
const FAR_STAND_SEAT_PX = 9;
const FAR_STAND_SKIN = ['#e2bfa3', '#c99a76', '#a9744f', '#7a5138'] as const;
const FAR_STAND_HAIR = ['#2a1c16', '#4a3020', '#15110f', '#8a6a3a'] as const;
const FAR_STAND_COATS = ['#475569', '#64748b', '#334155', '#7c8aa0', '#57534e'] as const;

function bakeFarStand(
  ctx: CanvasRenderingContext2D,
  profile: StadiumThemeLightingProfile,
  homeColor: string,
  awayColor: string,
): void {
  const back = mixHex(profile.surroundBg, '#0c121e', 0.6);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, PITCH_WORLD_W, FAR_STAND_H_PX);
  const rows = Math.ceil(FAR_STAND_H_PX / FAR_STAND_ROW_PX);
  for (let r = rows - 1; r >= 0; r -= 1) {
    // the front row is the nearest to the light; every row behind it sinks further into the dark
    const dim = (profile.isNightMatch ? 0.4 : 0.26) + r * 0.1;
    const footY = FAR_STAND_H_PX - 4 - r * FAR_STAND_ROW_PX;
    ctx.fillStyle = mixHex('#26324a', back, dim);
    ctx.fillRect(0, footY - 1, PITCH_WORLD_W, 1);
    for (let k = 0; k * FAR_STAND_SEAT_PX < PITCH_WORLD_W; k += 1) {
      const h = Math.imul(k * 31 + r * 101 + 7, 2654435761) >>> 0;
      // stairways every so often, and a few seats nobody took
      if (k % 23 === 0 || h % 17 === 0) continue;
      const x = k * FAR_STAND_SEAT_PX + (r % 2) * 4 + (h % 2);
      const away = x > PITCH_WORLD_W * 0.8;
      const fan = (h >>> 8) % 10 < 5;
      const coat = fan ? (away ? awayColor : homeColor) : FAR_STAND_COATS[(h >>> 12) % FAR_STAND_COATS.length];
      const skin = FAR_STAND_SKIN[(h >>> 16) % FAR_STAND_SKIN.length];
      ctx.fillStyle = mixHex(coat, back, dim);
      ctx.fillRect(x, footY - 5, 7, 4);
      ctx.fillStyle = mixHex(skin, back, dim);
      ctx.fillRect(x + 1, footY - 8, 5, 3);
      ctx.fillStyle = mixHex(FAR_STAND_HAIR[(h >>> 20) % FAR_STAND_HAIR.length], back, dim * 0.6);
      ctx.fillRect(x + 1, footY - 10, 5, 2);
    }
  }
  // the wall behind the boards, with its rail
  ctx.fillStyle = mixHex(back, '#000000', 0.25);
  ctx.fillRect(0, FAR_STAND_H_PX - 4, PITCH_WORLD_W, 4);
  ctx.fillStyle = mixHex('#94a3b8', back, 0.35);
  ctx.fillRect(0, FAR_STAND_H_PX - 5, PITCH_WORLD_W, 1);
}

/** v13.0 draws the far stand where the frame has risen past the top of the world (nothing otherwise). */
export function drawFarStand(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  stand: StadiumCanvasLike | null,
  simTime: number,
  excitement: number,
  viewW: number,
): void {
  const bottom = Math.round(proj.originWorldY);
  if (!stand || bottom <= 0) return;
  const k = proj.pixelScale;
  const left = Math.round(proj.originWorldX);
  const h = Math.round(FAR_STAND_H_PX * k);
  ctx.drawImage(stand as unknown as CanvasImageSource, left, bottom - h, Math.round(PITCH_WORLD_W * k), h);
  if (excitement <= 0.05) return;
  // arms go up along the front rows as the noise runs round
  const u = Math.max(1, Math.round(k * 2));
  ctx.fillStyle = 'rgba(226, 191, 163, 0.78)';
  const from = Math.max(0, Math.floor(-left / (k * FAR_STAND_SEAT_PX)));
  const to = Math.min(Math.floor(PITCH_WORLD_W / FAR_STAND_SEAT_PX), Math.ceil((viewW - left) / (k * FAR_STAND_SEAT_PX)));
  for (let seat = from; seat < to; seat += 1) {
    if (seat % 23 === 0 || !isCrowdColumnCheering(seat * 5, simTime, excitement)) continue;
    const row = seat % 3;
    const x = Math.round(left + (seat * FAR_STAND_SEAT_PX + (row % 2) * 4) * k);
    const y = Math.round(bottom - (4 + row * FAR_STAND_ROW_PX + 13) * k);
    ctx.fillRect(x, y, u, u * 2);
    ctx.fillRect(x + Math.round(7 * k) - u, y, u, u * 2);
  }
}

export function applyStadiumLightingPass(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  lightmaps: StadiumLightmapPair,
  speedMult: 1 | 2 | 4,
): void {
  if (speedMult === 4) {
    return;
  }

  const dx = Math.round(proj.originWorldX);
  const dy = Math.round(proj.originWorldY);
  const dw = Math.round(PITCH_WORLD_W * proj.pixelScale);
  const dh = Math.round(PITCH_WORLD_H * proj.pixelScale);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();

  if (lightmaps.multiplyCanvas) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 1.0;
    ctx.drawImage(
      lightmaps.multiplyCanvas as unknown as CanvasImageSource,
      0,
      0,
      PITCH_WORLD_W,
      PITCH_WORLD_H,
      dx,
      dy,
      dw,
      dh,
    );
  }

  if (lightmaps.screenCanvas) {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = speedMult === 2 ? 0.72 : 1.0;
    ctx.drawImage(
      lightmaps.screenCanvas as unknown as CanvasImageSource,
      0,
      0,
      PITCH_WORLD_W,
      PITCH_WORLD_H,
      dx,
      dy,
      dw,
      dh,
    );
  }

  ctx.restore();
}
