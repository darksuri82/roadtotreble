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
  mixManagerHex,
  type ManagerRigSource,
} from '../engine/clubhouseManagerRig';
import { hashPixelGrid } from '../engine/pitchPixelSprites';
import type { PixelGrid } from '../engine/pixelGrid';
import type { ManagerAvatarConfig } from '../types/game';
import type { JerseyPattern } from '../types/league';

const MALE: ManagerAvatarConfig = { gender: 'male', skinTone: 'peach', hairStyle: 'slick', hairColor: 'brown', outfit: 'navy_coat' };
const FEMALE: ManagerAvatarConfig = { gender: 'female', skinTone: 'light', hairStyle: 'long_wave', hairColor: 'silver', outfit: 'female_blazer' };

function lipColor(src: ManagerRigSource): string {
  return src.avatarConfig.gender === 'female'
    ? mixManagerHex('#c8485f', src.skinShadow, 0.22)
    : mixManagerHex(src.skinShadow, '#7a3a38', 0.45);
}

/** Lip pixels on the head rows, grouped by row: [row, minX, maxX][]. */
function mouthRows(g: PixelGrid, lip: string): [number, number, number][] {
  const rows: [number, number, number][] = [];
  for (let y = 4; y < 30; y += 1) {
    let min = 99;
    let max = -1;
    for (let x = 0; x < g.w; x += 1) {
      if (g.get(x, y) !== lip) continue;
      min = Math.min(min, x);
      max = Math.max(max, x);
    }
    if (max >= 0) rows.push([y, min, max]);
  }
  return rows;
}

function countColor(g: PixelGrid, c: string, y1 = 30): number {
  let n = 0;
  for (let y = 0; y < y1; y += 1) for (let x = 0; x < g.w; x += 1) if (g.get(x, y) === c) n += 1;
  return n;
}

describe('v12.40 warm default smiles (male / female head coaches)', () => {
  it('1. the default mouth lifts both corners: an upper row wider than the lower lip row', () => {
    for (const av of [MALE, FEMALE]) {
      const src = resolveManagerRigSourceFromAvatar(av, '#c8102e', '#ffffff');
      const lip = lipColor(src);
      for (const view of ['front', 'side'] as const) {
        const rows = mouthRows(bakeManagerFrameGrid(src, view, 0, 'default'), lip);
        expect(rows.length, `${av.gender} ${view}`).toBeGreaterThanOrEqual(2);
        const [upper, lower] = [rows[rows.length - 2], rows[rows.length - 1]];
        expect(lower[0] - upper[0], `${av.gender} ${view}`).toBe(1);
        // corners sit outside the centre of the lip
        expect(upper[1], `${av.gender} ${view}`).toBeLessThan(lower[1]);
        if (view === 'front') expect(upper[2]).toBeGreaterThan(lower[2]);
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

  it('3. female default keeps catchlights + peach blush; male default has a warm glint but no blush or white catchlight', () => {
    const female = resolveManagerRigSourceFromAvatar(FEMALE);
    const male = resolveManagerRigSourceFromAvatar(MALE);
    const fg = bakeManagerFrameGrid(female, 'front', 0, 'default');
    const mg = bakeManagerFrameGrid(male, 'front', 0, 'default');
    expect(countColor(fg, '#ffffff')).toBeGreaterThanOrEqual(2);
    expect(countColor(fg, mixManagerHex(female.skinBlush, female.skinBase, 0.3))).toBeGreaterThanOrEqual(4);
    expect(countColor(mg, '#ffffff')).toBe(0);
    expect(countColor(mg, mixManagerHex(male.skinBlush, male.skinBase, 0.3))).toBe(0);
    // the celebrate grin (teeth) is never part of the calm default smile
    for (const g of [fg, mg]) expect(countColor(g, '#fbf6f0')).toBe(0);
    expect(countColor(bakeManagerFrameGrid(male, 'front', 0, 'celebrate'), '#fbf6f0')).toBeGreaterThan(0);
  });

  it('4. the fierce-glare accent keeps a level mouth (one lip row)', () => {
    for (const av of [MALE, FEMALE]) {
      const src = resolveManagerRigSourceFromAvatar(av);
      const rows = mouthRows(bakeManagerFrameGrid(src, 'front', 0, 'default', { accent: 'glare' }), lipColor(src));
      expect(rows.length, av.gender).toBe(1);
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

  it('7. renders the user flag pattern and 64x64 coach on the 2x grid; every jersey pattern differs', () => {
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
