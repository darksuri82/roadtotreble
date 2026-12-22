import { FORMATIONS } from '../data/formations';
import { evaluateManagerPlayerSynergy, MANAGER_TRAITS } from '../data/managerTraits';
import type { ClubTier } from '../types/clubBusiness';
import type { DomesticCupState } from '../types/cup';
import type {
  CommercialDecisionLog,
  DepartedCorePlayerRecord,
  DynastyBestXiSlot,
  DynastyCareerPlayerStats,
  DynastyGrade,
  DynastyScoreBreakdown,
  DynastySeasonNumber,
  DynastySeasonSnapshot,
  ExpiringContractReasonType,
  FanSentimentTier,
  FormerUserPlayerRecord,
  MatchdayRevenueBreakdown,
  OffseasonBigClubBid,
  OffseasonClassicContractItem,
  OffseasonExpiringContractItem,
  OffseasonFinanceSummary,
  OffseasonListingOffer,
  OffseasonListingValuation,
  RelegationBuyoutTarget,
  SummerBosmanTarget,
  YouthAcademyCandidate,
  YouthProspectTier,
} from '../types/dynasty';
import type {
  FormationId,
  ManagerTraitId,
  OtherLeagueSeasonState,
  SeededBargainHint,
  SeededMegaOfferHint,
  SeasonState,
} from '../types/game';
import type {
  Club,
  LeagueId,
  MatchResult,
  PlayerSeasonStats,
  StandingRow,
} from '../types/league';
import type { Player, PlaystyleId, Position, SubPosition } from '../types/player';
import type { UclTournamentState } from '../types/ucl';
import { getPlayerAttributes } from './attributeEngine';
import { isAwakeningRecordFromSeason, isForeignAwakeningRecord } from './awakeningEngine';
import { computePlayerDraftCostM } from './budgetEngine';
import {
  CLUB_TIER_PROFILES,
  computeBoardReview,
  computeTierLeaguePrizeM,
  reputationMoneyFactor,
} from './clubTierEngine';
import { didUserWinCup } from './cupEngine';
import { ACTIVE_PLAYERS, getLeagueById } from './dataLoader';
import { getPlayerAge, isPlayerRetiringLocked } from './dynastyAgingEngine';
import { USER_CLUB_ID } from './matchEngine';
import { projectStatsMapForClub } from './standingsEngine';
import { computePlayerMarketValueM, computeResaleValuationM } from './transferEngine';
import { didUserWinUcl } from './uclEngine';
import { josa } from '../utils/josa';
import { resolveMatchVenue } from '../utils/matchVenue';

export const OFFSEASON_CASH_CARRY_CAP_M = 320;
export const OFFSEASON_UPKEEP_RATE = 0.16; // Base upkeep rate for OVR <= 84 (progressive curve scales up to 30% for OVR 91+)
export const OFFSEASON_AWAKENING_UPKEEP_DISCOUNT_RATE = 0.5; // 50% discount on awakened OVR gain cost
export const HOMEGROWN_FREE_UPKEEP_MAX_OVR = 84; // Homegrown Youth <= 84: 100% free; >= 85: 50% discount
export const HOMEGROWN_ELITE_DISCOUNT_RATE = 0.5;
export const OFFSEASON_SUMMER_MAX_ATTEMPTS = 4;
export const PRESEASON_ADAPTATION_MATCHES = 1;
export const POSITION_SCOUT_COST_M = 8;

/**
 * v12.12.2 Progressive Superstar Wage/Upkeep Rate:
 * Balanced 16% -> 30% progressive curve (16% / 19% / 22% / 25% / 28% / 30%, Legend 25%).
 */
export function getProgressiveUpkeepRate(ovr: number, isLegend = false): number {
  if (isLegend) return 0.25;
  if (ovr >= 91) return 0.3;
  if (ovr === 90) return 0.28;
  if (ovr === 89) return 0.25;
  if (ovr >= 87) return 0.22;
  if (ovr >= 85) return 0.19;
  return OFFSEASON_UPKEEP_RATE; // 0.16 for <= 84
}

export interface PlayerUpkeepBreakdown {
  grossUpkeepM: number;
  awakeningDiscountM: number;
  homegrownSavedM: number;
  finalUpkeepM: number;
  effectiveRate: number;
}

/**
 * Computes a single player's progressive offseason upkeep (€M):
 * - Homegrown Youth OVR <= 84: 100% exempt (€0)
 * - Homegrown Youth OVR >= 85: exact 50% Homegrown Elite Discount
 * - Non-youth directly awakened player: 50% discount on the OVR-gain portion of upkeep
 */
