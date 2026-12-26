import { useId, useMemo } from 'react';
import { MANAGER_RIG_DOT } from '../../engine/clubhouseManagerRig';
import type { ManagerAvatarConfig } from '../../types/game';
import type { JerseyPattern } from '../../types/league';
import {
  getManagerAvatarHiResRects,
  guardClubKitContrast,
  MANAGER_AVATAR_CENTER_X,
  MANAGER_AVATAR_FOOT_Y,
} from '../common/PixelManagerAvatar';
import { getPixelTrophyRects } from '../common/PixelTrophySvg';

interface RoadToTrebleHeroSvgProps {
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  clubPattern?: JerseyPattern;
  className?: string;
}

/**
 * v12.40: the diorama is painted on a 2x art grid (2 art pixels per viewBox unit) so the stadium,
 * stairs, trophies and goat share one pixel density; the head coach is half as fine again. The viewBox stays
 * `0 0 280 108`; art layers sit in a `scale(0.5)` group.
 */
export const HERO_ART_SCALE = 2;
export const HERO_ART_W = 280 * HERO_ART_SCALE;
export const HERO_ART_H = 108 * HERO_ART_SCALE;

const EPL_TROPHY = getPixelTrophyRects('epl_league');
const CUP_TROPHY = getPixelTrophyRects('fa_cup');
const UCL_TROPHY = getPixelTrophyRects('ucl');

const OUTLINE = '#141016';

// ----------------------------------------------------------------------------
// Art grid + run/rect encoder (one <path> per colour)
// ----------------------------------------------------------------------------

class HeroArtGrid {
  public readonly w: number;
  public readonly h: number;
  private readonly cells: (string | null)[];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = Array.from<string | null>({ length: w * h }).fill(null);
  }

  public set(x: number, y: number, c: string | null): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.cells[y * this.w + x] = c;
  }

  public get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.cells[y * this.w + x];
  }

  public rect(x: number, y: number, w: number, h: number, c: string): void {
    for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) this.set(xx, yy, c);
  }

  public hline(x0: number, x1: number, y: number, c: string): void {
    for (let x = x0; x <= x1; x += 1) this.set(x, y, c);
  }

  public vline(x: number, y0: number, y1: number, c: string): void {
    for (let y = y0; y <= y1; y += 1) this.set(x, y, c);
  }
}

export interface HeroArtPath {
  readonly fill: string;
  readonly d: string;
}

/** Greedy rectangle merge (row runs grown downwards) into one path per colour. */
export function encodeHeroArtPaths(g: HeroArtGrid): HeroArtPath[] {
  const used = new Uint8Array(g.w * g.h);
  const byFill = new Map<string, string[]>();
  for (let y = 0; y < g.h; y += 1) {
    let x = 0;
    while (x < g.w) {
      const c = g.get(x, y);
      if (!c || used[y * g.w + x]) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < g.w && !used[y * g.w + x + w] && g.get(x + w, y) === c) w += 1;
      let h = 1;
      for (;;) {
        const ny = y + h;
        if (ny >= g.h) break;
        let ok = true;
        for (let k = 0; k < w; k += 1) {
          if (used[ny * g.w + x + k] || g.get(x + k, ny) !== c) {
            ok = false;
            break;
          }
        }
        if (!ok) break;
        h += 1;
      }
      for (let yy = y; yy < y + h; yy += 1) for (let k = 0; k < w; k += 1) used[yy * g.w + x + k] = 1;
      let list = byFill.get(c);
      if (!list) {
        list = [];
        byFill.set(c, list);
      }
      list.push(`M${x} ${y}h${w}v${h}h-${w}z`);
      x += w;
    }
  }
  return [...byFill].map(([fill, parts]) => ({ fill, d: parts.join('') }));
}

// ----------------------------------------------------------------------------
// Colour + noise helpers (deterministic: the banner is the same on every load)
// ----------------------------------------------------------------------------

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const MIX_CACHE = new Map<string, string>();

