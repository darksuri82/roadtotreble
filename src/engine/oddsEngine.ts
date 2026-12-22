import type { DomesticCupState } from '../types/cup';
import type {
  MvpOddsEntry,
  MvpOddsSnapshot,
  OtherLeagueSeasonState,
  SeasonState,
  TitleOddsEntry,
  TitleOddsSnapshot,
} from '../types/game';
import type { Club, LeagueId, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player } from '../types/player';
import type { UclDomesticRecord, UclKnockoutStage, UclTournamentState } from '../types/ucl';
import { formatDecimal2, round1, round2 } from '../utils/numberFormat';
import { USER_CLUB_ID } from './matchEngine';

const MAX_DECIMAL_ODDS = 500;
const MIN_DECIMAL_ODDS = 1.01;
const BOOKMAKER_OVERROUND = 1.05;
const SYMMETRIC_MORALE_BOOST_CAP = 1.0;

const UCL_DOMESTIC_LEAGUE_SHORT: Record<LeagueId, string> = {
  epl: 'EPL',
  laliga: '라리가',
  seriea: '세리에',
  bundesliga: '분데스',
  ligue1: '리그 1',
};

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

/**
 * 100% symmetric club strength evaluator for ALL clubs (user and non-user alike).
 * Uses Best-11 raw player OVR average from the club's roster when available, falling back
 * to static club (att+mid+def)/3 only when no roster is provided.
 * Optional symmetric team synergy/morale adjustment is bounded identically [-1.0, +1.0] for every club.
 */
export function evaluateSymmetricClubOvr(
  club: Club,
  roster?: readonly (Player | null)[] | null,
  symmetricBoost = 0,
): number {
  const validPlayers = roster
    ? roster.filter((p): p is Player => Boolean(p && Number.isFinite(p.ovr)))
    : [];

  let baseOvr: number;
  if (validPlayers.length > 0) {
    const best11 = [...validPlayers]
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 11);
    baseOvr =
      best11.reduce((acc, p) => acc + p.ovr, 0) / best11.length;
  } else {
    baseOvr = estimateClubOvr(club);
  }

  const boundedBoost = clamp(
    Number.isFinite(symmetricBoost) ? symmetricBoost : 0,
    -SYMMETRIC_MORALE_BOOST_CAP,
    SYMMETRIC_MORALE_BOOST_CAP,
  );
  return clamp(baseOvr + boundedBoost, 55, 99);
}

/** Expected points per game from symmetric Best-11 club OVR (realistic Big-5 range ~0.72 .. 2.38 PPG) */
function expectedPpgFromOvr(ovr: number): number {
  const safe = clamp(ovr, 65, 96);
  return clamp(1.42 + (safe - 79) * 0.082, 0.72, 2.38);
}

/**
 * Formats a UCL club's domestic league qualification summary for odds cards
 * (e.g. 'EPL 1위 · 경기당 2.34점 · +52' or '분데스 3위 · 경기당 1.94점 · +20').
 */
export function formatUclDomesticRecordSummary(
  record: UclDomesticRecord | undefined | null,
): string | undefined {
  if (!record || record.leagueId === 'other' || record.domesticPlayed <= 0) {
    return undefined;
  }
  const leagueTag = UCL_DOMESTIC_LEAGUE_SHORT[record.leagueId];
  if (!leagueTag) return undefined;
  const ppg = record.domesticPoints / record.domesticPlayed;
  const gd = Number.isFinite(record.domesticGoalDiff) ? Math.round(record.domesticGoalDiff) : 0;
  const gdStr = gd > 0 ? `+${gd}` : `${gd}`;
  return `${leagueTag} ${record.domesticRank}위 · 경기당 ${formatDecimal2(ppg)}점 · ${gdStr}`;
}

/**
 * Builds a clubId -> UclDomesticRecord lookup map directly from SeasonState
 * (user's league + other 4 Big-5 leagues). Provides seamless backward compatibility
 * for pre-existing saves whose UclTeamEntry lacks persisted domesticRecord.
 */
export function buildDomesticRecordsFromSeason(
  season: SeasonState,
): Record<string, UclDomesticRecord> {
  const map: Record<string, UclDomesticRecord> = {};

  if (Array.isArray(season.standings)) {
    season.standings.forEach((row, idx) => {
      if (!row || row.played <= 0) return;
      const played = row.played > 0 ? row.played : season.totalRounds;
      const gd = Number.isFinite(row.goalDifference)
        ? row.goalDifference
        : (row.goalsFor ?? 0) - (row.goalsAgainst ?? 0);
      map[row.teamId] = {
        leagueId: season.leagueId,
        domesticRank: idx + 1,
        domesticPoints: row.points ?? 0,
        domesticPlayed: played,
        domesticGoalDiff: gd,
        isDomesticChampion: idx === 0,
      };
    });
  }

  for (const bg of Object.values(season.otherLeagues ?? {})) {
    if (!bg || !Array.isArray(bg.standings)) continue;
    bg.standings.forEach((row, idx) => {
      if (!row || row.played <= 0) return;
      const played = row.played > 0 ? row.played : bg.totalRounds;
      const gd = Number.isFinite(row.goalDifference)
        ? row.goalDifference
        : (row.goalsFor ?? 0) - (row.goalsAgainst ?? 0);
      map[row.teamId] = {
        leagueId: bg.leagueId,
        domesticRank: idx + 1,
        domesticPoints: row.points ?? 0,
        domesticPlayed: played,
        domesticGoalDiff: gd,
        isDomesticChampion: idx === 0,
      };
    });
  }

  return map;
}

/**
 * Formats a TitleOddsEntry's exact historical snapshot record for UI display,
 * with safe fallback for pre-v12.6.0 legacy saves missing wins/draws/losses/goalDiff.
 */
/**
 * How a stored league record reads on the screen. v12.88: older snapshots carry 'PPG 2.34'. v12.91: the bare
 * goal difference at the end ('… · +62') says what it is, and its number never drops to the next line alone.
 */
export function normalizeLegacyDomesticSummary<T extends string | undefined>(text: T): T {
  if (!text) return text;
  return text
    .replace(/PPG (\d+(?:\.\d+)?)/g, '경기당 $1점')
    .replace(/ · ([+-]?\d+)$/, ' · 득실\u00A0$1') as T;
}

export function formatTitleEntryRecordText(
  entry: TitleOddsEntry,
  round: number,
): string {
  if (entry.stageLabel) {
    return normalizeLegacyDomesticSummary(entry.stageLabel);
  }
  if (round === 0) {
    return typeof entry.clubOvr === 'number'
      ? `개막 전 예상 · OVR ${Math.round(entry.clubOvr)}`
      : '개막 전 예상';
  }
  if (
    typeof entry.wins === 'number' &&
    typeof entry.draws === 'number' &&
    typeof entry.losses === 'number'
  ) {
    const gd =
      typeof entry.goalDiff === 'number'
        ? entry.goalDiff > 0
          ? `+${entry.goalDiff}`
          : `${entry.goalDiff}`
        : null;
    return `${entry.rank}위 · ${entry.wins}승 ${entry.draws}무 ${entry.losses}패 · 승점 ${entry.points}${gd !== null ? ` · 득실\u00A0${gd}` : ''}`;
  }
  return `${entry.rank}위 · 승점 ${entry.points}`;
}

/**
 * Formats an MvpOddsEntry's exact historical snapshot stat line for UI display,
 * with safe fallback for pre-v12.6.0 legacy saves missing matches/teamRank.
 */
export function formatMvpEntryRecordText(
  entry: MvpOddsEntry,
  round: number,
): string {
  if (entry.stageLabel) {
    return entry.stageLabel;
  }
  if (round === 0) {
    return typeof entry.ovr === 'number'
      ? `개막 전 예상 · ${entry.teamShortName} · OVR ${Math.round(entry.ovr)}`
      : `개막 전 예상 · ${entry.teamShortName} · ${entry.position}`;
  }
  if (entry.avgRating > 0) {
    const matchPrefix =
      typeof entry.matches === 'number' && entry.matches > 0
        ? `${entry.matches}경기 · `
        : '';
    if (entry.position === 'GK') {
      const cs = entry.cleanSheets ?? 0;
      return `${matchPrefix}클린시트 ${cs}회 · 평점 ${formatDecimal2(entry.avgRating)}`;
    }
    return `${matchPrefix}${entry.goals}골 ${entry.assists}도움 · 평점 ${formatDecimal2(entry.avgRating)}`;
  }
  return `${entry.teamShortName} · ${entry.position}`;
}

