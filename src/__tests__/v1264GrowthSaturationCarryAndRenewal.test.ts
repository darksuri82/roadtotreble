import { describe, expect, it } from 'vitest';
import {
  AWAKENING_PACE_MULT,
  AWAKENING_SEASON_CARRY_CAP,
  AWAKENING_SEASON_CARRY_RATIO,
  carryAwakeningProgressIntoNewSeason,
  getAwakeningSeasonSaturationMult,
} from '../engine/awakeningEngine';
import awakeningSrc from '../engine/awakeningEngine.ts?raw';
import { getActiveRenewalRatio, getClassicRenewalCostM } from '../engine/offseasonEngine';
import dynastySrc from '../store/dynastyReducerHelpers.ts?raw';
import type { Player } from '../types/player';
import type { Phase2HandoffState } from '../types/phase2';
import { compactGameStateForStorage, createInitialState, gameReducer } from '../store/GameContext';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import trainingSrc from '../components/league/TrainingGroundTab.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

describe('v12.64 awakening is a reward, not a stream', () => {
  it('each awakening already earned this season slows the next one, smoothly and never to zero', () => {
    expect(getAwakeningSeasonSaturationMult(0)).toBe(1);
    let prev = 1;
    for (let n = 1; n <= 6; n += 1) {
      const v = getAwakeningSeasonSaturationMult(n);
      expect(v).toBeLessThan(prev);
      expect(v).toBeGreaterThan(0.1);
      prev = v;
    }
    expect(getAwakeningSeasonSaturationMult(1)).toBeCloseTo(0.556, 2);
    expect(getAwakeningSeasonSaturationMult(Number.NaN)).toBe(1);
    expect(AWAKENING_PACE_MULT).toBeGreaterThan(0.7);
    expect(AWAKENING_PACE_MULT).toBeLessThan(1);
    // applied to the focused pace, story focus players exempt
    expect(awakeningSrc).toContain('if (!isStoryFocusPlayer) delta *= seasonSaturationMult * AWAKENING_PACE_MULT;');
  });

  it('part of an unfinished gauge stays with players still at the club', () => {
    const squad = [
      { id: 'a', awakening: undefined },
      { id: 'b', awakening: undefined },
      { id: 'c', awakening: { ovrGain: 4 } },
      null,
    ] as unknown as Pick<Player, 'id' | 'awakening'>[];
    const carried = carryAwakeningProgressIntoNewSeason({ a: 80, b: 200, c: 90, gone: 95 }, squad);
    expect(carried.a).toBeCloseTo(80 * AWAKENING_SEASON_CARRY_RATIO, 2);
    expect(carried.b).toBe(AWAKENING_SEASON_CARRY_CAP); // capped
    expect(carried.c).toBeUndefined(); // already awakened (lifetime 1x)
    expect(carried.gone).toBeUndefined(); // left the club
    expect(carryAwakeningProgressIntoNewSeason(undefined, squad)).toEqual({});
    expect(carryAwakeningProgressIntoNewSeason({ a: Number.NaN, b: -5 }, squad)).toEqual({});
    expect(AWAKENING_SEASON_CARRY_CAP).toBeLessThan(50);
    expect(dynastySrc).toContain('awakeningProgressByPlayerId: carryAwakeningProgressIntoNewSeason(');
  });
});

describe('v12.64 renewal fees follow a curve', () => {
  it('keeps the old anchors and removes the jumps between them', () => {
    expect(getActiveRenewalRatio(80)).toBe(0.48);
    expect(getActiveRenewalRatio(82)).toBe(0.48);
    expect(getActiveRenewalRatio(89)).toBe(0.82);
    expect(getActiveRenewalRatio(90)).toBe(0.9);
    expect(getActiveRenewalRatio(95)).toBe(0.9);
    let prev = getActiveRenewalRatio(80);
    for (let ovr = 80.5; ovr <= 95; ovr += 0.5) {
      const v = getActiveRenewalRatio(ovr);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(v - prev).toBeLessThan(0.045);
      prev = v;
    }
    // the old 84 → 85 (+0.08) and 86 → 87 (+0.12) steps are now spread out
    expect(getActiveRenewalRatio(85) - getActiveRenewalRatio(84)).toBeLessThan(0.06);
    expect(getActiveRenewalRatio(87) - getActiveRenewalRatio(86)).toBeLessThan(0.07);
  });

  it('Era Classic fees rise with OVR instead of three steps', () => {
    expect(getClassicRenewalCostM(85)).toBe(78);
    expect(getClassicRenewalCostM(89)).toBe(78);
    expect(getClassicRenewalCostM(95)).toBe(105);
    expect(getClassicRenewalCostM(99)).toBe(110);
    for (let ovr = 86; ovr <= 99; ovr += 1) {
      expect(getClassicRenewalCostM(ovr) - getClassicRenewalCostM(ovr - 1)).toBeLessThanOrEqual(5);
      expect(getClassicRenewalCostM(ovr)).toBeGreaterThanOrEqual(getClassicRenewalCostM(ovr - 1));
    }
  });
});

describe('v12.64 career save stays small at season end', () => {
  it('drops the duplicated season-end handoff from the save once the qualifier table is stored', () => {
    let s = createInitialState();
    s = gameReducer(s, { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    expect(s.season).toBeTruthy();
    const handoff = { version: 3, qualified: true } as unknown as Phase2HandoffState;
    const withSummary = {
      ...s,
      phase2Handoff: handoff,
      season: { ...s.season!, uclQualifiedSummary: [] },
    };
    expect(compactGameStateForStorage(withSummary).phase2Handoff).toBeNull();
    const withoutSummary = { ...s, phase2Handoff: handoff };
    expect(compactGameStateForStorage(withoutSummary).phase2Handoff).toBe(handoff);
    expect(
      compactGameStateForStorage(withoutSummary, { aggressive: true }).phase2Handoff,
    ).toBeNull();
  });
});

describe('v12.64.0 release', () => {
  it('ships v12.64.0 in the 5-tab window with the guide, the training tab and the tutorial in step', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.64.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.63.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.64.0"')).toBe(isInReleaseWindow('v12.64.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.59.0"'); // rolled off with v12.64.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b/);
    for (const label of ['각성', '게이지', '재계약', '25%']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('이어지는 게이지 (v12.64)');
    for (const src of [systemGuideSrc, trainingSrc, tutorialSrc]) {
      expect(src).not.toContain('약 26~33경기');
      expect(src).not.toContain('약 56~76경기');
    }
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.64.0: 한 시즌에 몰리지 않는 각성'),
      tutorialSrc.indexOf('v12.43.0: 📈 성장 기록 탭 미리보기'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).toContain('25%');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
