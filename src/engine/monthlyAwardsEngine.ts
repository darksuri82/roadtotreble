import { getClubManager } from '../data/aiManagers';
import type {
  MonthlyAwardRecord,
  MonthlyAwardsState,
  MonthlyMotmWinner,
  MonthlyPlayerStatSnapshot,
  MonthlyPotmCandidate,
  MonthlyStandingSnapshot,
  PotmHotStreakEntry,
} from '../types/game';
import type { Club, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player } from '../types/player';
import { USER_CLUB_ID } from './matchEngine';

export const POTM_HOT_STREAK_MATCHES = 3;
export const POTM_HOT_STREAK_OVR_BONUS = 1;
export const POTM_MIN_INTERVAL_APPS = 4;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Returns the league round checkpoints at which Monthly POTM / MOTM awards are evaluated.
 * - 20-team league (38R): 6, 12, 18, 24, 30, 36
 * - 18-team league (34R): 6, 12, 18, 24, 30
 */
export function getMonthlyAwardRounds(totalRounds: number): number[] {
  const rounds: number[] = [];
  const lastEligible = totalRounds >= 38 ? 36 : Math.min(30, totalRounds - 2);
  for (let r = 6; r <= lastEligible; r += 6) {
    rounds.push(r);
  }
  return rounds;
}

export function isMonthlyAwardRound(round: number, totalRounds: number): boolean {
  return getMonthlyAwardRounds(totalRounds).includes(round);
}

export function createInitialMonthlyAwardsState(): MonthlyAwardsState {
  return {
    lastPlayerSnapshot: {},
    lastStandingsSnapshot: {},
    lastEvaluatedRound: 0,
    history: [],
    pendingAwardModal: null,
    activeHotStreaks: [],
  };
}

export function capturePlayerStatsSnapshot(
  allPlayerStats: Record<string, PlayerSeasonStats>,
): Record<string, MonthlyPlayerStatSnapshot> {
  const snap: Record<string, MonthlyPlayerStatSnapshot> = {};
  for (const [id, st] of Object.entries(allPlayerStats)) {
    if (st.appearances <= 0) continue;
    snap[id] = {
      appearances: st.appearances,
      goals: st.goals,
      assists: st.assists,
      cleanSheets: st.cleanSheets,
      momCount: st.momCount,
      ratingSum: round2(st.ratingSum),
    };
  }
  return snap;
}

export function captureStandingsSnapshot(
  standings: readonly StandingRow[],
): Record<string, MonthlyStandingSnapshot> {
  const snap: Record<string, MonthlyStandingSnapshot> = {};
  for (const row of standings) {
    snap[row.teamId] = {
      played: row.played,
      wins: row.won,
      draws: row.drawn,
      losses: row.lost,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      points: row.points,
    };
  }
  return snap;
}

function computeIntervalPotmScore(params: {
  position: Player['position'];
  avgRating: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  mom: number;
  teamIntervalPoints: number;
}): number {
  const { position, avgRating, goals, assists, cleanSheets, mom, teamIntervalPoints } = params;
  const teamBonus = Math.min(4, Math.max(0, teamIntervalPoints * 0.22));

  if (position === 'GK') {
    return round2(avgRating * 14 + cleanSheets * 3.0 + mom * 4.5 + teamBonus);
  }
  if (position === 'DF') {
    return round2(
      avgRating * 13 +
        cleanSheets * 2.2 +
        goals * 3.6 +
        assists * 2.6 +
        mom * 4.5 +
        teamBonus,
    );
  }
  if (position === 'MF') {
    return round2(
      avgRating * 13 + goals * 2.8 + assists * 3.0 + mom * 4.5 + teamBonus,
    );
  }
  return round2(
    avgRating * 12.5 + goals * 3.2 + assists * 2.2 + mom * 4.5 + teamBonus,
  );
}

/**
 * Evaluates Monthly POTM & MOTM at every 6-round checkpoint strictly using interval deltas
 * (difference vs the snapshot saved at the previous award round) so early-season cumulative
 * stats can NEVER dominate later months.
 */
