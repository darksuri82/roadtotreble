import type {
  Club,
  MatchCompetitionType,
  MatchResult,
  PlayerClubStintStats,
  PlayerCompetitionStintStats,
  PlayerSeasonStats,
  PlayerTransferRecord,
  StandingRow,
} from '../types/league';
import { formatPlayerRecordName } from '../types/player';
import type { Player, SubPosition } from '../types/player';
import { USER_CLUB_ID } from './matchEngine';

export function createInitialStandings(clubs: Club[]): StandingRow[] {
  return clubs
    .map((club) => ({
      teamId: club.id,
      teamName: club.name,
      shortName: club.shortName,
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      isUser: Boolean(club.isUser),
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      form: [] as ('W' | 'D' | 'L')[],
    }))
    .sort((a, b) => a.teamName.localeCompare(b.teamName, 'ko'));
}

export function sortStandings(rows: StandingRow[]): StandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDifference !== a.goalDifference) {
      return b.goalDifference - a.goalDifference;
    }
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.teamName.localeCompare(b.teamName, 'ko');
  });
}

export function findUserRankOrNull(
  standings: StandingRow[],
  userClubId = USER_CLUB_ID,
): number | null {
  if (standings.length === 0) return null;
  let idx = standings.findIndex((row) => row.teamId === userClubId);
  if (idx === -1 && userClubId === USER_CLUB_ID) {
    idx = standings.findIndex((row) => row.isUser);
  }
  return idx === -1 ? null : idx + 1;
}

export function getUserRank(
  standings: StandingRow[],
  userClubId = USER_CLUB_ID,
): number {
  if (standings.length === 0) return 1;
  const rank = findUserRankOrNull(standings, userClubId);
  return rank ?? standings.length;
}

/** v15.7 my league match has moved the table: where I stood before it (null before the first one). */
export function readLeagueRankMove(
  before: StandingRow[],
  after: StandingRow[],
  round: number,
): { round: number; from: number | null } | null {
  const played = (rows: StandingRow[]) => rows.find((r) => r.teamId === USER_CLUB_ID)?.played ?? 0;
  if (played(after) <= played(before)) return null;
  return { round, from: played(before) > 0 ? findUserRankOrNull(before) : null };
}

/** "5위 → 4위" and "3위와 2점 차": my place after the match and the club just above (below, at the top). */
export function describeLeagueRank(
  standings: StandingRow[],
  from: number | null,
): { place: string; gap: string; climbed: number } {
  const to = getUserRank(standings);
  const mine = standings[to - 1]?.points ?? 0;
  const place = from === null ? `${to}위` : from === to ? `${to}위 유지` : `${from}위 → ${to}위`;
  const climbed = from === null ? 0 : from - to;
  const other = standings[to === 1 ? 1 : to - 2];
  if (!other) return { place, gap: '', climbed };
  const points = Math.abs(other.points - mine);
  const gap = points === 0 ? `${to === 1 ? 2 : to - 1}위와 승점 같음` : to === 1 ? `2위에 ${points}점 앞섬` : `${to - 1}위와 ${points}점 차`;
  return { place, gap, climbed };
}

export function getPlayerStatById(
  statsMap: Record<string, PlayerSeasonStats> | null | undefined,
  playerId: string,
): PlayerSeasonStats | undefined {
  if (!statsMap) return undefined;
  return statsMap[playerId] ?? statsMap[`user::${playerId}`];
}

function mergeCompStint(
  a: PlayerCompetitionStintStats | undefined,
  b: PlayerCompetitionStintStats | undefined,
): PlayerCompetitionStintStats | undefined {
  if (!a) return b ? { ...b } : undefined;
  if (!b) return { ...a };
  const appearances = a.appearances + b.appearances;
  const ratingSum = Math.round((a.ratingSum + b.ratingSum) * 100) / 100;
  return {
    appearances,
    starts: a.starts + b.starts,
    subAppearances: a.subAppearances + b.subAppearances,
    minutesPlayed: a.minutesPlayed + b.minutesPlayed,
    goals: a.goals + b.goals,
    assists: a.assists + b.assists,
    xgSum: Math.round((a.xgSum + b.xgSum) * 100) / 100,
    cleanSheets: a.cleanSheets + b.cleanSheets,
    momCount: a.momCount + b.momCount,
    ratingSum,
    avgRating:
      appearances > 0 ? Math.round((ratingSum / appearances) * 100) / 100 : 0,
  };
}

export function cloneClubStint(stint: PlayerClubStintStats): PlayerClubStintStats {
  const byComp: PlayerClubStintStats['byCompetition'] = stint.byCompetition
    ? {}
    : undefined;
  if (stint.byCompetition && byComp) {
    for (const [k, v] of Object.entries(stint.byCompetition)) {
      if (v) byComp[k as MatchCompetitionType] = { ...v };
    }
  }
  return {
    ...stint,
    positionCounts: { ...stint.positionCounts },
    ...(byComp ? { byCompetition: byComp } : {}),
  };
}

