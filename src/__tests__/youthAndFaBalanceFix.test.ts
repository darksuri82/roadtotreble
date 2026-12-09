import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import {
  ALWAYS_FA_EMERGENCY_FREE_MAX_OVR,
  ALWAYS_FA_EMERGENCY_FREE_MIN_OVR,
  ALWAYS_FA_GENERAL_HARD_CAP_OVR,
  ALWAYS_FA_GENERAL_MAX_OVR,
  ALWAYS_FA_GENERAL_MIN_OVR,
  ALWAYS_FA_MAX_EMERGENCY_SLOTS,
  ALWAYS_FA_MAX_VETERANS,
  ALWAYS_FA_RARE_VET_MIN_AGE,
  ALWAYS_FA_VET_MIN_OVR,
  computeDramaShockSigningBonusM,
  computeReleasedHighOvrSigningBonusM,
  ensureFaDramaShockSchedule,
  FA_DRAMA_MAX_CONCURRENT,
  FA_DRAMA_MAX_OVR,
  FA_DRAMA_MIN_OVR,
  getAlwaysFaMarketListings,
  processFaDramaShockRoundEvents,
  syncOrRotateAlwaysFaMarket,
} from '../engine/alwaysFaMarketEngine';
import {
  calculateChemistry,
  calculateTeamRatings,
  COMPLEMENTARY_STYLE_PAIRS,
  resolveNationalitySynergyKey,
} from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS, LEGEND_PLAYERS } from '../engine/dataLoader';
import { getPlayerAge } from '../engine/dynastyAgingEngine';
import { buildMidSeasonReviewAnalytics } from '../engine/midSeasonAnalytics';
import {
  assertGlobalRosterIntegrity,
  executeUserSignFromFreeAgentPool,
} from '../engine/rosterIntegrity';
import { computePlayerMarketValueM } from '../engine/transferEngine';
import {
  collectGlobalBlockedYouthNames,
  evaluateMidseasonAcademyGrowth,
  evaluateOffseasonAcademyGrowthAndRefill,
  executeAcademyYouthCallUp,
  filterFirstHalfAcademyEvents,
  filterFirstHalfYouthMatchEvents,
  filterInSeasonAcademyEvents,
  filterInSeasonYouthMatchEvents,
  filterOffseasonAcademyEvents,
  generateOpeningAcademyYouth,
  mergeUsedYouthNames,
  normalizeHomegrownYouthPlayer,
  normalizeYouthNameKey,
  refillAcademyYouthToThree,
  resetYouthPlayerForNewSeason,
} from '../engine/youthAcademyEngine';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type {
  AcademyGrowthEvent,
  GameState,
  YouthMatchGrowthEvent,
} from '../types/game';
import type { LeagueId } from '../types/league';
import type { Player } from '../types/player';

const GAME_SAVE_KEY = 'football_draft_game_state_v5';

function makeSeededRng(seedStart: number): () => number {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildCareerState(leagueId: LeagueId = 'epl'): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId } });
  expect(st.phase).toBe('season');
  expect(st.season).not.toBeNull();
  return st;
}

