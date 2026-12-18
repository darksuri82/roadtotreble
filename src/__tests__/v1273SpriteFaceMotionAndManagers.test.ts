import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';
import clubhouseSpritesSrc from '../engine/clubhouseCharacterSprites.ts?raw';
import {
  GAIT_FOOT_LOCK_ACTIONS,
  PITCH_ACTION_STRIKE_FRAME,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_VIEW_ACTIONS,
  PITCH_STRIKE_HOLD_FRAMES,
  bakePitchPlayerFrameGrid,
  computePixelGridBounds,
  measureGaitFootTravel,
  poseForFrameView,
  resolveSdCharacterSpec,
  resolveStrikeFrameShares,
  resolveStrikeTimedFrame,
} from '../engine/pitchPixelSprites';
import {
  SD_ACTION_POSES,
  SD_GAIT_HIP_SCALE,
  SD_GAIT_OPEN_HIP_SCALE,
  SD_HEAD_H,
  SD_SPRITE_FOOT_Y,
  SD_TIER_METRICS,
  renderSdCharacterFrame,
} from '../engine/pitchSdSpriteRig';
import { KEEPER_CATCH_CONTACT_TIMER } from '../engine/pitchSkillBallPhysics';
import {
  PLAYER_HI_RES_SOLE_EDGE_ROW,
  resolveHiResCharacterDrawRect,
} from '../engine/clubhouseCharacterSprites';
import { MANAGER_RIG_FOOT_Y, MANAGER_RIG_OUTLINE, bakeManagerFrameGrid, mixManagerHex } from '../engine/clubhouseManagerRig';
import { resolveManagerRigSourceFromAvatar } from '../components/common/PixelManagerAvatar';
import { generateFallbackPlayerAppearance } from '../engine/playerAppearanceEngine';
import { PLAYER_HAIR_STYLE_IDS, makePlayerAppearance } from '../types/appearance';
import type { PlayerHairStyleId } from '../types/appearance';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';
import type { ManagerAvatarConfig } from '../types/game';

const NEW_HAIRS: readonly PlayerHairStyleId[] = ['curly_top', 'man_bun', 'headband'];

function components(g: { w: number; h: number; get(x: number, y: number): string | null }): number {
  const seen = new Uint8Array(g.w * g.h);
  let n = 0;
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      if (!g.get(x, y) || seen[y * g.w + x]) continue;
      n += 1;
      const stack = [[x, y]];
      seen[y * g.w + x] = 1;
      while (stack.length) {
        const [cx, cy] = stack.pop() as number[];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h || seen[ny * g.w + nx] || !g.get(nx, ny)) continue;
          seen[ny * g.w + nx] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
  return n;
}

