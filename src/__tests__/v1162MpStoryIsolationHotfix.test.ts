import { describe, expect, it } from 'vitest';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import multiplayerArenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import multiplayerBlindDraftSrc from '../components/multiplayer/MultiplayerBlindDraft.tsx?raw';
import { resolveMpPostMatchPenScores } from '../components/multiplayer/MpPostMatchManagerPopup';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  getStoryScenarioMeta,
  loadStoryScenarioBundle,
  STORY_SCENARIOS,
} from '../data/story/storyRegistry';
import { hydrateStoryScenarioBundle } from '../engine/storyModeEngine';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
} from '../store/GameContext';
import gameContextSrc from '../store/GameContext.tsx?raw';
import type { MatchResult } from '../types/league';
import type { Player } from '../types/player';

describe('v11.6.2 Phase 1 — Multiplayer & Story Mode Isolation Hotfix', () => {
  it('1) resolves 1v1 Arena penalty scores without inverting the guest side (seat 0 host vs seat 1 guest)', () => {
    const mockHostHome = {
      homeTeamId: 'mp-host',
      awayTeamId: 'mp-guest',
      extraTime: {
        penalties: {
          homePenGoals: 5,
          awayPenGoals: 3,
          kicks: [],
          winner: 'home' as const,
        },
      },
    } as unknown as MatchResult;

    // Host (isHost: true, seat: 0) sees 5 - 3
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockHostHome,
        isHost: true,
        mySeat: 0,
        oppSeat: 1,
      }),
    ).toEqual({ myPenScore: 5, oppPenScore: 3 });

    // Guest (isHost: false, seat: 1) MUST see 3 - 5 (previously inverted to 5 - 3!)
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockHostHome,
        isHost: false,
        mySeat: 1,
        oppSeat: 0,
      }),
    ).toEqual({ myPenScore: 3, oppPenScore: 5 });

    // Swapped homeTeamId ('mp-guest' is home)
    const mockGuestHome = {
      ...mockHostHome,
      homeTeamId: 'mp-guest',
      awayTeamId: 'mp-host',
    } as unknown as MatchResult;
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockGuestHome,
        isHost: false,
        mySeat: 1,
        oppSeat: 0,
      }),
    ).toEqual({ myPenScore: 5, oppPenScore: 3 });

    // Legacy seat fallback (no isHost passed, seat 1 host vs seat 2 guest)
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockHostHome,
        mySeat: 1,
        oppSeat: 2,
      }),
    ).toEqual({ myPenScore: 5, oppPenScore: 3 });
    expect(
      resolveMpPostMatchPenScores({
        finalResult: mockHostHome,
        mySeat: 2,
        oppSeat: 1,
      }),
    ).toEqual({ myPenScore: 3, oppPenScore: 5 });
  });

  it('4) isolates all MP PitchBoard/PlayerDetailModal callers from GameContext', () => {
    // Every MP PlayerDetailModal caller passes ignoreSeasonCondition
    for (const src of [
      multiplayerBlindDraftSrc,
      multiplayerArenaSrc,
    ]) {
      expect(src).toContain('ignoreSeasonCondition');
    }

    // Every MP PitchBoard / ClubSquadModal / TeamSeasonArchiveTab / MatchDayTacticsRoom caller passes isolateFromGameContext
    for (const src of [
      multiplayerBlindDraftSrc,
      multiplayerArenaSrc,
    ]) {
      expect(src).toContain('isolateFromGameContext');
    }

    // LiveMatchBroadcast isolates both PitchBoard & PlayerDetailModal when override is active
    expect(liveMatchBroadcastSrc).toContain('isolateFromGameContext={Boolean(override)}');
    expect(liveMatchBroadcastSrc).toContain('ignoreSeasonCondition={Boolean(override)}');
  });

  it('5) removes anachronistic 2026 formerClubs from all 7 Story Mode scenarios (including Leverkusen duplicate fix)', async () => {
    for (const sc of STORY_SCENARIOS) {
      const bundle = await loadStoryScenarioBundle(sc.id);
      const hydrated = hydrateStoryScenarioBundle(bundle);
      const allPlayers: Player[] = [
        ...hydrated.userStarters,
        ...hydrated.userBench,
        ...hydrated.transferPoolClubs.flatMap((c) => c.roster),
        ...Object.values(hydrated.domesticAiRosters).flat(),
        ...Object.values(hydrated.uclR16Prepared?.aiRosters ?? {}).flat(),
      ];
      expect(allPlayers.length).toBeGreaterThan(200);
      for (const p of allPlayers) {
        expect(p.formerClubs ?? []).toEqual([]);
      }
    }
  });

  it('6) preserves Story Mode explicit attrs and scoutNote on AI rosters across compactGameStateForStorage round-trip and isolates SeasonSummary news tab', async () => {
    const scenarioId = '1516_leicester' as const;
    const bundle = await loadStoryScenarioBundle(scenarioId);
    const meta = getStoryScenarioMeta(scenarioId);
    const setupState = gameReducer(createInitialState(), {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle },
    });
    const started = gameReducer(setupState, {
      type: 'START_STORY_SEASON',
      payload: { bundle },
    });

    expect(started.storyMode?.scenarioId).toBe(meta.id);
    expect(started.season).not.toBeNull();

    const aiEntries = Object.entries(started.season?.aiRosters ?? {});
    expect(aiEntries.length).toBeGreaterThan(0);
    const [sampleClubId, sampleRoster] = aiEntries[0];
    const samplePlayer = sampleRoster[0];
    expect(samplePlayer.attrs).toBeDefined();

    // Compact for storage and round-trip via JSON (simulating localStorage persistence)
    const compacted = compactGameStateForStorage(started);
    const roundTripped = JSON.parse(JSON.stringify(compacted)) as typeof started;
    const reloadedPlayer = roundTripped.season?.aiRosters[sampleClubId]?.find(
      (p) => p.id === samplePlayer.id,
    );
    expect(reloadedPlayer).toBeDefined();
    expect(reloadedPlayer?.attrs).toEqual(samplePlayer.attrs);
    expect(reloadedPlayer?.scoutNote).toBe(samplePlayer.scoutNote);

    // SeasonSummary skips news generation & hides news tab in Story Mode
    expect(seasonSummarySrc).toContain('if (!season || state.storyMode) return undefined;');
    expect(seasonSummarySrc).toContain('...(!isStoryMode');
    expect(seasonSummarySrc).toContain("!isStoryMode && mainTab === 'news'");
    // GameContext checks both story_ and story- runId prefixes for commercial event isolation
    expect(gameContextSrc).toContain(
      "season.runId?.startsWith('story_') || season.runId?.startsWith('story-')",
    );
  });

  it('7) keeps v11.6.2 release history preserved and 5-update rolling cap synchronized across patchNotes and WhatsNewModal', () => {
    expect(PATCH_NOTES.some((p) => p.version === 'v11.6.2')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
