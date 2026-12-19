import { describe, expect, it } from 'vitest';
import offseasonWizardSrc from '../components/dynasty/OffseasonWizard.tsx?raw';
import saleModalSrc from '../components/dynasty/OffseasonPlayerSaleModal.tsx?raw';
import {
  evaluatePlayerOffseasonEvolution,
  PREMONITION_STEP_UP_VETERAN_NEW_AGE,
} from '../engine/dynastyAgingEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  applyExpiringContractSaleDiscountM,
  estimateOffseasonListingValuation,
  EXPIRING_CONTRACT_SALE_DISCOUNT_PCT,
  generateBigClubCashBids,
  generateOffseasonListingCashOffers,
} from '../engine/offseasonEngine';
import { computeResaleValuationM, computeSaleNetProceeds } from '../engine/transferEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { OffseasonExpiringContractItem } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const star = (): Player => {
  const p = ACTIVE_PLAYERS.find((x) => !x.isLegend && x.ovr >= 88 && x.position === 'MF');
  if (!p) throw new Error('no star');
  return p;
};

function offseasonState(): GameState {
  let s = createInitialState();
  s = gameReducer(s, { type: 'START_DRAFT' });
  s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
  s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return gameReducer(s, { type: 'ENTER_DYNASTY_OFFSEASON' });
}

