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
} from '../types/dynasty';
import type { FormationId, GameState } from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type { GlobalSquadSnapshotPlayer } from '../types/legacy';
import type { Player, Position, SubPosition } from '../types/player';
import { formatPlayerRecordName } from '../types/player';
import { round2 } from '../utils/numberFormat';
import { mergePlayerStatsMaps } from './analyticsEngine';
import { PLAYER_BY_ID_MAP } from './dataLoader';
import { getPlayerAge } from './dynastyAgingEngine';
import { USER_CLUB_ID } from './matchEngine';
import { getLineForSubPosition, isCompatibleSubPosition } from './positionEngine';
import { projectStatsMapForClub } from './standingsEngine';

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

export interface DynastyTop3Entry extends DynastyScoredPlayer {
  rank: 1 | 2 | 3;
  headlineReason: string;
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
    });

    apps += sApps;
    starts += sStarts;
    goals += sGoals;
    assists += sAssists;
    cleanSheets += sCs;
    ratingSum = round2(ratingSum + sRatingSum);
    ratedApps += sRatedApps;
    motm += sMotm;
    maxSeasonOvr = Math.max(maxSeasonOvr, sOvrStart, sOvrEnd);
  }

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
  };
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
  const initOvr =
    typeof player.academyInitialOvr === 'number' &&
    player.academyInitialOvr > 0 &&
    (player.isHomegrownYouth || player.isYouthAcademy)
      ? Math.min(baseOvr, Math.round(player.academyInitialOvr))
      : baseOvr;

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
    peakOvr: baseOvr,
    finalOvr: baseOvr,
    ovrGrowth: Math.max(0, baseOvr - initOvr),
    ...(player.awakening
      ? { wasAwakened: true, awakenedOvrGain: player.awakening.ovrGain }
      : {}),
    bySeason: {
      [seasonNumber]: emptySeasonBreakdown(seasonNumber, baseOvr, baseOvr),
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

export function mergeSeasonStatsIntoDynastyLedger(params: {
  existingLedger?: Record<string, DynastyPlayerCareerRecord>;
  seasonNumber: DynastySeasonNumber;
  combinedSeasonStats: Record<string, PlayerSeasonStats>;
  currentSquad: readonly (Player | null)[];
  departedPlayers?: Array<{
    player: Player;
    status: Exclude<DynastyPlayerEndStatus, 'active'>;
  }>;
  markActiveSeasonPresence?: boolean;
  markLoanedAtSeasonEnd?: boolean;
}): Record<string, DynastyPlayerCareerRecord> {
  const {
    existingLedger = {},
    seasonNumber,
    combinedSeasonStats,
    currentSquad,
    departedPlayers = [],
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

    let seasonBreakdownEntry: DynastyPlayerSeasonBreakdown | undefined = prevSeasonEntry
      ? { ...prevSeasonEntry, ovrStart, ovrEnd }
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
    const initialOvr = prev?.initialOvr ?? (
      typeof sourcePlayer?.academyInitialOvr === 'number' &&
      sourcePlayer.academyInitialOvr > 0 &&
      (sourcePlayer.isHomegrownYouth || sourcePlayer.isYouthAcademy)
        ? Math.min(ovrStart, Math.round(sourcePlayer.academyInitialOvr))
        : ovrStart
    );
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
      joinedSeason: prev?.joinedSeason ?? nextSeasonsPresent[0] ?? seasonNumber,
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
 * Synchronizes `dynasty.dynastyPlayerLedger` atomically across mid-season / offseason
 * squad departures, incoming transfers/call-ups, match completions, and OVR growths.
 * Never alters core match, transfer, or multiplayer logic.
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

  const roundChanged =
    (next.season.currentRound ?? 0) !== (prev.season?.currentRound ?? 0);
  const matchesChanged =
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
  const updatedLedger = mergeSeasonStatsIntoDynastyLedger({
    existingLedger: baseLedger,
    seasonNumber: curSeasonNum,
    combinedSeasonStats: combinedNow,
    currentSquad: [...next.starters, ...next.bench],
    departedPlayers: departed,
    markActiveSeasonPresence: true,
  });

  return {
    ...next,
    dynasty: {
      ...next.dynasty,
      dynastyPlayerLedger: updatedLedger,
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

    const initialOvr =
      orig?.ovr ??
      firstSnapPlayer?.ovr ??
      (live?.academyInitialOvr && (live.isHomegrownYouth || live.isYouthAcademy)
        ? Math.min(live.ovr, live.academyInitialOvr)
        : undefined) ??
      live?.awakening?.originalOvr ??
      live?.ovr ??
      cum?.latestOvr ??
      former?.ovrAtDeparture ??
      catalog?.ovr ??
      75;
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
      let remApps = cum.appearances;
      let remStarts = cum.starts;
      let remGoals = cum.goals;
      let remAssists = cum.assists;
      let remCs = cum.cleanSheets;
      let remMom = cum.momCount;
      let remRatingSum = round2(cum.ratingSum);

      priorSeasons.forEach((sNum, idx) => {
        const isLast = idx === n - 1;
        const sApps = isLast ? remApps : Math.floor(cum.appearances / n);
        const sStarts = isLast ? remStarts : Math.floor(cum.starts / n);
        const sGoals = isLast ? remGoals : Math.floor(cum.goals / n);
        const sAssists = isLast ? remAssists : Math.floor(cum.assists / n);
        const sCs = isLast ? remCs : Math.floor(cum.cleanSheets / n);
        const sMom = isLast ? remMom : Math.floor(cum.momCount / n);
        const sRatingSum = isLast
          ? round2(remRatingSum)
          : round2(cum.avgRating * sApps);

        remApps = Math.max(0, remApps - sApps);
        remStarts = Math.max(0, remStarts - sStarts);
        remGoals = Math.max(0, remGoals - sGoals);
        remAssists = Math.max(0, remAssists - sAssists);
        remCs = Math.max(0, remCs - sCs);
        remMom = Math.max(0, remMom - sMom);
        remRatingSum = round2(Math.max(0, remRatingSum - sRatingSum));

        const sSnap = snapMap?.get(sNum);
        const sOvrEnd = sSnap?.ovr ?? (isLast ? finalOvr : initialOvr);
        const sOvrStart = idx === 0 ? initialOvr : (bySeason[priorSeasons[idx - 1]]?.ovrEnd ?? initialOvr);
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
      nationality: live?.nationality ?? catalog?.nationality ?? '',
      nationalityCode: live?.nationalityCode ?? catalog?.nationalityCode ?? 'UN',
      isHomegrownYouth: Boolean(
        live?.isHomegrownYouth ||
          live?.isYouthAcademy ||
          cum?.isYouthAcademy ||
          former?.wasYouthGraduate ||
          youthSet.has(pid) ||
          lastSnapPlayer?.isYouthAcademy,
      ),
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
      ...(live?.awakening || cum?.awakenedOvrGain || former?.wasAwakenedByUser
        ? {
            wasAwakened: true,
            awakenedOvrGain:
              live?.awakening?.ovrGain ?? cum?.awakenedOvrGain ?? undefined,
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

/**
 * Computes pure match-performance Dynasty Score with:
 * - 0% direct OVR weight (raw OVR numbers never grant base points)
 * - Volume confidence guard (`volumeFactor = Math.min(1, apps / 55)`) suppressing small-sample spikes
 * - Position-fair attack/defense productivity weights
 * - Underdog / Homegrown growth narrative multiplier (+8% .. +15%)
 * - 3-season strict Franchise loyalty multiplier (+5%)
 */
export function computeDynastyPerformanceScore(
  record: DynastyPlayerCareerRecord,
): DynastyPerformanceScoreBreakdown {
  const apps = Math.max(0, record.apps);
  const starts = Math.max(0, record.starts);
  const volumeFactor = Math.min(1, apps / DYNASTY_VOLUME_REF_APPS);
  const ratingComponent = round2(
    Math.max(0, record.avgRating - 6.0) * 45 * volumeFactor,
  );
  const volumeComponent = round2(
    Math.min(apps, 165) * 0.45 +
      Math.min(starts, 165) * 0.25 +
      record.motm * 1.6,
  );

  let productivityComponent = 0;
  if (record.position === 'FW') {
    productivityComponent = record.goals * 1.45 + record.assists * 1.05;
  } else if (record.position === 'MF') {
    productivityComponent =
      record.assists * 1.65 + record.goals * 1.35 + record.cleanSheets * 0.15;
  } else if (record.position === 'DF') {
    productivityComponent =
      record.cleanSheets * 1.55 + record.goals * 2.1 + record.assists * 1.55;
  } else {
    // GK
    productivityComponent =
      record.cleanSheets * 1.8 + record.assists * 2.0 + record.goals * 3.0;
  }
  productivityComponent = round2(productivityComponent);

  const rawBaseScore = round2(
    ratingComponent + volumeComponent + productivityComponent,
  );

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
  const franchiseLoyaltyMultiplier = isStrictFranchise ? 1.05 : 1;

  const finalScore = round2(
    rawBaseScore * growthNarrativeMultiplier * franchiseLoyaltyMultiplier,
  );

  return {
    volumeFactor: round2(volumeFactor),
    ratingComponent,
    volumeComponent,
    productivityComponent,
    rawBaseScore,
    growthNarrativeMultiplier,
    franchiseLoyaltyMultiplier,
    finalScore,
    growthBadge,
    isStrictFranchise,
  };
}

function buildTop3HeadlineReason(
  scored: DynastyScoredPlayer,
  rank: 1 | 2 | 3,
): string {
  const { record, score } = scored;
  const statCore =
    record.position === 'GK'
      ? `${record.apps}경기 ${record.cleanSheets}클린시트`
      : record.position === 'DF'
        ? `${record.apps}경기 ${record.cleanSheets}클린시트 · ${record.goals}골 ${record.assists}도움`
        : `${record.apps}경기 ${record.goals}골 ${record.assists}도움`;

  if (score.growthBadge && record.ovrGrowth >= 4) {
    return `${record.joinedSeason}시즌 OVR ${record.initialOvr}→${record.finalOvr} 폭풍 성장 · ${statCore}`;
  }
  if (score.isStrictFranchise) {
    return `${statCore} · 평점 ${record.avgRating.toFixed(2)} · 3시즌 원클럽맨`;
  }
  const roleTag =
    rank === 1
      ? '왕조 최우수 에이스'
      : rank === 2
        ? '왕조의 핵심 기둥'
        : '왕조 승부처의 주역';
  return `${statCore} · 평점 ${record.avgRating.toFixed(2)} · ${roleTag}`;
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

  return chosen.map((item, idx) => {
    const rank = (idx + 1) as 1 | 2 | 3;
    return {
      ...item,
      rank,
      headlineReason: buildTop3HeadlineReason(item, rank),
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

function evaluateSlotFit(
  record: DynastyPlayerCareerRecord,
  slotSubPos: SubPosition,
  slotPos: Position,
): { fitLevel: 'main' | 'secondary' | 'line' | 'fallback'; fitBonus: number } {
  if (record.primaryPosition === slotSubPos) {
    return { fitLevel: 'main', fitBonus: 36 };
  }
  if (record.mainPositions.includes(slotSubPos)) {
    return { fitLevel: 'main', fitBonus: 30 };
  }
  const secondary = record.secondaryPositions ?? [];
  if (
    secondary.includes(slotSubPos) ||
    record.mainPositions.some((mp) => isCompatibleSubPosition(mp, slotSubPos)) ||
    secondary.some((sp) => isCompatibleSubPosition(sp, slotSubPos))
  ) {
    return { fitLevel: 'secondary', fitBonus: 18 };
  }
  if (
    record.position === slotPos ||
    record.mainPositions.some((mp) => getLineForSubPosition(mp) === slotPos)
  ) {
    return { fitLevel: 'line', fitBonus: 6 };
  }
  return { fitLevel: 'fallback', fitBonus: -220 };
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
): { weight: number; fitLevel: 'main' | 'secondary' | 'line' | 'fallback' } {
  const { record, score } = entry;
  const fit = evaluateSlotFit(record, slotSubPos, slotPos);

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

  return {
    weight: round2(score.finalScore + fit.fitBonus + minAppsPenalty),
    fitLevel: fit.fitLevel,
  };
}

export function selectDynastyBestXI(
  entries: readonly DynastyScoredPlayer[],
  options?: { preferredFormation?: FormationId },
): DynastyBestXiResult {
  const preferred = options?.preferredFormation;
  const candidateFormations: FormationId[] = [];
  const pushFormation = (fid: FormationId | undefined) => {
    if (fid && fid in FORMATIONS && !candidateFormations.includes(fid)) {
      candidateFormations.push(fid);
    }
  };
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
    const prefTie = fid === preferred ? 18 : fid === '4-3-3' ? 6 : 0;
    const selectionRank = chosenSlots.length * 100000 + formationEvalScore + prefTie;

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
  options?: { preferredFormation?: FormationId },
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

  return {
    allRecords: scored,
    top3Players: selectDynastyTop3(scored),
    dynastyAwards: selectDynastyAwards(scored),
    franchiseStars: selectDynastyFranchiseStars(scored),
    bestXI: selectDynastyBestXI(scored, options),
    seasonsCount: Math.max(1, seasonSet.size),
  };
}
