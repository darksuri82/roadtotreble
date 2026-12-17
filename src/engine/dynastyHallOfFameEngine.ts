import { FORMATIONS } from '../data/formations';
import type {
  DynastyBestXiSlot,
  DynastyCareerPlayerStats,
  DynastyGrowthBadge,
  DynastyPlayerCareerRecord,
  DynastyPlayerEndStatus,
  DynastyPlayerSeasonBreakdown,
  DynastySeasonNumber,
  DynastySeasonSnapshot,
  FormerUserPlayerRecord,
  TrophyCabinetItem,
} from '../types/dynasty';
import type { FormationId, GameState, ManagerTraitId } from '../types/game';
import type { MatchResult, PlayerSeasonStats } from '../types/league';
import type { GlobalSquadSnapshotPlayer } from '../types/legacy';
import type { Player, Position, SubPosition } from '../types/player';
import { formatPlayerRecordName } from '../types/player';
import { round2 } from '../utils/numberFormat';
import { mergePlayerStatsMaps } from './analyticsEngine';
import { PLAYER_BY_ID_MAP } from './dataLoader';
import { getPlayerAge } from './dynastyAgingEngine';
import { getAllMatchEvents } from './matchEventList';
import { USER_CLUB_ID } from './matchEngine';
import { getLineForSubPosition, isCompatibleSubPosition } from './positionEngine';
import { projectStatsMapForClub } from './standingsEngine';
import { josa } from '../utils/josa';

export const DYNASTY_TOP3_MIN_APPS = 40;
export const DYNASTY_RATING_KING_MIN_APPS = 50;
export const DYNASTY_RATING_KING_FALLBACK_MIN_APPS = 30;
export const DYNASTY_BEST_XI_MIN_APPS = 25;
export const DYNASTY_FRANCHISE_MIN_APPS = 30;
export const DYNASTY_VOLUME_REF_APPS = 55;

export interface DynastyPerformanceScoreBreakdown {
  volumeFactor: number;
  ratingComponent: number;
  volumeComponent: number;
  productivityComponent: number;
  clutchBonus: number;
  rawBaseScore: number;
  growthNarrativeMultiplier: number;
  franchiseLoyaltyMultiplier: number;
  finalScore: number;
  growthBadge: DynastyGrowthBadge | null;
  isStrictFranchise: boolean;
}

export interface DynastyScoredPlayer {
  record: DynastyPlayerCareerRecord;
  score: DynastyPerformanceScoreBreakdown;
}

export type DynastyTop3HonorIconKind =
  | 'ballon_dor'
  | 'league_mvp'
  | 'best_defender'
  | 'golden_boot'
  | 'playmaker_king'
  | 'golden_glove'
  | 'rating_king'
  | 'clutch_flame';

export interface DynastyTop3HonorBadge {
  key: string;
  iconKind: DynastyTop3HonorIconKind;
  label: string;
  count: number;
  tone: 'gold' | 'emerald' | 'sky' | 'crimson';
}

export interface DynastyTop3Entry extends DynastyScoredPlayer {
  rank: 1 | 2 | 3;
  headlineReason: string;
  honors: DynastyTop3HonorBadge[];
}

export interface DynastyAwardWinner {
  awardKey: 'golden_boot' | 'rating_king' | 'playmaker_king' | 'golden_glove';
  title: string;
  subtitle: string;
  qualificationLabel: string;
  record: DynastyPlayerCareerRecord;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondarySummary: string;
}

export interface DynastyAwardsCollection {
  goldenBoot: DynastyAwardWinner | null;
  ratingKing: DynastyAwardWinner | null;
  playmakerKing: DynastyAwardWinner | null;
  goldenGlove: DynastyAwardWinner | null;
}

export interface DynastyBestXiSelectionSlot {
  slotIndex: number;
  slotLabel: SubPosition;
  slotPosition: Position;
  fitLevel: 'main' | 'secondary' | 'line' | 'fallback';
  record: DynastyPlayerCareerRecord;
  score: DynastyPerformanceScoreBreakdown;
}

export interface DynastyBestXiResult {
  formationId: FormationId;
  formationName: string;
  slots: DynastyBestXiSelectionSlot[];
  totalScore: number;
}

export interface DynastyHallOfFameReport {
  allRecords: DynastyScoredPlayer[];
  top3Players: DynastyTop3Entry[];
  dynastyAwards: DynastyAwardsCollection;
  franchiseStars: DynastyScoredPlayer[];
  bestXI: DynastyBestXiResult;
  /** Number of seasons (1..3) recorded */
  seasonsCount: number;
}

const SOLD_ACTION_TYPES = new Set<string>([
  'CASH_SELL_PLAYER',
  'CASH_DECIDE_MEGA_OFFER',
  'OFFSEASON_DECIDE_BIG_CLUB_BID',
  'OFFSEASON_SELL_LISTED_PLAYER',
  'TRADE_SUBMIT_PACKAGE',
  'TRADE_ACCEPT_INCOMING',
  'TRANSFER_SUBMIT_OFFER',
  'TRANSFER_RESOLVE_HIJACK',
  'OFFSEASON_ATTEMPT_SUMMER_TRADE',
  'OFFSEASON_RESOLVE_HIJACK',
]);

function fallbackSubPosition(position: Position): SubPosition {
  switch (position) {
    case 'GK':
      return 'GK';
    case 'DF':
      return 'CB';
    case 'FW':
      return 'ST';
    default:
      return 'CM';
  }
}

function uniqueSubPositions(
  primary: SubPosition,
  mains: readonly SubPosition[] | undefined,
  secondaries: readonly SubPosition[] | undefined,
): SubPosition[] {
  const out: SubPosition[] = [];
  const push = (pos: SubPosition | undefined) => {
    if (pos && !out.includes(pos)) out.push(pos);
  };
  push(primary);
  for (const p of mains ?? []) push(p);
  for (const p of secondaries ?? []) push(p);
  return out;
}

function emptySeasonBreakdown(
  season: DynastySeasonNumber,
  ovrStart: number,
  ovrEnd: number = ovrStart,
): DynastyPlayerSeasonBreakdown {
  return {
    season,
    apps: 0,
    starts: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    ratingSum: 0,
    ratedApps: 0,
    avgRating: 0,
    motm: 0,
    ovrStart,
    ovrEnd,
  };
}

function resolveSeasonOvrBaseline(
  player: Player | undefined,
  prevSeasonEntry: DynastyPlayerSeasonBreakdown | undefined,
  prevRecord: DynastyPlayerCareerRecord | undefined,
  statOvr?: number,
): number {
  if (typeof prevSeasonEntry?.ovrStart === 'number' && prevSeasonEntry.ovrStart > 0) {
    return prevSeasonEntry.ovrStart;
  }
  if (typeof player?.seasonStartOvr === 'number' && player.seasonStartOvr > 0) {
    return player.seasonStartOvr;
  }
  if (typeof player?.ovr === 'number' && player.ovr > 0) {
    return player.ovr;
  }
  if (typeof prevRecord?.finalOvr === 'number' && prevRecord.finalOvr > 0) {
    return prevRecord.finalOvr;
  }
  if (typeof statOvr === 'number' && statOvr > 0) {
    return statOvr;
  }
  return 75;
}

/**
 * Recomputes all derived 3-season aggregate totals strictly from `bySeason` so
 * repeated season merges remain 100% idempotent with zero double counting.
 */
export function recomputeCareerRecordTotals(
  rec: DynastyPlayerCareerRecord,
): DynastyPlayerCareerRecord {
  const seasonsOrder: DynastySeasonNumber[] = [1, 2, 3];
  const seasonBreakdown: DynastyPlayerSeasonBreakdown[] = [];
  const seasonSet = new Set<DynastySeasonNumber>(rec.seasonsPresent ?? []);

  let apps = 0;
  let starts = 0;
  let goals = 0;
  let assists = 0;
  let cleanSheets = 0;
  let ratingSum = 0;
  let ratedApps = 0;
  let motm = 0;
  let clutchPoints = 0;
  const clutchHighlightSet = new Set<string>();
  let maxSeasonOvr = rec.initialOvr;

  for (const sNum of seasonsOrder) {
    const entry = rec.bySeason[sNum];
    if (!entry) continue;
    seasonSet.add(sNum);
    const sApps = Math.max(0, Math.round(entry.apps || 0));
    const sStarts = Math.max(0, Math.min(sApps, Math.round(entry.starts || 0)));
    const sGoals = Math.max(0, Math.round(entry.goals || 0));
    const sAssists = Math.max(0, Math.round(entry.assists || 0));
    const sCs = Math.max(0, Math.round(entry.cleanSheets || 0));
    const sRatedApps = Math.max(0, Math.round(entry.ratedApps ?? sApps));
    const sRatingSum = round2(Math.max(0, entry.ratingSum || 0));
    const sAvgRating =
      sRatedApps > 0 ? round2(sRatingSum / sRatedApps) : round2(entry.avgRating || 0);
    const sMotm = Math.max(0, Math.round(entry.motm || 0));
    const sOvrStart = Math.max(40, Math.round(entry.ovrStart || rec.initialOvr));
    const sOvrEnd = Math.max(40, Math.round(entry.ovrEnd || sOvrStart));
    const sClutch = round2(Math.max(0, entry.clutchPoints ?? 0));
    const sHighlights = (entry.clutchHighlights ?? []).filter(Boolean);

    seasonBreakdown.push({
      season: sNum,
      apps: sApps,
      starts: sStarts,
      goals: sGoals,
      assists: sAssists,
      cleanSheets: sCs,
      ratingSum: sRatingSum,
      ratedApps: sRatedApps,
      avgRating: sAvgRating,
      motm: sMotm,
      ovrStart: sOvrStart,
      ovrEnd: sOvrEnd,
      ...(sClutch > 0 ? { clutchPoints: sClutch } : {}),
      ...(sHighlights.length > 0 ? { clutchHighlights: sHighlights } : {}),
    });

    apps += sApps;
    starts += sStarts;
    goals += sGoals;
    assists += sAssists;
    cleanSheets += sCs;
    ratingSum = round2(ratingSum + sRatingSum);
    ratedApps += sRatedApps;
    motm += sMotm;
    clutchPoints = round2(clutchPoints + sClutch);
    for (const h of sHighlights) {
      if (clutchHighlightSet.size < 3) clutchHighlightSet.add(h);
    }
    maxSeasonOvr = Math.max(maxSeasonOvr, sOvrStart, sOvrEnd);
  }

  // Preserve top-level clutch fields if record had no per-season clutch data (e.g. direct/manual records)
  if (clutchPoints === 0 && (rec.clutchPoints ?? 0) > 0) {
    clutchPoints = round2(rec.clutchPoints ?? 0);
  }
  if (clutchHighlightSet.size === 0 && (rec.clutchHighlights?.length ?? 0) > 0) {
    for (const h of rec.clutchHighlights ?? []) {
      if (h && clutchHighlightSet.size < 3) clutchHighlightSet.add(h);
    }
  }
  const clutchHighlights = Array.from(clutchHighlightSet);

  const seasonsPresent = Array.from(seasonSet).sort((a, b) => a - b);
  const joinedSeason = (seasonsPresent[0] ?? rec.joinedSeason ?? 1) as DynastySeasonNumber;
  const peakOvr = Math.max(rec.initialOvr, rec.peakOvr || 0, rec.finalOvr || 0, maxSeasonOvr);
  const ovrGrowth = Math.max(0, peakOvr - rec.initialOvr);
  const avgRating = ratedApps > 0 ? round2(ratingSum / ratedApps) : 0;

  return {
    ...rec,
    positions: uniqueSubPositions(
      rec.primaryPosition,
      rec.mainPositions,
      rec.secondaryPositions,
    ),
    seasonsPresent,
    joinedSeason,
    peakOvr,
    ovrGrowth,
    apps,
    starts,
    goals,
    assists,
    cleanSheets,
    ratingSum,
    ratedApps,
    avgRating,
    motm,
    seasonBreakdown,
    ...(clutchPoints > 0 ? { clutchPoints } : {}),
    ...(clutchHighlights.length > 0 ? { clutchHighlights } : {}),
  };
}

function resolvePlayerInitialOvrBaseline(
  player: Player | undefined,
  fallbackOvr: number,
): number {
  const candidates: number[] = [];
  const pushValid = (val: unknown) => {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 40 && val <= 99) {
      candidates.push(Math.round(val));
    }
  };
  pushValid(fallbackOvr);
  if (player) {
    pushValid(player.ovr);
    pushValid(player.seasonStartOvr);
    if (player.isHomegrownYouth || player.isYouthAcademy) {
      pushValid(player.academyInitialOvr);
    }
    if (player.awakening?.originalOvr) {
      pushValid(player.awakening.originalOvr);
    }
  }
  return candidates.length > 0 ? Math.min(...candidates) : Math.max(40, Math.round(fallbackOvr || 75));
}

function createRecordFromPlayer(
  player: Player,
  seasonNumber: DynastySeasonNumber,
  statusAtEnd: DynastyPlayerEndStatus = 'active',
  leftBeforeEnd = false,
): DynastyPlayerCareerRecord {
  const mainPositions: SubPosition[] =
    Array.isArray(player.mainPositions) && player.mainPositions.length > 0
      ? [...player.mainPositions]
      : [fallbackSubPosition(player.position)];
  const primaryPosition = mainPositions[0];
  const secondaryPositions: SubPosition[] = Array.isArray(player.secondaryPositions)
    ? [...player.secondaryPositions]
    : [];
  const age = getPlayerAge(player);
  const baseOvr = Math.max(40, Math.round(player.ovr || 75));
  const initOvr = resolvePlayerInitialOvrBaseline(player, baseOvr);

  return recomputeCareerRecordTotals({
    playerId: player.id,
    name: formatPlayerRecordName(player),
    position: player.position,
    primaryPosition,
    positions: uniqueSubPositions(primaryPosition, mainPositions, secondaryPositions),
    mainPositions,
    ...(secondaryPositions.length > 0 ? { secondaryPositions } : {}),
    nationality: player.nationality ?? '',
    nationalityCode: player.nationalityCode ?? 'UN',
    isHomegrownYouth: Boolean(player.isHomegrownYouth || player.isYouthAcademy),
    ...(player.isLegend ? { isLegend: true } : {}),
    ...(player.classicEra ? { classicEra: player.classicEra } : {}),
    ageAtStart: age,
    ageAtEnd: age,
    seasonsPresent: [seasonNumber],
    joinedSeason: seasonNumber,
    leftBeforeEnd,
    statusAtEnd,
    initialOvr: initOvr,
    peakOvr: Math.max(baseOvr, initOvr),
    finalOvr: baseOvr,
    ovrGrowth: Math.max(0, baseOvr - initOvr),
    ...(player.awakening
      ? { wasAwakened: true, awakenedOvrGain: player.awakening.ovrGain }
      : {}),
    bySeason: {
      [seasonNumber]: emptySeasonBreakdown(seasonNumber, initOvr, baseOvr),
    },
    apps: 0,
    starts: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    ratingSum: 0,
    ratedApps: 0,
    avgRating: 0,
    motm: 0,
    seasonBreakdown: [],
  });
}

export function createInitialDynastyPlayerLedger(
  squad: readonly (Player | null)[],
  seasonNumber: DynastySeasonNumber = 1,
): Record<string, DynastyPlayerCareerRecord> {
  const ledger: Record<string, DynastyPlayerCareerRecord> = {};
  for (const p of squad) {
    if (!p) continue;
    ledger[p.id] = createRecordFromPlayer(p, seasonNumber, 'active', false);
  }
  return ledger;
}

export type SeasonClutchImpactMap = Record<
  string,
  { points: number; highlights: string[] }
>;

const UCL_STAGE_CLUTCH_META: Record<
  'r16' | 'qf' | 'sf' | 'final',
  { weight: number; label: string }
> = {
  r16: { weight: 1.0, label: 'UCL 16강' },
  qf: { weight: 1.25, label: 'UCL 8강' },
  sf: { weight: 1.55, label: 'UCL 4강' },
  final: { weight: 2.0, label: 'UCL 결승' },
};

const CUP_STAGE_CLUTCH_META: Record<'sf' | 'final', { weight: number; label: string }> = {
  sf: { weight: 1.0, label: '컵 4강' },
  final: { weight: 1.35, label: '컵 결승' },
};

function accumulateMatchClutchImpacts(params: {
  match: MatchResult;
  seasonNumber: DynastySeasonNumber;
  stageWeight: number;
  stageLabel: string;
  isFinalOrSemi: boolean;
  wasTieComebackWin?: boolean;
  tieWinnerId?: string | null;
  target: Map<string, { points: number; items: Array<{ pts: number; label: string }> }>;
}): void {
  const {
    match,
    seasonNumber,
    stageWeight,
    stageLabel,
    isFinalOrSemi,
    wasTieComebackWin = false,
    tieWinnerId,
    target,
  } = params;

  const isUserHome = match.homeTeamId === USER_CLUB_ID;
  const isUserAway = match.awayTeamId === USER_CLUB_ID;
  if (!isUserHome && !isUserAway) return;

  const userGoals = isUserHome ? match.homeGoals : match.awayGoals;
  const oppGoals = isUserHome ? match.awayGoals : match.homeGoals;
  const userHtGoals = isUserHome ? match.halftimeHomeGoals : match.halftimeAwayGoals;
  const oppHtGoals = isUserHome ? match.halftimeAwayGoals : match.halftimeHomeGoals;
  const etWinner = match.extraTime?.winnerTeamId;
  const userWonMatch =
    userGoals > oppGoals ||
    etWinner === USER_CLUB_ID ||
    (tieWinnerId === USER_CLUB_ID && userGoals >= oppGoals);
  const isHtComeback =
    userWonMatch &&
    typeof userHtGoals === 'number' &&
    typeof oppHtGoals === 'number' &&
    userHtGoals < oppHtGoals;
  const isComebackWin = isHtComeback || (wasTieComebackWin && userWonMatch);

  // Detect late decisive goals (75'+ or ET) by user players in winning/advancing matches
  const lateHeroScorerIds = new Set<string>();
  const allEvents = getAllMatchEvents(match);
  if (userWonMatch) {
    for (const ev of allEvents) {
      if (
        ev.type === 'goal' &&
        ev.teamId === USER_CLUB_ID &&
        ev.scorerId &&
        ev.minute >= 75
      ) {
        lateHeroScorerIds.add(ev.scorerId);
      }
    }
  }

  for (const pr of match.playerRatings ?? []) {
    if (pr.teamId !== USER_CLUB_ID || pr.minutesPlayed <= 0) continue;

    let rawPts = 0;
    let momentTag = '';

    if (pr.goals >= 3) {
      rawPts += isComebackWin ? 13 : 9.5;
      momentTag = isComebackWin ? '역전 해트트릭' : '해트트릭';
    } else if (pr.goals === 2) {
      rawPts += isComebackWin ? 10 : 6.5;
      momentTag = isComebackWin ? '역전 멀티골' : '멀티골';
    } else if (pr.goals === 1) {
      const isLate = lateHeroScorerIds.has(pr.playerId);
      rawPts += isComebackWin ? 5.5 : isLate ? 5 : 3;
      if (isComebackWin) momentTag = '역전골';
      else if (isLate) momentTag = '극장 결승골';
      else if (isFinalOrSemi && userWonMatch) momentTag = '결승포';
    }

    if (pr.assists >= 1) {
      rawPts += Math.min(4, pr.assists * 2);
      if (!momentTag && pr.assists >= 2) {
        momentTag = `${pr.assists}도움 맹활약`;
      }
    }

    const isMom = match.momPlayerId === pr.playerId && userWonMatch;
    if (isMom) {
      rawPts += 3.5;
      if (!momentTag && isFinalOrSemi) momentTag = 'MOM 지배';
    }

    if (
      oppGoals === 0 &&
      !pr.isSub &&
      (pr.position === 'GK' || pr.position === 'DF') &&
      isFinalOrSemi
    ) {
      rawPts += pr.rating >= 7.8 ? 4.5 : 3;
      if (!momentTag && pr.position === 'GK') momentTag = '무실점 선방';
      else if (!momentTag) momentTag = '무실점 수호';
    }

    if (pr.rating >= 8.6 && isFinalOrSemi) {
      rawPts += 2.5;
      if (!momentTag) momentTag = `평점 ${pr.rating.toFixed(1)} 지배`;
    }

    if (rawPts <= 0) continue;
    // Slight dampening if the club lost the match (individual heroics still noted, not inflated)
    const winFactor = userWonMatch ? 1 : 0.45;
    const weightedPts = round2(rawPts * stageWeight * winFactor);
    if (weightedPts < 2) continue;

    const bucket = target.get(pr.playerId) ?? { points: 0, items: [] };
    bucket.points = round2(bucket.points + weightedPts);
    if (momentTag && weightedPts >= 4.5) {
      const fullLabel = `S${seasonNumber} ${stageLabel} ${momentTag}${
        isMom && !momentTag.includes('MOM') ? '·MOM' : ''
      }`;
      bucket.items.push({ pts: weightedPts, label: fullLabel });
    }
    target.set(pr.playerId, bucket);
  }
}

