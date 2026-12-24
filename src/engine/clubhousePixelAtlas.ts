import { CABINET_THEMES } from '../components/common/cabinetThemes';
import { guardClubKitContrast } from '../components/common/PixelManagerAvatar';
import type {
  ClubhouseTilesetAdapter,
  GroundTileId,
  OverheadKind,
  OverheadPlacement,
  PropKind,
  PropPlacement,
  PropRenderOptions,
} from '../types/clubhouse';

export const CLUBHOUSE_TILE_SIZE = 16;

function createOffscreen(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function hashTile(tx: number, ty: number, salt = 0): number {
  let h = (tx * 374761393 + ty * 668265263 + salt * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function parseHexRgb(hex: string): readonly [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

/** Mixes a hex color darker (<1) or lighter (>1) for crisp 3-tone shading */
export function shadeHex(hex: string, factor: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * factor)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * factor)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/** Smoothly blends two hex colors (`t = 0` -> `hexA`, `t = 1` -> `hexB`). */
export function mixHex(hexA: string, hexB: string, t: number): string {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) return hexA;
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * clamped);
  const g = Math.round(a[1] + (b[1] - a[1]) * clamped);
  const bl = Math.round(a[2] + (b[2] - a[2]) * clamped);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

/** Converts a hex color into an `rgba(r, g, b, alpha)` string for canvas lighting fills. */
export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha)).toFixed(2);
  if (!rgb) return `rgba(255, 255, 255, ${clamped})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamped})`;
}

/**
 * Renders ONE seamless, continuous executive woven carpet across a multi-tile rectangle
 * (zero tile-grid repetition, crisp gold braided border, subtle woven diamond sheen).
 */
export function drawSeamlessExecutiveCarpet(
  ctx: CanvasRenderingContext2D,
  rect: { minTx: number; maxTx: number; minTy: number; maxTy: number },
  clubPrimary: string,
  clubSecondary: string,
): void {
  const x = rect.minTx * CLUBHOUSE_TILE_SIZE + 2;
  const y = rect.minTy * CLUBHOUSE_TILE_SIZE + 2;
  const w = (rect.maxTx - rect.minTx + 1) * CLUBHOUSE_TILE_SIZE - 4;
  const h = (rect.maxTy - rect.minTy + 1) * CLUBHOUSE_TILE_SIZE - 4;

  const kit = guardClubKitContrast(clubPrimary, clubSecondary);
  const deep = shadeHex(kit.primary, 0.56);
  const mid = shadeHex(kit.primary, 0.72);
  const soft = shadeHex(kit.primary, 0.84);

  // Soft floor contact shadow around carpet
  px(ctx, x + 1, y + 2, w, h, 'rgba(20, 14, 10, 0.25)');
  // Outer hem & fringe ticks on left/right edges
  px(ctx, x, y, w, h, '#2c1e16');
  px(ctx, x + 1, y + 1, w - 2, h - 2, deep);
  // Subtle gold inner border frame
  px(ctx, x + 4, y + 4, w - 8, h - 8, '#c59b46');
  px(ctx, x + 5, y + 5, w - 10, h - 10, mid);
  px(ctx, x + 7, y + 7, w - 14, h - 14, '#926f2b');
  px(ctx, x + 8, y + 8, w - 16, h - 16, mid);

  // Subtle woven diamond luster (very gentle low-contrast sheen)
  for (let py = y + 12; py < y + h - 12; py += 8) {
    for (let pxX = x + 12 + (((py - y) / 8) % 2) * 4; pxX < x + w - 12; pxX += 8) {
      px(ctx, pxX, py, 2, 1, soft);
      px(ctx, pxX + 1, py + 1, 1, 1, deep);
    }
  }

  // Corner gold medallions
  const corners = [
    [x + 6, y + 6],
    [x + w - 10, y + 6],
    [x + 6, y + h - 10],
    [x + w - 10, y + h - 10],
  ];
  for (const [cx, cy] of corners) {
    px(ctx, cx, cy, 4, 4, '#dfb860');
    px(ctx, cx + 1, cy + 1, 2, 2, deep);
  }

  // v12.40 2x: gold border bevel, fine pile sheen and gold-knotted cream tassels on both ends
  hpx(ctx, x + 4, y + 4, w - 8, 0.5, '#f2d27e');
  hpx(ctx, x + 4, y + h - 4.5, w - 8, 0.5, '#8d6a26');
  hpx(ctx, x + 1, y + 1, w - 2, 0.5, shadeHex(kit.primary, 0.66));
  for (let py = y + 10.5; py < y + h - 10; py += 4) {
    for (let pxX = x + 10.5 + ((py - y) % 8 === 2.5 ? 2 : 0); pxX < x + w - 10; pxX += 4) {
      hpx(ctx, pxX, py, 0.5, 0.5, soft);
    }
  }
  for (let fy = y + 1.5; fy < y + h - 1.5; fy += 2) {
    hpx(ctx, x - 1.5, fy, 1.5, 0.5, '#e6dac4');
    hpx(ctx, x - 0.5, fy, 0.5, 1, '#d4a640');
    hpx(ctx, x + w, fy, 1.5, 0.5, '#e6dac4');
    hpx(ctx, x + w, fy, 0.5, 1, '#d4a640');
  }
}

/**
 * Renders ONE seamless pro-club dressing room centerpiece carpet with trimmed club piping,
 * delicate woven velvet pile, and an illuminated center Club Crest medallion.
 */
export function drawSeamlessLockerClubRug(
  ctx: CanvasRenderingContext2D,
  rect: { minTx: number; maxTx: number; minTy: number; maxTy: number },
  clubPrimary: string,
  clubSecondary: string,
): void {
  const x = rect.minTx * CLUBHOUSE_TILE_SIZE + 2;
  const y = rect.minTy * CLUBHOUSE_TILE_SIZE + 2;
  const w = (rect.maxTx - rect.minTx + 1) * CLUBHOUSE_TILE_SIZE - 4;
  const h = (rect.maxTy - rect.minTy + 1) * CLUBHOUSE_TILE_SIZE - 4;

  const kit = guardClubKitContrast(clubPrimary, clubSecondary);
  const outerRim = '#090d16';
  const baseDeep = mixHex('#0d1322', kit.primary, 0.36);
  const fieldMid = mixHex('#141c30', kit.primary, 0.52);
  const pileSheen = mixHex('#1c2740', kit.primary, 0.62);
  const accentFrame = mixHex(kit.primary, '#ffffff', 0.18);

  // Grounded contact shadow & dark stitched edge
  px(ctx, x + 1, y + 2, w, h, 'rgba(4, 7, 14, 0.45)');
  px(ctx, x, y, w, h, outerRim);
  px(ctx, x + 1, y + 1, w - 2, h - 2, baseDeep);

  // Double club accent border frame
  px(ctx, x + 3, y + 3, w - 6, h - 6, kit.trim);
  px(ctx, x + 4, y + 4, w - 8, h - 8, fieldMid);
  px(ctx, x + 6, y + 6, w - 12, h - 12, accentFrame);
  px(ctx, x + 7, y + 7, w - 14, h - 14, fieldMid);

  // Soft velvet micro-pile weave (ultra low-contrast so NPCs stand out clearly)
  for (let py = y + 10; py < y + h - 10; py += 6) {
    for (let pxX = x + 10 + (((py - y) / 6) % 2) * 3; pxX < x + w - 10; pxX += 6) {
      px(ctx, pxX, py, 2, 1, pileSheen);
    }
  }

  // Geometric L-brackets in the 4 inner corners
  px(ctx, x + 9, y + 9, 8, 1, kit.trim);
  px(ctx, x + 9, y + 9, 1, 7, kit.trim);
  px(ctx, x + w - 17, y + 9, 8, 1, kit.trim);
  px(ctx, x + w - 10, y + 9, 1, 7, kit.trim);
  px(ctx, x + 9, y + h - 10, 8, 1, kit.trim);
  px(ctx, x + 9, y + h - 16, 1, 7, kit.trim);
  px(ctx, x + w - 17, y + h - 10, 8, 1, kit.trim);
  px(ctx, x + w - 10, y + h - 16, 1, 7, kit.trim);

  // Subtle horizontal wing lines leading to center crest
  const cx = Math.round(x + w / 2);
  const cy = Math.round(y + h / 2);
  const wingLen = Math.max(8, Math.floor((w - 56) / 2));
  if (w >= 90) {
    px(ctx, cx - 14 - wingLen, cy, wingLen, 1, hexToRgba(kit.trim, 0.45));
    px(ctx, cx + 14, cy, wingLen, 1, hexToRgba(kit.trim, 0.45));
  }

  // Pixel Club Crest Shield centered inside the rug
  if (h >= 36) {
    // Soft halo backing
    px(ctx, cx - 9, cy - 9, 18, 18, baseDeep);
    // Shield silhouette (14x15)
    px(ctx, cx - 7, cy - 6, 14, 9, outerRim);
    px(ctx, cx - 6, cy + 3, 12, 3, outerRim);
    px(ctx, cx - 4, cy + 6, 8, 2, outerRim);
    px(ctx, cx - 2, cy + 8, 4, 1, outerRim);
    // Shield gold/trim border
    px(ctx, cx - 6, cy - 5, 12, 8, kit.trim);
    px(ctx, cx - 5, cy + 3, 10, 2, kit.trim);
    px(ctx, cx - 3, cy + 5, 6, 2, kit.trim);
    px(ctx, cx - 1, cy + 7, 2, 1, kit.trim);
    // Split interior crest colors
    px(ctx, cx - 5, cy - 4, 5, 7, kit.primary);
    px(ctx, cx, cy - 4, 5, 7, kit.secondary);
    px(ctx, cx - 4, cy + 3, 4, 2, kit.primary);
    px(ctx, cx, cy + 3, 4, 2, kit.secondary);
    px(ctx, cx - 2, cy + 5, 2, 2, kit.primary);
    px(ctx, cx, cy + 5, 2, 2, kit.secondary);
    // Crisp crown star pixels atop crest
    px(ctx, cx - 3, cy - 8, 1, 2, '#fde047');
    px(ctx, cx, cy - 9, 1, 3, '#fde047');
    px(ctx, cx + 2, cy - 8, 1, 2, '#fde047');
    px(ctx, cx - 2, cy - 7, 5, 1, '#eab308');
  }
}

/**
 * Renders ONE seamless stadium tunnel walk-out runner with metallic guide channels,
 * recessed side LED guide strips, and animated chevron guide markers toward the pitch.
 */
export function drawSeamlessStadiumTunnelCarpet(
  ctx: CanvasRenderingContext2D,
  rect: { minTx: number; maxTx: number; minTy: number; maxTy: number },
  venueTheme: 'home' | 'away' | 'neutral_final',
  lockerPrimary: string,
  lockerSecondary: string,
  tunnelPrimary: string,
  tunnelSecondary: string,
  timeSec: number,
): void {
  const x = rect.minTx * CLUBHOUSE_TILE_SIZE;
  const y = rect.minTy * CLUBHOUSE_TILE_SIZE + 2;
  const w = (rect.maxTx - rect.minTx + 1) * CLUBHOUSE_TILE_SIZE;
  const h = (rect.maxTy - rect.minTy + 1) * CLUBHOUSE_TILE_SIZE - 4;

  const homeKit = guardClubKitContrast(lockerPrimary, lockerSecondary);
  const tunnelKit = guardClubKitContrast(tunnelPrimary, tunnelSecondary);
  const isFinal = venueTheme === 'neutral_final';

  // Dark brushed-steel floor border rails along top & bottom edges
  px(ctx, x, y, w, h, '#0b101b');
  px(ctx, x, y + 1, w, 1, '#263246');
  px(ctx, x, y + h - 2, w, 1, '#263246');

  // Side LED strip channels
  const topLed = isFinal ? homeKit.primary : mixHex(tunnelKit.primary, '#ffffff', 0.35);
  const botLed = isFinal ? tunnelKit.primary : mixHex(tunnelKit.primary, '#ffffff', 0.35);
  px(ctx, x + 1, y + 2, w - 2, 1, topLed);
  px(ctx, x + 1, y + h - 3, w - 2, 1, botLed);

  // Main woven tunnel runner carpet
  const runnerDeep = isFinal
    ? '#0e1730'
    : mixHex('#101727', tunnelKit.primary, 0.44);
  const runnerMid = isFinal
    ? '#162447'
    : mixHex('#162035', tunnelKit.primary, 0.56);
  const innerRail = isFinal ? '#eab308' : tunnelKit.trim;

  px(ctx, x, y + 4, w, h - 8, runnerDeep);
  px(ctx, x, y + 6, w, h - 12, runnerMid);
  px(ctx, x, y + 7, w, 1, innerRail);
  px(ctx, x, y + h - 8, w, 1, innerRail);
  if (isFinal) {
    px(ctx, x, y + 8, w, 1, '#fef08a');
    px(ctx, x, y + h - 9, w, 1, '#fef08a');
  }

  // Animated progressive floor chevron lights pointing east toward stadium pitch
  const cy = Math.round(y + h / 2);
  const stepSpacing = 36;
  const activeIdx = Math.floor(timeSec * 3.5) % Math.max(1, Math.floor(w / stepSpacing));
  let idx = 0;
  for (let pxX = x + 18; pxX < x + w - 18; pxX += stepSpacing) {
    const lit = idx === activeIdx;
    const chevColor = lit
      ? isFinal
        ? '#fef08a'
        : mixHex(tunnelKit.trim, '#ffffff', 0.5)
      : hexToRgba(innerRail, 0.28);
    px(ctx, pxX, cy - 3, 2, 1, chevColor);
    px(ctx, pxX + 2, cy - 2, 2, 1, chevColor);
    px(ctx, pxX + 4, cy - 1, 2, 2, chevColor);
    px(ctx, pxX + 2, cy + 1, 2, 1, chevColor);
    px(ctx, pxX, cy + 2, 2, 1, chevColor);
    idx += 1;
  }

  // Prestige gold star medallions along neutral final carpet
  if (isFinal) {
    for (let sx = x + 36; sx < x + w - 20; sx += 72) {
      px(ctx, sx - 2, cy - 2, 5, 5, '#0b101b');
      px(ctx, sx - 1, cy - 1, 3, 3, '#f59e0b');
      px(ctx, sx, cy - 2, 1, 5, '#fef08a');
      px(ctx, sx - 2, cy, 5, 1, '#fef08a');
    }
  }
}

/**
 * Draws crisp non-blur architectural ambient ceiling spotlights, wall LED coves,
 * and dramatic pitch-entrance floodlight shafts on the Matchday scene.
 */
export function drawMatchdayAmbientLighting(
  ctx: CanvasRenderingContext2D,
  opts: {
    lockerPrimary: string;
    tunnelPrimary: string;
    venueTheme: 'home' | 'away' | 'neutral_final';
    timeSec: number;
  },
): void {
  ctx.save();

  // 1) Soft club-colored architectural cove wash along locker back wall
  const lockerWash = ctx.createLinearGradient(0, 20, 0, 68);
  lockerWash.addColorStop(0, hexToRgba(opts.lockerPrimary, 0.22));
  lockerWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = lockerWash;
  ctx.fillRect(16, 20, 19 * CLUBHOUSE_TILE_SIZE, 48);

  // 2) Ceiling recessed downlight cones onto locker stations
  for (const lx of [72, 144, 200, 264]) {
    const spot = ctx.createRadialGradient(lx, 44, 4, lx, 68, 44);
    spot.addColorStop(0, 'rgba(254, 249, 195, 0.11)');
    spot.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(lx - 44, 24, 88, 88);
  }

  // 3) Stadium tunnel overhead prestige spotlights
  const tunnelTint =
    opts.venueTheme === 'neutral_final'
      ? 'rgba(253, 224, 71, 0.08)'
      : hexToRgba(opts.tunnelPrimary, 0.11);
  for (const tx of [372, 436, 500]) {
    const pool = ctx.createRadialGradient(tx, 158, 6, tx, 158, 48);
    pool.addColorStop(0, tunnelTint);
    pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(tx - 48, 110, 96, 96);
  }

  // 4) Bright stadium floodlight & pitch glare spilling into tunnel exit
  const pulse = 0.65 + Math.sin(opts.timeSec * 3.8) * 0.2;
  if (opts.venueTheme === 'neutral_final') {
    // Ceremonial overhead spotlight shaft + warm golden halo around the 48x48 trophy podium (cx=456)
    const shaft = ctx.createLinearGradient(456, 20, 456, 112);
    shaft.addColorStop(0, `rgba(254, 249, 195, ${(0.18 * pulse).toFixed(2)})`);
    shaft.addColorStop(0.55, `rgba(253, 224, 71, ${(0.12 * pulse).toFixed(2)})`);
    shaft.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = shaft;
    ctx.fillRect(426, 20, 60, 92);

    const halo = ctx.createRadialGradient(456, 102, 4, 456, 102, 34);
    halo.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
    halo.addColorStop(0.55, 'rgba(251, 191, 36, 0.09)');
    halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(422, 68, 68, 68);
  }

  const pitchGlow = ctx.createLinearGradient(
    33 * CLUBHOUSE_TILE_SIZE,
    0,
    39 * CLUBHOUSE_TILE_SIZE,
    0,
  );
  pitchGlow.addColorStop(0, 'rgba(110, 231, 183, 0)');
  pitchGlow.addColorStop(0.55, `rgba(110, 231, 183, ${(0.16 * pulse).toFixed(2)})`);
  pitchGlow.addColorStop(1, `rgba(254, 249, 195, ${(0.34 * pulse).toFixed(2)})`);
  ctx.fillStyle = pitchGlow;
  ctx.fillRect(
    33 * CLUBHOUSE_TILE_SIZE,
    6 * CLUBHOUSE_TILE_SIZE,
    6 * CLUBHOUSE_TILE_SIZE,
    8 * CLUBHOUSE_TILE_SIZE,
  );

  ctx.restore();
}

