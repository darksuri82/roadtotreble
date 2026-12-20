import { beforeAll, describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import infoHelpSrc from '../components/common/InfoHelpButton.tsx?raw';
import pitchBoardSrc from '../components/common/PitchBoard.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  INIESTA_ESCAPE_POSES,
  PRESS_ESCAPE_LOCK_SEC,
  PRESS_ESCAPE_READ_CARRY,
  resolvePressEscapeRead,
} from '../engine/pitchBallMastery';
import {
  resolveFallGivenStumbleChance,
  resolveShoulderBumpEdge,
  resolveShoulderBumpKeep,
  resolveStumbleChance,
  STUMBLE_FALL_MAX,
  STUMBLE_P_MAX,
} from '../engine/pitchDefenderFooting';
import { resolveDeepCalmRiskCaution } from '../engine/pitchEpvDecision';
import {
  INDIVIDUAL_LICENSE_SOFT_CAP,
  resolveFreedomImproviseGain,
  resolveIndividualLicense,
  resolvePositionImproviseRoom,
} from '../engine/pitchIndividualLicense';
import type { LicenseProfile } from '../engine/pitchIndividualLicense';
import { resolveLiveMomentSlowMoGain } from '../engine/pitchLiveResolve';
import { PITCH_SPRITE_ACTION_SPECS } from '../engine/pitchPixelSprites';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import { resolvePassExecutionError } from '../engine/pitchSkillBallPhysics';
import { FIRST_TIME_PRESS_CUE, resolveFirstTimeChance } from '../engine/pitchTeamplayCombo';
import {
  evaluateHorizontalSwipe,
  resolveSwipeAxisLock,
  resolveSwipeDragOffset,
  SWIPE_DRAG_MAX_PX,
} from '../hooks/useTabSwipeAndKeys';
import type { TeamStyleLevels } from '../types/tactics';
import { RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';

const winger: LicenseProfile = {
  attrs: { dri: 92 },
  playstyles: ['inverted_winger'],
  subPosition: 'LW',
  isFocalPoint: false,
  dribbleBias: 0.85,
};
const plainCm: LicenseProfile = { attrs: { dri: 72 }, playstyles: [], subPosition: 'CM', isFocalPoint: false, dribbleBias: 0.3 };
const plainCb: LicenseProfile = { attrs: { dri: 60 }, playstyles: [], subPosition: 'CB', isFocalPoint: false, dribbleBias: 0.1 };
// Vitest blanks CSS imports (even `?raw`), so the stylesheet is read from disk.
let indexCss = '';
beforeAll(async () => {
  const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(
    /* @vite-ignore */ ['node', 'fs'].join(':')
  );
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
});
const shift = (freedom: number): TeamStyleLevels => ({ freedom }) as unknown as TeamStyleLevels;

describe('v12.76 tactical order: the individual licence follows freedom, style, position and tactic', () => {
  it('freedom lifts improvisation gently around the default and sharply only at the top', () => {
    const g = [-2, -1, 0, 1, 2].map(resolveFreedomImproviseGain);
    for (let i = 1; i < g.length; i += 1) expect(g[i]).toBeGreaterThan(g[i - 1]);
    expect(g[2]).toBeCloseTo(1, 6);
    expect(g[4] - g[3]).toBeGreaterThan((g[3] - g[2]) * 2);
  });

  it('an elite winger has far more licence than a plain midfielder or centre-back, but stays under the soft cap', () => {
    const doc = { tactic: 'balanced' as const };
    const w = resolveIndividualLicense(winger, doc);
    const cm = resolveIndividualLicense(plainCm, doc);
    const cb = resolveIndividualLicense(plainCb, doc);
    expect(w).toBeGreaterThan(cm * 3);
    expect(cm).toBeGreaterThan(cb);
    const wMax = resolveIndividualLicense(winger, { tactic: 'balanced', styleShift: shift(2) });
    expect(wMax).toBeGreaterThan(w);
    expect(wMax).toBeLessThan(INDIVIDUAL_LICENSE_SOFT_CAP);
    expect(resolvePositionImproviseRoom('GK')).toBe(0);
  });
});

describe('v12.76 the defender: shoulder bumps and the rare wrong-foot fall', () => {
  it('stumble and fall chances rise continuously with the score and stay capped', () => {
    let prev = -1;
    for (let sc = 0; sc <= 2; sc += 0.05) {
      const p = resolveStumbleChance(sc);
      expect(p).toBeGreaterThanOrEqual(prev);
      expect(p).toBeLessThanOrEqual(STUMBLE_P_MAX);
      prev = p;
    }
    expect(resolveStumbleChance(0)).toBe(0);
    expect(resolveFallGivenStumbleChance(5)).toBe(STUMBLE_FALL_MAX);
  });

  it('a stronger man holds the bump: the edge decides who keeps his pace', () => {
    const strongCarrier = resolveShoulderBumpKeep(resolveShoulderBumpEdge(92, 80, 70, 78));
    const strongDefender = resolveShoulderBumpKeep(resolveShoulderBumpEdge(70, 80, 92, 88));
    expect(strongCarrier.carrier).toBeGreaterThan(strongDefender.carrier);
    expect(strongDefender.defender).toBeGreaterThan(strongCarrier.defender);
  });
});

describe('v12.76 passing: calm execution and a deep passer reading the risky ball', () => {
  const passer = { profile: { attrs: { pas: 66, cro: 60, iq: 66 }, synergyWithSlot: [] }, staminaPct: 100 } as never;
  it('an unpressured ground pass is struck cleaner than a pressed one; the long ball keeps its risk', () => {
    expect(resolvePassExecutionError(passer, 'ground_pass', 0)).toBeLessThan(resolvePassExecutionError(passer, 'ground_pass', 0.5));
    expect(resolvePassExecutionError(passer, 'long_switch', 0)).toBeGreaterThan(resolvePassExecutionError(passer, 'ground_pass', 0));
  });

  it('deep caution is full for the deepest unpressed man, gone when pressed or past halfway', () => {
    expect(resolveDeepCalmRiskCaution(0.1, 0)).toBeCloseTo(1, 6);
    expect(resolveDeepCalmRiskCaution(0.1, 1)).toBe(0);
    expect(resolveDeepCalmRiskCaution(0.6, 0)).toBe(0);
    const mid = resolveDeepCalmRiskCaution(0.33, 0.2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});

describe('v12.76 Wengerball and Iniesta: contextual reads', () => {
  it('a man closing on the receiver lifts the ground lay-off, not the volley', () => {
    const accent = {
      oneTouch: 0.4, backheel: 0.1, flick: 0.1, dummy: 0.1, knockdown: 0.1, chip: 0.1, divingTapIn: 0.1, chestLayoff: 0.1,
      scoopChip: 0.1, outsideBoot: 0.1, noLook: 0.1, volley: 0.2, nearBoxFocus: 0.5, chainMax: 4,
    } as never;
    const base = { accent, skill: 0.6, understanding: 0.5, depth: 0.35, chainLength: 0 };
    const calm = resolveFirstTimeChance({ ...base, kind: 'one_touch', pressure01: 0 });
    const pressed = resolveFirstTimeChance({ ...base, kind: 'one_touch', pressure01: 1 });
    expect(pressed).toBeGreaterThan(calm * (1 + FIRST_TIME_PRESS_CUE * 0.5));
    expect(resolveFirstTimeChance({ ...base, kind: 'first_time_volley', pressure01: 1 })).toBeCloseTo(
      resolveFirstTimeChance({ ...base, kind: 'first_time_volley', pressure01: 0 }),
      9,
    );
  });

  it('press-escape reads cover the new bodies, each with a lock and its own carry', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i += 1) {
      const u = (i + 0.5) / 400;
      for (const ctx of [
        { turnRad: 0.3, presserClosingMs: 3, presserLunge01: 0, carrierSpeedMs: 5 },
        { turnRad: 2.2, presserClosingMs: 6, presserLunge01: 0, carrierSpeedMs: 1 },
        { turnRad: 1.7, presserClosingMs: 2, presserLunge01: 1, carrierSpeedMs: 0.5 },
      ]) {
        const read = resolvePressEscapeRead({ ...ctx, mastery: 0.9, composure: 90, iq: 90, u });
        expect(PRESS_ESCAPE_LOCK_SEC[read]).toBeGreaterThan(0.3);
        seen.add(read);
      }
    }
    for (const pose of INIESTA_ESCAPE_POSES) {
      expect(seen.has(pose)).toBe(true);
      expect(PRESS_ESCAPE_READ_CARRY[pose].reachM).toBeGreaterThan(1);
    }
    expect(seen.has('escape_spin_turn') || seen.has('escape_outside_hook')).toBe(true);
  });

  it('the 12 new bodies are appended to the sprite library with their strip lengths', () => {
    // v12.85 the motion library follows these (from its first body)
    const added = PITCH_SPRITE_ACTIONS.slice(
      PITCH_SPRITE_ACTIONS.indexOf('escape_spin_turn') + 1,
      PITCH_SPRITE_ACTIONS.indexOf('trap_back_to_goal_hold'),
    );
    expect(added).toEqual([
      'stumble_skid',
      'slip_sit_fall',
      'slip_sprawl_fall',
      'scramble_get_up',
      'shoulder_bump_impact',
      ...INIESTA_ESCAPE_POSES,
    ]);
    for (const a of added) expect(PITCH_SPRITE_ACTION_SPECS[a].frameCount).toBeGreaterThanOrEqual(6);
  });
});

describe('v12.76 broadcast pace, touch and fullscreen', () => {
  it('slow-motion is earned by the size of the chance (none for a half-chance)', () => {
    expect(resolveLiveMomentSlowMoGain(0.18)).toBe(0);
    expect(resolveLiveMomentSlowMoGain(0.5)).toBe(1);
    expect(resolveLiveMomentSlowMoGain(0.33)).toBeGreaterThan(resolveLiveMomentSlowMoGain(0.26));
    // a trick or a shot in flight no longer slows normal play
    expect(pitchMatch2dSrc).not.toMatch(/sim\.director\?\.stage === 'shot_flight'\)\)\s*\?\s*0\.86/);
  });

  it('swipe locks its axis early, follows the finger with a bounded drag, and keeps the v11.8.5 thresholds', () => {
    expect(resolveSwipeAxisLock(4, 3)).toBeNull();
    expect(resolveSwipeAxisLock(14, 4)).toBe('h');
    expect(resolveSwipeAxisLock(8, 12)).toBe('v');
    expect(Math.abs(resolveSwipeDragOffset(2000))).toBeLessThanOrEqual(SWIPE_DRAG_MAX_PX);
    expect(resolveSwipeDragOffset(-40)).toBeLessThan(0);
    expect(evaluateHorizontalSwipe(-55, 0)).toBeNull();
    expect(evaluateHorizontalSwipe(-56, 0)).toBe('left');
  });

  it('taps land where the finger is: no spill, no click-through, no jump', () => {
    expect(infoHelpSrc).toContain('swallowNextClick');
    expect(pitchBoardSrc).toContain('sm:hidden h-[46px] rounded-lg border border-line/40');
    const base = indexCss.slice(indexCss.indexOf('@layer base {'), indexCss.indexOf('@layer components {'));
    expect(base).toContain('touch-action: manipulation;');
  });

  it('the 2D pitch has a one-click fullscreen with a fallback and a compact HUD', () => {
    expect(pitchMatch2dSrc).toContain('requestFullscreen');
    expect(pitchMatch2dSrc).toContain("'fallback'");
    expect(pitchMatch2dSrc).toContain('fixed inset-0 z-[95]');
    expect(pitchMatch2dSrc).toContain('PITCH_CANVAS_MAX_BACKING_PX');
    expect(liveBroadcastSrc).toContain('onFullscreenHudSlot={setPitchHudSlot}');
    expect(liveBroadcastSrc).toContain('createPortal(');
    for (const src of [pitchMatch2dSrc, liveBroadcastSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toMatch(/\bzoom:/);
    }
  });
});

describe('v12.76.0 release', () => {
  it('patch notes, What\'s New window, guide and tutorial card', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.76.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.75.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.76.0"')).toBe(isInReleaseWindow('v12.76.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.71.0"'); // rolled off with v12.76.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['자유도', '마지막 수비수', '어깨', '넘어', '패스', '벵거볼', '이니에스타', '슬로모션', '전체화면', 'ESC', '스와이프']) {
      expect(note).toContain(label);
    }
    expect(systemGuideSrc).toContain('전술 질서 · 끝까지 붙는 수비 · 이니에스타 탈압박 · 전체화면 (v12.76)');
    const card = tutorialSrc.slice(tutorialSrc.indexOf('v12.76.0: 전술 질서'), tutorialSrc.indexOf('v12.75.0: 넓어진 보폭'));
    expect(card.length).toBeGreaterThan(300);
    expect(card).toMatch(/sm:col-span-6/);
    expect(card).toContain('V1276_ACTIONS');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const src of [whatsNewSrc, card]) expect(src).not.toMatch(/backdrop-blur|zoom:|neon/);
  });
});