describe('v12.80 expiring contracts sell at a discount', () => {
  it('1) listing value: a pending renewal prices the band off the typical 30% cut, everyone else is unchanged', () => {
    const p = star();
    const full = estimateOffseasonListingValuation(p, null, 2);
    const cut = estimateOffseasonListingValuation(p, null, 2, true);
    expect(EXPIRING_CONTRACT_SALE_DISCOUNT_PCT).toBe(30);
    expect(full.contractExpiringDiscountPct).toBeUndefined();
    expect(cut.contractExpiringDiscountPct).toBe(30);
    // v12.81.0: the player's own value stays; the expected band is the typical cut
    expect(cut.marketValueM).toBe(full.marketValueM);
    expect(applyExpiringContractSaleDiscountM(full.marketValueM)).toBe(Math.round(full.marketValueM * 0.7));
    expect(cut.expectedMaxM).toBeLessThan(full.expectedMaxM);
    // the demand tier (how many clubs call) does not change, only the price
    expect(cut.demandTier).toBe(full.demandTier);
  });

  it('2) listing offers for an expiring player never top the full band', () => {
    const s = offseasonState();
    const se = s.season!;
    const p = star();
    const band = estimateOffseasonListingValuation(p, null, 2);
    let seen = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const offers = generateOffseasonListingCashOffers({
        player: p,
        combinedStats: {},
        userLeagueId: se.leagueId,
        userLeagueClubs: se.clubs,
        otherLeagues: se.otherLeagues ?? {},
        currentSeasonNumber: 2,
        contractExpiring: true,
        rng: mulberry32(seed),
      });
      for (const o of offers) {
        seen += 1;
        expect(o.offerCashM).toBeLessThanOrEqual(band.expectedMaxM + Math.ceil((band.expectedMaxM - band.expectedMinM) * 0.05) + 1);
        expect(Boolean(o.contractExpiringDiscountPct) !== Boolean(o.contractExpiryIgnored)).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('3) big-club bids for a player whose contract is up are flagged with their cut or as a splash', () => {
    const s = offseasonState();
    const se = s.season!;
    const squad = [...s.starters, ...s.bench].filter((x): x is Player => x !== null);
    const target = { ...star(), id: 'v1280-bid-star', ovr: 90 };
    const bids = generateBigClubCashBids({
      squad: [target, ...squad.slice(0, 10)],
      combinedStats: {},
      userLeagueId: se.leagueId,
      userLeagueClubs: se.clubs,
      otherLeagues: se.otherLeagues ?? {},
      expiringPlayerIds: new Set([target.id]),
      rng: mulberry32(7),
    });
    const bid = bids.find((b) => b.player.id === target.id);
    expect(bid).toBeDefined();
    const fullMv = computeResaleValuationM(target, 2).effectiveMarketValueM;
    expect(bid!.marketValueM).toBe(fullMv);
    expect(Boolean(bid!.contractExpiringDiscountPct) !== Boolean(bid!.contractExpirySplash)).toBe(true);
    expect(bid!.offerCashM).toBeLessThanOrEqual(Math.round(fullMv * 1.35));
  });

  it('4) the reducer caps a listed sale at the screen band, so an edited fee cannot mint cash', () => {
    const s0 = offseasonState();
    const squad = [...s0.starters, ...s0.bench].filter((x): x is Player => x !== null);
    const seller = squad.find((p) => p.position !== 'GK')!;
    const item: OffseasonExpiringContractItem = {
      player: seller,
      reasonType: 'core_ace',
      reasonBadge: '',
      loyaltyDiscountPct: 0,
      surchargePct: 0,
      baseMarketValueM: 50,
      renewalCostM: 40,
      decision: 'pending',
    };
    const s: GameState = {
      ...s0,
      dynasty: { ...s0.dynasty!, offseason: { ...s0.dynasty!.offseason!, expiringContracts: [item] } },
    };
    // v12.81.0: the ceiling is the full band (a club may ignore the contract)
    const band = estimateOffseasonListingValuation(seller, s.season!.allPlayerStats?.[seller.id], s.dynasty!.offseason!.targetSeasonNumber);
    const ceiling = band.expectedMaxM + Math.ceil((band.expectedMaxM - band.expectedMinM) * 0.05) + 1;
    const buyer = s.season!.otherLeagues.bundesliga!.clubs[0];
    const before = s.season!.budgetState?.transferCashM ?? 0;
    const next = gameReducer(s, {
      type: 'OFFSEASON_SELL_LISTED_PLAYER',
      payload: { playerId: seller.id, buyingClub: buyer, buyingLeagueId: 'bundesliga', offerCashM: 9999 },
    });
    expect([...next.starters, ...next.bench].some((p) => p?.id === seller.id)).toBe(false);
    expect((next.season!.budgetState?.transferCashM ?? 0) - before).toBe(computeSaleNetProceeds(ceiling).netProceedsM);
    expect(next.dynasty!.offseason!.expiringContracts ?? []).toHaveLength(0);
  });

  it('5) the screens pass pending renewals to the sale list and tag the discount', () => {
    expect(offseasonWizardSrc).toContain("expiringPlayerIds={(off.expiringContracts ?? [])");
    expect(offseasonWizardSrc).toContain('계약 만료 -{bid.contractExpiringDiscountPct}%');
    expect(saleModalSrc).toContain('contractExpiring: expiringSet.has(player.id)');
    expect(saleModalSrc).toContain('계약 만료 -{offer.contractExpiringDiscountPct}%');
  });
});

describe('v12.80 the ⚡ step-up is for young and prime players', () => {
  const base = (): Player => {
    const p = ACTIVE_PLAYERS.find((x) => !x.isLegend && x.ovr >= 80 && x.ovr <= 83 && x.position === 'MF');
    if (!p) throw new Error('no mid');
    return p;
  };
  const run = (age: number, seed = 3) =>
    evaluatePlayerOffseasonEvolution({
      player: { ...base(), age, potentialCap: 92 },
      clubId: 'user-club',
      clubName: 'U',
      seasonStats: undefined,
      hadPremonitionUnawakened: true,
      rng: mulberry32(seed),
    });

  it('6) up to 29 (new age) the step-up stays a guaranteed +2..+3 (veterans roll — v12.81.0)', () => {
    expect(PREMONITION_STEP_UP_VETERAN_NEW_AGE).toBe(30);
    for (let seed = 1; seed <= 12; seed += 1) {
      const young = run(24, seed);
      expect(young.change.fromPremonition).toBe(true);
      expect(young.change.ovrDelta).toBeGreaterThanOrEqual(2);
      expect(young.change.ovrDelta).toBeLessThanOrEqual(3);
      const lastPrime = run(28, seed);
      expect(lastPrime.change.fromPremonition).toBe(true);
      expect(lastPrime.change.ovrDelta).toBeGreaterThanOrEqual(2);
    }
  });
});