/** Draws clean crisp pixel center circle on outdoor pitches */
export function drawOutdoorPitchMarkings(
  ctx: CanvasRenderingContext2D,
  centerPxX: number,
  centerPxY: number,
  radiusPx: number,
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(235, 249, 240, 0.72)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(Math.round(centerPxX) + 0.5, Math.round(centerPxY) + 0.5, radiusPx, 0, Math.PI * 2);
  ctx.stroke();
  px(ctx, centerPxX - 1, centerPxY - 1, 3, 3, '#eefcf3');
  ctx.restore();
}

/**
 * v12.40: the atlas bakes every 16-unit logical tile at ATLAS_PIXEL_SCALE (32x32 real pixels), the
 * same density as the CHAR_RENDER_RES 2 characters, so floors, walls and props share one pixel
 * grid with the 64x64 managers and players. Logical tiles, collisions, portals and A* stay 16.
 */
export const ATLAS_PIXEL_SCALE = 2;
/** Real pixels per baked tile edge (`CLUBHOUSE_TILE_SIZE * ATLAS_PIXEL_SCALE`). */
export const ATLAS_TILE_PX = CLUBHOUSE_TILE_SIZE * ATLAS_PIXEL_SCALE;

type AtlasKit = ReturnType<typeof guardClubKitContrast>;

/** One atlas pixel = 0.5 world units: snaps hi-res detail onto the 2x back-buffer grid. */
function hpx(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(
    Math.round(x * ATLAS_PIXEL_SCALE) / ATLAS_PIXEL_SCALE,
    Math.round(y * ATLAS_PIXEL_SCALE) / ATLAS_PIXEL_SCALE,
    Math.round(w * ATLAS_PIXEL_SCALE) / ATLAS_PIXEL_SCALE,
    Math.round(h * ATLAS_PIXEL_SCALE) / ATLAS_PIXEL_SCALE,
  );
}

function noise01(x: number, y: number, salt: number): number {
  return hashTile(x, y, salt) / 4294967296;
}

/** Outdoor stripe parity for chalk-line tiles (pitch stripes by `tx/2`, academy by `(tx-22)/2`). */
function resolveGrassStripe(tx: number): { academy: boolean; light: boolean } {
  if (tx >= 22) return { academy: true, light: Math.floor((tx - 22) / 2) % 2 === 0 };
  return { academy: false, light: Math.floor(tx / 2) % 2 === 0 };
}

const GRASS_TONES = {
  pitch_light: { base: '#2f7f47', blade: '#3b9256', tip: '#4aa565', shade: '#286f3d' },
  pitch_dark: { base: '#29723f', blade: '#33834b', tip: '#3f965a', shade: '#226236' },
  academy_light: { base: '#318a50', blade: '#3d9c5e', tip: '#4dae6d', shade: '#2a7a46' },
  academy_dark: { base: '#2b7d48', blade: '#358d54', tip: '#41a063', shade: '#246c3e' },
} as const;

/** Soft mowed turf with whole-pixel blade clusters (no per-tile dot grid). */
function paintTurf(
  ctx: CanvasRenderingContext2D,
  tone: (typeof GRASS_TONES)[keyof typeof GRASS_TONES],
  tx: number,
  ty: number,
): void {
  px(ctx, 0, 0, 32, 32, tone.base);
  // Mow grain: short vertical streaks along the stripe (roller direction), never a full grid
  const grain = mixHex(tone.base, tone.blade, 0.38);
  for (let x = 1; x < 32; x += 3) {
    const y0 = Math.floor(noise01(tx * 11 + x, ty, 37) * 24);
    px(ctx, x, y0, 1, 4 + (x % 3), grain);
  }
  // Blade clusters: 2-3px tufts with a lit tip and a shaded root
  for (let i = 0; i < 9; i += 1) {
    const bx = Math.floor(noise01(tx * 9 + i, ty, 41) * 30) + 1;
    const by = Math.floor(noise01(tx, ty * 9 + i, 43) * 28) + 2;
    px(ctx, bx, by, 1, 2, tone.blade);
    px(ctx, bx, by - 1, 1, 1, tone.tip);
    px(ctx, bx + 1, by + 1, 1, 1, tone.blade);
    px(ctx, bx, by + 2, 1, 1, tone.shade);
  }
  for (let i = 0; i < 5; i += 1) {
    const sx = Math.floor(noise01(tx * 5 + i, ty, 47) * 30) + 1;
    const sy = Math.floor(noise01(tx, ty * 5 + i, 53) * 30) + 1;
    px(ctx, sx, sy, 2, 1, tone.shade);
  }
}

type ChalkStroke = readonly [x: number, y: number, w: number, h: number, horizontal: boolean];

/** Chalk of every line tile, in 32px atlas units. Strokes run to the tile edge wherever the next tile carries on. */
const CHALK_STROKES = {
  grass_line_h: [[0, 14, 32, 3, true]],
  grass_line_v: [[14, 0, 3, 32, false]],
  grass_line_tl: [[14, 14, 18, 3, true], [14, 14, 3, 18, false]],
  grass_line_tr: [[0, 14, 17, 3, true], [14, 14, 3, 18, false]],
  grass_line_bl: [[14, 14, 18, 3, true], [14, 0, 3, 17, false]],
  grass_line_br: [[0, 14, 17, 3, true], [14, 0, 3, 17, false]],
  grass_line_t_top: [[0, 14, 32, 3, true], [14, 14, 3, 18, false]],
  grass_line_t_bottom: [[0, 14, 32, 3, true], [14, 0, 3, 17, false]],
  grass_goal_v_l: [[0, 0, 3, 32, false]],
  grass_goal_tl: [[0, 14, 32, 3, true], [0, 14, 3, 18, false]],
  grass_goal_bl: [[0, 14, 32, 3, true], [0, 0, 3, 17, false]],
  grass_goal_v_r: [[29, 0, 3, 32, false]],
  grass_goal_tr: [[0, 14, 32, 3, true], [29, 14, 3, 18, false]],
  grass_goal_br: [[0, 14, 32, 3, true], [29, 0, 3, 17, false]],
  // the halfway line runs through the centre spot
  grass_spot: [[14, 0, 3, 32, false], [13, 13, 5, 5, true]],
} as const satisfies Partial<Record<GroundTileId, readonly ChalkStroke[]>>;

function paintChalk(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  horizontal: boolean,
  grassShade: string,
): void {
  px(ctx, x, y, w, h, '#e9f5ec');
  if (horizontal) {
    px(ctx, x, y, w, 1, '#f7fcf8');
    px(ctx, x, y + h, w, 1, mixHex('#c3e0cc', grassShade, 0.35));
  } else {
    px(ctx, x, y, 1, h, '#f7fcf8');
    px(ctx, x + w, y, 1, h, mixHex('#c3e0cc', grassShade, 0.35));
  }
}

/** Raised wood panel with a top-left light bevel and a bottom-right shadow bevel. */
function paintPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  face: string,
  light: string,
  dark: string,
): void {
  px(ctx, x, y, w, h, face);
  px(ctx, x, y, w, 1, light);
  px(ctx, x, y, 1, h, light);
  px(ctx, x, y + h - 1, w, 1, dark);
  px(ctx, x + w - 1, y, 1, h, dark);
}

/** Lower wall: walnut wainscoting with two raised panels, cap rail and a baseboard (rows y0..31). */
function paintWainscot(ctx: CanvasRenderingContext2D, y0: number): void {
  px(ctx, 0, y0, 32, 32 - y0, '#4a3627');
  px(ctx, 0, y0, 32, 1, '#7a5b44');
  px(ctx, 0, y0 + 1, 32, 1, '#5e4532');
  px(ctx, 0, y0 + 2, 32, 1, '#33251a');
  const panelTop = y0 + 4;
  const panelH = Math.max(3, 27 - panelTop);
  paintPanel(ctx, 2, panelTop, 12, panelH, '#58402f', '#6f533f', '#36271c');
  paintPanel(ctx, 18, panelTop, 12, panelH, '#58402f', '#6f533f', '#36271c');
  px(ctx, 4, panelTop + 1, 5, 1, '#634937');
  px(ctx, 20, panelTop + 1, 5, 1, '#634937');
  px(ctx, 0, 28, 32, 1, '#3d2c1f');
  px(ctx, 0, 29, 32, 1, '#2b1e15');
  px(ctx, 0, 30, 32, 2, '#1b1410');
}

/** Warm plaster with a faint damask stripe and fine trowel grain. */
function paintPlaster(ctx: CanvasRenderingContext2D, y0: number, y1: number, variant: number): void {
  px(ctx, 0, y0, 32, y1 - y0, '#d8d0c1');
  for (let x = 3; x < 32; x += 8) {
    px(ctx, x, y0, 1, y1 - y0, '#d1c9b9');
  }
  for (let i = 0; i < 6; i += 1) {
    const gx = Math.floor(noise01(variant * 7 + i, y0, 61) * 31);
    const gy = y0 + Math.floor(noise01(i, variant * 3 + y1, 67) * Math.max(1, y1 - y0 - 1));
    px(ctx, gx, gy, 2, 1, '#ddd6c8');
  }
}

/** Office herringbone oak (8x16 px boards in a 4-cell period that tiles every 16px). */
function paintHerringboneOak(ctx: CanvasRenderingContext2D, tx: number, ty: number): void {
  const tones = ['#a8794e', '#ad7e53', '#a5764b', '#b08156', '#aa7b50'];
  const cell = 8;
  for (let cy = 0; cy < 4; cy += 1) {
    for (let cx = 0; cx < 4; cx += 1) {
      const gx = tx * 4 + cx;
      const gy = ty * 4 + cy;
      const d = (((gx - gy) % 4) + 4) % 4;
      // board origin (global cells) for tone, and where this cell sits inside the board
      const horizontal = d === 0 || d === 1;
      const ox = d === 1 ? gx - 1 : gx;
      const oy = d === 2 ? gy - 1 : gy;
      const tone = tones[hashTile(ox, oy, 71) % tones.length];
      const x = cx * cell;
      const y = cy * cell;
      px(ctx, x, y, cell, cell, tone);
      const hi = shadeHex(tone, 1.06);
      const lo = shadeHex(tone, 0.84);
      const grain = shadeHex(tone, 0.95);
      if (horizontal) {
        // long edges top/bottom, end joint on the board's right end
        px(ctx, x, y, cell, 1, hi);
        px(ctx, x, y + cell - 1, cell, 1, lo);
        if (d === 1) px(ctx, x + cell - 1, y, 1, cell, lo);
        if (d === 0) px(ctx, x, y + 1, 1, cell - 2, hi);
        const gy0 = y + 2 + (hashTile(ox, oy, 73) % 3);
        px(ctx, x + (d === 0 ? 2 : 0), gy0, d === 0 ? 6 : 5, 1, grain);
      } else {
        px(ctx, x, y, 1, cell, hi);
        px(ctx, x + cell - 1, y, 1, cell, lo);
        if (d === 2) px(ctx, x, y + cell - 1, cell, 1, lo);
        if (d === 3) px(ctx, x + 1, y, cell - 2, 1, hi);
        const gx0 = x + 2 + (hashTile(ox, oy, 79) % 3);
        px(ctx, gx0, y + (d === 3 ? 2 : 0), 1, d === 3 ? 6 : 5, grain);
      }
      if (hashTile(ox, oy, 83) % 11 === 0) {
        // rare knot
        px(ctx, x + 3, y + 3, 2, 1, shadeHex(tone, 0.8));
        px(ctx, x + 3, y + 4, 1, 1, shadeHex(tone, 0.86));
      }
    }
  }
}