export interface ComputeTitleOddsParams {
  round: number;
  totalRounds: number;
  clubs: readonly Club[];
  standings: readonly StandingRow[];
  userTeamId?: string;
  /**
   * Symmetric roster map for all clubs (including userTeamId).
   * Every club is evaluated identically by its Best-11 raw OVR average.
   */
  clubRosters?: Record<string, readonly (Player | null)[]>;
  /**
   * Optional symmetric per-club synergy/morale adjustment (bounded identically [-1.0, +1.0] for every club).
   */
  teamMoraleBoostById?: Record<string, number>;
  /** @deprecated Ignored to guarantee 100% symmetric user vs non-user odds evaluation */
  userTeamOvrOverride?: number | null;
  prevSnapshot?: TitleOddsSnapshot | null;
  topCount?: number;
}

/**
 * Pure, reusable League Title Odds calculator (0R opening & every league round).
 * Evaluates ALL clubs (user and non-user alike) with 100% symmetric Best-11 OVR,
 * realistic European bookmaker 0R Softmax dispersion, and smooth progress-based
 * blending from pre-season projection to live points/GD/form so early streaks do not overreact.
 * Stores exact round-of-snapshot record (rank, played, wins, draws, losses, points, goalDiff).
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
    clubRosters,
    teamMoraleBoostById,
    prevSnapshot = null,
    topCount = 5,
  } = params;

  const safeRound = Math.max(0, Math.floor(round));
  const safeTotalRounds = Math.max(1, Math.floor(totalRounds));
  const remaining = Math.max(0, safeTotalRounds - safeRound);
  const progress = clamp(safeRound / safeTotalRounds, 0, 1);

  // Smooth season-progress evidence weight: dampens 1~10R small-sample streaks,
  // reaches full weight by late season so actual points & remaining games dominate.
  const evidenceWeight =
    safeRound === 0 ? 0 : clamp(Math.pow(progress, 0.68) * 1.18, 0.16, 1.0);

  const rankById = new Map<string, number>();
  const rowById = new Map<string, StandingRow>();
  standings.forEach((row, idx) => {
    rankById.set(row.teamId, idx + 1);
    rowById.set(row.teamId, row);
  });

  const leaderPts = standings[0]?.points ?? 0;
  const secondPts = standings[1]?.points ?? 0;
  const prevByTeam = new Map<string, TitleOddsEntry>();
  for (const e of [...(prevSnapshot?.entries ?? []), ...(prevSnapshot?.trackedEntries ?? [])]) {
    prevByTeam.set(e.teamId, e);
  }

  // Evaluate projected finish power symmetrically for every club in the league
  interface ClubPower {
    club: Club;
    rank: number;
    played: number;
    wins: number;
    draws: number;
    losses: number;
    points: number;
    goalDiff: number;
    clubOvr: number;
    projectedPts: number;
    mathematicallyOut: boolean;
    mathematicallyClinched: boolean;
  }

  const powers: ClubPower[] = clubs.map((club, idx) => {
    const row = rowById.get(club.id);
    const rank = rankById.get(club.id) ?? idx + 1;
    const played = safeRound === 0 ? 0 : (row?.played ?? safeRound);
    const wins = safeRound === 0 ? 0 : (row?.won ?? 0);
    const draws = safeRound === 0 ? 0 : (row?.drawn ?? 0);
    const losses = safeRound === 0 ? 0 : (row?.lost ?? 0);
    const points = safeRound === 0 ? 0 : (row?.points ?? 0);
    const gd =
      safeRound === 0
        ? 0
        : (row?.goalDifference ?? ((row?.goalsFor ?? 0) - (row?.goalsAgainst ?? 0)));

    const symmetricOvr = evaluateSymmetricClubOvr(
      club,
      clubRosters?.[club.id],
      teamMoraleBoostById?.[club.id] ?? 0,
    );
    const expPpg = expectedPpgFromOvr(symmetricOvr);
    const preSeasonProjPts = safeTotalRounds * expPpg;

    const formAdj =
      safeRound > 0
        ? computeRecentFormScore(row?.form) * (0.3 + 0.7 * progress) * 0.55
        : 0;
    const gdAdj =
      safeRound > 0
        ? clamp(gd * 0.035, -2.0, 2.0) * (0.25 + 0.75 * progress)
        : 0;
    const rawLiveProjPts = points + remaining * expPpg + formAdj + gdAdj;

    const projectedPts =
      safeRound === 0
        ? preSeasonProjPts
        : preSeasonProjPts * (1 - evidenceWeight) + rawLiveProjPts * evidenceWeight;

    const maxPossiblePts = points + remaining * 3;
    const mathematicallyOut = safeRound > 0 && maxPossiblePts < leaderPts;
    const mathematicallyClinched =
      safeRound > 0 &&
      rank === 1 &&
      (remaining === 0 || points > secondPts + remaining * 3);

    return {
      club,
      rank,
      played,
      wins,
      draws,
      losses,
      points,
      goalDiff: gd,
      clubOvr: Math.round(symmetricOvr),
      projectedPts,
      mathematicallyOut,
      mathematicallyClinched,
    };
  });

  if (powers.length === 0) {
    return { round: safeRound, label: safeRound === 0 ? '개막' : `${safeRound}R`, entries: [] };
  }

  const clinchedClub = powers.find((p) => p.mathematicallyClinched);
  const activePowers = powers.filter((p) => !p.mathematicallyOut);
  const poolForSpread = activePowers.length > 0 ? activePowers : powers;
  const sortedProjs = [...poolForSpread]
    .map((p) => p.projectedPts)
    .sort((a, b) => b - a);
  const maxProj = sortedProjs[0] ?? 0;

  // Spread-adaptive pre-season temperature (100% permutation-invariant across clubs):
  // Keeps 0R favorites in realistic European bookmaker range (~2.50x..4.20x / 22%..36%)
  // and narrows smoothly into decisive late-season odds as remaining rounds drop.
  const contendersSlice = sortedProjs.slice(1, 4);
  const contendersAvg =
    contendersSlice.length > 0
      ? contendersSlice.reduce((acc, v) => acc + v, 0) / contendersSlice.length
      : maxProj;
  const topGap = Math.max(0, maxProj - contendersAvg);
  const openingTemp = clamp(5.0 + topGap * 0.4, 5.0, 13.0);
  const lateTemp = Math.max(1.5, 1.5 + remaining * 0.13);
  const temperature = openingTemp * (1 - progress) + lateTemp * progress;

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
      played: p.played,
      wins: p.wins,
      draws: p.draws,
      losses: p.losses,
      goalDiff: p.goalDiff,
      clubOvr: p.clubOvr,
      // v12.88 a decided race shows its result, not a 1.01 / 476 price
      ...(clinchedClub && p.club.id === clinchedClub.club.id ? { isClinched: true } : {}),
      ...((clinchedClub && p.club.id !== clinchedClub.club.id) || p.mathematicallyOut
        ? { isEliminated: true }
        : {}),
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

  const userIdx = allEntries.findIndex((e) => e.isUser);
  if (userIdx >= 0) allEntries[userIdx] = { ...allEntries[userIdx], oddsRank: userIdx + 1 };

  const picked = allEntries.slice(0, Math.max(4, topCount));
  if (!picked.some((e) => e.isUser)) {
    const userEntry = allEntries.find((e) => e.isUser);
    if (userEntry) picked.push(userEntry);
  }
  const trackedEntries = selectCarriedOddsEntries({
    ranked: allEntries,
    picked,
    prevIds: prevSnapshotIds(prevSnapshot, (e: TitleOddsEntry) => e.teamId),
    idOf: (e) => e.teamId,
  });

  return {
    round: safeRound,
    label: safeRound === 0 ? '개막' : `${safeRound}R`,
    entries: picked,
    ...(trackedEntries.length > 0 ? { trackedEntries } : {}),
  };
}

/**
 * v12.59.0 most contenders one odds snapshot keeps for the graph (its top list + user + carried).
 * A contender in the previous snapshot is carried into this one, so a line that leaves the top list
 * for a few rounds keeps its points instead of breaking into pieces.
 */
export const ODDS_GRAPH_TRACK_MAX = 10;

/**
 * Writes the real place of my best player into the priced list. Players outside the priced pool are
 * numbered by their place among every candidate (`rankedIds`, best first).
 */
function markUserOddsRank(entries: MvpOddsEntry[], rankedIds: readonly string[]): void {
  const idx = entries.findIndex((e) => e.isUserPlayer);
  if (idx < 0) return;
  // a player from outside the pool is added to its end by hand, so his place comes from the full list
  const place = rankedIds.indexOf(entries[idx].playerId);
  entries[idx] = { ...entries[idx], oddsRank: place >= entries.length - 1 ? place + 1 : idx + 1 };
}

/**
 * v12.59.0 the previous snapshot's contenders that are not in this one's top list, best first, up to
 * `ODDS_GRAPH_TRACK_MAX` in all (`pickedCount` is how many the top list already holds).
 */
