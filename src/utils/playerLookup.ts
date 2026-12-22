import {
  ACTIVE_PLAYERS,
  buildAiClubSquad16,
  getLeagueById,
  isStoryEraClubId,
  isStoryEraPlayerId,
  LEGEND_PLAYERS,
} from '../engine/dataLoader';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  getPlayerStatById,
  hasPlayerEarnedCompetitionTrophy,
  mergeClubStintMaps,
  mergeRegisteredCompetitions,
  synthesizeClubStintsFromEntry,
} from '../engine/standingsEngine';
import { UCL_EXTERNAL_TEAMS } from '../engine/uclEngine';
import type { SeasonState } from '../types/game';
import type {
  Club,
  LeagueId,
  MatchCompetitionType,
  PlayerClubStintStats,
  PlayerSeasonStats,
  PlayerTransferRecord,
} from '../types/league';
import type { Player, PlaystyleId, SubPosition } from '../types/player';

export interface PlayerCompetitionStatsBreakdown {
  league: PlayerSeasonStats | null;
  cup: PlayerSeasonStats | null;
  ucl: PlayerSeasonStats | null;
  total: PlayerSeasonStats | null;
  transferHistory: PlayerTransferRecord[];
  /** Chronologically ordered per-club stint breakdown (previous clubs -> current club) */
  clubStints: PlayerClubStintStats[];
  currentClubName?: string;
  clubSeasonHonors?: string[];
}

const ALL_REAL_BY_ID: Map<string, Player> = (() => {
  const m = new Map<string, Player>();
  for (const p of ACTIVE_PLAYERS) m.set(p.id, p);
  for (const p of LEGEND_PLAYERS) m.set(p.id, p);
  for (const entry of UCL_EXTERNAL_TEAMS) {
    for (const p of entry.roster) {
      if (!m.has(p.id)) m.set(p.id, p);
    }
  }
  return m;
})();

export function getPlayerNationalityMeta(
  playerId: string,
): { nationality: string; nationalityCode: string } | null {
  const found = ALL_REAL_BY_ID.get(playerId);
  if (!found) return null;
  return {
    nationality: found.nationality,
    nationalityCode: found.nationalityCode,
  };
}

function fallbackPlaystylesForPosition(sub: SubPosition): PlaystyleId[] {
  if (sub === 'GK') return ['shot_stopper'];
  if (sub === 'CB') return ['stopper_cb'];
  if (['LB', 'RB', 'LWB', 'RWB'].includes(sub)) return ['attacking_wingback'];
  if (sub === 'CDM') return ['ball_winner'];
  if (sub === 'CAM') return ['playmaker_10'];
  if (['LW', 'RW', 'LM', 'RM'].includes(sub)) return ['inverted_winger'];
  if (sub === 'ST') return ['complete_forward'];
  return ['box_to_box'];
}

/**
 * Resolves a Player object by `playerId` from user squad, season AI rosters, other 4 Big-5 leagues'
 * rosters, UCL AI rosters, static 2026-27/Legend/UCL databases, or falls back to `fallbackStats`.
 */