function paintHiResGroundTile(
  ctx: CanvasRenderingContext2D,
  tileId: GroundTileId,
  variant: number,
  tx: number,
  ty: number,
  kit: AtlasKit,
): void {
  const clubDark = shadeHex(kit.primary, 0.68);
  const clubLight = shadeHex(kit.primary, 1.18);

  switch (tileId) {
    case 'void': {
      px(ctx, 0, 0, 32, 32, '#0a101b');
      break;
    }
    case 'wall_top': {
      // Seamless dark cornice / roof cap: calm, no per-tile bands (lips are drawn per neighbour)
      px(ctx, 0, 0, 32, 32, '#151d2b');
      for (let i = 0; i < 7; i += 1) {
        const sx = Math.floor(noise01(tx * 7 + i, ty, 89) * 30);
        const sy = Math.floor(noise01(tx, ty * 7 + i, 97) * 31);
        px(ctx, sx, sy, 2, 1, i % 2 === 0 ? '#192232' : '#111827');
      }
      px(ctx, (variant * 11 + 5) % 26 + 2, (variant * 7 + 9) % 24 + 4, 3, 1, '#1a2333');
      break;
    }
    case 'wall_face': {
      px(ctx, 0, 0, 32, 1, '#9c917d');
      px(ctx, 0, 1, 32, 1, '#c9bfac');
      px(ctx, 0, 2, 32, 1, '#ece5d7');
      px(ctx, 0, 3, 32, 1, '#d4cbba');
      paintPlaster(ctx, 4, 12, variant);
      // Club accent rail
      px(ctx, 0, 12, 32, 1, clubLight);
      px(ctx, 0, 13, 32, 2, kit.primary);
      px(ctx, 0, 15, 32, 1, kit.trim);
      px(ctx, 0, 16, 32, 1, '#b8ae9c');
      paintWainscot(ctx, 17);
      break;
    }
    case 'wall_window': {
      paintPlaster(ctx, 0, 24, variant);
      px(ctx, 0, 0, 32, 1, '#9c917d');
      px(ctx, 0, 1, 32, 1, '#c9bfac');
      // Walnut frame with bevel
      px(ctx, 2, 2, 28, 19, '#3b2b20');
      px(ctx, 2, 2, 28, 1, '#5c4433');
      px(ctx, 2, 2, 1, 19, '#5c4433');
      // Sky glass: three soft bands + horizon haze
      px(ctx, 4, 4, 24, 5, '#b4e8ff');
      px(ctx, 4, 9, 24, 4, '#8fd3f7');
      px(ctx, 4, 13, 24, 4, '#6dbbe6');
      px(ctx, 4, 17, 24, 2, '#a9d9c4');
      // Diagonal glare streaks
      for (let i = 0; i < 4; i += 1) {
        px(ctx, 9 + i, 5 + i, 2, 1, '#f2fbff');
        px(ctx, 19 + i, 9 + i, 1, 1, '#e1f6ff');
      }
      // Curtains with folds
      px(ctx, 4, 4, 4, 15, clubDark);
      px(ctx, 24, 4, 4, 15, clubDark);
      px(ctx, 5, 4, 1, 15, kit.primary);
      px(ctx, 7, 4, 1, 15, shadeHex(kit.primary, 0.82));
      px(ctx, 25, 4, 1, 15, kit.primary);
      px(ctx, 27, 4, 1, 15, shadeHex(kit.primary, 0.82));
      px(ctx, 4, 4, 24, 1, shadeHex(kit.primary, 0.6));
      // Mullion + transom
      px(ctx, 15, 4, 2, 15, '#4c3829');
      px(ctx, 15, 4, 1, 15, '#6b5140');
      px(ctx, 8, 11, 16, 1, '#4c3829');
      // Polished sill
      px(ctx, 0, 21, 32, 1, '#c8a684');
      px(ctx, 0, 22, 32, 2, '#977557');
      px(ctx, 0, 24, 32, 1, '#5b4231');
      paintWainscot(ctx, 25);
      break;
    }
    case 'wall_door': {
      px(ctx, 0, 0, 32, 32, '#2f3a4b');
      px(ctx, 2, 4, 28, 22, '#465770');
      px(ctx, 4, 6, 24, 18, '#5a6e8a');
      px(ctx, 4, 6, 24, 1, '#7b8fac');
      px(ctx, 0, 0, 32, 4, '#202938');
      px(ctx, 0, 3, 32, 1, '#334155');
      // Emerald guide strip and brass threshold
      px(ctx, 8, 13, 16, 4, '#1f9e73');
      px(ctx, 8, 13, 16, 1, '#5eead4');
      px(ctx, 0, 26, 32, 4, '#b8913f');
      px(ctx, 0, 26, 32, 1, '#ecd08a');
      px(ctx, 0, 30, 32, 2, '#6b5320');
      break;
    }
    case 'exterior_roof': {
      // Standing-seam slate roof, darker at the ridge
      px(ctx, 0, 0, 32, 32, '#1c2739');
      px(ctx, 0, 0, 32, 10, '#18212f');
      for (let x = 0; x < 32; x += 8) {
        px(ctx, x + 6, 0, 1, 32, '#2c3a54');
        px(ctx, x + 7, 0, 1, 32, '#121a27');
      }
      for (let i = 0; i < 5; i += 1) {
        px(ctx, Math.floor(noise01(tx * 5 + i, ty, 101) * 30), Math.floor(noise01(tx, i, 103) * 30), 2, 1, '#202c40');
      }
      if (ty % 2 === 1) {
        // eave: gutter shadow, club fascia, trim
        px(ctx, 0, 24, 32, 1, '#0d131e');
        px(ctx, 0, 25, 32, 4, kit.primary);
        px(ctx, 0, 25, 32, 1, clubLight);
        px(ctx, 0, 29, 32, 1, kit.trim);
        px(ctx, 0, 30, 32, 2, '#3a465a');
      }
      break;
    }
    case 'exterior_wall':
    case 'exterior_window':
    case 'exterior_door': {
      const upper = ty % 2 === 0;
      // Ashlar stone: 16x8 blocks, half-bond rows, tone per block (edge halves share one tone)
      for (let row = 0; row < 4; row += 1) {
        const y = row * 8;
        const offset = row % 2 === 1;
        const starts = offset ? [0, 8, 24] : [0, 16];
        for (let b = 0; b < starts.length; b += 1) {
          const x0 = starts[b];
          const x1 = b + 1 < starts.length ? starts[b + 1] : 32;
          const edge = offset && (b === 0 || b === starts.length - 1);
          const tone = edge
            ? '#c3bcb0'
            : ['#c6bfb3', '#bfb8ab', '#cac3b7'][hashTile(tx * 4 + b, ty * 4 + row, 107) % 3];
          px(ctx, x0, y, x1 - x0, 8, tone);
          px(ctx, x0, y, x1 - x0, 1, shadeHex(tone, 1.06));
          px(ctx, x0, y + 7, x1 - x0, 1, '#a59e92');
          if (!(edge && b === starts.length - 1)) px(ctx, x1 - 1, y, 1, 8, '#a8a195');
        }
      }
      if (upper) {
        px(ctx, 0, 0, 32, 2, '#a39c90');
        px(ctx, 0, 2, 32, 1, '#d6d0c5');
      } else {
        px(ctx, 0, 21, 32, 1, clubLight);
        px(ctx, 0, 22, 32, 3, kit.primary);
        px(ctx, 0, 25, 32, 1, kit.trim);
        px(ctx, 0, 26, 32, 4, '#4a5568');
        px(ctx, 0, 26, 32, 1, '#5e6a7d');
        px(ctx, 0, 30, 32, 2, '#2d3748');
      }
      if (tileId === 'exterior_window') {
        px(ctx, 2, 4, 28, 17, '#1e293b');
        px(ctx, 3, 5, 26, 15, '#2f6f96');
        px(ctx, 3, 5, 26, 5, '#7cc4ea');
        px(ctx, 3, 10, 26, 4, '#4b97c2');
        for (let i = 0; i < 5; i += 1) px(ctx, 6 + i, 6 + i, 2, 1, '#d8f1ff');
        px(ctx, 15, 5, 2, 15, '#334155');
        px(ctx, 15, 5, 1, 15, '#475569');
        px(ctx, 2, 20, 28, 1, '#94a3b8');
      } else if (tileId === 'exterior_door') {
        px(ctx, 0, 0, 32, 30, '#1e293b');
        px(ctx, 2, 2, 28, 28, '#334155');
        px(ctx, 4, 4, 11, 24, '#6cc6f0');
        px(ctx, 17, 4, 11, 24, '#6cc6f0');
        px(ctx, 4, 4, 11, 8, '#a9def6');
        px(ctx, 17, 4, 11, 8, '#a9def6');
        // warm lobby glow through the glass
        px(ctx, 6, 14, 7, 12, '#f6dc8e');
        px(ctx, 19, 14, 7, 12, '#f6dc8e');
        px(ctx, 6, 14, 7, 2, '#fbecb8');
        px(ctx, 19, 14, 7, 2, '#fbecb8');
        px(ctx, 13, 14, 1, 6, '#e2b23c');
        px(ctx, 18, 14, 1, 6, '#e2b23c');
        px(ctx, 15, 2, 2, 28, '#1e293b');
        px(ctx, 4, 28, 24, 2, '#1f9e73');
        px(ctx, 4, 28, 24, 1, '#5eead4');
        px(ctx, 0, 30, 32, 2, '#2d3748');
      }
      break;
    }
    case 'oak_floor':
    case 'oak_rug': {
      paintHerringboneOak(ctx, tx, ty);
      break;
    }
    case 'corridor_stone': {
      // Polished slate-marble 16px tiles with soft veins
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
          const x = c * 16;
          const y = r * 16;
          const tone = ['#4f5d76', '#536179', '#4b5972'][hashTile(tx * 2 + c, ty * 2 + r, 109) % 3];
          px(ctx, x, y, 16, 16, tone);
          px(ctx, x, y, 16, 1, '#6a7b98');
          px(ctx, x, y, 1, 16, '#62728e');
          px(ctx, x + 15, y + 1, 1, 15, '#3c4760');
          px(ctx, x + 1, y + 15, 15, 1, '#3c4760');
          // soft marble cloud (two faint lighter flecks), no scratch-like veins
          const vx = x + 3 + (hashTile(tx * 2 + c, ty * 2 + r, 113) % 7);
          const vy = y + 4 + (hashTile(tx * 2 + c, ty * 2 + r, 127) % 6);
          px(ctx, vx, vy, 4, 1, mixHex(tone, '#8090a8', 0.28));
          px(ctx, vx + 2, vy + 1, 3, 1, mixHex(tone, '#8090a8', 0.18));
          px(ctx, x + 2, y + 2, 3, 1, '#6f7f99');
        }
      }
      break;
    }
    case 'locker_rubber': {
      // Calm dark stone slabs (32x16, half bond) with fine speckle
      for (let r = 0; r < 2; r += 1) {
        const y = r * 16;
        const xs = r % 2 === 0 ? [0] : [0, 16];
        for (let b = 0; b < xs.length; b += 1) {
          const x0 = xs[b];
          const w = r % 2 === 0 ? 32 : 16;
          const edge = r % 2 === 1;
          const tone = edge ? '#1b2333' : ['#1a2232', '#1c2435', '#192130'][hashTile(tx, ty * 2 + r, 127) % 3];
          px(ctx, x0, y, w, 16, tone);
          px(ctx, x0, y, w, 1, '#232d40');
          px(ctx, x0, y + 15, w, 1, '#121925');
          if (!(edge && b === 0)) px(ctx, x0 + w - 1, y + 1, 1, 14, '#141b28');
        }
      }
      for (let i = 0; i < 10; i += 1) {
        px(
          ctx,
          Math.floor(noise01(tx * 10 + i, ty, 131) * 31),
          Math.floor(noise01(tx, ty * 10 + i, 137) * 31),
          1,
          1,
          i % 3 === 0 ? '#273246' : '#161d2b',
        );
      }
      break;
    }
    case 'locker_runner': {
      const weaveA = mixHex('#141c2d', kit.primary, 0.5);
      const weaveB = mixHex('#111827', kit.primary, 0.4);
      px(ctx, 0, 0, 32, 32, mixHex('#0f1625', kit.primary, 0.38));
      for (let y = 3; y < 29; y += 1) {
        for (let x = (y % 2) * 2; x < 32; x += 4) {
          px(ctx, x, y, 2, 1, y % 4 < 2 ? weaveA : weaveB);
        }
      }
      px(ctx, 0, 3, 32, 1, kit.trim);
      px(ctx, 0, 4, 32, 1, shadeHex(kit.trim, 0.7));
      px(ctx, 0, 27, 32, 1, shadeHex(kit.trim, 0.7));
      px(ctx, 0, 28, 32, 1, kit.trim);
      break;
    }
    case 'medical_tile': {
      // Warm mint-ivory 16px porcelain with soft grout (no glare)
      px(ctx, 0, 0, 32, 32, '#a9bab0');
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
          const x = c * 16;
          const y = r * 16;
          const tone = ['#c5d4c9', '#c9d7cc', '#c1d1c6'][hashTile(tx * 2 + c, ty * 2 + r, 139) % 3];
          px(ctx, x + 1, y + 1, 15, 15, tone);
          px(ctx, x + 1, y + 1, 15, 1, '#d3dfd5');
          px(ctx, x + 1, y + 1, 1, 15, '#d0dcd2');
          px(ctx, x + 2, y + 15, 14, 1, '#b7c8bc');
          if (hashTile(tx * 2 + c, ty * 2 + r, 149) % 4 === 0) {
            px(ctx, x + 10, y + 4, 3, 1, '#d8e3da');
            px(ctx, x + 11, y + 5, 1, 1, '#d8e3da');
          }
        }
      }
      break;
    }
    case 'glass_partition': {
      // Translucent mint glass panes between brushed steel posts (floor tone shows through)
      px(ctx, 0, 0, 32, 32, '#7f9a90');
      px(ctx, 4, 0, 24, 32, '#9fb9ae');
      px(ctx, 6, 0, 20, 32, '#b3cbc1');
      for (let i = 0; i < 6; i += 1) px(ctx, 9 + i, 4 + i * 2, 2, 2, '#d5e6de');
      px(ctx, 19, 18, 1, 8, '#c8ddd3');
      px(ctx, 0, 0, 4, 32, '#475569');
      px(ctx, 0, 0, 1, 32, '#64748b');
      px(ctx, 28, 0, 4, 32, '#3a4658');
      px(ctx, 28, 0, 1, 32, '#56637a');
      px(ctx, 0, 14, 32, 3, '#55637a');
      px(ctx, 0, 14, 32, 1, '#7a889d');
      break;
    }
    case 'gravel_path': {
      // Warm sandstone flag pavers with mortar joints
      px(ctx, 0, 0, 32, 32, '#857c6f');
      const slabs: [number, number, number, number][] = [
        [1, 1, 13, 12],
        [15, 1, 16, 7],
        [15, 9, 8, 6],
        [24, 9, 7, 9],
        [1, 14, 9, 17],
        [11, 14, 12, 8],
        [11, 23, 20, 8],
        [24, 19, 7, 3],
      ];
      slabs.forEach(([x, y, w, h], i) => {
        const tone = ['#a99f90', '#a39a8b', '#ada494', '#9f9687'][(hashTile(tx, ty, 151 + i) + variant) % 4];
        px(ctx, x, y, w, h, tone);
        px(ctx, x, y, w, 1, shadeHex(tone, 1.08));
        px(ctx, x, y + h - 1, w, 1, shadeHex(tone, 0.88));
      });
      break;
    }
    case 'grass_light':
    case 'grass_dark':
    case 'academy_light':
    case 'academy_dark': {
      const key =
        tileId === 'grass_light'
          ? 'pitch_light'
          : tileId === 'grass_dark'
            ? 'pitch_dark'
            : tileId;
      paintTurf(ctx, GRASS_TONES[key], tx, ty);
      break;
    }
    case 'grass_line_h':
    case 'grass_line_v':
    case 'grass_line_tl':
    case 'grass_line_tr':
    case 'grass_line_bl':
    case 'grass_line_br':
    case 'grass_line_t_top':
    case 'grass_line_t_bottom':
    case 'grass_goal_v_l':
    case 'grass_goal_tl':
    case 'grass_goal_bl':
    case 'grass_goal_v_r':
    case 'grass_goal_tr':
    case 'grass_goal_br':
    case 'grass_spot': {
      const stripe = resolveGrassStripe(tx);
      const tone =
        GRASS_TONES[
          stripe.academy
            ? stripe.light
              ? 'academy_light'
              : 'academy_dark'
            : stripe.light
              ? 'pitch_light'
              : 'pitch_dark'
        ];
      paintTurf(ctx, tone, tx, ty);
      for (const [x, y, w, h, horizontal] of CHALK_STROKES[tileId]) paintChalk(ctx, x, y, w, h, horizontal, tone.shade);
      break;
    }
    case 'fence_h': {
      paintTurf(ctx, GRASS_TONES.pitch_dark, tx, ty);
      // Mesh behind the rail
      for (let x = 1; x < 32; x += 4) px(ctx, x, 4, 1, 20, 'rgba(203, 213, 225, 0.32)');
      for (let y = 6; y < 24; y += 4) px(ctx, 0, y, 32, 1, 'rgba(203, 213, 225, 0.22)');
      px(ctx, 0, 24, 32, 6, 'rgba(10, 24, 16, 0.32)');
      // Posts
      px(ctx, 2, 4, 3, 22, '#64748b');
      px(ctx, 2, 4, 1, 22, '#94a3b8');
      px(ctx, 27, 4, 3, 22, '#64748b');
      px(ctx, 27, 4, 1, 22, '#94a3b8');
      // Club banner with sponsor dashes
      px(ctx, 0, 9, 32, 7, kit.primary);
      px(ctx, 0, 9, 32, 1, clubLight);
      px(ctx, 0, 15, 32, 1, clubDark);
      px(ctx, 0, 16, 32, 1, kit.trim);
      px(ctx, 8 + (variant % 2) * 4, 12, 10, 1, mixHex(kit.primary, kit.trim, 0.55));
      px(ctx, 0, 20, 32, 1, '#94a3b8');
      px(ctx, 0, 21, 32, 1, '#64748b');
      break;
    }
    case 'hedge': {
      px(ctx, 0, 0, 32, 32, '#17462a');
      px(ctx, 0, 26, 32, 6, '#0f2f1b');
      // Leaf clumps: lit crown, mid body, shaded base
      const clumps: [number, number, number][] = [
        [1, 2, 10],
        [10, 1, 12],
        [21, 3, 11],
        [4, 12, 11],
        [16, 12, 12],
      ];
      clumps.forEach(([x, y, s], i) => {
        px(ctx, x, y + 2, s, s - 2, '#1f5a33');
        px(ctx, x + 1, y, s - 2, s - 3, '#2a7040');
        px(ctx, x + 2, y + 1, s - 5, 3, '#3a8c52');
        px(ctx, x + 3, y + 1, 2, 1, '#57ad6e');
        px(ctx, x + 1, y + s - 2, s - 2, 1, '#174528');
        if ((hashTile(tx, ty, 157 + i) + variant) % 5 === 0) {
          px(ctx, x + 5, y + 4, 1, 1, '#fef08a');
          px(ctx, x + 7, y + 6, 1, 1, '#fbcfe8');
        }
      });
      break;
    }
    case 'stadium_wall_upper': {
      const wallTint = mixHex('#111724', kit.primary, 0.12);
      const ribShade = mixHex('#0a0e17', kit.primary, 0.08);
      const ribLight = mixHex('#1c2434', kit.primary, 0.1);
      const ledCore = mixHex(kit.primary, '#ffffff', 0.45);
      px(ctx, 0, 0, 32, 32, wallTint);
      px(ctx, 0, 0, 32, 2, '#090c14');
      px(ctx, 0, 2, 32, 1, '#253046');
      for (let x = 2; x < 32; x += 6) {
        px(ctx, x, 13, 1, 19, ribLight);
        px(ctx, x + 1, 13, 1, 19, ribShade);
      }
      // Recessed club LED cove with a soft bloom row above and below
      px(ctx, 0, 6, 32, 1, '#080b12');
      px(ctx, 0, 7, 32, 1, hexToRgba(kit.primary, 0.5));
      px(ctx, 0, 8, 32, 3, kit.primary);
      px(ctx, 0, 9, 32, 1, ledCore);
      px(ctx, 0, 11, 32, 1, kit.trim);
      px(ctx, 0, 12, 32, 1, hexToRgba(kit.primary, 0.28));
      if (variant % 2 === 0) {
        px(ctx, 12, 22, 8, 4, '#2b3647');
        px(ctx, 14, 22, 4, 2, '#fef08a');
        px(ctx, 15, 22, 2, 1, '#fffbeb');
      }
      break;
    }
    case 'stadium_wall_lower': {
      const panelBase = mixHex('#151d2d', kit.primary, 0.1);
      const panelFace = mixHex('#1c263b', kit.primary, 0.13);
      px(ctx, 0, 0, 32, 32, panelBase);
      paintPanel(ctx, 2, 2, 28, 18, panelFace, '#2a3753', '#0d131f');
      px(ctx, 4, 4, 10, 1, mixHex(panelFace, '#ffffff', 0.06));
      px(ctx, 0, 21, 32, 1, kit.primary);
      px(ctx, 0, 22, 32, 1, hexToRgba(kit.primary, 0.45));
      px(ctx, 0, 23, 32, 2, '#475569');
      px(ctx, 0, 23, 32, 1, '#7c8aa0');
      px(ctx, 0, 25, 32, 4, '#0c101a');
      px(ctx, 0, 29, 32, 3, '#06090f');
      break;
    }
    case 'tunnel_pillar': {
      px(ctx, 0, 0, 32, 32, '#101724');
      px(ctx, 0, 0, 4, 32, '#1d283c');
      px(ctx, 0, 0, 1, 32, '#2a3750');
      px(ctx, 28, 0, 4, 32, '#090d16');
      px(ctx, 11, 0, 10, 32, '#0b0f18');
      const lit = variant % 2 === 0;
      px(ctx, 14, 0, 4, 32, lit ? kit.primary : mixHex('#1a2335', kit.primary, 0.45));
      px(ctx, 15, 0, 1, 32, lit ? mixHex(kit.primary, '#ffffff', 0.4) : '#1e293b');
      if (lit) {
        px(ctx, 12, 0, 2, 32, hexToRgba(kit.primary, 0.22));
        px(ctx, 18, 0, 2, 32, hexToRgba(kit.primary, 0.22));
      }
      for (let y = 6; y < 32; y += 13) {
        px(ctx, 5, y, 2, 2, '#334155');
        px(ctx, 25, y, 2, 2, '#1e293b');
      }
      break;
    }
    case 'tunnel_floor': {
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
          const x = c * 16;
          const y = r * 16;
          const tone = ['#18202e', '#1b2433', '#19212f'][hashTile(tx * 2 + c, ty * 2 + r, 163) % 3];
          px(ctx, x, y, 16, 16, tone);
          px(ctx, x, y, 16, 1, '#222d40');
          px(ctx, x, y, 1, 16, '#202a3c');
          px(ctx, x + 15, y + 1, 1, 15, '#111723');
          px(ctx, x + 1, y + 15, 15, 1, '#111723');
        }
      }
      for (let i = 0; i < 6; i += 1) {
        px(ctx, Math.floor(noise01(tx * 6 + i, ty, 167) * 31), Math.floor(noise01(tx, ty * 6 + i, 173) * 31), 1, 1, '#263347');
      }
      break;
    }
    case 'tunnel_carpet': {
      px(ctx, 0, 0, 32, 32, '#131a27');
      break;
    }
  }
}

