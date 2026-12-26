import { describe, expect, it } from 'vitest';
import { getManagerAvatarHiResRects, MANAGER_AVATAR_FOOT_Y, resolveManagerRigSourceFromAvatar } from '../components/common/PixelManagerAvatar';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { MASTERY_DEFINITIONS } from '../data/masteryCodex';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { HI_RES_SOLE_EDGE_ROW, MANAGER_HEAD_TOP_OFFSET, resolveHiResCharacterDrawRect } from '../engine/clubhouseCharacterSprites';
import {
  bakeManagerFrameGrid,
  FEMALE_MANAGER_HAIRS,
  FEMALE_MANAGER_OUTFITS,
  managerHeadJoint,
  MALE_MANAGER_HAIRS,
  MALE_MANAGER_OUTFITS,
  MANAGER_RIG_CELL,
  MANAGER_RIG_DOT,
  MANAGER_RIG_FOOT_Y,
} from '../engine/clubhouseManagerRig';
import { getPhonePortraitArt } from '../engine/phonePortraitPixels';
import { HERO_CELL } from '../engine/pitchHeroSpriteRig';
import type { PixelGrid } from '../engine/pixelGrid';
import type { ManagerAvatarConfig } from '../types/game';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

const source = (gender: 'male' | 'female', hairStyle: ManagerAvatarConfig['hairStyle'], outfit: ManagerAvatarConfig['outfit']) =>
  resolveManagerRigSourceFromAvatar({ gender, skinTone: 'peach', hairStyle, hairColor: 'brown', outfit }, '#c8102e', '#ffffff');

/** how many columns the figure takes up in a row */
function width(g: PixelGrid, y: number): number {
  const xs = Array.from({ length: g.w }, (_, x) => x).filter((x) => g.get(x, y));
  return xs.length === 0 ? 0 : xs[xs.length - 1] - xs[0] + 1;
}