/**
 * Pure, idempotent extractor of big-match / knockout clutch impacts for a single season
 * from `season.ucl.ties` (R16/QF/SF/Final) and `season.cup.rounds` (SF/Final).
 */
export function extractSeasonClutchImpactsFromSeason(
  season: GameState['season'],
  seasonNumber: DynastySeasonNumber,
): SeasonClutchImpactMap {
  if (!season) return {};
  const acc = new Map<
    string,
    { points: number; items: Array<{ pts: number; label: string }> }
  >();

  const ucl = season.ucl;
  if (ucl?.ties) {
    const stages: Array<'r16' | 'qf' | 'sf' | 'final'> = ['r16', 'qf', 'sf', 'final'];
    for (const stage of stages) {
      const meta = UCL_STAGE_CLUTCH_META[stage];
      const isFinalOrSemi = stage === 'final' || stage === 'sf';
      for (const tie of ucl.ties[stage] ?? []) {
        if (tie.teamAId !== USER_CLUB_ID && tie.teamBId !== USER_CLUB_ID) continue;
        if (tie.leg1) {
          accumulateMatchClutchImpacts({
            match: tie.leg1,
            seasonNumber,
            stageWeight: meta.weight,
            stageLabel: meta.label,
            isFinalOrSemi,
            tieWinnerId: tie.winnerId,
            target: acc,
          });
        }
        if (tie.leg2) {
          const userTrailedAfterLeg1 = Boolean(
            tie.leg1 &&
              ((tie.leg1.homeTeamId === USER_CLUB_ID &&
                tie.leg1.homeGoals < tie.leg1.awayGoals) ||
                (tie.leg1.awayTeamId === USER_CLUB_ID &&
                  tie.leg1.awayGoals < tie.leg1.homeGoals)),
          );
          accumulateMatchClutchImpacts({
            match: tie.leg2,
            seasonNumber,
            stageWeight: meta.weight,
            stageLabel: meta.label,
            isFinalOrSemi,
            wasTieComebackWin:
              userTrailedAfterLeg1 && tie.winnerId === USER_CLUB_ID,
            tieWinnerId: tie.winnerId,
            target: acc,
          });
        }
      }
    }
  }

  const cup = season.cup;
  if (cup?.rounds) {
    const stages: Array<'sf' | 'final'> = ['sf', 'final'];
    for (const stage of stages) {
      const meta = CUP_STAGE_CLUTCH_META[stage];
      for (const node of cup.rounds[stage] ?? []) {
        if (!node.played || !node.result) continue;
        if (node.homeTeamId !== USER_CLUB_ID && node.awayTeamId !== USER_CLUB_ID) continue;
        accumulateMatchClutchImpacts({
          match: node.result,
          seasonNumber,
          stageWeight: meta.weight,
          stageLabel: meta.label,
          isFinalOrSemi: stage === 'final',
          tieWinnerId: node.winnerId ?? null,
          target: acc,
        });
      }
    }
  }

  const out: SeasonClutchImpactMap = {};
  for (const [pid, data] of acc.entries()) {
    const topHighlights = [...data.items]
      .sort((a, b) => b.pts - a.pts)
      .map((i) => i.label)
      .filter((lbl, idx, arr) => arr.indexOf(lbl) === idx)
      .slice(0, 2);
    out[pid] = {
      points: round2(data.points),
      highlights: topHighlights,
    };
  }
  return out;
}

export function mergeSeasonStatsIntoDynastyLedger(params: {
  existingLedger?: Record<string, DynastyPlayerCareerRecord>;
  seasonNumber: DynastySeasonNumber;
  combinedSeasonStats: Record<string, PlayerSeasonStats>;
  currentSquad: readonly (Player | null)[];
  departedPlayers?: Array<{
    player: Player;
    status: Exclude<DynastyPlayerEndStatus, 'active'>;
  }>;
  seasonClutchImpacts?: SeasonClutchImpactMap;
  markActiveSeasonPresence?: boolean;
  markLoanedAtSeasonEnd?: boolean;
}): Record<string, DynastyPlayerCareerRecord> {
  const {
    existingLedger = {},
    seasonNumber,
    combinedSeasonStats,
    currentSquad,
    departedPlayers = [],
    seasonClutchImpacts,
    markActiveSeasonPresence = true,
    markLoanedAtSeasonEnd = false,
  } = params;

  const userClubStats = projectStatsMapForClub(combinedSeasonStats, USER_CLUB_ID);
  const squadById = new Map<string, Player>();
  for (const p of currentSquad) {
    if (p) squadById.set(p.id, p);
  }
  const departedById = new Map<
    string,
    { player: Player; status: Exclude<DynastyPlayerEndStatus, 'active'> }
  >();
  for (const d of departedPlayers) {
    if (d?.player?.id) departedById.set(d.player.id, d);
  }

  const next: Record<string, DynastyPlayerCareerRecord> = { ...existingLedger };
  const targetIds = new Set<string>([
    ...squadById.keys(),
    ...departedById.keys(),
    ...Object.keys(userClubStats),
  ]);

  for (const pid of targetIds) {
    const livePlayer = squadById.get(pid);
    const departedInfo = departedById.get(pid);
    const statEntry = userClubStats[pid];
    const hasStatApps = Boolean(statEntry && statEntry.appearances > 0);
    if (!livePlayer && !departedInfo && !hasStatApps) continue;

    const prev = next[pid];
    const sourcePlayer = livePlayer ?? departedInfo?.player ?? PLAYER_BY_ID_MAP.get(pid);
    const catalogPlayer = PLAYER_BY_ID_MAP.get(pid);

    // If a player departed in an earlier season and only appears here with 0 stats, skip touching them
    if (!livePlayer && !departedInfo && prev && prev.leftBeforeEnd && !hasStatApps) {
      continue;
    }

    const fallbackPos: Position =
      sourcePlayer?.position ?? statEntry?.position ?? prev?.position ?? 'MF';
    const rawMains: SubPosition[] =
      sourcePlayer?.mainPositions && sourcePlayer.mainPositions.length > 0
        ? [...sourcePlayer.mainPositions]
        : statEntry?.mainPositions && statEntry.mainPositions.length > 0
          ? [...statEntry.mainPositions]
          : prev?.mainPositions && prev.mainPositions.length > 0
            ? [...prev.mainPositions]
            : [fallbackSubPosition(fallbackPos)];
    const primaryPosition = rawMains[0] ?? fallbackSubPosition(fallbackPos);
    const secondaryPositions =
      sourcePlayer?.secondaryPositions && sourcePlayer.secondaryPositions.length > 0
        ? [...sourcePlayer.secondaryPositions]
        : prev?.secondaryPositions;

    const prevSeasonEntry = prev?.bySeason?.[seasonNumber];
    const ovrStart = resolveSeasonOvrBaseline(
      sourcePlayer,
      prevSeasonEntry,
      prev,
      statEntry?.ovr,
    );
    const ovrEnd = Math.max(
      40,
      Math.round(
        livePlayer?.ovr ??
          departedInfo?.player?.ovr ??
          prevSeasonEntry?.ovrEnd ??
          statEntry?.ovr ??
          prev?.finalOvr ??
          ovrStart,
      ),
    );

    const incomingClutch = seasonClutchImpacts?.[pid];
    const resolvedClutchPoints = Math.max(
      prevSeasonEntry?.clutchPoints ?? 0,
      incomingClutch?.points ?? 0,
    );
    const resolvedClutchHighlights =
      incomingClutch && incomingClutch.highlights.length > 0
        ? incomingClutch.highlights
        : (prevSeasonEntry?.clutchHighlights ?? []);

    let seasonBreakdownEntry: DynastyPlayerSeasonBreakdown | undefined = prevSeasonEntry
      ? {
          ...prevSeasonEntry,
          ovrStart,
          ovrEnd,
          ...(resolvedClutchPoints > 0 ? { clutchPoints: resolvedClutchPoints } : {}),
          ...(resolvedClutchHighlights.length > 0
            ? { clutchHighlights: resolvedClutchHighlights }
            : {}),
        }
      : undefined;

    if (statEntry && statEntry.appearances > 0) {
      // Idempotent guard: only overwrite season stats when incoming matches are >= previously frozen matches
      if (!prevSeasonEntry || statEntry.appearances >= prevSeasonEntry.apps) {
        const sApps = Math.max(0, Math.round(statEntry.appearances));
        const sRatingSum = round2(Math.max(0, statEntry.ratingSum));
        seasonBreakdownEntry = {
          season: seasonNumber,
          apps: sApps,
          starts: Math.max(0, Math.min(sApps, Math.round(statEntry.starts))),
          goals: Math.max(0, Math.round(statEntry.goals)),
          assists: Math.max(0, Math.round(statEntry.assists)),
          cleanSheets: Math.max(0, Math.round(statEntry.cleanSheets)),
          ratingSum: sRatingSum,
          ratedApps: sApps,
          avgRating: sApps > 0 ? round2(sRatingSum / sApps) : 0,
          motm: Math.max(0, Math.round(statEntry.momCount)),
          ovrStart,
          ovrEnd,
          ...(resolvedClutchPoints > 0 ? { clutchPoints: resolvedClutchPoints } : {}),
          ...(resolvedClutchHighlights.length > 0
            ? { clutchHighlights: resolvedClutchHighlights }
            : {}),
        };
      }
    } else if (!seasonBreakdownEntry && (livePlayer || departedInfo)) {
      seasonBreakdownEntry = emptySeasonBreakdown(seasonNumber, ovrStart, ovrEnd);
    }

    const nextBySeason: Partial<Record<DynastySeasonNumber, DynastyPlayerSeasonBreakdown>> = {
      ...prev?.bySeason,
      ...(seasonBreakdownEntry ? { [seasonNumber]: seasonBreakdownEntry } : {}),
    };

    const nextSeasonsPresent = Array.from(
      new Set<DynastySeasonNumber>([
        ...(prev?.seasonsPresent ?? []),
        ...(livePlayer && markActiveSeasonPresence ? [seasonNumber] : []),
        ...(departedInfo ? [seasonNumber] : []),
        ...(hasStatApps ? [seasonNumber] : []),
      ]),
    ).sort((a, b) => a - b);

    const isLoanedDeparting =
      markLoanedAtSeasonEnd && Boolean(livePlayer?.isLoanedIn);
    const nextStatusAtEnd: DynastyPlayerEndStatus = departedInfo
      ? departedInfo.status
      : isLoanedDeparting
        ? 'loan_ended'
        : livePlayer
          ? 'active'
          : (prev?.statusAtEnd ?? 'released');
    const nextLeftBeforeEnd = Boolean(
      prev?.leftBeforeEnd || departedInfo || isLoanedDeparting || (!livePlayer && prev),
    );

    const resolvedAge = sourcePlayer
      ? getPlayerAge(sourcePlayer)
      : (prev?.ageAtEnd ?? 25);
    const resolvedJoinedSeason = prev?.joinedSeason ?? nextSeasonsPresent[0] ?? seasonNumber;
    const candidateInit = resolvePlayerInitialOvrBaseline(sourcePlayer, ovrStart);
    let initialOvr = prev?.initialOvr ?? candidateInit;
    if (prev && sourcePlayer) {
      if (
        (sourcePlayer.isHomegrownYouth || sourcePlayer.isYouthAcademy) &&
        typeof sourcePlayer.academyInitialOvr === 'number' &&
        sourcePlayer.academyInitialOvr > 0
      ) {
        initialOvr = Math.min(initialOvr, Math.round(sourcePlayer.academyInitialOvr));
      }
      if (
        sourcePlayer.awakening &&
        typeof sourcePlayer.awakening.originalOvr === 'number' &&
        sourcePlayer.awakening.originalOvr > 0 &&
        (sourcePlayer.awakening.awakenedSeasonNumber ?? seasonNumber) === resolvedJoinedSeason
      ) {
        initialOvr = Math.min(initialOvr, Math.round(sourcePlayer.awakening.originalOvr));
      }
    }
    const wasAwakened = Boolean(
      prev?.wasAwakened || sourcePlayer?.awakening,
    );
    const awakenedOvrGain =
      sourcePlayer?.awakening?.ovrGain ?? prev?.awakenedOvrGain;

    next[pid] = recomputeCareerRecordTotals({
      playerId: pid,
      name:
        (sourcePlayer ? formatPlayerRecordName(sourcePlayer) : undefined) ??
        statEntry?.playerName ??
        prev?.name ??
        pid,
      position: fallbackPos,
      primaryPosition,
      positions: uniqueSubPositions(primaryPosition, rawMains, secondaryPositions),
      mainPositions: rawMains,
      ...(secondaryPositions && secondaryPositions.length > 0
        ? { secondaryPositions }
        : {}),
      nationality:
        sourcePlayer?.nationality ??
        catalogPlayer?.nationality ??
        prev?.nationality ??
        '',
      nationalityCode:
        sourcePlayer?.nationalityCode ??
        catalogPlayer?.nationalityCode ??
        prev?.nationalityCode ??
        'UN',
      isHomegrownYouth: Boolean(
        prev?.isHomegrownYouth ||
          sourcePlayer?.isHomegrownYouth ||
          sourcePlayer?.isYouthAcademy,
      ),
      ...(sourcePlayer?.isLegend || statEntry?.isLegend || prev?.isLegend
        ? { isLegend: true }
        : {}),
      ...(sourcePlayer?.classicEra ?? statEntry?.classicEra ?? prev?.classicEra
        ? {
            classicEra:
              sourcePlayer?.classicEra ?? statEntry?.classicEra ?? prev?.classicEra,
          }
        : {}),
      ageAtStart: prev?.ageAtStart ?? resolvedAge,
      ageAtEnd: Math.max(prev?.ageAtEnd ?? resolvedAge, resolvedAge),
      seasonsPresent: nextSeasonsPresent,
      joinedSeason: resolvedJoinedSeason,
      leftBeforeEnd: nextLeftBeforeEnd,
      statusAtEnd: nextStatusAtEnd,
      initialOvr,
      peakOvr: Math.max(prev?.peakOvr ?? initialOvr, ovrStart, ovrEnd),
      finalOvr: ovrEnd,
      ovrGrowth: 0,
      ...(wasAwakened ? { wasAwakened } : {}),
      ...(typeof awakenedOvrGain === 'number' ? { awakenedOvrGain } : {}),
      bySeason: nextBySeason,
      apps: 0,
      starts: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      ratingSum: 0,
      ratedApps: 0,
      avgRating: 0,
      motm: 0,
      seasonBreakdown: [],
      ...(prev?.positionApps ? { positionApps: { ...prev.positionApps } } : {}),
    });
  }

  return next;
}

export function markRetiredPlayersInDynastyLedger(
  ledger: Record<string, DynastyPlayerCareerRecord>,
  retiredPlayerIds: readonly string[],
): Record<string, DynastyPlayerCareerRecord> {
  if (retiredPlayerIds.length === 0) return ledger;
  let changed = false;
  const next = { ...ledger };
  for (const pid of retiredPlayerIds) {
    const prev = next[pid];
    if (!prev) continue;
    if (prev.statusAtEnd === 'retired' && prev.leftBeforeEnd) continue;
    next[pid] = {
      ...prev,
      leftBeforeEnd: true,
      statusAtEnd: 'retired',
    };
    changed = true;
  }
  return changed ? next : ledger;
}

/**
 * Records post-evolution between-season OVR growth & age onto surviving ledger entries
 * immediately after offseason aging/growth runs (before any summer sales/releases),
 * preserving `bySeason[prevSeason].ovrEnd` as the season-end value while capturing offseason gains.
 */
export function applyOffseasonEvolutionOvrToLedger(
  ledger: Record<string, DynastyPlayerCareerRecord>,
  evolvedSquad: readonly (Player | null)[],
): Record<string, DynastyPlayerCareerRecord> {
  let changed = false;
  const next: Record<string, DynastyPlayerCareerRecord> = { ...ledger };
  for (const p of evolvedSquad) {
    if (!p) continue;
    const prev = next[p.id];
    if (!prev) continue;
    const evolvedOvr = Math.max(40, Math.round(p.ovr || prev.finalOvr));
    const evolvedAge = getPlayerAge(p);
    const nextPeak = Math.max(prev.peakOvr, evolvedOvr);
    const nextAgeEnd = Math.max(prev.ageAtEnd, evolvedAge);
    if (
      evolvedOvr !== prev.finalOvr ||
      nextPeak !== prev.peakOvr ||
      nextAgeEnd !== prev.ageAtEnd
    ) {
      next[p.id] = recomputeCareerRecordTotals({
        ...prev,
        finalOvr: evolvedOvr,
        peakOvr: nextPeak,
        ageAtEnd: nextAgeEnd,
      });
      changed = true;
    }
  }
  return changed ? next : ledger;
}

/**
 * Synchronizes `dynasty.dynastyPlayerLedger` atomically across mid-season / offseason
 * squad departures, incoming transfers/call-ups, match completions, and OVR growths.
 * Also tracks per-formation usage and per-player played slot sub-positions (`positionApps`)
 * without modifying core match, transfer, or multiplayer logic.
 */
