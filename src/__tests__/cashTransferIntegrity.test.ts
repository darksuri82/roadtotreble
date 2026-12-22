import { describe, expect, it } from 'vitest';
import {
  computeInSeasonMatchCashBonusM,
  createOpeningSeasonBudgetState,
  DRAFT_BUDGET_CAP_M,
  evaluateSquadBudget,
  FFP_TIER1_WINTER_MAX_ACQUISITIONS,
  FFP_TIER2_WINTER_MAX_LOANS,
  getWinterFfpPolicy,
  SEASON1_BASE_OPENING_GRANT_M,
  WINTER_MAX_ACQUISITIONS,
  WINTER_MAX_LOANS,
} from '../engine/budgetEngine';
import {
  computeClubDirectBuyPriceM,
  computeSaleNetProceeds,
  generateInstantCashSellOffers,
  generateWinterMarketSpecials,
  getAllExplorableWorldClubs,
} from '../engine/cashTransferEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  AI_CLUB_SQUAD_SIZE,
  assertGlobalRosterIntegrity,
  canReleaseOrSellFromUserSquad,
  isSoleClubGoalkeeper,
  returnAllLoanedPlayersToOriginClubs,
  validateMarketCloseGate,
} from '../engine/rosterIntegrity';
import {
  checkTransferWindowTrigger,
  getSingleWinterTransferWindows,
} from '../engine/transferEngine';
import {
  handleEnterDynastyOffseason,
  handleOffseasonDecideExpiringContract,
} from '../store/dynastyReducerHelpers';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState } from '../types/game';
import type { LeagueId } from '../types/league';
import type { Player } from '../types/player';
import { loadStoryScenarioBundle } from '../data/story/storyRegistry';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';

function buildDraftedCareerState(
  leagueId: LeagueId = 'epl',
  customSquad?: Player[],
): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  if (customSquad && customSquad.length === 16) {
    st = {
      ...st,
      starters: customSquad.slice(0, 11),
      bench: customSquad.slice(11, 16),
    };
  }
  st = gameReducer(st, {
    type: 'SELECT_LEAGUE',
    payload: { leagueId },
  });
  return st;
}

