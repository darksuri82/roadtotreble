import type { PlayerHeightTier } from '../types/appearance';
import { hexToRgba, mixHex } from './clubhousePixelAtlas';
import {
  PITCH_WORLD_H,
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
  const leftGoalDist = Math.hypot((wx - (padX + 18)) * 0.65, wy - midY);
  if (leftGoalDist < 52) {
    wear = Math.max(wear, (1 - leftGoalDist / 52) * 0.78);
  }
  const rightGoalDist = Math.hypot((wx - (padX + pw - 18)) * 0.65, wy - midY);
  if (rightGoalDist < 52) {
    wear = Math.max(wear, (1 - rightGoalDist / 52) * 0.78);
  }

  // Penalty spots wear
  const lSpotDist = Math.hypot(wx - (padX + spotOffset), wy - midY);
  if (lSpotDist < 24) {
    wear = Math.max(wear, (1 - lSpotDist / 24) * 0.45);
  }
  const rSpotDist = Math.hypot(wx - (padX + pw - spotOffset), wy - midY);
  if (rSpotDist < 24) {
    wear = Math.max(wear, (1 - rSpotDist / 24) * 0.45);
  }

  // Center circle kickoff spot wear
  const centerDist = Math.hypot(wx - midX, wy - midY);
  if (centerDist < 26) {
    wear = Math.max(wear, (1 - centerDist / 26) * 0.40);
  }

  // Top & bottom touchline linesman / winger wear tracks
  const edgeDist = Math.min(wy - padY, padY + ph - wy);
  if (edgeDist < 12) {
    wear = Math.max(wear, (1 - edgeDist / 12) * 0.34);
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
      apronBg: '#091826',
      stripeLight: '#13523a',
      stripeDark: '#0f4430',
      wearDirtColor: '#254229',
      wearScuffColor: '#1a3826',
      lineColor: 'rgba(248, 250, 252, 0.70)',
      vignetteEdgeColor: '#9bb0c6',
      floodlightPrimary: 'rgba(186, 230, 253, 0.22)',
      floodlightSecondary: 'rgba(251, 191, 36, 0.14)',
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
      apronBg: '#0b1c19',
      stripeLight: '#145338',
      stripeDark: '#10452e',
      wearDirtColor: '#2b4728',
      wearScuffColor: '#1e3a24',
      lineColor: 'rgba(248, 250, 252, 0.68)',
      vignetteEdgeColor: '#b8c4cc',
      floodlightPrimary: 'rgba(254, 243, 199, 0.20)',
      floodlightSecondary: 'rgba(147, 197, 253, 0.14)',
      floodlightAlpha: 0.88,
      ledAccentA: '#f59e0b',
      ledAccentB: '#e2e8f0',
    };
  }
  if (isBigMatch) {
    return {
      theme,
      isNightMatch: true,
      surroundBg: '#081214',
      apronBg: '#081d18',
      stripeLight: '#145439',
      stripeDark: '#10462f',
      wearDirtColor: '#284527',
      wearScuffColor: '#1b3a24',
      lineColor: 'rgba(248, 250, 252, 0.64)',
      vignetteEdgeColor: '#aebec4',
      floodlightPrimary: 'rgba(224, 242, 254, 0.18)',
      floodlightSecondary: 'rgba(254, 240, 138, 0.11)',
      floodlightAlpha: 0.82,
      ledAccentA: '#34d399',
      ledAccentB: '#38bdf8',
    };
  }
  // Regular crisp daylight / late-afternoon league match
  return {
    theme,
    isNightMatch: false,
    surroundBg: '#091411',
    apronBg: '#081f17',
    stripeLight: '#175a3d',
    stripeDark: '#124a32',
    wearDirtColor: '#2c4a28',
    wearScuffColor: '#1f4127',
    lineColor: 'rgba(241, 245, 249, 0.60)',
    vignetteEdgeColor: '#ccd6ca',
    floodlightPrimary: 'rgba(255, 251, 224, 0.17)',
    floodlightSecondary: 'rgba(186, 230, 253, 0.08)',
    floodlightAlpha: 0.74,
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

    // Subtle pixel track texture along outer edge
    wctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    wctx.fillRect(0, 22, PITCH_WORLD_W, 1);
    wctx.fillRect(0, PITCH_WORLD_H - 23, PITCH_WORLD_W, 1);

    // 2. Top & Bottom Pixel LED Advertising Boards
    const ledColors = [
      profile.ledAccentA,
      params.homeColor,
      profile.ledAccentB,
      params.awayColor,
    ];
    for (let sx = 52; sx < PITCH_WORLD_W - 52; sx += 76) {
      const col = ledColors[((sx - 52) / 76) % ledColors.length];
      const boardW = Math.min(68, PITCH_WORLD_W - 52 - sx);
      if (boardW < 18) break;

      // Top LED board (above top technical area)
      wctx.fillStyle = '#090d16';
      wctx.fillRect(sx - 1, 6, boardW + 2, 10);
      wctx.fillStyle = mixHex('#0e1726', col, 0.42);
      wctx.fillRect(sx, 7, boardW, 8);
      wctx.fillStyle = hexToRgba(col, 0.72);
      wctx.fillRect(sx + 2, 8, boardW - 4, 2);
      wctx.fillStyle = 'rgba(248, 250, 252, 0.25)';
      wctx.fillRect(sx + 6, 12, Math.max(4, boardW - 14), 1);

      // Bottom LED board
      wctx.fillStyle = '#090d16';
      wctx.fillRect(sx - 1, PITCH_WORLD_H - 16, boardW + 2, 10);
      wctx.fillStyle = mixHex('#0e1726', col, 0.40);
      wctx.fillRect(sx, PITCH_WORLD_H - 15, boardW, 8);
      wctx.fillStyle = hexToRgba(col, 0.68);
      wctx.fillRect(sx + 2, PITCH_WORLD_H - 14, boardW - 4, 2);
    }

    // 3. Dark stadium turf apron & crisp border curb
    wctx.fillStyle = profile.apronBg;
    wctx.fillRect(
      PITCH_WORLD_PAD_X - 6,
      PITCH_WORLD_PAD_Y - 5,
      PITCH_WORLD_TURF_W + 12,
      PITCH_WORLD_TURF_H + 10,
    );

    // Home & Away Technical Areas + Pixel Dugouts along top touchline apron
    const drawDugout = (dx: number, teamColor: string) => {
      // 42° shadow below dugout
      wctx.fillStyle = 'rgba(4, 9, 8, 0.50)';
      wctx.fillRect(dx + 3, 21, 56, 8);
      // Canopy frame
      wctx.fillStyle = '#141016';
      wctx.fillRect(dx, 18, 56, 9);
      wctx.fillStyle = '#1e293b';
      wctx.fillRect(dx + 1, 19, 54, 7);
      wctx.fillStyle = '#475569';
      wctx.fillRect(dx + 1, 19, 54, 2);
      // Team seats inside bench
      for (let seat = 0; seat < 5; seat += 1) {
        wctx.fillStyle = teamColor;
        wctx.fillRect(dx + 6 + seat * 9, 22, 6, 3);
      }
      // Dashed technical area boundary
      wctx.fillStyle = 'rgba(248, 250, 252, 0.36)';
      for (let tx = dx - 4; tx <= dx + 60; tx += 6) {
        wctx.fillRect(tx, 29, 3, 1);
      }
    };
    drawDugout(430, params.homeColor);
    drawDugout(794, params.awayColor);

    // 4. 16 Mowed Vertical Turf Stripes across 1200x560 FIFA pitch
    const stripeW = PITCH_WORLD_TURF_W / STADIUM_TURF_STRIPE_COUNT; // 75
    for (let i = 0; i < STADIUM_TURF_STRIPE_COUNT; i += 1) {
      wctx.fillStyle = i % 2 === 0 ? profile.stripeLight : profile.stripeDark;
      wctx.fillRect(
        PITCH_WORLD_PAD_X + i * stripeW,
        PITCH_WORLD_PAD_Y,
        stripeW,
        PITCH_WORLD_TURF_H,
      );
    }

    // 5. Bayer 4x4 Ordered Dithering Turf Wear (goalmouths, spots, touchlines)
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
          wctx.fillStyle = wear > 0.45 ? profile.wearDirtColor : profile.wearScuffColor;
          wctx.fillRect(wx, wy, 2, 2);
        }
      }
    }

    // 6. Subtle deterministic grass blade pixel texture (micro crisp detail)
    for (let y = yStart + 4; y < yEnd - 3; y += 9) {
      for (let x = xStart + 6; x < xEnd - 4; x += 11) {
        const h = ((x * 37 + y * 17) >>> 0) % 9;
        if (h < 3) {
          wctx.fillStyle =
            h === 0
              ? 'rgba(255, 250, 210, 0.07)'
              : h === 1
                ? 'rgba(8, 22, 16, 0.16)'
                : 'rgba(52, 211, 153, 0.06)';
          wctx.fillRect(x + h * 2, y + (h % 2), h === 0 ? 2 : 1, 1);
        }
      }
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
          ? 'rgba(251, 191, 36, 0.40)'
          : 'rgba(245, 158, 11, 0.34)',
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

    // 9. Wind-swept pixel corner flags with 42° shadow
    const corners: ReadonlyArray<[number, number, number]> = [
      [xStart, yStart, 1],
      [x1, yStart, 1],
      [xStart, y1, 1],
      [x1, y1, 1],
    ];
    for (const [cxFlag, cyFlag] of corners) {
      // Cast shadow from flag pole along 42° light direction
      wctx.fillStyle = 'rgba(6, 14, 10, 0.36)';
      wctx.fillRect(cxFlag + 1, cyFlag, 7, 2);
      // Pole & pennant (#141016 outline)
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

    // Soft stand-shadow edge darkening that highlights center pitch under multiply
    const cx = PITCH_WORLD_W * 0.5;
    const cy = PITCH_WORLD_H * 0.5;
    const grad = mctx.createRadialGradient(
      cx,
      cy,
      PITCH_WORLD_TURF_H * 0.42,
      cx,
      cy,
      PITCH_WORLD_W * 0.66,
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.72, mixHex('#ffffff', profile.vignetteEdgeColor, 0.38));
    grad.addColorStop(1, profile.vignetteEdgeColor);
    mctx.fillStyle = grad;
    mctx.fillRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_H);

    // Subtle upper stand roof shadow band along top apron
    const topBand = mctx.createLinearGradient(0, 0, 0, PITCH_WORLD_PAD_Y + 34);
    topBand.addColorStop(0, mixHex('#ffffff', profile.vignetteEdgeColor, 0.55));
    topBand.addColorStop(1, 'rgba(255, 255, 255, 0)');
    mctx.fillStyle = topBand;
    mctx.fillRect(0, 0, PITCH_WORLD_W, PITCH_WORLD_PAD_Y + 34);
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
      tx: number,
      ty: number,
      widthSpread: number,
      color: string,
    ) => {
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
    const goalTop = midY - 55;
    const goalBot = midY + 55;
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
    const isAirborne = pl.spriteAction === 'header_jump' || pl.spriteAction === 'gk_dive';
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
// 4. Two-Layer 3D Pixel Goals (Back Net Pre-YSort + Front Posts Post-YSort)
// ============================================================================

export function drawPixelGoalsBackLayer(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  goalRipple: { side: 'left' | 'right'; intensity: number } | null,
): void {
  const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H / 2;
  const goalTop = midY - 55;
  const goalH = 110;
  const goalD = 24;

  const renderBackSide = (side: 'left' | 'right') => {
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

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 3D net recess shadow
    ctx.fillStyle = isRippling
      ? `rgba(251, 191, 36, ${(0.18 + rippleInt * 0.22).toFixed(2)})`
      : 'rgba(11, 18, 32, 0.38)';
    ctx.fillRect(sx, sy, sw, sh);

    const backBandW = Math.max(2, Math.round(sw * 0.35));
    ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
    ctx.fillRect(side === 'left' ? sx : sx + sw - backBandW, sy + 1, backBandW, sh - 2);

    // Goal impact white burst inside net
    if (isRippling && rippleInt > 0.55) {
      const burstAlpha = ((rippleInt - 0.55) / 0.45) * 0.62;
      ctx.fillStyle = `rgba(255, 255, 255, ${burstAlpha.toFixed(2)})`;
      ctx.fillRect(
        sx + 1,
        sy + Math.round(sh * 0.22),
        Math.max(2, sw - 2),
        Math.round(sh * 0.56),
      );
    }

    // Rear net lattice mesh
    ctx.fillStyle = isRippling
      ? 'rgba(254, 240, 138, 0.50)'
      : 'rgba(248, 250, 252, 0.24)';
    for (let r = 1; r <= 7; r += 1) {
      const ny = sy + Math.round((sh * r) / 8);
      ctx.fillRect(sx, ny, sw, 1);
    }
    for (let c = 1; c <= 4; c += 1) {
      const nx = sx + Math.round((sw * c) / 5);
      ctx.fillRect(nx, sy, 1, sh);
    }

    // Rear back-net frame & stanchions
    const frameT = Math.max(1, Math.round(1.4 * proj.pixelScale));
    ctx.fillStyle = isRippling ? 'rgba(251, 191, 36, 0.86)' : 'rgba(203, 213, 225, 0.55)';
    ctx.fillRect(side === 'left' ? sx : sx + sw - frameT, sy, frameT, sh);
    ctx.fillRect(sx, sy + sh - frameT, sw, frameT);

    ctx.restore();
  };

  renderBackSide('left');
  renderBackSide('right');
}

export function drawPixelGoalsFrontLayer(
  ctx: CanvasRenderingContext2D,
  proj: PitchCameraProjection,
  goalRipple: { side: 'left' | 'right'; intensity: number } | null,
): void {
  const midY = PITCH_WORLD_PAD_Y + PITCH_WORLD_TURF_H / 2;
  const goalTop = midY - 55;
  const goalH = 110;
  const goalD = 24;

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

    // Front top roof overhang net shimmer
    ctx.fillStyle = isRippling
      ? 'rgba(253, 224, 71, 0.28)'
      : 'rgba(248, 250, 252, 0.12)';
    ctx.fillRect(sx, sy, sw, Math.max(2, Math.round(frameT * 1.4)));

    // Crisp #141016-outlined top crossbar & side stanchions
    ctx.fillStyle = '#141016';
    ctx.fillRect(sx - 1, sy - 1, sw + 2, frameT + 2);
    ctx.fillStyle = isRippling ? '#fde047' : '#f1f5f9';
    ctx.fillRect(sx, sy, sw, frameT);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(sx, sy + Math.max(1, frameT - 1), sw, 1);

    // Front upright posts (occluding any player/ball stepping inside net)
    const postH = Math.max(3, Math.round(4.0 * proj.pixelScale));
    for (const postY of [sy - 1, sy + sh - postH]) {
      ctx.fillStyle = '#141016';
      ctx.fillRect(frontPostX - 1, postY - 1, frameT + 3, postH + 2);
      ctx.fillStyle = isRippling ? '#fbbf24' : '#ffffff';
      ctx.fillRect(frontPostX, postY, frameT + 1, postH);
    }

    // Crisp front goal-line crossbar vertical edge
    ctx.fillStyle = isRippling
      ? 'rgba(253, 224, 71, 0.94)'
      : 'rgba(248, 250, 252, 0.88)';
    ctx.fillRect(frontPostX, sy, Math.max(2, frameT), sh);

    ctx.restore();
  };

  renderFrontSide('left');
  renderFrontSide('right');
}

// ============================================================================
// 5. Multi-Pass Stadium Lightmap Compositor (multiply + screen, 4x Skipped)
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
    ctx.globalAlpha = speedMult === 2 ? 0.65 : 1.0;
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
