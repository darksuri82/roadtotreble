import { describe, expect, it } from 'vitest';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import multiplayerArenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import multiplayerLobbySrc from '../components/multiplayer/MultiplayerLobby.tsx?raw';
import storyChecklistTrackerSrc from '../components/story/StoryChecklistTracker.tsx?raw';
import storyIntroModalSrc from '../components/story/StoryIntroModal.tsx?raw';
import storyModeHubSrc from '../components/story/StoryModeHub.tsx?raw';
import { STORY_PIXEL_BACKDROP_IDS } from '../components/story/StoryPixelSceneSvg';
import storyPixelSceneSvgSrc from '../components/story/StoryPixelSceneSvg.tsx?raw';
import storySetupScreenSrc from '../components/story/StorySetupScreen.tsx?raw';
import storySummaryCardSrc from '../components/story/StorySummaryCard.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { STORY_SCENARIOS } from '../data/story/storyRegistry';

const ALL_MP_TSX_SOURCES = import.meta.glob<string>(
  '../components/multiplayer/**/*.tsx',
  { query: '?raw', import: 'default', eager: true },
);

describe('v11.7.1 Phase 4 — Multiplayer League & Story Mode UX / Pixel / Modal Polish', () => {
  it('1. Multiplayer lobby & arena phone guards, zero missing ignoreSeasonCondition', () => {
    // 360px mobile overflow guards across the multiplayer lobby & 1v1 Arena
    expect(multiplayerLobbySrc).toContain('grid-cols-1 gap-3.5 md:grid-cols-2');
    expect(multiplayerArenaSrc).toContain('whitespace-nowrap');

    // Every <PlayerDetailModal ... /> invocation in src/components/multiplayer/ MUST pass ignoreSeasonCondition
    let totalDetailModals = 0;
    const missingIgnore: string[] = [];
    for (const [relPath, src] of Object.entries(ALL_MP_TSX_SOURCES)) {
      const matches = src.match(/<PlayerDetailModal[\s\S]*?\/>/g) ?? [];
      for (const m of matches) {
        totalDetailModals += 1;
        if (!m.includes('ignoreSeasonCondition')) {
          missingIgnore.push(relPath);
        }
      }
    }
    expect(totalDetailModals).toBeGreaterThanOrEqual(3);
    expect(missingIgnore).toEqual([]);
  });

  it('2. Story Mode 7 scenarios pixel backdrops, dark slate chrome, checklist training badges & zero single-only UI', () => {
    // All 7 scenarios & every slide backdrop mapped in STORY_PIXEL_BACKDROP_IDS
    expect(STORY_SCENARIOS.length).toBe(7);
    const supportedBackdrops = new Set(STORY_PIXEL_BACKDROP_IDS);
    for (const scenario of STORY_SCENARIOS) {
      expect(scenario.introSlides.length).toBeGreaterThan(0);
      for (const slide of scenario.introSlides) {
        expect(
          supportedBackdrops.has(slide.backdrop),
          `Scenario ${scenario.id} backdrop "${slide.backdrop}" must be supported by StoryPixelSceneSvg`,
        ).toBe(true);
      }
    }

    // StoryPixelSceneSvg crisp pixel rendering & 7 signature stadium motifs
    expect(storyPixelSceneSvgSrc).toContain('pixel-crisp');
    expect(storyPixelSceneSvgSrc).toContain('shapeRendering="crispEdges"');
    for (const stadiumBackdrop of [
      'king_power_night',
      'old_trafford_night',
      'white_hart_lane',
      'highbury_unbeaten',
      'calderon_fortress',
      'bayarena_unbeaten',
      'san_siro_treble',
    ]) {
      expect(storyPixelSceneSvgSrc).toContain(stadiumBackdrop);
    }

    // Unified chrome tokens across Story Mode screens & modals
    for (const src of [
      storyModeHubSrc,
      storyIntroModalSrc,
      storySetupScreenSrc,
      storyChecklistTrackerSrc,
      storySummaryCardSrc,
    ]) {
      // v11.8.0: blue-slate hex chrome replaced by the shared matte-charcoal design tokens
      expect(src).toContain('border-line');
      expect(src).not.toMatch(/#0e141d|#0b1018|bg-slate-9(00|50)/);
    }

    // Intro modal single scroll container
    expect(storyIntroModalSrc).toContain('modal-panel');
    expect(storyIntroModalSrc).toContain('modal-scroll');
    expect(storyIntroModalSrc).toContain('overscroll-contain touch-pan-y');

    // StoryChecklistTracker training/awakening concise indicators
    expect(storyChecklistTrackerSrc).toContain('focusedDevelopmentPlayerIds');
    expect(storyChecklistTrackerSrc).toContain('awakeningPremonitions');
    expect(storyChecklistTrackerSrc).toContain('⚡꿈틀');
    expect(storyChecklistTrackerSrc).toContain('MAX_FOCUSED_DEVELOPMENT_PLAYERS');

    // StorySummaryCard must not expose single-player daily ranking submission or news tabs
    expect(storySummaryCardSrc).not.toContain('submit_global_hof_ranking');
    expect(storySummaryCardSrc).not.toContain('글로벌 랭킹 등록');
    expect(storySummaryCardSrc).not.toContain('뉴스·여론');
  });

  it("3. Release docs & What's New strict 5-update rolling cap synced", () => {
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PATCH_NOTES[0].tag).toBe('LATEST');
    expect(PATCH_NOTES.some((e) => e.version === 'v11.7.1')).toBe(true);

    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(WHATS_NEW_MAX_UPDATES);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);

    const latestTabId = `v${CURRENT_APP_VERSION.replace(/^v/, '').replace(/\./g, '')}`;
    expect(whatsNewSrc).not.toContain("activeTab === 'v1160'");
    expect(whatsNewSrc).toContain(`activeTab === '${latestTabId}'`);
  });
});
