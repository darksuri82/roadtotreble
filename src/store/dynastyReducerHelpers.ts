import {
  filterAwakenedMapToSeason,
  stripAwakeningFromOtherClubRosters,
  carryAwakeningProgressIntoNewSeason,
} from '../engine/awakeningEngine';
import type { ClubBusinessState } from '../types/clubBusiness';
import type {
  AiOffseasonTransferLog,
  DepartedCorePlayerRecord,
  DynastyCareerState,
  DynastyHallOfFameEntry,
  DynastySeasonNumber,
  DynastySeasonSnapshot,
  OffseasonStep,
  OffseasonWizardState,
  RivalBetrayalTransferEvent,
  OffseasonFinanceSummary,
} from '../types/dynasty';
import type {
  ChemistryResult,
  GameState,
  OtherLeagueSeasonState,
  SeasonBudgetState,
  SeasonState,
  StaffCoachId,
} from '../types/game';
import type { Club, LeagueId } from '../types/league';
import type { Player, Position } from '../types/player';
import { appendFormerClubOnTransfer } from '../data/formerClubs';
import { mergePlayerStatsMaps } from '../engine/analyticsEngine';
import { getSeasonTitleWinners } from '../engine/awardsEngine';
import {
  createDefaultSeasonBudgetState,
  deductTransferCash,
} from '../engine/budgetEngine';
import {
  generateWindowNfsMap,
  isPlayerMarkedNfs,
  rollRealisticHijackBid,
} from '../engine/cashTransferEngine';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { appendBusinessEvent } from '../engine/clubBusinessEngine';
import { isClubTier } from '../engine/clubTierEngine';
import { collectSeasonChronicleFacts } from '../engine/dynastyChronicleEngine';
import { carryManagerEventsToNewSeason } from '../engine/conditionEngine';
import { enforceSeasonWorldUniqueness } from '../engine/globalPlayerUniqueness';
import {
  createDomesticCupState,
  didUserWinCup,
  getUserCupResultLabel,
} from '../engine/cupEngine';
import {
  buildAiClubSquad16,
  getLeagueById,
  pickReplacementForAiClub,
} from '../engine/dataLoader';
import {
  getPlayerAge,
  recalculateClubStrengthFromRoster,
  isPlayerRetiringLocked,
  runOffseasonWorldEvolution,
} from '../engine/dynastyAgingEngine';
import {
  computeUserSeasonManagerRating,
  isFullFiveLeagueDraftPool,
} from '../engine/legacyEngine';
import {
  optimizeBestLineup,
  reoptimizeAiClubRoster,
} from '../engine/lineupOptimizer';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createInitialNewsFeedState } from '../engine/newsEngine';
import { appendSeasonOddsSnapshots } from '../engine/oddsEngine';
import {
  accumulateDynastyUserClubStats,
  buildClassicContractsList,
  buildDynastyBestXi,
  buildExpiringContractsList,
  buildFormerUserPlayerRecord,
  collectSeasonSignedIds,
  computeDynastyScore,
  computeOffseasonFinanceSummary,
  computeSeasonMatchdayRevenue,
  countSquadGoalkeepers,
  countSquadPlayers,
  estimateOffseasonListingValuation,
  findAnnouncedBuyout,
  generateBigClubCashBids,
  generateEmergencyBackupPlayer,
  generateRelegationBuyoutPool,
  generateSummerBosmanPool,
  getAnnouncedSummerBargains,
  insertPlayerIntoEmptySlot,
  isRivalClub,
  isWorthyRivalBetrayal,
  OFFSEASON_SUMMER_MAX_ATTEMPTS,
  POSITION_SCOUT_COST_M,
  PRESEASON_ADAPTATION_MATCHES,
  removePlayerFromSquadById,
  validateSquad16Integrity,
} from '../engine/offseasonEngine';
import {
  ensureFaDramaShockSchedule,
  syncOrRotateAlwaysFaMarket,
} from '../engine/alwaysFaMarketEngine';
import { resetRoleDevForNewSeason } from '../engine/roleDevelopmentEngine';
import {
  buildYouthAcademyCandidatesFromPool,
  collectGlobalBlockedYouthNames,
  evaluateOffseasonAcademyGrowthAndRefill,
  executeAcademyYouthCallUp,
  mergeUsedYouthNames,
  normalizeAcademyGrowthEvent,
  normalizeHomegrownYouthPlayer,
  resetYouthPlayerForNewSeason,
} from '../engine/youthAcademyEngine';
import { generateDoubleRoundRobin } from '../engine/scheduleEngine';
import {
  createInitialStaffCoachState,
  rollMidSeasonStaffCoachOffers,
} from '../engine/staffCoachEngine';
import {
  createInitialPlayerStatsMap,
  createInitialStandings,
  getUserRank,
  projectStatsMapForClub,
} from '../engine/standingsEngine';
import {
  createDefendingChampionTacticalAdaptationState,
  createInitialTacticalAdaptationState,
} from '../engine/tacticalAdaptationEngine';
import {
  addPlayerToFreeAgentPool,
  AI_CLUB_SQUAD_SIZE,
  buildReleaseMessage,
  dedupeRosterPools,
  executeUserAcquireFromAiClub,
  executeUserReleaseToFa,
  executeUserSellToAiClub,
  executeUserSignFromFreeAgentPool,
  normalizeAllBig5ClubsTo16,
  OFFSEASON_MIN_SQUAD_SIZE,
  recordAcquiredInCurrentWindow,
  registerUserReleasedPlayer,
  returnAllLoanedPlayersToOriginClubs,
  carryFreshFaReleasesToSeason,
  trimAiClubSurplusTo16,
} from '../engine/rosterIntegrity';
import {
  analyzeClubPositionNeeds,
  computeSaleNetProceeds,
  createClosedTransferState,
  evaluateOffseasonCashSigning,
  evaluateTradePackage,
  getSingleWinterTransferWindows,
  rollTransferHijackingEvent,
  spinTransferClubs,
} from '../engine/transferEngine';
import { stampTransferTiming } from '../engine/transferNewsTiming';
import { carryTransferLogToSeason } from '../engine/seasonTransferLog';
import {
  carryUserDeparturesToSeason,
  getAiSquadKeepIds,
  getQuarantinedUserDepartedIds,
} from '../engine/userDepartureEngine';
import {
  didUserWinUcl,
  getUserUclResultLabel,
  UCL_EXTERNAL_TEAMS,
} from '../engine/uclEngine';
import {
  applyOffseasonEvolutionOvrToLedger,
  backfillDynastyPlayerLedger,
  convertBestXiToLegacySlots,
  createInitialDynastyPlayerLedger,
  enrichDynastyLedgerForDisplay,
  evaluateDynastyHallOfFame,
  extractSeasonClutchImpactsFromSeason,
  markRetiredPlayersInDynastyLedger,
  mergeSeasonStatsIntoDynastyLedger,
  reconcileDynastyLedgerWithCumulativeStats,
} from '../engine/dynastyHallOfFameEngine';
import {
  buildEpilogueBetrayalFacts,
  collectSeasonEpilogueFacts,
} from '../engine/dynastyEpilogueEngine';
import {
  buildTrophyCabinetFromDynastyEntry,
  collectSeasonTrophyItems,
  generateDynastyChronicleStory,
} from '../engine/trophyCabinetEngine';
import {
  GLOBAL_DYNASTY_RULE_ERA,
  serializePlayerForSnapshot,
} from '../services/globalRankingService';
import { carryInboxToNewSeason } from '../engine/managerPhoneEngine';
import { createInitialTrackers } from '../types/legacy';
import { goalAssistText } from '../utils/goalAssistText';
import { josa } from '../utils/josa';
import { starterAverageOvr } from '../utils/teamOvr';
import { createSeasonBusinessState } from './clubBusinessReducer';

export function generateDynastyRunId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `dyn-${Date.now().toString(36)}-${rand}`;
}

export function createInitialDynastyState(
  draftLeaguePool: LeagueId[],
  initialSquad?: readonly (Player | null)[],
): DynastyCareerState {
  const uclExternalRosters: Record<string, Player[]> = {};
  for (const entry of UCL_EXTERNAL_TEAMS) {
    uclExternalRosters[entry.club.id] = entry.roster.map((p) => ({ ...p }));
  }

  const validInitial = (initialSquad ?? []).filter((p): p is Player => p !== null);
  const originalSquadIds = validInitial.map((p) => p.id);
  const originalCoreMetaById: Record<
    string,
    { name: string; position: Position; ovr: number }
  > = {};
  for (const p of validInitial) {
    originalCoreMetaById[p.id] = {
      name: p.name,
      position: p.position,
      ovr: p.ovr,
    };
  }

  return {
    dynastyRunId: generateDynastyRunId(),
    currentSeasonNumber: 1,
    isDynastyContinuation: false,
    season1FullFiveLeaguePool: isFullFiveLeagueDraftPool(draftLeaguePool),
    seasonSnapshots: [],
    cumulativeUserClubStats: {},
    ...(validInitial.length > 0
      ? { dynastyPlayerLedger: createInitialDynastyPlayerLedger(validInitial, 1) }
      : {}),
    lifetimeAwakenedPlayerIds: [],
    youthGraduateIds: [],
    retiredPlayerIds: [],
    uclExternalRosters,
    offseason: null,
    dynastyArchived: false,
    ...(originalSquadIds.length > 0 ? { originalSquadIds, originalCoreMetaById } : {}),
    usedCommercialEventIds: [],
  };
}

function buildSeasonSnapshotFromState(state: GameState): DynastySeasonSnapshot | null {
  const season = state.season;
  if (!season || !season.seasonScore) return null;
  const league = getLeagueById(season.leagueId);
  const rank = getUserRank(season.standings, USER_CLUB_ID);
  const row = season.standings.find((r) => r.teamId === USER_CLUB_ID);
  const cupWon = didUserWinCup(season.cup, USER_CLUB_ID);
  const uclWon = didUserWinUcl(season.ucl, USER_CLUB_ID);
  const isLeagueChampion = rank === 1;
  const isTreble = isLeagueChampion && cupWon && uclWon;
  const trophies: string[] = [];
  if (isLeagueChampion) trophies.push(`${league.koreanName} 우승`);
  if (cupWon && season.cup) trophies.push(`${season.cup.meta.koreanName} 우승`);
  if (uclWon) trophies.push('UEFA 챔피언스리그 우승');

  const starters = state.starters.filter((p): p is Player => p !== null);
  const bench = state.bench.filter((p): p is Player => p !== null);
  const teamAvgOvr =
    starters.length > 0
      ? Math.round((starters.reduce((s, p) => s + p.ovr, 0) / starters.length) * 10) / 10
      : 80.0;
  const chem = calculateChemistry(
    state.formation,
    starters,
    season.defaultTactic,
    state.manager.traitId,
    undefined,
    {
      userClubName: state.userClub.name,
      ffpChemPenalty: season.budgetState?.chemPenalty ?? 0,
      staffCoachId: season.staffCoach?.hiredCoachId ?? null,
    },
  );

  const combined = mergePlayerStatsMaps(
    season.allPlayerStats,
    season.cupPlayerStats,
    season.uclPlayerStats,
  );
  const userClubStatsMap = projectStatsMapForClub(combined, USER_CLUB_ID);
  const userClubOnly = Object.values(userClubStatsMap).sort(
    (a, b) => b.goals - a.goals || b.assists - a.assists,
  );
  const top = userClubOnly[0];

  const startersSnapshot = starters.slice(0, 11).map((p) => {
    const st = userClubStatsMap[p.id];
    return serializePlayerForSnapshot(
      p,
      st
        ? {
            apps: st.appearances,
            starts: st.starts,
            goals: st.goals,
            assists: st.assists,
            cleanSheets: st.cleanSheets,
            motm: st.momCount,
            avgRating: st.avgRating,
          }
        : undefined,
    );
  });
  const benchSnapshot = bench.slice(0, 5).map((p) => {
    const st = userClubStatsMap[p.id];
    return serializePlayerForSnapshot(
      p,
      st
        ? {
            apps: st.appearances,
            starts: st.starts,
            goals: st.goals,
            assists: st.assists,
            cleanSheets: st.cleanSheets,
            motm: st.momCount,
            avgRating: st.avgRating,
          }
        : undefined,
    );
  });
  const trophyItems = collectSeasonTrophyItems(state);
  const epilogueFacts = collectSeasonEpilogueFacts(season, USER_CLUB_ID);
  const chronicleFacts = collectSeasonChronicleFacts({
    season,
    dynasty: state.dynasty,
    squad: [...state.starters, ...state.bench],
    clubTier: state.clubTier,
  });

  const allMatches = [
    ...(season.userMatchHistory ?? []),
    ...(season.userCupMatchHistory ?? []),
    ...(season.userUclMatchHistory ?? []),
  ];
  let allCompRecord: DynastySeasonSnapshot['allCompRecord'];
  if (allMatches.length > 0) {
    let won = 0;
    let drawn = 0;
    let lost = 0;
    let goalsFor = 0;
    let goalsAgainst = 0;
    for (const m of allMatches) {
      const isHome = m.homeTeamId === USER_CLUB_ID;
      const ug = isHome ? m.homeGoals : m.awayGoals;
      const og = isHome ? m.awayGoals : m.homeGoals;
      goalsFor += ug;
      goalsAgainst += og;
      if (ug > og) won += 1;
      else if (ug === og) drawn += 1;
      else lost += 1;
    }
    allCompRecord = {
      played: allMatches.length,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
    };
  } else if (row) {
    allCompRecord = {
      played: row.played,
      won: row.won,
      drawn: row.drawn,
      lost: row.lost,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
    };
  }

  return {
    seasonNumber: season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1,
    leagueId: season.leagueId,
    leagueKoreanName: league.koreanName,
    finalLeagueRank: rank,
    leaguePoints: row?.points ?? 0,
    leagueTotalRounds: season.totalRounds,
    leagueRecord: `${row?.won ?? 0}승 ${row?.drawn ?? 0}무 ${row?.lost ?? 0}패`,
    cupName: season.cup?.meta.koreanName ?? '자국 컵',
    cupResultLabel: getUserCupResultLabel(season.cup, USER_CLUB_ID),
    cupWon,
    uclResultLabel: getUserUclResultLabel(season.ucl, USER_CLUB_ID),
    uclWon,
    isLeagueChampion,
    isTreble,
    trophies,
    teamAvgOvr,
    chemistry: chem.total,
    seasonScore: season.seasonScore,
    awakenedCountThisSeason: Object.keys(
      filterAwakenedMapToSeason(
        season.awakenedPlayers,
        season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1,
      ),
    ).length,
    topScorerSummary: top ? `${top.playerName}(${goalAssistText(top.goals, top.assists)})` : '-',
    completedAt: new Date().toISOString(),
    formation: state.formation,
    defaultTactic: season.defaultTactic,
    staffCoachId: season.staffCoach?.hiredCoachId ?? null,
    startersSnapshot,
    benchSnapshot,
    trophyItems,
    ...(epilogueFacts ? { epilogueFacts } : {}),
    ...(chronicleFacts ? { chronicleFacts } : {}),
    ...(allCompRecord ? { allCompRecord } : {}),
  };
}

/**
 * Collects every player ID currently present across all AI clubs in the user's league,
 * background Big-5 leagues, and active UCL rosters so replacements never clone an existing player.
 */
export function collectAllWorldPlayerIds(
  season: SeasonState,
  extraIds?: Iterable<string>,
): Set<string> {
  const ids = new Set<string>(extraIds ?? []);
  for (const roster of Object.values(season.aiRosters ?? {})) {
    for (const p of roster) ids.add(p.id);
  }
  if (season.otherLeagues) {
    for (const bg of Object.values(season.otherLeagues)) {
      if (!bg?.aiRosters) continue;
      for (const roster of Object.values(bg.aiRosters)) {
        for (const p of roster) ids.add(p.id);
      }
    }
  }
  if (season.ucl?.aiRosters) {
    for (const roster of Object.values(season.ucl.aiRosters)) {
      for (const p of roster) ids.add(p.id);
    }
  }
  return ids;
}

/**
 * Removes a signed or hijacked player from ALL selling AI clubs across the user's league,
 * background Big-5 leagues, and active UCL rosters, backfilling each vacated slot with a
 * globally unique replacement.
 */
