import clubhouseSpritesSrc from '../engine/clubhouseCharacterSprites.ts?raw';
import managerRigSrc from '../engine/clubhouseManagerRig.ts?raw';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getHairStyleOptionsForGender,
  getManagerAvatarHiResRects,
  getManagerAvatarRects,
  getOutfitOptionsForGender,
  PixelManagerAvatar,
  resolveManagerRigSourceFromAvatar,
} from '../components/common/PixelManagerAvatar';
import {
  buildCharacterSpriteSheet,
  resolveAiManagerAppearance,
  resolveManagerAppearance,
} from '../engine/clubhouseCharacterSprites';
import {
  bakeManagerFrameGrid,
  FEMALE_MANAGER_HAIRS,
  FEMALE_MANAGER_OUTFITS,
  MALE_MANAGER_HAIRS,
  MALE_MANAGER_OUTFITS,
  MANAGER_BODY_METRICS,
  MANAGER_RIG_CELL,
  MANAGER_RIG_EXPRESSIONS,
  MANAGER_RIG_FOOT_Y,
  MANAGER_RIG_OUTLINE,
  type ManagerRigSource,
  type ManagerRigView,
} from '../engine/clubhouseManagerRig';
import { hashPixelGrid } from '../engine/pitchPixelSprites';
import type { PixelGrid } from '../engine/pixelGrid';
import type { ManagerGenderId, ManagerHairStyleId, ManagerOutfitId } from '../types/game';

const VIEWS: readonly ManagerRigView[] = ['front', 'side', 'back'];

function source(
  gender: ManagerGenderId,
  hairStyle: ManagerHairStyleId,
  outfit: ManagerOutfitId,
  club: readonly [string, string] = ['#c8102e', '#ffffff'],
): ManagerRigSource {
  return resolveManagerAppearance({
    avatar: { gender, skinTone: 'peach', hairStyle, hairColor: 'brown', outfit },
    clubPrimary: club[0],
    clubSecondary: club[1],
    isOutdoorTracksuit: false,
  });
}

/** Number of 4-connected components of painted cells (outline included). */
function componentCount(g: PixelGrid): number {
  const seen = new Uint8Array(g.w * g.h);
  let count = 0;
  for (let i = 0; i < g.w * g.h; i += 1) {
    if (seen[i] || !g.get(i % g.w, Math.floor(i / g.w))) continue;
    count += 1;
    const stack = [i];
    seen[i] = 1;
    while (stack.length > 0) {
      const p = stack.pop() as number;
      const x = p % g.w;
      const y = (p - x) / g.w;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
        const q = ny * g.w + nx;
        if (seen[q] || !g.get(nx, ny)) continue;
        seen[q] = 1;
        stack.push(q);
      }
    }
  }
  return count;
}

/** Lowest row holding a painted (non-outline) pixel: the soles. */
function soleRow(g: PixelGrid): number {
  for (let y = g.h - 1; y >= 0; y -= 1) {
    for (let x = 0; x < g.w; x += 1) {
      const c = g.get(x, y);
      if (c && c !== MANAGER_RIG_OUTLINE) return y;
    }
  }
  return -1;
}

function rowWidth(g: PixelGrid, y: number): number {
  let min = g.w;
  let max = -1;
  for (let x = 0; x < g.w; x += 1) {
    const c = g.get(x, y);
    if (!c || c === MANAGER_RIG_OUTLINE) continue;
    min = Math.min(min, x);
    max = Math.max(max, x);
  }
  return max < 0 ? 0 : max - min + 1;
}