export function resolvePlayerById(params: {
  playerId: string;
  starters?: (Player | null)[];
  bench?: (Player | null)[];
  season?: SeasonState | null;
  fallbackStats?: PlayerSeasonStats | null;
}): Player | null {
  const { playerId, starters = [], bench = [], season, fallbackStats } = params;

  for (const p of starters) {
    if (p && p.id === playerId) return p;
  }
  for (const p of bench) {
    if (p && p.id === playerId) return p;
  }
  if (season) {
    for (const roster of Object.values(season.aiRosters)) {
      const found = roster.find((p) => p.id === playerId);
      if (found) return found;
    }
    if (season.otherLeagues) {
      for (const bg of Object.values(season.otherLeagues)) {
        if (!bg?.aiRosters) continue;
        for (const roster of Object.values(bg.aiRosters)) {
          const found = roster.find((p) => p.id === playerId);
          if (found) return found;
        }
      }
    }
    if (season.ucl) {
      for (const roster of Object.values(season.ucl.aiRosters)) {
        const found = roster.find((p) => p.id === playerId);
        if (found) return found;
      }
    }
  }

  const real = ALL_REAL_BY_ID.get(playerId);
  if (real) return real;

  if (fallbackStats) {
    const mainPos =
      fallbackStats.mainPositions.length > 0
        ? fallbackStats.mainPositions
        : ([
            fallbackStats.position === 'GK'
              ? 'GK'
              : fallbackStats.position === 'DF'
                ? 'CB'
                : fallbackStats.position === 'MF'
                  ? 'CM'
                  : 'ST',
          ] as SubPosition[]);
    const ovr = fallbackStats.ovr || 76;
    return {
      id: fallbackStats.playerId,
      name: fallbackStats.playerName,
      position: fallbackStats.position,
      mainPositions: mainPos,
      secondaryPositions: [],
      ovr,
      nationality: '유럽',
      nationalityCode: 'EU',
      leagueId: fallbackStats.isLegend ? 'LEGEND' : season?.leagueId ?? 'epl',
      club: fallbackStats.teamName || '소속 구단',
      att: fallbackStats.position === 'FW' ? Math.min(96, ovr + 1) : Math.max(30, ovr - 12),
      mid: fallbackStats.position === 'MF' ? Math.min(96, ovr + 1) : Math.max(55, ovr - 8),
      def:
        fallbackStats.position === 'DF' || fallbackStats.position === 'GK'
          ? Math.min(96, ovr + 1)
          : Math.max(40, ovr - 22),
      stamina: 82,
      playstyles: fallbackPlaystylesForPosition(mainPos[0]),
      scoutNote: fallbackStats.teamName ? `${fallbackStats.teamName} 소속` : '소속 구단 정보 없음',
      isLegend: fallbackStats.isLegend,
      ...(fallbackStats.classicEra ? { classicEra: fallbackStats.classicEra } : {}),
      isGenerated: true,
    };
  }

  return null;
}

function mergeTwoStats(
  a: PlayerSeasonStats | null,
  b: PlayerSeasonStats | null,
): PlayerSeasonStats | null {
  if (!a) return b;
  if (!b) return a;
  const appearances = a.appearances + b.appearances;
  const ratingSum = Math.round((a.ratingSum + b.ratingSum) * 100) / 100;
  const latest = b.isUserTeam || !a.isUserTeam ? b : a;
  const posCounts = { ...a.positionCounts };
  for (const [k, v] of Object.entries(b.positionCounts)) {
    const sub = k as SubPosition;
    posCounts[sub] = (posCounts[sub] ?? 0) + (v ?? 0);
  }
  const aStints = a.clubStints ?? (a.appearances > 0 ? synthesizeClubStintsFromEntry(a) : undefined);
  const bStints = b.clubStints ?? (b.appearances > 0 ? synthesizeClubStintsFromEntry(b) : undefined);
  const clubStints = mergeClubStintMaps(aStints, bStints);
  const registeredCompetitionsByClub = mergeRegisteredCompetitions(
    a.registeredCompetitionsByClub,
    b.registeredCompetitionsByClub,
  );
  return {
    ...latest,
    appearances,
    starts: a.starts + b.starts,
    subAppearances: a.subAppearances + b.subAppearances,
    minutesPlayed: (a.minutesPlayed ?? 0) + (b.minutesPlayed ?? 0),
    goals: a.goals + b.goals,
    assists: a.assists + b.assists,
    xgSum: Math.round((a.xgSum + b.xgSum) * 100) / 100,
    cleanSheets: a.cleanSheets + b.cleanSheets,
    momCount: a.momCount + b.momCount,
    ratingSum,
    avgRating:
      appearances > 0
        ? Math.round((ratingSum / appearances) * 100) / 100
        : 0,
    positionCounts: posCounts,
    ...(clubStints ? { clubStints } : {}),
    ...(registeredCompetitionsByClub ? { registeredCompetitionsByClub } : {}),
  };
}