export function removePlayerFromSellingAiClub(params: {
  season: SeasonState;
  playerId: string;
  excludeIds: Set<string>;
  exceptClubId?: string;
}): SeasonState {
  const { season, playerId, excludeIds, exceptClubId } = params;
  const globalBlocked = collectAllWorldPlayerIds(season, excludeIds);
  globalBlocked.add(playerId);

  let nextAiRosters = season.aiRosters;
  let nextClubs = season.clubs;
  let changedLeague = false;

  for (const club of season.clubs) {
    if (club.isUser || club.id === exceptClubId) continue;
    const roster = nextAiRosters[club.id];
    if (!roster) continue;
    const idx = roster.findIndex((p) => p.id === playerId);
    if (idx === -1) continue;
    const departed = roster[idx];
    const remaining = roster.filter((p) => p.id !== playerId);
    const rep = pickReplacementForAiClub({
      club,
      leagueId: season.leagueId,
      departedPlayer: departed,
      currentRoster: roster,
      excludeIds: globalBlocked,
      round: season.currentRound,
    });
    globalBlocked.add(rep.id);
    const optimized = reoptimizeAiClubRoster({
      roster: [...remaining, rep],
      formation: club.formation,
      managerTraitId: club.manager?.traitId ?? null,
    });
    if (!changedLeague) {
      nextAiRosters = { ...season.aiRosters };
      nextClubs = [...season.clubs];
      changedLeague = true;
    }
    nextAiRosters[club.id] = optimized;
    nextClubs = nextClubs.map((c) =>
      c.id === club.id ? recalculateClubStrengthFromRoster(c, optimized) : c,
    );
  }

  let nextOtherLeagues = season.otherLeagues;
  let changedOther = false;
  if (season.otherLeagues) {
    for (const [lid, bg] of Object.entries(season.otherLeagues) as [
      LeagueId,
      OtherLeagueSeasonState | undefined,
    ][]) {
      if (!bg?.aiRosters) continue;
      let nextBgRosters = bg.aiRosters;
      let nextBgClubs = bg.clubs;
      let changedBg = false;
      for (const club of bg.clubs) {
        if (club.id === exceptClubId) continue;
        const roster = nextBgRosters[club.id];
        if (!roster) continue;
        const idx = roster.findIndex((p) => p.id === playerId);
        if (idx === -1) continue;
        const departed = roster[idx];
        const remaining = roster.filter((p) => p.id !== playerId);
        const rep = pickReplacementForAiClub({
          club,
          leagueId: lid,
          departedPlayer: departed,
          currentRoster: roster,
          excludeIds: globalBlocked,
          round: season.currentRound,
        });
        globalBlocked.add(rep.id);
        const optimized = reoptimizeAiClubRoster({
          roster: [...remaining, rep],
          formation: club.formation,
          managerTraitId: club.manager?.traitId ?? null,
        });
        if (!changedBg) {
          nextBgRosters = { ...bg.aiRosters };
          nextBgClubs = [...bg.clubs];
          changedBg = true;
        }
        nextBgRosters[club.id] = optimized;
        nextBgClubs = nextBgClubs.map((c) =>
          c.id === club.id ? recalculateClubStrengthFromRoster(c, optimized) : c,
        );
      }
      if (changedBg) {
        if (!changedOther) {
          nextOtherLeagues = { ...season.otherLeagues };
          changedOther = true;
        }
        nextOtherLeagues[lid] = {
          ...bg,
          clubs: nextBgClubs,
          aiRosters: nextBgRosters,
        };
      }
    }
  }

  let nextUcl = season.ucl;
  if (season.ucl?.aiRosters) {
    let nextUclRosters = season.ucl.aiRosters;
    let nextUclClubs = season.ucl.clubs;
    let changedUcl = false;
    const uclClubById = new Map(season.ucl.clubs.map((c) => [c.id, c]));
    for (const [cid, roster] of Object.entries(season.ucl.aiRosters)) {
      if (cid === USER_CLUB_ID || cid === exceptClubId) continue;
      const idx = roster.findIndex((p) => p.id === playerId);
      if (idx === -1) continue;
      const club = uclClubById.get(cid);
      if (!club) continue;
      // Prefer the already-updated league roster if available so league & UCL stay 100% synced
      const syncedRoster =
        nextAiRosters[cid] ??
        Object.values(nextOtherLeagues ?? {}).find((bg) => bg?.aiRosters?.[cid])
          ?.aiRosters?.[cid];
      let optimized: Player[];
      if (syncedRoster && !syncedRoster.some((p) => p.id === playerId)) {
        optimized = syncedRoster;
      } else {
        const departed = roster[idx];
        const remaining = roster.filter((p) => p.id !== playerId);
        const entryLeague =
          season.ucl.teams.find((t) => t.club.id === cid)?.originLeagueId ?? 'epl';
        const rep = pickReplacementForAiClub({
          club,
          leagueId: entryLeague === 'other' ? 'epl' : entryLeague,
          departedPlayer: departed,
          currentRoster: roster,
          excludeIds: globalBlocked,
          round: season.currentRound,
        });
        globalBlocked.add(rep.id);
        optimized = reoptimizeAiClubRoster({
          roster: [...remaining, rep],
          formation: club.formation,
          managerTraitId: club.manager?.traitId ?? null,
        });
      }
      if (!changedUcl) {
        nextUclRosters = { ...season.ucl.aiRosters };
        nextUclClubs = [...season.ucl.clubs];
        changedUcl = true;
      }
      nextUclRosters[cid] = optimized;
      nextUclClubs = nextUclClubs.map((c) =>
        c.id === cid ? recalculateClubStrengthFromRoster(c, optimized) : c,
      );
    }
    if (changedUcl) {
      nextUcl = {
        ...season.ucl,
        clubs: nextUclClubs,
        aiRosters: nextUclRosters,
      };
    }
  }

  if (!changedLeague && !changedOther && nextUcl === season.ucl) {
    return season;
  }

  return {
    ...season,
    clubs: nextClubs,
    aiRosters: nextAiRosters,
    otherLeagues: nextOtherLeagues,
    ucl: nextUcl,
  };
}

/**
 * Transfers a player into an AI club's roster across the user's league, other Big-5 leagues,
 * AND active UCL rosters while scrubbing any previous club copy to guarantee global uniqueness.
 */
export function addPlayerToAiClubRoster(params: {
  season: SeasonState;
  targetClub: Club;
  targetLeagueId: LeagueId;
  player: Player;
  excludeIds?: Set<string>;
}): SeasonState {
  const { season, targetClub, targetLeagueId, player, excludeIds } = params;
  // First scrub player from every OTHER club across all leagues + UCL so no duplicate can ever persist
  const scrubbedSeason = removePlayerFromSellingAiClub({
    season,
    playerId: player.id,
    excludeIds: excludeIds ?? new Set<string>(),
    exceptClubId: targetClub.id,
  });

  const movedPlayer: Player = {
    ...player,
    club: targetClub.name,
    leagueId: targetLeagueId,
    formerClubs: appendFormerClubOnTransfer(player, targetClub.name),
  };

  let nextSeason = scrubbedSeason;
  let updatedTargetRoster: Player[] | null = null;
  const evictedToFa: Player[] = [];

  if (targetLeagueId === scrubbedSeason.leagueId) {
    const cur = scrubbedSeason.aiRosters[targetClub.id] ?? [];
    const withoutDup = cur.filter((p) => p.id !== movedPlayer.id);
    const trimmed = trimAiClubSurplusTo16(
      [...withoutDup, movedPlayer],
      movedPlayer.position,
      movedPlayer.id,
      AI_CLUB_SQUAD_SIZE,
      getAiSquadKeepIds(scrubbedSeason),
    );
    evictedToFa.push(...trimmed.evicted);
    const optimized = reoptimizeAiClubRoster({
      roster: trimmed.kept,
      formation: targetClub.formation,
      managerTraitId: targetClub.manager?.traitId ?? null,
    });
    updatedTargetRoster = optimized;
    const nextClubs = scrubbedSeason.clubs.map((c) =>
      c.id === targetClub.id ? recalculateClubStrengthFromRoster(c, optimized) : c,
    );
    nextSeason = {
      ...scrubbedSeason,
      clubs: nextClubs,
      aiRosters: {
        ...scrubbedSeason.aiRosters,
        [targetClub.id]: optimized,
      },
    };
  } else {
    const bg = scrubbedSeason.otherLeagues?.[targetLeagueId];
    if (bg) {
      const cur = bg.aiRosters?.[targetClub.id] ?? [];
      const withoutDup = cur.filter((p) => p.id !== movedPlayer.id);
      const trimmed = trimAiClubSurplusTo16(
        [...withoutDup, movedPlayer],
        movedPlayer.position,
        movedPlayer.id,
        AI_CLUB_SQUAD_SIZE,
        getAiSquadKeepIds(scrubbedSeason),
      );
      evictedToFa.push(...trimmed.evicted);
      const optimized = reoptimizeAiClubRoster({
        roster: trimmed.kept,
        formation: targetClub.formation,
        managerTraitId: targetClub.manager?.traitId ?? null,
      });
      updatedTargetRoster = optimized;
      const nextBgClubs = bg.clubs.map((c) =>
        c.id === targetClub.id ? recalculateClubStrengthFromRoster(c, optimized) : c,
      );
      nextSeason = {
        ...scrubbedSeason,
        otherLeagues: {
          ...scrubbedSeason.otherLeagues,
          [targetLeagueId]: {
            ...bg,
            clubs: nextBgClubs,
            aiRosters: {
              ...bg.aiRosters,
              [targetClub.id]: optimized,
            },
          },
        },
      };
    }
  }

  for (const surplus of evictedToFa) {
    nextSeason = addPlayerToFreeAgentPool(nextSeason, surplus);
  }

  // Also sync receiving club inside active UCL rosters if present
  if (nextSeason.ucl?.aiRosters?.[targetClub.id]) {
    const uclClub = nextSeason.ucl.clubs.find((c) => c.id === targetClub.id) ?? targetClub;
    const uclRoster =
      updatedTargetRoster ??
      reoptimizeAiClubRoster({
        roster: [
          ...nextSeason.ucl.aiRosters[targetClub.id].filter((p) => p.id !== movedPlayer.id),
          movedPlayer,
        ],
        formation: uclClub.formation,
        managerTraitId: uclClub.manager?.traitId ?? null,
      });
    nextSeason = {
      ...nextSeason,
      ucl: {
        ...nextSeason.ucl,
        clubs: nextSeason.ucl.clubs.map((c) =>
          c.id === targetClub.id ? recalculateClubStrengthFromRoster(c, uclRoster) : c,
        ),
        aiRosters: {
          ...nextSeason.ucl.aiRosters,
          [targetClub.id]: uclRoster,
        },
      },
    };
  }

  return nextSeason;
}

/**
 * Self-heals any duplicate player instances across all Big-5 leagues and UCL rosters
 * (for example in older saves created before hijack/multi-transfer deduplication).
 * Always keeps user-owned players exclusively in the user's squad, and among AI clubs
 * keeps the copy whose club matches the latest transfer log or `player.club`.
 */
export function deduplicateSeasonWorldRosters(params: {
  season: SeasonState;
  userOwnedIds: ReadonlySet<string>;
  retiredPlayerIds?: readonly string[];
}): SeasonState {
  // v11.5.0: delegates to the single canonical world-uniqueness pass
  return enforceSeasonWorldUniqueness({
    season: params.season,
    userOwnedIds: params.userOwnedIds,
    retiredPlayerIds: params.retiredPlayerIds,
    forceUclLeagueSync: true,
  }).season;
}

/**
 * Transitions a finished Season 1 or Season 2 (`phase === 'season_end'`) into the 4-Step Offseason Wizard.
 */
