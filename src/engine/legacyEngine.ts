import { ALL_ACHIEVEMENTS } from '../data/achievements';
import { formatManagerFitCount } from '../data/managerTraits';
import type { DomesticCupState } from '../types/cup';
import type {
  DynastyHallOfFameEntry,
  ManagerCareerProfile,
} from '../types/dynasty';
import type {
  FfpTier,
  FormationId,
  ManagerAvatarConfig,
  ManagerTraitId,
  UserClubProfile,
} from '../types/game';
import type {
  GlobalSeasonAwards,
  LeagueId,
  MatchResult,
  PlayerSeasonStats,
  SeasonAwards,
  StandingRow,
  TacticId,
} from '../types/league';
import type {
  DreamMatchRecord,
  HallOfFameEntry,
  HallOfFameMatchSummary,
  HallOfFameSquadMember,
  LegacyStorageState,
  SeasonAchievementTrackers,
  SeasonScoreBreakdown,
  UnlockedAchievementRecord,
} from '../types/legacy';
import { buildHallOfFameMember } from '../types/legacy';
import type { MasteryStorageState } from '../types/mastery';
import type { Player, Position, SubPosition } from '../types/player';
import type { UclTournamentState } from '../types/ucl';
import { getPlayerAttributes } from './attributeEngine';
import { applyAwakeningToPlayer, isValidAwakeningRecord } from './awakeningEngine';
import { resolveFfpPenaltyTier } from './budgetEngine';
import { didUserWinCup, getUserCupResultLabel } from './cupEngine';
import {
  ACTIVE_BY_NAME_MAP,
  ACTIVE_PLAYERS,
  CLASSIC_BY_NAME_MAP,
  getLeagueById,
  LEAGUES,
  PLAYER_BY_ID_MAP,
} from './dataLoader';
import { goalAssistText } from '../utils/goalAssistText';
import { cupStageNameAt, currentStageLabel, uclStageNameAt } from '../utils/matchStage';
import { getAllMatchEvents } from './matchEventList';
import { mergeMasteryStates, readMasteryBackup, restoreMasteryState, writeMasteryBackup } from './masteryState';
import { USER_CLUB_ID } from './matchEngine';
import { getUserRank } from './standingsEngine';
import { didUserWinUcl, getUserUclResultLabel } from './uclEngine';

export const LEGACY_STORAGE_KEY = 'pitch_manager_legacy_v1';
/** v15.4 a record that could not be read is copied here before a new one can take its place. */
export const LEGACY_BACKUP_KEY = 'pitch_manager_legacy_v1_backup';
/** `SAVE_RECOVERY_NOTICE_KEY`, written out: the store's save file already imports this one. */
const RECOVERY_NOTICE_KEY = 'rtt_save_recovery_notice_v1';
export const HOF_RULE_ERA_V9 = 'v9.0';

/**
 * v9.3.1 League-Difficulty-Adjusted Championship/Rank Score Calibration
 * - Modern 5-league strength avg = 0.6 * fullLeagueAvg + 0.4 * top6ClubsAvg (from live leagues.json)
 * - Baseline = 78.0 OVR (factor 1.000); each +1.0 league avg OVR scales leagueRankBonus by +8.5%
 * - Historical 24 benchmark teams pass their own era's factual league average strength override
 */
export const LEAGUE_STRENGTH_BASELINE = 78.0;
export const LEAGUE_DIFFICULTY_SLOPE = 0.085;
export const LEAGUE_DIFFICULTY_MIN_MULT = 0.72;
export const LEAGUE_DIFFICULTY_MAX_MULT = 1.32;

const MODERN_LEAGUE_STRENGTH_CACHE: Partial<Record<LeagueId, number>> = {};

export function computeBaseLeagueRankBonus(finalLeagueRank: number): number {
  if (finalLeagueRank === 1) return 1200;
  if (finalLeagueRank === 2) return 750;
  if (finalLeagueRank === 3) return 520;
  if (finalLeagueRank === 4) return 380;
  if (finalLeagueRank <= 6) return 200;
  if (finalLeagueRank <= 10) return 80;
  return 0;
}

export function getScoreGrade(totalScore: number): SeasonScoreBreakdown['grade'] {
  if (totalScore >= 7200) return 'S+';
  if (totalScore >= 5600) return 'S';
  if (totalScore >= 4200) return 'A+';
  if (totalScore >= 3200) return 'A';
  if (totalScore >= 2300) return 'B+';
  if (totalScore >= 1500) return 'B';
  return 'C';
}

export function getModernLeagueStrengthAvg(leagueId: LeagueId): number {
  const cached = MODERN_LEAGUE_STRENGTH_CACHE[leagueId];
  if (typeof cached === 'number') return cached;

  const league = LEAGUES.find((l) => l.id === leagueId) ?? LEAGUES[0];
  if (!league || league.clubs.length === 0) return LEAGUE_STRENGTH_BASELINE;

  const clubStrengths = league.clubs
    .map((c) => (c.att + c.mid + c.def) / 3)
    .sort((a, b) => b - a);
  const fullAvg =
    clubStrengths.reduce((sum, v) => sum + v, 0) / clubStrengths.length;
  const top6 = clubStrengths.slice(0, Math.min(6, clubStrengths.length));
  const top6Avg = top6.reduce((sum, v) => sum + v, 0) / top6.length;
  const weighted = Math.round((fullAvg * 0.6 + top6Avg * 0.4) * 100) / 100;
  MODERN_LEAGUE_STRENGTH_CACHE[leagueId] = weighted;
  return weighted;
}

export function getLeagueDifficultyFactor(leagueStrengthAvg: number): number {
  const raw =
    1 + (leagueStrengthAvg - LEAGUE_STRENGTH_BASELINE) * LEAGUE_DIFFICULTY_SLOPE;
  const clamped = Math.max(
    LEAGUE_DIFFICULTY_MIN_MULT,
    Math.min(LEAGUE_DIFFICULTY_MAX_MULT, raw),
  );
  return Math.round(clamped * 1000) / 1000;
}

export interface ModernLeagueRankBonusRow {
  leagueId: LeagueId;
  koreanName: string;
  leagueStrengthAvg: number;
  factor: number;
  firstPlaceBonus: number;
  deltaFromBase: number;
}

export function getModernLeagueRankBonusTable(): ModernLeagueRankBonusRow[] {
  const baseFirst = computeBaseLeagueRankBonus(1);
  return LEAGUES.map((league) => {
    const leagueStrengthAvg = getModernLeagueStrengthAvg(league.id);
    const factor = getLeagueDifficultyFactor(leagueStrengthAvg);
    const firstPlaceBonus = Math.round(baseFirst * factor);
    return {
      leagueId: league.id,
      koreanName: league.koreanName,
      leagueStrengthAvg,
      factor,
      firstPlaceBonus,
      deltaFromBase: firstPlaceBonus - baseFirst,
    };
  }).sort((a, b) => b.leagueStrengthAvg - a.leagueStrengthAvg);
}

/**
 * Idempotently recalibrates a previously saved SeasonScoreBreakdown (local HOF or Global TOP 15)
 * to apply the v9.3.1 league difficulty multiplier on leagueRankBonus.
 * Returns { breakdown, changed: false } immediately if already calibrated.
 */
export function recalibrateScoreBreakdownForLeagueDifficulty(
  breakdown: SeasonScoreBreakdown,
  leagueId: LeagueId,
  _finalLeagueRank?: number,
  options?: { leagueStrengthAvgOverride?: number; eraLabel?: string },
): { breakdown: SeasonScoreBreakdown; changed: boolean } {
  if (
    typeof breakdown.leagueDifficultyFactor === 'number' &&
    breakdown.leagueDifficultyFactor > 0
  ) {
    return { breakdown, changed: false };
  }

  const leagueStrengthAvg =
    typeof options?.leagueStrengthAvgOverride === 'number'
      ? Math.round(options.leagueStrengthAvgOverride * 100) / 100
      : getModernLeagueStrengthAvg(leagueId);
  const factor = getLeagueDifficultyFactor(leagueStrengthAvg);
  const oldRankBonus = Number(breakdown.leagueRankBonus) || 0;
  const baseRankBonus = oldRankBonus;
  const newRankBonus = Math.round(baseRankBonus * factor);
  const deltaRaw = newRankBonus - oldRankBonus;

  const hasFfpPenalty =
    typeof breakdown.ffpPenaltyPct === 'number' && breakdown.ffpPenaltyPct > 0;
  let newTotalScore: number;
  let newFfpPenaltyPoints = breakdown.ffpPenaltyPoints;

  if (hasFfpPenalty) {
    const ffpMult = Math.max(
      0.5,
      Math.min(1, 1 - (breakdown.ffpPenaltyPct ?? 0) / 100),
    );
    const oldRawTotal =
      (Number(breakdown.totalScore) || 0) +
      (Number(breakdown.ffpPenaltyPoints) || 0);
    const newRawTotal = Math.max(0, oldRawTotal + deltaRaw);
    newTotalScore = Math.round(newRawTotal * ffpMult);
    newFfpPenaltyPoints = Math.max(0, newRawTotal - newTotalScore);
  } else {
    newTotalScore = Math.max(0, (Number(breakdown.totalScore) || 0) + deltaRaw);
  }

  const nextBreakdown: SeasonScoreBreakdown = {
    ...breakdown,
    leagueRankBonus: newRankBonus,
    leagueRankBaseBonus: baseRankBonus,
    leagueStrengthAvg,
    leagueDifficultyFactor: factor,
    ...(options?.eraLabel ? { leagueStrengthEraLabel: options.eraLabel } : {}),
    ...(hasFfpPenalty ? { ffpPenaltyPoints: newFfpPenaltyPoints } : {}),
    totalScore: newTotalScore,
    grade: getScoreGrade(newTotalScore),
  };

  return { breakdown: nextBreakdown, changed: true };
}