export function syncDynastyLedgerOnStateTransition(
  prev: GameState,
  next: GameState,
  actionType: string,
): GameState {
  if (next.storyMode || !next.dynasty || !next.season) return next;
  if (
    actionType === 'ENTER_DYNASTY_OFFSEASON' ||
    actionType === 'START_NEXT_DYNASTY_SEASON' ||
    actionType === 'RESET_GAME'
  ) {
    return next;
  }

  const prevSquadMap = new Map<string, Player>();
  for (const p of [...prev.starters, ...prev.bench]) {
    if (p) prevSquadMap.set(p.id, p);
  }
  const nextSquadMap = new Map<string, Player>();
  for (const p of [...next.starters, ...next.bench]) {
    if (p) nextSquadMap.set(p.id, p);
  }

  const departed: Array<{
    player: Player;
    status: Exclude<DynastyPlayerEndStatus, 'active'>;
  }> = [];
  const departureStatus: Exclude<DynastyPlayerEndStatus, 'active'> =
    SOLD_ACTION_TYPES.has(actionType) ? 'sold' : 'released';

  for (const [pid, p] of prevSquadMap) {
    if (!nextSquadMap.has(pid)) {
      departed.push({ player: p, status: departureStatus });
    }
  }

  const joined: Player[] = [];
  for (const [pid, p] of nextSquadMap) {
    if (!prevSquadMap.has(pid)) {
      joined.push(p);
    }
  }

  const prevMatchCount =
    (prev.season?.userMatchHistory?.length ?? 0) +
    (prev.season?.userCupMatchHistory?.length ?? 0) +
    (prev.season?.userUclMatchHistory?.length ?? 0);
  const nextMatchCount =
    (next.season.userMatchHistory?.length ?? 0) +
    (next.season.userCupMatchHistory?.length ?? 0) +
    (next.season.userUclMatchHistory?.length ?? 0);
  const deltaMatches = Math.max(0, nextMatchCount - prevMatchCount);

  const roundChanged =
    (next.season.currentRound ?? 0) !== (prev.season?.currentRound ?? 0);
  const matchesChanged =
    deltaMatches > 0 ||
    (next.season.userMatchHistory?.length ?? 0) !==
      (prev.season?.userMatchHistory?.length ?? 0) ||
    (next.season.userCupMatchHistory?.length ?? 0) !==
      (prev.season?.userCupMatchHistory?.length ?? 0) ||
    (next.season.userUclMatchHistory?.length ?? 0) !==
      (prev.season?.userUclMatchHistory?.length ?? 0);
  const uclChanged =
    Boolean(next.season.ucl?.completed) !== Boolean(prev.season?.ucl?.completed) ||
    (next.season.ucl?.leaguePhaseRound ?? 0) !==
      (prev.season?.ucl?.leaguePhaseRound ?? 0);
  const phaseChanged = next.phase !== prev.phase;
  const ledgerMissing =
    !next.dynasty.dynastyPlayerLedger ||
    Object.keys(next.dynasty.dynastyPlayerLedger).length === 0;

  let playerProgressed = false;
  if (!ledgerMissing && !roundChanged && !matchesChanged && departed.length === 0 && joined.length === 0) {
    for (const [pid, np] of nextSquadMap) {
      const pp = prevSquadMap.get(pid);
      if (
        !pp ||
        np.ovr !== pp.ovr ||
        Boolean(np.awakening) !== Boolean(pp.awakening)
      ) {
        playerProgressed = true;
        break;
      }
    }
  }

  if (
    !ledgerMissing &&
    departed.length === 0 &&
    joined.length === 0 &&
    !roundChanged &&
    !matchesChanged &&
    !uclChanged &&
    !phaseChanged &&
    !playerProgressed
  ) {
    return next;
  }

  const nextHasLedger =
    Boolean(next.dynasty.dynastyPlayerLedger) &&
    Object.keys(next.dynasty.dynastyPlayerLedger ?? {}).length > 0;
  const prevHasLedger =
    Boolean(prev.dynasty?.dynastyPlayerLedger) &&
    Object.keys(prev.dynasty?.dynastyPlayerLedger ?? {}).length > 0;
  const hasPriorDynastyData =
    (next.dynasty.seasonSnapshots?.length ?? 0) > 0 ||
    Object.keys(next.dynasty.cumulativeUserClubStats ?? {}).length > 0;

  const baseLedger = nextHasLedger
    ? next.dynasty.dynastyPlayerLedger!
    : prevHasLedger
      ? prev.dynasty!.dynastyPlayerLedger!
      : hasPriorDynastyData
        ? backfillDynastyPlayerLedger({
            seasonSnapshots: next.dynasty.seasonSnapshots,
            cumulativeUserClubStats: next.dynasty.cumulativeUserClubStats,
            formerUserPlayers: next.dynasty.formerUserPlayers,
            originalCoreMetaById: next.dynasty.originalCoreMetaById,
            retiredPlayerIds: next.dynasty.retiredPlayerIds,
            youthGraduateIds: next.dynasty.youthGraduateIds,
            currentSquad: [...prev.starters, ...prev.bench],
            currentSeasonNumber: (next.phase === 'offseason' && next.dynasty.offseason
              ? next.dynasty.offseason.targetSeasonNumber
              : (prev.season?.seasonNumber ?? prev.dynasty?.currentSeasonNumber ?? 1)) as DynastySeasonNumber,
            offseasonTargetSeason:
              next.phase === 'offseason' && next.dynasty.offseason
                ? next.dynasty.offseason.targetSeasonNumber
                : undefined,
            completed: false,
          })
        : createInitialDynastyPlayerLedger(
            [...prev.starters, ...prev.bench],
            (prev.season?.seasonNumber ?? prev.dynasty?.currentSeasonNumber ?? 1) as DynastySeasonNumber,
          );

  // During offseason wizard (between seasons), S1/S2 stats are already frozen in bySeason[prevSeason].
  // Newly acquired summer players belong to `offseason.targetSeasonNumber` (S2 or S3).
  if (next.phase === 'offseason' && next.dynasty.offseason) {
    const targetSeason = next.dynasty.offseason.targetSeasonNumber;
    const prevSeasonNum = Math.max(1, targetSeason - 1) as DynastySeasonNumber;
    let updatedLedger: Record<string, DynastyPlayerCareerRecord> = { ...baseLedger };

    if (departed.length > 0) {
      for (const dep of departed) {
        const existing = updatedLedger[dep.player.id];
        if (existing) {
          updatedLedger[dep.player.id] = {
            ...existing,
            leftBeforeEnd: true,
            statusAtEnd: dep.status,
          };
        } else {
          updatedLedger[dep.player.id] = createRecordFromPlayer(
            dep.player,
            prevSeasonNum,
            dep.status,
            true,
          );
        }
      }
    }

    if (joined.length > 0) {
      updatedLedger = mergeSeasonStatsIntoDynastyLedger({
        existingLedger: updatedLedger,
        seasonNumber: targetSeason,
        combinedSeasonStats: {},
        currentSquad: joined,
        markActiveSeasonPresence: true,
      });
    }

    return {
      ...next,
      dynasty: {
        ...next.dynasty,
        dynastyPlayerLedger: updatedLedger,
      },
    };
  }

  const curSeasonNum = (next.season.seasonNumber ??
    next.dynasty.currentSeasonNumber ??
    1) as DynastySeasonNumber;
  const combinedNow = mergePlayerStatsMaps(
    next.season.allPlayerStats,
    next.season.cupPlayerStats,
    next.season.uclPlayerStats,
  );
  const seasonClutchImpacts = extractSeasonClutchImpactsFromSeason(
    next.season,
    curSeasonNum,
  );
  const updatedLedger = mergeSeasonStatsIntoDynastyLedger({
    existingLedger: baseLedger,
    seasonNumber: curSeasonNum,
    combinedSeasonStats: combinedNow,
    currentSquad: [...next.starters, ...next.bench],
    departedPlayers: departed,
    seasonClutchImpacts,
    markActiveSeasonPresence: true,
  });

  let nextFormationUsage = next.dynasty.formationUsage;
  if (deltaMatches > 0 && next.formation in FORMATIONS) {
    nextFormationUsage = {
      ...next.dynasty.formationUsage,
      [next.formation]:
        (next.dynasty.formationUsage?.[next.formation] ?? 0) + deltaMatches,
    };
    const slots = FORMATIONS[next.formation].slots;
    for (let i = 0; i < slots.length; i += 1) {
      const starter = next.starters[i];
      if (!starter) continue;
      const rec = updatedLedger[starter.id];
      if (!rec) continue;
      const slotSub = slots[i].subPosition;
      updatedLedger[starter.id] = {
        ...rec,
        positionApps: {
          ...rec.positionApps,
          [slotSub]: (rec.positionApps?.[slotSub] ?? 0) + deltaMatches,
        },
      };
    }
  }

  return {
    ...next,
    dynasty: {
      ...next.dynasty,
      dynastyPlayerLedger: updatedLedger,
      ...(nextFormationUsage ? { formationUsage: nextFormationUsage } : {}),
    },
  };
}

/**
 * Safely reconstructs/backfills `dynastyPlayerLedger` for legacy saves (including active S2/S3 saves
 * created before v12.11.0, offseason saves between seasons, and historical archived Dynasty entries).
 */