describe('v15.3.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v15.3.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v15.2.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v15.3.0"')).toBe(isInReleaseWindow('v15.3.0'));
    expect(whatsNewSrc).not.toContain('version="v14.2.0"'); // rolled off with v15.3.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players, and counts what there is', () => {
    const lines = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])];
    expect(lines.join('\n')).not.toMatch(/\bAI\b|봇|컴퓨터|워커|스레드|프레임|\.tsx?\b|`|[—–]/);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(wrongParticle(line), line).toBeFalsy();
    }
    expect(MALE_MANAGER_HAIRS.length + FEMALE_MANAGER_HAIRS.length).toBe(18);
    expect(MALE_MANAGER_OUTFITS.length + FEMALE_MANAGER_OUTFITS.length).toBe(35);
  });
});

describe('v15.3.0 the managers in the match art', () => {
  it('the clubhouse, the avatar and the phone share the players’ cell, dot and foot line', () => {
    expect(MANAGER_RIG_CELL).toBe(HERO_CELL);
    expect((MANAGER_RIG_FOOT_Y + 2) * MANAGER_RIG_DOT).toBeCloseTo(HI_RES_SOLE_EDGE_ROW, 6);
    const full = getManagerAvatarHiResRects({ avatar: { gender: 'female', skinTone: 'light', hairStyle: 'ponytail', hairColor: 'brown', outfit: 'female_blazer' } });
    expect(Math.max(...full.rects.map((r) => r.y))).toBe(MANAGER_AVATAR_FOOT_Y - 1);
    for (const channel of ['board', 'agent', 'staff', 'press'] as const) {
      expect(getPhonePortraitArt({ channel, seed: 'one-art' }).size, channel).toBe(HERO_CELL / 2);
    }
  });

  it('he is built like an athlete, she is slimmer with a drawn-in waist', () => {
    const him = bakeManagerFrameGrid(source('male', 'buzz', 'classic_suit'), 'front', 0);
    const her = bakeManagerFrameGrid(source('female', 'pixie', 'female_blazer'), 'front', 0);
    expect(width(him, 50)).toBeGreaterThanOrEqual(width(her, 50) + 8);
    // between the arms, the waist is narrower than the hips under it
    const middle = (g: PixelGrid, y: number) => {
      let [a, b] = [HERO_CELL / 2, HERO_CELL / 2];
      while (g.get(a - 1, y)) a -= 1;
      while (g.get(b + 1, y)) b += 1;
      return b - a + 1;
    };
    expect(middle(her, 64)).toBeGreaterThanOrEqual(middle(her, 52) + 4);
  });

  it('in profile only the nose steps out: from there to the chin the line never comes forward again', () => {
    for (const [gender, hairs, outfit] of [['male', MALE_MANAGER_HAIRS, 'classic_suit'], ['female', FEMALE_MANAGER_HAIRS, 'female_blazer']] as const) {
      const { y: joint } = managerHeadJoint(gender);
      for (const hair of hairs) {
        const g = bakeManagerFrameGrid(source(gender, hair, outfit), 'side', 0);
        const face = Array.from({ length: 9 }, (_, i) => {
          let x = MANAGER_RIG_CELL - 1;
          while (x > 0 && !g.get(x, joint + 3 + i)) x -= 1;
          return x;
        });
        const nose = face.indexOf(Math.max(...face));
        for (let i = nose + 1; i < face.length; i += 1) expect(face[i], `${hair} ${i}`).toBeLessThanOrEqual(face[i - 1]);
      }
    }
  });

  it('a held out or raised arm is as long as a hanging one', () => {
    for (const [gender, hair, outfit, reachMost, sideMost] of [['male', 'buzz', 'classic_suit', 24, 23], ['female', 'pixie', 'female_blazer', 21, 18]] as const) {
      const src = source(gender, hair, outfit);
      const shoulders = managerHeadJoint(gender).y + 15;
      for (const reach of ['point', 'plead', 'shake'] as const) {
        const g = bakeManagerFrameGrid(src, 'side', 0, 'default', { reach });
        let far = 0;
        for (let y = shoulders; y < shoulders + 24; y += 1) for (let x = HERO_CELL / 2; x < HERO_CELL; x += 1) if (g.get(x, y)) far = Math.max(far, x - HERO_CELL / 2);
        expect(far, `${gender} ${reach}`).toBeLessThanOrEqual(reachMost);
        expect(far, `${gender} ${reach}`).toBeGreaterThan(9);
      }
      for (const armPose of ['arms_up', 'fist_pump', 'arms_crossed', 'hands_on_head', 'hands_up'] as const) {
        const g = bakeManagerFrameGrid(src, 'front', 0, 'default', { armPose });
        let far = 0;
        for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) if (g.get(x, y)) far = Math.max(far, Math.abs(x - HERO_CELL / 2));
        expect(far, `${gender} ${armPose}`).toBeLessThanOrEqual(sideMost);
      }
    }
  });

  it('she can wear 22 outfits, and every new one is open from the start and belongs to her alone', () => {
    const fresh = FEMALE_MANAGER_OUTFITS.slice(8, 18);
    expect(fresh).toHaveLength(10);
    for (const outfit of fresh) {
      expect(MASTERY_DEFINITIONS.some((m) => m.reward?.kind === 'outfit' && (m.reward.id === outfit || m.reward.femaleId === outfit)), outfit).toBe(false);
      expect(MALE_MANAGER_OUTFITS).not.toContain(outfit);
    }
  });

  it('the clubhouse marker floats clear of the tallest hair', () => {
    const cell = resolveHiResCharacterDrawRect(0, 0);
    for (const hair of [...MALE_MANAGER_HAIRS, ...FEMALE_MANAGER_HAIRS]) {
      const [gender, outfit] = MALE_MANAGER_HAIRS.includes(hair) ? (['male', 'classic_suit'] as const) : (['female', 'female_blazer'] as const);
      const g = bakeManagerFrameGrid(source(gender, hair, outfit), 'front', 0);
      const top = Array.from({ length: g.h }, (_, y) => y).find((y) => width(g, y) > 0) ?? 0;
      expect(cell.y + (top / MANAGER_RIG_CELL) * cell.size, hair).toBeGreaterThan(-MANAGER_HEAD_TOP_OFFSET);
    }
  });

  it('a long coat and a skirt swing out with the step and hide the legs above the hem', () => {
    for (const [gender, hair, outfit, hem] of [
      ['male', 'buzz', 'champ_trench', 74],
      ['female', 'pixie', 'female_trench', 74],
      ['female', 'pixie', 'female_blazer', 72],
    ] as const) {
      const stands = bakeManagerFrameGrid(source(gender, hair, outfit), 'side', 0);
      const walks = bakeManagerFrameGrid(source(gender, hair, outfit), 'side', 1);
      expect(width(walks, hem), outfit).toBeGreaterThanOrEqual(width(stands, hem) + 2);
    }
  });

  it('nobody carries a dot of another picture: the same coach is baked the same twice', () => {
    for (const outfit of ['navy_coat', 'puffer_jacket', 'heritage_scarf_coat'] as const) {
      const a = bakeManagerFrameGrid(source('male', 'fluffy', outfit), 'back', 2);
      bakeManagerFrameGrid(source('female', 'braid', 'female_knit_skirt'), 'front', 3);
      const b = bakeManagerFrameGrid(source('male', 'fluffy', outfit), 'back', 2);
      for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) if (a.get(x, y) !== b.get(x, y)) throw new Error(`${outfit} ${x},${y}`);
    }
  });
});