function mixHex(a: string, b: string, t: number): string {
  const key = `${a}${b}${t}`;
  const hit = MIX_CACHE.get(key);
  if (hit) return hit;
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  const out = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  const hex = `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  MIX_CACHE.set(key, hex);
  return hex;
}

function heroNoise(x: number, y: number, salt = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
function bayer(x: number, y: number): number {
  return (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/** Ordered-dither a 0..1 ramp position onto a palette. */
function ditherPick(palette: readonly string[], t: number, x: number, y: number): string {
  const f = Math.max(0, Math.min(0.9999, t)) * (palette.length - 1);
  const i = Math.floor(f);
  return palette[Math.min(palette.length - 1, i + (f - i > bayer(x, y) ? 1 : 0))];
}

// ----------------------------------------------------------------------------
// Layout (art pixels)
// ----------------------------------------------------------------------------

interface Terrace {
  readonly x0: number;
  readonly x1: number;
  readonly top: number;
  readonly marble: readonly [string, string, string, string];
  readonly face: readonly [string, string, string];
}

/** 4-step treble road: start line -> league -> domestic cup -> UCL summit. */
const TERRACES: readonly Terrace[] = [
  { x0: -2, x1: 150, top: 176, marble: ['#f1e7d0', '#ddd0b0', '#c7b78f', '#a8966f'], face: ['#7d6a4a', '#66553a', '#4c3e2a'] },
  { x0: 140, x1: 292, top: 152, marble: ['#f6ecd2', '#e4d4a8', '#cdb985', '#ae9764'], face: ['#86703f', '#6e5a31', '#523f22'] },
  { x0: 282, x1: 410, top: 128, marble: ['#fbf1cf', '#ecda9e', '#d6bd76', '#b69a56'], face: ['#957632', '#7a5f26', '#5a451a'] },
  { x0: 398, x1: 562, top: 104, marble: ['#fff6c8', '#f8e07c', '#e9bd45', '#c8952a'], face: ['#a87a1e', '#8a6116', '#63430e'] },
];
const TERRACE_SURFACE = 14;
const TERRACE_FACE = 14;
/** Centre column of the UCL dais on the summit. */
const UCL_CX = 456;

const SKY_RAMP = [
  '#05080f',
  '#060b14',
  '#08101c',
  '#091222',
  '#0b162a',
  '#0d1b31',
  '#0f2039',
  '#122440',
  '#152a49',
  '#183052',
] as const;

// ----------------------------------------------------------------------------
// Painters: back layer (sky, moon, stars, stadium bowl)
// ----------------------------------------------------------------------------

function paintSky(g: HeroArtGrid): void {
  for (let y = 0; y < 132; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      const dx = (x - 448) / 150;
      const dy = (y - 70) / 60;
      const glow = 0.16 * Math.exp(-(dx * dx + dy * dy));
      g.set(x, y, ditherPick(SKY_RAMP, (y / 128) * 0.82 + glow, x, y));
    }
  }
}

function paintMoonAndStars(g: HeroArtGrid): void {
  // crescent moon with a soft dithered halo
  const mx = 34;
  const my = 24;
  for (let y = my - 16; y <= my + 16; y += 1) {
    for (let x = mx - 16; x <= mx + 16; x += 1) {
      const d = Math.hypot(x - mx, y - my);
      const cut = Math.hypot(x - (mx + 5), y - (my - 3));
      if (d <= 9.2 && cut > 8.2) {
        const lit = (x - mx) * -0.6 + (y - my) * -0.5;
        g.set(x, y, lit > 3 ? '#fff7d6' : lit > -2 ? '#fef3c7' : d > 8 ? '#f6c860' : '#fde68a');
      } else if (d > 10 && d <= 14 && cut > 8 && bayer(x, y) < (14 - d) / 10) {
        g.set(x, y, '#18294a');
      }
    }
  }
  // starfield (hash placed, kept out of the summit glare)
  let placed = 0;
  for (let i = 0; i < 400 && placed < 46; i += 1) {
    const x = Math.floor(heroNoise(i, 3, 11) * g.w);
    const y = Math.floor(heroNoise(i, 5, 13) * 62);
    if (Math.hypot(x - mx, y - my) < 18 || (x > 400 && x < 500 && y > 6)) continue;
    const r = heroNoise(i, 7, 17);
    const c = r < 0.45 ? '#94a3b8' : r < 0.75 ? '#e2e8f0' : r < 0.9 ? '#fde68a' : '#bae6fd';
    g.set(x, y, c);
    if (r > 0.93) {
      g.set(x - 1, y, mixHex(c, '#0b162a', 0.5));
      g.set(x + 1, y, mixHex(c, '#0b162a', 0.5));
      g.set(x, y - 1, mixHex(c, '#0b162a', 0.5));
      g.set(x, y + 1, mixHex(c, '#0b162a', 0.5));
    }
    placed += 1;
  }
}

const CROWD_SCARVES = ['#0f8f68', '#2b8fc4', '#c9ced6', '#c58a1c', '#b8354f'] as const;

function paintStadium(g: HeroArtGrid): void {
  const x0 = 92;
  const x1 = 392;
  const cx = (x0 + x1) / 2;
  const half = (x1 - x0) / 2;
  const roofY = (x: number) => Math.round(66 + 7 * ((x - cx) / half) ** 2);
  for (let x = x0; x <= x1; x += 1) {
    const top = roofY(x);
    const edge = Math.min(x - x0, x1 - x);
    if (edge < 0) continue;
    const inset = edge < 6 ? 6 - edge : 0;
    // roof canopy (3 tones) + rim light
    g.set(x, top + inset, '#3a5a86');
    g.set(x, top + 1 + inset, '#26416a');
    for (let y = top + 2 + inset; y <= top + 6; y += 1) g.set(x, y, '#172740');
    g.set(x, top + 7, '#0f1b2f');
    // bowl body
    for (let y = top + 8; y <= 114; y += 1) g.set(x, y, '#0b1526');
    // roof trusses
    if ((x - x0) % 36 === 18) for (let y = top + 2; y <= top + 7; y += 1) g.set(x, y, '#2c4770');
    // floodlit underside glow strip
    if (bayer(x, top + 8) < 0.5) g.set(x, top + 8, '#1d3254');
  }
  // two crowd tiers
  const tiers: readonly (readonly [number, number])[] = [
    [78, 91],
    [95, 104],
  ];
  for (const [ty0, ty1] of tiers) {
    for (let y = ty0; y <= ty1; y += 1) {
      for (let x = x0 + 4; x <= x1 - 4; x += 1) {
        if (y < roofY(x) + 9) continue;
        const row = Math.floor((y - ty0) / 3);
        const sx = x + (row % 2) * 2;
        const head = (y - ty0) % 3 !== 2 && sx % 4 !== 3;
        if (!head) {
          g.set(x, y, '#0e1a2e');
          continue;
        }
        const n = heroNoise(Math.floor(sx / 4), row, ty0);
        if (n < 0.09) {
          g.set(x, y, mixHex(CROWD_SCARVES[Math.floor(n * 55) % CROWD_SCARVES.length], '#132541', 0.45));
        } else if (n > 0.985) {
          g.set(x, y, '#fef9c3');
        } else {
          g.set(x, y, n < 0.5 ? '#1a2d4a' : n < 0.8 ? '#203657' : '#172a45');
        }
      }
    }
    // tier rail light
    g.hline(x0 + 3, x1 - 3, ty1 + 1, '#2a4570');
    g.hline(x0 + 3, x1 - 3, ty1 + 2, '#13223a');
  }
  // aisles
  for (let ax = x0 + 40; ax < x1 - 20; ax += 52) {
    for (let y = 80; y <= 104; y += 1) {
      g.set(ax, y, '#0d182b');
      g.set(ax + 1, y, (y & 1) === 0 ? '#22385a' : '#0d182b');
    }
  }
  // LED perimeter boards
  const led = ['#0f9f74', '#2f9bd6', '#d9951f', '#0f9f74', '#c9ced6', '#2f9bd6'] as const;
  for (let x = x0 + 2; x <= x1 - 2; x += 1) {
    const seg = Math.floor((x - x0) / 22);
    const inSeg = (x - x0) % 22;
    g.set(x, 107, '#0a1220');
    for (let y = 108; y <= 111; y += 1) {
      if (inSeg < 2) {
        g.set(x, y, '#0a1220');
        continue;
      }
      const base = mixHex(led[seg % led.length], '#0b1526', 0.55);
      g.set(x, y, y === 108 ? mixHex(base, '#ffffff', 0.18) : (x + y) % 5 === 0 ? mixHex(base, '#0b1526', 0.35) : base);
    }
    g.set(x, 112, '#08101c');
  }
}

// ----------------------------------------------------------------------------
// Painters: front layer (towers, turf, terraces, trophies, goat, ball)
// ----------------------------------------------------------------------------

interface TowerSpec {
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
  readonly headW: number;
  readonly headH: number;
  readonly lamps: number;
}

const TOWERS: readonly TowerSpec[] = [
  { x: 96, top: 42, bottom: 120, headW: 28, headH: 13, lamps: 4 },
  { x: 230, top: 50, bottom: 100, headW: 20, headH: 7, lamps: 3 },
  { x: 356, top: 40, bottom: 108, headW: 28, headH: 12, lamps: 4 },
  { x: 526, top: 44, bottom: 96, headW: 20, headH: 9, lamps: 3 },
];

function paintTower(g: HeroArtGrid, t: TowerSpec): void {
  // lattice mast: two rails + X bracing
  for (let y = t.top; y <= t.bottom; y += 1) {
    const spread = Math.round(((y - t.top) / (t.bottom - t.top)) * 2);
    const l = t.x - 1 - spread;
    const r = t.x + 2 + spread;
    g.set(l, y, '#243550');
    g.set(r, y, '#1a273c');
    const k = (y - t.top) % 8;
    const bx = l + Math.round(((r - l) * k) / 8);
    const bx2 = r - Math.round(((r - l) * k) / 8);
    g.set(bx, y, '#2c3f5e');
    g.set(bx2, y, '#1e2d46');
  }
  // lamp head: frame + 2 rows of lamps with bright cores
  const hx = t.x - Math.floor(t.headW / 2) + 1;
  const hy = t.top - t.headH;
  g.rect(hx, hy, t.headW, t.headH, '#26354d');
  g.rect(hx + 1, hy + 1, t.headW - 2, t.headH - 2, '#0f172a');
  const cell = Math.floor((t.headW - 2) / t.lamps);
  const rows = t.headH >= 11 ? 2 : 1;
  const lampH = Math.max(3, Math.floor((t.headH - 2 - (rows - 1)) / rows));
  for (let r = 0; r < rows; r += 1) {
    for (let i = 0; i < t.lamps; i += 1) {
      const lx = hx + 2 + i * cell;
      const ly = hy + 2 + r * (lampH + 1);
      g.rect(lx, ly, cell - 2, lampH - 1, '#fde68a');
      g.rect(lx + 1, ly, Math.max(1, cell - 4), Math.max(1, lampH - 2), '#fef9c3');
      g.set(lx + 1, ly, '#ffffff');
    }
  }
  g.hline(hx, hx + t.headW - 1, hy, '#3b5275');
}

const HILLS: readonly { x0: number; x1: number; y: number; base: string; ridge: string }[] = [
  { x0: 0, x1: 137, y: 118, base: '#0c3425', ridge: '#1a6c4e' },
  { x0: 136, x1: 269, y: 110, base: '#0d3929', ridge: '#1d7454' },
  { x0: 268, x1: 389, y: 100, base: '#0f412f', ridge: '#21805d' },
  { x0: 388, x1: 559, y: 84, base: '#114a35', ridge: '#28946c' },
];

const TURF_COLUMN_TONES: (readonly [string, string] | undefined)[] = [];

function turfTone(x: number, y: number): string {
  const band = Math.floor(x / 48);
  const light = band % 2 === 0;
  let tones = TURF_COLUMN_TONES[x];
  if (!tones) {
    const warm = Math.round(Math.min(1, Math.max(0, (x - 120) / 420)) * 16) / 16;
    tones = [mixHex('#0f4130', '#145a41', warm), mixHex('#14533c', '#1b6b4e', warm)];
    TURF_COLUMN_TONES[x] = tones;
  }
  const [dark, lit] = tones;
  // zig-zag mow seam
  const seam = x % 48;
  if (seam < 2 && ((y >> 1) + seam) % 2 === 0) return light ? dark : lit;
  return light ? lit : dark;
}

/** Slab underside (art row) of the highest terrace standing over column `x`. */
function terraceFootAt(x: number): number {
  let foot = HERO_ART_H;
  for (const t of TERRACES) {
    if (x >= t.x0 && x <= t.x1) foot = Math.min(foot, t.top + TERRACE_SURFACE + TERRACE_FACE);
  }
  return foot;
}

const LAWN_TOP = 200;

function paintTurf(g: HeroArtGrid): void {
  // distant pitch hills behind the road
  for (const h of HILLS) {
    for (let x = h.x0; x <= h.x1; x += 1) {
      const wob = Math.round(Math.sin(x * 0.07) * 1.4);
      const top = h.y + wob;
      g.set(x, top, h.ridge);
      g.set(x, top + 1, (x & 1) === 0 ? h.ridge : h.base);
      for (let y = top + 2; y < LAWN_TOP; y += 1) {
        const t = (y - top) / 40;
        g.set(x, y, t < 0.12 ? mixHex(h.base, h.ridge, 0.28) : bayer(x, y) < Math.min(0.8, t) * 0.6 ? mixHex(h.base, '#041a12', 0.35) : h.base);
      }
    }
  }
  // terraced embankment under each slab: lit shoulder -> mowed stripes -> shaded toe
  for (let x = 0; x < g.w; x += 1) {
    const foot = terraceFootAt(x) - 2;
    for (let y = foot; y < LAWN_TOP; y += 1) {
      const k = y - foot;
      let c = mixHex(turfTone(x, y), '#06261a', 0.22);
      if (k < 2) c = mixHex(c, '#3fbf8a', 0.34);
      else if (k < 4) c = mixHex(c, '#3fbf8a', 0.14);
      else {
        const t = (y - foot) / Math.max(1, LAWN_TOP - foot);
        if (bayer(x, y) < 0.15 + t * 0.75) c = mixHex(c, '#041a12', 0.32);
      }
      if (heroNoise(x, y, 29) < 0.008) c = mixHex(c, '#3fbf8a', 0.3);
      g.set(x, y, c);
    }
  }
  // front lawn strip + faint chalk touchline
  for (let y = LAWN_TOP; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      let c = mixHex(turfTone(x, y), '#1f7a57', 0.22);
      if (y === LAWN_TOP) c = '#0a3324';
      else if (y === LAWN_TOP + 1 && bayer(x, y) < 0.5) c = '#0d3b2a';
      else if (y === 206) c = mixHex(c, '#a7f3d0', 0.3);
      else if (heroNoise(x, y, 31) < 0.01) c = mixHex(c, '#3fbf8a', 0.35);
      g.set(x, y, c);
    }
  }
  for (let i = 0; i < 30; i += 1) {
    const x = Math.floor(heroNoise(i, 1, 41) * (g.w - 4)) + 2;
    const y = i < 12 ? LAWN_TOP + 4 + Math.floor(heroNoise(i, 2, 43) * 10) : terraceFootAt(x) + 6 + Math.floor(heroNoise(i, 2, 43) * 30);
    if (y >= g.h - 1 || (y < LAWN_TOP && y >= LAWN_TOP - 2)) continue;
    g.set(x, y, '#2fae7a');
    g.set(x + 1, y - 1, '#3fc98f');
    g.set(x + 2, y, '#22865f');
  }
}

function paintTerrace(g: HeroArtGrid, t: Terrace, index: number): void {
  const [mHi, mBase, mSh, mDeep] = t.marble;
  const [fBase, fSh, fDeep] = t.face;
  const sTop = t.top;
  const fTop = t.top + TERRACE_SURFACE;
  const bottom = fTop + TERRACE_FACE - 1;
  // cast shadow on the turf below
  for (let y = bottom + 1; y <= bottom + 5; y += 1) {
    for (let x = t.x0 + 2; x <= t.x1 + 3; x += 1) {
      const c = g.get(x, y);
      if (!c) continue;
      const k = y - bottom;
      if (k <= 2 || bayer(x, y) < (6 - k) / 5) g.set(x, y, mixHex(c, '#041a12', 0.55));
    }
  }
  // top surface: back edge shade -> polished marble -> lit front lip
  for (let y = sTop; y < fTop; y += 1) {
    const depth = (y - sTop) / (TERRACE_SURFACE - 1);
    for (let x = t.x0; x <= t.x1; x += 1) {
      let c = ditherPick([mDeep, mSh, mBase, mBase, mHi], 0.25 + depth * 0.7, x, y);
      // marble veins
      const v = Math.sin(x * 0.11 + y * 0.9 + index * 2.1) + Math.sin(x * 0.037 - y * 0.4);
      if (v > 1.72 && y > sTop + 1) c = mixHex(c, mDeep, 0.35);
      g.set(x, y, c);
    }
  }
  g.hline(t.x0, t.x1, sTop, mixHex(mDeep, '#3a2c18', 0.25));
  // gold inlay runner (the "road")
  for (let x = t.x0 + 6; x <= t.x1 - 6; x += 1) {
    g.set(x, sTop + 5, index === 3 ? '#fff1a8' : '#e9c46a');
    g.set(x, sTop + 6, index === 3 ? '#f5c542' : '#c9973a');
    if ((x - t.x0) % 18 === 9) {
      g.set(x, sTop + 4, '#fff7d6');
    }
  }
  g.hline(t.x0, t.x1, fTop - 1, mHi);
  // front riser: gold trim, marble blocks, base shadow
  for (let y = fTop; y <= bottom; y += 1) {
    for (let x = t.x0; x <= t.x1; x += 1) {
      let c = fBase;
      const ry = y - fTop;
      if (ry === 0) c = index === 3 ? '#fde68a' : '#e2b453';
      else if (ry === 1) c = index === 3 ? '#d99a1e' : '#a87a2c';
      else {
        const blockRow = ry < 7 ? 0 : 1;
        const off = blockRow === 0 ? 0 : 8;
        const bx = (x - t.x0 + off) % 16;
        if (ry === 6 || ry === bottom - fTop) c = fDeep;
        else if (bx === 0) c = fSh;
        else if (bx === 1 || ry === 2 || ry === 7) c = mixHex(fBase, '#fff1c4', 0.18);
        else if (heroNoise(x, y, 51 + index) < 0.06) c = mixHex(fBase, fSh, 0.6);
      }
      g.set(x, y, c);
    }
  }
  // side face shading at the right end (3D slab)
  for (let y = sTop; y <= bottom; y += 1) {
    for (let k = 0; k < 3; k += 1) {
      const x = t.x1 - k;
      const c = g.get(x, y);
      if (c) g.set(x, y, mixHex(c, '#1a1208', k === 0 ? 0.5 : 0.28));
    }
  }
  // turf blades overlapping the riser foot
  for (let x = t.x0; x <= t.x1; x += 1) {
    const n = heroNoise(x, index, 61);
    if (n < 0.22) g.set(x, bottom, n < 0.1 ? '#22865f' : '#1b6b4e');
    if (n < 0.06) g.set(x, bottom - 1, '#2fae7a');
  }
}

/** Little marble stairs (3 treads) + gold handrail climbing to the next terrace. */
function paintConnectingStairs(g: HeroArtGrid, lower: Terrace, upper: Terrace): void {
  const rise = lower.top - upper.top;
  const tread = 7;
  const steps = 3;
  const stepRise = Math.round(rise / steps);
  const baseX = upper.x0 - steps * tread;
  const floorY = lower.top + 7;
  for (let k = 0; k < steps; k += 1) {
    const sx0 = baseX + k * tread;
    const sx1 = upper.x0 + 2;
    const topY = k === steps - 1 ? upper.top : lower.top - stepRise * (k + 1) + 4;
    for (let y = topY; y <= floorY; y += 1) {
      for (let x = sx0; x <= sx1; x += 1) {
        let c = upper.face[0];
        if (y === topY) c = upper.marble[0];
        else if (y === topY + 1) c = upper.marble[1];
        else if (y === topY + 2) c = '#e2b453';
        else if (x === sx0) c = upper.face[1];
        else if (y === floorY) c = upper.face[2];
        g.set(x, y, c);
      }
    }
  }
  // handrail: posts + rail along the step noses
  const railY = (x: number) => Math.round(floorY - 10 - ((x - baseX) / (steps * tread)) * (floorY - upper.top));
  for (let x = baseX; x <= upper.x0 + 2; x += 1) {
    const y = railY(x) - 6;
    g.set(x, y, '#fde68a');
    g.set(x, y + 1, '#b7791f');
    if ((x - baseX) % 7 === 0) {
      for (let yy = y + 2; yy <= y + 6; yy += 1) g.set(x, yy, yy === y + 2 ? '#f5c542' : '#a16207');
    }
  }
  g.rect(upper.x0 + 2, railY(upper.x0 + 2) - 8, 2, 3, '#fff1a8');
}

/** Low gold balustrade along the back edge of a terrace (between `x0` and `x1`). */
function paintBalustrade(g: HeroArtGrid, x0: number, x1: number, baseY: number): void {
  for (let x = x0; x <= x1; x += 1) {
    g.set(x, baseY - 7, '#fde68a');
    g.set(x, baseY - 6, '#b7791f');
    if ((x - x0) % 8 === 0) {
      for (let y = baseY - 5; y <= baseY; y += 1) {
        g.set(x, y, y === baseY - 5 ? '#f5c542' : '#d39b2a');
        g.set(x + 1, y, y === baseY ? '#7c4a0b' : '#9a6510');
      }
    }
  }
}

/** Scale2x (EPX) upscale of a 1x pixel sprite onto the 2x grid: smooth diagonals, no new colours. */
function blitScale2x(
  g: HeroArtGrid,
  data: ReturnType<typeof getPixelTrophyRects>,
  ox: number,
  oy: number,
): void {
  const src: (string | null)[] = Array.from({ length: data.cols * data.rows }, () => null);
  for (const r of data.rects) for (let k = 0; k < r.w; k += 1) src[r.y * data.cols + r.x + k] = r.fill;
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= data.cols || y >= data.rows ? null : src[y * data.cols + x];
  for (let y = 0; y < data.rows; y += 1) {
    for (let x = 0; x < data.cols; x += 1) {
      const p = at(x, y);
      const a = at(x, y - 1);
      const b = at(x + 1, y);
      const c = at(x - 1, y);
      const d = at(x, y + 1);
      const e0 = c === a && c !== d && a !== b ? a : p;
      const e1 = a === b && a !== c && b !== d ? b : p;
      const e2 = d === c && d !== b && c !== a ? c : p;
      const e3 = b === d && b !== a && d !== c ? d : p;
      if (e0) g.set(ox + x * 2, oy + y * 2, e0);
      if (e1) g.set(ox + x * 2 + 1, oy + y * 2, e1);
      if (e2) g.set(ox + x * 2, oy + y * 2 + 1, e2);
      if (e3) g.set(ox + x * 2 + 1, oy + y * 2 + 1, e3);
    }
  }
}

function paintPlinth(g: HeroArtGrid, cx: number, groundY: number, inlay: string, inlayHi: string): number {
  // contact shadow
  for (let x = cx - 24; x <= cx + 24; x += 1) {
    const c = g.get(x, groundY + 1);
    if (c && bayer(x, groundY) < 0.75) g.set(x, groundY + 1, mixHex(c, '#2b1f0e', 0.45));
  }
  // base block
  g.rect(cx - 21, groundY - 7, 42, 8, OUTLINE);
  g.rect(cx - 20, groundY - 6, 40, 6, '#334155');
  g.rect(cx + 12, groundY - 6, 8, 6, '#1e293b');
  g.hline(cx - 20, cx + 19, groundY - 6, '#64748b');
  g.rect(cx - 12, groundY - 4, 24, 2, inlay);
  g.hline(cx - 11, cx + 6, groundY - 4, inlayHi);
  // upper block
  g.rect(cx - 16, groundY - 13, 32, 7, OUTLINE);
  g.rect(cx - 15, groundY - 12, 30, 5, '#475569');
  g.rect(cx + 9, groundY - 12, 6, 5, '#334155');
  g.hline(cx - 15, cx + 14, groundY - 12, '#cbd5e1');
  g.hline(cx - 15, cx + 14, groundY - 11, '#94a3b8');
  return groundY - 13;
}

function paintUclDais(g: HeroArtGrid, cx: number, groundY: number): number {
  for (let x = cx - 52; x <= cx + 52; x += 1) {
    const c = g.get(x, groundY + 1);
    if (c && bayer(x, groundY) < 0.8) g.set(x, groundY + 1, mixHex(c, '#3a2606', 0.45));
  }
  // tier 1: obsidian base with fluted columns
  g.rect(cx - 49, groundY - 9, 98, 10, OUTLINE);
  g.rect(cx - 48, groundY - 8, 96, 8, '#1e293b');
  g.rect(cx + 30, groundY - 8, 18, 8, '#0f172a');
  for (let fx = cx - 42; fx <= cx + 42; fx += 8) {
    if (Math.abs(fx - cx) < 18) continue;
    g.vline(fx, groundY - 7, groundY - 1, '#475569');
    g.vline(fx + 1, groundY - 7, groundY - 1, '#0f172a');
  }
  g.hline(cx - 48, cx + 47, groundY - 8, '#475569');
  // champions plaque
  g.rect(cx - 17, groundY - 8, 34, 8, '#92400e');
  g.rect(cx - 15, groundY - 7, 30, 6, '#0c1b33');
  g.hline(cx - 15, cx + 14, groundY - 7, '#fde047');
  g.hline(cx - 15, cx + 14, groundY - 2, '#f59e0b');
  g.rect(cx - 2, groundY - 5, 4, 2, '#7dd3fc');
  g.set(cx - 1, groundY - 5, '#e0f2fe');
  for (const sx of [-9, -6, 6, 9]) g.set(cx + sx, groundY - 4, '#fef08a');
  // tier 2: slate plinth with gold trim
  g.rect(cx - 41, groundY - 16, 82, 8, OUTLINE);
  g.rect(cx - 40, groundY - 15, 80, 6, '#334155');
  g.rect(cx + 26, groundY - 15, 14, 6, '#1e293b');
  g.hline(cx - 40, cx + 39, groundY - 15, '#64748b');
  g.hline(cx - 40, cx + 39, groundY - 10, '#b45309');
  // tier 3: burnished gold cornice
  g.rect(cx - 35, groundY - 21, 70, 6, OUTLINE);
  g.rect(cx - 34, groundY - 20, 68, 4, '#f59e0b');
  g.rect(cx + 22, groundY - 20, 12, 4, '#b45309');
  g.hline(cx - 34, cx + 33, groundY - 20, '#fef08a');
  g.hline(cx - 34, cx + 21, groundY - 19, '#fde047');
  // flanking ceremonial pillars with flame caps
  for (const px of [cx - 52, cx + 42]) {
    g.rect(px, groundY - 20, 10, 21, OUTLINE);
    g.rect(px + 1, groundY - 19, 8, 19, '#334155');
    g.rect(px + 6, groundY - 19, 3, 19, '#1e293b');
    g.vline(px + 2, groundY - 18, groundY - 1, '#64748b');
    g.rect(px - 1, groundY - 23, 12, 4, '#b45309');
    g.hline(px, px + 9, groundY - 23, '#fde047');
    g.rect(px + 3, groundY - 28, 4, 5, '#f59e0b');
    g.rect(px + 4, groundY - 30, 2, 4, '#fde68a');
    g.set(px + 4, groundY - 31, '#fff7d6');
  }
  return groundY - 21;
}

function paintLaurelAndCrown(g: HeroArtGrid, cx: number, topY: number): void {
  // laurel arch: leaf pairs along an arc around the Big Ears
  for (let i = 0; i < 8; i += 1) {
    const a = Math.PI * (0.14 + i * 0.042);
    const dx = Math.round(Math.cos(a) * 40);
    const ly = Math.round(topY + 50 - Math.sin(a) * 42);
    const leaf = i % 2 === 0 ? '#fbbf24' : '#d97706';
    for (const side of [-1, 1] as const) {
      const lx = cx + side * dx;
      g.rect(lx - 1, ly, 2, 3, leaf);
      g.set(lx + side * 2, ly + 1, '#f59e0b');
      g.set(lx + side * 3, ly, '#fde68a');
    }
  }
  // crown star above the trophy
  const sy = topY - 4;
  g.rect(cx - 1, sy - 6, 2, 13, '#fde047');
  g.rect(cx - 6, sy - 1, 13, 2, '#fde047');
  g.rect(cx - 3, sy - 3, 6, 6, '#fde047');
  g.rect(cx - 1, sy - 1, 2, 2, '#ffffff');
  g.set(cx - 2, sy - 2, '#fff7d6');
}

/** The summit GOAT: chubby wool cloud body, golden curled horns, big friendly eye, champion medal. */
function paintGoat(g: HeroArtGrid, ox: number, groundY: number): void {
  const W = 44;
  const H = 32;
  const m: (string | null)[] = Array.from({ length: W * H }, () => null);
  const put = (x: number, y: number, c: string) => {
    if (x >= 0 && y >= 0 && x < W && y < H) m[y * W + x] = c;
  };
  const ellipse = (cx: number, cy: number, rx: number, ry: number, tone: (x: number, y: number) => string) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1) put(x, y, tone(x, y));
      }
    }
  };
  const wool = (x: number, y: number) => {
    if (y <= 11) return '#ffffff';
    if (y >= 22 || x >= 39) return '#cbd5e1';
    if (y >= 20) return heroNoise(x, y, 81) < 0.5 ? '#e2e8f0' : '#cbd5e1';
    return heroNoise(x, y, 83) < 0.1 ? '#e2e8f0' : '#f8fafc';
  };
  // stubby legs with dark hooves (behind the wool)
  for (const lx of [16, 22, 30, 36]) {
    for (let y = 21; y <= 28; y += 1) {
      for (let x = lx; x <= lx + 2; x += 1) put(x, y, y >= 27 ? '#334155' : lx >= 30 ? '#cbd5e1' : '#f1f5f9');
    }
  }
  // wool cloud body + bumps
  ellipse(28, 17, 13, 6.6, wool);
  for (const bx of [18, 23, 28, 33, 38]) ellipse(bx, 11.5, 3, 2.6, wool);
  ellipse(40.5, 16, 2.2, 3.2, wool);
  // tail tuft
  ellipse(42, 11, 1.6, 2, () => '#ffffff');
  // floppy ear (behind the head)
  ellipse(14.5, 13, 3.2, 1.8, (x) => (x > 15 ? '#cbd5e1' : '#e2e8f0'));
  // head + snout
  ellipse(9, 14.5, 7.2, 6.6, (x, y) => (y <= 10 ? '#ffffff' : x >= 14 ? '#e2e8f0' : '#f8fafc'));
  ellipse(5.5, 18.5, 5, 3.6, (_x, y) => (y >= 21 ? '#e2e8f0' : '#f8fafc'));
  // golden curled horns sweeping back
  const horn: readonly (readonly [number, number])[] = [
    [8, 8],
    [9, 7],
    [9, 6],
    [10, 5],
    [11, 4],
    [12, 4],
    [13, 5],
  ];
  horn.forEach(([x, y], i) => {
    put(x, y, i < 3 ? '#f59e0b' : '#fbbf24');
    put(x + 1, y, i < 5 ? '#fde68a' : '#d97706');
  });
  put(14, 6, '#b45309');
  // big friendly eye: dark iris, white catchlight, soft lower gleam
  for (let y = 12; y <= 15; y += 1) for (let x = 5; x <= 8; x += 1) put(x, y, '#0f172a');
  put(5, 12, '#1e293b');
  put(8, 15, '#1e293b');
  put(6, 13, '#ffffff');
  put(7, 13, '#ffffff');
  put(6, 12, '#e2e8f0');
  put(7, 15, '#475569');
  // blush, pink nose, little smile
  put(10, 17, '#f9a8d4');
  put(11, 17, '#f9a8d4');
  put(1, 18, '#fb7185');
  put(1, 17, '#fda4af');
  put(3, 20, '#64748b');
  put(4, 21, '#64748b');
  put(5, 21, '#64748b');
  // goatee
  for (let y = 22; y <= 24; y += 1) put(6, y, y === 24 ? '#cbd5e1' : '#f1f5f9');
  put(7, 22, '#e2e8f0');
  put(7, 23, '#e2e8f0');
  // champion collar + gold medal
  for (let y = 18; y <= 20; y += 1) put(14, y, '#2563eb');
  put(15, 19, '#1d4ed8');
  put(14, 21, '#fde047');
  put(15, 21, '#f59e0b');
  put(14, 22, '#f59e0b');
  put(15, 22, '#b45309');
  // outline pass + blit
  const filled = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] !== null;
  const top = groundY - 28;
  for (let x = ox + 2; x <= ox + 44; x += 1) {
    const c = g.get(x, groundY + 1);
    if (c && bayer(x, groundY) < 0.8) g.set(x, groundY + 1, mixHex(c, '#3a2606', 0.5));
  }
  for (let y = -1; y <= H; y += 1) {
    for (let x = -1; x <= W; x += 1) {
      if (filled(x, y)) {
        g.set(ox + x, top + y, m[y * W + x] as string);
      } else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) {
        g.set(ox + x, top + y, OUTLINE);
      }
    }
  }
}

function paintBall(g: HeroArtGrid, ox: number, oy: number): void {
  const rows: readonly string[] = [
    '....oooooo....',
    '..oowwwhwwoo..',
    '.owwwhhwwkwwo.',
    '.owwhwwwkkkwo.',
    'owwwwwwwwkwwso',
    'owkwwwwwwwwwso',
    'okkkwwwwwwwsso',
    'owkwwwkkwwwsso',
    'owwwwkkkkwssso',
    '.owwwwkkwwsso.',
    '.oswwwwwwssso.',
    '..oossssssoo..',
    '....oooooo....',
  ];
  for (let x = ox + 1; x <= ox + 13; x += 1) {
    const c = g.get(x, oy + 13);
    if (c) g.set(x, oy + 13, mixHex(c, '#2b1f0e', 0.5));
  }
  const pal: Record<string, string> = { o: '#0f172a', w: '#f8fafc', h: '#ffffff', k: '#1e293b', s: '#94a3b8' };
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const c = pal[row[x]];
      if (c) g.set(ox + x, oy + y, c);
    }
  });
}

interface HeroBackdropGrids {
  readonly back: HeroArtGrid;
  readonly front: HeroArtGrid;
}

let BACKDROP_GRIDS: HeroBackdropGrids | null = null;

/** The static diorama (everything but the user's flag and manager), painted once per session. */
function getHeroBackdropGrids(): HeroBackdropGrids {
  if (BACKDROP_GRIDS) return BACKDROP_GRIDS;
  const back = new HeroArtGrid(HERO_ART_W, HERO_ART_H);
  paintSky(back);
  paintMoonAndStars(back);
  paintStadium(back);

  const front = new HeroArtGrid(HERO_ART_W, HERO_ART_H);
  for (const t of TOWERS) paintTower(front, t);
  paintTurf(front);
  // balustrades sit on the back edge of the upper terraces
  paintBalustrade(front, TERRACES[1].x0 + 16, TERRACES[1].x1 - 8, TERRACES[1].top);
  paintBalustrade(front, TERRACES[2].x0 + 16, TERRACES[2].x1 - 8, TERRACES[2].top);
  paintBalustrade(front, TERRACES[3].x0 + 18, TERRACES[3].x1 - 4, TERRACES[3].top);
  TERRACES.forEach((t, i) => paintTerrace(front, t, i));
  for (let i = 0; i < TERRACES.length - 1; i += 1) paintConnectingStairs(front, TERRACES[i], TERRACES[i + 1]);

  // milestone 2: league trophy; milestone 3: domestic cup; summit: UCL Big Ears
  const leagueTop = paintPlinth(front, 214, TERRACES[1].top + 10, '#10b981', '#6ee7b7');
  blitScale2x(front, EPL_TROPHY, 214 - 24, leagueTop - 56);
  const cupTop = paintPlinth(front, 346, TERRACES[2].top + 10, '#f43f5e', '#fda4af');
  blitScale2x(front, CUP_TROPHY, 346 - 24, cupTop - 56);
  const uclTop = paintUclDais(front, UCL_CX, TERRACES[3].top + 10);
  paintLaurelAndCrown(front, UCL_CX, uclTop - 56);
  blitScale2x(front, UCL_TROPHY, UCL_CX - 24, uclTop - 56);
  paintGoat(front, 512, TERRACES[3].top + 10);
  paintBall(front, 98, TERRACES[0].top - 2);

  BACKDROP_GRIDS = { back, front };
  return BACKDROP_GRIDS;
}

/**
 * A grid as a PNG data URL (browser): one `<image>` instead of tens of thousands of path runs.
 * Returns null without a usable canvas (SSR, tests), where the caller falls back to paths.
 */
function heroGridToDataUrl(g: HeroArtGrid): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = g.w;
    canvas.height = g.h;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.createImageData !== 'function' || typeof canvas.toDataURL !== 'function') return null;
    const img = ctx.createImageData(g.w, g.h);
    const rgb = new Map<string, [number, number, number]>();
    for (let y = 0; y < g.h; y += 1) {
      for (let x = 0; x < g.w; x += 1) {
        const c = g.get(x, y);
        if (!c) continue;
        let v = rgb.get(c);
        if (!v) {
          v = hexRgb(c);
          rgb.set(c, v);
        }
        const i = (y * g.w + x) * 4;
        img.data[i] = v[0];
        img.data[i + 1] = v[1];
        img.data[i + 2] = v[2];
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;
    return url.startsWith('data:image/png') ? url : null;
  } catch {
    return null;
  }
}

export interface HeroBackdropLayer {
  readonly url: string | null;
  readonly paths: readonly HeroArtPath[];
}

let BACKDROP_LAYERS: { back: HeroBackdropLayer; front: HeroBackdropLayer } | null = null;

export function getHeroBackdropLayers(): { back: HeroBackdropLayer; front: HeroBackdropLayer } {
  if (BACKDROP_LAYERS) return BACKDROP_LAYERS;
  const grids = getHeroBackdropGrids();
  const layer = (g: HeroArtGrid): HeroBackdropLayer => {
    const url = heroGridToDataUrl(g);
    return { url, paths: url ? [] : encodeHeroArtPaths(g) };
  };
  BACKDROP_LAYERS = { back: layer(grids.back), front: layer(grids.front) };
  return BACKDROP_LAYERS;
}

function HeroBackdropLayerView({ layer, id }: { layer: HeroBackdropLayer; id: string }) {
  if (layer.url) {
    return (
      <image
        href={layer.url}
        x="0"
        y="0"
        width="280"
        height="108"
        preserveAspectRatio="none"
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  return (
    <g transform="scale(0.5)">
      {layer.paths.map((p) => (
        <path key={`${id}-${p.fill}`} d={p.d} fill={p.fill} />
      ))}
    </g>
  );
}

// ----------------------------------------------------------------------------
// Club flag (user colours + jersey pattern) on the 2x grid
// ----------------------------------------------------------------------------

const FLAG_W = 30;
const FLAG_H = 22;

function flagPatternHit(pattern: JerseyPattern, u: number, v: number): boolean | 'soft' {
  switch (pattern) {
    case 'stripes':
      return u % 8 >= 4;
    case 'hoops':
      return v % 8 >= 4;
    case 'half':
      return u >= FLAG_W / 2;
    case 'sash':
      return Math.abs(u - v * 1.2 - 2) <= 3;
    case 'pinstripes':
      return u % 5 === 2;
    case 'chevron':
      return Math.abs(v - (8 - Math.abs(u - FLAG_W / 2) * 0.45)) <= 2;
    case 'quarters':
      return u >= FLAG_W / 2 !== v >= FLAG_H / 2;
    case 'center_band':
      return Math.abs(u - FLAG_W / 2) <= 3;
    case 'chest_band':
      return Math.abs(v - FLAG_H / 2) <= 2;
    case 'checkered':
      return (Math.floor(u / 5) + Math.floor(v / 5)) % 2 === 1;
    case 'gradient':
      return v >= FLAG_H * 0.62 ? true : v >= FLAG_H * 0.38 ? 'soft' : false;
    case 'solid':
    default:
      return Math.abs(v - FLAG_H / 2) <= 1 || Math.abs(u - FLAG_W / 2 + 2) <= 1;
  }
}

function buildFlagPaths(primary: string, secondary: string, pattern: JerseyPattern): HeroArtPath[] {
  const g = new HeroArtGrid(48, 92);
  // pole + finial (pole x 3..6, from y 6 down to 90)
  g.rect(3, 6, 5, 85, OUTLINE);
  g.vline(4, 7, 89, '#f8fafc');
  g.vline(5, 7, 89, '#cbd5e1');
  g.vline(6, 7, 89, '#94a3b8');
  g.rect(2, 1, 7, 6, OUTLINE);
  g.rect(3, 2, 5, 4, '#f59e0b');
  g.rect(3, 2, 3, 2, '#fde68a');
  g.set(4, 2, '#ffffff');
  // waving banner
  const shade = mixHex(primary, '#0b0d14', 0.32);
  const secShade = mixHex(secondary, '#0b0d14', 0.28);
  for (let u = 0; u < FLAG_W; u += 1) {
    const wave = Math.round(Math.sin(u * 0.33) * 1.6);
    const x = 8 + u;
    const top = 9 + wave;
    const fold = Math.cos(u * 0.33) < -0.55;
    g.set(x, top - 1, OUTLINE);
    g.set(x, top + FLAG_H, OUTLINE);
    for (let v = 0; v < FLAG_H; v += 1) {
      const hit = flagPatternHit(pattern, u, v);
      let c = hit === true ? secondary : hit === 'soft' ? ((u + v) % 2 === 0 ? secondary : primary) : primary;
      if (fold) c = hit === true ? secShade : shade;
      if (v === 0) c = mixHex(c, '#ffffff', 0.25);
      if (v === FLAG_H - 1) c = mixHex(c, '#000000', 0.25);
      g.set(x, top + v, c);
    }
  }
  const endWave = Math.round(Math.sin(FLAG_W * 0.33) * 1.6);
  g.vline(8 + FLAG_W, 9 + endWave, 9 + endWave + FLAG_H - 1, OUTLINE);
  return encodeHeroArtPaths(g);
}

// ----------------------------------------------------------------------------
// Component
// ----------------------------------------------------------------------------

/**
 * High-density 16-bit diorama of the "Road To Treble" (viewBox 280x108, art at 2x): night stadium
 * (tiered crowd, LED boards, lattice floodlights, starry sky), the user's club flag and head
 * coach (`getManagerAvatarHiResRects`), a 4-step marble-gold road with stairs, railings and turf edges, the league / domestic
 * cup / UCL Big Ears trophies on their plinths, and the summit GOAT (고트).
 */
export function RoadToTrebleHeroSvg({
  managerAvatar,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  clubPattern = 'sash',
  className = '',
}: RoadToTrebleHeroSvgProps) {
  const uid = useId().replace(/:/g, '');
  const summitHaloId = `rtt-summit-halo-${uid}`;
  const beamGoldId = `rtt-beam-gold-${uid}`;
  const beamSkyId = `rtt-beam-sky-${uid}`;
  const beamSoftId = `rtt-beam-soft-${uid}`;

  const backdrop = getHeroBackdropLayers();

  const guardedKit = guardClubKitContrast(clubPrimaryColor, clubSecondaryColor);
  const flagPaths = useMemo(
    () => buildFlagPaths(guardedKit.primary, guardedKit.trim, clubPattern),
    [guardedKit.primary, guardedKit.trim, clubPattern],
  );

  const managerPaths = useMemo(() => {
    const art = getManagerAvatarHiResRects({
      avatar: managerAvatar,
      clubPrimaryColor,
      clubSecondaryColor,
      crop: 'full',
    });
    const byFill = new Map<string, string[]>();
    for (const r of art.rects) {
      let list = byFill.get(r.fill);
      if (!list) {
        list = [];
        byFill.set(r.fill, list);
      }
      list.push(`M${r.x} ${r.y}h${r.w}v1h-${r.w}z`);
    }
    return [...byFill].map(([fill, parts]) => ({ fill, d: parts.join('') }));
  }, [managerAvatar, clubPrimaryColor, clubSecondaryColor]);

  const startTop = TERRACES[0].top;

  return (
    <svg
      viewBox="0 0 280 108"
      role="img"
      aria-label="감독이 리그, 자국 컵, 챔피언스리그 트로피가 놓인 계단 앞에 선 그림"
      shapeRendering="crispEdges"
      className={`pixel-crisp block w-full h-auto select-none ${className}`}
    >
      <defs>
        <radialGradient id={summitHaloId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.22" />
          <stop offset="42%" stopColor="#38bdf8" stopOpacity="0.1" />
          <stop offset="72%" stopColor="#f59e0b" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#091222" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={beamGoldId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.15" />
          <stop offset="65%" stopColor="#fde68a" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={beamSkyId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.13" />
          <stop offset="70%" stopColor="#7dd3fc" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={beamSoftId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#fef9c3" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* 1. Sky, moon, stars and the stadium bowl (2x art grid) */}
      <HeroBackdropLayerView layer={backdrop.back} id="b" />

      {/* 2. Floodlight beams + summit halo (soft light over the bowl) */}
      <g className="hero-spotlight-breath" shapeRendering="auto">
        <circle cx="228" cy="30" r="40" fill={`url(#${summitHaloId})`} />
        <polygon points="43,21 55,21 112,76 70,80" fill={`url(#${beamSoftId})`} />
        <polygon points="173,20 184,20 178,64 140,64" fill={`url(#${beamSoftId})`} />
        <polygon points="179,20 188,20 250,52 202,52" fill={`url(#${beamGoldId})`} />
        <polygon points="212,0 244,0 254,50 202,50" fill={`url(#${beamGoldId})`} opacity="0.55" />
        <polygon points="258,20 268,20 256,52 210,50" fill={`url(#${beamSkyId})`} />
      </g>

      {/* 3. Towers, turf, 4-step marble-gold road, trophies (EPL_TROPHY / CUP_TROPHY / UCL_TROPHY), GOAT, ball */}
      <HeroBackdropLayerView layer={backdrop.front} id="f" />

      {/* 4. Club flag in the user's colours + pattern, then the head coach */}
      <g transform={`scale(0.5) translate(4 ${startTop - 86})`}>
        {flagPaths.map((p) => (
          <path key={`flag-${p.fill}`} d={p.d} fill={p.fill} />
        ))}
      </g>
      <g transform="scale(0.5)">
        <rect x="46" y={startTop + 7} width="32" height="2" fill="#5e4b31" opacity="0.45" />
        <rect x="50" y={startTop + 8} width="24" height="2" fill="#3d301e" opacity="0.4" />
      </g>
      <g transform={`scale(0.5) translate(${62 - MANAGER_AVATAR_CENTER_X * MANAGER_RIG_DOT} ${startTop + 11 - MANAGER_AVATAR_FOOT_Y * MANAGER_RIG_DOT}) scale(${MANAGER_RIG_DOT})`}>
        {managerPaths.map((p) => (
          <path key={`mgr-${p.fill}`} d={p.d} fill={p.fill} />
        ))}
      </g>

      {/* 5. Restrained twinkles: Big Ears crown, plinth glints, GOAT */}
      <g transform="scale(0.5)">
        <g className="hero-pixel-twinkle">
          <rect x="416" y="24" width="2" height="10" fill="#fef08a" />
          <rect x="412" y="28" width="10" height="2" fill="#fef08a" />
          <rect x="416" y="28" width="2" height="2" fill="#ffffff" />
        </g>
        <g className="hero-pixel-twinkle-delayed">
          <rect x="496" y="26" width="2" height="10" fill="#fde047" />
          <rect x="492" y="30" width="10" height="2" fill="#fde047" />
          <rect x="496" y="30" width="2" height="2" fill="#ffffff" />
        </g>
        <g className="hero-pixel-twinkle-slow">
          <rect x="456" y="2" width="2" height="8" fill="#ffffff" />
          <rect x="453" y="5" width="8" height="2" fill="#ffffff" />
        </g>
        <g className="hero-pixel-twinkle-slow">
          <rect x="198" y="100" width="2" height="2" fill="#ffffff" />
        </g>
        <g className="hero-pixel-twinkle-delayed">
          <rect x="330" y="82" width="2" height="2" fill="#ffffff" />
        </g>
        <g className="hero-pixel-twinkle">
          <rect x="534" y="70" width="2" height="6" fill="#fef9c3" />
          <rect x="532" y="72" width="6" height="2" fill="#fef9c3" />
        </g>
      </g>
    </svg>
  );
}
