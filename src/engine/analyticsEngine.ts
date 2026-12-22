import type {
  Club,
  MatchResult,
  PlayerSeasonStats,
  SquadPlayerAnalyticsRow,
  StandingRow,
  TeamSeasonAnalytics,
} from '../types/league';
import { formatPlayerRecordName } from '../types/player';
import type { Player, SubPosition } from '../types/player';
import { cupLeagueRoundOf, cupStageNameAt, uclStageNameAt } from '../utils/matchStage';
import { resolveMatchVenue } from '../utils/matchVenue';
import { USER_CLUB_ID } from './matchEngine';
import { getPrimaryPosition } from './positionEngine';
import { getPlayerStaminaStat } from './staminaEngine';
import {
  extractClubStintAsSeasonStats,
  getPlayerAllStintsTotal,
  getUserRank,
  mergeClubStintMaps,
  mergeRegisteredCompetitions,
  synthesizeClubStintsFromEntry,
} from './standingsEngine';

/** When a match was played: league round, cup ties right after their league round, the Champions League last. */
function playedOrder(m: MatchResult, cupTriggerRounds?: readonly number[]): number {
  if (m.competition === 'ucl') return 1000 + m.round;
  if (m.competition === 'cup') return cupLeagueRoundOf(m.round, cupTriggerRounds) + 0.5;
  return m.round;
}

/**
 * Computes comprehensive end-of-season team metrics for the user's club:
 * rank, points, W/D/L, home/away splits, xG vs GF (finishing), xGA vs GA,
 * average possession/shots/SOT, clean sheets, max win/unbeaten streaks, and biggest margin win.
 */
