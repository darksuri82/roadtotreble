import { describe, expect, it } from 'vitest';
import { computeExpectedGoals, XG_BASE_AWAY, XG_BASE_HOME, XG_BASE_NEUTRAL } from '../engine/matchEngine';
import { pickSeededIndex, pickUiRandomIndex } from '../utils/uiRandom';
import arenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import blindDraftSrc from '../components/multiplayer/MultiplayerBlindDraft.tsx?raw';
import postMatchSrc from '../components/multiplayer/MpPostMatchManagerPopup.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

describe('v12.65 the host cannot re-roll a room', () => {
  it('multiplayer screens draw no Math.random', () => {
    for (const src of [blindDraftSrc, postMatchSrc]) {
      expect(src).not.toContain('Math.random');
    }
    expect(postMatchSrc).toContain('pickSeededIndex(');
    for (let i = 0; i < 50; i += 1) {
      const v = pickUiRandomIndex(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
    }
    expect(pickSeededIndex(9, 'mp-ABC-m1')).toBe(pickSeededIndex(9, 'mp-ABC-m1'));
    expect(pickUiRandomIndex(1)).toBe(0);
  });
});

describe('v12.65 fair head-to-heads', () => {
  it('neutral ground gives equal teams equal expected goals; home ground keeps its edge', () => {
    const side = { att: 80, mid: 80, def: 80, tacticBonus: 0, xgBonus: 0, oppXgPenalty: 0, possessionBonus: 0 };
    const home = computeExpectedGoals({ ...side }, { ...side });
    expect(home.lambdaHome).toBeGreaterThan(home.lambdaAway);
    const neutral = computeExpectedGoals({ ...side, neutralVenue: true }, { ...side });
    expect(neutral.lambdaHome).toBeCloseTo(neutral.lambdaAway, 10);
    expect(XG_BASE_NEUTRAL).toBeCloseTo((XG_BASE_HOME + XG_BASE_AWAY) / 2, 10);
    expect(arenaSrc).toContain('neutralVenue: true');
    expect(arenaSrc).toContain('neutralVenue\n');
  });
});

describe('v12.65.0 release', () => {
  it('ships v12.65.0 in the 5-tab window with the guide and the tutorial in step', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.65.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.64.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.65.0"')).toBe(isInReleaseWindow('v12.65.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.60.0"'); // rolled off with v12.65.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b/);
    for (const label of ['잠금', '중립', '맞대결', '트레이드', '방장']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('홈 이점이 없는 중립 경기장');
  });
});