const CELEBRATED_RUNS_STORAGE_KEY = 'rtt_global_top15_celebrated_v1';

export const ALL_FIVE_LEAGUE_IDS: readonly LeagueId[] = [
  'epl',
  'laliga',
  'seriea',
  'bundesliga',
  'ligue1',
] as const;

/**
 * Returns true ONLY when all 5 European major leagues are included in the draft pool.
 * Required for Daily Ranking submission fairness (personal HOF remains unrestricted).
 */
export function isFullFiveLeagueDraftPool(
  pool: readonly LeagueId[] | undefined | null,
): boolean {
  if (!Array.isArray(pool) || pool.length < ALL_FIVE_LEAGUE_IDS.length) {
    return false;
  }
  const set = new Set<LeagueId>(pool);
  return ALL_FIVE_LEAGUE_IDS.every((id) => set.has(id));
}

/**
 * Evaluates whether a HallOfFameEntry satisfied the full 5-league draft pool rule.
 */
export function isHofEntryFullFiveLeagueEligible(
  entry:
    | Pick<HallOfFameEntry, 'draftLeaguePool' | 'fullFiveLeaguePool'>
    | null
    | undefined,
): boolean {
  if (!entry) return false;
  if (entry.fullFiveLeaguePool === false) return false;
  if (Array.isArray(entry.draftLeaguePool)) {
    return isFullFiveLeagueDraftPool(entry.draftLeaguePool);
  }
  if (entry.fullFiveLeaguePool === true) return true;
  // Legacy entries archived prior to v9.6.0 without explicit draftLeaguePool field
  // (already date-gated for daily ranking unless achieved today).
  return true;
}

/**
 * Checks whether a stored `completedAt` timestamp is a valid, displayable calendar date.
 * Any legacy HOF record lacking a parseable date is pruned on load.
 */
export function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return false;
  const year = new Date(ms).getUTCFullYear();
  return year >= 2020 && year <= 2100;
}

export function isV9PlusRuleEra(era: unknown): boolean {
  if (typeof era !== 'string') return false;
  const m = /^v(\d+)(?:\.|$)/.exec(era.trim().toLowerCase());
  if (!m) return false;
  return Number(m[1]) >= 9;
}

export function isV9EraHofEntry(
  entry: Pick<HallOfFameEntry, 'ruleEra' | 'seasonScore'> | null | undefined,
): boolean {
  if (!entry) return false;
  return (
    isV9PlusRuleEra(entry.ruleEra) ||
    isV9PlusRuleEra(entry.seasonScore?.ruleEra)
  );
}

export function computeLegacyHofSummaryCache(
  hallOfFame: readonly HallOfFameEntry[],
): NonNullable<LegacyStorageState['hofSummaryCache']> {
  let bestScore = 0;
  let trebleCount = 0;
  let uclWins = 0;
  for (const e of hallOfFame) {
    const sc = e.seasonScore?.totalScore ?? 0;
    if (sc > bestScore) bestScore = sc;
    if (e.isTreble) trebleCount += 1;
    if (e.uclWon) uclWins += 1;
  }
  return {
    count: hallOfFame.length,
    bestScore,
    trebleCount,
    uclWins,
  };
}

export function createEmptyManagerCareerProfile(): ManagerCareerProfile {
  return {
    totalSeasonsManaged: 0,
    totalWins: 0,
    totalDraws: 0,
    totalLosses: 0,
    leagueTitlesByLeague: {},
    totalCupTitles: 0,
    totalUclTitles: 0,
    totalTrebles: 0,
    totalAwakenedPlayers: 0,
    totalDynastiesCompleted: 0,
    bestSingleSeasonScore: 0,
    bestDynastyScore: 0,
    recordedRunIds: [],
    recordedDynastyIds: [],
  };
}

function parseLeagueRecordWdl(record: string): { w: number; d: number; l: number } {
  const m = /(\d+)\s*승\s*(\d+)\s*무\s*(\d+)\s*패/.exec(record || '');
  if (!m) return { w: 0, d: 0, l: 0 };
  return { w: Number(m[1]) || 0, d: Number(m[2]) || 0, l: Number(m[3]) || 0 };
}

export function deriveCareerProfileFromLegacy(
  hallOfFame: readonly HallOfFameEntry[],
  dynastyArchive: readonly DynastyHallOfFameEntry[],
): ManagerCareerProfile {
  const profile = createEmptyManagerCareerProfile();
  const seenRun = new Set<string>();
  const seenDyn = new Set<string>();

  for (const h of hallOfFame) {
    const rid = h.runId ?? h.id;
    if (seenRun.has(rid)) continue;
    seenRun.add(rid);
    profile.recordedRunIds.push(rid);
    profile.totalSeasonsManaged += 1;
    const wdl = parseLeagueRecordWdl(h.leagueRecord);
    profile.totalWins += wdl.w;
    profile.totalDraws += wdl.d;
    profile.totalLosses += wdl.l;
    if (h.isLeagueChampion) {
      profile.leagueTitlesByLeague[h.leagueId] =
        (profile.leagueTitlesByLeague[h.leagueId] ?? 0) + 1;
    }
    if (h.cupWon) profile.totalCupTitles += 1;
    if (h.uclWon) profile.totalUclTitles += 1;
    if (h.isTreble) profile.totalTrebles += 1;
    const awakenedInRun = [...h.starters, ...h.bench].filter((m) => Boolean(m.awakening)).length;
    profile.totalAwakenedPlayers += awakenedInRun;
    const sc = h.seasonScore?.totalScore ?? 0;
    if (sc > profile.bestSingleSeasonScore) profile.bestSingleSeasonScore = sc;
  }

  for (const d of dynastyArchive) {
    if (seenDyn.has(d.dynastyRunId)) continue;
    seenDyn.add(d.dynastyRunId);
    profile.recordedDynastyIds.push(d.dynastyRunId);
    profile.totalDynastiesCompleted += 1;
    if (d.dynastyScore.totalScore > profile.bestDynastyScore) {
      profile.bestDynastyScore = d.dynastyScore.totalScore;
    }
  }

  return profile;
}

export function createEmptyLegacyState(): LegacyStorageState {
  return {
    version: 1,
    hofMigrationEra: HOF_RULE_ERA_V9,
    hofSummaryCache: { count: 0, bestScore: 0, trebleCount: 0, uclWins: 0 },
    hallOfFame: [],
    dynastyArchive: [],
    careerProfile: createEmptyManagerCareerProfile(),
    unlockedAchievements: {},
    dreamMatchRecords: {},
  };
}

/** v14.0 an empty or unreadable record still hands back the mastery codex from its own copy. */
function emptyStateWithMastery(): LegacyStorageState {
  return { ...createEmptyLegacyState(), mastery: restoreMasteryState(undefined) };
}

export function loadLegacyState(): LegacyStorageState {
  const stored = readLegacyState();
  if (stored) return stored;
  backupUnreadableLegacy();
  return emptyStateWithMastery();
}

/** Copies an unreadable record aside (once per distinct payload) and raises the title notice. Never throws. */
function backupUnreadableLegacy(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw || window.localStorage.getItem(LEGACY_BACKUP_KEY) === raw) return;
    window.localStorage.setItem(LEGACY_BACKUP_KEY, raw);
    window.localStorage.setItem(RECOVERY_NOTICE_KEY, String(Date.now()));
  } catch {
    /* a full quota only means the copy is skipped */
  }
}