export function backfillDynastyPlayerLedger(params: {
  existingLedger?: Record<string, DynastyPlayerCareerRecord>;
  seasonSnapshots?: readonly DynastySeasonSnapshot[];
  cumulativeUserClubStats?: Record<string, DynastyCareerPlayerStats>;
  formerUserPlayers?: Record<string, FormerUserPlayerRecord>;
  originalCoreMetaById?: Record<
    string,
    { name: string; position: Position; ovr: number }
  >;
  retiredPlayerIds?: readonly string[];
  youthGraduateIds?: readonly string[];
  dynastyBestXi?: readonly DynastyBestXiSlot[];
  currentSquad?: readonly (Player | null)[];
  currentSeasonNumber?: DynastySeasonNumber;
  offseasonTargetSeason?: 2 | 3;
  currentSeasonCombinedStats?: Record<string, PlayerSeasonStats>;
  completed?: boolean;
}): Record<string, DynastyPlayerCareerRecord> {
  const {
    existingLedger,
    seasonSnapshots = [],
    cumulativeUserClubStats = {},
    formerUserPlayers = {},
    originalCoreMetaById = {},
    retiredPlayerIds = [],
    youthGraduateIds = [],
    dynastyBestXi = [],
    currentSquad = [],
    currentSeasonNumber = 1,
    offseasonTargetSeason,
    currentSeasonCombinedStats,
    completed = false,
  } = params;

  if (existingLedger && Object.keys(existingLedger).length > 0) {
    const normalized: Record<string, DynastyPlayerCareerRecord> = {};
    for (const [pid, rec] of Object.entries(existingLedger)) {
      normalized[pid] = recomputeCareerRecordTotals(rec);
    }
    return normalized;
  }

  const isOffseasonBackfill = Boolean(offseasonTargetSeason && !completed);
  const ledger: Record<string, DynastyPlayerCareerRecord> = {};
  const retiredSet = new Set(retiredPlayerIds);
  const youthSet = new Set(youthGraduateIds);
  const currentSquadMap = new Map<string, Player>();
  for (const p of currentSquad) {
    if (p) currentSquadMap.set(p.id, p);
  }

  for (const snap of seasonSnapshots) {
    for (const rid of snap.retiredAfterSeasonIds ?? []) {
      retiredSet.add(rid);
    }
  }

  const snapPlayerMetaBySeason = new Map<
    string,
    Map<DynastySeasonNumber, GlobalSquadSnapshotPlayer>
  >();
  const snapRoleBySeason = new Map<
    string,
    Map<DynastySeasonNumber, 'starter' | 'bench'>
  >();
  const snapPositionAppsByPlayer = new Map<
    string,
    Partial<Record<SubPosition, number>>
  >();
  const snapPlayedBySeason = new Map<DynastySeasonNumber, number>();

  for (const snap of seasonSnapshots) {
    const seasonPlayed = Math.max(
      1,
      snap.allCompRecord?.played ??
        Math.round((snap.leagueTotalRounds || 38) * 1.2),
    );
    snapPlayedBySeason.set(snap.seasonNumber, seasonPlayed);

    const snapFormation =
      snap.formation && snap.formation in FORMATIONS ? snap.formation : undefined;
    const snapSlots = snapFormation ? FORMATIONS[snapFormation].slots : undefined;

    (snap.startersSnapshot ?? []).forEach((sp, idx) => {
      let byS = snapPlayerMetaBySeason.get(sp.id);
      if (!byS) {
        byS = new Map();
        snapPlayerMetaBySeason.set(sp.id, byS);
      }
      byS.set(snap.seasonNumber, sp);

      let roleMap = snapRoleBySeason.get(sp.id);
      if (!roleMap) {
        roleMap = new Map();
        snapRoleBySeason.set(sp.id, roleMap);
      }
      roleMap.set(snap.seasonNumber, 'starter');

      const slotSub = snapSlots?.[idx]?.subPosition;
      if (slotSub) {
        const posRec = snapPositionAppsByPlayer.get(sp.id) ?? {};
        const weight =
          typeof sp.apps === 'number' && sp.apps > 0
            ? sp.apps
            : Math.round(seasonPlayed * 0.85);
        posRec[slotSub] = (posRec[slotSub] ?? 0) + weight;
        snapPositionAppsByPlayer.set(sp.id, posRec);
      }
    });

    for (const sp of snap.benchSnapshot ?? []) {
      let byS = snapPlayerMetaBySeason.get(sp.id);
      if (!byS) {
        byS = new Map();
        snapPlayerMetaBySeason.set(sp.id, byS);
      }
      if (!byS.has(snap.seasonNumber)) {
        byS.set(snap.seasonNumber, sp);
      }
      let roleMap = snapRoleBySeason.get(sp.id);
      if (!roleMap) {
        roleMap = new Map();
        snapRoleBySeason.set(sp.id, roleMap);
      }
      if (!roleMap.has(snap.seasonNumber)) {
        roleMap.set(snap.seasonNumber, 'bench');
      }
    }
  }

  const cumStatsMap: Record<string, DynastyCareerPlayerStats> = {
    ...cumulativeUserClubStats,
  };
  for (const slot of dynastyBestXi) {
    if (slot?.stats?.playerId && !cumStatsMap[slot.stats.playerId]) {
      cumStatsMap[slot.stats.playerId] = slot.stats;
    }
  }

  const allPlayerIds = new Set<string>([
    ...Object.keys(cumStatsMap),
    ...Object.keys(formerUserPlayers),
    ...Object.keys(originalCoreMetaById),
    ...snapPlayerMetaBySeason.keys(),
    ...currentSquadMap.keys(),
  ]);

  const currentSeasonStatsOnly =
    !isOffseasonBackfill && currentSeasonCombinedStats
      ? projectStatsMapForClub(currentSeasonCombinedStats, USER_CLUB_ID)
      : {};
  for (const pid of Object.keys(currentSeasonStatsOnly)) {
    allPlayerIds.add(pid);
  }

  const sortedSnapshots = [...seasonSnapshots].sort(
    (a, b) => a.seasonNumber - b.seasonNumber,
  );

  for (const pid of allPlayerIds) {
    const live = currentSquadMap.get(pid);
    const catalog = PLAYER_BY_ID_MAP.get(pid);
    const cum = cumStatsMap[pid];
    const former = formerUserPlayers[pid];
    const orig = originalCoreMetaById[pid];
    const snapMap = snapPlayerMetaBySeason.get(pid);
    const roleMap = snapRoleBySeason.get(pid);

    const seasonNumsFromSnaps = snapMap
      ? (Array.from(snapMap.keys()).sort((a, b) => a - b) as DynastySeasonNumber[])
      : [];
    const curStat = currentSeasonStatsOnly[pid];
    const hasPriorEvidence = Boolean(
      seasonNumsFromSnaps.length > 0 ||
        orig ||
        (cum && cum.appearances > 0) ||
        former,
    );

    const seasonsPresentSet = new Set<DynastySeasonNumber>(seasonNumsFromSnaps);
    if (orig) seasonsPresentSet.add(1);
    if (live) {
      if (isOffseasonBackfill && offseasonTargetSeason) {
        if (!hasPriorEvidence) {
          seasonsPresentSet.add(offseasonTargetSeason);
        }
      } else {
        seasonsPresentSet.add(currentSeasonNumber);
      }
    }
    if (!isOffseasonBackfill && curStat && curStat.appearances > 0) {
      seasonsPresentSet.add(currentSeasonNumber);
    }
    if (former?.departedSeason) seasonsPresentSet.add(former.departedSeason);

    if (seasonsPresentSet.size === 0 && cum) {
      const spCount = Math.max(1, Math.min(3, cum.seasonsPlayed || 1));
      if (sortedSnapshots.length > 0) {
        for (
          let i = Math.max(0, sortedSnapshots.length - spCount);
          i < sortedSnapshots.length;
          i += 1
        ) {
          seasonsPresentSet.add(sortedSnapshots[i].seasonNumber);
        }
      } else {
        const maxPrior =
          isOffseasonBackfill && offseasonTargetSeason
            ? offseasonTargetSeason - 1
            : spCount;
        for (let s = 1; s <= Math.min(spCount, Math.max(1, maxPrior)); s += 1) {
          seasonsPresentSet.add(s as DynastySeasonNumber);
        }
      }
    }
    if (seasonsPresentSet.size === 0) {
      seasonsPresentSet.add(
        isOffseasonBackfill && offseasonTargetSeason && !hasPriorEvidence
          ? offseasonTargetSeason
          : 1,
      );
    }

    const seasonsPresent = Array.from(seasonsPresentSet).sort((a, b) => a - b);
    const joinedSeason = seasonsPresent[0] ?? 1;

    const firstSnapPlayer = snapMap?.get(joinedSeason);
    const lastSnapPlayer = snapMap?.get(seasonsPresent[seasonsPresent.length - 1]);
    const position: Position =
      live?.position ??
      catalog?.position ??
      (firstSnapPlayer?.position as Position | undefined) ??
      cum?.position ??
      former?.position ??
      orig?.position ??
      'MF';
    const mainPositions: SubPosition[] =
      live?.mainPositions && live.mainPositions.length > 0
        ? [...live.mainPositions]
        : catalog?.mainPositions && catalog.mainPositions.length > 0
          ? [...catalog.mainPositions]
          : cum?.mainPositions && cum.mainPositions.length > 0
            ? [...cum.mainPositions]
            : firstSnapPlayer?.mainPositions && firstSnapPlayer.mainPositions.length > 0
              ? ([...firstSnapPlayer.mainPositions] as SubPosition[])
              : [fallbackSubPosition(position)];
    const primaryPosition = mainPositions[0] ?? fallbackSubPosition(position);
    const secondaryPositions =
      live?.secondaryPositions ?? catalog?.secondaryPositions;

    const isHomegrownYouth = Boolean(
      live?.isHomegrownYouth ||
        live?.isYouthAcademy ||
        cum?.isYouthAcademy ||
        former?.wasYouthGraduate ||
        youthSet.has(pid) ||
        lastSnapPlayer?.isYouthAcademy ||
        firstSnapPlayer?.isYouthAcademy,
    );
    const isGeneratedPlayer = Boolean(
      live?.isGenerated ||
        firstSnapPlayer?.isGenerated ||
        lastSnapPlayer?.isGenerated ||
        isHomegrownYouth,
    );

    const academyInitialCandidates: number[] = [];
    if (
      typeof live?.academyInitialOvr === 'number' &&
      live.academyInitialOvr >= 40
    ) {
      academyInitialCandidates.push(Math.round(live.academyInitialOvr));
    }
    if (snapMap) {
      for (const sp of snapMap.values()) {
        if (typeof sp.academyInitialOvr === 'number' && sp.academyInitialOvr >= 40) {
          academyInitialCandidates.push(Math.round(sp.academyInitialOvr));
        }
      }
    }
    const earliestAcademyOvr =
      academyInitialCandidates.length > 0
        ? Math.min(...academyInitialCandidates)
        : undefined;

    const awakeningOrigCandidates: number[] = [];
    const pushAwkOrig = (
      awk: { originalOvr?: number; seasonNumber?: number } | undefined,
    ) => {
      if (
        awk &&
        typeof awk.originalOvr === 'number' &&
        awk.originalOvr >= 40 &&
        (awk.seasonNumber === undefined || awk.seasonNumber <= joinedSeason)
      ) {
        awakeningOrigCandidates.push(Math.round(awk.originalOvr));
      }
    };
    pushAwkOrig(firstSnapPlayer?.awakening);
    pushAwkOrig(live?.awakening);
    const earliestAwakeningOrigOvr =
      awakeningOrigCandidates.length > 0
        ? Math.min(...awakeningOrigCandidates)
        : undefined;

    const catalogS1Ovr =
      joinedSeason === 1 && !isGeneratedPlayer && typeof catalog?.ovr === 'number'
        ? Math.round(catalog.ovr)
        : undefined;

    const earlyBaselineCandidates: number[] = [];
    const pushEarly = (v: unknown) => {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 40 && v <= 99) {
        earlyBaselineCandidates.push(Math.round(v));
      }
    };
    if (orig?.ovr) {
      pushEarly(orig.ovr);
      if (isHomegrownYouth && earliestAcademyOvr) {
        pushEarly(earliestAcademyOvr);
      }
    } else {
      if (isHomegrownYouth && earliestAcademyOvr) {
        pushEarly(earliestAcademyOvr);
      }
      if (catalogS1Ovr !== undefined) {
        pushEarly(catalogS1Ovr);
      }
      pushEarly(firstSnapPlayer?.seasonStartOvr);
      pushEarly(earliestAwakeningOrigOvr);
      if (earlyBaselineCandidates.length === 0) {
        pushEarly(firstSnapPlayer?.ovr);
        pushEarly(live?.seasonStartOvr);
        pushEarly(live?.ovr);
        pushEarly(cum?.latestOvr);
        pushEarly(former?.ovrAtDeparture);
        pushEarly(catalog?.ovr);
      } else if (
        typeof firstSnapPlayer?.ovr === 'number' &&
        firstSnapPlayer.ovr >= 40
      ) {
        // Never report an initial OVR higher than the earliest observed snapshot OVR unless catalog declined
        if (catalogS1Ovr === undefined) {
          pushEarly(firstSnapPlayer.ovr);
        }
      }
    }

    const initialOvr =
      earlyBaselineCandidates.length > 0
        ? Math.min(...earlyBaselineCandidates)
        : 75;
    const finalOvr =
      live?.ovr ??
      lastSnapPlayer?.ovr ??
      cum?.latestOvr ??
      former?.ovrAtDeparture ??
      initialOvr;
    const ovrValues = [
      initialOvr,
      finalOvr,
      ...(snapMap ? Array.from(snapMap.values()).map((s) => s.ovr) : []),
    ];
    const peakOvr = Math.max(...ovrValues);

    const isRetired = retiredSet.has(pid);
    const isActiveNow = Boolean(live) && !isRetired;
    const statusAtEnd: DynastyPlayerEndStatus = isRetired
      ? 'retired'
      : isActiveNow
        ? 'active'
        : former?.departureType === 'big_club_sale' ||
            former?.departureType === 'trade'
          ? 'sold'
          : 'released';
    const leftBeforeEnd = Boolean(former) || isRetired || !isActiveNow;

    const bySeason: Partial<Record<DynastySeasonNumber, DynastyPlayerSeasonBreakdown>> = {};

    // When backfilling an in-progress live save (not yet completed), `cumulativeUserClubStats`
    // holds completed prior seasons (`< currentSeasonNumber`, or `< offseasonTargetSeason` during offseason),
    // while `currentSeasonCombinedStats` holds the active season (`currentSeasonNumber`).
    const priorSeasons = completed
      ? seasonsPresent
      : isOffseasonBackfill && offseasonTargetSeason
        ? seasonsPresent.filter((s) => s < offseasonTargetSeason)
        : seasonsPresent.filter((s) => s < currentSeasonNumber);

    if (cum && cum.appearances > 0 && priorSeasons.length > 0) {
      const n = priorSeasons.length;
      const snapHasSeasonGoals = priorSeasons.some(
        (sNum) => (snapMap?.get(sNum)?.goals ?? 0) > 0,
      );
      const snapHasSeasonAssists = priorSeasons.some(
        (sNum) => (snapMap?.get(sNum)?.assists ?? 0) > 0,
      );
      const snapHasSeasonApps = priorSeasons.every(
        (sNum) => (snapMap?.get(sNum)?.apps ?? 0) > 0,
      );

      let remApps = cum.appearances;
      let remStarts = cum.starts;
      let remGoals = cum.goals;
      let remAssists = cum.assists;
      let remCs = cum.cleanSheets;
      let remMom = cum.momCount;
      let remRatingSum = round2(cum.ratingSum);

      priorSeasons.forEach((sNum, idx) => {
        const isLast = idx === n - 1;
        const sSnap = snapMap?.get(sNum);
        const sApps = isLast
          ? remApps
          : snapHasSeasonApps && sSnap?.apps
            ? Math.min(remApps, Math.round(sSnap.apps))
            : Math.floor(cum.appearances / n);
        const sStarts = isLast
          ? remStarts
          : snapHasSeasonApps && sSnap?.starts !== undefined
            ? Math.min(remStarts, Math.round(sSnap.starts))
            : Math.floor(cum.starts / n);
        const sGoals = isLast
          ? remGoals
          : snapHasSeasonGoals && sSnap?.goals !== undefined
            ? Math.min(remGoals, Math.round(sSnap.goals))
            : Math.floor(cum.goals / n);
        const sAssists = isLast
          ? remAssists
          : snapHasSeasonAssists && sSnap?.assists !== undefined
            ? Math.min(remAssists, Math.round(sSnap.assists))
            : Math.floor(cum.assists / n);
        const sCs = isLast
          ? remCs
          : sSnap?.cleanSheets !== undefined
            ? Math.min(remCs, Math.round(sSnap.cleanSheets))
            : Math.floor(cum.cleanSheets / n);
        const sMom = isLast
          ? remMom
          : sSnap?.motm !== undefined
            ? Math.min(remMom, Math.round(sSnap.motm))
            : Math.floor(cum.momCount / n);
        const seasonRatingHint =
          sSnap && typeof sSnap.avgRating === 'number' && sSnap.avgRating > 0
            ? sSnap.avgRating
            : cum.avgRating;
        const sRatingSum = isLast
          ? round2(remRatingSum)
          : round2(Math.min(remRatingSum, seasonRatingHint * sApps));

        remApps = Math.max(0, remApps - sApps);
        remStarts = Math.max(0, remStarts - sStarts);
        remGoals = Math.max(0, remGoals - sGoals);
        remAssists = Math.max(0, remAssists - sAssists);
        remCs = Math.max(0, remCs - sCs);
        remMom = Math.max(0, remMom - sMom);
        remRatingSum = round2(Math.max(0, remRatingSum - sRatingSum));

        const sOvrEnd = sSnap?.ovr ?? (isLast ? finalOvr : initialOvr);
        const sOvrStart =
          idx === 0
            ? initialOvr
            : (sSnap?.seasonStartOvr ??
              bySeason[priorSeasons[idx - 1]]?.ovrEnd ??
              initialOvr);
        bySeason[sNum] = {
          season: sNum,
          apps: sApps,
          starts: Math.min(sApps, sStarts),
          goals: sGoals,
          assists: sAssists,
          cleanSheets: sCs,
          ratingSum: sRatingSum,
          ratedApps: sApps,
          avgRating: sApps > 0 ? round2(sRatingSum / sApps) : 0,
          motm: sMom,
          ovrStart: sOvrStart,
          ovrEnd: sOvrEnd,
        };
      });
    } else if (priorSeasons.length > 0 && snapMap && snapMap.size > 0) {
      // Recover per-season stats from `seasonSnapshots` for non-Best-XI players in archived dynasties
      priorSeasons.forEach((sNum, idx) => {
        const sSnap = snapMap.get(sNum);
        const sOvrEnd = sSnap?.ovr ?? (idx === priorSeasons.length - 1 ? finalOvr : initialOvr);
        const sOvrStart =
          idx === 0
            ? initialOvr
            : (sSnap?.seasonStartOvr ??
              bySeason[priorSeasons[idx - 1]]?.ovrEnd ??
              initialOvr);
        if (!sSnap) {
          bySeason[sNum] = emptySeasonBreakdown(sNum, sOvrStart, sOvrEnd);
          return;
        }
        const sGoals = Math.max(0, Math.round(sSnap.goals ?? 0));
        const sAssists = Math.max(0, Math.round(sSnap.assists ?? 0));
        const sCs = Math.max(0, Math.round(sSnap.cleanSheets ?? 0));
        const sMom = Math.max(0, Math.round(sSnap.motm ?? 0));
        const sAvg =
          typeof sSnap.avgRating === 'number' && sSnap.avgRating > 0
            ? round2(sSnap.avgRating)
            : 0;
        const playedInSnap =
          (sSnap.apps ?? 0) > 0 || sAvg > 0 || sGoals > 0 || sAssists > 0 || sCs > 0;

        if (!playedInSnap) {
          bySeason[sNum] = emptySeasonBreakdown(sNum, sOvrStart, sOvrEnd);
          return;
        }

        const seasonPlayed = snapPlayedBySeason.get(sNum) ?? 46;
        const role = roleMap?.get(sNum) ?? 'bench';
        const exactApps =
          typeof sSnap.apps === 'number' && sSnap.apps > 0
            ? Math.round(sSnap.apps)
            : null;
        const inferredApps =
          exactApps ??
          (role === 'starter'
            ? Math.max(1, Math.min(seasonPlayed, Math.round(seasonPlayed * 0.85)))
            : Math.max(
                1,
                Math.min(
                  seasonPlayed,
                  Math.max(Math.round(seasonPlayed * 0.3), sGoals + sAssists + 4),
                ),
              ));
        const inferredStarts =
          typeof sSnap.starts === 'number' && sSnap.starts >= 0
            ? Math.min(inferredApps, Math.round(sSnap.starts))
            : role === 'starter'
              ? inferredApps
              : Math.min(inferredApps, Math.round(inferredApps * 0.35));
        const effectiveAvg = sAvg > 0 ? sAvg : 6.8;
        const sRatingSum = round2(effectiveAvg * inferredApps);

        bySeason[sNum] = {
          season: sNum,
          apps: inferredApps,
          starts: inferredStarts,
          goals: sGoals,
          assists: sAssists,
          cleanSheets: sCs,
          ratingSum: sRatingSum,
          ratedApps: inferredApps,
          avgRating: effectiveAvg,
          motm: sMom,
          ovrStart: sOvrStart,
          ovrEnd: sOvrEnd,
        };
      });
    } else if (former && former.appearances > 0) {
      const depS = former.departedSeason;
      bySeason[depS] = {
        season: depS,
        apps: former.appearances,
        starts: former.appearances,
        goals: former.goals,
        assists: former.assists,
        cleanSheets: former.cleanSheets,
        ratingSum: round2(former.appearances * 6.8),
        ratedApps: former.appearances,
        avgRating: 6.8,
        motm: 0,
        ovrStart: initialOvr,
        ovrEnd: former.ovrAtDeparture,
      };
    }

    if (
      !completed &&
      !isOffseasonBackfill &&
      (live || (curStat && curStat.appearances > 0))
    ) {
      const sApps = curStat?.appearances ?? 0;
      const sRatingSum = round2(curStat?.ratingSum ?? 0);
      bySeason[currentSeasonNumber] = {
        season: currentSeasonNumber,
        apps: sApps,
        starts: curStat ? Math.min(sApps, curStat.starts) : 0,
        goals: curStat?.goals ?? 0,
        assists: curStat?.assists ?? 0,
        cleanSheets: curStat?.cleanSheets ?? 0,
        ratingSum: sRatingSum,
        ratedApps: sApps,
        avgRating: sApps > 0 ? round2(sRatingSum / sApps) : 0,
        motm: curStat?.momCount ?? 0,
        ovrStart: live?.seasonStartOvr ?? live?.ovr ?? initialOvr,
        ovrEnd: live?.ovr ?? finalOvr,
      };
    }

    for (const sNum of seasonsPresent) {
      if (!bySeason[sNum]) {
        const sOvr = snapMap?.get(sNum)?.ovr ?? finalOvr;
        bySeason[sNum] = emptySeasonBreakdown(sNum, sOvr, sOvr);
      }
    }

    const baseAge =
      live
        ? getPlayerAge(live)
        : lastSnapPlayer?.age ?? catalog?.age ?? 25;
    const firstSnapAge = firstSnapPlayer?.age;
    const span = Math.max(0, seasonsPresent.length - 1);
    const ageAtEnd = baseAge;
    const ageAtStart =
      isOffseasonBackfill && live && hasPriorEvidence
        ? typeof firstSnapAge === 'number'
          ? Math.max(16, firstSnapAge)
          : Math.max(16, baseAge - Math.max(1, priorSeasons.length))
        : typeof firstSnapAge === 'number' && firstSnapAge <= baseAge
          ? Math.max(16, firstSnapAge)
          : Math.max(16, ageAtEnd - span);

    const inferredPosApps = snapPositionAppsByPlayer.get(pid);

    ledger[pid] = recomputeCareerRecordTotals({
      playerId: pid,
      name:
        (live ? formatPlayerRecordName(live) : undefined) ??
        cum?.playerName ??
        former?.playerName ??
        orig?.name ??
        lastSnapPlayer?.name ??
        catalog?.name ??
        pid,
      position,
      primaryPosition,
      positions: uniqueSubPositions(primaryPosition, mainPositions, secondaryPositions),
      mainPositions,
      ...(secondaryPositions && secondaryPositions.length > 0
        ? { secondaryPositions }
        : {}),
      nationality:
        live?.nationality ??
        catalog?.nationality ??
        lastSnapPlayer?.nationality ??
        '',
      nationalityCode:
        live?.nationalityCode ??
        catalog?.nationalityCode ??
        lastSnapPlayer?.nationalityCode ??
        'UN',
      isHomegrownYouth,
      ...(live?.isLegend || cum?.isLegend || lastSnapPlayer?.isLegend
        ? { isLegend: true }
        : {}),
      ...(live?.classicEra ?? cum?.classicEra ?? lastSnapPlayer?.classicEra
        ? {
            classicEra:
              live?.classicEra ?? cum?.classicEra ?? lastSnapPlayer?.classicEra,
          }
        : {}),
      ageAtStart,
      ageAtEnd,
      seasonsPresent,
      joinedSeason,
      leftBeforeEnd,
      statusAtEnd,
      initialOvr,
      peakOvr,
      finalOvr,
      ovrGrowth: Math.max(0, peakOvr - initialOvr),
      ...(live?.awakening ||
      firstSnapPlayer?.awakening ||
      lastSnapPlayer?.awakening ||
      cum?.awakenedOvrGain ||
      former?.wasAwakenedByUser
        ? {
            wasAwakened: true,
            awakenedOvrGain:
              live?.awakening?.ovrGain ??
              lastSnapPlayer?.awakening?.ovrGain ??
              firstSnapPlayer?.awakening?.ovrGain ??
              cum?.awakenedOvrGain ??
              undefined,
          }
        : {}),
      bySeason,
      apps: 0,
      starts: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      ratingSum: 0,
      ratedApps: 0,
      avgRating: 0,
      motm: 0,
      seasonBreakdown: [],
      ...(inferredPosApps && Object.keys(inferredPosApps).length > 0
        ? { positionApps: inferredPosApps }
        : {}),
    });
  }

  return ledger;
}

/**
 * Pure, idempotent self-heal for saves whose `dynastyPlayerLedger` already exists
 * but has a completed prior season (most commonly Season 1 after an offseason reload)
 * zeroed out while `dynasty.cumulativeUserClubStats` still holds the real stats.
 * Strictly a no-op when prior-season ledger totals already match or exceed cumulative stats.
 */