/** Bake-cache key: pattern tiles that span tiles (herringbone, stone bonds) cycle every 4 tiles. */
function resolveGroundBakeKey(tileId: GroundTileId, tx: number, ty: number): string {
  switch (tileId) {
    case 'oak_floor':
    case 'oak_rug':
      return `${tileId}@${tx & 3},${ty & 3}`;
    case 'exterior_roof':
      return `${tileId}@${tx & 3},${ty % 2}`;
    case 'exterior_wall':
    case 'exterior_window':
    case 'exterior_door':
      return `${tileId}@${tx & 3},${ty % 2}`;
    case 'grass_line_h':
    case 'grass_line_v':
    case 'grass_line_tl':
    case 'grass_line_tr':
    case 'grass_line_bl':
    case 'grass_line_br':
    case 'grass_line_t_top':
    case 'grass_line_t_bottom':
    case 'grass_goal_v_l':
    case 'grass_goal_tl':
    case 'grass_goal_bl':
    case 'grass_goal_v_r':
    case 'grass_goal_tr':
    case 'grass_goal_br':
    case 'grass_spot': {
      const s = resolveGrassStripe(tx);
      return `${tileId}@${s.academy ? 'a' : 'p'}${s.light ? 'L' : 'D'}${tx & 3},${ty & 3}`;
    }
    default:
      return `${tileId}@${tx & 3},${ty & 3}`;
  }
}

/** Props whose art changes over time (screens, shimmer, trophies) re-bake at this rate. */
export const ATLAS_ANIMATED_PROP_FPS = 12;

const ANIMATED_PROP_KINDS: ReadonlySet<PropKind> = new Set<PropKind>([
  'trophy_cabinet',
  'trophy_plinth',
  'split_final_banner',
  'tactics_tv',
  'tactical_whiteboard',
  'ice_bath_tub',
  'tunnel_media_board',
]);

let propScratch: HTMLCanvasElement | null = null;

function shiftRgb(data: Uint8ClampedArray, i: number, factor: number): void {
  data[i] = Math.max(0, Math.min(255, Math.round(data[i] * factor)));
  data[i + 1] = Math.max(0, Math.min(255, Math.round(data[i + 1] * factor)));
  data[i + 2] = Math.max(0, Math.min(255, Math.round(data[i + 2] * factor)));
}

/**
 * v12.40 2x prop refinement: Scale2x (EPX) rounds staircase diagonals and corners at the doubled
 * resolution, then every colour cluster taller than one source pixel gets a 1-atlas-pixel top
 * rim light and bottom shade (the 42deg key light), and flat interiors get a sparse +-3% material
 * grain. All of it lives at the 32px-per-tile density the 64x64 characters are drawn at.
 */
export function upscalePixelArt2x(
  src: Uint8ClampedArray,
  w: number,
  h: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * 2 * h * 2 * 4);
  const ow = w * 2;
  const at = (x: number, y: number): number => {
    const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
    const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
    return (cy * w + cx) * 4;
  };
  const same = (a: number, b: number): boolean =>
    src[a] === src[b] && src[a + 1] === src[b + 1] && src[a + 2] === src[b + 2] && src[a + 3] === src[b + 3];
  const put = (ox: number, oy: number, from: number): number => {
    const o = (oy * ow + ox) * 4;
    out[o] = src[from];
    out[o + 1] = src[from + 1];
    out[o + 2] = src[from + 2];
    out[o + 3] = src[from + 3];
    return o;
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = at(x, y);
      const a = at(x, y - 1);
      const b = at(x + 1, y);
      const c = at(x - 1, y);
      const d = at(x, y + 1);
      const e0 = same(c, a) && !same(c, d) && !same(a, b) ? a : p;
      const e1 = same(a, b) && !same(a, c) && !same(b, d) ? b : p;
      const e2 = same(d, c) && !same(d, b) && !same(c, a) ? c : p;
      const e3 = same(b, d) && !same(b, a) && !same(d, c) ? d : p;
      const o0 = put(x * 2, y * 2, e0);
      const o1 = put(x * 2 + 1, y * 2, e1);
      const o2 = put(x * 2, y * 2 + 1, e2);
      const o3 = put(x * 2 + 1, y * 2 + 1, e3);
      if (src[p + 3] < 200) continue;
      const topEdge = y === 0 || !same(a, p);
      const bottomEdge = y === h - 1 || !same(d, p);
      if (topEdge && !bottomEdge) {
        if (e0 === p) shiftRgb(out, o0, 1.1);
        if (e1 === p) shiftRgb(out, o1, 1.1);
      } else if (bottomEdge && !topEdge) {
        if (e2 === p) shiftRgb(out, o2, 0.86);
        if (e3 === p) shiftRgb(out, o3, 0.86);
      } else if (!topEdge && !bottomEdge && same(b, p) && same(c, p)) {
        const n = hashTile(x, y, 181) % 11;
        if (n === 0) shiftRgb(out, o1, 1.04);
        else if (n === 1) shiftRgb(out, o2, 0.96);
      }
    }
  }
  return out;
}

/** Paints a prop at logical size, then writes its 2x refined bake into `target` (created if null). */
function bakeHiResProp(
  target: HTMLCanvasElement | null,
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  detail?: (ctx: CanvasRenderingContext2D) => void,
): HTMLCanvasElement | null {
  const out = target ?? createOffscreen(w * ATLAS_PIXEL_SCALE, h * ATLAS_PIXEL_SCALE);
  if (!out) return null;
  const octx = out.getContext('2d');
  if (!octx) return null;
  octx.imageSmoothingEnabled = false;
  octx.clearRect(0, 0, out.width, out.height);
  if (!propScratch) propScratch = createOffscreen(w, h);
  const scratch = propScratch;
  const sctx = scratch?.getContext('2d') ?? null;
  if (!scratch || !sctx) return out;
  if (scratch.width < w) scratch.width = w;
  if (scratch.height < h) scratch.height = h;
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.imageSmoothingEnabled = false;
  sctx.clearRect(0, 0, w, h);
  paint(sctx);
  let refined = false;
  if (typeof sctx.getImageData === 'function' && typeof octx.createImageData === 'function') {
    try {
      const srcData = sctx.getImageData(0, 0, w, h);
      const img = octx.createImageData(w * 2, h * 2);
      img.data.set(upscalePixelArt2x(srcData.data, w, h));
      octx.putImageData(img, 0, 0);
      refined = true;
    } catch {
      refined = false;
    }
  }
  if (!refined) {
    octx.drawImage(scratch, 0, 0, w, h, 0, 0, w * ATLAS_PIXEL_SCALE, h * ATLAS_PIXEL_SCALE);
  }
  detail?.(octx);
  return out;
}

/**
 * v12.40 hand-placed detail that only exists at the 2x atlas density, painted on top of the refined
 * bake in atlas pixels (0..2w, 0..2h).
 */
function paintHiResPropDetail(
  ctx: CanvasRenderingContext2D,
  kind: PropKind,
  w: number,
  opts: PropRenderOptions,
): void {
  const W = w * ATLAS_PIXEL_SCALE;
  const kit = guardClubKitContrast(opts.clubPrimary, opts.clubSecondary);
  switch (kind) {
    case 'manager_desk': {
      // Mahogany grain across the top
      const grain = ['#8a5232', '#74432a', '#93603d'];
      for (let i = 0; i < 9; i += 1) {
        const gy = 24 + ((i * 5) % 15);
        const gx = 12 + ((i * 37) % (W - 40));
        px(ctx, gx, gy, 10 + (i % 3) * 6, 1, grain[i % 3]);
      }
      px(ctx, 10, 22, W - 20, 1, '#b77650');
      // Front panel bevels and brass pull glints
      px(ctx, 12, 46, 28, 1, '#6e3f24');
      px(ctx, 88, 46, 28, 1, '#6e3f24');
      px(ctx, 24, 48, 2, 1, '#fde68a');
      px(ctx, 98, 48, 2, 1, '#fde68a');
      // Banker's lamp: green glass shade, brass stem, warm bulb
      px(ctx, 8, 18, 18, 18, 'rgba(253, 224, 138, 0.16)');
      px(ctx, 6, 22, 22, 10, 'rgba(253, 224, 138, 0.12)');
      px(ctx, 12, 33, 10, 2, '#8a5a12');
      px(ctx, 11, 32, 12, 1, '#d4a531');
      px(ctx, 16, 24, 2, 9, '#b8862a');
      px(ctx, 16, 24, 1, 9, '#e7c063');
      px(ctx, 9, 18, 16, 5, '#14532d');
      px(ctx, 10, 18, 14, 3, '#1f7a46');
      px(ctx, 11, 18, 6, 1, '#5fd08f');
      px(ctx, 9, 23, 16, 1, '#c99a3a');
      px(ctx, 11, 24, 12, 1, '#fde68a');
      px(ctx, 13, 25, 8, 1, '#fff7d6');
      // Mini tactics board on the match sheet: pitch, halfway line, two units of dots
      px(ctx, 84, 24, 16, 12, '#14532d');
      px(ctx, 85, 25, 14, 10, '#1f7a46');
      px(ctx, 85, 29, 14, 1, '#d1fae5');
      px(ctx, 91, 25, 1, 10, 'rgba(209, 250, 229, 0.6)');
      px(ctx, 87, 27, 1, 1, kit.trim);
      px(ctx, 90, 31, 1, 1, kit.trim);
      px(ctx, 94, 26, 1, 1, kit.trim);
      px(ctx, 96, 32, 1, 1, '#f43f5e');
      px(ctx, 88, 33, 1, 1, '#f43f5e');
      px(ctx, 84, 36, 16, 1, '#0b2b18');
      break;
    }
    case 'potted_plant': {
      // Glazed pot rim + soil + extra lit leaf blades
      px(ctx, 7, 17, 18, 1, '#f0a17a');
      px(ctx, 8, 18, 16, 1, '#3b2415');
      px(ctx, 10, 22, 2, 5, '#d47a52');
      const leaves: [number, number, number, number, string][] = [
        [4, 8, 6, 2, '#2f8a50'],
        [22, 7, 6, 2, '#2f8a50'],
        [8, 3, 5, 2, '#4cb873'],
        [18, 2, 5, 2, '#4cb873'],
        [13, 1, 4, 2, '#6fd193'],
        [6, 12, 4, 1, '#1f6b3c'],
        [23, 12, 4, 1, '#1f6b3c'],
      ];
      for (const [x, y, lw, lh, c] of leaves) px(ctx, x, y, lw, lh, c);
      px(ctx, 15, 4, 1, 9, '#256f40');
      px(ctx, 11, 6, 1, 6, '#256f40');
      px(ctx, 20, 6, 1, 6, '#256f40');
      break;
    }
    case 'medical_bed': {
      // Warm recovery bed: mint-teal mattress, ivory pillow, chrome rails
      px(ctx, 22, 10, W - 30, 12, '#4fa596');
      px(ctx, 22, 10, W - 30, 3, '#7cc7b8');
      px(ctx, 22, 21, W - 30, 1, '#2f7a6e');
      for (let x = 28; x < W - 10; x += 8) px(ctx, x, 14, 1, 6, '#469687');
      px(ctx, 8, 10, 12, 10, '#efe9dc');
      px(ctx, 9, 10, 10, 4, '#fbf7ee');
      px(ctx, 8, 19, 12, 1, '#d6cdbb');
      px(ctx, 4, 7, W - 8, 1, '#e2e8f0');
      px(ctx, 4, 24, W - 8, 1, '#cbd5e1');
      px(ctx, 6, 22, 3, 8, '#94a3b8');
      px(ctx, W - 9, 22, 3, 8, '#94a3b8');
      px(ctx, 6, 22, 1, 8, '#e2e8f0');
      break;
    }
    case 'ice_bath_tub': {
      // Stainless rim glint, floating ice cubes and frost specks
      px(ctx, 6, 6, W - 12, 1, '#f1f5f9');
      const t = Math.floor(opts.timeSec * 2);
      const cubes: [number, number][] = [
        [14 + (t % 3), 12],
        [28, 15 + (t % 2)],
        [40 - (t % 3), 11],
        [48, 17],
      ];
      for (const [x, y] of cubes) {
        if (x + 4 > W - 10) continue;
        px(ctx, x, y, 4, 3, '#e0f2fe');
        px(ctx, x, y, 4, 1, '#ffffff');
        px(ctx, x + 3, y + 1, 1, 2, '#93c5fd');
      }
      px(ctx, 10, 2, 1, 1, '#e0f2fe');
      px(ctx, W - 12, 3, 1, 1, '#e0f2fe');
      break;
    }
    case 'locker_bank': {
      // LED crown bloom and a soft cubby down-light cone per bay
      px(ctx, 2, 8, W - 4, 1, hexToRgba(kit.primary, 0.45));
      const bayCount = Math.max(2, Math.floor((w - 2) / 14));
      const bayW = Math.floor((w - 2) / bayCount) * ATLAS_PIXEL_SCALE;
      for (let i = 0; i < bayCount; i += 1) {
        const lx = 4 + i * bayW;
        px(ctx, lx + 4, 12, bayW - 10, 2, 'rgba(254, 240, 138, 0.18)');
        px(ctx, lx + 6, 14, bayW - 14, 2, 'rgba(254, 240, 138, 0.1)');
        px(ctx, lx + 1, 10, 1, 46, '#5a3b27');
      }
      break;
    }
    case 'tree_trunk': {
      // Bark ridges and a mossy root flare
      px(ctx, 13, 6, 1, 18, '#3e2616');
      px(ctx, 17, 8, 1, 14, '#9a6a44');
      px(ctx, 19, 10, 1, 12, '#3e2616');
      px(ctx, 8, 24, 4, 2, '#2f6b3c');
      px(ctx, 20, 24, 4, 2, '#2f6b3c');
      break;
    }
    case 'outdoor_bench':
    case 'locker_bench': {
      // Slat seams on the seat
      for (let x = 6; x < W - 6; x += 10) px(ctx, x, 9, 1, 6, 'rgba(40, 24, 12, 0.35)');
      break;
    }
    default:
      break;
  }
}

/** Leafy cluster canopy drawn at the 2x atlas density, centred over the trunk (one tile right). */
function paintHiResTreeCanopy(ctx: CanvasRenderingContext2D, dx: number, dy: number): void {
  // centre in world units; the trunk stands in the canopy box's right tile
  const cx = dx + 24;
  const cy = dy + 17;
  const blob = (bx: number, by: number, r: number, color: string) => {
    const rows = Math.round(r * ATLAS_PIXEL_SCALE);
    for (let i = -rows; i <= rows; i += 1) {
      const half = Math.floor(Math.sqrt(rows * rows - i * i)) / ATLAS_PIXEL_SCALE;
      hpx(ctx, bx - half, by + i / ATLAS_PIXEL_SCALE, half * 2, 1 / ATLAS_PIXEL_SCALE, color);
    }
  };
  // ground-facing shade, body, lit crowns, highlights
  const clusters: [number, number, number][] = [
    [-9, 3, 8],
    [9, 3, 8],
    [0, 6, 9],
    [-6, -5, 8],
    [6, -6, 8],
    [0, -10, 7],
  ];
  for (const [ox, oy, r] of clusters) blob(cx + ox, cy + oy + 1, r + 0.5, '#0c2618');
  for (const [ox, oy, r] of clusters) blob(cx + ox, cy + oy, r, '#18492b');
  for (const [ox, oy, r] of clusters) blob(cx + ox - 1, cy + oy - 1.5, r - 2, '#246a3d');
  for (const [ox, oy, r] of clusters) blob(cx + ox - 2, cy + oy - 3, r - 4.5, '#378b52');
  for (const [ox, oy, r] of clusters) blob(cx + ox - 3, cy + oy - 4, Math.max(1, r - 6.5), '#58b272');
  // leaf notches: tiny dark gaps and lit leaf tips scattered over the crown
  for (let i = 0; i < 26; i += 1) {
    const lx = cx - 16 + noise01(i, Math.round(dx), 191) * 32;
    const ly = cy - 16 + noise01(Math.round(dy), i, 193) * 28;
    hpx(ctx, lx, ly, 1, 0.5, i % 2 === 0 ? '#123a22' : '#6cc487');
  }
}

const ARCHITECTURE_TILES: ReadonlySet<GroundTileId> = new Set<GroundTileId>([
  'void',
  'wall_top',
  'wall_face',
  'wall_window',
  'exterior_roof',
  'exterior_wall',
  'exterior_window',
  'stadium_wall_upper',
  'stadium_wall_lower',
  'tunnel_pillar',
  'glass_partition',
  'hedge',
  'fence_h',
]);

/** True for walls, roofs, partitions and hedges (tiles that cast contact AO onto a floor). */
export function isClubhouseArchitectureTile(tile: GroundTileId | undefined): boolean {
  return tile !== undefined && ARCHITECTURE_TILES.has(tile);
}

/**
 * v12.40 contact AO + wall lips at the 2x density: floors darken in 0.5-unit steps where they meet
 * a wall or partition, dark wall caps get a lit edge over the floor, and every free-standing solid
 * prop gets a tight base shadow (wall-mounted props are skipped).
 */
