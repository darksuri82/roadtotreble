import type {
  MvpOddsEntry,
  MvpOddsSnapshot,
  SeasonState,
  TitleOddsEntry,
  TitleOddsSnapshot,
} from '../types/game';
import type { Club, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player } from '../types/player';
import { round1, round2 } from '../utils/numberFormat';
import { USER_CLUB_ID } from './matchEngine';

const MAX_DECIMAL_ODDS = 500;
const MIN_DECIMAL_ODDS = 1.01;
const BOOKMAKER_OVERROUND = 1.05;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function probToDecimalOdds(prob01: number): number {
  const safeProb = clamp(prob01, 0.002, 0.99);
  const raw = 1 / (safeProb * BOOKMAKER_OVERROUND);
  return round2(clamp(raw, MIN_DECIMAL_ODDS, MAX_DECIMAL_ODDS));
}

function computeRecentFormScore(form: readonly ('W' | 'D' | 'L')[] | undefined): number {
  if (!form || form.length === 0) return 0;
  const last5 = form.slice(-5);
  let score = 0;
  for (let i = 0; i < last5.length; i += 1) {
    const weight = 0.75 + i * 0.1;
    const res = last5[i];
    if (res === 'W') score += 0.42 * weight;
    else if (res === 'L') score -= 0.42 * weight;
  }
  return score;
}

function estimateClubOvr(club: Club): number {
  const att = Number.isFinite(club.att) ? club.att : 76;
  const mid = Number.isFinite(club.mid) ? club.mid : 76;
  const def = Number.isFinite(club.def) ? club.def : 76;
  return (att + mid + def) / 3;
}

/** Expected points per game from club strength OVR (realistic Big-5 range ~0.85 .. 2.38 PPG) */
function expectedPpgFromOvr(ovr: number): number {
  const safe = clamp(ovr, 65, 96);
  return clamp(1.38 + (safe - 78) * 0.092, 0.72, 2.42);
}

export interface ComputeTitleOddsParams {
  round: number;
  totalRounds: number;
  clubs: readonly Club[];
  standings: readonly StandingRow[];
  userTeamId?: string;
  /** Optional live effective OVR override for the user club (e.g. from chemistry ratings) */
  userTeamOvrOverride?: number | null;
  prevSnapshot?: TitleOddsSnapshot | null;
  topCount?: number;
}

/**
 * Pure, reusable League Title Odds calculator (0R opening & every league round).
 * Combines current points, remaining matches, goal difference, last-5 form, and club OVR.
 * Always includes Top contenders (4~5) + user club (even if outside top 5).
 * Designed with generic props so Phase 4 Multiplayer League can reuse it directly.
 */