export function selectCarriedOddsEntries<T>(params: {
  ranked: readonly T[];
  picked: readonly T[];
  prevIds: Iterable<string>;
  idOf: (entry: T) => string;
  max?: number;
}): T[] {
  const { ranked, picked, idOf, max = ODDS_GRAPH_TRACK_MAX } = params;
  const room = Math.max(0, max - picked.length);
  if (room === 0) return [];
  const prev = new Set(params.prevIds);
  if (prev.size === 0) return [];
  const taken = new Set(picked.map(idOf));
  const out: T[] = [];
  for (const e of ranked) {
    if (out.length >= room) break;
    const id = idOf(e);
    if (taken.has(id) || !prev.has(id)) continue;
    taken.add(id);
    out.push(e);
  }
  return out;
}

function prevSnapshotIds<T>(
  prev: { entries: readonly T[]; trackedEntries?: readonly T[] } | null | undefined,
  idOf: (entry: T) => string,
): string[] {
  if (!prev) return [];
  return [...(prev.entries ?? []), ...(prev.trackedEntries ?? [])].map(idOf);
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
 * Stores exact round-of-snapshot stats (matches, goals, assists, avgRating, momCount, teamRank).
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
  for (const e of [...(prevSnapshot?.entries ?? []), ...(prevSnapshot?.trackedEntries ?? [])]) {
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
    matches: number;
    avgRating: number;
    goals: number;
    assists: number;
    momCount: number;
    cleanSheets: number;
    teamRank: number;
    ovr?: number;
    score: number;
  }

  const candidates: CandidateScore[] = [];

  if (safeRound === 0) {
    // Pre-season 0R: symmetrically score Best-11 players across all clubs using Best-11 OVR
    const pushClubRoster = (clubId: string, roster: readonly (Player | null)[]) => {
      const club = clubById.get(clubId);
      if (!club) return;
      const valid = roster.filter((p): p is Player => Boolean(p && Number.isFinite(p.ovr)));
      const best11 = [...valid].sort((a, b) => b.ovr - a.ovr).slice(0, 11);
      const clubOvr = evaluateSymmetricClubOvr(club, best11);
      const isUserTeam = clubId === userTeamId;
      const teamRank = rankById.get(clubId) ?? Math.ceil(leagueSize / 2);
      for (const p of best11) {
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
          matches: 0,
          avgRating: 0,
          goals: 0,
          assists: 0,
          momCount: 0,
          cleanSheets: 0,
          teamRank,
          ovr: p.ovr,
          score,
        });
      }
    };

    pushClubRoster(userTeamId, [...userStarters, ...userBench]);
    for (const c of clubs) {
      if (c.id === userTeamId) continue;
      pushClubRoster(c.id, aiRosters[c.id] ?? []);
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
      const cleanSheets = st.cleanSheets ?? 0;
      const csBonus =
        st.position === 'GK' || st.position === 'DF'
          ? cleanSheets * 0.55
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
        matches: st.appearances,
        avgRating: round2(avgRating),
        goals,
        assists,
        momCount,
        cleanSheets,
        teamRank: rank,
        ovr: st.ovr,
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
          matches: 0,
          avgRating: 0,
          goals: 0,
          assists: 0,
          momCount: 0,
          cleanSheets: 0,
          teamRank: rankById.get(userTeamId) ?? Math.ceil(leagueSize / 2),
          ovr: topUserStarter.ovr,
          score: 0,
        });
      }
    }
  }

  if (candidates.length === 0) {
    return { round: safeRound, label: safeRound === 0 ? '개막' : `${safeRound}R`, entries: [] };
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
      matches: c.matches,
      avgRating: c.avgRating,
      goals: c.goals,
      assists: c.assists,
      momCount: c.momCount,
      cleanSheets: c.cleanSheets,
      teamRank: c.teamRank,
      ovr: c.ovr,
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

  markUserOddsRank(
    entries,
    candidates.map((c) => c.playerId),
  );
  const picked = entries.slice(0, Math.max(5, topCount));
  if (!picked.some((e) => e.isUserPlayer)) {
    const bestUser = entries.find((e) => e.isUserPlayer);
    if (bestUser) picked.push(bestUser);
  }
  const trackedEntries = selectCarriedOddsEntries({
    ranked: entries,
    picked,
    prevIds: prevSnapshotIds(prevSnapshot, (e: MvpOddsEntry) => e.playerId),
    idOf: (e) => e.playerId,
  });

  return {
    round: safeRound,
    label: safeRound === 0 ? '개막' : `${safeRound}R`,
    entries: picked,
    ...(trackedEntries.length > 0 ? { trackedEntries } : {}),
  };
}

// =============================================================================
// v12.6.0: UCL Title Odds & Ballon d'Or Predictive Odds Engine
// Pure, reusable design for both Solo/Dynasty/Story and Phase 4 Multiplayer UCL
// =============================================================================

export interface UclOddsStepInfo {
  step: number;
  label: string;
  maxSteps: number;
}

/** "MD4" / "우승확정" (labels kept in saves) the way the rest of the game writes them. */
export function formatOddsStepLabel(label: string): string {
  return label.replace(/^MD(\d+)$/, '$1R').replace('우승확정', '우승 확정');
}

/** One line under the odds window's title: "챔피언스리그 · 4R 기준". */
export function formatUclOddsSubtitle(competitionName: string, step: UclOddsStepInfo): string {
  if (step.step >= step.maxSteps) return `${competitionName} · 대회 종료`;
  return `${competitionName} · ${step.step === 0 ? `${step.label} 전` : `${formatOddsStepLabel(step.label)} 기준`}`;
}

export function getUclOddsStepInfo(ucl: UclTournamentState): UclOddsStepInfo {
  const isDirect = Boolean(ucl.isDirectR16);
  if (isDirect) {
    const maxSteps = 7;
    if (ucl.completed || ucl.stage === 'completed') {
      return { step: 7, label: '우승확정', maxSteps };
    }
    if (ucl.stage === 'final') return { step: 6, label: '결승', maxSteps };
    if (ucl.stage === 'sf') {
      return ucl.knockoutLeg === 2
        ? { step: 5, label: '4강 1차', maxSteps }
        : { step: 4, label: '4강', maxSteps };
    }
    if (ucl.stage === 'qf') {
      return ucl.knockoutLeg === 2
        ? { step: 3, label: '8강 1차', maxSteps }
        : { step: 2, label: '8강', maxSteps };
    }
    return ucl.knockoutLeg === 2
      ? { step: 1, label: '16강 1차', maxSteps }
      : { step: 0, label: '16강', maxSteps };
  }

  const maxSteps = 17;
  if (ucl.completed || ucl.stage === 'completed') {
    return { step: 17, label: '우승확정', maxSteps };
  }
  if (ucl.stage === 'league_phase' || ucl.stage === 'special_transfer') {
    const r = clamp(Math.floor(ucl.leaguePhaseRound), 0, 8);
    return { step: r, label: r === 0 ? '개막' : `MD${r}`, maxSteps };
  }
  if (ucl.stage === 'playoff') {
    return ucl.knockoutLeg === 2
      ? { step: 9, label: 'PO 1차', maxSteps }
      : { step: 8, label: 'MD8', maxSteps };
  }
  if (ucl.stage === 'r16') {
    return ucl.knockoutLeg === 2
      ? { step: 11, label: '16강 1차', maxSteps }
      : { step: 10, label: '16강', maxSteps };
  }
  if (ucl.stage === 'qf') {
    return ucl.knockoutLeg === 2
      ? { step: 13, label: '8강 1차', maxSteps }
      : { step: 12, label: '8강', maxSteps };
  }
  if (ucl.stage === 'sf') {
    return ucl.knockoutLeg === 2
      ? { step: 15, label: '4강 1차', maxSteps }
      : { step: 14, label: '4강', maxSteps };
  }
  return { step: 16, label: '결승', maxSteps };
}

interface UclClubStatus {
  alive: boolean;
  isChampion: boolean;
  isRunnerUp: boolean;
  stageDepth: number; // 0=LP, 1=PO, 2=R16, 3=QF, 4=SF, 5=Final, 6=Champion
  leg1AggDiff: number;
  stageLabel: string;
  shortTag: string;
}