function collectPlayerEarnedSeasonHonors(params: {
  totalStats: PlayerSeasonStats | null;
  fallbackTeamId: string | undefined;
  transferHistory: PlayerTransferRecord[];
  season: SeasonState | null | undefined;
}): string[] {
  const { totalStats, fallbackTeamId, transferHistory, season } = params;
  if (!season) return [];

  const candidateClubIds = new Set<string>();
  if (totalStats?.clubStints) {
    for (const cid of Object.keys(totalStats.clubStints)) {
      candidateClubIds.add(cid);
    }
  }
  if (totalStats?.registeredCompetitionsByClub) {
    for (const cid of Object.keys(totalStats.registeredCompetitionsByClub)) {
      candidateClubIds.add(cid);
    }
  }
  if (fallbackTeamId) candidateClubIds.add(fallbackTeamId);

  const honors: string[] = [];
  const pushUnique = (label: string) => {
    if (!honors.includes(label)) honors.push(label);
  };

  const canClaim = (clubId: string, competition: MatchCompetitionType): boolean =>
    hasPlayerEarnedCompetitionTrophy({
      stats: totalStats,
      clubId,
      competition,
      transferHistory,
    });

  for (const teamId of candidateClubIds) {
    // User league placement
    // v12.88 a league placement is an honour only once that league has finished (it showed
    // "우승 (1위)" at 19/38R while the trophy cabinet still had 0)
    const uIdx = season.standings.findIndex((r) => r.teamId === teamId);
    if (uIdx >= 0 && season.currentRound >= season.totalRounds && canClaim(teamId, 'league')) {
      const leagueMeta = getLeagueById(season.leagueId);
      if (uIdx === 0) pushUnique(`${leagueMeta.koreanName} 우승 (1위)`);
      else if (teamId === fallbackTeamId) pushUnique(`${leagueMeta.koreanName} ${uIdx + 1}위`);
    }
    if (
      season.cup?.completed &&
      season.cup.championTeamId === teamId &&
      canClaim(teamId, 'cup')
    ) {
      pushUnique(`${season.cup.meta.koreanName} 우승`);
    }

    // Other 4 Big-5 leagues placement + cup
    if (season.otherLeagues) {
      for (const bg of Object.values(season.otherLeagues)) {
        if (!bg) continue;
        const idx = bg.standings.findIndex((r) => r.teamId === teamId);
        if (idx >= 0 && bg.currentRound >= bg.totalRounds && canClaim(teamId, 'league')) {
          const meta = getLeagueById(bg.leagueId);
          if (idx === 0) pushUnique(`${meta.koreanName} 우승 (1위)`);
          else if (teamId === fallbackTeamId) pushUnique(`${meta.koreanName} ${idx + 1}위`);
        }
        if (
          bg.cup?.completed &&
          bg.cup.championTeamId === teamId &&
          canClaim(teamId, 'cup')
        ) {
          pushUnique(`${bg.cup.meta.koreanName} 우승`);
        }
      }
    }

    // UCL honors
    if (season.ucl?.completed && canClaim(teamId, 'ucl')) {
      if (season.ucl.championTeamId === teamId) {
        pushUnique('UEFA 챔피언스리그 우승');
      } else if (
        season.ucl.ties.final.some(
          (t) => t.teamAId === teamId || t.teamBId === teamId,
        )
      ) {
        pushUnique('UCL 준우승');
      } else if (
        season.ucl.ties.sf.some(
          (t) => t.teamAId === teamId || t.teamBId === teamId,
        )
      ) {
        pushUnique('UCL 4강');
      } else if (
        season.ucl.ties.qf.some(
          (t) => t.teamAId === teamId || t.teamBId === teamId,
        )
      ) {
        pushUnique('UCL 8강');
      } else if (
        season.ucl.ties.r16.some(
          (t) => t.teamAId === teamId || t.teamBId === teamId,
        )
      ) {
        pushUnique('UCL 16강');
      }
    }
  }

  return honors;
}

