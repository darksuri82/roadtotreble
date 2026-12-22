import { describe, expect, it } from 'vitest';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import squadManagerModalSrc from '../components/league/SquadManagerModal.tsx?raw';
import trainingGroundTabSrc from '../components/league/TrainingGroundTab.tsx?raw';
import transferMarketModalSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  loadStoryScenarioBundle,
  STORY_SCENARIOS,
} from '../data/story/storyRegistry';
import {
  evaluateFocusedDevConditionStatus,
  evaluatePostMatchAwakening,
  PREMONITION_PROGRESS_THRESHOLD,
} from '../engine/awakeningEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  buildInitialStoryFocusedPlayerIds,
  hydrateStoryScenarioBundle,
} from '../engine/storyModeEngine';
import {
  evaluateCoreAceNfsStatus,
  getClubCoreAceIds,
  rollTransferHijackingEvent,
  spinTransferClubs,
} from '../engine/transferEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { PlayerSeasonStats } from '../types/league';

function makeStats(
  playerId: string,
  avgRating: number,
  appearances = 14,
  goals = 6,
  assists = 5,
): PlayerSeasonStats {
  return {
    playerId,
    playerName: playerId,
    teamId: USER_CLUB_ID,
    teamName: 'Story Club',
    teamShortName: 'STR',
    teamPrimaryColor: '#000',
    teamSecondaryColor: '#fff',
    isUserTeam: true,
    position: 'MF',
    mainPositions: ['CAM'],
    ovr: 86,
    appearances,
    starts: appearances,
    subAppearances: 0,
    minutesPlayed: appearances * 90,
    goals,
    assists,
    xgSum: goals * 0.85,
    cleanSheets: 6,
    momCount: 4,
    ratingSum: avgRating * appearances,
    avgRating,
    positionCounts: { CAM: appearances },
    isLegend: false,
  };
}