function resolveUclClubStatuses(
  ucl: UclTournamentState,
  rankById: Map<string, number>,
  rowById: Map<string, StandingRow>,
  clubOvrById: Map<string, number>,
): Map<string, UclClubStatus> {
  const result = new Map<string, UclClubStatus>();
  const stage = ucl.stage;
  const completed = Boolean(ucl.completed || stage === 'completed');

  const getTieTeams = (ko: UclKnockoutStage): Set<string> => {
    const set = new Set<string>();
    for (const t of ucl.ties[ko] ?? []) {
      set.add(t.teamAId);
      set.add(t.teamBId);
    }
    return set;
  };

  const poTeams = getTieTeams('playoff');
  const r16Teams = getTieTeams('r16');
  const qfTeams = getTieTeams('qf');
  const sfTeams = getTieTeams('sf');
  const finalTeams = getTieTeams('final');

  const top8LpTeams = new Set<string>(
    ucl.isDirectR16 ? [] : ucl.standings.slice(0, 8).map((r) => r.teamId),
  );

  // Active knockout tie leg-1 aggregate diff lookup
  const activeLeg1Diff = new Map<string, { my: number; opp: number }>();
  if (
    (stage === 'playoff' || stage === 'r16' || stage === 'qf' || stage === 'sf') &&
    ucl.knockoutLeg === 2
  ) {
    for (const tie of ucl.ties[stage] ?? []) {
      if (tie.leg1) {
        activeLeg1Diff.set(tie.teamAId, { my: tie.aggTeamA, opp: tie.aggTeamB });
        activeLeg1Diff.set(tie.teamBId, { my: tie.aggTeamB, opp: tie.aggTeamA });
      }
    }
  }

  for (const club of ucl.clubs) {
    const cid = club.id;
    const lpRank = rankById.get(cid) ?? 18;
    const row = rowById.get(cid);
    const ovr = Math.round(clubOvrById.get(cid) ?? estimateClubOvr(club));

    if (completed) {
      if (ucl.championTeamId === cid) {
        result.set(cid, {
          alive: true,
          isChampion: true,
          isRunnerUp: false,
          stageDepth: 6,
          leg1AggDiff: 0,
          stageLabel: 'UCL 우승',
          shortTag: 'UCL 우승',
        });
      } else if (finalTeams.has(cid)) {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: true,
          stageDepth: 5,
          leg1AggDiff: 0,
          stageLabel: '준우승 · 탈락',
          shortTag: 'UCL 준우승',
        });
      } else if (sfTeams.has(cid)) {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 4,
          leg1AggDiff: 0,
          stageLabel: '4강 탈락',
          shortTag: 'UCL 4강',
        });
      } else if (qfTeams.has(cid)) {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 3,
          leg1AggDiff: 0,
          stageLabel: '8강 탈락',
          shortTag: 'UCL 8강',
        });
      } else if (r16Teams.has(cid)) {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 2,
          leg1AggDiff: 0,
          stageLabel: '16강 탈락',
          shortTag: 'UCL 16강',
        });
      } else if (poTeams.has(cid)) {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 1,
          leg1AggDiff: 0,
          stageLabel: '플레이오프 탈락',
          shortTag: 'UCL PO',
        });
      } else {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 0,
          leg1AggDiff: 0,
          stageLabel: '리그 페이즈 탈락',
          shortTag: 'UCL 탈락',
        });
      }
      continue;
    }

    if (stage === 'league_phase' || stage === 'special_transfer') {
      const md = ucl.leaguePhaseRound;
      const w = row?.won ?? 0;
      const d = row?.drawn ?? 0;
      const l = row?.lost ?? 0;
      const teamEntry = ucl.teams?.find((t) => t.club.id === cid);
      const md0Label =
        formatUclDomesticRecordSummary(teamEntry?.domesticRecord) ??
        (teamEntry?.originLabel
          ? `${teamEntry.originLabel} · OVR ${ovr}`
          : `개막 전 예상 · OVR ${ovr}`);
      result.set(cid, {
        alive: true,
        isChampion: false,
        isRunnerUp: false,
        stageDepth: 0,
        leg1AggDiff: 0,
        stageLabel:
          md === 0
            ? md0Label
            : `${md}라운드 · ${w}승 ${d}무 ${l}패 · ${lpRank}위`,
        shortTag: md === 0 ? 'UCL 진출' : `UCL ${md}라운드`,
      });
      continue;
    }

    if (stage === 'playoff') {
      if (top8LpTeams.has(cid)) {
        result.set(cid, {
          alive: true,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 2,
          leg1AggDiff: 0,
          stageLabel: `16강 직행 · 리그 페이즈 ${lpRank}위`,
          shortTag: 'UCL 16강 직행',
        });
      } else if (poTeams.has(cid)) {
        const l1 = activeLeg1Diff.get(cid);
        result.set(cid, {
          alive: true,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 1,
          leg1AggDiff: l1 ? l1.my - l1.opp : 0,
          stageLabel: l1
            ? `플레이오프 1차전 ${l1.my}-${l1.opp}`
            : `플레이오프 · 리그 페이즈 ${lpRank}위`,
          shortTag: 'UCL PO',
        });
      } else {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 0,
          leg1AggDiff: 0,
          stageLabel: `리그 페이즈 탈락 (${lpRank}위)`,
          shortTag: 'UCL 탈락',
        });
      }
      continue;
    }

    if (stage === 'r16') {
      if (r16Teams.has(cid)) {
        const l1 = activeLeg1Diff.get(cid);
        result.set(cid, {
          alive: true,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 2,
          leg1AggDiff: l1 ? l1.my - l1.opp : 0,
          stageLabel: l1 ? `16강 1차전 ${l1.my}-${l1.opp}` : '16강 진출',
          shortTag: 'UCL 16강',
        });
      } else {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: poTeams.has(cid) ? 1 : 0,
          leg1AggDiff: 0,
          stageLabel: poTeams.has(cid) ? '플레이오프 탈락' : '리그 페이즈 탈락',
          shortTag: 'UCL 탈락',
        });
      }
      continue;
    }

    if (stage === 'qf') {
      if (qfTeams.has(cid)) {
        const l1 = activeLeg1Diff.get(cid);
        result.set(cid, {
          alive: true,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 3,
          leg1AggDiff: l1 ? l1.my - l1.opp : 0,
          stageLabel: l1 ? `8강 1차전 ${l1.my}-${l1.opp}` : '8강 진출',
          shortTag: 'UCL 8강',
        });
      } else {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: r16Teams.has(cid) ? 2 : 0,
          leg1AggDiff: 0,
          stageLabel: r16Teams.has(cid) ? '16강 탈락' : '탈락',
          shortTag: 'UCL 탈락',
        });
      }
      continue;
    }

    if (stage === 'sf') {
      if (sfTeams.has(cid)) {
        const l1 = activeLeg1Diff.get(cid);
        result.set(cid, {
          alive: true,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: 4,
          leg1AggDiff: l1 ? l1.my - l1.opp : 0,
          stageLabel: l1 ? `4강 1차전 ${l1.my}-${l1.opp}` : '4강 진출',
          shortTag: 'UCL 4강',
        });
      } else {
        result.set(cid, {
          alive: false,
          isChampion: false,
          isRunnerUp: false,
          stageDepth: qfTeams.has(cid) ? 3 : 0,
          leg1AggDiff: 0,
          stageLabel: qfTeams.has(cid) ? '8강 탈락' : '탈락',
          shortTag: 'UCL 탈락',
        });
      }
      continue;
    }

    // stage === 'final'
    if (finalTeams.has(cid)) {
      result.set(cid, {
        alive: true,
        isChampion: false,
        isRunnerUp: false,
        stageDepth: 5,
        leg1AggDiff: 0,
        stageLabel: '결승 진출',
        shortTag: 'UCL 결승',
      });
    } else {
      result.set(cid, {
        alive: false,
        isChampion: false,
        isRunnerUp: false,
        stageDepth: sfTeams.has(cid) ? 4 : 0,
        leg1AggDiff: 0,
        stageLabel: sfTeams.has(cid) ? '4강 탈락' : '탈락',
        shortTag: 'UCL 탈락',
      });
    }
  }

  return result;
}

export interface ComputeUclTitleOddsParams {
  ucl: UclTournamentState;
  userTeamId?: string;
  /**
   * Symmetric roster map for all UCL clubs (including userTeamId).
   * Falls back to ucl.aiRosters[club.id] when omitted.
   */
  clubRosters?: Record<string, readonly (Player | null)[]>;
  /**
   * Optional domestic league final standing records keyed by clubId.
   * Overrides or backfills UclTeamEntry.domesticRecord (34R/38R PPG & GD/G normalized).
   */
  domesticRecordsById?: Record<string, UclDomesticRecord>;
  /** @deprecated Ignored to guarantee 100% symmetric user vs non-user odds evaluation */
  userTeamOvrOverride?: number | null;
  prevSnapshot?: TitleOddsSnapshot | null;
  topCount?: number;
}

