import { describe, expect, it } from 'vitest';
import faSrc from '../components/common/FreeAgentMarketModal.tsx?raw';
import pitchSrc from '../components/common/PitchBoard.tsx?raw';
import sharedSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import transferSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAIT_LIST,
} from '../data/managerTraits';
import {
  computeDramaShockSigningBonusM,
  ensureFaDramaShockSchedule,
  executeAlwaysFaSigning,
  FA_DRAMA_INITIAL_MORALE_PENALTY,
  FA_DRAMA_MAX_OVR,
  FA_DRAMA_MIN_OVR,
  getAlwaysFaMarketListings,
  processFaDramaShockRoundEvents,
} from '../engine/alwaysFaMarketEngine';
import {
  computeSaleNetProceeds,
  getAllExplorableWorldClubs,
} from '../engine/cashTransferEngine';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import {
  assertGlobalRosterIntegrity,
  canReleaseOrSellFromUserSquad,
  executeUserAcquireFromAiClub,
  executeUserReleaseToFa,
  executeUserSellToAiClub,
  OFFSEASON_MIN_SQUAD_SIZE,
} from '../engine/rosterIntegrity';
import {
  evaluateHomegrownYouthMatchExp,
  formatYouthAllPositions,
  generateOpeningAcademyYouth,
  YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN,
  YOUTH_MATCH_EXP_THRESHOLD,
} from '../engine/youthAcademyEngine';
import {
  handleEnterDynastyOffseason,
  handleOffseasonDirectCashBuy,
  handleOffseasonDirectCashSell,
  handleOffseasonReleaseToFa,
  handleOffseasonSignFreeAgent,
  handleStartNextDynastySeason,
} from '../store/dynastyReducerHelpers';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState, ManagerTraitId } from '../types/game';
import type { LeagueId } from '../types/league';
import type { Player } from '../types/player';

function makeSeededRng(seedStart: number): () => number {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildSeasonState(
  leagueId: LeagueId = 'epl',
  traitId: ManagerTraitId = MANAGER_TRAIT_LIST[0].id,
): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId } });
  expect(st.phase).toBe('season');
  expect(st.season).not.toBeNull();
  return st;
}

