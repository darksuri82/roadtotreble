import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import {
  computeHijackProbability,
  computeNfsProbability,
  computeRealisticNoBidProbability,
  COUNTER_OFFER_MAX_MARKUP_PCT,
  COUNTER_OFFER_MIN_MARKUP_PCT,
  evaluateRealisticCashSellOffers,
  evaluateSellingClubStance,
  evaluateTransferNegotiation,
  generateQuickSaleDiscountOffer,
  generateWindowNfsMap,
  getAllExplorableWorldClubs,
  isPopularHijackTarget,
  QUICK_SALE_MIN_OVR,
  rollRealisticHijackBid,
} from '../engine/cashTransferEngine';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import { assertGlobalRosterIntegrity, isSoleClubGoalkeeper } from '../engine/rosterIntegrity';
import {
  computePlayerMarketValueM,
  computeSaleNetProceeds,
} from '../engine/transferEngine';
import {
  handleEnterDynastyOffseason,
  handleOffseasonDirectCashBuy,
  handleOffseasonResolveHijack,
} from '../store/dynastyReducerHelpers';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState } from '../types/game';
import type { LeagueId } from '../types/league';
import type { Player } from '../types/player';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildSeasonState(leagueId: LeagueId = 'epl'): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, {
    type: 'SELECT_LEAGUE',
    payload: { leagueId },
  });
  return st;
}