export function handleEnterDynastyOffseason(
  rawState: GameState,
  rng: () => number = Math.random,
): GameState {
  if (!rawState.season || rawState.storyMode) return rawState;
  const rawSeason = rawState.season;
  const curSeasonNum = rawSeason.seasonNumber ?? rawState.dynasty?.currentSeasonNumber ?? 1;
  if (curSeasonNum >= 3) return rawState;

  const targetSeasonNumber = (curSeasonNum + 1) as 2 | 3;
  const rawBaseDynasty =
    rawState.dynasty ?? createInitialDynastyState(rawState.draftLeaguePool);
  const rawCombinedStats = mergePlayerStatsMaps(
    rawSeason.allPlayerStats,
    rawSeason.cupPlayerStats,
    rawSeason.uclPlayerStats,
  );
  const rawSquadAll = [...rawState.starters, ...rawState.bench];
  const loanedOutDepartures = (rawSeason.loanedIn ?? [])
    .map((l) => rawSquadAll.find((p) => p?.id === l.playerId))
    .filter((p): p is Player => Boolean(p))
    .map((player) => ({ player, status: 'loan_ended' as const }));
  const hasPreLedger =
    Boolean(rawBaseDynasty.dynastyPlayerLedger) &&
    Object.keys(rawBaseDynasty.dynastyPlayerLedger ?? {}).length > 0;
  const rawPreLedger = hasPreLedger
    ? rawBaseDynasty.dynastyPlayerLedger!
    : backfillDynastyPlayerLedger({
        seasonSnapshots: rawBaseDynasty.seasonSnapshots,
        cumulativeUserClubStats: rawBaseDynasty.cumulativeUserClubStats,
        formerUserPlayers: rawBaseDynasty.formerUserPlayers,
        originalCoreMetaById: rawBaseDynasty.originalCoreMetaById,
        retiredPlayerIds: rawBaseDynasty.retiredPlayerIds,
        youthGraduateIds: rawBaseDynasty.youthGraduateIds,
        currentSquad: rawSquadAll,
        currentSeasonNumber: curSeasonNum as DynastySeasonNumber,
      });
  const preLedger = reconcileDynastyLedgerWithCumulativeStats({
    ledger: rawPreLedger,
    seasonSnapshots: rawBaseDynasty.seasonSnapshots,
    cumulativeUserClubStats: rawBaseDynasty.cumulativeUserClubStats,
    formerUserPlayers: rawBaseDynasty.formerUserPlayers,
    originalCoreMetaById: rawBaseDynasty.originalCoreMetaById,
    retiredPlayerIds: rawBaseDynasty.retiredPlayerIds,
    youthGraduateIds: rawBaseDynasty.youthGraduateIds,
    currentSquad: rawSquadAll,
    currentSeasonNumber: curSeasonNum as DynastySeasonNumber,
    isOffseason: false,
    completed: false,
  });
  const ledgerAfterSeason = mergeSeasonStatsIntoDynastyLedger({
    existingLedger: preLedger,
    seasonNumber: curSeasonNum as DynastySeasonNumber,
    combinedSeasonStats: rawCombinedStats,
    currentSquad: rawSquadAll,
    departedPlayers: loanedOutDepartures,
    seasonClutchImpacts: extractSeasonClutchImpactsFromSeason(
      rawSeason,
      curSeasonNum as DynastySeasonNumber,
    ),
    markActiveSeasonPresence: true,
    markLoanedAtSeasonEnd: true,
  });

  // Priority Step 0: Return all 6-month loaned players to their origin clubs BEFORE aging/contracts!
  // Any origin club exceeding 16 players evicts its lowest-OVR same-position surplus straight to freeAgentPool.
  const loanReturnRes = returnAllLoanedPlayersToOriginClubs(rawState);
  const state = loanReturnRes.state;
  const season = state.season!;

  const baseDynasty =
    state.dynasty ?? createInitialDynastyState(state.draftLeaguePool);

  // Use rawState (which still had loaned players' season contributions) for snapshot/stats,
  // while squad evolution & contracts run on post-loan-return `state`!
  const snapshot = buildSeasonSnapshotFromState(rawState);
  const nextSnapshots = snapshot
    ? [
        ...baseDynasty.seasonSnapshots.filter((s) => s.seasonNumber !== snapshot.seasonNumber),
        snapshot,
      ].sort((a, b) => a.seasonNumber - b.seasonNumber)
    : baseDynasty.seasonSnapshots;

  const combinedStats = mergePlayerStatsMaps(
    season.allPlayerStats,
    season.cupPlayerStats,
    season.uclPlayerStats,
  );
  const nextCumulativeStats = accumulateDynastyUserClubStats({
    existing: baseDynasty.cumulativeUserClubStats,
    combinedSeasonStats: combinedStats,
    currentSquad: [...state.starters, ...state.bench],
  });

  const lifetimeAwakenedSet = new Set<string>(baseDynasty.lifetimeAwakenedPlayerIds);
  for (const pid of Object.keys(season.awakenedPlayers ?? {})) {
    lifetimeAwakenedSet.add(pid);
  }
  for (const p of [...state.starters, ...state.bench]) {
    if (p?.awakening) lifetimeAwakenedSet.add(p.id);
  }

  const prevStartersValid = state.starters.filter((p): p is Player => p !== null);
  const prevChem = calculateChemistry(
    state.formation,
    prevStartersValid,
    season.defaultTactic,
    state.manager.traitId,
    undefined,
    { userClubName: state.userClub.name, ffpChemPenalty: season.budgetState?.chemPenalty ?? 0 },
  );

  // v12.91.0: the players the news promised for this summer stay where they are until our market opens
  const announcedBuyout = findAnnouncedBuyout({
    season,
    ownedPlayerIds: new Set(
      [...state.starters, ...state.bench].filter((p): p is Player => p !== null).map((p) => p.id),
    ),
  });

  // Step 1: Run full World & User aging / performance growth / AI breakouts / AI rebuilding
  const evolution = runOffseasonWorldEvolution({
    userClubName: state.userClub.name,
    userLeagueId: season.leagueId,
    userStarters: state.starters,
    userBench: state.bench,
    userLeagueClubs: season.clubs,
    userAiRosters: season.aiRosters,
    otherLeagues: season.otherLeagues,
    uclExternalRosters: baseDynasty.uclExternalRosters,
    combinedUserStats: combinedStats,
    userAllPlayerStats: season.allPlayerStats,
    awakeningPremonitions: season.awakeningPremonitions,
    focusedPlayerIds: season.focusedDevelopmentPlayerIds,
    awakeningProgressByPlayerId: season.awakeningProgressByPlayerId,
    storyCrisisLog: season.storyCrisisLog,
    existingRetiredIds: baseDynasty.retiredPlayerIds,
    seasonNumberCompleted: curSeasonNum as 1 | 2,
    pinnedPlayerIds: new Set([
      ...getAnnouncedSummerBargains(season).map((b) => b.playerId),
      ...(announcedBuyout ? [announcedBuyout.player.id] : []),
    ]),
    rng,
  });

  const retiredAfterIds = evolution.report.userRetirements.map((r) => r.playerId);
  const ledgerAfterRetirees = applyOffseasonEvolutionOvrToLedger(
    markRetiredPlayersInDynastyLedger(ledgerAfterSeason, retiredAfterIds),
    [...evolution.nextUserStarters, ...evolution.nextUserBench],
  );
  const snapshotsWithRetirees =
    snapshot && retiredAfterIds.length > 0
      ? nextSnapshots.map((sn) =>
          sn.seasonNumber === snapshot.seasonNumber
            ? { ...sn, retiredAfterSeasonIds: retiredAfterIds }
            : sn,
        )
      : nextSnapshots;

  // Step 2: Finance settlement (uses finished-season squad upkeep, not post-growth next-season OVR),
  // Matchday/Ticket revenue + Deferred Commercial P&L + Expiring contracts + Big-club cash bids + Staff coach
  const leagueRank = getUserRank(season.standings, USER_CLUB_ID);
  const preSquad = [...state.starters, ...state.bench];
  const postSquad = [...evolution.nextUserStarters, ...evolution.nextUserBench];
  const matchdayBreakdown = computeSeasonMatchdayRevenue({
    leagueMatches: season.userMatchHistory ?? [],
    cupMatches: season.userCupMatchHistory ?? [],
    uclMatches: season.userUclMatchHistory ?? [],
    clubs: season.clubs,
    standings: season.standings,
    cup: season.cup,
    ucl: season.ucl,
    squad: preSquad,
    allPlayerStats: combinedStats,
    seasonNumber: curSeasonNum,
    commercialTicketDeltaM: season.commercialTicketDeltaM ?? 0,
    seasonTurnoverCount: season.seasonTurnoverCount ?? 0,
    departedCorePlayers: season.departedCorePlayers ?? [],
  });
  const finance = computeOffseasonFinanceSummary({
    leagueRank,
    leagueSize: season.standings.length || 20,
    cup: season.cup,
    ucl: season.ucl,
    squad: preSquad,
    carryOverCashM: season.budgetState?.transferCashM ?? 0,
    matchdayRevenueM: matchdayBreakdown.totalMatchdayRevenueM,
    matchdayBreakdown,
    commercialRevenueM: season.pendingCommercialRevenueM ?? 0,
    commercialDecisionLogs: season.commercialDecisionLogs ?? [],
    ...(season.clubBusiness && isClubTier(state.clubTier)
      ? {
          tierContext: {
            tier: state.clubTier,
            leagueId: season.leagueId,
            reputation: season.clubBusiness.reputation,
            debtM: season.clubBusiness.debtM,
          },
        }
      : {}),
  });
  const nextClubBusiness = settleBusinessForOffseason(season, finance);

  const prevSeasonSignedIds = collectSeasonSignedIds(season);
  const awardWinnerIds: string[] = [];
  if (season.awards?.poty?.isUserTeam) awardWinnerIds.push(season.awards.poty.playerId);
  // v12.59.0 shared 득점왕 / 도움왕: every user co-winner counts
  for (const kind of ['golden_boot', 'playmaker'] as const) {
    for (const w of getSeasonTitleWinners(season.awards, kind).winners) {
      if (w.isUserTeam) awardWinnerIds.push(w.playerId);
    }
  }
  if (season.awards?.bestDefender?.isUserTeam) awardWinnerIds.push(season.awards.bestDefender.playerId);
  if (season.globalAwards?.ballonDorWinner?.stats.isUserTeam) {
    awardWinnerIds.push(season.globalAwards.ballonDorWinner.stats.playerId);
  }
  for (const wxi of season.globalAwards?.worldBestXi ?? []) {
    if (wxi.stats.isUserTeam) awardWinnerIds.push(wxi.stats.playerId);
  }

  const userClubStatsOnly = projectStatsMapForClub(combinedStats, USER_CLUB_ID);
  const expiringContracts = buildExpiringContractsList({
    squad: postSquad,
    combinedStats: userClubStatsOnly,
    youthGraduateIds: baseDynasty.youthGraduateIds,
    prevSeasonSignedIds,
    awardWinnerIds,
    totalTeamMatches: season.totalRounds,
    announcedIds: season.expiringContractIds,
  });

  const classicContracts = buildClassicContractsList(postSquad);
  const bigClubBids = generateBigClubCashBids({
    squad: postSquad,
    combinedStats,
    userLeagueId: season.leagueId,
    userLeagueClubs: evolution.nextUserLeagueClubs,
    otherLeagues: evolution.nextOtherLeagues,
    seededSummerHint:
      season.upcomingTransferHints?.windowType === 'summer'
        ? season.upcomingTransferHints.seededMegaOffer
        : null,
    expiringPlayerIds: new Set(expiringContracts.map((c) => c.player.id)),
    announcedExpiringIds: new Set(season.expiringContractIds ?? []),
    rng,
  });
  const offeredStaffCoachIds = rollMidSeasonStaffCoachOffers({
    activeTactic: season.defaultTactic,
    rng,
  });

  // Step 3: Phase 2 Homegrown Youth Academy offseason growth (+1..+2, rare +4..+6 explosion) + refill to 3 slots
  const academyExcludeIds = new Set<string>([
    ...postSquad.filter((p): p is Player => p !== null).map((p) => p.id),
    ...evolution.nextRetiredIds,
    ...(season.freeAgentPool ?? []).map((p) => p.id),
  ]);
  const prevUsedYouthNames = mergeUsedYouthNames(
    state.usedYouthNames,
    [
      ...(season.usedYouthNames ?? []),
      ...(baseDynasty.usedYouthNames ?? []),
      ...(season.academyYouth ?? []).map((p) => p.name),
      ...postSquad.filter((p): p is Player => Boolean(p && (p.isHomegrownYouth || p.isYouthAcademy))).map((p) => p.name),
    ],
  );
  const academyBlockedNames = collectGlobalBlockedYouthNames({
    usedYouthNames: prevUsedYouthNames,
    starters: evolution.nextUserStarters,
    bench: evolution.nextUserBench,
    academyYouth: season.academyYouth ?? baseDynasty.academyYouth ?? [],
    freeAgentPool: season.freeAgentPool ?? [],
    aiRosters: evolution.nextUserAiRosters,
    otherLeagues: evolution.nextOtherLeagues,
    storyMode: state.storyMode,
  });
  const academySettlement = evaluateOffseasonAcademyGrowthAndRefill({
    academyYouth: (season.academyYouth ?? baseDynasty.academyYouth ?? []).map((p) =>
      normalizeHomegrownYouthPlayer(p, {
        userClubName: state.userClub.name,
        leagueId: season.leagueId,
      }),
    ),
    leagueId: season.leagueId,
    userClubName: state.userClub.name,
    targetSeasonNumber,
    managerTraitId: state.manager.traitId,
    userSquad: postSquad,
    excludeIds: academyExcludeIds,
    existingNames: academyBlockedNames,
    usedYouthNames: prevUsedYouthNames,
    rng,
  });
  const nextAcademyYouth = academySettlement.nextAcademyYouth;
  const nextUsedYouthNames = mergeUsedYouthNames(
    prevUsedYouthNames,
    academySettlement.newRecruits.map((p) => p.name),
  );
  const nextAcademyGrowthEvents = [
    ...academySettlement.events,
    ...(season.academyGrowthEvents ?? baseDynasty.academyGrowthEvents ?? []).map(
      normalizeAcademyGrowthEvent,
    ),
  ].slice(0, 32);
  const youthCandidates = buildYouthAcademyCandidatesFromPool({
    academyYouth: nextAcademyYouth,
    squad: postSquad,
    managerTraitId: state.manager.traitId,
  });

  // Step 4: Summer Bosman Free Agents (5~7 unique) & Relegation/Bottom-3 Buyout Sale (2~3)
  const globallyUsedIds = new Set<string>([
    ...postSquad.filter((p): p is Player => p !== null).map((p) => p.id),
    ...evolution.nextRetiredIds,
    ...(season.freeAgentPool ?? []).map((p) => p.id),
    ...(season.releasedToFaIds ?? []),
    ...getQuarantinedUserDepartedIds(season),
    ...nextAcademyYouth.map((p) => p.id),
  ]);
  for (const r of Object.values(evolution.nextUserAiRosters)) {
    for (const p of r) globallyUsedIds.add(p.id);
  }
  for (const bg of Object.values(evolution.nextOtherLeagues)) {
    if (!bg?.aiRosters) continue;
    for (const r of Object.values(bg.aiRosters)) {
      for (const p of r) globallyUsedIds.add(p.id);
    }
  }
  for (const r of Object.values(evolution.nextUclExternalRosters)) {
    for (const p of r) globallyUsedIds.add(p.id);
  }

  // v12.91.0: the bargains the late-season news announced, as long as the player is still at that club
  const summerBargains = getAnnouncedSummerBargains(season)
    .filter((b) =>
      (evolution.nextUserAiRosters[b.clubId] ??
        evolution.nextOtherLeagues[b.leagueId]?.aiRosters?.[b.clubId] ??
        []
      ).some((p) => p.id === b.playerId && !isPlayerRetiringLocked(p)),
    )
    .map(({ playerId, clubId, discountPct, bargainReason }) => ({ playerId, clubId, discountPct, bargainReason }));

  const bosmanPool = generateSummerBosmanPool({
    excludedPlayerIds: globallyUsedIds,
    seasonNumber: targetSeasonNumber,
    rng,
  });
  const buyoutTargets = generateRelegationBuyoutPool({
    userLeagueId: season.leagueId,
    userLeagueClubs: evolution.nextUserLeagueClubs,
    userLeagueStandings: season.standings,
    userAiRosters: evolution.nextUserAiRosters,
    otherLeagues: evolution.nextOtherLeagues,
    excludedPlayerIds: new Set<string>([
      ...postSquad.filter((p): p is Player => p !== null).map((p) => p.id),
      ...evolution.nextRetiredIds,
      ...getQuarantinedUserDepartedIds(season),
      ...summerBargains.map((b) => b.playerId),
    ]),
    announced: announcedBuyout
      ? {
          playerId: announcedBuyout.player.id,
          clubId: announcedBuyout.club.id,
          buyoutFeeM: announcedBuyout.buyoutFeeM,
        }
      : null,
    rng,
  });

  // Detect any former user players who transferred to rival clubs during offseason world rebuilding
  const existingFormer = baseDynasty.formerUserPlayers ?? {};
  const offseasonBetrayals: RivalBetrayalTransferEvent[] = [];
  const allClubsWithLeague: Array<{ club: Club; leagueId: LeagueId }> = [
    ...evolution.nextUserLeagueClubs.filter((c) => !c.isUser).map((c) => ({ club: c, leagueId: season.leagueId })),
    ...Object.entries(evolution.nextOtherLeagues).flatMap(([lid, bg]) =>
      bg ? bg.clubs.map((c) => ({ club: c, leagueId: lid as LeagueId })) : [],
    ),
  ];
  for (const move of evolution.report.aiTransfers) {
    const former = existingFormer[move.playerId];
    if (!former) continue;
    const destEntry = allClubsWithLeague.find((x) => x.club.name === move.toClubName);
    if (
      destEntry &&
      isRivalClub({
        club: destEntry.club,
        clubLeagueId: destEntry.leagueId,
        userLeagueId: season.leagueId,
        userLeagueStandings: season.standings,
      }) &&
      isWorthyRivalBetrayal({
        playerOvr: move.ovr,
        formerRecord: former,
        transferKind: 'subsequent_rival_move',
      })
    ) {
      offseasonBetrayals.push({
        id: `betrayal-off-s${targetSeasonNumber}-${move.playerId}`,
        playerId: move.playerId,
        playerName: move.playerName,
        position: move.position,
        ovr: move.ovr,
        age: move.age,
        fromClubName: move.fromClubName,
        toClubName: move.toClubName,
        toClubPrimaryColor: destEntry.club.primaryColor,
        toLeagueId: destEntry.leagueId,
        transferKind: 'subsequent_rival_move',
        feeM: move.feeM,
        formerRecord: former,
        round: 1,
        seasonNumber: targetSeasonNumber,
        occurredPhase: 'offseason',
        occurredRound: 0,
      });
    }
  }

  const summerNfsExcludedIds = new Set<string>([
    ...bosmanPool.map((b) => b.player.id),
    ...buyoutTargets.map((b) => b.player.id),
    ...summerBargains.map((b) => b.playerId),
  ]);
  const summerNfs = generateWindowNfsMap({
    season: {
      ...season,
      seasonNumber: targetSeasonNumber,
      clubs: evolution.nextUserLeagueClubs,
      aiRosters: evolution.nextUserAiRosters,
      otherLeagues: evolution.nextOtherLeagues,
    },
    isWinter: false,
    excludedPlayerIds: summerNfsExcludedIds,
    rng,
  });

  const wizard: OffseasonWizardState = {
    targetSeasonNumber,
    step: 1,
    prevTeamAvgOvr: evolution.report.prevStarterAvgOvr,
    prevChemistry: prevChem.total,
    agingReport: evolution.report,
    finance,
    classicContracts,
    expiringContracts,
    bigClubBids,
    offeredStaffCoachIds,
    selectedStaffCoachId: null,
    staffCoachDecisionDone: false,
    youthCandidates,
    youthDecisionDone: false,
    signedYouthPlayerId: null,
    academyOffseasonEvents: academySettlement.events,
    academyNewRecruits: academySettlement.newRecruits,
    summerAttemptsRemaining: OFFSEASON_SUMMER_MAX_ATTEMPTS,
    summerMaxAttempts: OFFSEASON_SUMMER_MAX_ATTEMPTS,
    summerHasSpun: false,
    summerRolledClubs: [],
    scoutedPosition: null,
    bosmanPool,
    buyoutTargets,
    summerBargains,
    loanReturns: loanReturnRes.returnedPlayers.map((r) => ({
      playerId: r.player.id,
      playerName: r.player.name,
      clubName: r.originClubName,
    })),
    summerAttemptedPlayerIds: [],
    summerSignedPlayerIds: [],
    summerLastMessage: null,
    pendingHijack: null,
    emergencyFillCount: 0,
    nfsPlayerIds: summerNfs.nfsPlayerIds,
    nfsReasonByPlayerId: summerNfs.nfsReasonByPlayerId,
    failedNegotiationIds: [],
    pitchedSalePlayerIds: [],
    quickSaleUsedPlayerIds: [],
  };

  const nextBudget: SeasonBudgetState = {
    ...(season.budgetState ?? createDefaultSeasonBudgetState()),
    transferCashM: finance.totalCashAfterM,
  };

  const nextOffseasonState = normalizeAllBig5ClubsTo16({
    ...state,
    phase: 'offseason',
    usedYouthNames: nextUsedYouthNames,
    starters: evolution.nextUserStarters,
    bench: evolution.nextUserBench,
    season: {
      ...season,
      clubs: evolution.nextUserLeagueClubs,
      aiRosters: evolution.nextUserAiRosters,
      otherLeagues: evolution.nextOtherLeagues,
      academyYouth: nextAcademyYouth,
      academyGrowthEvents: nextAcademyGrowthEvents,
      usedYouthNames: nextUsedYouthNames,
      budgetState: nextBudget,
      playerConditions: {},
      acquiredInCurrentWindowIds: [],
      ...(nextClubBusiness ? { clubBusiness: nextClubBusiness } : {}),
    },
    dynasty: {
      ...baseDynasty,
      isDynastyContinuation: true,
      seasonSnapshots: snapshotsWithRetirees,
      cumulativeUserClubStats: nextCumulativeStats,
      dynastyPlayerLedger: ledgerAfterRetirees,
      lifetimeAwakenedPlayerIds: Array.from(lifetimeAwakenedSet),
      retiredPlayerIds: evolution.nextRetiredIds,
      uclExternalRosters: evolution.nextUclExternalRosters,
      recentWorldTransfers: evolution.report.aiTransfers.slice(0, 8),
      rivalBetrayalEvents: [
        ...offseasonBetrayals,
        ...(baseDynasty.rivalBetrayalEvents ?? []),
      ].slice(0, 10),
      academyYouth: nextAcademyYouth,
      academyGrowthEvents: nextAcademyGrowthEvents,
      usedYouthNames: nextUsedYouthNames,
      offseason: wizard,
    },
  });

  return {
    ...nextOffseasonState,
    ...(nextOffseasonState.dynasty
      ? {
          dynasty: {
            ...nextOffseasonState.dynasty,
            freeAgentPool: nextOffseasonState.season?.freeAgentPool ?? [],
            releasedToFaIds: nextOffseasonState.season?.releasedToFaIds ?? [],
            userReleasedFaIds: nextOffseasonState.season?.userReleasedFaIds ?? [],
          },
        }
      : {}),
  };
}

/** Board verdict and unpaid deficit, written on the desk the club keeps through the summer. */
function settleBusinessForOffseason(
  season: SeasonState,
  finance: OffseasonFinanceSummary,
): ClubBusinessState | undefined {
  const biz = season.clubBusiness;
  const review = finance.boardReview;
  if (!biz || !review) return biz;
  return appendBusinessEvent(
    {
      ...biz,
      reputation: review.reputationAfter,
      debtM: finance.debtCarriedM ?? 0,
      offers: [],
      offersRound: null,
      scoutProspects: [],
      youthOffers: [],
    },
    {
      kind: 'board_review',
      round: season.totalRounds,
      sender: '이사회',
      title: review.met ? '시즌 목표 달성' : '시즌 목표 미달',
      body: `목표 ${review.targetLabel} · 최종 ${review.finalRank}위. 지원금 €${review.grantM}M을 배정합니다.`,
      cashDeltaM: review.grantM,
      tone: review.met ? 'positive' : 'negative',
    },
  );
}

export function handleOffseasonSetStep(
  state: GameState,
  step: OffseasonStep,
): GameState {
  if (!state.dynasty?.offseason) return state;
  return {
    ...state,
    dynasty: {
      ...state.dynasty,
      offseason: {
        ...state.dynasty.offseason,
        step,
      },
    },
  };
}

/**
 * v11.2.0: Resolves any expiring contract (Era Classic or active key/signing/unhappy/veteran player).
 * - 'renewed': deducts renewalCostM and retains player on squad.
 * - 'released': removes player from squad (sole GK guarded), records in `formerUserPlayers`,
 *   places active FA directly into a Big-5 rival/top club's real `aiRosters` (updating att/mid/def),
 *   and logs a `RivalBetrayalTransferEvent` if destination is a rival club!
 */
export function handleOffseasonDecideExpiringContract(
  state: GameState,
  playerId: string,
  decision: 'renewed' | 'released',
  _rng: () => number = Math.random,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const expiringList = off.expiringContracts ?? [];
  const expItem = expiringList.find((c) => c.player.id === playerId);
  const classicItem = off.classicContracts.find((c) => c.player.id === playerId);

  if (!expItem && !classicItem) return state;
  if (expItem && expItem.decision !== 'pending') return state;
  if (!expItem && classicItem && classicItem.decision !== 'pending') return state;

  const targetPlayer = expItem?.player ?? classicItem!.player;
  const renewalCostM = expItem?.renewalCostM ?? classicItem!.renewalCostM;
  const cashM = state.season.budgetState?.transferCashM ?? 0;

  if (decision === 'renewed') {
    if (cashM < renewalCostM) return state;
    const nextExpiring = expiringList.map((c) =>
      c.player.id === playerId ? { ...c, decision: 'renewed' as const } : c,
    );
    const nextClassics = off.classicContracts.map((c) =>
      c.player.id === playerId ? { ...c, decision: 'renewed' as const } : c,
    );
    // Auto-remove any big-club sale offer for the same player once renewed
    const nextBids = off.bigClubBids.filter((b) => b.player.id !== playerId);
    return {
      ...state,
      season: {
        ...state.season,
        budgetState: deductTransferCash(state.season.budgetState, renewalCostM),
      },
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          expiringContracts: nextExpiring,
          classicContracts: nextClassics,
          bigClubBids: nextBids,
        },
      },
    };
  }

  // Sole GK guard
  const gkCount = countSquadGoalkeepers(state.starters, state.bench);
  if (targetPlayer.position === 'GK' && gkCount <= 1) return state;

  const removed = removePlayerFromSquadById(state.starters, state.bench, playerId);
  const departedPlayer = removed.removed ?? targetPlayer;

  // v12.88/v12.89 He really signs for another Big-5 club, as the Step 2 copy says, and never shows up
  // in the user's own free-agent market (re-signing him there used to cost less than the renewal)
  const nextSeason = registerUserReleasedPlayer(state, state.season, departedPlayer);

  const prevSnap = state.dynasty.seasonSnapshots[state.dynasty.seasonSnapshots.length - 1];
  const wonTrophy = Boolean(prevSnap && prevSnap.trophies.length > 0);
  const curSeasonNum = (off.targetSeasonNumber - 1) as DynastySeasonNumber;

  const formerRecFinal = buildFormerUserPlayerRecord({
    player: departedPlayer,
    departedSeason: curSeasonNum,
    departureType: 'fa_release',
    cumulativeStats: state.dynasty.cumulativeUserClubStats,
    wonTrophyWithUser: wonTrophy,
    youthGraduateIds: state.dynasty.youthGraduateIds,
  });

  const nextExpiring = expiringList.map((c) =>
    c.player.id === playerId
      ? {
          ...c,
          decision: 'released' as const,
        }
      : c,
  );
  const nextClassics = off.classicContracts.map((c) =>
    c.player.id === playerId ? { ...c, decision: 'released' as const } : c,
  );
  // Also auto-remove any big-club bid for the same player who just left on FA
  const nextBids = off.bigClubBids.filter((b) => b.player.id !== playerId);

  return dedupeRosterPools({
    ...state,
    starters: removed.starters,
    bench: removed.bench,
    season: nextSeason,
    dynasty: {
      ...state.dynasty,
      formerUserPlayers: {
        ...state.dynasty.formerUserPlayers,
        [departedPlayer.id]: formerRecFinal,
      },
      freeAgentPool: nextSeason.freeAgentPool ?? [],
      releasedToFaIds: nextSeason.releasedToFaIds ?? [],
      offseason: {
        ...off,
        expiringContracts: nextExpiring,
        classicContracts: nextClassics,
        bigClubBids: nextBids,
      },
    },
  });
}