export function reconcileDynastyLedgerWithCumulativeStats(params: {
  ledger: Record<string, DynastyPlayerCareerRecord>;
  seasonSnapshots?: readonly DynastySeasonSnapshot[];
  cumulativeUserClubStats?: Record<string, DynastyCareerPlayerStats>;
  formerUserPlayers?: Record<string, FormerUserPlayerRecord>;
  originalCoreMetaById?: Record<
    string,
    { name: string; position: Position; ovr: number }
  >;
  retiredPlayerIds?: readonly string[];
  youthGraduateIds?: readonly string[];
  currentSquad?: readonly (Player | null)[];
  currentSeasonNumber: DynastySeasonNumber;
  isOffseason?: boolean;
  offseasonTargetSeason?: 2 | 3;
  completed?: boolean;
}): Record<string, DynastyPlayerCareerRecord> {
  const {
    ledger,
    seasonSnapshots = [],
    cumulativeUserClubStats = {},
    formerUserPlayers = {},
    originalCoreMetaById = {},
    retiredPlayerIds = [],
    youthGraduateIds = [],
    currentSquad = [],
    currentSeasonNumber,
    isOffseason = false,
    offseasonTargetSeason,
    completed = false,
  } = params;

  const cumEntries = Object.entries(cumulativeUserClubStats);
  if (cumEntries.length === 0) return ledger;

  const upperBoundSeason = completed
    ? 4
    : isOffseason
      ? (offseasonTargetSeason ?? Math.min(3, currentSeasonNumber + 1))
      : currentSeasonNumber;

  const completedPriorSet = new Set<DynastySeasonNumber>();
  for (const snap of seasonSnapshots) {
    if (snap.seasonNumber < upperBoundSeason) {
      completedPriorSet.add(snap.seasonNumber);
    }
  }
  if (completedPriorSet.size === 0) {
    for (let s = 1; s < upperBoundSeason && s <= 3; s += 1) {
      completedPriorSet.add(s as DynastySeasonNumber);
    }
  }
  const completedPriorSeasons = Array.from(completedPriorSet).sort(
    (a, b) => a - b,
  );
  if (completedPriorSeasons.length === 0) return ledger;

  const snapPlayerMetaBySeason = new Map<
    string,
    Map<DynastySeasonNumber, GlobalSquadSnapshotPlayer>
  >();
  for (const snap of seasonSnapshots) {
    const list = [
      ...(snap.startersSnapshot ?? []),
      ...(snap.benchSnapshot ?? []),
    ];
    for (const sp of list) {
      let byS = snapPlayerMetaBySeason.get(sp.id);
      if (!byS) {
        byS = new Map();
        snapPlayerMetaBySeason.set(sp.id, byS);
      }
      byS.set(snap.seasonNumber, sp);
    }
  }

  let changed = false;
  const next: Record<string, DynastyPlayerCareerRecord> = { ...ledger };
  let fallbackBackfillCache: Record<string, DynastyPlayerCareerRecord> | null = null;

  for (const [pid, cum] of cumEntries) {
    if (!cum || cum.appearances <= 0) continue;

    const existing = next[pid];
    if (!existing) {
      if (!fallbackBackfillCache) {
        fallbackBackfillCache = backfillDynastyPlayerLedger({
          seasonSnapshots,
          cumulativeUserClubStats,
          formerUserPlayers,
          originalCoreMetaById,
          retiredPlayerIds,
          youthGraduateIds,
          currentSquad,
          currentSeasonNumber: isOffseason && offseasonTargetSeason
            ? offseasonTargetSeason
            : currentSeasonNumber,
          offseasonTargetSeason: isOffseason ? offseasonTargetSeason : undefined,
          completed,
        });
      }
      if (fallbackBackfillCache[pid]) {
        next[pid] = fallbackBackfillCache[pid];
        changed = true;
      }
      continue;
    }

    let recordedPriorApps = 0;
    let recordedPriorStarts = 0;
    let recordedPriorGoals = 0;
    let recordedPriorAssists = 0;
    let recordedPriorCs = 0;
    let recordedPriorMom = 0;
    let recordedPriorRatingSum = 0;

    for (const sNum of completedPriorSeasons) {
      const sb = existing.bySeason[sNum];
      if (!sb) continue;
      recordedPriorApps += sb.apps;
      recordedPriorStarts += sb.starts;
      recordedPriorGoals += sb.goals;
      recordedPriorAssists += sb.assists;
      recordedPriorCs += sb.cleanSheets;
      recordedPriorMom += sb.motm;
      recordedPriorRatingSum += sb.ratingSum;
    }

    if (cum.appearances <= recordedPriorApps) {
      continue;
    }

    const snapMap = snapPlayerMetaBySeason.get(pid);
    const orig = originalCoreMetaById[pid];
    let missingSeasons = completedPriorSeasons.filter((sNum) => {
      const sb = existing.bySeason[sNum];
      if (sb && sb.apps > 0) return false;
      return (
        existing.seasonsPresent.includes(sNum) ||
        Boolean(snapMap?.has(sNum)) ||
        (sNum === 1 && Boolean(orig))
      );
    });
    if (missingSeasons.length === 0) {
      missingSeasons = completedPriorSeasons.filter(
        (sNum) => (existing.bySeason[sNum]?.apps ?? 0) === 0,
      );
    }
    if (missingSeasons.length === 0) continue;

    const deltaApps = Math.max(0, Math.round(cum.appearances - recordedPriorApps));
    if (deltaApps <= 0) continue;
    const deltaStarts = Math.max(
      0,
      Math.min(deltaApps, Math.round(cum.starts - recordedPriorStarts)),
    );
    const deltaGoals = Math.max(0, Math.round(cum.goals - recordedPriorGoals));
    const deltaAssists = Math.max(0, Math.round(cum.assists - recordedPriorAssists));
    const deltaCs = Math.max(0, Math.round(cum.cleanSheets - recordedPriorCs));
    const deltaMom = Math.max(0, Math.round(cum.momCount - recordedPriorMom));
    let deltaRatingSum = round2(Math.max(0, cum.ratingSum - recordedPriorRatingSum));
    if (deltaRatingSum <= 0 && cum.avgRating > 0) {
      deltaRatingSum = round2(cum.avgRating * deltaApps);
    }

    const nextBySeason: Partial<
      Record<DynastySeasonNumber, DynastyPlayerSeasonBreakdown>
    > = { ...existing.bySeason };

    const n = missingSeasons.length;
    let remApps = deltaApps;
    let remStarts = deltaStarts;
    let remGoals = deltaGoals;
    let remAssists = deltaAssists;
    let remCs = deltaCs;
    let remMom = deltaMom;
    let remRatingSum = deltaRatingSum;

    missingSeasons.forEach((sNum, idx) => {
      const isLast = idx === n - 1;
      const sApps = isLast ? remApps : Math.floor(deltaApps / n);
      const sStarts = isLast ? remStarts : Math.floor(deltaStarts / n);
      const sGoals = isLast ? remGoals : Math.floor(deltaGoals / n);
      const sAssists = isLast ? remAssists : Math.floor(deltaAssists / n);
      const sCs = isLast ? remCs : Math.floor(deltaCs / n);
      const sMom = isLast ? remMom : Math.floor(deltaMom / n);
      const sRatingSum = isLast
        ? round2(remRatingSum)
        : round2((deltaRatingSum / Math.max(1, deltaApps)) * sApps);

      remApps = Math.max(0, remApps - sApps);
      remStarts = Math.max(0, remStarts - sStarts);
      remGoals = Math.max(0, remGoals - sGoals);
      remAssists = Math.max(0, remAssists - sAssists);
      remCs = Math.max(0, remCs - sCs);
      remMom = Math.max(0, remMom - sMom);
      remRatingSum = round2(Math.max(0, remRatingSum - sRatingSum));

      const sSnap = snapMap?.get(sNum);
      const sOvrStart =
        sNum === 1
          ? (orig?.ovr ?? existing.initialOvr)
          : (nextBySeason[(sNum - 1) as DynastySeasonNumber]?.ovrEnd ??
            existing.initialOvr);
      const sOvrEnd =
        sSnap?.ovr ??
        (sNum === 1 ? (orig?.ovr ?? existing.initialOvr) : existing.finalOvr);

      nextBySeason[sNum] = {
        season: sNum,
        apps: sApps,
        starts: Math.min(sApps, sStarts),
        goals: sGoals,
        assists: sAssists,
        cleanSheets: sCs,
        ratingSum: sRatingSum,
        ratedApps: sApps,
        avgRating: sApps > 0 ? round2(sRatingSum / sApps) : 0,
        motm: sMom,
        ovrStart: sOvrStart,
        ovrEnd: sOvrEnd,
      };
    });

    const nextSeasonsPresent = Array.from(
      new Set<DynastySeasonNumber>([
        ...existing.seasonsPresent,
        ...missingSeasons,
      ]),
    ).sort((a, b) => a - b);
    const nextJoinedSeason = nextSeasonsPresent[0] ?? existing.joinedSeason;
    const firstSnapAge = snapMap?.get(nextJoinedSeason)?.age;
    const expectedMinStartAge = Math.max(
      16,
      existing.ageAtEnd - Math.max(0, nextSeasonsPresent.length - 1),
    );
    const repairedAgeAtStart =
      typeof firstSnapAge === 'number' && firstSnapAge < existing.ageAtStart
        ? Math.max(16, firstSnapAge)
        : Math.min(existing.ageAtStart, expectedMinStartAge);

    next[pid] = recomputeCareerRecordTotals({
      ...existing,
      ageAtStart: repairedAgeAtStart,
      seasonsPresent: nextSeasonsPresent,
      joinedSeason: nextJoinedSeason,
      bySeason: nextBySeason,
    });
    changed = true;
  }

  return changed ? next : ledger;
}

/**
 * Strict 3-season one-club-man Franchise Star predicate:
 * Must have been present in ALL 3 seasons (1, 2, 3) AND never left before dynasty end.
 */
export function isStrictFranchiseStar(
  record: Pick<DynastyPlayerCareerRecord, 'seasonsPresent' | 'leftBeforeEnd'>,
): boolean {
  if (record.leftBeforeEnd) return false;
  const set = new Set(record.seasonsPresent);
  return set.has(1) && set.has(2) && set.has(3);
}

function computeStartWeightedCleanSheets(record: DynastyPlayerCareerRecord): number {
  const seasons = Object.values(record.bySeason ?? {}).filter(
    (sb): sb is DynastyPlayerSeasonBreakdown => Boolean(sb),
  );
  if (seasons.length > 0) {
    let weighted = 0;
    for (const sb of seasons) {
      const sApps = Math.max(0, sb.apps);
      const sStarts = Math.max(0, Math.min(sApps, sb.starts));
      const sSub = Math.max(0, sApps - sStarts);
      if (sApps <= 0 || sb.cleanSheets <= 0) continue;
      // Bench cameos do not earn full clean-sheet credit (prevents a 0-start sub racking up 30 CS)
      const startWeight = Math.min(1, (sStarts + sSub * 0.12) / sApps);
      weighted += sb.cleanSheets * startWeight;
    }
    return round2(weighted);
  }
  const apps = Math.max(0, record.apps);
  const starts = Math.max(0, Math.min(apps, record.starts));
  const sub = Math.max(0, apps - starts);
  if (apps <= 0 || record.cleanSheets <= 0) return 0;
  return round2(record.cleanSheets * Math.min(1, (starts + sub * 0.12) / apps));
}

/**
 * Computes pure match-performance Dynasty Score with:
 * - 0% direct OVR weight (raw OVR numbers never grant base points)
 * - Starter-weighted effective appearances & per-season start-weighted clean sheets
 *   (blocks 2-year bench subs from beating 2-year starters via team CS / cameo inflation)
 * - Diminishing volume returns above 2 full seasons (~95 effective matches) + per-match rate blend
 *   so dominant 2-season starters compete fairly with 3-season players
 * - Strictly capped Big-Match / Clutch & Peak-Impact bonus (max +18 pts or +9% of base; requires 20+ apps or 12+ starts)
 * - Underdog / Homegrown growth narrative multiplier (+8% .. +15%)
 * - 3-season strict Franchise loyalty multiplier (+5% for core starters, +1% for bench-only)
 */
export function computeDynastyPerformanceScore(
  record: DynastyPlayerCareerRecord,
): DynastyPerformanceScoreBreakdown {
  const apps = Math.max(0, record.apps);
  const starts = Math.max(0, Math.min(apps, record.starts));
  const subApps = Math.max(0, apps - starts);
  const startRate = apps > 0 ? Math.min(1, starts / apps) : 0;
  const effectiveApps = round2(starts + subApps * 0.35);
  const effectiveCs = computeStartWeightedCleanSheets(record);

  const volumeFactor = Math.min(1, effectiveApps / 50);
  const ratingComponent = round2(
    Math.max(0, record.avgRating - 6.0) * 62 * volumeFactor,
  );
  // Diminishing returns above ~2 full seasons (95 effective apps / 100 starts)
  const volumeComponent = round2(
    Math.min(effectiveApps, 95) * 0.55 +
      Math.max(0, Math.min(effectiveApps, 170) - 95) * 0.22 +
      Math.min(starts, 100) * 0.18 +
      Math.max(0, Math.min(starts, 170) - 100) * 0.08 +
      record.motm * 1.8,
  );

  const rateScale = Math.min(1, effectiveApps / DYNASTY_VOLUME_REF_APPS);
  const rateDenom = Math.max(40, effectiveApps);

  let productivityComponent = 0;
  if (record.position === 'FW') {
    const core = record.goals * 1.15 + record.assists * 0.85;
    productivityComponent = core + (core / rateDenom) * 38 * rateScale;
  } else if (record.position === 'MF') {
    const isHoldingMf =
      record.primaryPosition === 'CDM' ||
      record.primaryPosition === 'CM' ||
      record.mainPositions.includes('CDM') ||
      record.mainPositions.includes('CM');
    const csWeight = isHoldingMf ? 0.65 : 0.35;
    const attackCore = record.assists * 1.35 + record.goals * 1.15;
    const attackRate =
      ((record.assists * 1.4 + record.goals * 1.2) / rateDenom) * 35 * rateScale;
    productivityComponent = attackCore + effectiveCs * csWeight + attackRate;
  } else if (record.position === 'DF') {
    const core = effectiveCs * 1.05 + record.goals * 1.8 + record.assists * 1.35;
    const rateCore = effectiveCs * 0.9 + record.goals * 1.8 + record.assists * 1.35;
    productivityComponent = core + (rateCore / rateDenom) * 28 * rateScale;
  } else {
    // GK
    const core = effectiveCs * 1.45 + record.assists * 2.0 + record.goals * 3.0;
    productivityComponent =
      core + ((effectiveCs * 1.2) / Math.max(35, effectiveApps)) * 30 * rateScale;
  }
  productivityComponent = round2(productivityComponent);

  // Dampen career bench subs (spent >58% of apps off the bench across 30+ matches)
  const benchRoleFactor =
    apps >= 30 && startRate < 0.42
      ? round2(0.76 + (startRate / 0.42) * 0.24)
      : 1;

  const rawBaseScore = round2(
    (ratingComponent + volumeComponent + productivityComponent) * benchRoleFactor,
  );

  // Strictly capped big-match clutch & short-stint peak impact bonus:
  // Meaningful in close races, never enough for a lucky cameo to sweep full-time stars.
  let clutchBonus = 0;
  if (apps >= 20 || starts >= 12) {
    const rawClutchPts = Math.max(0, record.clutchPoints ?? 0);
    const explicitClutch = Math.min(18, rawBaseScore * 0.09, rawClutchPts * 0.75);
    const hasHighPeakShortStint =
      record.seasonsPresent.length <= 2 &&
      starts >= 28 &&
      record.avgRating >= 7.55;
    const peakImpact = hasHighPeakShortStint
      ? Math.min(
          10,
          rawBaseScore * 0.045,
          Math.max(0, record.avgRating - 7.45) * 14 + Math.min(4, record.motm * 0.5),
        )
      : 0;
    clutchBonus = round2(
      Math.min(
        18,
        rawBaseScore * 0.09,
        explicitClutch + (explicitClutch < 10 ? peakImpact * 0.6 : 0),
      ),
    );
  }

  let growthNarrativeMultiplier = 1;
  let growthBadge: DynastyGrowthBadge | null = null;
  if (
    (record.initialOvr <= 81 || record.isHomegrownYouth) &&
    record.ovrGrowth >= 4 &&
    apps >= 40
  ) {
    const bonus = Math.min(
      0.15,
      Math.max(
        0.08,
        0.08 +
          Math.min(0.05, (record.ovrGrowth - 4) * 0.008) +
          (record.joinedSeason === 1 ? 0.02 : 0),
      ),
    );
    growthNarrativeMultiplier = round2(1 + bonus);
    growthBadge = record.isHomegrownYouth
      ? '성골 신화'
      : record.initialOvr <= 79 && record.ovrGrowth >= 6
        ? '언더독의 반란'
        : '폭풍 성장';
  }

  const isStrictFranchise = isStrictFranchiseStar(record);
  const isCoreStarter = starts >= 55 || startRate >= 0.45;
  const franchiseLoyaltyMultiplier = isStrictFranchise
    ? isCoreStarter
      ? 1.05
      : 1.01
    : 1;

  const finalScore = round2(
    (rawBaseScore + clutchBonus) *
      growthNarrativeMultiplier *
      franchiseLoyaltyMultiplier,
  );

  return {
    volumeFactor: round2(volumeFactor),
    ratingComponent,
    volumeComponent,
    productivityComponent,
    clutchBonus,
    rawBaseScore,
    growthNarrativeMultiplier,
    franchiseLoyaltyMultiplier,
    finalScore,
    growthBadge,
    isStrictFranchise,
  };
}

function normalizeHonorRecipientName(name: string): string {
  return name
    .replace(/\s*\((60s|70s|80s|90s|00s|10s)\)\s*$/i, '')
    .trim()
    .toLowerCase();
}

function isConsecutiveSeasons(seasons: number[]): boolean {
  if (seasons.length < 2) return false;
  const sorted = [...seasons].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] - sorted[i - 1] !== 1) return false;
  }
  return true;
}

function formatRepeatAwardLabel(base: string, seasons: number[]): string {
  const unique = Array.from(new Set(seasons)).sort((a, b) => a - b);
  if (unique.length >= 3) return `${base} 3연패`;
  if (unique.length === 2) {
    return isConsecutiveSeasons(unique) ? `${base} 2연패` : `${base} ×2`;
  }
  return base;
}

interface Top3AwardProfile {
  honors: DynastyTop3HonorBadge[];
  ballonSeasons: number[];
  mvpSeasons: number[];
  bootSeasons: number[];
  playmakerSeasons: number[];
  defenderSeasons: number[];
  gloveSeasons: number[];
  isDynastyBoot: boolean;
  isDynastyRating: boolean;
  isDynastyPlaymaker: boolean;
  isDynastyGlove: boolean;
  topClutchHighlight?: string;
}

function collectPlayerTop3AwardProfile(
  scored: DynastyScoredPlayer,
  context?: {
    dynastyAwards?: DynastyAwardsCollection;
    trophyCabinet?: readonly TrophyCabinetItem[];
  },
): Top3AwardProfile {
  const { record, score } = scored;
  const pid = record.playerId;
  const normPlayerName = normalizeHonorRecipientName(record.name);
  const rawPlayerName = record.name.trim().toLowerCase();

  const ballonSeasons: number[] = [];
  const mvpSeasons: number[] = [];
  const bootSeasons: number[] = [];
  const playmakerSeasons: number[] = [];
  const defenderSeasons: number[] = [];
  const gloveSeasons: number[] = [];

  for (const item of context?.trophyCabinet ?? []) {
    if (item.category !== 'individual' || !item.recipientName) continue;
    const rawRecip = item.recipientName.trim().toLowerCase();
    const normRecip = normalizeHonorRecipientName(item.recipientName);
    if (rawRecip !== rawPlayerName && normRecip !== normPlayerName) continue;

    switch (item.variant) {
      case 'ballon_dor':
        ballonSeasons.push(item.seasonNumber);
        break;
      case 'league_mvp':
        mvpSeasons.push(item.seasonNumber);
        break;
      case 'golden_boot':
        bootSeasons.push(item.seasonNumber);
        break;
      case 'playmaker':
        playmakerSeasons.push(item.seasonNumber);
        break;
      case 'best_defender':
        defenderSeasons.push(item.seasonNumber);
        break;
      case 'golden_glove':
        gloveSeasons.push(item.seasonNumber);
        break;
      default:
        break;
    }
  }

  const awards = context?.dynastyAwards;
  const isDynastyBoot = awards?.goldenBoot?.record.playerId === pid;
  const isDynastyRating = awards?.ratingKing?.record.playerId === pid;
  const isDynastyPlaymaker = awards?.playmakerKing?.record.playerId === pid;
  const isDynastyGlove = awards?.goldenGlove?.record.playerId === pid;
  const topClutchHighlight = record.clutchHighlights?.[0];

  const honors: DynastyTop3HonorBadge[] = [];

  if (ballonSeasons.length > 0) {
    honors.push({
      key: 'ballon_dor',
      iconKind: 'ballon_dor',
      label: formatRepeatAwardLabel('발롱도르', ballonSeasons),
      count: new Set(ballonSeasons).size,
      tone: 'gold',
    });
  }
  if (mvpSeasons.length > 0) {
    honors.push({
      key: 'league_mvp',
      iconKind: 'league_mvp',
      label: formatRepeatAwardLabel('리그 MVP', mvpSeasons),
      count: new Set(mvpSeasons).size,
      tone: 'gold',
    });
  }
  if (bootSeasons.length > 0) {
    honors.push({
      key: 'season_boot',
      iconKind: 'golden_boot',
      label: formatRepeatAwardLabel('득점왕', bootSeasons),
      count: new Set(bootSeasons).size,
      tone: 'gold',
    });
  } else if (isDynastyBoot) {
    honors.push({
      key: 'dynasty_boot',
      iconKind: 'golden_boot',
      label: '왕조 득점왕',
      count: 1,
      tone: 'gold',
    });
  }
  if (playmakerSeasons.length > 0) {
    honors.push({
      key: 'season_playmaker',
      iconKind: 'playmaker_king',
      label: formatRepeatAwardLabel('도움왕', playmakerSeasons),
      count: new Set(playmakerSeasons).size,
      tone: 'sky',
    });
  } else if (isDynastyPlaymaker) {
    honors.push({
      key: 'dynasty_playmaker',
      iconKind: 'playmaker_king',
      label: '왕조 도움왕',
      count: 1,
      tone: 'sky',
    });
  }
  if (defenderSeasons.length > 0) {
    honors.push({
      key: 'best_defender',
      iconKind: 'best_defender',
      label: formatRepeatAwardLabel('올해의 수비수', defenderSeasons),
      count: new Set(defenderSeasons).size,
      tone: 'sky',
    });
  }
  if (gloveSeasons.length > 0) {
    honors.push({
      key: 'season_glove',
      iconKind: 'golden_glove',
      label: formatRepeatAwardLabel('골든 글러브', gloveSeasons),
      count: new Set(gloveSeasons).size,
      tone: 'emerald',
    });
  } else if (isDynastyGlove) {
    honors.push({
      key: 'dynasty_glove',
      iconKind: 'golden_glove',
      label: '왕조 골든 글러브',
      count: 1,
      tone: 'emerald',
    });
  }
  if (isDynastyRating) {
    honors.push({
      key: 'dynasty_rating',
      iconKind: 'rating_king',
      label: '왕조 최고 평점',
      count: 1,
      tone: 'gold',
    });
  }
  if (
    topClutchHighlight &&
    (score.clutchBonus >= 5 || (record.clutchPoints ?? 0) >= 10)
  ) {
    honors.push({
      key: 'clutch_flame',
      iconKind: 'clutch_flame',
      label: topClutchHighlight.includes('결승')
        ? '결승의 사나이'
        : topClutchHighlight.includes('역전')
          ? '역전 클러치'
          : '빅매치 해결사',
      count: 1,
      tone: 'crimson',
    });
  }

  return {
    honors: honors.slice(0, 4),
    ballonSeasons,
    mvpSeasons,
    bootSeasons,
    playmakerSeasons,
    defenderSeasons,
    gloveSeasons,
    isDynastyBoot,
    isDynastyRating,
    isDynastyPlaymaker,
    isDynastyGlove,
    topClutchHighlight,
  };
}