export function drawClubhouseContactShading(
  ctx: CanvasRenderingContext2D,
  ground: ReadonlyArray<ReadonlyArray<GroundTileId>>,
  props: ReadonlyArray<PropPlacement>,
  minTx: number,
  maxTx: number,
  minTy: number,
  maxTy: number,
): void {
  const T = CLUBHOUSE_TILE_SIZE;
  const at = (tx: number, ty: number): GroundTileId | undefined => ground[ty]?.[tx];
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const tile = at(tx, ty);
      if (tile === undefined) continue;
      const x = tx * T;
      const y = ty * T;
      if (tile === 'wall_top') {
        const s = at(tx, ty + 1);
        if (s !== undefined && s !== 'wall_top' && s !== 'void') {
          hpx(ctx, x, y + T - 1.5, T, 0.5, '#202b3f');
          hpx(ctx, x, y + T - 1, T, 0.5, '#33415c');
          hpx(ctx, x, y + T - 0.5, T, 0.5, '#0a0f18');
        }
        const e = at(tx + 1, ty);
        if (e !== undefined && !isClubhouseArchitectureTile(e)) hpx(ctx, x + T - 0.5, y, 0.5, T, '#2b3852');
        const w = at(tx - 1, ty);
        if (w !== undefined && !isClubhouseArchitectureTile(w)) hpx(ctx, x, y, 0.5, T, '#2b3852');
        continue;
      }
      if (isClubhouseArchitectureTile(tile)) continue;
      if (isClubhouseArchitectureTile(at(tx, ty - 1))) {
        hpx(ctx, x, y, T, 0.5, 'rgba(6, 9, 15, 0.34)');
        hpx(ctx, x, y + 0.5, T, 0.5, 'rgba(6, 9, 15, 0.2)');
        hpx(ctx, x, y + 1, T, 0.5, 'rgba(6, 9, 15, 0.11)');
        hpx(ctx, x, y + 1.5, T, 0.5, 'rgba(6, 9, 15, 0.05)');
      }
      if (isClubhouseArchitectureTile(at(tx - 1, ty))) {
        hpx(ctx, x, y, 0.5, T, 'rgba(6, 9, 15, 0.24)');
        hpx(ctx, x + 0.5, y, 0.5, T, 'rgba(6, 9, 15, 0.1)');
      }
      if (isClubhouseArchitectureTile(at(tx + 1, ty))) {
        hpx(ctx, x + T - 0.5, y, 0.5, T, 'rgba(6, 9, 15, 0.2)');
        hpx(ctx, x + T - 1, y, 0.5, T, 'rgba(6, 9, 15, 0.08)');
      }
    }
  }
  for (const p of props) {
    if (!p.solid) continue;
    if (p.tx + p.wTiles < minTx || p.tx > maxTx + 1) continue;
    const footTy = Math.round(p.footY / T);
    if (footTy < minTy || footTy - 1 > maxTy + 1) continue;
    if (isClubhouseArchitectureTile(at(p.tx, footTy - 1))) continue;
    const x = p.tx * T;
    const wpx = p.wTiles * T;
    hpx(ctx, x + 2, p.footY - 1.5, wpx - 4, 0.5, 'rgba(6, 9, 15, 0.12)');
    hpx(ctx, x + 1.5, p.footY - 1, wpx - 3, 0.5, 'rgba(6, 9, 15, 0.2)');
    hpx(ctx, x + 2.5, p.footY - 0.5, wpx - 5, 0.5, 'rgba(6, 9, 15, 0.12)');
  }
}

/** Morning sun from the upper left: one stepped light pool per window tile, with mullion/transom shade. */
export function drawClubhouseWindowLight(
  ctx: CanvasRenderingContext2D,
  ground: ReadonlyArray<ReadonlyArray<GroundTileId>>,
  minTx: number,
  maxTx: number,
  isNight: boolean,
): void {
  if (isNight) return;
  const T = CLUBHOUSE_TILE_SIZE;
  const rows = 64;
  for (let ty = 0; ty < Math.min(4, ground.length); ty += 1) {
    const row = ground[ty];
    for (let tx = Math.max(0, minTx - 3); tx <= Math.min(row.length - 1, maxTx); tx += 1) {
      if (row[tx] !== 'wall_window') continue;
      const y0 = (ty + 1) * T;
      for (let r = 0; r < rows; r += 1) {
        const k = r / rows;
        const alpha = 0.17 * Math.pow(1 - k, 0.8);
        if (alpha < 0.012) continue;
        const shift = Math.floor(r * 0.55) / ATLAS_PIXEL_SCALE;
        const y = y0 + r / ATLAS_PIXEL_SCALE;
        const x = tx * T + 2 + shift;
        if (r >= 20 && r < 22) {
          // transom shadow band
          hpx(ctx, x, y, 12, 0.5, `rgba(255, 236, 190, ${(alpha * 0.45).toFixed(3)})`);
          continue;
        }
        const color = `rgba(255, 236, 190, ${alpha.toFixed(3)})`;
        hpx(ctx, x, y, 5.5, 0.5, color);
        hpx(ctx, x + 6.5, y, 5.5, 0.5, color);
        if (r < 6) hpx(ctx, x + 0.5, y, 11, 0.5, `rgba(255, 248, 220, ${(alpha * 0.35).toFixed(3)})`);
      }
    }
  }
}

/** Warm pools under desk lamps (stronger in the evening). */
export function drawClubhouseLampGlows(
  ctx: CanvasRenderingContext2D,
  props: ReadonlyArray<PropPlacement>,
  isNight: boolean,
): void {
  for (const p of props) {
    if (p.kind !== 'manager_desk') continue;
    const lx = p.tx * CLUBHOUSE_TILE_SIZE + 8.5;
    const ly = p.ty * CLUBHOUSE_TILE_SIZE + 14;
    const r = isNight ? 44 : 26;
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, r);
    g.addColorStop(0, `rgba(253, 224, 138, ${isNight ? 0.24 : 0.11})`);
    g.addColorStop(0.55, `rgba(253, 214, 120, ${isNight ? 0.09 : 0.04})`);
    g.addColorStop(1, 'rgba(253, 214, 120, 0)');
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(lx - r, ly - r, r * 2, r * 2);
    ctx.restore();
  }
}

/** Outdoor time-of-day grade: warm low morning sun from the upper left, cool dusk at night. */
export function drawOutdoorDaylightGrade(
  ctx: CanvasRenderingContext2D,
  worldW: number,
  worldH: number,
  isNight: boolean,
): void {
  ctx.save();
  if (isNight) {
    const g = ctx.createLinearGradient(0, 0, 0, worldH);
    g.addColorStop(0, 'rgba(10, 18, 40, 0.16)');
    g.addColorStop(1, 'rgba(10, 18, 40, 0.04)');
    ctx.fillStyle = g;
  } else {
    const g = ctx.createLinearGradient(0, 0, worldW * 0.7, worldH);
    g.addColorStop(0, 'rgba(255, 214, 150, 0.12)');
    g.addColorStop(0.45, 'rgba(255, 236, 190, 0.04)');
    g.addColorStop(1, 'rgba(120, 160, 210, 0.05)');
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, worldW, worldH);
  ctx.restore();
}

function bakeGroundTile(
  tileId: GroundTileId,
  tx: number,
  ty: number,
  clubPrimary: string,
  clubSecondary: string,
): HTMLCanvasElement | null {
  const canvas = createOffscreen(ATLAS_TILE_PX, ATLAS_TILE_PX);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  // paint in atlas pixels: px() snaps to 1/ATLAS_PIXEL_SCALE, so scale by ATLAS_PIXEL_SCALE^2 / ATLAS_PIXEL_SCALE
  ctx.scale(1 / ATLAS_PIXEL_SCALE, 1 / ATLAS_PIXEL_SCALE);
  ctx.scale(ATLAS_PIXEL_SCALE, ATLAS_PIXEL_SCALE);
  const kit = guardClubKitContrast(clubPrimary, clubSecondary);
  paintHiResGroundTile(ctx, tileId, hashTile(tx, ty) % 4, tx, ty, kit);
  return canvas;
}

