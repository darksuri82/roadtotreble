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

  // Delicate woven cream fringe along left/right ends
  for (let fy = y + 2; fy < y + h - 2; fy += 3) {
    px(ctx, x - 1, fy, 1, 2, '#d8ccb8');
    px(ctx, x + w, fy, 1, 2, '#d8ccb8');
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

function bakeGroundTile(
  tileId: GroundTileId,
  variant: number,
  clubPrimary: string,
  clubSecondary: string,
): HTMLCanvasElement | null {
  const canvas = createOffscreen(16, 16);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  const kit = guardClubKitContrast(clubPrimary, clubSecondary);
  const clubDark = shadeHex(kit.primary, 0.68);
  const clubLight = shadeHex(kit.primary, 1.18);

  switch (tileId) {
    case 'void': {
      px(ctx, 0, 0, 16, 16, '#0a101b');
      break;
    }
    case 'wall_top': {
      // Refined architectural dark-navy timber & cornice roof cap
      px(ctx, 0, 0, 16, 16, '#172030');
      px(ctx, 0, 0, 16, 2, '#28364f');
      px(ctx, 0, 2, 16, 1, '#364869');
      px(ctx, 0, 13, 16, 2, '#101724');
      px(ctx, 0, 15, 16, 1, '#0a0f18');
      if (variant % 2 === 0) {
        px(ctx, 4, 5, 8, 1, '#1e2a3f');
      }
      break;
    }
    case 'wall_face': {
      // Warm cream-plaster interior wall + sleek club accent rail + walnut wainscot + soft floor shadow
      px(ctx, 0, 0, 16, 16, '#dfd9cc');
      px(ctx, 0, 0, 16, 1, '#c3bba9');
      px(ctx, 0, 1, 16, 1, '#f0ebe0');
      // Subtle vertical wallpaper sheen
      px(ctx, 4, 2, 1, 4, '#e6e0d4');
      px(ctx, 12, 2, 1, 4, '#e6e0d4');
      // Club accent architectural rail
      px(ctx, 0, 6, 16, 2, kit.primary);
      px(ctx, 0, 6, 16, 1, clubLight);
      px(ctx, 0, 8, 16, 1, kit.trim);
      // Warm walnut wainscot paneling
      px(ctx, 0, 9, 16, 5, '#4c3829');
      px(ctx, 1, 10, 6, 3, '#5c4433');
      px(ctx, 9, 10, 6, 3, '#5c4433');
      px(ctx, 1, 10, 6, 1, '#6d513d');
      px(ctx, 9, 10, 6, 1, '#6d513d');
      // Baseboard & crisp ambient shadow
      px(ctx, 0, 14, 16, 1, '#2b1e15');
      px(ctx, 0, 15, 16, 1, '#1c1512');
      break;
    }
    case 'wall_window': {
      // Tall sunlit architectural clubhouse window with soft drapes
      px(ctx, 0, 0, 16, 16, '#dfd9cc');
      px(ctx, 0, 12, 16, 2, '#4c3829');
      px(ctx, 0, 14, 16, 2, '#241a13');
      // Outer walnut frame
      px(ctx, 1, 1, 14, 11, '#3b2b20');
      // Sky gradient glass
      px(ctx, 2, 2, 12, 3, '#a7e4ff');
      px(ctx, 2, 5, 12, 3, '#7ccbf5');
      px(ctx, 2, 8, 12, 3, '#5fb0e0');
      // Soft side curtain drapes
      px(ctx, 2, 2, 2, 9, clubDark);
      px(ctx, 12, 2, 2, 9, clubDark);
      px(ctx, 3, 2, 1, 8, kit.primary);
      px(ctx, 12, 2, 1, 8, kit.primary);
      // Glass specular diagonal gleam
      px(ctx, 5, 3, 2, 1, '#f0fbff');
      px(ctx, 6, 4, 2, 1, '#dbf5ff');
      px(ctx, 9, 7, 2, 1, '#dbf5ff');
      // Center mullion
      px(ctx, 7, 2, 2, 9, '#4c3829');
      px(ctx, 2, 6, 12, 1, '#4c3829');
      // Polished wood sill
      px(ctx, 0, 11, 16, 2, '#947255');
      px(ctx, 0, 11, 16, 1, '#be9b7a');
      break;
    }
    case 'wall_door': {
      // Illuminated glass-portal threshold mat (Indoor -> Outdoor)
      px(ctx, 0, 0, 16, 16, '#394659');
      px(ctx, 1, 2, 14, 12, '#4c5d75');
      px(ctx, 2, 3, 12, 10, '#627691');
      // Warm brass threshold bar + subtle emerald guide strip
      px(ctx, 0, 0, 16, 2, '#242e3d');
      px(ctx, 0, 13, 16, 2, '#c59b46');
      px(ctx, 0, 13, 16, 1, '#e8c775');
      px(ctx, 4, 7, 8, 2, '#34d399');
      break;
    }
    case 'exterior_roof': {
      // Architectural clubhouse sloped charcoal roof tiles
      px(ctx, 0, 0, 16, 16, '#1b2638');
      px(ctx, 0, 0, 16, 2, '#2b3b57');
      for (let ry = 3; ry < 14; ry += 4) {
        px(ctx, 0, ry, 16, 1, '#24324a');
        px(ctx, 0, ry + 2, 16, 1, '#141c2b');
      }
      px(ctx, 0, 14, 16, 2, kit.primary);
      px(ctx, 0, 15, 16, 1, kit.trim);
      break;
    }
    case 'exterior_wall': {
      // Modern European training center stone-and-glass south facade
      px(ctx, 0, 0, 16, 16, '#c7c1b6');
      px(ctx, 0, 0, 16, 2, '#a39c91');
      // Subtle ashlar stone blocks
      px(ctx, 0, 5, 16, 1, '#b0a99d');
      px(ctx, 0, 10, 16, 1, '#b0a99d');
      px(ctx, (variant % 2) * 8 + 3, 2, 1, 3, '#b5aea3');
      px(ctx, ((variant + 1) % 2) * 8 + 1, 6, 1, 4, '#b5aea3');
      // Club-colored fascia band & dark stone plinth
      px(ctx, 0, 11, 16, 2, kit.primary);
      px(ctx, 0, 13, 16, 2, '#4a5568');
      px(ctx, 0, 15, 16, 1, '#2d3748');
      break;
    }
    case 'exterior_window': {
      px(ctx, 0, 0, 16, 16, '#c7c1b6');
      px(ctx, 1, 2, 14, 9, '#1e293b');
      px(ctx, 2, 3, 12, 7, '#38bdf8');
      px(ctx, 2, 3, 12, 3, '#7dd3fc');
      px(ctx, 3, 4, 3, 1, '#e0f2fe');
      px(ctx, 7, 3, 2, 7, '#334155');
      px(ctx, 0, 11, 16, 2, kit.primary);
      px(ctx, 0, 13, 16, 3, '#475569');
      break;
    }
    case 'exterior_door': {
      // Double glass entrance doors back into the main clubhouse!
      px(ctx, 0, 0, 16, 16, '#1e293b');
      px(ctx, 1, 1, 14, 14, '#334155');
      px(ctx, 2, 2, 5, 11, '#7dd3fc');
      px(ctx, 9, 2, 5, 11, '#7dd3fc');
      px(ctx, 2, 2, 5, 4, '#bae6fd');
      px(ctx, 9, 2, 5, 4, '#bae6fd');
      // Warm interior glow visible through glass doors
      px(ctx, 3, 7, 3, 5, '#fde68a');
      px(ctx, 10, 7, 3, 5, '#fde68a');
      // Door handles & emerald mat
      px(ctx, 6, 7, 1, 3, '#eab308');
      px(ctx, 9, 7, 1, 3, '#eab308');
      px(ctx, 2, 14, 12, 2, '#34d399');
      break;
    }
    case 'oak_floor': {
      // Silky, low-contrast warm honey-oak hardwood (refined, never noisy!)
      const baseTones = ['#b48658', '#ba8c5e', '#af8154', '#b88a5c'];
      const tone = baseTones[variant % baseTones.length];
      px(ctx, 0, 0, 16, 16, tone);
      // Soft subtle horizontal plank seams (every 8px — spacious luxury planks!)
      px(ctx, 0, 0, 16, 1, '#c5986a');
      px(ctx, 0, 7, 16, 1, '#9b7046');
      px(ctx, 0, 8, 16, 1, '#c39668');
      px(ctx, 0, 15, 16, 1, '#9b7046');
      // Delicate staggered vertical join
      const j1 = (variant * 5 + 3) % 12 + 2;
      const j2 = (variant * 7 + 9) % 12 + 2;
      px(ctx, j1, 1, 1, 6, '#9e7248');
      px(ctx, j2, 9, 1, 6, '#9e7248');
      // Soft wood grain highlight
      if (variant % 2 === 0) {
        px(ctx, 3, 3, 4, 1, '#c49769');
        px(ctx, 9, 11, 4, 1, '#c49769');
      }
      break;
    }
    case 'oak_rug': {
      // Base hardwood underneath seamless carpet overlay
      px(ctx, 0, 0, 16, 16, '#b48658');
      break;
    }
    case 'corridor_stone': {
      // Polished European slate-marble hallway tiles
      px(ctx, 0, 0, 16, 16, '#435066');
      px(ctx, 1, 1, 14, 14, '#54637d');
      px(ctx, 1, 1, 14, 1, '#6a7b99');
      px(ctx, 1, 1, 1, 14, '#6a7b99');
      px(ctx, 14, 2, 1, 13, '#47556d');
      px(ctx, 2, 14, 13, 1, '#47556d');
      if (variant % 2 === 0) {
        px(ctx, 4, 4, 2, 1, '#7587a6');
      }
      break;
    }
    case 'locker_rubber': {
      // Calm matte pro-club athletic slate flooring (rich low-noise base so rugs & players pop)
      px(ctx, 0, 0, 16, 16, '#1a2231');
      px(ctx, 0, 0, 16, 1, '#202a3c');
      px(ctx, 0, 15, 16, 1, '#141b27');
      px(ctx, (variant * 5 + 3) % 13 + 1, 5, 1, 1, '#242f42');
      if (variant % 2 === 0) {
        px(ctx, (variant * 3 + 9) % 13 + 1, 11, 1, 1, '#242f42');
      }
      break;
    }
    case 'locker_runner': {
      // Refined club-woven locker runner stripe
      px(ctx, 0, 0, 16, 16, mixHex('#101726', kit.primary, 0.42));
      px(ctx, 0, 1, 16, 14, mixHex('#151f33', kit.primary, 0.56));
      px(ctx, 0, 2, 16, 1, kit.trim);
      px(ctx, 0, 13, 16, 1, kit.trim);
      break;
    }
    case 'medical_tile': {
      // Bright clean clinical porcelain tiles
      px(ctx, 0, 0, 16, 16, '#c6d5e6');
      px(ctx, 1, 1, 14, 14, '#e6eef7');
      px(ctx, 1, 1, 13, 1, '#f4f8fc');
      px(ctx, 1, 1, 1, 13, '#f4f8fc');
      if (variant % 3 === 0) {
        px(ctx, 10, 4, 2, 2, '#f8fbff');
      }
      break;
    }
    case 'glass_partition': {
      // Frosted clinic glass divider wall
      px(ctx, 0, 0, 16, 16, '#334155');
      px(ctx, 2, 0, 12, 16, '#94a3b8');
      px(ctx, 4, 1, 8, 14, '#cbd5e1');
      px(ctx, 5, 2, 3, 12, '#e2e8f0');
      px(ctx, 0, 7, 16, 2, '#475569');
      break;
    }
    case 'gravel_path': {
      // Sunlit warm European courtyard stone promenade
      px(ctx, 0, 0, 16, 16, '#9c9284');
      px(ctx, 1, 1, 6, 6, '#aba193');
      px(ctx, 9, 1, 6, 6, '#a59b8d');
      px(ctx, 1, 9, 6, 6, '#a59b8d');
      px(ctx, 9, 9, 6, 6, '#b0a698');
      px(ctx, 1, 1, 5, 1, '#bdb4a6');
      px(ctx, 9, 9, 5, 1, '#bdb4a6');
      px(ctx, 0, 0, 16, 1, '#c4bbb0');
      px(ctx, 0, 15, 16, 1, '#787064');
      break;
    }
    case 'grass_light':
    case 'grass_dark':
    case 'academy_light':
    case 'academy_dark': {
      // Silky pro stadium mowed turf — gentle tone contrast, natural tufts, ZERO grid dot noise!
      const base =
        tileId === 'grass_light'
          ? '#32854b'
          : tileId === 'grass_dark'
            ? '#2a7540'
            : tileId === 'academy_light'
              ? '#349257'
              : '#2b804a';
      const blade =
        tileId === 'grass_light'
          ? '#419a5b'
          : tileId === 'grass_dark'
            ? '#36874e'
            : tileId === 'academy_light'
              ? '#45ab6b'
              : '#379459';
      const shade =
        tileId === 'grass_light'
          ? '#2a7641'
          : tileId === 'grass_dark'
            ? '#226435'
            : tileId === 'academy_light'
              ? '#2b804b'
              : '#236e3e';
      px(ctx, 0, 0, 16, 16, base);
      // Soft delicate grass blade accent (1-2 tiny clusters per tile, very clean)
      const bx = (variant * 5 + 3) % 11 + 1;
      const by = (variant * 3 + 4) % 10 + 2;
      px(ctx, bx, by, 1, 2, blade);
      px(ctx, bx + 2, by + 1, 1, 1, blade);
      if (variant % 2 === 1) {
        px(ctx, (bx + 6) % 13 + 1, (by + 5) % 12 + 1, 1, 1, shade);
      }
      break;
    }
    case 'grass_line_h':
    case 'grass_line_v':
    case 'grass_line_tl':
    case 'grass_line_tr':
    case 'grass_line_bl':
    case 'grass_line_br':
    case 'grass_spot': {
      const base = variant % 2 === 0 ? '#32854b' : '#2a7540';
      px(ctx, 0, 0, 16, 16, base);
      const chalk = '#eefcf3';
      const soft = '#bfe3cc';
      if (tileId === 'grass_line_h') {
        px(ctx, 0, 7, 16, 2, chalk);
        px(ctx, 0, 9, 16, 1, soft);
      } else if (tileId === 'grass_line_v') {
        px(ctx, 7, 0, 2, 16, chalk);
        px(ctx, 9, 0, 1, 16, soft);
      } else if (tileId === 'grass_line_tl') {
        px(ctx, 7, 7, 9, 2, chalk);
        px(ctx, 7, 7, 2, 9, chalk);
      } else if (tileId === 'grass_line_tr') {
        px(ctx, 0, 7, 9, 2, chalk);
        px(ctx, 7, 7, 2, 9, chalk);
      } else if (tileId === 'grass_line_bl') {
        px(ctx, 7, 7, 9, 2, chalk);
        px(ctx, 7, 0, 2, 9, chalk);
      } else if (tileId === 'grass_line_br') {
        px(ctx, 0, 7, 9, 2, chalk);
        px(ctx, 7, 0, 2, 9, chalk);
      } else if (tileId === 'grass_spot') {
        px(ctx, 6, 6, 4, 4, soft);
        px(ctx, 7, 7, 2, 2, chalk);
      }
      break;
    }
    case 'fence_h': {
      px(ctx, 0, 0, 16, 16, '#276e3c');
      px(ctx, 0, 12, 16, 3, 'rgba(10, 24, 16, 0.35)');
      // Modern training ground perimeter railing with club banner strip
      px(ctx, 1, 3, 2, 11, '#64748b');
      px(ctx, 13, 3, 2, 11, '#64748b');
      px(ctx, 0, 5, 16, 3, kit.primary);
      px(ctx, 0, 5, 16, 1, clubLight);
      px(ctx, 0, 8, 16, 1, kit.trim);
      px(ctx, 0, 10, 16, 1, '#94a3b8');
      break;
    }
    case 'hedge': {
      px(ctx, 0, 0, 16, 16, '#1f5b31');
      px(ctx, 0, 13, 16, 3, '#10311a');
      px(ctx, 0, 2, 16, 11, '#1a4c2a');
      px(ctx, 1, 1, 14, 9, '#266b3d');
      px(ctx, 2, 1, 12, 4, '#388d53');
      px(ctx, 3, 2, 3, 2, '#50b06d');
      px(ctx, 10, 3, 3, 2, '#50b06d');
      if (variant % 3 === 0) {
        px(ctx, 6, 5, 2, 1, '#fef08a');
        px(ctx, 11, 7, 1, 1, '#fbcfe8');
      }
      break;
    }
    case 'stadium_wall_upper': {
      // Modern European stadium upper acoustic slate wall with club-color recessed LED light cove
      const wallTint = mixHex('#111724', kit.primary, 0.14);
      const ribShade = mixHex('#0a0e17', kit.primary, 0.08);
      const ledCore = mixHex(kit.primary, '#ffffff', 0.45);
      px(ctx, 0, 0, 16, 16, wallTint);
      px(ctx, 0, 0, 16, 1, '#090c14');
      px(ctx, 0, 1, 16, 1, '#253046');
      // Subtle vertical architectural acoustic ribbing
      for (let rx = 1; rx < 16; rx += 4) {
        px(ctx, rx, 2, 1, 14, ribShade);
      }
      // Continuous glowing club-color horizontal LED light cove
      px(ctx, 0, 4, 16, 1, '#080b12');
      px(ctx, 0, 5, 16, 2, kit.primary);
      px(ctx, 0, 5, 16, 1, ledCore);
      px(ctx, 0, 7, 16, 1, kit.trim);
      // Recessed warm ceiling downlight lens on alternating bays
      if (variant % 2 === 0) {
        px(ctx, 6, 11, 4, 2, '#334155');
        px(ctx, 7, 11, 2, 1, '#fef08a');
      }
      break;
    }
    case 'stadium_wall_lower': {
      // Lower brushed-slate dressing/tunnel paneling + metallic chair rail + dark plinth
      const panelBase = mixHex('#151d2d', kit.primary, 0.10);
      const panelFace = mixHex('#1c263b', kit.primary, 0.13);
      px(ctx, 0, 0, 16, 16, panelBase);
      px(ctx, 1, 1, 14, 10, panelFace);
      px(ctx, 1, 1, 14, 1, '#27344f');
      px(ctx, 1, 10, 14, 1, '#0d131f');
      // Club accent hairline & brushed steel trim rail
      px(ctx, 0, 11, 16, 1, kit.primary);
      px(ctx, 0, 12, 16, 1, '#475569');
      // Dark architectural baseboard & grounded floor contact shadow
      px(ctx, 0, 13, 16, 2, '#0c101a');
      px(ctx, 0, 15, 16, 1, '#06090f');
      break;
    }
    case 'tunnel_pillar': {
      // Heavy brushed-steel structural stadium partition column with vertical club LED inlay
      px(ctx, 0, 0, 16, 16, '#101724');
      px(ctx, 0, 0, 2, 16, '#1c273b');
      px(ctx, 14, 0, 2, 16, '#090d16');
      px(ctx, 6, 0, 4, 16, '#0b0f18');
      px(ctx, 7, 0, 2, 16, variant % 2 === 0 ? kit.primary : mixHex('#1a2335', kit.primary, 0.45));
      px(ctx, 7, 0, 1, 16, variant % 2 === 0 ? mixHex(kit.primary, '#ffffff', 0.35) : '#1e293b');
      break;
    }
    case 'tunnel_floor': {
      // Matte dark stadium basalt architectural floor slabs (low-noise, premium finish)
      const slab = variant % 2 === 0 ? '#18202e' : '#1b2433';
      px(ctx, 0, 0, 16, 16, slab);
      px(ctx, 0, 0, 16, 1, '#222d40');
      px(ctx, 0, 0, 1, 16, '#212b3d');
      px(ctx, 15, 1, 1, 15, '#121824');
      px(ctx, 1, 15, 15, 1, '#121824');
      if (variant % 3 === 0) {
        px(ctx, 5, 6, 2, 1, '#263347');
        px(ctx, 10, 11, 1, 1, '#263347');
      }
      break;
    }
    case 'tunnel_carpet': {
      // Clean dark matte base beneath the seamless tunnel carpet overlay
      px(ctx, 0, 0, 16, 16, '#131a27');
      break;
    }
  }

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
      px(ctx, 2, 28, w - 4, 3, 'rgba(15, 18, 26, 0.38)');
      px(ctx, 2, 2, w - 4, 27, '#2b1b11');
      px(ctx, 3, 3, w - 6, 25, '#543521');
      px(ctx, 3, 3, w - 6, 2, '#7c5134');
      // Velvet showcase interior
      px(ctx, 5, 6, w - 10, 19, '#111d32');
      px(ctx, 5, 6, w - 10, 2, '#1f3356');
      // Top showcase spotlight bulbs
      for (let lx = 12; lx < w - 10; lx += 12) {
        px(ctx, lx, 6, 3, 1, '#fef08a');
      }
      // Brass shelf divider
      px(ctx, 5, 15, w - 10, 2, '#926c2d');
      px(ctx, 5, 15, w - 10, 1, '#e6be67');
      px(ctx, 5, 24, w - 10, 1, '#b48a3e');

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
          px(ctx, sx + 1, sy + 5, 4, 2, '#1e304d');
          px(ctx, sx + 2, sy + 5, 2, 1, '#2f4973');
        }
      }

      // Glass diagonal sheen
      px(ctx, 8, 7, 2, 1, 'rgba(226, 242, 255, 0.3)');
      px(ctx, 9, 8, 2, 1, 'rgba(226, 242, 255, 0.24)');
      px(ctx, 44, 17, 2, 1, 'rgba(226, 242, 255, 0.28)');
      px(ctx, 45, 18, 2, 1, 'rgba(226, 242, 255, 0.22)');
      px(ctx, 25, 26, 14, 2, '#eab308');
      break;
    }

    case 'lounge_sofa': {
      // 48x24 executive leather 3-seater couch with club accent throw pillow
      px(ctx, 2, 19, w - 4, 4, 'rgba(15, 18, 26, 0.34)');
      // Backrest
      px(ctx, 2, 3, w - 4, 10, '#1e2430');
      px(ctx, 4, 4, w - 8, 7, '#313c4f');
      px(ctx, 5, 4, w - 10, 2, '#475569');
      // 3 Seat cushions
      px(ctx, 4, 11, w - 8, 8, '#263042');
      px(ctx, 5, 12, 11, 6, '#39465e');
      px(ctx, 18, 12, 12, 6, '#39465e');
      px(ctx, 32, 12, 11, 6, '#39465e');
      // Armrests
      px(ctx, 1, 8, 4, 11, '#1e2430');
      px(ctx, 2, 9, 2, 9, '#3d4b63');
      px(ctx, w - 5, 8, 4, 11, '#1e2430');
      px(ctx, w - 4, 9, 2, 9, '#3d4b63');
      // Club accent throw pillow
      px(ctx, 7, 8, 6, 5, kit.primary);
      px(ctx, 8, 9, 4, 3, clubLight);
      px(ctx, 9, 10, 2, 1, kit.trim);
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
      px(ctx, dx + 4, dy + 6, 24, 20, '#0d2b1a');
      px(ctx, dx + 2, dy + 9, 28, 15, '#16452a');
      px(ctx, dx + 5, dy + 4, 22, 18, '#16452a');
      px(ctx, dx + 4, dy + 7, 24, 13, '#246a3f');
      px(ctx, dx + 7, dy + 3, 18, 12, '#246a3f');
      px(ctx, dx + 8, dy + 4, 12, 6, '#3f965c');
      px(ctx, dx + 6, dy + 8, 8, 5, '#3f965c');
      px(ctx, dx + 17, dy + 7, 7, 5, '#3f965c');
      px(ctx, dx + 10, dy + 5, 5, 3, '#63c480');
      px(ctx, dx + 19, dy + 8, 3, 2, '#63c480');
      px(ctx, dx + 6, dy + 20, 6, 3, '#0d2b1a');
      px(ctx, dx + 16, dy + 21, 8, 2, '#0d2b1a');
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
    const variant = hashTile(tx, ty) % 4;
    const cacheKey = `${clubPrimary}|${clubSecondary}|${tileId}:${variant}`;
    let baked = this.groundCache.get(cacheKey);
    if (!baked) {
      if (this.groundCache.size > 400) {
        this.groundCache.clear();
      }
      const created = bakeGroundTile(tileId, variant, clubPrimary, clubSecondary);
      if (!created) return;
      this.groundCache.set(cacheKey, created);
      baked = created;
    }
    ctx.drawImage(baked, Math.round(dx), Math.round(dy));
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

    if (
      prop.kind === 'trophy_cabinet' ||
      prop.kind === 'trophy_plinth' ||
      prop.kind === 'split_final_banner' ||
      prop.kind === 'tactics_tv' ||
      prop.kind === 'tactical_whiteboard' ||
      prop.kind === 'ice_bath_tub' ||
      prop.kind === 'tunnel_media_board'
    ) {
      ctx.save();
      ctx.translate(Math.round(dx), Math.round(dy));
      drawStaticPropToCtx(ctx, prop.kind, w, h, opts);
      ctx.restore();
      return;
    }

    const cacheKey = `${opts.clubPrimary}|${opts.clubSecondary}|${prop.kind}:${w}x${h}`;
    let baked = this.propCache.get(cacheKey);
    if (!baked) {
      if (this.propCache.size > 400) {
        this.propCache.clear();
      }
      const created = createOffscreen(w, h);
      if (!created) return;
      const bctx = created.getContext('2d');
      if (!bctx) return;
      bctx.imageSmoothingEnabled = false;
      drawStaticPropToCtx(bctx, prop.kind, w, h, opts);
      this.propCache.set(cacheKey, created);
      baked = created;
    }
    ctx.drawImage(baked, Math.round(dx), Math.round(dy));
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