describe('v12.6.2 Urgent 4-Part Youth & FA Balance Hotfix Regression Suite', () => {
  it('1) Youth name zero-duplicate guard: 36+ multi-season generated youths have 0 duplicate names across usedYouthNames and 0 collisions with real players', () => {
    const st = buildCareerState('epl');
    const rng = makeSeededRng(20260420);
    const realNameKeys = new Set<string>();
    for (const p of ACTIVE_PLAYERS) {
      realNameKeys.add(normalizeYouthNameKey(p.name));
    }
    for (const p of LEGEND_PLAYERS) {
      realNameKeys.add(normalizeYouthNameKey(p.name));
    }

    let usedYouthNames = mergeUsedYouthNames(
      st.usedYouthNames,
      (st.season?.academyYouth ?? []).map((p) => p.name),
    );
    const generatedAll: Player[] = [...(st.season?.academyYouth ?? [])];
    const leagues: LeagueId[] = ['epl', 'laliga', 'bundesliga', 'seriea', 'ligue1'];

    // Generate 12 consecutive batches x 3 youths = 36+ additional youths (39 total)
    for (let cycle = 0; cycle < 12; cycle += 1) {
      const leagueId = leagues[cycle % leagues.length];
      const blocked = collectGlobalBlockedYouthNames({
        usedYouthNames,
        academyYouth: generatedAll,
        starters: st.starters,
        bench: st.bench,
        aiRosters: st.season?.aiRosters,
        otherLeagues: st.season?.otherLeagues,
        freeAgentPool: st.season?.freeAgentPool,
      });

      const batch =
        cycle % 2 === 0
          ? generateOpeningAcademyYouth({
              leagueId,
              userClubName: st.userClub.name,
              seasonNumber: cycle + 2,
              managerTraitId: st.manager.traitId,
              existingNames: blocked,
              usedYouthNames,
              rng,
            })
          : refillAcademyYouthToThree({
              existingYouth: [],
              leagueId,
              userClubName: st.userClub.name,
              seasonNumber: cycle + 2,
              managerTraitId: st.manager.traitId,
              existingNames: blocked,
              usedYouthNames,
              rng,
            }).academyYouth;

      expect(batch.length).toBe(3);
      for (const y of batch) {
        generatedAll.push(y);
      }
      usedYouthNames = mergeUsedYouthNames(
        usedYouthNames,
        batch.map((y) => y.name),
      );
    }

    expect(generatedAll.length).toBeGreaterThanOrEqual(39);

    const normalizedNames = generatedAll.map((y) => normalizeYouthNameKey(y.name));
    const uniqueNormalized = new Set(normalizedNames);
    expect(uniqueNormalized.size).toBe(generatedAll.length);

    // Every single generated name must be tracked in usedYouthNames and never collide with real players
    const usedSet = new Set(usedYouthNames.map((n) => normalizeYouthNameKey(n)));
    for (const y of generatedAll) {
      const key = normalizeYouthNameKey(y.name);
      expect(usedSet.has(key)).toBe(true);
      expect(realNameKeys.has(key)).toBe(false);
    }

    // Verify multi-nationality pool diversity (domestic + international academies)
    const distinctNationalities = new Set(generatedAll.map((y) => y.nationality));
    expect(distinctNationalities.size).toBeGreaterThanOrEqual(6);
  });

  it('2) Youth synergy audit & full fix: nationality (including England GB), club, and style synergies work before/after call-up and on legacy youth migration', () => {
    const st = buildCareerState('epl');
    const rng = makeSeededRng(4242);
    const opening = generateOpeningAcademyYouth({
      leagueId: 'epl',
      userClubName: st.userClub.name,
      seasonNumber: 1,
      managerTraitId: st.manager.traitId,
      rng,
    });

    // Opening EPL batch guarantees at least 1 domestic English player using real-data GB code & exact userClub.name
    const englishYouth = opening.find((y) => y.nationality === '잉글랜드');
    expect(englishYouth).toBeDefined();
    expect(englishYouth!.nationalityCode).toBe('GB');
    expect(englishYouth!.club).toBe(st.userClub.name);
    expect(
      resolveNationalitySynergyKey({
        nationality: englishYouth!.nationality,
        nationalityCode: englishYouth!.nationalityCode,
      }),
    ).toBe('GB-ENG');

    // Find a real English player in ACTIVE_PLAYERS (whose data uses nationalityCode: 'GB')
    const realEnglish = ACTIVE_PLAYERS.find(
      (p) => p.nationality === '잉글랜드' && p.nationalityCode === 'GB',
    );
    expect(realEnglish).toBeDefined();

    // Place English youth adjacent to real English teammate sharing club + complementary playstyle in 4-3-3
    const youthStyle = englishYouth!.playstyles?.[0];
    expect(youthStyle).toBeDefined();
    const complementaryPair = COMPLEMENTARY_STYLE_PAIRS.find(
      ([s1, s2]) => s1 === youthStyle || s2 === youthStyle,
    );
    expect(complementaryPair).toBeDefined();
    const partnerStyle =
      complementaryPair![0] === youthStyle
        ? complementaryPair![1]
        : complementaryPair![0];
    const matchingRealMate: Player = {
      ...realEnglish!,
      age: 25,
      ovr: 84,
      club: st.userClub.name,
      playstyles: [partnerStyle],
    };

    const starters: (Player | null)[] = Array(11).fill(null);
    // In 4-3-3, slot 1 (LB) and slot 2 (CB) are adjacent links
    starters[1] = englishYouth!;
    starters[2] = matchingRealMate;

    const chemBeforeCallUp = calculateChemistry('4-3-3', starters);
    const pairLinkBefore = chemBeforeCallUp.links.find(
      (l) =>
        (l.fromIndex === 1 && l.toIndex === 2) ||
        (l.fromIndex === 2 && l.toIndex === 1),
    );
    expect(pairLinkBefore).toBeDefined();
    expect(pairLinkBefore!.hasNationLink).toBe(true);
    // v12.41: academy youth never form a (fake) same-club line — the Platinum Homegrown Bond is their only club link
    expect(pairLinkBefore!.hasClubLink).toBe(false);
    expect(pairLinkBefore!.hasStyleLink).toBe(true);

    // Verify legacy save youth with old 'GB-ENG' and '<Club> 아카데미' gets auto-normalized on normalize + call-up
    const legacyYouth: Player = {
      ...englishYouth!,
      id: 'legacy-youth-eng-1',
      nationality: '잉글랜드',
      nationalityCode: 'GB-ENG',
      club: `${st.userClub.name} 아카데미`,
    };
    const normalizedLegacy = normalizeHomegrownYouthPlayer(legacyYouth, {
      userClubName: st.userClub.name,
      leagueId: 'epl',
    });
    expect(normalizedLegacy.nationalityCode).toBe('GB');
    expect(normalizedLegacy.club).toBe(st.userClub.name);

    // Call up legacy youth into state and confirm normalized fields + active synergy on pitch
    const stateWithLegacyAcademy: GameState = {
      ...st,
      season: {
        ...st.season!,
        academyYouth: [legacyYouth, ...opening.slice(1)],
      },
    };
    const outfieldToRelease = [...st.starters, ...st.bench]
      .filter((p): p is Player => p !== null)
      .find((p) => p.position !== 'GK')!;
    const callUpRes = executeAcademyYouthCallUp(stateWithLegacyAcademy, {
      youthPlayerId: legacyYouth.id,
      releasePlayerId: outfieldToRelease.id,
    });
    expect(callUpRes.error).toBeUndefined();
    expect(callUpRes.promotedPlayer?.nationalityCode).toBe('GB');
    expect(callUpRes.promotedPlayer?.club).toBe(st.userClub.name);

    const startersAfter: (Player | null)[] = Array(11).fill(null);
    startersAfter[1] = callUpRes.promotedPlayer!;
    startersAfter[2] = matchingRealMate;
    const chemAfterCallUp = calculateChemistry('4-3-3', startersAfter);
    const pairLinkAfter = chemAfterCallUp.links.find(
      (l) =>
        (l.fromIndex === 1 && l.toIndex === 2) ||
        (l.fromIndex === 2 && l.toIndex === 1),
    );
    expect(pairLinkAfter).toBeDefined();
    expect(pairLinkAfter!.hasNationLink).toBe(true);
    expect(pairLinkAfter!.hasClubLink).toBe(false);
    expect(pairLinkAfter!.hasStyleLink).toBe(true);
  });

  it('3) Youth growth period isolation: Season 1 offseason/prior deltas never leak into Season 2 MidSeasonReviewModal, while OffseasonWizard & SeasonSummary stay strictly scoped', () => {
    const st = buildCareerState('epl');
    const rng = makeSeededRng(777);
    const youth = st.season!.academyYouth![0];

    // 1. Midseason S1 growth -> stamped season: 1, phase: 'first_half' (use guaranteed growth roll)
    const midS1 = evaluateMidseasonAcademyGrowth({
      academyYouth: [youth],
      seasonNumber: 1,
      round: 19,
      rng: () => 0.05,
    });
    expect(midS1.events.length).toBe(1);
    expect(midS1.events[0].season).toBe(1);
    expect(midS1.events[0].phase).toBe('first_half');

    // 2. Offseason S1->S2 growth -> MUST be stamped season: 1, phase: 'offseason' (NOT season 2!)
    const offS1 = evaluateOffseasonAcademyGrowthAndRefill({
      academyYouth: midS1.nextAcademyYouth,
      leagueId: 'epl',
      userClubName: st.userClub.name,
      targetSeasonNumber: 2,
      rng,
    });
    expect(offS1.events.length).toBe(1);
    expect(offS1.events[0].season).toBe(1);
    expect(offS1.events[0].phase).toBe('offseason');

    // 3. Legacy unmigrated offseason event (previously saved as seasonNumber: 2, checkpoint: 'offseason', no phase)
    const legacyOffEvent = {
      id: 'legacy-off-s2',
      playerId: youth.id,
      playerName: youth.name,
      position: youth.position,
      seasonNumber: 2,
      checkpoint: 'offseason',
      oldOvr: 74,
      newOvr: 78,
      ovrDelta: 4,
      isBreakthrough: true,
      breakthroughTag: '역대급 폭발',
      headline: '구버전 오프시즌 성장 기록',
      reportLine: '구버전 오프시즌 성장 리포트',
    } as unknown as AcademyGrowthEvent;

    const s2FirstHalfEvent: AcademyGrowthEvent = {
      id: 's2-mid-1',
      playerId: youth.id,
      playerName: youth.name,
      position: youth.position,
      seasonNumber: 2,
      season: 2,
      phase: 'first_half',
      round: 19,
      checkpoint: 'midseason',
      oldOvr: 78,
      newOvr: 79,
      ovrDelta: 1,
      isBreakthrough: false,
      headline: '시즌 2 전반기 성장',
      reportLine: '시즌 2 전반기 리포트',
    };

    const mixedEvents = [
      ...midS1.events,
      ...offS1.events,
      legacyOffEvent,
      s2FirstHalfEvent,
    ];

    // Strict period filtering verification:
    // - OffseasonWizard for S1->S2 (finished season 1) shows ONLY S1 offseason events
    const s1OffFiltered = filterOffseasonAcademyEvents(mixedEvents, 1);
    expect(s1OffFiltered.length).toBe(2); // offS1 + legacyOffEvent normalized to season 1 offseason
    expect(
      s1OffFiltered.every((e) => e.season === 1 && e.phase === 'offseason'),
    ).toBe(true);

    // - SeasonSummary for S1 shows ONLY S1 first_half | second_half (0 offseason)
    const s1InSeason = filterInSeasonAcademyEvents(mixedEvents, 1);
    expect(s1InSeason.length).toBe(1);
    expect(s1InSeason[0].id).toBe(midS1.events[0].id);

    // - MidSeasonReviewModal for S2 shows ONLY S2 first_half (0 S1 offseason, 0 legacy offseason)
    const s2FirstHalfOnly = filterFirstHalfAcademyEvents(mixedEvents, 2);
    expect(s2FirstHalfOnly.length).toBe(1);
    expect(s2FirstHalfOnly[0].id).toBe('s2-mid-1');

    // Match youth growth events period isolation
    const matchEvents: YouthMatchGrowthEvent[] = [
      {
        id: 'ym-s1-30',
        playerId: youth.id,
        playerName: youth.name,
        position: youth.position,
        season: 1,
        phase: 'second_half',
        round: 30,
        competition: 'league',
        oldOvr: 73,
        newOvr: 74,
        ovrDelta: 1,
        headline: '시즌 1 후반기 실전 성장',
      },
      {
        id: 'ym-s2-8',
        playerId: youth.id,
        playerName: youth.name,
        position: youth.position,
        season: 2,
        phase: 'first_half',
        round: 8,
        competition: 'league',
        oldOvr: 78,
        newOvr: 79,
        ovrDelta: 1,
        headline: '시즌 2 전반기 실전 성장',
      },
    ];
    expect(filterFirstHalfYouthMatchEvents(matchEvents, 2, 38).length).toBe(1);
    expect(filterFirstHalfYouthMatchEvents(matchEvents, 2, 38)[0].round).toBe(8);
    expect(filterInSeasonYouthMatchEvents(matchEvents, 1, 38).length).toBe(1);
    expect(filterInSeasonYouthMatchEvents(matchEvents, 1, 38)[0].round).toBe(30);

    // 4. Verify new season kickoff reset wipes stale S1/offseason breakthrough & deltas so S2 MidSeasonReviewModal has 0 stale leaks
    const staleYouth: Player = {
      ...offS1.nextAcademyYouth[0],
      academyLastGrowthDelta: 4,
      academyBreakthroughTag: '역대급 폭발',
      youthInSeasonOvrGain: 3,
      seasonStartOvr: 72,
    };
    const resetYouth = resetYouthPlayerForNewSeason(staleYouth);
    expect(resetYouth.seasonStartOvr).toBe(resetYouth.ovr);
    expect(resetYouth.academyLastGrowthDelta).toBeUndefined();
    expect(resetYouth.academyBreakthroughTag).toBeUndefined();
    expect(resetYouth.youthInSeasonOvrGain).toBe(0);

    // Build Season 2 mid-season analytics with ONLY S1 offseason events present -> spotlightYouth must NOT claim breakthrough/growth from S1!
    const s2State: GameState = {
      ...st,
      season: {
        ...st.season!,
        seasonNumber: 2,
        currentRound: 19,
        academyYouth: [resetYouth],
        academyGrowthEvents: [...offS1.events, legacyOffEvent],
        youthMatchGrowthEvents: [matchEvents[0]],
      },
    };
    const s2Chem = calculateChemistry(s2State.formation, s2State.starters);
    const ratings = calculateTeamRatings(
      s2State.formation,
      s2State.starters,
      s2Chem.total,
      s2State.manager.traitId,
      s2Chem.slotSynergies,
      s2State.defaultTactic,
    );
    const midAnalytics = buildMidSeasonReviewAnalytics({
      state: s2State,
      ratings,
      titleOddsHistory: s2State.season?.titleOddsHistory ?? [],
    });
    expect(midAnalytics).not.toBeNull();
    expect(midAnalytics!.teamAwards.spotlightYouth?.isBreakthrough).toBe(false);
    expect(midAnalytics!.teamAwards.spotlightYouth?.badgeLabel).not.toContain(
      '역대급 폭발',
    );
    expect(midAnalytics!.teamAwards.spotlightYouth?.badgeLabel).not.toContain(
      '+4',
    );
  });

  it('4) Winter & Always-On FA mid-80s flood prevention: strict OVR caps, €0 <= 76 rule, max-1 drama exception, released 82+ 35~45% pricing, and legacy save purge', () => {
    const leagues: LeagueId[] = ['epl', 'laliga', 'bundesliga', 'seriea', 'ligue1'];

    for (const leagueId of leagues) {
      const st = buildCareerState(leagueId);
      const listings = getAlwaysFaMarketListings(st.season!);
      expect(listings.length).toBeGreaterThanOrEqual(6);

      let vetCount = 0;
      let emergencyCount = 0;
      for (const item of listings) {
        // Non-drama, non-released general FA MUST NEVER be OVR 82+
        expect(item.player.ovr).toBeLessThanOrEqual(ALWAYS_FA_GENERAL_HARD_CAP_OVR);
        if (item.player.ovr >= ALWAYS_FA_VET_MIN_OVR) {
          vetCount += 1;
          expect(getPlayerAge(item.player)).toBeGreaterThanOrEqual(
            ALWAYS_FA_RARE_VET_MIN_AGE,
          );
          expect(item.signingBonusM).toBeGreaterThanOrEqual(6);
          expect(item.signingBonusM).toBeLessThanOrEqual(12);
        } else {
          expect(item.player.ovr).toBeGreaterThanOrEqual(ALWAYS_FA_GENERAL_MIN_OVR);
          expect(item.player.ovr).toBeLessThanOrEqual(ALWAYS_FA_GENERAL_MAX_OVR);
          if (!item.isEmergencyFree) {
            expect(item.signingBonusM).toBeGreaterThanOrEqual(2);
            expect(item.signingBonusM).toBeLessThanOrEqual(8);
          }
        }
        if (item.isEmergencyFree) {
          emergencyCount += 1;
          expect(item.player.ovr).toBeGreaterThanOrEqual(
            ALWAYS_FA_EMERGENCY_FREE_MIN_OVR,
          );
          expect(item.player.ovr).toBeLessThanOrEqual(
            ALWAYS_FA_EMERGENCY_FREE_MAX_OVR,
          );
          expect(item.signingBonusM).toBe(0);
        } else {
          expect(item.signingBonusM).toBeGreaterThan(0);
        }
      }
      expect(vetCount).toBeLessThanOrEqual(ALWAYS_FA_MAX_VETERANS);
      expect(emergencyCount).toBeGreaterThanOrEqual(1);
      expect(emergencyCount).toBeLessThanOrEqual(ALWAYS_FA_MAX_EMERGENCY_SLOTS);
    }

    // Test Drama Shock exception (OVR 83~86, max 1 concurrent, €16M~€26M, morale -2) + block €0 bypass!
    let st = buildCareerState('epl');
    st = {
      ...st,
      season: {
        ...st.season!,
        budgetState: {
          ...st.season!.budgetState!,
          transferCashM: 10, // intentionally below drama shock €16M minimum
        },
      },
    };
    const hints = ensureFaDramaShockSchedule(st);
    expect(hints.length).toBeGreaterThanOrEqual(1);
    const drama1 = hints[0];
    expect(drama1.ovr).toBeGreaterThanOrEqual(FA_DRAMA_MIN_OVR);
    expect(drama1.ovr).toBeLessThanOrEqual(FA_DRAMA_MAX_OVR);
    expect(drama1.signingBonusM).toBe(computeDramaShockSigningBonusM(drama1.ovr));
    expect(drama1.signingBonusM).toBeGreaterThanOrEqual(16);
    expect(drama1.signingBonusM).toBeLessThanOrEqual(26);

    st = {
      ...st,
      season: {
        ...st.season!,
        currentRound: drama1.releaseRound,
        faDramaShockHints: hints,
      },
    };
    st = processFaDramaShockRoundEvents(st);
    const listingsWithDrama = getAlwaysFaMarketListings(st.season!);
    const activeDramas = listingsWithDrama.filter((l) => l.isDramaShock);
    expect(activeDramas.length).toBeLessThanOrEqual(FA_DRAMA_MAX_CONCURRENT);
    expect(activeDramas.length).toBe(1);
    expect(activeDramas[0].signingBonusM).toBeGreaterThanOrEqual(16);

    // Attempting to sign the drama star via executeUserSignFromFreeAgentPool with feeM: 0 MUST FAIL (insufficient cash for >= €16M floor)
    const attemptedZeroBypass = executeUserSignFromFreeAgentPool(st, {
      playerId: activeDramas[0].player.id,
      feeM: 0,
      emergencyFree: true,
    });
    expect(attemptedZeroBypass.signedPlayer).toBeNull();
    expect(attemptedZeroBypass.error).toBeDefined();

    // Calling generic emergencyFree: true MUST NEVER hand out the OVR 83~86 drama star (only OVR <= 76)
    const squadMinusOne: GameState = {
      ...st,
      bench: [st.bench[0], st.bench[1], st.bench[2], st.bench[3], null],
    };
    const emergencySign = executeUserSignFromFreeAgentPool(squadMinusOne, {
      emergencyFree: true,
    });
    expect(emergencySign.signedPlayer).not.toBeNull();
    expect(emergencySign.signedPlayer!.id).not.toBe(activeDramas[0].player.id);
    expect(emergencySign.signedPlayer!.ovr).toBeLessThanOrEqual(
      ALWAYS_FA_EMERGENCY_FREE_MAX_OVR,
    );
    expect(assertGlobalRosterIntegrity(emergencySign.state).ok).toBe(true);

    // Test [최근 방출] OVR 82+ player pricing (35~45% market value, min €14M+, NEVER €0)
    const starStarter = st.starters.find((p) => p !== null && p.ovr >= 82)!;
    const expectedReleasedBonus = computeReleasedHighOvrSigningBonusM(starStarter);
    const mv = computePlayerMarketValueM(starStarter);
    expect(expectedReleasedBonus).toBeGreaterThanOrEqual(14);
    expect(expectedReleasedBonus).toBeGreaterThanOrEqual(Math.round(mv * 0.35));
    expect(expectedReleasedBonus).toBeLessThanOrEqual(
      Math.max(14, Math.round(mv * 0.45) + 1),
    );

    const stateWithReleasedStar: GameState = {
      ...st,
      starters: st.starters.map((p) => (p?.id === starStarter.id ? null : p)),
      season: {
        ...st.season!,
        freeAgentPool: [starStarter, ...(st.season!.freeAgentPool ?? [])],
        userReleasedFaIds: [starStarter.id],
      },
    };
    const syncedReleased = syncOrRotateAlwaysFaMarket(stateWithReleasedStar, {
      sanitizeOnly: true,
    });
    const releasedListing = getAlwaysFaMarketListings(syncedReleased.season!).find(
      (l) => l.player.id === starStarter.id,
    );
    expect(releasedListing).toBeDefined();
    expect(releasedListing!.isRecentlyReleased).toBe(true);
    expect(releasedListing!.isEmergencyFree).toBe(false);
    expect(releasedListing!.signingBonusM).toBeGreaterThanOrEqual(14);

    // Test legacy save auto-purification of abnormal OVR 85 general FA on loadSavedGameState
    const freshBase = buildCareerState('epl');
    const occupiedIds = new Set<string>();
    for (const p of [...freshBase.starters, ...freshBase.bench])
      if (p) occupiedIds.add(p.id);
    for (const r of Object.values(freshBase.season!.aiRosters))
      for (const p of r) occupiedIds.add(p.id);
    for (const ol of Object.values(freshBase.season!.otherLeagues ?? {}))
      for (const r of Object.values(ol.aiRosters ?? {}))
        for (const p of r) occupiedIds.add(p.id);
    for (const p of freshBase.season!.freeAgentPool ?? []) occupiedIds.add(p.id);

    const injectedAbnormalHighOvr: Player = {
      ...(ACTIVE_PLAYERS.find((p) => p.ovr >= 84 && !occupiedIds.has(p.id)) ?? {
        ...ACTIVE_PLAYERS[0],
        id: 'legacy-abnormal-fa-85',
        name: '비정상FA테스트',
        ovr: 85,
        age: 25,
      }),
      id: 'legacy-abnormal-fa-85',
      ovr: 85,
      age: 25,
    };

    const pollutedSave: GameState = {
      ...freshBase,
      season: {
        ...freshBase.season!,
        freeAgentPool: [
          injectedAbnormalHighOvr,
          ...(freshBase.season!.freeAgentPool ?? []),
        ],
        faDramaShockHints: [],
        userReleasedFaIds: [],
        releasedToFaIds: [],
      },
    };

    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => storageMap.get(k) ?? null,
          setItem: (k: string, v: string) => storageMap.set(k, v),
          removeItem: (k: string) => storageMap.delete(k),
          clear: () => storageMap.clear(),
        },
      },
    });

    try {
      storageMap.set(GAME_SAVE_KEY, JSON.stringify(pollutedSave));
      const loaded = loadSavedGameState();
      expect(loaded.season).not.toBeNull();
      const loadedFaPool = loaded.season?.freeAgentPool ?? [];
      expect(loadedFaPool.some((p) => p.id === injectedAbnormalHighOvr.id)).toBe(
        false,
      );
      expect(loadedFaPool.every((p) => p.ovr <= ALWAYS_FA_GENERAL_HARD_CAP_OVR)).toBe(
        true,
      );
      expect(assertGlobalRosterIntegrity(loaded).ok).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });
});