describe('v12.73 player rig: proportions, faces and the new hairstyles', () => {
  it('1. a taller, longer-legged rig on foot line 62 with a 20-row head; S < M < L limbs', () => {
    expect(SD_SPRITE_FOOT_Y).toBe(62);
    expect(PITCH_SPRITE_FOOT_Y).toBe(62);
    expect(SD_HEAD_H).toBe(20);
    const leg = (t: 'S' | 'M' | 'L') => SD_TIER_METRICS[t].thigh + SD_TIER_METRICS[t].shin;
    expect(leg('S')).toBeLessThan(leg('M'));
    expect(leg('M')).toBeLessThan(leg('L'));
    expect(leg('M')).toBeGreaterThanOrEqual(16.5);
    // the idle figure stands on the foot line (sole outline one row below)
    const idle = computePixelGridBounds(
      bakePitchPlayerFrameGrid({
        frameIndex: PITCH_SPRITE_ACTION_SPECS.idle.startFrame,
        appearance: makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal'),
        kitPrimary: '#1d4ed8',
        kitSecondary: '#ffffff',
        isGk: false,
      }),
    );
    expect(idle.maxY).toBe(PITCH_SPRITE_FOOT_Y + 1);
  });

  it('2. tall L-tier hair never clips, the elevated 3/4 views included', { timeout: 120_000 }, () => {
    for (const hair of ['afro', 'spiky', 'curly_top', 'man_bun'] as const) {
      const spec = resolveSdCharacterSpec({
        appearance: makePlayerAppearance('L', 3, hair, 'black', 'normal'),
        kitPrimary: '#1d4ed8',
        kitSecondary: '#ffffff',
        isGk: false,
        playerId: 'v1273-clip',
      });
      for (const action of Object.keys(PITCH_SPRITE_ACTION_SPECS) as PitchSpriteAction[]) {
        const s = PITCH_SPRITE_ACTION_SPECS[action];
        const views = PITCH_SPRITE_VIEW_ACTIONS.has(action) ? 5 : 1;
        for (let f = 0; f < s.frameCount; f += 1) {
          for (let v = 0; v < views; v += 1) {
            const info = renderSdCharacterFrame(spec, poseForFrameView(s.startFrame + f, v));
            expect(info.clippedPixels, `${hair} ${action}#${f} view ${v}`).toBe(0);
          }
        }
      }
      // the standing 3/4-back view keeps its crown (and outline) off the cell edge
      const info = renderSdCharacterFrame(spec, poseForFrameView(PITCH_SPRITE_ACTION_SPECS.idle.startFrame, 2));
      for (let x = 0; x < 64; x += 1) expect(info.grid.get(x, 0), `${hair} row 0`).toBeNull();
    }
  });

  it('3. curly high-top, man bun and headband are real, distinct, connected styles', () => {
    expect(PLAYER_HAIR_STYLE_IDS).toHaveLength(17);
    for (const h of NEW_HAIRS) expect(PLAYER_HAIR_STYLE_IDS).toContain(h);
    const front = poseForFrameView(PITCH_SPRITE_ACTION_SPECS.idle.startFrame, 3);
    const grid = (hair: PlayerHairStyleId) =>
      renderSdCharacterFrame(
        resolveSdCharacterSpec({
          appearance: makePlayerAppearance('M', 3, hair, 'dark_brown', 'normal'),
          kitPrimary: '#1d4ed8',
          kitSecondary: '#ffffff',
          isGk: false,
          playerId: 'v1273-hair',
        }),
        front,
      ).grid;
    const key = (g: ReturnType<typeof grid>) => {
      let s = '';
      for (let y = 0; y < 30; y += 1) for (let x = 0; x < 64; x += 1) s += g.get(x, y) ?? '.';
      return s;
    };
    const keys = new Set(PLAYER_HAIR_STYLE_IDS.map((h) => key(grid(h))));
    expect(keys.size).toBe(PLAYER_HAIR_STYLE_IDS.length);
    for (const h of NEW_HAIRS) expect(components(grid(h)), h).toBe(1);
    // the high-top and the bun rise above a plain short cut; the headband paints its light band
    const top = (h: PlayerHairStyleId) => computePixelGridBounds(grid(h)).minY;
    expect(top('curly_top')).toBeLessThan(top('short_neat'));
    expect(top('man_bun')).toBeLessThan(top('short_neat'));
    let band = 0;
    const hb = grid('headband');
    for (let y = 0; y < 30; y += 1) for (let x = 0; x < 64; x += 1) if (hb.get(x, y) === '#e9e7ee') band += 1;
    expect(band).toBeGreaterThanOrEqual(10);
    // clubhouse players map the new cuts onto the nearest manager-rig styles
    expect(clubhouseSpritesSrc).toMatch(/case 'curly_top':\s*return 'curly';/);
    expect(clubhouseSpritesSrc).toMatch(/case 'man_bun':/);
    expect(clubhouseSpritesSrc).toMatch(/case 'headband':/);
  });

  it('4. generated players get the new cuts in a small, deterministic share', () => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const code of ['KOR', 'BRA', 'FRA', 'NGA', 'ENG', 'ESP']) {
      for (let i = 0; i < 400; i += 1) {
        const p = { id: `v1273-gen-${code}-${i}`, nationalityCode: code, position: 'MF' as const, age: 24 };
        const a = generateFallbackPlayerAppearance(p);
        expect(generateFallbackPlayerAppearance(p)).toEqual(a);
        counts.set(a.hairStyle, (counts.get(a.hairStyle) ?? 0) + 1);
        total += 1;
        if (a.hairStyle === 'curly_top') expect(a.skin).toBeGreaterThanOrEqual(4);
      }
    }
    const fresh = NEW_HAIRS.reduce((s, h) => s + (counts.get(h) ?? 0), 0) / total;
    expect(fresh).toBeGreaterThan(0.04);
    expect(fresh).toBeLessThan(0.16);
  });
});

