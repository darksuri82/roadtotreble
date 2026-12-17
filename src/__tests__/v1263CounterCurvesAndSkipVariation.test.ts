import { describe, expect, it } from 'vitest';
import eventModalSrc from '../components/common/ManagerEventModal.tsx?raw';
import fastSimSrc from '../components/league/FastSimModal.tsx?raw';
import tacticsRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import {
  computePitchCounterSeverity,
  counterRigidityMult,
  counterSeverityCurve,
  estimateCounterSwitchChance,
  evaluateAiPreMatchCounter,
  evaluateTacticalExposure,
  pickAutoVariedTactic,
  SKIP_AUTO_VARIATION_TRIGGER,
} from '../engine/tacticalAdaptationEngine';
import type { TacticalExposureEvaluation } from '../engine/tacticalAdaptationEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState, TacticalHistoryEntry } from '../types/game';
import type { TacticId } from '../types/league';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

function exposureAt(score: number, streak: number): TacticalExposureEvaluation {
  return {
    rawExposureScore: score,
    exposureScore: score,
    tier: score >= 72 ? 'danger' : score >= 45 ? 'warning' : 'low',
    tierLabel: '',
    consecutiveExactStreak: streak,
    exactMatchesInWindow: Math.min(8, streak),
    mitigatedByCoach: false,
    mitigatedByManager: false,
  };
}

function strengthAt(score: number, ovr: number, streak = 8) {
  return evaluateAiPreMatchCounter({
    exposure: exposureAt(score, streak),
    userTactic: 'possession',
    aiDefaultTactic: 'balanced',
    aiManager: { ovr, traitId: 'tiki_taka', preferredTactics: ['possession'] },
    rng: () => 0.99,
  });
}

function sameHistory(n: number, tactic: TacticId = 'possession'): TacticalHistoryEntry[] {
  return Array.from({ length: n }, (_, i) => ({
    formation: '4-3-3',
    tactic,
    round: i + 1,
    competition: 'league' as const,
  }));
}

// ============================================================================
// 1. counters are continuous curves — no 45 gate, no OVR tiers, no streak steps
// ============================================================================