export function handleOffseasonDecideClassic(
  state: GameState,
  playerId: string,
  decision: 'renewed' | 'released',
): GameState {
  return handleOffseasonDecideExpiringContract(state, playerId, decision);
}

export function handleOffseasonDecideBigClubBid(
  state: GameState,
  bidId: string,
  decision: 'accepted' | 'rejected',
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const bid = off.bigClubBids.find((b) => b.id === bidId);
  if (!bid || bid.status !== 'pending') return state;

  if (decision === 'rejected') {
    const nextBids = off.bigClubBids.map((b) =>
      b.id === bidId ? { ...b, status: decision } : b,
    );
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          bigClubBids: nextBids,
        },
      },
    };
  }

  // Guard: never sell a player whose expiring contract was already decided (e.g., renewed)
  const alreadyDecidedContract =
    (off.expiringContracts ?? []).some(
      (c) => c.player.id === bid.player.id && c.decision !== 'pending',
    ) ||
    off.classicContracts.some(
      (c) => c.player.id === bid.player.id && c.decision !== 'pending',
    );
  if (alreadyDecidedContract) return state;

  // Guard: never sell sole GK
  const gkCount = countSquadGoalkeepers(state.starters, state.bench);
  if (bid.player.position === 'GK' && gkCount <= 1) return state;

  const removed = removePlayerFromSquadById(state.starters, state.bench, bid.player.id);
  if (!removed.removed) return state;

  const nextBids = off.bigClubBids
    .filter((b) => b.id === bidId || b.player.id !== bid.player.id)
    .map((b) => (b.id === bidId ? { ...b, status: 'accepted' as const } : b));

  const nextSeasonWithAi = addPlayerToAiClubRoster({
    season: state.season,
    targetClub: bid.buyingClub,
    targetLeagueId: bid.buyingLeagueId,
    player: removed.removed,
  });

  const prevCash = nextSeasonWithAi.budgetState?.transferCashM ?? 0;
  const bidProceeds = computeSaleNetProceeds(bid.offerCashM);
  const nextBudget: SeasonBudgetState = {
    ...(nextSeasonWithAi.budgetState ?? createDefaultSeasonBudgetState()),
    transferCashM: prevCash + bidProceeds.netProceedsM,
  };

  // Auto-remove any overlapping contract renewal entry for the sold player
  const nextExpiring = (off.expiringContracts ?? []).filter(
    (c) => c.player.id !== bid.player.id,
  );
  const nextClassics = off.classicContracts.filter(
    (c) => c.player.id !== bid.player.id,
  );

  const prevSnap = state.dynasty.seasonSnapshots[state.dynasty.seasonSnapshots.length - 1];
  const formerRec = buildFormerUserPlayerRecord({
    player: removed.removed,
    departedSeason: (off.targetSeasonNumber - 1) as DynastySeasonNumber,
    departureType: 'big_club_sale',
    cumulativeStats: state.dynasty.cumulativeUserClubStats,
    wonTrophyWithUser: Boolean(prevSnap && prevSnap.trophies.length > 0),
    youthGraduateIds: state.dynasty.youthGraduateIds,
    initialDestinationClubName: bid.buyingClub.name,
  });

  const nextWorldTransfers: AiOffseasonTransferLog[] = [
    {
      playerId: removed.removed.id,
      playerName: removed.removed.name,
      ovr: removed.removed.ovr,
      age: getPlayerAge(removed.removed),
      position: removed.removed.position,
      fromClubName: state.userClub.name,
      toClubName: bid.buyingClub.name,
      leagueId: bid.buyingLeagueId,
      feeM: bid.offerCashM,
      seasonNumber: off.targetSeasonNumber,
      occurredPhase: 'offseason' as const,
      occurredRound: 0,
    },
    ...(state.dynasty.recentWorldTransfers ?? []),
  ].slice(0, 12);

  const nextBetrayals: RivalBetrayalTransferEvent[] = [
    ...(state.dynasty.rivalBetrayalEvents ?? []),
  ];
  if (
    isRivalClub({
      club: bid.buyingClub,
      clubLeagueId: bid.buyingLeagueId,
      userLeagueId: state.season.leagueId,
      userLeagueStandings: state.season.standings,
    }) &&
    isWorthyRivalBetrayal({
      playerOvr: removed.removed.ovr,
      formerRecord: formerRec,
      transferKind: 'direct_sale',
    })
  ) {
    nextBetrayals.unshift({
      id: `betrayal-sale-s${off.targetSeasonNumber}-${removed.removed.id}`,
      playerId: removed.removed.id,
      playerName: removed.removed.name,
      position: removed.removed.position,
      ovr: removed.removed.ovr,
      age: getPlayerAge(removed.removed),
      fromClubName: state.userClub.name,
      toClubName: bid.buyingClub.name,
      toClubPrimaryColor: bid.buyingClub.primaryColor,
      toLeagueId: bid.buyingLeagueId,
      transferKind: 'direct_sale',
      feeM: bid.offerCashM,
      formerRecord: formerRec,
      round: 1,
      seasonNumber: off.targetSeasonNumber,
      occurredPhase: 'offseason',
      occurredRound: 0,
    });
  }

  return {
    ...state,
    starters: removed.starters,
    bench: removed.bench,
    season: {
      ...nextSeasonWithAi,
      budgetState: nextBudget,
    },
    dynasty: {
      ...state.dynasty,
      formerUserPlayers: {
        ...state.dynasty.formerUserPlayers,
        [removed.removed.id]: formerRec,
      },
      recentWorldTransfers: nextWorldTransfers,
      rivalBetrayalEvents: nextBetrayals.slice(0, 10),
      offseason: {
        ...off,
        expiringContracts: nextExpiring,
        classicContracts: nextClassics,
        bigClubBids: nextBids,
      },
    },
  };
}

export function handleOffseasonMarkPlayerListed(
  state: GameState,
  playerId: string,
): GameState {
  if (!state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const prevAttempted = off.listedAttemptedPlayerIds ?? [];
  if (prevAttempted.includes(playerId)) return state;
  return {
    ...state,
    dynasty: {
      ...state.dynasty,
      offseason: {
        ...off,
        listedAttemptedPlayerIds: [...prevAttempted, playerId],
      },
    },
  };
}

export function handleOffseasonSellListedPlayer(
  state: GameState,
  payload: {
    playerId: string;
    buyingClub: Club;
    buyingLeagueId: LeagueId;
    offerCashM: number;
  },
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const { playerId, buyingClub, buyingLeagueId, offerCashM } = payload;

  const targetPlayer =
    [...state.starters, ...state.bench].find((p) => p?.id === playerId) ?? null;
  if (!targetPlayer) return state;

  // Guard: never sell sole GK
  const gkCount = countSquadGoalkeepers(state.starters, state.bench);
  if (targetPlayer.position === 'GK' && gkCount <= 1) return state;

  // Guard: never sell retiring-locked players
  if (targetPlayer.isRetiringThisSeason) return state;

  // v12.80.0: the fee can never top the band the listing screen offers
  //   (v12.81.0: the full band — a club may ignore an expiring contract and pay it all)
  const listingBand = estimateOffseasonListingValuation(
    targetPlayer,
    state.season.allPlayerStats?.[playerId],
    off.targetSeasonNumber,
  );
  const listingCeilingM =
    listingBand.expectedMaxM +
    Math.ceil((listingBand.expectedMaxM - listingBand.expectedMinM) * 0.05) +
    1;
  const safeOfferCashM = Math.max(
    0,
    Math.min(listingCeilingM, Number.isFinite(offerCashM) ? offerCashM : 0),
  );

  const removed = removePlayerFromSquadById(state.starters, state.bench, playerId);
  if (!removed.removed) return state;

  const nextSeasonWithAi = addPlayerToAiClubRoster({
    season: state.season,
    targetClub: buyingClub,
    targetLeagueId: buyingLeagueId,
    player: removed.removed,
  });

  const prevCash = nextSeasonWithAi.budgetState?.transferCashM ?? 0;
  const listedProceeds = computeSaleNetProceeds(safeOfferCashM);
  const nextBudget: SeasonBudgetState = {
    ...(nextSeasonWithAi.budgetState ?? createDefaultSeasonBudgetState()),
    transferCashM: prevCash + listedProceeds.netProceedsM,
  };

  // Clean up any overlapping contract renewal or big-club bid entries for this sold player
  const nextExpiring = (off.expiringContracts ?? []).filter(
    (c) => c.player.id !== playerId,
  );
  const nextClassics = off.classicContracts.filter(
    (c) => c.player.id !== playerId,
  );
  const nextBids = off.bigClubBids.filter((b) => b.player.id !== playerId);

  const prevAttempted = off.listedAttemptedPlayerIds ?? [];
  const nextAttempted = prevAttempted.includes(playerId)
    ? prevAttempted
    : [...prevAttempted, playerId];
  const prevSold = off.listedSoldPlayerIds ?? [];
  const nextSold = prevSold.includes(playerId) ? prevSold : [...prevSold, playerId];

  const prevSnap = state.dynasty.seasonSnapshots[state.dynasty.seasonSnapshots.length - 1];
  const formerRec = buildFormerUserPlayerRecord({
    player: removed.removed,
    departedSeason: (off.targetSeasonNumber - 1) as DynastySeasonNumber,
    departureType: 'big_club_sale',
    cumulativeStats: state.dynasty.cumulativeUserClubStats,
    wonTrophyWithUser: Boolean(prevSnap && prevSnap.trophies.length > 0),
    youthGraduateIds: state.dynasty.youthGraduateIds,
    initialDestinationClubName: buyingClub.name,
  });

  const nextWorldTransfers: AiOffseasonTransferLog[] = [
    {
      playerId: removed.removed.id,
      playerName: removed.removed.name,
      ovr: removed.removed.ovr,
      age: getPlayerAge(removed.removed),
      position: removed.removed.position,
      fromClubName: state.userClub.name,
      toClubName: buyingClub.name,
      leagueId: buyingLeagueId,
      feeM: Math.max(0, Math.round(safeOfferCashM)),
      seasonNumber: off.targetSeasonNumber,
      occurredPhase: 'offseason' as const,
      occurredRound: 0,
    },
    ...(state.dynasty.recentWorldTransfers ?? []),
  ].slice(0, 12);

  const nextBetrayals: RivalBetrayalTransferEvent[] = [
    ...(state.dynasty.rivalBetrayalEvents ?? []),
  ];
  if (
    isRivalClub({
      club: buyingClub,
      clubLeagueId: buyingLeagueId,
      userLeagueId: state.season.leagueId,
      userLeagueStandings: state.season.standings,
    }) &&
    isWorthyRivalBetrayal({
      playerOvr: removed.removed.ovr,
      formerRecord: formerRec,
      transferKind: 'direct_sale',
    })
  ) {
    nextBetrayals.unshift({
      id: `betrayal-listsale-s${off.targetSeasonNumber}-${removed.removed.id}`,
      playerId: removed.removed.id,
      playerName: removed.removed.name,
      position: removed.removed.position,
      ovr: removed.removed.ovr,
      age: getPlayerAge(removed.removed),
      fromClubName: state.userClub.name,
      toClubName: buyingClub.name,
      toClubPrimaryColor: buyingClub.primaryColor,
      toLeagueId: buyingLeagueId,
      transferKind: 'direct_sale',
      feeM: Math.max(0, Math.round(safeOfferCashM)),
      formerRecord: formerRec,
      round: 1,
      seasonNumber: off.targetSeasonNumber,
      occurredPhase: 'offseason',
      occurredRound: 0,
    });
  }

  return {
    ...state,
    starters: removed.starters,
    bench: removed.bench,
    season: {
      ...nextSeasonWithAi,
      budgetState: nextBudget,
    },
    dynasty: {
      ...state.dynasty,
      formerUserPlayers: {
        ...state.dynasty.formerUserPlayers,
        [removed.removed.id]: formerRec,
      },
      recentWorldTransfers: nextWorldTransfers,
      rivalBetrayalEvents: nextBetrayals.slice(0, 10),
      offseason: {
        ...off,
        expiringContracts: nextExpiring,
        classicContracts: nextClassics,
        bigClubBids: nextBids,
        listedAttemptedPlayerIds: nextAttempted,
        listedSoldPlayerIds: nextSold,
      },
    },
  };
}

export function handleOffseasonSelectStaffCoach(
  state: GameState,
  coachId: StaffCoachId | null,
): GameState {
  if (!state.dynasty?.offseason) return state;
  return {
    ...state,
    dynasty: {
      ...state.dynasty,
      offseason: {
        ...state.dynasty.offseason,
        selectedStaffCoachId: coachId,
        staffCoachDecisionDone: true,
      },
    },
  };
}

export function handleOffseasonDecideYouth(
  state: GameState,
  candidatePlayerId: string | null,
  releasePlayerId?: string,
): GameState {
  if (!state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  if (off.youthDecisionDone) return state;

  if (!candidatePlayerId) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          youthDecisionDone: true,
          signedYouthPlayerId: null,
        },
      },
    };
  }

  const cand = off.youthCandidates.find((c) => c.player.id === candidatePlayerId);
  if (!cand) return state;

  // Phase 2: When candidate lives in season.academyYouth, delegate to unified atomic call-up
  if (state.season?.academyYouth?.some((p) => p.id === candidatePlayerId)) {
    const res = executeAcademyYouthCallUp(state, {
      youthPlayerId: candidatePlayerId,
      releasePlayerId,
    });
    return res.promotedPlayer ? res.state : state;
  }

  const totalCount = countSquadPlayers(state.starters, state.bench);
  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];
  let nextSeason = state.season;

  if (totalCount >= 16) {
    if (!releasePlayerId) return state;
    const all = [...nextStarters, ...nextBench].filter((p): p is Player => p !== null);
    const targetRelease = all.find((p) => p.id === releasePlayerId);
    if (!targetRelease) return state;
    // Sole GK protection!
    const gkCount = countSquadGoalkeepers(nextStarters, nextBench);
    if (targetRelease.position === 'GK' && cand.player.position !== 'GK' && gkCount <= 1) {
      return state;
    }
    const removed = removePlayerFromSquadById(nextStarters, nextBench, releasePlayerId);
    nextStarters = removed.starters;
    nextBench = removed.bench;
    if (nextSeason && removed.removed) {
      nextSeason = registerUserReleasedPlayer(state, nextSeason, removed.removed);
    }
  }

  const inserted = insertPlayerIntoEmptySlot(nextStarters, nextBench, cand.player, state.formation);
  if (!inserted.inserted) return state;

  return dedupeRosterPools({
    ...state,
    starters: inserted.starters,
    bench: inserted.bench,
    ...(nextSeason ? { season: nextSeason } : {}),
    dynasty: {
      ...state.dynasty,
      youthGraduateIds: [...state.dynasty.youthGraduateIds, cand.player.id],
      ...(nextSeason
        ? {
            freeAgentPool: nextSeason.freeAgentPool ?? [],
            releasedToFaIds: nextSeason.releasedToFaIds ?? [],
          }
        : {}),
      offseason: {
        ...off,
        youthDecisionDone: true,
        signedYouthPlayerId: cand.player.id,
      },
    },
  });
}

export function handleOffseasonSpinSummerClubs(
  state: GameState,
  preferredPosition?: Position,
  rng: () => number = Math.random,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const season = state.season;

  const availableCashM = season.budgetState?.transferCashM ?? 0;
  if (preferredPosition && availableCashM < POSITION_SCOUT_COST_M) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: `포지션 집중 스카우팅 자금이 부족합니다. (필요 €${POSITION_SCOUT_COST_M}M / 보유 €${availableCashM}M)`,
        },
      },
    };
  }

  const ownedIds = new Set<string>(
    [...state.starters, ...state.bench]
      .filter((p): p is Player => p !== null)
      .map((p) => p.id),
  );
  const excludeIds = new Set<string>([
    ...ownedIds,
    ...state.dynasty.retiredPlayerIds,
    ...getQuarantinedUserDepartedIds(season),
  ]);

  const userRank = getUserRank(season.standings, USER_CLUB_ID);
  const clubs = spinTransferClubs({
    currentRound: 0,
    totalRounds: season.totalRounds,
    windowIndex: 1,
    userLeagueId: season.leagueId,
    userRank,
    standings: season.standings,
    otherLeagues: season.otherLeagues,
    ownedIds: excludeIds,
    legendBonusActive: false,
    aiRosters: season.aiRosters,
    allPlayerStats: season.allPlayerStats,
    championBonusActive: userRank === 1,
    preferredPosition,
    rng,
  });

  const nextBudget = preferredPosition
    ? deductTransferCash(season.budgetState, POSITION_SCOUT_COST_M)
    : season.budgetState;

  return {
    ...state,
    season: {
      ...season,
      budgetState: nextBudget,
    },
    dynasty: {
      ...state.dynasty,
      offseason: {
        ...off,
        summerHasSpun: true,
        summerRolledClubs: clubs,
        scoutedPosition: preferredPosition ?? null,
        summerLastMessage: preferredPosition
          ? `🎯 ${preferredPosition} 집중 스카우팅 완료 (-€${POSITION_SCOUT_COST_M}M) · 해당 포지션 강호 3구단이 추첨되었습니다!`
          : null,
      },
    },
  };
}

/**
 * Cash-only signing in Offseason Step 4 when squad has open slots (< 16).
 */