function clampLeagueStatsToMaxRounds(
  st: PlayerSeasonStats | null,
  maxRounds = 38,
): PlayerSeasonStats | null {
  if (!st || st.appearances <= maxRounds) return st;
  const ratio = maxRounds / Math.max(1, st.appearances);
  const clampedStarts = Math.min(maxRounds, Math.round(st.starts * ratio));
  const clampedSubs = Math.max(0, maxRounds - clampedStarts);
  const clampedRatingSum = Math.round(st.avgRating * maxRounds * 100) / 100;
  return {
    ...st,
    appearances: maxRounds,
    starts: clampedStarts,
    subAppearances: clampedSubs,
    minutesPlayed: Math.min(
      maxRounds * 90,
      Math.round((st.minutesPlayed ?? maxRounds * 82) * ratio),
    ),
    goals: Math.round(st.goals * ratio),
    assists: Math.round(st.assists * ratio),
    xgSum: Math.round(st.xgSum * ratio * 100) / 100,
    cleanSheets: Math.min(maxRounds, Math.round(st.cleanSheets * ratio)),
    momCount: Math.min(maxRounds, Math.round(st.momCount * ratio)),
    ratingSum: clampedRatingSum,
    avgRating: st.avgRating,
  };
}

/**
 * Merges a background league stat entry with the user league stat entry while preventing
 * cross-league trade duplication (where pre-trade stats were already seeded into the destination map).
 */
export function mergeCrossLeaguePlayerStats(
  bgLeague: PlayerSeasonStats | null | undefined,
  userLeague: PlayerSeasonStats | null | undefined,
  maxRounds = 38,
): PlayerSeasonStats | null {
  if (!bgLeague || bgLeague.appearances <= 0) {
    return clampLeagueStatsToMaxRounds(userLeague ?? null, maxRounds);
  }
  if (!userLeague || userLeague.appearances <= 0) {
    return clampLeagueStatsToMaxRounds(bgLeague, maxRounds);
  }

  const userHasTrade = Boolean(
    userLeague.transferHistory?.some((r) => r.type === 'trade'),
  );
  const bgHasTrade = Boolean(
    bgLeague.transferHistory?.some((r) => r.type === 'trade'),
  );
  const exceedsSingleSeason =
    userLeague.appearances + bgLeague.appearances > maxRounds;

  if (userHasTrade || bgHasTrade || exceedsSingleSeason) {
    // In trade transfers, pre-trade stats were seeded directly into the destination league map.
    // Pick the authoritative post-trade map instead of summing both maps a second time.
    const primary = userLeague.isUserTeam
      ? userLeague
      : bgLeague.appearances >= userLeague.appearances
        ? bgLeague
        : userLeague;
    return clampLeagueStatsToMaxRounds(primary, maxRounds);
  }

  return clampLeagueStatsToMaxRounds(
    mergeTwoStats(bgLeague, userLeague),
    maxRounds,
  );
}

/**
 * Builds the 4-row competition breakdown (League / Domestic Cup / UCL / Season Total),
 * chronologically ordered per-club stints, strictly earned club season honors,
 * and deduplicated mid-season transfer history for ANY player across all 5 leagues.
 */