describe('v12.73 motion: strike timing and foot-locked gaits (render only)', () => {
  it('5. one-shot strikes: eased wind-up, the strike frame starts on its even-split moment, a held impact', () => {
    const actions = Object.keys(PITCH_ACTION_STRIKE_FRAME) as PitchSpriteAction[];
    expect(actions.length).toBeGreaterThanOrEqual(20);
    for (const a of ['throw_in', 'long_throw_in', 'foul_get_up', 'gk_getup_with_ball'] as const) {
      expect(PITCH_ACTION_STRIKE_FRAME[a]).toBeUndefined();
    }
    for (const action of actions) {
      const n = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
      const k = PITCH_ACTION_STRIKE_FRAME[action] as number;
      const shares = resolveStrikeFrameShares(action);
      expect(shares.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 9);
      // contact stays where the sim expects it: frame k begins at exactly k / n
      expect(resolveStrikeTimedFrame(action, k / n - 1e-6), action).toBe(k - 1);
      expect(resolveStrikeTimedFrame(action, k / n + 1e-6), action).toBe(k);
      if (k < n - 1) expect(shares[k] * n).toBeGreaterThanOrEqual(Math.min(PITCH_STRIKE_HOLD_FRAMES, 1.45) - 1e-9);
      // the loaded pose before the strike holds longer than the first wind-up frame
      if (k >= 2) expect(shares[k - 1]).toBeGreaterThan(shares[0]);
      // every frame plays, in order
      let last = -1;
      const seen = new Set<number>();
      for (let i = 0; i <= 400; i += 1) {
        const f = resolveStrikeTimedFrame(action, i / 400);
        expect(f).toBeGreaterThanOrEqual(last);
        last = f;
        seen.add(f);
      }
      expect(seen.size, action).toBe(n);
    }
    // the keeper's catch frames are the ones the sim snaps its contact timer to
    for (const [action, timer] of Object.entries(KEEPER_CATCH_CONTACT_TIMER) as [PitchSpriteAction, number][]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      const contact = Math.round((timer / (spec.durationSec * 1.4)) * spec.frameCount);
      expect(PITCH_ACTION_STRIKE_FRAME[action], action).toBe(contact);
    }
  });

  it('6. the longer legs swing narrower in the gaits so the planted foot never outruns the ground', () => {
    expect(SD_GAIT_HIP_SCALE).toBeLessThan(1);
    // v12.75 the open-field runs swing wider again (SD_GAIT_OPEN_HIP_SCALE) and their strides were
    // re-measured, so the planted-foot check below (not the swing scale) is what keeps them locked
    expect(SD_ACTION_POSES.jog.every((p) => p.hipSwing === SD_GAIT_OPEN_HIP_SCALE.jog)).toBe(true);
    expect(SD_ACTION_POSES.sprint.every((p) => p.hipSwing === SD_GAIT_OPEN_HIP_SCALE.sprint)).toBe(true);
    expect(SD_ACTION_POSES.dribble_run.every((p) => (p.hipSwing ?? 1) < 1)).toBe(true);
    for (const action of GAIT_FOOT_LOCK_ACTIONS) {
      const { travel, strideWorldPx } = measureGaitFootTravel(action);
      const contact = travel.reduce<number>((s, t) => s + (t ?? 0), 0);
      expect(contact / strideWorldPx, action).toBeLessThanOrEqual(0.93);
      expect(contact / strideWorldPx, action).toBeGreaterThanOrEqual(0.5);
    }
  });
});

