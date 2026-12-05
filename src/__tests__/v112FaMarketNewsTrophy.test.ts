import { describe, expect, it } from 'vitest';
import {
  POSITION_SCOUT_COST_M,
  buildExpiringContractsList,
  computeActiveRenewalCostM,
  computeOffseasonFinanceSummary,
  generateSummerBosmanPool,
} from '../engine/offseasonEngine';
import {
  BOSMAN_BUYOUT_TEMPLATES,
  DRAMATIC_COMEBACK_TEMPLATES,
  FA_CONTRACT_DRAMA_TEMPLATES,
  RIVAL_BETRAYAL_TEMPLATES,
  TOUCHLINE_TACTICS_TEMPLATES,
  WORLD_BIG_TRANSFER_TEMPLATES,
  YOUTH_DEBUT_TEMPLATES,
} from '../data/newsTemplates';
import type { CommunityTemplateContext } from '../data/newsTemplates';
import type { Player } from '../types/player';

function makePlayer(overrides: Partial<Player> = {}): Player {
  const ovr = overrides.ovr ?? 82;
  return {
    id: overrides.id ?? 'p-test-1',
    name: overrides.name ?? '테스트 선수',
    position: overrides.position ?? 'MF',
    mainPositions: overrides.mainPositions ?? ['CM'],
    secondaryPositions: overrides.secondaryPositions ?? ['CDM'],
    ovr,
    att: overrides.att ?? ovr,
    mid: overrides.mid ?? ovr,
    def: overrides.def ?? ovr,
    stamina: overrides.stamina ?? 84,
    nationality: overrides.nationality ?? '대한민국',
    nationalityCode: overrides.nationalityCode ?? 'KR',
    club: overrides.club ?? '아스널',
    leagueId: overrides.leagueId ?? 'epl',
    playstyles: overrides.playstyles ?? [],
    scoutNote: overrides.scoutNote ?? '',
    isLegend: overrides.isLegend ?? false,
    age: overrides.age ?? 26,
    ...overrides,
  };
}

const META_TERMS = /(^|[^A-Za-z])AI([^A-Za-z]|$)|봇|컴퓨터/;