export function evaluateMonthlyAwards(params: {
  prevState?: MonthlyAwardsState | null;
  round: number;
  totalRounds: number;
  allPlayerStats: Record<string, PlayerSeasonStats>;
  standings: readonly StandingRow[];
  clubs: readonly Club[];
  userManagerName: string;
  userClubId?: string;
  suppressModal?: boolean;
}): {
  nextState: MonthlyAwardsState;
  award: MonthlyAwardRecord | null;
  grantUserTeamMoraleBoost: boolean;
} {
  const {
    prevState,
    round,
    totalRounds,
    allPlayerStats,
    standings,
    clubs,
    userManagerName,
    userClubId = USER_CLUB_ID,
    suppressModal = false,
  } = params;

  const base = prevState ?? createInitialMonthlyAwardsState();

  if (!isMonthlyAwardRound(round, totalRounds) || base.lastEvaluatedRound >= round) {
    return {
      nextState: base,
      award: null,
      grantUserTeamMoraleBoost: false,
    };
  }

  const fromRound = Math.max(1, base.lastEvaluatedRound + 1);
  const monthIndex = Math.max(1, Math.round(round / 6));
  const clubsById = new Map(clubs.map((c) => [c.id, c]));

  // 1) Interval standings deltas -> MOTM winner
  const motmCandidates: MonthlyMotmWinner[] = [];
  const intervalPointsByTeamId = new Map<string, number>();

  for (const row of standings) {
    const prev = base.lastStandingsSnapshot[row.teamId];
    const intervalPlayed = Math.max(0, row.played - (prev?.played ?? 0));
    const intervalWins = Math.max(0, row.won - (prev?.wins ?? 0));
    const intervalDraws = Math.max(0, row.drawn - (prev?.draws ?? 0));
    const intervalLosses = Math.max(0, row.lost - (prev?.losses ?? 0));
    const intervalGoalsFor = Math.max(0, row.goalsFor - (prev?.goalsFor ?? 0));
    const intervalGoalsAgainst = Math.max(
      0,
      row.goalsAgainst - (prev?.goalsAgainst ?? 0),
    );
    const intervalGoalDiff = intervalGoalsFor - intervalGoalsAgainst;
    const intervalPoints = Math.max(0, row.points - (prev?.points ?? 0));
    intervalPointsByTeamId.set(row.teamId, intervalPoints);

    const club = clubsById.get(row.teamId);
    const isUserTeam = row.teamId === userClubId || row.isUser;
    const managerName = isUserTeam
      ? userManagerName
      : club
        ? getClubManager(club).name
        : `${row.shortName} 감독`;

    motmCandidates.push({
      teamId: row.teamId,
      teamName: row.teamName,
      teamShortName: row.shortName,
      teamPrimaryColor: row.primaryColor,
      managerName,
      isUserTeam,
      intervalPlayed,
      intervalWins,
      intervalDraws,
      intervalLosses,
      intervalPoints,
      intervalGoalDiff,
      intervalGoalsFor,
    });
  }

  motmCandidates.sort(
    (a, b) =>
      b.intervalPoints - a.intervalPoints ||
      b.intervalGoalDiff - a.intervalGoalDiff ||
      b.intervalGoalsFor - a.intervalGoalsFor ||
      b.intervalWins - a.intervalWins,
  );

  const motm = motmCandidates[0] ?? null;

  // 2) Interval player deltas -> POTM winner & TOP 3 nominees
  const allIntervalCandidates: MonthlyPotmCandidate[] = [];
  for (const st of Object.values(allPlayerStats)) {
    const prev = base.lastPlayerSnapshot[st.playerId];
    const intervalApps = Math.max(0, st.appearances - (prev?.appearances ?? 0));
    if (intervalApps <= 0) continue;

    const intervalGoals = Math.max(0, st.goals - (prev?.goals ?? 0));
    const intervalAssists = Math.max(0, st.assists - (prev?.assists ?? 0));
    const intervalCleanSheets = Math.max(0, st.cleanSheets - (prev?.cleanSheets ?? 0));
    const intervalMom = Math.max(0, st.momCount - (prev?.momCount ?? 0));
    const intervalRatingSum = Math.max(
      0,
      round2(st.ratingSum - (prev?.ratingSum ?? 0)),
    );
    const intervalAvgRating = round2(intervalRatingSum / intervalApps);
    const teamIntervalPts = intervalPointsByTeamId.get(st.teamId) ?? 0;

    const score = computeIntervalPotmScore({
      position: st.position,
      avgRating: intervalAvgRating,
      goals: intervalGoals,
      assists: intervalAssists,
      cleanSheets: intervalCleanSheets,
      mom: intervalMom,
      teamIntervalPoints: teamIntervalPts,
    });

    allIntervalCandidates.push({
      playerId: st.playerId,
      playerName: st.playerName,
      teamId: st.teamId,
      teamName: st.teamName,
      teamShortName: st.teamShortName,
      teamPrimaryColor: st.teamPrimaryColor,
      position: st.position,
      isUserPlayer: st.isUserTeam || st.teamId === userClubId,
      intervalApps,
      intervalGoals,
      intervalAssists,
      intervalCleanSheets,
      intervalMom,
      intervalAvgRating,
      score,
    });
  }

  const qualified = allIntervalCandidates.filter(
    (c) => c.intervalApps >= POTM_MIN_INTERVAL_APPS,
  );
  const pool =
    qualified.length > 0
      ? qualified
      : allIntervalCandidates.filter((c) => c.intervalApps >= 1);

  pool.sort(
    (a, b) =>
      b.score - a.score ||
      b.intervalAvgRating - a.intervalAvgRating ||
      b.intervalGoals + b.intervalAssists - (a.intervalGoals + a.intervalAssists),
  );

  const potm = pool[0] ?? null;
  const awardRounds = getMonthlyAwardRounds(totalRounds);
  const finalAwardRound = awardRounds[awardRounds.length - 1] ?? 0;
  const hasMoreAwardRounds = round < finalAwardRound;
  const nextPlayerSnapshot = hasMoreAwardRounds
    ? capturePlayerStatsSnapshot(allPlayerStats)
    : {};
  const nextStandingsSnapshot = hasMoreAwardRounds
    ? captureStandingsSnapshot(standings)
    : {};

  if (!potm || !motm) {
    return {
      nextState: {
        ...base,
        lastPlayerSnapshot: nextPlayerSnapshot,
        lastStandingsSnapshot: nextStandingsSnapshot,
        lastEvaluatedRound: round,
      },
      award: null,
      grantUserTeamMoraleBoost: false,
    };
  }

  const record: MonthlyAwardRecord = {
    id: `monthly-award-r${round}`,
    monthIndex,
    fromRound,
    toRound: round,
    monthLabel: `${fromRound}~${round}R 이달의 시상`,
    potm,
    potmNominees: pool.slice(0, 3),
    motm,
  };

  // Grant 3-match POTM hot streak (+1 effective OVR) when user's player wins
  let nextHotStreaks = [...base.activeHotStreaks];
  if (potm.isUserPlayer) {
    nextHotStreaks = [
      ...nextHotStreaks.filter((h) => h.playerId !== potm.playerId),
      {
        playerId: potm.playerId,
        playerName: potm.playerName,
        awardedRound: round,
        matchesRemaining: POTM_HOT_STREAK_MATCHES,
      },
    ];
  }

  return {
    nextState: {
      lastPlayerSnapshot: nextPlayerSnapshot,
      lastStandingsSnapshot: nextStandingsSnapshot,
      lastEvaluatedRound: round,
      history: [...base.history, record],
      pendingAwardModal: suppressModal ? null : record,
      activeHotStreaks: nextHotStreaks,
    },
    award: record,
    grantUserTeamMoraleBoost: motm.isUserTeam,
  };
}