export function computeTitleOddsSnapshot(
  params: ComputeTitleOddsParams,
): TitleOddsSnapshot {
  const {
    round,
    totalRounds,
    clubs,
    standings,
    userTeamId = USER_CLUB_ID,
    userTeamOvrOverride = null,
    prevSnapshot = null,
    topCount = 5,
  } = params;

  const safeRound = Math.max(0, Math.floor(round));
  const safeTotalRounds = Math.max(1, Math.floor(totalRounds));
  const remaining = Math.max(0, safeTotalRounds - safeRound);

  const clubById = new Map<string, Club>();
  for (const c of clubs) clubById.set(c.id, c);

  const rankById = new Map<string, number>();
  const rowById = new Map<string, StandingRow>();
  standings.forEach((row, idx) => {
    rankById.set(row.teamId, idx + 1);
    rowById.set(row.teamId, row);
  });

  const leaderPts = standings[0]?.points ?? 0;
  const secondPts = standings[1]?.points ?? 0;
  const prevByTeam = new Map<string, TitleOddsEntry>();
  for (const e of prevSnapshot?.entries ?? []) {
    prevByTeam.set(e.teamId, e);
  }

  // Evaluate projected finish power for every club in the league
  interface ClubPower {
    club: Club;
    rank: number;
    points: number;
    projectedPts: number;
    mathematicallyOut: boolean;
    mathematicallyClinched: boolean;
  }

  const powers: ClubPower[] = clubs.map((club, idx) => {
    const row = rowById.get(club.id);
    const rank = rankById.get(club.id) ?? idx + 1;
    const points = row?.points ?? 0;
    const gd = row?.goalDifference ?? 0;
    const isUser = club.id === userTeamId;
    const clubOvr =
      isUser && typeof userTeamOvrOverride === 'number' && Number.isFinite(userTeamOvrOverride)
        ? userTeamOvrOverride
        : estimateClubOvr(club);

    const formAdj = safeRound > 0 ? computeRecentFormScore(row?.form) : 0;
    const expFuturePts = remaining * expectedPpgFromOvr(clubOvr);
    const gdAdj = safeRound > 0 ? clamp(gd * 0.045, -2.5, 2.5) : 0;

    // Pre-season (0R) emphasizes raw OVR; mid/late season smoothly transitions to actual points + remaining projection
    const projectedPts =
      safeRound === 0
        ? expFuturePts + (clubOvr - 78) * 0.65
        : points + expFuturePts + formAdj + gdAdj;

    const maxPossiblePts = points + remaining * 3;
    const mathematicallyOut = safeRound > 0 && maxPossiblePts < leaderPts;
    const mathematicallyClinched =
      safeRound > 0 &&
      rank === 1 &&
      (remaining === 0 || points > secondPts + remaining * 3);

    return {
      club,
      rank,
      points,
      projectedPts,
      mathematicallyOut,
      mathematicallyClinched,
    };
  });

  if (powers.length === 0) {
    return { round: safeRound, entries: [] };
  }

  const clinchedClub = powers.find((p) => p.mathematicallyClinched);

  // Softmax temperature narrows as season approaches final round
  const temperature = Math.max(1.6, 2.4 + remaining * 0.16);
  const activePowers = powers.filter((p) => !p.mathematicallyOut);
  const maxProj = Math.max(
    ...(activePowers.length > 0 ? activePowers : powers).map((p) => p.projectedPts),
  );

  const weights = powers.map((p) => {
    if (clinchedClub) {
      return p.club.id === clinchedClub.club.id ? 995 : 0.25;
    }
    if (p.mathematicallyOut) {
      return 0.0005;
    }
    const z = clamp((p.projectedPts - maxProj) / temperature, -18, 0);
    return Math.exp(z);
  });

  const weightSum = weights.reduce((acc, w) => acc + w, 0) || 1;

  const allEntries: TitleOddsEntry[] = powers.map((p, idx) => {
    const rawProb = weights[idx] / weightSum;
    const probPct = round1(clamp(rawProb * 100, 0.1, 99.5));
    const decimalOdds = probToDecimalOdds(probPct / 100);
    const prev = prevByTeam.get(p.club.id);
    return {
      teamId: p.club.id,
      teamName: p.club.name,
      shortName: p.club.shortName,
      primaryColor: p.club.primaryColor || '#10b981',
      isUser: p.club.id === userTeamId,
      rank: p.rank,
      points: p.points,
      probabilityPct: probPct,
      decimalOdds,
      deltaProbPct: prev ? round1(probPct - prev.probabilityPct) : 0,
      deltaOdds: prev ? round2(decimalOdds - prev.decimalOdds) : 0,
    };
  });

  allEntries.sort(
    (a, b) =>
      b.probabilityPct - a.probabilityPct ||
      a.decimalOdds - b.decimalOdds ||
      a.rank - b.rank,
  );

  const picked = allEntries.slice(0, Math.max(4, topCount));
  if (!picked.some((e) => e.isUser)) {
    const userEntry = allEntries.find((e) => e.isUser);
    if (userEntry) picked.push(userEntry);
  }

  return {
    round: safeRound,
    entries: picked,
  };
}