export function handleOffseasonAttemptCashSigning(
  state: GameState,
  targetPlayerId: string,
  extraCashOfferM = 0,
  rng: () => number = Math.random,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  if (off.pendingHijack || off.summerAttemptsRemaining <= 0) return state;
  if (countSquadPlayers(state.starters, state.bench) >= 16) return state;

  let foundOffer: (typeof off.summerRolledClubs)[number] | null = null;
  let foundTarget: (typeof off.summerRolledClubs)[number]['squad'][number] | null = null;
  for (const clubOffer of off.summerRolledClubs) {
    const t = clubOffer.squad.find((s) => s.player.id === targetPlayerId);
    if (t) {
      foundOffer = clubOffer;
      foundTarget = t;
      break;
    }
  }
  if (!foundOffer || !foundTarget) return state;

  const availableCashM = state.season.budgetState?.transferCashM ?? 0;
  const userRank = getUserRank(state.season.standings, USER_CLUB_ID);
  const evalRes = evaluateOffseasonCashSigning({
    target: foundTarget,
    availableCashM,
    extraCashOfferM,
    userRankAtPrevSeason: userRank,
    championBonusActive: userRank === 1,
  });

  if (!evalRes.canAttempt) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: evalRes.blockedReason ?? '영입 조건이 충족되지 않았습니다.',
        },
      },
    };
  }

  const nextAttempts = Math.max(0, off.summerAttemptsRemaining - 1);
  const succeeded = rng() * 100 < evalRes.signingChance;

  if (!succeeded) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerAttemptsRemaining: nextAttempts,
          summerAttemptedPlayerIds: [...off.summerAttemptedPlayerIds, foundTarget.player.id],
          summerLastMessage: `협상 결렬: ${foundTarget.player.name} 영입에 실패했습니다. (성사 확률 ${evalRes.signingChance}%)`,
        },
      },
    };
  }

  // Roll AI Big-Club Hijacking on OVR 84+ or shock bargain!
  const hijack = rollTransferHijackingEvent({
    targetPlayer: foundTarget.player,
    sellingClubName: foundTarget.clubName,
    sellingLeagueId: foundTarget.leagueId,
    isShockBargain: foundTarget.isShockBargain,
    originalCashOfferM: evalRes.totalCostM,
    isOffseasonCashOnly: true,
    rng,
  });

  if (hijack) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerAttemptsRemaining: nextAttempts,
          pendingHijack: hijack,
          summerLastMessage: hijack.headline,
        },
      },
    };
  }

  // Complete cash-only signing (v12.41: the real pre-signing club is kept in formerClubs)
  const signedPlayer: Player = {
    ...foundTarget.player,
    club: state.userClub.name,
    formerClubs: appendFormerClubOnTransfer(foundTarget.player, state.userClub.name),
  };
  const inserted = insertPlayerIntoEmptySlot(state.starters, state.bench, signedPlayer, state.formation);
  const ownedIds = new Set<string>(
    [...inserted.starters, ...inserted.bench]
      .filter((p): p is Player => p !== null)
      .map((p) => p.id),
  );
  const nextSeason = removePlayerFromSellingAiClub({
    season: {
      ...state.season,
      budgetState: deductTransferCash(state.season.budgetState, evalRes.totalCostM),
    },
    playerId: foundTarget.player.id,
    excludeIds: new Set([...ownedIds, ...state.dynasty.retiredPlayerIds]),
  });

  return {
    ...state,
    starters: inserted.starters,
    bench: inserted.bench,
    season: nextSeason,
    dynasty: {
      ...state.dynasty,
      offseason: {
        ...off,
        summerAttemptsRemaining: nextAttempts,
        summerSignedPlayerIds: [...off.summerSignedPlayerIds, foundTarget.player.id],
        summerLastMessage: `✅ ${foundTarget.player.name}(OVR ${foundTarget.player.ovr}) €${evalRes.totalCostM}M 현금 영입 완료!`,
      },
    },
  };
}

/**
 * 1:1 / multi-player swap trade in Offseason Step 4 once squad is full (16/16).
 */
export function handleOffseasonAttemptSummerTrade(
  state: GameState,
  params: {
    clubReelIndex: number;
    userSentPlayerIds: string[];
    aiTargetPlayerIds: string[];
    aiFillerPlayerIds?: string[];
    cashOfferM?: number;
  },
  rng: () => number = Math.random,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  if (off.pendingHijack || off.summerAttemptsRemaining <= 0) return state;

  const clubOffer = off.summerRolledClubs.find((c) => c.reelIndex === params.clubReelIndex);
  if (!clubOffer || !clubOffer.club || clubOffer.isLegendSlot) return state;

  const allUser = [...state.starters, ...state.bench].filter((p): p is Player => p !== null);
  const userSent = params.userSentPlayerIds
    .map((id) => allUser.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));
  const aiTargets = params.aiTargetPlayerIds
    .map((id) => clubOffer.squad.find((s) => s.player.id === id)?.player)
    .filter((p): p is Player => Boolean(p));

  const ownedIds = new Set(allUser.map((p) => p.id));
  const liveAiRoster =
    clubOffer.leagueId === state.season.leagueId
      ? state.season.aiRosters[clubOffer.club.id] ?? []
      : state.season.otherLeagues?.[clubOffer.leagueId as LeagueId]?.aiRosters?.[clubOffer.club.id] ?? [];
  const squad16 = buildAiClubSquad16({
    club: clubOffer.club,
    leagueId: clubOffer.leagueId as LeagueId,
    liveAiRoster,
    ownedIds,
    excludeIds: new Set([...ownedIds, ...state.dynasty.retiredPlayerIds]),
  }).all16;

  const aiFillers = (params.aiFillerPlayerIds ?? [])
    .map(
      (id) =>
        squad16.find((p) => p.id === id) ??
        clubOffer.squad.find((s) => s.player.id === id)?.player,
    )
    .filter((p): p is Player => Boolean(p));
  const allIncoming = [...aiTargets, ...aiFillers];

  if (userSent.length === 0 || aiTargets.length === 0 || userSent.length !== allIncoming.length) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: '16인 정원 유지를 위해 보내는 선수와 받는 선수 인원을 동일하게 맞춰주세요.',
        },
      },
    };
  }

  // Sole GK guard
  const remainingGks =
    countSquadGoalkeepers(state.starters, state.bench) -
    userSent.filter((p) => p.position === 'GK').length +
    allIncoming.filter((p) => p.position === 'GK').length;
  if (remainingGks < 1) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: '하나뿐인 골키퍼는 다른 골키퍼를 받지 않고는 내줄 수 없습니다.',
        },
      },
    };
  }

  const availableCashM = state.season.budgetState?.transferCashM ?? 0;
  const safeCash = Math.max(0, Math.min(Math.round(params.cashOfferM ?? 0), availableCashM));
  const aiNeeds = analyzeClubPositionNeeds(squad16);
  const shockIds = new Set(
    clubOffer.squad.filter((s) => s.isShockBargain).map((s) => s.player.id),
  );
  const userRank = getUserRank(state.season.standings, USER_CLUB_ID);

  const evaluation = evaluateTradePackage({
    userSentPlayers: userSent,
    aiTargetPlayers: aiTargets,
    aiFillerPlayers: aiFillers,
    aiClub: clubOffer.club,
    aiRoster: squad16,
    aiNeeds,
    userSquad: allUser,
    userRank,
    userLeagueSize: state.season.standings.length || 20,
    aiClubRank: clubOffer.clubRank,
    aiLeagueSize: clubOffer.leagueSize,
    allPlayerStats: state.season.allPlayerStats,
    championBonusActive: userRank === 1,
    shockBargainIds: shockIds,
    cashOfferM: safeCash,
  });

  if (evaluation.blockedReason) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: evaluation.blockedReason,
        },
      },
    };
  }

  const nextAttempts = Math.max(0, off.summerAttemptsRemaining - 1);
  if (rng() * 100 >= evaluation.acceptanceChance) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerAttemptsRemaining: nextAttempts,
          summerLastMessage: `${josa(clubOffer.club.name, '이/가')} 트레이드를 거절했습니다. (성사 확률 ${evaluation.acceptanceChance}%)`,
        },
      },
    };
  }

  // Check hijacking on primary star target
  const topTarget = [...aiTargets].sort((a, b) => b.ovr - a.ovr)[0];
  const hijack = rollTransferHijackingEvent({
    targetPlayer: topTarget,
    sellingClubName: clubOffer.club.name,
    sellingLeagueId: clubOffer.leagueId,
    isShockBargain: shockIds.has(topTarget.id),
    userSentPlayerIds: userSent.map((p) => p.id),
    originalCashOfferM: safeCash,
    isOffseasonCashOnly: false,
    rng,
  });

  if (hijack) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerAttemptsRemaining: nextAttempts,
          pendingHijack: hijack,
          summerLastMessage: hijack.headline,
        },
      },
    };
  }

  // Execute clean 1:1 / N:N / N:1+filler swap
  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];
  for (let i = 0; i < userSent.length; i += 1) {
    const outId = userSent[i].id;
    const inPlayer: Player = {
      ...allIncoming[i],
      club: state.userClub.name,
      formerClubs: appendFormerClubOnTransfer(allIncoming[i], state.userClub.name),
    };
    const sIdx = nextStarters.findIndex((p) => p?.id === outId);
    if (sIdx !== -1) nextStarters[sIdx] = inPlayer;
    else {
      const bIdx = nextBench.findIndex((p) => p?.id === outId);
      if (bIdx !== -1) nextBench[bIdx] = inPlayer;
    }
  }

  let nextSeason: SeasonState = {
    ...state.season,
    budgetState: deductTransferCash(state.season.budgetState, safeCash),
  };
  for (const p of userSent) {
    nextSeason = addPlayerToAiClubRoster({
      season: nextSeason,
      targetClub: clubOffer.club,
      targetLeagueId: clubOffer.leagueId as LeagueId,
      player: p,
    });
  }
  const newOwned = new Set(
    [...nextStarters, ...nextBench].filter((p): p is Player => p !== null).map((p) => p.id),
  );
  for (const t of allIncoming) {
    nextSeason = removePlayerFromSellingAiClub({
      season: nextSeason,
      playerId: t.id,
      excludeIds: new Set([...newOwned, ...state.dynasty.retiredPlayerIds]),
    });
  }

  const nextFormer = { ...state.dynasty.formerUserPlayers };
  const nextBetrayals: RivalBetrayalTransferEvent[] = [
    ...(state.dynasty.rivalBetrayalEvents ?? []),
  ];
  const prevSnap =
    state.dynasty.seasonSnapshots[state.dynasty.seasonSnapshots.length - 1];
  const tradedToRival = isRivalClub({
    club: clubOffer.club,
    clubLeagueId: clubOffer.leagueId as LeagueId,
    userLeagueId: state.season.leagueId,
    userLeagueStandings: state.season.standings,
  });

  for (const p of userSent) {
    const rec = buildFormerUserPlayerRecord({
      player: p,
      departedSeason: (off.targetSeasonNumber - 1) as DynastySeasonNumber,
      departureType: 'trade',
      cumulativeStats: state.dynasty.cumulativeUserClubStats,
      wonTrophyWithUser: Boolean(prevSnap && prevSnap.trophies.length > 0),
      youthGraduateIds: state.dynasty.youthGraduateIds,
      initialDestinationClubName: clubOffer.club.name,
    });
    nextFormer[p.id] = rec;
    if (
      tradedToRival &&
      isWorthyRivalBetrayal({
        playerOvr: p.ovr,
        formerRecord: rec,
        transferKind: 'trade',
      })
    ) {
      nextBetrayals.unshift({
        id: `betrayal-trade-s${off.targetSeasonNumber}-${p.id}`,
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        ovr: p.ovr,
        age: getPlayerAge(p),
        fromClubName: state.userClub.name,
        toClubName: clubOffer.club.name,
        toClubPrimaryColor: clubOffer.club.primaryColor,
        toLeagueId: clubOffer.leagueId as LeagueId,
        transferKind: 'trade',
        feeM: 0,
        formerRecord: rec,
        round: 1,
        seasonNumber: off.targetSeasonNumber,
        occurredPhase: 'offseason',
        occurredRound: 0,
      });
    }
  }

  return {
    ...state,
    starters: nextStarters,
    bench: nextBench,
    season: nextSeason,
    dynasty: {
      ...state.dynasty,
      formerUserPlayers: nextFormer,
      rivalBetrayalEvents: nextBetrayals.slice(0, 10),
      offseason: {
        ...off,
        summerAttemptsRemaining: nextAttempts,
        summerSignedPlayerIds: [
          ...off.summerSignedPlayerIds,
          ...allIncoming.map((t) => t.id),
        ],
        summerLastMessage: `✅ ${josa(clubOffer.club.name, '와/과')} 트레이드 성사! (${aiTargets.map((t) => t.name).join(', ')} 영입)`,
      },
    },
  };
}

/** v13.1.0: the player who makes room for a Bosman or buyout signing moves to another club instead of leaving the game */
function placeReleasedForSigning(state: GameState, season: SeasonState, released: Player | null): SeasonState {
  return released ? registerUserReleasedPlayer(state, season, released) : season;
}
function offseasonFaPool(season: SeasonState): Pick<DynastyCareerState, 'freeAgentPool' | 'releasedToFaIds'> {
  return { freeAgentPool: season.freeAgentPool ?? [], releasedToFaIds: season.releasedToFaIds ?? [] };
}

/**
 * v11.2.0: Signs a Summer Bosman Free Agent (€0 transfer fee, signing bonus only).
 * - If archetype === 'bosman_marquee', GUARANTEES a 2~3 Big-Club signing-bonus bidding war (pendingHijack)!
 * - Supports empty slot insertion (< 16) OR 1-player release swap (16/16, sole GK protected).
 */
export function handleOffseasonSignBosman(
  state: GameState,
  bosmanTargetId: string,
  releasePlayerId?: string,
  rng: () => number = Math.random,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  if (off.pendingHijack || off.summerAttemptsRemaining <= 0) return state;

  const bosmanList = off.bosmanPool ?? [];
  const target = bosmanList.find((b) => b.id === bosmanTargetId);
  if (!target || target.status !== 'available') return state;

  const availableCashM = state.season.budgetState?.transferCashM ?? 0;
  if (availableCashM < target.signingBonusM) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: `이적 자금이 모자랍니다. 계약금 €${target.signingBonusM}M, 보유 €${availableCashM}M.`,
        },
      },
    };
  }

  const totalCount = countSquadPlayers(state.starters, state.bench);
  if (totalCount >= 16) {
    if (!releasePlayerId) {
      return {
        ...state,
        dynasty: {
          ...state.dynasty,
          offseason: {
            ...off,
            summerLastMessage: '스쿼드 16명이 꽉 찼습니다. 내보낼 선수 1명을 골라 주세요.',
          },
        },
      };
    }
    const all = [...state.starters, ...state.bench].filter((p): p is Player => p !== null);
    const rel = all.find((p) => p.id === releasePlayerId);
    if (!rel) return state;
    const gkCount = countSquadGoalkeepers(state.starters, state.bench);
    if (rel.position === 'GK' && target.player.position !== 'GK' && gkCount <= 1) {
      return {
        ...state,
        dynasty: {
          ...state.dynasty,
          offseason: {
            ...off,
            summerLastMessage: '하나뿐인 골키퍼는 내보낼 수 없습니다.',
          },
        },
      };
    }
  }

  const nextAttempts = Math.max(0, off.summerAttemptsRemaining - 1);

  // Bosman Marquee GUARANTEES a Big-Club signing-bonus hijack auction!
  if (target.archetype === 'bosman_marquee') {
    const hijack = rollTransferHijackingEvent({
      targetPlayer: target.player,
      sellingClubName: '자유계약 FA',
      sellingLeagueId: state.season.leagueId,
      originalCashOfferM: target.signingBonusM,
      isOffseasonCashOnly: totalCount < 16,
      isBosmanAuction: true,
      bosmanTargetId: target.id,
      releaseUserPlayerId: totalCount >= 16 ? releasePlayerId : undefined,
      rng,
    });
    if (hijack) {
      return {
        ...state,
        dynasty: {
          ...state.dynasty,
          offseason: {
            ...off,
            summerAttemptsRemaining: nextAttempts,
            pendingHijack: hijack,
            summerLastMessage: hijack.headline,
          },
        },
      };
    }
  }

  // Execute clean Bosman FA signing
  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];
  let released: Player | null = null;
  let nextFormer = { ...state.dynasty.formerUserPlayers };
  const signedPlayer: Player = {
    ...target.player,
    club: state.userClub.name,
    leagueId: state.season.leagueId,
    formerClubs: appendFormerClubOnTransfer(target.player, state.userClub.name),
    acquiredSeasonNumber: off.targetSeasonNumber,
    acquiredVia: 'bosman',
  };

  if (totalCount < 16) {
    const ins = insertPlayerIntoEmptySlot(nextStarters, nextBench, signedPlayer, state.formation);
    nextStarters = ins.starters;
    nextBench = ins.bench;
  } else if (releasePlayerId) {
    const removed = removePlayerFromSquadById(nextStarters, nextBench, releasePlayerId);
    if (removed.removed) {
      released = removed.removed;
      nextFormer = {
        ...nextFormer,
        [removed.removed.id]: buildFormerUserPlayerRecord({
          player: removed.removed,
          departedSeason: (off.targetSeasonNumber - 1) as DynastySeasonNumber,
          departureType: 'released',
          cumulativeStats: state.dynasty.cumulativeUserClubStats,
          youthGraduateIds: state.dynasty.youthGraduateIds,
        }),
      };
    }
    const ins = insertPlayerIntoEmptySlot(removed.starters, removed.bench, signedPlayer, state.formation);
    nextStarters = ins.starters;
    nextBench = ins.bench;
  }

  const nextBosman = bosmanList.map((b) =>
    b.id === bosmanTargetId ? { ...b, status: 'signed' as const } : b,
  );
  const nextSeason = placeReleasedForSigning(
    state,
    recordAcquiredInCurrentWindow(
      {
        ...state.season,
        budgetState: deductTransferCash(state.season.budgetState, target.signingBonusM),
      },
      target.player.id,
    ),
    released,
  );

  return {
    ...state,
    starters: nextStarters,
    bench: nextBench,
    season: nextSeason,
    dynasty: {
      ...state.dynasty,
      ...(released ? offseasonFaPool(nextSeason) : {}),
      formerUserPlayers: nextFormer,
      offseason: {
        ...off,
        bosmanPool: nextBosman,
        summerAttemptsRemaining: nextAttempts,
        summerSignedPlayerIds: [...off.summerSignedPlayerIds, target.player.id],
        summerLastMessage: `${josa(target.player.name, '이/가')} 계약금 €${target.signingBonusM}M에 FA로 합류했습니다. (OVR ${target.player.ovr})`,
      },
    },
  };
}

/**
 * v11.2.0: Triggers a Relegation / Bottom-3 Club Buyout Clause.
 * - 100% bypasses selling-club negotiation (never rejected by original club!).
 * - Rolls high-probability Big-Club Hijack (55~70%) because of bargain price!
 * - Supports empty slot (< 16) or 1-player release swap (16/16, sole GK guarded).
 */
