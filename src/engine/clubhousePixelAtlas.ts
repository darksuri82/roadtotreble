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

interface ColorRamp {
  dark: string;
  mid: string;
  light: string;
  outline: string;
}

const OAK_RAMP: ColorRamp = {
  dark: '#7c5330',
  mid: '#a67547',
  light: '#c79763',
  outline: '#4a2f18',
};

const STONE_RAMP: ColorRamp = {
  dark: '#3b4659',
  mid: '#4f5d75',
  light: '#677792',
  outline: '#262e3d',
};

const GRASS_LIGHT_RAMP: ColorRamp = {
  dark: '#256c3b',
  mid: '#31844a',
  light: '#45a05d',
  outline: '#194d29',
};

const GRASS_DARK_RAMP: ColorRamp = {
  dark: '#1d5830',
  mid: '#28723e',
  light: '#398b51',
  outline: '#133e20',
};

const ACADEMY_LIGHT_RAMP: ColorRamp = {
  dark: '#237544',
  mid: '#2f9156',
  light: '#44b06e',
  outline: '#185430',
};

const ACADEMY_DARK_RAMP: ColorRamp = {
  dark: '#1b6037',
  mid: '#257c47',
  light: '#35995c',
  outline: '#124225',
};

const GRAVEL_RAMP: ColorRamp = {
  dark: '#786e60',
  mid: '#978c7b',
  light: '#b5aa98',
  outline: '#544d43',
};

const HEDGE_RAMP: ColorRamp = {
  dark: '#174227',
  mid: '#24613a',
  light: '#398552',
  outline: '#0e2b19',
};

const TREE_LEAF_RAMP: ColorRamp = {
  dark: '#16452a',
  mid: '#246a3f',
  light: '#3f965c',
  outline: '#0d2b1a',
};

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
  return ((h ^ (h >>> 16)) >>> 0);
}