describe('v11.6.3 Phase 2 — Story Mode Core Compatibility & Awakening Resonance', () => {
  it('1) auto-populates Training Ground focusedDevelopmentPlayerIds across all 7 Story scenarios at kickoff', async () => {
    for (const sc of STORY_SCENARIOS) {
      const bundle = await loadStoryScenarioBundle(sc.id);
      const setup = gameReducer(createInitialState(), {
        type: 'ENTER_STORY_SETUP',
        payload: { bundle },
      });
      const started = gameReducer(setup, {
        type: 'START_STORY_SEASON',
        payload: { bundle },
      });

      const focused = started.season?.focusedDevelopmentPlayerIds ?? [];
      expect(focused.length).toBeGreaterThanOrEqual(1);
      expect(focused.length).toBeLessThanOrEqual(2);

      // Every pre-assigned player must be part of the user's squad & eligible (<= 89 OVR)
      const squadIds = new Set(
        [...started.starters, ...started.bench]
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .map((p) => p.id),
      );
      for (const id of focused) {
        expect(squadIds.has(id)).toBe(true);
      }

      // Confirm helper matches reducer output
      const expected = buildInitialStoryFocusedPlayerIds({
        starters: started.starters,
        bench: started.bench,
        awakeningFocusPlayerIds: bundle.awakeningFocusPlayerIds,
        missionKeyPlayerIds: bundle.missionKeyPlayerIds,
      });
      expect(focused).toEqual(expected);
    }

    // Specific iconic check: 07-08 Man Utd pre-assigns Park Ji-sung; 23-24 Leverkusen pre-assigns Wirtz
    const manutd = await loadStoryScenarioBundle('0708_manutd');
    const muSetup = gameReducer(createInitialState(), {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle: manutd },
    });
    const muStart = gameReducer(muSetup, {
      type: 'START_STORY_SEASON',
      payload: { bundle: manutd },
    });
    expect(muStart.season?.focusedDevelopmentPlayerIds).toContain(
      manutd.missionTargets.parkId,
    );

    const lev = await loadStoryScenarioBundle('2324_leverkusen');
    const levSetup = gameReducer(createInitialState(), {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle: lev },
    });
    const levStart = gameReducer(levSetup, {
      type: 'START_STORY_SEASON',
      payload: { bundle: lev },
    });
    expect(levStart.season?.focusedDevelopmentPlayerIds).toContain(
      lev.awakeningFocusPlayerIds[0],
    );
  });

  it('2) harmonizes Story focus resonance for OVR 85-89 stars (e.g. Wirtz OVR 86) with 2 synergy lines without altering Single-Player hard mode', async () => {
    const bundle = await loadStoryScenarioBundle('2324_leverkusen');
    const hydrated = hydrateStoryScenarioBundle(bundle);
    const wirtzId = bundle.awakeningFocusPlayerIds[0];
    const wirtzIdx = hydrated.userStarters.findIndex((p) => p.id === wirtzId);
    expect(wirtzIdx).toBeGreaterThanOrEqual(0);
    const wirtz = hydrated.userStarters[wirtzIdx];
    expect(wirtz.ovr).toBeGreaterThanOrEqual(85);

    const twoLineSyn = {
      slotIndex: wirtzIdx,
      playerId: wirtz.id,
      neighborBonus: 1,
      managerBonus: 0,
      totalBonus: 1,
      baseEffectiveOvr: wirtz.ovr,
      effectiveOvrWithSynergy: wirtz.ovr + 1,
      neighborLinks: 2,
      lineCount: 2,
      reasons: [],
    };

    // Single-Player (isStoryFocus: false) preserves v10.3.4 strict OVR 85-89 hard mode & 4-line gate
    const soloCond = evaluateFocusedDevConditionStatus({
      player: wirtz,
      slotIndex: wirtzIdx,
      formation: hydrated.meta.defaultFormation,
      slotSynergy: twoLineSyn,
      managerTraitId: hydrated.meta.managerTraitOptions[0].traitId,
      seasonAvgRating: 7.4,
      isStoryFocus: false,
    });
    expect(soloCond.isHighOvrHardMode).toBe(true);
    expect(soloCond.canReachPremonition).toBe(false);

    // Story Mode (isStoryFocus: true) unlocks Story resonance & 2-line premonition gate
    const storyCond = evaluateFocusedDevConditionStatus({
      player: wirtz,
      slotIndex: wirtzIdx,
      formation: hydrated.meta.defaultFormation,
      slotSynergy: twoLineSyn,
      managerTraitId: hydrated.meta.managerTraitOptions[0].traitId,
      seasonAvgRating: 7.4,
      isStoryFocus: true,
    });
    expect(storyCond.isHighOvrHardMode).toBe(false);
    expect(storyCond.isStoryFocusResonance).toBe(true);
    expect(storyCond.canReachPremonition).toBe(true);
    expect(storyCond.paceLabel).toContain('스토리 공명');

    // Stage 1 -> 2 reaches 100% premonition (never stalls at 95%)
    const chem = calculateChemistry(
      hydrated.meta.defaultFormation,
      hydrated.userStarters,
      hydrated.meta.defaultTactic,
      hydrated.meta.managerTraitOptions[0].traitId,
    );
    const premRes = evaluatePostMatchAwakening({
      starters: hydrated.userStarters,
      bench: hydrated.userBench,
      formation: hydrated.meta.defaultFormation,
      matchPlayedNumber: 12,
      round: 12,
      competition: 'league',
      ratingsByPlayerId: { [wirtz.id]: 7.9 },
      goalsByPlayerId: { [wirtz.id]: 1 },
      assistsByPlayerId: { [wirtz.id]: 1 },
      minutesByPlayerId: { [wirtz.id]: 90 },
      cleanSheet: false,
      allPlayerStats: { [wirtz.id]: makeStats(wirtz.id, 7.6, 12, 6, 6) },
      slotSynergies: { ...chem.slotSynergies, [wirtzIdx]: twoLineSyn },
      managerTraitId: hydrated.meta.managerTraitOptions[0].traitId,
      storyFocusPlayerIds: [wirtz.id],
      focusedPlayerIds: [wirtz.id],
      awakeningProgressByPlayerId: { [wirtz.id]: 93 },
      rng: () => 0.99,
    });
    expect(premRes.nextProgressByPlayerId?.[wirtz.id]).toBe(
      PREMONITION_PROGRESS_THRESHOLD,
    );
    expect(premRes.premonitionTriggered).toBe(true);
    expect(premRes.newPremonition?.playerId).toBe(wirtz.id);

    // Stage 2 -> 3 ignites permanent awakening reliably on decisive MOM match
    const igniteRes = evaluatePostMatchAwakening({
      starters: hydrated.userStarters,
      bench: hydrated.userBench,
      formation: hydrated.meta.defaultFormation,
      matchPlayedNumber: 15,
      round: 15,
      competition: 'league',
      ratingsByPlayerId: { [wirtz.id]: 8.4 },
      goalsByPlayerId: { [wirtz.id]: 2 },
      assistsByPlayerId: { [wirtz.id]: 1 },
      minutesByPlayerId: { [wirtz.id]: 90 },
      cleanSheet: false,
      allPlayerStats: { [wirtz.id]: makeStats(wirtz.id, 7.7, 15, 9, 8) },
      slotSynergies: { ...chem.slotSynergies, [wirtzIdx]: twoLineSyn },
      managerTraitId: hydrated.meta.managerTraitOptions[0].traitId,
      storyFocusPlayerIds: [wirtz.id],
      focusedPlayerIds: [wirtz.id],
      existingPremonitions: { [wirtz.id]: premRes.newPremonition! },
      momPlayerId: wirtz.id,
      rng: () => 0.12,
    });
    expect(igniteRes.triggered).toBe(true);
    expect(igniteRes.awakenedPlayer?.id).toBe(wirtz.id);
    expect(igniteRes.awakenedPlayer!.ovr).toBeGreaterThan(wirtz.ovr);
  });

  it('3) preserves Story Mode era transfer roulette isolation, NFS ace lock rules, and zero hijacking', async () => {
    const bundle = await loadStoryScenarioBundle('1516_leicester');
    const hydrated = hydrateStoryScenarioBundle(bundle);
    const poolIds = new Set(hydrated.transferPoolClubs.map((c) => c.club.id));

    const rolled = spinTransferClubs({
      userLeagueId: hydrated.meta.leagueId,
      standings: hydrated.domesticClubs.map((c, idx) => ({
        teamId: c.id,
        teamName: c.name,
        shortName: c.shortName,
        primaryColor: c.primaryColor,
        secondaryColor: c.secondaryColor,
        isUser: c.id === USER_CLUB_ID,
        played: 10,
        won: Math.max(0, 8 - idx),
        drawn: 1,
        lost: Math.min(9, idx + 1),
        goalsFor: 20,
        goalsAgainst: 12,
        goalDifference: 8,
        points: Math.max(0, 25 - idx),
        form: ['W', 'W', 'D', 'W', 'L'],
      })),
      aiRosters: hydrated.domesticAiRosters,
      otherLeagues: {},
      ownedIds: new Set(
        [...hydrated.userStarters, ...hydrated.userBench].map((p) => p.id),
      ),
      currentRound: 10,
      totalRounds: 38,
      windowIndex: 1,
      userRank: 8,
      allPlayerStats: {},
      legendBonusActive: false,
      storyTransferPool: hydrated.transferPoolClubs,
    });

    expect(rolled).toHaveLength(3);
    for (const offer of rolled) {
      expect(offer.club).not.toBeNull();
      expect(poolIds.has(offer.club!.id)).toBe(true);
    }

    // NFS lock on an OVR 87+ Story era ace: locked at mid-table userRank 8, unlocked at userRank 1
    const bigClub = hydrated.transferPoolClubs.find((c) =>
      c.roster.some((p) => p.ovr >= 87),
    );
    expect(bigClub).toBeDefined();
    const ace = bigClub!.roster
      .filter((p) => p.ovr >= 87)
      .sort((a, b) => b.ovr - a.ovr)[0];
    const coreAceIds = getClubCoreAceIds(bigClub!.roster);
    expect(
      evaluateCoreAceNfsStatus({
        player: ace,
        coreAceIds,
        clubRank: 2,
        leagueSize: 20,
        userRank: 8,
      }).isLockedNfs,
    ).toBe(true);
    expect(
      evaluateCoreAceNfsStatus({
        player: ace,
        coreAceIds,
        clubRank: 2,
        leagueSize: 20,
        userRank: 1,
      }).isLockedNfs,
    ).toBe(false);

    // Hijacking is strictly disabled in Story Mode
    expect(
      rollTransferHijackingEvent({
        targetPlayer: ace,
        sellingClubName: bigClub!.club.name,
        sellingLeagueId: bigClub!.leagueId,
        isShockBargain: true,
        userSentPlayerIds: [],
        originalCashOfferM: 30,
        isOffseasonCashOnly: false,
        isStoryMode: true,
      }),
    ).toBeNull();
  });

  it('4) wires Story Mode TrainingGroundTab & TransferMarketModal UI and keeps v11.6.3 docs & 5-update cap synced', () => {
    expect(squadManagerModalSrc).toContain('storyFocusPlayerIds={state.season.storyFocusPlayerIds}');
    expect(uclDashboardSrc).toContain('storyFocusPlayerIds={season.storyFocusPlayerIds}');
    expect(trainingGroundTabSrc).toContain('📖 공명');
    expect(trainingGroundTabSrc).toContain('isStoryMode ?');
    expect(transferMarketModalSrc).toContain('스토리 모드 이적시장 규칙 · 판매 불가 · 적응기');

    expect(PATCH_NOTES.some((p) => p.version === 'v11.6.3')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
