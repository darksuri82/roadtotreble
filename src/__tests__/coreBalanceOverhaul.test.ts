import { describe, expect, it } from 'vitest';
import {
  evaluateManagerFitDetail,
  evaluateManagerTeamEffect,
  GALACTICO_MAX_LINE_LIFT,
  GALACTICO_MIN_OVR,
  MANAGER_TRAITS,
  TOTAL_FOOTBALL_MAX_LINE_LIFT,
} from '../data/managerTraits';
import {
  evaluateFocusedDevConditionStatus,
  evaluatePostMatchAwakening,
  PREMONITION_PROGRESS_THRESHOLD,
} from '../engine/awakeningEngine';
import {
  computeInSeasonMatchCashBonusM,
  SEASON1_BASE_OPENING_GRANT_M,
} from '../engine/budgetEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  buildExpiringContractsList,
  computeActiveRenewalCostM,
  computeOffseasonFinanceSummary,
  computePlayerOffseasonUpkeepBreakdown,
  getProgressiveUpkeepRate,
  HOMEGROWN_ELITE_DISCOUNT_RATE,
  HOMEGROWN_FREE_UPKEEP_MAX_OVR,
  OFFSEASON_CASH_CARRY_CAP_M,
} from '../engine/offseasonEngine';
import {
  computePlayerMarketValueM,
  computeResaleValuationM,
  computeSaleNetProceeds,
  SHORT_TERM_FA_BARGAIN_DEPRECIATION_PCT,
  SHORT_TERM_TRANSFER_DEPRECIATION_PCT,
  TRANSFER_SALE_COMMISSION_PCT,
} from '../engine/transferEngine';
import {
  YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN,
  YOUTH_MATCH_EXP_THRESHOLD,
} from '../engine/youthAcademyEngine';
import type {
  AwakeningPremonitionRecord,
  ManagerTraitId,
  PlayerSlotSynergy,
} from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: overrides.id ?? 'p-core-bal',
    name: overrides.name ?? 'Core Balance Test',
    nationality: '잉글랜드',
    nationalityCode: 'GB',
    club: 'Test FC',
    leagueId: 'epl',
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: ['CDM'],
    ovr: 82,
    att: 80,
    mid: 83,
    def: 78,
    stamina: 86,
    age: 23,
    playstyles: ['box_to_box'],
    scoutNote: '밸런스 검증용 선수',
    isLegend: false,
    ...overrides,
  };
}

function makeSynergy(playerId: string, lineCount: number, slotIndex = 6): PlayerSlotSynergy {
  const neighborBonus = lineCount >= 8 ? 3 : lineCount >= 4 ? 2 : lineCount >= 2 ? 1 : 0;
  return {
    slotIndex,
    playerId,
    neighborBonus,
    managerBonus: 1,
    totalBonus: neighborBonus + 1,
    lineCount,
    baseEffectiveOvr: 82,
    effectiveOvrWithSynergy: 82 + neighborBonus + 1,
    reasons: [],
  };
}

function makeStats(player: Player, appearances: number, avgRating = 7.4): PlayerSeasonStats {
  return {
    playerId: player.id,
    playerName: player.name,
    teamId: USER_CLUB_ID,
    teamName: 'Test FC',
    teamShortName: 'TFC',
    teamPrimaryColor: '#10b981',
    teamSecondaryColor: '#0f172a',
    isUserTeam: true,
    isLegend: false,
    position: player.position,
    mainPositions: player.mainPositions,
    ovr: player.ovr,
    appearances,
    starts: appearances,
    subAppearances: 0,
    minutesPlayed: appearances * 90,
    goals: Math.round(appearances * 0.2),
    assists: Math.round(appearances * 0.2),
    xgSum: appearances * 0.22,
    cleanSheets: Math.round(appearances * 0.3),
    momCount: Math.round(appearances * 0.12),
    ratingSum: appearances * avgRating,
    avgRating,
    positionCounts: { CM: appearances },
  };
}