export function computePlayerOffseasonUpkeepBreakdown(
  player: Pick<Player, 'ovr' | 'isLegend' | 'isHomegrownYouth' | 'isYouthAcademy' | 'awakening'>,
): PlayerUpkeepBreakdown {
  const currentCost = computePlayerDraftCostM(player);
  const effectiveRate = getProgressiveUpkeepRate(player.ovr, Boolean(player.isLegend));
  const fullUpkeep = currentCost * effectiveRate;
  const isHomegrown = Boolean(player.isHomegrownYouth || player.isYouthAcademy);

  if (isHomegrown) {
    if (player.ovr <= HOMEGROWN_FREE_UPKEEP_MAX_OVR) {
      return {
        grossUpkeepM: 0,
        awakeningDiscountM: 0,
        homegrownSavedM: fullUpkeep,
        finalUpkeepM: 0,
        effectiveRate,
      };
    }
    const discounted = fullUpkeep * (1 - HOMEGROWN_ELITE_DISCOUNT_RATE);
    return {
      grossUpkeepM: discounted,
      awakeningDiscountM: 0,
      homegrownSavedM: fullUpkeep - discounted,
      finalUpkeepM: discounted,
      effectiveRate,
    };
  }

  let awakeningDiscountM = 0;
  if (
    !player.isLegend &&
    player.awakening &&
    player.awakening.ovrGain > 0 &&
    !isForeignAwakeningRecord(player.awakening)
  ) {
    const baseOvr = player.awakening.originalOvr;
    const baseCost = computePlayerDraftCostM({ ovr: baseOvr, isLegend: false });
    const baseUpkeep = baseCost * getProgressiveUpkeepRate(baseOvr, false);
    const gainUpkeep = Math.max(0, fullUpkeep - baseUpkeep);
    awakeningDiscountM = gainUpkeep * OFFSEASON_AWAKENING_UPKEEP_DISCOUNT_RATE;
  }

  return {
    grossUpkeepM: fullUpkeep,
    awakeningDiscountM,
    homegrownSavedM: 0,
    finalUpkeepM: Math.max(0, fullUpkeep - awakeningDiscountM),
    effectiveRate,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function countSquadPlayers(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
): number {
  let n = 0;
  for (const p of starters) if (p) n += 1;
  for (const p of bench) if (p) n += 1;
  return n;
}

export function countSquadGoalkeepers(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
): number {
  let n = 0;
  for (const p of starters) if (p && p.position === 'GK') n += 1;
  for (const p of bench) if (p && p.position === 'GK') n += 1;
  return n;
}

export function validateSquad16Integrity(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
): { valid: boolean; totalCount: number; gkCount: number; reason?: string } {
  const totalCount = countSquadPlayers(starters, bench);
  const gkCount = countSquadGoalkeepers(starters, bench);
  if (totalCount < 16) {
    return {
      valid: false,
      totalCount,
      gkCount,
      reason: `스쿼드가 ${totalCount}/16명입니다. ${16 - totalCount}명을 더 채워야 개막할 수 있습니다.`,
    };
  }
  if (totalCount > 16) {
    return {
      valid: false,
      totalCount,
      gkCount,
      reason: `스쿼드가 ${totalCount}/16명입니다. ${totalCount - 16}명을 팔거나 내보내야 개막할 수 있습니다.`,
    };
  }
  if (gkCount < 1) {
    return {
      valid: false,
      totalCount,
      gkCount,
      reason: '골키퍼가 없습니다. 한 명은 있어야 개막할 수 있습니다.',
    };
  }
  return { valid: true, totalCount, gkCount };
}

/** Bench slot lines (GK / DF / MF / MF / FW), matching `BENCH_SLOTS`. */
const BENCH_SLOT_POSITIONS: readonly Position[] = ['GK', 'DF', 'MF', 'MF', 'FW'];

/**
 * v12.61.0 keeps a goalkeeper in the starting GK slot: if an outfielder (or nobody) stands
 * there and a goalkeeper sits on the bench, the two swap places.
 */
export function repairGoalkeeperSlot(
  starters: (Player | null)[],
  bench: (Player | null)[],
  formation?: FormationId,
): { starters: (Player | null)[]; bench: (Player | null)[] } {
  const cfg = formation ? (FORMATIONS[formation] ?? FORMATIONS['4-3-3']) : null;
  const gkSlot = cfg ? cfg.slots.findIndex((s) => s.position === 'GK') : 0;
  if (gkSlot < 0 || gkSlot >= starters.length) return { starters, bench };
  const occupant = starters[gkSlot];
  if (occupant && occupant.position === 'GK') return { starters, bench };
  const benchGkIdx = bench.findIndex((p) => p?.position === 'GK');
  if (benchGkIdx === -1) return { starters, bench };
  const nextStarters = [...starters];
  const nextBench = [...bench];
  nextStarters[gkSlot] = bench[benchGkIdx];
  nextBench[benchGkIdx] = occupant ?? null;
  return { starters: nextStarters, bench: nextBench };
}

/**
 * Inserts a player into an empty slot that suits his position.
 * v12.61.0 position-aware order (formerly the first empty slot, so a winger could land in the GK slot):
 * exact sub-position starter → alternate sub-position → same line starter → same line bench →
 * any bench → a starter slot of the right GK/outfield kind → any starter, then the GK slot is repaired.
 */
export function insertPlayerIntoEmptySlot(
  starters: (Player | null)[],
  bench: (Player | null)[],
  player: Player,
  formation?: FormationId,
): { starters: (Player | null)[]; bench: (Player | null)[]; inserted: boolean } {
  const nextStarters = [...starters];
  const nextBench = [...bench];
  const cfg = formation ? (FORMATIONS[formation] ?? FORMATIONS['4-3-3']) : null;
  const slotPosition = (i: number): Position | null =>
    cfg ? (cfg.slots[i]?.position ?? null) : i === 0 ? 'GK' : null;
  const isGk = player.position === 'GK';
  const mains = new Set<SubPosition>(player.mainPositions ?? []);
  const openStarters = nextStarters
    .map((p, i) => (p === null ? i : -1))
    .filter((i) => i >= 0);
  const openBench = nextBench
    .map((p, i) => (p === null ? i : -1))
    .filter((i) => i >= 0);

  const placeStarter = (i: number) => {
    const pos = slotPosition(i);
    if (pos !== null && pos !== player.position) {
      // the open starter slot is another line: a bench player of that line steps up and the
      // newcomer takes his bench seat (a striker never plugs a centre-back or goalkeeper hole)
      let bestBenchIdx = -1;
      for (let b = 0; b < nextBench.length; b += 1) {
        const cand = nextBench[b];
        if (!cand || cand.position !== pos) continue;
        if (bestBenchIdx === -1 || cand.ovr > (nextBench[bestBenchIdx]?.ovr ?? 0)) bestBenchIdx = b;
      }
      if (bestBenchIdx !== -1) {
        nextStarters[i] = nextBench[bestBenchIdx];
        nextBench[bestBenchIdx] = player;
        const repairedSwap = repairGoalkeeperSlot(nextStarters, nextBench, formation);
        return { starters: repairedSwap.starters, bench: repairedSwap.bench, inserted: true };
      }
    }
    nextStarters[i] = player;
    const repaired = repairGoalkeeperSlot(nextStarters, nextBench, formation);
    return { starters: repaired.starters, bench: repaired.bench, inserted: true };
  };
  const placeBench = (i: number) => {
    nextBench[i] = player;
    return { starters: nextStarters, bench: nextBench, inserted: true };
  };

  if (cfg) {
    const exact = openStarters.find((i) => cfg.slots[i] && mains.has(cfg.slots[i].subPosition));
    if (exact !== undefined) return placeStarter(exact);
    const alt = openStarters.find((i) =>
      (cfg.slots[i]?.alternateSubPositions ?? []).some((sp) => mains.has(sp)),
    );
    if (alt !== undefined) return placeStarter(alt);
  }
  const sameLine = openStarters.find((i) => slotPosition(i) === player.position);
  if (sameLine !== undefined) return placeStarter(sameLine);
  const benchSameLine = openBench.find((i) => BENCH_SLOT_POSITIONS[i] === player.position);
  if (benchSameLine !== undefined) return placeBench(benchSameLine);
  if (openBench.length > 0) return placeBench(openBench[0]);
  const safeStarter = openStarters.find((i) => {
    const pos = slotPosition(i);
    return pos === null ? !isGk : (pos === 'GK') === isGk;
  });
  if (safeStarter !== undefined) return placeStarter(safeStarter);
  if (openStarters.length > 0) return placeStarter(openStarters[0]);
  return { starters: nextStarters, bench: nextBench, inserted: false };
}

/**
 * Removes a player by ID from starters or bench (leaving null so total count decreases cleanly).
 */
export function removePlayerFromSquadById(
  starters: (Player | null)[],
  bench: (Player | null)[],
  playerId: string,
): { starters: (Player | null)[]; bench: (Player | null)[]; removed: Player | null } {
  let removed: Player | null = null;
  const nextStarters = starters.map((p) => {
    if (p && p.id === playerId) {
      removed = p;
      return null;
    }
    return p;
  });
  const nextBench = bench.map((p) => {
    if (p && p.id === playerId) {
      removed = p;
      return null;
    }
    return p;
  });
  return { starters: nextStarters, bench: nextBench, removed };
}

/**
 * Computes season Matchday & Ticket Revenue (`€8M ~ €42M`, standard `€10M ~ €40M`)
 * directly from actual matches, attack entertainment, squad star power, commercial decisions,
 * and severe-only squad identity / franchise dismantling penalties.
 */
export function computeSeasonMatchdayRevenue(params: {
  leagueMatches: readonly MatchResult[];
  cupMatches?: readonly MatchResult[];
  uclMatches?: readonly MatchResult[];
  clubs: readonly Club[];
  standings: readonly StandingRow[];
  cup?: DomesticCupState | null;
  ucl?: UclTournamentState | null;
  squad: readonly (Player | null)[];
  allPlayerStats?: Record<string, PlayerSeasonStats>;
  seasonNumber?: number;
  commercialTicketDeltaM?: number;
  seasonTurnoverCount?: number;
  departedCorePlayers?: readonly DepartedCorePlayerRecord[];
}): MatchdayRevenueBreakdown {
  const {
    leagueMatches,
    cupMatches = [],
    uclMatches = [],
    clubs,
    standings,
    cup = null,
    ucl = null,
    squad,
    allPlayerStats = {},
    seasonNumber = 1,
    commercialTicketDeltaM = 0,
    seasonTurnoverCount = 0,
    departedCorePlayers = [],
  } = params;

  const validSquad = squad.filter((p): p is Player => p !== null);
  const clubsById = new Map(clubs.map((c) => [c.id, c]));
  const rankByClubId = new Map<string, number>();
  standings.forEach((row, idx) => {
    rankByClubId.set(row.teamId, idx + 1);
  });

  const allMatches = [...leagueMatches, ...cupMatches, ...uclMatches];
  const baseHomeGateM = 8;

  // 1) Big Match Wins & Cup / UCL Home Gate (0 .. +8M)
  let bigMatchFloat = 0;
  let homeMatchesPlayed = 0;
  let selloutCount = 0;
  let currentSelloutStreak = 0;
  let attendanceSum = 0;

  const userRank = rankByClubId.get(USER_CLUB_ID) ?? 10;
  const leagueSize = Math.max(10, standings.length || 20);

  let totalGoalsFor = 0;
  let bigWinOrThrillerCount = 0;

  for (const m of allMatches) {
    const listedFirst = m.homeTeamId === USER_CLUB_ID;
    if (!listedFirst && m.awayTeamId !== USER_CLUB_ID) continue;
    // a one-off final is on neutral ground: it brings no home gate, whichever club is listed first
    const isHome = resolveMatchVenue(m, USER_CLUB_ID) === 'home';

    const uGoals = listedFirst ? m.homeGoals : m.awayGoals;
    const oGoals = listedFirst ? m.awayGoals : m.homeGoals;
    const oppId = listedFirst ? m.awayTeamId : m.homeTeamId;
    const oppClub = clubsById.get(oppId);
    const oppStrength = oppClub
      ? (oppClub.att + oppClub.mid + oppClub.def) / 3
      : 78;
    const oppRank = rankByClubId.get(oppId) ?? 12;
    const isBigOpponent = oppRank <= 5 || oppStrength >= 81;

    const won =
      uGoals > oGoals ||
      (m.extraTime?.penalties?.winnerTeamId === USER_CLUB_ID);
    const drew = !won && uGoals === oGoals;

    totalGoalsFor += uGoals;
    if ((won && uGoals - oGoals >= 3) || (won && uGoals + oGoals >= 4)) {
      bigWinOrThrillerCount += 1;
    }

    const comp = m.competition ?? 'league';
    if (comp === 'league' && isHome && isBigOpponent) {
      if (won) bigMatchFloat += 1.25;
      else if (drew) bigMatchFloat += 0.4;
    } else if (comp === 'ucl') {
      const isKnockout = Boolean(
        m.competitionLabel?.includes('플레이오프') ||
          m.competitionLabel?.includes('16강') ||
          m.competitionLabel?.includes('8강') ||
          m.competitionLabel?.includes('4강') ||
          m.competitionLabel?.includes('결승'),
      );
      if (isHome) {
        if (isKnockout) bigMatchFloat += won ? 1.6 : 1.1;
        else bigMatchFloat += won ? 1.0 : 0.6;
      }
    }

    if (isHome) {
      homeMatchesPlayed += 1;
      // Match-level attendance estimate (64..100%)
      let matchAtt = 74;
      if (userRank <= 1) matchAtt += 14;
      else if (userRank <= 4) matchAtt += 9;
      else if (userRank <= 6) matchAtt += 4;
      else if (userRank >= leagueSize - 4) matchAtt -= 7;

      if (comp === 'ucl') matchAtt += 11;
      else if (comp === 'cup') matchAtt += 5;
      else if (isBigOpponent) matchAtt += 9;

      if (uGoals >= 3) matchAtt += 4;
      else if (uGoals === 0 && !won) matchAtt -= 4;

      if (commercialTicketDeltaM > 0) matchAtt += Math.min(5, commercialTicketDeltaM);
      else if (commercialTicketDeltaM < 0) matchAtt += Math.max(-8, commercialTicketDeltaM * 1.5);

      const clampedAtt = clamp(Math.round(matchAtt), 58, 100);
      attendanceSum += clampedAtt;
      if (clampedAtt >= 95) {
        selloutCount += 1;
        currentSelloutStreak += 1;
      } else {
        currentSelloutStreak = 0;
      }
    }
  }

  // Cup deep-run gate bonus
  if (cup) {
    if (didUserWinCup(cup, USER_CLUB_ID)) bigMatchFloat += 2.0;
    else if (cup.userEliminatedAt === 'final') bigMatchFloat += 1.5;
    else if (cup.userEliminatedAt === 'sf') bigMatchFloat += 1.0;
    else if (cup.userEliminatedAt === 'qf') bigMatchFloat += 0.5;
  }
  if (ucl && ucl.userParticipated) {
    if (didUserWinUcl(ucl, USER_CLUB_ID) || ucl.userEliminatedAt === 'final') {
      bigMatchFloat += 1.5;
    }
  }

  const bigMatchBonusM = clamp(Math.round(bigMatchFloat), 0, 8);

  // 2) Fiery Attack Entertainment Bonus (-1 .. +6M)
  const totalMatches = Math.max(1, allMatches.length);
  const goalsPerMatch = Math.round((totalGoalsFor / totalMatches) * 100) / 100;
  let attackBase = 0;
  if (allMatches.length >= 4) {
    if (goalsPerMatch >= 2.5) attackBase = 3;
    else if (goalsPerMatch >= 2.1) attackBase = 2;
    else if (goalsPerMatch >= 1.7) attackBase = 1;
    else if (goalsPerMatch < 1.1) attackBase = -1;
  }
  const thrillerBonus = Math.min(3, bigWinOrThrillerCount * 0.5);
  const attackEntertainmentBonusM = clamp(
    Math.round(attackBase + thrillerBonus),
    -1,
    6,
  );

  // 3) Star Power & Ticket Power Bonus (0 .. +6M)
  const superstars = validSquad.filter((p) => !p.isLegend && p.ovr >= 88).length;
  const classics = validSquad.filter((p) => p.isLegend).length;
  const awakenedThisSeason = validSquad.filter(
    (p) => p.awakening && isAwakeningRecordFromSeason(p.awakening, seasonNumber),
  ).length;

  let starFloat =
    Math.min(3.5, superstars * 1.2) +
    Math.min(3, classics * 2.0) +
    Math.min(3, awakenedThisSeason * 1.5);

  // Top-3 league scorer or assister on user squad
  const statsList = Object.values(allPlayerStats).filter((s) => s.appearances >= 4);
  if (statsList.length >= 6) {
    const top3Scorers = [...statsList]
      .sort((a, b) => b.goals - a.goals)
      .slice(0, 3);
    const top3Assisters = [...statsList]
      .sort((a, b) => b.assists - a.assists)
      .slice(0, 3);
    const hasTopLeader =
      top3Scorers.some((s) => s.isUserTeam && s.goals >= 8) ||
      top3Assisters.some((s) => s.isUserTeam && s.assists >= 6);
    if (hasTopLeader) starFloat += 1.2;
  }

  const starPowerBonusM = clamp(Math.round(starFloat), 0, 6);
  const starPowerCount = superstars + classics + awakenedThisSeason;

  // 4) Severe-only Squad Identity / Core Dismantling Penalty (0 .. -5M)
  // Normal transfers (1~4 changes) NEVER incur any penalty; triggers strictly on heavy churn or dumping core pillars.
  let squadIdentityPenaltyM = 0;
  let squadIdentityPenaltyReason: string | undefined;
  let dismantledLine: 'DF' | 'FW' | 'MF' | 'CORE' | undefined;

  const severeCoreDepartures = departedCorePlayers.filter(
    (d) => d.wasOriginal || d.wasAwakened || d.ovr >= 85,
  );
  const dfCoreGone = severeCoreDepartures.filter((d) => d.position === 'DF').length;
  const fwCoreGone = severeCoreDepartures.filter((d) => d.position === 'FW').length;
  const mfCoreGone = severeCoreDepartures.filter((d) => d.position === 'MF').length;

  let churnPenalty = 0;
  if (seasonTurnoverCount >= 7) churnPenalty = 3;
  else if (seasonTurnoverCount >= 5) churnPenalty = 2;

  let corePenalty = 0;
  if (severeCoreDepartures.length >= 3) corePenalty = 3;
  else if (severeCoreDepartures.length >= 2) corePenalty = 2;

  if (dfCoreGone >= 2) dismantledLine = 'DF';
  else if (fwCoreGone >= 2) dismantledLine = 'FW';
  else if (mfCoreGone >= 2) dismantledLine = 'MF';
  else if (severeCoreDepartures.length >= 2) dismantledLine = 'CORE';

  const rawIdentityLoss = Math.min(5, churnPenalty + corePenalty);
  if (rawIdentityLoss > 0) {
    squadIdentityPenaltyM = -rawIdentityLoss;
    if (dismantledLine === 'DF') {
      squadIdentityPenaltyReason = `핵심 수비수들을 내보내 팬들이 실망 (-€${rawIdentityLoss}M)`;
    } else if (dismantledLine === 'FW') {
      squadIdentityPenaltyReason = `핵심 공격수들을 내보내 팬들이 실망 (-€${rawIdentityLoss}M)`;
    } else if (dismantledLine === 'MF') {
      squadIdentityPenaltyReason = `핵심 미드필더들을 내보내 팬들이 실망 (-€${rawIdentityLoss}M)`;
    } else if (corePenalty > 0 && churnPenalty > 0) {
      squadIdentityPenaltyReason = `주축을 내보내고 선수도 자주 바꿔 팬들이 실망 (-€${rawIdentityLoss}M)`;
    } else if (corePenalty > 0) {
      squadIdentityPenaltyReason = `주축이 잇따라 떠나 팬들이 실망 (-€${rawIdentityLoss}M)`;
    } else {
      squadIdentityPenaltyReason = `한 시즌에 ${seasonTurnoverCount}명이 떠나 팬들이 실망 (-€${rawIdentityLoss}M)`;
    }
  }

  const safeCommercialTicketDelta = clamp(Math.round(commercialTicketDeltaM), -6, 8);
  const rawTotal =
    baseHomeGateM +
    bigMatchBonusM +
    attackEntertainmentBonusM +
    starPowerBonusM +
    safeCommercialTicketDelta +
    squadIdentityPenaltyM;

  // Standard range €8M..€30M; extreme boycott/exodus floor €6M, VIP skybox cap €32M
  const minFloor = safeCommercialTicketDelta < 0 || squadIdentityPenaltyM < 0 ? 6 : 8;
  const maxCap = safeCommercialTicketDelta >= 4 ? 32 : 30;
  const totalMatchdayRevenueM = clamp(Math.round(rawTotal), minFloor, maxCap);

  // Derive average attendance percentage adjusted by star power & identity penalty
  const baseAvgAtt =
    homeMatchesPlayed > 0
      ? Math.round(attendanceSum / homeMatchesPlayed)
      : clamp(72 + (userRank <= 4 ? 12 : userRank <= 8 ? 4 : -4), 60, 96);
  const avgAttendancePct = clamp(
    baseAvgAtt +
      Math.min(7, starPowerCount * 2) +
      Math.max(-10, squadIdentityPenaltyM * 2),
    56,
    100,
  );

  let fanSentiment: FanSentimentTier = 'steady';
  if (squadIdentityPenaltyM <= -3 || safeCommercialTicketDelta <= -4 || avgAttendancePct <= 65) {
    fanSentiment = 'boycott';
  } else if (squadIdentityPenaltyM < 0 || avgAttendancePct <= 72 || attackEntertainmentBonusM < 0) {
    fanSentiment = 'restless';
  } else if (avgAttendancePct >= 95 || currentSelloutStreak >= 3) {
    fanSentiment = 'euphoric';
  } else if (avgAttendancePct >= 85 || selloutCount >= 6) {
    fanSentiment = 'buzzing';
  }

  return {
    baseHomeGateM,
    bigMatchBonusM,
    attackEntertainmentBonusM,
    starPowerBonusM,
    commercialTicketDeltaM: safeCommercialTicketDelta,
    squadIdentityPenaltyM,
    ...(squadIdentityPenaltyReason ? { squadIdentityPenaltyReason } : {}),
    ...(dismantledLine ? { dismantledLine } : {}),
    totalMatchdayRevenueM,
    avgAttendancePct,
    homeMatchesPlayed,
    selloutCount,
    currentSelloutStreak,
    goalsPerMatch,
    starPowerCount,
    fanSentiment,
  };
}

/**
 * Computes Offseason Step 2 full club finance settlement (v12.12.0 Tightened Progressive Economy):
 * 1) Competition Prizes (~22~28% tightened vs v11.4 so mid-table cannot casually superstar-shop).
 * 2) Matchday & Ticket Revenue (`matchdayRevenueM`, €8~30M standard).
 * 3) Deferred Commercial / Sponsor / Investment P&L (`commercialRevenueM`, signed).
 * 4) Progressive Squad Upkeep (16% <=84 · 19% 85-86 · 22% 87-88 · 25% 89 · 28% 90 · 30% 91+ · 25% Classic;
 *    Homegrown Youth <=84 100% exempt, >=85 50% discount; direct awakening 50% gain discount).
 */
export function computeOffseasonFinanceSummary(params: {
  leagueRank: number;
  leagueSize: number;
  cup: DomesticCupState | null;
  ucl: UclTournamentState | null;
  squad: readonly (Player | null)[];
  carryOverCashM: number;
  matchdayRevenueM?: number;
  matchdayBreakdown?: MatchdayRevenueBreakdown;
  commercialRevenueM?: number;
  commercialDecisionLogs?: CommercialDecisionLog[];
  /** v12.89.0: tier careers settle league money, sponsor, board grant and deficits by their own rules */
  tierContext?: { tier: ClubTier; leagueId: LeagueId; reputation: number; debtM: number };
}): OffseasonFinanceSummary {
  const {
    leagueRank,
    leagueSize,
    cup,
    ucl,
    squad,
    carryOverCashM,
    matchdayRevenueM = 0,
    matchdayBreakdown,
    commercialRevenueM = 0,
    commercialDecisionLogs,
    tierContext,
  } = params;

  // 1) League TV distribution + rank prize (~21~28% tighter)
  let leaguePrizeM = 88;
  if (leagueRank === 1) leaguePrizeM = 172;
  else if (leagueRank === 2) leaguePrizeM = 156;
  else if (leagueRank === 3) leaguePrizeM = 144;
  else if (leagueRank === 4) leaguePrizeM = 134;
  else if (leagueRank <= 6) leaguePrizeM = 122;
  else if (leagueRank <= 10) leaguePrizeM = 112;
  else if (leagueRank <= Math.max(14, leagueSize - 3)) leaguePrizeM = 100;
  if (tierContext) leaguePrizeM = computeTierLeaguePrizeM(leagueRank, leagueSize);

  // 2) Domestic Cup prize (~23~33% tighter)
  let cupPrizeM = 0;
  if (cup) {
    if (didUserWinCup(cup, USER_CLUB_ID)) cupPrizeM = 36;
    else if (cup.userEliminatedAt === 'final') cupPrizeM = 20;
    else if (cup.userEliminatedAt === 'sf') cupPrizeM = 11;
    else if (cup.userEliminatedAt === 'qf') cupPrizeM = 6;
    else if (cup.userEliminatedAt === 'r16' || cup.completed) cupPrizeM = 3;
  }

  // 3) UCL prize = League Phase Performance + Knockout Round (~22~25% tighter)
  let uclLeaguePhaseBonusM = 0;
  let uclKnockoutPrizeM = 0;
  if (ucl && ucl.userParticipated) {
    const lpRow = ucl.standings?.find((r) => r.teamId === USER_CLUB_ID);
    const lpWins = lpRow?.won ?? 0;
    const lpDraws = lpRow?.drawn ?? 0;
    const lpRank =
      ucl.userLeaguePhaseRank ??
      (ucl.standings
        ? (() => {
            const idx = ucl.standings.findIndex((r) => r.teamId === USER_CLUB_ID);
            return idx >= 0 ? idx + 1 : null;
          })()
        : null);
    const lpRankBonus =
      lpRank !== null && lpRank <= 8
        ? 4
        : lpRank !== null && lpRank <= 24
          ? 1
          : 0;
    uclLeaguePhaseBonusM = Math.min(
      16,
      Math.round(lpWins * 1.5 + lpDraws * 0.5 + lpRankBonus),
    );

    if (didUserWinUcl(ucl, USER_CLUB_ID)) uclKnockoutPrizeM = 82;
    else if (ucl.userEliminatedAt === 'final') uclKnockoutPrizeM = 56;
    else if (ucl.userEliminatedAt === 'sf') uclKnockoutPrizeM = 38;
    else if (ucl.userEliminatedAt === 'qf') uclKnockoutPrizeM = 26;
    else if (ucl.userEliminatedAt === 'r16') uclKnockoutPrizeM = 15;
    else if (ucl.userEliminatedAt === 'playoff') uclKnockoutPrizeM = 10;
    else uclKnockoutPrizeM = 9;
  }
  const uclPrizeM = uclLeaguePhaseBonusM + uclKnockoutPrizeM;

  const totalPrizeM = leaguePrizeM + cupPrizeM + uclPrizeM;
  const safeMatchdayM = Math.max(0, Math.round(matchdayRevenueM));
  const safeCommercialM = Math.round(commercialRevenueM);

  // 4) Progressive Squad Upkeep (rates: getProgressiveUpkeepRate)
  //    Homegrown Youth: <= 84 100% exempt (€0), >= 85 exact 50% discount!
  let rawUpkeepFloat = 0;
  let discountFloat = 0;
  let homegrownSavedFloat = 0;
  for (const p of squad) {
    if (!p) continue;
    const u = computePlayerOffseasonUpkeepBreakdown(p);
    rawUpkeepFloat += u.grossUpkeepM;
    discountFloat += u.awakeningDiscountM;
    homegrownSavedFloat += u.homegrownSavedM;
  }

  const rawSquadUpkeepM = Math.round(rawUpkeepFloat);
  const awakeningUpkeepDiscountM = Math.round(discountFloat);
  const homegrownUpkeepSavedM = Math.round(homegrownSavedFloat);
  const upkeepBeforeSupportM = Math.max(0, rawSquadUpkeepM - awakeningUpkeepDiscountM);
  const upkeepSupportM = tierContext
    ? Math.round(upkeepBeforeSupportM * CLUB_TIER_PROFILES[tierContext.tier].upkeepSupportRate)
    : 0;
  const finalSquadUpkeepM = upkeepBeforeSupportM - upkeepSupportM;

  const safeCarryBefore = Math.max(0, Math.round(carryOverCashM));

  if (tierContext) {
    const profile = CLUB_TIER_PROFILES[tierContext.tier];
    const baseSponsorM = Math.round(profile.baseSponsorM * reputationMoneyFactor(tierContext.reputation));
    const boardReview = computeBoardReview({
      tier: tierContext.tier,
      leagueId: tierContext.leagueId,
      finalRank: leagueRank,
      reputation: tierContext.reputation,
      wonCup: Boolean(cup && didUserWinCup(cup, USER_CLUB_ID)),
      wonUcl: Boolean(ucl && ucl.userParticipated && didUserWinUcl(ucl, USER_CLUB_ID)),
    });
    // a deficit is real here: it eats the carry-over, and what is left becomes debt for next season
    const net =
      totalPrizeM + safeMatchdayM + baseSponsorM + boardReview.grantM + safeCommercialM - finalSquadUpkeepM;
    const balance = safeCarryBefore + net - Math.max(0, Math.round(tierContext.debtM));
    return {
      leagueRank,
      leaguePrizeM,
      cupPrizeM,
      uclPrizeM,
      uclLeaguePhaseBonusM,
      uclKnockoutPrizeM,
      totalPrizeM,
      matchdayRevenueM: safeMatchdayM,
      ...(matchdayBreakdown ? { matchdayBreakdown } : {}),
      commercialRevenueM: safeCommercialM,
      ...(commercialDecisionLogs && commercialDecisionLogs.length > 0 ? { commercialDecisionLogs } : {}),
      rawSquadUpkeepM,
      awakeningUpkeepDiscountM,
      ...(homegrownUpkeepSavedM > 0 ? { homegrownUpkeepSavedM } : {}),
      finalSquadUpkeepM,
      netOffseasonCashM: net,
      carryOverCashBeforeM: safeCarryBefore,
      totalCashAfterM: Math.max(0, Math.min(OFFSEASON_CASH_CARRY_CAP_M, balance)),
      wasDeficit: net < 0,
      baseSponsorM,
      boardReview,
      upkeepSupportM,
      ...(tierContext.debtM > 0 ? { debtBeforeM: Math.round(tierContext.debtM) } : {}),
      debtCarriedM: Math.max(0, -balance),
    };
  }

  const operatingBeforeCommercial = totalPrizeM + safeMatchdayM - finalSquadUpkeepM;
  const rawNet = operatingBeforeCommercial + safeCommercialM;
  const wasDeficit = rawNet < 0;

  let netOffseasonCashM: number;
  let commercialDeficitDeductedFromCarryM = 0;
  let totalCashAfterM: number;

  if (safeCommercialM >= 0) {
    netOffseasonCashM = Math.max(0, rawNet);
    totalCashAfterM = Math.min(
      OFFSEASON_CASH_CARRY_CAP_M,
      safeCarryBefore + netOffseasonCashM,
    );
  } else {
    // Commercial loss genuinely deducts from operating surplus first, then carry-over (floored at €0M, no negative bankruptcy)
    const baseOperatingSurplus = Math.max(0, operatingBeforeCommercial);
    const afterCommercial = baseOperatingSurplus + safeCommercialM;
    if (afterCommercial >= 0) {
      netOffseasonCashM = afterCommercial;
      totalCashAfterM = Math.min(
        OFFSEASON_CASH_CARRY_CAP_M,
        safeCarryBefore + netOffseasonCashM,
      );
    } else {
      netOffseasonCashM = 0;
      const uncoveredLoss = Math.abs(afterCommercial);
      commercialDeficitDeductedFromCarryM = Math.min(safeCarryBefore, uncoveredLoss);
      totalCashAfterM = Math.max(
        0,
        Math.min(OFFSEASON_CASH_CARRY_CAP_M, safeCarryBefore - uncoveredLoss),
      );
    }
  }

  return {
    leagueRank,
    leaguePrizeM,
    cupPrizeM,
    uclPrizeM,
    uclLeaguePhaseBonusM,
    uclKnockoutPrizeM,
    totalPrizeM,
    matchdayRevenueM: safeMatchdayM,
    ...(matchdayBreakdown ? { matchdayBreakdown } : {}),
    commercialRevenueM: safeCommercialM,
    ...(commercialDecisionLogs && commercialDecisionLogs.length > 0
      ? { commercialDecisionLogs }
      : {}),
    ...(commercialDeficitDeductedFromCarryM > 0
      ? { commercialDeficitDeductedFromCarryM }
      : {}),
    rawSquadUpkeepM,
    awakeningUpkeepDiscountM,
    ...(homegrownUpkeepSavedM > 0 ? { homegrownUpkeepSavedM } : {}),
    finalSquadUpkeepM,
    netOffseasonCashM,
    carryOverCashBeforeM: safeCarryBefore,
    totalCashAfterM,
    wasDeficit,
  };
}

/** v12.64.0: renewal share of market value, piecewise-linear through the old step anchors (82 → 0.48 … 90 → 0.90). */
const RENEWAL_RATIO_ANCHORS: readonly (readonly [number, number])[] = [
  [82, 0.48],
  [83.5, 0.52],
  [85.5, 0.6],
  [87.5, 0.72],
  [89, 0.82],
  [90, 0.9],
];
export function getActiveRenewalRatio(ovr: number): number {
  const first = RENEWAL_RATIO_ANCHORS[0];
  const last = RENEWAL_RATIO_ANCHORS[RENEWAL_RATIO_ANCHORS.length - 1];
  if (!(ovr > first[0])) return first[1];
  if (ovr >= last[0]) return last[1];
  for (let i = 1; i < RENEWAL_RATIO_ANCHORS.length; i += 1) {
    const [x1, y1] = RENEWAL_RATIO_ANCHORS[i];
    if (ovr <= x1) {
      const [x0, y0] = RENEWAL_RATIO_ANCHORS[i - 1];
      return Math.round((y0 + ((ovr - x0) / (x1 - x0)) * (y1 - y0)) * 1000) / 1000;
    }
  }
  return last[1];
}

/** v12.64.0: Era Classic 1-season fee grows with OVR (89 → €78M, 92 → ~€92M, 95 → €105M) instead of 3 steps. */
export function getClassicRenewalCostM(ovr: number): number {
  return Math.round(Math.max(78, Math.min(110, 78 + (ovr - 89) * 4.5)));
}

/**
 * Computes 1-season special contract renewal fees for Era Classic players on the user's squad.
 */
export function buildClassicContractsList(
  squad: readonly (Player | null)[],
): OffseasonClassicContractItem[] {
  const items: OffseasonClassicContractItem[] = [];
  for (const p of squad) {
    if (!p || !p.isLegend) continue;
    const renewalCostM = getClassicRenewalCostM(p.ovr);
    items.push({
      player: p,
      renewalCostM,
      decision: 'pending',
    });
  }
  return items;
}

/**
 * Generates 1~2 lucrative cash bids from European AI big clubs for user's awakened / high-performing aces.
 * Never bids on Era Classics or the user's sole goalkeeper.
 */
/**
 * v12.80.0 — a player whose contract is up for renewal this summer can leave for nothing,
 * so clubs bidding for him knock part of his value off.
 * v12.81.0 — how much is each club's own call: a listing offer cuts 15~45% (1 in 10 ignores the contract),
 * a big club cuts 20~40% or, 1 in 4, splashes as if the contract ran on. The listing band shows the
 * typical cut (30%).
 */
export const EXPIRING_CONTRACT_SALE_DISCOUNT_PCT = 30;
export const EXPIRING_LISTING_DISCOUNT_RANGE_PCT: readonly [number, number] = [15, 45];
export const EXPIRING_LISTING_IGNORE_CHANCE = 0.1;
export const EXPIRING_BIG_CLUB_DISCOUNT_RANGE_PCT: readonly [number, number] = [20, 40];
export const EXPIRING_BIG_CLUB_SPLASH_CHANCE = 0.25;

export function applyExpiringContractSaleDiscountM(
  valueM: number,
  discountPct: number = EXPIRING_CONTRACT_SALE_DISCOUNT_PCT,
): number {
  return Math.max(2, Math.round(valueM * (1 - discountPct / 100)));
}

/** One club's cut for an expiring contract: 0 when it ignores the contract, else a whole % inside the range. */
export function rollExpiringContractDiscountPct(
  rng: () => number,
  range: readonly [number, number],
  ignoreChance: number,
): number {
  if (rng() < ignoreChance) return 0;
  return Math.round(range[0] + rng() * (range[1] - range[0]));
}

export function generateBigClubCashBids(params: {
  squad: readonly (Player | null)[];
  combinedStats: Record<string, PlayerSeasonStats>;
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  seededSummerHint?: SeededMegaOfferHint | null;
  /** v12.80.0: players whose contracts are up this summer (bids are cut by the expiring-contract discount) */
  expiringPlayerIds?: ReadonlySet<string>;
  /** v12.91.0: those the late-season news already named as running out of contract (their rumour gave no figure) */
  announcedExpiringIds?: ReadonlySet<string>;
  rng?: () => number;
}): OffseasonBigClubBid[] {
  const rng = params.rng ?? Math.random;
  const marketValueOf = (p: Player): number => computeResaleValuationM(p, 2).effectiveMarketValueM;
  // v12.81.0: each big club makes its own call on an expiring contract — a 20~40% cut, or 1 in 4 splashes anyway
  const rollBidBase = (
    p: Player,
  ): { baseM: number; tag: Pick<OffseasonBigClubBid, 'contractExpiringDiscountPct' | 'contractExpirySplash'> } => {
    const mv = marketValueOf(p);
    if (!params.expiringPlayerIds?.has(p.id)) return { baseM: mv, tag: {} };
    const pct = rollExpiringContractDiscountPct(
      rng,
      EXPIRING_BIG_CLUB_DISCOUNT_RANGE_PCT,
      EXPIRING_BIG_CLUB_SPLASH_CHANCE,
    );
    return pct === 0
      ? { baseM: mv, tag: { contractExpirySplash: true } }
      : { baseM: applyExpiringContractSaleDiscountM(mv, pct), tag: { contractExpiringDiscountPct: pct } };
  };
  const validPlayers = params.squad.filter((p): p is Player => p !== null);
  const gkCount = validPlayers.filter((p) => p.position === 'GK').length;

  // Candidate aces: active, non-retiring, OVR >= 84 or awakened or avgRating >= 7.2
  const candidates = validPlayers
    .filter((p) => {
      if (p.isLegend || p.isRetiringThisSeason) return false;
      if (p.position === 'GK' && gkCount <= 1) return false;
      const st = params.combinedStats[p.id];
      return (
        Boolean(p.awakening) ||
        p.ovr >= 85 ||
        (st && st.appearances >= 12 && st.avgRating >= 7.2)
      );
    })
    .sort((a, b) => {
      const aScore = a.ovr + (a.awakening ? 4 : 0) + (params.combinedStats[a.id]?.avgRating ?? 0);
      const bScore = b.ovr + (b.awakening ? 4 : 0) + (params.combinedStats[b.id]?.avgRating ?? 0);
      return bScore - aScore;
    });

  // Big-club buyer pool across all 5 leagues (avg strength >= 81)
  const buyers: Array<{ club: Club; leagueId: LeagueId }> = [];
  for (const c of params.userLeagueClubs) {
    if (!c.isUser && (c.att + c.mid + c.def) / 3 >= 80.5) {
      buyers.push({ club: c, leagueId: params.userLeagueId });
    }
  }
  for (const [lid, bg] of Object.entries(params.otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    for (const c of bg.clubs) {
      if ((c.att + c.mid + c.def) / 3 >= 80.5) {
        buyers.push({ club: c, leagueId: lid });
      }
    }
  }
  if (buyers.length === 0) return [];

  const bids: OffseasonBigClubBid[] = [];
  const usedBuyerIds = new Set<string>();
  const usedPlayerIds = new Set<string>();

  // Honor pre-seeded 33~37R summer rumor hint first for 100% rumor-to-bid alignment
  const seeded = params.seededSummerHint;
  if (seeded) {
    const seededPlayer = validPlayers.find(
      (p) =>
        p.id === seeded.targetPlayerId &&
        !p.isLegend &&
        !p.isRetiringThisSeason &&
        !(p.position === 'GK' && gkCount <= 1),
    );
    const findAllWorldClub = (
      clubId: string,
    ): { club: Club; leagueId: LeagueId } | undefined => {
      const inOwn = params.userLeagueClubs.find(
        (c) => c.id === clubId && c.id !== USER_CLUB_ID,
      );
      if (inOwn) return { club: inOwn, leagueId: params.userLeagueId };
      for (const [lid, other] of Object.entries(params.otherLeagues)) {
        if (!other) continue;
        const found = other.clubs.find(
          (c) => c.id === clubId && c.id !== USER_CLUB_ID,
        );
        if (found) return { club: found, leagueId: lid as LeagueId };
      }
      return undefined;
    };
    const seededBuyer =
      buyers.find((b) => b.club.id === seeded.buyingClubId) ??
      findAllWorldClub(seeded.buyingClubId);
    if (seededPlayer && seededBuyer) {
      usedBuyerIds.add(seededBuyer.club.id);
      usedPlayerIds.add(seededPlayer.id);
      const rolled = rollBidBase(seededPlayer);
      // v12.91.0: the rumour named a premium over the market value, so an expiring contract does not cut it.
      // Only a player already announced as running out of contract (no figure in the news) is discounted.
      const { baseM, tag } =
        rolled.tag.contractExpiringDiscountPct && !params.announcedExpiringIds?.has(seededPlayer.id)
          ? { baseM: marketValueOf(seededPlayer), tag: { contractExpirySplash: true } }
          : rolled;
      const offerCashM = Math.max(
        25,
        Math.round(baseM * (1 + Math.max(15, seeded.premiumPct) / 100)),
      );
      bids.push({
        id: `bid-${seededBuyer.club.id}-${seededPlayer.id}`,
        player: seededPlayer,
        buyingClub: seededBuyer.club,
        buyingLeagueId: seededBuyer.leagueId,
        offerCashM,
        marketValueM: marketValueOf(seededPlayer),
        pitch: `시즌 막판부터 ${josa(seededPlayer.name, '을/를')} 지켜본 ${josa(seededBuyer.club.name, '이/가')} €${offerCashM}M을 제안했습니다.`,
        status: 'pending',
        ...tag,
      });
    }
  }

  if (candidates.length === 0) return bids;

  const bidCount = candidates.length >= 2 && rng() < 0.72 ? 2 : 1;

  for (const target of candidates) {
    if (bids.length >= bidCount) break;
    if (usedPlayerIds.has(target.id)) continue;
    const availableBuyers = buyers.filter((b) => !usedBuyerIds.has(b.club.id));
    if (availableBuyers.length === 0) break;
    const picked = availableBuyers[Math.floor(rng() * availableBuyers.length)];
    usedBuyerIds.add(picked.club.id);
    usedPlayerIds.add(target.id);

    const { baseM, tag } = rollBidBase(target);
    const mult = 1.15 + rng() * 0.2; // 1.15x .. 1.35x cash offer
    const offerCashM = Math.max(25, Math.round(baseM * mult));
    const st = params.combinedStats[target.id];

    const pitch = tag.contractExpirySplash
      ? `${josa(picked.club.name, '이/가')} 계약 만료를 앞둔 ${target.name}에게 €${offerCashM}M을 제안했습니다.`
      : target.awakening
      ? `각성한 ${josa(target.name, '을/를')} 눈여겨본 ${josa(picked.club.name, '이/가')} €${offerCashM}M을 불렀습니다.`
      : st && st.avgRating >= 7.25
        ? `지난 시즌 평점 ${st.avgRating.toFixed(2)}. ${josa(picked.club.name, '이/가')} ${target.name} 몸값으로 €${offerCashM}M을 적어 냈습니다.`
        : `바로 뛸 선수를 찾던 ${josa(picked.club.name, '이/가')} ${target.name}에게 €${offerCashM}M을 제안했습니다.`;

    bids.push({
      id: `bid-${picked.club.id}-${target.id}`,
      player: target,
      buyingClub: picked.club,
      buyingLeagueId: picked.leagueId,
      offerCashM,
      marketValueM: marketValueOf(target),
      pitch,
      status: 'pending',
      ...tag,
    });
  }

  return bids;
}

/** The bid sentence with the price now on the table (a price talk can move it after the bid was written). */
export function summerBidPitch(bid: Pick<OffseasonBigClubBid, 'pitch' | 'offerCashM'>): string {
  return bid.pitch.replace('몸값 그대로 ', '').replace(/€\d+M/, `€${bid.offerCashM}M`);
}

/** How far a bid sits from the market value, e.g. "34% 높음"; empty when they match. */
export function bidVsMarketLabel(bid: Pick<OffseasonBigClubBid, 'offerCashM' | 'marketValueM'>): string {
  if (bid.marketValueM <= 0) return '';
  const pct = Math.round((bid.offerCashM / bid.marketValueM - 1) * 100);
  return pct === 0 ? '' : `${Math.abs(pct)}% ${pct > 0 ? '높음' : '낮음'}`;
}

/** The ordinary gate: the ticket total minus every line shown beside it, so the lines add up to the total. */
export function shownBaseGateM(md: MatchdayRevenueBreakdown): number {
  return (
    md.totalMatchdayRevenueM -
    md.bigMatchBonusM -
    md.attackEntertainmentBonusM -
    md.starPowerBonusM -
    md.commercialTicketDeltaM -
    md.squadIdentityPenaltyM
  );
}

/** The upkeep before any discount, so the discount lines under it add up to the final amount. */
export function grossSquadUpkeepM(
  finance: Pick<
    OffseasonFinanceSummary,
    'finalSquadUpkeepM' | 'awakeningUpkeepDiscountM' | 'homegrownUpkeepSavedM' | 'upkeepSupportM'
  >,
): number {
  return (
    finance.finalSquadUpkeepM +
    finance.awakeningUpkeepDiscountM +
    (finance.homegrownUpkeepSavedM ?? 0) +
    (finance.upkeepSupportM ?? 0)
  );
}

const LEAGUE_KOREAN_SHORT: Record<LeagueId, string> = {
  epl: '프리미어리그',
  laliga: '라리가',
  seriea: '세리에 A',
  bundesliga: '분데스리가',
  ligue1: '리그 1',
};

/**
 * Estimates market valuation, expected cash sale band, and buyer interest tier
 * when the user proactively lists a squad player for sale during Offseason Step 2.
 */
export function estimateOffseasonListingValuation(
  player: Player,
  stats?: PlayerSeasonStats | null,
  currentSeasonNumber = 2,
  contractExpiring = false,
): OffseasonListingValuation {
  const age = getPlayerAge(player);
  const resaleVal = computeResaleValuationM(player, currentSeasonNumber);
  const marketValueM = resaleVal.effectiveMarketValueM;
  // v12.80.0 buyers know a player whose contract is up can walk for free, so they pay less for him:
  //   the band is priced off the typical cut (each offer then rolls its own, v12.81.0)
  const bandBaseM = contractExpiring
    ? applyExpiringContractSaleDiscountM(marketValueM)
    : marketValueM;

  // Demand & pricing adjustment by OVR, age, awakening, and recent form
  let demandScore = (player.ovr - 74) * 3.4;
  if (age <= 24) demandScore += 14;
  else if (age <= 28) demandScore += 8;
  else if (age >= 34) demandScore -= 24;
  else if (age >= 31) demandScore -= 12;

  if (player.awakening) demandScore += 14;
  if (stats && stats.appearances >= 12) {
    if (stats.avgRating >= 7.3) demandScore += 12;
    else if (stats.avgRating >= 7.0) demandScore += 5;
    else if (stats.avgRating < 6.4) demandScore -= 8;
  }
  if (player.isLegend) demandScore -= 10;

  const offerChancePct = Math.round(clamp(46 + demandScore * 0.72, 34, 92));
  const demandTier: OffseasonListingValuation['demandTier'] =
    offerChancePct >= 78 ? 'high' : offerChancePct >= 58 ? 'medium' : 'low';
  const demandLabel =
    demandTier === 'high'
      ? '높음'
      : demandTier === 'medium'
        ? '보통'
        : '낮음';

  const minMult = demandTier === 'high' ? 0.92 : demandTier === 'medium' ? 0.82 : 0.72;
  const maxMult = demandTier === 'high' ? 1.24 : demandTier === 'medium' ? 1.12 : 0.98;
  const expectedMinM = Math.max(3, Math.round(bandBaseM * minMult));
  const expectedMaxM = Math.max(expectedMinM + 2, Math.round(bandBaseM * maxMult));

  return {
    marketValueM,
    expectedMinM,
    expectedMaxM,
    demandTier,
    demandLabel,
    offerChancePct,
    ...(contractExpiring ? { contractExpiringDiscountPct: EXPIRING_CONTRACT_SALE_DISCOUNT_PCT } : {}),
    ...(resaleVal.depreciationPct > 0
      ? {
          depreciationPct: resaleVal.depreciationPct,
          depreciationReason: resaleVal.depreciationReason,
        }
      : {}),
  };
}

/**
 * Generates 0 to 3 cash-only offers from realistic Big-5 European clubs when
 * a user lists a player for sale during Offseason Step 2.
 * Can genuinely return an empty array (`[]`) when no club steps forward.
 */
export function generateOffseasonListingCashOffers(params: {
  player: Player;
  combinedStats: Record<string, PlayerSeasonStats>;
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  currentSeasonNumber?: number;
  /** v12.80.0: the player's contract is up this summer (offers carry the expiring-contract discount) */
  contractExpiring?: boolean;
  rng?: () => number;
}): OffseasonListingOffer[] {
  const {
    player,
    combinedStats,
    userLeagueId,
    userLeagueClubs,
    otherLeagues,
    currentSeasonNumber = 2,
    contractExpiring = false,
  } = params;
  const rng = params.rng ?? Math.random;

  if (player.isRetiringThisSeason) return [];

  const stats = combinedStats[player.id];
  const val = estimateOffseasonListingValuation(player, stats, currentSeasonNumber, contractExpiring);
  // v12.81.0: offers start from the full band; an expiring contract then takes each club's own cut
  const priceBand = contractExpiring
    ? estimateOffseasonListingValuation(player, stats, currentSeasonNumber, false)
    : val;

  // Genuine possibility of zero incoming offers!
  if (rng() * 100 > val.offerChancePct) {
    return [];
  }

  // Gather realistic buyer clubs across all 5 leagues matching the player's tier
  const allClubs: Array<{ club: Club; leagueId: LeagueId; strength: number }> = [];
  for (const c of userLeagueClubs) {
    if (!c.isUser) {
      allClubs.push({
        club: c,
        leagueId: userLeagueId,
        strength: (c.att + c.mid + c.def) / 3,
      });
    }
  }
  for (const [lid, bg] of Object.entries(otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    for (const c of bg.clubs) {
      allClubs.push({
        club: c,
        leagueId: lid,
        strength: (c.att + c.mid + c.def) / 3,
      });
    }
  }
  if (allClubs.length === 0) return [];

  // Match club tier to player OVR so OVR 87+ draws contenders & OVR 75..81 draws mid/upper-mid clubs
  const minBuyerStr =
    player.ovr >= 88 ? 81.5 : player.ovr >= 84 ? 79.0 : player.ovr >= 79 ? 75.5 : 70.0;
  const maxBuyerStr =
    player.ovr >= 83 ? 99 : player.ovr >= 78 ? 83.5 : 80.5;

  let eligibleBuyers = allClubs.filter(
    (entry) => entry.strength >= minBuyerStr && entry.strength <= maxBuyerStr,
  );
  if (eligibleBuyers.length < 3) {
    eligibleBuyers = allClubs;
  }

  // Decide how many clubs submit a formal cash bid (1..3)
  const rollCount = rng();
  const desiredCount =
    val.demandTier === 'high'
      ? rollCount < 0.35
        ? 3
        : rollCount < 0.8
          ? 2
          : 1
      : val.demandTier === 'medium'
        ? rollCount < 0.15
          ? 3
          : rollCount < 0.58
            ? 2
            : 1
        : rollCount < 0.25
          ? 2
          : 1;

  const shuffled = [...eligibleBuyers].sort(() => rng() - 0.5);
  const picked = shuffled.slice(0, Math.min(desiredCount, shuffled.length));

  const offers: OffseasonListingOffer[] = picked.map((entry, idx) => {
    const spread = priceBand.expectedMaxM - priceBand.expectedMinM;
    const clubAmbitionBias = clamp((entry.strength - 78) / 10, -0.15, 0.22);
    const ratio = clamp(0.15 + rng() * 0.78 + clubAmbitionBias * 0.35, 0.0, 1.05);
    const expiryCutPct = contractExpiring
      ? rollExpiringContractDiscountPct(
          rng,
          EXPIRING_LISTING_DISCOUNT_RANGE_PCT,
          EXPIRING_LISTING_IGNORE_CHANCE,
        )
      : 0;
    const offerCashM = Math.max(
      3,
      Math.round((priceBand.expectedMinM + spread * ratio) * (1 - expiryCutPct / 100)),
    );
    const leagueLabel = LEAGUE_KOREAN_SHORT[entry.leagueId];
    const premiumPct = Math.round(((offerCashM - val.marketValueM) / Math.max(1, val.marketValueM)) * 100);

    const pitch =
      contractExpiring && expiryCutPct === 0
        ? `${josa(entry.club.name, '이/가')} 계약 만료는 신경 쓰지 않는다며 €${offerCashM}M을 불렀습니다.`
        : premiumPct >= 10
        ? `${josa(entry.club.name, '이/가')} 주전 자리를 약속하며 시장가보다 ${premiumPct}% 높은 금액을 불렀습니다.`
        : entry.strength >= 82
          ? `${josa(entry.club.name, '이/가')} €${offerCashM}M을 전액 현금으로 내겠다고 합니다.`
          : `${josa(entry.club.name, '이/가')} ${player.name} 몸값으로 €${offerCashM}M을 적어 냈습니다.`;

    return {
      id: `list-offer-${entry.club.id}-${player.id}-${idx}`,
      player,
      buyingClub: entry.club,
      buyingLeagueId: entry.leagueId,
      leagueLabel,
      offerCashM,
      marketValueM: val.marketValueM,
      pitch,
      ...(contractExpiring
        ? expiryCutPct > 0
          ? { contractExpiringDiscountPct: expiryCutPct }
          : { contractExpiryIgnored: true }
        : {}),
      ...(val.depreciationPct
        ? {
            depreciationPct: val.depreciationPct,
            depreciationReason: val.depreciationReason,
          }
        : {}),
    };
  });

  // Sort highest cash offer first
  offers.sort((a, b) => b.offerCashM - a.offerCashM);
  return offers;
}

const YOUTH_NAMES_BY_LEAGUE: Record<
  LeagueId,
  { nationality: string; code: string; names: string[] }
> = {
  epl: {
    nationality: '잉글랜드',
    code: 'GB',
    names: [
      '리암 오코너',
      '제이든 브룩스',
      '칼럼 하퍼',
      '노아 깁슨',
      '해리슨 웰스',
      '올리버 덴턴',
      '에단 클라크',
      '테오 마셜',
      '조쉬 애쉬튼',
    ],
  },
  laliga: {
    nationality: '스페인',
    code: 'ES',
    names: [
      '마르크 솔레르',
      '이케르 나바로',
      '파블로 멘데스',
      '알바로 로메로',
      '다니엘 세라노',
      '우나이 오르티스',
      '가엘 비달',
      '로만 프리에토',
      '루카스 바르가스',
    ],
  },
  seriea: {
    nationality: '이탈리아',
    code: 'IT',
    names: [
      '마테오 벨리니',
      '로렌초 리치',
      '필리포 산토로',
      '알레산드로 콘티',
      '다비데 모레티',
      '니콜로 페리',
      '자코모 갈리',
      '토마소 브루노',
      '시모네 롬바르디',
    ],
  },
  bundesliga: {
    nationality: '독일',
    code: 'DE',
    names: [
      '루카스 베버',
      '막시밀리안 바우어',
      '요나스 슐츠',
      '레온 하르트만',
      '노아 크루거',
      '핀 호프만',
      '야닉 브라운',
      '토비아스 크라우제',
      '모리츠 리히터',
    ],
  },
  ligue1: {
    nationality: '프랑스',
    code: 'FR',
    names: [
      '엔조 로랑',
      '테오 뒤발',
      '마티스 르페브르',
      '루카스 가르니에',
      '노아 모렐',
      '킬리안 베르트랑',
      '라파엘 마르샹',
      '에단 시몽',
      '줄리앙 슈발리에',
    ],
  },
};

// v11.5: 윙백(LWB/RWB)·측면 미드필더(LM/RM)도 유스에서 배출 (DF의 2/6, MF의 2/5 비중)
const POS_SUBPOS_MAP: Record<Position, SubPosition[]> = {
  GK: ['GK'],
  DF: ['CB', 'CB', 'LB', 'RB', 'LWB', 'RWB'],
  MF: ['CM', 'CDM', 'CAM', 'LM', 'RM'],
  FW: ['ST', 'LW', 'RW'],
};

const YOUTH_WIDE_SECONDARY: Partial<Record<SubPosition, SubPosition>> = {
  LWB: 'LB',
  RWB: 'RB',
  LM: 'LW',
  RM: 'RW',
};

const POS_PLAYSTYLES: Record<Position, PlaystyleId[]> = {
  GK: ['shot_stopper', 'sweeper_keeper'],
  DF: ['ball_playing_cb', 'stopper_cb', 'attacking_wingback'],
  MF: ['box_to_box', 'deep_playmaker', 'playmaker_10', 'ball_winner'],
  FW: ['complete_forward', 'line_breaker', 'poacher', 'inverted_winger', 'classic_winger'],
};

function rollYouthTier(rng: () => number): {
  tier: YouthProspectTier;
  tierLabel: string;
  ovr: number;
  potentialCap: number;
} {
  const r = rng();
  // Bell-curve wide spectrum: 60s ("raw/flop") up to early 80s ("generational prodigy"), extremes are rare!
  if (r < 0.12) {
    // 12% Raw / Unpolished (66..69) — occasionally hides high potential!
    const ovr = 66 + Math.floor(rng() * 4);
    const hiddenGem = rng() < 0.25;
    const potentialCap = hiddenGem ? 83 + Math.floor(rng() * 4) : 77 + Math.floor(rng() * 5);
    return {
      tier: 'raw',
      tierLabel: hiddenGem ? '거친 원석 (숨은 잠재력)' : '덜 다듬은 유망주',
      ovr,
      potentialCap,
    };
  }
  if (r < 0.44) {
    // 32% Academy Rotation (70..73)
    const ovr = 70 + Math.floor(rng() * 4);
    const potentialCap = 81 + Math.floor(rng() * 6);
    return {
      tier: 'rotation',
      tierLabel: '로테이션 유망주',
      ovr,
      potentialCap,
    };
  }
  if (r < 0.82) {
    // 38% 1st-Team Prospect (74..77)
    const ovr = 74 + Math.floor(rng() * 4);
    const potentialCap = 85 + Math.floor(rng() * 5);
    return {
      tier: 'prospect',
      tierLabel: '1군에서 키울 유망주',
      ovr,
      potentialCap,
    };
  }
  if (r < 0.95) {
    // 13% Elite Wonderkid (78..79)
    const ovr = 78 + Math.floor(rng() * 2);
    const potentialCap = 88 + Math.floor(rng() * 4);
    return {
      tier: 'elite',
      tierLabel: '특급 유망주',
      ovr,
      potentialCap,
    };
  }
  // 5% Generational Prodigy (80..82) — Lamine Yamal / Max Dowman caliber!
  const ovr = 80 + Math.floor(rng() * 3);
  const potentialCap = 90 + Math.floor(rng() * 4);
  return {
    tier: 'generational',
    tierLabel: '한 세대에 한 번 나올 재능',
    ovr,
    potentialCap,
  };
}

/**
 * Generates 3 Youth Academy call-up candidates (age 17..18, wide OVR 66..82 spectrum).
 * Slot 1 addresses team vacancy/weakest position (guarantees GK if squad has 0 GKs),
 * Slot 2 matches the user's Manager Trait style, Slot 3 is a fresh wildcard.
 */
export function generateYouthAcademyCandidates(params: {
  leagueId: LeagueId;
  userClubName: string;
  squad: readonly (Player | null)[];
  managerTraitId: ManagerTraitId | null;
  seasonNumber: 2 | 3;
  rng?: () => number;
}): YouthAcademyCandidate[] {
  const rng = params.rng ?? Math.random;
  const valid = params.squad.filter((p): p is Player => p !== null);
  const posCounts: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const p of valid) posCounts[p.position] += 1;

  // Determine most needed position
  let needPos: Position = 'MF';
  if (posCounts.GK < 1) needPos = 'GK';
  else if (posCounts.DF < 5) needPos = 'DF';
  else if (posCounts.MF < 4) needPos = 'MF';
  else if (posCounts.FW < 4) needPos = 'FW';
  else {
    const ordered: Position[] = ['DF', 'MF', 'FW', 'GK'];
    ordered.sort((a, b) => posCounts[a] - posCounts[b]);
    needPos = ordered[0];
  }

  const locale = YOUTH_NAMES_BY_LEAGUE[params.leagueId] ?? YOUTH_NAMES_BY_LEAGUE.epl;
  const shuffledNames = [...locale.names].sort(() => rng() - 0.5);
  const trait = params.managerTraitId ? MANAGER_TRAITS[params.managerTraitId] : null;
  const preferredStyles = trait?.synergyPlaystyles ?? [];

  const slots: Array<{ pos: Position; forceManagerStyle: boolean; fillsNeed: boolean }> = [
    { pos: needPos, forceManagerStyle: false, fillsNeed: true },
    {
      pos: (['DF', 'MF', 'FW'] as Position[])[Math.floor(rng() * 3)],
      forceManagerStyle: preferredStyles.length > 0,
      fillsNeed: false,
    },
    {
      pos: (['GK', 'DF', 'MF', 'FW'] as Position[])[Math.floor(rng() * 4)],
      forceManagerStyle: false,
      fillsNeed: false,
    },
  ];

  return slots.map((slot, idx) => {
    const rolled = rollYouthTier(rng);
    const pos = slot.pos;
    const subChoices = POS_SUBPOS_MAP[pos];
    const mainSub = subChoices[Math.floor(rng() * subChoices.length)];
    const wideSecondary = YOUTH_WIDE_SECONDARY[mainSub];
    const secondary = wideSecondary
      ? [wideSecondary]
      : subChoices.filter((s) => s !== mainSub).slice(0, 1);

    let playstyles: PlaystyleId[] = [];
    const posStyles = POS_PLAYSTYLES[pos];
    if (slot.forceManagerStyle && preferredStyles.length > 0) {
      const matching = posStyles.filter((ps) => preferredStyles.includes(ps));
      if (matching.length > 0) {
        playstyles = [matching[Math.floor(rng() * matching.length)]];
      }
    }
    if (playstyles.length === 0) {
      playstyles = [posStyles[Math.floor(rng() * posStyles.length)]];
    }

    const ovr = rolled.ovr;
    const age = rng() < 0.5 ? 17 : 18;
    const basePlayer: Player = {
      id: `youth-s${params.seasonNumber}-${idx}-${Math.floor(rng() * 1e6)}`,
      name: shuffledNames[idx] ?? `아카데미 유망주 ${idx + 1}`,
      position: pos,
      mainPositions: [mainSub],
      secondaryPositions: secondary,
      ovr,
      age,
      potentialCap: rolled.potentialCap,
      isYouthAcademy: true,
      nationality: locale.nationality,
      nationalityCode: locale.code,
      leagueId: params.leagueId,
      club: params.userClubName,
      att: pos === 'FW' ? ovr + 1 : pos === 'MF' ? ovr - 2 : pos === 'DF' ? Math.max(45, ovr - 14) : 32,
      mid: pos === 'MF' ? ovr + 1 : pos === 'GK' ? 54 : ovr - 4,
      def: pos === 'DF' || pos === 'GK' ? ovr + 1 : pos === 'MF' ? ovr - 4 : Math.max(40, ovr - 22),
      stamina: clamp(74 + Math.floor(rng() * 13), 72, 88),
      playstyles,
      scoutNote: `${params.userClubName} 유스 아카데미 출신 · ${age}세`,
      isLegend: false,
      isGenerated: true,
    };
    const hydrated: Player = {
      ...basePlayer,
      attrs: getPlayerAttributes(basePlayer),
    };

    const fitsManager = evaluateManagerPlayerSynergy(
      hydrated,
      params.managerTraitId,
    ).isMatch;

    const scoutHeadline =
      rolled.tier === 'generational'
        ? `${age}세에 벌써 1군에서 뛸 수 있는 재능`
        : rolled.tier === 'elite'
          ? `유스 팀의 에이스, ${age}세 · 집중 육성하면 크게 자랄 만함`
          : rolled.tier === 'prospect'
            ? `모난 데 없는 ${age}세 · 로테이션으로 뛰며 키우기 좋음`
            : rolled.tier === 'rotation'
              ? `기본기가 좋은 ${age}세 · 우선 백업으로 쓸 만함`
              : `아직 거친 ${age}세 · 몇 시즌은 기다려야 함`;

    return {
      player: hydrated,
      tier: rolled.tier,
      tierLabel: rolled.tierLabel,
      scoutHeadline,
      fitsManager,
      fillsTeamNeed: slot.fillsNeed || pos === needPos,
    };
  });
}

/**
 * Generates a free low-OVR (73..75) emergency club backup / FA fill player
 * to guarantee zero softlocks when squad < 16 or GK === 0 at the end of Offseason Step 4.
 */
export function generateEmergencyBackupPlayer(params: {
  leagueId: LeagueId;
  userClubName: string;
  squad: readonly (Player | null)[];
  index: number;
  rng?: () => number;
}): Player {
  const rng = params.rng ?? Math.random;
  const valid = params.squad.filter((p): p is Player => p !== null);
  const hasGk = valid.some((p) => p.position === 'GK');
  const pos: Position = !hasGk
    ? 'GK'
    : valid.filter((p) => p.position === 'DF').length < 5
      ? 'DF'
      : valid.filter((p) => p.position === 'MF').length < 4
        ? 'MF'
        : 'FW';

  const ovr = 73 + Math.floor(rng() * 3); // 73..75 (clear downgrade risk!)
  const locale = YOUTH_NAMES_BY_LEAGUE[params.leagueId] ?? YOUTH_NAMES_BY_LEAGUE.epl;
  const sub = POS_SUBPOS_MAP[pos][0];
  const style = POS_PLAYSTYLES[pos][0];
  const takenNames = new Set(valid.map((p) => p.name));
  const names = locale.names;
  const rotated = names.map((_, i) => names[(params.index + i) % names.length]);
  const name = rotated.find((n) => !takenNames.has(n)) ?? rotated[0];

  const base: Player = {
    id: `fa-emergency-${Date.now()}-${params.index}-${Math.floor(rng() * 1e5)}`,
    name,
    position: pos,
    mainPositions: [sub],
    secondaryPositions: [],
    ovr,
    age: 26 + Math.floor(rng() * 5),
    potentialCap: ovr,
    nationality: locale.nationality,
    nationalityCode: locale.code,
    leagueId: params.leagueId,
    club: params.userClubName,
    att: pos === 'FW' ? ovr : pos === 'MF' ? ovr - 3 : 48,
    mid: pos === 'MF' ? ovr : pos === 'GK' ? 52 : ovr - 5,
    def: pos === 'DF' || pos === 'GK' ? ovr : pos === 'MF' ? ovr - 4 : 44,
    stamina: 76,
    playstyles: [style],
    scoutNote: '인원이 모자라 급히 데려온 FA 백업',
    isLegend: false,
    isGenerated: true,
  };
  return { ...base, attrs: getPlayerAttributes(base) };
}

/**
 * Accumulates strictly our user-club stint stats (`projectStatsMapForClub(..., USER_CLUB_ID)`)
 * into the 3-season Dynasty Career Stats map for computing the 3-Season Dynasty Best XI.
 */
export function accumulateDynastyUserClubStats(params: {
  existing: Record<string, DynastyCareerPlayerStats>;
  combinedSeasonStats: Record<string, PlayerSeasonStats>;
  currentSquad: readonly (Player | null)[];
}): Record<string, DynastyCareerPlayerStats> {
  const userClubOnly = projectStatsMapForClub(params.combinedSeasonStats, USER_CLUB_ID);
  const squadById = new Map<string, Player>();
  for (const p of params.currentSquad) {
    if (p) squadById.set(p.id, p);
  }

  const next: Record<string, DynastyCareerPlayerStats> = { ...params.existing };

  for (const st of Object.values(userClubOnly)) {
    if (st.appearances <= 0) continue;
    const prev = next[st.playerId];
    const livePlayer = squadById.get(st.playerId);
    const appearances = (prev?.appearances ?? 0) + st.appearances;
    const ratingSum = (prev?.ratingSum ?? 0) + st.ratingSum;

    next[st.playerId] = {
      playerId: st.playerId,
      playerName: st.playerName,
      position: st.position,
      mainPositions: livePlayer?.mainPositions ?? st.mainPositions,
      latestOvr: livePlayer?.ovr ?? Math.max(prev?.latestOvr ?? 0, st.ovr),
      isLegend: st.isLegend,
      ...(st.classicEra ? { classicEra: st.classicEra } : {}),
      ...(livePlayer?.isYouthAcademy || prev?.isYouthAcademy ? { isYouthAcademy: true } : {}),
      seasonsPlayed: (prev?.seasonsPlayed ?? 0) + 1,
      appearances,
      starts: (prev?.starts ?? 0) + st.starts,
      goals: (prev?.goals ?? 0) + st.goals,
      assists: (prev?.assists ?? 0) + st.assists,
      cleanSheets: (prev?.cleanSheets ?? 0) + st.cleanSheets,
      momCount: (prev?.momCount ?? 0) + st.momCount,
      ratingSum,
      avgRating: appearances > 0 ? Math.round((ratingSum / appearances) * 100) / 100 : 0,
      ...(livePlayer?.awakening
        ? { awakenedOvrGain: livePlayer.awakening.ovrGain }
        : prev?.awakenedOvrGain
          ? { awakenedOvrGain: prev.awakenedOvrGain }
          : {}),
    };
  }

  return next;
}

/**
 * Selects the 3-Season Dynasty Best XI (4-3-3 layout) purely from accumulated user-club stint records.
 */
export function buildDynastyBestXi(
  cumulativeStats: Record<string, DynastyCareerPlayerStats>,
): DynastyBestXiSlot[] {
  const slots = FORMATIONS['4-3-3'].slots;
  const pool = Object.values(cumulativeStats).filter((s) => s.appearances >= 5);
  if (pool.length === 0) return [];

  const scorePlayer = (s: DynastyCareerPlayerStats) =>
    s.avgRating * 14 +
    s.appearances * 0.45 +
    s.goals * 0.9 +
    s.assists * 0.75 +
    s.cleanSheets * 0.65 +
    s.momCount * 2.2 +
    s.seasonsPlayed * 5;

  const used = new Set<string>();
  const result: DynastyBestXiSlot[] = [];

  for (const slot of slots) {
    const exactMatch = pool
      .filter((p) => !used.has(p.playerId) && p.mainPositions.includes(slot.subPosition))
      .sort((a, b) => scorePlayer(b) - scorePlayer(a));
    const posMatch = pool
      .filter((p) => !used.has(p.playerId) && p.position === slot.position)
      .sort((a, b) => scorePlayer(b) - scorePlayer(a));
    const anyMatch = pool
      .filter((p) => !used.has(p.playerId))
      .sort((a, b) => scorePlayer(b) - scorePlayer(a));

    const pick = exactMatch[0] ?? posMatch[0] ?? anyMatch[0];
    if (!pick) continue;
    used.add(pick.playerId);
    result.push({
      slotIndex: slot.index,
      slotLabel: slot.subPosition,
      stats: pick,
    });
  }

  return result;
}

export function getDynastyGrade(totalScore: number): DynastyGrade {
  if (totalScore >= 28000) return 'S++';
  if (totalScore >= 24000) return 'S+';
  if (totalScore >= 20000) return 'S';
  if (totalScore >= 16500) return 'A+';
  if (totalScore >= 13000) return 'A';
  if (totalScore >= 10000) return 'B+';
  if (totalScore >= 7500) return 'B';
  return 'C';
}

/**
 * Computes the official 3-Season Dynasty Total Score & continuity breakdown.
 */
export function computeDynastyScore(params: {
  snapshots: readonly DynastySeasonSnapshot[];
  awakenedCount: number;
  youthAwakenedCount: number;
}): DynastyScoreBreakdown {
  const s1 = params.snapshots[0]?.seasonScore?.totalScore ?? 0;
  const s2 = params.snapshots[1]?.seasonScore?.totalScore ?? 0;
  const s3 = params.snapshots[2]?.seasonScore?.totalScore ?? 0;
  const seasonsTotal = Math.round(s1 + s2 + s3);

  const bonusDetails: string[] = [];

  // Consecutive League Titles
  const lFlags = params.snapshots.map((s) => s.isLeagueChampion);
  const maxLeagueStreak = computeMaxStreak(lFlags);
  let leagueStreakBonus = 0;
  if (maxLeagueStreak >= 3) {
    leagueStreakBonus = 2000;
    bonusDetails.push('리그 3년 연속 우승 +2,000');
  } else if (maxLeagueStreak === 2) {
    leagueStreakBonus = 800;
    bonusDetails.push('리그 2년 연속 우승 +800');
  }

  // Consecutive UCL Titles
  const uFlags = params.snapshots.map((s) => s.uclWon);
  const maxUclStreak = computeMaxStreak(uFlags);
  let uclStreakBonus = 0;
  if (maxUclStreak >= 3) {
    uclStreakBonus = 2800;
    bonusDetails.push('챔피언스리그 3년 연속 우승 +2,800');
  } else if (maxUclStreak === 2) {
    uclStreakBonus = 1200;
    bonusDetails.push('챔피언스리그 2년 연속 우승 +1,200');
  }

  // Consecutive Trebles
  const tFlags = params.snapshots.map((s) => s.isTreble);
  const maxTrebleStreak = computeMaxStreak(tFlags);
  let trebleStreakBonus = 0;
  if (maxTrebleStreak >= 3) {
    trebleStreakBonus = 2500;
    bonusDetails.push('3년 연속 트레블 +2,500');
  } else if (maxTrebleStreak === 2) {
    trebleStreakBonus = 1200;
    bonusDetails.push('2년 연속 트레블 +1,200');
  }

  // Cumulative Trophy Count (+180 per trophy, max 9)
  const totalTrophies = params.snapshots.reduce(
    (sum, s) =>
      sum + (s.isLeagueChampion ? 1 : 0) + (s.cupWon ? 1 : 0) + (s.uclWon ? 1 : 0),
    0,
  );
  const trophiesBonus = Math.min(1620, totalTrophies * 180);
  if (trophiesBonus > 0) {
    bonusDetails.push(`3시즌 트로피 ${totalTrophies}개 +${trophiesBonus.toLocaleString()}`);
  }

  // Development & Awakening Bonus (cap +1,200)
  const developmentBonus = Math.min(
    1200,
    Math.max(0, params.awakenedCount) * 220 + Math.max(0, params.youthAwakenedCount) * 180,
  );
  if (developmentBonus > 0) {
    bonusDetails.push(
      `각성 ${params.awakenedCount}명${params.youthAwakenedCount > 0 ? ` (유스 ${params.youthAwakenedCount}명)` : ''} +${developmentBonus.toLocaleString()}`,
    );
  }

  const totalScore =
    seasonsTotal +
    leagueStreakBonus +
    uclStreakBonus +
    trebleStreakBonus +
    trophiesBonus +
    developmentBonus;

  return {
    season1Score: Math.round(s1),
    season2Score: Math.round(s2),
    season3Score: Math.round(s3),
    seasonsTotal,
    leagueStreakBonus,
    uclStreakBonus,
    trebleStreakBonus,
    trophiesBonus,
    developmentBonus,
    bonusDetails,
    totalScore,
    grade: getDynastyGrade(totalScore),
  };
}

function computeMaxStreak(flags: boolean[]): number {
  let max = 0;
  let cur = 0;
  for (const f of flags) {
    if (f) {
      cur += 1;
      if (cur > max) max = cur;
    } else {
      cur = 0;
    }
  }
  return max;
}

// =============================================================================
// v11.2.0 EXPIRING CONTRACTS (RENEWAL / FA DEPARTURE), BOSMAN FA & BUYOUT SALE
// =============================================================================

/**
 * Computes active player contract renewal fee with a steep progressive superstar curve (v12.12.0):
 * - OVR <= 82: 48% MV | 83..84: 52% | 85..86: 60% | 87..88: 72% | 89: 82% | 90+: 90%
 * - Homegrown Youth OVR <= 84: 100% exempt (€0)
 * - Homegrown Youth OVR >= 85: exact 50% Homegrown Elite Discount (vs equivalent regular star)
 * - Loyalty Discount (-30%): applied to non-youth players directly awakened by the user.
 * - Unhappy Backup Surcharge (+20%): applied to OVR 81+ players dissatisfied with low playing time.
 */
export function computeActiveRenewalCostM(params: {
  player: Player;
  loyaltyDiscountPct?: number;
  surchargePct?: number;
}): { baseMarketValueM: number; renewalCostM: number } {
  const { player, loyaltyDiscountPct = 0, surchargePct = 0 } = params;
  const mv = computePlayerMarketValueM(player);
  if (player.isLegend) {
    return { baseMarketValueM: mv, renewalCostM: getClassicRenewalCostM(player.ovr) };
  }

  const isHomegrown = Boolean(player.isHomegrownYouth || player.isYouthAcademy);
  if (isHomegrown && player.ovr <= HOMEGROWN_FREE_UPKEEP_MAX_OVR) {
    return { baseMarketValueM: mv, renewalCostM: 0 };
  }

  // v12.64.0: continuous renewal ratio (was 82 / 83 / 85 / 87 / 89 / 90 steps) — same anchors, no cliffs
  const ratio = getActiveRenewalRatio(player.ovr);

  const baseRawCost = Math.max(12, Math.round(mv * ratio));
  if (isHomegrown) {
    // Worldclass Homegrown Youth (OVR 85+): exact 50% discount of equivalent regular superstar renewal cost
    const effectiveSurcharge = 1 + surchargePct / 100;
    const discounted = Math.round(
      baseRawCost * (1 - HOMEGROWN_ELITE_DISCOUNT_RATE) * effectiveSurcharge,
    );
    return {
      baseMarketValueM: mv,
      renewalCostM: Math.max(8, discounted),
    };
  }

  const mult = (1 - loyaltyDiscountPct / 100) * (1 + surchargePct / 100);
  const rawCost = Math.round(baseRawCost * mult);
  return {
    baseMarketValueM: mv,
    renewalCostM: Math.max(12, rawCost),
  };
}

/**
 * Builds the Offseason Step 2 Expiring Contracts list (3~5 active players + all Era Classics):
 * 1) Era Classics (60s~10s): all owned classics (1-season special contract).
 * 2) Mid-season immediate-impact signings (up to 2): signed in prior season, OVR >= 83 & age >= 22.
 * 3) Core Aces (1~2): highest OVR (86+) or individual award winner or awakened star
 *    (Homegrown Youth OVR 85+ receives 50% Homegrown Discount; awakened regular receives -30% loyalty).
 * 4) Unhappy Backup (OVR 81+, low appearances -> +20%) or Veteran Starter (31~33yo, OVR 82+).
 *
 * Strict Exemptions (NEVER asked to renew):
 * - Homegrown Youth at OVR <= 84 (100% exempt; at OVR 85+ they enter renewal with 50% Homegrown Discount)
 * - Non-homegrown Age <= 21 or OVR <= 80 active prospects
 * - Sole Goalkeeper on the squad (softlock prevention)
 * - Retiring veterans
 */
export function buildExpiringContractsList(params: {
  squad: readonly (Player | null)[];
  combinedStats: Record<string, PlayerSeasonStats>;
  youthGraduateIds?: readonly string[];
  prevSeasonSignedIds?: readonly string[];
  awardWinnerIds?: readonly string[];
  totalTeamMatches?: number;
  /** v12.91.0: announced in the news late in the season — they are on the list whatever the last rounds changed */
  announcedIds?: readonly string[];
}): OffseasonExpiringContractItem[] {
  const {
    announcedIds = [],
    squad,
    combinedStats,
    youthGraduateIds = [],
    prevSeasonSignedIds = [],
    awardWinnerIds = [],
    totalTeamMatches = 38,
  } = params;

  const valid = squad.filter((p): p is Player => p !== null);
  const gkCount = valid.filter((p) => p.position === 'GK').length;
  const youthSet = new Set(youthGraduateIds);
  const signedSet = new Set(prevSeasonSignedIds);
  const awardSet = new Set(awardWinnerIds);

  const items: OffseasonExpiringContractItem[] = [];
  const usedIds = new Set<string>();

  const isHomegrownPlayer = (p: Player): boolean =>
    Boolean(p.isHomegrownYouth || p.isYouthAcademy || youthSet.has(p.id));

  const isExempt = (p: Player): boolean => {
    if (p.position === 'GK' && gkCount <= 1) return true;
    if (p.isLegend) return false;
    if (p.isRetiringThisSeason || isPlayerRetiringLocked(p)) return true;
    if (isHomegrownPlayer(p)) {
      return p.ovr <= HOMEGROWN_FREE_UPKEEP_MAX_OVR;
    }
    const age = getPlayerAge(p);
    if (age <= 21 || p.ovr <= 80) return true;
    return false;
  };

  const pushItem = (
    p: Player,
    reasonType: ExpiringContractReasonType,
    reasonBadge: string,
    loyaltyDiscountPct = 0,
    surchargePct = 0,
  ) => {
    if (usedIds.has(p.id)) return;
    usedIds.add(p.id);
    const isHgElite = isHomegrownPlayer(p) && p.ovr > HOMEGROWN_FREE_UPKEEP_MAX_OVR;
    const effectiveLoyalty = isHgElite ? 50 : loyaltyDiscountPct;
    const effectiveBadge = isHgElite ? '유스 출신 간판 · 성골 우대 -50%' : reasonBadge;
    const { baseMarketValueM, renewalCostM } = computeActiveRenewalCostM({
      player: isHgElite && !p.isHomegrownYouth ? { ...p, isHomegrownYouth: true } : p,
      loyaltyDiscountPct: effectiveLoyalty,
      surchargePct,
    });
    items.push({
      player: p,
      reasonType,
      reasonBadge: effectiveBadge,
      loyaltyDiscountPct: effectiveLoyalty,
      surchargePct,
      baseMarketValueM,
      renewalCostM,
      decision: 'pending',
    });
  };

  // ① Era Classics (all owned classics, unless sole GK)
  for (const p of valid) {
    if (!p.isLegend) continue;
    if (p.position === 'GK' && gkCount <= 1) continue;
    pushItem(p, 'classic_special', `${p.classicEra ?? '클래식'} 특별 계약 만료`, 0, 0);
  }

  const eligibleActive = valid.filter((p) => !p.isLegend && !isExempt(p));
  let activeAdded = 0;
  const MAX_ACTIVE_EXPIRING = 5;

  // ② Mid-season immediate-impact signings (max 2): OVR 83+ & age 22+
  const midSignings = eligibleActive
    .filter((p) => signedSet.has(p.id) && p.ovr >= 83 && getPlayerAge(p) >= 22)
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 2);
  for (const p of midSignings) {
    if (activeAdded >= MAX_ACTIVE_EXPIRING) break;
    const loyalty = p.awakening ? 30 : 0;
    pushItem(
      p,
      'midseason_signing',
      loyalty > 0 ? '이적생 계약 만료 · 충성도 -30%' : '이적생 계약 만료',
      loyalty,
      0,
    );
    activeAdded += 1;
  }

  // ③ Core Aces (1~2): OVR 85+ Homegrown / OVR 86+ / award winner / awakened star
  const aceCandidates = eligibleActive
    .filter((p) => !usedIds.has(p.id))
    .filter(
      (p) =>
        p.ovr >= 86 ||
        (isHomegrownPlayer(p) && p.ovr > HOMEGROWN_FREE_UPKEEP_MAX_OVR) ||
        awardSet.has(p.id) ||
        Boolean(p.awakening),
    )
    .sort((a, b) => {
      const aScore =
        a.ovr * 2 +
        (awardSet.has(a.id) ? 10 : 0) +
        (a.awakening ? 5 : 0) +
        (combinedStats[a.id]?.avgRating ?? 0);
      const bScore =
        b.ovr * 2 +
        (awardSet.has(b.id) ? 10 : 0) +
        (b.awakening ? 5 : 0) +
        (combinedStats[b.id]?.avgRating ?? 0);
      return bScore - aScore;
    });
  const aceQuota = activeAdded >= 2 ? 1 : 2;
  for (const p of aceCandidates.slice(0, aceQuota)) {
    if (activeAdded >= MAX_ACTIVE_EXPIRING) break;
    const loyalty = p.awakening ? 30 : 0;
    const badge =
      loyalty > 0
        ? '각성 에이스 · 충성도 -30%'
        : awardSet.has(p.id)
          ? '개인상 수상 · 인상 요구'
          : '에이스 · 인상 요구';
    pushItem(p, 'core_ace', badge, loyalty, 0);
    activeAdded += 1;
  }

  // ④ Unhappy backup (OVR 81+, low playing time -> +20%) OR Veteran starter (31~33yo)
  const lowAppCutoff = Math.max(8, Math.round(totalTeamMatches * 0.42));
  const unhappyBackup = eligibleActive
    .filter((p) => !usedIds.has(p.id) && p.ovr >= 81)
    .filter((p) => {
      const st = combinedStats[p.id];
      return !st || st.appearances < lowAppCutoff || st.starts < Math.max(6, Math.round(totalTeamMatches * 0.3));
    })
    .sort((a, b) => b.ovr - a.ovr)[0];

  if (unhappyBackup && activeAdded < MAX_ACTIVE_EXPIRING) {
    pushItem(unhappyBackup, 'unhappy_backup', '출전 시간 부족', 0, 20);
    activeAdded += 1;
  } else {
    const vetStarter = eligibleActive
      .filter((p) => !usedIds.has(p.id) && p.ovr >= 82)
      .filter((p) => {
        const age = getPlayerAge(p);
        return age >= 31 && age <= 33;
      })
      .sort((a, b) => b.ovr - a.ovr)[0];
    if (vetStarter && activeAdded < MAX_ACTIVE_EXPIRING) {
      const loyalty = vetStarter.awakening ? 30 : 0;
      pushItem(
        vetStarter,
        'veteran_last_deal',
        loyalty > 0 ? '베테랑 계약 · 충성도 -30%' : '베테랑 · 마지막 큰 계약',
        loyalty,
        0,
      );
      activeAdded += 1;
    }
  }

  // Ensure at least 3 active expiring contracts whenever enough eligible players exist
  const TARGET_MIN_ACTIVE = 3;
  if (activeAdded < TARGET_MIN_ACTIVE) {
    const fillers = eligibleActive
      .filter((p) => !usedIds.has(p.id))
      .sort((a, b) => b.ovr - a.ovr);
    for (const p of fillers) {
      if (activeAdded >= TARGET_MIN_ACTIVE) break;
      const loyalty = p.awakening ? 30 : 0;
      pushItem(
        p,
        'core_ace',
        loyalty > 0 ? '재계약 협상 · 충성도 -30%' : '재계약 협상',
        loyalty,
        0,
      );
      activeAdded += 1;
    }
  }

  // v12.91.0: what the news said comes true. An announced player takes the place of the last one nobody was told about.
  const announced = new Set(announcedIds);
  for (const p of valid) {
    if (!announced.has(p.id) || usedIds.has(p.id) || p.isLegend) continue;
    if (p.position === 'GK' && gkCount <= 1) continue;
    if (p.isRetiringThisSeason || isPlayerRetiringLocked(p)) continue;
    if (isHomegrownPlayer(p) && p.ovr <= HOMEGROWN_FREE_UPKEEP_MAX_OVR) continue;
    const replaceIdx = items.findLastIndex(
      (it) => it.reasonType !== 'classic_special' && !announced.has(it.player.id),
    );
    if (replaceIdx !== -1) items.splice(replaceIdx, 1);
    else if (activeAdded >= MAX_ACTIVE_EXPIRING) break;
    else activeAdded += 1;
    const loyalty = p.awakening ? 30 : 0;
    pushItem(
      p,
      signedSet.has(p.id) ? 'midseason_signing' : 'core_ace',
      `${signedSet.has(p.id) ? '이적생 계약 만료' : p.ovr >= 86 ? '에이스 · 인상 요구' : '재계약 협상'}${loyalty > 0 ? ' · 충성도 -30%' : ''}`,
      loyalty,
      0,
    );
  }

  return items;
}

/** Everyone signed for cash, on trade or free during the season */
export function collectSeasonSignedIds(season: Pick<SeasonState, 'transferMarket'>): string[] {
  return Array.from(
    new Set([
      ...(season.transferMarket.history ?? []).map((h) => h.inPlayer.id),
      ...(season.transferMarket.tradeHistory ?? []).flatMap((t) => t.receivedPlayers.map((p) => p.id)),
    ]),
  );
}

/** The final ten rounds or so, when the papers start on expiring contracts */
export function isContractNewsRound(round: number, totalRounds: number): boolean {
  return round >= Math.max(24, totalRounds - 10);
}

/**
 * v12.91.0: settles, late in the season, whose contracts run out this summer. The news writes about these players
 * and the offseason opens with them. Only players who cannot drop off the list over the summer are named
 * (nobody near retirement, nobody a small OVR loss would exempt).
 */
export function settleExpiringContractIds(params: {
  season: Pick<SeasonState, 'transferMarket' | 'allPlayerStats' | 'totalRounds'>;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  youthGraduateIds?: readonly string[];
}): string[] {
  const { season, starters, bench, youthGraduateIds = [] } = params;
  const squad = [...starters, ...bench];
  return buildExpiringContractsList({
    squad,
    combinedStats: season.allPlayerStats ?? {},
    youthGraduateIds,
    prevSeasonSignedIds: collectSeasonSignedIds(season),
    totalTeamMatches: season.totalRounds,
  })
    .map((it) => it.player)
    .filter((p) => {
      if (p.isLegend) return true;
      if (p.isLoanedIn || getPlayerAge(p) > 32) return false;
      const isHomegrown = Boolean(p.isHomegrownYouth || p.isYouthAcademy || youthGraduateIds.includes(p.id));
      return p.ovr >= (isHomegrown ? HOMEGROWN_FREE_UPKEEP_MAX_OVR + 2 : 82);
    })
    .map((p) => p.id);
}

/**
 * Determines whether a destination club genuinely counts as a Rival Club for our club:
 * - Same league: true domestic powerhouse (strength >= 82.5) OR proven Top-3 title rival
 *   (rank <= 3 after at least 8 rounds played AND strength >= 80.5 — never mid/lower-table clubs).
 * - Other Big-5 league: elite European UCL superclub only (strength >= 84.0).
 */
export function isRivalClub(params: {
  club: Club;
  clubLeagueId: LeagueId;
  userLeagueId: LeagueId;
  userLeagueStandings?: StandingRow[];
}): boolean {
  const { club, clubLeagueId, userLeagueId, userLeagueStandings } = params;
  if (club.isUser) return false;
  const strength = (club.att + club.mid + club.def) / 3;
  if (clubLeagueId === userLeagueId) {
    if (strength >= 82.5) return true;
    if (userLeagueStandings && userLeagueStandings.length > 0) {
      const idx = userLeagueStandings.findIndex((r) => r.teamId === club.id);
      const row = idx !== -1 ? userLeagueStandings[idx] : undefined;
      if (idx !== -1 && idx < 3 && (row?.played ?? 0) >= 8 && strength >= 80.5) {
        return true;
      }
    }
    return false;
  }
  return strength >= 84.0;
}

/**
 * Checks whether a former user player moving to a rival club is genuinely dramatic enough
 * to warrant a SHOCK RIVAL MOVE headline (filters out low-impact squad/bench moves).
 */
export function isWorthyRivalBetrayal(params: {
  playerOvr: number;
  formerRecord: FormerUserPlayerRecord;
  transferKind: 'fa_departure' | 'direct_sale' | 'trade' | 'subsequent_rival_move';
}): boolean {
  const { playerOvr, formerRecord, transferKind } = params;
  const isHomegrownOrAwakened = Boolean(
    formerRecord.wasYouthGraduate || formerRecord.wasAwakenedByUser,
  );
  const hasMeaningfulStint =
    isHomegrownOrAwakened ||
    formerRecord.appearances >= 15 ||
    formerRecord.goals + formerRecord.assists >= 8 ||
    formerRecord.cleanSheets >= 8 ||
    (formerRecord.wonTrophyWithUser && formerRecord.appearances >= 10);

  if (!hasMeaningfulStint) return false;

  if (transferKind === 'trade') {
    // Voluntary trades only make shock betrayal headlines for genuine franchise stars
    const strongIconStint =
      isHomegrownOrAwakened ||
      formerRecord.appearances >= 18 ||
      formerRecord.goals + formerRecord.assists >= 12;
    if (!strongIconStint) return false;
    return isHomegrownOrAwakened ? playerOvr >= 84 : playerOvr >= 87;
  }

  return isHomegrownOrAwakened ? playerOvr >= 82 : playerOvr >= 85;
}

/**
 * Picks a realistic Big-5 rival / top European club needing the departed FA player's position.
 */
export function findFaDestinationClub(params: {
  player: Player;
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  userAiRosters: Record<string, Player[]>;
  userLeagueStandings: StandingRow[];
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  rng?: () => number;
}): { club: Club; leagueId: LeagueId; isRival: boolean } | null {
  const {
    player,
    userLeagueId,
    userLeagueClubs,
    userAiRosters,
    userLeagueStandings,
    otherLeagues,
    rng = Math.random,
  } = params;

  const candidates: Array<{
    club: Club;
    leagueId: LeagueId;
    score: number;
    isRival: boolean;
  }> = [];

  const evaluateClub = (club: Club, leagueId: LeagueId, roster: Player[]) => {
    if (club.isUser) return;
    const strength = (club.att + club.mid + club.def) / 3;
    if (strength < 78.5) return;
    const posPlayers = roster
      .filter((p) => p.position === player.position)
      .sort((a, b) => b.ovr - a.ovr);
    const bestAtPos = posPlayers[0]?.ovr ?? 75;
    const upgradeNeed = Math.max(-2, player.ovr - bestAtPos);
    const rival = isRivalClub({
      club,
      clubLeagueId: leagueId,
      userLeagueId,
      userLeagueStandings,
    });
    const sameLeagueBonus = leagueId === userLeagueId ? 3.0 : 0;
    const score =
      strength * 0.7 +
      upgradeNeed * 2.2 +
      (rival ? 2.5 : 0) +
      sameLeagueBonus +
      rng() * 5;
    candidates.push({ club, leagueId, score, isRival: rival });
  };

  for (const club of userLeagueClubs) {
    if (club.isUser) continue;
    evaluateClub(club, userLeagueId, userAiRosters[club.id] ?? []);
  }
  for (const [lid, bg] of Object.entries(otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    for (const club of bg.clubs) {
      evaluateClub(club, lid, bg.aiRosters?.[club.id] ?? []);
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const topSlice = candidates.slice(0, Math.min(4, candidates.length));
  const picked = topSlice[Math.floor(rng() * topSlice.length)];
  return { club: picked.club, leagueId: picked.leagueId, isRival: picked.isRival };
}

/**
 * Builds a persistent FormerUserPlayerRecord capturing the player's actual stint at our club.
 */
export function buildFormerUserPlayerRecord(params: {
  player: Player;
  departedSeason: DynastySeasonNumber;
  departureType: FormerUserPlayerRecord['departureType'];
  combinedStats?: Record<string, PlayerSeasonStats>;
  cumulativeStats?: Record<string, DynastyCareerPlayerStats>;
  wonTrophyWithUser?: boolean;
  youthGraduateIds?: readonly string[];
  initialDestinationClubName?: string;
}): FormerUserPlayerRecord {
  const {
    player,
    departedSeason,
    departureType,
    combinedStats,
    cumulativeStats,
    wonTrophyWithUser = false,
    youthGraduateIds = [],
    initialDestinationClubName,
  } = params;

  const cum = cumulativeStats?.[player.id];
  const st = combinedStats?.[player.id];
  const appearances = Math.max(cum?.appearances ?? 0, st?.appearances ?? 0);
  const goals = Math.max(cum?.goals ?? 0, st?.goals ?? 0);
  const assists = Math.max(cum?.assists ?? 0, st?.assists ?? 0);
  const cleanSheets = Math.max(cum?.cleanSheets ?? 0, st?.cleanSheets ?? 0);

  return {
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    ovrAtDeparture: player.ovr,
    departedSeason,
    departureType,
    appearances,
    goals,
    assists,
    cleanSheets,
    wonTrophyWithUser,
    wasAwakenedByUser: Boolean(player.awakening),
    wasYouthGraduate: Boolean(
      player.isYouthAcademy || youthGraduateIds.includes(player.id),
    ),
    ...(initialDestinationClubName ? { initialDestinationClubName } : {}),
  };
}

/**
 * Generates 5~7 strictly globally unique Summer Bosman Free Agents (€0 transfer fee, signing bonus only):
 * - 2~3 Veteran Stars (age 31~34, OVR 83~86, signing bonus 35~45% of MV)
 * - 2~3 Rebound Prospects (age 22~25, OVR 78~82, bargain signing bonus 30~38% of MV)
 * - 1 Bosman Marquee (OVR 86~88, triggers guaranteed big-club signing-bonus bidding war!)
 */
export function generateSummerBosmanPool(params: {
  excludedPlayerIds: ReadonlySet<string>;
  seasonNumber: 2 | 3;
  rng?: () => number;
}): SummerBosmanTarget[] {
  const { excludedPlayerIds, seasonNumber, rng = Math.random } = params;
  const usedIds = new Set<string>(excludedPlayerIds);
  const pool: SummerBosmanTarget[] = [];

  const ageShift = Math.max(1, seasonNumber - 1);
  const freeActive = ACTIVE_PLAYERS.filter(
    (p) => !p.isLegend && !usedIds.has(p.id),
  );

  const shuffle = <T,>(arr: T[]): T[] => [...arr].sort(() => rng() - 0.5);

  const makeClonedFa = (base: Player, targetAge: number, targetOvr: number): Player => {
    const ovrDiff = targetOvr - base.ovr;
    const cloned: Player = {
      ...base,
      age: targetAge,
      ovr: targetOvr,
      att: clamp(base.att + ovrDiff, 40, 94),
      mid: clamp(base.mid + ovrDiff, 40, 94),
      def: clamp(base.def + ovrDiff, 40, 94),
      club: '자유계약 FA',
    };
    return { ...cloned, attrs: getPlayerAttributes(cloned) };
  };

  // 1) Bosman Marquee (1 per summer, OVR 86~88)
  const marqueeCandidates = shuffle(
    freeActive.filter((p) => {
      const a = getPlayerAge(p) + ageShift;
      return p.ovr >= 85 && p.ovr <= 89 && a >= 25 && a <= 31;
    }),
  );
  const fallbackMarquee =
    marqueeCandidates[0] ??
    shuffle(freeActive.filter((p) => p.ovr >= 83 && getPlayerAge(p) + ageShift <= 32))[0];

  if (fallbackMarquee) {
    usedIds.add(fallbackMarquee.id);
    const targetOvr = clamp(Math.max(86, fallbackMarquee.ovr), 86, 88);
    const targetAge = clamp(getPlayerAge(fallbackMarquee) + ageShift, 25, 31);
    const faPlayer = makeClonedFa(fallbackMarquee, targetAge, targetOvr);
    const mv = computePlayerMarketValueM(faPlayer);
    const signingBonusM = Math.max(32, Math.round(mv * (0.42 + rng() * 0.08)));
    pool.push({
      id: `bosman-marquee-s${seasonNumber}-${faPlayer.id}`,
      player: faPlayer,
      archetype: 'bosman_marquee',
      archetypeLabel: '계약 만료 스타 · 입찰 경쟁',
      signingBonusM,
      marketValueM: mv,
      scoutPitch: '이적료 없이 데려올 수 있는 스타입니다. 대신 빅클럽 2~3곳과 계약금으로 겨뤄야 합니다.',
      status: 'available',
    });
  }

  // 2) Veteran Stars (2~3 players, age 31~34, OVR 83~86, signing bonus 35~45% MV)
  const vetTargetCount = rng() < 0.5 ? 2 : 3;
  const vetPool = shuffle(
    freeActive.filter((p) => {
      if (usedIds.has(p.id)) return false;
      const a = getPlayerAge(p) + ageShift;
      return a >= 30 && a <= 34 && p.ovr >= 81 && p.ovr <= 87;
    }),
  );
  const vetFallback = shuffle(
    freeActive.filter((p) => !usedIds.has(p.id) && p.ovr >= 80 && p.ovr <= 86),
  );
  for (const cand of [...vetPool, ...vetFallback]) {
    if (pool.filter((x) => x.archetype === 'veteran_star').length >= vetTargetCount) break;
    if (usedIds.has(cand.id)) continue;
    usedIds.add(cand.id);
    const targetAge = clamp(getPlayerAge(cand) + ageShift, 31, 34);
    const targetOvr = clamp(cand.ovr, 83, 86);
    const faPlayer = makeClonedFa(cand, targetAge, targetOvr);
    const mv = computePlayerMarketValueM(faPlayer);
    const signingBonusM = Math.max(18, Math.round(mv * (0.35 + rng() * 0.1)));
    pool.push({
      id: `bosman-vet-s${seasonNumber}-${faPlayer.id}`,
      player: faPlayer,
      archetype: 'veteran_star',
      archetypeLabel: '이름값 있는 베테랑 FA',
      signingBonusM,
      marketValueM: mv,
      // whether he starts depends on my eleven, so the card adds that part (`describeVeteranFa`)
      scoutPitch: `${targetAge}세 베테랑입니다. 계약금은 시세의 35~45%, 체력은 아껴 써야 합니다.`,
      status: 'available',
    });
  }

  // 3) Rebound Prospects (2~3 players, age 22~25, OVR 78~82, bargain signing bonus)
  const rebTargetCount = pool.length >= 4 ? 2 : 3;
  const rebPool = shuffle(
    freeActive.filter((p) => {
      if (usedIds.has(p.id)) return false;
      const a = getPlayerAge(p) + ageShift;
      return a >= 21 && a <= 25 && p.ovr >= 76 && p.ovr <= 82;
    }),
  );
  const rebFallback = shuffle(
    freeActive.filter((p) => !usedIds.has(p.id) && p.ovr >= 75 && p.ovr <= 82),
  );
  for (const cand of [...rebPool, ...rebFallback]) {
    if (pool.filter((x) => x.archetype === 'rebound_prospect').length >= rebTargetCount) break;
    if (usedIds.has(cand.id)) continue;
    usedIds.add(cand.id);
    const targetAge = clamp(getPlayerAge(cand) + ageShift, 22, 25);
    const targetOvr = clamp(cand.ovr, 78, 82);
    const faPlayer = makeClonedFa(cand, targetAge, targetOvr);
    const mv = computePlayerMarketValueM(faPlayer);
    const signingBonusM = Math.max(7, Math.round(mv * (0.3 + rng() * 0.1)));
    pool.push({
      id: `bosman-reb-s${seasonNumber}-${faPlayer.id}`,
      player: faPlayer,
      archetype: 'rebound_prospect',
      archetypeLabel: '다시 기회를 찾는 유망주',
      signingBonusM,
      marketValueM: mv,
      scoutPitch: `계약금이 싼 ${targetAge}세. 훈련장에서 집중 육성하면 각성을 노려볼 만합니다.`,
      status: 'available',
    });
  }

  return pool;
}

/**
 * Generates 2~3 Relegation / Bottom-3 Club Buyout Sale targets across all 5 European leagues.
 * - Strictly selects core aces from bottom-3 clubs in final standings with NFS unlocked!
 * - Fixed buyout cash guarantees 100% selling-club acceptance, paired with 55~70% big-club hijack competition.
 */
/**
 * v12.91.0: the buyout the season-end news names, worked out from the final table. The offseason works out
 * the same one before the clubs change and keeps it, so the player and the fee in the article are the ones on sale.
 */
export function findAnnouncedBuyout(params: {
  season: Pick<
    SeasonState,
    'leagueId' | 'clubs' | 'standings' | 'aiRosters' | 'otherLeagues' | 'upcomingTransferHints'
  >;
  ownedPlayerIds: ReadonlySet<string>;
}): RelegationBuyoutTarget | null {
  const { season, ownedPlayerIds } = params;
  return (
    generateRelegationBuyoutPool({
      userLeagueId: season.leagueId,
      userLeagueClubs: season.clubs,
      userLeagueStandings: season.standings,
      userAiRosters: season.aiRosters ?? {},
      otherLeagues: season.otherLeagues ?? {},
      excludedPlayerIds: new Set([...ownedPlayerIds, ...getAnnouncedSummerBargains(season).map((b) => b.playerId)]),
      rng: () => 0.42,
    })[0] ?? null
  );
}

/** v12.91.0: the summer bargains the late-season news announced */
export function getAnnouncedSummerBargains(
  season: Pick<SeasonState, 'upcomingTransferHints'>,
): SeededBargainHint[] {
  return season.upcomingTransferHints?.windowType === 'summer' ? season.upcomingTransferHints.seededBargains : [];
}

export function generateRelegationBuyoutPool(params: {
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  userLeagueStandings: StandingRow[];
  userAiRosters: Record<string, Player[]>;
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  excludedPlayerIds: ReadonlySet<string>;
  /** v12.91.0: already named in the news with this fee — listed first and at that price */
  announced?: { playerId: string; clubId: string; buyoutFeeM: number } | null;
  rng?: () => number;
}): RelegationBuyoutTarget[] {
  const {
    announced = null,
    userLeagueId,
    userLeagueClubs,
    userLeagueStandings,
    userAiRosters,
    otherLeagues,
    excludedPlayerIds,
    rng = Math.random,
  } = params;

  const candidates: Array<{
    player: Player;
    club: Club;
    leagueId: LeagueId;
    finalRank: number;
    leagueSize: number;
  }> = [];

  const scanLeague = (
    leagueId: LeagueId,
    clubs: Club[],
    standings: StandingRow[],
    rosters: Record<string, Player[]>,
  ) => {
    const clubMap = new Map(clubs.map((c) => [c.id, c]));
    const leagueSize = standings.length || clubs.length;
    const bottomRows = standings.slice(Math.max(0, leagueSize - 3));
    for (let i = 0; i < bottomRows.length; i += 1) {
      const row = bottomRows[i];
      if (row.isUser) continue;
      const club = clubMap.get(row.teamId);
      if (!club) continue;
      const roster = rosters[club.id] ?? [];
      const announcedHere =
        announced?.clubId === club.id
          ? roster.find((p) => p.id === announced.playerId && !excludedPlayerIds.has(p.id))
          : undefined;
      const best =
        announcedHere ??
        [...roster]
          .filter(
            (p) =>
              !p.isLegend &&
              !excludedPlayerIds.has(p.id) &&
              !isPlayerRetiringLocked(p) &&
              p.ovr >= 79,
          )
          .sort((a, b) => b.ovr - a.ovr)[0];
      if (best) {
        candidates.push({
          player: best,
          club,
          leagueId,
          finalRank: leagueSize - bottomRows.length + i + 1,
          leagueSize,
        });
      }
    }
  };

  scanLeague(userLeagueId, userLeagueClubs, userLeagueStandings, userAiRosters);
  for (const [lid, bg] of Object.entries(otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    scanLeague(lid, bg.clubs, bg.standings, bg.aiRosters ?? {});
  }

  const isAnnounced = (p: Player) => p.id === announced?.playerId;
  candidates.sort(
    (a, b) =>
      Number(isAnnounced(b.player)) - Number(isAnnounced(a.player)) || b.player.ovr - a.player.ovr,
  );
  const picked = candidates.slice(0, 3);
  return picked.map((entry, idx) => {
    const mv = computePlayerMarketValueM(entry.player);
    const buyoutFeeM =
      announced && isAnnounced(entry.player)
        ? announced.buyoutFeeM
        : Math.max(16, Math.round(mv * (0.72 + (idx % 2) * 0.05)));
    const hijackChancePct = 55 + Math.floor(rng() * 16); // 55..70%
    const leagueMeta = getLeagueById(entry.leagueId);
    return {
      id: `buyout-${entry.club.id}-${entry.player.id}`,
      player: entry.player,
      club: entry.club,
      leagueId: entry.leagueId,
      leagueKoreanName: leagueMeta.koreanName,
      finalRank: entry.finalRank,
      leagueSize: entry.leagueSize,
      buyoutFeeM,
      marketValueM: mv,
      hijackChancePct,
      status: 'available',
    };
  });
}