function pickVariant(seedStr: string, variants: readonly string[]): string {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return variants[hash % variants.length] ?? variants[0];
}

function buildTop3HeadlineReason(
  scored: DynastyScoredPlayer,
  rank: 1 | 2 | 3,
  profile: Top3AwardProfile,
  usedArchetypes: Set<string>,
): string {
  const { record, score } = scored;
  const ratingStr = record.avgRating.toFixed(2);
  const seed = `${record.playerId}:${rank}:${record.apps}:${record.goals}:${record.assists}`;
  const ballonCount = new Set(profile.ballonSeasons).size;
  const bootCount = new Set(profile.bootSeasons).size;
  const mvpCount = new Set(profile.mvpSeasons).size;
  const playmakerCount = new Set(profile.playmakerSeasons).size;
  const seasonsLen = Math.max(1, record.seasonsPresent.length);

  const candidates: Array<{ archetype: string; text: string }> = [];

  // 1) 성골 유스 + 발롱도르 (최고의 로망 서사)
  if (record.isHomegrownYouth && ballonCount > 0) {
    candidates.push({
      archetype: 'homegrown_ballon',
      text: pickVariant(seed, [
        `어린 시절 OVR ${record.initialOvr}의 유스로 첫 발을 떼어, 마침내 발롱도르를 품에 안고 왕조의 역사를 새로 쓴 구단 최고의 성골 전설.`,
        `아카데미 훈련장에서부터 함께 자라 ${record.apps}경기의 땀방울 끝에 발롱도르까지 거머쥔, 구단이 영원히 노래할 살아있는 성골 신화.`,
      ]),
    });
  }

  // 2) 발롱도르 다관왕 / 수상자
  if (ballonCount >= 2) {
    const ballonTitle = formatRepeatAwardLabel('발롱도르', profile.ballonSeasons);
    candidates.push({
      archetype: 'ballon_multi',
      text: pickVariant(seed, [
        `${ballonTitle}에 빛나는 통산 ${record.goals}골 ${record.assists}도움 — 이 시대의 축구 그 자체를 지배하며 황금기를 연 왕조의 절대 황제.`,
        `세계 정상의 왕좌를 ${ballonCount}번이나 지켜낸 불세출의 에이스, 이름 하나만으로 상대 수비진을 얼어붙게 만든 시대의 지배자.`,
      ]),
    });
  } else if (ballonCount === 1) {
    candidates.push({
      archetype: 'ballon_single',
      text: pickVariant(seed, [
        `왕조의 정점에서 발롱도르를 들어 올리며 ${record.goals}골 ${record.assists}도움·평점 ${josa(ratingStr, '으로/로')} 유럽 전역을 평정한 황금빛 아이콘.`,
        `매 시즌 결정적인 무대마다 클래스를 증명하며 마침내 발롱도르까지 거머쥔, 이 왕조를 상징하는 대체 불가의 슈퍼스타.`,
      ]),
    });
  }

  // 3) 빅매치 결승 / UCL 역전 클러치 해결사
  if (
    profile.topClutchHighlight &&
    (score.clutchBonus >= 5 || (record.clutchPoints ?? 0) >= 10)
  ) {
    candidates.push({
      archetype: 'clutch_hero',
      text: pickVariant(seed, [
        `가장 큰 무대일수록 더 차갑게 빛났다 — ${josa(profile.topClutchHighlight, '으로/로')} 왕조의 운명을 뒤집어놓은 빅매치의 절대 해결사.`,
        `벼랑 끝 승부처에서 ${josa(profile.topClutchHighlight, '을/를')} 터뜨리며 팬들의 심장을 멎게 만든 강심장, 평생 회자될 큰 경기의 사나이.`,
      ]),
    });
  }

  // 4) 득점왕 연패 / 90골+ 골 폭격기
  if (bootCount >= 3) {
    candidates.push({
      archetype: 'boot_threepeat',
      text: pickVariant(seed, [
        `득점왕 3연패에 빛나는 통산 ${record.goals}골의 괴물 폭격기 — 골문 앞에서는 자비조차 허용하지 않은 왕조 최강의 포식자.`,
        `세 시즌 연속 득점왕을 독식하며 ${record.goals}번이나 골망을 흔든 파괴자, 왕조의 모든 우승은 그의 발끝에서 완성됐다.`,
      ]),
    });
  } else if (bootCount >= 2 || record.goals >= 90 || (profile.isDynastyBoot && record.goals >= 65)) {
    const bootPhrase =
      bootCount >= 2
        ? formatRepeatAwardLabel('득점왕', profile.bootSeasons)
        : `통산 ${record.goals}골`;
    candidates.push({
      archetype: 'goal_monster',
      text: pickVariant(seed, [
        `${josa(bootPhrase, '으로/로')} 상대 골문을 폭격하며 ${record.apps}경기 동안 쉼 없이 골망을 찢어놓은, 상대에겐 재앙이었던 왕조의 득점 기계.`,
        `${record.goals}골 ${record.assists}도움·평점 ${ratingStr}의 압도적 결정력으로 매 시즌 승점을 쓸어 담은, 왕조 최전방의 무자비한 사냥꾼.`,
      ]),
    });
  }

  // 5) 성골 유스 폭풍 성장
  if (record.isHomegrownYouth && record.ovrGrowth >= 4) {
    candidates.push({
      archetype: 'homegrown_rise',
      text: pickVariant(seed, [
        `유스 시절 OVR ${record.initialOvr}에서 OVR ${record.finalOvr}까지 폭풍 성장, ${record.apps}경기 내내 구단의 자부심을 온몸으로 증명한 성골 에이스.`,
        `어릴 때부터 감독과 호흡을 맞추며 ${record.goals}골 ${record.assists}도움을 새긴, 어떤 이적료로도 살 수 없는 우리 구단의 심장.`,
      ]),
    });
  }

  // 6) 언더독 반란 / 폭풍 성장
  if (score.growthBadge && record.ovrGrowth >= 4) {
    candidates.push({
      archetype: 'underdog_growth',
      text: pickVariant(seed, [
        `OVR ${record.initialOvr}의 숨은 원석에서 OVR ${record.finalOvr}의 특급 주역으로 대반전, ${record.apps}경기 내내 편견을 실력으로 박살 낸 언더독 신화.`,
        `누구도 주목하지 않던 OVR ${record.initialOvr} 출발에서 +${record.ovrGrowth} 폭풍 성장을 이뤄내며 왕조의 핵심 기둥으로 우뚝 선 기적의 주인공.`,
      ]),
    });
  }

  // 7) 도움왕 / 50도움+ 천재 플레이메이커
  if (
    playmakerCount >= 1 ||
    (profile.isDynastyPlaymaker && record.assists >= 35) ||
    record.assists >= 50
  ) {
    const pmTitle =
      playmakerCount >= 2
        ? `${josa(formatRepeatAwardLabel('도움왕', profile.playmakerSeasons), '와/과')} `
        : playmakerCount === 1
          ? '도움왕 타이틀과 '
          : '';
    candidates.push({
      archetype: 'playmaker_maestro',
      text: pickVariant(seed, [
        `${pmTitle}통산 ${record.assists}개의 킬패스로 그라운드를 설계한 천재 마에스트로, 동료의 발끝에 우승 트로피를 배달한 왕조의 두뇌.`,
        `${record.goals}골 ${record.assists}도움·평점 ${josa(ratingStr, '으로/로')} 공격의 모든 길을 열어젖히며 팀의 축구를 예술로 승화시킨 지휘자.`,
      ]),
    });
  }

  // 8) 리그 MVP 수상자
  if (mvpCount >= 1) {
    const mvpTitle = formatRepeatAwardLabel('리그 MVP', profile.mvpSeasons);
    candidates.push({
      archetype: 'league_mvp_ruler',
      text: pickVariant(seed, [
        `${mvpTitle}에 빛나는 압도적 클래스를 ${record.apps}경기 평점 ${josa(ratingStr, '으로/로')} 증명하며 매 라운드 경기의 차원을 바꾼 지배자.`,
        `리그 최고의 선수에게 주어지는 ${josa(mvpTitle, '을/를')} 품고 ${record.goals}골 ${record.assists}도움으로 왕조의 격을 한 단계 끌어올린 핵심 에이스.`,
      ]),
    });
  }

  // 9) 철벽 수비수 / 골키퍼
  if (record.position === 'GK') {
    candidates.push({
      archetype: 'gk_guardian',
      text: pickVariant(seed, [
        `통산 ${record.cleanSheets}번의 무실점과 눈부신 슈퍼세이브로 위기마다 팀을 구해낸 최후의 보루, 골문을 지키는 것만으로 우승을 부른 수호신.`,
        `${record.apps}경기 평점 ${ratingStr}·${record.cleanSheets}클린시트로 상대 공격수들에게 절망을 안긴, 왕조 최후방을 잠근 철벽 골키퍼.`,
      ]),
    });
  } else if (record.position === 'DF') {
    candidates.push({
      archetype: 'df_fortress',
      text: pickVariant(seed, [
        `${record.cleanSheets}번의 무실점과 평점 ${josa(ratingStr, '으로/로')} 상대 에이스를 통째로 지워버린 수비의 사령관, 왕조 우승을 떠받친 철의 방패.`,
        `${record.apps}경기 ${record.cleanSheets}클린시트에 ${record.goals}골 ${record.assists}도움까지 더해 공수 양면에서 상대를 압도한 완벽한 수비 지휘관.`,
      ]),
    });
  }

  // 10) 2시즌 합류 파괴적 임팩트
  if (seasonsLen <= 2 && (record.goals >= 50 || record.avgRating >= 7.7)) {
    candidates.push({
      archetype: 'short_stint_impact',
      text: pickVariant(seed, [
        `단 ${seasonsLen}시즌 만에 ${record.apps}경기 ${record.goals}골 ${record.assists}도움·평점 ${ratingStr} — 합류와 동시에 팀의 체급을 바꾼 파괴적 임팩트.`,
        `늦게 합류했어도 존재감만큼은 3년 그 이상, ${record.apps}경기 동안 폭풍 같은 활약으로 왕조의 마지막 퍼즐을 완성한 특급 승부사.`,
      ]),
    });
  }

  // 11) 왕조 최고 평점자
  if (profile.isDynastyRating && record.avgRating >= 7.6) {
    candidates.push({
      archetype: 'rating_perfectionist',
      text: pickVariant(seed, [
        `3시즌 통산 평점 ${ratingStr}이라는 경이로운 기복 제로의 완성도 — 매 경기 팀의 기준점을 끌어올린 왕조 최고의 퍼포머.`,
        `${record.apps}경기 평균 평점 ${josa(ratingStr, '으로/로')} 흔들림 없는 지배력을 과시하며 왕조의 전성기를 견인한 완벽주의 에이스.`,
      ]),
    });
  }

  // 12) 3시즌 원클럽맨 프랜차이즈 스타
  if (score.isStrictFranchise) {
    candidates.push({
      archetype: 'franchise_soul',
      text: pickVariant(seed, [
        `왕조의 첫 휘슬부터 마지막 트로피 세리머니까지 ${record.apps}경기를 묵묵히 지킨 원클럽맨, 평점 ${josa(ratingStr, '으로/로')} 시대를 관통한 구단의 영혼.`,
        `3시즌 단 한 번의 흔들림도 없이 ${record.apps}경기 ${record.goals}골 ${record.assists}도움을 바치며 황금기를 온몸으로 써 내려간 프랜차이즈 레전드.`,
      ]),
    });
  }

  // 13) 포지션·순위별 폴백
  const fallbackPool =
    rank === 1
      ? [
          `${record.apps}경기 ${record.goals}골 ${record.assists}도움·평점 ${ratingStr} — 화려함과 꾸준함을 모두 쥐고 3시즌 왕조의 정점에 선 절대적 MVP.`,
        ]
      : rank === 2
        ? [
            `${record.apps}경기 ${record.goals}골 ${record.assists}도움·평점 ${ratingStr}, 팀이 흔들릴 때마다 가장 먼저 해답을 꺼내 보인 왕조의 핵심 기둥.`,
          ]
        : [
            `${record.apps}경기 ${record.goals}골 ${record.assists}도움·평점 ${ratingStr}, 빛나는 순간마다 어김없이 이름을 새긴 왕조 승부처의 주역.`,
          ];
  candidates.push({
    archetype: `fallback_${rank}`,
    text: pickVariant(seed, fallbackPool),
  });

  // Pick the highest-priority archetype not already used by a higher podium rank (keeps 1st/2nd/3rd diverse!)
  const fresh = candidates.find((c) => !usedArchetypes.has(c.archetype));
  const selected = fresh ?? candidates[0];
  usedArchetypes.add(selected.archetype);
  return selected.text;
}

function compareScoredPlayers(a: DynastyScoredPlayer, b: DynastyScoredPlayer): number {
  if (Math.abs(b.score.finalScore - a.score.finalScore) > 0.001) {
    return b.score.finalScore - a.score.finalScore;
  }
  if (b.record.apps !== a.record.apps) return b.record.apps - a.record.apps;
  if (Math.abs(b.record.avgRating - a.record.avgRating) > 0.001) {
    return b.record.avgRating - a.record.avgRating;
  }
  const prodA = a.record.goals + a.record.assists + a.record.cleanSheets;
  const prodB = b.record.goals + b.record.assists + b.record.cleanSheets;
  if (prodB !== prodA) return prodB - prodA;
  return a.record.playerId.localeCompare(b.record.playerId);
}

export function selectDynastyTop3(
  entries: readonly DynastyScoredPlayer[],
  context?: {
    dynastyAwards?: DynastyAwardsCollection;
    trophyCabinet?: readonly TrophyCabinetItem[];
  },
): DynastyTop3Entry[] {
  const active = entries.filter((e) => e.record.apps > 0);
  if (active.length === 0) return [];

  const chosen: DynastyScoredPlayer[] = [];
  const usedIds = new Set<string>();

  const tiers = [DYNASTY_TOP3_MIN_APPS, 20, 1];
  for (const minApps of tiers) {
    if (chosen.length >= 3) break;
    const candidates = active
      .filter((e) => !usedIds.has(e.record.playerId) && e.record.apps >= minApps)
      .sort(compareScoredPlayers);
    for (const c of candidates) {
      if (chosen.length >= 3) break;
      chosen.push(c);
      usedIds.add(c.record.playerId);
    }
  }

  const usedArchetypes = new Set<string>();
  return chosen.map((item, idx) => {
    const rank = (idx + 1) as 1 | 2 | 3;
    const profile = collectPlayerTop3AwardProfile(item, context);
    return {
      ...item,
      rank,
      honors: profile.honors,
      headlineReason: buildTop3HeadlineReason(item, rank, profile, usedArchetypes),
    };
  });
}

export function selectDynastyAwards(
  entries: readonly DynastyScoredPlayer[],
): DynastyAwardsCollection {
  const active = entries.filter((e) => e.record.apps > 0);
  if (active.length === 0) {
    return {
      goldenBoot: null,
      ratingKing: null,
      playmakerKing: null,
      goldenGlove: null,
    };
  }

  // 1. 3년 최다 득점 (Golden Boot)
  const bootCandidate =
    [...active].sort((a, b) => {
      if (b.record.goals !== a.record.goals) return b.record.goals - a.record.goals;
      const rateA = a.record.apps > 0 ? a.record.goals / a.record.apps : 0;
      const rateB = b.record.apps > 0 ? b.record.goals / b.record.apps : 0;
      if (Math.abs(rateB - rateA) > 0.0001) return rateB - rateA;
      if (a.record.apps !== b.record.apps) return a.record.apps - b.record.apps;
      return b.record.avgRating - a.record.avgRating;
    })[0] ?? null;

  // 2. 3년 최고 평점 (Rating King — strictly 50+ apps, safe fallback only if 0 qualify)
  const qualified50 = active.filter(
    (e) =>
      e.record.apps >= DYNASTY_RATING_KING_MIN_APPS &&
      e.record.ratedApps >= DYNASTY_RATING_KING_MIN_APPS,
  );
  const qualified30 = active.filter(
    (e) => e.record.apps >= DYNASTY_RATING_KING_FALLBACK_MIN_APPS,
  );
  const ratingPool =
    qualified50.length > 0
      ? qualified50
      : qualified30.length > 0
        ? qualified30
        : active;
  const ratingQualificationLabel =
    qualified50.length > 0
      ? '50경기+ 기준'
      : qualified30.length > 0
        ? '30경기+ 기준 (50경기 미만 폴백)'
        : '출전 기준 완화';
  const ratingCandidate =
    [...ratingPool].sort((a, b) => {
      if (Math.abs(b.record.avgRating - a.record.avgRating) > 0.0001) {
        return b.record.avgRating - a.record.avgRating;
      }
      if (b.record.apps !== a.record.apps) return b.record.apps - a.record.apps;
      return b.score.finalScore - a.score.finalScore;
    })[0] ?? null;

  // 3. 3년 최다 어시스트 (Playmaker King)
  const playmakerCandidate =
    [...active].sort((a, b) => {
      if (b.record.assists !== a.record.assists) {
        return b.record.assists - a.record.assists;
      }
      const rateA = a.record.apps > 0 ? a.record.assists / a.record.apps : 0;
      const rateB = b.record.apps > 0 ? b.record.assists / b.record.apps : 0;
      if (Math.abs(rateB - rateA) > 0.0001) return rateB - rateA;
      if (a.record.apps !== b.record.apps) return a.record.apps - b.record.apps;
      return b.record.avgRating - a.record.avgRating;
    })[0] ?? null;

  // 4. 3년 최다 클린시트 (Golden Glove — GK prioritized with appearance guard)
  const gk25 = active.filter(
    (e) => e.record.position === 'GK' && e.record.apps >= DYNASTY_BEST_XI_MIN_APPS,
  );
  const gkAny = active.filter((e) => e.record.position === 'GK');
  const df25 = active.filter(
    (e) => e.record.position === 'DF' && e.record.apps >= DYNASTY_BEST_XI_MIN_APPS,
  );
  const glovePool =
    gk25.length > 0
      ? gk25
      : gkAny.length > 0
        ? gkAny
        : df25.length > 0
          ? df25
          : active;
  const gloveQualificationLabel =
    gk25.length > 0
      ? 'GK 25경기+ 기준'
      : gkAny.length > 0
        ? 'GK 포지션 우선'
        : '수비 클린시트 폴백';
  const gloveCandidate =
    [...glovePool].sort((a, b) => {
      if (b.record.cleanSheets !== a.record.cleanSheets) {
        return b.record.cleanSheets - a.record.cleanSheets;
      }
      const rateA = a.record.apps > 0 ? a.record.cleanSheets / a.record.apps : 0;
      const rateB = b.record.apps > 0 ? b.record.cleanSheets / b.record.apps : 0;
      if (Math.abs(rateB - rateA) > 0.0001) return rateB - rateA;
      if (b.record.apps !== a.record.apps) return b.record.apps - a.record.apps;
      return b.record.avgRating - a.record.avgRating;
    })[0] ?? null;

  return {
    goldenBoot: bootCandidate
      ? {
          awardKey: 'golden_boot',
          title: '3년 최다 득점',
          subtitle: 'Golden Boot',
          qualificationLabel: '공식전 누적 득점',
          record: bootCandidate.record,
          primaryMetricLabel: '누적 득점',
          primaryMetricValue: `${bootCandidate.record.goals}골`,
          secondarySummary: `${bootCandidate.record.apps}경기 · ${bootCandidate.record.assists}도움 · ★${bootCandidate.record.avgRating.toFixed(2)}`,
        }
      : null,
    ratingKing: ratingCandidate
      ? {
          awardKey: 'rating_king',
          title: '3년 최고 평점',
          subtitle: 'Dynasty Rating King',
          qualificationLabel: ratingQualificationLabel,
          record: ratingCandidate.record,
          primaryMetricLabel: '평균 평점',
          primaryMetricValue: `★${ratingCandidate.record.avgRating.toFixed(2)}`,
          secondarySummary: `${ratingCandidate.record.apps}경기 · ${ratingCandidate.record.goals}골 ${ratingCandidate.record.assists}도움`,
        }
      : null,
    playmakerKing: playmakerCandidate
      ? {
          awardKey: 'playmaker_king',
          title: '3년 최다 어시스트',
          subtitle: 'Playmaker King',
          qualificationLabel: '공식전 누적 도움',
          record: playmakerCandidate.record,
          primaryMetricLabel: '누적 도움',
          primaryMetricValue: `${playmakerCandidate.record.assists}도움`,
          secondarySummary: `${playmakerCandidate.record.apps}경기 · ${playmakerCandidate.record.goals}골 · ★${playmakerCandidate.record.avgRating.toFixed(2)}`,
        }
      : null,
    goldenGlove: gloveCandidate
      ? {
          awardKey: 'golden_glove',
          title: '3년 최다 클린시트',
          subtitle: 'Golden Glove',
          qualificationLabel: gloveQualificationLabel,
          record: gloveCandidate.record,
          primaryMetricLabel: '무실점 경기',
          primaryMetricValue: `${gloveCandidate.record.cleanSheets}CS`,
          secondarySummary: `${gloveCandidate.record.apps}경기 · ★${gloveCandidate.record.avgRating.toFixed(2)}`,
        }
      : null,
  };
}