/** `null` when a record is there but cannot be read. */
function readLegacyState(): LegacyStorageState | null {
  if (typeof window === 'undefined') return createEmptyLegacyState();
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return emptyStateWithMastery();
    const parsed = JSON.parse(raw) as Partial<LegacyStorageState>;
    const rawEntries: HallOfFameEntry[] = Array.isArray(parsed.hallOfFame)
      ? parsed.hallOfFame.map((entry) => ({
          ...entry,
          finalLeagueRank:
            typeof entry.finalLeagueRank === 'number' &&
            entry.finalLeagueRank >= 1
              ? entry.finalLeagueRank
              : 1,
        }))
      : [];

    const needsV9ResetMigration = !isV9PlusRuleEra(parsed.hofMigrationEra);
    const eraFilteredEntries = needsV9ResetMigration
      ? rawEntries.filter((entry) => isV9EraHofEntry(entry))
      : rawEntries;

    // v9.6.0: Delete any past HOF entries whose completion date cannot be determined/displayed
    const filteredEntries = eraFilteredEntries.filter((entry) =>
      isValidIsoTimestamp(entry.completedAt),
    );
    const prunedUndatedAny = filteredEntries.length < eraFilteredEntries.length;

    let recalibratedAny = false;
    const hallOfFame = filteredEntries.map((entry) => {
      if (!entry.seasonScore) return entry;
      const { breakdown, changed } = recalibrateScoreBreakdownForLeagueDifficulty(
        entry.seasonScore,
        entry.leagueId,
        entry.finalLeagueRank,
      );
      if (!changed) return entry;
      recalibratedAny = true;
      return {
        ...entry,
        seasonScore: breakdown,
      };
    });

    const dynastyArchive: DynastyHallOfFameEntry[] = Array.isArray(parsed.dynastyArchive)
      ? parsed.dynastyArchive.filter((d) => d && typeof d.dynastyRunId === 'string')
      : [];

    const careerProfile: ManagerCareerProfile =
      parsed.careerProfile && typeof parsed.careerProfile.totalSeasonsManaged === 'number'
        ? {
            ...createEmptyManagerCareerProfile(),
            ...parsed.careerProfile,
            leagueTitlesByLeague: {
              ...parsed.careerProfile.leagueTitlesByLeague,
            },
            recordedRunIds: Array.isArray(parsed.careerProfile.recordedRunIds)
              ? parsed.careerProfile.recordedRunIds
              : [],
            recordedDynastyIds: Array.isArray(parsed.careerProfile.recordedDynastyIds)
              ? parsed.careerProfile.recordedDynastyIds
              : [],
          }
        : deriveCareerProfileFromLegacy(hallOfFame, dynastyArchive);

    const hofSummaryCache = computeLegacyHofSummaryCache(hallOfFame);

    const nextState: LegacyStorageState = {
      version: 1,
      hofMigrationEra: HOF_RULE_ERA_V9,
      hofSummaryCache,
      hallOfFame,
      dynastyArchive,
      careerProfile,
      unlockedAchievements:
        parsed.unlockedAchievements &&
        typeof parsed.unlockedAchievements === 'object'
          ? parsed.unlockedAchievements
          : {},
      dreamMatchRecords:
        parsed.dreamMatchRecords &&
        typeof parsed.dreamMatchRecords === 'object'
          ? parsed.dreamMatchRecords
          : {},
      mastery: restoreMasteryState(parsed.mastery),
    };

    if (needsV9ResetMigration || prunedUndatedAny || recalibratedAny || !parsed.careerProfile) {
      saveLegacyState(nextState);
    }

    if (needsV9ResetMigration) {
      // Clean up pre-v9.0 celebrated global run IDs so only surviving v9.0+ local runs remain cached
      try {
        const survivingRunIds = new Set(
          hallOfFame.map((e) => e.runId ?? e.id),
        );
        const celebRaw = window.localStorage.getItem(CELEBRATED_RUNS_STORAGE_KEY);
        if (celebRaw) {
          const parsedCeleb = JSON.parse(celebRaw) as unknown;
          if (Array.isArray(parsedCeleb)) {
            const filtered = parsedCeleb.filter(
              (id): id is string =>
                typeof id === 'string' && survivingRunIds.has(id),
            );
            window.localStorage.setItem(
              CELEBRATED_RUNS_STORAGE_KEY,
              JSON.stringify(filtered),
            );
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    return nextState;
  } catch {
    return null;
  }
}

/**
 * v14.0 writes the mastery codex into the legacy record and into its own small copy. What another tab
 * has unlocked meanwhile is kept: the looks in use are the caller's, the rest is joined. `saved` is false
 * when the device refused the write that the next load reads the looks from.
 */
export function saveMasteryState(own: MasteryStorageState): { legacy: LegacyStorageState; saved: boolean } {
  const stored = readLegacyState();
  const mastery = mergeMasteryStates(own, stored?.mastery ?? readMasteryBackup());
  const backupSaved = writeMasteryBackup(mastery);
  const legacy: LegacyStorageState = { ...(stored ?? emptyStateWithMastery()), mastery };
  // a record that could not be read is left on the device as it is, never replaced by an empty one
  return { legacy, saved: stored ? saveLegacyState(legacy) : backupSaved };
}

let lastLegacyWriteSaved = true;

/** v15.4 whether the last record write reached the device (for callers that only get the new record back). */
export function wasLastLegacyWriteSaved(): boolean {
  return lastLegacyWriteSaved;
}

/** `false` when the device refused the write. */
export function saveLegacyState(state: LegacyStorageState): boolean {
  lastLegacyWriteSaved = writeLegacyState(state);
  return lastLegacyWriteSaved;
}

function writeLegacyState(state: LegacyStorageState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const normalized: LegacyStorageState = {
      ...state,
      hofMigrationEra: state.hofMigrationEra ?? HOF_RULE_ERA_V9,
      hofSummaryCache: computeLegacyHofSummaryCache(state.hallOfFame),
    };
    window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export const AWARD_SCORE_WEIGHTS = {
  ballonDor: 350,
  worldBestXiPerPlayer: 90,
  leagueMvp: 150,
  leagueBestXiPerPlayer: 45,
} as const;

export interface SeasonScoreInput {
  /** Story mode calls the global awards '시즌 최우수 선수' and '시즌 베스트 11' everywhere, so the score lines do too. */
  isStoryMode?: boolean;
  leaguePoints: number;
  leaguePlayed: number;
  leagueGoalDifference: number;
  leagueLosses: number;
  leagueGoalsFor?: number;
  leagueGoalsAgainst?: number;
  finalLeagueRank: number;
  /** Optional leagueId for modern 5-league difficulty calibration on leagueRankBonus */
  leagueId?: LeagueId;
  /** Optional historical era league average OVR override (used by 24 Historical Benchmark teams) */
  leagueStrengthAvgOverride?: number;
  /** Optional historical era label (e.g. '14-15 라리가') */
  leagueStrengthEraLabel?: string;
  cup: DomesticCupState | null;
  ucl: UclTournamentState | null;
  uclPerfectWin?: boolean;
  uclUnbeatenWin?: boolean;
  teamAvgOvr: number;
  benchAvgOvr?: number;
  chemistry?: number;
  avgSynergyOvrBonus?: number;
  managerSynergyCount?: number;
  /** v12.91.0: text only — the line counts matching players against the trait's own target, like every other screen */
  managerTraitId?: ManagerTraitId | null;
  managerRating?: number;
  tacticalFit?: number;
  awards?: SeasonAwards | null;
  globalAwards?: GlobalSeasonAwards | null;
  userClubId?: string;
  /** Optional FFP sanction tier (0 = compliant, 1 = Tier 1, 2 = Tier 2). */
  ffpTier?: FfpTier;
  /** Optional FFP score multiplier (e.g. 0.94 for Tier 1 -6%, 0.88 for Tier 2 -12%). Default 1.0 */
  ffpScoreMultiplier?: number;
}

/**
 * Evaluates a user manager's seasonal managerial rating (80..99) on the exact same scale
 * as historical legendary managers (91..99), based on trophies, unbeaten runs, chemistry & synergy.
 */
export function computeUserSeasonManagerRating(params: {
  finalLeagueRank: number;
  wonCup: boolean;
  wonUcl: boolean;
  leagueLosses: number;
  leaguePlayed: number;
  converted38Points: number;
  chemistry: number;
  managerSynergyCount: number;
}): number {
  let rating = 80;
  if (params.finalLeagueRank === 1) rating += 6;
  else if (params.finalLeagueRank === 2) rating += 3;
  else if (params.finalLeagueRank <= 4) rating += 2;
  if (params.wonCup) rating += 2;
  if (params.wonUcl) rating += 5;
  if (params.finalLeagueRank === 1 && params.leagueLosses === 0 && params.leaguePlayed >= 34) {
    rating += 3;
  }
  if (params.converted38Points >= 98) rating += 2;
  else if (params.converted38Points >= 90) rating += 1;
  if (params.chemistry >= 90) rating += 2;
  else if (params.chemistry >= 80) rating += 1;
  if (params.managerSynergyCount >= 7) rating += 2;
  else if (params.managerSynergyCount >= 4) rating += 1;
  return Math.max(80, Math.min(99, rating));
}

/**
 * Seasons saved before v12.91 keep their score lines in the old wording: an '실효' number worked out
 * differently from every other screen, award names the rest of the screen no longer uses, and matching
 * players counted against eleven instead of the number the manager's trait asks for.
 */
export function shownScoreDetail(detail: string, isStoryMode = false): string {
  return detail
    .replace(/^선발 전력 OVR .* (\+\d+)$/, '선발 전력 $1')
    .replace(/^감독 궁합 (\d+)\/11명/, '감독 궁합 $1명')
    .replace(/^월드베스트 XI/, isStoryMode ? '시즌 베스트 11' : '월드 베스트 11')
    .replace(/^발롱도르 수상/, isStoryMode ? '시즌 최우수 선수' : '발롱도르 수상');
}

/**
 * Computes a fair cross-league Season Score normalizing 34-round (Bundesliga / Ligue 1)
 * and 38-round (EPL / La Liga / Serie A) leagues via PPG * 38, plus league-difficulty-calibrated
 * championship/rank bonuses, capped historic milestone bonuses, squad craft bonuses, and awards.
 * Identical formula is applied to BOTH User Teams and Historical Benchmark Teams with zero team-specific overrides.
 */
export function computeSeasonScore(
  input: SeasonScoreInput,
): SeasonScoreBreakdown {
  const {
    isStoryMode = false,
    leaguePoints,
    leaguePlayed,
    leagueGoalDifference,
    leagueLosses,
    leagueGoalsFor,
    leagueGoalsAgainst,
    finalLeagueRank,
    leagueId,
    leagueStrengthAvgOverride,
    leagueStrengthEraLabel,
    cup,
    ucl,
    uclPerfectWin = false,
    uclUnbeatenWin = false,
    teamAvgOvr,
    benchAvgOvr,
    chemistry,
    avgSynergyOvrBonus,
    managerSynergyCount,
    managerTraitId,
    managerRating,
    tacticalFit,
    awards = null,
    globalAwards = null,
    userClubId = USER_CLUB_ID,
    ffpTier,
    ffpScoreMultiplier = 1,
  } = input;

  const safePlayed = Math.max(1, leaguePlayed);
  const ppg = leaguePoints / safePlayed;
  const converted38Points = ppg * 38;
  const gdNormalized = (leagueGoalDifference / safePlayed) * 38;
  // Gentle diminishing returns above 95 converted pts so 34R extrapolation stays balanced with 38R
  const ptsBase =
    Math.min(95, converted38Points) * 24 +
    Math.max(0, converted38Points - 95) * 12;
  const leagueConvertedScore = Math.max(
    0,
    Math.round(ptsBase + Math.max(-150, Math.min(360, gdNormalized * 3.6))),
  );

  // League Rank Bonus (calibrated by league average strength when leagueId or era override is supplied)
  const leagueRankBaseBonus = computeBaseLeagueRankBonus(finalLeagueRank);
  const hasLeagueCalibration =
    typeof leagueStrengthAvgOverride === 'number' || Boolean(leagueId);
  const leagueStrengthAvg = hasLeagueCalibration
    ? typeof leagueStrengthAvgOverride === 'number'
      ? Math.round(leagueStrengthAvgOverride * 100) / 100
      : getModernLeagueStrengthAvg(leagueId!)
    : undefined;
  const leagueDifficultyFactor =
    typeof leagueStrengthAvg === 'number'
      ? getLeagueDifficultyFactor(leagueStrengthAvg)
      : undefined;
  const leagueRankBonus =
    typeof leagueDifficultyFactor === 'number'
      ? Math.round(leagueRankBaseBonus * leagueDifficultyFactor)
      : leagueRankBaseBonus;

  // Domestic Cup Bonus
  let cupBonus = 0;
  if (cup) {
    if (cup.championTeamId === userClubId) cupBonus = 850;
    else if (cup.userEliminatedAt === 'final') cupBonus = 480;
    else if (cup.userEliminatedAt === 'sf') cupBonus = 260;
    else if (cup.userEliminatedAt === 'qf') cupBonus = 120;
  }

  // 36-Team UEFA Champions League Bonus (only when user actually participated)
  let uclBonus = 0;
  if (ucl && ucl.userParticipated !== false) {
    if (ucl.championTeamId === userClubId) uclBonus = 2500;
    else if (ucl.userEliminatedAt === 'final') uclBonus = 1500;
    else if (ucl.userEliminatedAt === 'sf') uclBonus = 950;
    else if (ucl.userEliminatedAt === 'qf') uclBonus = 620;
    else if (ucl.userEliminatedAt === 'r16') uclBonus = 360;
    else if (ucl.userEliminatedAt === 'playoff') uclBonus = 180;
    else if (ucl.userEliminatedAt === 'league_phase') uclBonus = 60;
  }

  // Honors & Historic Milestones Bonus (38R-normalized, capped at 2,750)
  const wonLeague = finalLeagueRank === 1;
  const wonCup = didUserWinCup(cup, userClubId);
  const wonUcl = didUserWinUcl(ucl, userClubId);
  const trophyCount = (wonLeague ? 1 : 0) + (wonCup ? 1 : 0) + (wonUcl ? 1 : 0);

  let honorsBonus = 0;
  const honorsBonusDetails: string[] = [];
  if (trophyCount === 3) {
    honorsBonus += 1600;
    honorsBonusDetails.push('트레블 +1,600');
  } else if (trophyCount === 2) {
    honorsBonus += 600;
    honorsBonusDetails.push('더블 +600');
  }
  if (wonLeague && leagueLosses === 0 && leaguePlayed >= 34) {
    honorsBonus += 800;
    honorsBonusDetails.push('리그 무패 우승 +800');
  }
  if (wonLeague && leaguePlayed >= 34) {
    if (converted38Points >= 100) {
      honorsBonus += 360;
      honorsBonusDetails.push('센추리온즈(환산 승점 100 이상) +360');
    } else if (converted38Points >= 95) {
      honorsBonus += 180;
      honorsBonusDetails.push('환산 승점 95 이상 우승 +180');
    }
  }
  if (typeof leagueGoalsFor === 'number' && leaguePlayed >= 34) {
    const gf38 = (leagueGoalsFor / safePlayed) * 38;
    if (gf38 >= 100) {
      honorsBonus += 180;
      honorsBonusDetails.push('환산 100득점 이상 +180');
    }
  }
  if (wonLeague && typeof leagueGoalsAgainst === 'number' && leaguePlayed >= 34) {
    const ga38 = (leagueGoalsAgainst / safePlayed) * 38;
    if (ga38 <= 18) {
      honorsBonus += 400;
      honorsBonusDetails.push('환산 18실점 이하 우승 +400');
    } else if (ga38 <= 22) {
      honorsBonus += 160;
      honorsBonusDetails.push('환산 22실점 이하 우승 +160');
    }
  }
  if (wonUcl) {
    if (uclPerfectWin) {
      honorsBonus += 900;
      honorsBonusDetails.push('UCL 전승 우승 +900');
    } else if (uclUnbeatenWin) {
      honorsBonus += 320;
      honorsBonusDetails.push('UCL 무패 우승 +320');
    }
  }
  honorsBonus = Math.min(2750, honorsBonus);

  // Underdog Bonus (lower avg OVR achieving Top 4 / Title / UCL deep run)
  let underdogBonus = 0;
  if (teamAvgOvr < 84 && (finalLeagueRank <= 4 || wonCup || wonUcl)) {
    const ovrGap = Math.max(0, 84 - teamAvgOvr);
    const achievementMult =
      wonUcl || wonLeague ? 145 : finalLeagueRank <= 4 ? 55 : 35;
    const baseUnderdog = Math.round(ovrGap * achievementMult);
    const miracleBonus =
      (wonUcl || wonLeague) && teamAvgOvr <= 81
        ? Math.round((81 - teamAvgOvr) * 220)
        : 0;
    underdogBonus = Math.min(1750, baseUnderdog + miracleBonus);
  }

  // Squad Craft, Synergy & Tactical Fit Bonus (pure linear with clean caps, max 5,940)
  let squadCraftBonus = 0;
  const squadCraftDetails: string[] = [];
  const chemOvrBonus =
    typeof chemistry === 'number'
      ? Math.max(-1.5, Math.min(2.5, (chemistry - 50) * 0.05))
      : 0;
  const effectiveStarterOvr =
    teamAvgOvr + (avgSynergyOvrBonus ?? 0) + chemOvrBonus;
  const effectiveBenchOvr =
    typeof benchAvgOvr === 'number'
      ? benchAvgOvr
      : Math.max(0, teamAvgOvr - 5);

  const ovrPts = Math.max(
    0,
    Math.min(
      3400,
      Math.round(
        Math.max(0, teamAvgOvr - 81) * 165 +
          Math.max(0, effectiveStarterOvr - 83) * 105,
      ),
    ),
  );
  if (ovrPts > 0) {
    squadCraftBonus += ovrPts;
    squadCraftDetails.push(
      `선발 전력 +${ovrPts}`,
    );
  }
  const benchPts = Math.max(
    0,
    Math.min(500, Math.round(Math.max(0, effectiveBenchOvr - 76) * 50)),
  );
  if (benchPts > 0) {
    squadCraftBonus += benchPts;
    squadCraftDetails.push(
      `벤치 전력 ${effectiveBenchOvr.toFixed(1)} +${benchPts}`,
    );
  }
  if (typeof managerRating === 'number' && managerRating > 82) {
    const mgrPts = Math.max(
      0,
      Math.min(420, Math.round((managerRating - 82) * 24)),
    );
    if (mgrPts > 0) {
      squadCraftBonus += mgrPts;
      squadCraftDetails.push(`감독 역량 ${Math.round(managerRating)} +${mgrPts}`);
    }
  }
  if (typeof managerSynergyCount === 'number') {
    const clampedMgrCount = Math.min(11, Math.max(0, managerSynergyCount));
    const mgrSynPts = Math.round((clampedMgrCount / 11) * 520);
    if (mgrSynPts > 0) {
      squadCraftBonus += mgrSynPts;
      squadCraftDetails.push(
        `감독 궁합 ${formatManagerFitCount(clampedMgrCount, managerTraitId)} +${mgrSynPts}`,
      );
    }
  }
  if (typeof chemistry === 'number' && chemistry > 55) {
    const chemPts = Math.max(
      0,
      Math.min(440, Math.round((chemistry - 55) * 9.8)),
    );
    if (chemPts > 0) {
      squadCraftBonus += chemPts;
      squadCraftDetails.push(`팀 케미 ${Math.round(chemistry)} +${chemPts}`);
    }
  }
  if (typeof tacticalFit === 'number' && tacticalFit > 65) {
    const tacPts = Math.max(
      0,
      Math.min(680, Math.round((tacticalFit - 65) * 22.5)),
    );
    if (tacPts > 0) {
      squadCraftBonus += tacPts;
      squadCraftDetails.push(`전술 이행도 ${Math.round(tacticalFit)}% +${tacPts}`);
    }
  }

  // Individual Awards Bonus (capped at 1,100 so single-player awards support rather than dominate team honors)
  let awardsBonus = 0;
  const awardsBonusDetails: string[] = [];

  if (globalAwards?.ballonDorWinner?.stats.teamId === userClubId) {
    awardsBonus += AWARD_SCORE_WEIGHTS.ballonDor;
    awardsBonusDetails.push(
      `${isStoryMode ? '시즌 최우수 선수' : '발롱도르 수상'} (${globalAwards.ballonDorWinner.stats.playerName}) +${AWARD_SCORE_WEIGHTS.ballonDor}`,
    );
  }
  if (globalAwards?.worldBestXi) {
    const worldXiUserCount = globalAwards.worldBestXi.filter(
      (x) => x.stats.teamId === userClubId,
    ).length;
    if (worldXiUserCount > 0) {
      const pts = worldXiUserCount * AWARD_SCORE_WEIGHTS.worldBestXiPerPlayer;
      awardsBonus += pts;
      awardsBonusDetails.push(`${isStoryMode ? '시즌 베스트 11' : '월드 베스트 11'} ${worldXiUserCount}명 +${pts}`);
    }
  }
  if (awards?.poty?.teamId === userClubId) {
    awardsBonus += AWARD_SCORE_WEIGHTS.leagueMvp;
    awardsBonusDetails.push(
      `리그 MVP (${awards.poty.playerName}) +${AWARD_SCORE_WEIGHTS.leagueMvp}`,
    );
  }
  if (awards?.bestXi) {
    const leagueXiUserCount = awards.bestXi.filter(
      (x) => x.stats.teamId === userClubId,
    ).length;
    if (leagueXiUserCount > 0) {
      const pts = leagueXiUserCount * AWARD_SCORE_WEIGHTS.leagueBestXiPerPlayer;
      awardsBonus += pts;
      awardsBonusDetails.push(`리그 베스트 11 ${leagueXiUserCount}명 +${pts}`);
    }
  }
  awardsBonus = Math.min(1100, awardsBonus);

  const rawTotalScore =
    leagueConvertedScore +
    leagueRankBonus +
    cupBonus +
    uclBonus +
    honorsBonus +
    underdogBonus +
    squadCraftBonus +
    awardsBonus;

  const clampedFfpMult = Math.max(0.5, Math.min(1, ffpScoreMultiplier));
  const totalScore =
    clampedFfpMult < 1
      ? Math.round(rawTotalScore * clampedFfpMult)
      : rawTotalScore;
  const ffpPenaltyPoints =
    clampedFfpMult < 1 ? Math.max(0, rawTotalScore - totalScore) : 0;
  const ffpPenaltyPct =
    clampedFfpMult < 1 ? Math.round((1 - clampedFfpMult) * 100) : 0;
  const resolvedFfpTier =
    ffpPenaltyPct > 0 ? resolveFfpPenaltyTier(ffpPenaltyPct, ffpTier) : undefined;

  const grade = getScoreGrade(totalScore);

  return {
    leagueConvertedScore,
    leagueRankBonus,
    ...(typeof leagueDifficultyFactor === 'number'
      ? {
          leagueRankBaseBonus,
          leagueStrengthAvg,
          leagueDifficultyFactor,
          ...(leagueStrengthEraLabel ? { leagueStrengthEraLabel } : {}),
        }
      : {}),
    cupBonus,
    uclBonus,
    honorsBonus,
    honorsBonusDetails,
    underdogBonus,
    squadCraftBonus,
    squadCraftDetails,
    awardsBonus,
    awardsBonusDetails,
    ...(ffpPenaltyPct > 0
      ? { ffpTier: resolvedFfpTier, ffpPenaltyPct, ffpPenaltyPoints }
      : {}),
    totalScore,
    grade,
  };
}

function didUserLoseMatch(match: MatchResult, userClubId: string): boolean {
  const isHome = match.homeTeamId === userClubId;
  const ug = isHome ? match.homeGoals : match.awayGoals;
  const og = isHome ? match.awayGoals : match.homeGoals;
  // In knockout matches decided by penalties, regular/ET was a draw; losing PK is a loss of tie,
  // while winning on PK still counts as undefeated in open play!
  if (match.extraTime?.penalties) {
    return match.extraTime.penalties.winnerTeamId !== userClubId;
  }
  return ug < og;
}

export interface EvaluateAchievementsInput {
  leagueId: LeagueId;
  totalRounds: number;
  standings: StandingRow[];
  userLeagueMatchHistory: MatchResult[];
  allPlayerStats: Record<string, PlayerSeasonStats>;
  cup: DomesticCupState | null;
  userCupMatchHistory: MatchResult[];
  ucl: UclTournamentState | null;
  userUclMatchHistory: MatchResult[];
  starters: (Player | null)[];
  bench: (Player | null)[];
  teamAvgOvr: number;
  chemistry: number;
  trackers: SeasonAchievementTrackers;
  userClubId?: string;
}

/**
 * Evaluates all 24 Hidden Achievements for the current season state and returns
 * the list of achievement IDs satisfied right now.
 */
export function evaluateAchievements(
  input: EvaluateAchievementsInput,
): string[] {
  const {
    leagueId,
    totalRounds,
    standings,
    userLeagueMatchHistory,
    allPlayerStats,
    cup,
    userCupMatchHistory,
    ucl,
    userUclMatchHistory,
    starters,
    bench,
    teamAvgOvr,
    chemistry,
    trackers,
    userClubId = USER_CLUB_ID,
  } = input;

  const earned = new Set<string>();
  const userRow = standings.find((r) => r.teamId === userClubId);
  const finalRank = getUserRank(standings, userClubId);
  const leagueFinished = Boolean(userRow && userRow.played >= totalRounds);
  const wonLeague = leagueFinished && finalRank === 1;
  const wonCup = didUserWinCup(cup, userClubId);
  const wonUcl = didUserWinUcl(ucl, userClubId);

  // 1-3: EPL
  if (leagueId === 'epl' && wonLeague && userRow) {
    if (userRow.goalsAgainst <= 15) earned.add('epl_iron_wall');
    if (userRow.lost === 0) earned.add('epl_invincibles');
    if (userRow.points >= 100) earned.add('epl_centurions');
  }

  // 4-5: La Liga
  if (leagueId === 'laliga' && userRow) {
    if (wonLeague && userRow.points >= 100) earned.add('laliga_100_king');
    if (userRow.goalsFor >= 100) earned.add('laliga_100_goals');
  }

  // 6-7: Serie A
  if (leagueId === 'seriea' && wonLeague && userRow) {
    if (userRow.points >= 102) earned.add('seriea_102_dominator');
    if (userRow.lost === 0) earned.add('seriea_catenaccio_unbeaten');
  }

  // 8-9: Bundesliga
  if (leagueId === 'bundesliga' && wonLeague && userRow) {
    if (userRow.lost === 0) earned.add('bundesliga_neverkusen');
    if (userRow.points >= 91) earned.add('bundesliga_91_limit');
  }

  // 10: Ligue 1
  if (leagueId === 'ligue1' && wonLeague && userRow) {
    if (userRow.lost === 0) earned.add('ligue1_unbeaten_myth');
  }

  // 11-13: Europe (UCL) — only when user actually participated
  if (ucl && ucl.userParticipated !== false) {
    if (wonUcl) earned.add('ucl_big_ears');

    const uclRow = ucl.standings.find((r) => r.teamId === userClubId);
    if (
      ucl.leaguePhaseRound >= 8 &&
      ucl.userLeaguePhaseRank === 1 &&
      uclRow &&
      uclRow.won === 8 &&
      uclRow.drawn === 0 &&
      uclRow.lost === 0
    ) {
      earned.add('ucl_swiss_perfect');
    }

    if (wonUcl && ucl.enteredViaPlayoff) {
      earned.add('ucl_playoff_miracle');
    }
  }

  // 14-15: Dynasty (Treble & Perfect Invincible)
  if (wonLeague && wonCup && wonUcl) {
    earned.add('dynasty_treble');

    const leagueUnbeaten = Boolean(userRow && userRow.lost === 0);
    const cupUnbeaten = userCupMatchHistory.every(
      (m) => !didUserLoseMatch(m, userClubId),
    );
    const uclUnbeaten = userUclMatchHistory.every(
      (m) => !didUserLoseMatch(m, userClubId),
    );
    if (leagueUnbeaten && cupUnbeaten && uclUnbeaten) {
      earned.add('dynasty_perfect_invincible');
    }
  }

  // 16-17: Fairytale
  if (wonLeague && teamAvgOvr <= 81) {
    earned.add('fairytale_leicester');
  }
  const fullSquad = [...starters, ...bench].filter(
    (p): p is Player => p !== null,
  );
  if (wonUcl && fullSquad.length > 0 && fullSquad.every((p) => !p.isLegend)) {
    earned.add('fairytale_no_legends');
  }

  // 18: Drama (Istanbul comeback from 2+ down at HT)
  if (trackers.comebackFrom2DownCount >= 1) {
    earned.add('drama_istanbul');
  }

  // 19: Tactics (HT tactic comeback wins >= 3 in season)
  if (trackers.halftimeTacticComebackWins >= 3) {
    earned.add('tactics_ht_wizard');
  }

  // 20-21: Individual league stats (single user player >=35 goals / >=20 assists)
  const userStatsList = Object.values(allPlayerStats).filter(
    (st) => st.isUserTeam,
  );
  if (userStatsList.some((st) => st.goals >= 35)) {
    earned.add('individual_35_goals');
  }
  if (userStatsList.some((st) => st.assists >= 20)) {
    earned.add('individual_20_assists');
  }

  // 22: Defense (20+ league clean sheets)
  const leagueCleanSheets = userLeagueMatchHistory.filter((m) => {
    const isHome = m.homeTeamId === userClubId;
    return isHome ? m.awayGoals === 0 : m.homeGoals === 0;
  }).length;
  if (leagueCleanSheets >= 20) {
    earned.add('defense_20_cleansheets');
  }

  // 23: Chemistry (>= 95 & League Champion)
  if (wonLeague && chemistry >= 95) {
    earned.add('chemistry_one_team');
  }

  // 24: Transfer Gambler (signed player with <=20% chance)
  if (trackers.signedUnder20PctSuccess) {
    earned.add('transfer_gambler');
  }

  return Array.from(earned);
}

/**
 * Persists newly unlocked achievements into localStorage and returns ONLY the newly unlocked IDs
 * (for instant toast notifications).
 */
export function unlockAchievementsInStorage(params: {
  achievementIds: string[];
  clubName: string;
  leagueName: string;
  summaryNote: string;
}): {
  legacyState: LegacyStorageState;
  newlyUnlockedIds: string[];
} {
  const current = loadLegacyState();
  const nextUnlocked: Record<string, UnlockedAchievementRecord> = {
    ...current.unlockedAchievements,
  };
  const newlyUnlockedIds: string[] = [];
  const nowIso = new Date().toISOString();

  for (const id of params.achievementIds) {
    if (!nextUnlocked[id]) {
      nextUnlocked[id] = {
        id,
        unlockedAt: nowIso,
        clubName: params.clubName,
        leagueName: params.leagueName,
        summaryNote: params.summaryNote,
      };
      newlyUnlockedIds.push(id);
    }
  }

  const updated: LegacyStorageState = {
    ...current,
    unlockedAchievements: nextUnlocked,
  };
  if (newlyUnlockedIds.length > 0) {
    saveLegacyState(updated);
  }

  return { legacyState: updated, newlyUnlockedIds };
}

export function buildCompactMatchHistory(params: {
  leagueMatches: MatchResult[];
  cupMatches: MatchResult[];
  uclMatches: MatchResult[];
  clubNameById: Record<string, string>;
  userClubId?: string;
}): HallOfFameMatchSummary[] {
  const userClubId = params.userClubId ?? USER_CLUB_ID;
  const convert = (
    m: MatchResult,
    fallbackComp: 'league' | 'cup' | 'ucl',
  ): HallOfFameMatchSummary => {
    const comp = m.competition ?? fallbackComp;
    const isHome = m.homeTeamId === userClubId;
    const oppId = isHome ? m.awayTeamId : m.homeTeamId;
    const userGoals = isHome ? m.homeGoals : m.awayGoals;
    const oppGoals = isHome ? m.awayGoals : m.homeGoals;
    let outcome: 'W' | 'D' | 'L' =
      userGoals > oppGoals ? 'W' : userGoals < oppGoals ? 'L' : 'D';
    let note: string | undefined;
    if (m.extraTime?.penalties) {
      const penWon = m.extraTime.penalties.winnerTeamId === userClubId;
      // A tie settled on penalties is a draw in the record (W-D-L); the note tells who went through
      outcome = 'D';
      const uPen = isHome
        ? m.extraTime.penalties.homePenGoals
        : m.extraTime.penalties.awayPenGoals;
      const oPen = isHome
        ? m.extraTime.penalties.awayPenGoals
        : m.extraTime.penalties.homePenGoals;
      note = `승부차기 ${penWon ? '승' : '패'} ${uPen}-${oPen}`;
    } else if (m.extraTime) {
      note = '연장';
    }
    const allEvents = getAllMatchEvents(m);
    const scorers = allEvents
      .filter((e) => e.type === 'goal' && e.teamId === userClubId && e.scorerName)
      .map((e) => `${e.scorerName} ${e.minute}'`);

    return {
      competition: comp,
      // One name per competition: some league records carry the league's name, simulated ones carry nothing
      label:
        comp === 'league'
          ? `리그 ${m.round}R`
          : currentStageLabel(
              m.competitionLabel ??
                (comp === 'cup' ? `자국 컵 ${cupStageNameAt(m.round)}` : `UCL ${uclStageNameAt(m.round)}`),
            ),
      opponentName: params.clubNameById[oppId] ?? oppId,
      isHome,
      userGoals,
      oppGoals,
      outcome,
      scorers,
      note,
    };
  };

  return [
    ...params.leagueMatches.map((m) => convert(m, 'league')),
    ...params.cupMatches.map((m) => convert(m, 'cup')),
    ...params.uclMatches.map((m) => convert(m, 'ucl')),
  ];
}

export function generateSeasonRunId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `run-${crypto.randomUUID()}`;
  }
  return `run-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const HOF_MAX_ENTRIES = 50;

const hofTitleWeight = (e: HallOfFameEntry): number =>
  e.isTreble ? 4 : e.uclWon ? 3 : e.isLeagueChampion ? 2 : e.cupWon ? 1 : 0;

/**
 * v15.8 every season 1 registers by itself, so a full hall gives up its seasons without a trophy first, the oldest of
 * them; a title goes only when nothing but titles is left. The season just played (the first entry) always stays.
 */
export function keepHallOfFameWithin(entries: HallOfFameEntry[], max = HOF_MAX_ENTRIES): HallOfFameEntry[] {
  const kept = [...entries];
  while (kept.length > max) {
    let out = kept.length - 1;
    for (let i = out - 1; i > 0; i -= 1) {
      if (hofTitleWeight(kept[i]) < hofTitleWeight(kept[out])) out = i;
    }
    kept.splice(out, 1);
  }
  return kept;
}

export function archiveSeasonToHallOfFame(params: {
  runId?: string;
  draftLeaguePool?: LeagueId[];
  clubTier?: import('../types/clubBusiness').ClubTier;
  userClub: UserClubProfile;
  managerName?: string;
  managerAvatar?: ManagerAvatarConfig;
  managerTraitId: ManagerTraitId | null;
  managerRating?: number;
  staffCoachId?: import('../types/game').StaffCoachId | null;
  leagueId: LeagueId;
  formation: FormationId;
  defaultTactic: TacticId;
  standings: StandingRow[];
  totalRounds: number;
  cup: DomesticCupState | null;
  ucl: UclTournamentState | null;
  teamAvgOvr: number;
  chemistry: number;
  avgSynergyOvrBonus?: number;
  managerSynergyCount?: number;
  seasonScore: SeasonScoreBreakdown;
  awards?: SeasonAwards | null;
  globalAwards?: GlobalSeasonAwards | null;
  matchHistory?: HallOfFameMatchSummary[];
  teamStory?: import('../types/legacy').TeamSeasonStory;
  starters: (Player | null)[];
  bench: (Player | null)[];
  combinedPlayerStats: Record<string, PlayerSeasonStats>;
  unlockedAchievementIds: string[];
  userClubId?: string;
}): LegacyStorageState {
  const {
    runId,
    draftLeaguePool,
    clubTier,
    userClub,
    managerName,
    managerAvatar,
    managerTraitId,
    managerRating,
    staffCoachId = null,
    leagueId,
    formation,
    defaultTactic,
    standings,
    totalRounds,
    cup,
    ucl,
    teamAvgOvr,
    chemistry,
    avgSynergyOvrBonus,
    managerSynergyCount,
    seasonScore,
    awards = null,
    globalAwards = null,
    matchHistory,
    teamStory,
    starters,
    bench,
    combinedPlayerStats,
    unlockedAchievementIds,
    userClubId = USER_CLUB_ID,
  } = params;

  const league = getLeagueById(leagueId);
  const userRow = standings.find((r) => r.teamId === userClubId);
  const finalLeagueRank = getUserRank(standings, userClubId);
  const isLeagueChampion = finalLeagueRank === 1;
  const cupWon = didUserWinCup(cup, userClubId);
  const uclWon = didUserWinUcl(ucl, userClubId);
  const isTreble = isLeagueChampion && cupWon && uclWon;

  const trophies: string[] = [];
  if (isLeagueChampion) trophies.push(`${league.koreanName} 우승`);
  if (cupWon && cup) trophies.push(`${cup.meta.koreanName} 우승`);
  if (uclWon) trophies.push('UEFA 챔피언스리그 우승');

  const toMember = (p: Player) => {
    const st = combinedPlayerStats[p.id] ?? combinedPlayerStats[`user::${p.id}`];
    return buildHallOfFameMember(
      p,
      st?.goals ?? 0,
      st?.assists ?? 0,
      st?.avgRating ?? 0,
    );
  };

  const fullStarters = starters
    .filter((p): p is Player => p !== null)
    .map((p) => ({ ...p, attrs: getPlayerAttributes(p) }));
  const fullBench = bench
    .filter((p): p is Player => p !== null)
    .map((p) => ({ ...p, attrs: getPlayerAttributes(p) }));

  const starterMembers = fullStarters.map(toMember);
  const benchMembers = fullBench.map(toMember);

  const topScorer = [...starterMembers, ...benchMembers].sort(
    (a, b) => b.goals - a.goals || b.assists - a.assists,
  )[0];

  const ballonWinner = globalAwards?.ballonDorWinner ?? null;
  const worldBestXiUserCount = globalAwards
    ? globalAwards.worldBestXi.filter((x) => x.stats.teamId === userClubId).length
    : undefined;
  const leagueBestXiUserCount = awards
    ? awards.bestXi.filter((x) => x.stats.teamId === userClubId).length
    : undefined;

  const generatedId = `hof-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const effectiveRunId = runId?.trim() || generatedId;

  const current = loadLegacyState();
  if (current.hallOfFame.some((e) => (e.runId ?? e.id) === effectiveRunId)) {
    return current;
  }

  const resolvedPool: LeagueId[] =
    Array.isArray(draftLeaguePool) && draftLeaguePool.length > 0
      ? [...draftLeaguePool]
      : [...ALL_FIVE_LEAGUE_IDS];
  const fullFiveLeaguePool = isFullFiveLeagueDraftPool(resolvedPool);

  const entry: HallOfFameEntry = {
    id: generatedId,
    runId: effectiveRunId,
    ruleEra: HOF_RULE_ERA_V9,
    completedAt: new Date().toISOString(),
    draftLeaguePool: resolvedPool,
    fullFiveLeaguePool,
    ...(clubTier ? { clubTier } : {}),
    userClub: { ...userClub },
    managerName,
    managerAvatar: managerAvatar ? { ...managerAvatar } : undefined,
    managerTraitId,
    managerRating,
    staffCoachId,
    leagueId,
    leagueKoreanName: league.koreanName,
    formation,
    defaultTactic,
    finalLeagueRank,
    leaguePoints: userRow?.points ?? 0,
    leagueTotalRounds: totalRounds,
    leagueRecord: `${userRow?.won ?? 0}승 ${userRow?.drawn ?? 0}무 ${userRow?.lost ?? 0}패`,
    cupName: cup?.meta.koreanName ?? '자국 컵',
    cupResultLabel: getUserCupResultLabel(cup, userClubId),
    cupWon,
    uclResultLabel: getUserUclResultLabel(ucl, userClubId),
    uclWon,
    isTreble,
    isLeagueChampion,
    teamAvgOvr: Math.round(teamAvgOvr * 10) / 10,
    chemistry,
    avgSynergyOvrBonus:
      typeof avgSynergyOvrBonus === 'number'
        ? Math.round(avgSynergyOvrBonus * 100) / 100
        : undefined,
    managerSynergyCount,
    seasonScore: { ...seasonScore, ruleEra: HOF_RULE_ERA_V9 },
    trophies,
    topScorerSummary: topScorer
      ? `${topScorer.name}(${goalAssistText(topScorer.goals, topScorer.assists)})`
      : '-',
    ballonDorWinnerName: ballonWinner?.stats.playerName,
    ballonDorWinnerClub: ballonWinner?.stats.teamName,
    ballonDorIsUser: ballonWinner ? ballonWinner.stats.teamId === userClubId : undefined,
    worldBestXiUserCount,
    leagueBestXiUserCount,
    matchHistory,
    teamStory,
    starters: starterMembers,
    bench: benchMembers,
    fullStarters,
    fullBench,
    unlockedAchievementIds,
  };

  const nextHallOfFame = keepHallOfFameWithin([entry, ...current.hallOfFame]);
  const updated: LegacyStorageState = {
    ...current,
    hallOfFame: nextHallOfFame,
  };
  saveLegacyState(updated);
  return updated;
}

export function deleteHallOfFameEntry(entryId: string): LegacyStorageState {
  const current = loadLegacyState();
  const updated: LegacyStorageState = {
    ...current,
    hallOfFame: current.hallOfFame.filter((e) => e.id !== entryId),
  };
  saveLegacyState(updated);
  return updated;
}

export function recordDreamMatchResult(params: {
  historicalTeamId: string;
  outcome: 'W' | 'D' | 'L';
  scoreLabel: string;
}): LegacyStorageState {
  const current = loadLegacyState();
  const prevRecords = current.dreamMatchRecords ?? {};
  const existing: DreamMatchRecord = prevRecords[params.historicalTeamId] ?? {
    historicalTeamId: params.historicalTeamId,
    wins: 0,
    losses: 0,
    draws: 0,
    lastPlayedAt: new Date().toISOString(),
  };

  const nextRec: DreamMatchRecord = {
    ...existing,
    wins: existing.wins + (params.outcome === 'W' ? 1 : 0),
    losses: existing.losses + (params.outcome === 'L' ? 1 : 0),
    draws: existing.draws + (params.outcome === 'D' ? 1 : 0),
    bestResultLabel:
      params.outcome === 'W' || !existing.bestResultLabel
        ? params.scoreLabel
        : existing.bestResultLabel,
    lastPlayedAt: new Date().toISOString(),
  };

  const updated: LegacyStorageState = {
    ...current,
    dreamMatchRecords: {
      ...prevRecords,
      [params.historicalTeamId]: nextRec,
    },
  };
  saveLegacyState(updated);
  return updated;
}

const VALID_POSITIONS = new Set<Position>(['GK', 'DF', 'MF', 'FW']);
const VALID_SUB_POSITIONS = new Set<SubPosition>([
  'GK', 'LB', 'CB', 'RB', 'LWB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST',
]);

function rebuildPlayerFromLegacyMember(
  m: HallOfFameSquadMember,
  leagueId: LeagueId,
  clubName: string,
): Player {
  const byId = PLAYER_BY_ID_MAP.get(m.id);
  if (byId) {
    if (m.awakening && isValidAwakeningRecord(byId, m.awakening)) {
      return applyAwakeningToPlayer(byId, m.awakening);
    }
    return { ...byId, attrs: getPlayerAttributes(byId) };
  }
  const byName = m.isLegend
    ? CLASSIC_BY_NAME_MAP.get(m.name)
    : ACTIVE_BY_NAME_MAP.get(m.name);
  if (byName) {
    if (m.awakening && isValidAwakeningRecord(byName, m.awakening)) {
      return applyAwakeningToPlayer(byName, m.awakening);
    }
    return { ...byName, attrs: getPlayerAttributes(byName) };
  }

  const pos: Position = VALID_POSITIONS.has(m.position as Position)
    ? (m.position as Position)
    : 'MF';
  const mainPositions: SubPosition[] = m.mainPositions.filter((sp): sp is SubPosition =>
    VALID_SUB_POSITIONS.has(sp as SubPosition),
  );
  if (mainPositions.length === 0) {
    mainPositions.push(pos === 'GK' ? 'GK' : pos === 'DF' ? 'CB' : pos === 'FW' ? 'ST' : 'CM');
  }

  const ovr = Math.max(65, Math.min(99, m.ovr || 82));
  const synthetic: Player = {
    id: m.id,
    name: m.name,
    position: pos,
    mainPositions,
    secondaryPositions: [],
    ovr,
    nationality: '유럽',
    nationalityCode: 'EU',
    leagueId: m.isLegend ? 'LEGEND' : leagueId,
    club: clubName,
    att: pos === 'FW' ? ovr + 1 : pos === 'MF' ? ovr - 3 : Math.max(45, ovr - 18),
    mid: pos === 'MF' ? ovr + 1 : pos === 'GK' ? Math.max(45, ovr - 16) : ovr - 5,
    def: pos === 'DF' || pos === 'GK' ? ovr + 1 : pos === 'MF' ? ovr - 5 : Math.max(40, ovr - 28),
    stamina: 84,
    playstyles:
      pos === 'GK'
        ? ['shot_stopper']
        : pos === 'DF'
          ? ['stopper_cb']
          : pos === 'FW'
            ? ['complete_forward']
            : ['box_to_box'],
    scoutNote: '명예의 전당에서 불러온 선수',
    isLegend: m.isLegend,
    ...(m.classicEra ? { classicEra: m.classicEra } : {}),
  };
  return { ...synthetic, attrs: getPlayerAttributes(synthetic) };
}

/**
 * Reconstructs a playable 11-starter + 5-bench squad from any HallOfFameEntry,
 * supporting both v4.1+ full snapshots and older pre-v4.1 saved legacy entries.
 */
export function reconstructHallOfFameSquad(entry: HallOfFameEntry): {
  starters: (Player | null)[];
  bench: (Player | null)[];
  usedLegacyFallback: boolean;
} {
  if (
    Array.isArray(entry.fullStarters) &&
    entry.fullStarters.length >= 11
  ) {
    const starters: (Player | null)[] = entry.fullStarters
      .slice(0, 11)
      .map((p) => ({ ...p, attrs: getPlayerAttributes(p) }));
    const rawBench = (entry.fullBench ?? []).map((p) => ({
      ...p,
      attrs: getPlayerAttributes(p),
    }));
    const bench: (Player | null)[] = Array.from(
      { length: 5 },
      (_, idx) => rawBench[idx] ?? null,
    );
    return { starters, bench, usedLegacyFallback: false };
  }

  const rebuiltStarters = entry.starters
    .slice(0, 11)
    .map((m) => rebuildPlayerFromLegacyMember(m, entry.leagueId, entry.userClub.name));
  while (rebuiltStarters.length < 11) {
    const fallbackPool = ACTIVE_PLAYERS.find(
      (p) => !rebuiltStarters.some((s) => s.id === p.id),
    );
    if (!fallbackPool) break;
    rebuiltStarters.push({ ...fallbackPool, attrs: getPlayerAttributes(fallbackPool) });
  }

  const rebuiltBenchRaw = entry.bench
    .slice(0, 5)
    .map((m) => rebuildPlayerFromLegacyMember(m, entry.leagueId, entry.userClub.name));
  const bench: (Player | null)[] = Array.from(
    { length: 5 },
    (_, idx) => rebuiltBenchRaw[idx] ?? null,
  );

  return {
    starters: rebuiltStarters.slice(0, 11),
    bench,
    usedLegacyFallback: true,
  };
}

export function getAchievementProgress(state: LegacyStorageState): {
  unlocked: number;
  total: number;
} {
  const total = ALL_ACHIEVEMENTS.length;
  const unlocked = ALL_ACHIEVEMENTS.filter((a) =>
    Boolean(state.unlockedAchievements[a.id]),
  ).length;
  return { unlocked, total };
}

export const MAX_LOCAL_DYNASTY_ARCHIVE = 20;

/**
 * Records a completed season into the permanent Manager Career Profile (deduplicated by runKey).
 */
export function recordSeasonInCareerProfile(params: {
  runKey: string;
  leagueId: LeagueId;
  won: number;
  drawn: number;
  lost: number;
  isLeagueChampion: boolean;
  cupWon: boolean;
  uclWon: boolean;
  isTreble: boolean;
  awakenedCountThisSeason: number;
  seasonScore: number;
}): LegacyStorageState {
  const current = loadLegacyState();
  const base = current.careerProfile ?? createEmptyManagerCareerProfile();
  if (base.recordedRunIds.includes(params.runKey)) {
    return current;
  }

  const nextTitles = { ...base.leagueTitlesByLeague };
  if (params.isLeagueChampion) {
    nextTitles[params.leagueId] = (nextTitles[params.leagueId] ?? 0) + 1;
  }

  const nextProfile: ManagerCareerProfile = {
    ...base,
    totalSeasonsManaged: base.totalSeasonsManaged + 1,
    totalWins: base.totalWins + Math.max(0, params.won),
    totalDraws: base.totalDraws + Math.max(0, params.drawn),
    totalLosses: base.totalLosses + Math.max(0, params.lost),
    leagueTitlesByLeague: nextTitles,
    totalCupTitles: base.totalCupTitles + (params.cupWon ? 1 : 0),
    totalUclTitles: base.totalUclTitles + (params.uclWon ? 1 : 0),
    totalTrebles: base.totalTrebles + (params.isTreble ? 1 : 0),
    totalAwakenedPlayers:
      base.totalAwakenedPlayers + Math.max(0, params.awakenedCountThisSeason),
    bestSingleSeasonScore: Math.max(
      base.bestSingleSeasonScore,
      Math.round(params.seasonScore),
    ),
    recordedRunIds: [params.runKey, ...base.recordedRunIds].slice(0, 200),
  };

  const updated: LegacyStorageState = {
    ...current,
    careerProfile: nextProfile,
  };
  saveLegacyState(updated);
  return updated;
}

/**
 * Archives a completed 3-season Dynasty run into `legacyState.dynastyArchive` (strictly isolated
 * from single-season `hallOfFame`) and updates the permanent Manager Career Profile.
 */
export function archiveDynastyRun(
  entry: DynastyHallOfFameEntry,
): LegacyStorageState {
  const current = loadLegacyState();
  const prevArchive = current.dynastyArchive ?? [];
  const existsIdx = prevArchive.findIndex(
    (d) => d.dynastyRunId === entry.dynastyRunId,
  );
  const nextArchive =
    existsIdx >= 0
      ? prevArchive.map((d, i) => (i === existsIdx ? entry : d))
      : [entry, ...prevArchive].slice(0, MAX_LOCAL_DYNASTY_ARCHIVE);

  const baseProfile = current.careerProfile ?? createEmptyManagerCareerProfile();
  const alreadyCounted = baseProfile.recordedDynastyIds.includes(entry.dynastyRunId);
  const nextProfile: ManagerCareerProfile = alreadyCounted
    ? {
        ...baseProfile,
        bestDynastyScore: Math.max(
          baseProfile.bestDynastyScore,
          entry.dynastyScore.totalScore,
        ),
      }
    : {
        ...baseProfile,
        totalDynastiesCompleted: baseProfile.totalDynastiesCompleted + 1,
        bestDynastyScore: Math.max(
          baseProfile.bestDynastyScore,
          entry.dynastyScore.totalScore,
        ),
        recordedDynastyIds: [
          entry.dynastyRunId,
          ...baseProfile.recordedDynastyIds,
        ].slice(0, 100),
      };

  const updated: LegacyStorageState = {
    ...current,
    dynastyArchive: nextArchive,
    careerProfile: nextProfile,
  };
  saveLegacyState(updated);
  return updated;
}

export function deleteDynastyArchiveEntry(
  dynastyRunId: string,
): LegacyStorageState {
  const current = loadLegacyState();
  const updated: LegacyStorageState = {
    ...current,
    dynastyArchive: (current.dynastyArchive ?? []).filter(
      (d) => d.dynastyRunId !== dynastyRunId,
    ),
  };
  saveLegacyState(updated);
  return updated;
}