/**
 * Decrements active POTM hot streaks by 1 match after a completed user match
 * and drops any expired streaks (`matchesRemaining <= 0`).
 */
export function decrementPotmHotStreaks(
  state: MonthlyAwardsState | null | undefined,
): MonthlyAwardsState | undefined {
  if (!state) return undefined;
  if (state.activeHotStreaks.length === 0) return state;

  const remaining: PotmHotStreakEntry[] = [];
  for (const entry of state.activeHotStreaks) {
    const nextRem = entry.matchesRemaining - 1;
    if (nextRem > 0) {
      remaining.push({
        ...entry,
        matchesRemaining: nextRem,
      });
    }
  }

  return {
    ...state,
    activeHotStreaks: remaining,
  };
}

export function getPlayerPotmHotStreak(
  state: MonthlyAwardsState | null | undefined,
  playerId: string | null | undefined,
): PotmHotStreakEntry | null {
  if (!state || !playerId) return null;
  const found = state.activeHotStreaks.find(
    (e) => e.playerId === playerId && e.matchesRemaining > 0,
  );
  return found ?? null;
}

/**
 * Applies the restrained +1 effective OVR hot-streak boost onto cloned matchday player objects
 * without ever mutating base roster OVR.
 */
export function applyPotmHotStreakToPlayers(
  players: readonly Player[],
  state: MonthlyAwardsState | null | undefined,
): Player[] {
  if (!state || state.activeHotStreaks.length === 0) {
    return [...players];
  }
  const activeIds = new Set(
    state.activeHotStreaks
      .filter((e) => e.matchesRemaining > 0)
      .map((e) => e.playerId),
  );
  if (activeIds.size === 0) {
    return [...players];
  }

  return players.map((p) => {
    if (!activeIds.has(p.id)) return p;
    return {
      ...p,
      ovr: Math.min(99, p.ovr + POTM_HOT_STREAK_OVR_BONUS),
      att: Math.min(99, p.att + POTM_HOT_STREAK_OVR_BONUS),
      mid: Math.min(99, p.mid + POTM_HOT_STREAK_OVR_BONUS),
      def: Math.min(99, p.def + POTM_HOT_STREAK_OVR_BONUS),
    };
  });
}