function advanceToWinterWindow(start: GameState): GameState {
  let st = start;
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

function makeMockPlayer(overrides: Partial<Player> & { id: string; ovr: number }): Player {
  return {
    name: `Test Player ${overrides.id}`,
    position: 'FW',
    mainPositions: ['ST'],
    secondaryPositions: ['LW'],
    att: overrides.ovr,
    mid: Math.max(60, overrides.ovr - 6),
    def: 45,
    stamina: 82,
    age: 25,
    club: 'Test FC',
    leagueId: 'epl',
    nationality: 'England',
    nationalityCode: 'GB',
    playstyles: ['poacher'],
    scoutNote: '',
    isLegend: false,
    ...overrides,
  };
}

describe('v12.8.0 Transfer Market Realism & Balance Patch', () => {
  it('1) Realistic sell demand produces higher no-bid rates for low-OVR/aging players, non-zero no-bid for OVR 83+, OVR 77+ 1-time -30% quick-sale, and blocks OVR <= 76 quick-sale', () => {
    const base = buildSeasonState('epl');
    const season = base.season!;

    const lowOvrAging = makeMockPlayer({ id: 'low-aging-74', ovr: 74, age: 34 });
    const midTier = makeMockPlayer({ id: 'mid-79', ovr: 79, age: 26 });
    const star85 = makeMockPlayer({ id: 'star-85', ovr: 85, age: 25 });

    const lowMeta = computeRealisticNoBidProbability({
      player: lowOvrAging,
      season,
      isWinter: true,
    });
    const midMeta = computeRealisticNoBidProbability({
      player: midTier,
      season,
      isWinter: true,
    });
    const starMeta = computeRealisticNoBidProbability({
      player: star85,
      season,
      isWinter: true,
    });

    expect(lowMeta.probability).toBeGreaterThanOrEqual(0.6);
    expect(lowMeta.probability).toBeLessThanOrEqual(0.75);
    expect(midMeta.probability).toBeGreaterThanOrEqual(0.15);
    expect(midMeta.probability).toBeLessThanOrEqual(0.25);
    expect(starMeta.probability).toBeGreaterThanOrEqual(0.1);
    expect(starMeta.probability).toBeLessThanOrEqual(0.18);

    // Monte Carlo 300-sample distribution check
    const rngLow = makeSeededRng(1001);
    const rngMid = makeSeededRng(1002);
    const rngStar = makeSeededRng(1003);
    const trials = 300;
    let lowNoBids = 0;
    let midNoBids = 0;
    let starNoBids = 0;

    for (let i = 0; i < trials; i += 1) {
      const rLow = evaluateRealisticCashSellOffers({
        player: lowOvrAging,
        season,
        isWinter: true,
        rng: rngLow,
      });
      if (rLow.offers.length === 0) {
        lowNoBids += 1;
        expect(rLow.noBidReason).toBeTruthy();
        expect(rLow.canQuickSale).toBe(false);
      }

      const rMid = evaluateRealisticCashSellOffers({
        player: midTier,
        season,
        isWinter: true,
        rng: rngMid,
      });
      if (rMid.offers.length === 0) {
        midNoBids += 1;
        expect(rMid.canQuickSale).toBe(true);
      }

      const rStar = evaluateRealisticCashSellOffers({
        player: star85,
        season,
        isWinter: true,
        rng: rngStar,
      });
      if (rStar.offers.length === 0) {
        starNoBids += 1;
        expect(rStar.canQuickSale).toBe(true);
      }
    }

    const lowRate = lowNoBids / trials;
    const midRate = midNoBids / trials;
    const starRate = starNoBids / trials;

    expect(lowRate).toBeGreaterThan(0.55);
    expect(lowRate).toBeGreaterThan(midRate);
    expect(midRate).toBeGreaterThan(0.1);
    expect(starRate).toBeGreaterThan(0.05); // Never 100% guaranteed cash sale
    expect(starRate).toBeLessThan(0.26);

    // Quick-Sale (-30%) safety valve strictly enforced at OVR >= 77
    expect(QUICK_SALE_MIN_OVR).toBe(77);
    const blocked76 = generateQuickSaleDiscountOffer({
      player: makeMockPlayer({ id: 'p-76', ovr: 76 }),
      season,
    });
    expect(blocked76).toBeNull();

    const ok77Player = makeMockPlayer({ id: 'p-77', ovr: 77 });
    const quick77 = generateQuickSaleDiscountOffer({
      player: ok77Player,
      season,
    });
    expect(quick77).not.toBeNull();
    expect(quick77!.isQuickSale).toBe(true);
    expect(quick77!.deltaPct).toBe(-30);
    expect(quick77!.offerCashM).toBe(
      Math.max(3, Math.round(computePlayerMarketValueM(ok77Player) * 0.7)),
    );

    // Store-level pitched sale & quick-sale tracking (1x per window)
    let winter = advanceToWinterWindow(base);
    const sellTarget = [...winter.starters, ...winter.bench].find(
      (p): p is Player => p !== null && p.position !== 'GK' && p.ovr >= 77,
    )!;
    winter = gameReducer(winter, {
      type: 'RECORD_PITCHED_SALE',
      payload: { playerId: sellTarget.id },
    });
    expect(winter.season!.transferMarket.pitchedSalePlayerIds).toContain(sellTarget.id);

    const qsOffer = generateQuickSaleDiscountOffer({
      player: sellTarget,
      season: winter.season!,
    })!;
    const cashBefore = winter.season!.budgetState!.transferCashM;
    winter = gameReducer(winter, {
      type: 'CASH_SELL_PLAYER',
      payload: {
        playerId: sellTarget.id,
        buyingClub: qsOffer.buyingClub,
        buyingLeagueId: qsOffer.buyingLeagueId,
        cashM: qsOffer.offerCashM,
        isQuickSale: true,
      },
    });
    expect(winter.season!.budgetState!.transferCashM).toBe(
      cashBefore + computeSaleNetProceeds(qsOffer.offerCashM).netProceedsM,
    );
    expect(winter.season!.transferMarket.quickSaleUsedPlayerIds).toContain(
      sellTarget.id,
    );
    expect(winter.season!.transferMarket.lastActionMessage).toContain('급매(-30%)');
  });

  it('2) Club-to-club buying negotiation produces stance-driven counter-offers capped at +8%~+20% and locks failedNegotiationIds for the current window', () => {
    const base = buildSeasonState('epl');
    let winter = advanceToWinterWindow(base);
    const clubs = getAllExplorableWorldClubs(winter.season!);
    const topClub = clubs.find((c) => c.clubRank <= 3) ?? clubs[0];
    const bottomClub = clubs.find((c) => c.clubRank >= c.leagueSize - 3) ?? clubs[clubs.length - 1];

    const youngAce = makeMockPlayer({ id: 'young-ace', ovr: 86, age: 21 });
    const benchVet = makeMockPlayer({ id: 'bench-vet', ovr: 76, age: 33 });

    const firmStance = evaluateSellingClubStance({
      player: youngAce,
      club: topClub.club,
      clubRank: 1,
      leagueSize: 20,
      isStarter: true,
      isWinter: true,
    });
    const openStance = evaluateSellingClubStance({
      player: benchVet,
      club: bottomClub.club,
      clubRank: 19,
      leagueSize: 20,
      isStarter: false,
      isWinter: false,
    });

    expect(firmStance.stance).toBe('firm');
    expect(firmStance.label).toBe('매우 완강');
    expect(openStance.stance).toBe('negotiable');
    expect(openStance.label).toBe('협상 가능');

    // Run 200 negotiation trials on a firm club at baseline price
    const rng = makeSeededRng(2028);
    const askingPriceM = 100;
    let acceptedCount = 0;
    let counterCount = 0;
    let rejectedCount = 0;

    for (let i = 0; i < 200; i += 1) {
      const res = evaluateTransferNegotiation({
        player: youngAce,
        club: topClub.club,
        clubRank: 1,
        leagueSize: 20,
        isStarter: true,
        isWinter: true,
        askingPriceM,
        offeredPriceM: askingPriceM,
        rng,
      });
      if (res.outcome === 'accepted') acceptedCount += 1;
      else if (res.outcome === 'counter') {
        counterCount += 1;
        expect(res.counterPriceM).toBeDefined();
        expect(res.counterMarkupPct).toBeGreaterThanOrEqual(
          COUNTER_OFFER_MIN_MARKUP_PCT,
        );
        expect(res.counterMarkupPct).toBeLessThanOrEqual(
          COUNTER_OFFER_MAX_MARKUP_PCT,
        );
        expect(res.counterPriceM!).toBeGreaterThanOrEqual(108);
        expect(res.counterPriceM!).toBeLessThanOrEqual(120);
      } else {
        rejectedCount += 1;
      }
    }
    expect(acceptedCount).toBeGreaterThan(0);
    expect(counterCount).toBeGreaterThan(0);
    expect(rejectedCount).toBeGreaterThan(0);

    // Failed negotiation persists in failedNegotiationIds & blocks re-purchase in same window
    const targetEntry = clubs[5];
    const targetPlayer = targetEntry.roster.find(
      (p) => !isSoleClubGoalkeeper(targetEntry.roster, p.id),
    )!;
    winter = {
      ...winter,
      season: {
        ...winter.season!,
        budgetState: {
          ...winter.season!.budgetState!,
          ffpTier: 0,
          transferCashM: 300,
        },
        transferMarket: {
          ...winter.season!.transferMarket,
          attemptsRemaining: 4,
          nfsPlayerIds: [],
        },
      },
    };
    winter = gameReducer(winter, {
      type: 'RECORD_FAILED_NEGOTIATION',
      payload: { playerId: targetPlayer.id, message: '협상 결렬 테스트' },
    });
    expect(winter.season!.transferMarket.failedNegotiationIds).toContain(
      targetPlayer.id,
    );

    const cashBeforeBlocked = winter.season!.budgetState!.transferCashM;
    const blockedRetry = gameReducer(winter, {
      type: 'CASH_BUY_PLAYER',
      payload: {
        targetPlayer,
        sellingClub: targetEntry.club,
        sellingLeagueId: targetEntry.leagueId,
        feeM: 25,
        skipHijackCheck: true,
      },
    });
    expect(blockedRetry.season!.budgetState!.transferCashM).toBe(
      cashBeforeBlocked,
    );
    expect(blockedRetry.season!.transferMarket.lastActionMessage).toContain('결렬');

    // Closing the transfer window resets failedNegotiationIds & pitchedSalePlayerIds
    const closed = gameReducer(winter, { type: 'TRANSFER_CLOSE_WINDOW' });
    expect(closed.season!.transferMarket.failedNegotiationIds).toEqual([]);
    expect(closed.season!.transferMarket.pitchedSalePlayerIds).toEqual([]);
    expect(closed.season!.transferMarket.quickSaleUsedPlayerIds).toEqual([]);
  });

  it('3) Enforces STRICT mutual exclusion (0% hijack after counter-offer acceptance), elevates popular-target hijack rates, and preserves 0% duplicates + breaking news on hijack fold', () => {
    const base = buildSeasonState('epl');
    let winter = advanceToWinterWindow(base);
    const clubs = getAllExplorableWorldClubs(winter.season!);
    const seller = clubs[0];

    const popularStar = makeMockPlayer({
      id: 'pop-star-89',
      name: 'Super Wonderkid',
      ovr: 89,
      age: 21,
    });
    const normalPlayer = makeMockPlayer({
      id: 'norm-80',
      name: 'Solid Rotation',
      ovr: 80,
      age: 27,
    });

    expect(
      isPopularHijackTarget({ targetPlayer: popularStar, season: winter.season! }),
    ).toBe(true);
    expect(
      isPopularHijackTarget({ targetPlayer: normalPlayer, season: winter.season! }),
    ).toBe(false);

    // STRICT MUTUAL EXCLUSION GUARD: 0/300 hijacks when acceptedFromCounterOffer === true
    expect(
      computeHijackProbability({
        targetPlayer: popularStar,
        season: winter.season!,
        isBargainDeal: true,
        acceptedFromCounterOffer: true,
      }).probability,
    ).toBe(0);

    const rngZero = makeSeededRng(3001);
    for (let i = 0; i < 300; i += 1) {
      const res = rollRealisticHijackBid({
        targetPlayer: popularStar,
        sellingClub: seller.club,
        sellingLeagueId: seller.leagueId,
        askingPriceM: 120,
        season: winter.season!,
        isWinter: true,
        isBargainDeal: true,
        acceptedFromCounterOffer: true,
        rng: rngZero,
      });
      expect(res).toBeNull();
    }

    // Compare hijack frequency: popular (25~42%) vs normal (8~12%) & verify +8~15% bid increment
    const rngPop = makeSeededRng(3002);
    const rngNorm = makeSeededRng(3003);
    const trials = 300;
    let popHijacks = 0;
    let normHijacks = 0;

    for (let i = 0; i < trials; i += 1) {
      const hPop = rollRealisticHijackBid({
        targetPlayer: popularStar,
        sellingClub: seller.club,
        sellingLeagueId: seller.leagueId,
        askingPriceM: 100,
        season: winter.season!,
        isWinter: true,
        isBargainDeal: false,
        acceptedFromCounterOffer: false,
        rng: rngPop,
      });
      if (hPop) {
        popHijacks += 1;
        expect(hPop.matchCashRequiredM).toBeGreaterThanOrEqual(8);
        expect(hPop.matchCashRequiredM).toBeLessThanOrEqual(15);
        expect(hPop.hijackingClub.id).not.toBe(seller.club.id);
      }

      const hNorm = rollRealisticHijackBid({
        targetPlayer: normalPlayer,
        sellingClub: seller.club,
        sellingLeagueId: seller.leagueId,
        askingPriceM: 40,
        season: winter.season!,
        isWinter: true,
        acceptedFromCounterOffer: false,
        rng: rngNorm,
      });
      if (hNorm) normHijacks += 1;
    }

    expect(popHijacks / trials).toBeGreaterThan(0.22);
    expect(popHijacks / trials).toBeLessThan(0.48);
    expect(normHijacks / trials).toBeGreaterThan(0.03);
    expect(normHijacks / trials).toBeLessThan(0.18);
    expect(popHijacks).toBeGreaterThan(normHijacks * 2);

    // Store-level CASH_BUY_PLAYER with acceptedFromCounterOffer=true NEVER sets pendingHijack
    const realTarget = seller.roster.find(
      (p) => !isSoleClubGoalkeeper(seller.roster, p.id),
    )!;
    winter = {
      ...winter,
      season: {
        ...winter.season!,
        budgetState: {
          ...winter.season!.budgetState!,
          ffpTier: 0,
          transferCashM: 400,
        },
        transferMarket: {
          ...winter.season!.transferMarket,
          attemptsRemaining: 4,
          nfsPlayerIds: [],
          failedNegotiationIds: [],
        },
      },
    };
    const boughtFromCounter = gameReducer(winter, {
      type: 'CASH_BUY_PLAYER',
      payload: {
        targetPlayer: realTarget,
        sellingClub: seller.club,
        sellingLeagueId: seller.leagueId,
        feeM: 60,
        acceptedFromCounterOffer: true,
      },
    });
    expect(
      boughtFromCounter.season!.transferMarket.pendingHijack ?? null,
    ).toBeNull();
    expect(boughtFromCounter.season!.transferMarket.signedPlayerIds).toContain(
      realTarget.id,
    );
    expect(assertGlobalRosterIntegrity(boughtFromCounter).ok).toBe(true);

    // Hijack fold (abandon) -> rival club acquires player, 0% duplicates, hijack_stolen news cue published!
    const hijackTarget = clubs[2].roster.find(
      (p) => !isSoleClubGoalkeeper(clubs[2].roster, p.id),
    )!;
    const forcedHijack = rollRealisticHijackBid({
      targetPlayer: hijackTarget,
      sellingClub: clubs[2].club,
      sellingLeagueId: clubs[2].leagueId,
      askingPriceM: 60,
      season: winter.season!,
      isWinter: true,
      isBargainDeal: true,
      rng: () => 0.01,
    })!;
    expect(forcedHijack).not.toBeNull();

    const withHijack: GameState = {
      ...winter,
      season: {
        ...winter.season!,
        transferMarket: {
          ...winter.season!.transferMarket,
          pendingHijack: forcedHijack,
        },
      },
    };
    const folded = gameReducer(withHijack, {
      type: 'CASH_RESOLVE_HIJACK',
      payload: { decision: 'fold' },
    });
    expect(folded.season!.transferMarket.pendingHijack).toBeNull();
    expect(folded.season!.transferMarket.failedNegotiationIds).toContain(
      hijackTarget.id,
    );
    expect(
      folded.season!.recentMarketNewsCues?.some(
        (c) => c.kind === 'hijack_stolen' && c.playerId === hijackTarget.id,
      ),
    ).toBe(true);
    expect(assertGlobalRosterIntegrity(folded).ok).toBe(true);

    // Verify newsEngine renders hijack_stolen breaking headline & community post
    const newsFeed = generateRoundNewsFeed({
      prevFeed: folded.season!.newsFeed,
      seasonNumber: folded.season!.seasonNumber ?? 1,
      round: folded.season!.currentRound,
      totalRounds: folded.season!.totalRounds,
      competition: 'league',
      leagueId: folded.season!.leagueId,
      userClubName: folded.userClub.name,
      formation: folded.formation,
      activeTactic: folded.defaultTactic,
      starters: folded.starters,
      bench: folded.bench,
      clubs: folded.season!.clubs,
      aiRosters: folded.season!.aiRosters,
      standings: folded.season!.standings,
      transferWindows: folded.season!.transferWindows,
      completedWindows: folded.season!.transferMarket.completedWindows,
      lastUserMatch: folded.season!.lastUserMatch,
      allPlayerStats: folded.season!.allPlayerStats,
      recentMarketNewsCues: folded.season!.recentMarketNewsCues,
    });
    expect(
      newsFeed.items.some(
        (n) => n.headline.includes('하이재킹') && n.headline.includes(hijackTarget.name),
      ),
    ).toBe(true);

    // Offseason direct-cash hijack fold also preserves global integrity
    let off = handleEnterDynastyOffseason(base, makeSeededRng(404));
    const offClubs = getAllExplorableWorldClubs(off.season!);
    const offTarget = offClubs[3].roster.find(
      (p) => !isSoleClubGoalkeeper(offClubs[3].roster, p.id),
    )!;
    const offHijack = rollRealisticHijackBid({
      targetPlayer: offTarget,
      sellingClub: offClubs[3].club,
      sellingLeagueId: offClubs[3].leagueId,
      askingPriceM: 55,
      season: off.season!,
      isWinter: false,
      isBargainDeal: true,
      rng: () => 0.01,
    })!;
    off = {
      ...off,
      dynasty: {
        ...off.dynasty!,
        offseason: {
          ...off.dynasty!.offseason!,
          pendingHijack: offHijack,
        },
      },
    };
    const offFolded = handleOffseasonResolveHijack(off, false);
    expect(offFolded.dynasty!.offseason!.pendingHijack).toBeNull();
    expect(offFolded.dynasty!.offseason!.failedNegotiationIds).toContain(
      offTarget.id,
    );
    expect(assertGlobalRosterIntegrity(offFolded).ok).toBe(true);
  });

  it('4) Generates dynamic contextual NFS (winter > summer > struggling club), enforces engine-level purchase block, and hydrates legacy saves cleanly', () => {
    // Exact contextual probability bands
    const winterTop2 = computeNfsProbability({ clubRank: 1, leagueSize: 20, isWinter: true });
    const winterTop4 = computeNfsProbability({ clubRank: 4, leagueSize: 20, isWinter: true });
    const summerTop2 = computeNfsProbability({ clubRank: 1, leagueSize: 20, isWinter: false });
    const summerTop4 = computeNfsProbability({ clubRank: 4, leagueSize: 20, isWinter: false });
    const strugglingRank6 = computeNfsProbability({ clubRank: 6, leagueSize: 20, isWinter: true });
    const bottomRank18 = computeNfsProbability({ clubRank: 18, leagueSize: 20, isWinter: true });

    expect(winterTop2).toBeGreaterThanOrEqual(0.45);
    expect(winterTop2).toBeLessThanOrEqual(0.55);
    expect(winterTop4).toBeGreaterThanOrEqual(0.45);
    expect(winterTop4).toBeLessThanOrEqual(0.55);

    expect(summerTop2).toBeGreaterThanOrEqual(0.2);
    expect(summerTop2).toBeLessThanOrEqual(0.3);
    expect(summerTop4).toBeGreaterThanOrEqual(0.2);
    expect(summerTop4).toBeLessThanOrEqual(0.3);

    expect(strugglingRank6).toBeGreaterThanOrEqual(0.05);
    expect(strugglingRank6).toBeLessThanOrEqual(0.1);
    expect(bottomRank18).toBeGreaterThanOrEqual(0.05);
    expect(bottomRank18).toBeLessThanOrEqual(0.1);

    expect(winterTop2).toBeGreaterThan(summerTop2);
    expect(summerTop4).toBeGreaterThan(strugglingRank6);

    // Multi-sample generation: winter NFS count > summer NFS count on same standings
    const base = buildSeasonState('epl');
    const winterNfs = generateWindowNfsMap({
      season: base.season!,
      isWinter: true,
      rng: makeSeededRng(5001),
    });
    const summerNfs = generateWindowNfsMap({
      season: base.season!,
      isWinter: false,
      rng: makeSeededRng(5001),
    });
    expect(winterNfs.nfsPlayerIds.length).toBeGreaterThanOrEqual(
      summerNfs.nfsPlayerIds.length,
    );

    // Engine-level purchase block on NFS players (both winter and offseason summer)
    let winter = advanceToWinterWindow(base);
    const clubs = getAllExplorableWorldClubs(winter.season!);
    const nfsEntry = clubs[0];
    const nfsPlayer = nfsEntry.roster.find(
      (p) => !isSoleClubGoalkeeper(nfsEntry.roster, p.id),
    )!;
    winter = {
      ...winter,
      season: {
        ...winter.season!,
        budgetState: {
          ...winter.season!.budgetState!,
          ffpTier: 0,
          transferCashM: 500,
        },
        transferMarket: {
          ...winter.season!.transferMarket,
          attemptsRemaining: 4,
          nfsPlayerIds: [nfsPlayer.id],
          nfsReasonByPlayerId: { [nfsPlayer.id]: '우승 경쟁 핵심 아이콘 · 판매 불가' },
        },
      },
    };
    const cashBeforeWinterNfs = winter.season!.budgetState!.transferCashM;
    const blockedWinter = gameReducer(winter, {
      type: 'CASH_BUY_PLAYER',
      payload: {
        targetPlayer: nfsPlayer,
        sellingClub: nfsEntry.club,
        sellingLeagueId: nfsEntry.leagueId,
        feeM: 50,
        skipHijackCheck: true,
      },
    });
    expect(blockedWinter.season!.budgetState!.transferCashM).toBe(
      cashBeforeWinterNfs,
    );
    expect(blockedWinter.season!.transferMarket.signedPlayerIds).not.toContain(
      nfsPlayer.id,
    );
    expect(blockedWinter.season!.transferMarket.lastActionMessage).toContain('판매 불가');

    // Offseason engine-level NFS block
    let off = handleEnterDynastyOffseason(base, makeSeededRng(606));
    const offEntry = getAllExplorableWorldClubs(off.season!)[0];
    const offNfsPlayer = offEntry.roster.find(
      (p) => !isSoleClubGoalkeeper(offEntry.roster, p.id),
    )!;
    off = {
      ...off,
      season: {
        ...off.season!,
        budgetState: { ...off.season!.budgetState!, transferCashM: 400 },
      },
      dynasty: {
        ...off.dynasty!,
        offseason: {
          ...off.dynasty!.offseason!,
          nfsPlayerIds: [offNfsPlayer.id],
          nfsReasonByPlayerId: { [offNfsPlayer.id]: '구단 상징 코어' },
        },
      },
    };
    const blockedOff = handleOffseasonDirectCashBuy(off, {
      targetPlayer: offNfsPlayer,
      sellingClub: offEntry.club,
      sellingLeagueId: offEntry.leagueId,
      feeM: 50,
    });
    expect(blockedOff.dynasty!.offseason!.summerSignedPlayerIds).not.toContain(
      offNfsPlayer.id,
    );
    expect(blockedOff.dynasty!.offseason!.summerLastMessage).toContain('판매 불가');

    // Legacy save hydration compatibility (missing v12.8.0 optional fields)
    const legacySnapshot = structuredClone(winter);
    delete legacySnapshot.season!.transferMarket.nfsPlayerIds;
    delete legacySnapshot.season!.transferMarket.nfsReasonByPlayerId;
    delete legacySnapshot.season!.transferMarket.failedNegotiationIds;
    delete legacySnapshot.season!.transferMarket.pitchedSalePlayerIds;
    delete legacySnapshot.season!.transferMarket.quickSaleUsedPlayerIds;
    const prevWindow = (globalThis as { window?: unknown }).window;
    const store: Record<string, string> = {
      football_draft_game_state_v5: JSON.stringify(legacySnapshot),
    };
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store[k] ?? null,
          setItem: (k: string, v: string) => {
            store[k] = v;
          },
          removeItem: (k: string) => {
            delete store[k];
          },
          clear: () => {
            for (const k of Object.keys(store)) delete store[k];
          },
        },
      },
    });
    try {
      const hydrated = loadSavedGameState();
      expect(hydrated.season?.transferMarket.nfsPlayerIds).toEqual([]);
      expect(hydrated.season?.transferMarket.failedNegotiationIds).toEqual([]);
      expect(hydrated.season?.transferMarket.pitchedSalePlayerIds).toEqual([]);
      expect(hydrated.season?.transferMarket.quickSaleUsedPlayerIds).toEqual([]);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });
});