describe('Feedback Patch A (v12.5.0) — Regression & Integrity Suite', () => {
  it('1) Blocks same-window cash resale for newly acquired players (Winter buy, Always-On FA, Summer buy) while allowing €0 release and unlocking next window', () => {
    let st = buildSeasonState('epl');
    st = {
      ...st,
      season: {
        ...st.season!,
        budgetState: {
          ...st.season!.budgetState!,
          transferCashM: 300,
        },
      },
    };

    // A) Acquire a player from an AI club (simulating Winter market direct cash buy)
    const worldClubs = getAllExplorableWorldClubs(st.season!, null);
    const sellingClubEntry = worldClubs.find((c) =>
      c.roster.some((p) => p.position !== 'GK'),
    );
    expect(sellingClubEntry).toBeDefined();
    const targetPlayer = sellingClubEntry!.roster.find((p) => p.position !== 'GK')!;

    const buyRes = executeUserAcquireFromAiClub(st, {
      targetPlayer,
      sellingClub: sellingClubEntry!.club,
      sellingLeagueId: sellingClubEntry!.leagueId,
      feeM: 25,
      isLoan: false,
    });
    expect(buyRes.acquiredPlayer).not.toBeNull();
    st = buyRes.state;

    // Newly acquired player must be recorded in acquiredInCurrentWindowIds
    expect(st.season!.acquiredInCurrentWindowIds).toContain(targetPlayer.id);

    // Cash sale guard must block immediate resale
    const cashGuard = canReleaseOrSellFromUserSquad(
      st.starters,
      st.bench,
      targetPlayer.id,
      {
        forCashSale: true,
        acquiredInCurrentWindowIds: st.season!.acquiredInCurrentWindowIds,
      },
    );
    expect(cashGuard.allowed).toBe(false);
    expect(cashGuard.blockedByCurrentWindowResale).toBe(true);

    // Executing cash sale directly must be rejected by rosterIntegrity
    const buyerEntry = worldClubs.find((c) => c.club.id !== sellingClubEntry!.club.id)!;
    const blockedSell = executeUserSellToAiClub(st, {
      playerId: targetPlayer.id,
      buyingClub: buyerEntry.club,
      buyingLeagueId: buyerEntry.leagueId,
      cashM: 30,
    });
    expect(blockedSell.soldPlayer).toBeNull();
    expect(blockedSell.error).toContain('현금으로 팔 수 없습니다');

    // €0 FA release MUST still be allowed (for 16-man roster trimming)
    const releaseGuard = canReleaseOrSellFromUserSquad(
      st.starters,
      st.bench,
      targetPlayer.id,
      { forCashSale: false },
    );
    expect(releaseGuard.allowed).toBe(true);

    // Release our newly bought player for €0 to bring squad back to 16
    const relRes = executeUserReleaseToFa(st, targetPlayer.id);
    expect(relRes.releasedPlayer?.id).toBe(targetPlayer.id);
    st = relRes.state;

    // B) Always-On FA signing (including €0 emergency FA) must ALSO be resale-locked
    const faListings = getAlwaysFaMarketListings(st.season!);
    const emergencyFa = faListings.find((l) => l.isEmergencyFree) ?? faListings[0];
    expect(emergencyFa).toBeDefined();
    const expendableOutfielder = st.bench.find(
      (p) => p && p.position !== 'GK',
    )!;
    const faSignRes = executeAlwaysFaSigning(st, {
      faPlayerId: emergencyFa.player.id,
      releasePlayerId: expendableOutfielder.id,
    });
    expect(faSignRes.signedPlayer).not.toBeNull();
    st = faSignRes.state;
    expect(st.season!.acquiredInCurrentWindowIds).toContain(emergencyFa.player.id);

    const blockedFaFlip = executeUserSellToAiClub(st, {
      playerId: emergencyFa.player.id,
      buyingClub: buyerEntry.club,
      buyingLeagueId: buyerEntry.leagueId,
      cashM: 12,
    });
    expect(blockedFaFlip.soldPlayer).toBeNull();

    // Closing the winter window clears acquiredInCurrentWindowIds
    st = {
      ...st,
      season: {
        ...st.season!,
        transferMarket: { ...st.season!.transferMarket, isOpen: true },
      },
    };
    const closed = gameReducer(st, { type: 'TRANSFER_CLOSE_WINDOW' });
    expect(closed.season!.acquiredInCurrentWindowIds).toEqual([]);

    // Now the FA-signed player CAN be sold in the next window!
    const unlockedGuard = canReleaseOrSellFromUserSquad(
      closed.starters,
      closed.bench,
      emergencyFa.player.id,
      {
        forCashSale: true,
        acquiredInCurrentWindowIds: closed.season!.acquiredInCurrentWindowIds,
      },
    );
    expect(unlockedGuard.allowed).toBe(true);

    // Legacy save backward compatibility (missing new v12.5.0 fields)
    const legacySnapshot = JSON.parse(JSON.stringify(closed)) as GameState;
    delete legacySnapshot.season!.acquiredInCurrentWindowIds;
    delete legacySnapshot.season!.faDramaShockHints;
    delete legacySnapshot.season!.youthMatchGrowthEvents;
    const storageMap = new Map<string, string>();
    storageMap.set('football_draft_game_state_v5', JSON.stringify(legacySnapshot));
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
      const migrated = loadSavedGameState();
      expect(migrated.season).not.toBeNull();
      expect(migrated.season!.acquiredInCurrentWindowIds).toEqual([]);
      expect(migrated.season!.faDramaShockHints).toEqual([]);
      expect(migrated.season!.youthMatchGrowthEvents).toEqual([]);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });

  it('2) Opens offseason summer cash selling & release down to OFFSEASON_MIN_SQUAD_SIZE (11), blocks summer flip, preserves custom [스쿼드·전술] lineup, and keeps 0% duplicates', () => {
    const base = buildSeasonState('epl');
    let offState = handleEnterDynastyOffseason(base, makeSeededRng(2026));
    expect(offState.phase).toBe('offseason');
    expect(offState.dynasty?.offseason).not.toBeNull();

    offState = {
      ...offState,
      season: {
        ...offState.season!,
        budgetState: {
          ...offState.season!.budgetState!,
          transferCashM: 250,
        },
      },
    };
    expect(offState.season!.acquiredInCurrentWindowIds).toEqual([]);

    // Trim squad below winter min (e.g. down to 13 players) via release, simulating retirements/expirations
    const countNow = () =>
      [...offState.starters, ...offState.bench].filter(Boolean).length;
    while (countNow() > 13) {
      const candidate = [...offState.bench, ...offState.starters].find(
        (p) => p && p.position !== 'GK',
      );
      if (!candidate) break;
      offState = handleOffseasonReleaseToFa(offState, candidate.id);
    }
    expect(countNow()).toBe(13);
    expect(OFFSEASON_MIN_SQUAD_SIZE).toBe(11);

    // Cash selling MUST STILL SUCCEED at 13 players during Offseason Summer!
    const sellTarget = [...offState.bench, ...offState.starters].find(
      (p) => p && p.position !== 'GK',
    )!;
    const worldClubs = getAllExplorableWorldClubs(offState.season!, null);
    const buyer = worldClubs[0];
    const cashBefore = offState.season!.budgetState!.transferCashM;

    offState = handleOffseasonDirectCashSell(offState, {
      playerId: sellTarget.id,
      buyingClub: buyer.club,
      buyingLeagueId: buyer.leagueId,
      cashM: 22,
    });
    expect(countNow()).toBe(12);
    expect(offState.season!.budgetState!.transferCashM).toBe(
      cashBefore + computeSaleNetProceeds(22).netProceedsM,
    );

    // Buy a new summer player & verify immediate summer resale is blocked
    const seller = worldClubs[1];
    const summerTarget = seller.roster.find((p) => p.position !== 'GK')!;
    offState = handleOffseasonDirectCashBuy(offState, {
      targetPlayer: summerTarget,
      sellingClub: seller.club,
      sellingLeagueId: seller.leagueId,
      feeM: 20,
    });
    expect(offState.dynasty!.offseason!.summerSignedPlayerIds).toContain(
      summerTarget.id,
    );

    const cashAfterBuy = offState.season!.budgetState!.transferCashM;
    offState = handleOffseasonDirectCashSell(offState, {
      playerId: summerTarget.id,
      buyingClub: buyer.club,
      buyingLeagueId: buyer.leagueId,
      cashM: 25,
    });
    expect(offState.season!.budgetState!.transferCashM).toBe(cashAfterBuy);
    expect(offState.dynasty!.offseason!.summerLastMessage).toContain('재매각');

    // Fill squad back to 16 via FA signings
    while (countNow() < 16) {
      offState = handleOffseasonSignFreeAgent(offState, { emergencyFree: true });
    }
    expect(countNow()).toBe(16);

    // Verify 0% duplicate integrity & 16-man parity across all clubs
    const integrityOff = assertGlobalRosterIntegrity(offState);
    expect(integrityOff.ok).toBe(true);
    expect(integrityOff.duplicates).toEqual([]);
    expect(integrityOff.clubSizeViolations).toEqual([]);

    // Arrange custom lineup (swap starter[1] and bench[0]) and verify handleStartNextDynastySeason preserves it!
    const customStarters = [...offState.starters];
    const customBench = [...offState.bench];
    const origStarter1 = customStarters[1];
    const origBench0 = customBench[0];
    customStarters[1] = origBench0;
    customBench[0] = origStarter1;
    offState = {
      ...offState,
      starters: customStarters,
      bench: customBench,
    };

    const season2 = handleStartNextDynastySeason(offState, makeSeededRng(777));
    expect(season2.phase).toBe('season');
    expect(season2.starters[1]?.id).toBe(origBench0?.id);
    expect(season2.bench[0]?.id).toBe(origStarter1?.id);
    expect(season2.season!.acquiredInCurrentWindowIds).toEqual([]);
    expect((season2.season!.faDramaShockHints ?? []).length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('3) Homegrown youth generation guarantees manager philosophy fit (~70%) and natural multi-position (~75%) across opening batches', () => {
    // Test ALL non-galactico real manager traits in MANAGER_TRAIT_LIST
    const testTraits: ManagerTraitId[] = MANAGER_TRAIT_LIST.filter(
      (t) => t.id !== 'galactico_manager',
    ).map((t) => t.id);

    let totalYouth = 0;
    let totalMultiPos = 0;
    let totalManagerFit = 0;

    for (let tIdx = 0; tIdx < testTraits.length; tIdx += 1) {
      const traitId = testTraits[tIdx];
      for (let seed = 1; seed <= 6; seed += 1) {
        const batch = generateOpeningAcademyYouth({
          leagueId: 'epl',
          userClubName: '테스트 FC',
          excludeIds: new Set<string>(),
          managerTraitId: traitId,
          rng: makeSeededRng(tIdx * 1000 + seed * 37),
        });

        expect(batch.length).toBe(3);

        const multiPosCount = batch.filter(
          (p) =>
            p.mainPositions.length + (p.secondaryPositions?.length ?? 0) >= 2 &&
            formatYouthAllPositions(p).includes('·'),
        ).length;
        const managerFitCount = batch.filter(
          (p) => evaluateManagerPlayerSynergy(p, traitId).bonus > 0,
        ).length;

        // Opening 3 guarantees: >= 2 multi-position & >= 1 manager philosophy fit
        expect(multiPosCount).toBeGreaterThanOrEqual(2);
        expect(managerFitCount).toBeGreaterThanOrEqual(1);

        totalYouth += batch.length;
        totalMultiPos += multiPosCount;
        totalManagerFit += managerFitCount;
      }
    }

    expect(totalMultiPos / totalYouth).toBeGreaterThanOrEqual(0.7);
    expect(totalManagerFit / totalYouth).toBeGreaterThanOrEqual(0.55);

    // Fallback without managerTraitId must still work cleanly
    const fallbackBatch = generateOpeningAcademyYouth({
      leagueId: 'laliga',
      userClubName: '폴백 FC',
      excludeIds: new Set<string>(),
      managerTraitId: null,
      rng: makeSeededRng(999),
    });
    expect(fallbackBatch.length).toBe(3);
    expect(
      fallbackBatch.filter(
        (p) => p.mainPositions.length + (p.secondaryPositions?.length ?? 0) >= 2,
      ).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('4) Homegrown youth real-time match-exp grows OVR +1 & sub-stats every 6.5 exp (v12.43.0) independently of Awakening and caps at +5/season', () => {
    const batch = generateOpeningAcademyYouth({
      leagueId: 'epl',
      userClubName: '테스트 유스 FC',
      excludeIds: new Set<string>(),
      managerTraitId: MANAGER_TRAIT_LIST[0].id,
      rng: makeSeededRng(42),
    });
    const youthFw: Player = {
      ...batch.find((p) => p.position === 'FW')!,
      ovr: 72,
      att: 73,
      mid: 65,
      def: 45,
      stamina: 74,
      academyInitialOvr: 72,
      youthMatchExp: 0,
      youthInSeasonOvrGain: 0,
    };

    const dummyOther: Player = {
      ...batch.find((p) => p.position === 'MF')!,
      isHomegrownYouth: false,
    };

    const runOneMatch = (
      player: Player,
      opts: { isStarter: boolean; rating: number; goals: number; round: number },
    ) =>
      evaluateHomegrownYouthMatchExp({
        starters: opts.isStarter ? [player, dummyOther] : [dummyOther],
        bench: opts.isStarter ? [] : [player],
        starterIds: new Set(opts.isStarter ? [player.id, dummyOther.id] : [dummyOther.id]),
        minutesByPlayerId: { [player.id]: opts.isStarter ? 90 : 28 },
        ratingsByPlayerId: { [player.id]: opts.rating },
        goalsByPlayerId: { [player.id]: opts.goals },
        assistsByPlayerId: {},
        round: opts.round,
        competition: 'league',
      });

    // Match 1: starter (+1.0) + high rating 7.5 (+0.4) = 1.4 exp (no OVR step yet)
    let curYouth = youthFw;
    let res = runOneMatch(curYouth, { isStarter: true, rating: 7.5, goals: 1, round: 1 });
    curYouth = res.updatedPlayersById[curYouth.id];
    expect(curYouth.youthMatchExp).toBeCloseTo(1.4, 2);
    expect(curYouth.ovr).toBe(72);
    expect(res.growthEvents.length).toBe(0);

    // Match 2: sub (+0.6) + 1 goal (+0.4) = +1.0 -> 2.4 exp
    res = runOneMatch(curYouth, { isStarter: false, rating: 6.8, goals: 1, round: 2 });
    curYouth = res.updatedPlayersById[curYouth.id];
    expect(curYouth.youthMatchExp).toBeCloseTo(2.4, 2);
    expect(curYouth.ovr).toBe(72);

    // Match 3: starter (+1.0) + high rating (+0.4) = +1.4 -> 3.8 exp
    res = runOneMatch(curYouth, { isStarter: true, rating: 7.4, goals: 0, round: 3 });
    curYouth = res.updatedPlayersById[curYouth.id];
    expect(curYouth.youthMatchExp).toBeCloseTo(3.8, 2);
    expect(curYouth.ovr).toBe(72);

    // Match 4: sub (+0.6) -> 4.4 exp < 6.5 threshold (no OVR jump yet)
    expect(YOUTH_MATCH_EXP_THRESHOLD).toBe(6.5);
    res = runOneMatch(curYouth, { isStarter: false, rating: 6.6, goals: 0, round: 4 });
    curYouth = res.updatedPlayersById[curYouth.id];
    expect(curYouth.ovr).toBe(72);
    expect(curYouth.youthMatchExp).toBeCloseTo(4.4, 2);

    // Match 5: starter (+1.0) + high rating (+0.4) = +1.4 -> 5.8 exp < 6.5 (v12.43.0: still no jump)
    res = runOneMatch(curYouth, { isStarter: true, rating: 7.5, goals: 0, round: 5 });
    curYouth = res.updatedPlayersById[curYouth.id];
    expect(curYouth.ovr).toBe(72);
    expect(curYouth.youthMatchExp).toBeCloseTo(5.8, 2);

    // Match 6: starter (+1.0) + high rating (+0.4) = +1.4 -> 7.2 exp >= 6.5 threshold -> IMMEDIATE OVR +1 (72 -> 73), remainder 0.7!
    const attBefore = curYouth.att;
    res = runOneMatch(curYouth, { isStarter: true, rating: 7.5, goals: 0, round: 6 });
    curYouth = res.updatedPlayersById[curYouth.id];
    expect(curYouth.ovr).toBe(73);
    expect(curYouth.att).toBeGreaterThan(attBefore);
    expect(curYouth.awakening).toBeUndefined(); // Completely independent of Awakening!
    expect(curYouth.youthMatchExp).toBeCloseTo(0.7, 2);
    expect(curYouth.youthInSeasonOvrGain).toBe(1);
    expect(res.growthEvents.length).toBe(1);
    expect(res.growthEvents[0].oldOvr).toBe(72);
    expect(res.growthEvents[0].newOvr).toBe(73);

    // Simulate 20 more strong starter matches and confirm per-season cap (+4 OVR max: 72 -> 76)
    for (let r = 7; r <= 26; r += 1) {
      res = runOneMatch(curYouth, { isStarter: true, rating: 7.8, goals: 1, round: r });
      curYouth = res.updatedPlayersById[curYouth.id] ?? curYouth;
    }
    expect(curYouth.youthInSeasonOvrGain).toBeLessThanOrEqual(
      YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN,
    );
    expect(curYouth.ovr).toBe(72 + YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN);
  });

  it('5) Big-club locker-room fallout FA pre-announces 2~3R early in news, releases the EXACT same player into FA pool with 0% duplicates, and handles both user signing (-2 morale) and rival expiry cleanly', () => {
    let st = buildSeasonState('epl');
    st = {
      ...st,
      season: {
        ...st.season!,
        budgetState: {
          ...st.season!.budgetState!,
          transferCashM: 120,
        },
      },
    };

    const hints = ensureFaDramaShockSchedule(st);
    expect(hints.length).toBe(2);
    const ev1 = hints[0];
    expect(ev1.ovr).toBeGreaterThanOrEqual(FA_DRAMA_MIN_OVR);
    expect(ev1.ovr).toBeLessThanOrEqual(FA_DRAMA_MAX_OVR);
    expect(ev1.signingBonusM).toBe(computeDramaShockSigningBonusM(ev1.ovr));
    expect(ev1.signingBonusM).toBeGreaterThanOrEqual(16);
    expect(ev1.signingBonusM).toBeLessThanOrEqual(26);
    expect(ev1.releaseRound - ev1.rumorRound).toBeGreaterThanOrEqual(2);
    expect(ev1.releaseRound - ev1.rumorRound).toBeLessThanOrEqual(3);

    // Step 1: At rumorRound (2~3R before release), news pre-announces the exact player!
    st = {
      ...st,
      season: {
        ...st.season!,
        currentRound: ev1.rumorRound,
        faDramaShockHints: hints,
      },
    };
    st = processFaDramaShockRoundEvents(st);
    const rumoredEvent = st.season!.faDramaShockHints!.find((e) => e.id === ev1.id)!;
    expect(rumoredEvent.status).toBe('rumored');

    const newsAtRumor = generateRoundNewsFeed({
      prevFeed: st.season!.newsFeed,
      seasonNumber: 1,
      round: ev1.rumorRound,
      totalRounds: st.season!.totalRounds,
      competition: 'league',
      leagueId: st.season!.leagueId,
      userClubName: st.userClub.name,
      formation: st.formation,
      activeTactic: st.defaultTactic,
      starters: st.starters,
      bench: st.bench,
      standings: st.season!.standings,
      clubs: st.season!.clubs,
      aiRosters: st.season!.aiRosters,
      transferWindows: st.season!.transferWindows,
      completedWindows: [],
      lastUserMatch: null,
      allPlayerStats: st.season!.allPlayerStats,
      faDramaShockHints: st.season!.faDramaShockHints,
    });
    const preAnnouncementArticle = newsAtRumor.items.find(
      (a) =>
        a.headline.includes(ev1.playerName) || a.body.includes(ev1.playerName),
    );
    expect(preAnnouncementArticle).toBeDefined();
    expect(preAnnouncementArticle!.headline).toContain(ev1.originClubName);
    expect(
      (newsAtRumor.communityPosts ?? []).some(
        (p) =>
          p.title.includes(ev1.playerName) || p.body.includes(ev1.playerName),
      ),
    ).toBe(true);

    // Step 2: At releaseRound, the EXACT pre-announced player moves from origin club -> FA pool!
    st = {
      ...st,
      season: {
        ...st.season!,
        currentRound: ev1.releaseRound,
      },
    };
    st = processFaDramaShockRoundEvents(st);
    const releasedEvent = st.season!.faDramaShockHints!.find((e) => e.id === ev1.id)!;
    expect(releasedEvent.status).toBe('released');

    // Exact player ID is now in freeAgentPool & at top of Always-On FA listings with isDramaShock = true
    expect(st.season!.freeAgentPool!.some((p) => p.id === ev1.playerId)).toBe(true);
    const listings = getAlwaysFaMarketListings(st.season!);
    expect(listings[0].player.id).toBe(ev1.playerId);
    expect(listings[0].isDramaShock).toBe(true);
    expect(listings[0].signingBonusM).toBe(ev1.signingBonusM);

    // Global roster integrity: 0 duplicates & origin club refilled to 16!
    const integrityAfterRelease = assertGlobalRosterIntegrity(st);
    expect(integrityAfterRelease.ok).toBe(true);
    expect(integrityAfterRelease.duplicates).toEqual([]);
    expect(integrityAfterRelease.clubSizeViolations).toEqual([]);

    // Branch A: User signs the drama-shock FA -> morale -2 applied, resale locked, 0 duplicates
    const releaseTarget = st.bench.find((p) => p && p.position !== 'GK')!;
    const signedRes = executeAlwaysFaSigning(st, {
      faPlayerId: ev1.playerId,
      releasePlayerId: releaseTarget.id,
    });
    expect(signedRes.signedPlayer?.id).toBe(ev1.playerId);
    expect(
      signedRes.state.season!.playerConditions?.[ev1.playerId]?.morale,
    ).toBe(FA_DRAMA_INITIAL_MORALE_PENALTY);
    expect(signedRes.state.season!.acquiredInCurrentWindowIds).toContain(
      ev1.playerId,
    );
    const integrityAfterUserSign = assertGlobalRosterIntegrity(signedRes.state);
    expect(integrityAfterUserSign.ok).toBe(true);
    expect(integrityAfterUserSign.duplicates).toEqual([]);
    expect(integrityAfterUserSign.clubSizeViolations).toEqual([]);

    // Branch B: User skips him -> at expiresRound another big club signs him away cleanly!
    const expiredState = processFaDramaShockRoundEvents({
      ...st,
      season: {
        ...st.season!,
        currentRound: ev1.expiresRound,
      },
    });
    const expiredEv = expiredState.season!.faDramaShockHints!.find(
      (e) => e.id === ev1.id,
    )!;
    expect(expiredEv.status).toBe('signed_by_other');
    expect(
      expiredState.season!.freeAgentPool!.some((p) => p.id === ev1.playerId),
    ).toBe(false);
    const integrityAfterExpiry = assertGlobalRosterIntegrity(expiredState);
    expect(integrityAfterExpiry.ok).toBe(true);
    expect(integrityAfterExpiry.duplicates).toEqual([]);
    expect(integrityAfterExpiry.clubSizeViolations).toEqual([]);
  });

  it('6) Verifies Pillar 1 & Pillar 3 UI guards (sleek synergy lines, click-to-preview, 4th Squad/Tactics tab, close confirm, no backdrop-blur/zoom)', () => {
    // Pillar 1: Normalized preview synergy link strokeWidth (no bloated 2.05 / 1.18)
    expect(pitchSrc).not.toContain('strokeWidth={2.05}');
    expect(pitchSrc).not.toContain('strokeWidth={1.18}');

    // Pillar 1: Original formation default + click-to-preview + 1-click return button
    expect(sharedSrc).toContain('현재 내 포메이션');
    expect(sharedSrc).toContain('원본 포메이션으로 돌아가기');
    // v12.88 touch-neutral copy
    expect(sharedSrc).toContain('피치에서 내 선수를 고르면 교체 미리보기');

    // Pillar 3: 4th tab [스쿼드 · 전술] & winter close confirmation modal
    expect(transferSrc).toContain('MarketSquadTacticsTab');
    expect(transferSrc).toContain('스쿼드 · 전술');
    expect(transferSrc).toContain('겨울 이적시장 마감 확인');
    expect(transferSrc).toContain('이번 시장 영입 · 다시 팔 수 없음');

    // Pillar 5: FA modal locker-room fallout badge
    expect(faSrc).toContain('라커룸 불화 · 계약 해지');

    // Technical constraints: zero backdrop-blur & zero zoom
    for (const src of [sharedSrc, transferSrc, faSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('zoom:');
    }
  });
});