export function computeTeamSeasonAnalytics(params: {
  standings: StandingRow[];
  userMatchHistory: MatchResult[];
  clubs: Club[];
  userClubId?: string;
  cupTriggerRounds?: readonly number[];
}): TeamSeasonAnalytics {
  const {
    standings,
    userMatchHistory,
    clubs,
    userClubId = USER_CLUB_ID,
    cupTriggerRounds,
  } = params;

  const clubMap = new Map<string, Club>(clubs.map((c) => [c.id, c]));
  const userRow = standings.find((r) => r.teamId === userClubId);
  const finalRank = getUserRank(standings, userClubId);

  const homeRecord = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 };
  const awayRecord = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 };
  const neutralRecord = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 };

  let totalXg = 0;
  let totalXga = 0;
  let totalPossession = 0;
  let totalShots = 0;
  let totalSot = 0;
  let cleanSheets = 0;

  let currentWinStreak = 0;
  let maxWinStreak = 0;
  let currentUnbeatenStreak = 0;
  let maxUnbeatenStreak = 0;

  let biggestWin: TeamSeasonAnalytics['biggestWin'] = null;
  let biggestMargin = 0;

  let shootoutWins = 0;
  let shootoutLosses = 0;

  const ordered = [...userMatchHistory].sort(
    (a, b) => playedOrder(a, cupTriggerRounds) - playedOrder(b, cupTriggerRounds),
  );

  for (const m of ordered) {
    const isHome = m.homeTeamId === userClubId;
    const ug = isHome ? m.homeGoals : m.awayGoals;
    const og = isHome ? m.awayGoals : m.homeGoals;
    const uXg = isHome ? m.homeXg : m.awayXg;
    const oXg = isHome ? m.awayXg : m.homeXg;
    const uPoss = isHome ? m.homePossession : 100 - m.homePossession;
    const uShots = isHome ? m.homeShots : m.awayShots;
    const uSot = isHome ? m.homeShotsOnTarget : m.awayShotsOnTarget;

    totalXg += uXg;
    totalXga += oXg;
    totalPossession += uPoss;
    totalShots += uShots;
    totalSot += uSot;
    if (og === 0) cleanSheets += 1;
    const shootout = m.extraTime?.penalties;
    if (shootout) {
      if (shootout.winnerTeamId === userClubId) shootoutWins += 1;
      else shootoutLosses += 1;
    }

    const venue = resolveMatchVenue(m, userClubId);
    const split = venue === 'neutral' ? neutralRecord : venue === 'home' ? homeRecord : awayRecord;
    split.played += 1;
    split.gf += ug;
    split.ga += og;

    if (ug > og) {
      split.won += 1;
      currentWinStreak += 1;
      currentUnbeatenStreak += 1;
      if (currentWinStreak > maxWinStreak) maxWinStreak = currentWinStreak;
      if (currentUnbeatenStreak > maxUnbeatenStreak) {
        maxUnbeatenStreak = currentUnbeatenStreak;
      }

      const margin = ug - og;
      if (
        margin > biggestMargin ||
        (margin === biggestMargin &&
          biggestWin !== null &&
          ug > biggestWin.userGoals)
      ) {
        biggestMargin = margin;
        const oppId = isHome ? m.awayTeamId : m.homeTeamId;
        const oppClub = clubMap.get(oppId);
        biggestWin = {
          round: m.round,
          roundLabel:
            m.competition === 'cup'
              ? cupStageNameAt(m.round, cupTriggerRounds)
              : m.competition === 'ucl'
                ? uclStageNameAt(m.round)
                : `${m.round}R`,
          opponentName: oppClub?.name ?? '상대팀',
          opponentShortName: oppClub?.shortName ?? 'OPP',
          userGoals: ug,
          oppGoals: og,
          isHome,
          venue,
        };
      }
    } else if (ug === og) {
      split.drawn += 1;
      currentWinStreak = 0;
      currentUnbeatenStreak += 1;
      if (currentUnbeatenStreak > maxUnbeatenStreak) {
        maxUnbeatenStreak = currentUnbeatenStreak;
      }
    } else {
      split.lost += 1;
      currentWinStreak = 0;
      currentUnbeatenStreak = 0;
    }
  }

  const played = ordered.length || userRow?.played || 0;
  const won = userRow?.won ?? homeRecord.won + awayRecord.won + neutralRecord.won;
  const drawn = userRow?.drawn ?? homeRecord.drawn + awayRecord.drawn + neutralRecord.drawn;
  const lost = userRow?.lost ?? homeRecord.lost + awayRecord.lost + neutralRecord.lost;
  const goalsFor = userRow?.goalsFor ?? homeRecord.gf + awayRecord.gf + neutralRecord.gf;
  const goalsAgainst = userRow?.goalsAgainst ?? homeRecord.ga + awayRecord.ga + neutralRecord.ga;
  const roundedXg = Math.round(totalXg * 100) / 100;
  const roundedXga = Math.round(totalXga * 100) / 100;
  const pureLeaguePoints = userRow?.points ?? 0;
  const winRatePct =
    played > 0 ? Math.round((won / played) * 1000) / 10 : 0;

  return {
    competitionScope: 'league',
    finalRank,
    points: pureLeaguePoints,
    leaguePoints: pureLeaguePoints,
    winRatePct,
    played,
    won,
    drawn,
    lost,
    homeRecord,
    awayRecord,
    ...(neutralRecord.played > 0 ? { neutralRecord } : {}),
    goalsFor,
    goalsAgainst,
    goalDifference: goalsFor - goalsAgainst,
    totalXg: roundedXg,
    totalXga: roundedXga,
    finishingDiff: Math.round((goalsFor - roundedXg) * 100) / 100,
    preventedDiff: Math.round((roundedXga - goalsAgainst) * 100) / 100,
    avgPossession:
      played > 0 ? Math.round((totalPossession / played) * 10) / 10 : 50,
    avgShots: played > 0 ? Math.round((totalShots / played) * 10) / 10 : 0,
    avgShotsOnTarget:
      played > 0 ? Math.round((totalSot / played) * 10) / 10 : 0,
    cleanSheets,
    maxWinStreak,
    maxUnbeatenStreak,
    shootoutWins,
    shootoutLosses,
    biggestWin,
  };
}

/**
 * Builds sortable individual analytics rows for all 16 user squad players (starters + bench).
 * Strictly aggregates only appearances/goals/assists/ratings recorded while playing for `clubId`
 * (when `clubStints` are tracked), while exposing `seasonTotal*` metadata for mid-season transfers.
 */
