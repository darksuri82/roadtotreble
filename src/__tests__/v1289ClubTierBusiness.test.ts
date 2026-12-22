import { beforeAll, describe, expect, it } from 'vitest';
import {
  createDefaultCondition,
  createDefaultManagerEventsState,
  getPlayerConditionOvrBreakdown,
} from '../engine/conditionEngine';
import { DRAFT_BUDGET_CAP_M, SEASON1_BASE_OPENING_GRANT_M } from '../engine/budgetEngine';
import {
  applyTalkToOffer,
  askTalkPrice,
  computeProspectFeeM,
  computeSponsorPenaltyM,
  createSaleTalk,
  getTalkAskOptions,
  settleSponsorDeal,
} from '../engine/clubBusinessEngine';
import {
  CLUB_TIER_ORDER,
  CLUB_TIER_PROFILES,
  computeBoardReview,
  computeTierLeaguePrizeM,
  getBoardTarget,
  getTierDraftCapM,
  getTierDraftCarryRate,
  isTierRankingEligible,
  resolveDisplayTier,
} from '../engine/clubTierEngine';
import { pickNextManagerEvent } from '../data/managerEvents';
import { compactGameStateForStorage, createInitialState, gameReducer } from '../store/GameContext';
import type { ClubBusinessState, ClubTier, SponsorDeal } from '../types/clubBusiness';
import type { GameState, SeasonState } from '../types/game';
import type { Player } from '../types/player';

type GameAction = Parameters<typeof gameReducer>[1];
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
const biz = (s: GameState): ClubBusinessState => s.season!.clubBusiness!;
const cash = (s: GameState) => s.season!.budgetState!.transferCashM;
const spent = (s: GameState) => s.season!.budgetState!.initialSpentM;