function drawStaticPropToCtx(
  ctx: CanvasRenderingContext2D,
  kind: PropKind,
  w: number,
  h: number,
  opts: PropRenderOptions,
): void {
  const kit = guardClubKitContrast(opts.clubPrimary, opts.clubSecondary);
  const clubDark = shadeHex(kit.primary, 0.68);
  const clubLight = shadeHex(kit.primary, 1.2);

  switch (kind) {
    case 'tactical_whiteboard': {
      // Adaptive pro brushed-titanium tactical board (default 64x32) with glowing club LED bar
      const innerX = 3;
      const innerY = 4;
      const innerW = Math.max(20, w - 6);
      const innerH = Math.max(18, h - 8);
      const pitchW = Math.max(16, Math.floor(innerW * 0.63));
      const pitchH = Math.max(12, innerH - 3);
      const pitchX = innerX + 2;
      const pitchY = innerY + 2;
      const noteX = pitchX + pitchW + 2;
      const noteW = Math.max(0, innerX + innerW - noteX - 2);
      const oppColor = opts.opponentPrimary ?? '#f43f5e';

      px(ctx, 2, h - 4, w - 4, 3, 'rgba(6, 10, 18, 0.44)');
      // Brushed obsidian-titanium frame + top glowing club LED strip
      px(ctx, 1, 1, w - 2, h - 5, '#0b101a');
      px(ctx, 2, 2, w - 4, h - 7, '#334155');
      px(ctx, 2, 2, w - 4, 1, mixHex(kit.primary, '#ffffff', 0.35));
      px(ctx, 2, 3, w - 4, 1, kit.primary);
      // Inner slate/glass backing
      px(ctx, innerX, innerY, innerW, innerH, '#0f172a');
      // Corner metallic trim ticks
      px(ctx, 2, 2, 2, 2, kit.trim);
      px(ctx, w - 4, 2, 2, 2, kit.trim);

      // Mowed two-tone emerald tactical pitch
      px(ctx, pitchX, pitchY, pitchW, pitchH, '#166534');
      for (let sy = pitchY + 1; sy < pitchY + pitchH - 1; sy += 4) {
        px(ctx, pitchX + 1, sy, pitchW - 2, 2, '#1a7a42');
      }
      // Crisp white pitch markings
      px(ctx, pitchX, pitchY, pitchW, 1, '#dcfce7');
      px(ctx, pitchX, pitchY + pitchH - 1, pitchW, 1, '#dcfce7');
      px(ctx, pitchX, pitchY, 1, pitchH, '#dcfce7');
      px(ctx, pitchX + pitchW - 1, pitchY, 1, pitchH, '#dcfce7');
      const midPitchX = pitchX + Math.floor(pitchW / 2);
      px(ctx, midPitchX, pitchY + 1, 1, pitchH - 2, '#bbf7d0');
      px(ctx, pitchX + 1, pitchY + 4, 4, Math.max(4, pitchH - 8), '#bbf7d0');
      px(ctx, pitchX + 1, pitchY + 5, 3, Math.max(2, pitchH - 10), '#166534');
      px(ctx, pitchX + pitchW - 5, pitchY + 4, 4, Math.max(4, pitchH - 8), '#bbf7d0');
      px(ctx, pitchX + pitchW - 4, pitchY + 5, 3, Math.max(2, pitchH - 10), '#166534');

      // Subtle tactical passing arrow vectors
      px(ctx, pitchX + 9, pitchY + 4, 7, 1, '#fef08a');
      px(ctx, pitchX + 14, pitchY + 3, 2, 3, '#f59e0b');
      px(ctx, midPitchX - 2, pitchY + pitchH - 5, 8, 1, '#7dd3fc');

      // Live formation magnets mapped cleanly within the tactical pitch
      const magnets = opts.formationMagnetCoords ?? [
        [10, 14],
        [15, 9],
        [15, 14],
        [15, 19],
        [23, 10],
        [23, 14],
        [23, 18],
        [31, 9],
        [33, 14],
        [31, 19],
      ];
      for (const [mx, my] of magnets) {
        const normX = Math.max(0, Math.min(1, (mx - 8) / 22));
        const normY = Math.max(0, Math.min(1, (my - 7) / 14));
        const sx = Math.min(
          pitchX + pitchW - 4,
          Math.max(pitchX + 2, Math.round(pitchX + 2 + normX * (pitchW - 6))),
        );
        const sy = Math.min(
          pitchY + pitchH - 4,
          Math.max(pitchY + 2, Math.round(pitchY + 2 + normY * (pitchH - 6))),
        );
        px(ctx, sx, sy + 1, 2, 2, '#090d16');
        px(ctx, sx, sy, 2, 2, kit.primary);
        px(ctx, sx, sy, 1, 1, '#ffffff');
      }

      // Opposing shape markers on right flank
      px(ctx, pitchX + pitchW - 7, pitchY + 4, 2, 2, oppColor);
      px(ctx, pitchX + pitchW - 9, pitchY + Math.floor(pitchH / 2), 2, 2, oppColor);
      px(ctx, pitchX + pitchW - 7, pitchY + pitchH - 6, 2, 2, oppColor);

      // Right dark-glass tactical strategy readout card (strictly clipped inside noteW!)
      if (noteW >= 8) {
        px(ctx, noteX, pitchY, noteW, pitchH, '#162033');
        px(ctx, noteX, pitchY, noteW, 2, kit.primary);
        const lineW = Math.max(4, noteW - 4);
        px(ctx, noteX + 2, pitchY + 4, lineW, 1, '#e2e8f0');
        px(ctx, noteX + 2, pitchY + 7, Math.max(3, lineW - 2), 1, '#38bdf8');
        px(ctx, noteX + 2, pitchY + 10, Math.max(3, lineW - 1), 1, '#fbbf24');
        px(ctx, noteX + 2, pitchY + 13, Math.max(3, lineW - 3), 1, '#34d399');
        px(ctx, noteX + 2, pitchY + 16, Math.max(3, lineW - 2), 1, oppColor);
      }

      // Metallic marker tray & club dry-erase pens
      px(ctx, 5, h - 5, w - 10, 2, '#64748b');
      px(ctx, 8, h - 6, 5, 2, kit.primary);
      px(ctx, 15, h - 6, 5, 2, '#38bdf8');
      px(ctx, 22, h - 6, 5, 2, '#f59e0b');
      if (w >= 48) {
        px(ctx, w - 14, h - 6, 6, 2, '#e2e8f0');
      }
      break;
    }

    case 'manager_desk': {
      // 64x32 executive mahogany desk + leather chair + dual curved monitors + warm desk lamp
      px(ctx, 3, 26, w - 6, 5, 'rgba(15, 18, 26, 0.36)');
      // Executive high-back leather chair behind desk
      px(ctx, 24, 1, 16, 10, '#141923');
      px(ctx, 25, 2, 14, 7, '#273245');
      px(ctx, 27, 2, 10, 2, '#3d4c66');
      // Mahogany desk top
      px(ctx, 3, 10, w - 6, 18, '#3b2113');
      px(ctx, 4, 10, w - 8, 12, '#683b22');
      px(ctx, 5, 11, w - 10, 9, '#824c2e');
      px(ctx, 5, 11, w - 10, 1, '#a66642');
      // Front panels & brass pulls
      px(ctx, 4, 22, w - 8, 5, '#4c2a17');
      px(ctx, 6, 23, 14, 3, '#5d341d');
      px(ctx, 44, 23, 14, 3, '#5d341d');
      px(ctx, 24, 23, 16, 3, '#422414');
      px(ctx, 12, 24, 3, 1, '#eab308');
      px(ctx, 49, 24, 3, 1, '#eab308');
      // Dual glowing monitors
      px(ctx, 12, 5, 14, 9, '#0f172a');
      px(ctx, 13, 6, 12, 7, '#0ea5e9');
      px(ctx, 14, 7, 10, 5, '#0c4a6e');
      px(ctx, 15, 8, 8, 3, '#10b981');
      px(ctx, 28, 6, 11, 8, '#0f172a');
      px(ctx, 29, 7, 9, 6, '#38bdf8');
      px(ctx, 30, 8, 7, 4, '#1e3a5f');
      px(ctx, 31, 9, 5, 1, '#fde047');
      // Match sheet & club coffee mug
      px(ctx, 42, 13, 8, 6, '#f8fafc');
      px(ctx, 44, 12, 4, 2, '#b45309');
      px(ctx, 43, 15, 6, 1, '#64748b');
      px(ctx, 52, 14, 4, 4, kit.primary);
      px(ctx, 53, 14, 2, 1, '#451a03');
      // Warm brass desk lamp
      px(ctx, 6, 13, 3, 4, '#b45309');
      px(ctx, 5, 10, 5, 3, '#fbbf24');
      px(ctx, 6, 10, 3, 1, '#fef08a');
      break;
    }

    case 'trophy_cabinet': {
      // 64x32 illuminated glass trophy gallery showing up to 10 earned golden cups!
      // v14.0: the wood, cloth and brass follow the cabinet look the player put on
      const look = CABINET_THEMES[opts.cabinetTheme ?? 'mahogany'].canvas;
      px(ctx, 2, 28, w - 4, 3, 'rgba(15, 18, 26, 0.38)');
      px(ctx, 2, 2, w - 4, 27, look.frame[0]);
      px(ctx, 3, 3, w - 6, 25, look.frame[1]);
      px(ctx, 3, 3, w - 6, 2, look.frame[2]);
      // Velvet showcase interior
      px(ctx, 5, 6, w - 10, 19, look.back[0]);
      px(ctx, 5, 6, w - 10, 2, look.back[1]);
      for (const [mx, my, mw, mh, ink] of look.marks) px(ctx, mx, my, mw, mh, ink);
      // Top showcase spotlight bulbs
      for (let lx = 12; lx < w - 10; lx += 12) {
        px(ctx, lx, 6, 3, 1, look.bulb);
      }
      // Brass shelf divider
      px(ctx, 5, 15, w - 10, 2, look.shelf[0]);
      px(ctx, 5, 15, w - 10, 1, look.shelf[1]);
      px(ctx, 5, 24, w - 10, 1, look.shelf[2]);

      const shown = Math.max(0, Math.min(10, Math.round(opts.trophyCount)));
      const slots: ReadonlyArray<readonly [number, number]> = [
        [8, 8],
        [18, 8],
        [29, 8],
        [40, 8],
        [50, 8],
        [8, 17],
        [18, 17],
        [29, 17],
        [40, 17],
        [50, 17],
      ];
      for (let i = 0; i < slots.length; i += 1) {
        const [sx, sy] = slots[i];
        if (i < shown) {
          px(ctx, sx + 1, sy, 4, 4, '#f59e0b');
          px(ctx, sx + 2, sy, 2, 3, '#fde047');
          px(ctx, sx, sy + 1, 1, 2, '#d97706');
          px(ctx, sx + 5, sy + 1, 1, 2, '#d97706');
          px(ctx, sx + 2, sy + 4, 2, 2, '#d97706');
          px(ctx, sx + 1, sy + 6, 4, 1, '#92400e');
          if (Math.floor(opts.timeSec * 2 + i) % 4 === 0) {
            px(ctx, sx + 2, sy, 1, 1, '#ffffff');
          }
        } else {
          px(ctx, sx + 1, sy + 5, 4, 2, look.empty[0]);
          px(ctx, sx + 2, sy + 5, 2, 1, look.empty[1]);
        }
      }

      // Glass diagonal sheen
      px(ctx, 8, 7, 2, 1, 'rgba(226, 242, 255, 0.3)');
      px(ctx, 9, 8, 2, 1, 'rgba(226, 242, 255, 0.24)');
      px(ctx, 44, 17, 2, 1, 'rgba(226, 242, 255, 0.28)');
      px(ctx, 45, 18, 2, 1, 'rgba(226, 242, 255, 0.22)');
      px(ctx, 25, 26, 14, 2, look.plate);
      break;
    }

    case 'lounge_sofa': {
      // 48x16 leather 3-seater: the whole couch, feet included, fits its one-tile footprint
      px(ctx, 1, 14, w - 2, 2, 'rgba(15, 18, 26, 0.34)');
      px(ctx, 4, 13, 2, 2, '#10141c');
      px(ctx, w - 6, 13, 2, 2, '#10141c');
      // Backrest
      px(ctx, 2, 0, w - 4, 8, '#1e2430');
      px(ctx, 4, 1, w - 8, 5, '#313c4f');
      px(ctx, 5, 1, w - 10, 1, '#475569');
      // 3 seat cushions over the front board
      px(ctx, 3, 6, w - 6, 8, '#1e2430');
      px(ctx, 5, 7, 12, 4, '#39465e');
      px(ctx, 18, 7, 12, 4, '#39465e');
      px(ctx, 31, 7, 12, 4, '#39465e');
      for (const cx of [5, 18, 31]) px(ctx, cx, 7, 12, 1, '#465571');
      px(ctx, 5, 12, w - 10, 1, '#2a3446');
      // Armrests
      px(ctx, 1, 4, 4, 10, '#1e2430');
      px(ctx, 2, 5, 2, 8, '#3d4b63');
      px(ctx, w - 5, 4, 4, 10, '#1e2430');
      px(ctx, w - 4, 5, 2, 8, '#3d4b63');
      // Club accent throw pillow
      px(ctx, 7, 3, 6, 5, kit.primary);
      px(ctx, 8, 4, 4, 3, clubLight);
      px(ctx, 9, 5, 2, 1, kit.trim);
      break;
    }

    case 'coffee_table': {
      // 32x16 glass & walnut lounge coffee table with tactical magazine & espresso
      px(ctx, 2, 12, w - 4, 3, 'rgba(15, 18, 26, 0.3)');
      px(ctx, 3, 10, 2, 4, '#3b2416');
      px(ctx, w - 5, 10, 2, 4, '#3b2416');
      px(ctx, 2, 3, w - 4, 9, '#4a2e1c');
      px(ctx, 4, 4, w - 8, 7, '#7dd3fc');
      px(ctx, 5, 5, w - 10, 5, '#93c5fd');
      px(ctx, 6, 5, 3, 1, '#e0f2fe');
      // Magazine & espresso cup
      px(ctx, 8, 6, 7, 4, '#f8fafc');
      px(ctx, 9, 7, 5, 2, kit.primary);
      px(ctx, 20, 6, 3, 3, '#f8fafc');
      px(ctx, 21, 7, 1, 1, '#451a03');
      break;
    }

    case 'bookshelf': {
      px(ctx, 2, 29, w - 4, 2, 'rgba(10, 14, 22, 0.35)');
      px(ctx, 2, 2, w - 4, 28, '#3d2415');
      px(ctx, 3, 3, w - 6, 26, '#5c3822');
      const colors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#e2e8f0', kit.primary];
      for (let s = 0; s < 3; s += 1) {
        const sy = 5 + s * 8;
        px(ctx, 4, sy, w - 8, 6, '#26170e');
        for (let b = 0; b < 7; b += 1) {
          const bx = 5 + b * 3;
          const bh = 4 + ((b + s) % 2);
          px(ctx, bx, sy + (6 - bh), 2, bh, colors[(b + s * 2) % colors.length]);
        }
        px(ctx, 4, sy + 6, w - 8, 2, '#784c30');
      }
      break;
    }

    case 'potted_plant': {
      px(ctx, 3, 13, 10, 2, 'rgba(10, 14, 22, 0.3)');
      px(ctx, 4, 9, 8, 5, '#9a4a2a');
      px(ctx, 5, 9, 6, 4, '#c2623c');
      px(ctx, 3, 8, 10, 2, '#d9774e');
      px(ctx, 3, 3, 10, 6, '#184b2c');
      px(ctx, 4, 2, 8, 5, '#257042');
      px(ctx, 5, 1, 6, 3, '#3ea160');
      px(ctx, 6, 2, 2, 2, '#69cb88');
      break;
    }

    case 'club_banner': {
      // Backlit architectural club crest plaque on brushed brass mount
      px(ctx, 2, 14, 12, 2, 'rgba(6, 10, 18, 0.35)');
      px(ctx, 2, 1, 12, 2, '#eab308');
      px(ctx, 3, 1, 10, 1, '#fef08a');
      px(ctx, 3, 3, 10, 10, '#0f172a');
      px(ctx, 4, 3, 8, 9, kit.primary);
      px(ctx, 5, 4, 6, 7, clubLight);
      px(ctx, 5, 4, 3, 7, kit.primary);
      px(ctx, 6, 5, 4, 4, kit.trim);
      px(ctx, 7, 6, 2, 2, kit.secondary);
      px(ctx, 4, 12, 8, 2, clubDark);
      px(ctx, 6, 14, 4, 1, clubDark);
      break;
    }

    case 'locker_bank': {
      // Pro illuminated 3-bay (48x32) or 5-bay (80x32) superclub locker bank with glowing club LED crown
      px(ctx, 1, 29, w - 2, 2, 'rgba(5, 8, 15, 0.45)');
      px(ctx, 1, 1, w - 2, 29, '#0d131f');
      // Continuous glowing club-color overhead LED crown rail
      px(ctx, 1, 2, w - 2, 1, mixHex(kit.primary, '#ffffff', 0.4));
      px(ctx, 1, 3, w - 2, 1, kit.primary);

      const bayCount = Math.max(2, Math.floor((w - 2) / 14));
      const bayW = Math.floor((w - 2) / bayCount);
      const cleatColors = ['#38bdf8', '#facc15', '#f43f5e', '#34d399', '#e2e8f0'];

      for (let i = 0; i < bayCount; i += 1) {
        const lx = 2 + i * bayW;
        const innerW = Math.max(8, bayW - 3);
        // Walnut architectural divider bay housing
        px(ctx, lx, 4, bayW - 1, 25, '#3b2619');
        px(ctx, lx + 1, 5, innerW, 23, '#101724');
        // Warm overhead spotlight inside cubby
        px(ctx, lx + 2, 5, Math.max(2, innerW - 2), 1, '#fef08a');
        // Player nameplate header with club trim bar
        px(ctx, lx + 2, 7, Math.max(2, innerW - 2), 2, kit.primary);
        px(ctx, lx + 3, 7, Math.max(1, innerW - 5), 1, kit.trim);

        // Coat hanger + sculpted hanging matchday jersey
        const cx = lx + 1 + Math.floor(innerW / 2);
        px(ctx, cx, 9, 1, 1, '#94a3b8');
        // Left & right sleeves
        px(ctx, cx - 4, 10, 2, 4, clubDark);
        px(ctx, cx + 3, 10, 2, 4, clubDark);
        // Torso & crisp collar/chest sash
        px(ctx, cx - 2, 10, 5, 7, kit.primary);
        px(ctx, cx - 1, 10, 3, 6, clubLight);
        px(ctx, cx - 1, 10, 3, 1, kit.trim);
        px(ctx, cx - 2, 13, 5, 1, kit.trim);

        // Integrated walnut/leather seat cubby & folded shorts
        px(ctx, lx + 1, 19, innerW, 3, '#8f613d');
        px(ctx, lx + 1, 19, innerW, 1, '#b88256');
        px(ctx, lx + 2, 17, 4, 2, kit.secondary);

        // Lower ventilated cleat rack with distinctive football boots
        px(ctx, lx + 1, 22, innerW, 5, '#0b1019');
        const cleatCol = cleatColors[i % cleatColors.length];
        px(ctx, lx + 2, 24, 3, 2, cleatCol);
        px(ctx, lx + 6, 24, 3, 2, '#f8fafc');
        px(ctx, lx + 2, 26, 3, 1, '#334155');
        px(ctx, lx + 6, 26, 3, 1, '#334155');
      }
      break;
    }

    case 'locker_bench': {
      // Tufted obsidian leather & walnut pro dressing bench with club stitched runner
      px(ctx, 2, 13, w - 4, 3, 'rgba(6, 9, 16, 0.42)');
      // Angled brushed steel legs
      px(ctx, 4, 10, 2, 4, '#64748b');
      px(ctx, w - 6, 10, 2, 4, '#64748b');
      // Walnut under-rail
      px(ctx, 2, 9, w - 4, 2, '#694327');
      // Dark quilted leather cushion with club center upholstery stripe
      px(ctx, 2, 5, w - 4, 5, '#192130');
      px(ctx, 3, 5, w - 6, 3, '#273349');
      const midX = Math.floor(w / 2);
      px(ctx, midX - 4, 5, 8, 4, kit.primary);
      px(ctx, midX - 4, 6, 8, 1, kit.trim);
      // Tuft stitch dimples
      for (let tx = 6; tx < w - 6; tx += 7) {
        px(ctx, tx, 6, 1, 2, '#131924');
      }
      // Folded club towel, tactical tablet & isotonic sports drinks
      px(ctx, 5, 3, 6, 3, kit.trim);
      px(ctx, 6, 3, 4, 2, kit.primary);
      px(ctx, w - 16, 3, 5, 3, '#0f172a');
      px(ctx, w - 15, 4, 3, 1, '#38bdf8');
      px(ctx, w - 9, 2, 2, 4, '#38bdf8');
      px(ctx, w - 6, 2, 2, 4, '#10b981');
      px(ctx, w - 9, 1, 2, 1, '#e2e8f0');
      px(ctx, w - 6, 1, 2, 1, '#e2e8f0');
      break;
    }

    case 'tactics_tv': {
      // Ambilight 4K tactical broadcast monitor (scales across 32x16, 32x32, 48x32)
      const oppColor = opts.opponentPrimary ?? '#38bdf8';
      const tall = h >= 24;
      const frameH = tall ? h - 5 : 13;
      const frameY = tall ? 2 : 2;
      // Soft Ambilight club LED glow halo around screen edges
      px(ctx, 0, frameY - 1, w, frameH + 2, hexToRgba(kit.primary, 0.24));
      px(ctx, 1, frameY, w - 2, frameH, '#0b101b');
      px(ctx, 2, frameY + 1, w - 4, frameH - 2, '#2b3648');
      // Bottom titanium chin & blinking emerald standby LED
      px(ctx, 3, frameY + frameH - 2, w - 6, 1, '#64748b');
      px(ctx, w - 5, frameY + frameH - 2, 2, 1, '#34d399');

      const sx = 3;
      const sy = frameY + 2;
      const sw = Math.max(12, w - 6);
      const sh = Math.max(8, frameH - 5);

      if (tall) {
        // Broadcast header strip: Home color vs Opponent color + pulsing LIVE dot
        px(ctx, sx, sy, sw, 4, '#0f172a');
        px(ctx, sx + 1, sy + 1, 7, 2, kit.primary);
        px(ctx, sx + sw - 8, sy + 1, 7, 2, oppColor);
        const liveOn = Math.floor(opts.timeSec * 2) % 2 === 0;
        px(ctx, Math.floor(w / 2) - 1, sy + 1, 2, 2, liveOn ? '#ef4444' : '#7f1d1d');

        // Live 2D tactical pitch radar
        const py = sy + 4;
        const ph = Math.max(8, sh - 7);
        px(ctx, sx, py, sw, ph, '#14532d');
        for (let row = py + 2; row < py + ph - 1; row += 4) {
          px(ctx, sx + 1, row, sw - 2, 2, '#166534');
        }
        px(ctx, sx, py, sw, 1, '#bbf7d0');
        px(ctx, sx, py + ph - 1, sw, 1, '#bbf7d0');
        px(ctx, Math.floor(w / 2), py + 1, 1, ph - 2, '#86efac');

        const wave = Math.sin(opts.timeSec * 2.2);
        const bx = sx + 5 + Math.round((wave * 0.5 + 0.5) * Math.max(4, sw - 12));
        const by = py + Math.floor(ph / 2) + Math.round(Math.cos(opts.timeSec * 3.1) * 2);
        // Home dots
        px(ctx, sx + 4, py + 3, 2, 2, kit.primary);
        px(ctx, sx + 9 + Math.round(wave * 2), py + ph - 5, 2, 2, kit.primary);
        px(ctx, Math.floor(w / 2) - 3, py + Math.floor(ph / 2) - 2, 2, 2, kit.primary);
        // Away dots
        px(ctx, sx + sw - 6, py + 3, 2, 2, oppColor);
        px(ctx, sx + sw - 11 - Math.round(wave * 2), py + ph - 5, 2, 2, oppColor);
        px(ctx, Math.floor(w / 2) + 3, py + Math.floor(ph / 2), 2, 2, oppColor);
        // Animated passing ball
        px(ctx, bx, by, 2, 2, '#fde047');

        // Bottom tactical possession telemetry bar
        const ty = py + ph;
        px(ctx, sx, ty, sw, 3, '#0b101b');
        const splitW = Math.round(sw * (0.52 + wave * 0.08));
        px(ctx, sx + 1, ty + 1, splitW, 1, kit.primary);
        px(ctx, sx + 1 + splitW, ty + 1, Math.max(1, sw - 2 - splitW), 1, oppColor);

        // Subtle diagonal OLED screen reflection
        px(ctx, sx + 3, py + 2, 2, 1, 'rgba(255, 255, 255, 0.22)');
        px(ctx, sx + 4, py + 3, 2, 1, 'rgba(255, 255, 255, 0.16)');
      } else {
        px(ctx, sx, sy, sw, sh, '#166534');
        px(ctx, Math.floor(w / 2), sy, 1, sh, '#bbf7d0');
        const bx = 9 + Math.round((Math.sin(opts.timeSec * 2) * 0.5 + 0.5) * Math.max(4, w - 20));
        px(ctx, bx, sy + 4, 2, 2, '#facc15');
        px(ctx, 8, sy + 2, 2, 2, kit.primary);
        px(ctx, w - 10, sy + 5, 2, 2, oppColor);
      }
      break;
    }

    case 'water_cooler': {
      // Pro club stainless & obsidian hydration station with club crest front
      px(ctx, 3, 13, 10, 2, 'rgba(6, 10, 18, 0.38)');
      px(ctx, 4, 7, 8, 7, '#1e293b');
      px(ctx, 5, 7, 6, 6, '#334155');
      px(ctx, 5, 10, 6, 3, kit.primary);
      px(ctx, 6, 11, 4, 1, kit.trim);
      px(ctx, 6, 8, 2, 1, '#ef4444');
      px(ctx, 9, 8, 2, 1, '#38bdf8');
      // Chilled crystal water reservoir
      px(ctx, 5, 1, 6, 6, '#0284c7');
      px(ctx, 5, 2, 5, 4, '#38bdf8');
      px(ctx, 6, 2, 2, 3, '#bae6fd');
      break;
    }

    case 'medical_bed': {
      px(ctx, 2, 13, w - 4, 3, 'rgba(15, 23, 42, 0.25)');
      px(ctx, 3, 11, 2, 4, '#64748b');
      px(ctx, w - 5, 11, 2, 4, '#64748b');
      px(ctx, 2, 4, w - 4, 8, '#94a3b8');
      px(ctx, 3, 4, w - 6, 7, '#f8fafc');
      px(ctx, 11, 5, w - 15, 6, '#0ea5e9');
      px(ctx, 11, 5, w - 15, 2, '#38bdf8');
      px(ctx, 4, 5, 6, 5, '#e2e8f0');
      px(ctx, 5, 5, 4, 3, '#ffffff');
      break;
    }

    case 'ice_bath_tub': {
      // 32x16 pro cold-plunge recovery tub with shimmering icy water
      px(ctx, 2, 13, w - 4, 3, 'rgba(15, 23, 42, 0.26)');
      px(ctx, 2, 3, w - 4, 11, '#475569');
      px(ctx, 3, 3, w - 6, 9, '#cbd5e1');
      px(ctx, 5, 5, w - 10, 6, '#38bdf8');
      px(ctx, 6, 5, w - 12, 3, '#7dd3fc');
      const shimmer = Math.floor(opts.timeSec * 3) % 6;
      px(ctx, 8 + shimmer, 6, 3, 1, '#f0f9ff');
      px(ctx, 18 - shimmer, 8, 2, 1, '#e0f2fe');
      break;
    }

    case 'first_aid_cabinet': {
      px(ctx, 2, 1, 12, 14, '#94a3b8');
      px(ctx, 3, 2, 10, 12, '#f8fafc');
      px(ctx, 7, 4, 2, 6, '#ef4444');
      px(ctx, 5, 6, 6, 2, '#ef4444');
      px(ctx, 4, 12, 8, 1, '#cbd5e1');
      break;
    }

    case 'training_cones': {
      const coneCoords = [
        [4, 9],
        [14, 5],
        [24, 10],
      ];
      for (const [cx, cy] of coneCoords) {
        px(ctx, cx, cy + 4, 6, 2, 'rgba(10, 22, 14, 0.3)');
        px(ctx, cx + 1, cy + 3, 4, 2, '#ea580c');
        px(ctx, cx + 2, cy + 1, 2, 3, '#f97316');
        px(ctx, cx + 2, cy, 2, 1, '#fdba74');
        px(ctx, cx + 2, cy + 2, 2, 1, '#ffffff');
      }
      px(ctx, 9, 2, 1, 8, '#cbd5e1');
      px(ctx, 10, 2, 4, 3, '#facc15');
      break;
    }

    case 'training_mannequin': {
      // 16x16 bright yellow free-kick/dribble silhouette dummy
      px(ctx, 4, 13, 8, 2, 'rgba(10, 24, 14, 0.34)');
      px(ctx, 7, 11, 2, 3, '#475569');
      px(ctx, 5, 5, 6, 7, '#eab308');
      px(ctx, 6, 5, 4, 6, '#facc15');
      px(ctx, 6, 2, 4, 3, '#fde047');
      break;
    }

    case 'mini_goal_left':
    case 'mini_goal_right': {
      const isLeft = kind === 'mini_goal_left';
      px(ctx, 1, h - 4, 14, 4, 'rgba(10, 24, 16, 0.34)');
      const netX = isLeft ? 2 : 3;
      const netW = 11;
      px(ctx, netX, 3, netW, h - 6, 'rgba(226, 242, 255, 0.18)');
      for (let ny = 4; ny < h - 4; ny += 3) {
        px(ctx, netX, ny, netW, 1, 'rgba(241, 245, 249, 0.45)');
      }
      for (let nx = netX + 2; nx < netX + netW; nx += 3) {
        px(ctx, nx, 3, 1, h - 6, 'rgba(241, 245, 249, 0.38)');
      }
      const postX = isLeft ? 13 : 1;
      px(ctx, 1, 2, 14, 2, '#f8fafc');
      px(ctx, 1, h - 4, 14, 2, '#e2e8f0');
      px(ctx, postX, 2, 2, h - 4, '#ffffff');
      px(ctx, isLeft ? 1 : 13, 2, 2, h - 4, '#94a3b8');
      break;
    }

    case 'ball_rack': {
      px(ctx, 2, 13, 12, 2, 'rgba(10, 22, 14, 0.34)');
      px(ctx, 2, 4, 12, 10, '#334155');
      px(ctx, 3, 5, 10, 8, '#1e293b');
      const balls = [
        [4, 5],
        [9, 5],
        [4, 9],
        [9, 9],
      ];
      for (const [bx, by] of balls) {
        px(ctx, bx, by, 3, 3, '#f8fafc');
        px(ctx, bx + 1, by + 1, 1, 1, '#1e293b');
      }
      px(ctx, 2, 4, 12, 1, '#94a3b8');
      px(ctx, 2, 13, 12, 1, '#94a3b8');
      px(ctx, 7, 4, 2, 10, '#64748b');
      break;
    }

    case 'floodlight_base': {
      px(ctx, 4, 12, 8, 3, 'rgba(10, 18, 26, 0.4)');
      px(ctx, 5, 10, 6, 4, '#475569');
      px(ctx, 6, 0, 4, 12, '#64748b');
      px(ctx, 7, 0, 1, 12, '#cbd5e1');
      px(ctx, 9, 0, 1, 12, '#334155');
      break;
    }

    case 'tree_trunk': {
      px(ctx, 2, 11, 12, 4, 'rgba(10, 24, 14, 0.36)');
      px(ctx, 5, 2, 6, 12, '#4a2e1b');
      px(ctx, 6, 2, 3, 11, '#6b4428');
      px(ctx, 6, 3, 1, 9, '#855837');
      px(ctx, 4, 11, 2, 2, '#5c3a22');
      px(ctx, 10, 11, 2, 2, '#3b2415');
      break;
    }

    case 'scout_desk': {
      px(ctx, 2, 27, w - 4, 4, 'rgba(10, 24, 14, 0.34)');
      px(ctx, 4, 20, 3, 9, '#57361e');
      px(ctx, w - 7, 20, 3, 9, '#57361e');
      px(ctx, 2, 12, w - 4, 11, '#57361e');
      px(ctx, 3, 13, w - 6, 8, '#8a5834');
      px(ctx, 3, 13, w - 6, 2, '#b0764a');
      px(ctx, 5, 14, 8, 6, '#f8fafc');
      px(ctx, 6, 15, 6, 1, '#3b82f6');
      px(ctx, 6, 17, 5, 1, '#94a3b8');
      px(ctx, 16, 9, 11, 6, '#1e293b');
      px(ctx, 17, 10, 9, 4, '#38bdf8');
      px(ctx, 16, 15, 11, 3, '#475569');
      px(ctx, w - 6, 4, 1, 10, '#cbd5e1');
      px(ctx, w - 12, 4, 6, 4, kit.primary);
      px(ctx, w - 11, 5, 4, 2, kit.trim);
      break;
    }

    case 'notice_board': {
      px(ctx, 2, 13, w - 4, 2, 'rgba(10, 24, 14, 0.3)');
      px(ctx, 2, 1, w - 4, 13, '#57361e');
      px(ctx, 3, 2, w - 6, 11, '#b88450');
      px(ctx, 4, 3, w - 8, 9, '#c99761');
      px(ctx, 5, 4, 6, 6, '#fef3c7');
      px(ctx, 7, 3, 2, 1, '#ef4444');
      px(ctx, 13, 4, 6, 7, '#e0f2fe');
      px(ctx, 15, 3, 2, 1, '#10b981');
      px(ctx, 21, 5, 6, 5, '#fce7f3');
      px(ctx, 23, 4, 2, 1, '#f59e0b');
      break;
    }

    case 'outdoor_bench': {
      px(ctx, 2, 13, w - 4, 3, 'rgba(10, 24, 14, 0.34)');
      px(ctx, 4, 10, 2, 4, '#334155');
      px(ctx, w - 6, 10, 2, 4, '#334155');
      px(ctx, 2, 4, w - 4, 7, '#634128');
      px(ctx, 2, 4, w - 4, 2, '#996a45');
      px(ctx, 2, 7, w - 4, 2, '#805535');
      break;
    }

    case 'trophy_plinth': {
      // 48x48 grand ceremonial championship trophy podium (3x3 tiles)
      const cx = Math.floor(w / 2);
      const isGrand = w >= 40 && h >= 40;
      const oppKit = guardClubKitContrast(
        opts.opponentPrimary ?? opts.clubSecondary,
        opts.opponentSecondary ?? opts.clubPrimary,
      );
      const isUcl = opts.trophyStyle === 'ucl';

      if (!isGrand) {
        // Compact fallback if rendered inside a smaller 32x32 prop slot
        px(ctx, 5, 28, w - 10, 3, 'rgba(5, 10, 18, 0.48)');
        px(ctx, 7, 17, w - 14, 12, '#1e293b');
        px(ctx, 6, 15, w - 12, 3, '#b45309');
        px(ctx, 6, 15, w - 12, 1, '#fde047');
        px(ctx, 9, 19, w - 18, 7, kit.primary);
        px(ctx, cx - 5, 4, 10, 7, isUcl ? '#e2e8f0' : '#f59e0b');
        px(ctx, cx - 4, 3, 8, 7, isUcl ? '#ffffff' : '#fde047');
        break;
      }

      // 1) Radiant ceremonial floor halo & crisp shadow beneath stepped podium
      px(ctx, cx - 19, h - 10, 38, 9, 'rgba(251, 191, 36, 0.14)');
      px(ctx, cx - 16, h - 8, 32, 7, 'rgba(254, 240, 138, 0.16)');
      px(ctx, cx - 18, h - 5, 36, 4, 'rgba(4, 7, 14, 0.62)');

      // 2) Two-tier obsidian marble & brushed-brass pedestal (y = h - 22 .. h - 3)
      // Lower plinth step
      px(ctx, cx - 16, h - 7, 32, 5, '#0b1220');
      px(ctx, cx - 15, h - 6, 30, 3, '#1e293b');
      px(ctx, cx - 15, h - 7, 30, 1, '#475569');
      px(ctx, cx - 13, h - 5, 26, 1, '#d97706');

      // Main pedestal column
      px(ctx, cx - 13, h - 19, 26, 12, '#0b1220');
      px(ctx, cx - 12, h - 18, 24, 11, '#1e293b');
      px(ctx, cx - 12, h - 18, 2, 11, '#334155');
      px(ctx, cx + 10, h - 18, 2, 11, '#334155');

      // Dual-finalist velvet sash front drape (left: user club, right: opponent)
      px(ctx, cx - 10, h - 17, 10, 9, kit.primary);
      px(ctx, cx - 10, h - 17, 10, 1, mixHex(kit.primary, '#ffffff', 0.28));
      px(ctx, cx, h - 17, 10, 9, oppKit.primary);
      px(ctx, cx, h - 17, 10, 1, mixHex(oppKit.primary, '#ffffff', 0.28));
      px(ctx, cx - 1, h - 17, 2, 9, '#eab308');
      px(ctx, cx, h - 17, 1, 9, '#fef08a');

      // Embossed brass championship plaque on pedestal
      px(ctx, cx - 6, h - 14, 12, 4, '#78350f');
      px(ctx, cx - 5, h - 13, 10, 2, '#f59e0b');
      px(ctx, cx - 4, h - 13, 8, 1, '#fef08a');

      // Top gold cornice deck & royal velvet display cushion
      px(ctx, cx - 14, h - 20, 28, 3, '#92400e');
      px(ctx, cx - 14, h - 21, 28, 2, '#f59e0b');
      px(ctx, cx - 13, h - 21, 26, 1, '#fef08a');
      const cushionMain = isUcl ? '#1e3a8a' : '#881337';
      const cushionHi = isUcl ? '#3b82f6' : '#e11d48';
      px(ctx, cx - 9, h - 22, 18, 2, '#0b101b');
      px(ctx, cx - 8, h - 22, 16, 1, cushionMain);
      px(ctx, cx - 6, h - 22, 12, 1, cushionHi);

      // 3) Giant gleaming championship cup (sitting atop cushion at baseY = h - 22 = 26)
      const baseY = h - 22;
      if (isUcl) {
        // --- UEFA Champions League Silver "Big Ears" Trophy ---
        // Stepped silver & slate marble foot + fluted stem
        px(ctx, cx - 6, baseY - 3, 12, 3, '#0b101b');
        px(ctx, cx - 5, baseY - 3, 10, 2, '#94a3b8');
        px(ctx, cx - 4, baseY - 3, 6, 1, '#f8fafc');
        px(ctx, cx - 4, baseY - 5, 8, 2, '#d97706');
        px(ctx, cx - 3, baseY - 5, 6, 1, '#fef08a');
        px(ctx, cx - 3, baseY - 8, 6, 3, '#0b101b');
        px(ctx, cx - 2, baseY - 8, 4, 3, '#cbd5e1');
        px(ctx, cx - 2, baseY - 8, 2, 3, '#ffffff');

        // Sculpted amphora bowl with crisp 1px dark silhouette outline
        const uclRows: ReadonlyArray<readonly [number, number]> = [
          [4, 8],
          [5, 8],
          [6, 8],
          [7, 7],
          [8, 7],
          [9, 7],
          [10, 6],
          [11, 6],
          [12, 6],
          [13, 5],
          [14, 5],
          [15, 5],
          [16, 4],
          [17, 4],
        ];
        // Top rim border
        px(ctx, cx - 8, 3, 16, 1, '#0b101b');
        px(ctx, cx - 5, 18, 10, 1, '#0b101b');
        for (const [ry, hw] of uclRows) {
          px(ctx, cx - hw - 1, ry, hw * 2 + 2, 1, '#0b101b');
          px(ctx, cx - hw, ry, hw * 2, 1, '#e2e8f0');
          // Left specular edge & highlight band
          px(ctx, cx - hw, ry, 1, 1, '#94a3b8');
          px(ctx, cx - hw + 1, ry, Math.max(2, Math.floor(hw * 0.45)), 1, '#ffffff');
          // Cool sky chrome reflection strip
          px(ctx, cx, ry, Math.max(1, Math.floor(hw * 0.35)), 1, '#bae6fd');
          // Right shadow curve
          px(ctx, cx + Math.max(1, hw - 2), ry, 2, 1, '#64748b');
        }
        // Dark hollow inner rim & gleaming front lip
        px(ctx, cx - 7, 4, 14, 2, '#0f172a');
        px(ctx, cx - 6, 4, 12, 1, '#334155');
        px(ctx, cx - 7, 6, 14, 1, '#ffffff');

        // Center star-ball engraving
        px(ctx, cx - 1, 9, 3, 3, '#cbd5e1');
        px(ctx, cx, 9, 1, 3, '#ffffff');
        px(ctx, cx - 1, 10, 3, 1, '#fef08a');

        // Signature Giant Sweeping "Big Ears" Wings (hollow inner arch without erasing background)
        // Left Ear
        px(ctx, cx - 14, 4, 6, 3, '#0b101b');
        px(ctx, cx - 16, 6, 1, 8, '#0b101b');
        px(ctx, cx - 15, 6, 2, 8, '#e2e8f0');
        px(ctx, cx - 13, 7, 1, 6, '#0b101b');
        px(ctx, cx - 14, 13, 8, 4, '#0b101b');
        px(ctx, cx - 13, 5, 5, 2, '#e2e8f0');
        px(ctx, cx - 15, 6, 1, 7, '#ffffff');
        px(ctx, cx - 13, 14, 7, 2, '#cbd5e1');

        // Right Ear
        px(ctx, cx + 8, 4, 6, 3, '#0b101b');
        px(ctx, cx + 12, 7, 1, 6, '#0b101b');
        px(ctx, cx + 13, 6, 2, 8, '#94a3b8');
        px(ctx, cx + 15, 6, 1, 8, '#0b101b');
        px(ctx, cx + 6, 13, 8, 4, '#0b101b');
        px(ctx, cx + 8, 5, 5, 2, '#e2e8f0');
        px(ctx, cx + 14, 6, 1, 7, '#ffffff');
        px(ctx, cx + 6, 14, 7, 2, '#94a3b8');

        // Draped finalist ribbons hanging from handle joins
        px(ctx, cx - 12, 16, 3, 7, '#0b101b');
        px(ctx, cx - 11, 16, 2, 6, kit.primary);
        px(ctx, cx - 11, 16, 1, 5, mixHex(kit.primary, '#ffffff', 0.32));
        px(ctx, cx + 9, 16, 3, 7, '#0b101b');
        px(ctx, cx + 9, 16, 2, 6, oppKit.primary);
        px(ctx, cx + 10, 16, 1, 5, mixHex(oppKit.primary, '#ffffff', 0.32));
      } else {
        // --- Imperial Gold Championship Cup Trophy (Domestic Cup / League Final) ---
        px(ctx, cx - 6, baseY - 3, 12, 3, '#141016');
        px(ctx, cx - 5, baseY - 3, 10, 2, '#b45309');
        px(ctx, cx - 4, baseY - 3, 6, 1, '#fde047');
        px(ctx, cx - 3, baseY - 8, 6, 5, '#141016');
        px(ctx, cx - 2, baseY - 8, 4, 5, '#d97706');
        px(ctx, cx - 2, baseY - 8, 2, 5, '#fde047');
        px(ctx, cx - 3, baseY - 6, 6, 2, '#f59e0b');

        // Royal crown finial spire & domed lid (y = 1..6)
        px(ctx, cx - 2, 1, 4, 4, '#141016');
        px(ctx, cx - 1, 1, 2, 3, '#fde047');
        px(ctx, cx, 1, 1, 2, '#ffffff');
        px(ctx, cx - 6, 4, 12, 3, '#141016');
        px(ctx, cx - 5, 5, 10, 2, '#f59e0b');
        px(ctx, cx - 4, 5, 6, 1, '#fef08a');

        // Sculpted golden chalice body (y = 7..18)
        const goldRows: ReadonlyArray<readonly [number, number]> = [
          [7, 8],
          [8, 8],
          [9, 7],
          [10, 7],
          [11, 7],
          [12, 6],
          [13, 6],
          [14, 5],
          [15, 5],
          [16, 4],
          [17, 4],
        ];
        px(ctx, cx - 5, 18, 10, 1, '#141016');
        for (const [ry, hw] of goldRows) {
          px(ctx, cx - hw - 1, ry, hw * 2 + 2, 1, '#141016');
          px(ctx, cx - hw, ry, hw * 2, 1, '#f59e0b');
          px(ctx, cx - hw, ry, 1, 1, '#d97706');
          px(ctx, cx - hw + 1, ry, Math.max(2, Math.floor(hw * 0.45)), 1, '#fef08a');
          px(ctx, cx - hw + 2, ry, 2, 1, '#fef9c3');
          px(ctx, cx + Math.max(1, hw - 2), ry, 2, 1, '#92400e');
        }

        // Embossed jewel medallion on chalice center
        px(ctx, cx - 2, 10, 4, 4, '#92400e');
        px(ctx, cx - 1, 11, 2, 2, '#ef4444');
        px(ctx, cx - 1, 11, 1, 1, '#ffffff');

        // Grand ornate scroll handles (open inner loops without clearRect)
        px(ctx, cx - 14, 7, 6, 3, '#141016');
        px(ctx, cx - 14, 9, 4, 5, '#141016');
        px(ctx, cx - 14, 14, 8, 3, '#141016');
        px(ctx, cx - 13, 8, 5, 2, '#fde047');
        px(ctx, cx - 13, 10, 2, 4, '#f59e0b');
        px(ctx, cx - 13, 14, 7, 2, '#d97706');

        px(ctx, cx + 8, 7, 6, 3, '#141016');
        px(ctx, cx + 10, 9, 4, 5, '#141016');
        px(ctx, cx + 6, 14, 8, 3, '#141016');
        px(ctx, cx + 8, 8, 5, 2, '#fde047');
        px(ctx, cx + 11, 10, 2, 4, '#d97706');
        px(ctx, cx + 6, 14, 7, 2, '#d97706');

        // Finalist ribbons draped down from handle base
        px(ctx, cx - 11, 16, 3, 7, '#141016');
        px(ctx, cx - 10, 16, 2, 6, kit.primary);
        px(ctx, cx - 10, 16, 1, 5, mixHex(kit.primary, '#ffffff', 0.32));
        px(ctx, cx + 8, 16, 3, 7, '#141016');
        px(ctx, cx + 8, 16, 2, 6, oppKit.primary);
        px(ctx, cx + 9, 16, 1, 5, mixHex(oppKit.primary, '#ffffff', 0.32));
      }

      // 4) Smooth animated specular sheen & twinkling cross sparkles
      const sweepStep = Math.floor((opts.timeSec * 4) % 10);
      if (sweepStep < 5) {
        const sx = cx - 4 + sweepStep * 2;
        px(ctx, sx, 8, 1, 4, 'rgba(255, 255, 255, 0.72)');
        px(ctx, sx - 1, 12, 1, 3, 'rgba(255, 255, 255, 0.45)');
      }
      const spPhase = Math.floor(opts.timeSec * 2.8) % 3;
      const spX = spPhase === 0 ? cx - 6 : spPhase === 1 ? cx + 12 : cx - 12;
      const spY = spPhase === 0 ? 3 : spPhase === 1 ? 6 : 9;
      px(ctx, spX, spY - 1, 1, 3, '#ffffff');
      px(ctx, spX - 1, spY, 3, 1, isUcl ? '#bae6fd' : '#fef08a');
      px(ctx, spX, spY, 1, 1, '#ffffff');
      break;
    }

    case 'split_final_banner': {
      // Championship half-and-half illuminated crest plaque using clubPrimary (left) and clubSecondary (right)
      px(ctx, 2, 14, 12, 2, 'rgba(5, 8, 16, 0.4)');
      px(ctx, 1, 1, 14, 2, '#eab308');
      px(ctx, 2, 1, 12, 1, '#fef08a');
      px(ctx, 2, 3, 12, 10, '#0b101b');
      px(ctx, 3, 3, 5, 9, opts.clubPrimary);
      px(ctx, 8, 3, 5, 9, opts.clubSecondary);
      px(ctx, 7, 3, 2, 9, '#fef08a');
      px(ctx, 6, 5, 4, 4, '#eab308');
      px(ctx, 7, 6, 2, 2, '#ffffff');
      px(ctx, 4, 12, 4, 2, shadeHex(opts.clubPrimary, 0.72));
      px(ctx, 8, 12, 4, 2, shadeHex(opts.clubSecondary, 0.72));
      break;
    }

    case 'tunnel_led_pylon': {
      // 16x32 brushed-steel stadium tunnel vertical light column with luminous club LED diffuser
      px(ctx, 3, 29, 10, 3, 'rgba(5, 8, 15, 0.45)');
      // Soft colored light aura cast beside pylon
      px(ctx, 2, 6, 12, 20, hexToRgba(kit.primary, 0.16));
      // Brushed dark steel housing & top ceiling collar
      px(ctx, 4, 1, 8, 29, '#111826');
      px(ctx, 5, 2, 6, 27, '#273247');
      px(ctx, 2, 28, 12, 2, '#334155');
      // Top warm emitter bar
      px(ctx, 5, 2, 6, 2, '#fef08a');
      // Tall continuous vertical club-color LED light diffuser
      px(ctx, 6, 5, 4, 22, kit.primary);
      px(ctx, 7, 5, 2, 22, mixHex(kit.primary, '#ffffff', 0.48));
      px(ctx, 6, 27, 4, 1, kit.trim);
      break;
    }

    case 'tunnel_media_board': {
      // 64x32 European stadium tunnel press & broadcast matchday backdrop wall
      const oppPrimary = opts.opponentPrimary ?? kit.secondary;
      const oppSecondary = opts.opponentSecondary ?? kit.trim;
      const oppKit = guardClubKitContrast(oppPrimary, oppSecondary);
      const isFinalMatch =
        opts.clubPrimary.toLowerCase() !== oppPrimary.toLowerCase() && opts.isNight;

      // Dark carbon backing & outer recessed shadow
      px(ctx, 1, 2, w - 2, h - 4, '#080c14');
      px(ctx, 2, 3, w - 4, h - 6, '#111929');
      // Glowing perimeter LED bezel
      px(ctx, 2, 3, w - 4, 1, isFinalMatch ? '#fde047' : mixHex(kit.primary, '#ffffff', 0.35));
      px(ctx, 2, h - 4, w - 4, 1, isFinalMatch ? '#eab308' : kit.primary);
      px(ctx, 2, 3, 1, h - 6, kit.primary);
      px(ctx, w - 3, 3, 1, h - 6, oppKit.primary);

      // Subtle repeating step-and-repeat sponsor/club crest tiles
      const tileColA = hexToRgba(kit.primary, 0.22);
      const tileColB = '#1e293b';
      for (let py = 6; py < h - 6; py += 6) {
        const shift = ((py - 6) / 6) % 2 === 0 ? 0 : 5;
        for (let pxX = 5 + shift; pxX < w - 8; pxX += 10) {
          px(ctx, pxX, py, 6, 3, tileColB);
          px(ctx, pxX + 1, py + 1, 4, 1, tileColA);
        }
      }

      // Central illuminated competition & matchup crest plaque
      const cw = Math.min(28, w - 12);
      const ch = Math.min(16, h - 10);
      const cx = Math.floor((w - cw) / 2);
      const cy = Math.floor((h - ch) / 2);
      px(ctx, cx - 1, cy - 1, cw + 2, ch + 2, '#070a12');
      px(ctx, cx, cy, cw, ch, '#182235');
      // Dual club stripes inside center plaque
      const half = Math.floor(cw / 2);
      px(ctx, cx + 1, cy + 1, half - 1, ch - 2, shadeHex(kit.primary, 0.72));
      px(ctx, cx + half, cy + 1, cw - half - 1, ch - 2, shadeHex(oppKit.primary, 0.72));
      // Gold or trim center crest jewel
      px(ctx, cx, cy, cw, 1, isFinalMatch ? '#fde047' : kit.trim);
      px(ctx, cx, cy + ch - 1, cw, 1, isFinalMatch ? '#fde047' : kit.trim);
      const midX = cx + half;
      const midY = cy + Math.floor(ch / 2);
      px(ctx, midX - 2, midY - 2, 4, 4, '#f59e0b');
      px(ctx, midX - 1, midY - 1, 2, 2, '#fef9c3');
      // Twinkling broadcast rim pinlights
      if (Math.floor(opts.timeSec * 3) % 2 === 0) {
        px(ctx, cx + 2, cy + 2, 1, 1, '#ffffff');
        px(ctx, cx + cw - 3, cy + ch - 3, 1, 1, '#ffffff');
      }
      break;
    }

    case 'kit_trunk': {
      // 32x16 pro club anodized aluminum flight trunk + spare matchday balls
      px(ctx, 2, 13, w - 4, 2, 'rgba(6, 10, 18, 0.42)');
      // Flight case body (x=2..22)
      px(ctx, 2, 4, 20, 10, '#0f172a');
      px(ctx, 3, 5, 18, 8, kit.primary);
      px(ctx, 4, 5, 16, 2, clubLight);
      px(ctx, 3, 8, 18, 2, kit.trim);
      // Brushed silver reinforced corner brackets & latches
      px(ctx, 2, 4, 3, 3, '#cbd5e1');
      px(ctx, 19, 4, 3, 3, '#cbd5e1');
      px(ctx, 2, 11, 3, 3, '#94a3b8');
      px(ctx, 19, 11, 3, 3, '#94a3b8');
      px(ctx, 7, 4, 2, 3, '#e2e8f0');
      px(ctx, 15, 4, 2, 3, '#e2e8f0');
      // Two matchday footballs resting beside trunk
      px(ctx, 24, 9, 4, 4, '#0f172a');
      px(ctx, 25, 10, 2, 2, '#f8fafc');
      px(ctx, 28, 7, 3, 3, '#0f172a');
      px(ctx, 29, 8, 1, 1, '#f8fafc');
      break;
    }
  }
}