export interface ComputeMvpOddsParams {
  round: number;
  totalRounds: number;
  clubs: readonly Club[];
  standings: readonly StandingRow[];
  allPlayerStats: Record<string, PlayerSeasonStats>;
  aiRosters: Record<string, Player[]>;
  userStarters: readonly (Player | null)[];
  userBench?: readonly (Player | null)[];
  userTeamId?: string;
  prevSnapshot?: MvpOddsSnapshot | null;
  topCount?: number;
}

/**
 * Pure, reusable League MVP (Player of the Season) Odds calculator.
 * Evaluates avgRating, goals, assists, MOM count, clean sheets (GK/DF), and club league standing.
 * Always includes Top 5 league candidates + our team's top-performing player.
 */
export function computeMvpOddsSnapshot(
  params: ComputeMvpOddsParams,
): MvpOddsSnapshot {
  const {
    round,
    totalRounds,
    clubs,
    standings,
    allPlayerStats,
    aiRosters,
    userStarters,
    userBench = [],
    userTeamId = USER_CLUB_ID,
    prevSnapshot = null,
    topCount = 5,
  } = params;

  const safeRound = Math.max(0, Math.floor(round));
  const safeTotalRounds = Math.max(1, Math.floor(totalRounds));
  const leagueSize = Math.max(1, clubs.length);

  const clubById = new Map<string, Club>();
  for (const c of clubs) clubById.set(c.id, c);

  const rankById = new Map<string, number>();
  standings.forEach((row, idx) => {
    rankById.set(row.teamId, idx + 1);
  });

  const prevByPlayer = new Map<string, MvpOddsEntry>();
  for (const e of prevSnapshot?.entries ?? []) {
    prevByPlayer.set(e.playerId, e);
  }

  interface CandidateScore {
    playerId: string;
    playerName: string;
    teamId: string;
    teamName: string;
    teamShortName: string;
    teamPrimaryColor: string;
    position: Player['position'];
    isUserPlayer: boolean;
    avgRating: number;
    goals: number;
    assists: number;
    momCount: number;
    score: number;
  }

  const candidates: CandidateScore[] = [];

  if (safeRound === 0) {
    // Pre-season 0R: score top players across all clubs by OVR + attacking prestige + club strength
    const pushClubRoster = (clubId: string, roster: readonly (Player | null)[]) => {
      const club = clubById.get(clubId);
      if (!club) return;
      const clubOvr = estimateClubOvr(club);
      const isUserTeam = clubId === userTeamId;
      for (const p of roster) {
        if (!p) continue;
        const posPrestige =
          p.position === 'FW' ? 2.4 : p.position === 'MF' ? 1.5 : p.position === 'DF' ? 0.4 : 0.2;
        const score = p.ovr * 1.15 + posPrestige + (clubOvr - 76) * 0.45;
        candidates.push({
          playerId: p.id,
          playerName: p.name,
          teamId: club.id,
          teamName: club.name,
          teamShortName: club.shortName,
          teamPrimaryColor: club.primaryColor || '#10b981',
          position: p.position,
          isUserPlayer: isUserTeam,
          avgRating: 0,
          goals: 0,
          assists: 0,
          momCount: 0,
          score,
        });
      }
    };

    pushClubRoster(userTeamId, [...userStarters, ...userBench]);
    for (const c of clubs) {
      if (c.id === userTeamId) continue;
      pushClubRoster(c.id, (aiRosters[c.id] ?? []).slice(0, 11));
    }
  } else {
    const minApps = Math.max(1, Math.floor(safeRound * 0.35));
    const userClub = clubById.get(userTeamId);
    const userSquadIds = new Set(
      [...userStarters, ...userBench]
        .filter((p): p is Player => p !== null)
        .map((p) => p.id),
    );

    for (const st of Object.values(allPlayerStats)) {
      if (!st || st.appearances < minApps) continue;
      const teamId = st.teamId;
      const club = clubById.get(teamId);
      if (!club) continue;
      const rank = rankById.get(teamId) ?? Math.ceil(leagueSize / 2);
      const rankBonus =
        rank === 1
          ? 4.2
          : rank <= 2
            ? 3.1
            : rank <= 4
              ? 2.0
              : rank <= 6
                ? 0.9
                : -0.6;
      const avgRating = Number.isFinite(st.avgRating) ? st.avgRating : 6.5;
      const goals = st.goals ?? 0;
      const assists = st.assists ?? 0;
      const momCount = st.momCount ?? 0;
      const csBonus =
        st.position === 'GK' || st.position === 'DF'
          ? (st.cleanSheets ?? 0) * 0.55
          : 0;
      const appWeight = Math.min(1, st.appearances / Math.max(1, safeRound * 0.72));
      const rawScore =
        (avgRating - 6.0) * 14.5 +
        goals * 1.15 +
        assists * 0.85 +
        momCount * 2.2 +
        csBonus +
        rankBonus;

      candidates.push({
        playerId: st.playerId,
        playerName: st.playerName,
        teamId,
        teamName: club.name,
        teamShortName: club.shortName,
        teamPrimaryColor: club.primaryColor || '#10b981',
        position: st.position,
        isUserPlayer: teamId === userTeamId || userSquadIds.has(st.playerId),
        avgRating: round2(avgRating),
        goals,
        assists,
        momCount,
        score: rawScore * (0.65 + 0.35 * appWeight),
      });
    }

    // Fallback if user team has no qualifying player yet (e.g. brand-new transfer or 0 apps)
    if (userClub && !candidates.some((c) => c.isUserPlayer)) {
      const topUserStarter = [...userStarters]
        .filter((p): p is Player => p !== null)
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (topUserStarter) {
        candidates.push({
          playerId: topUserStarter.id,
          playerName: topUserStarter.name,
          teamId: userClub.id,
          teamName: userClub.name,
          teamShortName: userClub.shortName,
          teamPrimaryColor: userClub.primaryColor || '#10b981',
          position: topUserStarter.position,
          isUserPlayer: true,
          avgRating: 0,
          goals: 0,
          assists: 0,
          momCount: 0,
          score: 0,
        });
      }
    }
  }

  if (candidates.length === 0) {
    return { round: safeRound, entries: [] };
  }

  candidates.sort(
    (a, b) => b.score - a.score || b.avgRating - a.avgRating || b.goals - a.goals,
  );

  // Use top 24 pool for softmax normalization so probabilities are sharp and realistic
  const pool = candidates.slice(0, 24);
  if (!pool.some((c) => c.isUserPlayer)) {
    const bestUser = candidates.find((c) => c.isUserPlayer);
    if (bestUser) pool.push(bestUser);
  }

  const maxScore = pool[0].score;
  const progressRatio = clamp(safeRound / safeTotalRounds, 0, 1);
  const temperature = safeRound === 0 ? 5.2 : Math.max(2.6, 6.2 - progressRatio * 3.2);

  const weights = pool.map((c) => {
    const z = clamp((c.score - maxScore) / temperature, -16, 0);
    return Math.exp(z);
  });
  const weightSum = weights.reduce((acc, w) => acc + w, 0) || 1;

  const entries: MvpOddsEntry[] = pool.map((c, idx) => {
    const probPct = round1(clamp((weights[idx] / weightSum) * 100, 0.1, 95));
    const decimalOdds = probToDecimalOdds(probPct / 100);
    const prev = prevByPlayer.get(c.playerId);
    return {
      playerId: c.playerId,
      playerName: c.playerName,
      teamId: c.teamId,
      teamName: c.teamName,
      teamShortName: c.teamShortName,
      teamPrimaryColor: c.teamPrimaryColor,
      position: c.position,
      isUserPlayer: c.isUserPlayer,
      avgRating: c.avgRating,
      goals: c.goals,
      assists: c.assists,
      momCount: c.momCount,
      probabilityPct: probPct,
      decimalOdds,
      deltaProbPct: prev ? round1(probPct - prev.probabilityPct) : 0,
      deltaOdds: prev ? round2(decimalOdds - prev.decimalOdds) : 0,
    };
  });

  entries.sort(
    (a, b) =>
      b.probabilityPct - a.probabilityPct ||
      a.decimalOdds - b.decimalOdds ||
      b.avgRating - a.avgRating,
  );

  const picked = entries.slice(0, Math.max(5, topCount));
  if (!picked.some((e) => e.isUserPlayer)) {
    const bestUser = entries.find((e) => e.isUserPlayer);
    if (bestUser) picked.push(bestUser);
  }

  return {
    round: safeRound,
    entries: picked,
  };
}