function openCareer(tier?: ClubTier): GameState {
  const base: GameState = { ...createInitialState(), phase: 'setup' };
  return run(
    base,
    ...(tier ? [{ type: 'SELECT_CLUB_TIER', payload: { tier } } as GameAction] : []),
    { type: 'START_DRAFT' },
    { type: 'AUTO_COMPLETE_DRAFT' },
    { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
  );
}

function deal(overrides: Partial<SponsorDeal> = {}): SponsorDeal {
  return {
    id: 'deal-1',
    sponsorId: 'x',
    sponsorName: '테스트 음료',
    kind: 'performance',
    terms: { advanceM: 0, bonusM: 20, penaltyM: 10, goal: { kind: 'points', target: 10 } },
    startRound: 0,
    endRound: 5,
    status: 'active',
    ...overrides,
  };
}

function results(...scores: [number, number][]): Pick<SeasonState, 'userMatchHistory' | 'standings' | 'currentRound'> {
  return {
    currentRound: scores.length,
    standings: [],
    userMatchHistory: scores.map(([us, them], i) => ({
      round: i + 1,
      homeTeamId: 'user-club',
      awayTeamId: 'opp',
      homeGoals: us,
      awayGoals: them,
    })) as unknown as SeasonState['userMatchHistory'],
  };
}

describe('v12.89 club tiers', () => {
  let byTier: Record<ClubTier, GameState>;
  let legacy: GameState;
  beforeAll(() => {
    byTier = { small: openCareer('small'), mid: openCareer('mid'), big: openCareer('big') };
    legacy = openCareer();
  });

  it('orders money, slack and expectations from small to big', () => {
    const [s, m, b] = CLUB_TIER_ORDER.map((id) => CLUB_TIER_PROFILES[id]);
    for (const key of ['draftCapM', 'openingGrantM', 'ffpStage1Ratio', 'upkeepSupportRate', 'baseSponsorM', 'dealScaleM', 'boardGrantM', 'startingReputation'] as const) {
      expect(s[key], key).toBeLessThan(m[key]);
      expect(m[key], key).toBeLessThan(b[key]);
    }
    for (const lg of ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'] as const) {
      expect(getBoardTarget('small', lg).rank).toBeGreaterThan(getBoardTarget('mid', lg).rank);
      expect(getBoardTarget('mid', lg).rank).toBeGreaterThan(getBoardTarget('big', lg).rank);
    }
  });

  it('keeps an automatic draft inside the cap of the tier and carries half of what is left', () => {
    for (const tier of CLUB_TIER_ORDER) {
      const s = byTier[tier];
      const cap = getTierDraftCapM(tier);
      expect(s.season!.budgetState!.capM).toBe(cap);
      expect(spent(s)).toBeLessThanOrEqual(cap);
      expect(cash(s)).toBe(CLUB_TIER_PROFILES[tier].openingGrantM + Math.round((cap - spent(s)) * getTierDraftCarryRate(tier)));
    }
  });

  it('never touches opponents: rivals are as strong for a small club as for a big one', () => {
    const rivalOvr = (s: GameState) => {
      const all = s.season!.clubs.filter((c) => !c.isUser).flatMap((c) => s.season!.aiRosters?.[c.id] ?? []);
      expect(all.length).toBeGreaterThan(250);
      return all.reduce((sum, p) => sum + p.ovr, 0) / all.length;
    };
    // the few players the user drafted himself are the only difference between two runs
    expect(Math.abs(rivalOvr(byTier.small) - rivalOvr(byTier.big))).toBeLessThan(0.35);
    expect(Math.abs(rivalOvr(byTier.mid) - rivalOvr(byTier.big))).toBeLessThan(0.35);
  });

  it('leaves a career without a tier on the old rules', () => {
    expect(legacy.clubTier).toBeUndefined();
    expect(legacy.season!.clubBusiness).toBeUndefined();
    expect(legacy.season!.budgetState!.capM).toBe(DRAFT_BUDGET_CAP_M);
    expect(cash(legacy)).toBe(SEASON1_BASE_OPENING_GRANT_M + Math.max(0, DRAFT_BUDGET_CAP_M - spent(legacy)));
    expect(resolveDisplayTier(undefined)).toBe('big');
    expect(isTierRankingEligible(undefined)).toBe(false);
    expect(run(legacy, { type: 'CLUB_BUSINESS', payload: { kind: 'sponsor_meeting' } })).toBe(legacy);
  });

  it('keeps the tier and the club office through a save', () => {
    const saved = JSON.parse(JSON.stringify(compactGameStateForStorage(byTier.small))) as GameState;
    expect(saved.clubTier).toBe('small');
    expect(saved.season!.clubBusiness).toEqual(biz(byTier.small));
  });

  it('cannot change the tier once the draft has begun', () => {
    expect(run(byTier.small, { type: 'SELECT_CLUB_TIER', payload: { tier: 'big' } }).clubTier).toBe('small');
  });

  it('pays the board grant by the target and moves reputation with it', () => {
    const at = (finalRank: number, tier: ClubTier = 'small') => computeBoardReview({ tier, leagueId: 'epl', finalRank, reputation: 50 });
    expect(at(10)).toMatchObject({ met: true, grantM: CLUB_TIER_PROFILES.small.boardGrantM, reputationAfter: 50 });
    expect(at(15).grantM).toBeLessThan(at(10).grantM);
    expect(at(5).grantM).toBeGreaterThan(at(10).grantM);
    expect(at(18).reputationAfter).toBeLessThan(50);
    expect(at(2, 'big').met).toBe(false);
    expect(computeTierLeaguePrizeM(1, 20)).toBeGreaterThan(computeTierLeaguePrizeM(20, 20) * 3);
  });
});

describe('v12.89 club office', () => {
  let open: GameState;
  beforeAll(() => {
    open = openCareer('small');
  });

  it('spends one action on a sponsor meeting and puts three different kinds of deal on the table', () => {
    const s = run(open, { type: 'CLUB_BUSINESS', payload: { kind: 'sponsor_meeting' } });
    expect(biz(s).actionsLeft).toBe(biz(open).actionsLeft - 1);
    expect(biz(s).offers.map((o) => o.kind).sort()).toEqual(['advance', 'balanced', 'performance']);
    const [advance, perf] = [biz(s).offers.find((o) => o.kind === 'advance')!, biz(s).offers.find((o) => o.kind === 'performance')!];
    expect(advance.terms).toMatchObject({ bonusM: 0, penaltyM: 0, goal: null });
    expect(perf.terms.advanceM).toBe(0);
    expect(perf.terms.bonusM).toBeGreaterThan(advance.terms.advanceM);
    expect(perf.terms.penaltyM).toBeGreaterThan(0);
  });

  it('gives the same offers after a reload', () => {
    const again = JSON.parse(JSON.stringify(open)) as GameState;
    const meet: GameAction = { type: 'CLUB_BUSINESS', payload: { kind: 'sponsor_meeting' } };
    expect(biz(run(again, meet)).offers).toEqual(biz(run(open, meet)).offers);
  });

  it('pays the advance on signing and runs one deal at a time', () => {
    const met = run(open, { type: 'CLUB_BUSINESS', payload: { kind: 'sponsor_meeting' } });
    const advance = biz(met).offers.find((o) => o.kind === 'advance')!;
    const signed = run(met, { type: 'CLUB_BUSINESS', payload: { kind: 'sponsor_sign', offerId: advance.id } });
    expect(cash(signed)).toBe(cash(met) + advance.terms.advanceM);
    expect(biz(signed).activeDeal?.sponsorId).toBe(advance.sponsorId);
    expect(biz(signed).offers).toHaveLength(0);
    expect(biz(signed).events[0].kind).toBeTruthy();
    expect(run(signed, { type: 'CLUB_BUSINESS', payload: { kind: 'sponsor_meeting' } })).toBe(signed);
  });

  it('settles a goal early when it is safe, and charges by the shortfall when it is missed', () => {
    const won = settleSponsorDeal(deal(), results([1, 0], [2, 0], [2, 1], [0, 0]));
    expect(won).toMatchObject({ cashDeltaM: 20, deal: { status: 'met' } });
    expect(settleSponsorDeal(deal(), results([0, 1], [0, 1]))).toBeNull();
    const near = settleSponsorDeal(deal(), results([1, 0], [1, 0], [1, 0], [0, 1], [0, 1]))!;
    const collapse = settleSponsorDeal(deal(), results([0, 1], [0, 1], [0, 1], [0, 1], [0, 1]))!;
    expect(near.deal.status).toBe('missed');
    expect(collapse.cashDeltaM).toBe(-10);
    expect(near.cashDeltaM).toBeGreaterThan(collapse.cashDeltaM);
    expect(near.cashDeltaM).toBeLessThan(0);
    expect(collapse.reputationDelta).toBeLessThan(0);
    expect(computeSponsorPenaltyM({ advanceM: 5, bonusM: 0, penaltyM: 0, goal: null }, 0)).toBe(0);
  });

  it('tires the players who went to the friendly for two matches, and the reserves plan tires nobody', () => {
    const full = run(open, { type: 'CLUB_BUSINESS', payload: { kind: 'friendly', lineup: 'first_team' } });
    const tired = open.starters.filter((p) => p && (full.season!.playerConditions?.[p.id]?.fatigueMatches ?? 0) > 0);
    expect(tired.length).toBe(11);
    expect(cash(full)).toBeGreaterThan(cash(open));
    const reserves = run(open, { type: 'CLUB_BUSINESS', payload: { kind: 'friendly', lineup: 'reserves' } });
    expect(Object.values(reserves.season!.playerConditions ?? {}).some((c) => (c.fatigueMatches ?? 0) > 0)).toBe(false);
    expect(cash(reserves) - cash(open)).toBeLessThan(cash(full) - cash(open));
  });

  it('shows fatigue in the effective rating until it wears off', () => {
    const total = (fatigueMatches: number) =>
      getPlayerConditionOvrBreakdown({ ...createDefaultCondition(), fatigueMatches, fatigueOvr: -2 }).totalDelta;
    expect(total(0) - total(2)).toBe(2);
    expect(total(1)).toBe(total(2));
  });

  it('sends a scout, signs a prospect into the academy and sells him to a club that asked', () => {
    let s: GameState = { ...open, season: { ...open.season!, academyYouth: [], budgetState: { ...open.season!.budgetState!, transferCashM: 40 } } };
    s = run(s, { type: 'CLUB_BUSINESS', payload: { kind: 'scout', region: 'south_america' } });
    const prospect = biz(s).scoutProspects[0];
    expect(prospect).toBeTruthy();
    const feeM = computeProspectFeeM(prospect, 'south_america');
    const before = cash(s);
    s = run(s, { type: 'CLUB_BUSINESS', payload: { kind: 'sign_prospect', playerId: prospect.id } });
    expect(s.season!.academyYouth!.some((p: Player) => p.id === prospect.id)).toBe(true);
    expect(cash(s)).toBe(before - feeM);
    s = run(s, { type: 'CLUB_BUSINESS', payload: { kind: 'shop_youth', playerId: prospect.id } });
    const offer = biz(s).youthOffers[0];
    expect(offer).toBeTruthy();
    const beforeSale = cash(s);
    s = run(s, { type: 'CLUB_BUSINESS', payload: { kind: 'sell_youth', offerId: offer.id } });
    expect(s.season!.academyYouth!.some((p: Player) => p.id === prospect.id)).toBe(false);
    expect(cash(s)).toBe(beforeSale + offer.priceM);
  });

  it('writes the friendly report with the right particle', () => {
    for (const lineup of ['first_team', 'rotation', 'reserves'] as const) {
      const s = run(open, { type: 'CLUB_BUSINESS', payload: { kind: 'friendly', lineup } });
      expect(biz(s).events[0].body).toMatch(/(총출동|출전)으로 €\d+M을 벌었습니다/);
    }
  });

  it('keeps money-market offers out of a tier career', () => {
    const offered = new Set<string>();
    for (let i = 0; i < 1500; i += 1) {
      let n = i * 7919 + 13;
      const rng = () => ((n = (n * 48271) % 2147483647) / 2147483647);
      const event = pickNextManagerEvent({
        eventsState: { ...createDefaultManagerEventsState(), matchesSinceLastEvent: 99 },
        starters: open.starters,
        bench: open.bench,
        conditionMap: {},
        teamName: '테스트',
        managerName: '테스트',
        nextOpponentName: '상대',
        userRank: 8,
        allowCommercialEvents: true,
        excludedCommercialIds: ['com_club_bond', 'com_data_startup'],
        rng,
      });
      if (event?.category === 'commercial') offered.add(event.templateId);
    }
    expect(offered.size).toBeGreaterThan(8);
    expect(offered.has('com_club_bond')).toBe(false);
    expect(offered.has('com_data_startup')).toBe(false);
  });

  it('runs out of actions', () => {
    let s = open;
    for (let i = 0; i < 6; i += 1) s = run(s, { type: 'CLUB_BUSINESS', payload: { kind: 'friendly', lineup: 'reserves' } });
    expect(biz(s).actionsLeft).toBe(0);
    expect(biz(s).friendliesPlayed).toBe(biz(open).actionsLeft);
  });

  it('has nothing to do in a multiplayer room or a story season', () => {
    const story = { ...open, storyMode: { scenarioId: 'x' } } as unknown as GameState;
    expect(run(story, { type: 'CLUB_BUSINESS', payload: { kind: 'sponsor_meeting' } })).toBe(story);
  });
});

describe('v12.89 price talks', () => {
  const talk = (kind: 'sale' | 'renewal', stance: 'warm' | 'firm' | 'tough' = 'firm') =>
    createSaleTalk({ id: 't1', kind, playerId: 'p1', stance, basePriceM: 50 });

  it('asks for more on a sale and less on a renewal, with falling odds', () => {
    const sale = getTalkAskOptions(talk('sale'));
    expect(sale.every((o) => o.priceM > 50)).toBe(true);
    expect(getTalkAskOptions(talk('renewal')).every((o) => o.priceM < 50)).toBe(true);
    expect(sale[0].chancePct).toBeGreaterThan(sale[2].chancePct);
  });

  it('never lists the same price twice for a small fee', () => {
    const small = createSaleTalk({ id: 't2', kind: 'youth_sale', playerId: 'p1', stance: 'warm', basePriceM: 7 });
    const prices = getTalkAskOptions(small).map((o) => o.priceM);
    expect(new Set(prices).size).toBe(prices.length);
  });

  it('answers the same question the same way, whatever is reloaded', () => {
    expect(askTalkPrice(talk('sale'), 8, 'run-1')).toEqual(askTalkPrice(talk('sale'), 8, 'run-1'));
  });

  it('ends badly when pushed too far: the buyer leaves, the agent raises the figure', () => {
    const sale = askTalkPrice(talk('sale', 'tough'), 40, 'run-1');
    expect(sale.closed).toBe('walked');
    const renewal = askTalkPrice(talk('renewal', 'tough'), 40, 'run-1');
    expect(renewal.closed).toBe('final');
    expect(renewal.priceM).toBeGreaterThan(50);
    const state = { talks: { t1: sale } } as unknown as ClubBusinessState;
    expect(applyTalkToOffer(state, 't1', 50).walked).toBe(true);
    expect(applyTalkToOffer(state, 'other', 50)).toEqual({ priceM: 50, walked: false });
  });
});
