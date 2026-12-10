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
  type PitchCameraProjection,
} from './pitchCameraEngine';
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
 * outer perimeter band. v12.42: world 1600x780 (pad 50/40 = apron 46/34 + band 4/6).
 */
export const STADIUM_RUNOFF_APRON_X_PX = 46;
export const STADIUM_RUNOFF_APRON_Y_PX = 34;
/** v12.42 goal mouth half-height (world px): the GOAL_POST_Y 0.405..0.595 mouth on the 700px turf. */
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

export interface StadiumBaseBakeParams {
  readonly theme: PitchFinalTheme;
  readonly homeColor?: string;
  readonly awayColor?: string;
  readonly isBigMatch?: boolean;
}

export interface StadiumLightmapPair {
  readonly multiplyCanvas: StadiumCanvasLike | null;
  readonly screenCanvas: StadiumCanvasLike | null;
  readonly profile: StadiumThemeLightingProfile;
}

export class PitchStadiumRenderer {
  private readonly createCanvas: (w: number, h: number) => StadiumCanvasLike | null;
  private baseCanvas: StadiumCanvasLike | null = null;
  private multiplyCanvas: StadiumCanvasLike | null = null;
  private screenCanvas: StadiumCanvasLike | null = null;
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
    const nextKey = `${params.theme}|${homeColor}|${awayColor}|${isBigMatch}`;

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
        });
        this.baseKey = nextKey;
      }
    }
    return this.baseCanvas;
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
    this.baseKey = '';
    this.lightKey = '';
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
    const dugoutXs = [426, 796];
    const dugoutW = 58;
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
    wctx.fillStyle = '#0f172a';
    wctx.fillRect(634, bandY + 1, 5, 5);
    wctx.fillStyle = '#94a3b8';
    wctx.fillRect(635, bandY + 2, 4, 2);
    wctx.fillStyle = '#38bdf8';
    wctx.fillRect(638, bandY + 2, 1, 1);
    wctx.fillStyle = '#1e293b';
    wctx.fillRect(633, bandY + 6, 2, 2);
    wctx.fillRect(638, bandY + 6, 2, 2);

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
    const stripeW = PITCH_WORLD_TURF_W / STADIUM_TURF_STRIPE_COUNT; // 75
    const seamBlendHex = mixHex(profile.stripeLight, profile.stripeDark, 0.5);
    for (let i = 0; i < STADIUM_TURF_STRIPE_COUNT; i += 1) {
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
    for (let wy = yStart; wy < yEnd; wy += 2) {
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
}

export interface StadiumShadowPassParams {
  readonly players: readonly StadiumShadowPlayerInput[];
  readonly ball: { readonly nx: number; readonly ny: number; readonly bz: number };
  readonly spriteScale: number;
  readonly speedMult: 1 | 2 | 4;
}

export function drawStadiumWorldShadows(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  params: StadiumShadowPassParams,
): void {
  const { players, ball, spriteScale, speedMult } = params;
  ctx.save();

  // 1) Goalpost & crossbar 42° turf shadows (skipped at 4x)
  if (speedMult !== 4) {
    const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H * 0.5;
    const goalTop = midY - STADIUM_GOAL_HALF_H_PX;
    const goalBot = midY + STADIUM_GOAL_HALF_H_PX;
    ctx.fillStyle = 'rgba(6, 14, 10, 0.28)';

    // Left goal shadow inside/behind mouth
    for (const py of [goalTop, goalBot]) {
      const p0 = proj.worldToScreen(PITCH_WORLD_PAD_X, py);
      const p1 = proj.worldToScreen(PITCH_WORLD_PAD_X + 13, py + 6);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y - 2 * proj.pixelScale);
      ctx.lineTo(p1.x, p1.y - 2 * proj.pixelScale);
      ctx.lineTo(p1.x, p1.y + 3 * proj.pixelScale);
      ctx.lineTo(p0.x, p0.y + 3 * proj.pixelScale);
      ctx.closePath();
      ctx.fill();
    }

    // Right goal shadow extending outward to the right along 42° light
    for (const py of [goalTop, goalBot]) {
      const p0 = proj.worldToScreen(PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W, py);
      const p1 = proj.worldToScreen(PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W + 14, py + 6);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y - 2 * proj.pixelScale);
      ctx.lineTo(p1.x, p1.y - 2 * proj.pixelScale);
      ctx.lineTo(p1.x, p1.y + 3 * proj.pixelScale);
      ctx.lineTo(p0.x, p0.y + 3 * proj.pixelScale);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 2) Player Contact AO + 42° Directional Cast Shadows
  for (let i = 0; i < players.length; i += 1) {
    const pl = players[i];
    const sp = proj.pitchToScreen(pl.nx, pl.ny);
    const fx = Math.round(sp.x);
    const fy = Math.round(sp.y);
    const isAirborne =
      pl.spriteAction === 'header_jump' || pl.spriteAction === 'gk_dive' || pl.spriteAction === 'knockdown_header';
    const isSlide = pl.spriteAction === 'slide_tackle';

    // Tight ground contact AO directly under boots
    const aoRx = Math.max(
      4,
      Math.round((isSlide ? 12.5 : isAirborne ? 6.2 : 7.8) * spriteScale),
    );
    const aoRy = Math.max(2, Math.round(aoRx * 0.36));
    ctx.fillStyle = isAirborne ? 'rgba(8, 16, 12, 0.24)' : 'rgba(8, 16, 12, 0.42)';
    ctx.beginPath();
    ctx.ellipse(fx, fy + Math.round(1 * spriteScale), aoRx, aoRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Directional 42° cast shadow projected toward lower-right (+DX, +DY)
    if (speedMult !== 4) {
      const tierMult = pl.heightTier === 'L' ? 1.12 : pl.heightTier === 'S' ? 0.90 : 1.0;
      const castLen = (isSlide ? 13 : isAirborne ? 14 : 15.5) * tierMult * spriteScale;
      const castOffX = Math.round(
        castLen * STADIUM_SHADOW_CAST_DX * (isAirborne ? 1.15 : 0.72),
      );
      const castOffY = Math.round(
        castLen * STADIUM_SHADOW_CAST_DY * (isAirborne ? 1.15 : 0.72),
      );
      const bodyRx = Math.max(
        5,
        Math.round((isSlide ? 15 : 9.5) * tierMult * spriteScale),
      );
      const bodyRy = Math.max(2.5, Math.round(bodyRx * 0.40));
      const tiltRad = isSlide ? (pl.facingRight ? 0.14 : -0.14) : 0.26;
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
  const shiftPx = bz * 26 * proj.pixelScale;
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

export function drawPixelGoalsBackLayer(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  goalRipple: PitchGoalRippleLike | null,
): void {
  const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H / 2;
  const goalTop = midY - STADIUM_GOAL_HALF_H_PX;
  const goalH = STADIUM_GOAL_HALF_H_PX * 2;
  const goalD = STADIUM_GOAL_DEPTH_PX;
  const SLICES = 22;

  const renderBackSide = (side: 'left' | 'right') => {
    const isRippling = Boolean(goalRipple && goalRipple.side === side);
    const rippleInt = isRippling && goalRipple ? goalRipple.intensity : 0;
    // Impact row inside the goal mouth (pitch Y 0..1 mapped onto the 110px goal height)
    const impactWorldY =
      isRippling && goalRipple && goalRipple.impactY !== undefined
        ? PITCH_WORLD_PAD_Y + goalRipple.impactY * PITCH_WORLD_TURF_H
        : midY;
    const impactFrac = Math.min(0.95, Math.max(0.05, (impactWorldY - goalTop) / goalH));
    const mouthX =
      side === 'left' ? PITCH_WORLD_PAD_X : PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W;
    const outward = side === 'left' ? -1 : 1;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const meshColor = isRippling ? 'rgba(254, 240, 138, 0.52)' : 'rgba(248, 250, 252, 0.24)';
    const dotColor = isRippling ? 'rgba(254, 249, 195, 0.56)' : 'rgba(226, 232, 240, 0.20)';
    const frameColor = isRippling ? 'rgba(251, 191, 36, 0.88)' : 'rgba(203, 213, 225, 0.62)';
    const frameT = Math.max(1, Math.round(1.4 * proj.pixelScale));
    const step = Math.max(4, Math.round(4 * proj.pixelScale));
    const netTopY = Math.round(proj.worldToScreen(mouthX, goalTop).y);

    // Slice-by-slice back net: every slice carries its own spring bulge so the mesh ripples around the
    // impact point (2-layer diamond mesh kept: orthogonal lattice + diagonal weave dots)
    for (let k = 0; k < SLICES; k += 1) {
      const y0w = goalTop + (goalH * k) / SLICES;
      const y1w = goalTop + (goalH * (k + 1)) / SLICES;
      const bulge = isRippling ? computeNetRippleOffset(rippleInt, (k + 0.5) / SLICES, impactFrac) : 0;
      const depth = goalD + bulge;
      const xA = mouthX;
      const xB = mouthX + outward * depth;
      const p0 = proj.worldToScreen(Math.min(xA, xB), y0w);
      const p1 = proj.worldToScreen(Math.max(xA, xB), y1w);
      const sx = Math.round(p0.x);
      const sy = Math.round(p0.y);
      const sw = Math.max(5, Math.round(p1.x) - sx);
      const sh = Math.max(1, Math.round(p1.y) - sy);

      // 3D recess shadow (+ golden glow while rippling)
      ctx.fillStyle = isRippling
        ? `rgba(251, 191, 36, ${(0.18 + rippleInt * 0.22).toFixed(2)})`
        : 'rgba(11, 18, 32, 0.38)';
      ctx.fillRect(sx, sy, sw, sh);
      const backBandW = Math.max(2, Math.round(sw * 0.35));
      ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
      ctx.fillRect(side === 'left' ? sx : sx + sw - backBandW, sy, backBandW, sh);

      // Impact burst around the struck slices
      if (isRippling && rippleInt > 0.55) {
        const near = Math.abs((k + 0.5) / SLICES - impactFrac) < 0.2;
        if (near) {
          const burstAlpha = ((rippleInt - 0.55) / 0.45) * 0.62;
          ctx.fillStyle = `rgba(255, 255, 255, ${burstAlpha.toFixed(2)})`;
          ctx.fillRect(sx + 1, sy, Math.max(2, sw - 2), sh);
        }
      }

      // Orthogonal lattice: horizontal strands every ~1/8 of the goal, 4 vertical strands that follow the bulge
      ctx.fillStyle = meshColor;
      if (k > 0 && k % Math.max(1, Math.round(SLICES / 8)) === 0) {
        ctx.fillRect(sx, sy, sw, 1);
      }
      for (let c = 1; c <= 4; c += 1) {
        const nx = sx + Math.round((sw * c) / 5);
        ctx.fillRect(nx, sy, 1, sh);
      }
      // Diagonal diamond weave dots
      ctx.fillStyle = dotColor;
      for (let yy = sy; yy < sy + sh; yy += 1) {
        const rel = yy - netTopY;
        if (rel < 2 || rel % step !== 2 % step) continue;
        const diagOff = (Math.floor(rel / step) % 2) * Math.max(2, Math.floor(step * 0.5));
        for (let dx = 2 + diagOff; dx < sw - 2; dx += step) {
          ctx.fillRect(sx + dx, yy, 1, 1);
        }
      }

      // Rear back-net frame segment (the stanchion bends with the spring bulge)
      ctx.fillStyle = frameColor;
      ctx.fillRect(side === 'left' ? sx : sx + sw - frameT, sy, frameT, sh);
    }

    // Rear tension guy-ropes from the top/bottom front corners toward the back anchors
    const tl = proj.worldToScreen(mouthX + (side === 'left' ? -goalD : 0), goalTop);
    const br = proj.worldToScreen(mouthX + (side === 'left' ? 0 : goalD), goalTop + goalH);
    const sx = Math.round(tl.x);
    const sy = Math.round(tl.y);
    const sw = Math.max(5, Math.round(br.x) - sx);
    const sh = Math.max(14, Math.round(br.y) - sy);
    const ropeSteps = Math.max(4, Math.min(sw, 12));
    ctx.fillStyle = isRippling ? 'rgba(253, 224, 71, 0.72)' : 'rgba(203, 213, 225, 0.42)';
    for (let k = 0; k < ropeSteps; k += 1) {
      const t = k / Math.max(1, ropeSteps - 1);
      const rx =
        side === 'left'
          ? Math.round(sx + sw - 1 - t * (sw - 2))
          : Math.round(sx + t * (sw - 2));
      const ryTop = Math.round(sy + t * Math.max(4, sh * 0.22));
      const ryBot = Math.round(sy + sh - 1 - t * Math.max(4, sh * 0.22));
      ctx.fillRect(rx, ryTop, 1, 1);
      ctx.fillRect(rx, ryBot, 1, 1);
    }

    // Ground anchor bar
    ctx.fillStyle = frameColor;
    ctx.fillRect(sx, sy + sh - frameT, sw, frameT);
    ctx.fillStyle = isRippling ? 'rgba(254, 240, 138, 0.90)' : 'rgba(148, 163, 184, 0.72)';
    ctx.fillRect(sx, sy + sh - 1, sw, 1);
    ctx.fillRect(sx, sy, sw, 1);

    ctx.restore();
  };

  renderBackSide('left');
  renderBackSide('right');
}

export function drawPixelGoalsFrontLayer(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  goalRipple: PitchGoalRippleLike | null,
): void {
  const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H / 2;
  const goalTop = midY - STADIUM_GOAL_HALF_H_PX;
  const goalH = STADIUM_GOAL_HALF_H_PX * 2;
  const goalD = STADIUM_GOAL_DEPTH_PX;

  const renderFrontSide = (side: 'left' | 'right') => {
    const isRippling = Boolean(goalRipple && goalRipple.side === side);
    const rippleInt = isRippling && goalRipple ? goalRipple.intensity : 0;
    const rippleOffset = isRippling
      ? Math.sin(rippleInt * Math.PI * 7) * 6.5 * rippleInt
      : 0;
    const wx =
      side === 'left'
        ? PITCH_WORLD_PAD_X - goalD - Math.max(0, rippleOffset)
        : PITCH_WORLD_PAD_X + PITCH_WORLD_TURF_W;
    const ww = goalD + Math.abs(rippleOffset);
    const topLeft = proj.worldToScreen(wx, goalTop);
    const sx = Math.round(topLeft.x);
    const sy = Math.round(topLeft.y);
    const sw = Math.max(5, Math.round(ww * proj.pixelScale));
    const sh = Math.max(14, Math.round(goalH * proj.pixelScale));
    const frameT = Math.max(2, Math.round(2.0 * proj.pixelScale));
    const frontPostX = side === 'left' ? sx + sw - frameT : sx;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Front top roof overhang net shimmer & dotted drape weave
    ctx.fillStyle = isRippling
      ? 'rgba(253, 224, 71, 0.28)'
      : 'rgba(248, 250, 252, 0.14)';
    ctx.fillRect(sx, sy, sw, Math.max(2, Math.round(frameT * 1.4)));
    ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
    for (let dx = 2; dx < sw - 2; dx += 4) {
      ctx.fillRect(sx + dx, sy + frameT + 1, 1, 1);
    }

    // Crisp #141016-outlined 2-tone metallic top crossbar & side stanchions
    ctx.fillStyle = '#141016';
    ctx.fillRect(sx - 1, sy - 1, sw + 2, frameT + 2);
    ctx.fillStyle = isRippling ? '#fde047' : '#ffffff';
    ctx.fillRect(sx, sy, sw, Math.max(1, frameT - 1));
    ctx.fillStyle = isRippling ? '#f59e0b' : '#cbd5e1';
    ctx.fillRect(sx, sy + Math.max(1, frameT - 1), sw, 1);

    // 2-tone metallic front upright posts (occluding any player/ball stepping inside net)
    const postH = Math.max(3, Math.round(4.0 * proj.pixelScale));
    for (const postY of [sy - 1, sy + sh - postH]) {
      ctx.fillStyle = '#141016';
      ctx.fillRect(frontPostX - 1, postY - 1, frameT + 3, postH + 2);
      ctx.fillStyle = isRippling ? '#fde047' : '#ffffff';
      ctx.fillRect(frontPostX, postY, frameT + 1, Math.max(1, Math.floor(postH * 0.6)));
      ctx.fillStyle = isRippling ? '#f59e0b' : '#94a3b8';
      ctx.fillRect(frontPostX, postY + Math.max(1, Math.floor(postH * 0.6)), frameT + 1, Math.max(1, postH - Math.floor(postH * 0.6)));
    }

    // Crisp front goal-line crossbar vertical edge with highlight & cool metallic shadow
    ctx.fillStyle = isRippling
      ? 'rgba(253, 224, 71, 0.96)'
      : 'rgba(248, 250, 252, 0.92)';
    ctx.fillRect(frontPostX, sy, Math.max(1, frameT - 1), sh);
    ctx.fillStyle = isRippling
      ? 'rgba(245, 158, 11, 0.85)'
      : 'rgba(148, 163, 184, 0.78)';
    ctx.fillRect(frontPostX + Math.max(1, frameT - 1), sy, 1, sh);

    ctx.restore();
  };

  renderFrontSide('left');
  renderFrontSide('right');
}

// ============================================================================
// 6. Multi-Pass Stadium Lightmap Compositor (multiply + screen, 4x Skipped)
// ============================================================================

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
