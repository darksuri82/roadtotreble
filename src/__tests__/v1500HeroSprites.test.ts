/** v15.0 the match figures' painter: every action, every view, every haircut drawn whole and in its place. */
import { describe, expect, it } from 'vitest';
import { HERO_ART_SCALE, HERO_CELL, renderHeroFrame } from '../engine/pitchHeroSpriteRig';
import { HERO_HEAD_H, HERO_HEAD_W, readHeroHead } from '../engine/pitchHeroHeadArt';
import type { HeroHeadView } from '../engine/pitchHeroHeadArt';
import {
  PITCH_SPRITE_ART_CELL,
  PITCH_SPRITE_ART_SCALE,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_VIEW_COUNT,
  poseForFrameView,
  resolvePitchSpriteScreenLift,
  resolveSdCharacterSpec,
} from '../engine/pitchPixelSprites';
import { makePlayerAppearance, PLAYER_HAIR_STYLE_IDS } from '../types/appearance';
import type { PlayerHairStyleId } from '../types/appearance';
import { countPieces } from './v1300TestKit';

const spec = (hair: PlayerHairStyleId = 'short_neat', tier: 'S' | 'M' | 'L' = 'M', isGk = false) =>
  resolveSdCharacterSpec({
    appearance: makePlayerAppearance(tier, 3, hair, 'dark_brown', 'normal'),
    kitPrimary: isGk ? '#16a34a' : '#c8102e',
    kitSecondary: '#ffffff',
    isGk,
    playerId: `v1500-${hair}`,
  });

const maskOf = (pixels: Int32Array): Uint8Array => Uint8Array.from(pixels, (c) => (c >= 0 ? 1 : 0));
const lowest = (pixels: Int32Array): number => {
  for (let i = pixels.length - 1; i >= 0; i -= 1) if (pixels[i] >= 0) return Math.floor(i / HERO_CELL);
  return -1;
};

describe('v15.0 the cell', () => {
  it('has half as many pixels again a side as the rig it stands on', () => {
    expect([HERO_CELL, PITCH_SPRITE_ART_CELL]).toEqual([96, 96]);
    expect([HERO_ART_SCALE, PITCH_SPRITE_ART_SCALE]).toEqual([1.5, 1.5]);
    // the numbers the match reads (feet, ball, boxes) stay those of the 64 unit rig
    expect([PITCH_SPRITE_CELL_W, PITCH_SPRITE_CELL_H]).toEqual([64, 64]);
  });
});

describe('v15.0 every action', () => {
  // three men share the frames between them, so all of them are painted once
  const men = [spec('short_neat', 'S'), spec('two_block', 'M'), spec('short_neat', 'L', true)];
  it.each([0, 1, 2])('is drawn whole, nothing cut off at the edge of the cell and nobody in two pieces (%i)', (part) => {
    const cut: number[] = [];
    const torn: number[] = [];
    const floating: number[] = [];
    for (let f = part; f < PITCH_SPRITE_FRAME_COUNT; f += 3) {
      const pose = poseForFrameView(f, 0);
      const { pixels, clipped } = renderHeroFrame(men[(f / 3) % 3 | 0], pose);
      if (clipped > 0) cut.push(f);
      if (!pose.smear && countPieces(maskOf(pixels), HERO_CELL) !== 1) torn.push(f);
      // nobody sinks under the foot line, and a man on the ground stands on it
      const low = lowest(pixels);
      const foot = PITCH_SPRITE_FOOT_Y * HERO_ART_SCALE;
      if (low > foot + 1 || (resolvePitchSpriteScreenLift(f) === 0 && !pose.air && !pose.smear && low < foot - 12)) floating.push(f);
    }
    expect(cut).toEqual([]);
    expect(torn).toEqual([]);
    expect(floating).toEqual([]);
  });

  it('is drawn whole from the turned views too', () => {
    const bad: string[] = [];
    const man = spec('dreads', 'L');
    for (let f = 0; f < PITCH_SPRITE_FRAME_COUNT; f += 7) {
      const view = 1 + ((f / 7) % (PITCH_SPRITE_VIEW_COUNT - 1));
      const pose = poseForFrameView(f, view);
      const { pixels, clipped } = renderHeroFrame(man, pose);
      if (clipped > 0 || (!pose.smear && countPieces(maskOf(pixels), HERO_CELL) !== 1)) bad.push(`${f}/${view}`);
    }
    expect(bad).toEqual([]);
  });

  it('is the same picture every time', () => {
    const man = spec();
    for (const f of [0, 40, 777, 2000, 3000]) {
      const a = renderHeroFrame(man, poseForFrameView(f, 0)).pixels;
      renderHeroFrame(men[2], poseForFrameView(f + 5, 1));
      expect(renderHeroFrame(man, poseForFrameView(f, 0)).pixels).toEqual(a);
    }
  });
});

describe('v15.0 the head', () => {
  const views: readonly HeroHeadView[] = ['side', 'q', 'front', 'bq', 'back'];
  it('every haircut is drawn from every side, and no lock of it floats free of him', () => {
    for (const style of PLAYER_HAIR_STYLE_IDS) {
      const man = spec(style);
      for (let yaw = 0; yaw < 360; yaw += 45) {
        for (const f of [0, 300, 900]) {
          const { pixels } = renderHeroFrame(man, { ...poseForFrameView(f, 0), headYaw: yaw });
          expect(countPieces(maskOf(pixels), HERO_CELL), `${style} ${yaw} ${f}`).toBe(1);
        }
      }
      for (const view of views) {
        const cells = readHeroHead(style, view);
        expect(cells, `${style}/${view}`).toHaveLength(HERO_HEAD_W * HERO_HEAD_H);
      }
    }
  });

  it('a haircut keeps its fullness as he turns: the crown is as high from every side', () => {
    const topOf = (style: PlayerHairStyleId, view: HeroHeadView) => Math.floor(readHeroHead(style, view).search(/[^.]/) / HERO_HEAD_W);
    for (const style of PLAYER_HAIR_STYLE_IDS) {
      const tops = views.map((view) => topOf(style, view));
      expect(Math.max(...tops) - Math.min(...tops), `${style} ${tops.join(' ')}`).toBeLessThanOrEqual(3);
    }
  });

  it('sits on the shoulders: the painted head is where the rig has its head joint', () => {
    const man = spec('bald');
    for (let f = 0; f < PITCH_SPRITE_FRAME_COUNT; f += 61) {
      const { pixels, anchors } = renderHeroFrame(man, poseForFrameView(f, 0));
      const x = Math.round(anchors.headCenter.x * HERO_ART_SCALE);
      const y = Math.round(anchors.headCenter.y * HERO_ART_SCALE);
      expect(pixels[y * HERO_CELL + x], `frame ${f}`).toBeGreaterThanOrEqual(0);
    }
  });
});