export function selectDynastyFranchiseStars(
  entries: readonly DynastyScoredPlayer[],
): DynastyScoredPlayer[] {
  const strictAll = entries
    .filter((e) => e.record.apps > 0 && isStrictFranchiseStar(e.record))
    .sort((a, b) => {
      if (b.record.apps !== a.record.apps) return b.record.apps - a.record.apps;
      return compareScoredPlayers(a, b);
    });
  if (strictAll.length === 0) return [];
  const coreOnly = strictAll.filter((e) => e.record.apps >= DYNASTY_FRANCHISE_MIN_APPS);
  if (coreOnly.length >= 3 || (strictAll.length > 5 && coreOnly.length > 0)) {
    return coreOnly;
  }
  return strictAll;
}

export interface DynastyBestXiOptions {
  preferredFormation?: FormationId;
  seasonSnapshots?: readonly DynastySeasonSnapshot[];
  formationUsage?: Partial<Record<FormationId, number>>;
  managerTraitId?: ManagerTraitId | null;
  trophyCabinet?: readonly TrophyCabinetItem[];
}

function isWingFlankCrossPair(a: SubPosition, b: SubPosition): boolean {
  const rightFlank =
    (a === 'RB' || a === 'RWB') && (b === 'RM' || b === 'RW');
  const rightFlankRev =
    (b === 'RB' || b === 'RWB') && (a === 'RM' || a === 'RW');
  const leftFlank =
    (a === 'LB' || a === 'LWB') && (b === 'LM' || b === 'LW');
  const leftFlankRev =
    (b === 'LB' || b === 'LWB') && (a === 'LM' || a === 'LW');
  return rightFlank || rightFlankRev || leftFlank || leftFlankRev;
}

/**
 * Pure, idempotent enrichment for already-persisted ledgers when rendered in Hall of Fame:
 * - Backfills missing `positionApps` from `seasonSnapshots` & `finalStarters` so Best XI honors
 *   where each player was actually deployed (e.g. Hakimi at RW under Total Football).
 * - Heals `initialOvr` if `finalSquad` / `seasonSnapshots` / `catalog` proves a strictly lower
 *   starting OVR (e.g. homegrown youth `academyInitialOvr` or S1 catalog opening OVR).
 * - Heals zeroed-out prior seasons (e.g. Season 1 wiped to 0 apps/goals/assists + age +1 by the
 *   pre-v12.11.2 S1->S2 offseason reload bug) on ALREADY-COMPLETED archived dynasties directly
 *   from `seasonSnapshots` (and `dynastyBestXi` when available), plus restores any snapshot player
 *   who departed after S1 and was dropped from the ledger.
 */
export function enrichDynastyLedgerForDisplay(params: {
  ledger: Record<string, DynastyPlayerCareerRecord>;
  seasonSnapshots?: readonly DynastySeasonSnapshot[];
  dynastyBestXi?: readonly DynastyBestXiSlot[];
  finalStarters?: readonly (Player | null)[];
  finalBench?: readonly (Player | null)[];
  finalFormation?: FormationId;
}): Record<string, DynastyPlayerCareerRecord> {
  const {
    ledger,
    seasonSnapshots = [],
    dynastyBestXi = [],
    finalStarters = [],
    finalBench = [],
    finalFormation,
  } = params;

  const snapPosApps = new Map<string, Partial<Record<SubPosition, number>>>();
  const snapAcademyInitial = new Map<string, number>();
  const snapAwakeningS1Orig = new Map<string, number>();
  const snapMetaByPlayer = new Map<
    string,
    Map<
      DynastySeasonNumber,
      { sp: GlobalSquadSnapshotPlayer; role: 'starter' | 'bench'; seasonPlayed: number }
    >
  >();
  for (const snap of seasonSnapshots) {
    const seasonPlayed = Math.max(
      1,
      snap.allCompRecord?.played ??
        Math.round((snap.leagueTotalRounds || 38) * 1.2),
    );

    const snapForm =
      snap.formation && snap.formation in FORMATIONS ? snap.formation : undefined;
    const snapSlots = snapForm ? FORMATIONS[snapForm].slots : undefined;

    (snap.startersSnapshot ?? []).forEach((sp, idx) => {
      let byS = snapMetaByPlayer.get(sp.id);
      if (!byS) {
        byS = new Map();
        snapMetaByPlayer.set(sp.id, byS);
      }
      byS.set(snap.seasonNumber, { sp, role: 'starter', seasonPlayed });

      const slotSub = snapSlots?.[idx]?.subPosition;
      if (slotSub) {
        const rec = snapPosApps.get(sp.id) ?? {};
        const weight =
          typeof sp.apps === 'number' && sp.apps > 0
            ? sp.apps
            : Math.round(seasonPlayed * 0.85);
        rec[slotSub] = (rec[slotSub] ?? 0) + weight;
        snapPosApps.set(sp.id, rec);
      }
      if (typeof sp.academyInitialOvr === 'number' && sp.academyInitialOvr >= 40) {
        const prev = snapAcademyInitial.get(sp.id);
        snapAcademyInitial.set(
          sp.id,
          prev ? Math.min(prev, Math.round(sp.academyInitialOvr)) : Math.round(sp.academyInitialOvr),
        );
      }
      if (
        snap.seasonNumber === 1 &&
        sp.awakening &&
        typeof sp.awakening.originalOvr === 'number' &&
        sp.awakening.originalOvr >= 40
      ) {
        const prev = snapAwakeningS1Orig.get(sp.id);
        snapAwakeningS1Orig.set(
          sp.id,
          prev
            ? Math.min(prev, Math.round(sp.awakening.originalOvr))
            : Math.round(sp.awakening.originalOvr),
        );
      }
    });
    for (const sp of snap.benchSnapshot ?? []) {
      let byS = snapMetaByPlayer.get(sp.id);
      if (!byS) {
        byS = new Map();
        snapMetaByPlayer.set(sp.id, byS);
      }
      if (!byS.has(snap.seasonNumber)) {
        byS.set(snap.seasonNumber, { sp, role: 'bench', seasonPlayed });
      }
      if (typeof sp.academyInitialOvr === 'number' && sp.academyInitialOvr >= 40) {
        const prev = snapAcademyInitial.get(sp.id);
        snapAcademyInitial.set(
          sp.id,
          prev ? Math.min(prev, Math.round(sp.academyInitialOvr)) : Math.round(sp.academyInitialOvr),
        );
      }
    }
  }

  const bestXiByPlayer = new Map<string, DynastyBestXiSlot>();
  for (const slot of dynastyBestXi) {
    if (slot?.stats?.playerId) {
      bestXiByPlayer.set(slot.stats.playerId, slot);
    }
  }

  if (finalFormation && finalFormation in FORMATIONS) {
    const slots = FORMATIONS[finalFormation].slots;
    finalStarters.forEach((p, idx) => {
      if (!p) return;
      const slotSub = slots[idx]?.subPosition;
      if (slotSub && !snapPosApps.has(p.id)) {
        snapPosApps.set(p.id, { [slotSub]: 30 });
      }
    });
  }

  const finalPlayerMap = new Map<string, Player>();
  for (const p of [...finalStarters, ...finalBench]) {
    if (p) finalPlayerMap.set(p.id, p);
  }

  let changed = false;
  const next: Record<string, DynastyPlayerCareerRecord> = { ...ledger };

  for (const [pid, rec] of Object.entries(ledger)) {
    const finalP = finalPlayerMap.get(pid);
    const catalog = PLAYER_BY_ID_MAP.get(pid);
    const snapMap = snapMetaByPlayer.get(pid);
    const hasPosApps =
      Boolean(rec.positionApps) &&
      Object.values(rec.positionApps ?? {}).some((v) => (v ?? 0) > 0);
    const inferredPos = !hasPosApps ? snapPosApps.get(pid) : undefined;

    const mergedSeasonsSet = new Set<DynastySeasonNumber>(rec.seasonsPresent);
    if (snapMap) {
      for (const sNum of snapMap.keys()) {
        mergedSeasonsSet.add(sNum);
      }
    }
    const mergedSeasonsPresent = Array.from(mergedSeasonsSet).sort((a, b) => a - b);
    const resolvedJoinedSeason: DynastySeasonNumber =
      mergedSeasonsPresent[0] ?? rec.joinedSeason;

    let repairedInitOvr = rec.initialOvr;
    if (rec.isHomegrownYouth) {
      if (
        typeof finalP?.academyInitialOvr === 'number' &&
        finalP.academyInitialOvr >= 40
      ) {
        repairedInitOvr = Math.min(
          repairedInitOvr,
          Math.round(finalP.academyInitialOvr),
        );
      }
      const snapAcad = snapAcademyInitial.get(pid);
      if (snapAcad !== undefined) {
        repairedInitOvr = Math.min(repairedInitOvr, snapAcad);
      }
    }
    if (
      resolvedJoinedSeason === 1 &&
      !rec.isHomegrownYouth &&
      !finalP?.isGenerated &&
      typeof catalog?.ovr === 'number' &&
      catalog.ovr >= 40 &&
      catalog.ovr < repairedInitOvr
    ) {
      repairedInitOvr = Math.round(catalog.ovr);
    }
    const s1AwkOrig = snapAwakeningS1Orig.get(pid);
    if (
      resolvedJoinedSeason === 1 &&
      s1AwkOrig !== undefined &&
      s1AwkOrig < repairedInitOvr
    ) {
      repairedInitOvr = s1AwkOrig;
    }

    // Check if any season in `seasonSnapshots` was wiped to 0 in the saved ledger
    // (e.g. pre-v12.11.2 S1->S2 offseason reload wiped `bySeason[1]` to 0 apps/goals/assists).
    let repairedAnySeason = false;
    const nextBySeason: Partial<
      Record<DynastySeasonNumber, DynastyPlayerSeasonBreakdown>
    > = { ...rec.bySeason };

    if (snapMap && snapMap.size > 0) {
      const zeroActiveSeasons: DynastySeasonNumber[] = [];
      let nonZeroApps = 0;
      let nonZeroStarts = 0;
      let nonZeroCs = 0;
      let nonZeroMom = 0;
      let starterRatioSum = 0;
      let starterRatioCount = 0;

      for (const sNum of mergedSeasonsPresent) {
        const sb = rec.bySeason[sNum];
        const snapEntry = snapMap.get(sNum);
        const isZeroSeason =
          !sb ||
          (sb.apps === 0 &&
            sb.goals === 0 &&
            sb.assists === 0 &&
            sb.ratedApps === 0);
        if (!isZeroSeason && sb) {
          nonZeroApps += sb.apps;
          nonZeroStarts += sb.starts;
          nonZeroCs += sb.cleanSheets;
          nonZeroMom += sb.motm;
          if (snapEntry?.role === 'starter') {
            const denom = Math.max(1, snapEntry.seasonPlayed);
            starterRatioSum += Math.min(1, sb.apps / denom);
            starterRatioCount += 1;
          }
        } else if (snapEntry) {
          const sp = snapEntry.sp;
          const playedInSnap =
            (sp.apps ?? 0) > 0 ||
            (typeof sp.avgRating === 'number' && sp.avgRating > 0) ||
            (sp.goals ?? 0) > 0 ||
            (sp.assists ?? 0) > 0 ||
            (sp.cleanSheets ?? 0) > 0;
          if (playedInSnap) {
            zeroActiveSeasons.push(sNum);
          } else if (
            sb &&
            sb.apps === 0 &&
            typeof sp.ovr === 'number' &&
            sp.ovr > 0 &&
            sp.ovr < sb.ovrEnd
          ) {
            // Even for a 0-minute S1 backup, repair S1 ovrEnd if overwritten by S2's OVR
            nextBySeason[sNum] = {
              ...sb,
              ovrStart:
                sNum === resolvedJoinedSeason
                  ? Math.min(sb.ovrStart, repairedInitOvr, sp.ovr)
                  : sb.ovrStart,
              ovrEnd: Math.round(sp.ovr),
            };
            repairedAnySeason = true;
          }
        }
      }

      if (zeroActiveSeasons.length > 0) {
        const xiStats = bestXiByPlayer.get(pid)?.stats;
        const canUseXiDelta =
          zeroActiveSeasons.length === 1 &&
          Boolean(xiStats && xiStats.appearances > nonZeroApps);
        const avgStarterRatio =
          starterRatioCount > 0
            ? Math.max(0.78, Math.min(1, starterRatioSum / starterRatioCount))
            : 0.9;

        for (const sNum of zeroActiveSeasons) {
          const snapEntry = snapMap.get(sNum)!;
          const { sp, role, seasonPlayed } = snapEntry;
          const sGoals = Math.max(0, Math.round(sp.goals ?? 0));
          const sAssists = Math.max(0, Math.round(sp.assists ?? 0));

          const exactApps =
            typeof sp.apps === 'number' && sp.apps > 0
              ? Math.round(sp.apps)
              : null;
          const xiAppsDelta =
            canUseXiDelta && xiStats
              ? Math.max(1, Math.min(seasonPlayed, xiStats.appearances - nonZeroApps))
              : null;
          const inferredApps =
            exactApps ??
            xiAppsDelta ??
            (role === 'starter'
              ? Math.max(1, Math.min(seasonPlayed, Math.round(seasonPlayed * avgStarterRatio)))
              : Math.max(
                  1,
                  Math.min(
                    seasonPlayed,
                    Math.max(Math.round(seasonPlayed * 0.3), sGoals + sAssists + 4),
                  ),
                ));

          const xiStartsDelta =
            canUseXiDelta && xiStats && xiStats.starts > nonZeroStarts
              ? Math.min(inferredApps, xiStats.starts - nonZeroStarts)
              : null;
          const inferredStarts =
            typeof sp.starts === 'number' && sp.starts >= 0
              ? Math.min(inferredApps, Math.round(sp.starts))
              : xiStartsDelta ??
                (role === 'starter'
                  ? inferredApps
                  : Math.min(inferredApps, Math.round(inferredApps * 0.35)));

          const sCs =
            typeof sp.cleanSheets === 'number'
              ? Math.max(0, Math.round(sp.cleanSheets))
              : canUseXiDelta && xiStats && xiStats.cleanSheets > nonZeroCs
                ? xiStats.cleanSheets - nonZeroCs
                : 0;
          const sMom =
            typeof sp.motm === 'number'
              ? Math.max(0, Math.round(sp.motm))
              : canUseXiDelta && xiStats && xiStats.momCount > nonZeroMom
                ? xiStats.momCount - nonZeroMom
                : 0;

          const sAvg =
            typeof sp.avgRating === 'number' && sp.avgRating > 0
              ? round2(sp.avgRating)
              : 6.8;
          const sRatingSum = round2(sAvg * inferredApps);

          const prevSeasonNum = (sNum - 1) as DynastySeasonNumber;
          const prevSeasonEndOvr =
            sNum > 1 ? nextBySeason[prevSeasonNum]?.ovrEnd : undefined;
          const sOvrEnd =
            typeof sp.ovr === 'number' && sp.ovr > 0
              ? Math.round(sp.ovr)
              : (nextBySeason[sNum]?.ovrEnd ?? rec.finalOvr);
          const sOvrStart =
            sNum === resolvedJoinedSeason
              ? Math.min(repairedInitOvr, sOvrEnd)
              : Math.round(sp.seasonStartOvr ?? prevSeasonEndOvr ?? sOvrEnd);

          nextBySeason[sNum] = {
            season: sNum,
            apps: inferredApps,
            starts: inferredStarts,
            goals: sGoals,
            assists: sAssists,
            cleanSheets: sCs,
            ratingSum: sRatingSum,
            ratedApps: inferredApps,
            avgRating: sAvg,
            motm: sMom,
            ovrStart: sOvrStart,
            ovrEnd: sOvrEnd,
          };
          repairedAnySeason = true;
        }
      }
    }

    // Repair `ageAtStart` when pre-v12.11.2 S1->S2 offseason reload bumped it by +1
    // (e.g. Lamine Yamal showing 20->21 over S1-S3 when S1 snapshot recorded age 19).
    let repairedAgeAtStart = rec.ageAtStart;
    const firstSnapAge = snapMap?.get(resolvedJoinedSeason)?.sp.age;
    if (
      typeof firstSnapAge === 'number' &&
      firstSnapAge >= 15 &&
      firstSnapAge < repairedAgeAtStart
    ) {
      repairedAgeAtStart = Math.round(firstSnapAge);
    }

    const seasonsChanged =
      mergedSeasonsPresent.length !== rec.seasonsPresent.length ||
      resolvedJoinedSeason !== rec.joinedSeason;
    const needsUpdate =
      Boolean(inferredPos && Object.keys(inferredPos).length > 0) ||
      repairedInitOvr !== rec.initialOvr ||
      repairedAnySeason ||
      repairedAgeAtStart !== rec.ageAtStart ||
      seasonsChanged;
    if (!needsUpdate) continue;

    if (repairedInitOvr !== rec.initialOvr && nextBySeason[resolvedJoinedSeason]) {
      nextBySeason[resolvedJoinedSeason] = {
        ...nextBySeason[resolvedJoinedSeason]!,
        ovrStart: Math.min(
          nextBySeason[resolvedJoinedSeason]!.ovrStart,
          repairedInitOvr,
        ),
      };
    }

    next[pid] = recomputeCareerRecordTotals({
      ...rec,
      seasonsPresent: mergedSeasonsPresent,
      joinedSeason: resolvedJoinedSeason,
      ageAtStart: repairedAgeAtStart,
      initialOvr: repairedInitOvr,
      bySeason: nextBySeason,
      ...(inferredPos ? { positionApps: inferredPos } : {}),
    });
    changed = true;
  }

  // Restore any snapshot player completely dropped from the ledger (e.g. departed after S1
  // and omitted when pre-v12.11.2 S1->S2 offseason reload rebuilt the ledger from S2 squad).
  const missingSnapIds: string[] = [];
  for (const pid of snapMetaByPlayer.keys()) {
    if (!next[pid]) {
      missingSnapIds.push(pid);
    }
  }
  if (missingSnapIds.length > 0 && seasonSnapshots.length > 0) {
    const backfilled = backfillDynastyPlayerLedger({
      seasonSnapshots,
      dynastyBestXi,
      currentSquad: [...finalStarters, ...finalBench],
      currentSeasonNumber: 3,
      completed: true,
    });
    for (const pid of missingSnapIds) {
      if (backfilled[pid]) {
        next[pid] = backfilled[pid];
        changed = true;
      }
    }
  }

  return changed ? next : ledger;
}

