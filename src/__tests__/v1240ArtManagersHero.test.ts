import heroSvgSrc from '../components/setup/RoadToTrebleHeroSvg.tsx?raw';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { resolveManagerRigSourceFromAvatar } from '../components/common/PixelManagerAvatar';
import {
  encodeHeroArtPaths,
  getHeroBackdropLayers,
  HERO_ART_H,
  HERO_ART_SCALE,
  HERO_ART_W,
  RoadToTrebleHeroSvg,
} from '../components/setup/RoadToTrebleHeroSvg';
import {
  bakeManagerFrameGrid,
  MANAGER_RIG_EXPRESSIONS,
} from '../engine/clubhouseManagerRig';
import { hashPixelGrid } from '../engine/pitchPixelSprites';
import type { PixelGrid } from '../engine/pixelGrid';
import type { ManagerAvatarConfig } from '../types/game';
import type { JerseyPattern } from '../types/league';

const MALE: ManagerAvatarConfig = { gender: 'male', skinTone: 'peach', hairStyle: 'slick', hairColor: 'brown', outfit: 'navy_coat' };
const FEMALE: ManagerAvatarConfig = { gender: 'female', skinTone: 'light', hairStyle: 'long_wave', hairColor: 'silver', outfit: 'female_blazer' };

const rgb = (c: string | null): readonly [number, number, number] => {
  const v = Number.parseInt((c ?? '#000000').slice(1), 16);
  return [v >> 16, (v >> 8) & 255, v & 255];
};
/** redder than any shade of skin: the lips and the line between them */
const isLip = (c: string | null): boolean => {
  const [r, g, b] = rgb(c);
  return r > 90 && r - g >= 50 && g - b <= 8;
};
const isBlush = (c: string | null): boolean => {
  const [r, g, b] = rgb(c);
  return r > 240 && g < 220 && b >= g - 14 && r - g > 30;
};

/** The mouth, row by row from the top: [row, minX, maxX][]. */
function mouthRows(g: PixelGrid): [number, number, number][] {
  const rows: [number, number, number][] = [];
  for (let y = 27; y < 42; y += 1) {
    let min = 99;
    let max = -1;
    for (let x = 0; x < g.w; x += 1) {
      if (!isLip(g.get(x, y))) continue;
      min = Math.min(min, x);
      max = Math.max(max, x);
    }
    if (max >= 0) rows.push([y, min, max]);
  }
  return rows;
}

function countColor(g: PixelGrid, test: (c: string | null) => boolean, y1 = 42): number {
  let n = 0;
  for (let y = 0; y < y1; y += 1) for (let x = 0; x < g.w; x += 1) if (test(g.get(x, y))) n += 1;
  return n;
}

describe('v12.40 warm default smiles (male / female head coaches)', () => {
  it('1. the default mouth lifts at the corners: its top row reaches past the lip under it', () => {
    for (const av of [MALE, FEMALE]) {
      const src = resolveManagerRigSourceFromAvatar(av, '#c8102e', '#ffffff');
      for (const view of ['front', 'side'] as const) {
        const rows = mouthRows(bakeManagerFrameGrid(src, view, 0, 'default'));
        expect(rows.length, `${av.gender} ${view}`).toBeGreaterThanOrEqual(2);
        const [upper, lower] = rows;
        expect(lower[0] - upper[0], `${av.gender} ${view}`).toBe(1);
        // she smiles with both corners, he with one
        expect(upper[1] < lower[1] || upper[2] > lower[2], `${av.gender} ${view}`).toBe(true);
        if (view === 'front' && av.gender === 'female') expect([upper[1] < lower[1], upper[2] > lower[2]]).toEqual([true, true]);
      }
    }
  });

  it('2. default / celebrate / shocked / dejected stay four distinct faces for both genders and views', () => {
    for (const av of [MALE, FEMALE]) {
      const src = resolveManagerRigSourceFromAvatar(av, '#1d4ed8', '#facc15');
      for (const view of ['front', 'side'] as const) {
        const hashes = new Set(
          MANAGER_RIG_EXPRESSIONS.map((e) => hashPixelGrid(bakeManagerFrameGrid(src, view, 0, e, { armPose: 'walk' }))),
        );
        expect(hashes.size, `${av.gender} ${view}`).toBe(4);
      }
    }
  });

  it('3. she has a blush and he has none; both have clear eyes, and teeth only in the grin', () => {
    const female = resolveManagerRigSourceFromAvatar(FEMALE);
    const male = resolveManagerRigSourceFromAvatar(MALE);
    const fg = bakeManagerFrameGrid(female, 'front', 0, 'default');
    const mg = bakeManagerFrameGrid(male, 'front', 0, 'default');
    const isWhite = (c: string | null) => Math.min(...rgb(c)) > 248;
    for (const g of [fg, mg]) expect(countColor(g, isWhite)).toBeGreaterThanOrEqual(2);
    expect(countColor(fg, isBlush)).toBeGreaterThanOrEqual(4);
    expect(countColor(mg, isBlush)).toBe(0);
    // the celebrate grin (teeth) is never part of the calm default smile
    const isTooth = (c: string | null) => c === '#faf4ec';
    for (const g of [fg, mg]) expect(countColor(g, isTooth)).toBe(0);
    for (const s of [female, male]) expect(countColor(bakeManagerFrameGrid(s, 'front', 0, 'celebrate'), isTooth)).toBeGreaterThan(0);
  });

  it('4. the fierce-glare accent never smiles: the mouth is level and its corners point down', () => {
    for (const av of [MALE, FEMALE]) {
      const src = resolveManagerRigSourceFromAvatar(av);
      const [upper, lower] = mouthRows(bakeManagerFrameGrid(src, 'front', 0, 'default', { accent: 'glare' }));
      expect(lower[1], av.gender).toBeLessThan(upper[1]);
      expect(lower[2], av.gender).toBeGreaterThan(upper[2]);
    }
  });
});