function drawOverheadToCtx(
  ctx: CanvasRenderingContext2D,
  kind: OverheadKind,
  dx: number,
  dy: number,
  w: number,
  h: number,
  opts: PropRenderOptions,
): void {
  const kit = guardClubKitContrast(opts.clubPrimary, opts.clubSecondary);
  switch (kind) {
    case 'door_arch': {
      // Brushed-steel stadium archway lintel with club-color LED soffit strip & rivets
      px(ctx, dx, dy, w, 5, '#0f1624');
      px(ctx, dx, dy + 1, w, 3, '#253147');
      px(ctx, dx + 2, dy + 2, 1, 1, '#94a3b8');
      if (w >= 24) {
        px(ctx, dx + Math.floor(w / 2), dy + 2, 1, 1, '#94a3b8');
      }
      px(ctx, dx + w - 3, dy + 2, 1, 1, '#94a3b8');
      px(ctx, dx, dy + 4, w, 2, kit.primary);
      px(ctx, dx, dy + 4, w, 1, mixHex(kit.primary, '#ffffff', 0.4));
      px(ctx, dx, dy + 6, w, 1, kit.trim);
      break;
    }
    case 'building_eave': {
      px(ctx, dx, dy + h - 5, w, 5, '#1e2b42');
      px(ctx, dx, dy + h - 5, w, 1, '#3b4f73');
      px(ctx, dx, dy + h - 1, w, 1, kit.primary);
      break;
    }
    case 'tree_canopy': {
      paintHiResTreeCanopy(ctx, dx, dy);
      break;
    }
    case 'floodlight_head': {
      px(ctx, dx + 1, dy + 1, 14, 7, '#1e293b');
      px(ctx, dx + 2, dy + 2, 12, 5, '#334155');
      const bulb = opts.isNight ? '#fef08a' : '#cbd5e1';
      px(ctx, dx + 3, dy + 3, 3, 3, bulb);
      px(ctx, dx + 7, dy + 3, 3, 3, bulb);
      px(ctx, dx + 11, dy + 3, 2, 3, bulb);
      if (opts.isNight) {
        ctx.save();
        ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
        ctx.fillRect(Math.round(dx - 8), Math.round(dy + 6), 32, 22);
        ctx.restore();
      }
      break;
    }
  }
}