export function computeSquadPlayerAnalytics(params: {
  starters: (Player | null)[];
  bench: (Player | null)[];
  allPlayerStats: Record<string, PlayerSeasonStats>;
  clubId?: string;
}): SquadPlayerAnalyticsRow[] {
  const { starters, bench, allPlayerStats, clubId = USER_CLUB_ID } = params;
  const squad = [...starters, ...bench].filter((p): p is Player => p !== null);

  return squad.map((player) => {
    const raw = allPlayerStats[player.id] ?? allPlayerStats[`user::${player.id}`];
    const hasStintMap = Boolean(
      raw?.clubStints && Object.keys(raw.clubStints).length > 0,
    );
    const st = hasStintMap
      ? extractClubStintAsSeasonStats(raw, clubId)
      : raw;
    const allStintsTotal = raw ? getPlayerAllStintsTotal(raw) : null;

    let primaryDeployedPosition: SubPosition = getPrimaryPosition(player);
    if (st && st.positionCounts) {
      let bestCount = -1;
      for (const [pos, cnt] of Object.entries(st.positionCounts)) {
        if ((cnt ?? 0) > bestCount) {
          bestCount = cnt ?? 0;
          primaryDeployedPosition = pos as SubPosition;
        }
      }
    }

    const goals = st?.goals ?? 0;
    const assists = st?.assists ?? 0;
    const appearances = st?.appearances ?? 0;
    const hasOtherClubStats = Boolean(
      allStintsTotal &&
        (allStintsTotal.appearances > appearances ||
          allStintsTotal.goals > goals ||
          allStintsTotal.assists > assists),
    );

    return {
      playerId: player.id,
      playerName: formatPlayerRecordName(player),
      ovr: player.ovr,
      stamina: getPlayerStaminaStat(player),
      isLegend: player.isLegend,
      classicEra: player.classicEra,
      position: player.position,
      mainPositions: [...player.mainPositions],
      primaryDeployedPosition,
      appearances,
      starts: st?.starts ?? 0,
      subAppearances: st?.subAppearances ?? 0,
      minutesPlayed: st?.minutesPlayed ?? 0,
      goals,
      assists,
      goalContributions: goals + assists,
      xg: Math.round((st?.xgSum ?? 0) * 100) / 100,
      cleanSheets: st?.cleanSheets ?? 0,
      momCount: st?.momCount ?? 0,
      avgRating: st?.avgRating ?? 0,
      ...(hasOtherClubStats && allStintsTotal
        ? {
            seasonTotalAppearances: allStintsTotal.appearances,
            seasonTotalGoals: allStintsTotal.goals,
            seasonTotalAssists: allStintsTotal.assists,
          }
        : {}),
    };
  });
}

/**
 * Merges multiple PlayerSeasonStats maps (e.g. League + Domestic Cup + UCL) into a single
 * combined season total map keyed strictly by `playerId`, preserving final club metadata,
 * transfer history, per-club stints (`clubStints`), and competition registrations.
 */