export function handleOffseasonTriggerBuyout(
  state: GameState,
  buyoutTargetId: string,
  releasePlayerId?: string,
  rng: () => number = Math.random,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  if (off.pendingHijack || off.summerAttemptsRemaining <= 0) return state;

  const buyoutList = off.buyoutTargets ?? [];
  const target = buyoutList.find((b) => b.id === buyoutTargetId);
  if (!target || target.status !== 'available') return state;

  const availableCashM = state.season.budgetState?.transferCashM ?? 0;
  if (availableCashM < target.buyoutFeeM) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: `이적 자금이 모자랍니다. 바이아웃 €${target.buyoutFeeM}M, 보유 €${availableCashM}M.`,
        },
      },
    };
  }

  const totalCount = countSquadPlayers(state.starters, state.bench);
  if (totalCount >= 16) {
    if (!releasePlayerId) {
      return {
        ...state,
        dynasty: {
          ...state.dynasty,
          offseason: {
            ...off,
            summerLastMessage: '스쿼드 16명이 꽉 찼습니다. 내보낼 선수 1명을 골라 주세요.',
          },
        },
      };
    }
    const all = [...state.starters, ...state.bench].filter((p): p is Player => p !== null);
    const rel = all.find((p) => p.id === releasePlayerId);
    if (!rel) return state;
    const gkCount = countSquadGoalkeepers(state.starters, state.bench);
    if (rel.position === 'GK' && target.player.position !== 'GK' && gkCount <= 1) {
      return {
        ...state,
        dynasty: {
          ...state.dynasty,
          offseason: {
            ...off,
            summerLastMessage: '하나뿐인 골키퍼는 내보낼 수 없습니다.',
          },
        },
      };
    }
  }

  const nextAttempts = Math.max(0, off.summerAttemptsRemaining - 1);

  // High-probability (55~70%) Big-Club Hijack on bargain buyout clauses!
  const hijack = rollTransferHijackingEvent({
    targetPlayer: target.player,
    sellingClubName: target.club.name,
    sellingLeagueId: target.leagueId,
    originalCashOfferM: target.buyoutFeeM,
    isOffseasonCashOnly: totalCount < 16,
    forcedProbOverride: target.hijackChancePct / 100,
    isBuyoutDeal: true,
    buyoutTargetId: target.id,
    releaseUserPlayerId: totalCount >= 16 ? releasePlayerId : undefined,
    rng,
  });

  if (hijack) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerAttemptsRemaining: nextAttempts,
          pendingHijack: hijack,
          summerLastMessage: hijack.headline,
        },
      },
    };
  }

  // Direct buyout success!
  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];
  let released: Player | null = null;
  let nextFormer = { ...state.dynasty.formerUserPlayers };
  const signedPlayer: Player = {
    ...target.player,
    club: state.userClub.name,
    leagueId: state.season.leagueId,
    formerClubs: appendFormerClubOnTransfer(target.player, state.userClub.name),
    acquiredSeasonNumber: off.targetSeasonNumber,
    acquiredVia: 'buyout',
  };

  if (totalCount < 16) {
    const ins = insertPlayerIntoEmptySlot(nextStarters, nextBench, signedPlayer, state.formation);
    nextStarters = ins.starters;
    nextBench = ins.bench;
  } else if (releasePlayerId) {
    const removed = removePlayerFromSquadById(nextStarters, nextBench, releasePlayerId);
    if (removed.removed) {
      released = removed.removed;
      nextFormer = {
        ...nextFormer,
        [removed.removed.id]: buildFormerUserPlayerRecord({
          player: removed.removed,
          departedSeason: (off.targetSeasonNumber - 1) as DynastySeasonNumber,
          departureType: 'released',
          cumulativeStats: state.dynasty.cumulativeUserClubStats,
          youthGraduateIds: state.dynasty.youthGraduateIds,
        }),
      };
    }
    const ins = insertPlayerIntoEmptySlot(removed.starters, removed.bench, signedPlayer, state.formation);
    nextStarters = ins.starters;
    nextBench = ins.bench;
  }

  const ownedIds = new Set(
    [...nextStarters, ...nextBench].filter((p): p is Player => p !== null).map((p) => p.id),
  );
  const nextSeason = placeReleasedForSigning(
    state,
    recordAcquiredInCurrentWindow(
      removePlayerFromSellingAiClub({
        season: {
          ...state.season,
          budgetState: deductTransferCash(state.season.budgetState, target.buyoutFeeM),
        },
        playerId: target.player.id,
        excludeIds: new Set([...ownedIds, ...state.dynasty.retiredPlayerIds]),
      }),
      target.player.id,
    ),
    released,
  );

  const nextBuyouts = buyoutList.map((b) =>
    b.id === buyoutTargetId ? { ...b, status: 'signed' as const } : b,
  );

  return {
    ...state,
    starters: nextStarters,
    bench: nextBench,
    season: nextSeason,
    dynasty: {
      ...state.dynasty,
      ...(released ? offseasonFaPool(nextSeason) : {}),
      formerUserPlayers: nextFormer,
      offseason: {
        ...off,
        buyoutTargets: nextBuyouts,
        summerAttemptsRemaining: nextAttempts,
        summerSignedPlayerIds: [...off.summerSignedPlayerIds, target.player.id],
        summerLastMessage: `바이아웃 €${target.buyoutFeeM}M을 내고 ${target.club.name}의 ${josa(target.player.name, '을/를')} 데려왔습니다. (OVR ${target.player.ovr})`,
      },
    },
  };
}

/**
 * Resolves a pending Big-Club Transfer Hijack / Bosman Auction / Buyout Race during Offseason Step 4.
 */
export function handleOffseasonResolveHijack(
  state: GameState,
  matchBid: boolean,
): GameState {
  if (!state.season || !state.dynasty?.offseason?.pendingHijack) return state;
  const off = state.dynasty.offseason;
  const hijack = off.pendingHijack!;
  const availableCashM = state.season.budgetState?.transferCashM ?? 0;

  if (matchBid) {
    const totalCost = hijack.originalCashOfferM + hijack.matchCashRequiredM;
    if (availableCashM < totalCost) return state;

    // v12.8.0: Direct cash offseason hijack match (fluid 11..18 squad via executeUserAcquireFromAiClub)
    if (hijack.isOffseasonDirectCash) {
      const sellingClub: Club =
        state.season.clubs.find(
          (c) => c.id === hijack.sellingClubId || c.name === hijack.sellingClubName,
        ) ??
        Object.values(state.season.otherLeagues ?? {})
          .flatMap((bg) => bg?.clubs ?? [])
          .find(
            (c) =>
              c.id === hijack.sellingClubId || c.name === hijack.sellingClubName,
          ) ??
        hijack.hijackingClub;
      const sellingLeagueId: LeagueId =
        hijack.sellingLeagueId === 'LEGEND'
          ? state.season.leagueId
          : hijack.sellingLeagueId;
      const res = executeUserAcquireFromAiClub(state, {
        targetPlayer: hijack.targetPlayer,
        sellingClub,
        sellingLeagueId,
        feeM: totalCost,
        isLoan: false,
        initialMoralePenalty: hijack.initialMoralePenalty,
      });
      if (!res.acquiredPlayer) {
        return {
          ...state,
          dynasty: {
            ...state.dynasty,
            offseason: {
              ...off,
              pendingHijack: null,
              summerLastMessage:
                res.error ?? '맞불을 놓지 못했습니다. 명단 인원과 자금을 확인해 주세요.',
            },
          },
        };
      }
      return {
        ...res.state,
        dynasty: {
          ...res.state.dynasty!,
          freeAgentPool: res.state.season?.freeAgentPool ?? [],
          releasedToFaIds: res.state.season?.releasedToFaIds ?? [],
          offseason: {
            ...off,
            pendingHijack: null,
            summerSignedPlayerIds: [
              ...off.summerSignedPlayerIds,
              res.acquiredPlayer.id,
            ],
            summerLastMessage: `${josa(hijack.hijackingClub.name, '을/를')} 제치고 ${josa(res.acquiredPlayer.name, '을/를')} 데려왔습니다. 총 €${totalCost}M`,
          },
        },
      };
    }

    let nextStarters = [...state.starters];
    let nextBench = [...state.bench];
    let released: Player | null = null;
    /** the player of ours who goes the other way in a swap */
    let traded: Player | null = null;
    let nextFormer = { ...state.dynasty.formerUserPlayers };
    const signedPlayer: Player = {
      ...hijack.targetPlayer,
      club: state.userClub.name,
      leagueId: state.season.leagueId,
      formerClubs: appendFormerClubOnTransfer(hijack.targetPlayer, state.userClub.name),
      acquiredSeasonNumber: off.targetSeasonNumber,
      acquiredVia: hijack.isBosmanAuction
        ? 'bosman'
        : hijack.isBuyoutDeal
          ? 'buyout'
          : 'transfer',
    };

    if (hijack.isOffseasonCashOnly && countSquadPlayers(nextStarters, nextBench) < 16) {
      const ins = insertPlayerIntoEmptySlot(nextStarters, nextBench, signedPlayer, state.formation);
      nextStarters = ins.starters;
      nextBench = ins.bench;
    } else if (hijack.releaseUserPlayerId) {
      const removed = removePlayerFromSquadById(nextStarters, nextBench, hijack.releaseUserPlayerId);
      if (removed.removed) {
        released = removed.removed;
        nextFormer = {
          ...nextFormer,
          [removed.removed.id]: buildFormerUserPlayerRecord({
            player: removed.removed,
            departedSeason: (off.targetSeasonNumber - 1) as DynastySeasonNumber,
            departureType: 'released',
            cumulativeStats: state.dynasty.cumulativeUserClubStats,
            youthGraduateIds: state.dynasty.youthGraduateIds,
          }),
        };
      }
      const ins = insertPlayerIntoEmptySlot(removed.starters, removed.bench, signedPlayer, state.formation);
      nextStarters = ins.starters;
      nextBench = ins.bench;
    } else if (hijack.userSentPlayerIds.length > 0) {
      const outId = hijack.userSentPlayerIds[0];
      traded = [...nextStarters, ...nextBench].find((p) => p?.id === outId) ?? null;
      const sIdx = nextStarters.findIndex((p) => p?.id === outId);
      if (sIdx !== -1) nextStarters[sIdx] = signedPlayer;
      else {
        const bIdx = nextBench.findIndex((p) => p?.id === outId);
        if (bIdx !== -1) nextBench[bIdx] = signedPlayer;
      }
    }

    const ownedIds = new Set(
      [...nextStarters, ...nextBench].filter((p): p is Player => p !== null).map((p) => p.id),
    );
    const baseSeasonWithBudget = {
      ...state.season,
      budgetState: deductTransferCash(state.season.budgetState, totalCost),
    };
    const signedSeason = placeReleasedForSigning(
      state,
      recordAcquiredInCurrentWindow(
        hijack.isBosmanAuction
          ? baseSeasonWithBudget
          : removePlayerFromSellingAiClub({
              season: baseSeasonWithBudget,
              playerId: hijack.targetPlayer.id,
              excludeIds: new Set([...ownedIds, ...state.dynasty.retiredPlayerIds]),
            }),
        hijack.targetPlayer.id,
      ),
      released,
    );
    let nextSeason = signedSeason;
    if (traded) {
      const buyerLeagueId = hijack.sellingLeagueId === 'LEGEND' ? state.season.leagueId : hijack.sellingLeagueId;
      const buyer = (
        buyerLeagueId === state.season.leagueId
          ? state.season.clubs
          : (state.season.otherLeagues?.[buyerLeagueId]?.clubs ?? [])
      ).find((c) => c.name === hijack.sellingClubName);
      // v13.1.0: he joins the club that sold to us; before, he was in nobody's squad afterwards
      nextSeason = buyer
        ? addPlayerToAiClubRoster({ season: signedSeason, targetClub: buyer, targetLeagueId: buyerLeagueId, player: traded })
        : registerUserReleasedPlayer(state, signedSeason, traded);
      nextFormer = {
        ...nextFormer,
        [traded.id]: buildFormerUserPlayerRecord({
          player: traded,
          departedSeason: (off.targetSeasonNumber - 1) as DynastySeasonNumber,
          departureType: 'trade',
          cumulativeStats: state.dynasty.cumulativeUserClubStats,
          wonTrophyWithUser: Boolean(
            state.dynasty.seasonSnapshots[state.dynasty.seasonSnapshots.length - 1]?.trophies.length,
          ),
          youthGraduateIds: state.dynasty.youthGraduateIds,
          ...(buyer ? { initialDestinationClubName: buyer.name } : {}),
        }),
      };
    }

    const nextBosman = (off.bosmanPool ?? []).map((b) =>
      (hijack.bosmanTargetId && b.id === hijack.bosmanTargetId) ||
      b.player.id === hijack.targetPlayer.id
        ? { ...b, status: 'signed' as const }
        : b,
    );
    const nextBuyouts = (off.buyoutTargets ?? []).map((b) =>
      (hijack.buyoutTargetId && b.id === hijack.buyoutTargetId) ||
      b.player.id === hijack.targetPlayer.id
        ? { ...b, status: 'signed' as const }
        : b,
    );
    const nextSummerRolledClubs = off.summerRolledClubs.map((reel) => ({
      ...reel,
      squad: reel.squad.filter((t) => t.player.id !== hijack.targetPlayer.id),
    }));

    return {
      ...state,
      starters: nextStarters,
      bench: nextBench,
      season: nextSeason,
      dynasty: {
        ...state.dynasty,
        ...(released ? offseasonFaPool(nextSeason) : {}),
        formerUserPlayers: nextFormer,
        offseason: {
          ...off,
          summerRolledClubs: nextSummerRolledClubs,
          bosmanPool: nextBosman,
          buyoutTargets: nextBuyouts,
          pendingHijack: null,
          summerSignedPlayerIds: [...off.summerSignedPlayerIds, hijack.targetPlayer.id],
          summerLastMessage: hijack.isBosmanAuction
            ? `${josa(hijack.hijackingClub.name, '을/를')} 제치고 ${josa(hijack.targetPlayer.name, '을/를')} 데려왔습니다. 계약금 €${totalCost}M`
            : `${josa(hijack.hijackingClub.name, '을/를')} 제치고 ${josa(hijack.targetPlayer.name, '을/를')} 데려왔습니다. 총 €${totalCost}M`,
        },
      },
    };
  }

  // Withdrawn: rival big club steals the player into its real aiRosters!
  const ownedIds = new Set(
    [...state.starters, ...state.bench].filter((p): p is Player => p !== null).map((p) => p.id),
  );
  const fullExcludeIds = new Set<string>([
    ...ownedIds,
    ...state.dynasty.retiredPlayerIds,
    ...(state.season.freeAgentPool ?? []).map((p) => p.id),
    ...(state.season.academyYouth ?? []).map((p) => p.id),
  ]);
  const nextSeasonRaw = addPlayerToAiClubRoster({
    season: state.season,
    targetClub: hijack.hijackingClub,
    targetLeagueId: hijack.hijackingLeagueId,
    player: hijack.targetPlayer,
    excludeIds: fullExcludeIds,
  });
  const hijackCue = {
    id: `hijack-off-s${off.targetSeasonNumber}-${hijack.targetPlayer.id}`,
    kind: 'hijack_stolen' as const,
    round: Math.max(1, nextSeasonRaw.currentRound),
    playerId: hijack.targetPlayer.id,
    playerName: hijack.targetPlayer.name,
    position: hijack.targetPlayer.position,
    ovr: hijack.targetPlayer.ovr,
    clubName: hijack.hijackingClub.name,
    feeM: hijack.isBosmanAuction
      ? 0
      : hijack.originalCashOfferM + hijack.matchCashRequiredM,
    reason: hijack.hijackReason,
  };
  const nextSeason = {
    ...nextSeasonRaw,
    recentMarketNewsCues: [
      hijackCue,
      ...(nextSeasonRaw.recentMarketNewsCues ?? []).filter((c) => c.id !== hijackCue.id),
    ].slice(0, 12),
  };

  const nextBosman = (off.bosmanPool ?? []).map((b) =>
    (hijack.bosmanTargetId && b.id === hijack.bosmanTargetId) ||
    b.player.id === hijack.targetPlayer.id
      ? { ...b, status: 'lost' as const, lostToClubName: hijack.hijackingClub.name }
      : b,
  );
  const nextBuyouts = (off.buyoutTargets ?? []).map((b) =>
    (hijack.buyoutTargetId && b.id === hijack.buyoutTargetId) ||
    b.player.id === hijack.targetPlayer.id
      ? { ...b, status: 'lost' as const, lostToClubName: hijack.hijackingClub.name }
      : b,
  );
  const nextSummerRolledClubs = off.summerRolledClubs.map((reel) => ({
    ...reel,
    squad: reel.squad.filter((t) => t.player.id !== hijack.targetPlayer.id),
  }));

  const nextWorldTransfers: AiOffseasonTransferLog[] = [
    {
      playerId: hijack.targetPlayer.id,
      playerName: hijack.targetPlayer.name,
      ovr: hijack.targetPlayer.ovr,
      age: getPlayerAge(hijack.targetPlayer),
      position: hijack.targetPlayer.position,
      fromClubName: hijack.sellingClubName,
      toClubName: hijack.hijackingClub.name,
      leagueId: hijack.hijackingLeagueId,
      feeM: hijack.isBosmanAuction ? 0 : hijack.originalCashOfferM + hijack.matchCashRequiredM,
      round: 0,
      seasonNumber: off.targetSeasonNumber,
      occurredPhase: 'offseason' as const,
      occurredRound: 0,
    },
    ...(state.dynasty.recentWorldTransfers ?? []),
  ].slice(0, 12);
  const nextFailedNeg = Array.from(
    new Set([...(off.failedNegotiationIds ?? []), hijack.targetPlayer.id]),
  );

  return dedupeRosterPools({
    ...state,
    season: nextSeason,
    dynasty: {
      ...state.dynasty,
      freeAgentPool: nextSeason.freeAgentPool ?? [],
      releasedToFaIds: nextSeason.releasedToFaIds ?? [],
      recentWorldTransfers: nextWorldTransfers,
      offseason: {
        ...off,
        summerRolledClubs: nextSummerRolledClubs,
        bosmanPool: nextBosman,
        buyoutTargets: nextBuyouts,
        pendingHijack: null,
        failedNegotiationIds: nextFailedNeg,
        summerAttemptedPlayerIds: [...off.summerAttemptedPlayerIds, hijack.targetPlayer.id],
        summerLastMessage: hijack.isBosmanAuction
          ? `${josa(hijack.targetPlayer.name, '이/가')} 우리 대신 ${josa(hijack.hijackingClub.name, '과/와')} 계약했습니다.`
          : `${josa(hijack.targetPlayer.name, '이/가')} ${josa(hijack.hijackingClub.name, '을/를')} 택했습니다.`,
      },
    },
  });
}

/**
 * Adds a free OVR 73..75 emergency backup/FA player to prevent any 16-player or GK softlock.
 */
export function handleOffseasonEmergencyFill(
  state: GameState,
  rng: () => number = Math.random,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const totalCount = countSquadPlayers(state.starters, state.bench);
  const gkCount = countSquadGoalkeepers(state.starters, state.bench);
  if (totalCount >= 16 && gkCount >= 1) return state;

  const backup: Player = {
    ...generateEmergencyBackupPlayer({
      leagueId: state.season.leagueId,
      userClubName: state.userClub.name,
      squad: [...state.starters, ...state.bench],
      index: off.emergencyFillCount + 1,
      rng,
    }),
    acquiredSeasonNumber: off.targetSeasonNumber,
    acquiredVia: 'fa',
  };

  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];

  if (totalCount < 16) {
    const ins = insertPlayerIntoEmptySlot(nextStarters, nextBench, backup, state.formation);
    nextStarters = ins.starters;
    nextBench = ins.bench;
  } else if (gkCount === 0) {
    // 16 outfield players, 0 GK -> replace lowest-OVR bench slot with emergency GK
    const lowestBenchIdx = nextBench.reduce(
      (minIdx, p, idx) =>
        p && (!nextBench[minIdx] || p.ovr < nextBench[minIdx]!.ovr) ? idx : minIdx,
      0,
    );
    nextBench[lowestBenchIdx] = backup;
  }

  return {
    ...state,
    starters: nextStarters,
    bench: nextBench,
    season: recordAcquiredInCurrentWindow(state.season, backup.id),
    dynasty: {
      ...state.dynasty,
      offseason: {
        ...off,
        emergencyFillCount: off.emergencyFillCount + 1,
        summerSignedPlayerIds: [...off.summerSignedPlayerIds, backup.id],
        summerLastMessage: `긴급 충원 완료: ${backup.name} (${backup.position} · OVR ${backup.ovr}) 무료 합류`,
      },
    },
  };
}