function simulateAwakeningRun(params: {
  player: Player;
  synLines: number;
  managerTraitId: ManagerTraitId;
  seed: number;
  maxMatches: number;
}): { premonitionMatch: number | null; awakeningMatch: number | null; finalProgress: number } {
  const { player, synLines, managerTraitId, seed, maxMatches } = params;
  const rng = makeSeededRng(seed);
  const starters: (Player | null)[] = Array(11).fill(null);
  starters[6] = player;
  const slotSynergies = { 6: makeSynergy(player.id, synLines, 6) };

  let progress: Record<string, number> = {};
  let premonitions: Record<string, AwakeningPremonitionRecord> = {};
  let premonitionMatch: number | null = null;
  let awakeningMatch: number | null = null;
  let hadPrevGa = false;

  for (let m = 1; m <= maxMatches; m += 1) {
    const rRoll = rng();
    const rating =
      rRoll < 0.18
        ? 6.9
        : rRoll < 0.45
          ? 7.2
          : rRoll < 0.72
            ? 7.45
            : rRoll < 0.91
              ? 7.75
              : 8.1;
    const hasGa = rating >= 7.75 ? rng() < 0.65 : rating >= 7.4 ? rng() < 0.35 : rng() < 0.15;
    const goals = hasGa && rng() < 0.5 ? 1 : 0;
    const assists = hasGa && goals === 0 ? 1 : 0;
    const isMom = rating >= 8.0 && rng() < 0.5;
    const isStrongOpponent = rng() < 0.3;

    const res = evaluatePostMatchAwakening({
      starters,
      bench: [],
      formation: '4-3-3',
      matchPlayedNumber: m,
      round: m,
      competition: 'league',
      ratingsByPlayerId: { [player.id]: rating },
      goalsByPlayerId: goals ? { [player.id]: goals } : {},
      assistsByPlayerId: assists ? { [player.id]: assists } : {},
      minutesByPlayerId: { [player.id]: 90 },
      cleanSheet: rng() < 0.3,
      momPlayerId: isMom ? player.id : null,
      isStrongOpponent,
      hadPreviousMatchGaByPlayerId: hadPrevGa ? { [player.id]: true } : {},
      allPlayerStats: { [player.id]: makeStats(player, m, 7.4) },
      slotSynergies,
      managerTraitId,
      focusedPlayerIds: [player.id],
      existingPremonitions: premonitions,
      awakeningProgressByPlayerId: progress,
      rng,
    });

    hadPrevGa = goals + assists >= 1;
    progress = res.nextProgressByPlayerId ?? progress;
    if (res.premonitionTriggered && res.newPremonition && premonitionMatch === null) {
      premonitionMatch = m;
      premonitions = { [player.id]: res.newPremonition };
    }
    if (res.triggered && res.awakenedPlayer?.id === player.id) {
      awakeningMatch = m;
      break;
    }
  }

  return {
    premonitionMatch,
    awakeningMatch,
    finalProgress: progress[player.id] ?? 0,
  };
}

function makeTraitXI(options: {
  ovr?: number;
  multiCount?: number;
  playstyles?: Player['playstyles'];
}): Player[] {
  const { ovr = 84, multiCount = 0, playstyles = [] } = options;
  return Array.from({ length: 11 }, (_, idx) => {
    const isGk = idx === 0;
    const isMulti = !isGk && idx <= multiCount;
    return makePlayer({
      id: `xi-${idx}`,
      name: `XI Player ${idx}`,
      position: isGk ? 'GK' : idx <= 4 ? 'DF' : idx <= 7 ? 'MF' : 'FW',
      mainPositions: isGk
        ? ['GK']
        : isMulti
          ? ['CM', 'CDM']
          : idx <= 4
            ? ['CB']
            : idx <= 7
              ? ['CM']
              : ['ST'],
      secondaryPositions: isMulti ? ['CAM', 'LB'] : [],
      ovr,
      att: ovr,
      mid: ovr,
      def: ovr,
      playstyles: isGk ? [] : playstyles,
    });
  });
}