function computeUclDomesticPower(
  record: UclDomesticRecord | undefined,
  ovrPower: number,
  isLeagueChampionFallback: boolean,
  isExternalOther: boolean,
): number {
  if (record && record.leagueId !== 'other' && record.domesticPlayed > 0) {
    const ppg = record.domesticPoints / record.domesticPlayed;
    const gdPerGame = record.domesticGoalDiff / record.domesticPlayed;
    const rankTierBonus =
      record.isDomesticChampion || record.domesticRank === 1
        ? 2.4
        : record.domesticRank === 2
          ? 1.2
          : record.domesticRank === 3
            ? 0.4
            : record.domesticRank === 4
              ? -0.3
              : -0.9;
    return (
      (ppg - 1.35) * 9.5 +
      clamp(gdPerGame, -1.5, 2.2) * 2.4 +
      rankTierBonus
    );
  }
  if (isLeagueChampionFallback) {
    return ovrPower * 0.88 + 1.8;
  }
  if (isExternalOther) {
    return ovrPower * 0.72;
  }
  return ovrPower * 0.85;
}

/**
 * Pure, reusable UEFA Champions League Title Odds calculator.
 * Anchors opening (MD0) power on Domestic League final performance (60%: 34R/38R normalized PPG, GD/G, rank tier)
 * + Symmetric Best-11 OVR (40%). During League Phase (MD1..MD8), smoothly increases live UCL weight
 * (15% -> 55%) while retaining a solid 45% domestic+OVR anchor. In Knockouts (PO..Final), blends
 * base anchor + UCL form + 1st-leg momentum + active draw opponent difficulty.
 * Eliminated clubs always receive probabilityPct = 0 (isEliminated = true) and finite decimalOdds (never 0/NaN/Infinity).
 */
export function computeUclTitleOddsSnapshot(
  params: ComputeUclTitleOddsParams,
): TitleOddsSnapshot {
  const {
    ucl,
    userTeamId = USER_CLUB_ID,
    clubRosters,
    domesticRecordsById,
    prevSnapshot = null,
    topCount = 5,
  } = params;

  const { step, label } = getUclOddsStepInfo(ucl);
  if (!ucl.clubs || ucl.clubs.length === 0) {
    return { round: step, label, entries: [] };
  }

  const rankById = new Map<string, number>();
  const rowById = new Map<string, StandingRow>();
  ucl.standings.forEach((row, idx) => {
    rankById.set(row.teamId, idx + 1);
    rowById.set(row.teamId, row);
  });

  const teamEntryById = new Map<string, (typeof ucl.teams)[number]>();
  for (const t of ucl.teams ?? []) {
    teamEntryById.set(t.club.id, t);
  }

  // 100% symmetric Best-11 OVR across all 36 UCL clubs (including user club)
  const clubOvrById = new Map<string, number>();
  for (const club of ucl.clubs) {
    const roster = clubRosters?.[club.id] ?? ucl.aiRosters?.[club.id];
    const ovr = evaluateSymmetricClubOvr(club, roster);
    clubOvrById.set(club.id, ovr);
  }

  const statuses = resolveUclClubStatuses(ucl, rankById, rowById, clubOvrById);
  const prevByTeam = new Map<string, TitleOddsEntry>();
  for (const e of [...(prevSnapshot?.entries ?? []), ...(prevSnapshot?.trackedEntries ?? [])]) {
    prevByTeam.set(e.teamId, e);
  }

  const md = clamp(ucl.leaguePhaseRound, 0, 8);
  // MD0 = 0% UCL (60% domestic + 40% OVR), MD1 = 15% UCL -> MD8 = 55% UCL (45% base anchor retained)
  const lpUclWeight = md === 0 ? 0 : 0.15 + ((md - 1) / 7) * 0.4;

  // First pass: compute domestic+OVR basePower & UCL LP form power for every club
  interface UclPrePower {
    club: Club;
    rank: number;
    row?: StandingRow;
    ovr: number;
    status: UclClubStatus;
    basePower: number;
    uclLpPower: number;
    domesticSummary?: string;
    stageLabel: string;
  }

  const prePowers: UclPrePower[] = ucl.clubs.map((club, idx) => {
    const rank = rankById.get(club.id) ?? idx + 1;
    const row = rowById.get(club.id);
    const ovr = clubOvrById.get(club.id) ?? estimateClubOvr(club);
    const teamEntry = teamEntryById.get(club.id);
    const domesticRecord = domesticRecordsById?.[club.id] ?? teamEntry?.domesticRecord;
    const domesticSummary = formatUclDomesticRecordSummary(domesticRecord);

    const status = statuses.get(club.id) ?? {
      alive: false,
      isChampion: false,
      isRunnerUp: false,
      stageDepth: 0,
      leg1AggDiff: 0,
      stageLabel: '탈락',
      shortTag: 'UCL 탈락',
    };

    const ovrPower = (ovr - 78) * 1.65;
    const domesticPower = computeUclDomesticPower(
      domesticRecord,
      ovrPower,
      Boolean(teamEntry?.isLeagueChampion),
      teamEntry?.originLeagueId === 'other',
    );

    // Core MD0 anchor: 60% Domestic League Final Record + 40% Symmetric Team OVR
    const basePower = domesticPower * 0.6 + ovrPower * 0.4;

    const playedLp = row?.played ?? 0;
    let uclLpPower = basePower;
    if (playedLp > 0) {
      const uclPpg = (row?.points ?? 0) / playedLp;
      const uclGd =
        row?.goalDifference ?? ((row?.goalsFor ?? 0) - (row?.goalsAgainst ?? 0));
      const uclGdPerGame = uclGd / playedLp;
      const rankSignal = clamp((18 - rank) * 0.14, -2.2, 2.4);
      const formSignal = computeRecentFormScore(row?.form) * 0.55;
      uclLpPower =
        (uclPpg - 1.0) * 6.8 +
        clamp(uclGdPerGame, -2.0, 2.5) * 2.0 +
        rankSignal +
        formSignal;
    }

    // Ensure MD0 stageLabel reflects explicit domesticRecordsById override too
    const resolvedStageLabel =
      (ucl.stage === 'league_phase' || ucl.stage === 'special_transfer') &&
      md === 0 &&
      domesticSummary
        ? domesticSummary
        : status.stageLabel;

    return {
      club,
      rank,
      row,
      ovr: Math.round(ovr),
      status,
      basePower,
      uclLpPower,
      domesticSummary,
      stageLabel: resolvedStageLabel,
    };
  });

  // Lookup active knockout opponent difficulty for surviving clubs
  const basePowerById = new Map<string, number>();
  let aliveBaseSum = 0;
  let aliveBaseCount = 0;
  for (const p of prePowers) {
    basePowerById.set(p.club.id, p.basePower);
    if (p.status.alive) {
      aliveBaseSum += p.basePower;
      aliveBaseCount += 1;
    }
  }
  const avgAliveBasePower = aliveBaseCount > 0 ? aliveBaseSum / aliveBaseCount : 8;

  const activeOpponentById = new Map<string, string>();
  if (
    ucl.stage === 'playoff' ||
    ucl.stage === 'r16' ||
    ucl.stage === 'qf' ||
    ucl.stage === 'sf' ||
    ucl.stage === 'final'
  ) {
    for (const tie of ucl.ties[ucl.stage] ?? []) {
      if (!tie.winnerId) {
        activeOpponentById.set(tie.teamAId, tie.teamBId);
        activeOpponentById.set(tie.teamBId, tie.teamAId);
      }
    }
  }

  interface UclPower extends UclPrePower {
    power: number;
  }

  const powers: UclPower[] = prePowers.map((p) => {
    let power = p.basePower;
    if (ucl.stage === 'league_phase' || ucl.stage === 'special_transfer') {
      power =
        md === 0
          ? p.basePower
          : p.basePower * (1 - lpUclWeight) + p.uclLpPower * lpUclWeight;
    } else if (ucl.stage === 'playoff') {
      const directBonus = p.status.stageDepth >= 2 ? 4.2 : 0;
      const legMomentum = clamp(p.status.leg1AggDiff * 2.1, -6.5, 6.5);
      const oppId = activeOpponentById.get(p.club.id);
      const oppBase = oppId ? (basePowerById.get(oppId) ?? avgAliveBasePower) : avgAliveBasePower;
      const oppDifficultyAdj = oppId
        ? clamp((avgAliveBasePower - oppBase) * 0.22, -2.2, 2.2)
        : 0;
      power =
        p.basePower * 0.45 +
        p.uclLpPower * 0.55 +
        directBonus +
        legMomentum +
        oppDifficultyAdj;
    } else if (!ucl.completed && ucl.stage !== 'completed') {
      const uclFormPart = ucl.isDirectR16 ? p.basePower : p.uclLpPower;
      const legMomentum = clamp(p.status.leg1AggDiff * 2.4, -7.5, 7.5);
      const oppId = activeOpponentById.get(p.club.id);
      const oppBase = oppId ? (basePowerById.get(oppId) ?? avgAliveBasePower) : avgAliveBasePower;
      const oppDifficultyAdj = oppId
        ? clamp((avgAliveBasePower - oppBase) * 0.24, -2.4, 2.4)
        : 0;
      power =
        p.basePower * 0.45 +
        uclFormPart * 0.55 +
        legMomentum +
        oppDifficultyAdj;
    }

    return {
      ...p,
      power,
    };
  });

  const alivePowers = powers.filter((p) => p.status.alive);
  const completedChampion = ucl.completed
    ? powers.find((p) => p.status.isChampion)
    : undefined;

  const maxAlivePower =
    alivePowers.length > 0
      ? Math.max(...alivePowers.map((p) => p.power))
      : 0;

  const temperature =
    ucl.stage === 'final'
      ? 3.8
      : ucl.stage === 'sf'
        ? 4.1
        : ucl.stage === 'qf'
          ? 4.4
          : ucl.stage === 'r16'
            ? 4.6
            : ucl.stage === 'playoff'
              ? 4.8
              : 4.6;

  const aliveWeightMap = new Map<string, number>();
  let aliveWeightSum = 0;
  for (const p of alivePowers) {
    const w = completedChampion
      ? p.club.id === completedChampion.club.id
        ? 100
        : 0
      : Math.exp(clamp((p.power - maxAlivePower) / temperature, -16, 0));
    aliveWeightMap.set(p.club.id, w);
    aliveWeightSum += w;
  }
  if (aliveWeightSum <= 0) aliveWeightSum = 1;

  const allEntries: TitleOddsEntry[] = powers.map((p) => {
    const isAlive = p.status.alive;
    let probPct = 0;
    let decimalOdds = MAX_DECIMAL_ODDS;

    if (completedChampion) {
      if (p.club.id === completedChampion.club.id) {
        probPct = 100;
        decimalOdds = MIN_DECIMAL_ODDS;
      } else {
        probPct = 0;
        decimalOdds = MAX_DECIMAL_ODDS;
      }
    } else if (isAlive) {
      const raw = (aliveWeightMap.get(p.club.id) ?? 0) / aliveWeightSum;
      probPct = round1(clamp(raw * 100, 0.1, 99.5));
      decimalOdds = probToDecimalOdds(probPct / 100);
    } else {
      probPct = 0;
      decimalOdds = MAX_DECIMAL_ODDS;
    }

    const prev = prevByTeam.get(p.club.id);
    return {
      teamId: p.club.id,
      teamName: p.club.name,
      shortName: p.club.shortName,
      primaryColor: p.club.primaryColor || '#38bdf8',
      isUser: p.club.id === userTeamId,
      rank: p.rank,
      points: p.row?.points ?? 0,
      played: p.row?.played ?? 0,
      wins: p.row?.won ?? 0,
      draws: p.row?.drawn ?? 0,
      losses: p.row?.lost ?? 0,
      goalDiff: p.row?.goalDifference ?? 0,
      clubOvr: p.ovr,
      isEliminated: completedChampion ? p.club.id !== completedChampion.club.id : !isAlive,
      ...(completedChampion && p.club.id === completedChampion.club.id ? { isClinched: true } : {}),
      stageLabel: p.stageLabel,
      ...(p.domesticSummary ? { domesticSummary: p.domesticSummary } : {}),
      probabilityPct: probPct,
      decimalOdds,
      deltaProbPct: prev ? round1(probPct - prev.probabilityPct) : 0,
      deltaOdds: prev ? round2(decimalOdds - prev.decimalOdds) : 0,
    };
  });

  const depthById = new Map<string, number>();
  for (const p of powers) depthById.set(p.club.id, p.status.stageDepth);

  allEntries.sort(
    (a, b) =>
      b.probabilityPct - a.probabilityPct ||
      (depthById.get(b.teamId) ?? 0) - (depthById.get(a.teamId) ?? 0) ||
      a.decimalOdds - b.decimalOdds ||
      a.rank - b.rank,
  );

  const userIdx = allEntries.findIndex((e) => e.isUser);
  if (userIdx >= 0) allEntries[userIdx] = { ...allEntries[userIdx], oddsRank: userIdx + 1 };

  const picked = allEntries.slice(0, Math.max(5, topCount));
  if (
    ucl.userParticipated !== false &&
    !picked.some((e) => e.isUser)
  ) {
    const userEntry = allEntries.find((e) => e.isUser);
    if (userEntry) picked.push(userEntry);
  }
  const trackedEntries = selectCarriedOddsEntries({
    ranked: allEntries,
    picked,
    prevIds: prevSnapshotIds(prevSnapshot, (e: TitleOddsEntry) => e.teamId),
    idOf: (e) => e.teamId,
  });

  return {
    round: step,
    label,
    entries: picked,
    ...(trackedEntries.length > 0 ? { trackedEntries } : {}),
  };
}