describe('v12.63 counter curves have no steps', () => {
  it('2D severity moves smoothly across exposure and manager OVR', () => {
    for (const ovr of [72, 79.5, 80, 84.5, 85, 88, 93]) {
      let prev = computePitchCounterSeverity(0, ovr);
      for (let score = 0.5; score <= 100; score += 0.5) {
        const v = computePitchCounterSeverity(score, ovr);
        expect(Math.abs(v - prev)).toBeLessThan(0.05);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = v;
      }
    }
    for (const score of [40, 45, 60, 72, 80]) {
      let prev = computePitchCounterSeverity(score, 70);
      for (let ovr = 70.5; ovr <= 95; ovr += 0.5) {
        const v = computePitchCounterSeverity(score, ovr);
        expect(Math.abs(v - prev)).toBeLessThan(0.05);
        prev = v;
      }
    }
    // the old gate: 44 → 45 used to jump from 0 to 0.25 × intel
    expect(computePitchCounterSeverity(45, 92) - computePitchCounterSeverity(44, 92)).toBeLessThan(0.05);
    expect(computePitchCounterSeverity(30, 92)).toBe(0);
    expect(computePitchCounterSeverity(76, 92)).toBeGreaterThanOrEqual(0.9);
  });

  it('match penalties, switch chance and rigidity grow without jumps', () => {
    for (const ovr of [74, 80, 85, 88]) {
      let prevMid = strengthAt(30, ovr).userMidPenalty;
      let prevSwitch = estimateCounterSwitchChance({ exposureScore: 30, aiManagerOvr: ovr, consecutiveExactStreak: 8 });
      for (let score = 30.5; score <= 95; score += 0.5) {
        const c = strengthAt(score, ovr);
        expect(Math.abs(c.userMidPenalty - prevMid)).toBeLessThan(0.12);
        const sw = estimateCounterSwitchChance({ exposureScore: score, aiManagerOvr: ovr, consecutiveExactStreak: 8 });
        expect(Math.abs(sw - prevSwitch)).toBeLessThan(0.04);
        prevMid = c.userMidPenalty;
        prevSwitch = sw;
      }
    }
    // OVR 84 → 85 and 87 → 88 used to be tier jumps in the switch chance
    expect(
      estimateCounterSwitchChance({ exposureScore: 76, aiManagerOvr: 85 }) -
        estimateCounterSwitchChance({ exposureScore: 76, aiManagerOvr: 84 }),
    ).toBeLessThan(0.06);
    expect(
      estimateCounterSwitchChance({ exposureScore: 76, aiManagerOvr: 88 }) -
        estimateCounterSwitchChance({ exposureScore: 76, aiManagerOvr: 87 }),
    ).toBeLessThan(0.06);
    // streak 9 → 10 and 13 → 14 used to be ×1.20 / ×1.35 steps
    let prev = counterRigidityMult(80, 0);
    for (let streak = 1; streak <= 18; streak += 1) {
      const v = counterRigidityMult(80, streak);
      expect(v - prev).toBeLessThan(0.07);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(counterRigidityMult(90, 14)).toBeCloseTo(1.35, 2);
    expect(counterSeverityCurve(36)).toBe(0);
    expect(counterSeverityCurve(74)).toBe(1);
  });

  it('a sharper manager still reads more: monotone in OVR, nothing below exposure 36', () => {
    for (const score of [46, 57, 67, 76]) {
      let prev = -1;
      for (let ovr = 70; ovr <= 95; ovr += 1) {
        const sw = estimateCounterSwitchChance({ exposureScore: score, aiManagerOvr: ovr });
        expect(sw).toBeGreaterThanOrEqual(prev);
        prev = sw;
      }
    }
    expect(estimateCounterSwitchChance({ exposureScore: 36, aiManagerOvr: 95 })).toBe(0);
    expect(strengthAt(36, 95).counterStrength).toBe(0);
    expect(strengthAt(76, 92).counterStrength).toBeGreaterThan(strengthAt(76, 76).counterStrength * 2.5);
  });
});

// ============================================================================
// 2. the assistant varies skipped matches
// ============================================================================

describe('v12.63 skipped matches are varied by the assistant', () => {
  it('keeps the preferred tactic below the warning band and switches to the least-read one above it', () => {
    const calm = sameHistory(3);
    expect(
      evaluateTacticalExposure({ history: calm, formation: '4-3-3', tactic: 'possession' }).exposureScore,
    ).toBeLessThan(SKIP_AUTO_VARIATION_TRIGGER);
    expect(pickAutoVariedTactic({ history: calm, formation: '4-3-3', preferred: 'possession' })).toBe('possession');

    const read = sameHistory(6);
    const pick = pickAutoVariedTactic({ history: read, formation: '4-3-3', preferred: 'possession' });
    expect(pick).toBe('balanced');
    const before = evaluateTacticalExposure({ history: read, formation: '4-3-3', tactic: 'possession' }).exposureScore;
    const after = evaluateTacticalExposure({ history: read, formation: '4-3-3', tactic: pick }).exposureScore;
    expect(after).toBeLessThan(before - 20);

    // a balanced default falls back to the next tactic in line
    expect(pickAutoVariedTactic({ history: sameHistory(6, 'balanced'), formation: '4-3-3', preferred: 'balanced' })).toBe('possession');
  });

  function seasonReady(): GameState {
    let s = createInitialState();
    s = gameReducer(s, { type: 'START_DRAFT' });
    s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
    s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    const season = s.season!;
    return {
      ...s,
      season: {
        ...season,
        defaultTactic: 'possession',
        nextMatchTactic: null,
        staffCoach: season.staffCoach ? { ...season.staffCoach, pendingSelection: undefined } : season.staffCoach,
        pendingInjuryAlerts: [],
        pendingAwakeningAlerts: [],
        pendingPremonitionAlerts: [],
        managerEvents: season.managerEvents
          ? { ...season.managerEvents, activeEvent: null, lastResolution: null }
          : season.managerEvents,
        tacticalAdaptation: {
          history: sameHistory(8).map((h) => ({ ...h, formation: s.formation })),
          highestAlertedTier: 'danger',
          pendingAlert: null,
        },
      },
    } as GameState;
  }

  function lastLeagueTactic(s: GameState): TacticId | undefined {
    return s.season?.tacticalAdaptation?.history.filter((h) => h.competition === 'league').at(-1)?.tactic;
  }

  it('a fast round plays the varied tactic, honours an explicit pick, and can be switched off', () => {
    const base = seasonReady();
    const payload = { stopAtTransfer: false, stopAtCup: false, stopAtSpotlight: false };
    const roundBefore = base.season!.currentRound;

    const varied = gameReducer(base, { type: 'SIMULATE_ONE_FAST_ROUND', payload });
    expect(varied.season!.currentRound).toBe(roundBefore + 1);
    expect(lastLeagueTactic(varied)).toBe('balanced');

    const off = gameReducer(gameReducer(base, { type: 'SET_SKIP_AUTO_VARIATION', payload: { enabled: false } }), {
      type: 'SIMULATE_ONE_FAST_ROUND',
      payload,
    });
    expect(off.season!.skipAutoVariation).toBe(false);
    expect(lastLeagueTactic(off)).toBe('possession');

    const picked = gameReducer(gameReducer(base, { type: 'SET_NEXT_MATCH_TACTIC', payload: { tactic: 'counter' } }), {
      type: 'SIMULATE_ONE_FAST_ROUND',
      payload,
    });
    expect(lastLeagueTactic(picked)).toBe('counter');
    expect(picked.season!.nextMatchTactic).toBeNull();
  });

  it('the UI exposes the switch, the counter chance for every manager and the event odds', () => {
    expect(fastSimSrc).toContain('role="switch"');
    expect(fastSimSrc).toContain('코치 변주');
    expect(fastSimSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(tacticsRoomSrc).toContain('estimateCounterSwitchChance({');
    expect(tacticsRoomSrc).not.toContain('oppManager.ovr >= 85 && (');
    expect(seasonDashboardSrc).not.toContain('tId === season.defaultTactic ? null : tId');
    expect(eventModalSrc).toContain('성공 {Math.round(choice.successChance * 100)}%');
  });
});

describe('v12.63.0 release', () => {
  it('ships v12.63.0 in the 5-tab window with the guide and the tutorial in step', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.63.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.62.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.63.0"')).toBe(isInReleaseWindow('v12.63.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.58.0"'); // rolled off with v12.63.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b/);
    for (const label of ['곡선', '코치 변주', '성공 확률', '%']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('계단 없이 이어지는 곡선입니다(v12.63)');
    expect(systemGuideSrc).toContain('counterSwitchRange(88)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.63.0: 계단 없는 파훼 곡선'),
      tutorialSrc.indexOf('v12.62.0: 끊기지 않는 라이브 공격'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).toContain('코치 변주');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