export function mergePlayerStatsMaps(
  ...maps: Record<string, PlayerSeasonStats>[]
): Record<string, PlayerSeasonStats> {
  const merged: Record<string, PlayerSeasonStats> = {};

  for (const map of maps) {
    for (const st of Object.values(map)) {
      const key = st.playerId;
      const existing = merged[key];
      const stStints = st.clubStints
        ? mergeClubStintMaps(st.clubStints, undefined)
        : st.appearances > 0
          ? synthesizeClubStintsFromEntry(st)
          : undefined;
      const stReg = st.registeredCompetitionsByClub
        ? mergeRegisteredCompetitions(st.registeredCompetitionsByClub, undefined)
        : undefined;

      if (!existing) {
        merged[key] = {
          ...st,
          mainPositions: [...st.mainPositions],
          positionCounts: { ...st.positionCounts },
          transferHistory: st.transferHistory ? [...st.transferHistory] : undefined,
          ...(stStints ? { clubStints: stStints } : {}),
          ...(stReg ? { registeredCompetitionsByClub: stReg } : {}),
        };
      } else {
        existing.appearances += st.appearances;
        existing.starts += st.starts;
        existing.subAppearances += st.subAppearances;
        existing.minutesPlayed =
          (existing.minutesPlayed ?? 0) + (st.minutesPlayed ?? 0);
        existing.goals += st.goals;
        existing.assists += st.assists;
        existing.xgSum = Math.round((existing.xgSum + st.xgSum) * 100) / 100;
        existing.cleanSheets += st.cleanSheets;
        existing.momCount += st.momCount;
        existing.ratingSum =
          Math.round((existing.ratingSum + st.ratingSum) * 100) / 100;
        existing.avgRating =
          existing.appearances > 0
            ? Math.round((existing.ratingSum / existing.appearances) * 100) / 100
            : 0;
        for (const [pos, cnt] of Object.entries(st.positionCounts)) {
          existing.positionCounts[pos as SubPosition] =
            (existing.positionCounts[pos as SubPosition] ?? 0) + (cnt ?? 0);
        }
        const mergedStints = mergeClubStintMaps(existing.clubStints, stStints);
        if (mergedStints) {
          existing.clubStints = mergedStints;
        }
        const mergedReg = mergeRegisteredCompetitions(
          existing.registeredCompetitionsByClub,
          stReg,
        );
        if (mergedReg) {
          existing.registeredCompetitionsByClub = mergedReg;
        }
        // Keep latest club metadata (later competition map or user club after transfer)
        if (st.isUserTeam || (st.appearances > 0 && st.teamId !== existing.teamId)) {
          existing.teamId = st.teamId;
          existing.teamName = st.teamName;
          existing.teamShortName = st.teamShortName;
          existing.teamPrimaryColor = st.teamPrimaryColor;
          existing.teamSecondaryColor = st.teamSecondaryColor;
          existing.isUserTeam = st.isUserTeam;
        }
        if (st.transferHistory && st.transferHistory.length > 0) {
          const prev = existing.transferHistory ?? [];
          const dedup = [...prev];
          for (const rec of st.transferHistory) {
            if (
              !dedup.some(
                (r) =>
                  r.fromClubId === rec.fromClubId &&
                  r.toClubId === rec.toClubId &&
                  r.round === rec.round,
              )
            ) {
              dedup.push(rec);
            }
          }
          existing.transferHistory = dedup;
        }
      }
    }
  }

  return merged;
}

/**
 * Computes team match analytics solely from a MatchResult[] list (for Domestic Cup, UCL, or Combined Season).
 * Strictly NEVER aggregates knockout/cup/UCL results into League Points!
 */
export function computeMatchesOnlyAnalytics(params: {
  matches: MatchResult[];
  clubs: Club[];
  userClubId?: string;
  finalRank?: number;
  rankLabel?: string;
  competitionScope?: 'cup' | 'ucl' | 'combined';
  leaguePoints?: number | null;
  cupTriggerRounds?: readonly number[];
}): TeamSeasonAnalytics {
  const {
    matches,
    clubs,
    userClubId = USER_CLUB_ID,
    finalRank,
    rankLabel,
    competitionScope = 'combined',
    leaguePoints = null,
    cupTriggerRounds,
  } = params;
  const synthetic = computeTeamSeasonAnalytics({
    standings: [],
    userMatchHistory: matches,
    clubs,
    userClubId,
    cupTriggerRounds,
  });
  // without a table the totals are the sum of the home, away and neutral (one-off final) records
  const { won, drawn, lost, goalsFor: gf, goalsAgainst: ga } = synthetic;
  const played = won + drawn + lost;
  const winRatePct =
    played > 0 ? Math.round((won / played) * 1000) / 10 : 0;

  return {
    ...synthetic,
    competitionScope,
    finalRank: finalRank && finalRank > 0 ? finalRank : synthetic.finalRank,
    rankLabel,
    // Strictly regular league points only (never won*3+drawn across cup/UCL!)
    points: competitionScope === 'combined' ? (leaguePoints ?? 0) : 0,
    leaguePoints: leaguePoints ?? null,
    winRatePct,
    played,
    won,
    drawn,
    lost,
    goalsFor: gf,
    goalsAgainst: ga,
    goalDifference: gf - ga,
    finishingDiff: Math.round((gf - synthetic.totalXg) * 100) / 100,
    preventedDiff: Math.round((synthetic.totalXga - ga) * 100) / 100,
  };
}