export function mergeClubStintMaps(
  a: Record<string, PlayerClubStintStats> | undefined,
  b: Record<string, PlayerClubStintStats> | undefined,
): Record<string, PlayerClubStintStats> | undefined {
  if (!a && !b) return undefined;
  const out: Record<string, PlayerClubStintStats> = {};
  if (a) {
    for (const [tid, st] of Object.entries(a)) {
      out[tid] = cloneClubStint(st);
    }
  }
  if (b) {
    for (const [tid, st] of Object.entries(b)) {
      const prev = out[tid];
      if (!prev) {
        out[tid] = cloneClubStint(st);
      } else {
        const appearances = prev.appearances + st.appearances;
        const ratingSum = Math.round((prev.ratingSum + st.ratingSum) * 100) / 100;
        const mergedPos: Partial<Record<SubPosition, number>> = {
          ...prev.positionCounts,
        };
        for (const [pos, cnt] of Object.entries(st.positionCounts)) {
          const k = pos as SubPosition;
          mergedPos[k] = (mergedPos[k] ?? 0) + (cnt ?? 0);
        }
        const mergedByComp: Partial<
          Record<MatchCompetitionType, PlayerCompetitionStintStats>
        > = {};
        const comps: MatchCompetitionType[] = ['league', 'cup', 'ucl'];
        for (const c of comps) {
          const m = mergeCompStint(
            prev.byCompetition?.[c],
            st.byCompetition?.[c],
          );
          if (m) mergedByComp[c] = m;
        }
        out[tid] = {
          ...prev,
          teamName: st.teamName || prev.teamName,
          teamShortName: st.teamShortName || prev.teamShortName,
          teamPrimaryColor: st.teamPrimaryColor || prev.teamPrimaryColor,
          teamSecondaryColor: st.teamSecondaryColor || prev.teamSecondaryColor,
          isUserTeam: prev.isUserTeam || st.isUserTeam,
          appearances,
          starts: prev.starts + st.starts,
          subAppearances: prev.subAppearances + st.subAppearances,
          minutesPlayed: prev.minutesPlayed + st.minutesPlayed,
          goals: prev.goals + st.goals,
          assists: prev.assists + st.assists,
          xgSum: Math.round((prev.xgSum + st.xgSum) * 100) / 100,
          cleanSheets: prev.cleanSheets + st.cleanSheets,
          momCount: prev.momCount + st.momCount,
          ratingSum,
          avgRating:
            appearances > 0
              ? Math.round((ratingSum / appearances) * 100) / 100
              : 0,
          positionCounts: mergedPos,
          ...(Object.keys(mergedByComp).length > 0
            ? { byCompetition: mergedByComp }
            : {}),
        };
      }
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function mergeRegisteredCompetitions(
  a: Record<string, MatchCompetitionType[]> | undefined,
  b: Record<string, MatchCompetitionType[]> | undefined,
): Record<string, MatchCompetitionType[]> | undefined {
  if (!a && !b) return undefined;
  const out: Record<string, MatchCompetitionType[]> = {};
  const add = (src: Record<string, MatchCompetitionType[]> | undefined) => {
    if (!src) return;
    for (const [cid, list] of Object.entries(src)) {
      const cur = out[cid] ? [...out[cid]] : [];
      for (const comp of list) {
        if (!cur.includes(comp)) cur.push(comp);
      }
      out[cid] = cur;
    }
  };
  add(a);
  add(b);
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Safely creates a snapshot stint from a legacy PlayerSeasonStats entry that has appearances
 * recorded before v10.3.0 clubStints tracking existed.
 */
export function synthesizeClubStintsFromEntry(
  st: PlayerSeasonStats,
  fallbackCompetition?: MatchCompetitionType,
): Record<string, PlayerClubStintStats> {
  if (st.clubStints && Object.keys(st.clubStints).length > 0) {
    const cloned: Record<string, PlayerClubStintStats> = {};
    for (const [k, v] of Object.entries(st.clubStints)) {
      cloned[k] = cloneClubStint(v);
    }
    return cloned;
  }
  if (st.appearances <= 0 || !st.teamId) return {};
  const stint: PlayerClubStintStats = {
    teamId: st.teamId,
    teamName: st.teamName,
    teamShortName: st.teamShortName,
    teamPrimaryColor: st.teamPrimaryColor,
    teamSecondaryColor: st.teamSecondaryColor,
    isUserTeam: st.isUserTeam,
    appearances: st.appearances,
    starts: st.starts,
    subAppearances: st.subAppearances,
    minutesPlayed: st.minutesPlayed ?? st.starts * 84 + st.subAppearances * 22,
    goals: st.goals,
    assists: st.assists,
    xgSum: st.xgSum,
    cleanSheets: st.cleanSheets,
    momCount: st.momCount,
    ratingSum: st.ratingSum,
    avgRating: st.avgRating,
    positionCounts: { ...st.positionCounts },
    ...(fallbackCompetition
      ? {
          byCompetition: {
            [fallbackCompetition]: {
              appearances: st.appearances,
              starts: st.starts,
              subAppearances: st.subAppearances,
              minutesPlayed:
                st.minutesPlayed ?? st.starts * 84 + st.subAppearances * 22,
              goals: st.goals,
              assists: st.assists,
              xgSum: st.xgSum,
              cleanSheets: st.cleanSheets,
              momCount: st.momCount,
              ratingSum: st.ratingSum,
              avgRating: st.avgRating,
            },
          },
        }
      : {}),
  };
  return { [st.teamId]: stint };
}

/**
 * Projects a PlayerSeasonStats object strictly to the stint played for `clubId`.
 * - If `clubStints` is present, ONLY returns the stint matching `clubId` (or null if 0 apps for `clubId`).
 * - Legacy fallback (no `clubStints`): returns `st` if `st.teamId === clubId`, else null.
 */
export function extractClubStintAsSeasonStats(
  st: PlayerSeasonStats | null | undefined,
  clubId: string,
): PlayerSeasonStats | null {
  if (!st) return null;
  if (st.clubStints && Object.keys(st.clubStints).length > 0) {
    const stint = st.clubStints[clubId];
    if (!stint || stint.appearances <= 0) return null;
    return {
      ...st,
      teamId: stint.teamId,
      teamName: stint.teamName,
      teamShortName: stint.teamShortName,
      teamPrimaryColor: stint.teamPrimaryColor,
      teamSecondaryColor: stint.teamSecondaryColor,
      isUserTeam: stint.isUserTeam,
      appearances: stint.appearances,
      starts: stint.starts,
      subAppearances: stint.subAppearances,
      minutesPlayed: stint.minutesPlayed,
      goals: stint.goals,
      assists: stint.assists,
      xgSum: stint.xgSum,
      cleanSheets: stint.cleanSheets,
      momCount: stint.momCount,
      ratingSum: stint.ratingSum,
      avgRating: stint.avgRating,
      positionCounts: { ...stint.positionCounts },
    };
  }
  if (st.teamId !== clubId || st.appearances <= 0) return null;
  return st;
}

/**
 * Projects an entire PlayerSeasonStats map strictly to stats recorded while playing for `clubId`.
 */
export function projectStatsMapForClub(
  statsMap: Record<string, PlayerSeasonStats> | null | undefined,
  clubId: string,
): Record<string, PlayerSeasonStats> {
  if (!statsMap) return {};
  const out: Record<string, PlayerSeasonStats> = {};
  for (const st of Object.values(statsMap)) {
    const projected = extractClubStintAsSeasonStats(st, clubId);
    if (projected) {
      out[projected.playerId] = projected;
    }
  }
  return out;
}

/**
 * Computes combined season totals across all clubs stored in `st.clubStints` (or falls back to `st` totals).
 */
export function getPlayerAllStintsTotal(
  st: PlayerSeasonStats | null | undefined,
): { appearances: number; goals: number; assists: number; clubCount: number } {
  if (!st) return { appearances: 0, goals: 0, assists: 0, clubCount: 0 };
  if (!st.clubStints || Object.keys(st.clubStints).length === 0) {
    return {
      appearances: st.appearances,
      goals: st.goals,
      assists: st.assists,
      clubCount: st.appearances > 0 ? 1 : 0,
    };
  }
  const activeStints = Object.values(st.clubStints).filter(
    (s) => s.appearances > 0,
  );
  return {
    appearances: activeStints.reduce((acc, s) => acc + s.appearances, 0),
    goals: activeStints.reduce((acc, s) => acc + s.goals, 0),
    assists: activeStints.reduce((acc, s) => acc + s.assists, 0),
    clubCount: activeStints.length,
  };
}

/**
 * Strict competition trophy attribution rule:
 * A player earns a club's trophy in `competition` ONLY if they actually played >= 1 match
 * for `clubId` in that competition OR were registered on `clubId`'s roster during that competition.
 * In particular, players signed in the UCL special transfer window do NOT receive domestic league or cup trophies.
 */
export function hasPlayerEarnedCompetitionTrophy(params: {
  stats?: PlayerSeasonStats | null;
  clubId: string;
  competition: MatchCompetitionType;
  transferHistory?: PlayerTransferRecord[];
}): boolean {
  const { stats, clubId, competition, transferHistory } = params;
  if (!clubId) return false;

  const history = transferHistory ?? stats?.transferHistory ?? [];
  const stint = stats?.clubStints?.[clubId];
  const compStint = stint?.byCompetition?.[competition];

  // 1) Actually appeared for this club in this exact competition -> always earned!
  if (compStint && compStint.appearances > 0) {
    return true;
  }

  // 2) Explicitly registered on this club's roster during this competition -> earned!
  const registeredComps = stats?.registeredCompetitionsByClub?.[clubId];
  if (registeredComps) {
    return registeredComps.includes(competition);
  }

  // 3) Check if player ONLY joined this club during UCL special window -> NEVER league/cup!
  const joinedForUclOnly =
    history.some((r) => r.toClubId === clubId && r.competition === 'ucl') &&
    !history.some((r) => r.toClubId === clubId && r.competition !== 'ucl');
  if (joinedForUclOnly) {
    if (competition === 'league' || competition === 'cup') {
      return false;
    }
    // Joined for UCL special window: eligible for UCL trophy if currently at this club or appeared in UCL
    return stats?.teamId === clubId || Boolean(stint && stint.appearances > 0);
  }

  // 4) If clubStints exist for other clubs but NOT for this club, and player never registered here -> not earned
  if (stats?.clubStints && Object.keys(stats.clubStints).length > 0) {
    if (!stint) return false;
    // If stint has competition breakdown recorded for other competitions only, check if any app exists
    if (stint.byCompetition && Object.keys(stint.byCompetition).length > 0) {
      return Boolean(stint.byCompetition[competition]?.appearances);
    }
    return stint.appearances > 0;
  }

  // 5) Legacy save fallback (no clubStints / no registeredCompetitionsByClub)
  return Boolean(stats && stats.teamId === clubId && stats.appearances > 0);
}

/**
 * Normalizes legacy v2.4 saves where user squad stats were stored under `user::${playerId}`
 * into single-key `${playerId}` entries, merging any split pre/post-transfer stats cleanly
 * while preserving per-club stints.
 */
export function normalizeLegacyPlayerStatsMap(
  rawMap: Record<string, PlayerSeasonStats> | null | undefined,
): Record<string, PlayerSeasonStats> {
  if (!rawMap) return {};
  const normalized: Record<string, PlayerSeasonStats> = {};

  for (const st of Object.values(rawMap)) {
    const id = st.playerId;
    const existing = normalized[id];
    const clonedStints = st.clubStints
      ? mergeClubStintMaps(st.clubStints, undefined)
      : st.appearances > 0
        ? synthesizeClubStintsFromEntry(st)
        : undefined;
    const clonedReg = st.registeredCompetitionsByClub
      ? mergeRegisteredCompetitions(st.registeredCompetitionsByClub, undefined)
      : undefined;
    if (!existing) {
      normalized[id] = {
        ...st,
        minutesPlayed:
          st.minutesPlayed ?? st.starts * 84 + st.subAppearances * 22,
        mainPositions: [...st.mainPositions],
        positionCounts: { ...st.positionCounts },
        transferHistory: st.transferHistory ? [...st.transferHistory] : undefined,
        ...(clonedStints && Object.keys(clonedStints).length > 0
          ? { clubStints: clonedStints }
          : {}),
        ...(clonedReg ? { registeredCompetitionsByClub: clonedReg } : {}),
      };
    } else {
      const appearances = existing.appearances + st.appearances;
      const ratingSum = Math.round((existing.ratingSum + st.ratingSum) * 100) / 100;
      const preferNewClub = st.isUserTeam && !existing.isUserTeam;
      const mergedPos: PlayerSeasonStats['positionCounts'] = {
        ...existing.positionCounts,
      };
      for (const [pos, cnt] of Object.entries(st.positionCounts)) {
        const k = pos as keyof PlayerSeasonStats['positionCounts'];
        mergedPos[k] = (mergedPos[k] ?? 0) + (cnt ?? 0);
      }
      const mergedHistory = [
        ...(existing.transferHistory ?? []),
        ...(st.transferHistory ?? []),
      ];
      const existingStints =
        existing.clubStints ??
        (existing.appearances > 0
          ? synthesizeClubStintsFromEntry(existing)
          : undefined);
      const nextStints =
        clonedStints ??
        (st.appearances > 0 ? synthesizeClubStintsFromEntry(st) : undefined);
      const mergedStints = mergeClubStintMaps(existingStints, nextStints);
      const mergedReg = mergeRegisteredCompetitions(
        existing.registeredCompetitionsByClub,
        clonedReg,
      );
      normalized[id] = {
        ...(preferNewClub ? st : existing),
        appearances,
        starts: existing.starts + st.starts,
        subAppearances: existing.subAppearances + st.subAppearances,
        minutesPlayed:
          (existing.minutesPlayed ?? 0) + (st.minutesPlayed ?? 0),
        goals: existing.goals + st.goals,
        assists: existing.assists + st.assists,
        xgSum: Math.round((existing.xgSum + st.xgSum) * 100) / 100,
        cleanSheets: existing.cleanSheets + st.cleanSheets,
        momCount: existing.momCount + st.momCount,
        ratingSum,
        avgRating:
          appearances > 0
            ? Math.round((ratingSum / appearances) * 100) / 100
            : 0,
        positionCounts: mergedPos,
        transferHistory: mergedHistory.length > 0 ? mergedHistory : undefined,
        ...(mergedStints ? { clubStints: mergedStints } : {}),
        ...(mergedReg ? { registeredCompetitionsByClub: mergedReg } : {}),
      };
    }
  }

  return normalized;
}

/**
 * Computes a position-fair Season Team Ace score combining average rating,
 * appearance reliability (games played), and cumulative contributions (G/A/CS/MOM).
 */
export function computeSeasonAceScore(
  st: PlayerSeasonStats,
  maxTeamAppearances: number,
): number {
  const safeMax = Math.max(1, maxTeamAppearances);
  const appShare = Math.min(1, st.appearances / safeMax);
  const ratingScore = st.avgRating * 10;
  const availabilityBonus = appShare * 10 + Math.min(st.appearances, 55) * 0.14;
  let cumulativeBonus = 0;
  if (st.position === 'GK') {
    cumulativeBonus = st.cleanSheets * 0.95 + st.momCount * 1.4;
  } else if (st.position === 'DF') {
    cumulativeBonus =
      st.cleanSheets * 0.7 + st.goals * 1.1 + st.assists * 0.95 + st.momCount * 1.3;
  } else if (st.position === 'MF') {
    cumulativeBonus = st.goals * 0.85 + st.assists * 0.85 + st.momCount * 1.2;
  } else {
    cumulativeBonus = st.goals * 0.75 + st.assists * 0.6 + st.momCount * 1.1;
  }
  return ratingScore + availabilityBonus + cumulativeBonus;
}

/**
 * Selects the team's true Season Ace by enforcing a minimum appearances threshold
 * (>= 35% of the squad's highest appearances, minimum 8 games in full seasons)
 * and ranking by composite rating + appearances + cumulative stats.
 */
export function selectSeasonTeamAce(
  statsList: readonly PlayerSeasonStats[],
): PlayerSeasonStats | null {
  const active = statsList.filter((s) => s.appearances > 0);
  if (active.length === 0) return null;
  const maxApps = active.reduce((m, s) => Math.max(m, s.appearances), 1);
  const minApps =
    maxApps >= 12
      ? Math.max(8, Math.ceil(maxApps * 0.35))
      : Math.max(1, Math.ceil(maxApps * 0.5));
  const qualified = active.filter((s) => s.appearances >= minApps);
  const pool = qualified.length > 0 ? qualified : active;
  return (
    [...pool].sort((a, b) => {
      const diff =
        computeSeasonAceScore(b, maxApps) - computeSeasonAceScore(a, maxApps);
      if (Math.abs(diff) > 0.001) return diff;
      return (
        b.appearances - a.appearances ||
        b.goals + b.assists - (a.goals + a.assists) ||
        b.avgRating - a.avgRating
      );
    })[0] ?? null
  );
}

export function createInitialPlayerStatsMap(params: {
  clubs: Club[];
  userClub: Club;
  userSquad: Player[];
  aiRosters: Record<string, Player[]>;
  initialCompetitions?: MatchCompetitionType[];
}): Record<string, PlayerSeasonStats> {
  const {
    clubs,
    userClub,
    userSquad,
    aiRosters,
    initialCompetitions = ['league', 'cup'],
  } = params;
  const map: Record<string, PlayerSeasonStats> = {};

  const register = (p: Player, club: Club, isUserTeam: boolean) => {
    if (!p || typeof p.id !== 'string') return;
    // Worldwide unique playerId key: never overwrite user's owned player entry with an AI entry
    if (map[p.id] && map[p.id].isUserTeam && !isUserTeam) return;
    const fallbackSub: SubPosition =
      p.position === 'GK'
        ? 'GK'
        : p.position === 'DF'
          ? 'CB'
          : p.position === 'FW'
            ? 'ST'
            : 'CM';
    const safeMainPositions: SubPosition[] =
      Array.isArray(p.mainPositions) && p.mainPositions.length > 0
        ? [...p.mainPositions]
        : [fallbackSub];
    map[p.id] = {
      playerId: p.id,
      playerName: formatPlayerRecordName(p),
      teamId: club.id,
      teamName: club.name,
      teamShortName: club.shortName,
      teamPrimaryColor: club.primaryColor,
      teamSecondaryColor: club.secondaryColor,
      isUserTeam,
      position: p.position ?? 'MF',
      mainPositions: safeMainPositions,
      ovr: typeof p.ovr === 'number' ? p.ovr : 75,
      appearances: 0,
      starts: 0,
      subAppearances: 0,
      minutesPlayed: 0,
      goals: 0,
      assists: 0,
      xgSum: 0,
      cleanSheets: 0,
      momCount: 0,
      ratingSum: 0,
      avgRating: 0,
      positionCounts: {},
      isLegend: Boolean(p.isLegend),
      ...(p.classicEra ? { classicEra: p.classicEra } : {}),
      registeredCompetitionsByClub: {
        [club.id]: [...initialCompetitions],
      },
    };
  };

  for (const p of userSquad) {
    register(p, userClub, true);
  }

  for (const club of clubs) {
    if (club.id === USER_CLUB_ID) continue;
    const roster = aiRosters[club.id] ?? [];
    for (const p of roster) {
      register(p, club, false);
    }
  }

  return map;
}

export interface RoundUpdateResult {
  standings: StandingRow[];
  allPlayerStats: Record<string, PlayerSeasonStats>;
}

function recordPlayerMatchAppearance(params: {
  entry: PlayerSeasonStats;
  pr: MatchResult['playerRatings'][number];
  club: Club | undefined;
  isUser: boolean;
  competition: MatchCompetitionType;
  gotCleanSheet: boolean;
  gotMom: boolean;
}): void {
  const { entry, pr, club, isUser, competition, gotCleanSheet, gotMom } = params;

  // Backward-compat migration: if entry already had pre-v10.3 appearances without clubStints, snapshot them first
  if (
    entry.appearances > 0 &&
    (!entry.clubStints || Object.keys(entry.clubStints).length === 0)
  ) {
    entry.clubStints = synthesizeClubStintsFromEntry(entry, competition);
  }

  // Keep latest club attribution if player transferred mid-season
  if (club && entry.teamId !== pr.teamId) {
    entry.teamId = pr.teamId;
    entry.teamName = club.name;
    entry.teamShortName = club.shortName;
    entry.teamPrimaryColor = club.primaryColor;
    entry.teamSecondaryColor = club.secondaryColor;
    entry.isUserTeam = isUser;
  }

  const mins =
    typeof pr.minutesPlayed === 'number'
      ? pr.minutesPlayed
      : pr.isSub
        ? 24
        : 90;
  const xgDelta = pr.xg ?? 0;

  entry.appearances += 1;
  if (pr.isSub) {
    entry.subAppearances += 1;
  } else {
    entry.starts += 1;
  }
  entry.minutesPlayed = (entry.minutesPlayed ?? 0) + mins;
  entry.goals += pr.goals;
  entry.assists += pr.assists;
  entry.xgSum = Math.round((entry.xgSum + xgDelta) * 100) / 100;
  entry.ratingSum = Math.round((entry.ratingSum + pr.rating) * 100) / 100;
  entry.avgRating =
    Math.round((entry.ratingSum / entry.appearances) * 100) / 100;
  entry.positionCounts[pr.subPosition] =
    (entry.positionCounts[pr.subPosition] ?? 0) + 1;
  if (gotMom) entry.momCount += 1;
  if (gotCleanSheet) entry.cleanSheets += 1;

  // Accumulate per-club stint + per-competition breakdown
  if (!entry.clubStints) {
    entry.clubStints = {};
  }
  const stintKey = pr.teamId;
  let stint = entry.clubStints[stintKey];
  if (!stint) {
    stint = {
      teamId: pr.teamId,
      teamName: club?.name ?? entry.teamName ?? '',
      teamShortName: club?.shortName ?? entry.teamShortName ?? 'CLB',
      teamPrimaryColor: club?.primaryColor ?? entry.teamPrimaryColor ?? '#10b981',
      teamSecondaryColor: club?.secondaryColor ?? entry.teamSecondaryColor ?? '#ffffff',
      isUserTeam: isUser,
      appearances: 0,
      starts: 0,
      subAppearances: 0,
      minutesPlayed: 0,
      goals: 0,
      assists: 0,
      xgSum: 0,
      cleanSheets: 0,
      momCount: 0,
      ratingSum: 0,
      avgRating: 0,
      positionCounts: {},
      byCompetition: {},
    };
    entry.clubStints[stintKey] = stint;
  } else if (club) {
    stint.teamName = club.name;
    stint.teamShortName = club.shortName;
    stint.teamPrimaryColor = club.primaryColor;
    stint.teamSecondaryColor = club.secondaryColor;
    stint.isUserTeam = isUser;
  }

  stint.appearances += 1;
  if (pr.isSub) stint.subAppearances += 1;
  else stint.starts += 1;
  stint.minutesPlayed += mins;
  stint.goals += pr.goals;
  stint.assists += pr.assists;
  stint.xgSum = Math.round((stint.xgSum + xgDelta) * 100) / 100;
  stint.ratingSum = Math.round((stint.ratingSum + pr.rating) * 100) / 100;
  stint.avgRating =
    Math.round((stint.ratingSum / stint.appearances) * 100) / 100;
  stint.positionCounts[pr.subPosition] =
    (stint.positionCounts[pr.subPosition] ?? 0) + 1;
  if (gotMom) stint.momCount += 1;
  if (gotCleanSheet) stint.cleanSheets += 1;

  if (!stint.byCompetition) {
    stint.byCompetition = {};
  }
  const prevComp = stint.byCompetition[competition] ?? {
    appearances: 0,
    starts: 0,
    subAppearances: 0,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    xgSum: 0,
    cleanSheets: 0,
    momCount: 0,
    ratingSum: 0,
    avgRating: 0,
  };
  const nextCompApps = prevComp.appearances + 1;
  const nextCompRatingSum =
    Math.round((prevComp.ratingSum + pr.rating) * 100) / 100;
  stint.byCompetition[competition] = {
    appearances: nextCompApps,
    starts: prevComp.starts + (pr.isSub ? 0 : 1),
    subAppearances: prevComp.subAppearances + (pr.isSub ? 1 : 0),
    minutesPlayed: prevComp.minutesPlayed + mins,
    goals: prevComp.goals + pr.goals,
    assists: prevComp.assists + pr.assists,
    xgSum: Math.round((prevComp.xgSum + xgDelta) * 100) / 100,
    cleanSheets: prevComp.cleanSheets + (gotCleanSheet ? 1 : 0),
    momCount: prevComp.momCount + (gotMom ? 1 : 0),
    ratingSum: nextCompRatingSum,
    avgRating: Math.round((nextCompRatingSum / nextCompApps) * 100) / 100,
  };

  // Mark this competition as officially participated in for pr.teamId
  if (!entry.registeredCompetitionsByClub) {
    entry.registeredCompetitionsByClub = {};
  }
  const regList = entry.registeredCompetitionsByClub[stintKey] ?? [];
  if (!regList.includes(competition)) {
    entry.registeredCompetitionsByClub[stintKey] = [...regList, competition];
  }
}

/**
 * Applies all match results of a round to league standings and FULL-LEAGUE individual player stats
 * under single worldwide `playerId` keys so mid-season transfers seamlessly accumulate stats
 * while preserving strict per-club stints (`clubStints`).
 */
export function applyRoundResults(
  currentStandings: StandingRow[],
  roundResults: MatchResult[],
  clubsById: Record<string, Club>,
  currentStats: Record<string, PlayerSeasonStats>,
  userClubId = USER_CLUB_ID,
  competitionOverride?: MatchCompetitionType,
): RoundUpdateResult {
  const rowMap: Record<string, StandingRow> = {};
  for (const row of currentStandings) {
    rowMap[row.teamId] = { ...row, form: [...row.form] };
  }

  const nextStats = normalizeLegacyPlayerStatsMap(currentStats);

  for (const res of roundResults) {
    const comp: MatchCompetitionType =
      competitionOverride ?? res.competition ?? 'league';
    const home = rowMap[res.homeTeamId];
    const away = rowMap[res.awayTeamId];
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.goalsFor += res.homeGoals;
    home.goalsAgainst += res.awayGoals;
    away.goalsFor += res.awayGoals;
    away.goalsAgainst += res.homeGoals;
    home.goalDifference = home.goalsFor - home.goalsAgainst;
    away.goalDifference = away.goalsFor - away.goalsAgainst;

    if (res.homeGoals > res.awayGoals) {
      home.won += 1;
      home.points += 3;
      home.form = [...home.form.slice(-4), 'W'];
      away.lost += 1;
      away.form = [...away.form.slice(-4), 'L'];
    } else if (res.homeGoals < res.awayGoals) {
      away.won += 1;
      away.points += 3;
      away.form = [...away.form.slice(-4), 'W'];
      home.lost += 1;
      home.form = [...home.form.slice(-4), 'L'];
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
      home.form = [...home.form.slice(-4), 'D'];
      away.form = [...away.form.slice(-4), 'D'];
    }

    const homeCleanSheet = res.awayGoals === 0;
    const awayCleanSheet = res.homeGoals === 0;
    const momTeamId = res.playerRatings.find(
      (r) => r.playerId === res.momPlayerId,
    )?.teamId;

    // Accumulate full-league individual stats under single worldwide playerId key (at most 1 appearance per player per match)
    const seenInMatch = new Set<string>();
    for (const pr of res.playerRatings) {
      if (!pr.playerId || seenInMatch.has(pr.playerId)) continue;
      seenInMatch.add(pr.playerId);
      const club = clubsById[pr.teamId];
      const isUser = pr.teamId === userClubId;
      const statKey = pr.playerId;

      if (!nextStats[statKey]) {
        nextStats[statKey] = {
          playerId: pr.playerId,
          playerName: pr.playerName,
          teamId: pr.teamId,
          teamName: club?.name ?? '',
          teamShortName: club?.shortName ?? 'CLB',
          teamPrimaryColor: club?.primaryColor ?? '#10b981',
          teamSecondaryColor: club?.secondaryColor ?? '#ffffff',
          isUserTeam: isUser,
          position: pr.position,
          mainPositions: [pr.subPosition],
          ovr: 75,
          appearances: 0,
          starts: 0,
          subAppearances: 0,
          minutesPlayed: 0,
          goals: 0,
          assists: 0,
          xgSum: 0,
          cleanSheets: 0,
          momCount: 0,
          ratingSum: 0,
          avgRating: 0,
          positionCounts: {},
          isLegend: Boolean(pr.isLegend),
          ...(pr.classicEra ? { classicEra: pr.classicEra } : {}),
        };
      }

      const teamKeptCleanSheet =
        pr.teamId === res.homeTeamId ? homeCleanSheet : awayCleanSheet;
      const gotCleanSheet =
        teamKeptCleanSheet && (pr.position === 'GK' || pr.position === 'DF');
      const gotMom =
        pr.playerId === res.momPlayerId &&
        pr.teamId === (momTeamId ?? pr.teamId);

      recordPlayerMatchAppearance({
        entry: nextStats[statKey],
        pr,
        club,
        isUser,
        competition: comp,
        gotCleanSheet,
        gotMom,
      });
    }
  }

  return {
    standings: sortStandings(Object.values(rowMap)),
    allPlayerStats: nextStats,
  };
}

/**
 * Accumulates individual player stats for knockout / cup / UCL matches without modifying league standings.
 */
export function accumulateCompetitionPlayerStats(
  currentStats: Record<string, PlayerSeasonStats>,
  results: MatchResult[],
  clubsById: Record<string, Club>,
  userClubId = USER_CLUB_ID,
  competitionOverride?: MatchCompetitionType,
): Record<string, PlayerSeasonStats> {
  const nextStats = normalizeLegacyPlayerStatsMap(currentStats);

  for (const res of results) {
    const comp: MatchCompetitionType =
      competitionOverride ?? res.competition ?? 'cup';
    const homeCleanSheet = res.awayGoals === 0;
    const awayCleanSheet = res.homeGoals === 0;
    const momTeamId = res.playerRatings.find(
      (r) => r.playerId === res.momPlayerId,
    )?.teamId;

    const seenInMatch = new Set<string>();
    for (const pr of res.playerRatings) {
      if (!pr.playerId || seenInMatch.has(pr.playerId)) continue;
      seenInMatch.add(pr.playerId);
      const club = clubsById[pr.teamId];
      const isUser = pr.teamId === userClubId;
      const statKey = pr.playerId;

      if (!nextStats[statKey]) {
        nextStats[statKey] = {
          playerId: pr.playerId,
          playerName: pr.playerName,
          teamId: pr.teamId,
          teamName: club?.name ?? '',
          teamShortName: club?.shortName ?? 'CLB',
          teamPrimaryColor: club?.primaryColor ?? '#10b981',
          teamSecondaryColor: club?.secondaryColor ?? '#ffffff',
          isUserTeam: isUser,
          position: pr.position,
          mainPositions: [pr.subPosition],
          ovr: 75,
          appearances: 0,
          starts: 0,
          subAppearances: 0,
          minutesPlayed: 0,
          goals: 0,
          assists: 0,
          xgSum: 0,
          cleanSheets: 0,
          momCount: 0,
          ratingSum: 0,
          avgRating: 0,
          positionCounts: {},
          isLegend: Boolean(pr.isLegend),
          ...(pr.classicEra ? { classicEra: pr.classicEra } : {}),
        };
      }

      const teamKeptCleanSheet =
        pr.teamId === res.homeTeamId ? homeCleanSheet : awayCleanSheet;
      const gotCleanSheet =
        teamKeptCleanSheet && (pr.position === 'GK' || pr.position === 'DF');
      const gotMom =
        pr.playerId === res.momPlayerId &&
        pr.teamId === (momTeamId ?? pr.teamId);

      recordPlayerMatchAppearance({
        entry: nextStats[statKey],
        pr,
        club,
        isUser,
        competition: comp,
        gotCleanSheet,
        gotMom,
      });
    }
  }

  return nextStats;
}