/**
 * Phase 1 unified cash-only summer purchase from any of the 95 European clubs (regular market price, 0% winter premium).
 * v12.8.0: Enforces engine-level NFS lock, failedNegotiationIds lock, and popular-target hijacking with strict counter-offer mutual exclusion.
 */
export function handleOffseasonDirectCashBuy(
  state: GameState,
  params: {
    targetPlayer: Player;
    sellingClub: Club;
    sellingLeagueId: LeagueId;
    feeM: number;
    skipHijackCheck?: boolean;
    acceptedFromCounterOffer?: boolean;
    rollHijack?: boolean;
    isBargainDeal?: boolean;
    initialMoralePenalty?: -1 | -2;
  },
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  if (off.pendingHijack) return state;

  // Engine-level NFS lock
  if (isPlayerMarkedNfs(params.targetPlayer.id, off.nfsPlayerIds)) {
    const nfsReason =
      off.nfsReasonByPlayerId?.[params.targetPlayer.id] ??
      '소속 구단이 내놓지 않는 주전입니다.';
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: `[판매 불가] ${params.targetPlayer.name}. ${nfsReason}`,
        },
      },
    };
  }

  // Engine-level failed negotiation lock for current window
  if ((off.failedNegotiationIds ?? []).includes(params.targetPlayer.id)) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: `${params.targetPlayer.name} 협상은 이미 결렬됐습니다. 이번 시장에서는 다시 제안할 수 없습니다.`,
        },
      },
    };
  }

  // Check cash before rolling hijack
  const availableCash = state.season.budgetState?.transferCashM ?? 0;
  if (availableCash < Math.round(params.feeM)) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: `이적 자금이 모자랍니다. 이적료 €${Math.round(params.feeM)}M, 보유 €${availableCash}M.`,
        },
      },
    };
  }

  // Popular-target hijacking with STRICT counter-offer mutual exclusion
  if (
    params.rollHijack &&
    !params.skipHijackCheck &&
    !params.acceptedFromCounterOffer &&
    !state.storyMode
  ) {
    const hijack = rollRealisticHijackBid({
      targetPlayer: params.targetPlayer,
      sellingClub: params.sellingClub,
      sellingLeagueId: params.sellingLeagueId,
      askingPriceM: Math.round(params.feeM),
      season: state.season,
      isWinter: false,
      isBargainDeal: params.isBargainDeal,
      initialMoralePenalty: params.initialMoralePenalty,
      acceptedFromCounterOffer: Boolean(params.acceptedFromCounterOffer),
    });
    if (hijack) {
      return {
        ...state,
        dynasty: {
          ...state.dynasty,
          offseason: {
            ...off,
            pendingHijack: hijack,
            summerLastMessage: hijack.headline,
          },
        },
      };
    }
  }

  const res = executeUserAcquireFromAiClub(state, {
    targetPlayer: params.targetPlayer,
    sellingClub: params.sellingClub,
    sellingLeagueId: params.sellingLeagueId,
    feeM: params.feeM,
    isLoan: false,
    initialMoralePenalty: params.initialMoralePenalty,
    isBargainDeal: params.isBargainDeal,
  });
  if (!res.acquiredPlayer) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: res.error ?? '영입하지 못했습니다. 명단 인원과 자금을 확인해 주세요.',
        },
      },
    };
  }
  return {
    ...res.state,
    dynasty: {
      ...res.state.dynasty!,
      freeAgentPool: res.state.season?.freeAgentPool ?? [],
      releasedToFaIds: res.state.season?.releasedToFaIds ?? [],
      offseason: {
        ...off,
        summerSignedPlayerIds: [
          ...off.summerSignedPlayerIds,
          res.acquiredPlayer.id,
        ],
        summerLastMessage: params.acceptedFromCounterOffer
          ? `역제안을 받아들여 ${josa(res.acquiredPlayer.name, '을/를')} 영입했습니다. (${params.sellingClub.name} → ${state.userClub.name}, €${Math.round(params.feeM)}M)`
          : `${josa(res.acquiredPlayer.name, '을/를')} 영입했습니다. (${params.sellingClub.name} → ${state.userClub.name}, €${Math.round(params.feeM)}M)`,
      },
    },
  };
}

/**
 * Phase 1 unified cash-only summer sale of a user squad player to an interested European club.
 */
export function handleOffseasonDirectCashSell(
  state: GameState,
  params: {
    playerId: string;
    buyingClub: Club;
    buyingLeagueId: LeagueId;
    cashM: number;
    isQuickSale?: boolean;
  },
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  if (off.summerSignedPlayerIds.includes(params.playerId)) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: '이번 여름에 데려온 선수는 같은 시장에서 재매각할 수 없습니다.',
        },
      },
    };
  }
  if (
    params.isQuickSale &&
    (off.quickSaleUsedPlayerIds ?? []).includes(params.playerId)
  ) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: '급매는 선수당 한 번뿐입니다. 이 선수는 이미 썼습니다.',
        },
      },
    };
  }
  const res = executeUserSellToAiClub(state, {
    playerId: params.playerId,
    buyingClub: params.buyingClub,
    buyingLeagueId: params.buyingLeagueId,
    cashM: params.cashM,
    minSquadSize: OFFSEASON_MIN_SQUAD_SIZE,
  });
  if (!res.soldPlayer) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: res.error ?? '팔지 못했습니다. 명단 인원을 확인해 주세요.',
        },
      },
    };
  }
  const nextQuickUsed = params.isQuickSale
    ? Array.from(new Set([...(off.quickSaleUsedPlayerIds ?? []), params.playerId]))
    : off.quickSaleUsedPlayerIds ?? [];
  return {
    ...res.state,
    dynasty: {
      ...res.state.dynasty!,
      freeAgentPool: res.state.season?.freeAgentPool ?? [],
      releasedToFaIds: res.state.season?.releasedToFaIds ?? [],
      offseason: {
        ...off,
        quickSaleUsedPlayerIds: nextQuickUsed,
        bigClubBids: off.bigClubBids.filter((b) => b.player.id !== params.playerId),
        summerLastMessage: params.isQuickSale
          ? `급매(-30%): ${res.soldPlayer.name} → ${params.buyingClub.name} (합의 €${res.grossCashM}M · 수수료(-15%) -€${res.commissionFeeM}M → 실수령 +€${res.netCashM}M)`
          : `매각: ${res.soldPlayer.name} → ${params.buyingClub.name} (합의 €${res.grossCashM}M · 수수료(-15%) -€${res.commissionFeeM}M → 실수령 +€${res.netCashM}M)`,
      },
    },
  };
}

/**
 * Phase 1 unified release-to-FA action during offseason Step 4.
 */
export function handleOffseasonReleaseToFa(
  state: GameState,
  playerId: string,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const res = executeUserReleaseToFa(state, playerId, {
    minSquadSize: OFFSEASON_MIN_SQUAD_SIZE,
  });
  if (!res.releasedPlayer) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: res.error ?? '내보내지 못했습니다. 명단 인원을 확인해 주세요.',
        },
      },
    };
  }
  return {
    ...res.state,
    dynasty: {
      ...res.state.dynasty!,
      freeAgentPool: res.state.season?.freeAgentPool ?? [],
      releasedToFaIds: res.state.season?.releasedToFaIds ?? [],
      offseason: {
        ...off,
        bigClubBids: off.bigClubBids.filter((b) => b.player.id !== playerId),
        summerLastMessage: buildReleaseMessage(res.state.season, res.releasedPlayer),
      },
    },
  };
}

/**
 * Phase 1 unified free-agent signing (including €0 emergency anti-softlock) during offseason Step 4.
 */
export function handleOffseasonSignFreeAgent(
  state: GameState,
  params: { playerId?: string; feeM?: number; emergencyFree?: boolean },
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const res = executeUserSignFromFreeAgentPool(state, params);
  if (!res.signedPlayer) {
    return {
      ...state,
      dynasty: {
        ...state.dynasty,
        offseason: {
          ...off,
          summerLastMessage: res.error ?? 'FA를 데려오지 못했습니다. 명단 인원과 자금을 확인해 주세요.',
        },
      },
    };
  }
  const updatedOff = {
    ...res.state,
    dynasty: {
      ...res.state.dynasty!,
      freeAgentPool: res.state.season?.freeAgentPool ?? [],
      releasedToFaIds: res.state.season?.releasedToFaIds ?? [],
      offseason: {
        ...off,
        summerSignedPlayerIds: [
          ...off.summerSignedPlayerIds,
          res.signedPlayer.id,
        ],
        ...(params.emergencyFree
          ? { emergencyFillCount: off.emergencyFillCount + 1 }
          : {}),
        summerLastMessage: params.emergencyFree
          ? `긴급 FA 영입(€0): ${res.signedPlayer.name} (${res.signedPlayer.position} · OVR ${res.signedPlayer.ovr})`
          : `FA 영입: ${res.signedPlayer.name} (${res.signedPlayer.position} · OVR ${res.signedPlayer.ovr})`,
      },
    },
  };
  const syncedFa = syncOrRotateAlwaysFaMarket(updatedOff, { sanitizeOnly: true });
  return syncedFa.dynasty && syncedFa.season
    ? {
        ...syncedFa,
        dynasty: {
          ...syncedFa.dynasty,
          freeAgentPool: syncedFa.season.freeAgentPool ?? [],
          releasedToFaIds: syncedFa.season.releasedToFaIds ?? [],
          userReleasedFaIds: syncedFa.season.userReleasedFaIds ?? [],
        },
      }
    : syncedFa;
}

/**
 * Validates 16-player & 1+ GK squad integrity and launches Season 2 or Season 3 with strict
 * carry-over vs reset boundaries.
 */