/** Mixes a hex color slightly darker or lighter for crisp 3-tone shading */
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
  const r = Math.max(0, Math.min(255, Math.round(Number.parseInt(full.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(Number.parseInt(full.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(Number.parseInt(full.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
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
  const clubDark = shadeHex(kit.primary, 0.72);
  const clubLight = shadeHex(kit.primary, 1.2);

  switch (tileId) {
    case 'void': {
      px(ctx, 0, 0, 16, 16, '#0a101a');
      break;
    }
    case 'wall_top': {
      px(ctx, 0, 0, 16, 16, '#182233');
      px(ctx, 0, 0, 16, 2, '#2a3852');
      px(ctx, 0, 2, 16, 1, '#364869');
      px(ctx, 0, 14, 16, 2, '#0f1623');
      // subtle shingle seams
      px(ctx, (variant % 2) * 8, 4, 1, 9, '#121a28');
      px(ctx, ((variant + 1) % 2) * 8 + 4, 5, 1, 8, '#222f47');
      break;
    }
    case 'wall_face': {
      // Warm architectural plaster upper + club accent stripe + dark wood wainscot + baseboard shadow
      px(ctx, 0, 0, 16, 16, '#d6cfc2');
      px(ctx, 0, 0, 16, 2, '#b9b0a1');
      px(ctx, 0, 2, 16, 1, '#ebe5da');
      // Club primary + secondary accent band
      px(ctx, 0, 5, 16, 3, kit.primary);
      px(ctx, 0, 5, 16, 1, clubLight);
      px(ctx, 0, 8, 16, 1, kit.trim);
      // Wood wainscot panels
      px(ctx, 0, 9, 16, 5, '#4c382a');
      px(ctx, 1, 10, 6, 3, '#5d4534');
      px(ctx, 9, 10, 6, 3, '#5d4534');
      px(ctx, 1, 10, 6, 1, '#6e523e');
      px(ctx, 9, 10, 6, 1, '#6e523e');
      // Baseboard & floor contact shadow
      px(ctx, 0, 14, 16, 1, '#2d2018');
      px(ctx, 0, 15, 16, 1, '#1a1412');
      break;
    }
    case 'wall_window': {
      // Base wall + framed sunlit glass window
      px(ctx, 0, 0, 16, 16, '#d6cfc2');
      px(ctx, 0, 0, 16, 1, '#b9b0a1');
      px(ctx, 0, 11, 16, 3, '#4c382a');
      px(ctx, 0, 14, 16, 2, '#241a14');
      // Window outer frame
      px(ctx, 2, 1, 12, 10, '#36271d');
      px(ctx, 3, 2, 10, 8, '#66b8e8');
      // Sky gradient inside window
      px(ctx, 3, 2, 10, 3, '#9be0ff');
      px(ctx, 3, 5, 10, 3, '#72c2f0');
      px(ctx, 3, 8, 10, 2, '#5ba7d6');
      // Glass specular streak
      px(ctx, 4, 3, 2, 1, '#e8f8ff');
      px(ctx, 5, 4, 2, 1, '#d2f1ff');
      px(ctx, 10, 6, 2, 1, '#d2f1ff');
      // Mullion crossbars
      px(ctx, 7, 2, 2, 8, '#4a3526');
      px(ctx, 3, 5, 10, 1, '#4a3526');
      // Sill highlight
      px(ctx, 1, 10, 14, 2, '#8b6a4e');
      px(ctx, 1, 10, 14, 1, '#b89474');
      break;
    }
    case 'wall_door': {
      // Threshold plate & polished stone entry
      px(ctx, 0, 0, 16, 16, STONE_RAMP.mid);
      px(ctx, 0, 0, 16, 2, '#2d3748');
      px(ctx, 0, 14, 16, 2, '#2d3748');
      px(ctx, 2, 2, 12, 12, '#64748b');
      px(ctx, 3, 3, 10, 10, '#7788a1');
      // Brass threshold strip
      px(ctx, 0, 7, 16, 2, '#b48a3e');
      px(ctx, 0, 7, 16, 1, '#dfb966');
      break;
    }
    case 'oak_floor': {
      // 4 horizontal planks per 16px tile with staggered vertical seams & warm grain
      px(ctx, 0, 0, 16, 16, OAK_RAMP.mid);
      for (let row = 0; row < 4; row += 1) {
        const y = row * 4;
        const tone = (row + variant) % 3 === 0 ? OAK_RAMP.light : (row + variant) % 3 === 1 ? OAK_RAMP.mid : '#9a6b3f';
        px(ctx, 0, y, 16, 3, tone);
        px(ctx, 0, y, 16, 1, tone === OAK_RAMP.light ? '#d5a874' : OAK_RAMP.light);
        px(ctx, 0, y + 3, 16, 1, OAK_RAMP.dark);
        // Staggered vertical plank joint
        const jointX = ((row * 7 + variant * 5) % 12) + 2;
        px(ctx, jointX, y, 1, 3, OAK_RAMP.outline);
        px(ctx, jointX + 1, y + 1, 1, 1, OAK_RAMP.light);
      }
      // Micro wood knot on some tiles
      if (variant % 3 === 0) {
        px(ctx, 5, 5, 2, 1, OAK_RAMP.dark);
        px(ctx, 11, 13, 2, 1, OAK_RAMP.dark);
      }
      break;
    }
    case 'oak_rug': {
      // Plush woven club-colored executive carpet
      px(ctx, 0, 0, 16, 16, clubDark);
      px(ctx, 1, 1, 14, 14, kit.primary);
      // Subtle woven diamond dither
      for (let y = 2; y < 14; y += 2) {
        for (let x = 2 + ((y / 2) % 2); x < 14; x += 2) {
          px(ctx, x, y, 1, 1, clubLight);
        }
      }
      if (variant % 2 === 0) {
        px(ctx, 7, 7, 2, 2, kit.trim);
      }
      break;
    }
    case 'corridor_stone': {
      px(ctx, 0, 0, 16, 16, STONE_RAMP.dark);
      // 2x2 chamfered stone tiles
      const cells = [
        [1, 1],
        [9, 1],
        [1, 9],
        [9, 9],
      ];
      for (const [cx, cy] of cells) {
        px(ctx, cx, cy, 6, 6, STONE_RAMP.mid);
        px(ctx, cx, cy, 6, 1, STONE_RAMP.light);
        px(ctx, cx, cy, 1, 6, STONE_RAMP.light);
        px(ctx, cx + 5, cy + 1, 1, 5, '#414d63');
        px(ctx, cx + 1, cy + 5, 5, 1, '#414d63');
      }
      if (variant % 2 === 1) {
        px(ctx, 3, 3, 1, 1, '#7a8ba8');
        px(ctx, 11, 11, 1, 1, '#7a8ba8');
      }
      break;
    }
    case 'locker_rubber': {
      px(ctx, 0, 0, 16, 16, '#2a3342');
      px(ctx, 0, 0, 16, 1, '#364154');
      px(ctx, 0, 15, 16, 1, '#1e2530');
      // Anti-slip rubber grip speckles
      for (let i = 0; i < 6; i += 1) {
        const sx = (i * 5 + variant * 3) % 14 + 1;
        const sy = (i * 7 + variant * 2) % 13 + 1;
        px(ctx, sx, sy, 1, 1, i % 2 === 0 ? '#475569' : '#1e2633');
      }
      if (variant === 0) {
        px(ctx, 3, 7, 1, 1, kit.primary);
      }
      break;
    }
    case 'medical_tile': {
      px(ctx, 0, 0, 16, 16, '#b7c7d9');
      px(ctx, 1, 1, 6, 6, '#e2ebf4');
      px(ctx, 9, 1, 6, 6, '#dce6f0');
      px(ctx, 1, 9, 6, 6, '#dce6f0');
      px(ctx, 9, 9, 6, 6, '#e2ebf4');
      px(ctx, 1, 1, 5, 1, '#f4f8fc');
      px(ctx, 9, 9, 5, 1, '#f4f8fc');
      break;
    }
    case 'gravel_path': {
      px(ctx, 0, 0, 16, 16, GRAVEL_RAMP.mid);
      // Warm flagstone / packed gravel pebbles
      for (let i = 0; i < 10; i += 1) {
        const sx = (i * 7 + variant * 5) % 14 + 1;
        const sy = (i * 11 + variant * 3) % 14 + 1;
        px(ctx, sx, sy, 2, 1, i % 3 === 0 ? GRAVEL_RAMP.light : GRAVEL_RAMP.dark);
      }
      px(ctx, 0, 0, 16, 1, GRAVEL_RAMP.light);
      px(ctx, 0, 15, 16, 1, GRAVEL_RAMP.outline);
      break;
    }
    case 'grass_light':
    case 'grass_dark':
    case 'academy_light':
    case 'academy_dark': {
      const ramp =
        tileId === 'grass_light'
          ? GRASS_LIGHT_RAMP
          : tileId === 'grass_dark'
            ? GRASS_DARK_RAMP
            : tileId === 'academy_light'
              ? ACADEMY_LIGHT_RAMP
              : ACADEMY_DARK_RAMP;
      px(ctx, 0, 0, 16, 16, ramp.mid);
      // Ordered micro-turf dither
      for (let y = 0; y < 16; y += 4) {
        for (let x = (y % 8 === 0 ? 0 : 2); x < 16; x += 4) {
          px(ctx, x, y, 1, 1, ramp.dark);
        }
      }
      // Lush little grass tufts
      const t1x = (variant * 5 + 2) % 12;
      const t1y = (variant * 3 + 3) % 11;
      px(ctx, t1x, t1y, 1, 2, ramp.light);
      px(ctx, t1x + 2, t1y + 1, 1, 2, ramp.light);
      px(ctx, t1x + 1, t1y + 2, 1, 1, ramp.dark);
      if (variant % 2 === 1) {
        const t2x = (variant * 7 + 8) % 13;
        const t2y = (variant * 5 + 9) % 12;
        px(ctx, t2x, t2y, 1, 2, ramp.light);
        px(ctx, t2x + 1, t2y + 1, 1, 1, ramp.outline);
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
      const ramp = variant % 2 === 0 ? GRASS_LIGHT_RAMP : GRASS_DARK_RAMP;
      px(ctx, 0, 0, 16, 16, ramp.mid);
      for (let y = 1; y < 16; y += 4) {
        px(ctx, (y + variant * 3) % 14, y, 1, 1, ramp.dark);
      }
      const chalk = '#e9f7ee';
      const chalkSoft = '#bfe2cd';
      if (tileId === 'grass_line_h') {
        px(ctx, 0, 7, 16, 2, chalk);
        px(ctx, 0, 9, 16, 1, chalkSoft);
      } else if (tileId === 'grass_line_v') {
        px(ctx, 7, 0, 2, 16, chalk);
        px(ctx, 9, 0, 1, 16, chalkSoft);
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
        px(ctx, 6, 6, 4, 4, chalkSoft);
        px(ctx, 7, 7, 2, 2, chalk);
      }
      break;
    }
    case 'fence_h': {
      px(ctx, 0, 0, 16, 16, GRASS_DARK_RAMP.mid);
      // Shadow under fence
      px(ctx, 0, 12, 16, 3, 'rgba(10, 22, 16, 0.4)');
      // Wooden/metal fence posts + rails
      px(ctx, 1, 3, 3, 11, '#58677d');
      px(ctx, 1, 3, 1, 11, '#8496b0');
      px(ctx, 12, 3, 3, 11, '#58677d');
      px(ctx, 12, 3, 1, 11, '#8496b0');
      px(ctx, 0, 5, 16, 2, '#94a3b8');
      px(ctx, 0, 5, 16, 1, '#cbd5e1');
      px(ctx, 0, 9, 16, 2, '#7b8ca3');
      // Club accent band on top rail
      px(ctx, 4, 5, 8, 1, kit.primary);
      break;
    }
    case 'hedge': {
      px(ctx, 0, 0, 16, 16, GRASS_DARK_RAMP.dark);
      // Contact shadow
      px(ctx, 0, 13, 16, 3, '#0e2918');
      // Lush 3-tone trimmed boxwood hedge
      px(ctx, 0, 2, 16, 12, HEDGE_RAMP.dark);
      px(ctx, 1, 1, 14, 10, HEDGE_RAMP.mid);
      px(ctx, 2, 1, 12, 5, HEDGE_RAMP.light);
      // Leafy clusters
      px(ctx, 3, 2, 3, 2, '#54ad6e');
      px(ctx, 10, 3, 3, 2, '#54ad6e');
      px(ctx, 6, 6, 4, 2, HEDGE_RAMP.light);
      px(ctx, 2, 9, 3, 2, HEDGE_RAMP.outline);
      px(ctx, 11, 9, 3, 2, HEDGE_RAMP.outline);
      // Occasional tiny blossom pixel
      if (variant % 4 === 0) {
        px(ctx, 5, 4, 1, 1, '#fde68a');
        px(ctx, 11, 6, 1, 1, '#fbcfe8');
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
  const clubDark = shadeHex(kit.primary, 0.72);
  const clubLight = shadeHex(kit.primary, 1.22);

  switch (kind) {
    case 'tactical_whiteboard': {
      // 48x32 magnetic whiteboard on wall with mini green pitch + formation magnets
      // Drop shadow
      px(ctx, 3, 28, w - 6, 3, 'rgba(10, 14, 22, 0.35)');
      // Aluminum outer frame
      px(ctx, 2, 2, w - 4, 26, '#475569');
      px(ctx, 3, 3, w - 6, 24, '#cbd5e1');
      // Glossy board surface
      px(ctx, 4, 4, w - 8, 21, '#f1f5f9');
      // Mini pitch graphic drawn on left/center
      px(ctx, 6, 6, 26, 17, '#1f6e3f');
      px(ctx, 7, 7, 24, 15, '#2b8851');
      // Pitch lines
      px(ctx, 7, 7, 24, 1, '#d1fae5');
      px(ctx, 7, 21, 24, 1, '#d1fae5');
      px(ctx, 7, 7, 1, 15, '#d1fae5');
      px(ctx, 30, 7, 1, 15, '#d1fae5');
      px(ctx, 18, 7, 1, 15, '#a7f3d0');
      // Formation magnet dots (club primary + yellow highlights)
      const magnets = opts.formationMagnetCoords ?? [
        [9, 14],
        [13, 9],
        [13, 14],
        [13, 19],
        [19, 10],
        [19, 14],
        [19, 18],
        [25, 9],
        [26, 14],
        [25, 19],
      ];
      for (const [mx, my] of magnets) {
        px(ctx, mx, my, 2, 2, kit.primary);
        px(ctx, mx, my, 1, 1, '#ffffff');
      }
      // Side notes column (red/blue tactical arrows)
      px(ctx, 34, 7, 7, 1, '#334155');
      px(ctx, 34, 10, 6, 1, '#ef4444');
      px(ctx, 34, 13, 7, 1, '#3b82f6');
      px(ctx, 34, 16, 5, 1, '#334155');
      px(ctx, 34, 19, 6, 1, '#10b981');
      // Marker tray + colorful markers
      px(ctx, 6, 25, w - 12, 2, '#64748b');
      px(ctx, 10, 24, 4, 2, '#ef4444');
      px(ctx, 16, 24, 4, 2, '#2563eb');
      px(ctx, 22, 24, 5, 2, '#1e293b');
      break;
    }

    case 'manager_desk': {
      // 48x32 mahogany desk + swivel chair + glowing tactical monitor + mug + lamp
      // Floor shadow
      px(ctx, 2, 26, w - 4, 5, 'rgba(10, 14, 22, 0.35)');
      // Swivel leather chair peeking behind top center
      px(ctx, 18, 2, 12, 9, '#1e293b');
      px(ctx, 19, 3, 10, 6, '#334155');
      px(ctx, 20, 3, 8, 2, '#475569');
      // Desk body (mahogany 3-tone)
      px(ctx, 3, 10, w - 6, 18, '#3f2314');
      px(ctx, 4, 10, w - 8, 12, '#6d3e24');
      px(ctx, 5, 11, w - 10, 9, '#874f30');
      px(ctx, 5, 11, w - 10, 1, '#a66642'); // top edge specular
      // Desk front panel & drawers
      px(ctx, 4, 22, w - 8, 5, '#4f2c19');
      px(ctx, 6, 23, 10, 3, '#5e351e');
      px(ctx, 32, 23, 10, 3, '#5e351e');
      px(ctx, 10, 24, 2, 1, '#eab308'); // brass handle
      px(ctx, 36, 24, 2, 1, '#eab308');
      // Tactical Monitor (left-center)
      px(ctx, 11, 6, 13, 9, '#0f172a');
      px(ctx, 12, 7, 11, 7, '#0ea5e9');
      px(ctx, 13, 8, 9, 5, '#0c4a6e');
      px(ctx, 14, 9, 7, 3, '#10b981'); // glowing pitch data
      px(ctx, 16, 15, 3, 2, '#334155');
      // Clipboard / match sheet (center-right)
      px(ctx, 27, 13, 7, 7, '#f8fafc');
      px(ctx, 29, 12, 3, 2, '#b45309');
      px(ctx, 28, 15, 5, 1, '#64748b');
      px(ctx, 28, 17, 4, 1, '#94a3b8');
      // Coffee mug
      px(ctx, 37, 14, 4, 4, kit.primary);
      px(ctx, 38, 14, 2, 1, '#451a03');
      px(ctx, 41, 15, 1, 2, kit.trim);
      // Warm brass desk lamp (far left)
      px(ctx, 6, 13, 3, 4, '#b45309');
      px(ctx, 5, 11, 5, 3, '#fbbf24');
      px(ctx, 6, 11, 3, 1, '#fef08a');
      break;
    }

    case 'trophy_cabinet': {
      // 48x32 walnut & glass trophy showcase displaying real earned golden trophies!
      px(ctx, 2, 28, w - 4, 3, 'rgba(10, 14, 22, 0.38)');
      // Cabinet wood outer shell
      px(ctx, 2, 2, w - 4, 27, '#2e1d12');
      px(ctx, 3, 3, w - 6, 25, '#543521');
      px(ctx, 3, 3, w - 6, 2, '#784e32');
      // Interior royal velvet backing
      px(ctx, 5, 6, w - 10, 19, '#132036');
      px(ctx, 5, 6, w - 10, 2, '#1d3152');
      // Brass shelf divider
      px(ctx, 5, 15, w - 10, 2, '#926c2d');
      px(ctx, 5, 15, w - 10, 1, '#d9ab50');
      // Bottom velvet deck
      px(ctx, 5, 24, w - 10, 1, '#b48a3e');

      // Render earned golden trophies (up to 8 visible on 2 shelves!)
      const shown = Math.max(0, Math.min(8, Math.round(opts.trophyCount)));
      const slots: ReadonlyArray<readonly [number, number]> = [
        [8, 8],
        [17, 8],
        [26, 8],
        [35, 8],
        [8, 17],
        [17, 17],
        [26, 17],
        [35, 17],
      ];
      for (let i = 0; i < slots.length; i += 1) {
        const [sx, sy] = slots[i];
        if (i < shown) {
          // Golden pixel trophy cup!
          px(ctx, sx + 1, sy, 4, 4, '#f59e0b');
          px(ctx, sx + 2, sy, 2, 3, '#fde047');
          px(ctx, sx, sy + 1, 1, 2, '#d97706'); // left handle
          px(ctx, sx + 5, sy + 1, 1, 2, '#d97706'); // right handle
          px(ctx, sx + 2, sy + 4, 2, 2, '#d97706'); // stem
          px(ctx, sx + 1, sy + 6, 4, 1, '#92400e'); // base
          // Sparkle glint
          if (Math.floor(opts.timeSec * 2 + i) % 4 === 0) {
            px(ctx, sx + 2, sy, 1, 1, '#ffffff');
          }
        } else {
          // Empty velvet cushion waiting for future silverware
          px(ctx, sx + 1, sy + 5, 4, 2, '#223656');
          px(ctx, sx + 2, sy + 5, 2, 1, '#314c75');
        }
      }

      // Subtle diagonal glass specular reflection
      px(ctx, 7, 7, 2, 1, 'rgba(226, 242, 255, 0.32)');
      px(ctx, 8, 8, 2, 1, 'rgba(226, 242, 255, 0.28)');
      px(ctx, 9, 9, 2, 1, 'rgba(226, 242, 255, 0.22)');
      px(ctx, 32, 17, 2, 1, 'rgba(226, 242, 255, 0.28)');
      px(ctx, 33, 18, 2, 1, 'rgba(226, 242, 255, 0.22)');
      // Brass plaque on bottom trim
      px(ctx, 19, 26, 10, 2, '#eab308');
      break;
    }

    case 'bookshelf': {
      // 32x32 wood archive shelf with tactical binders & folders
      px(ctx, 2, 29, w - 4, 2, 'rgba(10, 14, 22, 0.35)');
      px(ctx, 2, 2, w - 4, 28, '#3d2415');
      px(ctx, 3, 3, w - 6, 26, '#5c3822');
      // 3 shelves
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
      // 16x16 terracotta pot with lush 3-tone leaves
      px(ctx, 3, 13, 10, 2, 'rgba(10, 14, 22, 0.32)');
      px(ctx, 4, 9, 8, 5, '#9a4a2a');
      px(ctx, 5, 9, 6, 4, '#c2623c');
      px(ctx, 3, 8, 10, 2, '#d9774e');
      // Leaves
      px(ctx, 3, 3, 10, 6, TREE_LEAF_RAMP.dark);
      px(ctx, 4, 2, 8, 5, TREE_LEAF_RAMP.mid);
      px(ctx, 5, 1, 6, 3, TREE_LEAF_RAMP.light);
      px(ctx, 6, 2, 2, 2, '#62c47f');
      break;
    }

    case 'club_banner': {
      // 16x16 wall pennant banner in club colors
      px(ctx, 2, 1, 12, 2, '#eab308');
      px(ctx, 3, 3, 10, 9, kit.primary);
      px(ctx, 4, 3, 8, 8, clubLight);
      px(ctx, 5, 4, 6, 7, kit.primary);
      px(ctx, 6, 5, 4, 4, kit.trim); // crest emblem
      px(ctx, 4, 12, 8, 2, clubDark);
      px(ctx, 6, 14, 4, 1, clubDark);
      break;
    }

    case 'locker_bank': {
      // 32x32 3-bay club locker bank with vents, club doors, & hanging jersey
      px(ctx, 1, 29, w - 2, 2, 'rgba(10, 14, 22, 0.35)');
      px(ctx, 1, 2, w - 2, 28, '#1e293b');
      for (let i = 0; i < 3; i += 1) {
        const lx = 2 + i * 10;
        px(ctx, lx, 3, 9, 25, '#334155');
        px(ctx, lx + 1, 4, 7, 23, i === 1 ? '#172030' : clubDark);
        if (i === 1) {
          // Open locker bay with hanging club jersey!
          px(ctx, lx + 2, 8, 5, 6, kit.primary);
          px(ctx, lx + 3, 8, 3, 5, kit.trim);
          px(ctx, lx + 2, 20, 5, 3, '#cbd5e1'); // boots
        } else {
          px(ctx, lx + 1, 4, 7, 2, kit.primary);
          px(ctx, lx + 2, 7, 5, 1, '#0f172a'); // vent
          px(ctx, lx + 2, 9, 5, 1, '#0f172a'); // vent
          px(ctx, lx + 6, 15, 1, 3, '#cbd5e1'); // handle
          px(ctx, lx + 2, 22, 5, 2, kit.trim); // nameplate
        }
      }
      break;
    }

    case 'locker_bench': {
      // 32x16 slatted wood bench + water bottle + folded club towel
      px(ctx, 2, 13, w - 4, 3, 'rgba(10, 14, 22, 0.35)');
      // Metal legs
      px(ctx, 4, 10, 2, 4, '#475569');
      px(ctx, 26, 10, 2, 4, '#475569');
      // Wood slats
      px(ctx, 2, 5, w - 4, 6, OAK_RAMP.dark);
      px(ctx, 2, 5, w - 4, 2, OAK_RAMP.light);
      px(ctx, 2, 8, w - 4, 2, OAK_RAMP.mid);
      // Folded towel & water bottle
      px(ctx, 6, 3, 6, 3, kit.trim);
      px(ctx, 7, 3, 4, 2, kit.primary);
      px(ctx, 23, 2, 3, 4, '#38bdf8');
      px(ctx, 23, 1, 3, 1, '#e2e8f0');
      break;
    }

    case 'tactics_tv': {
      // 32x16 wall-mounted tactical analysis display
      px(ctx, 2, 2, w - 4, 13, '#0f172a');
      px(ctx, 3, 3, w - 6, 11, '#1e293b');
      px(ctx, 4, 4, w - 8, 9, '#166534');
      px(ctx, 15, 4, 1, 9, '#bbf7d0');
      // Animated dot highlight
      const bx = 9 + Math.round((Math.sin(opts.timeSec * 2) * 0.5 + 0.5) * 12);
      px(ctx, bx, 8, 2, 2, '#facc15');
      px(ctx, 8, 6, 2, 2, kit.primary);
      px(ctx, 21, 9, 2, 2, '#f87171');
      break;
    }

    case 'water_cooler': {
      // 16x16 hydration station
      px(ctx, 4, 13, 8, 2, 'rgba(10, 14, 22, 0.3)');
      px(ctx, 4, 7, 8, 7, '#e2e8f0');
      px(ctx, 5, 8, 6, 5, '#cbd5e1');
      px(ctx, 6, 9, 2, 1, '#ef4444');
      px(ctx, 9, 9, 2, 1, '#3b82f6');
      // Blue translucent jug on top
      px(ctx, 5, 1, 6, 6, '#38bdf8');
      px(ctx, 6, 2, 2, 4, '#bae6fd');
      break;
    }

    case 'medical_bed': {
      // 32x16 clinical physio treatment bed + pillow + ice pack tray
      px(ctx, 2, 13, w - 4, 3, 'rgba(15, 23, 42, 0.25)');
      // Steel frame legs
      px(ctx, 3, 11, 2, 4, '#64748b');
      px(ctx, 27, 11, 2, 4, '#64748b');
      // Mattress base
      px(ctx, 2, 4, w - 4, 8, '#94a3b8');
      px(ctx, 3, 4, w - 6, 7, '#f8fafc');
      // Clinical teal blanket fold
      px(ctx, 11, 5, 17, 6, '#0ea5e9');
      px(ctx, 11, 5, 17, 2, '#38bdf8');
      // Soft pillow
      px(ctx, 4, 5, 6, 5, '#e2e8f0');
      px(ctx, 5, 5, 4, 3, '#ffffff');
      break;
    }

    case 'first_aid_cabinet': {
      // 16x16 white medical wall cabinet with crisp red cross
      px(ctx, 2, 1, 12, 14, '#94a3b8');
      px(ctx, 3, 2, 10, 12, '#f8fafc');
      // Red cross
      px(ctx, 7, 4, 2, 6, '#ef4444');
      px(ctx, 5, 6, 6, 2, '#ef4444');
      px(ctx, 4, 12, 8, 1, '#cbd5e1');
      break;
    }

    case 'training_cones': {
      // 32x16 agility cones + coach clipboard stand
      const coneCoords = [
        [4, 9],
        [14, 5],
        [24, 10],
      ];
      for (const [cx, cy] of coneCoords) {
        px(ctx, cx, cy + 4, 6, 2, 'rgba(10, 22, 14, 0.32)');
        px(ctx, cx + 1, cy + 3, 4, 2, '#ea580c');
        px(ctx, cx + 2, cy + 1, 2, 3, '#f97316');
        px(ctx, cx + 2, cy, 2, 1, '#fdba74');
        px(ctx, cx + 2, cy + 2, 2, 1, '#ffffff'); // reflective band
      }
      // Small tactic marker flag
      px(ctx, 9, 2, 1, 8, '#cbd5e1');
      px(ctx, 10, 2, 4, 3, '#facc15');
      break;
    }

    case 'mini_goal_left':
    case 'mini_goal_right': {
      // 16x48 (1x3 tiles) pixel mini training goal with diagonal mesh netting!
      const isLeft = kind === 'mini_goal_left';
      // Ground shadow
      px(ctx, 1, h - 4, 14, 4, 'rgba(10, 24, 16, 0.35)');
      // Net mesh interior
      const netX = isLeft ? 2 : 3;
      const netW = 11;
      px(ctx, netX, 3, netW, h - 6, 'rgba(226, 242, 255, 0.16)');
      for (let ny = 4; ny < h - 4; ny += 3) {
        px(ctx, netX, ny, netW, 1, 'rgba(241, 245, 249, 0.42)');
      }
      for (let nx = netX + 2; nx < netX + netW; nx += 3) {
        px(ctx, nx, 3, 1, h - 6, 'rgba(241, 245, 249, 0.35)');
      }
      // White frame posts
      const postX = isLeft ? 13 : 1;
      px(ctx, 1, 2, 14, 2, '#f8fafc');
      px(ctx, 1, h - 4, 14, 2, '#e2e8f0');
      px(ctx, postX, 2, 2, h - 4, '#ffffff');
      px(ctx, isLeft ? 1 : 13, 2, 2, h - 4, '#94a3b8');
      break;
    }

    case 'ball_rack': {
      // 16x16 metal cage filled with classic pixel footballs
      px(ctx, 2, 13, 12, 2, 'rgba(10, 22, 14, 0.35)');
      px(ctx, 2, 4, 12, 10, '#334155');
      px(ctx, 3, 5, 10, 8, '#1e293b');
      // 4 mini footballs inside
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
      // Front cage bars
      px(ctx, 2, 4, 12, 1, '#94a3b8');
      px(ctx, 2, 13, 12, 1, '#94a3b8');
      px(ctx, 7, 4, 2, 10, '#64748b');
      break;
    }

    case 'floodlight_base': {
      // 16x16 steel stadium floodlight mast base
      px(ctx, 4, 12, 8, 3, 'rgba(10, 18, 26, 0.42)');
      px(ctx, 5, 10, 6, 4, '#475569');
      px(ctx, 6, 0, 4, 12, '#64748b');
      px(ctx, 7, 0, 1, 12, '#cbd5e1');
      px(ctx, 9, 0, 1, 12, '#334155');
      break;
    }

    case 'tree_trunk': {
      // 16x16 sturdy oak trunk (canopy drawn on overhead layer!)
      px(ctx, 3, 12, 10, 3, 'rgba(10, 24, 14, 0.38)');
      px(ctx, 5, 2, 6, 12, '#4a2e1b');
      px(ctx, 6, 2, 3, 11, '#6b4428');
      px(ctx, 6, 3, 1, 9, '#855837');
      px(ctx, 4, 11, 2, 2, '#5c3a22');
      px(ctx, 10, 11, 2, 2, '#3b2415');
      break;
    }

    case 'scout_desk': {
      // 32x32 youth scouting table + laptop + prospect dossiers + club parasol trim
      px(ctx, 2, 27, w - 4, 4, 'rgba(10, 24, 14, 0.34)');
      // Table legs & wooden top
      px(ctx, 4, 20, 3, 9, '#57361e');
      px(ctx, 25, 20, 3, 9, '#57361e');
      px(ctx, 2, 12, w - 4, 11, '#57361e');
      px(ctx, 3, 13, w - 6, 8, '#8a5834');
      px(ctx, 3, 13, w - 6, 2, '#b0764a');
      // Youth dossier stack
      px(ctx, 5, 14, 7, 6, '#f8fafc');
      px(ctx, 6, 15, 5, 1, '#3b82f6');
      px(ctx, 6, 17, 4, 1, '#94a3b8');
      // Compact scouting laptop
      px(ctx, 15, 9, 10, 6, '#1e293b');
      px(ctx, 16, 10, 8, 4, '#38bdf8');
      px(ctx, 15, 15, 10, 3, '#475569');
      // Club scout pennant on corner
      px(ctx, 27, 4, 1, 10, '#cbd5e1');
      px(ctx, 22, 4, 5, 4, kit.primary);
      px(ctx, 23, 5, 3, 2, kit.trim);
      break;
    }

    case 'notice_board': {
      // 32x16 corkboard pinned with colorful youth trial sheets
      px(ctx, 2, 13, w - 4, 2, 'rgba(10, 24, 14, 0.3)');
      px(ctx, 2, 1, w - 4, 13, '#57361e');
      px(ctx, 3, 2, w - 6, 11, '#b88450');
      px(ctx, 4, 3, w - 8, 9, '#c99761');
      // Pinned cards
      px(ctx, 5, 4, 6, 6, '#fef3c7');
      px(ctx, 7, 3, 2, 1, '#ef4444');
      px(ctx, 13, 4, 6, 7, '#e0f2fe');
      px(ctx, 15, 3, 2, 1, '#10b981');
      px(ctx, 21, 5, 6, 5, '#fce7f3');
      px(ctx, 23, 4, 2, 1, '#f59e0b');
      break;
    }

    case 'outdoor_bench': {
      // 32x16 park/pitchside wooden bench
      px(ctx, 2, 13, w - 4, 3, 'rgba(10, 24, 14, 0.34)');
      px(ctx, 4, 10, 2, 4, '#334155');
      px(ctx, 26, 10, 2, 4, '#334155');
      px(ctx, 2, 4, w - 4, 7, '#634128');
      px(ctx, 2, 4, w - 4, 2, '#996a45');
      px(ctx, 2, 7, w - 4, 2, '#805535');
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
      // Interior/exterior arch lintel passing cleanly above characters
      px(ctx, dx, dy, w, 4, '#182233');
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
      // Lush 32x32 3-tone Stardew-style oak canopy
      px(ctx, dx + 4, dy + 6, 24, 20, TREE_LEAF_RAMP.outline);
      px(ctx, dx + 2, dy + 9, 28, 15, TREE_LEAF_RAMP.dark);
      px(ctx, dx + 5, dy + 4, 22, 18, TREE_LEAF_RAMP.dark);
      px(ctx, dx + 4, dy + 7, 24, 13, TREE_LEAF_RAMP.mid);
      px(ctx, dx + 7, dy + 3, 18, 12, TREE_LEAF_RAMP.mid);
      // Sunlit leaf clusters on top-left
      px(ctx, dx + 8, dy + 4, 12, 6, TREE_LEAF_RAMP.light);
      px(ctx, dx + 6, dy + 8, 8, 5, TREE_LEAF_RAMP.light);
      px(ctx, dx + 17, dy + 7, 7, 5, TREE_LEAF_RAMP.light);
      px(ctx, dx + 10, dy + 5, 5, 3, '#63c480');
      px(ctx, dx + 19, dy + 8, 3, 2, '#63c480');
      // Dark shadow leaf dither along bottom rim
      px(ctx, dx + 6, dy + 20, 6, 3, TREE_LEAF_RAMP.outline);
      px(ctx, dx + 16, dy + 21, 8, 2, TREE_LEAF_RAMP.outline);
      break;
    }
    case 'floodlight_head': {
      // Stadium floodlight lamp head
      px(ctx, dx + 1, dy + 1, 14, 7, '#1e293b');
      px(ctx, dx + 2, dy + 2, 12, 5, '#334155');
      const bulb = opts.isNight ? '#fef08a' : '#cbd5e1';
      px(ctx, dx + 3, dy + 3, 3, 3, bulb);
      px(ctx, dx + 7, dy + 3, 3, 3, bulb);
      px(ctx, dx + 11, dy + 3, 2, 3, bulb);
      if (opts.isNight) {
        // Warm glow halo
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

    // Props with live animation or dynamic trophy count render directly to stay fresh
    if (prop.kind === 'trophy_cabinet' || prop.kind === 'tactics_tv' || prop.kind === 'tactical_whiteboard') {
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
        ctx.drawImage(image, reg.sx, reg.sy, reg.sw, reg.sh, Math.round(dx), Math.round(dy), CLUBHOUSE_TILE_SIZE, CLUBHOUSE_TILE_SIZE);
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