export interface ComputeBallonDorOddsParams {
  ucl: UclTournamentState;
  userLeagueStandings: readonly StandingRow[];
  userLeagueClubs: readonly Club[];
  leaguePlayerStats: Record<string, PlayerSeasonStats>;
  cupPlayerStats: Record<string, PlayerSeasonStats>;
  uclPlayerStats: Record<string, PlayerSeasonStats>;
  cup?: DomesticCupState | null;
  otherLeagues?: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  userStarters: readonly (Player | null)[];
  userBench?: readonly (Player | null)[];
  userTeamId?: string;
  prevSnapshot?: MvpOddsSnapshot | null;
  topCount?: number;
}

/**
 * Pure, reusable Ballon d'Or Predictive Odds calculator across UCL progression.
 * Merges full-season stats (League + Domestic Cup + UCL across all 5 leagues),
 * trophy bonuses, and UCL survival/momentum weights — always including Top 5 + our club's top ace.
 */
export function computeBallonDorOddsSnapshot(
  params: ComputeBallonDorOddsParams,
): MvpOddsSnapshot {
  const {
    ucl,
    userLeagueStandings,
    userLeagueClubs,
    leaguePlayerStats,
    cupPlayerStats,
    uclPlayerStats,
    cup = null,
    otherLeagues = {},
    userStarters,
    userBench = [],
    userTeamId = USER_CLUB_ID,
    prevSnapshot = null,
    topCount = 5,
  } = params;

  const { step, label, maxSteps } = getUclOddsStepInfo(ucl);

  const clubById = new Map<string, Club>();
  for (const c of userLeagueClubs) clubById.set(c.id, c);
  for (const bg of Object.values(otherLeagues)) {
    if (!bg) continue;
    for (const c of bg.clubs ?? []) clubById.set(c.id, c);
  }
  for (const c of ucl.clubs ?? []) clubById.set(c.id, c);

  // League champions & domestic cup winners
  const leagueWinnerIds = new Set<string>();
  const cupWinnerIds = new Set<string>();
  if (userLeagueStandings[0]?.teamId) {
    leagueWinnerIds.add(userLeagueStandings[0].teamId);
  }
  if (cup?.completed && cup.championTeamId) {
    cupWinnerIds.add(cup.championTeamId);
  }
  for (const bg of Object.values(otherLeagues)) {
    if (!bg) continue;
    if (bg.standings?.[0]?.teamId) leagueWinnerIds.add(bg.standings[0].teamId);
    if (bg.cup?.completed && bg.cup.championTeamId) cupWinnerIds.add(bg.cup.championTeamId);
  }

  // UCL status per club
  const uclRankById = new Map<string, number>();
  const uclRowById = new Map<string, StandingRow>();
  ucl.standings.forEach((row, idx) => {
    uclRankById.set(row.teamId, idx + 1);
    uclRowById.set(row.teamId, row);
  });
  const clubOvrById = new Map<string, number>();
  for (const c of ucl.clubs ?? []) clubOvrById.set(c.id, estimateClubOvr(c));
  const uclStatuses = resolveUclClubStatuses(ucl, uclRankById, uclRowById, clubOvrById);

  // Merge all season stats by playerId
  interface MergedStat {
    playerId: string;
    playerName: string;
    teamId: string;
    teamName: string;
    teamShortName: string;
    teamPrimaryColor: string;
    position: Player['position'];
    isUserPlayer: boolean;
    ovr: number;
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    momCount: number;
    ratingWeightedSum: number;
    uclGoals: number;
    uclAssists: number;
    uclCleanSheets: number;
    uclMom: number;
    uclApps: number;
    uclRatingSum: number;
  }

  const userSquadIds = new Set(
    [...userStarters, ...userBench]
      .filter((p): p is Player => p !== null)
      .map((p) => p.id),
  );

  const merged = new Map<string, MergedStat>();
  const ingest = (
    statsMap: Record<string, PlayerSeasonStats> | undefined,
    isUclMap: boolean,
  ) => {
    if (!statsMap) return;
    for (const st of Object.values(statsMap)) {
      if (!st || st.appearances <= 0) continue;
      const club = clubById.get(st.teamId);
      const existing = merged.get(st.playerId);
      const safeRating = Number.isFinite(st.avgRating) ? st.avgRating : 6.6;
      const isUser = st.teamId === userTeamId || userSquadIds.has(st.playerId);

      if (!existing) {
        merged.set(st.playerId, {
          playerId: st.playerId,
          playerName: st.playerName,
          teamId: st.teamId,
          teamName: club?.name ?? st.teamName,
          teamShortName: club?.shortName ?? st.teamShortName,
          teamPrimaryColor: club?.primaryColor || st.teamPrimaryColor || '#38bdf8',
          position: st.position,
          isUserPlayer: isUser,
          ovr: st.ovr ?? 80,
          appearances: st.appearances,
          goals: st.goals ?? 0,
          assists: st.assists ?? 0,
          cleanSheets: st.cleanSheets ?? 0,
          momCount: st.momCount ?? 0,
          ratingWeightedSum: safeRating * st.appearances,
          uclGoals: isUclMap ? (st.goals ?? 0) : 0,
          uclAssists: isUclMap ? (st.assists ?? 0) : 0,
          uclCleanSheets: isUclMap ? (st.cleanSheets ?? 0) : 0,
          uclMom: isUclMap ? (st.momCount ?? 0) : 0,
          uclApps: isUclMap ? st.appearances : 0,
          uclRatingSum: isUclMap ? safeRating * st.appearances : 0,
        });
      } else {
        // Keep latest club info if player appeared in UCL or is on user squad
        if (isUclMap || isUser) {
          existing.teamId = st.teamId;
          existing.teamName = club?.name ?? st.teamName;
          existing.teamShortName = club?.shortName ?? st.teamShortName;
          existing.teamPrimaryColor = club?.primaryColor || st.teamPrimaryColor || existing.teamPrimaryColor;
        }
        existing.isUserPlayer = existing.isUserPlayer || isUser;
        existing.ovr = Math.max(existing.ovr, st.ovr ?? 80);
        existing.appearances += st.appearances;
        existing.goals += st.goals ?? 0;
        existing.assists += st.assists ?? 0;
        existing.cleanSheets += st.cleanSheets ?? 0;
        existing.momCount += st.momCount ?? 0;
        existing.ratingWeightedSum += safeRating * st.appearances;
        if (isUclMap) {
          existing.uclGoals += st.goals ?? 0;
          existing.uclAssists += st.assists ?? 0;
          existing.uclCleanSheets += st.cleanSheets ?? 0;
          existing.uclMom += st.momCount ?? 0;
          existing.uclApps += st.appearances;
          existing.uclRatingSum += safeRating * st.appearances;
        }
      }
    }
  };

  ingest(leaguePlayerStats, false);
  ingest(cupPlayerStats, false);
  for (const bg of Object.values(otherLeagues)) {
    if (!bg) continue;
    ingest(bg.playerStats, false);
    ingest(bg.cupPlayerStats, false);
  }
  ingest(uclPlayerStats, true);

  // Fallback if our squad somehow has no merged entries
  if (!Array.from(merged.values()).some((m) => m.isUserPlayer)) {
    const userClub = clubById.get(userTeamId);
    const bestUser = [...userStarters, ...userBench]
      .filter((p): p is Player => p !== null)
      .sort((a, b) => b.ovr - a.ovr)[0];
    if (bestUser && userClub) {
      merged.set(bestUser.id, {
        playerId: bestUser.id,
        playerName: bestUser.name,
        teamId: userClub.id,
        teamName: userClub.name,
        teamShortName: userClub.shortName,
        teamPrimaryColor: userClub.primaryColor || '#10b981',
        position: bestUser.position,
        isUserPlayer: true,
        ovr: bestUser.ovr,
        appearances: 0,
        goals: 0,
        assists: 0,
        cleanSheets: 0,
        momCount: 0,
        ratingWeightedSum: 0,
        uclGoals: 0,
        uclAssists: 0,
        uclCleanSheets: 0,
        uclMom: 0,
        uclApps: 0,
        uclRatingSum: 0,
      });
    }
  }

  const rawList = Array.from(merged.values());
  const qualified = rawList.filter((m) => m.appearances >= 10 || m.isUserPlayer);
  const candidateBase = qualified.length >= 8 ? qualified : rawList;

  if (candidateBase.length === 0) {
    return { round: step, label, entries: [] };
  }

  const prevByPlayer = new Map<string, MvpOddsEntry>();
  for (const e of [...(prevSnapshot?.entries ?? []), ...(prevSnapshot?.trackedEntries ?? [])]) {
    prevByPlayer.set(e.playerId, e);
  }

  interface ScoredCandidate {
    m: MergedStat;
    avgRating: number;
    score: number;
    stageLabel: string;
  }

  const scored: ScoredCandidate[] = candidateBase.map((m) => {
    const avgRating =
      m.appearances > 0 ? round2(m.ratingWeightedSum / m.appearances) : 0;
    const uclAvgRating =
      m.uclApps > 0 ? m.uclRatingSum / m.uclApps : 0;

    let perfScore = 0;
    if (m.position === 'GK') {
      perfScore =
        avgRating * 15.5 +
        m.cleanSheets * 2.1 +
        m.momCount * 2.8 +
        Math.max(0, m.ovr - 80) * 0.9;
    } else if (m.position === 'DF') {
      perfScore =
        avgRating * 14.5 +
        m.cleanSheets * 1.45 +
        m.goals * 2.2 +
        m.assists * 1.8 +
        m.momCount * 2.8 +
        Math.max(0, m.ovr - 80) * 0.85;
    } else if (m.position === 'MF') {
      perfScore =
        avgRating * 14.5 +
        m.goals * 1.85 +
        m.assists * 1.95 +
        m.momCount * 2.8 +
        Math.max(0, m.ovr - 80) * 0.85;
    } else {
      perfScore =
        avgRating * 13.8 +
        m.goals * 1.95 +
        m.assists * 1.45 +
        m.momCount * 2.8 +
        Math.max(0, m.ovr - 80) * 0.85;
    }

    const uclPrestige =
      m.uclApps > 0
        ? m.uclGoals * 0.72 +
          m.uclAssists * 0.52 +
          (m.position === 'GK' || m.position === 'DF'
            ? m.uclCleanSheets * 0.6
            : 0) +
          m.uclMom * 1.2 +
          Math.max(0, uclAvgRating - 7.0) * 3.2
        : 0;

    // Trophy & live UCL survival weight
    let trophyWeight = 0;
    if (leagueWinnerIds.has(m.teamId)) trophyWeight += 14;
    if (cupWinnerIds.has(m.teamId)) trophyWeight += 8;

    const uclSt = uclStatuses.get(m.teamId);
    if (uclSt) {
      if (uclSt.isChampion) trophyWeight += 28;
      else if (uclSt.isRunnerUp) trophyWeight += 10;
      else if (uclSt.alive) {
        if (uclSt.stageDepth >= 5) trophyWeight += 17;
        else if (uclSt.stageDepth === 4) trophyWeight += 12;
        else if (uclSt.stageDepth === 3) trophyWeight += 8;
        else if (uclSt.stageDepth === 2) trophyWeight += 5;
        else trophyWeight += 3;
      } else {
        trophyWeight += uclSt.stageDepth >= 4 ? 5 : uclSt.stageDepth >= 3 ? 2 : 0;
      }
    }

    const roleBias =
      m.position === 'FW'
        ? 4.5
        : m.position === 'MF'
          ? 2.5
          : m.position === 'DF'
            ? 0
            : -2;

    const totalScore = perfScore + uclPrestige + trophyWeight + roleBias;
    const uclTag = uclSt?.shortTag ?? '';
    const statPart =
      m.position === 'GK'
        ? `시즌 ${m.appearances}경기 · 클린시트 ${m.cleanSheets}회 · 평점 ${formatDecimal2(avgRating)}`
        : `시즌 ${m.appearances}경기 · ${m.goals}골 ${m.assists}도움`;
    const stageLabel = uclTag ? `${statPart} · ${uclTag}` : statPart;

    return {
      m,
      avgRating,
      score: totalScore,
      stageLabel,
    };
  });

  scored.sort(
    (a, b) => b.score - a.score || b.avgRating - a.avgRating || b.m.goals - a.m.goals,
  );

  const pool = scored.slice(0, 20);
  if (!pool.some((s) => s.m.isUserPlayer)) {
    const bestUser = scored.find((s) => s.m.isUserPlayer);
    if (bestUser) pool.push(bestUser);
  }

  const maxScore = pool[0].score;
  const progress = clamp(step / Math.max(1, maxSteps), 0, 1);
  const temperature = ucl.completed
    ? 3.8
    : Math.max(4.5, 9.2 - progress * 4.4);

  const weights = pool.map((c) => {
    const z = clamp((c.score - maxScore) / temperature, -16, 0);
    return Math.exp(z);
  });
  const weightSum = weights.reduce((acc, w) => acc + w, 0) || 1;

  const entries: MvpOddsEntry[] = pool.map((c, idx) => {
    const probPct = round1(clamp((weights[idx] / weightSum) * 100, 0.1, 95));
    const decimalOdds = probToDecimalOdds(probPct / 100);
    const prev = prevByPlayer.get(c.m.playerId);
    return {
      playerId: c.m.playerId,
      playerName: c.m.playerName,
      teamId: c.m.teamId,
      teamName: c.m.teamName,
      teamShortName: c.m.teamShortName,
      teamPrimaryColor: c.m.teamPrimaryColor,
      position: c.m.position,
      isUserPlayer: c.m.isUserPlayer,
      matches: c.m.appearances,
      avgRating: c.avgRating,
      goals: c.m.goals,
      assists: c.m.assists,
      momCount: c.m.momCount,
      cleanSheets: c.m.cleanSheets,
      ovr: c.m.ovr,
      stageLabel: c.stageLabel,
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

  markUserOddsRank(
    entries,
    scored.map((c) => c.m.playerId),
  );
  const picked = entries.slice(0, Math.max(5, topCount));
  if (!picked.some((e) => e.isUserPlayer)) {
    const bestUser = entries.find((e) => e.isUserPlayer);
    if (bestUser) picked.push(bestUser);
  }
  const trackedEntries = selectCarriedOddsEntries({
    ranked: entries,
    picked,
    prevIds: prevSnapshotIds(prevSnapshot, (e: MvpOddsEntry) => e.playerId),
    idOf: (e) => e.playerId,
  });

  return {
    round: step,
    label,
    entries: picked,
    ...(trackedEntries.length > 0 ? { trackedEntries } : {}),
  };
}

/**
 * Number to print beside a row of the odds list. The list is the top five plus my own entry, so a row
 * past the fifth only has a number when its real place was saved.
 */
export function resolveOddsListRank(entry: { oddsRank?: number }, listIndex: number): number | null {
  return entry.oddsRank ?? (listIndex < 5 ? listIndex + 1 : null);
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

/** My club's place in the title odds on opening day (the kickoff briefing's number). Undefined in old saves. */
export function resolveOpeningExpectedRank(
  history: readonly TitleOddsSnapshot[] | undefined,
): number | undefined {
  const opening = history?.[0];
  if (!opening || opening.round !== 0) return undefined;
  return opening.entries.find((e) => e.isUser)?.oddsRank;
}

/**
 * Convenience helper to compute & append both Title Odds and League MVP Odds snapshots
 * for the current season round (0R opening or after any league round).
 */
export function appendSeasonOddsSnapshots(params: {
  season: SeasonState;
  userStarters: readonly (Player | null)[];
  userBench?: readonly (Player | null)[];
  /** @deprecated Ignored to guarantee 100% symmetric user vs non-user odds evaluation */
  userTeamOvrOverride?: number | null;
}): {
  titleOddsHistory: TitleOddsSnapshot[];
  mvpOddsHistory: MvpOddsSnapshot[];
} {
  const { season, userStarters, userBench = [] } = params;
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

  const clubRosters: Record<string, readonly (Player | null)[]> = {
    ...season.aiRosters,
    [USER_CLUB_ID]: [...userStarters, ...userBench],
  };

  const titleSnap = computeTitleOddsSnapshot({
    round: season.currentRound,
    totalRounds: season.totalRounds,
    clubs: season.clubs,
    standings: season.standings,
    userTeamId: USER_CLUB_ID,
    clubRosters,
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
 * Convenience helper to compute & append both UCL Title Odds and Ballon d'Or Odds snapshots
 * for the current UCL step (opening, MD1..MD8, Playoff, R16, QF, SF, Final, Completed).
 */
export function appendUclAndBallonDorOddsSnapshots(params: {
  season: SeasonState;
  uclOverride?: UclTournamentState | null;
  uclPlayerStatsOverride?: Record<string, PlayerSeasonStats>;
  prevUclHistory?: readonly TitleOddsSnapshot[];
  prevBallonHistory?: readonly MvpOddsSnapshot[];
  userStarters: readonly (Player | null)[];
  userBench?: readonly (Player | null)[];
  /** @deprecated Ignored to guarantee 100% symmetric user vs non-user odds evaluation */
  userTeamOvrOverride?: number | null;
}): {
  uclTitleOddsHistory: TitleOddsSnapshot[];
  ballonDorOddsHistory: MvpOddsSnapshot[];
} {
  const {
    season,
    uclOverride,
    uclPlayerStatsOverride,
    prevUclHistory,
    prevBallonHistory,
    userStarters,
    userBench = [],
  } = params;

  const ucl = uclOverride ?? season.ucl;
  const baseUclHist = prevUclHistory ?? season.uclTitleOddsHistory ?? [];
  const baseBallonHist = prevBallonHistory ?? season.ballonDorOddsHistory ?? [];
  if (!ucl) {
    return {
      uclTitleOddsHistory: baseUclHist.slice(),
      ballonDorOddsHistory: baseBallonHist.slice(),
    };
  }

  const { step } = getUclOddsStepInfo(ucl);
  const prevUcl =
    [...baseUclHist].reverse().find((s) => s.round < step) ?? null;
  const prevBallon =
    [...baseBallonHist].reverse().find((s) => s.round < step) ?? null;

  const clubRosters: Record<string, readonly (Player | null)[]> = {
    ...ucl.aiRosters,
  };
  const userFullSquad = [...userStarters, ...userBench].filter(
    (p): p is Player => p !== null,
  );
  if (userFullSquad.length > 0) {
    clubRosters[USER_CLUB_ID] = userFullSquad;
  }

  const domesticRecordsById: Record<string, UclDomesticRecord> = {
    ...buildDomesticRecordsFromSeason(season),
  };
  for (const team of ucl.teams ?? []) {
    if (team.domesticRecord) {
      domesticRecordsById[team.club.id] = team.domesticRecord;
    }
  }

  const uclSnap = computeUclTitleOddsSnapshot({
    ucl,
    userTeamId: USER_CLUB_ID,
    clubRosters,
    domesticRecordsById,
    prevSnapshot: prevUcl,
  });

  const ballonSnap = computeBallonDorOddsSnapshot({
    ucl,
    userLeagueStandings: season.standings,
    userLeagueClubs: season.clubs,
    leaguePlayerStats: season.allPlayerStats ?? {},
    cupPlayerStats: season.cupPlayerStats ?? {},
    uclPlayerStats: uclPlayerStatsOverride ?? season.uclPlayerStats ?? {},
    cup: season.cup,
    otherLeagues: season.otherLeagues,
    userStarters,
    userBench,
    userTeamId: USER_CLUB_ID,
    prevSnapshot: prevBallon,
  });

  return {
    uclTitleOddsHistory: upsertOddsSnapshot(baseUclHist, uclSnap),
    ballonDorOddsHistory: upsertOddsSnapshot(baseBallonHist, ballonSnap),
  };
}

/**
 * Legacy-save safe helper: returns existing league odds histories or computes a fresh
 * single-point live snapshot on the fly when loading pre-v12.4.0 saves.
 */
export function ensureSeasonOddsHistories(params: {
  season: SeasonState;
  userStarters: readonly (Player | null)[];
  userBench?: readonly (Player | null)[];
  /** @deprecated Ignored to guarantee 100% symmetric user vs non-user odds evaluation */
  userTeamOvrOverride?: number | null;
}): {
  titleOddsHistory: TitleOddsSnapshot[];
  mvpOddsHistory: MvpOddsSnapshot[];
} {
  const { season, userStarters, userBench = [] } = params;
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
  });
}

/**
 * Legacy-save safe helper: returns existing UCL & Ballon d'Or odds histories or computes
 * a fresh single-point live snapshot on the fly when loading pre-v12.6.0 saves.
 */
export function ensureUclOddsHistories(params: {
  season: SeasonState;
  userStarters: readonly (Player | null)[];
  userBench?: readonly (Player | null)[];
  /** @deprecated Ignored to guarantee 100% symmetric user vs non-user odds evaluation */
  userTeamOvrOverride?: number | null;
}): {
  uclTitleOddsHistory: TitleOddsSnapshot[];
  ballonDorOddsHistory: MvpOddsSnapshot[];
} {
  const { season, userStarters, userBench = [] } = params;
  if (!season.ucl) {
    return { uclTitleOddsHistory: [], ballonDorOddsHistory: [] };
  }
  if (
    season.uclTitleOddsHistory &&
    season.uclTitleOddsHistory.length > 0 &&
    season.ballonDorOddsHistory &&
    season.ballonDorOddsHistory.length > 0
  ) {
    return {
      uclTitleOddsHistory: season.uclTitleOddsHistory,
      ballonDorOddsHistory: season.ballonDorOddsHistory,
    };
  }
  return appendUclAndBallonDorOddsSnapshots({
    season,
    userStarters,
    userBench,
  });
}