describe('Core Balance Overhaul (v12.12.0) — 3-Pillar Regression Suite', () => {
  describe('Pillar 1: Awakening Slowdown & Tiered 3/2/1-Condition Separation', () => {
    it('enforces >= 1.8x speed gap between 3-of-3 and 2-of-3 while keeping all 3 two-condition pairs balanced', () => {
      const measureDelta = (
        ovr: number,
        synLines: number,
        managerTraitId: ManagerTraitId,
        isYouth = false,
      ) => {
        const player = makePlayer({
          id: `delta-${ovr}-${synLines}-${managerTraitId}-${isYouth ? 'y' : 'n'}`,
          ovr,
          isHomegrownYouth: isYouth,
        });
        const starters: (Player | null)[] = Array(11).fill(null);
        starters[6] = player;
        const res = evaluatePostMatchAwakening({
          starters,
          bench: [],
          formation: '4-3-3',
          matchPlayedNumber: 12,
          round: 12,
          competition: 'league',
          ratingsByPlayerId: { [player.id]: 7.5 },
          goalsByPlayerId: { [player.id]: 1 },
          assistsByPlayerId: {},
          minutesByPlayerId: { [player.id]: 90 },
          cleanSheet: false,
          allPlayerStats: { [player.id]: makeStats(player, 12, 7.4) },
          slotSynergies: { 6: makeSynergy(player.id, synLines, 6) },
          managerTraitId,
          focusedPlayerIds: [player.id],
          awakeningProgressByPlayerId: { [player.id]: 20 },
          rng: () => 0.99,
        });
        return (res.nextProgressByPlayerId?.[player.id] ?? 20) - 20;
      };

      const full3Normal = measureDelta(82, 4, 'midfield_maestro', false);
      const full3Youth = measureDelta(82, 4, 'midfield_maestro', true);

      // All 3 two-condition pairs (Normal)
      const pairSynOvr = measureDelta(82, 4, 'catenaccio', false);
      const pairSynMgr = measureDelta(86, 4, 'midfield_maestro', false);
      const pairOvrMgr3 = measureDelta(82, 3, 'midfield_maestro', false);
      const pairOvrMgr2 = measureDelta(82, 2, 'midfield_maestro', false);

      // 1-of-3 (Normal & Youth)
      const single1Normal = measureDelta(82, 2, 'catenaccio', false);
      const single1Youth = measureDelta(82, 2, 'catenaccio', true);

      // 3-of-3 must be >= 2.0x faster than 2-of-3
      const avg2 = (pairSynOvr + pairSynMgr + pairOvrMgr3 + pairOvrMgr2) / 4;
      expect(full3Normal / avg2).toBeGreaterThanOrEqual(2.0);
      expect(full3Normal / Math.max(pairSynOvr, pairSynMgr, pairOvrMgr3)).toBeGreaterThanOrEqual(
        1.8,
      );

      // All 3 two-condition pairs stay tightly balanced
      const pairs = [pairSynOvr, pairSynMgr, pairOvrMgr3, pairOvrMgr2];
      expect(Math.max(...pairs) / Math.min(...pairs)).toBeLessThanOrEqual(1.25);

      // Homegrown youth keeps ~+30% faster pace than normal (ratio unchanged in v12.43.0)
      expect(full3Youth).toBeGreaterThan(full3Normal * 1.25);
      expect(full3Youth).toBeLessThan(full3Normal * 1.38);

      // 1-of-3 trickle is near-impossible (< 0.85/match normal, < 1.15/match youth)
      expect(single1Normal).toBeLessThan(0.9);
      expect(single1Youth).toBeLessThan(1.2);
    });

    it('hits target match counts (v12.43.0): 3/3 Normal ~26-33G, 3/3 Youth ~20-26G (no <14G pop), 2/3 Normal ~56-76G, 2/3 Youth ~40-55G, 1/3 <50% after 38G', () => {
      const seeds = [101, 202, 303, 404, 505, 606, 707, 808, 909, 1010];
      const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

      const normal3 = seeds.map((seed) =>
        simulateAwakeningRun({
          player: makePlayer({ id: `n3-${seed}`, ovr: 82 }),
          synLines: 4,
          managerTraitId: 'midfield_maestro',
          seed,
          maxMatches: 45,
        }),
      );
      const youth3 = seeds.map((seed) =>
        simulateAwakeningRun({
          player: makePlayer({ id: `y3-${seed}`, ovr: 82, isHomegrownYouth: true }),
          synLines: 4,
          managerTraitId: 'midfield_maestro',
          seed,
          maxMatches: 45,
        }),
      );
      const normal2 = seeds.map((seed) =>
        simulateAwakeningRun({
          player: makePlayer({ id: `n2-${seed}`, ovr: 82 }),
          synLines: 4,
          managerTraitId: 'catenaccio',
          seed,
          maxMatches: 90,
        }),
      );
      const youth2 = seeds.map((seed) =>
        simulateAwakeningRun({
          player: makePlayer({ id: `y2-${seed}`, ovr: 82, isHomegrownYouth: true }),
          synLines: 4,
          managerTraitId: 'catenaccio',
          seed,
          maxMatches: 90,
        }),
      );
      const normal1 = simulateAwakeningRun({
        player: makePlayer({ id: 'n1', ovr: 82 }),
        synLines: 2,
        managerTraitId: 'catenaccio',
        seed: 777,
        maxMatches: 38,
      });
      const youth1 = simulateAwakeningRun({
        player: makePlayer({ id: 'y1', ovr: 82, isHomegrownYouth: true }),
        synLines: 2,
        managerTraitId: 'catenaccio',
        seed: 777,
        maxMatches: 38,
      });

      const n3Awk = normal3.map((r) => r.awakeningMatch!).filter(Boolean);
      const y3Awk = youth3.map((r) => r.awakeningMatch!).filter(Boolean);
      const n2Awk = normal2.map((r) => r.awakeningMatch!).filter(Boolean);
      const y2Awk = youth2.map((r) => r.awakeningMatch!).filter(Boolean);
      expect(n3Awk.length).toBe(seeds.length);
      expect(y3Awk.length).toBe(seeds.length);
      expect(n2Awk.length).toBe(seeds.length);
      expect(y2Awk.length).toBe(seeds.length);

      // 3-of-3 Normal ~26-33G, never <19G (v12.64.0: pace ×0.85 → ~29-37G, within one season)
      expect(avg(n3Awk)).toBeGreaterThanOrEqual(25);
      expect(avg(n3Awk)).toBeLessThanOrEqual(38);
      expect(Math.min(...n3Awk)).toBeGreaterThanOrEqual(19);

      // 3-of-3 Youth ~20-26G (homegrown +30% kept), faster than normal, never <14G
      expect(avg(y3Awk)).toBeGreaterThanOrEqual(18.5);
      expect(avg(y3Awk)).toBeLessThanOrEqual(33); // v12.64.0: pace ×0.85 (was 28)
      expect(avg(y3Awk)).toBeLessThan(avg(n3Awk));
      expect(Math.min(...y3Awk)).toBeGreaterThanOrEqual(14);

      // 2-of-3 Normal ~56-76G (>1.85x slower than 3-of-3)
      expect(avg(n2Awk)).toBeGreaterThanOrEqual(54);
      expect(avg(n2Awk)).toBeLessThanOrEqual(96); // v12.64.0: pace ×0.85 (was 82)
      expect(avg(n2Awk) / avg(n3Awk)).toBeGreaterThanOrEqual(1.85);

      // 2-of-3 Youth ~40-55G
      expect(avg(y2Awk)).toBeGreaterThanOrEqual(38);
      expect(avg(y2Awk)).toBeLessThanOrEqual(70); // v12.64.0: pace ×0.85 (was 60)
      expect(avg(y2Awk)).toBeLessThan(avg(n2Awk));

      // 1-of-3 after 38 matches stays well below 50% progress and never triggers awakening
      expect(normal1.premonitionMatch).toBeNull();
      expect(normal1.awakeningMatch).toBeNull();
      expect(normal1.finalProgress).toBeLessThan(PREMONITION_PROGRESS_THRESHOLD * 0.45);
      expect(youth1.premonitionMatch).toBeNull();
      expect(youth1.awakeningMatch).toBeNull();
      expect(youth1.finalProgress).toBeLessThan(PREMONITION_PROGRESS_THRESHOLD * 0.5);

      // 1-of-3 condition gate stays locked
      const cond1 = evaluateFocusedDevConditionStatus({
        player: makePlayer({ ovr: 82 }),
        slotIndex: 6,
        formation: '4-3-3',
        slotSynergy: makeSynergy('n1', 2, 6),
        managerTraitId: 'catenaccio',
        seasonAvgRating: 7.4,
      });
      expect(cond1.canReachPremonition).toBe(false);
    });

    it('moderates youthMatchExp threshold (v12.43.0: 6.5) and keeps season OVR gain cap (+4)', () => {
      expect(YOUTH_MATCH_EXP_THRESHOLD).toBe(6.5);
      expect(YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN).toBe(4);
    });
  });

  describe('Pillar 2: Full Manager Trait Balance Audit (Total Football & Galacticos Nerfed)', () => {
    it('nerfs total_football max line lift to +2.1 at 6 multi-pos starters (-35%) and syncs UI labels', () => {
      expect(TOTAL_FOOTBALL_MAX_LINE_LIFT).toBe(2.1);
      expect(MANAGER_TRAITS.total_football.philosophyTarget).toBe(6);

      const atFive = evaluateManagerTeamEffect({
        traitId: 'total_football',
        starters: makeTraitXI({ multiCount: 5 }),
      });
      expect(atFive.baseAttDelta).toBeCloseTo(1.75, 2);

      const atSix = evaluateManagerTeamEffect({
        traitId: 'total_football',
        starters: makeTraitXI({ multiCount: 6 }),
      });
      expect(atSix.baseAttDelta).toBeCloseTo(2.1, 2);
      expect(atSix.baseMidDelta).toBeCloseTo(2.1, 2);
      expect(atSix.baseDefDelta).toBeCloseTo(2.1, 2);

      const atTen = evaluateManagerTeamEffect({
        traitId: 'total_football',
        starters: makeTraitXI({ multiCount: 10 }),
      });
      expect(atTen.baseAttDelta).toBeCloseTo(2.1, 2);
      expect(MANAGER_TRAITS.total_football.effectSummary).toContain('+2.1');
      expect(MANAGER_TRAITS.total_football.effectSummary).toContain('+0.35/명');
    });

    it('nerfs galactico_manager max line lift to +2.1 and raises threshold to OVR 88+ × 5 starters', () => {
      expect(GALACTICO_MIN_OVR).toBe(88);
      expect(GALACTICO_MAX_LINE_LIFT).toBe(2.1);
      expect(MANAGER_TRAITS.galactico_manager.philosophyTarget).toBe(5);

      // OVR 87 starters must NOT qualify anymore
      const ovr87 = evaluateManagerTeamEffect({
        traitId: 'galactico_manager',
        starters: makeTraitXI({ ovr: 87 }),
      });
      expect(ovr87.matchedCount).toBe(0);
      expect(ovr87.baseAttDelta).toBe(0);

      // OVR 88+ × 5+ caps cleanly at +2.1
      const ovr88 = evaluateManagerTeamEffect({
        traitId: 'galactico_manager',
        starters: makeTraitXI({ ovr: 88 }),
      });
      expect(ovr88.matchedCount).toBe(11);
      expect(ovr88.baseAttDelta).toBeCloseTo(2.1, 2);
      expect(ovr88.baseMidDelta).toBeCloseTo(2.1, 2);
      expect(ovr88.baseDefDelta).toBeCloseTo(2.1, 2);
      expect(MANAGER_TRAITS.galactico_manager.effectSummary).toContain('88+');
      expect(MANAGER_TRAITS.galactico_manager.effectSummary).toContain('+2.1');
    });

    it('keeps all 14 manager traits within balanced ceilings with valid synced milestones', () => {
      const allIds = Object.keys(MANAGER_TRAITS) as ManagerTraitId[];
      expect(allIds.length).toBe(14);
      for (const id of allIds) {
        const trait = MANAGER_TRAITS[id];
        expect(trait.effectSummary.length).toBeGreaterThan(8);
        const detail = evaluateManagerFitDetail({
          traitId: id,
          starters: makeTraitXI({
            ovr: 89,
            multiCount: 8,
            playstyles: ['playmaker_10', 'box_to_box', 'stopper_cb', 'classic_winger', 'poacher'],
          }),
        });
        expect(detail).not.toBeNull();
        if (detail!.milestones.length > 0) {
          const maxMilestone = detail!.milestones[detail!.milestones.length - 1];
          // No single manager grants > +3.5 on any single line
          expect(maxMilestone.attDelta).toBeLessThanOrEqual(3.5);
          expect(maxMilestone.midDelta).toBeLessThanOrEqual(3.5);
          expect(maxMilestone.defDelta).toBeLessThanOrEqual(3.5);
        } else {
          // Situational managers expose situationalRule instead of player-count milestones
          expect(detail!.situationalRule).not.toBeNull();
        }
      }

      // Verify buffed underused specialists
      expect(MANAGER_TRAITS.tiki_taka.philosophyTarget).toBe(9);
      expect(MANAGER_TRAITS.gegenpress_guru.philosophyTarget).toBe(9);
      expect(MANAGER_TRAITS.catenaccio.philosophyTarget).toBe(9);
      const spMax = evaluateManagerTeamEffect({
        traitId: 'set_piece_master',
        starters: makeTraitXI({ playstyles: ['stopper_cb'] }),
      });
      expect(spMax.baseAttDelta).toBeCloseTo(0.9, 2);
      expect(spMax.baseDefDelta).toBeCloseTo(0.9, 2);
    });
  });

  describe('Pillar 3: Structural Economy & Anti-Inflation Controls', () => {
    it('tightens Season 1 opening grant, in-season match bonuses, offseason prizes, and carry cap', () => {
      expect(SEASON1_BASE_OPENING_GRANT_M).toBe(14);
      expect(OFFSEASON_CASH_CARRY_CAP_M).toBe(320);

      // In-season bonuses reduced (~30%)
      expect(
        computeInSeasonMatchCashBonusM({
          competition: 'league',
          won: true,
          drew: false,
          isHome: true,
          round: 5,
          totalRounds: 38,
        }),
      ).toBe(2);
      expect(
        computeInSeasonMatchCashBonusM({
          competition: 'league',
          won: false,
          drew: true,
          isHome: true,
          round: 5,
          totalRounds: 38,
        }),
      ).toBe(1);
      expect(
        computeInSeasonMatchCashBonusM({
          competition: 'league',
          won: false,
          drew: true,
          isHome: false,
          round: 5,
          totalRounds: 38,
        }),
      ).toBe(0);
      expect(
        computeInSeasonMatchCashBonusM({
          competition: 'league',
          won: true,
          drew: false,
          isHome: true,
          round: 25,
          totalRounds: 38,
        }),
      ).toBe(1);
      expect(
        computeInSeasonMatchCashBonusM({
          competition: 'league',
          won: false,
          drew: true,
          isHome: true,
          round: 25,
          totalRounds: 38,
        }),
      ).toBe(0);
      expect(
        computeInSeasonMatchCashBonusM({
          competition: 'cup',
          won: true,
          drew: false,
          isHome: true,
          round: 10,
          totalRounds: 38,
        }),
      ).toBe(2);

      // Offseason league prizes reduced ~21-28%
      const firstPlace = computeOffseasonFinanceSummary({
        leagueRank: 1,
        leagueSize: 20,
        cup: null,
        ucl: null,
        squad: [],
        carryOverCashM: 0,
      });
      const tenthPlace = computeOffseasonFinanceSummary({
        leagueRank: 10,
        leagueSize: 20,
        cup: null,
        ucl: null,
        squad: [],
        carryOverCashM: 0,
      });
      expect(firstPlace.leaguePrizeM).toBe(172);
      expect(tenthPlace.leaguePrizeM).toBe(112);

      // Carry cap enforced at €320M
      const capped = computeOffseasonFinanceSummary({
        leagueRank: 1,
        leagueSize: 20,
        cup: null,
        ucl: null,
        squad: [],
        carryOverCashM: 250,
      });
      expect(capped.totalCashAfterM).toBe(320);
    });

    it('enforces 15% transfer sale commission (85% net proceeds) deterministically', () => {
      expect(TRANSFER_SALE_COMMISSION_PCT).toBe(15);
      const sale80 = computeSaleNetProceeds(80);
      expect(sale80).toEqual({
        grossFeeM: 80,
        commissionFeeM: 12,
        netProceedsM: 68,
        commissionPct: 15,
      });

      const sale100 = computeSaleNetProceeds(100);
      expect(sale100.commissionFeeM).toBe(15);
      expect(sale100.netProceedsM).toBe(85);

      // Safe guard for 0 / NaN
      expect(computeSaleNetProceeds(0).netProceedsM).toBe(0);
      expect(computeSaleNetProceeds(Number.NaN).netProceedsM).toBe(0);
    });

    it('applies short-term flipping depreciation (-20% FA/bargain/buyout, -15% transfer) within 1 season and 0% for draft/youth/long-term', () => {
      const basePlayer = makePlayer({ id: 'flip-base', ovr: 85, age: 24 });
      const baseVal = computePlayerMarketValueM(basePlayer);

      // FA / Bargain / Bosman / Buyout sold within 1 season => -20%
      const faShort = computeResaleValuationM(
        { ...basePlayer, acquiredVia: 'fa', acquiredSeasonNumber: 2 },
        3,
      );
      expect(faShort.depreciationPct).toBe(SHORT_TERM_FA_BARGAIN_DEPRECIATION_PCT);
      expect(faShort.effectiveMarketValueM).toBe(Math.round(baseVal * 0.8));
      expect(faShort.depreciationReason).toBeTruthy();

      const bargainShort = computeResaleValuationM(
        { ...basePlayer, acquiredVia: 'bargain', acquiredSeasonNumber: 2 },
        2,
      );
      expect(bargainShort.depreciationPct).toBe(20);

      // Regular transfer sold within 1 season => -15%
      const transferShort = computeResaleValuationM(
        { ...basePlayer, acquiredVia: 'transfer', acquiredSeasonNumber: 2 },
        3,
      );
      expect(transferShort.depreciationPct).toBe(SHORT_TERM_TRANSFER_DEPRECIATION_PCT);
      expect(transferShort.effectiveMarketValueM).toBe(Math.round(baseVal * 0.85));

      // Held >= 2 seasons => 0% depreciation
      const faLong = computeResaleValuationM(
        { ...basePlayer, acquiredVia: 'fa', acquiredSeasonNumber: 1 },
        3,
      );
      expect(faLong.depreciationPct).toBe(0);
      expect(faLong.effectiveMarketValueM).toBe(baseVal);

      // Original draftee / legacy save without acquiredVia / Homegrown Youth => 0%
      expect(computeResaleValuationM(basePlayer, 2).depreciationPct).toBe(0);
      expect(
        computeResaleValuationM(
          { ...basePlayer, isHomegrownYouth: true, acquiredVia: 'youth', acquiredSeasonNumber: 2 },
          2,
        ).depreciationPct,
      ).toBe(0);
    });

    it('enforces progressive superstar upkeep & renewal curve for OVR 85+ vs OVR <= 84', () => {
      expect(getProgressiveUpkeepRate(81)).toBe(0.16);
      expect(getProgressiveUpkeepRate(84)).toBe(0.16);
      expect(getProgressiveUpkeepRate(85)).toBe(0.19);
      expect(getProgressiveUpkeepRate(87)).toBe(0.22);
      expect(getProgressiveUpkeepRate(89)).toBe(0.25);
      expect(getProgressiveUpkeepRate(90)).toBe(0.28);
      expect(getProgressiveUpkeepRate(92)).toBe(0.3);
      expect(getProgressiveUpkeepRate(92, true)).toBe(0.25);

      const p81 = makePlayer({ id: 'u-81', ovr: 81, age: 25 });
      const p86 = makePlayer({ id: 'u-86', ovr: 86, age: 25 });
      const p90 = makePlayer({ id: 'u-90', ovr: 90, age: 25 });

      const upkeep81 = computePlayerOffseasonUpkeepBreakdown(p81).finalUpkeepM;
      const upkeep86 = computePlayerOffseasonUpkeepBreakdown(p86).finalUpkeepM;
      const upkeep90 = computePlayerOffseasonUpkeepBreakdown(p90).finalUpkeepM;

      expect(upkeep86).toBeGreaterThan(upkeep81 * 2);
      expect(upkeep90).toBeGreaterThan(upkeep86 * 2.5);

      const renew81 = computeActiveRenewalCostM({ player: p81 }).renewalCostM;
      const renew90 = computeActiveRenewalCostM({ player: p90 }).renewalCostM;
      expect(renew90).toBeGreaterThan(renew81 * 5);

      // Hoarding 6 OVR 90 superstars still generates heavy squad upkeep pressure (> €150M)
      const galacticoSquad = Array.from({ length: 6 }, (_, i) =>
        makePlayer({ id: `gal-${i}`, ovr: 90, age: 26 }),
      );
      const financeSummary = computeOffseasonFinanceSummary({
        leagueRank: 1,
        leagueSize: 20,
        cup: null,
        ucl: null,
        squad: galacticoSquad,
        carryOverCashM: 0,
      });
      expect(financeSummary.finalSquadUpkeepM).toBeGreaterThanOrEqual(150);
    });

    it('reforms Homegrown Youth upkeep & renewal: OVR <= 84 is €0 free, OVR >= 85 gets exact 50% discount', () => {
      expect(HOMEGROWN_FREE_UPKEEP_MAX_OVR).toBe(84);
      expect(HOMEGROWN_ELITE_DISCOUNT_RATE).toBe(0.5);

      // 1) Homegrown Youth OVR 84 => €0 upkeep & exempt from contract renewal
      const youth84 = makePlayer({
        id: 'hg-84',
        ovr: 84,
        age: 20,
        isHomegrownYouth: true,
      });
      const upkeep84 = computePlayerOffseasonUpkeepBreakdown(youth84);
      expect(upkeep84.finalUpkeepM).toBe(0);
      expect(upkeep84.homegrownSavedM).toBeGreaterThan(0);

      // 2) Homegrown Youth OVR 88 vs Regular Player OVR 88 => exact 50% upkeep & exact 50% renewal
      const regular88 = makePlayer({
        id: 'reg-88',
        ovr: 88,
        age: 24,
        isHomegrownYouth: false,
      });
      const youth88 = makePlayer({
        id: 'hg-88',
        ovr: 88,
        age: 20,
        isHomegrownYouth: true,
      });

      const regUpkeep = computePlayerOffseasonUpkeepBreakdown(regular88);
      const hgUpkeep = computePlayerOffseasonUpkeepBreakdown(youth88);
      expect(hgUpkeep.finalUpkeepM).toBeGreaterThan(0);
      expect(hgUpkeep.homegrownSavedM).toBeCloseTo(regUpkeep.grossUpkeepM * 0.5, 4);
      expect(hgUpkeep.finalUpkeepM).toBeCloseTo(regUpkeep.grossUpkeepM * 0.5, 4);

      const regRenew = computeActiveRenewalCostM({ player: regular88 }).renewalCostM;
      const hgRenew = computeActiveRenewalCostM({ player: youth88 }).renewalCostM;
      expect(hgRenew).toBeGreaterThan(0);
      expect(hgRenew).toBe(Math.max(4, Math.round(regRenew * 0.5)));

      // Contract expiration list includes OVR 88 Homegrown Youth (even at age 20) with 50% discount, while exempting OVR 84 Homegrown Youth
      const expiring = buildExpiringContractsList({
        squad: [
          youth84,
          youth88,
          makePlayer({ id: 'gk-1', position: 'GK', mainPositions: ['GK'], ovr: 83 }),
        ],
        combinedStats: {
          [youth88.id]: makeStats(youth88, 30, 7.6),
          [youth84.id]: makeStats(youth84, 30, 7.6),
        },
        youthGraduateIds: [youth84.id, youth88.id],
      });
      expect(expiring.some((e) => e.player.id === youth84.id)).toBe(false);
      const hg88Contract = expiring.find((e) => e.player.id === youth88.id);
      expect(hg88Contract).toBeDefined();
      expect(hg88Contract!.renewalCostM).toBe(hgRenew);
      expect(hg88Contract!.reasonBadge).toContain('성골 우대 -50%');
    });
  });
});