function resolveDynastySignatureFormations(
  options?: DynastyBestXiOptions,
): {
  mostUsed?: FormationId;
  bestSeason?: FormationId;
  preferred?: FormationId;
} {
  const preferred =
    options?.preferredFormation && options.preferredFormation in FORMATIONS
      ? options.preferredFormation
      : undefined;

  let mostUsed: FormationId | undefined;
  const usageEntries = Object.entries(options?.formationUsage ?? {}).filter(
    ([fid, count]) => fid in FORMATIONS && typeof count === 'number' && count > 0,
  ) as Array<[FormationId, number]>;
  if (usageEntries.length > 0) {
    usageEntries.sort((a, b) => b[1] - a[1]);
    mostUsed = usageEntries[0][0];
  } else if (options?.seasonSnapshots && options.seasonSnapshots.length > 0) {
    const counts = new Map<FormationId, { count: number; maxScore: number }>();
    for (const snap of options.seasonSnapshots) {
      const f = snap.formation;
      if (!f || !(f in FORMATIONS)) continue;
      const prev = counts.get(f) ?? { count: 0, maxScore: 0 };
      counts.set(f, {
        count: prev.count + 1,
        maxScore: Math.max(prev.maxScore, snap.seasonScore?.totalScore ?? 0),
      });
    }
    const ranked = Array.from(counts.entries()).sort(
      (a, b) => b[1].count - a[1].count || b[1].maxScore - a[1].maxScore,
    );
    mostUsed = ranked[0]?.[0];
  }

  let bestSeason: FormationId | undefined;
  if (options?.seasonSnapshots && options.seasonSnapshots.length > 0) {
    const sortedSnaps = [...options.seasonSnapshots]
      .filter((s) => Boolean(s.formation && s.formation in FORMATIONS))
      .sort((a, b) => {
        const scoreA =
          (a.seasonScore?.totalScore ?? 0) +
          (a.isTreble ? 1200 : 0) +
          (a.uclWon ? 450 : 0);
        const scoreB =
          (b.seasonScore?.totalScore ?? 0) +
          (b.isTreble ? 1200 : 0) +
          (b.uclWon ? 450 : 0);
        return scoreB - scoreA || b.seasonNumber - a.seasonNumber;
      });
    bestSeason = sortedSnaps[0]?.formation;
  }

  return { mostUsed, bestSeason, preferred };
}

function evaluateSlotFit(
  record: DynastyPlayerCareerRecord,
  slotSubPos: SubPosition,
  slotPos: Position,
  managerTraitId?: ManagerTraitId | null,
): { fitLevel: 'main' | 'secondary' | 'line' | 'fallback'; fitBonus: number } {
  const isTotalFootball = managerTraitId === 'total_football';

  // 1) Actual match deployment history (`positionApps`) takes top priority when substantial:
  // e.g. Hakimi deployed at RW under Total Football, or Nusa deployed at LW all 3 seasons!
  const posApps = record.positionApps;
  const totalPosApps = posApps
    ? Object.values(posApps).reduce((sum, v) => sum + (v ?? 0), 0)
    : 0;
  const playedAtSlot = posApps?.[slotSubPos] ?? 0;

  if (playedAtSlot > 0) {
    const share = totalPosApps > 0 ? playedAtSlot / totalPosApps : 0;
    if (playedAtSlot >= 35 && share >= 0.55) {
      return { fitLevel: 'main', fitBonus: 76 };
    }
    if (playedAtSlot >= 20 || share >= 0.35) {
      return { fitLevel: 'main', fitBonus: 62 };
    }
    if (playedAtSlot >= 8 || share >= 0.15) {
      return { fitLevel: 'secondary', fitBonus: 34 };
    }
  }

  // Player has strong starter deployment history strictly in OTHER slots (0 starts here)
  const hasStrongOtherPosApps = totalPosApps >= 25 && playedAtSlot === 0;

  if (record.primaryPosition === slotSubPos) {
    return { fitLevel: 'main', fitBonus: hasStrongOtherPosApps ? 36 : 48 };
  }
  if (record.mainPositions.includes(slotSubPos)) {
    return { fitLevel: 'main', fitBonus: hasStrongOtherPosApps ? 28 : 40 };
  }

  const secondary = record.secondaryPositions ?? [];
  const isDirectSecondary = secondary.includes(slotSubPos);
  const isMainCompat = record.mainPositions.some((mp) =>
    isCompatibleSubPosition(mp, slotSubPos),
  );
  if (isDirectSecondary || isMainCompat) {
    if (isTotalFootball) {
      return {
        fitLevel: hasStrongOtherPosApps ? 'secondary' : 'main',
        fitBonus: hasStrongOtherPosApps ? 20 : 30,
      };
    }
    return {
      fitLevel: 'secondary',
      fitBonus: hasStrongOtherPosApps ? 14 : 22,
    };
  }

  // 2-hop secondary compatibility (e.g. DF LWB -> secondary LM -> compat LW) or unplayed
  // wingback <-> winger flank shift: ONLY modest flexibility when NOT already anchored elsewhere!
  // (Players who ACTUALLY played there, like Hakimi at RW, already matched Step 1 with +62..+76.)
  const isSecondaryCompat = secondary.some((sp) =>
    isCompatibleSubPosition(sp, slotSubPos),
  );
  const isWingFlankVersatile =
    record.mainPositions.some((mp) => isWingFlankCrossPair(mp, slotSubPos)) ||
    secondary.some((sp) => isWingFlankCrossPair(sp, slotSubPos));
  if (isSecondaryCompat || isWingFlankVersatile) {
    if (hasStrongOtherPosApps) {
      return { fitLevel: 'line', fitBonus: isTotalFootball ? -20 : -45 };
    }
    return isTotalFootball
      ? { fitLevel: 'secondary', fitBonus: 10 }
      : { fitLevel: 'line', fitBonus: -20 };
  }

  if (
    record.position === slotPos ||
    record.mainPositions.some((mp) => getLineForSubPosition(mp) === slotPos)
  ) {
    return isTotalFootball
      ? { fitLevel: 'secondary', fitBonus: hasStrongOtherPosApps ? 2 : 14 }
      : { fitLevel: 'line', fitBonus: hasStrongOtherPosApps ? -8 : 6 };
  }

  // Cross-line mismatch with 0 actual starts here (e.g. FW LW Antonio Nusa pushed to MF CDM):
  // Heavily blocked even under Total Football so stars stay in their true tactical line!
  if (isTotalFootball && slotPos !== 'GK' && record.position !== 'GK') {
    return { fitLevel: 'fallback', fitBonus: -180 };
  }
  return { fitLevel: 'fallback', fitBonus: -260 };
}

/**
 * Hungarian Algorithm (Kuhn-Munkres) for globally optimal 1:1 slot-to-player assignment.
 * Prevents greedy slot cannibalization (e.g. an MF/CB hybrid stealing CB and starving CAM).
 */
function solveMaxWeightAssignment(weights: number[][]): number[] {
  const rows = weights.length;
  if (rows === 0) return [];
  const cols = weights[0]?.length ?? 0;
  if (cols === 0) return Array.from({ length: rows }, () => -1);

  const transposed = rows > cols;
  const n = transposed ? cols : rows;
  const m = transposed ? rows : cols;

  let maxVal = Number.NEGATIVE_INFINITY;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (weights[r][c] > maxVal) maxVal = weights[r][c];
    }
  }

  const cost: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => {
      if (i === 0 || j === 0) return 0;
      const w = transposed ? weights[j - 1][i - 1] : weights[i - 1][j - 1];
      return maxVal - w;
    }),
  );

  const u = Array.from({ length: n + 1 }, () => 0);
  const v = Array.from({ length: m + 1 }, () => 0);
  const p = Array.from({ length: m + 1 }, () => 0);
  const way = Array.from({ length: m + 1 }, () => 0);

  for (let i = 1; i <= n; i += 1) {
    p[0] = i;
    let j0 = 0;
    const minv = Array.from({ length: m + 1 }, () => Number.POSITIVE_INFINITY);
    const used = Array.from({ length: m + 1 }, () => false);

    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Number.POSITIVE_INFINITY;
      let j1 = 0;

      for (let j = 1; j <= m; j += 1) {
        if (used[j]) continue;
        const cur = cost[i0][j] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }

      for (let j = 0; j <= m; j += 1) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }

      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const result = Array.from({ length: rows }, () => -1);
  for (let j = 1; j <= m; j += 1) {
    if (p[j] > 0) {
      if (transposed) {
        result[j - 1] = p[j] - 1;
      } else {
        result[p[j] - 1] = j - 1;
      }
    }
  }
  return result;
}

function computeBestXiEdgeWeight(
  slotSubPos: SubPosition,
  slotPos: Position,
  entry: DynastyScoredPlayer,
  managerTraitId?: ManagerTraitId | null,
): { weight: number; fitLevel: 'main' | 'secondary' | 'line' | 'fallback' } {
  const { record, score } = entry;
  const fit = evaluateSlotFit(record, slotSubPos, slotPos, managerTraitId);

  // Strict GK isolation: never place a GK outfield or an outfielder in goal unless unavoidable
  if (slotPos === 'GK' && record.position !== 'GK') {
    return { weight: -20000 + score.finalScore, fitLevel: 'fallback' };
  }
  if (slotPos !== 'GK' && record.position === 'GK') {
    return { weight: -20000 + score.finalScore, fitLevel: 'fallback' };
  }

  // Strictly block 0-appearance bench/unplayed players (only reachable if club has <11 played players)
  if (record.apps <= 0) {
    return { weight: -10000 + fit.fitBonus, fitLevel: fit.fitLevel };
  }

  // Honor 25-appearance Best XI minimum cut while allowing natural fallback only when necessary
  const minAppsPenalty =
    record.apps >= DYNASTY_BEST_XI_MIN_APPS
      ? 0
      : record.apps >= 10
        ? -130
        : -260;

  // Starter-commitment guard: career bench subs (e.g. 2 seasons off the bench, <35% start rate)
  // should not displace genuine starting XI regulars unless the position has no starter candidate.
  const startRate = record.apps > 0 ? record.starts / record.apps : 0;
  const benchSubPenalty =
    record.apps >= DYNASTY_BEST_XI_MIN_APPS &&
    record.starts < 50 &&
    startRate < 0.35
      ? -35
      : 0;

  return {
    weight: round2(score.finalScore + fit.fitBonus + minAppsPenalty + benchSubPenalty),
    fitLevel: fit.fitLevel,
  };
}

export function selectDynastyBestXI(
  entries: readonly DynastyScoredPlayer[],
  options?: DynastyBestXiOptions,
): DynastyBestXiResult {
  const { mostUsed, bestSeason, preferred } =
    resolveDynastySignatureFormations(options);
  const managerTraitId = options?.managerTraitId ?? null;

  const candidateFormations: FormationId[] = [];
  const pushFormation = (fid: FormationId | undefined) => {
    if (fid && fid in FORMATIONS && !candidateFormations.includes(fid)) {
      candidateFormations.push(fid);
    }
  };
  pushFormation(mostUsed);
  pushFormation(bestSeason);
  pushFormation(preferred);
  pushFormation('4-3-3');
  pushFormation('4-2-3-1');
  pushFormation('4-4-2');
  pushFormation('3-4-3');
  pushFormation('3-5-2');
  for (const fid of Object.keys(FORMATIONS) as FormationId[]) {
    pushFormation(fid);
  }

  if (entries.length === 0) {
    const fId = candidateFormations[0] ?? '4-3-3';
    return {
      formationId: fId,
      formationName: FORMATIONS[fId].name,
      slots: [],
      totalScore: 0,
    };
  }

  // Never consider 0-appearance players when at least 11 players actually played official matches
  const activeEntries = entries
    .filter((e) => e.record.apps > 0)
    .sort(compareScoredPlayers);
  const poolBase =
    activeEntries.length >= 11 ? activeEntries : [...entries].sort(compareScoredPlayers);

  // Keep all GKs plus top 45 outfielders so Hungarian matching stays exact and sub-millisecond
  const gks = poolBase.filter((e) => e.record.position === 'GK');
  const outfielders = poolBase.filter((e) => e.record.position !== 'GK').slice(0, 45);
  const candidatePool = [...gks, ...outfielders];

  let bestResult: (DynastyBestXiResult & { _selectionRank: number }) | null = null;

  for (const fid of candidateFormations) {
    const config = FORMATIONS[fid];
    const slotCount = config.slots.length;
    const weights: number[][] = [];
    const fitGrid: Array<Array<'main' | 'secondary' | 'line' | 'fallback'>> = [];

    for (let r = 0; r < slotCount; r += 1) {
      const slot = config.slots[r];
      const rowWeights: number[] = [];
      const rowFits: Array<'main' | 'secondary' | 'line' | 'fallback'> = [];
      for (let c = 0; c < candidatePool.length; c += 1) {
        const edge = computeBestXiEdgeWeight(
          slot.subPosition,
          slot.position,
          candidatePool[c],
          managerTraitId,
        );
        rowWeights.push(edge.weight);
        rowFits.push(edge.fitLevel);
      }
      weights.push(rowWeights);
      fitGrid.push(rowFits);
    }

    const assignment = solveMaxWeightAssignment(weights);
    const chosenSlots: DynastyBestXiSelectionSlot[] = [];
    let formationEvalScore = 0;

    for (let r = 0; r < slotCount; r += 1) {
      const colIdx = assignment[r];
      if (colIdx === undefined || colIdx < 0) continue;
      const pick = candidatePool[colIdx];
      if (!pick) continue;
      const slot = config.slots[r];
      formationEvalScore += weights[r][colIdx];
      chosenSlots.push({
        slotIndex: slot.index,
        slotLabel: slot.subPosition,
        slotPosition: slot.position,
        fitLevel: fitGrid[r][colIdx],
        record: pick.record,
        score: pick.score,
      });
    }

    chosenSlots.sort((a, b) => a.slotIndex - b.slotIndex);
    // Favor the user's most-used & peak-season formations while still letting a clearly superior XI win
    let formationAffinityBonus = 0;
    if (mostUsed && fid === mostUsed && bestSeason && fid === bestSeason) {
      formationAffinityBonus = 75;
    } else if (mostUsed && fid === mostUsed) {
      formationAffinityBonus = 55;
    } else if (bestSeason && fid === bestSeason) {
      formationAffinityBonus = 40;
    } else if (preferred && fid === preferred) {
      formationAffinityBonus = 22;
    } else if (fid === '4-3-3') {
      formationAffinityBonus = 4;
    }
    const selectionRank =
      chosenSlots.length * 100000 + formationEvalScore + formationAffinityBonus;

    if (!bestResult || selectionRank > bestResult._selectionRank) {
      bestResult = {
        formationId: fid,
        formationName: config.name,
        slots: chosenSlots,
        totalScore: round2(formationEvalScore),
        _selectionRank: selectionRank,
      };
    }
  }

  if (!bestResult) {
    return {
      formationId: '4-3-3',
      formationName: FORMATIONS['4-3-3'].name,
      slots: [],
      totalScore: 0,
    };
  }

  return {
    formationId: bestResult.formationId,
    formationName: bestResult.formationName,
    slots: bestResult.slots,
    totalScore: bestResult.totalScore,
  };
}

export function convertBestXiToLegacySlots(
  bestXI: DynastyBestXiResult,
): DynastyBestXiSlot[] {
  return bestXI.slots.map((slot) => ({
    slotIndex: slot.slotIndex,
    slotLabel: slot.slotLabel,
    stats: {
      playerId: slot.record.playerId,
      playerName: slot.record.name,
      position: slot.record.position,
      mainPositions: [...slot.record.mainPositions],
      latestOvr: slot.record.finalOvr,
      isLegend: Boolean(slot.record.isLegend),
      ...(slot.record.classicEra ? { classicEra: slot.record.classicEra } : {}),
      ...(slot.record.isHomegrownYouth ? { isYouthAcademy: true } : {}),
      seasonsPlayed: Math.max(1, slot.record.seasonsPresent.length),
      appearances: slot.record.apps,
      starts: slot.record.starts,
      goals: slot.record.goals,
      assists: slot.record.assists,
      cleanSheets: slot.record.cleanSheets,
      momCount: slot.record.motm,
      ratingSum: slot.record.ratingSum,
      avgRating: slot.record.avgRating,
      ...(typeof slot.record.awakenedOvrGain === 'number'
        ? { awakenedOvrGain: slot.record.awakenedOvrGain }
        : {}),
    },
  }));
}

export function evaluateDynastyHallOfFame(
  ledger: Record<string, DynastyPlayerCareerRecord>,
  options?: DynastyBestXiOptions,
): DynastyHallOfFameReport {
  const scored: DynastyScoredPlayer[] = Object.values(ledger)
    .map((raw) => {
      const record = recomputeCareerRecordTotals(raw);
      return {
        record,
        score: computeDynastyPerformanceScore(record),
      };
    })
    .sort((a, b) => {
      if (b.record.apps !== a.record.apps) return b.record.apps - a.record.apps;
      return compareScoredPlayers(a, b);
    });

  const seasonSet = new Set<DynastySeasonNumber>();
  for (const s of scored) {
    for (const num of s.record.seasonsPresent) seasonSet.add(num);
  }

  const dynastyAwards = selectDynastyAwards(scored);

  return {
    allRecords: scored,
    top3Players: selectDynastyTop3(scored, {
      dynastyAwards,
      trophyCabinet: options?.trophyCabinet,
    }),
    dynastyAwards,
    franchiseStars: selectDynastyFranchiseStars(scored),
    bestXI: selectDynastyBestXI(scored, options),
    seasonsCount: Math.max(1, seasonSet.size),
  };
}