describe('v11.2.0 FA · Market · News · Trophy — Core Invariants', () => {
  it('1) league title prize is clearly raised vs mid-table and never goes negative', () => {
    const champion = computeOffseasonFinanceSummary({
      leagueRank: 1,
      leagueSize: 20,
      cup: null,
      ucl: null,
      squad: [],
      carryOverCashM: 0,
    });
    const midTable = computeOffseasonFinanceSummary({
      leagueRank: 12,
      leagueSize: 20,
      cup: null,
      ucl: null,
      squad: [],
      carryOverCashM: 0,
    });
    expect(champion.leaguePrizeM).toBeGreaterThan(midTable.leaguePrizeM);
    expect(champion.totalCashAfterM).toBeGreaterThanOrEqual(0);
    expect(midTable.netOffseasonCashM).toBeGreaterThanOrEqual(0);
  });

  it('1) renewal cost scales steeper for OVR 88+, loyalty -30% / unhappy +20% applied', () => {
    const star = makePlayer({ id: 's', ovr: 89, age: 27 });
    const regular = makePlayer({ id: 'r', ovr: 83, age: 27 });
    const starCost = computeActiveRenewalCostM({ player: star });
    const regCost = computeActiveRenewalCostM({ player: regular });
    expect(starCost.renewalCostM / starCost.baseMarketValueM).toBeGreaterThan(
      regCost.renewalCostM / Math.max(1, regCost.baseMarketValueM) - 0.01,
    );
    const loyal = computeActiveRenewalCostM({ player: star, loyaltyDiscountPct: 30 });
    const unhappy = computeActiveRenewalCostM({ player: star, surchargePct: 20 });
    expect(loyal.renewalCostM).toBeLessThan(starCost.renewalCostM);
    expect(unhappy.renewalCostM).toBeGreaterThan(starCost.renewalCostM);
  });

  it('1) expiring list respects exemptions (youth grad <=84 free · 85+ 50% discount, U21, OVR<=80, sole GK)', () => {
    const squad: Player[] = [
      makePlayer({ id: 'gk1', position: 'GK', mainPositions: ['GK'], ovr: 88, age: 29 }),
      makePlayer({ id: 'ace', ovr: 88, age: 27 }),
      makePlayer({ id: 'signing', ovr: 84, age: 25 }),
      makePlayer({ id: 'youth', ovr: 83, age: 23 }),
      makePlayer({ id: 'kid', ovr: 87, age: 20 }),
      makePlayer({ id: 'low', ovr: 79, age: 27 }),
      makePlayer({ id: 'bench', ovr: 82, age: 28 }),
    ];
    const list = buildExpiringContractsList({
      squad,
      combinedStats: {},
      youthGraduateIds: ['youth'],
      prevSeasonSignedIds: ['signing'],
      awardWinnerIds: [],
    });
    const ids = list.map((i) => i.player.id);
    expect(ids).not.toContain('gk1');
    expect(ids).not.toContain('youth');
    expect(ids).not.toContain('kid');
    expect(ids).not.toContain('low');
    expect(ids).toContain('signing');
    expect(ids).toContain('ace');
    expect(new Set(ids).size).toBe(ids.length);
    const signingItem = list.find((i) => i.player.id === 'signing');
    expect(signingItem?.reasonType).toBe('midseason_signing');
    for (const item of list) {
      expect(META_TERMS.test(item.reasonBadge)).toBe(false);
    }
  });

  it('2) summer Bosman pool: 5~7 unique FAs with exactly one marquee', () => {
    let seed = 7;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const pool = generateSummerBosmanPool({
      excludedPlayerIds: new Set<string>(),
      seasonNumber: 2,
      rng,
    });
    expect(pool.length).toBeGreaterThanOrEqual(5);
    expect(pool.length).toBeLessThanOrEqual(7);
    const ids = pool.map((t) => t.player.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(pool.filter((t) => t.archetype === 'bosman_marquee').length).toBe(1);
    for (const t of pool) {
      expect(t.status).toBe('available');
      expect(META_TERMS.test(`${t.archetypeLabel} ${t.scoutPitch}`)).toBe(false);
    }
    expect(POSITION_SCOUT_COST_M).toBe(8);
  });

  it('3/4) new news template banks contain zero meta-terms', () => {
    const ctx: CommunityTemplateContext = {
      club: '우리팀',
      opp: '라이벌',
      score: '2 - 1',
      rank: 1,
      points: 70,
      round: 30,
      mom: '홍길동',
      momRating: '8.5',
      formation: '4-3-3',
      tacticName: '균형',
      player: '홍길동',
      playerOvr: 86,
      playerAge: 27,
      playerRating: '8.0',
      goals: 12,
      assists: 6,
      cleanSheets: 4,
      otherClub: '레알 마드리드',
      otherRank: 2,
      otherPlayer: '김철수',
      otherGoals: 10,
      ovrBefore: 82,
      ovrGain: 4,
      remAdapt: 0,
      nextWinRound: 31,
      streak: 3,
      feeM: 60,
      fromClub: '우리팀',
      formerSummary: '2시즌 20골',
    };
    const banks = [
      RIVAL_BETRAYAL_TEMPLATES,
      WORLD_BIG_TRANSFER_TEMPLATES,
      FA_CONTRACT_DRAMA_TEMPLATES,
      BOSMAN_BUYOUT_TEMPLATES,
      DRAMATIC_COMEBACK_TEMPLATES,
      YOUTH_DEBUT_TEMPLATES,
      TOUCHLINE_TACTICS_TEMPLATES,
    ];
    for (const bank of banks) {
      expect(bank.length).toBeGreaterThan(0);
      for (const tpl of bank) {
        const text = [
          tpl.title(ctx),
          tpl.body(ctx),
          ...tpl.comments(ctx).map((c) => c.text),
        ].join(' ');
        expect(META_TERMS.test(text)).toBe(false);
      }
    }
  });
});