export function handleStartNextDynastySeason(
  state: GameState,
  rng: () => number = Math.random,
): GameState {
  if (!state.season || !state.dynasty?.offseason) return state;
  const off = state.dynasty.offseason;
  const prevSeason = state.season;

  const integrity = validateSquad16Integrity(state.starters, state.bench);
  if (!integrity.valid) return state;

  // Preserve custom user lineup arranged in the offseason [스쿼드 · 전술] tab when all 11 starters + 5 bench are filled;
  // only auto-optimize if null gaps remain in starters/bench.
  const all16 = [...state.starters, ...state.bench].filter((p): p is Player => p !== null);
  const hasCompleteCustomLineup =
    state.starters.length === 11 &&
    state.starters.every((p) => p !== null) &&
    state.bench.length === 5 &&
    state.bench.every((p) => p !== null);

  let nextStarters: (Player | null)[];
  let nextBench: (Player | null)[];
  if (hasCompleteCustomLineup) {
    nextStarters = [...state.starters];
    nextBench = [...state.bench];
  } else {
    const optimizedLineup = optimizeBestLineup(
      all16.slice(0, 11),
      all16.slice(11, 16),
      state.formation,
      state.defaultTactic,
      state.manager.traitId,
      state.userClub.name,
    );
    nextStarters = optimizedLineup.starters;
    nextBench = Array.from(
      { length: 5 },
      (_, i) => optimizedLineup.bench[i] ?? null,
    );
  }

  // v12.6.2: Normalize youth synergy fields and reset per-season youth growth baselines
  // so Season 1 / Offseason deltas NEVER bleed into Season 2/3 MidSeasonReviewModal!
  const youthNormCtx = {
    userClubName: state.userClub.name,
    leagueId: prevSeason.leagueId,
  };
  nextStarters = nextStarters.map((p) =>
    p
      ? resetRoleDevForNewSeason(
          resetYouthPlayerForNewSeason(normalizeHomegrownYouthPlayer(p, youthNormCtx)),
        )
      : null,
  );
  nextBench = nextBench.map((p) =>
    p
      ? resetRoleDevForNewSeason(
          resetYouthPlayerForNewSeason(normalizeHomegrownYouthPlayer(p, youthNormCtx)),
        )
      : null,
  );

  // Clean Season 2/3 budget: FFP penalties RESET (ffpTier = 0), carry over remaining transferCashM
  const carryCashM = Math.max(0, prevSeason.budgetState?.transferCashM ?? 0);
  const nextBudget: SeasonBudgetState = {
    ...createDefaultSeasonBudgetState(),
    transferCashM: carryCashM,
    openingCashM: carryCashM,
  };

  const validStarters = nextStarters.filter((p): p is Player => p !== null);
  const chem = calculateChemistry(
    state.formation,
    validStarters,
    state.defaultTactic,
    state.manager.traitId,
    undefined,
    { userClubName: state.userClub.name, staffCoachId: off.selectedStaffCoachId },
  );
  const ratings = calculateTeamRatings(
    state.formation,
    validStarters,
    chem.total,
    state.manager.traitId,
    chem.slotSynergies,
    state.defaultTactic,
    off.selectedStaffCoachId,
  );

  const league = getLeagueById(prevSeason.leagueId);
  const prevRank = getUserRank(prevSeason.standings, USER_CLUB_ID);
  const isDefendingChamp = prevRank === 1;

  const topAttackers = [...validStarters]
    .sort((a, b) => b.att - a.att || b.ovr - a.ovr)
    .slice(0, 3)
    .map((p) => p.name);
  const userClubEntry: Club = {
    id: USER_CLUB_ID,
    name: state.userClub.name,
    shortName: state.userClub.shortName,
    primaryColor: state.userClub.primaryColor,
    secondaryColor: state.userClub.secondaryColor,
    pattern: state.userClub.pattern,
    formation: state.formation,
    defaultTactic: state.defaultTactic,
    att: Math.round(ratings.effectiveAtt),
    mid: Math.round(ratings.effectiveMid),
    def: Math.round(ratings.effectiveDef),
    topScorers: [
      topAttackers[0] ?? '에이스',
      topAttackers[1] ?? '공격수',
      topAttackers[2] ?? '미드필더',
    ],
    isUser: true,
  };

  const nextClubs = prevSeason.clubs.map((c) => (c.isUser ? userClubEntry : c));
  const fixtures = generateDoubleRoundRobin(nextClubs, rng);
  const standings = createInitialStandings(nextClubs);
  const allPlayerStats = createInitialPlayerStatsMap({
    clubs: nextClubs,
    userClub: userClubEntry,
    userSquad: all16,
    aiRosters: prevSeason.aiRosters,
  });
  const cup = createDomesticCupState(league.id, nextClubs, league.totalRounds, rng);
  const cupPlayerStats = createInitialPlayerStatsMap({
    clubs: nextClubs,
    userClub: userClubEntry,
    userSquad: all16,
    aiRosters: prevSeason.aiRosters,
  });

  // Reset other 4 Big-5 leagues with their EVOLVED clubs & aiRosters!
  const nextOtherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>> = {};
  for (const [lid, bg] of Object.entries(prevSeason.otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    nextOtherLeagues[lid] = {
      leagueId: lid,
      clubs: bg.clubs,
      fixtures: generateDoubleRoundRobin(bg.clubs, rng),
      currentRound: 0,
      totalRounds: bg.totalRounds,
      standings: createInitialStandings(bg.clubs),
      aiRosters: bg.aiRosters && stripAwakeningFromOtherClubRosters(bg.aiRosters),
      playerStats: {},
      cup: createDomesticCupState(lid, bg.clubs, bg.totalRounds, rng, '__bg_no_user__'),
      cupPlayerStats: {},
    };
  }

  // Summer signings start with 1-match preseason adaptation period
  const playerAdaptationMatches: Record<string, number> = {};
  for (const pid of off.summerSignedPlayerIds) {
    playerAdaptationMatches[pid] = PRESEASON_ADAPTATION_MATCHES;
  }

  // Staff coach appointed in Step 2 (marked completed so 19R doesn't duplicate modal)
  const nextStaffCoach = off.selectedStaffCoachId
    ? {
        hiredCoachId: off.selectedStaffCoachId,
        offeredCoachIds: off.offeredStaffCoachIds,
        pendingSelection: false,
        completed: true,
        hiredRound: 0,
      }
    : createInitialStaffCoachState();

  const nextSeason: SeasonState = {
    runId: `${state.dynasty.dynastyRunId}-s${off.targetSeasonNumber}`,
    seasonNumber: off.targetSeasonNumber,
    defendingChampionLeague: isDefendingChamp,
    leagueId: prevSeason.leagueId,
    replacedClubName: prevSeason.replacedClubName,
    defaultTactic: state.defaultTactic,
    nextMatchTactic: null,
    clubs: nextClubs,
    // v11.5.0: players who left the user's club in the offseason never carry the ember elsewhere
    aiRosters: stripAwakeningFromOtherClubRosters(prevSeason.aiRosters),
    fixtures,
    currentRound: 0,
    totalRounds: league.totalRounds,
    transferWindows: getSingleWinterTransferWindows(league.totalRounds),
    standings,
    otherLeagues: nextOtherLeagues,
    lastUserMatch: null,
    liveHalftime: null,
    userMatchHistory: [],
    allPlayerStats,
    transferMarket: createClosedTransferState(),
    awards: null,
    globalAwards: null,
    cup,
    cupPlayerStats,
    userCupMatchHistory: [],
    ucl: null,
    uclPlayerStats: {},
    userUclMatchHistory: [],
    achievementTrackers: createInitialTrackers(),
    seasonScore: null,
    legacyArchived: false,
    // v11.5.0: carry every previously displaced id forward — a player sold / released / moved in an
    // earlier season must stay blocked from his original club's catalog pool in later seasons too.
    departedPlayerIds: Array.from(
      new Set([
        ...(prevSeason.departedPlayerIds ?? []),
        ...(prevSeason.releasedToFaIds ?? []),
        ...state.dynasty.retiredPlayerIds,
      ]),
    ),
    freeAgentPool: prevSeason.freeAgentPool ?? state.dynasty.freeAgentPool ?? [],
    releasedToFaIds: Array.from(
      new Set([
        ...(prevSeason.releasedToFaIds ?? []),
        ...(state.dynasty.releasedToFaIds ?? []),
      ]),
    ),
    userReleasedFaIds: Array.from(
      new Set([
        ...(prevSeason.userReleasedFaIds ?? []),
        ...(state.dynasty.userReleasedFaIds ?? []),
      ]),
    ),
    faReleasedRoundById: carryFreshFaReleasesToSeason(prevSeason),
    userDepartedSeasonById: carryUserDeparturesToSeason(
      prevSeason.userDepartedSeasonById,
      off.targetSeasonNumber,
    ),
    loanedIn: [],
    academyYouth: (prevSeason.academyYouth ?? state.dynasty.academyYouth ?? []).map((p) =>
      resetYouthPlayerForNewSeason(normalizeHomegrownYouthPlayer(p, youthNormCtx)),
    ),
    // v12.6.2: Brand-new season starts with zero in-season academy growth events so prior-season/offseason
    // logs NEVER contaminate Season 2/3 MidSeasonReviewModal (full history preserved on dynasty.academyGrowthEvents).
    academyGrowthEvents: [],
    academyMidseasonCheckDone: false,
    usedYouthNames: mergeUsedYouthNames(state.usedYouthNames, [
      ...(prevSeason.usedYouthNames ?? []),
      ...(state.dynasty.usedYouthNames ?? []),
      ...(prevSeason.academyYouth ?? []).map((p) => p.name),
      ...all16
        .filter((p) => Boolean(p.isHomegrownYouth || p.isYouthAcademy))
        .map((p) => p.name),
    ]),
    faSigningsUsed: 0,
    playerConditions: {},
    managerEvents: carryManagerEventsToNewSeason(prevSeason.managerEvents),
    pendingInjuryAlerts: [],
    budgetState: nextBudget,
    pendingFfpOpeningNotice: false,
    tacticalAdaptation: isDefendingChamp
      ? createDefendingChampionTacticalAdaptationState(state.formation, state.defaultTactic)
      : createInitialTacticalAdaptationState(),
    staffCoach: nextStaffCoach,
    // Reset per-season awakening map so Season 2 & 3 enjoy full 2-slot focused development!
    // (Already-awakened players still carry `player.awakening`, enforcing lifetime 1x cap.)
    awakenedPlayers: {},
    pendingAwakeningAlerts: [],
    focusedDevelopmentPlayerIds: [],
    // v12.64.0: 25% of an unfinished gauge (≤ 30) carries over for players still at the club
    awakeningProgressByPlayerId: carryAwakeningProgressIntoNewSeason(
      prevSeason.awakeningProgressByPlayerId,
      all16,
    ),
    awakeningPremonitions: {},
    pendingPremonitionAlerts: [],
    playerAdaptationMatches,
    newsFeed: {
      ...createInitialNewsFeedState(),
      usedTemplateIds: [...(state.dynasty.usedNewsTemplateIds ?? [])],
      // v13.1.0: the fixed lines read last season stay at the back of the queue
      ...(prevSeason.newsFeed?.recentLineKeys ? { recentLineKeys: prevSeason.newsFeed.recentLineKeys } : {}),
    },
    // v11.5.0: everything seeded here happened in the just-finished offseason → stamp it explicitly
    worldTransferLogs: [...(state.dynasty.recentWorldTransfers ?? [])]
      .filter((t) => t.seasonNumber === undefined || t.seasonNumber === off.targetSeasonNumber)
      .slice(0, 12)
      .map((t) =>
        stampTransferTiming(t, {
          seasonNumber: off.targetSeasonNumber,
          occurredPhase: 'offseason',
          occurredRound: 0,
        }),
      ),
    rivalBetrayalEvents: [...(state.dynasty.rivalBetrayalEvents ?? [])]
      .filter((e) => e.seasonNumber === off.targetSeasonNumber)
      .slice(0, 6)
      .map((e) =>
        stampTransferTiming(e, {
          seasonNumber: off.targetSeasonNumber,
          occurredPhase: 'offseason',
          occurredRound: 0,
        }),
      ),
    // v11.4.0: Reset per-season deferred commercial & matchday accumulators for the new season
    pendingCommercialRevenueM: 0,
    commercialTicketDeltaM: 0,
    commercialDecisionLogs: [],
    commercialEventsTriggeredCount: 0,
    matchesSinceLastCommercialEvent: 0,
    pendingCommercialNews: [],
    pendingPhoneNews: [],
    seasonOriginalSquadIds: all16.map((p) => p.id),
    seasonTurnoverCount: 0,
    // Carry forward any severe offseason dumping of Season-1 original/core stars (e.g. FA release / big-club sale)
    departedCorePlayers: (() => {
      const origSet = new Set(state.dynasty.originalSquadIds ?? []);
      const offDeparted: DepartedCorePlayerRecord[] = [];
      for (const exp of off.expiringContracts ?? []) {
        if (exp.decision === 'released' && !exp.player.isLegend) {
          const isOrig = origSet.has(exp.player.id);
          if (isOrig || Boolean(exp.player.awakening) || exp.player.ovr >= 85) {
            offDeparted.push({
              playerId: exp.player.id,
              name: exp.player.name,
              position: exp.player.position,
              ovr: exp.player.ovr,
              wasOriginal: isOrig,
              wasAwakened: Boolean(exp.player.awakening),
              departureKind: 'fa_release',
              round: 1,
            });
          }
        }
      }
      for (const bid of off.bigClubBids ?? []) {
        if (bid.status === 'accepted') {
          const isOrig = origSet.has(bid.player.id);
          if (isOrig || Boolean(bid.player.awakening) || bid.player.ovr >= 85) {
            offDeparted.push({
              playerId: bid.player.id,
              name: bid.player.name,
              position: bid.player.position,
              ovr: bid.player.ovr,
              wasOriginal: isOrig,
              wasAwakened: Boolean(bid.player.awakening),
              departureKind: 'big_club_sale',
              round: 1,
            });
          }
        }
      }
      return offDeparted;
    })(),
  };

  const openingOdds = appendSeasonOddsSnapshots({
    season: nextSeason,
    userStarters: nextStarters,
    userBench: nextBench,
  });

  const nextSeasonWithOdds: SeasonState = {
    ...nextSeason,
    titleOddsHistory: openingOdds.titleOddsHistory,
    mvpOddsHistory: openingOdds.mvpOddsHistory,
    upcomingTransferHints: null,
    pendingKickoffBriefing: true,
    pendingMidSeasonReview: false,
    midSeasonReviewShown: false,
    recentMarketNewsCues: [],
    transferLog: carryTransferLogToSeason(prevSeason.transferLog, off.targetSeasonNumber),
    acquiredInCurrentWindowIds: [],
    faDramaShockHints: [],
    youthMatchGrowthEvents: [],
    youthMatchUpdatedById: undefined,
    clubBusiness: createSeasonBusinessState(state, off.targetSeasonNumber, {
      reputation: prevSeason.clubBusiness?.reputation,
      debtM: prevSeason.clubBusiness?.debtM,
      events: prevSeason.clubBusiness?.events,
    }),
    managerInbox: carryInboxToNewSeason(prevSeason.managerInbox),
    roleFamiliarity: prevSeason.roleFamiliarity ? { ...prevSeason.roleFamiliarity } : {},
    roleDevUpdatedById: undefined,
    lastPostMatchTacticsReport: null,
    pendingRolePlaystyleToasts: [],
  };

  const nextUsedYouthNames = nextSeasonWithOdds.usedYouthNames ?? [];
  const archivedAcademyEvents = (
    prevSeason.academyGrowthEvents ??
    state.dynasty.academyGrowthEvents ??
    []
  )
    .map(normalizeAcademyGrowthEvent)
    .slice(0, 32);

  const hasLedgerForNext =
    Boolean(state.dynasty.dynastyPlayerLedger) &&
    Object.keys(state.dynasty.dynastyPlayerLedger ?? {}).length > 0;
  const rawBaseLedgerForNext = hasLedgerForNext
    ? state.dynasty.dynastyPlayerLedger!
    : backfillDynastyPlayerLedger({
        seasonSnapshots: state.dynasty.seasonSnapshots,
        cumulativeUserClubStats: state.dynasty.cumulativeUserClubStats,
        formerUserPlayers: state.dynasty.formerUserPlayers,
        originalCoreMetaById: state.dynasty.originalCoreMetaById,
        retiredPlayerIds: state.dynasty.retiredPlayerIds,
        youthGraduateIds: state.dynasty.youthGraduateIds,
        currentSquad: [...nextStarters, ...nextBench],
        currentSeasonNumber: off.targetSeasonNumber,
        offseasonTargetSeason: off.targetSeasonNumber,
      });
  const baseLedgerForNext = reconcileDynastyLedgerWithCumulativeStats({
    ledger: rawBaseLedgerForNext,
    seasonSnapshots: state.dynasty.seasonSnapshots,
    cumulativeUserClubStats: state.dynasty.cumulativeUserClubStats,
    formerUserPlayers: state.dynasty.formerUserPlayers,
    originalCoreMetaById: state.dynasty.originalCoreMetaById,
    retiredPlayerIds: state.dynasty.retiredPlayerIds,
    youthGraduateIds: state.dynasty.youthGraduateIds,
    currentSquad: [...nextStarters, ...nextBench],
    currentSeasonNumber: off.targetSeasonNumber,
    isOffseason: true,
    offseasonTargetSeason: off.targetSeasonNumber,
    completed: false,
  });
  const nextSeasonLedger = mergeSeasonStatsIntoDynastyLedger({
    existingLedger: baseLedgerForNext,
    seasonNumber: off.targetSeasonNumber,
    combinedSeasonStats: {},
    currentSquad: [...nextStarters, ...nextBench],
    markActiveSeasonPresence: true,
  });

  const nextSeasonState: GameState = {
    ...state,
    phase: 'season',
    usedYouthNames: nextUsedYouthNames,
    starters: nextStarters,
    bench: nextBench,
    season: nextSeasonWithOdds,
    dynasty: {
      ...state.dynasty,
      currentSeasonNumber: off.targetSeasonNumber,
      dynastyPlayerLedger: nextSeasonLedger,
      academyYouth: nextSeasonWithOdds.academyYouth ?? [],
      academyGrowthEvents: archivedAcademyEvents,
      usedYouthNames: nextUsedYouthNames,
      offseason: null,
    },
  };

  const synced = syncOrRotateAlwaysFaMarket(nextSeasonState, { forceRotate: true, rng });
  const dramaHints = ensureFaDramaShockSchedule(synced);
  return synced.season
    ? {
        ...synced,
        season: {
          ...synced.season,
          faDramaShockHints: dramaHints,
        },
      }
    : synced;
}

/**
 * Builds the complete 3-Season Dynasty Hall of Fame entry at the end of Season 3.
 */
export function buildDynastyHallOfFameEntryFromState(params: {
  state: GameState;
  chemistry: ChemistryResult;
}): DynastyHallOfFameEntry | null {
  const { state, chemistry } = params;
  const season = state.season;
  const dynasty = state.dynasty;
  if (!season || !dynasty || (season.seasonNumber ?? dynasty.currentSeasonNumber) !== 3) {
    return null;
  }

  const s3Snap = buildSeasonSnapshotFromState(state);
  if (!s3Snap) return null;

  const snapshots = [
    ...dynasty.seasonSnapshots.filter((s) => s.seasonNumber !== 3),
    s3Snap,
  ].sort((a, b) => a.seasonNumber - b.seasonNumber);

  if (snapshots.length !== 3) return null;

  const combinedS3 = mergePlayerStatsMaps(
    season.allPlayerStats,
    season.cupPlayerStats,
    season.uclPlayerStats,
  );
  const fullCumulative = accumulateDynastyUserClubStats({
    existing: dynasty.cumulativeUserClubStats,
    combinedSeasonStats: combinedS3,
    currentSquad: [...state.starters, ...state.bench],
  });

  const hasFinalBaseLedger =
    Boolean(dynasty.dynastyPlayerLedger) &&
    Object.keys(dynasty.dynastyPlayerLedger ?? {}).length > 0;
  const rawBaseLedger = hasFinalBaseLedger
    ? dynasty.dynastyPlayerLedger!
    : backfillDynastyPlayerLedger({
        seasonSnapshots: dynasty.seasonSnapshots,
        cumulativeUserClubStats: dynasty.cumulativeUserClubStats,
        formerUserPlayers: dynasty.formerUserPlayers,
        originalCoreMetaById: dynasty.originalCoreMetaById,
        retiredPlayerIds: dynasty.retiredPlayerIds,
        youthGraduateIds: dynasty.youthGraduateIds,
        currentSquad: [...state.starters, ...state.bench],
        currentSeasonNumber: 3,
      });
  const baseLedger = reconcileDynastyLedgerWithCumulativeStats({
    ledger: rawBaseLedger,
    seasonSnapshots: dynasty.seasonSnapshots,
    cumulativeUserClubStats: dynasty.cumulativeUserClubStats,
    formerUserPlayers: dynasty.formerUserPlayers,
    originalCoreMetaById: dynasty.originalCoreMetaById,
    retiredPlayerIds: dynasty.retiredPlayerIds,
    youthGraduateIds: dynasty.youthGraduateIds,
    currentSquad: [...state.starters, ...state.bench],
    currentSeasonNumber: 3,
    isOffseason: false,
    completed: false,
  });
  const mergedFinalLedger = mergeSeasonStatsIntoDynastyLedger({
    existingLedger: baseLedger,
    seasonNumber: 3,
    combinedSeasonStats: combinedS3,
    currentSquad: [...state.starters, ...state.bench],
    seasonClutchImpacts: extractSeasonClutchImpactsFromSeason(season, 3),
    markActiveSeasonPresence: true,
    markLoanedAtSeasonEnd: true,
  });
  const finalLedger = enrichDynastyLedgerForDisplay({
    ledger: mergedFinalLedger,
    seasonSnapshots: snapshots,
    finalStarters: state.starters,
    finalBench: state.bench,
    finalFormation: state.formation,
  });
  const hofReport = evaluateDynastyHallOfFame(finalLedger, {
    preferredFormation: state.formation,
    seasonSnapshots: snapshots,
    formationUsage: dynasty.formationUsage,
    managerTraitId: state.manager.traitId,
  });
  const perfBestXi = convertBestXiToLegacySlots(hofReport.bestXI);
  const dynastyBestXi =
    perfBestXi.length > 0 ? perfBestXi : buildDynastyBestXi(fullCumulative);

  const lifetimeAwakened = new Set<string>(dynasty.lifetimeAwakenedPlayerIds);
  for (const pid of Object.keys(season.awakenedPlayers ?? {})) {
    lifetimeAwakened.add(pid);
  }
  for (const p of [...state.starters, ...state.bench]) {
    if (p?.awakening) lifetimeAwakened.add(p.id);
  }
  const youthSet = new Set(dynasty.youthGraduateIds);
  const youthAwakenedCount = Array.from(lifetimeAwakened).filter((id) =>
    youthSet.has(id),
  ).length;

  const dynastyScore = computeDynastyScore({
    snapshots,
    awakenedCount: lifetimeAwakened.size,
    youthAwakenedCount,
  });

  const leagueTitles = snapshots.filter((s) => s.isLeagueChampion).length;
  const cupTitles = snapshots.filter((s) => s.cupWon).length;
  const uclTitles = snapshots.filter((s) => s.uclWon).length;
  const trebleCount = snapshots.filter((s) => s.isTreble).length;
  const totalTrophies = leagueTitles + cupTitles + uclTitles;

  const league = getLeagueById(season.leagueId);
  const s3Row = season.standings.find((r) => r.teamId === USER_CLUB_ID);
  const played = Math.max(1, s3Row?.played ?? s3Snap.leagueTotalRounds);
  const finalStarters = state.starters.filter((p): p is Player => p !== null);
  const finalBench = state.bench.filter((p): p is Player => p !== null);
  const managerRating = computeUserSeasonManagerRating({
    finalLeagueRank: s3Snap.finalLeagueRank,
    wonCup: s3Snap.cupWon,
    wonUcl: s3Snap.uclWon,
    leagueLosses: s3Row?.lost ?? 0,
    leaguePlayed: played,
    converted38Points: (s3Snap.leaguePoints / played) * 38,
    chemistry: chemistry.total,
    managerSynergyCount: 6,
  });

  const topAce = hofReport.top3Players[0]?.record;
  const topFranchise = Object.values(fullCumulative).sort(
    (a, b) => b.seasonsPlayed * 25 + b.appearances + b.goals * 2 + b.assists * 1.5 - (a.seasonsPlayed * 25 + a.appearances + a.goals * 2 + a.assists * 1.5),
  )[0];
  const dynastyStory = generateDynastyChronicleStory({
    clubName: state.userClub.name,
    managerName: state.manager.name,
    leagueKoreanName: league.koreanName,
    snapshots,
    totalTrophies,
    leagueTitles,
    cupTitles,
    uclTitles,
    trebleCount,
    hasLeagueThreepeat: leagueTitles === 3,
    hasUclThreepeat: uclTitles === 3,
    awakenedCount: lifetimeAwakened.size,
    youthAwakenedCount,
    franchiseStarName: topAce?.name ?? topFranchise?.playerName,
    franchiseStarSummary: topAce
      ? `${topAce.seasonsPresent.length}시즌 ${topAce.apps}경기 ${goalAssistText(topAce.goals, topAce.assists)}`
      : topFranchise
        ? `${topFranchise.seasonsPlayed}시즌 ${topFranchise.appearances}경기 ${goalAssistText(topFranchise.goals, topFranchise.assists)}`
        : undefined,
    seedKey: dynasty.dynastyRunId,
  });

  const baseEntry: DynastyHallOfFameEntry = {
    id: `dyn-hof-${dynasty.dynastyRunId}`,
    dynastyRunId: dynasty.dynastyRunId,
    ruleEra: GLOBAL_DYNASTY_RULE_ERA,
    completedAt: new Date().toISOString(),
    fullFiveLeaguePool: dynasty.season1FullFiveLeaguePool,
    ...(isClubTier(state.clubTier) ? { clubTier: state.clubTier } : {}),
    userClub: { ...state.userClub },
    managerName: state.manager.name,
    managerAvatar: { ...state.manager.avatar },
    managerTraitId: state.manager.traitId,
    managerRating,
    leagueId: season.leagueId,
    leagueKoreanName: league.koreanName,
    formation: state.formation,
    defaultTactic: season.defaultTactic,
    seasonSnapshots: snapshots,
    totalTrophies,
    leagueTitles,
    cupTitles,
    uclTitles,
    trebleCount,
    hasLeagueThreepeat: leagueTitles === 3,
    hasUclThreepeat: uclTitles === 3,
    awakenedCount: lifetimeAwakened.size,
    youthAwakenedCount,
    dynastyScore,
    dynastyBestXi,
    dynastyPlayerLedger: finalLedger,
    finalTeamAvgOvr: starterAverageOvr(state.starters),
    finalChemistry: chemistry.total,
    finalStarters,
    finalBench,
    dynastyStory,
  };
  baseEntry.trophyCabinet = buildTrophyCabinetFromDynastyEntry(baseEntry);
  const epilogueBetrayals = buildEpilogueBetrayalFacts(dynasty.rivalBetrayalEvents);
  if (epilogueBetrayals) baseEntry.epilogueBetrayals = epilogueBetrayals;
  return baseEntry;
}