export function buildPlayerCompetitionBreakdown(
  playerId: string,
  season: SeasonState | null | undefined,
  fallbackStats?: PlayerSeasonStats | null,
): PlayerCompetitionStatsBreakdown {
  const maxLeagueRounds = season?.totalRounds ?? 38;
  let leagueRaw = clampLeagueStatsToMaxRounds(
    getPlayerStatById(season?.allPlayerStats, playerId) ?? null,
    maxLeagueRounds,
  );
  let cupRaw = getPlayerStatById(season?.cupPlayerStats, playerId) ?? null;
  const uclRaw = getPlayerStatById(season?.uclPlayerStats, playerId) ?? null;

  // Also merge stats from the 4 background Big-5 leagues (handles both foreign stars & cross-league transfers!)
  if (season?.otherLeagues) {
    for (const bg of Object.values(season.otherLeagues)) {
      if (!bg) continue;
      const bgMaxRounds = Math.max(maxLeagueRounds, bg.totalRounds ?? 38);
      const bgLeague = getPlayerStatById(bg.playerStats, playerId);
      if (bgLeague && bgLeague.appearances > 0) {
        leagueRaw = mergeCrossLeaguePlayerStats(
          bgLeague,
          leagueRaw,
          bgMaxRounds,
        );
      }
      const bgCup = getPlayerStatById(bg.cupPlayerStats, playerId);
      if (bgCup && bgCup.appearances > 0) {
        cupRaw = mergeTwoStats(bgCup, cupRaw);
      }
    }
  }

  const league = leagueRaw && leagueRaw.appearances > 0 ? leagueRaw : null;
  const cup = cupRaw && cupRaw.appearances > 0 ? cupRaw : null;
  const ucl = uclRaw && uclRaw.appearances > 0 ? uclRaw : null;

  let total = mergeTwoStats(mergeTwoStats(league, cup), ucl);
  if (!total && fallbackStats && fallbackStats.appearances > 0) {
    total = fallbackStats;
  }

  // Carry over registeredCompetitionsByClub from any 0-app map (e.g. player signed for UCL but hasn't played yet)
  const mergedRegAll = mergeRegisteredCompetitions(
    mergeRegisteredCompetitions(
      leagueRaw?.registeredCompetitionsByClub,
      cupRaw?.registeredCompetitionsByClub,
    ),
    mergeRegisteredCompetitions(
      uclRaw?.registeredCompetitionsByClub,
      fallbackStats?.registeredCompetitionsByClub,
    ),
  );
  if (total && mergedRegAll) {
    total = { ...total, registeredCompetitionsByClub: mergedRegAll };
  }

  const historyPool: PlayerTransferRecord[] = [
    ...(leagueRaw?.transferHistory ?? []),
    ...(cupRaw?.transferHistory ?? []),
    ...(uclRaw?.transferHistory ?? []),
    ...(fallbackStats?.transferHistory ?? []),
  ];
  const transferHistory: PlayerTransferRecord[] = [];
  for (const rec of historyPool) {
    if (
      !transferHistory.some(
        (r) =>
          r.fromClubId === rec.fromClubId &&
          r.toClubId === rec.toClubId &&
          r.round === rec.round,
      )
    ) {
      transferHistory.push(rec);
    }
  }

  const latestStat =
    (league?.isUserTeam ? league : null) ??
    ucl ??
    cup ??
    league ??
    fallbackStats ??
    null;

  // Build chronologically ordered per-club stints (previous clubs -> current club)
  const stintMap = total?.clubStints ?? {};
  const clubOrder: string[] = [];
  for (const tr of transferHistory) {
    if (tr.fromClubId && !clubOrder.includes(tr.fromClubId)) {
      clubOrder.push(tr.fromClubId);
    }
    if (tr.toClubId && !clubOrder.includes(tr.toClubId)) {
      clubOrder.push(tr.toClubId);
    }
  }
  const currentTeamId =
    leagueRaw?.teamId ?? uclRaw?.teamId ?? latestStat?.teamId;
  if (currentTeamId && !clubOrder.includes(currentTeamId)) {
    clubOrder.push(currentTeamId);
  }
  for (const cid of Object.keys(stintMap)) {
    if (!clubOrder.includes(cid)) clubOrder.push(cid);
  }

  const clubStints: PlayerClubStintStats[] = [];
  for (const cid of clubOrder) {
    const stint = stintMap[cid];
    if (stint && stint.appearances > 0) {
      clubStints.push(stint);
    }
  }
  // Ensure user club stint sits last when player transferred TO user club
  clubStints.sort((a, b) => {
    const aIsCurrent = a.teamId === currentTeamId ? 1 : 0;
    const bIsCurrent = b.teamId === currentTeamId ? 1 : 0;
    if (aIsCurrent !== bIsCurrent) return aIsCurrent - bIsCurrent;
    return clubOrder.indexOf(a.teamId) - clubOrder.indexOf(b.teamId);
  });

  const clubSeasonHonors = collectPlayerEarnedSeasonHonors({
    totalStats: total ?? leagueRaw ?? uclRaw ?? fallbackStats ?? null,
    fallbackTeamId: currentTeamId,
    transferHistory,
    season,
  });

  return {
    league,
    cup,
    ucl,
    total,
    transferHistory,
    clubStints,
    currentClubName: latestStat?.teamName || undefined,
    clubSeasonHonors,
  };
}