function advanceToWinterWindow(state: GameState): GameState {
  let st = state;
  const winterRound = st.season!.transferWindows[0];
  let safety = 0;
  while (
    st.season &&
    st.season.currentRound < winterRound &&
    !st.season.transferMarket.isOpen &&
    safety < 30
  ) {
    st = gameReducer(st, {
      type: 'SIMULATE_ONE_FAST_ROUND',
      payload: { stopAtTransfer: true, stopAtCup: false },
    });
    if (st.season?.pendingFfpOpeningNotice) {
      st = gameReducer(st, { type: 'DISMISS_FFP_OPENING_NOTICE' });
    }
    if (st.season?.pendingInjuryAlerts?.length) {
      st = gameReducer(st, { type: 'DISMISS_INJURY_ALERTS' });
    }
    if (st.season?.pendingAwakeningAlerts?.length) {
      st = gameReducer(st, { type: 'DISMISS_AWAKENING_ALERT' });
    }
    if (st.season?.pendingPremonitionAlerts?.length) {
      st = gameReducer(st, { type: 'DISMISS_PREMONITION_ALERT' });
    }
    if (st.season?.tacticalAdaptation?.pendingAlert) {
      st = gameReducer(st, { type: 'DISMISS_ADAPTATION_ALERT' });
    }
    if (st.season?.managerEvents?.activeEvent) {
      const choiceId = st.season.managerEvents.activeEvent.choices[0].id;
      st = gameReducer(st, {
        type: 'RESOLVE_MANAGER_EVENT',
        payload: { choiceId },
      });
      st = gameReducer(st, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
    }
    safety += 1;
  }
  return st;
}

describe('Phase 1 Cash Transfer System & Global Roster Integrity', () => {
  it('1) Draft budget carryover (€20M base grant + 100% remaining draft budget) & first-half match cash accumulation', () => {
    const gk = ACTIVE_PLAYERS.find((p) => p.position === 'GK' && p.ovr <= 78)!;
    const outfield = ACTIVE_PLAYERS.filter(
      (p) => p.position !== 'GK' && p.ovr >= 74 && p.ovr <= 78,
    ).slice(0, 15);
    const valueSquad = [gk, ...outfield];
    const evalBudget = evaluateSquadBudget(valueSquad);
    expect(evalBudget.ffpTier).toBe(0);
    expect(evalBudget.remainingM).toBeGreaterThan(200);

    const openingBudget = createOpeningSeasonBudgetState(valueSquad);
    expect(openingBudget.openingGrantM).toBe(SEASON1_BASE_OPENING_GRANT_M);
    expect(openingBudget.draftBudgetCarryover).toBe(evalBudget.remainingM);
    expect(openingBudget.transferCashM).toBe(
      SEASON1_BASE_OPENING_GRANT_M + evalBudget.remainingM,
    );

    const st = buildDraftedCareerState('epl', valueSquad);
    expect(st.season?.budgetState?.openingGrantM).toBe(SEASON1_BASE_OPENING_GRANT_M);
    expect(st.season?.budgetState?.draftBudgetCarryover).toBe(evalBudget.remainingM);
    expect(st.season?.draftBudgetCarryover).toBe(evalBudget.remainingM);
    expect(st.season?.budgetState?.transferCashM).toBe(
      SEASON1_BASE_OPENING_GRANT_M + evalBudget.remainingM,
    );

    // First-half (19R) average accumulation simulation: 9W 4D 6L (10 home) + 1 cup win => €22M (tightened ~30% in v12.12)
    let firstHalfCash = 0;
    for (let r = 1; r <= 19; r += 1) {
      const won = r <= 9;
      const drew = r >= 10 && r <= 13;
      const isHome = r % 2 === 1;
      firstHalfCash += computeInSeasonMatchCashBonusM({
        competition: 'league',
        won,
        drew,
        isHome,
        round: r,
        totalRounds: 38,
      });
    }
    firstHalfCash += computeInSeasonMatchCashBonusM({
      competition: 'cup',
      won: true,
      drew: false,
      isHome: true,
      round: 14,
      totalRounds: 38,
    });
    expect(firstHalfCash).toBeGreaterThanOrEqual(18);
    expect(firstHalfCash).toBeLessThanOrEqual(35);
  });

  it('2) Single winter transfer window only (19R for 20-team, 17R for 18-team) + staff coach timing + simplified FFP', () => {
    expect(getSingleWinterTransferWindows(38)).toEqual([19]);
    expect(getSingleWinterTransferWindows(34)).toEqual([17]);

    // Must NOT trigger at legacy 10R or 28R
    expect(checkTransferWindowTrigger(10, [19], [])).toBeNull();
    expect(checkTransferWindowTrigger(28, [19], [])).toBeNull();
    expect(checkTransferWindowTrigger(19, [19], [])).toEqual({
      windowIndex: 1,
      triggerRound: 19,
    });
    expect(checkTransferWindowTrigger(19, [19], [1])).toBeNull();

    const eplState = buildDraftedCareerState('epl');
    expect(eplState.season?.transferWindows).toEqual([19]);

    const bundesState = buildDraftedCareerState('bundesliga');
    expect(bundesState.season?.transferWindows).toEqual([17]);

    // Simplified FFP policy checks
    const p0 = getWinterFfpPolicy({ ...createOpeningSeasonBudgetState([]), ffpTier: 0 });
    expect(p0.maxAcquisitions).toBe(WINTER_MAX_ACQUISITIONS);
    expect(p0.maxLoans).toBe(WINTER_MAX_LOANS);
    expect(p0.cashBuyAllowed).toBe(true);

    const p1 = getWinterFfpPolicy({ ...createOpeningSeasonBudgetState([]), ffpTier: 1 });
    expect(p1.maxAcquisitions).toBe(FFP_TIER1_WINTER_MAX_ACQUISITIONS);
    expect(p1.cashBuyAllowed).toBe(true);

    const p2 = getWinterFfpPolicy({ ...createOpeningSeasonBudgetState([]), ffpTier: 2 });
    expect(p2.cashBuyAllowed).toBe(false);
    expect(p2.maxLoans).toBe(FFP_TIER2_WINTER_MAX_LOANS);
    expect(p2.maxAcquisitions).toBe(FFP_TIER2_WINTER_MAX_LOANS);
  });

  it('3) Sequential cash buy -> cash sell -> release to FA -> 6-month loan -> offseason loan return keeps 0 duplicates, 16-man AI clubs, FA registration & sole GK protection', () => {
    const start = buildDraftedCareerState('epl');
    // Verify 95 non-user Big-5 clubs are all explorable
    const allClubs = getAllExplorableWorldClubs(start.season!);
    expect(allClubs.length).toBe(95);

    // Advance to 19R winter window
    let st = advanceToWinterWindow(start);
    expect(st.season!.currentRound).toBe(19);
    expect(st.season!.transferMarket.isOpen).toBe(true);
    // Staff coach triggers at the same 19R halfway mark
    expect(st.season!.staffCoach?.pendingSelection).toBe(true);

    // Give ample test cash to exercise full transaction pipeline
    st = {
      ...st,
      season: {
        ...st.season!,
        budgetState: {
          ...st.season!.budgetState!,
          ffpTier: 0,
          transferCashM: 350,
        },
        transferMarket: {
          ...st.season!.transferMarket,
          attemptsRemaining: 4,
          maxAttempts: 4,
          ffpEmbargoActive: false,
        },
      },
    };

    // Winter 4 specials sanity check
    const specials = generateWinterMarketSpecials({
      season: st.season!,
      starters: st.starters,
      bench: st.bench,
      userRank: 5,
    });
    expect(specials.winterBargainPool.length).toBeGreaterThanOrEqual(2);
    expect(specials.winterBargainPool.length).toBeLessThanOrEqual(3);
    for (const b of specials.winterBargainPool) {
      expect(b.discountPct).toBeGreaterThanOrEqual(20);
      expect(b.discountPct).toBeLessThanOrEqual(30);
      expect([-1, -2]).toContain(b.initialMoralePenalty);
    }
    expect(specials.winterLoanPool.length).toBeGreaterThan(0);
    for (const l of specials.winterLoanPool) {
      expect(l.player.ovr).toBeGreaterThanOrEqual(82);
      expect(l.player.ovr).toBeLessThanOrEqual(86);
      expect(l.loanFeeM).toBeGreaterThanOrEqual(6);
      expect(l.loanFeeM).toBeLessThanOrEqual(14);
    }
    expect(specials.winterMegaOffer).not.toBeNull();
    expect(specials.winterMegaOffer!.premiumPct).toBeGreaterThanOrEqual(25);
    expect(specials.winterMegaOffer!.premiumPct).toBeLessThanOrEqual(40);

    // Verify winter direct buy premium (+15~25%) vs summer regular price (0%)
    const nfsSet = new Set(st.season!.transferMarket.nfsPlayerIds ?? []);
    const sampleClub =
      allClubs.find((c) =>
        c.roster.some(
          (p) => !isSoleClubGoalkeeper(c.roster, p.id) && !nfsSet.has(p.id),
        ),
      ) ?? allClubs[0];
    const sampleTarget = sampleClub.roster.find(
      (p) => !isSoleClubGoalkeeper(sampleClub.roster, p.id) && !nfsSet.has(p.id),
    )!;
    const winterPricing = computeClubDirectBuyPriceM({
      player: sampleTarget,
      clubRank: sampleClub.clubRank,
      leagueSize: sampleClub.leagueSize,
      isWinter: true,
    });
    const summerPricing = computeClubDirectBuyPriceM({
      player: sampleTarget,
      clubRank: sampleClub.clubRank,
      leagueSize: sampleClub.leagueSize,
      isWinter: false,
    });
    expect(winterPricing.premiumPct).toBeGreaterThanOrEqual(15);
    expect(winterPricing.premiumPct).toBeLessThanOrEqual(25);
    expect(summerPricing.premiumPct).toBe(0);
    expect(summerPricing.askingPriceM).toBe(summerPricing.marketValueM);

    // ── A) Sole GK protection on AI club (cannot buy sole GK) ──
    const clubWithSoleGk = allClubs.find(
      (c) => c.roster.filter((p) => p.position === 'GK').length === 1,
    );
    if (clubWithSoleGk) {
      const soleAiGk = clubWithSoleGk.roster.find((p) => p.position === 'GK')!;
      expect(isSoleClubGoalkeeper(clubWithSoleGk.roster, soleAiGk.id)).toBe(true);
      const blockedBuy = gameReducer(st, {
        type: 'CASH_BUY_PLAYER',
        payload: {
          targetPlayer: soleAiGk,
          sellingClub: clubWithSoleGk.club,
          sellingLeagueId: clubWithSoleGk.leagueId,
          feeM: 20,
          skipHijackCheck: true,
        },
      });
      const userIdsAfterBlocked = [...blockedBuy.starters, ...blockedBuy.bench]
        .filter((p): p is Player => p !== null)
        .map((p) => p.id);
      expect(userIdsAfterBlocked).not.toContain(soleAiGk.id);
    }

    // ── B) Cash Buy from another club (fluid 16 -> 17 players) ──
    const cashBeforeBuy = st.season!.budgetState!.transferCashM;
    st = gameReducer(st, {
      type: 'CASH_BUY_PLAYER',
      payload: {
        targetPlayer: sampleTarget,
        sellingClub: sampleClub.club,
        sellingLeagueId: sampleClub.leagueId,
        feeM: winterPricing.askingPriceM,
        skipHijackCheck: true,
      },
    });
    expect(st.season!.budgetState!.transferCashM).toBe(
      cashBeforeBuy - winterPricing.askingPriceM,
    );
    expect(
      [...st.starters, ...st.bench].filter(Boolean).length,
    ).toBe(17);
    // Closing MUST be blocked while at 17/16
    const closeAt17 = gameReducer(st, { type: 'TRANSFER_CLOSE_WINDOW' });
    expect(closeAt17.season!.transferMarket.isOpen).toBe(true);
    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // ── C) 6-Month Loan (fluid 17 -> 18 players) ──
    const loanTarget = st.season!.transferMarket.winterLoanPool![0];
    st = gameReducer(st, {
      type: 'CASH_LOAN_PLAYER',
      payload: {
        loanId: loanTarget.id,
        targetPlayer: loanTarget.player,
        originClub: loanTarget.originClub,
        originLeagueId: loanTarget.originLeagueId,
        loanFeeM: loanTarget.loanFeeM,
      },
    });
    expect([...st.starters, ...st.bench].filter(Boolean).length).toBe(18);
    expect(
      st.season!.loanedIn?.some((r) => r.playerId === loanTarget.player.id),
    ).toBe(true);
    // Loaned player MUST be locked from selling or releasing
    expect(
      canReleaseOrSellFromUserSquad(st.starters, st.bench, loanTarget.player.id).allowed,
    ).toBe(false);
    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // ── D) Cash Sell 1 non-loaned outfield player (18 -> 17) ──
    const sellCandidate = [...st.starters, ...st.bench].find(
      (p): p is Player =>
        p !== null && !p.isLoanedIn && p.position !== 'GK',
    )!;
    const sellOffers = generateInstantCashSellOffers({
      player: sellCandidate,
      season: st.season!,
      rng: () => 0.9,
    });
    expect(sellOffers.length).toBeGreaterThanOrEqual(1);
    const bestSellOffer = sellOffers[0];
    const cashBeforeSell = st.season!.budgetState!.transferCashM;
    st = gameReducer(st, {
      type: 'CASH_SELL_PLAYER',
      payload: {
        playerId: sellCandidate.id,
        buyingClub: bestSellOffer.buyingClub,
        buyingLeagueId: bestSellOffer.buyingLeagueId,
        cashM: bestSellOffer.offerCashM,
      },
    });
    expect(st.season!.budgetState!.transferCashM).toBe(
      cashBeforeSell + computeSaleNetProceeds(bestSellOffer.offerCashM).netProceedsM,
    );
    expect([...st.starters, ...st.bench].filter(Boolean).length).toBe(17);
    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // ── E) Release 1 non-loaned outfield player -> joins another club, never the user's own FA pool (17 -> 16, v12.89) ──
    const releaseCandidate = [...st.starters, ...st.bench].find(
      (p): p is Player =>
        p !== null && !p.isLoanedIn && p.position !== 'GK',
    )!;
    st = gameReducer(st, {
      type: 'CASH_RELEASE_PLAYER',
      payload: { playerId: releaseCandidate.id },
    });
    expect([...st.starters, ...st.bench].filter(Boolean).length).toBe(16);
    expect(
      st.season!.freeAgentPool?.some((p) => p.id === releaseCandidate.id),
    ).toBe(false);
    expect(st.season!.userDepartedSeasonById?.[releaseCandidate.id]).toBe(1);
    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // ── F) Sole GK protection on user squad ──
    const userGks = [...st.starters, ...st.bench].filter(
      (p): p is Player => p !== null && p.position === 'GK',
    );
    if (userGks.length === 1) {
      expect(
        canReleaseOrSellFromUserSquad(st.starters, st.bench, userGks[0].id).allowed,
      ).toBe(false);
    }

    // ── G) Emergency €0 FA anti-softlock when broke & <= 15 players ──
    const cutForSoftlockTest = [...st.starters, ...st.bench].find(
      (p): p is Player =>
        p !== null && !p.isLoanedIn && p.position !== 'GK',
    )!;
    st = gameReducer(st, {
      type: 'CASH_RELEASE_PLAYER',
      payload: { playerId: cutForSoftlockTest.id },
    });
    expect([...st.starters, ...st.bench].filter(Boolean).length).toBe(15);
    st = {
      ...st,
      season: {
        ...st.season!,
        budgetState: { ...st.season!.budgetState!, transferCashM: 0 },
      },
    };
    // Cannot close at 15/16
    expect(validateMarketCloseGate(st.starters, st.bench, false).canClose).toBe(false);
    // Emergency €0 FA rescues squad back to 16/16 even at €0M
    st = gameReducer(st, {
      type: 'CASH_SIGN_FREE_AGENT',
      payload: { emergencyFree: true },
    });
    expect([...st.starters, ...st.bench].filter(Boolean).length).toBe(16);
    expect(validateMarketCloseGate(st.starters, st.bench, false).canClose).toBe(true);
    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // Now closing succeeds cleanly!
    st = gameReducer(st, { type: 'TRANSFER_CLOSE_WINDOW' });
    expect(st.season!.transferMarket.isOpen).toBe(false);
    expect(assertGlobalRosterIntegrity(st).ok).toBe(true);

    // ── H) Season-end Loan Return Integrity ──
    const returned = returnAllLoanedPlayersToOriginClubs(st);
    const afterReturn = returned.state;
    expect(returned.returnedPlayers.length).toBe(1);
    expect(returned.returnedPlayers[0].player.id).toBe(loanTarget.player.id);
    // Loaned player removed from user squad, returned to origin club, 0 duplicates, all clubs still 16!
    const userIdsAfterReturn = [...afterReturn.starters, ...afterReturn.bench]
      .filter((p): p is Player => p !== null)
      .map((p) => p.id);
    expect(userIdsAfterReturn).not.toContain(loanTarget.player.id);
    expect(afterReturn.season!.loanedIn).toEqual([]);
    const postReturnIntegrity = assertGlobalRosterIntegrity(afterReturn);
    expect(postReturnIntegrity.duplicates).toEqual([]);
    expect(postReturnIntegrity.clubSizeViolations).toEqual([]);
    expect(postReturnIntegrity.loanViolations).toEqual([]);

    // ── I) Offseason entry also auto-returns loans & expiring-contract release enters freeAgentPool ──
    const offseasonState = handleEnterDynastyOffseason(
      { ...st, phase: 'season_end' },
      () => 0.5,
    );
    expect(offseasonState.phase).toBe('offseason');
    expect(offseasonState.season!.loanedIn).toEqual([]);
    expect(
      [...offseasonState.starters, ...offseasonState.bench]
        .filter((p): p is Player => p !== null)
        .some((p) => p.isLoanedIn),
    ).toBe(false);
    const offIntegrity = assertGlobalRosterIntegrity(offseasonState);
    expect(offIntegrity.duplicates).toEqual([]);
    expect(offIntegrity.clubSizeViolations).toEqual([]);

    const expCandidate = offseasonState.dynasty?.offseason?.expiringContracts?.find(
      (c) => c.decision === 'pending' && c.player.position !== 'GK',
    );
    if (expCandidate) {
      const afterExpRelease = handleOffseasonDecideExpiringContract(
        offseasonState,
        expCandidate.player.id,
        'released',
      );
      // v12.88 a released expiring player really joins a Big-5 club (the offseason copy says so),
      // so he can no longer be re-signed cheaply from the FA pool
      const inAiRoster = Object.values(afterExpRelease.season!.otherLeagues ?? {}).some((bg) =>
        Object.values(bg?.aiRosters ?? {}).some((roster) =>
          roster.some((p) => p.id === expCandidate.player.id),
        ),
      ) || Object.values(afterExpRelease.season!.aiRosters ?? {}).some((roster) =>
        roster.some((p) => p.id === expCandidate.player.id),
      );
      expect(inAiRoster).toBe(true);
      expect(
        afterExpRelease.season!.freeAgentPool?.some(
          (p) => p.id === expCandidate.player.id,
        ),
      ).toBe(false);
      expect(assertGlobalRosterIntegrity(afterExpRelease).duplicates).toEqual([]);
    }
  });

  it('4) UCL special_transfer market is completely removed for both 36-team UCL and Story Mode direct R16', async () => {
    // 4-A) Standard career Top-4 -> ENTER_UCL_MODE goes straight to league_phase
    let st = buildDraftedCareerState('epl');
    // Force Top 1 standing & season_end
    const topStandings = [...st.season!.standings].sort((a, b) =>
      a.teamId === 'user-club' ? -1 : b.teamId === 'user-club' ? 1 : 0,
    );
    st = {
      ...st,
      phase: 'season_end',
      season: {
        ...st.season!,
        currentRound: st.season!.totalRounds,
        standings: topStandings,
      },
    };
    const uclState = gameReducer(st, { type: 'ENTER_UCL_MODE' });
    expect(uclState.phase).toBe('ucl');
    expect(uclState.season!.ucl?.stage).toBe('league_phase');
    expect(uclState.season!.transferMarket.isOpen).toBe(false);
    expect(uclState.season!.transferMarket.isUclSpecial).toBe(false);

    // 4-B) Story Mode direct-R16 -> ENTER_UCL_MODE goes straight to r16 (no special_transfer)
    const bundle = await loadStoryScenarioBundle('0708_manutd');
    let story = createInitialState();
    story = gameReducer(story, {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle },
    });
    story = gameReducer(story, {
      type: 'START_STORY_SEASON',
      payload: { bundle },
    });
    expect(story.season!.transferWindows).toEqual([19]);
    story = {
      ...story,
      phase: 'season_end',
      season: {
        ...story.season!,
        currentRound: story.season!.totalRounds,
      },
    };
    const storyUcl = gameReducer(story, { type: 'ENTER_UCL_MODE' });
    expect(storyUcl.phase).toBe('ucl');
    expect(storyUcl.season!.ucl?.stage).toBe('r16');
    expect(storyUcl.season!.transferMarket.isOpen).toBe(false);
  });

  it('5) Legacy save migration handles missing Phase 1 fields, 3-window schedules, and stuck special_transfer saves with zero crashes', () => {
    const st = buildDraftedCareerState('epl');
    // Simulate a pre-Phase-1 legacy save payload missing all new fields
    const legacySave = JSON.parse(JSON.stringify(st)) as GameState;
    legacySave.season!.transferWindows = [10, 19, 28];
    delete legacySave.season!.freeAgentPool;
    delete legacySave.season!.releasedToFaIds;
    delete legacySave.season!.loanedIn;
    delete legacySave.season!.academyYouth;
    delete legacySave.season!.draftBudgetCarryover;
    delete legacySave.season!.transferMarket.winterBargainPool;
    delete legacySave.season!.transferMarket.winterLoanPool;
    delete legacySave.season!.transferMarket.winterMegaOffer;
    legacySave.season!.ucl = {
      stage: 'special_transfer',
      teams: [],
      clubs: [],
      aiRosters: {},
      leaguePhaseFixtures: [],
      leaguePhaseRound: 0,
      standings: [],
      userLeaguePhaseRank: null,
      enteredViaPlayoff: false,
      knockoutLeg: 1,
      ties: { playoff: [], r16: [], qf: [], sf: [], final: [] },
      userEliminatedAt: null,
      championTeamId: null,
      lastUserMatch: null,
      completed: false,
      userParticipated: true,
    };

    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    const mockStorage = {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => storageMap.set(k, v),
      removeItem: (k: string) => storageMap.delete(k),
      clear: () => storageMap.clear(),
    };
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: mockStorage },
    });
    try {
      storageMap.set('football_draft_game_state_v5', JSON.stringify(legacySave));
      const loaded = loadSavedGameState();
      expect(loaded.season).not.toBeNull();
      expect(loaded.season!.transferWindows).toEqual([19]);
      expect(Array.isArray(loaded.season!.freeAgentPool)).toBe(true);
      expect(Array.isArray(loaded.season!.releasedToFaIds)).toBe(true);
      expect(Array.isArray(loaded.season!.loanedIn)).toBe(true);
      expect(loaded.season!.ucl?.stage).toBe('league_phase');
      expect(assertGlobalRosterIntegrity(loaded).duplicates).toEqual([]);
      expect(AI_CLUB_SQUAD_SIZE).toBe(16);
      expect(DRAFT_BUDGET_CAP_M).toBe(800);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });
});