export class ProceduralClubhouseAtlas implements ClubhouseTilesetAdapter {
  public readonly sourceKind = 'procedural' as const;
  public readonly tileSize = CLUBHOUSE_TILE_SIZE;

  private groundCache = new Map<string, HTMLCanvasElement>();
  private propCache = new Map<string, HTMLCanvasElement>();
  private animatedPropCache = new Map<string, { canvas: HTMLCanvasElement; stamp: string }>();

  public drawGroundTile(
    ctx: CanvasRenderingContext2D,
    tileId: GroundTileId,
    dx: number,
    dy: number,
    tx: number,
    ty: number,
    clubPrimary: string,
    clubSecondary: string,
  ): void {
    const cacheKey = `${clubPrimary}|${clubSecondary}|${resolveGroundBakeKey(tileId, tx, ty)}`;
    let baked = this.groundCache.get(cacheKey);
    if (!baked) {
      if (this.groundCache.size > 900) {
        this.groundCache.clear();
      }
      const created = bakeGroundTile(tileId, tx, ty, clubPrimary, clubSecondary);
      if (!created) return;
      this.groundCache.set(cacheKey, created);
      baked = created;
    }
    // 32x32 atlas pixels into one 16-unit tile: 1:1 on the CHAR_RENDER_RES 2 back buffer
    ctx.drawImage(baked, Math.round(dx), Math.round(dy), this.tileSize, this.tileSize);
  }

  public drawProp(
    ctx: CanvasRenderingContext2D,
    prop: PropPlacement,
    dx: number,
    dy: number,
    opts: PropRenderOptions,
  ): void {
    const w = prop.wTiles * this.tileSize;
    const h = prop.hTiles * this.tileSize;
    const paint = (bctx: CanvasRenderingContext2D) => drawStaticPropToCtx(bctx, prop.kind, w, h, opts);
    const detail = (dctx: CanvasRenderingContext2D) => paintHiResPropDetail(dctx, prop.kind, w, opts);

    if (ANIMATED_PROP_KINDS.has(prop.kind)) {
      // v12.40: animated props re-bake (2x refined) at ATLAS_ANIMATED_PROP_FPS into one canvas each
      const magnets = (opts.formationMagnetCoords ?? []).map((m) => `${m[0]},${m[1]}`).join(';');
      const stamp = [
        opts.clubPrimary,
        opts.clubSecondary,
        opts.opponentPrimary ?? '',
        opts.opponentSecondary ?? '',
        opts.trophyStyle ?? '',
        opts.trophyCount,
        opts.cabinetTheme ?? '',
        opts.isNight ? 1 : 0,
        magnets,
        Math.floor(opts.timeSec * ATLAS_ANIMATED_PROP_FPS),
      ].join('|');
      const key = `${prop.id}:${prop.kind}:${w}x${h}`;
      let entry = this.animatedPropCache.get(key);
      if (!entry || entry.stamp !== stamp) {
        if (!entry && this.animatedPropCache.size > 48) this.animatedPropCache.clear();
        const canvas = bakeHiResProp(entry?.canvas ?? null, w, h, paint, detail);
        if (!canvas) return;
        entry = { canvas, stamp };
        this.animatedPropCache.set(key, entry);
      }
      ctx.drawImage(entry.canvas, Math.round(dx), Math.round(dy), w, h);
      return;
    }

    const cacheKey = `${opts.clubPrimary}|${opts.clubSecondary}|${prop.kind}:${w}x${h}`;
    let baked = this.propCache.get(cacheKey);
    if (!baked) {
      if (this.propCache.size > 400) {
        this.propCache.clear();
      }
      const created = bakeHiResProp(null, w, h, paint, detail);
      if (!created) return;
      this.propCache.set(cacheKey, created);
      baked = created;
    }
    // 2x refined bake drawn into the logical footprint: 1:1 on the 2x back buffer
    ctx.drawImage(baked, Math.round(dx), Math.round(dy), w, h);
  }

  public drawOverhead(
    ctx: CanvasRenderingContext2D,
    item: OverheadPlacement,
    dx: number,
    dy: number,
    opts: PropRenderOptions,
  ): void {
    const w = item.wTiles * this.tileSize;
    const h = item.hTiles * this.tileSize;
    drawOverheadToCtx(ctx, item.kind, Math.round(dx), Math.round(dy), w, h, opts);
  }
}

export interface ExternalPngTilesetRegion {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface ExternalPngTilesetManifest {
  ground?: Partial<Record<GroundTileId, ExternalPngTilesetRegion>>;
  props?: Partial<Record<PropKind, ExternalPngTilesetRegion>>;
  overhead?: Partial<Record<OverheadKind, ExternalPngTilesetRegion>>;
}

/**
 * Drop-in adapter for future external PNG tileset (`public/assets/rpg/tileset.png`).
 * Any unmapped tile cleanly falls back to the built-in ProceduralClubhouseAtlas.
 */
export function createExternalPngTilesetAdapter(
  image: HTMLImageElement | HTMLCanvasElement,
  manifest: ExternalPngTilesetManifest,
  fallback: ClubhouseTilesetAdapter = new ProceduralClubhouseAtlas(),
): ClubhouseTilesetAdapter {
  return {
    sourceKind: 'png',
    tileSize: CLUBHOUSE_TILE_SIZE,
    drawGroundTile(ctx, tileId, dx, dy, tx, ty, clubPrimary, clubSecondary) {
      const reg = manifest.ground?.[tileId];
      if (reg) {
        ctx.drawImage(
          image,
          reg.sx,
          reg.sy,
          reg.sw,
          reg.sh,
          Math.round(dx),
          Math.round(dy),
          CLUBHOUSE_TILE_SIZE,
          CLUBHOUSE_TILE_SIZE,
        );
        return;
      }
      fallback.drawGroundTile(ctx, tileId, dx, dy, tx, ty, clubPrimary, clubSecondary);
    },
    drawProp(ctx, prop, dx, dy, opts) {
      const reg = manifest.props?.[prop.kind];
      if (reg) {
        ctx.drawImage(
          image,
          reg.sx,
          reg.sy,
          reg.sw,
          reg.sh,
          Math.round(dx),
          Math.round(dy),
          prop.wTiles * CLUBHOUSE_TILE_SIZE,
          prop.hTiles * CLUBHOUSE_TILE_SIZE,
        );
        return;
      }
      fallback.drawProp(ctx, prop, dx, dy, opts);
    },
    drawOverhead(ctx, item, dx, dy, opts) {
      const reg = manifest.overhead?.[item.kind];
      if (reg) {
        ctx.drawImage(
          image,
          reg.sx,
          reg.sy,
          reg.sw,
          reg.sh,
          Math.round(dx),
          Math.round(dy),
          item.wTiles * CLUBHOUSE_TILE_SIZE,
          item.hTiles * CLUBHOUSE_TILE_SIZE,
        );
        return;
      }
      fallback.drawOverhead(ctx, item, dx, dy, opts);
    },
  };
}