describe('v12.73 clubhouse: per-sheet sole rows and the manager beauty pass', () => {
  it('7. players and managers keep their own sole row on the same world foot line', () => {
    expect(PLAYER_HI_RES_SOLE_EDGE_ROW).toBe(64);
    expect(MANAGER_RIG_FOOT_Y + 2).toBe(60);
    const player = resolveHiResCharacterDrawRect(100, 200, 1, PLAYER_HI_RES_SOLE_EDGE_ROW);
    const manager = resolveHiResCharacterDrawRect(100, 200, 1);
    const unit = player.size / 64;
    expect(player.y + PLAYER_HI_RES_SOLE_EDGE_ROW * unit).toBeCloseTo(manager.y + 60 * unit, 6);
  });

  it('8. the female coach: clear warm eyes and a cinched waist between relaxed arms', () => {
    const cfg = { gender: 'female', skinTone: 'light', hairStyle: 'pixie', hairColor: 'black', outfit: 'female_blazer' } as ManagerAvatarConfig;
    const src = resolveManagerRigSourceFromAvatar(cfg, '#c8102e', '#ffffff');
    const g = bakeManagerFrameGrid(src, 'front', 0, 'default', { armPose: 'walk' });
    const colors = new Set<string>();
    for (let y = 0; y < 30; y += 1) for (let x = 0; x < 64; x += 1) colors.add(g.get(x, y) ?? '');
    // a deep brown iris with a warm (never olive) gloss under dark hair
    const iris = '#3a2422';
    const gloss = mixManagerHex(iris, '#e8a274', 0.46);
    expect(colors.has(iris)).toBe(true);
    expect(colors.has(gloss)).toBe(true);
    const [r, gg, b] = [1, 3, 5].map((i) => parseInt(gloss.slice(i, i + 2), 16));
    expect(r - gg).toBeGreaterThanOrEqual(25);
    expect(gg - b).toBeGreaterThanOrEqual(10);
    // the centre run of the torso is narrowest at the waist, with the bust and the hips wider
    const run = (y: number) => {
      const solid = (x: number) => {
        const c = g.get(x, y);
        return c !== null && c !== MANAGER_RIG_OUTLINE;
      };
      let x0 = 31;
      let x1 = 32;
      while (x0 > 0 && solid(x0 - 1)) x0 -= 1;
      while (x1 < 63 && solid(x1 + 1)) x1 += 1;
      return x1 - x0 + 1;
    };
    expect(run(34)).toBeLessThanOrEqual(10);
    expect(run(31)).toBeGreaterThanOrEqual(run(34) + 4);
    expect(run(38)).toBeGreaterThanOrEqual(run(34) + 4);
  });
});

describe('v12.73.0 release', () => {
  it('9. patch notes, What\'s New window, guide and tutorial card', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.73.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.72.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.73.0"')).toBe(isInReleaseWindow('v12.73.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.68.0"'); // rolled off with v12.73.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['컬리 하이톱', '맨번', '헤어밴드', '여자 감독', '남자 감독', '발 미끄러짐']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('선수 · 감독 도트 리디자인 · 동작 타이밍 (v12.73)');
    expect(systemGuideSrc).not.toMatch(/헤어 14종|14종 헤어/);
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.73.0: 선수 · 감독 도트'),
      tutorialSrc.indexOf('v12.72.0: 원정 다득점'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).toMatch(/sm:col-span-6/);
    expect(card).toContain('V1273_HAIR_LOOKS');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const src of [whatsNewSrc, card]) expect(src).not.toMatch(/backdrop-blur|zoom:/);
  });
});