describe('v12.39 64x64 SD manager rig (male vs female head coaches)', () => {
  afterEach(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it('1. shares the pitch-rig cell and splits male / female body metrics', () => {
    expect(MANAGER_RIG_CELL).toBe(64);
    expect(MANAGER_RIG_FOOT_Y).toBe(58);
    const m = MANAGER_BODY_METRICS.male;
    const f = MANAGER_BODY_METRICS.female;
    expect(m.shoulderW).toBeGreaterThanOrEqual(15);
    expect(m.shoulderW).toBeGreaterThan(f.shoulderW);
    expect(f.shoulderW).toBeGreaterThanOrEqual(12);
    expect(f.shoulderW).toBeLessThanOrEqual(13);
    expect(f.waistW).toBeGreaterThanOrEqual(9);
    expect(f.waistW).toBeLessThanOrEqual(10);
    expect(m.waistW).toBeGreaterThan(f.waistW);

    // the catalogs match the customizer options one to one
    expect(new Set(MALE_MANAGER_HAIRS)).toEqual(new Set(getHairStyleOptionsForGender('male').map((o) => o.id)));
    expect(new Set(FEMALE_MANAGER_HAIRS)).toEqual(new Set(getHairStyleOptionsForGender('female').map((o) => o.id)));
    expect(new Set(MALE_MANAGER_OUTFITS)).toEqual(new Set(getOutfitOptionsForGender('male').map((o) => o.id)));
    expect(new Set(FEMALE_MANAGER_OUTFITS)).toEqual(new Set(getOutfitOptionsForGender('female').map((o) => o.id)));
    expect(MALE_MANAGER_HAIRS).toHaveLength(10);
    expect(FEMALE_MANAGER_HAIRS).toHaveLength(8);
    expect(MALE_MANAGER_OUTFITS).toHaveLength(13);
    expect(FEMALE_MANAGER_OUTFITS).toHaveLength(12);
  });

  it('2. the painted male figure is broader across the shoulders than the female one', () => {
    const male = bakeManagerFrameGrid(source('male', 'parted', 'classic_suit'), 'front', 0);
    const female = bakeManagerFrameGrid(source('female', 'pixie', 'female_blazer'), 'front', 0);
    // shoulder line + upper arms
    expect(rowWidth(male, 31)).toBeGreaterThanOrEqual(rowWidth(female, 31) + 4);
    expect(rowWidth(male, 28)).toBeGreaterThan(rowWidth(female, 29));
  });

  it('3. every hairstyle and outfit has its own front art', () => {
    for (const [gender, hairs, outfits] of [
      ['male', MALE_MANAGER_HAIRS, MALE_MANAGER_OUTFITS],
      ['female', FEMALE_MANAGER_HAIRS, FEMALE_MANAGER_OUTFITS],
    ] as const) {
      const hairHashes = new Set(hairs.map((h) => hashPixelGrid(bakeManagerFrameGrid(source(gender, h, outfits[0]), 'front', 0))));
      expect(hairHashes.size).toBe(hairs.length);
      const outfitHashes = new Set(outfits.map((o) => hashPixelGrid(bakeManagerFrameGrid(source(gender, hairs[0], o), 'front', 0))));
      expect(outfitHashes.size).toBe(outfits.length);
    }
  });

  it('4. every hair x outfit x view x frame is one outlined figure standing on row 58', () => {
    for (const [gender, hairs, outfits] of [
      ['male', MALE_MANAGER_HAIRS, MALE_MANAGER_OUTFITS],
      ['female', FEMALE_MANAGER_HAIRS, FEMALE_MANAGER_OUTFITS],
    ] as const) {
      for (const h of hairs) {
        for (const o of outfits) {
          const src = source(gender, h, o);
          for (const view of VIEWS) {
            for (let f = 0; f < 4; f += 1) {
              const g = bakeManagerFrameGrid(src, view, f);
              expect(g.w).toBe(64);
              expect(componentCount(g), `${gender} ${h} ${o} ${view} ${f}`).toBe(1);
              expect(Math.abs(soleRow(g) - MANAGER_RIG_FOOT_Y), `${gender} ${h} ${o} ${view} ${f}`).toBeLessThanOrEqual(1);
            }
          }
        }
      }
    }
  }, 60_000);

  it('5. 4 directions x 4 walk frames: distinct frames per view, the side faces right', () => {
    for (const src of [source('male', 'fluffy', 'navy_coat'), source('female', 'long_wave', 'female_trench')]) {
      for (const view of VIEWS) {
        const hashes = new Set([0, 1, 2, 3].map((f) => hashPixelGrid(bakeManagerFrameGrid(src, view, f))));
        expect(hashes.size).toBe(4);
      }
      const front = hashPixelGrid(bakeManagerFrameGrid(src, 'front', 0));
      expect(hashPixelGrid(bakeManagerFrameGrid(src, 'back', 0))).not.toBe(front);
      expect(hashPixelGrid(bakeManagerFrameGrid(src, 'side', 0))).not.toBe(front);
      // facing right: more face skin right of the centre column than left of it
      const side = bakeManagerFrameGrid(src, 'side', 0);
      let left = 0;
      let right = 0;
      for (let y = 10; y < 27; y += 1) {
        for (let x = 0; x < 64; x += 1) {
          if (side.get(x, y) !== src.skinBase) continue;
          if (x >= 32) right += 1;
          else left += 1;
        }
      }
      expect(right).toBeGreaterThan(left);
    }
  });

  it('6. celebrate / shocked / dejected all differ from the default face', () => {
    for (const src of [source('male', 'slick', 'tuxedo'), source('female', 'bob', 'female_cardigan')]) {
      const base = hashPixelGrid(bakeManagerFrameGrid(src, 'front', 0, 'default'));
      const all = new Set<number>([base]);
      for (const e of MANAGER_RIG_EXPRESSIONS) {
        if (e === 'default') continue;
        const h = hashPixelGrid(bakeManagerFrameGrid(src, 'front', 0, e));
        expect(h).not.toBe(base);
        all.add(h);
        // faces alone (no arm pose) still differ
        expect(hashPixelGrid(bakeManagerFrameGrid(src, 'front', 0, e, { armPose: 'walk' }))).not.toBe(base);
      }
      expect(all.size).toBe(4);
    }
  });

  it('7. male faces keep straight brows without blush; female faces carry blush and catchlights', () => {
    const male = resolveManagerRigSourceFromAvatar({ gender: 'male', skinTone: 'light', hairStyle: 'buzz', hairColor: 'black', outfit: 'classic_suit' });
    const female = resolveManagerRigSourceFromAvatar({ gender: 'female', skinTone: 'light', hairStyle: 'pixie', hairColor: 'black', outfit: 'female_blazer' });
    const count = (g: PixelGrid, c: string) => {
      let n = 0;
      for (let y = 0; y < 30; y += 1) for (let x = 0; x < 64; x += 1) if (g.get(x, y) === c) n += 1;
      return n;
    };
    const mg = bakeManagerFrameGrid(male, 'front', 0);
    const fg = bakeManagerFrameGrid(female, 'front', 0);
    expect(count(fg, '#ffffff')).toBeGreaterThanOrEqual(2);
    expect(count(mg, '#ffffff')).toBe(0);
    expect(managerRigSrc).toContain("'....BBBB....BBBB....'");
  });

  it('8. clubhouse sheets: the user manager and tunnel coaches are lazy hi-res rig cells', () => {
    let fills = 0;
    const ctx = {
      imageSmoothingEnabled: true,
      fillStyle: '',
      fillRect: () => {
        fills += 1;
      },
      save: () => undefined,
      restore: () => undefined,
      translate: () => undefined,
      scale: () => undefined,
      drawImage: () => undefined,
    };
    (globalThis as { document?: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    };
    const user = resolveManagerAppearance({
      avatar: { gender: 'female', skinTone: 'warm', hairStyle: 'ponytail', hairColor: 'auburn', outfit: 'female_blazer' },
      clubPrimary: '#1d4ed8',
      clubSecondary: '#facc15',
      isOutdoorTracksuit: true,
    });
    const coach = resolveAiManagerAppearance({ name: '미켈 아르테타', clubPrimary: '#ef0107', clubSecondary: '#ffffff' });
    for (const app of [user, coach]) {
      const sheet = buildCharacterSpriteSheet(app);
      expect(sheet).not.toBeNull();
      expect(sheet?.hiRes).toBe(true);
      expect(sheet?.frameCount).toBe(4);
      expect(typeof sheet?.getFrame).toBe('function');
      const before = fills;
      expect(sheet?.getFrame?.('down', 0)).not.toBeNull();
      expect(fills).toBeGreaterThan(before + 100);
      // cached: a second request paints nothing
      const again = fills;
      sheet?.getFrame?.('down', 0);
      expect(fills).toBe(again);
      expect(sheet?.getFrame?.('left', 3)).not.toBeNull();
    }
    // opponent coaches are real (male) head coaches: deterministic, never re-gendered
    expect(coach.avatarConfig.gender).toBe('male');
    expect(resolveAiManagerAppearance({ name: '미켈 아르테타', clubPrimary: '#ef0107', clubSecondary: '#ffffff' })).toEqual(coach);
    expect(user.avatarConfig.outfit).toBe('female_tracksuit');
    expect(clubhouseSpritesSrc).not.toContain('bakeChibiFrame');
  });

  it('9. the avatar draws the same rig: full body or bust crop, ~28:34, few SVG nodes', () => {
    const avatar = { gender: 'female', skinTone: 'peach', hairStyle: 'long_wave', hairColor: 'brown', outfit: 'female_blazer' } as const;
    const full = getManagerAvatarHiResRects({ avatar, crop: 'full' });
    const bust = getManagerAvatarHiResRects({ avatar, crop: 'bust' });
    expect(full.width / full.height).toBeCloseTo(28 / 34, 1);
    expect(bust.width).toBe(28);
    expect(bust.height).toBe(34);
    expect(full.rects.length).toBeGreaterThan(200);
    const cheer = getManagerAvatarHiResRects({ avatar, expression: 'cheer_grin', pose: 'arms_up_cheer' });
    expect(JSON.stringify(cheer.rects)).not.toBe(JSON.stringify(full.rects));
    const male = getManagerAvatarHiResRects({ avatar: { ...avatar, gender: 'male', hairStyle: 'parted', outfit: 'classic_suit' } });
    expect(JSON.stringify(male.rects)).not.toBe(JSON.stringify(full.rects));

    // one <path> per colour instead of a node per pixel run
    const html = renderToStaticMarkup(createElement(PixelManagerAvatar, { avatar, size: 84 }));
    expect(html).toContain('shape-rendering="crispEdges"');
    expect(html).not.toContain('<rect');
    const nodes = html.split('<path').length - 1;
    expect(nodes).toBeGreaterThan(10);
    expect(nodes).toBeLessThan(120);
    expect(html).toContain('height="102"');
    const chip = renderToStaticMarkup(createElement(PixelManagerAvatar, { avatar, size: 28 }));
    expect(chip).toContain('viewBox="0 0 28 34"');

    // the full-scene SVG banners keep the legacy 28x34 chibi contract
    const legacy = getManagerAvatarRects({ avatar });
    expect(legacy.width).toBe(28);
    expect(legacy.height).toBe(34);
  });
});