/**
 * Resolves the 16-player squad (11 starters + 5 core bench: 1 GK, 2 DF, 2 MF/FW)
 * for any club clicked in standings or brackets.
 */
export function resolveClubRoster(params: {
  clubId: string;
  club?: Club | null;
  leagueId?: LeagueId;
  season?: SeasonState | null;
  userStarters?: (Player | null)[];
  userBench?: (Player | null)[];
}): Player[] {
  const {
    clubId,
    club,
    leagueId,
    season,
    userStarters = [],
    userBench = [],
  } = params;

  if (clubId === USER_CLUB_ID) {
    return [...userStarters, ...userBench].filter(
      (p): p is Player => p !== null,
    );
  }

  const ownedIds = new Set<string>([
    ...userStarters.filter((p): p is Player => p !== null).map((p) => p.id),
    ...userBench.filter((p): p is Player => p !== null).map((p) => p.id),
  ]);
  const excludeIds = new Set<string>([
    ...ownedIds,
    ...(season?.departedPlayerIds ?? []),
  ]);

  const ext = UCL_EXTERNAL_TEAMS.find((t) => t.club.id === clubId);
  if (ext) return ext.roster.filter((p) => !ownedIds.has(p.id));

  let liveRoster: Player[] | undefined;
  let resolvedLeagueId: LeagueId = leagueId ?? season?.leagueId ?? 'epl';

  if (season?.aiRosters[clubId] && season.aiRosters[clubId].length > 0) {
    liveRoster = season.aiRosters[clubId];
    resolvedLeagueId = season.leagueId;
  } else if (season?.otherLeagues) {
    for (const bg of Object.values(season.otherLeagues)) {
      const bgRoster = bg?.aiRosters?.[clubId];
      if (bgRoster && bgRoster.length > 0) {
        liveRoster = bgRoster;
        resolvedLeagueId = bg!.leagueId;
        break;
      }
    }
  }
  if (
    !liveRoster &&
    season?.ucl?.aiRosters[clubId] &&
    season.ucl.aiRosters[clubId].length > 0
  ) {
    liveRoster = season.ucl.aiRosters[clubId];
  }

  if (club) {
    const strictRosterOnly =
      isStoryEraClubId(club.id) ||
      Boolean(liveRoster?.some((p) => isStoryEraPlayerId(p.id)));
    return buildAiClubSquad16({
      club,
      leagueId: resolvedLeagueId,
      liveAiRoster: liveRoster,
      ownedIds,
      excludeIds,
      strictRosterOnly,
    }).all16;
  }

  if (liveRoster && liveRoster.length > 0) {
    return liveRoster.filter((p) => !ownedIds.has(p.id));
  }

  return [];
}