/** Appends or updates a round snapshot in a chronologically ordered odds history array. */
export function upsertOddsSnapshot<T extends { round: number }>(
  history: readonly T[] | undefined,
  snapshot: T,
): T[] {
  const base = history ? history.slice() : [];
  const existingIdx = base.findIndex((s) => s.round === snapshot.round);
  if (existingIdx >= 0) {
    base[existingIdx] = snapshot;
  } else {
    base.push(snapshot);
    base.sort((a, b) => a.round - b.round);
  }
  return base;
}

/**
 * Convenience helper to compute & append both Title Odds and League MVP Odds snapshots
 * for the current season round (0R opening or after any league round).
 */
export function appendSeasonOddsSnapshots(params: {
  season: SeasonState;
  userStarters: readonly (Player | null)[];
  userBench?: readonly (Player | null)[];
  userTeamOvrOverride?: number | null;
}): {
  titleOddsHistory: TitleOddsSnapshot[];
  mvpOddsHistory: MvpOddsSnapshot[];
} {
  const { season, userStarters, userBench = [], userTeamOvrOverride = null } = params;
  const prevTitleHistory = season.titleOddsHistory ?? [];
  const prevMvpHistory = season.mvpOddsHistory ?? [];

  const prevTitle =
    [...prevTitleHistory]
      .reverse()
      .find((s) => s.round < season.currentRound) ?? null;
  const prevMvp =
    [...prevMvpHistory]
      .reverse()
      .find((s) => s.round < season.currentRound) ?? null;

  const titleSnap = computeTitleOddsSnapshot({
    round: season.currentRound,
    totalRounds: season.totalRounds,
    clubs: season.clubs,
    standings: season.standings,
    userTeamId: USER_CLUB_ID,
    userTeamOvrOverride,
    prevSnapshot: prevTitle,
  });

  const mvpSnap = computeMvpOddsSnapshot({
    round: season.currentRound,
    totalRounds: season.totalRounds,
    clubs: season.clubs,
    standings: season.standings,
    allPlayerStats: season.allPlayerStats ?? {},
    aiRosters: season.aiRosters ?? {},
    userStarters,
    userBench,
    userTeamId: USER_CLUB_ID,
    prevSnapshot: prevMvp,
  });

  return {
    titleOddsHistory: upsertOddsSnapshot(prevTitleHistory, titleSnap),
    mvpOddsHistory: upsertOddsSnapshot(prevMvpHistory, mvpSnap),
  };
}

/**
 * Legacy-save safe helper: returns existing odds histories or computes a fresh
 * single-point live snapshot on the fly when loading pre-v12.4.0 saves.
 */
export function ensureSeasonOddsHistories(params: {
  season: SeasonState;
  userStarters: readonly (Player | null)[];
  userBench?: readonly (Player | null)[];
  userTeamOvrOverride?: number | null;
}): {
  titleOddsHistory: TitleOddsSnapshot[];
  mvpOddsHistory: MvpOddsSnapshot[];
} {
  const { season, userStarters, userBench = [], userTeamOvrOverride = null } = params;
  if (
    season.titleOddsHistory &&
    season.titleOddsHistory.length > 0 &&
    season.mvpOddsHistory &&
    season.mvpOddsHistory.length > 0
  ) {
    return {
      titleOddsHistory: season.titleOddsHistory,
      mvpOddsHistory: season.mvpOddsHistory,
    };
  }
  return appendSeasonOddsSnapshots({
    season,
    userStarters,
    userBench,
    userTeamOvrOverride,
  });
}