describe('v12.40 title hero: 2x high-density diorama', () => {
  it('5. keeps the 280x108 viewBox, crisp edges and the landmarks on a 2x art grid', () => {
    expect(HERO_ART_SCALE).toBe(2);
    expect(HERO_ART_W).toBe(560);
    expect(HERO_ART_H).toBe(216);
    expect(heroSvgSrc).toContain('viewBox="0 0 280 108"');
    expect(heroSvgSrc).toContain('shapeRendering="crispEdges"');
    expect(heroSvgSrc).toContain('getManagerAvatarHiResRects');
    for (const marker of ['EPL_TROPHY', 'CUP_TROPHY', 'UCL_TROPHY', 'GOAT', 'paintGoat', 'paintConnectingStairs', 'paintBalustrade', 'paintStadium', 'paintTower', 'blitScale2x']) {
      expect(heroSvgSrc).toContain(marker);
    }
    expect(heroSvgSrc).not.toContain('backdrop-blur');
    expect(heroSvgSrc).not.toMatch(/\bzoom\s*:/);
  });

  it('6. without a DOM canvas the backdrop falls back to merged rect paths (few nodes, many pixels)', () => {
    const layers = getHeroBackdropLayers();
    for (const layer of [layers.back, layers.front]) {
      expect(layer.url).toBeNull();
      expect(layer.paths.length).toBeGreaterThan(20);
      expect(layer.paths.length).toBeLessThan(600);
    }
    const fills = new Set(layers.front.paths.map((p) => p.fill));
    // marble-gold road, white goat wool, UCL dais gold, trophy silver
    for (const c of ['#f8fafc', '#fde047', '#f59e0b', '#141016']) expect(fills.has(c), c).toBe(true);
    // the greedy encoder merges flat areas into rectangles
    expect(encodeHeroArtPaths).toBeTypeOf('function');
  });

  it('7. renders the user flag pattern and the coach on the 2x grid; every jersey pattern differs', () => {
    const patterns: JerseyPattern[] = ['solid', 'stripes', 'hoops', 'sash', 'half', 'pinstripes', 'chevron', 'quarters', 'center_band', 'chest_band', 'checkered', 'gradient'];
    const flags = new Set<string>();
    for (const p of patterns) {
      const html = renderToStaticMarkup(
        createElement(RoadToTrebleHeroSvg, { managerAvatar: FEMALE, clubPrimaryColor: '#c8102e', clubSecondaryColor: '#111111', clubPattern: p }),
      );
      expect(html).toContain('viewBox="0 0 280 108"');
      expect(html).toContain('hero-spotlight-breath');
      expect(html).toContain('hero-pixel-twinkle');
      expect(html).toContain('scale(0.5)');
      const flag = html.match(/<g transform="scale\(0\.5\) translate\(4 [^"]+\)">(.*?)<\/g>/);
      expect(flag, p).not.toBeNull();
      flags.add(flag?.[1] ?? '');
    }
    expect(flags.size).toBe(patterns.length);
  });
});
