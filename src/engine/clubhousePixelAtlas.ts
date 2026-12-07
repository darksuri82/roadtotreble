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

/** Mixes a hex color darker (<1) or lighter (>1) for crisp 3-tone shading */
export function shadeHex(hex: string, factor: number): string {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return hex;
  const r = Math.max(
    0,
    Math.min(255, Math.round(Number.parseInt(full.slice(0, 2), 16) * factor)),
  );
  const g = Math.max(
    0,
    Math.min(255, Math.round(Number.parseInt(full.slice(2, 4), 16) * factor)),
  );
  const b = Math.max(
    0,
    Math.min(255, Math.round(Number.parseInt(full.slice(4, 6), 16) * factor)),
  );
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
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
      // Sleek matte pro-club athletic slate flooring (calm, low noise)
      px(ctx, 0, 0, 16, 16, '#26303f');
      px(ctx, 0, 0, 16, 1, '#2e3a4c');
      px(ctx, 0, 15, 16, 1, '#1f2734');
      // Subtle diagonal micro texture
      px(ctx, (variant * 4 + 2) % 14, 4, 1, 1, '#364357');
      px(ctx, (variant * 6 + 7) % 14, 11, 1, 1, '#364357');
      break;
    }
    case 'locker_runner': {
      // Club-colored locker room runner carpet stripe
      px(ctx, 0, 0, 16, 16, clubDark);
      px(ctx, 0, 1, 16, 14, shadeHex(kit.primary, 0.78));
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
      // 64x32 deluxe glass tactical board with mini pitch & formation magnets
      px(ctx, 3, 28, w - 6, 3, 'rgba(15, 20, 30, 0.35)');
      px(ctx, 2, 2, w - 4, 26, '#334155');
      px(ctx, 3, 3, w - 6, 24, '#cbd5e1');
      px(ctx, 4, 4, w - 8, 21, '#f8fafc');
      // Lush mini pitch
      px(ctx, 6, 6, 34, 17, '#1d6b3c');
      px(ctx, 7, 7, 32, 15, '#2a854e');
      px(ctx, 7, 7, 32, 1, '#dcfce7');
      px(ctx, 7, 21, 32, 1, '#dcfce7');
      px(ctx, 7, 7, 1, 15, '#dcfce7');
      px(ctx, 38, 7, 1, 15, '#dcfce7');
      px(ctx, 22, 7, 1, 15, '#a7f3d0');
      // Formation magnets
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
        const sx = Math.round(7 + ((mx - 8) / 20) * 28);
        px(ctx, sx, my, 2, 2, kit.primary);
        px(ctx, sx, my, 1, 1, '#ffffff');
      }
      // Side tactical notes & arrows
      px(ctx, 43, 7, 13, 1, '#1e293b');
      px(ctx, 43, 10, 11, 1, '#ef4444');
      px(ctx, 43, 13, 13, 1, '#2563eb');
      px(ctx, 43, 16, 9, 1, '#475569');
      px(ctx, 43, 19, 12, 1, '#10b981');
      // Marker tray
      px(ctx, 6, 25, w - 12, 2, '#64748b');
      px(ctx, 12, 24, 5, 2, '#ef4444');
      px(ctx, 20, 24, 5, 2, '#2563eb');
      px(ctx, 28, 24, 5, 2, '#10b981');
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
      px(ctx, 2, 1, 12, 2, '#eab308');
      px(ctx, 3, 3, 10, 9, kit.primary);
      px(ctx, 4, 3, 8, 8, clubLight);
      px(ctx, 5, 4, 6, 7, kit.primary);
      px(ctx, 6, 5, 4, 4, kit.trim);
      px(ctx, 4, 12, 8, 2, clubDark);
      px(ctx, 6, 14, 4, 1, clubDark);
      break;
    }

    case 'locker_bank': {
      // 48x32 pro illuminated 4-bay club locker unit with LED strip, hanging jerseys & boot rack
      px(ctx, 1, 29, w - 2, 2, 'rgba(10, 14, 22, 0.35)');
      px(ctx, 1, 2, w - 2, 28, '#17202e');
      const bayCount = Math.max(2, Math.floor((w - 4) / 11));
      const bayW = Math.floor((w - 4) / bayCount);
      for (let i = 0; i < bayCount; i += 1) {
        const lx = 2 + i * bayW;
        px(ctx, lx, 3, bayW - 1, 25, '#283447');
        px(ctx, lx + 1, 4, bayW - 3, 23, '#111824');
        // Warm overhead LED bar inside each open locker cubby!
        px(ctx, lx + 2, 4, bayW - 5, 1, '#fef08a');
        // Nameplate header
        px(ctx, lx + 2, 6, bayW - 5, 2, kit.primary);
        // Hanging matchday jersey
        px(ctx, lx + 2, 10, bayW - 5, 7, kit.primary);
        px(ctx, lx + 3, 10, bayW - 7, 6, clubLight);
        px(ctx, lx + 4, 11, Math.max(1, bayW - 9), 4, kit.trim);
        // Wooden seat lip & boots below
        px(ctx, lx + 1, 20, bayW - 3, 2, '#8f623c');
        px(ctx, lx + 2, 23, 2, 2, '#e2e8f0');
        px(ctx, lx + 5, 23, 2, 2, '#e2e8f0');
      }
      break;
    }

    case 'locker_bench': {
      px(ctx, 2, 13, w - 4, 3, 'rgba(10, 14, 22, 0.35)');
      px(ctx, 4, 10, 2, 4, '#475569');
      px(ctx, w - 6, 10, 2, 4, '#475569');
      px(ctx, 2, 5, w - 4, 6, '#7a5230');
      px(ctx, 2, 5, w - 4, 2, '#b88558');
      px(ctx, 2, 8, w - 4, 2, '#9c6c42');
      // Folded club towel & bottles
      px(ctx, 6, 3, 7, 3, kit.trim);
      px(ctx, 7, 3, 5, 2, kit.primary);
      px(ctx, w - 11, 2, 3, 4, '#38bdf8');
      px(ctx, w - 11, 1, 3, 1, '#e2e8f0');
      break;
    }

    case 'tactics_tv': {
      px(ctx, 2, 2, w - 4, 13, '#0f172a');
      px(ctx, 3, 3, w - 6, 11, '#1e293b');
      px(ctx, 4, 4, w - 8, 9, '#166534');
      px(ctx, Math.floor(w / 2), 4, 1, 9, '#bbf7d0');
      const bx = 9 + Math.round((Math.sin(opts.timeSec * 2) * 0.5 + 0.5) * (w - 20));
      px(ctx, bx, 8, 2, 2, '#facc15');
      px(ctx, 8, 6, 2, 2, kit.primary);
      px(ctx, w - 10, 9, 2, 2, '#f87171');
      break;
    }

    case 'water_cooler': {
      px(ctx, 4, 13, 8, 2, 'rgba(10, 14, 22, 0.3)');
      px(ctx, 4, 7, 8, 7, '#e2e8f0');
      px(ctx, 5, 8, 6, 5, '#cbd5e1');
      px(ctx, 6, 9, 2, 1, '#ef4444');
      px(ctx, 9, 9, 2, 1, '#3b82f6');
      px(ctx, 5, 1, 6, 6, '#38bdf8');
      px(ctx, 6, 2, 2, 4, '#bae6fd');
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
      // 32x32 illuminated velvet championship trophy pedestal (Cup / Big Ears style)
      px(ctx, 5, 28, w - 10, 3, 'rgba(5, 10, 18, 0.48)');
      // Brass & mahogany pedestal
      px(ctx, 7, 17, w - 14, 12, '#1e293b');
      px(ctx, 8, 18, w - 16, 10, '#334155');
      px(ctx, 6, 15, w - 12, 3, '#b45309');
      px(ctx, 6, 15, w - 12, 1, '#fde047');
      px(ctx, 9, 19, w - 18, 7, kit.primary);
      px(ctx, 11, 21, w - 22, 3, '#f59e0b');
      px(ctx, 13, 22, w - 26, 1, '#fef08a');
      // Silver-gold trophy silhouette with Big Ears handles
      const cx = Math.floor(w / 2);
      px(ctx, cx - 4, 13, 8, 2, '#92400e');
      px(ctx, cx - 2, 11, 4, 2, '#d97706');
      px(ctx, cx - 5, 4, 10, 7, '#f59e0b');
      px(ctx, cx - 4, 3, 8, 7, '#fde047');
      px(ctx, cx - 2, 4, 4, 4, '#fef9c3');
      // Side handles
      px(ctx, cx - 7, 4, 2, 5, '#eab308');
      px(ctx, cx + 5, 4, 2, 5, '#eab308');
      px(ctx, cx - 6, 4, 1, 4, '#fef08a');
      px(ctx, cx + 5, 4, 1, 4, '#fef08a');
      // Subtle animated specular glint
      const glint = Math.floor(opts.timeSec * 3) % 4;
      if (glint === 0 || glint === 1) {
        px(ctx, cx - 3 + glint * 3, 4, 2, 2, '#ffffff');
      }
      break;
    }

    case 'split_final_banner': {
      // Half-and-half duel banner using clubPrimary (left) and clubSecondary (right)
      px(ctx, 1, 1, 14, 2, '#eab308');
      px(ctx, 2, 3, 6, 9, opts.clubPrimary);
      px(ctx, 8, 3, 6, 9, opts.clubSecondary);
      px(ctx, 7, 3, 2, 9, '#fef08a');
      px(ctx, 4, 12, 4, 2, shadeHex(opts.clubPrimary, 0.72));
      px(ctx, 8, 12, 4, 2, shadeHex(opts.clubSecondary, 0.72));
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
      px(ctx, dx, dy, w, 4, '#172030');
      px(ctx, dx, dy + 4, w, 2, kit.primary);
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
  private lastClubKey = '';

  private ensureClubPalette(clubPrimary: string, clubSecondary: string): void {
    const key = `${clubPrimary}|${clubSecondary}`;
    if (key !== this.lastClubKey) {
      this.groundCache.clear();
      this.propCache.clear();
      this.lastClubKey = key;
    }
  }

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
    this.ensureClubPalette(clubPrimary, clubSecondary);
    const variant = hashTile(tx, ty) % 4;
    const cacheKey = `${tileId}:${variant}`;
    let baked = this.groundCache.get(cacheKey);
    if (!baked) {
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
    this.ensureClubPalette(opts.clubPrimary, opts.clubSecondary);
    const w = prop.wTiles * this.tileSize;
    const h = prop.hTiles * this.tileSize;

    if (
      prop.kind === 'trophy_cabinet' ||
      prop.kind === 'trophy_plinth' ||
      prop.kind === 'split_final_banner' ||
      prop.kind === 'tactics_tv' ||
      prop.kind === 'tactical_whiteboard' ||
      prop.kind === 'ice_bath_tub'
    ) {
      ctx.save();
      ctx.translate(Math.round(dx), Math.round(dy));
      drawStaticPropToCtx(ctx, prop.kind, w, h, opts);
      ctx.restore();
      return;
    }

    const cacheKey = `${prop.kind}:${w}x${h}`;
    let baked = this.propCache.get(cacheKey);
    if (!baked) {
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
